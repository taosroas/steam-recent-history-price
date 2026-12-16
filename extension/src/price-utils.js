(function (root) {
  "use strict";

  const CURRENCY_TO_COUNTRY = {
    USD: "US",
    TWD: "TW",
    HKD: "HK",
    JPY: "JP",
    CNY: "CN",
    EUR: "DE",
    GBP: "GB",
    CAD: "CA",
    AUD: "AU",
    NZD: "NZ",
    KRW: "KR",
    SGD: "SG",
    MYR: "MY",
    THB: "TH",
    PHP: "PH",
    IDR: "ID",
    VND: "VN",
    BRL: "BR",
    MXN: "MX",
    PLN: "PL",
    CHF: "CH",
    INR: "IN",
    UAH: "UA",
    RUB: "RU",
    NOK: "NO",
    SEK: "SE",
    CLP: "CL",
    COP: "CO",
    PEN: "PE",
    SAR: "SA",
    AED: "AE",
    ZAR: "ZA",
    KWD: "KW",
    QAR: "QA",
    KZT: "KZ"
  };

  const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND", "IDR", "CLP"]);
  const STEAM_SHOP_ID = 61;
  const SALE_GAP_SPLIT_MS = 21 * 24 * 60 * 60 * 1000;

  function normalizeProxyUrl(rawUrl) {
    if (typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    if (!trimmed) return "";

    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_) {
      return "";
    }

    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

    if (!isHttps && !isLocalHttp) {
      return "";
    }

    let pathname = parsed.pathname.replace(/\/+$/, "");
    if (pathname.toLowerCase().endsWith("/api/price")) {
      pathname = pathname.slice(0, -"/api/price".length);
    } else if (pathname.toLowerCase().endsWith("/health")) {
      pathname = pathname.slice(0, -"/health".length);
    }
    pathname = pathname.replace(/\/+$/, "");

    return `${parsed.origin}${pathname}`;
  }

  function extractSteamAppId(url) {
    if (typeof url !== "string") return null;
    const match = url.match(/\/app\/(\d+)/i);
    return match ? match[1] : null;
  }

  function detectCurrencyFromPriceText(priceText, htmlLang) {
    if (typeof priceText !== "string") return null;
    const text = priceText.trim();
    if (!text) return null;

    // 1. Explicit 3-letter ISO currency code in text
    const isoMatches = text.toUpperCase().match(/\b([A-Z]{3})\b/g);
    if (isoMatches) {
      for (const code of isoMatches) {
        if (Object.prototype.hasOwnProperty.call(CURRENCY_TO_COUNTRY, code)) {
          return code;
        }
      }
    }

    // 2. Unambiguous prefixed dollar / regional symbols
    if (/NT\s*\$/i.test(text)) return "TWD";
    if (/HK\s*\$/i.test(text)) return "HKD";
    if (/CDN\s*\$|CA\s*\$/i.test(text)) return "CAD";
    if (/A\s*\$|AU\s*\$/i.test(text)) return "AUD";
    if (/NZ\s*\$/i.test(text)) return "NZD";
    if (/S\s*\$/i.test(text)) return "SGD";
    if (/Mex\s*\$/i.test(text)) return "MXN";
    if (/R\s*\$/.test(text)) return "BRL";
    if (/\bRM\b/i.test(text)) return "MYR";
    if (/\bRp\b/i.test(text)) return "IDR";
    if (/\bCHF\b/i.test(text)) return "CHF";
    if (/zł/i.test(text)) return "PLN";
    if (/฿/.test(text)) return "THB";
    if (/₱/.test(text)) return "PHP";
    if (/₩/.test(text)) return "KRW";
    if (/£/.test(text)) return "GBP";
    if (/€/.test(text)) return "EUR";
    if (/₹/.test(text)) return "INR";
    if (/₫/.test(text)) return "VND";
    if (/₴/.test(text)) return "UAH";

    // 3. Disambiguate ¥ / ￥ using htmlLang
    if (/[¥￥]/.test(text)) {
      const lang = typeof htmlLang === "string" ? htmlLang.toLowerCase() : "";
      if (lang.includes("zh-cn") || lang.includes("zh-hans") || lang === "zh") {
        return "CNY";
      }
      return "JPY";
    }

    // 4. Bare "$" defaults to USD
    if (/\$/.test(text)) {
      return "USD";
    }

    return null;
  }

  function isKnownCurrency(code) {
    return (
      typeof code === "string" &&
      /^[A-Z]{3}$/.test(code.trim().toUpperCase()) &&
      Object.prototype.hasOwnProperty.call(CURRENCY_TO_COUNTRY, code.trim().toUpperCase())
    );
  }

  function detectPageCurrency(options) {
    const opts = options || {};
    if (isKnownCurrency(opts.metaCurrency)) {
      return opts.metaCurrency.trim().toUpperCase();
    }
    if (isKnownCurrency(opts.jsonLdCurrency)) {
      return opts.jsonLdCurrency.trim().toUpperCase();
    }
    const fromText = detectCurrencyFromPriceText(opts.priceText, opts.htmlLang);
    if (fromText) {
      return fromText;
    }
    return "USD";
  }

  function currencyToCountry(currency) {
    if (typeof currency !== "string") return "US";
    const upper = currency.trim().toUpperCase();
    return CURRENCY_TO_COUNTRY[upper] || "US";
  }

  function parseAmount(priceObj) {
    if (priceObj == null) return null;
    if (typeof priceObj === "number" && Number.isFinite(priceObj)) {
      return priceObj;
    }
    if (typeof priceObj === "object") {
      if (typeof priceObj.amount === "number" && Number.isFinite(priceObj.amount)) {
        return priceObj.amount;
      }
      if (typeof priceObj.amountInt === "number" && Number.isFinite(priceObj.amountInt)) {
        return priceObj.amountInt / 100;
      }
    }
    return null;
  }

  function normalizeHistoryEntry(entry) {
    if (!entry || typeof entry !== "object") return null;

    const timestamp = typeof entry.timestamp === "string" ? entry.timestamp : null;
    const tsMs = timestamp ? Date.parse(timestamp) : NaN;
    if (!timestamp || !Number.isFinite(tsMs)) return null;

    const source = entry.deal && typeof entry.deal === "object" ? entry.deal : entry;
    const price = parseAmount(source.price);
    if (price === null) return null;

    const regular = parseAmount(source.regular);
    const currency =
      (source.price && typeof source.price.currency === "string" && source.price.currency.toUpperCase()) ||
      (source.regular && typeof source.regular.currency === "string" && source.regular.currency.toUpperCase()) ||
      "USD";

    let cut = typeof source.cut === "number" && Number.isFinite(source.cut) ? Math.round(source.cut) : null;
    if (cut === null) {
      if (regular !== null && regular > 0 && price < regular) {
        cut = Math.round(((regular - price) / regular) * 100);
      } else {
        cut = 0;
      }
    }

    const shopId =
      entry.shop && typeof entry.shop.id === "number" ? entry.shop.id : null;

    return {
      timestamp,
      tsMs,
      shopId,
      price,
      regular,
      currency,
      cut
    };
  }

  function formatDate(isoString) {
    if (typeof isoString !== "string") return "未知日期";
    const ms = Date.parse(isoString);
    if (!Number.isFinite(ms)) return "未知日期";
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}/${m}/${day}`;
  }

  function formatPrice(amount, currency) {
    if (typeof amount !== "number" || !Number.isFinite(amount)) return "-";
    const code = typeof currency === "string" && currency ? currency.toUpperCase() : "USD";

    if (code === "USD") {
      return `$${amount.toFixed(2)} USD`;
    }
    if (code === "TWD") {
      const formatted = Number.isInteger(amount)
        ? amount.toLocaleString("en-US")
        : amount.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
      return `NT$ ${formatted}`;
    }
    if (code === "HKD") {
      return `HK$ ${amount.toFixed(2)}`;
    }
    if (code === "EUR") {
      return `€${amount.toFixed(2)}`;
    }
    if (code === "GBP") {
      return `£${amount.toFixed(2)}`;
    }
    if (code === "JPY") {
      return `¥${Math.round(amount).toLocaleString("en-US")}`;
    }
    if (code === "CNY") {
      const formatted = Number.isInteger(amount) ? amount.toLocaleString("en-US") : amount.toFixed(2);
      return `¥${formatted} CNY`;
    }
    if (ZERO_DECIMAL_CURRENCIES.has(code)) {
      return `${code} ${Math.round(amount).toLocaleString("en-US")}`;
    }
    return `${code} ${amount.toFixed(2)}`;
  }

  function extractRecentSales(rawHistory, limit = 3, steamShopId = STEAM_SHOP_ID) {
    if (!Array.isArray(rawHistory) || limit <= 0) return [];

    const normalized = rawHistory
      .map(normalizeHistoryEntry)
      .filter((item) => item !== null && (item.shopId === null || item.shopId === steamShopId))
      .sort((a, b) => a.tsMs - b.tsMs);

    if (normalized.length === 0) return [];

    const events = [];
    let currentEvent = null;
    let lastSaleEntryTs = null;

    for (const entry of normalized) {
      if (entry.cut > 0) {
        const shouldStartNew =
          !currentEvent ||
          (lastSaleEntryTs !== null && entry.tsMs - lastSaleEntryTs > SALE_GAP_SPLIT_MS);

        if (shouldStartNew) {
          currentEvent = {
            startTimestamp: entry.timestamp,
            startTsMs: entry.tsMs,
            bestTimestamp: entry.timestamp,
            bestTsMs: entry.tsMs,
            price: entry.price,
            regular: entry.regular,
            currency: entry.currency,
            cut: entry.cut,
            lastTsMs: entry.tsMs
          };
          events.push(currentEvent);
        } else {
          currentEvent.lastTsMs = entry.tsMs;
          if (
            entry.price < currentEvent.price ||
            (entry.price === currentEvent.price && entry.cut > currentEvent.cut)
          ) {
            currentEvent.price = entry.price;
            currentEvent.regular = entry.regular;
            currentEvent.currency = entry.currency;
            currentEvent.cut = entry.cut;
            currentEvent.bestTimestamp = entry.timestamp;
            currentEvent.bestTsMs = entry.tsMs;
          }
        }
        lastSaleEntryTs = entry.tsMs;
      } else {
        currentEvent = null;
        lastSaleEntryTs = null;
      }
    }

    if (events.length === 0) return [];

    const latestEntry = normalized[normalized.length - 1];
    const isLatestActive = latestEntry.cut > 0;

    const sortedEvents = events
      .slice()
      .sort((a, b) => b.startTsMs - a.startTsMs)
      .slice(0, limit);

    return sortedEvents.map((ev, index) => ({
      timestamp: ev.startTimestamp,
      dateLabel: formatDate(ev.startTimestamp),
      price: ev.price,
      regular: ev.regular,
      currency: ev.currency,
      cut: ev.cut,
      isCurrent: index === 0 && isLatestActive
    }));
  }

  function extractHistoricalLow(storelowResponse, rawHistory, steamShopId = STEAM_SHOP_ID) {
    if (Array.isArray(storelowResponse) && storelowResponse.length > 0) {
      const firstItem = storelowResponse[0];
      const lows = firstItem && Array.isArray(firstItem.lows) ? firstItem.lows : [];
      if (lows.length > 0) {
        const steamLow = lows.find((l) => l && l.shop && l.shop.id === steamShopId) || lows[0];
        const price = parseAmount(steamLow && steamLow.price);
        if (price !== null) {
          const regular = parseAmount(steamLow.regular);
          const currency =
            (steamLow.price && steamLow.price.currency && steamLow.price.currency.toUpperCase()) ||
            (steamLow.regular && steamLow.regular.currency && steamLow.regular.currency.toUpperCase()) ||
            "USD";
          const timestamp = typeof steamLow.timestamp === "string" ? steamLow.timestamp : null;
          let cut = typeof steamLow.cut === "number" && Number.isFinite(steamLow.cut)
            ? Math.round(steamLow.cut)
            : 0;
          if (cut === 0 && regular && regular > 0 && price < regular) {
            cut = Math.round(((regular - price) / regular) * 100);
          }
          return {
            timestamp,
            dateLabel: formatDate(timestamp),
            price,
            regular,
            currency,
            cut
          };
        }
      }
    }

    if (!Array.isArray(rawHistory) || rawHistory.length === 0) return null;

    const normalized = rawHistory
      .map(normalizeHistoryEntry)
      .filter((item) => item !== null && (item.shopId === null || item.shopId === steamShopId));

    if (normalized.length === 0) return null;

    const discounted = normalized.filter((e) => e.cut > 0);
    const pool = discounted.length > 0 ? discounted : normalized;

    let best = pool[0];
    for (let i = 1; i < pool.length; i++) {
      const candidate = pool[i];
      if (
        candidate.price < best.price ||
        (candidate.price === best.price && candidate.tsMs > best.tsMs)
      ) {
        best = candidate;
      }
    }

    return {
      timestamp: best.timestamp,
      dateLabel: formatDate(best.timestamp),
      price: best.price,
      regular: best.regular,
      currency: best.currency,
      cut: best.cut
    };
  }

  const api = {
    CURRENCY_TO_COUNTRY,
    STEAM_SHOP_ID,
    normalizeProxyUrl,
    extractSteamAppId,
    detectCurrencyFromPriceText,
    detectPageCurrency,
    currencyToCountry,
    normalizeHistoryEntry,
    extractRecentSales,
    extractHistoricalLow,
    formatPrice,
    formatDate
  };

  root.SteamPricePeekUtils = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

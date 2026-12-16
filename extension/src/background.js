/* global importScripts, chrome, SteamPricePeekUtils, SteamPricePeekI18n */
importScripts("./price-utils.js", "./i18n.js");

(function () {
  "use strict";

  /**
   * 公共代理伺服器預設網址（由維護者部署 Cloudflare Worker 後填入）：
   * 填入例如 "https://steam-recent-history-price-proxy.<你的子網域>.workers.dev" 後，
   * 下載插件的使用者即可「零設定」直接點擊價錢查詢！
   * 留空時，使用者可自行一鍵部署 Worker 或於設定頁填入自備 ITAD API Key。
   */
  const DEFAULT_PROXY_URL = "https://steam-recent-history-price-proxy.tobias8964.workers.dev";

  const ITAD_BASE = "https://api.isthereanydeal.com";
  const CACHE_KEY = "priceCache";
  const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
  const MAX_CACHE_ENTRIES = 100;
  const HISTORY_SINCE = "2012-01-01T00:00:00Z";
  const STEAM_SHOP_ID = SteamPricePeekUtils.STEAM_SHOP_ID;
  const I18n = SteamPricePeekI18n;

  function storageGet(area, keys) {
    return new Promise((resolve) => {
      area.get(keys, (res) => resolve(res || {}));
    });
  }

  function storageSet(area, data) {
    return new Promise((resolve) => {
      area.set(data, () => resolve());
    });
  }

  function resolveDefaultMode(storedMode, proxyUrl, apiKey) {
    if (storedMode === "public" || storedMode === "proxy" || storedMode === "direct") {
      return storedMode;
    }
    if (DEFAULT_PROXY_URL) return "public";
    if (proxyUrl) return "proxy";
    if (apiKey) return "direct";
    return DEFAULT_PROXY_URL ? "public" : "proxy";
  }

  function normalizeLanguageOverride(val) {
    if (typeof val !== "string") return "auto";
    const trimmed = val.trim();
    if (I18n.SUPPORTED_LOCALES.includes(trimmed)) {
      return trimmed;
    }
    return "auto";
  }

  async function getSettings() {
    const res = await storageGet(chrome.storage.sync, [
      "connectionMode",
      "proxyUrl",
      "apiKey",
      "countryOverride",
      "languageOverride"
    ]);
    const apiKey = typeof res.apiKey === "string" ? res.apiKey.trim() : "";
    const proxyUrl = SteamPricePeekUtils.normalizeProxyUrl(res.proxyUrl || "");
    const countryOverride =
      typeof res.countryOverride === "string" && res.countryOverride.trim()
        ? res.countryOverride.trim().toUpperCase()
        : "AUTO";
    const languageOverride = normalizeLanguageOverride(res.languageOverride);
    const locale = I18n.resolveLocale(languageOverride);
    const connectionMode = resolveDefaultMode(res.connectionMode, proxyUrl, apiKey);

    return {
      connectionMode,
      proxyUrl,
      apiKey,
      countryOverride,
      languageOverride,
      locale,
      defaultProxyUrl: DEFAULT_PROXY_URL
    };
  }

  async function saveSettings(payload) {
    const currentBefore = await getSettings();
    let locale = currentBefore.locale;
    const updates = {};

    if (typeof payload.languageOverride === "string") {
      const normalizedLang = normalizeLanguageOverride(payload.languageOverride);
      updates.languageOverride = normalizedLang;
      locale = I18n.resolveLocale(normalizedLang);
    }

    if (typeof payload.connectionMode === "string") {
      const m = payload.connectionMode.trim().toLowerCase();
      if (m === "public" || m === "proxy" || m === "direct") {
        updates.connectionMode = m;
      }
    }

    if (typeof payload.proxyUrl === "string") {
      const raw = payload.proxyUrl.trim();
      if (raw === "") {
        updates.proxyUrl = "";
      } else {
        const normalized = SteamPricePeekUtils.normalizeProxyUrl(raw);
        if (!normalized) {
          return {
            ok: false,
            message: I18n.t(locale, "errInvalidProxyUrlFormat")
          };
        }
        updates.proxyUrl = normalized;
      }
    }

    if (typeof payload.apiKey === "string") {
      updates.apiKey = payload.apiKey.trim();
    }

    if (typeof payload.countryOverride === "string") {
      const val = payload.countryOverride.trim().toUpperCase();
      updates.countryOverride = val || "AUTO";
    }

    await storageSet(chrome.storage.sync, updates);
    const current = await getSettings();
    return { ok: true, ...current };
  }

  async function getCacheMap() {
    const res = await storageGet(chrome.storage.local, [CACHE_KEY]);
    const cache = res[CACHE_KEY];
    return cache && typeof cache === "object" ? cache : {};
  }

  async function readCacheEntry(cacheKey) {
    const cache = await getCacheMap();
    const entry = cache[cacheKey];
    if (!entry || typeof entry !== "object") return null;
    if (typeof entry.cachedAt !== "number" || Date.now() - entry.cachedAt > CACHE_TTL_MS) {
      return null;
    }
    return entry.data || null;
  }

  async function writeCacheEntry(cacheKey, data) {
    const cache = await getCacheMap();
    const now = Date.now();

    for (const key of Object.keys(cache)) {
      if (!cache[key] || now - cache[key].cachedAt > CACHE_TTL_MS) {
        delete cache[key];
      }
    }

    cache[cacheKey] = { cachedAt: now, data };

    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE_ENTRIES) {
      keys.sort((a, b) => (cache[a].cachedAt || 0) - (cache[b].cachedAt || 0));
      const excess = keys.length - MAX_CACHE_ENTRIES;
      for (let i = 0; i < excess; i++) {
        delete cache[keys[i]];
      }
    }

    await storageSet(chrome.storage.local, { [CACHE_KEY]: cache });
  }

  async function clearCache() {
    await storageSet(chrome.storage.local, { [CACHE_KEY]: {} });
  }

  async function fetchJson(url, options) {
    const resp = await fetch(url, options);
    const text = await resp.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch (_) {
      json = null;
    }
    return { ok: resp.ok, status: resp.status, json, text };
  }

  function mapHttpError(status, locale) {
    if (status === 401 || status === 403) {
      return {
        ok: false,
        code: "INVALID_API_KEY",
        message: I18n.t(locale, "errInvalidApiKey")
      };
    }
    if (status === 429) {
      return {
        ok: false,
        code: "RATE_LIMITED",
        message: I18n.t(locale, "errRateLimited")
      };
    }
    return {
      ok: false,
      code: "API_ERROR",
      message: I18n.t(locale, "errApiHttp", { status })
    };
  }

  function mapProxyErrorMessage(code, status, fallbackMessage, locale) {
    switch (code) {
      case "RATE_LIMITED":
        return I18n.t(locale, "errRateLimited");
      case "PROXY_NOT_CONFIGURED":
        return I18n.t(locale, "errProxyNotConfigured");
      case "NOT_FOUND":
        return I18n.t(locale, "errNotFound");
      case "UPSTREAM_AUTH_ERROR":
        return I18n.t(locale, "errUpstreamAuth");
      case "UPSTREAM_ERROR":
        return I18n.t(locale, "errUpstream");
      case "UPSTREAM_NETWORK_ERROR":
        return I18n.t(locale, "errUpstreamNetwork");
      default:
        if (status) {
          return I18n.t(locale, "errProxyHttp", { status });
        }
        return fallbackMessage || I18n.t(locale, "errProxyBadJson");
    }
  }

  async function lookupGame(apiKey, { appId, editionTitle, isBundle }, locale) {
    if (isBundle && editionTitle) {
      const titleUrl = `${ITAD_BASE}/games/lookup/v1?key=${encodeURIComponent(apiKey)}&title=${encodeURIComponent(editionTitle)}`;
      const titleRes = await fetchJson(titleUrl);
      if (!titleRes.ok) {
        return { error: mapHttpError(titleRes.status, locale) };
      }
      if (titleRes.json && titleRes.json.found && titleRes.json.game && titleRes.json.game.id) {
        return {
          game: titleRes.json.game,
          matchedType: "bundle"
        };
      }
    }

    if (!appId) {
      return {
        error: {
          ok: false,
          code: "NOT_FOUND",
          message: I18n.t(locale, "errNoAppId")
        }
      };
    }

    const appUrl = `${ITAD_BASE}/games/lookup/v1?key=${encodeURIComponent(apiKey)}&appid=${encodeURIComponent(appId)}`;
    const appRes = await fetchJson(appUrl);
    if (!appRes.ok) {
      return { error: mapHttpError(appRes.status, locale) };
    }
    if (!appRes.json || !appRes.json.found || !appRes.json.game || !appRes.json.game.id) {
      return {
        error: {
          ok: false,
          code: "NOT_FOUND",
          message: I18n.t(locale, "errNotFound")
        }
      };
    }

    return {
      game: appRes.json.game,
      matchedType: isBundle ? "base_fallback" : "app"
    };
  }

  async function fetchLowAndHistory(apiKey, gameId, country) {
    const storelowUrl = `${ITAD_BASE}/games/storelow/v2?key=${encodeURIComponent(apiKey)}&country=${encodeURIComponent(country)}&shops=${STEAM_SHOP_ID}`;
    const historyUrl = `${ITAD_BASE}/games/history/v2?key=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(gameId)}&country=${encodeURIComponent(country)}&shops=${STEAM_SHOP_ID}&since=${encodeURIComponent(HISTORY_SINCE)}`;

    const [storelowRes, historyRes] = await Promise.all([
      fetchJson(storelowUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([gameId])
      }),
      fetchJson(historyUrl)
    ]);

    return { storelowRes, historyRes };
  }

  function hasAnyData(storelowRes, historyRes) {
    const hasLow =
      storelowRes.ok &&
      Array.isArray(storelowRes.json) &&
      storelowRes.json[0] &&
      Array.isArray(storelowRes.json[0].lows) &&
      storelowRes.json[0].lows.length > 0;
    const hasHistory =
      historyRes.ok &&
      Array.isArray(historyRes.json) &&
      historyRes.json.length > 0;
    return hasLow || hasHistory;
  }

  async function fetchViaDirectItad(apiKey, { appId, editionTitle, isBundle, detectedCurrency, targetCountry }, locale) {
    const lookup = await lookupGame(apiKey, { appId, editionTitle, isBundle }, locale);
    if (lookup.error) {
      return lookup.error;
    }

    const game = lookup.game;
    let usedCountry = targetCountry;
    let fallbackFromCountry = null;

    let { storelowRes, historyRes } = await fetchLowAndHistory(
      apiKey,
      game.id,
      usedCountry
    );

    for (const res of [storelowRes, historyRes]) {
      if (!res.ok && (res.status === 401 || res.status === 403 || res.status === 429)) {
        return mapHttpError(res.status, locale);
      }
    }

    const bothFailedBadReq =
      !storelowRes.ok && !historyRes.ok && (storelowRes.status === 400 || historyRes.status === 400);
    if (usedCountry !== "US" && (bothFailedBadReq || !hasAnyData(storelowRes, historyRes))) {
      const usAttempt = await fetchLowAndHistory(apiKey, game.id, "US");
      for (const res of [usAttempt.storelowRes, usAttempt.historyRes]) {
        if (!res.ok && (res.status === 401 || res.status === 403 || res.status === 429)) {
          return mapHttpError(res.status, locale);
        }
      }
      if (hasAnyData(usAttempt.storelowRes, usAttempt.historyRes)) {
        fallbackFromCountry = usedCountry;
        usedCountry = "US";
        storelowRes = usAttempt.storelowRes;
        historyRes = usAttempt.historyRes;
      }
    }

    if (!storelowRes.ok && !historyRes.ok) {
      return mapHttpError(historyRes.status || storelowRes.status, locale);
    }

    const storelowData = storelowRes.ok ? storelowRes.json : null;
    const rawHistory = historyRes.ok && Array.isArray(historyRes.json) ? historyRes.json : [];

    const historicalLow = SteamPricePeekUtils.extractHistoricalLow(
      storelowData,
      rawHistory,
      STEAM_SHOP_ID
    );
    const recentSales = SteamPricePeekUtils.extractRecentSales(
      rawHistory,
      3,
      STEAM_SHOP_ID
    );

    const resolvedCurrency =
      (historicalLow && historicalLow.currency) ||
      (recentSales[0] && recentSales[0].currency) ||
      (usedCountry === "US" ? "USD" : detectedCurrency);

    return {
      ok: true,
      appId,
      matchedType: lookup.matchedType,
      game: {
        id: game.id,
        title: game.title || editionTitle || "",
        slug: game.slug || ""
      },
      detectedCurrency,
      resolvedCurrency,
      country: usedCountry,
      fallbackFromCountry,
      historicalLow,
      recentSales,
      fetchedAt: Date.now(),
      fromCache: false
    };
  }

  async function fetchViaProxy(baseUrl, { appId, editionTitle, isBundle, detectedCurrency, targetCountry }, locale) {
    const params = new URLSearchParams({
      appId,
      country: targetCountry,
      isBundle: isBundle ? "1" : "0",
      detectedCurrency
    });
    if (editionTitle) {
      params.set("title", editionTitle.slice(0, 120));
    }

    const url = `${baseUrl}/api/price?${params.toString()}`;
    const res = await fetchJson(url);

    if (res.status === 429) {
      return {
        ok: false,
        code: "RATE_LIMITED",
        message: I18n.t(locale, "errRateLimited")
      };
    }

    if (res.status === 503 || (res.json && res.json.code === "PROXY_NOT_CONFIGURED")) {
      return {
        ok: false,
        code: "PROXY_NOT_CONFIGURED",
        message: I18n.t(locale, "errProxyNotConfigured")
      };
    }

    if (!res.ok) {
      const code = (res.json && res.json.code) || "PROXY_ERROR";
      return {
        ok: false,
        code,
        message: mapProxyErrorMessage(code, res.status, res.json && res.json.message, locale)
      };
    }

    if (!res.json || !res.json.ok) {
      const code = (res.json && res.json.code) || "PROXY_ERROR";
      return {
        ok: false,
        code,
        message: mapProxyErrorMessage(code, null, res.json && res.json.message, locale)
      };
    }

    return {
      ...res.json,
      fetchedAt: res.json.fetchedAt || Date.now(),
      fromCache: false
    };
  }

  async function handleFetchPriceHistory(payload, locale) {
    const settings = await getSettings();
    const activeLocale = locale || settings.locale;
    const appId = payload && payload.appId ? String(payload.appId) : "";
    const editionTitle = payload && payload.editionTitle ? String(payload.editionTitle).trim() : "";
    const isBundle = Boolean(payload && payload.isBundle);
    const detectedCurrency =
      payload && payload.detectedCurrency
        ? String(payload.detectedCurrency).toUpperCase()
        : "USD";
    const forceRefresh = Boolean(payload && payload.forceRefresh);

    const targetCountry =
      settings.countryOverride !== "AUTO"
        ? settings.countryOverride
        : SteamPricePeekUtils.currencyToCountry(detectedCurrency);

    let activeMode = settings.connectionMode;
    let activeProxyBase = "";

    if (activeMode === "public") {
      activeProxyBase = SteamPricePeekUtils.normalizeProxyUrl(DEFAULT_PROXY_URL);
      if (!activeProxyBase) {
        if (settings.proxyUrl) {
          activeMode = "proxy";
          activeProxyBase = settings.proxyUrl;
        } else if (settings.apiKey) {
          activeMode = "direct";
        }
      }
    } else if (activeMode === "proxy") {
      activeProxyBase = settings.proxyUrl;
    }

    if (activeMode === "public" || activeMode === "proxy") {
      if (!activeProxyBase) {
        return {
          ok: false,
          code: "NOT_CONFIGURED",
          defaultProxyAvailable: Boolean(DEFAULT_PROXY_URL),
          message: I18n.t(activeLocale, "errNotConfigured")
        };
      }
    } else if (activeMode === "direct") {
      if (!settings.apiKey) {
        return {
          ok: false,
          code: "NOT_CONFIGURED",
          defaultProxyAvailable: Boolean(DEFAULT_PROXY_URL),
          message: I18n.t(activeLocale, "errNoApiKey")
        };
      }
    }

    const modeScope = activeMode === "direct" ? "direct" : `proxy:${activeProxyBase}`;
    const cacheKey = `${modeScope}:${targetCountry}:${appId}:${isBundle ? editionTitle : "base"}`;
    if (!forceRefresh) {
      const cached = await readCacheEntry(cacheKey);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }

    const result =
      activeMode === "direct"
        ? await fetchViaDirectItad(
            settings.apiKey,
            { appId, editionTitle, isBundle, detectedCurrency, targetCountry },
            activeLocale
          )
        : await fetchViaProxy(
            activeProxyBase,
            { appId, editionTitle, isBundle, detectedCurrency, targetCountry },
            activeLocale
          );

    if (result && result.ok) {
      await writeCacheEntry(cacheKey, result);
    }

    return result;
  }

  async function handleTestApiKey(apiKey, locale) {
    const key = typeof apiKey === "string" ? apiKey.trim() : "";
    if (!key) {
      return { ok: false, message: I18n.t(locale, "testEmptyKey") };
    }
    const url = `${ITAD_BASE}/games/lookup/v1?key=${encodeURIComponent(key)}&appid=881100`;
    const res = await fetchJson(url);
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: I18n.t(locale, "testInvalidKeyHttp", { status: res.status }) };
    }
    if (res.status === 429) {
      return { ok: false, message: I18n.t(locale, "testRateLimited") };
    }
    if (!res.ok) {
      return { ok: false, message: I18n.t(locale, "testApiHttpFail", { status: res.status }) };
    }
    return {
      ok: true,
      message: I18n.t(locale, "testApiOk")
    };
  }

  async function handleTestProxy(rawUrl, locale) {
    const normalized = SteamPricePeekUtils.normalizeProxyUrl(rawUrl);
    if (!normalized) {
      return { ok: false, message: I18n.t(locale, "errInvalidProxyUrlFormat") };
    }
    const res = await fetchJson(`${normalized}/health`);
    if (!res.ok) {
      return {
        ok: false,
        message: I18n.t(locale, "testProxyConnectFail", { status: res.status })
      };
    }
    if (!res.json || !res.json.ok) {
      return {
        ok: false,
        message: I18n.t(locale, "testProxyInvalidTarget")
      };
    }
    if (!res.json.configured) {
      return {
        ok: false,
        message: I18n.t(locale, "testProxyMissingSecret")
      };
    }
    return {
      ok: true,
      normalizedUrl: normalized,
      message: I18n.t(locale, "testProxyOk")
    };
  }

  async function handleTestConnection(payload, locale) {
    const mode = (payload && payload.connectionMode) || "direct";
    if (mode === "public") {
      if (!DEFAULT_PROXY_URL) {
        return { ok: false, message: I18n.t(locale, "testPublicNotBundled") };
      }
      return handleTestProxy(DEFAULT_PROXY_URL, locale);
    }
    if (mode === "proxy") {
      return handleTestProxy(payload && payload.proxyUrl ? payload.proxyUrl : "", locale);
    }
    return handleTestApiKey(payload && payload.apiKey ? payload.apiKey : "", locale);
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    (async () => {
      const settings = await getSettings();
      const locale = settings.locale;
      try {
        if (!message || typeof message.type !== "string") {
          sendResponse({ ok: false, code: "BAD_REQUEST", message: I18n.t(locale, "errInvalidMsg") });
          return;
        }
        switch (message.type) {
          case "GET_SETTINGS": {
            sendResponse({ ok: true, ...settings });
            break;
          }
          case "SAVE_SETTINGS": {
            const saved = await saveSettings(message.payload || {});
            sendResponse(saved);
            break;
          }
          case "TEST_CONNECTION": {
            const testResult = await handleTestConnection(message.payload || {}, locale);
            sendResponse(testResult);
            break;
          }
          case "TEST_API_KEY": {
            const testResult = await handleTestApiKey(message.payload && message.payload.apiKey, locale);
            sendResponse(testResult);
            break;
          }
          case "CLEAR_CACHE": {
            await clearCache();
            sendResponse({ ok: true });
            break;
          }
          case "FETCH_PRICE_HISTORY": {
            const data = await handleFetchPriceHistory(message.payload || {}, locale);
            sendResponse(data);
            break;
          }
          default:
            sendResponse({ ok: false, code: "UNKNOWN_TYPE", message: I18n.t(locale, "errUnknownType") });
        }
      } catch (err) {
        sendResponse({
          ok: false,
          code: "NETWORK_ERROR",
          message: I18n.t(locale, "errNetwork", {
            detail: err && err.message ? err.message : String(err)
          })
        });
      }
    })();

    return true;
  });
})();

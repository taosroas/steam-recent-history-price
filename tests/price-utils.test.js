"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Utils = require("../extension/src/price-utils.js");

test("normalizeProxyUrl validates protocols and strips trailing paths", () => {
  assert.equal(
    Utils.normalizeProxyUrl("  https://my-proxy.example.workers.dev/  "),
    "https://my-proxy.example.workers.dev"
  );
  assert.equal(
    Utils.normalizeProxyUrl("https://my-proxy.example.workers.dev/api/price"),
    "https://my-proxy.example.workers.dev"
  );
  assert.equal(
    Utils.normalizeProxyUrl("https://my-proxy.example.workers.dev/health/"),
    "https://my-proxy.example.workers.dev"
  );
  assert.equal(
    Utils.normalizeProxyUrl("http://localhost:8787/"),
    "http://localhost:8787"
  );
  assert.equal(Utils.normalizeProxyUrl("http://insecure.example.com"), "");
  assert.equal(Utils.normalizeProxyUrl("not-a-url"), "");
  assert.equal(Utils.normalizeProxyUrl(""), "");
});

test("extractSteamAppId extracts numeric app id from Steam URLs", () => {
  assert.equal(
    Utils.extractSteamAppId("https://store.steampowered.com/app/881100/Noita/"),
    "881100"
  );
  assert.equal(
    Utils.extractSteamAppId("https://store.steampowered.com/app/570"),
    "570"
  );
  assert.equal(
    Utils.extractSteamAppId("https://store.steampowered.com/bundle/1234/"),
    null
  );
});

test("detectCurrencyFromPriceText detects ISO codes, symbols, and JPY/CNY disambiguation", () => {
  assert.equal(Utils.detectCurrencyFromPriceText("$19.99 USD"), "USD");
  assert.equal(Utils.detectCurrencyFromPriceText("NT$ 318"), "TWD");
  assert.equal(Utils.detectCurrencyFromPriceText("HK$ 125.00"), "HKD");
  assert.equal(Utils.detectCurrencyFromPriceText("CDN$ 25.99"), "CAD");
  assert.equal(Utils.detectCurrencyFromPriceText("€18.99"), "EUR");
  assert.equal(Utils.detectCurrencyFromPriceText("£15.49"), "GBP");
  assert.equal(Utils.detectCurrencyFromPriceText("₩ 20,500"), "KRW");
  assert.equal(Utils.detectCurrencyFromPriceText("¥ 2,300", "ja"), "JPY");
  assert.equal(Utils.detectCurrencyFromPriceText("¥ 70", "zh-cn"), "CNY");
  assert.equal(Utils.detectCurrencyFromPriceText("$19.99"), "USD");
});

test("detectPageCurrency prioritizes meta -> jsonLd -> priceText -> USD", () => {
  assert.equal(
    Utils.detectPageCurrency({
      metaCurrency: "TWD",
      jsonLdCurrency: "USD",
      priceText: "$19.99"
    }),
    "TWD"
  );
  assert.equal(
    Utils.detectPageCurrency({
      metaCurrency: "",
      jsonLdCurrency: "HKD",
      priceText: "$19.99"
    }),
    "HKD"
  );
  assert.equal(
    Utils.detectPageCurrency({
      metaCurrency: "",
      jsonLdCurrency: "",
      priceText: "NT$ 498"
    }),
    "TWD"
  );
  assert.equal(
    Utils.detectPageCurrency({
      metaCurrency: "",
      jsonLdCurrency: "",
      priceText: ""
    }),
    "USD"
  );
});

test("currencyToCountry maps currencies accurately and falls back to US", () => {
  assert.equal(Utils.currencyToCountry("USD"), "US");
  assert.equal(Utils.currencyToCountry("TWD"), "TW");
  assert.equal(Utils.currencyToCountry("HKD"), "HK");
  assert.equal(Utils.currencyToCountry("JPY"), "JP");
  assert.equal(Utils.currencyToCountry("XYZ"), "US");
});

test("normalizeHistoryEntry handles both nested deal and flat ITAD formats", () => {
  const nested = Utils.normalizeHistoryEntry({
    timestamp: "2024-11-27T18:00:00Z",
    shop: { id: 61, name: "Steam" },
    deal: {
      price: { amount: 7.99, amountInt: 799, currency: "USD" },
      regular: { amount: 19.99, amountInt: 1999, currency: "USD" },
      cut: 60
    }
  });
  assert.equal(nested.price, 7.99);
  assert.equal(nested.regular, 19.99);
  assert.equal(nested.cut, 60);
  assert.equal(nested.currency, "USD");
  assert.equal(nested.shopId, 61);

  const flat = Utils.normalizeHistoryEntry({
    timestamp: "2024-06-27T18:00:00Z",
    shop: { id: 61, name: "Steam" },
    price: { amountInt: 999, currency: "USD" },
    regular: { amountInt: 1999, currency: "USD" },
    cut: 50
  });
  assert.equal(flat.price, 9.99);
  assert.equal(flat.regular, 19.99);
  assert.equal(flat.cut, 50);
});

test("extractRecentSales groups contiguous discounts, ignores non-Steam, splits >21d gaps, and marks current", () => {
  const history = [
    // Non-Steam shop should be ignored
    {
      timestamp: "2024-01-01T10:00:00Z",
      shop: { id: 35, name: "GOG" },
      deal: { price: { amount: 5.0, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 75 }
    },
    // Sale #1 (two contiguous discounted entries before returning to cut=0)
    {
      timestamp: "2024-03-14T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 9.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 50 }
    },
    {
      timestamp: "2024-03-16T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
    },
    {
      timestamp: "2024-03-21T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 19.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 0 }
    },
    // Sale #2
    {
      timestamp: "2024-06-27T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
    },
    // Sale #3 separated by >21 days without explicit cut=0 entry
    {
      timestamp: "2024-09-10T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 9.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 50 }
    },
    {
      timestamp: "2024-09-17T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 19.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 0 }
    },
    // Sale #4 (currently active)
    {
      timestamp: "2024-11-27T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
    }
  ];

  const sales = Utils.extractRecentSales(history, 3, 61);
  assert.equal(sales.length, 3);
  assert.equal(sales[0].isCurrent, true);
  assert.equal(sales[0].price, 7.99);
  assert.equal(sales[0].cut, 60);

  assert.equal(sales[1].isCurrent, false);
  assert.equal(sales[1].price, 9.99);
  assert.equal(sales[1].cut, 50);

  assert.equal(sales[2].isCurrent, false);
  assert.equal(sales[2].price, 7.99);
  assert.equal(sales[2].cut, 60);
});

test("extractRecentSales handles fewer than 3 sales gracefully", () => {
  const history = [
    {
      timestamp: "2024-10-01T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 14.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 25 }
    },
    {
      timestamp: "2024-10-08T17:00:00Z",
      shop: { id: 61, name: "Steam" },
      deal: { price: { amount: 19.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 0 }
    }
  ];
  const sales = Utils.extractRecentSales(history, 3, 61);
  assert.equal(sales.length, 1);
  assert.equal(sales[0].isCurrent, false);
  assert.equal(sales[0].cut, 25);
});

test("extractHistoricalLow reads storelow/v2 and falls back to history", () => {
  const storelow = [
    {
      id: "uuid-1",
      lows: [
        {
          shop: { id: 61, name: "Steam" },
          price: { amount: 7.99, currency: "USD" },
          regular: { amount: 19.99, currency: "USD" },
          cut: 60,
          timestamp: "2023-11-21T18:00:00Z"
        }
      ]
    }
  ];
  const fromStorelow = Utils.extractHistoricalLow(storelow, [], 61);
  assert.equal(fromStorelow.price, 7.99);
  assert.equal(fromStorelow.cut, 60);
  assert.equal(fromStorelow.currency, "USD");

  const fallback = Utils.extractHistoricalLow(
    null,
    [
      {
        timestamp: "2022-12-22T18:00:00Z",
        shop: { id: 61, name: "Steam" },
        deal: { price: { amount: 9.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 50 }
      },
      {
        timestamp: "2023-12-22T18:00:00Z",
        shop: { id: 61, name: "Steam" },
        deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
      }
    ],
    61
  );
  assert.equal(fallback.price, 7.99);
  assert.equal(fallback.cut, 60);
});

test("formatPrice and formatDate format outputs cleanly", () => {
  assert.equal(Utils.formatPrice(7.99, "USD"), "$7.99 USD");
  assert.equal(Utils.formatPrice(248, "TWD"), "NT$ 248");
  assert.equal(Utils.formatPrice(62.5, "HKD"), "HK$ 62.50");
  assert.equal(Utils.formatPrice(1200, "JPY"), "¥1,200");

  const sampleIso = "2024-03-14T17:00:00Z";
  const d = new Date(sampleIso);
  const expectedDate = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
  assert.equal(Utils.formatDate(sampleIso), expectedDate);
  assert.equal(Utils.formatDate("invalid"), "未知日期");
});

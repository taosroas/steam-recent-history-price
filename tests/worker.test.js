"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

async function loadWorker() {
  return import("../worker/src/index.js");
}

function createMemoryCache() {
  const store = new Map();
  return {
    async match(req) {
      const key = typeof req === "string" ? req : req.url;
      const hit = store.get(key);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      const key = typeof req === "string" ? req : req.url;
      store.set(key, res.clone());
    },
    size() {
      return store.size;
    }
  };
}

function createMockCtx() {
  const pending = [];
  return {
    waitUntil(promise) {
      pending.push(Promise.resolve(promise));
    },
    async flush() {
      await Promise.all(pending);
    }
  };
}

function jsonHttpResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

test("GET /health reports configured status accurately", async () => {
  const { handleRequest } = await loadWorker();

  const resMissing = await handleRequest(
    new Request("https://proxy.example.workers.dev/health"),
    {},
    createMockCtx()
  );
  assert.equal(resMissing.status, 200);
  const bodyMissing = await resMissing.json();
  assert.equal(bodyMissing.ok, true);
  assert.equal(bodyMissing.configured, false);

  const resConfigured = await handleRequest(
    new Request("https://proxy.example.workers.dev/health"),
    { ITAD_API_KEY: "test-key" },
    createMockCtx()
  );
  assert.equal(resConfigured.status, 200);
  const bodyConfigured = await resConfigured.json();
  assert.equal(bodyConfigured.ok, true);
  assert.equal(bodyConfigured.configured, true);
});

test("OPTIONS /api/price returns CORS preflight headers", async () => {
  const { handleRequest } = await loadWorker();
  const res = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price", { method: "OPTIONS" }),
    { ALLOWED_ORIGINS: "*" },
    createMockCtx()
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "*");
  assert.match(res.headers.get("Access-Control-Allow-Methods"), /GET/);
});

test("GET /api/price validates appId and country, and rejects missing ITAD_API_KEY", async () => {
  const { handleRequest } = await loadWorker();

  const badApp = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price?appId=abc"),
    { ITAD_API_KEY: "test-key" },
    createMockCtx()
  );
  assert.equal(badApp.status, 400);

  const badCountry = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price?appId=881100&country=USA"),
    { ITAD_API_KEY: "test-key" },
    createMockCtx()
  );
  assert.equal(badCountry.status, 400);

  const noSecret = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price?appId=881100&country=US"),
    {},
    createMockCtx()
  );
  assert.equal(noSecret.status, 503);
  const noSecretBody = await noSecret.json();
  assert.equal(noSecretBody.code, "PROXY_NOT_CONFIGURED");
});

test("GET /api/price fetches ITAD data, caches response, and serves HIT on repeat", async () => {
  const { handleRequest } = await loadWorker();
  const cache = createMemoryCache();
  let fetchCalls = 0;

  const mockFetch = async (url) => {
    fetchCalls += 1;
    if (url.includes("/games/lookup/v1")) {
      return jsonHttpResponse({
        found: true,
        game: { id: "uuid-noita", title: "Noita", slug: "noita" }
      });
    }
    if (url.includes("/games/storelow/v2")) {
      return jsonHttpResponse([
        {
          id: "uuid-noita",
          lows: [
            {
              shop: { id: 61, name: "Steam" },
              price: { amount: 7.99, currency: "USD" },
              regular: { amount: 19.99, currency: "USD" },
              cut: 60,
              timestamp: "2024-03-14T17:00:00Z"
            }
          ]
        }
      ]);
    }
    if (url.includes("/games/history/v2")) {
      return jsonHttpResponse([
        {
          timestamp: "2024-03-14T17:00:00Z",
          shop: { id: 61, name: "Steam" },
          deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
        },
        {
          timestamp: "2024-03-21T17:00:00Z",
          shop: { id: 61, name: "Steam" },
          deal: { price: { amount: 19.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 0 }
        },
        {
          timestamp: "2024-06-27T17:00:00Z",
          shop: { id: 61, name: "Steam" },
          deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
        },
        {
          timestamp: "2024-07-11T17:00:00Z",
          shop: { id: 61, name: "Steam" },
          deal: { price: { amount: 19.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 0 }
        },
        {
          timestamp: "2024-11-27T17:00:00Z",
          shop: { id: 61, name: "Steam" },
          deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
        }
      ]);
    }
    throw new Error("Unexpected URL: " + url);
  };

  const env = { ITAD_API_KEY: "secret-key", __TEST_CACHE: cache };
  const ctx1 = createMockCtx();
  const res1 = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price?appId=881100&country=US"),
    env,
    ctx1,
    { fetch: mockFetch }
  );
  await ctx1.flush();

  assert.equal(res1.status, 200);
  assert.equal(res1.headers.get("X-Cache"), "MISS");
  assert.equal(fetchCalls, 3);

  const data1 = await res1.json();
  assert.equal(data1.ok, true);
  assert.equal(data1.historicalLow.price, 7.99);
  assert.equal(data1.historicalLow.cut, 60);
  assert.equal(data1.recentSales.length, 3);
  assert.equal(data1.recentSales[0].isCurrent, true);

  // Repeat request (even with cache-busting query param) should hit edge cache
  const ctx2 = createMockCtx();
  const res2 = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price?appId=881100&country=US&junk=123"),
    env,
    ctx2,
    { fetch: mockFetch }
  );
  assert.equal(res2.status, 200);
  assert.equal(res2.headers.get("X-Cache"), "HIT");
  assert.equal(fetchCalls, 3);
});

test("GET /api/price automatically falls back to US when regional country returns empty", async () => {
  const { handleRequest } = await loadWorker();

  const mockFetch = async (url) => {
    if (url.includes("/games/lookup/v1")) {
      return jsonHttpResponse({
        found: true,
        game: { id: "uuid-noita", title: "Noita", slug: "noita" }
      });
    }
    if (url.includes("country=TW")) {
      return jsonHttpResponse([]);
    }
    if (url.includes("country=US") && url.includes("/games/storelow/v2")) {
      return jsonHttpResponse([
        {
          id: "uuid-noita",
          lows: [
            {
              shop: { id: 61, name: "Steam" },
              price: { amount: 7.99, currency: "USD" },
              regular: { amount: 19.99, currency: "USD" },
              cut: 60,
              timestamp: "2024-03-14T17:00:00Z"
            }
          ]
        }
      ]);
    }
    if (url.includes("country=US") && url.includes("/games/history/v2")) {
      return jsonHttpResponse([
        {
          timestamp: "2024-11-27T17:00:00Z",
          shop: { id: 61, name: "Steam" },
          deal: { price: { amount: 7.99, currency: "USD" }, regular: { amount: 19.99, currency: "USD" }, cut: 60 }
        }
      ]);
    }
    throw new Error("Unexpected URL: " + url);
  };

  const res = await handleRequest(
    new Request("https://proxy.example.workers.dev/api/price?appId=881100&country=TW&detectedCurrency=TWD"),
    { ITAD_API_KEY: "secret-key" },
    createMockCtx(),
    { fetch: mockFetch }
  );

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.country, "US");
  assert.equal(body.fallbackFromCountry, "TW");
  assert.equal(body.resolvedCurrency, "USD");
  assert.equal(body.historicalLow.price, 7.99);
});

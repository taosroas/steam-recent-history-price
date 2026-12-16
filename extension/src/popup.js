/* global chrome */
(function () {
  "use strict";

  const modeSelect = document.getElementById("modeSelect");
  const publicPanel = document.getElementById("publicPanel");
  const proxyPanel = document.getElementById("proxyPanel");
  const directPanel = document.getElementById("directPanel");
  const publicInfoBox = document.getElementById("publicInfoBox");

  const savePublicBtn = document.getElementById("savePublicBtn");
  const testPublicBtn = document.getElementById("testPublicBtn");

  const proxyUrlInput = document.getElementById("proxyUrlInput");
  const saveProxyBtn = document.getElementById("saveProxyBtn");
  const testProxyBtn = document.getElementById("testProxyBtn");

  const apiKeyInput = document.getElementById("apiKeyInput");
  const toggleVisBtn = document.getElementById("toggleVisBtn");
  const saveDirectBtn = document.getElementById("saveDirectBtn");
  const testDirectBtn = document.getElementById("testDirectBtn");

  const countrySelect = document.getElementById("countrySelect");
  const clearCacheBtn = document.getElementById("clearCacheBtn");
  const openDemoBtn = document.getElementById("openDemoBtn");
  const statusMsg = document.getElementById("statusMsg");

  let defaultProxyUrl = "";

  function setStatus(text, type) {
    statusMsg.textContent = text || "";
    statusMsg.className = "status-msg" + (type ? ` status-${type}` : "");
  }

  function sendMessage(message) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage(message, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, message: chrome.runtime.lastError.message });
          return;
        }
        resolve(resp || { ok: false, message: "未收到背景服務回應。" });
      });
    });
  }

  function updateModePanels() {
    const mode = modeSelect.value;
    publicPanel.hidden = mode !== "public";
    proxyPanel.hidden = mode !== "proxy";
    directPanel.hidden = mode !== "direct";
  }

  function renderPublicInfo() {
    if (defaultProxyUrl) {
      publicInfoBox.className = "info-box";
      publicInfoBox.textContent = `已內建公共代理伺服器：${defaultProxyUrl}（免填任何金鑰即可使用）。`;
      savePublicBtn.disabled = false;
      testPublicBtn.disabled = false;
    } else {
      publicInfoBox.className = "info-box info-warn";
      publicInfoBox.textContent =
        "此版本尚未綁定預設公共代理網址。若你是開發者，可部署 Cloudflare Worker 後填入 background.js 的 DEFAULT_PROXY_URL；一般使用者請切換為「自訂 Cloudflare Worker」或「直連 ITAD API Key」。";
      savePublicBtn.disabled = false;
      testPublicBtn.disabled = true;
    }
  }

  async function init() {
    const res = await sendMessage({ type: "GET_SETTINGS" });
    if (res && res.ok) {
      defaultProxyUrl = res.defaultProxyUrl || "";
      modeSelect.value = res.connectionMode || (defaultProxyUrl ? "public" : "proxy");
      proxyUrlInput.value = res.proxyUrl || "";
      apiKeyInput.value = res.apiKey || "";
      countrySelect.value = res.countryOverride || "AUTO";
    }
    renderPublicInfo();
    updateModePanels();
  }

  modeSelect.addEventListener("change", () => {
    setStatus("", "");
    updateModePanels();
  });

  toggleVisBtn.addEventListener("click", () => {
    apiKeyInput.type = apiKeyInput.type === "password" ? "text" : "password";
  });

  savePublicBtn.addEventListener("click", async () => {
    savePublicBtn.disabled = true;
    setStatus("正在儲存…", "info");
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: {
        connectionMode: "public",
        countryOverride: countrySelect.value
      }
    });
    savePublicBtn.disabled = false;
    if (res && res.ok) {
      setStatus("已切換為公共代理伺服器模式！", "ok");
    } else {
      setStatus((res && res.message) || "儲存失敗。", "err");
    }
  });

  testPublicBtn.addEventListener("click", async () => {
    testPublicBtn.disabled = true;
    setStatus("正在測試公共代理連線…", "info");
    const res = await sendMessage({
      type: "TEST_CONNECTION",
      payload: { connectionMode: "public" }
    });
    testPublicBtn.disabled = false;
    setStatus(res.message || (res.ok ? "連線成功！" : "連線失敗。"), res.ok ? "ok" : "err");
  });

  saveProxyBtn.addEventListener("click", async () => {
    saveProxyBtn.disabled = true;
    setStatus("正在儲存…", "info");
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: {
        connectionMode: "proxy",
        proxyUrl: proxyUrlInput.value.trim(),
        countryOverride: countrySelect.value
      }
    });
    saveProxyBtn.disabled = false;
    if (res && res.ok) {
      proxyUrlInput.value = res.proxyUrl || "";
      setStatus("已儲存 Worker 代理設定！回到 Steam 商店頁即可使用。", "ok");
    } else {
      setStatus((res && res.message) || "儲存失敗。", "err");
    }
  });

  testProxyBtn.addEventListener("click", async () => {
    const raw = proxyUrlInput.value.trim();
    if (!raw) {
      setStatus("請先輸入 Worker 網址再測試。", "err");
      return;
    }
    testProxyBtn.disabled = true;
    setStatus("正在測試 Worker 代理連線…", "info");
    const res = await sendMessage({
      type: "TEST_CONNECTION",
      payload: { connectionMode: "proxy", proxyUrl: raw }
    });
    testProxyBtn.disabled = false;
    if (res && res.ok) {
      await sendMessage({
        type: "SAVE_SETTINGS",
        payload: {
          connectionMode: "proxy",
          proxyUrl: res.normalizedUrl || raw,
          countryOverride: countrySelect.value
        }
      });
      if (res.normalizedUrl) proxyUrlInput.value = res.normalizedUrl;
      setStatus(res.message || "連線成功並已自動儲存！", "ok");
    } else {
      setStatus((res && res.message) || "連線測試失敗。", "err");
    }
  });

  saveDirectBtn.addEventListener("click", async () => {
    saveDirectBtn.disabled = true;
    setStatus("正在儲存…", "info");
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: {
        connectionMode: "direct",
        apiKey: apiKeyInput.value.trim(),
        countryOverride: countrySelect.value
      }
    });
    saveDirectBtn.disabled = false;
    if (res && res.ok) {
      setStatus("設定已儲存！回到 Steam 商店頁即可使用。", "ok");
    } else {
      setStatus((res && res.message) || "儲存失敗。", "err");
    }
  });

  testDirectBtn.addEventListener("click", async () => {
    const key = apiKeyInput.value.trim();
    if (!key) {
      setStatus("請先輸入 API Key 再測試。", "err");
      return;
    }
    testDirectBtn.disabled = true;
    setStatus("正在測試 ITAD API 連線…", "info");
    const res = await sendMessage({
      type: "TEST_CONNECTION",
      payload: { connectionMode: "direct", apiKey: key }
    });
    testDirectBtn.disabled = false;
    if (res && res.ok) {
      await sendMessage({
        type: "SAVE_SETTINGS",
        payload: {
          connectionMode: "direct",
          apiKey: key,
          countryOverride: countrySelect.value
        }
      });
      setStatus(res.message || "連線成功並已自動儲存！", "ok");
    } else {
      setStatus((res && res.message) || "連線測試失敗。", "err");
    }
  });

  countrySelect.addEventListener("change", async () => {
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: { countryOverride: countrySelect.value }
    });
    if (res && res.ok) {
      setStatus(`地區偏好已更新為 ${res.countryOverride}。`, "ok");
    }
  });

  clearCacheBtn.addEventListener("click", async () => {
    clearCacheBtn.disabled = true;
    const res = await sendMessage({ type: "CLEAR_CACHE" });
    clearCacheBtn.disabled = false;
    if (res && res.ok) {
      setStatus("已清除價格快取。", "ok");
    } else {
      setStatus("清除快取失敗。", "err");
    }
  });

  openDemoBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: "https://store.steampowered.com/app/881100/Noita/" });
  });

  init();
})();

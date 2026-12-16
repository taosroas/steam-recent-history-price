/* global chrome, SteamPricePeekI18n */
(function () {
  "use strict";

  const I18n = globalThis.SteamPricePeekI18n;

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
  const languageSelect = document.getElementById("languageSelect");
  const clearCacheBtn = document.getElementById("clearCacheBtn");
  const openDemoBtn = document.getElementById("openDemoBtn");
  const statusMsg = document.getElementById("statusMsg");

  let defaultProxyUrl = "";
  let currentLocale = I18n.resolveLocale("auto");

  function t(key, params) {
    return I18n.t(currentLocale, key, params);
  }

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
        resolve(resp || { ok: false, message: t("errNoResponse") });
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
      publicInfoBox.textContent = t("publicInfoConfigured", { url: defaultProxyUrl });
      savePublicBtn.disabled = false;
      testPublicBtn.disabled = false;
    } else {
      publicInfoBox.className = "info-box info-warn";
      publicInfoBox.textContent = t("publicInfoMissing");
      savePublicBtn.disabled = false;
      testPublicBtn.disabled = true;
    }
  }

  function setOptionText(selectEl, value, text) {
    const opt = selectEl.querySelector(`option[value="${value}"]`);
    if (opt) opt.textContent = text;
  }

  function applyTranslations(locale) {
    currentLocale = I18n.resolveLocale(locale);
    document.documentElement.lang =
      currentLocale === "zh_TW" ? "zh-Hant" : currentLocale === "zh_CN" ? "zh-Hans" : "en";
    document.title = t("popupDocTitle");

    document.getElementById("popupTitle").textContent = t("popupTitle");
    document.getElementById("popupSubtitle").textContent = t("popupSubtitle");
    document.getElementById("modeLabel").textContent = t("modeLabel");

    setOptionText(modeSelect, "public", t("modeOptPublic"));
    setOptionText(modeSelect, "proxy", t("modeOptProxy"));
    setOptionText(modeSelect, "direct", t("modeOptDirect"));

    savePublicBtn.textContent = t("btnApplyMode");
    testPublicBtn.textContent = t("btnTestConnection");

    document.getElementById("proxyUrlLabel").textContent = t("proxyUrlLabel");
    saveProxyBtn.textContent = t("btnSave");
    testProxyBtn.textContent = t("btnTestConnection");
    document.getElementById("proxyGuideTitle").textContent = t("proxyGuideTitle");
    document.getElementById("proxyGuideStep1Prefix").textContent = t("proxyGuideStep1Prefix");
    document.getElementById("proxyGuideStep1Link").textContent = t("proxyGuideStep1Link");
    document.getElementById("proxyGuideStep1Suffix").textContent = t("proxyGuideStep1Suffix");
    document.getElementById("proxyGuideStep2").textContent = t("proxyGuideStep2");
    document.getElementById("proxyGuideStep3").textContent = t("proxyGuideStep3");

    document.getElementById("apiKeyLabel").textContent = t("apiKeyLabel");
    apiKeyInput.placeholder = t("directPlaceholder");
    toggleVisBtn.title = t("toggleVisTitle");
    saveDirectBtn.textContent = t("btnSave");
    testDirectBtn.textContent = t("btnTestConnection");
    document.getElementById("directGuideTitle").textContent = t("directGuideTitle");
    document.getElementById("directGuideStep1Prefix").textContent = t("directGuideStep1Prefix");
    document.getElementById("directGuideStep1Link").textContent = t("directGuideStep1Link");
    document.getElementById("directGuideStep1Suffix").textContent = t("directGuideStep1Suffix");
    document.getElementById("directGuideStep2").textContent = t("directGuideStep2");
    document.getElementById("directGuideStep3").textContent = t("directGuideStep3");

    document.getElementById("countryLabel").textContent = t("countryLabel");
    const countryCodes = ["AUTO", "US", "TW", "HK", "JP", "CN", "DE", "GB", "CA", "AU", "KR", "SG"];
    for (const code of countryCodes) {
      setOptionText(countrySelect, code, t(`countryOpt${code}`));
    }

    document.getElementById("langLabel").textContent = t("langLabel");
    setOptionText(languageSelect, "auto", t("langOptAuto"));
    setOptionText(languageSelect, "en", t("langOptEn"));
    setOptionText(languageSelect, "zh_TW", t("langOptZhTW"));
    setOptionText(languageSelect, "zh_CN", t("langOptZhCN"));

    clearCacheBtn.textContent = t("btnClearCache");
    openDemoBtn.textContent = t("btnOpenDemo");

    renderPublicInfo();
  }

  async function init() {
    applyTranslations("auto");
    const res = await sendMessage({ type: "GET_SETTINGS" });
    if (res && res.ok) {
      defaultProxyUrl = res.defaultProxyUrl || "";
      modeSelect.value = res.connectionMode || (defaultProxyUrl ? "public" : "proxy");
      proxyUrlInput.value = res.proxyUrl || "";
      apiKeyInput.value = res.apiKey || "";
      countrySelect.value = res.countryOverride || "AUTO";
      languageSelect.value = res.languageOverride || "auto";
      applyTranslations(res.locale || res.languageOverride || "auto");
    }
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
    setStatus(t("statusSaving"), "info");
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: {
        connectionMode: "public",
        countryOverride: countrySelect.value
      }
    });
    savePublicBtn.disabled = false;
    if (res && res.ok) {
      setStatus(t("statusPublicSaved"), "ok");
    } else {
      setStatus((res && res.message) || t("statusSaveFailed"), "err");
    }
  });

  testPublicBtn.addEventListener("click", async () => {
    testPublicBtn.disabled = true;
    setStatus(t("statusTestingPublic"), "info");
    const res = await sendMessage({
      type: "TEST_CONNECTION",
      payload: { connectionMode: "public" }
    });
    testPublicBtn.disabled = false;
    setStatus(
      res.message || (res.ok ? t("testProxyOk") : t("statusTestFailed")),
      res.ok ? "ok" : "err"
    );
  });

  saveProxyBtn.addEventListener("click", async () => {
    saveProxyBtn.disabled = true;
    setStatus(t("statusSaving"), "info");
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
      setStatus(t("statusProxySaved"), "ok");
    } else {
      setStatus((res && res.message) || t("statusSaveFailed"), "err");
    }
  });

  testProxyBtn.addEventListener("click", async () => {
    const raw = proxyUrlInput.value.trim();
    if (!raw) {
      setStatus(t("statusEnterProxyFirst"), "err");
      return;
    }
    testProxyBtn.disabled = true;
    setStatus(t("statusTestingProxy"), "info");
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
      setStatus(res.message || t("statusTestSuccessSaved"), "ok");
    } else {
      setStatus((res && res.message) || t("statusTestFailed"), "err");
    }
  });

  saveDirectBtn.addEventListener("click", async () => {
    saveDirectBtn.disabled = true;
    setStatus(t("statusSaving"), "info");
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
      setStatus(t("statusDirectSaved"), "ok");
    } else {
      setStatus((res && res.message) || t("statusSaveFailed"), "err");
    }
  });

  testDirectBtn.addEventListener("click", async () => {
    const key = apiKeyInput.value.trim();
    if (!key) {
      setStatus(t("statusEnterKeyFirst"), "err");
      return;
    }
    testDirectBtn.disabled = true;
    setStatus(t("statusTestingDirect"), "info");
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
      setStatus(res.message || t("statusTestSuccessSaved"), "ok");
    } else {
      setStatus((res && res.message) || t("statusTestFailed"), "err");
    }
  });

  countrySelect.addEventListener("change", async () => {
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: { countryOverride: countrySelect.value }
    });
    if (res && res.ok) {
      setStatus(t("statusCountryUpdated", { country: res.countryOverride }), "ok");
    }
  });

  languageSelect.addEventListener("change", async () => {
    const res = await sendMessage({
      type: "SAVE_SETTINGS",
      payload: { languageOverride: languageSelect.value }
    });
    if (res && res.ok) {
      applyTranslations(res.locale || res.languageOverride || "auto");
      setStatus(t("statusLangUpdated"), "ok");
    }
  });

  clearCacheBtn.addEventListener("click", async () => {
    clearCacheBtn.disabled = true;
    const res = await sendMessage({ type: "CLEAR_CACHE" });
    clearCacheBtn.disabled = false;
    if (res && res.ok) {
      setStatus(t("statusCacheCleared"), "ok");
    } else {
      setStatus(t("statusCacheClearFailed"), "err");
    }
  });

  openDemoBtn.addEventListener("click", () => {
    chrome.tabs.create({ url: "https://store.steampowered.com/app/881100/Noita/" });
  });

  init();
})();

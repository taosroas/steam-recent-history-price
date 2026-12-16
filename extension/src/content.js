/* global chrome, SteamPricePeekUtils, SteamPricePeekI18n */
(function () {
  "use strict";

  const Utils = globalThis.SteamPricePeekUtils;
  const I18n = globalThis.SteamPricePeekI18n;
  if (!Utils || !I18n) return;

  const TRIGGER_ATTR = "data-spp-bound";
  const POPOVER_ID = "spp-popover";
  const DEPLOY_GUIDE_URL =
    "https://github.com/taosroas/steam-recent-history-price#%E4%B8%80%E9%8D%B5%E9%83%A8%E7%BD%B2%E8%87%AA%E5%B7%B1%E7%9A%84-cloudflare-worker";

  let currentLocale = I18n.resolveLocale("auto");
  let activeTrigger = null;
  let activeMeta = null;
  let activeData = null;
  let popoverEl = null;
  let requestCounter = 0;

  function t(key, params) {
    return I18n.t(currentLocale, key, params);
  }

  function formatDisplayDate(dateLabel) {
    if (!dateLabel || dateLabel === "未知日期") {
      return t("unknownDate");
    }
    return dateLabel;
  }

  function sendMessage(message) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              code: "RUNTIME_ERROR",
              message: chrome.runtime.lastError.message || t("errCommFailed")
            });
            return;
          }
          resolve(resp || { ok: false, code: "EMPTY_RESPONSE", message: t("errNoResponse") });
        });
      } catch (err) {
        resolve({
          ok: false,
          code: "RUNTIME_ERROR",
          message: err && err.message ? err.message : t("errCommFailed")
        });
      }
    });
  }

  async function syncLocaleFromSettings() {
    const res = await sendMessage({ type: "GET_SETTINGS" });
    if (res && res.ok && res.locale) {
      updateLocale(res.locale);
    }
  }

  function updateLocale(nextLocale) {
    const resolved = I18n.resolveLocale(nextLocale);
    if (resolved === currentLocale) return;
    currentLocale = resolved;

    const boundTriggers = document.querySelectorAll(`[${TRIGGER_ATTR}="1"]`);
    for (const el of boundTriggers) {
      el.title = t("triggerTooltip");
    }
    if (popoverEl) {
      popoverEl.setAttribute("aria-label", t("dialogLabel"));
      if (!popoverEl.hidden && activeMeta && activeData) {
        renderData(activeMeta, activeData);
      }
    }
  }

  function isFreePriceBox(el) {
    const dataPrice = el.getAttribute("data-price-final");
    const text = (el.textContent || "").trim();
    if (dataPrice === "0") {
      return true;
    }
    if ((/免費|免费|free/i.test(text)) && !/[1-9]/.test(text)) {
      return true;
    }
    return false;
  }

  function getMetaCurrency() {
    const meta = document.querySelector('meta[itemprop="priceCurrency"]');
    return meta ? meta.getAttribute("content") : null;
  }

  function getJsonLdCurrency() {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent || "");
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          const offers = item.offers;
          if (offers && typeof offers === "object") {
            const firstOffer = Array.isArray(offers) ? offers[0] : offers;
            if (firstOffer && typeof firstOffer.priceCurrency === "string") {
              return firstOffer.priceCurrency;
            }
          }
        }
      } catch (_) {
        // Ignore malformed JSON-LD blocks
      }
    }
    return null;
  }

  function parseNumericPrice(priceEl) {
    const dataPriceFinal = priceEl.getAttribute("data-price-final");
    if (dataPriceFinal && /^\d+$/.test(dataPriceFinal)) {
      return Number(dataPriceFinal) / 100;
    }
    const finalEl = priceEl.querySelector(".discount_final_price") || priceEl;
    const raw = (finalEl.textContent || "").replace(/,/g, "");
    const match = raw.match(/(\d+(?:\.\d+)?)/);
    return match ? Number(match[1]) : null;
  }

  function extractPurchaseMeta(priceEl) {
    const appId = Utils.extractSteamAppId(window.location.href);
    const block = priceEl.closest(".game_area_purchase_game");
    let editionTitle = "";
    let isBundle = false;
    let bundleId = null;

    if (block) {
      const h1 = block.querySelector("h1");
      if (h1) {
        editionTitle = (h1.textContent || "")
          .replace(/^(購買|购买|Buy)\s+/i, "")
          .trim();
      }
      const bundleInput = block.querySelector('input[name="bundleid"]');
      if (bundleInput && bundleInput.value) {
        isBundle = true;
        bundleId = bundleInput.value.trim();
      } else {
        const bundleLink = block.querySelector('a[href*="/bundle/"]');
        if (bundleLink) {
          const m = (bundleLink.getAttribute("href") || "").match(/\/bundle\/(\d+)/i);
          if (m) {
            isBundle = true;
            bundleId = m[1];
          }
        } else if (block.classList.contains("bundle_hidden_by_default")) {
          isBundle = true;
        }
      }
    }

    const priceText = (priceEl.textContent || "").trim();
    const detectedCurrency = Utils.detectPageCurrency({
      metaCurrency: getMetaCurrency(),
      jsonLdCurrency: getJsonLdCurrency(),
      priceText,
      htmlLang: document.documentElement.lang || ""
    });

    return {
      appId,
      editionTitle,
      isBundle,
      bundleId,
      detectedCurrency,
      currentPriceAmount: parseNumericPrice(priceEl)
    };
  }

  function createEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function ensurePopover() {
    if (popoverEl && document.body.contains(popoverEl)) {
      return popoverEl;
    }
    popoverEl = document.createElement("div");
    popoverEl.id = POPOVER_ID;
    popoverEl.className = "spp-popover";
    popoverEl.setAttribute("role", "dialog");
    popoverEl.setAttribute("aria-label", t("dialogLabel"));
    popoverEl.hidden = true;
    popoverEl.addEventListener("click", (e) => {
      e.stopPropagation();
    });
    document.body.appendChild(popoverEl);
    return popoverEl;
  }

  function positionPopover() {
    if (!popoverEl || popoverEl.hidden || !activeTrigger) return;
    const rect = activeTrigger.getBoundingClientRect();
    const popWidth = Math.min(350, window.innerWidth - 24);
    popoverEl.style.width = `${popWidth}px`;

    let left = rect.right + window.scrollX - popWidth;
    const minLeft = window.scrollX + 12;
    const maxLeft = window.scrollX + window.innerWidth - popWidth - 12;
    if (left < minLeft) left = minLeft;
    if (left > maxLeft) left = maxLeft;

    let top = rect.bottom + window.scrollY + 8;
    const popHeight = popoverEl.offsetHeight || 260;
    const viewportBottom = window.scrollY + window.innerHeight - 12;
    if (top + popHeight > viewportBottom && rect.top - 8 - popHeight > window.scrollY) {
      top = rect.top + window.scrollY - popHeight - 8;
    }

    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }

  function closePopover() {
    if (activeTrigger) {
      activeTrigger.classList.remove("spp-open");
      activeTrigger.setAttribute("aria-expanded", "false");
    }
    if (popoverEl) {
      popoverEl.hidden = true;
    }
    activeTrigger = null;
    activeMeta = null;
    activeData = null;
  }

  function buildHeader(titleText, currencyBadgeText, onRefresh) {
    const header = createEl("div", "spp-header");
    const titleWrap = createEl("div", "spp-title-wrap");
    titleWrap.appendChild(createEl("span", "spp-title", titleText));
    if (currencyBadgeText) {
      titleWrap.appendChild(createEl("span", "spp-badge spp-badge-currency", currencyBadgeText));
    }
    header.appendChild(titleWrap);

    if (typeof onRefresh === "function") {
      const refreshBtn = createEl("button", "spp-icon-btn", "↻");
      refreshBtn.type = "button";
      refreshBtn.title = t("refreshTitle");
      refreshBtn.setAttribute("aria-label", t("refreshTitle"));
      refreshBtn.addEventListener("click", onRefresh);
      header.appendChild(refreshBtn);
    }
    return header;
  }

  function renderLoading(meta) {
    activeData = null;
    const pop = ensurePopover();
    pop.textContent = "";
    pop.appendChild(buildHeader(t("headerTitle"), meta.detectedCurrency));
    const body = createEl("div", "spp-state-box");
    body.appendChild(createEl("div", "spp-spinner"));
    body.appendChild(createEl("div", "spp-state-text", t("loadingText")));
    pop.appendChild(body);
    positionPopover();
  }

  function renderSetup(meta, errorMsg, initialTab) {
    activeData = null;
    const pop = ensurePopover();
    pop.textContent = "";
    pop.appendChild(buildHeader(t("setupHeaderTitle"), t("setupHeaderBadge")));

    const wrap = createEl("div", "spp-setup");
    if (errorMsg) {
      wrap.appendChild(createEl("div", "spp-alert-error", errorMsg));
    }

    let currentTab = initialTab === "direct" ? "direct" : "proxy";

    const tabs = createEl("div", "spp-tabs");
    const proxyTabBtn = createEl("button", "spp-tab", t("tabProxy"));
    proxyTabBtn.type = "button";
    const directTabBtn = createEl("button", "spp-tab", t("tabDirect"));
    directTabBtn.type = "button";
    tabs.appendChild(proxyTabBtn);
    tabs.appendChild(directTabBtn);
    wrap.appendChild(tabs);

    const panel = createEl("div", "spp-tab-panel");
    wrap.appendChild(panel);
    pop.appendChild(wrap);

    function renderPanel() {
      panel.textContent = "";
      proxyTabBtn.classList.toggle("spp-tab-active", currentTab === "proxy");
      directTabBtn.classList.toggle("spp-tab-active", currentTab === "direct");

      const statusEl = createEl("div", "spp-inline-status");

      if (currentTab === "proxy") {
        panel.appendChild(createEl("p", "spp-setup-desc", t("proxySetupDesc")));
        const linkRow = createEl("div", "spp-setup-links");
        const deployLink = createEl("a", "spp-link", t("proxyDeployLink"));
        deployLink.href = DEPLOY_GUIDE_URL;
        deployLink.target = "_blank";
        deployLink.rel = "noopener noreferrer";
        linkRow.appendChild(deployLink);
        panel.appendChild(linkRow);

        const row = createEl("div", "spp-setup-row");
        const urlInput = document.createElement("input");
        urlInput.type = "url";
        urlInput.className = "spp-input";
        urlInput.placeholder = t("proxyPlaceholder");
        urlInput.autocomplete = "off";

        const saveBtn = createEl("button", "spp-btn-primary", t("saveAndQuery"));
        saveBtn.type = "button";

        async function submitProxy() {
          const normalized = Utils.normalizeProxyUrl(urlInput.value);
          if (!normalized) {
            statusEl.textContent = t("invalidProxyUrl");
            statusEl.className = "spp-inline-status spp-text-error";
            return;
          }
          saveBtn.disabled = true;
          saveBtn.textContent = t("saving");
          const saved = await sendMessage({
            type: "SAVE_SETTINGS",
            payload: { connectionMode: "proxy", proxyUrl: normalized }
          });
          if (!saved || !saved.ok) {
            saveBtn.disabled = false;
            saveBtn.textContent = t("saveAndQuery");
            statusEl.textContent = (saved && saved.message) || t("saveFailed");
            statusEl.className = "spp-inline-status spp-text-error";
            return;
          }
          if (activeMeta) {
            await loadAndRender(activeMeta, true);
          }
        }

        saveBtn.addEventListener("click", submitProxy);
        urlInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitProxy();
          }
        });

        row.appendChild(urlInput);
        row.appendChild(saveBtn);
        panel.appendChild(row);
        panel.appendChild(statusEl);
      } else {
        panel.appendChild(createEl("p", "spp-setup-desc", t("directSetupDesc")));
        const linkRow = createEl("div", "spp-setup-links");
        const link = createEl("a", "spp-link", t("directKeyLink"));
        link.href = "https://isthereanydeal.com/apps/my/";
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        linkRow.appendChild(link);
        panel.appendChild(linkRow);

        const row = createEl("div", "spp-setup-row");
        const keyInput = document.createElement("input");
        keyInput.type = "password";
        keyInput.className = "spp-input";
        keyInput.placeholder = t("directPlaceholder");
        keyInput.autocomplete = "off";

        const saveBtn = createEl("button", "spp-btn-primary", t("saveAndQuery"));
        saveBtn.type = "button";

        async function submitKey() {
          const key = keyInput.value.trim();
          if (!key) {
            statusEl.textContent = t("emptyApiKey");
            statusEl.className = "spp-inline-status spp-text-error";
            return;
          }
          saveBtn.disabled = true;
          saveBtn.textContent = t("saving");
          const saved = await sendMessage({
            type: "SAVE_SETTINGS",
            payload: { connectionMode: "direct", apiKey: key }
          });
          if (!saved || !saved.ok) {
            saveBtn.disabled = false;
            saveBtn.textContent = t("saveAndQuery");
            statusEl.textContent = (saved && saved.message) || t("saveFailed");
            statusEl.className = "spp-inline-status spp-text-error";
            return;
          }
          if (activeMeta) {
            await loadAndRender(activeMeta, true);
          }
        }

        saveBtn.addEventListener("click", submitKey);
        keyInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitKey();
          }
        });

        row.appendChild(keyInput);
        row.appendChild(saveBtn);
        panel.appendChild(row);
        panel.appendChild(statusEl);
      }

      positionPopover();
    }

    proxyTabBtn.addEventListener("click", () => {
      currentTab = "proxy";
      renderPanel();
    });
    directTabBtn.addEventListener("click", () => {
      currentTab = "direct";
      renderPanel();
    });

    renderPanel();
  }

  function renderError(meta, res) {
    activeData = null;
    const pop = ensurePopover();
    pop.textContent = "";
    pop.appendChild(
      buildHeader(t("headerTitle"), meta.detectedCurrency, () => loadAndRender(meta, true))
    );
    const box = createEl("div", "spp-state-box");
    box.appendChild(createEl("div", "spp-alert-error", res.message || t("fetchErrorFallback")));

    const retryBtn = createEl("button", "spp-btn-secondary", t("retryBtn"));
    retryBtn.type = "button";
    retryBtn.addEventListener("click", () => loadAndRender(meta, true));
    box.appendChild(retryBtn);

    const footer = buildFooter(meta, null);
    pop.appendChild(box);
    pop.appendChild(footer);
    positionPopover();
  }

  function buildFooter(meta, data) {
    const footer = createEl("div", "spp-footer");
    footer.appendChild(createEl("span", "spp-source", t("sourceFooter")));

    const links = createEl("div", "spp-footer-links");
    const steamDbUrl =
      meta.isBundle && meta.bundleId
        ? `https://steamdb.info/bundle/${meta.bundleId}/`
        : `https://steamdb.info/app/${meta.appId}/`;
    const steamDbLink = createEl("a", "spp-link", "SteamDB ↗");
    steamDbLink.href = steamDbUrl;
    steamDbLink.target = "_blank";
    steamDbLink.rel = "noopener noreferrer";
    links.appendChild(steamDbLink);

    if (data && data.game && data.game.slug) {
      const itadLink = createEl("a", "spp-link", "ITAD ↗");
      itadLink.href = `https://isthereanydeal.com/game/${encodeURIComponent(data.game.slug)}/info/`;
      itadLink.target = "_blank";
      itadLink.rel = "noopener noreferrer";
      links.appendChild(itadLink);
    }

    footer.appendChild(links);
    return footer;
  }

  function renderData(meta, data) {
    activeData = data;
    const pop = ensurePopover();
    pop.textContent = "";

    const currencyBadge =
      data.fallbackFromCountry && data.resolvedCurrency !== data.detectedCurrency
        ? t("currencyFallbackBadge", { from: data.detectedCurrency, to: data.resolvedCurrency })
        : data.resolvedCurrency || meta.detectedCurrency;

    pop.appendChild(
      buildHeader(t("headerTitle"), currencyBadge, () => loadAndRender(meta, true))
    );

    if (data.matchedType === "base_fallback") {
      pop.appendChild(createEl("div", "spp-note", t("bundleFallbackNote")));
    }

    const lowSection = createEl("div", "spp-section");
    lowSection.appendChild(createEl("div", "spp-section-label", t("historicalLowLabel")));

    if (data.historicalLow) {
      const low = data.historicalLow;
      const lowCard = createEl("div", "spp-low-card");

      const topRow = createEl("div", "spp-low-main");
      topRow.appendChild(
        createEl("span", "spp-low-price", Utils.formatPrice(low.price, low.currency))
      );
      if (low.cut > 0) {
        topRow.appendChild(createEl("span", "spp-discount-pill", `-${low.cut}%`));
      }
      lowCard.appendChild(topRow);

      const subRow = createEl("div", "spp-low-meta");
      subRow.appendChild(
        createEl("span", "spp-date", t("reachedDate", { date: formatDisplayDate(low.dateLabel) }))
      );

      const sameCurrency =
        meta.currentPriceAmount !== null &&
        low.currency &&
        meta.detectedCurrency &&
        low.currency.toUpperCase() === meta.detectedCurrency.toUpperCase();
      if (sameCurrency && meta.currentPriceAmount <= low.price + 0.01) {
        subRow.appendChild(createEl("span", "spp-tag-match", t("allTimeLowNow")));
      }
      lowCard.appendChild(subRow);
      lowSection.appendChild(lowCard);
    } else {
      lowSection.appendChild(createEl("div", "spp-empty", t("noHistoricalLow")));
    }
    pop.appendChild(lowSection);

    const salesSection = createEl("div", "spp-section");
    salesSection.appendChild(createEl("div", "spp-section-label", t("recentSalesLabel")));

    const sales = Array.isArray(data.recentSales) ? data.recentSales : [];
    if (sales.length > 0) {
      const list = createEl("ul", "spp-sales-list");
      for (const sale of sales) {
        const li = createEl("li", "spp-sale-row");

        const left = createEl("div", "spp-sale-left");
        left.appendChild(createEl("span", "spp-sale-date", formatDisplayDate(sale.dateLabel)));
        if (sale.isCurrent) {
          left.appendChild(createEl("span", "spp-tag-current", t("activeNowTag")));
        }
        li.appendChild(left);

        const right = createEl("div", "spp-sale-right");
        if (sale.cut > 0) {
          right.appendChild(createEl("span", "spp-discount-pill spp-pill-sm", `-${sale.cut}%`));
        }
        right.appendChild(
          createEl("span", "spp-sale-price", Utils.formatPrice(sale.price, sale.currency))
        );
        li.appendChild(right);
        list.appendChild(li);
      }
      salesSection.appendChild(list);
    } else {
      salesSection.appendChild(createEl("div", "spp-empty", t("noRecentSales")));
    }
    pop.appendChild(salesSection);

    pop.appendChild(buildFooter(meta, data));
    positionPopover();
  }

  async function loadAndRender(meta, forceRefresh) {
    const reqId = ++requestCounter;
    renderLoading(meta);

    const res = await sendMessage({
      type: "FETCH_PRICE_HISTORY",
      payload: {
        appId: meta.appId,
        editionTitle: meta.editionTitle,
        isBundle: meta.isBundle,
        detectedCurrency: meta.detectedCurrency,
        forceRefresh: Boolean(forceRefresh)
      }
    });

    if (reqId !== requestCounter || !popoverEl || popoverEl.hidden) {
      return;
    }

    if (!res || !res.ok) {
      if (
        res &&
        (res.code === "NOT_CONFIGURED" ||
          res.code === "NO_API_KEY" ||
          res.code === "INVALID_API_KEY")
      ) {
        const initialTab = res.code === "INVALID_API_KEY" ? "direct" : "proxy";
        const errMsg = res.code === "INVALID_API_KEY" ? res.message : null;
        renderSetup(meta, errMsg, initialTab);
      } else {
        renderError(meta, res || {});
      }
      return;
    }

    renderData(meta, res);
  }

  function handleTriggerActivate(triggerEl, event) {
    event.preventDefault();
    event.stopPropagation();

    const pop = ensurePopover();
    if (activeTrigger === triggerEl && !pop.hidden) {
      closePopover();
      return;
    }

    if (activeTrigger) {
      activeTrigger.classList.remove("spp-open");
      activeTrigger.setAttribute("aria-expanded", "false");
    }

    activeTrigger = triggerEl;
    activeMeta = extractPurchaseMeta(triggerEl);
    activeTrigger.classList.add("spp-open");
    activeTrigger.setAttribute("aria-expanded", "true");
    pop.hidden = false;

    loadAndRender(activeMeta, false);
  }

  function bindPriceBox(el) {
    if (!el || el.getAttribute(TRIGGER_ATTR) === "1") return;
    if (isFreePriceBox(el)) return;

    el.setAttribute(TRIGGER_ATTR, "1");
    el.classList.add("spp-price-trigger");
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-expanded", "false");
    el.title = t("triggerTooltip");

    const caret = createEl("span", "spp-caret", "▾");
    caret.setAttribute("aria-hidden", "true");
    el.appendChild(caret);

    el.addEventListener("click", (e) => handleTriggerActivate(el, e));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        handleTriggerActivate(el, e);
      }
    });
  }

  function scanAndBind() {
    const selectors = [
      ".game_purchase_action_bg .game_purchase_price.price",
      ".game_purchase_action_bg .discount_block.game_purchase_discount"
    ];
    const nodes = document.querySelectorAll(selectors.join(", "));
    for (const node of nodes) {
      bindPriceBox(node);
    }
  }

  function initGlobalListeners() {
    document.addEventListener("click", (e) => {
      if (!popoverEl || popoverEl.hidden) return;
      const target = e.target;
      if (popoverEl.contains(target)) return;
      if (activeTrigger && activeTrigger.contains(target)) return;
      closePopover();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && popoverEl && !popoverEl.hidden) {
        closePopover();
      }
    });

    window.addEventListener("resize", () => {
      if (popoverEl && !popoverEl.hidden) {
        positionPopover();
      }
    });

    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "sync" && changes.languageOverride) {
          updateLocale(changes.languageOverride.newValue || "auto");
        }
      });
    }
  }

  function init() {
    if (!Utils.extractSteamAppId(window.location.href)) return;
    syncLocaleFromSettings();
    scanAndBind();
    initGlobalListeners();

    const purchaseRoot = document.getElementById("game_area_purchase") || document.body;
    const observer = new MutationObserver(() => {
      scanAndBind();
    });
    observer.observe(purchaseRoot, { childList: true, subtree: true });
  }

  init();
})();

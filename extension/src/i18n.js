(function (root) {
  "use strict";

  const SUPPORTED_LOCALES = ["en", "zh_TW", "zh_CN"];

  function detectBrowserLanguage() {
    try {
      if (
        typeof chrome !== "undefined" &&
        chrome.i18n &&
        typeof chrome.i18n.getUILanguage === "function"
      ) {
        const uiLang = chrome.i18n.getUILanguage();
        if (uiLang) return uiLang;
      }
    } catch (_) {
      // Ignore outside Chrome extension context
    }
    if (typeof navigator !== "undefined") {
      if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
        return navigator.languages[0];
      }
      if (navigator.language) return navigator.language;
    }
    return "en";
  }

  function resolveLocale(preferredLocale, browserLang) {
    if (typeof preferredLocale === "string") {
      const trimmed = preferredLocale.trim();
      if (SUPPORTED_LOCALES.includes(trimmed)) {
        return trimmed;
      }
    }

    const raw = (typeof browserLang === "string" && browserLang.trim()) || detectBrowserLanguage();
    const norm = String(raw || "en").trim().toLowerCase().replace(/_/g, "-");

    if (norm.startsWith("zh")) {
      if (/(^|-)tw($|-)|(^|-)hk($|-)|(^|-)mo($|-)|hant/.test(norm)) {
        return "zh_TW";
      }
      return "zh_CN";
    }
    return "en";
  }

  const MESSAGES = {
    en: {
      // Content script popover
      triggerTooltip: "Click to view Steam historical low and last 3 sales",
      dialogLabel: "Steam Price History",
      headerTitle: "Steam Price History",
      refreshTitle: "Force refresh price data",
      loadingText: "Fetching Steam historical low and sale history...",
      setupHeaderTitle: "Initial Setup",
      setupHeaderBadge: "Connection",
      tabProxy: "Worker Proxy (Recommended)",
      tabDirect: "Own ITAD API Key",
      proxySetupDesc: "Enter a Cloudflare Worker proxy URL deployed by you or a friend for zero-key lookups:",
      proxyDeployLink: "Open GitHub One-Click Worker Guide ↗",
      proxyPlaceholder: "https://xxx.workers.dev",
      saveAndQuery: "Save & Query",
      saving: "Saving...",
      invalidProxyUrl: "Please enter a valid https:// Worker URL.",
      saveFailed: "Failed to save settings.",
      directSetupDesc: "Or paste your own free IsThereAnyDeal API Key directly:",
      directKeyLink: "Get a free ITAD API Key ↗",
      directPlaceholder: "Paste ITAD API Key...",
      emptyApiKey: "Please enter an API Key first.",
      retryBtn: "Retry",
      fetchErrorFallback: "Failed to load price history.",
      sourceFooter: "Source: IsThereAnyDeal (Steam)",
      currencyFallbackBadge: "Page {from} → {to}",
      bundleFallbackNote: "This item is a bundle; showing Steam price history for the base game.",
      historicalLowLabel: "Historical Low",
      reachedDate: "Reached: {date}",
      allTimeLowNow: "✨ All-time low now",
      noHistoricalLow: "No Steam historical low data found",
      recentSalesLabel: "Last 3 Sales",
      activeNowTag: "Active",
      noRecentSales: "No recent Steam sale records",
      unknownDate: "Unknown date",

      // Popup UI
      popupDocTitle: "Steam Recent History Price Settings",
      popupTitle: "Steam Recent History Price",
      popupSubtitle: "Click black Steam price boxes for historical low & last 3 sales",
      langLabel: "Language",
      langOptAuto: "Auto (System Language)",
      langOptEn: "English",
      langOptZhTW: "繁體中文",
      langOptZhCN: "简体中文",
      modeLabel: "Connection Mode",
      modeOptPublic: "Public Proxy Server (Zero Config, Out of the Box)",
      modeOptProxy: "Custom Cloudflare Worker (One-Click Deploy)",
      modeOptDirect: "Direct IsThereAnyDeal API Key",
      publicInfoConfigured: "Built-in public proxy active: {url} (ready to use without any API key).",
      publicInfoMissing: "No default public proxy URL is bundled in this build. Developers can set DEFAULT_PROXY_URL in background.js; users can switch to Custom Cloudflare Worker or Direct ITAD API Key.",
      btnApplyMode: "Use This Mode",
      btnTestConnection: "Test Connection",
      btnSave: "Save",
      proxyUrlLabel: "Worker Proxy URL",
      proxyGuideTitle: "Want to deploy a free proxy to share with friends?",
      proxyGuideStep1Prefix: "Click ",
      proxyGuideStep1Link: "Deploy to Cloudflare Workers ↗",
      proxyGuideStep1Suffix: " to deploy in one click",
      proxyGuideStep2: "Add your free ITAD API Key as a Secret (ITAD_API_KEY) in Cloudflare",
      proxyGuideStep3: "Paste the generated *.workers.dev URL above",
      apiKeyLabel: "IsThereAnyDeal API Key (Free)",
      toggleVisTitle: "Show/Hide API Key",
      directGuideTitle: "How to get a free API Key (~1 min):",
      directGuideStep1Prefix: "Go to ",
      directGuideStep1Link: "ITAD Apps Page ↗",
      directGuideStep1Suffix: " and sign in for free",
      directGuideStep2: "Click Register App and create an app name",
      directGuideStep3: "Copy the generated API Key, paste above, and click Save",
      countryLabel: "Region / Currency Preference",
      countryOptAUTO: "AUTO — Auto-detect Steam page currency (Default)",
      countryOptUS: "US — US Dollar (USD)",
      countryOptTW: "TW — New Taiwan Dollar (TWD, falls back to USD)",
      countryOptHK: "HK — Hong Kong Dollar (HKD, falls back to USD)",
      countryOptJP: "JP — Japanese Yen (JPY)",
      countryOptCN: "CN — Chinese Yuan (CNY)",
      countryOptDE: "EU — Euro (EUR)",
      countryOptGB: "GB — British Pound (GBP)",
      countryOptCA: "CA — Canadian Dollar (CAD)",
      countryOptAU: "AU — Australian Dollar (AUD)",
      countryOptKR: "KR — South Korean Won (KRW)",
      countryOptSG: "SG — Singapore Dollar (SGD)",
      btnClearCache: "Clear Cache",
      btnOpenDemo: "Open Steam Demo (Noita) ↗",
      statusSaving: "Saving...",
      statusPublicSaved: "Switched to Public Proxy mode!",
      statusProxySaved: "Worker proxy saved! Ready to use on Steam store pages.",
      statusDirectSaved: "Settings saved! Ready to use on Steam store pages.",
      statusSaveFailed: "Failed to save settings.",
      statusEnterProxyFirst: "Please enter a Worker URL before testing.",
      statusEnterKeyFirst: "Please enter an API Key before testing.",
      statusTestingPublic: "Testing public proxy connection...",
      statusTestingProxy: "Testing Worker proxy connection...",
      statusTestingDirect: "Testing ITAD API connection...",
      statusTestSuccessSaved: "Connected and saved automatically!",
      statusTestFailed: "Connection test failed.",
      statusCountryUpdated: "Region preference updated to {country}.",
      statusLangUpdated: "Language updated.",
      statusCacheCleared: "Price cache cleared.",
      statusCacheClearFailed: "Failed to clear cache.",

      // Background messages & error codes
      errNoResponse: "No response received.",
      errCommFailed: "Extension communication failed. Please reload the page.",
      errInvalidMsg: "Invalid message format.",
      errUnknownType: "Unknown action type.",
      errNetwork: "Network error: {detail}",
      errInvalidProxyUrlFormat: "Invalid proxy URL format. Please enter a valid https:// URL.",
      errInvalidApiKey: "ITAD API Key is invalid or expired. Please check your settings.",
      errRateLimited: "Too many requests (429). Please wait a few seconds and try again.",
      errApiHttp: "ITAD server returned an error (HTTP {status}).",
      errNoAppId: "Unable to identify the Steam AppID for this product.",
      errNotFound: "No price history found for this game on IsThereAnyDeal.",
      errProxyNotConfigured: "Proxy server does not have ITAD_API_KEY Secret configured.",
      errProxyHttp: "Proxy server returned an error (HTTP {status}).",
      errProxyBadJson: "Proxy server returned an unexpected response.",
      errUpstreamAuth: "The proxy server's ITAD API Key is invalid or expired.",
      errUpstream: "Upstream IsThereAnyDeal error.",
      errUpstreamNetwork: "Proxy server failed to reach IsThereAnyDeal.",
      errNotConfigured: "Connection mode is not configured (Proxy URL or ITAD API Key).",
      errNoApiKey: "IsThereAnyDeal API Key is not configured.",
      testEmptyKey: "Please enter an API Key first.",
      testInvalidKeyHttp: "Invalid API Key (HTTP {status}). Please check you copied the full key.",
      testRateLimited: "Too many requests (429). Please test again shortly.",
      testApiHttpFail: "Connection test failed (HTTP {status}).",
      testApiOk: "Connected! IsThereAnyDeal API access verified.",
      testProxyConnectFail: "Unable to connect to proxy server (HTTP {status}).",
      testProxyInvalidTarget: "This URL is not a valid Steam Recent History Price proxy.",
      testProxyMissingSecret: "Connected to Worker, but ITAD_API_KEY Secret is not configured yet.",
      testProxyOk: "Proxy server connected and ready!",
      testPublicNotBundled: "No default public proxy URL is bundled. Please use Custom Worker or ITAD API Key."
    },

    zh_TW: {
      triggerTooltip: "點擊查看 Steam 歷史新低與最近三次特價",
      dialogLabel: "Steam 價格歷史",
      headerTitle: "Steam 價格紀錄",
      refreshTitle: "強制重新整理價格資料",
      loadingText: "正在查詢 Steam 史低與特價紀錄…",
      setupHeaderTitle: "首次使用設定",
      setupHeaderBadge: "選擇連線方式",
      tabProxy: "Worker 代理（推薦分享用）",
      tabDirect: "自備 ITAD API Key",
      proxySetupDesc: "填入你或朋友一鍵部署的 Cloudflare Worker 代理網址，之後使用免再填寫 API Key：",
      proxyDeployLink: "前往 GitHub 一鍵部署 Worker 指南 ↗",
      proxyPlaceholder: "https://xxx.workers.dev",
      saveAndQuery: "儲存並查詢",
      saving: "儲存中…",
      invalidProxyUrl: "請輸入有效的 https:// Worker 網址。",
      saveFailed: "儲存失敗。",
      directSetupDesc: "若不想架設 Worker，也可直接貼上個人的免費 IsThereAnyDeal API Key：",
      directKeyLink: "前往 IsThereAnyDeal 申請免費 API Key ↗",
      directPlaceholder: "貼上 ITAD API Key…",
      emptyApiKey: "請先輸入 API Key。",
      retryBtn: "重試查詢",
      fetchErrorFallback: "查詢價格紀錄失敗。",
      sourceFooter: "資料來源：IsThereAnyDeal (Steam)",
      currencyFallbackBadge: "頁面 {from} → 顯示 {to}",
      bundleFallbackNote: "此項目為組合包，以下顯示遊戲本體之 Steam 價格紀錄。",
      historicalLowLabel: "歷史新低",
      reachedDate: "達成日：{date}",
      allTimeLowNow: "✨ 目前即史低",
      noHistoricalLow: "查無 Steam 歷史低價資料",
      recentSalesLabel: "最近 3 次特價",
      activeNowTag: "目前",
      noRecentSales: "近期尚無 Steam 特價紀錄",
      unknownDate: "未知日期",

      popupDocTitle: "Steam 價錢歷史速覽設定",
      popupTitle: "Steam 價錢歷史速覽",
      popupSubtitle: "點擊 Steam 黑色價錢查看史低與近 3 次特價",
      langLabel: "介面語言",
      langOptAuto: "自動偵測系統語言（預設）",
      langOptEn: "English",
      langOptZhTW: "繁體中文",
      langOptZhCN: "简体中文",
      modeLabel: "連線模式",
      modeOptPublic: "公共代理伺服器（免設定，開箱即用）",
      modeOptProxy: "自訂 Cloudflare Worker（一鍵部署）",
      modeOptDirect: "直連 IsThereAnyDeal API Key",
      publicInfoConfigured: "已內建公共代理伺服器：{url}（免填任何金鑰即可使用）。",
      publicInfoMissing: "此版本尚未綁定預設公共代理網址。若你是開發者，可部署 Cloudflare Worker 後填入 background.js 的 DEFAULT_PROXY_URL；一般使用者請切換為「自訂 Cloudflare Worker」或「直連 ITAD API Key」。",
      btnApplyMode: "套用此模式",
      btnTestConnection: "測試連線",
      btnSave: "儲存",
      proxyUrlLabel: "Worker 代理網址",
      proxyGuideTitle: "想自己架免費代理給朋友一鍵使用？",
      proxyGuideStep1Prefix: "點此 ",
      proxyGuideStep1Link: "Deploy to Cloudflare Workers ↗",
      proxyGuideStep1Suffix: " 一鍵部署",
      proxyGuideStep2: "在 Cloudflare 填入你的免費 ITAD API Key（Secret）",
      proxyGuideStep3: "把產生的 *.workers.dev 網址貼回上方即可",
      apiKeyLabel: "IsThereAnyDeal API Key（免費）",
      toggleVisTitle: "顯示/隱藏金鑰",
      directGuideTitle: "如何取得免費 API Key（約 1 分鐘）：",
      directGuideStep1Prefix: "前往 ",
      directGuideStep1Link: "ITAD Apps 頁面 ↗",
      directGuideStep1Suffix: " 並免費登入帳號",
      directGuideStep2: "點擊 Register App 建立一個應用程式名稱",
      directGuideStep3: "複製產生的 API Key 貼回上方並儲存",
      countryLabel: "查詢地區 / 幣別偏好",
      countryOptAUTO: "AUTO — 自動偵測 Steam 頁面幣別（預設）",
      countryOptUS: "US — 美金 (USD)",
      countryOptTW: "TW — 新台幣 (TWD，無資料時自動退回 USD)",
      countryOptHK: "HK — 港幣 (HKD，無資料時自動退回 USD)",
      countryOptJP: "JP — 日圓 (JPY)",
      countryOptCN: "CN — 人民幣 (CNY)",
      countryOptDE: "EU — 歐元 (EUR)",
      countryOptGB: "GB — 英鎊 (GBP)",
      countryOptCA: "CA — 加幣 (CAD)",
      countryOptAU: "AU — 澳幣 (AUD)",
      countryOptKR: "KR — 韓元 (KRW)",
      countryOptSG: "SG — 新加坡幣 (SGD)",
      btnClearCache: "清除快取",
      btnOpenDemo: "開啟 Steam 範例頁 (Noita) ↗",
      statusSaving: "正在儲存…",
      statusPublicSaved: "已切換為公共代理伺服器模式！",
      statusProxySaved: "已儲存 Worker 代理設定！回到 Steam 商店頁即可使用。",
      statusDirectSaved: "設定已儲存！回到 Steam 商店頁即可使用。",
      statusSaveFailed: "儲存失敗。",
      statusEnterProxyFirst: "請先輸入 Worker 網址再測試。",
      statusEnterKeyFirst: "請先輸入 API Key 再測試。",
      statusTestingPublic: "正在測試公共代理連線…",
      statusTestingProxy: "正在測試 Worker 代理連線…",
      statusTestingDirect: "正在測試 ITAD API 連線…",
      statusTestSuccessSaved: "連線成功並已自動儲存！",
      statusTestFailed: "連線測試失敗。",
      statusCountryUpdated: "地區偏好已更新為 {country}。",
      statusLangUpdated: "介面語言已更新。",
      statusCacheCleared: "已清除價格快取。",
      statusCacheClearFailed: "清除快取失敗。",

      errNoResponse: "未收到回應。",
      errCommFailed: "擴充功能通訊失敗，請重新整理頁面。",
      errInvalidMsg: "無效的訊息格式。",
      errUnknownType: "未知的操作類型。",
      errNetwork: "網路連線發生異常：{detail}",
      errInvalidProxyUrlFormat: "代理伺服器網址格式不正確，請輸入有效的 https:// 網址。",
      errInvalidApiKey: "ITAD API Key 無效或已過期，請重新檢查設定。",
      errRateLimited: "請求過於頻繁（429），請稍候幾秒再試。",
      errApiHttp: "ITAD 伺服器回應錯誤（HTTP {status}）。",
      errNoAppId: "無法辨識此 Steam 商品的 AppID。",
      errNotFound: "在 IsThereAnyDeal 找不到此遊戲的價格紀錄。",
      errProxyNotConfigured: "代理伺服器尚未設定 ITAD_API_KEY Secret。",
      errProxyHttp: "代理伺服器回應錯誤（HTTP {status}）。",
      errProxyBadJson: "代理伺服器回傳資料格式異常。",
      errUpstreamAuth: "代理伺服器持有的 ITAD API Key 無效或已失效。",
      errUpstream: "上游 IsThereAnyDeal 回應錯誤。",
      errUpstreamNetwork: "代理伺服器連線至 IsThereAnyDeal 發生異常。",
      errNotConfigured: "尚未設定連線方式（代理伺服器網址或 ITAD API Key）。",
      errNoApiKey: "尚未設定 IsThereAnyDeal API Key。",
      testEmptyKey: "請先輸入 API Key。",
      testInvalidKeyHttp: "API Key 無效（HTTP {status}），請確認是否複製完整。",
      testRateLimited: "請求太頻繁（429），請稍後再測試。",
      testApiHttpFail: "連線測試失敗（HTTP {status}）。",
      testApiOk: "連線成功！已驗證可存取 IsThereAnyDeal API。",
      testProxyConnectFail: "無法連線至代理伺服器（HTTP {status}）。",
      testProxyInvalidTarget: "此網址不是有效的 Steam 價錢歷史速覽代理伺服器。",
      testProxyMissingSecret: "已連上 Worker，但尚未設定 ITAD_API_KEY Secret（請執行 wrangler secret put ITAD_API_KEY）。",
      testProxyOk: "代理伺服器連線成功！已就緒可查詢價格。",
      testPublicNotBundled: "此版本尚未內建公共代理網址，請改用自訂 Worker 或 ITAD API Key。"
    },

    zh_CN: {
      triggerTooltip: "点击查看 Steam 历史最低价与最近三次特卖",
      dialogLabel: "Steam 价格历史",
      headerTitle: "Steam 价格记录",
      refreshTitle: "强制刷新价格数据",
      loadingText: "正在查询 Steam 史低与特卖记录…",
      setupHeaderTitle: "首次使用设置",
      setupHeaderBadge: "选择连接方式",
      tabProxy: "Worker 代理（推荐分享用）",
      tabDirect: "自备 ITAD API Key",
      proxySetupDesc: "填入你或朋友一键部署的 Cloudflare Worker 代理网址，之后使用无需再填写 API Key：",
      proxyDeployLink: "前往 GitHub 一键部署 Worker 指南 ↗",
      proxyPlaceholder: "https://xxx.workers.dev",
      saveAndQuery: "保存并查询",
      saving: "保存中…",
      invalidProxyUrl: "请输入有效的 https:// Worker 网址。",
      saveFailed: "保存失败。",
      directSetupDesc: "如果不想架设 Worker，也可以直接粘贴个人的免费 IsThereAnyDeal API Key：",
      directKeyLink: "前往 IsThereAnyDeal 申请免费 API Key ↗",
      directPlaceholder: "粘贴 ITAD API Key…",
      emptyApiKey: "请先输入 API Key。",
      retryBtn: "重试查询",
      fetchErrorFallback: "查询价格记录失败。",
      sourceFooter: "数据来源：IsThereAnyDeal (Steam)",
      currencyFallbackBadge: "页面 {from} → 显示 {to}",
      bundleFallbackNote: "此项目为捆绑包，以下显示游戏本体的 Steam 价格记录。",
      historicalLowLabel: "历史最低",
      reachedDate: "达成日：{date}",
      allTimeLowNow: "✨ 当前即史低",
      noHistoricalLow: "暂无 Steam 历史最低价数据",
      recentSalesLabel: "最近 3 次特卖",
      activeNowTag: "当前",
      noRecentSales: "近期暂无 Steam 特卖记录",
      unknownDate: "未知日期",

      popupDocTitle: "Steam 价格历史速览设置",
      popupTitle: "Steam 价格历史速览",
      popupSubtitle: "点击 Steam 黑色价格查看史低与近 3 次特卖",
      langLabel: "界面语言",
      langOptAuto: "自动检测系统语言（默认）",
      langOptEn: "English",
      langOptZhTW: "繁體中文",
      langOptZhCN: "简体中文",
      modeLabel: "连接模式",
      modeOptPublic: "公共代理服务器（免设置，开箱即用）",
      modeOptProxy: "自定义 Cloudflare Worker（一键部署）",
      modeOptDirect: "直连 IsThereAnyDeal API Key",
      publicInfoConfigured: "已内置公共代理服务器：{url}（免填任何密钥即可使用）。",
      publicInfoMissing: "此版本尚未绑定默认公共代理网址。如果你是开发者，可部署 Cloudflare Worker 后填入 background.js 的 DEFAULT_PROXY_URL；普通用户请切换为「自定义 Cloudflare Worker」或「直连 ITAD API Key」。",
      btnApplyMode: "应用此模式",
      btnTestConnection: "测试连接",
      btnSave: "保存",
      proxyUrlLabel: "Worker 代理网址",
      proxyGuideTitle: "想自己架设免费代理给朋友一键使用？",
      proxyGuideStep1Prefix: "点击 ",
      proxyGuideStep1Link: "Deploy to Cloudflare Workers ↗",
      proxyGuideStep1Suffix: " 一键部署",
      proxyGuideStep2: "在 Cloudflare 填入你的免费 ITAD API Key（Secret）",
      proxyGuideStep3: "把生成的 *.workers.dev 网址贴回上方即可",
      apiKeyLabel: "IsThereAnyDeal API Key（免费）",
      toggleVisTitle: "显示/隐藏密钥",
      directGuideTitle: "如何获取免费 API Key（约 1 分钟）：",
      directGuideStep1Prefix: "前往 ",
      directGuideStep1Link: "ITAD Apps 页面 ↗",
      directGuideStep1Suffix: " 并免费登录账号",
      directGuideStep2: "点击 Register App 创建一个应用名称",
      directGuideStep3: "复制生成的 API Key 贴回上方并保存",
      countryLabel: "查询地区 / 币种偏好",
      countryOptAUTO: "AUTO — 自动检测 Steam 页面币种（默认）",
      countryOptUS: "US — 美元 (USD)",
      countryOptTW: "TW — 新台币 (TWD，无数据时自动回退 USD)",
      countryOptHK: "HK — 港币 (HKD，无数据时自动回退 USD)",
      countryOptJP: "JP — 日元 (JPY)",
      countryOptCN: "CN — 人民币 (CNY)",
      countryOptDE: "EU — 欧元 (EUR)",
      countryOptGB: "GB — 英镑 (GBP)",
      countryOptCA: "CA — 加元 (CAD)",
      countryOptAU: "AU — 澳元 (AUD)",
      countryOptKR: "KR — 韩元 (KRW)",
      countryOptSG: "SG — 新加坡元 (SGD)",
      btnClearCache: "清除缓存",
      btnOpenDemo: "打开 Steam 示例页 (Noita) ↗",
      statusSaving: "正在保存…",
      statusPublicSaved: "已切换为公共代理服务器模式！",
      statusProxySaved: "已保存 Worker 代理设置！回到 Steam 商店页即可使用。",
      statusDirectSaved: "设置已保存！回到 Steam 商店页即可使用。",
      statusSaveFailed: "保存失败。",
      statusEnterProxyFirst: "请先输入 Worker 网址再测试。",
      statusEnterKeyFirst: "请先输入 API Key 再测试。",
      statusTestingPublic: "正在测试公共代理连接…",
      statusTestingProxy: "正在测试 Worker 代理连接…",
      statusTestingDirect: "正在测试 ITAD API 连接…",
      statusTestSuccessSaved: "连接成功并已自动保存！",
      statusTestFailed: "连接测试失败。",
      statusCountryUpdated: "地区偏好已更新为 {country}。",
      statusLangUpdated: "界面语言已更新。",
      statusCacheCleared: "已清除价格缓存。",
      statusCacheClearFailed: "清除缓存失败。",

      errNoResponse: "未收到响应。",
      errCommFailed: "扩展程序通信失败，请刷新页面。",
      errInvalidMsg: "无效的消息格式。",
      errUnknownType: "未知的操作类型。",
      errNetwork: "网络连接异常：{detail}",
      errInvalidProxyUrlFormat: "代理服务器网址格式不正确，请输入有效的 https:// 网址。",
      errInvalidApiKey: "ITAD API Key 无效或已过期，请重新检查设置。",
      errRateLimited: "请求过于频繁（429），请稍候几秒再试。",
      errApiHttp: "ITAD 服务器返回错误（HTTP {status}）。",
      errNoAppId: "无法识别此 Steam 商品的 AppID。",
      errNotFound: "在 IsThereAnyDeal 找不到此游戏的价格记录。",
      errProxyNotConfigured: "代理服务器尚未设置 ITAD_API_KEY Secret。",
      errProxyHttp: "代理服务器返回错误（HTTP {status}）。",
      errProxyBadJson: "代理服务器返回数据格式异常。",
      errUpstreamAuth: "代理服务器持有的 ITAD API Key 无效或已失效。",
      errUpstream: "上游 IsThereAnyDeal 返回错误。",
      errUpstreamNetwork: "代理服务器连接至 IsThereAnyDeal 发生异常。",
      errNotConfigured: "尚未设置连接方式（代理服务器网址或 ITAD API Key）。",
      errNoApiKey: "尚未设置 IsThereAnyDeal API Key。",
      testEmptyKey: "请先输入 API Key。",
      testInvalidKeyHttp: "API Key 无效（HTTP {status}），请确认是否复制完整。",
      testRateLimited: "请求太频繁（429），请稍后再测试。",
      testApiHttpFail: "连接测试失败（HTTP {status}）。",
      testApiOk: "连接成功！已验证可访问 IsThereAnyDeal API。",
      testProxyConnectFail: "无法连接至代理服务器（HTTP {status}）。",
      testProxyInvalidTarget: "此网址不是有效的 Steam 价格历史速览代理服务器。",
      testProxyMissingSecret: "已连上 Worker，但尚未设置 ITAD_API_KEY Secret（请执行 wrangler secret put ITAD_API_KEY）。",
      testProxyOk: "代理服务器连接成功！已就绪可查询价格。",
      testPublicNotBundled: "此版本尚未内置公共代理网址，请改用自定义 Worker 或 ITAD API Key。"
    }
  };

  function t(locale, key, params) {
    const dict = MESSAGES[locale] || MESSAGES.en;
    const fallbackDict = MESSAGES.en;
    let template =
      (dict && Object.prototype.hasOwnProperty.call(dict, key) && dict[key]) ||
      (fallbackDict && Object.prototype.hasOwnProperty.call(fallbackDict, key) && fallbackDict[key]) ||
      key;

    if (params && typeof params === "object") {
      template = String(template).replace(/\{(\w+)\}/g, (match, name) => {
        if (Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null) {
          return String(params[name]);
        }
        return match;
      });
    }
    return template;
  }

  const api = {
    SUPPORTED_LOCALES,
    detectBrowserLanguage,
    resolveLocale,
    MESSAGES,
    t
  };

  root.SteamPricePeekI18n = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);

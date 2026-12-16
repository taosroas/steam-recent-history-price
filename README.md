# Steam 價錢歷史速覽 (Steam Recent History Price)

[繁體中文](#繁體中文) | [English](#english)

---

## 繁體中文

在 Steam 商店頁面**點擊黑色價錢區塊**，即時展開查看 **Steam 歷史新低** 與 **最近 3 次特價紀錄** 的輕量級 Chrome 擴充功能。

### 功能亮點

* **乾淨不佔版面**：不修改原頁面排版，只在你點擊黑色價錢框（原價或特價框皆可）時才展開懸浮面板；再點一次、點空白處或按 `Esc` 立即收合。
* **歷史新低 + 最近 3 次特價**：顯示 Steam 商店的史低價錢、折扣幅度與達成日期（若目前價錢即為史低會特別標示 `✨ 目前即史低`），並自動將連續特價區間合併整理出近三次特價紀錄。
* **自動偵測頁面幣別**：依據 Steam 頁面自動判斷 `USD`、`TWD`、`HKD`、`JPY` 等幣別；若區域資料庫無紀錄會自動退回 `USD` 並註明。
* **三種連線模式**：支援預設公共代理（免設定開箱即用）、自訂 Cloudflare Worker（一鍵部署），以及直連 IsThereAnyDeal API Key。

---

### 新手安裝教學（Chrome 瀏覽器）

1. **下載壓縮檔**：前往右側 [**Releases 頁面**](https://github.com/taosroas/steam-recent-history-price/releases) 下載最新版的 `steam-recent-history-price-v*.zip` 並解壓縮。
   *(若尚未發佈 Release，可點頁面右上角綠色 **Code → Download ZIP** 解壓縮)*
2. **開啟擴充功能管理頁**：在 Chrome 網址列輸入 `chrome://extensions/`，打開右上角的 **「開發人員模式」**。
3. **載入擴充功能**：點擊左上角 **「載入未封裝項目」**，選擇解壓縮出來的資料夾（例如 `C:\Users\Downloads\steam-recent-history-price-v1.0.0`）。
   *(注意：如果是透過 **Code → Download ZIP** 下載原始碼，請選擇裡面的 `extension` 子資料夾，例如 `C:\Users\Downloads\steam-recent-history-price-main\extension`)*
4. **開始使用**：打開任意 Steam 商品頁（例如 [Noita](https://store.steampowered.com/app/881100/Noita/)），直接點擊黑色的價錢區塊即可展開價格歷史！

---

### 一鍵部署自己的 Cloudflare Worker

如果你想架設一個免費的專屬代理伺服器分享給朋友使用（Cloudflare Workers 免費版每日提供 10 萬次請求，並內建 6 小時邊緣快取）：

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/taosroas/steam-recent-history-price/tree/main/worker)

1. 點擊上方 **Deploy to Cloudflare Workers** 按鈕，登入 Cloudflare 帳號並依網頁精靈完成部署。
2. 前往 [IsThereAnyDeal Apps 頁面](https://isthereanydeal.com/apps/my/) 免費註冊一個 App 取得 `API Key`。
3. 在 Cloudflare Dashboard 進入剛部署好的 Worker → **Settings** → **Variables and Secrets**，新增名為 `ITAD_API_KEY` 的 **Secret**，貼上你的 API Key。
   > 若使用本機 CLI，也可在 `worker/` 目錄執行：
   > ```bash
   > npx wrangler secret put ITAD_API_KEY
   > npx wrangler deploy
   > ```
4. 複製產生的 `https://steam-recent-history-price-proxy.<你的子網域>.workers.dev` 網址，貼進擴充功能的 **「自訂 Cloudflare Worker」** 欄位（或直接分享給朋友使用）。

#### 讓所有下載者「完全零設定」的做法（維護者專用）

1. 先依上方步驟部署好你的 Cloudflare Worker。
2. 編輯 [`extension/src/background.js`](extension/src/background.js)，將頂端的 `DEFAULT_PROXY_URL` 填入你的 Worker 網址：
   ```js
   const DEFAULT_PROXY_URL = "https://steam-recent-history-price-proxy.<你的子網域>.workers.dev";
   ```
3. 推送版本 Tag（例如 `git tag v1.0.0 && git push --tags`），GitHub Actions 會自動打包零設定的 `.zip` 發佈到 Releases。

---

### 三種連線模式比較

| 模式 | 設定難度 | 適合對象 | 說明 |
| :--- | :--- | :--- | :--- |
| **公共代理伺服器** | 零設定 | 一般使用者 | 若發佈版本已綁定 `DEFAULT_PROXY_URL`，裝完直接點擊即可查詢 |
| **自訂 Cloudflare Worker** | 貼上網址 | 自己部署或使用朋友代理的人 | 填入 `https://*.workers.dev`，免暴露 API Key 且享有邊緣快取 |
| **直連 ITAD API Key** | 申請免費 Key | 想完全獨立不經代理的個人用戶 | 直接從瀏覽器背景呼叫 IsThereAnyDeal API v2 |

---

### 本機開發與測試

需要 Node.js 20+（零外部相依套件）：

```bash
# 重新產生擴充功能圖示
node scripts/generate-icons.js

# 執行所有單元測試（extension 工具函式 + Worker 代理與快取）
node --test tests/price-utils.test.js tests/worker.test.js
```

---

## English

A lightweight Chrome Extension (Manifest V3) that turns Steam store page black price boxes into clickable popovers showing the **Steam historical low** and the **last 3 sale prices** via IsThereAnyDeal.

### Features

* **Clean & Non-intrusive**: Keeps the Steam store layout untouched; click any black price box (regular or discounted) to expand the popover, and click again, click outside, or press `Esc` to collapse.
* **Historical Low + Last 3 Sales**: Displays Steam's all-time lowest price, discount percentage, and date (highlights `✨ 目前即史低` when the current price matches the historical low), plus the last 3 merged sale events.
* **Auto Currency Detection**: Automatically detects `USD`, `TWD`, `HKD`, `JPY`, etc. from the Steam page, with automatic `USD` fallback when a regional feed is unavailable.
* **Three Connection Modes**: Built-in public proxy (zero-config when configured by maintainer), custom Cloudflare Worker (one-click deploy), or direct IsThereAnyDeal API Key.

---

### Installation Guide (Chrome)

1. **Download**: Go to the [**Releases page**](https://github.com/taosroas/steam-recent-history-price/releases), download the latest `steam-recent-history-price-v*.zip`, and unzip it.
   *(If no Release is published yet, click **Code → Download ZIP** and unzip it)*
2. **Open Chrome Extensions**: Navigate to `chrome://extensions/` and turn on **Developer mode** in the top-right corner.
3. **Load Extension**: Click **Load unpacked** in the top-left corner and select the extracted folder (e.g. `C:\Users\Downloads\steam-recent-history-price-v1.0.0`).
   *(Note: If you downloaded the source via **Code → Download ZIP**, select the `extension` subfolder inside it, e.g. `C:\Users\Downloads\steam-recent-history-price-main\extension`)*
4. **Start Using**: Open any Steam store game page (e.g. [Noita](https://store.steampowered.com/app/881100/Noita/)) and click the black price box to peek at its price history!

---

### One-Click Deploy Your Own Cloudflare Worker

Host a free personal or shared proxy (Cloudflare Workers free tier includes 100,000 requests/day with 6-hour edge caching):

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/taosroas/steam-recent-history-price/tree/main/worker)

1. Click **Deploy to Cloudflare Workers** above, sign in to Cloudflare, and follow the wizard.
2. Register a free app on [IsThereAnyDeal Apps](https://isthereanydeal.com/apps/my/) to get an `API Key`.
3. In your Cloudflare Worker dashboard, go to **Settings → Variables and Secrets** and add a **Secret** named `ITAD_API_KEY` with your key.
4. Paste the deployed `https://steam-recent-history-price-proxy.<your-subdomain>.workers.dev` URL into the extension's **Custom Cloudflare Worker** setting (or share it with friends).

---

### Connection Modes Comparison

| Mode | Setup | Best For | Notes |
| :--- | :--- | :--- | :--- |
| **Public Proxy** | Zero config | General users | Works out of the box when `DEFAULT_PROXY_URL` is configured in the release build |
| **Custom Cloudflare Worker** | Paste Worker URL | Self-hosters & friends | Keeps your API key secret on Cloudflare with 6-hour edge caching |
| **Direct ITAD API Key** | Free ITAD key | Independent users | Calls IsThereAnyDeal API v2 directly from the extension background worker |

---

### Local Development & Tests

Requires Node.js 20+ (zero external dependencies):

```bash
node scripts/generate-icons.js
node --test tests/price-utils.test.js tests/worker.test.js
```

---

## License

[MIT](LICENSE)

# 專案交接（img-kb-fit）

## 目標與使用情境
- 專為報名網站、證件上傳、公務表單「限制 ≤ 200KB / 500KB / 1MB」打造的純本機精準容量壓縮器（**Image KB Fit** / `圖片壓縮限容量`，slug：`img-kb-fit`）。
- 100% 本機瀏覽器運算零上傳，支援單張與批次拖放／選取／`Ctrl+V` 貼上、預設容量快捷鍵（`50KB` / `100KB` / `200KB` / `500KB` / `1MB` / `2MB`）與精確自訂 KB、二分搜尋品質微調＋必要時自適應等比縮放、JPEG／WebP 匯出、壓縮前後視覺比對滑桿（含 `1:1` 實際像素切換）、單張下載與零依賴 PKZIP 打包下載、以及內建離線實測範例圖。
- 狀態：**`v001 · Beta` 已完成本機交付與自動化驗收，待 GH 發布員統一建倉發布**（無 GitHub 遠端、尚未推送）。

## 使用者已確認的偏好、專案例外及原因
- 全權授權自主完成 `v001 · Beta` 首版實作、完整自動化驗收、乾淨本機 `git commit`、登記 Local 清單與釋鎖；依新 App 首發 GH 單線解耦原則，**未執行** `gh repo create`、`git push` 或 GitHub Pages 啟用。
- 視覺美學對齊 `TASTE.md`：溫潤紙感（`#f5f3ec` / `#fffef9`）＋沉穩墨綠（`#345747`）、零廉價 emoji 按鈕、統一線條 SVG 圖示、等寬數字防抖動、頁首純文字 `v001 · Beta · by TaiOne`、兩段式防誤觸清空、手機按鈕 ≥ 44×44px。
- 分享二分（`R053`）：純個人即時工具，分享按鈕收進「？」說明頁頂端（不放主頁）。
- 許願箱入口：保留於「？」說明頁底部，精確前綴 `https://peterkuo.github.io/webApps/feedback/?app=img-kb-fit&v=v001&lang=...`，已納入 `offline.html` 與 `tools/verify.mjs` 白名單。
- 類別：通用型工具（非硬地區限定，不標記 `data-region`）。
- KB 換算預設：`1 KB = 1000 B`（嚴格安全上限，可同時通過 1000 B 與 1024 B 兩種上傳限制）；「？」進階設定區可切換為 `1024 B (KiB)` 與 JPEG 透明底色（白／深色）。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css`：主畫面結構、響應式佈局、比對滑桿、`dialog` 設定／安裝／歷史版本與 `popover="manual"` Toast。
- `compress.js`：純演算法壓縮引擎（位元組格式化、安全檔名、重名消歧、二分搜尋品質＋自適應縮放、Canvas JPEG/WebP 編碼、WebP 支援偵測、離線程序生成範例圖 `sample-coastal-card.png`）。
- `zip.js`：零依賴 PKZIP STORE（method 0 + CRC-32 + UTF-8 檔名旗標 bit 11）打包器。
- `app.js`：狀態管理、拖放／選檔／貼上／範例圖、批次防抖佇列、比對滑桿互動、單張／ZIP 下載、兩次點擊安全清空、語言切換與動態更新 `#feedback` URL。
- `locales.js`：完整 18 語系 UI 字典（76 keys），主語言優先偵測並安全回退英文，支援 `ar` RTL。
- `site.js` / `download.js` / `versions.js` / `sw.js` / `version.js`：沿用 `webapp-kit` 標準離線更新與快取隔離機制，`canApplyUpdate()` 保護進行中批次與未清空清單；`version.js` 為 `const RELEASE = 'v001';`，`sw.js` 預快取已納入 `./compress.js` 與 `./zip.js`。
- 本機保存：僅使用 `localStorage` 標準 `getItem/setItem/removeItem` 儲存語言（`img-kb-fit.language`）與偏好（`img-kb-fit.prefs`），皆包在 `try/catch` 中以容錯無痕模式／損毀 JSON，並相容 `tools/history.mjs` 前綴隔離。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/prepare-preview.mjs` 產生並同步 `offline.html`（自動內嵌 `style.css`、`version.js`、`locales.js`、`compress.js`、`zip.js`、`app.js`、`LICENSE`，移除 SW／統計／更新按鈕，保留 `#feedback` 白名單連結與進階設定區）。
- `icons/app-180.png`、`icons/app-192.png`、`icons/app-512.png` 由 `tools/icons.mjs` 原創幾何演算產生（墨綠底＋紙色相框與內縮四角箭頭）。
- 內建範例圖由 Canvas 2D 原創生成，零外部素材；MIT 授權，純文字 `by TaiOne`（詳見 `docs/RIGHTS.md`）。

## 本次更新的通用偏好與範本同步狀態
- 查核日期：`2026-12-26`；來源：`webapp-kit` 現行 `AGENTS.md`、`publishing.md`、`languages.md`、`docs/TASTE.md`。
- 專案由 `webapp-kit/tools/new.mjs` 初始化（基準已留存 `.webapp-kit`）。
- 18 語 `tools/directory-names.json` 已全數填齊並通過驗證。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- Local 測試清單：交由本機 `catalog.mjs --add img-kb-fit` 登記（見最終提交交付摘要）。
- GitHub 公開目錄 `webApps`：**待 GH 發布員統一建倉發布後投遞 `directory-queue`**（18 語名稱已備齊於 `tools/directory-names.json`，非硬地區限定不加 `data-region`；公開清單標籤建議加低調 `Beta`）。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
# 於 webapp-kit 目錄：
node tools/stability-lint.mjs img-kb-fit
node tools/stability-smoke.mjs img-kb-fit --wait 180
```

## GitHub 儲存庫、分支、Pages 來源、正式網址（待 GH 發布員接手）
- 本機分支：`main`（工作區乾淨、已 commit，尚未設定 `origin` remote）。
- 預計儲存庫：`peterkuo/img-kb-fit`（Public）
- 預計 Pages 來源：`main` 分支根目錄
- 預計正式網址：`https://peterkuo.github.io/img-kb-fit/`
- 建議 GitHub About：`Compress images locally to an exact KB/MB limit with binary-search quality tuning. Zero uploads, works offline.`
- 建議公開清單標記：`Beta`（轉正前依規範補做 5 角色黑盒假人驗貨 Persona QA）

## 如何查核線上版本與本機待發布內容
- 目前尚未建倉發布，全數 `v001 · Beta` 功能皆於本機 `main` 分支提交；GH 發布員完成建倉、推送、Pages 啟用後，可核對 `https://peterkuo.github.io/img-kb-fit/version.js` 為 `const RELEASE = 'v001';` 並執行 `directory-queue.mjs enqueue img-kb-fit --version v001`。

## 統計、搜尋驗證及索引狀態
- `site.js` 已配置 GoatCounter 公開站單次匿名瀏覽統計（`/img-kb-fit/`，僅限 `https://peterkuo.github.io` 正式入口，排除本機與離線單檔）。尚未部署上線，無後台入帳資料。
- 尚未設定 Google Search Console 驗證標籤（依專案逐案確認原則）。

## 已測項目與結果、實機待測項目
- `node --test tools/verify.mjs`：**23/23 PASS, 0 fail, 0 skipped**（涵蓋範本 19 項＋18 語 `directory-names.json`＋`KbFitCore` 格式化／二分搜尋／縮放／原圖保留＋`ZipBuilder` PKZIP STORE CRC32 與 UTF-8 驗證）。
- `node tools/stability-lint.mjs img-kb-fit`：**PASS（0 error, 0 warn）**。
- `node tools/stability-smoke.mjs img-kb-fit --wait 180`：**PASS 5/5 gates**（clean-load、corrupt-storage、3 viewports overflow、offline-mode、rapid-clicks）。
- 端對端無頭 Chromium E2E（經 `concurrency-gate.mjs` 排隊）：**13/13 checks PASS**（`0 console.error`、`0 pageerror`）
  - 內建範例圖 `200 KB`：`2,799,907 B → 194,633 B`（`1600×1066`, `Q82`，97.3% 利用率）
  - 切換 `50 KB` 重壓：`→ 49,029 B`（`1440px` 寬, `Q56`，98.1% 利用率）
  - 切換 `WebP 50 KB`：`→ 47,084 B`
  - 比對滑桿、`desktop 1280×800` 與 `mobile 390×844` 無溢位／Hit-Test／按鈕尺寸、`de` 最長字與 `ar` RTL 不爆版、「？」Dialog＋`#shareTool`＋`#feedback` 精確網址、雙擊清空防誤觸
  - `file://` 實開 `offline.html` 載入並壓縮至 `194,633 B`
- **實機待測項目**：iPhone/iPad Safari 與 Android Chrome 實機拖放／貼上／相簿多選、加入主畫面安裝名稱與手動更新、HEIC/AVIF 解碼相容性、實際下載 ZIP 解壓核對（待 GH 部署後驗收）。

## 已知限制與下一步
- 極端小容量（例如對高噪點大圖要求 `5 KB`）在縮至 `32px` 且 `Q=0.10` 後仍可能略超過上限，介面會誠實顯示「已達最小」。
- HEIC/AVIF 輸入解碼取決於使用者瀏覽器內建解碼器；WebP 匯出若瀏覽器不支援會自動降級 JPEG 並提示。
- 下一步：由常駐窗口「**GH 發布員**」接手建立 `peterkuo/img-kb-fit`、推送 `main`、啟用 Pages、核對線上版本與投遞 `directory-queue`。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T16:50:36.636Z
- **GitHub 儲存庫**：https://github.com/peterkuo/img-kb-fit（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/img-kb-fit/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs img-kb-fit --sync --queue` 投遞至 `webApps` 待合批收錄。

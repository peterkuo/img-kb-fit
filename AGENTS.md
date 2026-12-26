# img-kb-fit 專案規則

此為獨立的 GitHub Pages Web App。先讀共用庫 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案使用繁體中文（台灣）溝通與交接。

- 每次開工依共用規範檢查更新，並按順序閱讀 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`（第一層願景／憲法／真人原話絕不擅改）、`docs/RIGHTS.md` 與 Git 工作區。
- 版號格式：小寫 `v` 加至少三位整數（目前為 `v001`）；Beta 期介面頁首顯示 `v001 · Beta · by TaiOne`，`version.js` 保持 `const RELEASE = 'v001';` 符合共用規範檢查。
- 離線單檔：`node tools/prepare-preview.mjs` 會重建 `offline.html`（自動內嵌 `compress.js`、`zip.js`、`app.js`、`locales.js`、`style.css`）。
- 驗收：`node --test tools/verify.mjs` 含範本檢查＋壓縮引擎二分搜尋與縮放＋ZIP PKZIP CRC32 單元測試。
- 發布：依新 App 首發 GH 單線解耦原則，本專案開發對話只做乾淨本機 `git commit` 與本機登記，GitHub 建倉、推送、Pages 啟用與 `directory-queue` 投遞交由常駐窗口「GH 發布員」處理。

## 本專案特有需求與類別

- **類型**：通用型純本機影像壓縮工具（非地區硬限定，不標記 `data-region`）。
- **分享二分（R053）**：純個人即時工具，分享按鈕收進「？」說明頁頂端（不放主頁）。
- **許願箱連結**：保留於「？」說明頁底部，精確前綴 `https://peterkuo.github.io/webApps/feedback/`，`offline.html` 與 `verify.mjs` 同步放行。
- **KB 預設**：預設 `1 KB = 1000 B`（嚴格安全，確保同時通過 1000 B 與 1024 B 兩種系統限制）；「？」設定區提供切換 `1024 B (KiB)`。
- **核心演算法**：二分搜尋最高品質（優先維持 `Q ≥ 0.42`），必要時才依 `sqrt(target / current)` 自適應縮小長邊；若原圖同格式且已 ≤ 上限則直接保留原檔零畫質損失。
- **ZIP 打包**：純本機零依賴 PKZIP STORE（method 0 + CRC32 + UTF-8 檔名旗標）。

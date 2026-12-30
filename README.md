# Blossom & Jam 花語果醬小舖

2D 手繪水彩風的花店經營遊戲。Phaser 4、TypeScript、Vite，使用 bun。目前版本 0.6.0，目標是 CrazyGames Basic Launch。

## 指令

| 指令 | 用途 |
|---|---|
| `bun install` | 安裝套件 |
| `bun run dev` | 本機開發 |
| `bun run build` | 產生一般網站 `dist/`（維持 Vercel 的本機存檔） |
| `bun run build:crazygames` | 產生專用 `dist-crazygames/` 與 `Blossom_Jam_CrazyGames_Basic.zip`（強制 SDK v3，需 zip 指令） |
| `bun run build:single` | 產生單一 HTML 試玩檔 |
| `bun run test` | 規則、存檔、文字與平衡測試 |
| `bun run acceptance` | 瀏覽器驗收（可加編號，例如 `Q15`） |
| `bun run fix-v2` | 修正清單 v2.0 逐項驗收（可加編號，例如 `B-1`） |
| `bun run e2e` | 從新檔玩到第 2 天（可加 `en-US`） |
| `bun run e2e:town` | 小鎮、信件、花祭與兩個小遊戲 |
| `bun run e2e:sdk` | 真正的 CrazyGames SDK 本機模式與效能，需要網路 |
| `bun run e2e:sdk-release` | 驗收專用 ZIP 的真 SDK、靜音、存檔與 mock 生命周期（先 build:crazygames；需要 Chromium、網路，可設 CHROME） |
| `bun run shots <資料夾>` | 拍各畫面的 2 倍截圖（可加 `en-US`） |
| `bun run art` | 重建圖集，需要本機 `art/` 內的八張母版與 Python 的 numpy、opencv |
| `bun run fonts <字型資料夾>` | 改過文字後重建字型子集，需要 fonttools、brotli |

瀏覽器測試都要先執行 `bun run build`，截圖存到 `/tmp/shots`。送審封面與影片的做法寫在 `tools/promo/` 各檔開頭。

## 目錄

- `src/data`：作物、配方、居民、信件與平衡數值，調數值只改這裡
- `src/core`：遊戲規則與存檔，不依賴 Phaser
- `src/store.ts`：讀寫存檔、備份與衝突處理
- `src/scenes`：花店、小鎮、信件桌、疊疊鍋、花磚的畫面與輸入
- `src/ui`：上方資訊列與各面板
- `src/i18n`：英文與繁體中文
- `src/platform`：CrazyGames SDK v3 與本機版。`ADS_ENABLED` 為 `false`
- `tools/art-v4`、`tools/art`：切圖、補畫與圖集

## 文件

[M0 盤點](docs/v0.4.0/M0-盤點與差異.md)、[M1 存檔](docs/v0.4.0/M1-存檔與安全.md)、[M2 前十分鐘](docs/v0.4.0/M2-前十分鐘.md)、[M3 小鎮](docs/v0.4.0/M3-小鎮與經濟.md)、[M4 美術](docs/v0.4.0/M4-美術與適配.md)、[M5 測試](docs/v0.4.0/M5-測試與效能.md)、[送審清單](docs/v0.4.0/送審清單.md)

合併到 `main` 會自動更新正式網站，請先確認再合併。

## 授權

字型 Fredoka 與 Huninn 採 SIL OFL 1.1，見 `licenses/`。圖像取自專案的美術母版與程式繪製，音樂音效由程式即時合成。

## CrazyGames 送審版

請使用 `bun run build:crazygames` 的 ZIP，不要壓縮原始 repo。SDK v3 在 Preview 或專用上傳版本即使不同 hostname 仍會初始化；一般網站不會啟用 SDK。若使用已獲准的外部 iframe 託管，請與平台確認並在提交 URL 帶上 `?isCrazyGames=true`。本機可用原有 `?useLocalSdk=true&muteAudio=true` 驗收。送審表單 Progress Save 要勾選，Basic Launch 不顯示廣告；手機僅在實機通過後才標示支援。實際 Portal Preview 與跨裝置存檔仍需在真實帳號驗收。

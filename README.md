# Blossom & Jam 花語果醬小舖

依規格書 v0.2 開發的網頁遊戲：Phaser 4.3.0、TypeScript、Vite。

## 指令

| 指令 | 用途 |
| --- | --- |
| `npm install` | 安裝套件 |
| `npm run dev` | 本機開發 |
| `npm run build` | 產生 `dist/`，壓成 zip 上傳 CrazyGames |
| `npm run build:single` | 產生單一 HTML 檔，方便傳給別人試玩 |
| `npm test` | 核心規則測試，包含自動玩完 12 天 |
| `npm run acceptance` | 依《開發者修正規格書 v1.0》逐條驗收，截圖存到 `/tmp/shots`（先執行 build；可加網址改測線上版） |
| `npm run e2e` | 用真實瀏覽器與滑鼠操作玩第 1–11 天（先執行 build；`npm run e2e -- 6` 只跑第 6 天） |
| `npm run art` | 重新繪製全部圖片並打包圖集 |
| `npm run fonts -- <字型資料夾>` | 改過文字後重新產生字型子集，需要 `pip install fonttools brotli` |

`art` 與 `e2e` 需要 Chrome，路徑可用環境變數 `CHROME` 指定。

## 目錄

- `src/data`：作物、配方、擺飾、客人與平衡數值，調數值只改這裡
- `src/core`：遊戲規則，不依賴 Phaser
- `src/scenes`：主畫面、動態與輸入
- `src/ui`：HUD 與各面板
- `src/i18n`：英文與繁體中文
- `src/platform`：CrazyGames SDK v3 與本機版。`ADS_ENABLED` 預設 `false`，進入 Full Launch 才改成 `true`
- `src/audio`：音樂與音效，全部即時合成
- `tools/art`：所有圖片的向量原稿

## 與規格書不同之處

- 圖片由程式繪製，不是 AI 生圖。之後要換成美術稿，維持 `src/assets/atlas.json` 的圖名即可。
- 新增「賣掉」：點選展示架商品可用基礎價的一半賣出，避免架子滿了卡住。
- 加工只做點配方，沒有做手動拖曳原料。
- 沒有種子圖示、前景樹葉與平台縮圖。
- 種子要花金幣（雛菊 3、草莓 5、牡丹 10、鬱金香 7、薰衣草 12、藍莓 18）。金幣、作物、材料、商品全都用完時，鄰居會送 40 金幣，避免卡關。
- 介面沒有廣告按鈕，也沒有廣告文字；Full Launch 要接獎勵廣告時再加回。
- 存檔為第 2 版，`src/core/save.ts` 的 `fromV1` 會把舊存檔轉過來。
- 分析事件只留在記憶體，尚未接上分析服務。

## 授權

字型 Fredoka 與 Huninn 採 SIL OFL 1.1，見 `licenses/`。其餘圖像與聲音皆為本專案原創。

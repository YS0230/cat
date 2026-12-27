# CAT ACT NORMAL｜喵星人的偽裝大作戰

瀏覽器就能玩的多人 3D 派對遊戲。一位玩家扮演人類，2～8 位玩家扮演貓咪，混在 NPC 貓群裡裝普通、搞破壞；人類要從行為和線索看出誰是真人。被抓到不會出局，換個地方、換身毛再來。

![人類視角：跟著腳印找貓](docs/screenshots/13-paw-prints.png)

| 髒腳印 | 目擊提示 | 變成最近的貓 |
|---|---|---|
| ![地上的腳印](docs/screenshots/13-paw-prints.png) | ![標出搗蛋的地點](docs/screenshots/15-witness-hint.png) | ![變身](docs/screenshots/16-transform-nearest.png) |

| 單人練習 | 練習設定 | 加入電腦玩家 |
|---|---|---|
| ![首頁的單人練習](docs/screenshots/8-home-solo.png) | ![人數與難度](docs/screenshots/9-solo-setup.png) | ![房間裡的電腦玩家](docs/screenshots/10-lobby-computers.png) |

- 一個人就能玩：單人練習可選身分、人數與三種電腦難度
- 1～9 位真人即時連線，空位可由電腦玩家補滿；好友房間（代碼或邀請連結）與公開配對
- 三張地圖：家庭客廳、貓咪咖啡廳、寵物用品店
- 12 種貓、12 個貓咪技能；按一個鍵就變成最近那隻貓的樣子
- 人類專心抓貓：跟著髒腳印、看目擊提示，靠近後抓捕
- 斷線自動重連，座位保留 60 秒
- 伺服器決定位置、抓捕與分數；不需要資料庫，也不使用 Docker

## 快速開始

需要 Node.js 22～26。

```bash
npm install
npm run dev
```

打開 <http://localhost:5173>，按**單人練習**就能直接和電腦玩一局。多人對戰需要三位以上，可以在房間裡加入電腦玩家；測試連線時，每個瀏覽器分頁就是一位玩家。

正式版：

```bash
npm run build
npm start        # http://localhost:10000，可用 PORT 更改
```

## 指令

| 指令 | 用途 |
|---|---|
| `npm run dev` | 同時啟動 Vite（5173）與遊戲伺服器（10000） |
| `npm run build` | 型別檢查、前端建置與預先壓縮、伺服器打包，輸出到 `dist/` |
| `npm start` | 執行 `dist/server/index.js`，同時提供網頁、API 與 WebSocket |
| `npm run typecheck` | 檢查全部 TypeScript，包含測試 |
| `npm test` | 單元與整合測試（Vitest） |
| `npm run e2e` | 規則：完整對戰、重連、反作弊、伺服器重啟，約 1 分鐘 |
| `npm run e2e:network` | 延遲、抖動、凍結與低頻寬 |
| `npm run e2e:browser` | 真實瀏覽器對戰、載入、TLS 代理、WebKit |
| `npm run e2e:gameplay` | 預測、鏡頭、輸入、WebGL 遺失等前端細節 |
| `npm run e2e:solo` | 單人練習、電腦玩家與混合房間 |
| `npm run e2e:load` | 10 個真人滿員房間、10 個電腦滿員房間、20 個單人練習 |
| `npm run e2e:memory` | 伺服器與瀏覽器的記憶體 |
| `npm run e2e:full` | 兩場真實長度的單人練習，約 8 分鐘 |
| `npm run e2e:perf` | 1080p 影格率，請在電腦閒置時執行 |
| `npm run e2e:release` | 在乾淨目錄重現 Render 的安裝、建置、啟動與關閉 |
| `npm run e2e:all` | 依序執行以上各組，不含 `e2e:perf` 與 `e2e:release` |

`e2e` 系列會把正式版建置到 `/tmp/cat-act-normal-e2e`，不會動到 `dist/`。瀏覽器測試需要已安裝 Google Chrome；WebKit 請先執行 `npx playwright install webkit`。

## 專案結構

```
client/          前端：index.html、src/、public/models（角色模型）
  src/game/      Three.js 場景、角色、動畫、鏡頭、特效、音效、物理碎片
  src/multiplayer/  連線、預測、插值
  src/ui/        React 介面
server/src/      Express、WebSocket、房間、對戰規則、NPC AI
  bots/          電腦玩家
shared/          兩端共用：型別、數值、訊息格式、移動模擬、地圖資料
tests/           單元測試；tests/e2e 為正式版驗收與壓力測試
tools/           產生角色模型、字型、縮圖與截圖的工具
```

## 文件

- [玩法說明](docs/HOW_TO_PLAY.md)
- [開發文件](docs/DEVELOPMENT.md)
- [部署到 Render](docs/DEPLOYMENT.md)
- [故障排除](docs/TROUBLESHOOTING.md)
- [遊戲平衡](docs/BALANCE.md)
- [測試報告](docs/TEST_REPORT.md)
- [架構與協作約定（英文）](docs/ARCHITECTURE.md)
- [第三方素材](docs/ASSETS.md)

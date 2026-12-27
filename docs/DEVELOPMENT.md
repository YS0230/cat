# 開發文件

架構原則與協作約定見 [ARCHITECTURE.md](ARCHITECTURE.md)。本文說明日常開發需要的流程與規則。

## 環境

- Node.js 22～26，npm。
- `npm install` 後執行 `npm run dev`：Vite 在 5173，伺服器在 10000（`tsx watch`，存檔即重啟）。Vite 會把 `/ws`、`/api`、`/health` 轉給伺服器。
- 換連接埠：`PORT` 是伺服器，`CLIENT_PORT` 是 Vite。
- 開發頁面（只在 `npm run dev` 時可用）：`/dev/characters.html`、`/dev/maps.html`、`/dev/vfx.html`、`/dev/ui.html`。

TypeScript 使用 `strict`。引用寫出 `.ts`／`.tsx` 副檔名，共用程式碼以 `@shared/…` 引用。

`tsconfig.json` 涵蓋測試，供 `npm run typecheck` 使用。`tsconfig.build.json` 不含測試，供 `npm run build` 使用，因為 Render 不安裝開發套件。

## 資料流

```
瀏覽器                                    伺服器（30 Hz）
輸入 ─ 30 Hz 取樣 ─ PLAYER_INPUT ───────▶ InputQueue ─ stepMovement ─ Match
  └ Predictor 立即模擬同一個 stepMovement                     │
畫面 ◀ 插值（其他角色） ◀─ GAME_STATE 15 Hz（各自過濾）◀────────┘
```

- **移動**：客戶端與伺服器執行同一份 `shared/sim/movement.ts`。快照帶回 `self.ack` 與權威狀態，客戶端回溯後重播未確認的輸入。
- **其他角色**：播放約 130 ms 前的狀態；網路抖動大時會自動加長。
- **行動**：抓捕、技能、變身與互動只送出請求，由伺服器檢查階段、角色、距離、視線與冷卻。

## 訊息

格式定義在 `shared/protocols/index.ts`，以 zod 驗證。每則訊息都是 `{ t, room, pid, seq, p }`；伺服器只相信連線本身的身分，不採用 `room` 與 `pid`。

新增一種客戶端訊息：

1. 在 `clientPayloads` 加入 schema。
2. 在 `server/src/network/gateway.ts` 的 `route` 或 `Match.handle` 處理。
3. 在 `tests/server` 加規則測試；若會被濫用，再加到 `tests/e2e/anticheat.mjs`。

`ACTION_IDS`、`CAT_SKIN_IDS` 的順序就是傳輸編碼，只能在尾端新增。

### 不能洩漏身分

人類的客戶端不可收到任何能把貓對應到玩家的資料：

- 實體 id 隨機產生，重生時更換，且會有 NPC 一起更換。
- `allies`、其他玩家的分數與連線狀態不傳給人類。
- 只有 NPC 不會做的動作，在人類看不見時會被抹去。
- `isBot` 在對戰中一律是 `false`，結算時才恢復。
- NPC 使用與玩家相同的移動函式、速度與動作。
- `PAW_PRINTS` 與 `witness` 只說地點，不含實體 id。NPC 踩過髒亂也會留下腳印；人類只收到視線內的腳印。
- 嫌疑標記只存在人類的客戶端，伺服器不知道。

新增事件時，先想「一直記錄封包的人類，能從這則訊息知道什麼」。

## 伺服器

| 路徑 | 內容 |
|---|---|
| `app.ts`、`static.ts` | HTTP、健康檢查、靜態檔案 |
| `config.ts` | 環境變數 |
| `network/` | WebSocket、來源檢查、速率限制、斷線偵測 |
| `rooms/` | 房間、座位、階段切換、全域時鐘 |
| `game/` | 對戰規則，沒有計時器，全部在 `tick()` 內發生 |
| `game/npc/` | 導航圖、尋路與行為狀態機 |
| `bots/` | 電腦玩家 |

### 連線限制

| 項目 | 限制 |
|---|---|
| 移動與 ping | 每秒 80 則 |
| 其他動作 | 每秒 15 則，與移動分開計算 |
| 加入或建立房間 | 每秒 2 次，最多連續 6 次 |
| 單則大小 | 4 KB，超過以 1009 關閉 |

超過的訊息會被丟棄並記點，格式錯誤每則記 10 點。點數每秒消退 2 點，超過 400 點時以 1008 關閉。

網路凍結後，累積的輸入會一次湧入。因此超量的移動與 ping 另有 600 則、每秒恢復 40 則的寬限，寬限內只丟棄，不記點也不警告。

心跳每 10 秒一次。送出緩衝超過 48 KB 時略過快照。相關程式在 `network/gateway.ts` 與 `network/rateLimiter.ts`。

### 電腦玩家

電腦玩家與真人占用同一種座位，只是沒有連線。`Room` 把原本要寄給該座位的訊息交給 `BotSeat`，再把它的回應當成一般請求送進 `Match`，所以角色、距離與冷卻的檢查完全相同。

| 檔案 | 內容 |
|---|---|
| `bots/botSeat.ts` | 代替連線：套用動作頻率上限、模擬真人的輸入抖動、隔離錯誤 |
| `bots/botPlayer.ts` | 訊息進、請求出；預測自己的位置，暫停時停止計時 |
| `bots/view.ts` | 電腦知道的一切，依反應時間延遲 |
| `bots/catBot.ts`、`humanBot.ts` | 兩種身分的決策 |
| `bots/difficulty.ts` | 三種難度的能力值；規則與數值不變 |

規則：

- 決策程式不可引用房間或對戰，只能使用該座位收到的訊息。`tests/server/bots.test.ts` 會檢查。
- 從倒數到結算前，任何人都看不到誰是電腦。
- 電腦不會成為房主，也不會讓房間繼續存在；最後一位真人的座位消失時，房間就清空。
- 電腦發生例外時會重新開始，第三次就停用，其他人不受影響。

`npx tsx tests/server/botBench.ts [房間數] [秒數]` 量測伺服器負擔，每間是一位真人加八位電腦。

一個房間發生例外時，只有該房間回到大廳。

## 前端

- `game/core/gameApp.ts` 擁有主迴圈，決定畫大廳或對戰；`game/core/match.ts` 是一局遊戲，結束後整個丟棄。
- 子系統在 `game/contracts.ts` 相接，實作由 `game/core/wiring.ts` 選擇。
- React 只負責介面，透過 `store/gameStore.ts` 讀狀態、以 `commands` 下指令。每幀變動的資料不放進 store。
- **畫質**：「流暢」關閉陰影且不下載物理模組；「標準」為預設；「精緻」加上光暈與較高解析度。連續低於約 40 fps 時會自動降低解析度。
- Rapier 只用於搗蛋時的碎片，不影響玩法，載入失敗會改用粒子。

網址加上 `?debug=1` 時，`window.__cat` 提供唯讀的狀態與統計（`stats()`、`render()`、`entities()`…），自動測試靠它觀察畫面。它只顯示客戶端本來就有的資料。

## 建置與快取

`npm run build` 依序執行型別檢查、Vite、tsup。Vite 外掛 `tools/release/precompress.ts` 會為 JS、CSS、HTML 與 GLB 產生 `.br` 和 `.gz`，由 `server/src/static.ts` 依瀏覽器支援挑選。執行時不壓縮，以免占用小型實例的 CPU。

`/assets` 的檔名含內容雜湊，快取一年；HTML 與 `/models` 每次確認版本（304），避免新程式配到舊模型。

## 調整與擴充

- **數值**：`shared/constants/index.ts`。改動前先看 [BALANCE.md](BALANCE.md)，改動後用 `npx tsx tests/balance/run.ts` 重新模擬。遊戲內說明直接讀這些常數；[玩法說明](HOW_TO_PLAY.md) 要手動更新。
- **地圖**：`shared/maps/`。伺服器碰撞、NPC 導航與前端場景共用同一份資料。改動後執行 `npx vitest run tests/maps.test.ts tests/npc`。
- **貓咪模型**：`tools/characters/` 的 Blender 腳本產生 `client/public/models/characters`。
- **新的中文字**：介面字型只含用到的字，新增文字後依 [ASSETS.md](ASSETS.md) 重新產生。

## 測試

| 層級 | 位置 | 說明 |
|---|---|---|
| 單元與規則 | `tests/**/*.test.ts` | `npm test`，單檔用 `npx vitest run <路徑>` |
| 電腦玩家 | `tests/server/bots.test.ts` | 亂數固定；`BOTS_SEED=<數字>` 可換一組 |
| 正式版驗收 | `tests/e2e/*.mjs` | 見 [README](../README.md#指令) 的 `e2e` 指令 |

`tests/e2e` 使用真正的正式版建置：

- `lib/server.mjs` 啟動伺服器（`NODE_ENV=production`，連接埠由系統分配），並回報記憶體與 event loop 延遲。
- `lib/bot.mjs` 是走真實 WebSocket 的機器玩家，會尋路、搗蛋與追捕。
- `lib/proxy.mjs` 模擬延遲、抖動、停頓、低頻寬與斷線。
- `lib/browser.mjs` 以鍵盤滑鼠操作真實瀏覽器。

單獨執行某一部分：

```bash
npm run e2e:build                                          # 先建置；之後改程式要重做
npx tsx tests/e2e/browser-match.mjs pet_store 9            # 地圖、人數
npx tsx tests/e2e/load.mjs 20 30 solo                      # 房間數、秒數、people|computers|solo
npx tsx tests/e2e/clues.mjs /tmp/clues cat_cafe           # 腳印、標記、目擊與變身；截圖目錄、地圖
npx tsx tests/e2e/solo-full.mjs human pet_store hard       # 真實長度的單人練習
npx tsx tests/e2e/performance.mjs cat_cafe high 2 people   # 地圖、畫質、像素比、people|solo|both
E2E_BUILD=/tmp/my-build npx tsx tests/e2e/reconnect.mjs    # 使用指定的建置
npm run e2e:release                                        # 乾淨環境的安裝、建置與啟動
```

`clues.mjs` 不在 `npm run e2e:*` 內，要像上面那樣單獨執行，每張地圖約一分鐘。

其他 e2e 測試在線索規則加入後還沒有整套跑過，見 [TEST_REPORT.md](TEST_REPORT.md#沒有測試的項目)。

截圖存放在 `/tmp/cat-act-normal-shots`。最近一次結果見 [TEST_REPORT.md](TEST_REPORT.md)。

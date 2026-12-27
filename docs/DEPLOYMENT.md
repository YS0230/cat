# 部署到 Render

整個遊戲是一個 Node Web Service：同一個行程提供網頁、`/health`、`/api/rooms` 與 WebSocket（`/ws`）。設定寫在根目錄的 [`render.yaml`](../render.yaml)。

本文的 Render 規則於 2026-12-27 對照 [Blueprint 規格](https://render.com/docs/blueprint-spec)、[免費方案](https://render.com/docs/free)、[WebSocket](https://render.com/docs/websocket)、[部署流程](https://render.com/docs/deploys) 與 [Node 版本](https://render.com/docs/node-version)。專案本身尚未實際部署過；本機曾用相同的安裝、建置與啟動指令驗證（`npm run e2e:release`），但那是較早的版本。

## 步驟（Blueprint）

1. 把專案推到 GitHub、GitLab 或 Bitbucket。`package-lock.json` 必須一起提交，因為建置使用 `npm ci`。
2. 在 Render Dashboard 選 **New → Blueprint**，連結這個 repository。
3. Render 讀取 `render.yaml` 後會列出服務 `cat-act-normal`。確認方案與地區，按下套用。
4. 等待建置完成，且 `/health` 回應成功。
5. 開啟 `https://<服務名稱>.onrender.com`，先玩一局單人練習，再用另一台裝置加入同一個房間。

也可以選 **New → Web Service** 手動填寫：

| 欄位 | 值 |
|---|---|
| Runtime | Node |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Instances | 1 |
| 環境變數 | `NODE_ENV=production` |

### 套用前要決定的兩件事

- **方案**：`render.yaml` 寫的是 `plan: free`，因為省略這一行時 Render 會建立付費的 `0.5c-512mb`。想避免休眠或多人同時遊玩時，改成 `plan: 0.5c-512mb` 或更高。
- **地區**：寫的是 `singapore`，離台灣玩家最近。服務建立後**不能更改**地區，要換只能重建。

## 環境變數

Render 會自動提供 `PORT`，不要自己設定。其他變數都有預設值，完整清單在 [`.env.example`](../.env.example)。

| 變數 | 預設 | 說明 |
|---|---|---|
| `NODE_ENV` | 無 | 正式環境必須是 `production`，否則不會檢查 WebSocket 的來源 |
| `CLIENT_ORIGIN` | 空 | 額外允許的網頁來源，以逗號分隔。網頁與伺服器同網址時不需要 |
| `PHASE_COUNTDOWN_SECONDS` | 5 | 開場倒數 |
| `PHASE_PREPARATION_SECONDS` | 0 | 貓咪準備；0 表示倒數後直接開始 |
| `PHASE_PLAYING_SECONDS` | 360 | 正式遊戲 |
| `PHASE_RESULTS_SECONDS` | 45 | 結算 |
| `RECONNECT_GRACE_MS` | 60000 | 斷線座位保留時間 |
| `ROOM_EMPTY_TTL_MS` | 30000 | 空房間保留時間 |
| `ROOM_IDLE_MS` | 1800000 | 沒人操作的大廳多久後關閉 |
| `MAX_ROOMS` | 200 | 房間上限 |
| `MAX_CONNECTIONS` | 1000 | WebSocket 連線上限 |

數值不合法時會忽略並在日誌留下 `[config] ignoring invalid …`。

## 只能有一個實例

房間、座位與對戰全部存在行程的記憶體裡。Render 會把每個新連線隨機分給任一實例，所以開兩個實例時，朋友輸入正確的代碼也可能找不到房間。請維持 `numInstances: 1`，不要開啟自動擴展。需要更多容量時，改用 CPU 較高的方案。

## WSS 與來源檢查

- Render 在外層處理 TLS，再以 HTTP 轉給 Node。前端看到網頁是 `https:` 就會自動使用 `wss://`，不需要設定網址。
- 正式環境只接受「`Origin` 的主機與 `Host` 標頭相同」或列在 `CLIENT_ORIGIN` 的網頁。`onrender.com` 網址與自訂網域都符合前者。
- `X-Forwarded-*` 標頭不參與判斷，偽造它們沒有用。

## 自訂網域

1. 服務頁面 → **Settings → Custom Domains**，加入網域。
2. 依畫面指示，在網域商設定 DNS 記錄。
3. 等 Render 驗證並簽發憑證，再用新網址玩一局。

不必修改程式或 `CLIENT_ORIGIN`。

## 免費方案的限制

- **休眠**：15 分鐘沒有流量就會停機，下一位訪客大約要等一分鐘。WebSocket 訊息也算流量，所以有人開著遊戲頁面時不會休眠（頁面每 2 秒會送一次 ping），但也會持續消耗每月 750 小時的額度。
- **隨時可能重啟**：Render 保留重啟免費服務的權利，進行中的房間會消失。
- **效能**：0.1 CPU、512 MB 記憶體。記憶體足夠（10 個滿員房間約 165 MB）。CPU 很吃緊：每間進行中的房間約用掉 Apple M3 單核的 2～3%。**單人練習也一樣**，因為 NPC 和電腦玩家都由伺服器計算，5 人的練習局約 1.5%，9 人的和真人滿房相近。換算到免費方案，合理的期待是同時 1～2 場。這是推估，沒有在 Render 上實測，量測用的也是線索規則加入前的版本。
- **流量**：每位玩家約 20 KB/s，9 人玩完一局（約 7 分鐘）約 75 MB；新訪客第一次載入約 3.4 MB，使用標準或精緻畫質時另加 1.2 MB 的物理模組。流量計入工作區的每月額度。

## 重新部署時會發生什麼

1. Render 先建置新版本。建置失敗時，舊版繼續服務。
2. 新實例通過健康檢查後，**新的連線**全部進入新實例。舊連線仍留在舊實例，對戰可以繼續。
3. 約 60 秒後，舊實例收到 `SIGTERM`。伺服器通知所有玩家「伺服器正在重新啟動」、關閉連線，並在數秒內結束（實測最慢約 1.5 秒）。
4. 玩家的頁面自動重連到新實例，看到「原本的房間已經結束」，再開一間即可，不用重新整理。

因此，**部署會中斷所有進行中的對戰**。在第 2 到第 3 步之間的一分鐘內，兩個實例各有自己的房間：此時斷線的玩家回不到原房間，用代碼加入舊房間的朋友也會看到「找不到這個房間」。

建議在沒有人遊玩時部署。預設每次推送都會自動部署；想手動控制時，在 `render.yaml` 的服務加上 `autoDeployTrigger: "off"`。部署前可以從 `/health` 的 `players` 看目前人數。

## 監看

`GET /health` 回傳：

```json
{"status":"ok","uptime":1,"rooms":0,"players":0,"bots":0,"tickAvgMs":0.039,"tickMaxMs":0}
```

`players` 只計真人，`bots` 是電腦玩家。

`tickAvgMs` 與 `tickMaxMs` 是啟動以來每個遊戲 tick 的平均與最長時間。tick 間隔是 33 ms，平均超過約 15 ms 就該升級方案。

## 部署後的檢查清單

- [ ] `/health` 回傳 `ok`
- [ ] 首頁左下顯示「已連線」
- [ ] 單人練習能開始並玩完一局
- [ ] 三台不同網路的裝置能進入同一個房間並玩完一局
- [ ] 重新整理頁面會回到原本的座位
- [ ] 日誌沒有 `[ws] handler failed` 或 `[room …] tick failed`

# 以人為本序章、刻意練習、臨床倫理模組（2026-12-15）

分支 `claude/person-centred-prologue`，2026-12-15 已合併上線，**開關全關、倫理未登記**。擁有人的要求和完整計劃（證據表、評估方案）在 Claude Doc「ClinicMind Practice：以人為本、刻意練習、臨床倫理」，這裡只記程式怎樣做。

## 三件事和開關

| 部分 | 開關 | 預設 | 存什麼 |
|---|---|---|---|
| 序章「生命的份量」（`/prologue`，首頁卡片，最後一個模組反思頁再出現那句話） | `VITE_PRACTICE_PROLOGUE=true` | 關 | localStorage `cm.practice.prologue.v1`：完成時間＋一句話（最多 500 字） |
| 刻意練習：級別前小目標、級別後難度自評、`/practice` 六個要點、`/practice/log` 練習紀錄、`/practice/warmup` 五分鐘暖身 | `VITE_PRACTICE_DELIBERATE=true` | 關 | localStorage `cm.practice.log.v1`：每輪一行，最多 200 行 |
| 臨床倫理模組 `ethics`「善待與不傷害」（基礎階段最後一個） | `content/REVIEW.md` 登記 | 未登記，學生看不到 | 和其他模組一樣 |

兩個開關關閉時：沒有卡片、沒有路由（網址是找不到頁面）、不寫 localStorage（單元測試檢查）。兩者都不寫資料庫、不傳給督導。

## 序章的五個畫面

1. 停一停：呼吸圓圈（10 秒一次；`prefers-reduced-motion: reduce` 時靜止）。
2. 來的是誰：M 的故事一句一句出現（按「下一句」，`aria-live`），最後是她說「其實都還好，可能是我想太多。」看完全部才有「繼續」。
3. 一句話：甲乙丙三個回應，各自可勾感受（可不勾），按「看看 M 可能帶走什麼」才顯示。不計分、不判對錯。
4. 生命的份量：督導的話（根據擁有人原話整理，**擁有人未審**），署名「—— 你的督導」。
5. 留給以後的一句話：可留空，按「去見 M」存檔回首頁。

每一頁都有「離開序章」。換畫面時焦點移到新標題。

## 刻意練習

- 小目標：練習頁第一題上方，可不填；定了之後整輪都顯示在上方。
- 難度自評：完成級別的卡片裡，三個選項（太容易／有點吃力／太難了），各有不同建議；存檔後寫入紀錄。
- 六個要點：每一點附「試試看」和證據強弱（初步／間接／較強）。引用已在 2026-12-15 核對，見計劃文件。
- 五分鐘暖身 `/practice/warmup`：M 第二次會談的一個片段（四行，對白加動作提示）一直留在上方，下面四步各約一分鐘：她說了什麼、她怎樣說、你有什麼感覺、你會怎樣回應（先說出聲再寫）。最後顯示學生自己寫的回應和一個可能的回應及理由，提醒「不是標準答案」。改寫自 Rousmaniere 第 10 章練習 5。
  - 入口：練習頁第一題、還沒定小目標時，上方一條連結「先暖身」（`?from=` 帶回原頁）；`/practice` 頁頂也有。可跳過，每一步都有「跳過暖身」。
  - 一分鐘只是一條慢慢填滿的細線（`aria-hidden`；減少動態時靜止），不鎖按鈕：吃力的地方應該由學生決定停多久。
  - 什麼都不存（測試檢查 localStorage）。`safeReturn` 只接受本站路徑，防止網址把人帶去別的網站。
- 沒做：轉移情境評估預覽（計劃文件第一輪最後一項，需要擁有人先定評分表）、第二輪各項。

## 倫理模組

- 走讀 2 節：錄音同意（M 很快答應、怕拒絕會麻煩治療師、表姐在機構行政部）；一封請假信（實習生不能證明、沒有診斷名稱）和疲累時的合理化（「停一停」六步）。
- 練習 30 題，兩個技能 `explain-limits`、`hold-boundaries`。
- 放在基礎階段第一個，而且「不鎖後面」（擁有人 2026-12-15 選的）：`stage.yaml` 的 `standalone: [ethics]` 讓它永遠開放、不算在解鎖鏈裡；接案模組照舊第一個解鎖。程式在 `src/progress/rules.ts`（`unlockedModules`、`reviewedPrefix`、`previousInChain`）。`reviewedPrefix` 讓未審核的獨立模組不會擋住後面已審核的模組，所以正式網站在登記前不變。

## 音樂

- 序章有自己的聲景「晨光」（`dawn`）：C 大調柔和底墊，音量跟著 10 秒的呼吸圈以 0.1 Hz 起伏；每 8–14 秒一個五聲音階的輕音。學生在暫停畫面按「播放序章的音樂」才響，寫字時自動變小（沿用聲景的 duck）。
- 在序章時一律用晨光，學生在設定裡選的聲景不被改動；離開序章就回到他選的那個。聲景面板在序章只顯示說明和音量。
- 聲音現在也出現在 `/prologue`、`/practice`、`/practice/log`。
- 版權：在 `src/ambience/sceneBuilders.ts` 裡用程式合成，沒有錄音、取樣或第三方音樂，沒有授權或版稅問題，也不花錢。試聽檔 `docs/audio-previews/dawn.ogg`（30 秒）。

## 插圖

- Muse 任務 M-012，2026-12-15 交了 6 張（sha256 和 README 對過），已轉成 `public/img/*.webp`（共約 278 KB）並接上畫面：
  - `prologue-voice`（清晨的窗）：序章第 1 畫面「停一停」。
  - `prologue-hero`（布上的石頭和茶）：首頁序章邀請卡、序章第 4 畫面「督導的話」。
  - `prologue-letter`（夾著信的筆記本）：序章第 5 畫面「寫給自己」。
  - M 的故事和三個回應兩個畫面刻意不放圖，讓學生專心讀她的話（有測試）。
  - `practice-guide`（轆轤上的碗）：`/practice`；`practice-log`（合起的筆記本）：`/practice/log`。
  - `module-ethics`（玻璃罩下的小苗）：倫理模組在階段頁和模組頁的小圖。`PENDING_ART` 已清空。
- 全部 `alt=""`，因為旁邊的文字已說同一件事。
- 擁有人 2026-12-15 批准全部 6 張。

## 擁有人要審的文字

`src/i18n/en.ts`、`zh-Hant.ts` 的 `prologue`、`deliberate` 兩段；`content/*/stages/foundations/ethics/` 四個檔。

## 瀏覽器測試

- 本機下載不到瀏覽器，所以 `.github/workflows/e2e.yml` 只在這個分支推送時（或手動）於 GitHub Actions 跑 `npm run e2e`，並把截圖上傳成 artifact `person-centred-screens`（保留 14 天）。
- `e2e/build-variants.sh` 多建一個 `dist-person`（埠 4183）：真實課程內容複製到 `.e2e-person`，只在測試用的副本為倫理模組加審核行，兩個開關都打開。正式內容的 `content/REVIEW.md` 沒有改。
- `e2e/person-centred.spec.ts`：英文和繁中 × 桌面 1280×800 和手機 360×740，走完序章、階段頁（倫理第一、開放；接案開放；同盟仍鎖）、倫理模組頁、小目標、`/practice`、`/practice/log`、暖身來回。每頁檢查沒有橫向捲動、圖片載入成功，並截圖到 `test-results/person-centred/`。

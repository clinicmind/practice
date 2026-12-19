# 交接文件

最後更新：2026-12-17（成長／遊戲化第一版，功能分支 `claude/pcp-growth`，由 `claude/person-centred-prologue` 開出，未合併；開關 `VITE_PRACTICE_GROWTH` 預設關）。
最後更新：2026-12-17（個案概念化工作坊加 EFT 個案 R 和 DBT 個案 J，功能分支 `claude/pcp-studio-models`，由 `claude/pcp-studio` 開出，未合併）。
最後更新：2026-12-17（倫理模組 `ethics-care`「照顧自己，也照顧機構」，功能分支 `claude/pcp-ethics-care`，未合併、未登記）。
最後更新：2026-12-17（第五個倫理模組 `ethics-culture`「尊重、權力與文化」，功能分支 `claude/pcp-ethics-culture`，未合併、未登記）。
最後更新：2026-12-17（倫理模組 `ethics-records`「紀錄、報告與保密」，功能分支 `claude/pcp-ethics-records`，未合併、未登記）。
最後更新：2026-12-17（倫理模組 `ethics-boundaries`「界線、網絡與吸引」，功能分支 `claude/pcp-ethics-boundaries`，未合併、未登記）。
最後更新：2026-12-17（第三個倫理模組 `ethics-judgement`，功能分支 `claude/pcp-ethics-judgement`，未合併；之前：個案概念化工作坊 `claude/pcp-studio`、第二個倫理模組 `ethics-risk` `claude/pcp-ethics-risk`、刻意練習書其餘章節 `claude/pcp-dp-book`，三者已合併到 `claude/person-centred-prologue`）。
最後更新：2026-12-17（治療師的德行 `virtues` `claude/pcp-virtues`；個案概念化工作坊 `claude/pcp-studio`、第二個倫理模組 `ethics-risk` `claude/pcp-ethics-risk`、刻意練習書其餘章節 `claude/pcp-dp-book`，三者已合併到 `claude/person-centred-prologue`）。

- 細節：2026-12-17（個案概念化與治療規劃工作坊，在功能分支 `claude/pcp-studio`；之前：走讀決策點的督導評分與回饋，在 `claude/decision-feedback`）。由上一個 session 寫給接手的 session。每完成一個里程碑就更新這一頁。

- 細節：2026-12-17（第二個倫理模組 `ethics-risk`，在功能分支 `claude/pcp-ethics-risk`；之前一筆：走讀決策點的督導評分與回饋，`claude/decision-feedback`）。由上一個 session 寫給接手的 session。每完成一個里程碑就更新這一頁。

**2026-12-14 插圖第一批上線**：擁有人批准的 16 張插圖放在入口頁（主圖、三步驟、階段小圖、虛構個案）、階段頁標題下、模組頁和練習頁標題的級別石頭、完成一個級別的訊息卡、`/progress` 資料少於 5 筆時、督導還沒有班級時、登入頁（只在桌面）、找不到頁面。走讀頁、練習題內、督導看作答的頁面不放圖（`e2e/illustrations.spec.ts` 檢查）。只有入口頁主圖有 alt（i18n `landing.heroAlt`），其他旁邊已有同義文字，alt 留空。檔案在 `public/img/`（WebP，每張 2–3 個寬度），由 `python3 scripts/make-illustrations.py <PNG 資料夾>` 產生，同時寫 `src/illustrations/manifest.ts`；顯示用 `<Illustration>`（`src/illustrations/Illustration.tsx`）。Service worker 不預先快取圖片，第一次顯示時才存（`cm-img-v1`）。**加第二批**：把 PNG 放進同一資料夾，在腳本的 `IMAGES` 加名稱和寬度，重跑腳本，再在頁面放 `<Illustration name=… sizes=…>`；純裝飾的圖 alt 留空。

**2026-12-15 插圖第二批（分支 `claude/illustrations-batch-2`，未合併，等顧問覆核）**：擁有人批准、Claude 覆核的 25 張（sha256 全部吻合 `clinicmind/clinicmind` 的 `inbox/files/M-007/batch-2/README.md`）。放在：20 個模組各一張小圖（階段頁模組列右側 3rem、模組頁標題旁；slug 對應 `MODULE_ART`，單元測試確認 content/ 的 20 個 slug 都有圖）；`reflect-header`（反思頁標題旁，只在桌面）；`join`（加入班級頁，只在桌面）；`self-study`（自學者的首頁，一小張、無文字）；`compare-check`（「比較兩個回應」卡片的說明處，開始作答後就不顯示）。`og-art` 不上網站，用 `node scripts/make-og-image.mjs <og-art.png>` 產生新的 `public/og-image.png`（標題文字沿用原圖，左 55% 純松綠）。走讀頁、練習題內、督導看作答頁仍沒有圖（`e2e/illustrations.spec.ts`）。`make-illustrations.py` 現在可只給新批次的 PNG：找不到 PNG 的舊圖保留原檔和 manifest 那行。第二批 webp 共約 329 KB（單檔最大 26 KB）。`/join` 沒有端到端測試（需要登入但還沒有 profile 的帳號），只經建置和型別檢查，沒在瀏覽器看過。截圖：`docs/screenshots/illustrations-batch-2/`。

**2026-12-17 成長（分支 `claude/pcp-growth`，未合併；開關 `VITE_PRACTICE_GROWTH` 預設關，只認 `"true"`；對學生開放、合併上線前要問擁有人）**：做了規劃 `13-遊戲化規劃.md` 第 3 節九項：首頁「這星期」卡和一個建議的下一步、模組頁和練習地圖的 8 段進度環、自選每週目標（2／3／5）和如果…就…計劃、最近 8 週節奏（每月兩個休息週、多做一次補回、可暫停一週）、只計質素的成長點（每日上限 30、倫理和德行不計）、回訪個案 `/practice/review`（1／3／7／14／30 天，每次最多 5 位，**不寫入作答、不存回答文字**，`ethics-risk` 不回訪）、兩種語氣的完成時刻（技能級別溫暖卡＋第一次才有彩紙；倫理和德行安靜卡、沒有彩紙和提示音）、12 個能力徽章、前後對照（成長頁和反思頁）、每週 `.ics` 提醒。成長頁 `/practice/growth`。沒有排行榜、計時、生命值、貨幣、連續天數、和別人比較。不碰 Supabase，全部從現有作答計出，設定存 `cm.practice.growth.*`。關時沒有路由、沒有卡、不讀寫（單元測試）。程式在 `src/growth/`，文字在 i18n 的 `growth` 區。詳見 `docs/design/2026-12-17-growth.md`（含沒做的事：第 4 節三項、「依督導回饋修改」的得分、成效量度的事件紀錄）。測試：`npm run check` 根目錄 vitest 1843 通過、2 失敗（仍是 `scripts/build-functions.test.ts` 兩個「committed file」，符號連結的 node_modules 造成）；`packages/deid` 142、`packages/ai-feedback` 106 另外跑，全過；`npm run build`（關）和開了開關的建置都成功，兩個頁面是延遲載入的 chunk，只在開的建置出現；主 JS 由 586.8 kB 增至 622.0 kB（gzip 192.9→204.8），大部分是三種語言的文字。新增 `e2e/growth.spec.ts`，`dist-person` 加了 `VITE_PRACTICE_GROWTH=true`，本機沒跑過；GitHub Actions 第一次推送（run 50061612937）：成長 8 個全過，整體 262 通過、7 失敗、4 跳過，7 個失敗和基底 b6098e5 那次（run 50055852700）完全相同，都是手機上刻意練習小目標摺疊標題 `summary.aim-h` 只有 26px，不是本功能造成，要在 `claude/person-centred-prologue` 修。擁有人要審：`growth` 區所有文字，特別是安靜卡、休息週、「建議改輕」和 12 個徽章名稱。

**2026-12-17 成長功能和簡體版開放（擁有人：「全通過全開放，繼續開發」）**：`claude/pcp-growth` 已合併；`VITE_PRACTICE_GROWTH` 改預設開（建置設 `=false` 才關，`dist-extras-off` 四個開關都關）。八個獨立模組的 zh-Hans 已登記 `content/REVIEW.md`。設計和未做的事見 `docs/design/2026-12-17-growth.md`。

**2026-12-17 對學生開放（擁有人：「All approval, 對學生開放」）**：序章、刻意練習、個案概念化與治療規劃工作坊三個開關改成**預設開**（建置設 `VITE_PRACTICE_PROLOGUE=false`／`VITE_PRACTICE_DELIBERATE=false`／`VITE_PRACTICE_STUDIO=false` 才關，Cloudflare 不用動，做法同 `VITE_PRACTICE_EXTRAS`）。八個基礎階段獨立模組（ethics、ethics-risk、ethics-judgement、virtues、ethics-culture、ethics-records、ethics-boundaries、ethics-care）的 en 和 zh-Hant 已登記 `content/REVIEW.md`；zh-Hans 未登記（簡體版看不到這八個模組，要另外問擁有人）。督導回饋開關 `FEEDBACK_ENABLED` 早上已由另一次工作打開，這次沒有改動。

**2026-12-15 督導評分與回饋（分支 `claude/supervisor-feedback`，未合併，等顧問覆核）**：督導在 `/supervisor/students/:id` 給每則作答 1–4 分和留言（草稿／發佈；發佈後可改，會標「發佈後已修改」），一鍵發佈所有草稿（先確認）；班級頁多「待評」欄和 CSV 匯出（UTF-8＋BOM、下載前警告、只在瀏覽器產生，防公式注入）；學生在練習題下看到「督導回饋」卡，首頁有「回饋」連結（未讀數存 localStorage），`/feedback` 頁列出已發佈回饋。**開關 `FEEDBACK_ENABLED` 預設關**，在 `src/feedback/flag.ts`：顧問把它改成 `true` 並推送即可，Cloudflare 不用動（建置也可用 `VITE_FEEDBACK_ENABLED=true`）。關閉時沒有介面、沒有路由、不讀新表（單元測試檢查 `db.reads`）。資料庫：`supabase/migrations/0009_attempt_feedback.sql`（`attempt_feedback`、`decision_feedback` 兩張表，不用 `target_kind`：才有真外鍵和 cascade；RLS：只有該班督導讀寫，學生只讀自己的 released，release 寫 audit_log 不含內容；released 不可退回 draft；時間戳由觸發器寫）。**0009 未套用**，步驟見 `docs/SETUP-class.md` D 部分。分數標籤是草稿：`SCORE_LABELS_REVIEWED = false`（`src/feedback/scoreLabels.ts`）。e2e 用 `dist-feedback`（埠 4182，`VITE_FEEDBACK_FAKE_API=true`，假後端 `src/feedback/fakeBackend.ts`，假資料在頁面內，測試要用連結移動、不能 reload；正式建置不含它，有測試）。截圖：`docs/screenshots/supervisor-feedback/`。測試：`npm run check` 1546＋142＋106；`npm run e2e` 211 通過、4 跳過；`npm run build` 成功；pglite RLS 測試 25 個（`supabase/tests/attemptFeedback.test.ts`）。**沒做／沒測**：走讀決策點回饋只有資料表和 RLS，沒有介面；反思留言沒做；RLS 只在 pglite 測過，沒在真實 Supabase 跑；學生看不到別人回饋這條，元件測試的假資料庫不模擬 RLS（由 pglite 測試負責）；沒測 Safari／真機；介面文字和分數標籤擁有人沒審；練習頁的回饋卡只在該題顯示時出現（頁面預設開在第一題未作答的題目，要按「上一題」才看到較早題目的卡，完整清單在 `/feedback`）。

**2026-12-15 沉浸（分支 `claude/immersive-ambience`，未合併，等顧問覆核）**：背景聲景（診室／庭園／細雨，瀏覽器用 Web Audio 即時生成，沒有音檔、沒有新依賴）、專注模式、頁面轉場、完成級別的鐘聲。**預設關閉，重新整理不自動播放。** 程式在 `src/ambience/`（聲音）和 `src/immersive/`（專注、轉場）。設計、理由、調參數表：`docs/design/2026-12-15-immersive.md`。試聽檔：`docs/audio-previews/*.ogg`（各 10 秒單聲道，`npx tsx scripts/render-ambience-previews.ts` 重新產生，要有 ffmpeg）。截圖：`docs/screenshots/immersive/`。測試：`npm run check` 1492＋142＋106；`npm run e2e` 192 通過、4 跳過；主 JS ＋11.4 kB（gzip ＋4.3 kB），延遲載入的聲音程式 6.6 kB（gzip 2.9 kB）。**沒有用耳朵聽過**（環境沒有喇叭），只量了數字；只在無頭 Chromium 測過，沒測 Safari／iPhone。新介面文字 `ambience`、`focusMode` 擁有人沒審過。坑和規則見第 5 節「沉浸」。

**2026-12-15 以人為本序章、刻意練習、臨床倫理模組（2026-12-15 擁有人選「先上線，開關保持關」，已快轉合併到 `claude/modest-meitner-ttiru5`，commit 3f35c94；兩個開關仍關、`ethics` 未登記，學生看不到任何新東西。督導帳號會看到倫理模組標「未審核」，和其他未審核模組一樣。對學生開放要再問擁有人）**：序章 `/prologue`（`VITE_PRACTICE_PROLOGUE`，預設關，有音樂「晨光」和 3 張插圖）、刻意練習的小目標／難度自評／`/practice`／`/practice/log`／`/practice/warmup` 五分鐘暖身（`VITE_PRACTICE_DELIBERATE`，預設關）、基礎階段第一個、獨立不鎖後面的模組 `ethics`（未登記 `content/REVIEW.md`，學生看不到）。擁有人已批准音樂和 M-012 的 6 張插圖。只存 localStorage，不碰 Supabase。設計和沒做的事：`docs/design/2026-12-15-person-centred.md`。測試：`npm run check` 1609＋142＋106 通過。瀏覽器測試在 GitHub Actions 跑（`.github/workflows/e2e.yml`，`dist-person` 建置，截圖 artifact `person-centred-screens`），本機沒有 Chromium，**不要在本機安裝或啟動瀏覽器**。

**2026-12-16 刻意練習第二輪（只在功能分支 `claude/person-centred-prologue`，未合併；擁有人要求上線前先問）**：說出聲再打字的提示、困難級作答前「停十秒」（那個詞不儲存）、練習紀錄頁的每週節奏卡、可列印的練習單 `/practice/worksheets`（看聽感覺、小步角色扮演、督導時段練習），督導班別頁有連結。全部在 `VITE_PRACTICE_DELIBERATE` 後面。另外：2026-12-15 那次只改文件的 a282edc，Cloudflare 第一次建置失敗、第二次成功（15:54Z），正式網站是 a282edc。

**2026-12-16 第三輪（同一功能分支，未合併）**：`e2e/person-centred.spec.ts` 每張截圖都跑 axe 和手機 44px 目標檢查，找到並修好三個問題（序章「離開序章」、暖身「跳過暖身」在手機太小；「停十秒」標題跳級）。轉移評估草稿（A／B 兩版各 8 個情境、量表、盲評程序）在擁有人的 Claude Doc，不在 repo，以免學生看到題目；設計摘要見 `docs/design/2026-12-15-person-centred.md` 最後一節。

**2026-12-17 工作坊的 EFT 和 DBT 個案（分支 `claude/pcp-studio-models`，由 `claude/pcp-studio` 開出，未合併；開關 `VITE_PRACTICE_STUDIO` 仍關）**：清單分三組（通用 M、L、W；EFT；DBT）。R（EFT）九步：資料、呈現的問題、會談標記分類、情緒類別、核心痛苦和情緒基模、任務計劃、頭兩句、新資料（第 13 次牛奶）、並排加 7 項自我檢查。J（DBT）九步：資料、風險（必填，排第二）、生物社會解釋、目標優先次序、行為鏈分析（打亂的環節用上移／下移按鈕排序）、解決方案、承諾、新資料（第 11 次缺席之後）、並排加 8 項自我檢查。每個個案的步驟由 `stepsFor` 依 `kind` 決定；EFT、DBT 的步驟和比較畫面在 `src/studio/eft.tsx`、`dbt.tsx`，共用部件在 `parts.tsx`。**J 依課程沒有自我傷害史**（任務說明以為有；照 `CLIENT_DBT.md` 第 0 節沒改），風險一步是最上層的檢查，示範寫明有想法時當天諮詢督導。測試：`npm run check` 的根目錄 vitest 1773 通過、2 失敗（仍是 `scripts/build-functions.test.ts` 兩個「committed file」，符號連結的 node_modules 造成，和本功能無關）；因為 `&&` 在失敗處停下，`packages/deid` 142、`packages/ai-feedback` 106 另外跑，全過；`tsc` 通過；開了開關的 `vite build` 成功。`e2e/studio.spec.ts` 加了中英文 360px 走完 J，**本機沒跑過**，只在 GitHub Actions 跑。擁有人要審：見設計文件「擁有人要審的文字」新增的 6 點。

**2026-12-17 個案概念化與治療規劃工作坊（分支 `claude/pcp-studio`，由 `claude/person-centred-prologue` 開出，未合併；對學生開放前要問擁有人）**：`/practice/studio` 三個虛構個案（M 到第 6 次會談、驚恐的大學生 L、有被動求死念頭的照顧者 W），一步一畫面：資料、問題清單、（W 的風險：三格必填，示範寫明當天諮詢督導）、5P 格（按選項分類，不用拖拉）、維持機制和反證、文化、對個案說的頭兩句、治療計劃（目標連到循環的部分）、新資料後修改、和「一個好版本」並排加 8 項不計分的自我檢查。開關 `VITE_PRACTICE_STUDIO`（預設關；關時沒有路由、沒有連結、不寫 localStorage，建置也不含程式和文字；主 JS 只多 0.2 kB gzip）。入口在 `/practice`。作答只在頁面；按鈕才存 `cm.practice.studio.v1`（每個個案一份、有上限、可刪）；可列印。不碰 Supabase。文字全在 `src/studio/content/en.ts`、`zh-Hant.ts`（簡中自動產生，不提交）。詳見 `docs/design/2026-12-15-person-centred.md`「個案概念化與治療規劃工作坊」。測試：`npm run check` 1681 通過、2 失敗（`scripts/build-functions.test.ts` 兩個「committed file」測試，原因是這個工作目錄的 node_modules 是符號連結，esbuild 的路徑註解不同；改動前的基線同樣失敗，和本功能無關）；`packages/deid` 142、`packages/ai-feedback` 106 另外跑，全過。新增 `e2e/studio.spec.ts`（`dist-person` 也開了工作坊；e2e workflow 也在這個分支推送時跑），**本機沒跑過**。擁有人要審：兩個 content 檔；五條標「細節待核對」的文獻；M 的量度用她的情緒紀錄而不是量表分數（依 CLIENT_M.md）。
**2026-12-17 刻意練習第四輪：Rousmaniere 全書的實作內容（分支 `claude/pcp-dp-book`，從 `claude/person-centred-prologue` 開出，未合併；同一個開關 `VITE_PRACTICE_DELIBERATE`，正式網站不變）**：練習單 `/practice/worksheets` 改為四組八張（看／聽／感覺拆開、耐力階梯用虛構個案 M、R、J 的句子、檢視自己的每一步、看專家錄影要有准許、練某個取向並連到 EFT／DBT 階段）；新頁 `/practice/inner-game`「練習很難的時候」（三步，什麼都不存）；新頁 `/practice/supervision`「帶去督導」（可列印的單＋給督導的八點，督導班別頁有連結）；`/practice` 加「更長的路」五點，證據強弱照舊標示。細節、要審的文字和未核對的引用：`docs/design/2026-12-15-person-centred.md`「刻意練習」第四輪。e2e 新測試只在 GitHub Actions 跑，本機沒跑；`.github/workflows/e2e.yml` 只在推送到 `claude/person-centred-prologue` 時自動跑，這個分支要手動觸發（`gh workflow run e2e.yml --ref claude/pcp-dp-book`，會用 Actions 分鐘），或合併回 `claude/person-centred-prologue` 後自動跑。

**同日追加**：倫理模組改放基礎階段第一個、不鎖後面（`standalone`）；序章專用音樂「晨光」（程式合成，無版權問題）；6 張插圖（Muse M-012）已收到並接上序章、首頁序章卡、`/practice`、`/practice/log` 和倫理模組小圖，等擁有人批准圖片。

**2026-12-17 倫理模組 `ethics-boundaries`「界線、網絡與吸引」（分支 `claude/pcp-ethics-boundaries`；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，放在 `ethics-records` 之後（`standalone`）。新的虛構個案 T，第 17、18 次會談（休假和中斷、WhatsApp 和 Instagram、颱風改視像、行山隊的雙重關係、實習生自己的感受帶去督導），6 個決策點；30 題練習（`boundary-with-warmth`、`bring-it-to-supervision` 各 15 題）、30 個示範、4 條反思。依據 Pope & Vasquez 第 15、24、25、26 章。和 `ethics-care` 分支合併時 `stage.yaml` 和三個計數會衝突，兩邊都加。擁有人要審的地方見設計文件。

**2026-12-17 倫理模組 `ethics-records`「紀錄、報告與保密」（分支 `claude/pcp-ethics-records`，由 `03d4a4a` 開出；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，1.0.0。走讀 2 節（第 10 次：酒店人力資源部來電要報告，M 先說「寫什麼都可以」，最後知情地拒絕；第 13 次：M 要求看檔案，治療師用平白的話解釋字眼，M 要求刪掉一句關於母親的話，改為加入她的說法），6 個決策點（4 選擇、2 自由作答）；練習 30 題，技能 `honour-refusal`、`share-results`；4 條反思。放在 `virtues` 之後、`intake` 之前，兩個 `stage.yaml` 和英文 `standalone` 都加了。M 沒有分數也沒有診斷名稱；分數題用其他虛構個案。依據 Pope & Vasquez 第 16、20、21 章和紀錄相關段落（改寫，7 字詞串比對 0 重疊）和 `07-澳門法規條文整理.md`（第 18/2020 號法律第三十四條、第 8/2005 號法律第七、十一條）。新測試：`build-content.test.ts` 的 `the ethics-records module` 一段（順序、未登記、正式課程不變、結構、誰在說、禁用字詞和分數、只引法規檔的法律）；計數 插圖 24→25（`PENDING_ART` 加 `ethics-records`）、AI 成本 720→750 題、選項長度 24→25 個模組。另一分支同時加 `ethics-culture`，合併時 `stage.yaml` 和這三個計數會衝突。擁有人要審的 5 點見設計文件「倫理模組 `ethics-records`」和「擁有人要審的文字」。測試：`npm run check` 的 vitest 1728 通過、2 失敗（`scripts/build-functions.test.ts`，符號連結，已知）；tsc 兩次都過；`packages/deid` 142、`packages/ai-feedback` 106 另外手動跑，通過。沒跑 e2e（本機沒有瀏覽器）。

**2026-12-17 治療師的德行 `virtues`（分支 `claude/pcp-virtues`；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，1.0.0，依據 Waring《The Healing Virtues》第 1–8 章（只寫章號、全部改寫）。走讀 2 節（第 8 次「我用掉了一次」、第 14 次「我只是懶」），6 個決策點（4 選擇、2 自由作答）；練習 30 題，技能 `epistemic-humility`、`invite-agency`；4 條反思（含序章「生命的份量」和第 7 章取向比較）。放在 `ethics-risk` 之後、`intake` 之前，兩個 `stage.yaml` 和英文 `standalone` 都加了。另一分支可能在同位置加 `ethics-judgement`，測試只要求相對順序。新測試：`the virtues module` 一段（順序、未登記、正式課程不變、結構、示範回應不用德行字眼作判決）；`ethics-risk` 順序測試放寬為只看前兩個；計數 22→23 模組、660→690 題，`PENDING_ART` 加 `virtues`。擁有人要審的 5 點見設計文件「治療師的德行」和「擁有人要審的文字」。測試：vitest 1713 通過、2 失敗（`build-functions`，符號連結，已知）；tsc 兩次都過；`packages/deid` 142、`packages/ai-feedback` 106 手動跑通過。沒跑 e2e。

**2026-12-17 第二個倫理模組 `ethics-risk`「當個案說不想活」（分支 `claude/pcp-ethics-risk`，由 `claude/person-centred-prologue` 開出；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，1.0.0。走讀 2 節（第 4 次：M 工作受挫後有被動念頭，低至中度；第 5 次：M 缺席），6 個決策點；練習 30 題，技能 `ask-directly`、`plan-safety`；4 條反思。放在 `ethics` 之後，兩個 `stage.yaml` 都加了，英文 `standalone` 也加了，所以不擋解鎖鏈。正式建置的輸出和改動前只差 index.json 多一行 `reviewed:false`（督導帳號會看到它標「未審核」，和 `ethics` 一樣）。新測試：`scripts/build-content.test.ts` 的 `the ethics-risk module` 一段（順序、未登記、正式課程不變、結構、不含方法字詞）、`rules.test.ts` 兩個獨立模組並排；改了三個計數（插圖 21→22 並把 `ethics-risk` 放進 `PENDING_ART`、AI 成本 630→660 題、選項長度 21→22 個模組）。內容依據 Pope & Vasquez 第 22、15、17 章（改寫）和 `07-澳門法規條文整理.md`（只用第 18/2020 號法律第三十四條「保密是義務、有界限」，處置一律寫「按機構程序、當天找督導」）。擁有人要審的 5 點和設計見 `docs/design/2026-12-15-person-centred.md`「第二個倫理模組」和「擁有人要審的文字」。測試：`npm run check` 的 vitest 1659 通過、2 失敗（`scripts/build-functions.test.ts`，因 node_modules 是符號連結，已知）；tsc 兩次都過；`packages/deid` 142、`packages/ai-feedback` 106 通過（因 vitest 失敗，`check` 不會自動跑到這兩個，另外手動跑）。沒跑 e2e（本機沒有瀏覽器）。

**2026-12-17 第三個倫理模組 `ethics-judgement`「當理由聽起來很合理」（分支 `claude/pcp-ethics-judgement`，由 `claude/person-centred-prologue` 開出；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，1.0.0。走讀 2 節（實習生的兩個星期：同事的速效方法、遲到和被動語態的紀錄；星期五晚上的藉口、機構的八次上限和向統籌提出），5 個決策點；練習 30 題，技能 `name-the-rationalisation`、`speak-up`；4 條反思。放在 `ethics-risk` 之後，兩個 `stage.yaml` 和英文 `standalone` 都加了。新測試：`build-content.test.ts` 的 `the ethics-judgement module` 一段（順序、未登記、正式課程不變、結構、每題情境寫明誰在說、不提擁有人不准引用的媒體），`rules.test.ts` 三個獨立模組並排；`ethics-risk` 的順序測試改成只檢查「緊接 `ethics`」；計數 插圖 22→23（`PENDING_ART` 加 `ethics-judgement`）、AI 成本 660→690 題、選項長度 22→23 個模組。依據 Pope & Vasquez 第 8–14 章（改寫、情境原創）和 `07-澳門法規條文整理.md`。擁有人要審的 5 點見 `docs/design/2026-12-15-person-centred.md`「第三個倫理模組」和「擁有人要審的文字」。另有分支 `claude/pcp-virtues` 也從同一點開出，合併時 `stage.yaml` 和三個計數可能衝突。測試：`npm run check` 的 vitest 1716 通過、2 失敗（`scripts/build-functions.test.ts`，因 node_modules 是符號連結，已知）；tsc 兩次都過；`packages/deid` 142、`packages/ai-feedback` 106 另外手動跑，通過。沒跑 e2e（本機沒有瀏覽器）。

**2026-12-17 尊重、權力與文化 `ethics-culture`（分支 `claude/pcp-ethics-culture`，從 03d4a4a 開出；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，1.0.0，依據 Pope & Vasquez 第 1–7 章（只寫章號、全部改寫、情境原創；7 字詞串比對全書為 0）。走讀 2 節，用 M 未佔用的第 10 次（「如果你覺得好」：說出建議的份量；「不孝順……你明白的」；媽媽的平安符）和第 13 次（「你的督導會看到嗎？」：紀錄和督導；想和媽媽一起來，說出能力界限、帶去督導），6 個決策點（4 選擇、2 自由作答）；練習 30 題，技能 `name-the-power`、`cultural-humility`；4 條反思。放在 `virtues` 之後、`intake` 之前，兩個 `stage.yaml` 和英文 `standalone` 都加了。另一個 agent 同時從同一 commit 加 `ethics-records`：合併時 `stage.yaml`、三個計數（插圖、AI 成本、選項長度）和本頁會衝突，計數要再加一。新測試：`build-content.test.ts` 的 `the ethics-culture module` 一段（緊接 `virtues`、未登記、正式課程不變、結構、示範回應不把整個群體說成一個人、不提擁有人不准引用的媒體）；計數 插圖 24→25（`PENDING_ART` 加 `ethics-culture`）、AI 成本 720→750 題、選項長度 24→25 個模組。擁有人要審的 5 點見設計文件「尊重、權力與文化」和「擁有人要審的文字」。測試：`npm run content` 通過；`npm run check` 的 vitest 1727 通過、2 失敗（`scripts/build-functions.test.ts`，符號連結，已知）；tsc 兩次都過；`packages/deid` 142、`packages/ai-feedback` 106 另外手動跑，通過。沒跑 e2e（本機沒有瀏覽器）。

**2026-12-17 照顧自己，也照顧機構 `ethics-care`（分支 `claude/pcp-ethics-care`，從 f45f5bf 開出；未合併、未登記 `content/REVIEW.md`，學生看不到）**：英文和繁中，1.0.0，依據 Pope & Vasquez 第 17、18、19、23、27 章（改寫、情境原創；7 字詞串比對全書為 0）和 `07-澳門法規條文整理.md`（只用第 18/2020 號法律第三十八條，寫明是否適用於實習生未能確定）。走讀是實習生自己的第 10 週（快要撐不住、督導、同事、T 先生說被執勤人員惡劣對待）和第 14 週（H 太太的投訴、正式投訴、團隊會議提出「突然缺席」計劃），不用 M 的會談號，M 沒有出現；6 個決策點（4 選擇、2 自由作答）；練習 30 題，技能 `ask-for-support`、`respond-to-complaint`；4 條反思（含三行自我照顧計劃）。放在 `ethics-records` 之後、`intake` 之前，兩個 `stage.yaml` 和英文 `standalone` 都加了。另一個 agent 同時加 `ethics-boundaries`：合併時 `stage.yaml`、三個計數和本頁會衝突，計數要再加一。新測試：`build-content.test.ts` 的 `the ethics-care module` 一段（相對位置、未登記、正式課程不變、結構、三行計劃、標題不用會談號、誰在說、禁用字詞／分數／血腥字詞、只引法規檔的法律）；計數 插圖 26→27（`PENDING_ART` 加 `ethics-care`）、AI 成本 780→810 題、選項長度 26→27 個模組。擁有人要審的 5 點見設計文件「照顧自己，也照顧機構」和「擁有人要審的文字」。測試：`npm run content` 通過；`npm run check` 的 vitest 1742 通過、2 失敗（`scripts/build-functions.test.ts`，符號連結，已知）；tsc 兩次都過；`packages/deid` 142、`packages/ai-feedback` 106 另外手動跑，通過。沒跑 e2e（本機沒有瀏覽器）。

**先讀這段（2026-12-13 現況摘要）**：下面第 1 節表格裡寫「未合併」「等顧問覆核」的分支，**全部已合併並上線**：無障礙與效能、比較兩個回應、學生功能（再改一次等）、自學模式＋離線、學習證據、簡體中文（20 個模組已登記）、公開入口頁、12 項使用問題、選項長度偏誤兩輪、「下一題」捲回頁頂。內容方面，基礎 8 個、EFT 1–6、DBT 1–6 共 20 個模組三種語言都已登記（DBT 4–6 在 2026-12-06 登記；選項長度修正後的版本在 2026-12-13 登記）。報告功能仍然關閉，`0005`、`0006` 仍未套用。第 1 節的狀態欄保留當時的寫法，只作歷史紀錄；現在真正要做的事見第 6 節開頭。最後一次完整測試：`npm run check` 1401＋142＋106、`npm run e2e` 165 通過、4 跳過（2026-12-13 無障礙掃描擴大到新畫面後，見第 5 節「無障礙與效能」末段）。

## 1. 現況

正式網站已部署在 Cloudflare，並已連上 Supabase（建置紀錄顯示 `[mode] CLOUD`）。

| 部分 | 狀態 | 驗證 |
|---|---|---|
| 階段 1：走讀、練習、反思 | 完成 | 單元測試＋端到端 |
| 介面設計（2026-11-15 重做） | 完成 | 桌面英文、桌面繁中、手機 360px 逐頁截圖檢查 |
| 基礎階段 8 個模組，英文和繁中 | 完成，兩種語言都已審核登記 | 建置腳本逐項對照兩種語言的結構 |
| 語言切換（英文／繁中） | 完成 | 單元測試＋端到端 |
| 簡體中文（zh-Hans） | **已登記上線（2026-12-11）**。由已審核的繁中自動產生（OpenCC `tw→cn`＋`content/zh-Hans-terms.yaml` 37 條用語），**沒有登記 `content/REVIEW.md` 的 zh-Hans，所以正式網站不出現「简体中文」**，正式建置輸出和改動前逐檔相同。樣本給擁有人看：`docs/reviews/2026-12-10-zh-hans-sample.md` | 單元測試＋端到端（開閘的測試建置）。詳見第 4 節「簡體中文」 |
| 階段 2：登入、雲端進度、督導後台 | 程式完成，已上線 | 權限規則只在行程內 Postgres 測過，見第 3 節 |
| 多階段支援（建置、路由、階段解鎖、階段清單） | 完成，已合併上線（2026-11-16）。督導後台的階段開關和多階段讀取已完成並上線（2026-11-22）。`0004_cohort_stages.sql` 尚未套用到正式專案，見第 2 節 | 單元測試＋端到端＋行程內 Postgres 權限測試；用真實內容在瀏覽器確認首頁不變、舊網址 `/m/...` 自動轉到 `/s/foundations/m/...`、進度保留 |
| 階段 3 Task 1：去識別化掃描器 | 完成 | 142 個測試 |
| 階段 3 Task 2：報告撰寫介面 | 完成並上線（2026-11-22）。介面預設完全隱藏（`reportsEnabled` 預設關），正式網站不會改變。提交經注入的 `ReportSubmitter`，預設回「報告功能尚未開放」；沒有後端 | 單元測試＋端到端（用打開開關的另一個建置和假後端） |
| 階段 3 Task 3–4（本文件「報告後端」）：資料表、Edge Function `reports`、Drive、真實 `ReportSubmitter` | 程式完成，已合併上線（2026-11-23），但**從未連上真實的 Supabase 或 Google**，`0005_reports.sql` 未套用。`reportsEnabled` 仍預設關；正式建置的行為不變 | 單元測試（模擬 `fetch`、行程內 Postgres）。冒煙測試見 `docs/SETUP-reports.md` 第 4 節，尚未做 |
| 階段 3 督導評閱、保存期限（`0006`）、督導後台的 Drive 連線狀態 | 程式完成並合併上線（2026-11-23），但未啟用。`reportsEnabled` 關閉時正式網站看不到（路由不存在、沒有連結、不呼叫後端）。`0006` 未套用。規準各級描述是草稿，未經擁有人審核 | 單元測試＋pglite 權限測試＋端到端（正式建置 `/supervisor/reports` 是找不到頁面）。沒連過真實 Supabase／Google |
| 階段 5（EFT）模組 1–6，英文和繁中 | **已審核登記並上線（2026-11-26）**。學生要等督導在班級的「階段」小節勾選後才看得到 | 單元測試＋端到端 |
| 階段 6（DBT）模組 1 `dbt-validation`、2 `dbt-commitment`、3 `dbt-chain`，英文和繁中 | **已審核登記並上線（2026-11-26）**。學生要等督導在班級的「階段」小節勾選後才看得到。審核意見和修改在 `docs/reviews/2026-11-26-owner-review-eft-dbt.md` | 單元測試＋端到端 |
| 階段 6（DBT）模組 4 `dbt-solutions`、5 `dbt-dialectics`、6 `dbt-tib`，英文和繁中 | 內容寫完，**未登記 `content/REVIEW.md`**，等擁有人審核（分支 `claude/dbt-m4-m6b`，**尚未合併**到部署分支）。預審報告 `docs/reviews/2026-12-05-dbt-m4-m6-prereview.md`。正式建置只輸出模組 1–3 的檔案；`index.json` 會列出 4–6 的標題但 `reviewed:false`，學生看不到（有單元測試）。新技能譯名待確認，見 `docs/plans/2026-11-15-zh-hant.md` | `npm run check` 1043＋142＋106 通過；`npm run e2e` 72 通過、4 跳過（基線相同）；審核工作台對三個模組的自動預檢警告都是 0。端到端沒有專門檢查模組 4–6 的畫面，沒有在真實瀏覽器看過 |
| 無障礙與效能檢查（分支 `claude/a11y-perf`，2026-12-06，**未合併**） | 完成，等顧問覆核。axe-core 掃描中英、桌面和 320px：修正 1 個對比問題、1 個標題層級問題、一批小於 44px 的連結；中文字型 CSS 改成只在需要時載入；督導和報告頁改成按需載入。內容、`supabase/`、`content/` 沒動 | `npm run check` 1146＋142＋106 通過；`npm run e2e` 98 通過、4 跳過（基線 86＋4；新增 `e2e/a11y.spec.ts` 12 個）。細節見第 5 節「無障礙與效能」 |
| 自學模式＋離線 PWA（2026-12-10，已上線） | 完成，等顧問覆核。未登入者在登入頁可選「不用帳號，直接練習」，用本機 store，全部已審核階段開放，沒有督導／報告／AI。可安裝、可離線。自學者之後登入班級時，會先問要不要把這部裝置的作答帶進帳號（見第 5 節「自學模式與離線」）。沒動 `content/`、`supabase/`。 | `npm run check` 1185＋142＋106 通過（基線 1164＋142＋106，新增 21）；`npm run e2e` 109 通過、4 跳過（基線 103＋4，新增 6）。截圖檢查：正式建置登入頁和自學首頁，英文／繁中，1280 和 360px，無水平捲動 |
| 學習證據（2026-12-10，已上線） | 完成，等顧問覆核。學生「我的進步」頁（`/progress`）、督導「證據」面板（班級頁每班一塊）、匯總 CSV、評估方案草稿 `docs/research/evaluation-protocol.md`。不新增資料表、不新增 migration、不收集新資料。在 extras 開關內 | `npm run check` 1216＋142＋106 通過（基線 1164，新增 52）；`npm run e2e` 113 通過、4 跳過（基線 103＋4，新增 10）。桌面和 360px、英文和繁中都截圖檢查過（虛構資料）。細節見下方「學習證據」段 |
| 公開入口頁＋分享預覽＋搜尋引擎（2026-12-12，分支 `claude/public-landing`，**未合併**） | 完成，等顧問覆核。未登入者的首頁（`/`，以及公開的階段頁、模組頁網址）先顯示入口頁：一句話說明、三階段和模組數（讀課程內容，不寫死）、「不用帳號，直接練習」為主按鈕、「班級登入」為次按鈕、怎樣用 3 步、這不是什麼、個案都是虛構的。字串在頂層鍵 `landing`（英文、繁中手寫，簡中自動產生）。連結預覽：`index.html` 的 Open Graph／Twitter 標籤＋`public/og-image.png`（1200×630，`node scripts/make-og-image.mjs` 產生）。`robots.txt`、`sitemap.xml`（正式建置：首頁＋3 個階段頁＋20 個模組頁）、每個階段和模組一個有自己 title／description／canonical 的 HTML 檔，建置時由 `scripts/seo.ts` 產生。私頁 `noindex`（頁面內標籤＋`public/_headers`）。沒有追蹤碼、沒有 cookie。沒動 `content/`、`supabase/` | `npm run check` 1336＋142＋106 通過；`npm run e2e` 135 通過、4 跳過（既有）；三語×桌面／360px 截圖檢查 |
| 使用問題修正（2026-12-13，分支 `claude/usability-fixes`，**未合併**） | 完成，等顧問覆核。測試者在真實瀏覽器回報 12 項，全修。細節見第 5 節「使用問題修正」 | `npm run check` 1384＋142＋106 通過（基線 1336＋142＋106）；`npm run e2e` 全過（基線 135 通過、4 跳過）。桌面 1280／手機 360px、英文／繁中截圖檢查，無水平捲動 |
| 選項長度偏誤（2026-12-13，分支 `claude/length-bias`，**未合併、未登記**） | 完成，等顧問覆核和登記。測試者發現貼切（strong）選項常是最長的。量度：103 個選擇題決策點，貼切選項最長的比例 英文 92%／繁中 91%（隨機基線 33%），比值（strong 字數 ÷ 其他平均）平均 2.7。只修比值 ≥ 3.0 的 38 個決策點（18 個模組），做法是加長 workable／weak 選項、保留它們原本的臨床問題；strong、`actual`、`note`、`rationale` 沒改。修後：比值 ≥ 3.0 英文 31→0、繁中 33→0；最長比例 77%／74%；比值平均 1.6／1.5。**仍有約 52 個決策點比值在 1.4–3.0，長度線索只是減輕，沒有消除**。18 個模組 `version` 1.0.0 → 1.0.1（英文、繁中），**未登記 `content/REVIEW.md`**，所以這個分支原樣在正式建置會少 18 個模組。要登記 54 列（英文、繁中、簡中各 18；簡中已在 2026-12-11 登記，所以也要改）。細節和模組清單：`docs/reviews/2026-12-13-option-length-audit.md`。新增離線量度腳本 `scripts/option-length-audit.ts` | `npx vitest run scripts/option-length-audit.test.ts` 16 通過。分支原樣：`npm run check` 4 失敗（都是未登記造成）；`npm run e2e` 4 失敗（同）。**模擬登記（只在本機，沒提交）：`check` 1400＋142＋106 全過、`e2e` 150 通過＋4 跳過**（基線 1384＋142＋106、150＋4）。改了 `e2e/build-variants.sh` 的寫死版本 |
| 階段 4：AI 回饋 | 設計規格已定。AI 回饋的成本估算（成本腳本 19 個單元測試；定價 2026-11-23 讀官方定價頁）和一致性檢驗設計在 `docs/plans/2026-11-23-ai-feedback-*.md`，沒有實作、沒有呼叫付費 API。DBT 的個案 Client J 和 EFT 的 Client R 都已確認 | — |

分支 `claude/zh-hans` 的測試（2026-12-10，基線同為 1164＋142＋106、e2e 103＋4 跳過）：`npm run check` 1201＋142＋106 個通過（新增 37 個：轉換 14、建置 11、樣本 3、介面和切換 9）；`npm run e2e` 108 個通過（新增 5）、4 個跳過（同一批需要服務金鑰的測試）。

**2026-12-17 督導評分與回饋已打開**：擁有人 12-17 說「I approve every decision, follow your recommendations」。0009 已在 12-16 套用並驗證。`FEEDBACK_ENABLED = true`、`SCORE_LABELS_REVIEWED = true`（尚未達到／部分達到／達到／超越）。驗證：check 1620＋142＋106、e2e 230 過 4 跳（之後改一行 feedback.spec，該檔 11 個重跑全過）。下一步：Muse M-013 用兩個測試學生確認回饋隔離。
**2026-12-17 走讀決策點的督導評分與回饋（分支 `claude/decision-feedback`，未合併，等顧問覆核）**：督導在 `/supervisor/students/:id` 的「療程走讀的答案」每個答案下面有同一個 `FeedbackForm`（分數 1–4、留言、存草稿、發佈；發佈後可改）。重用既有元件，只把 `FeedbackForm` 的 `attemptId` 屬性改名 `targetId`，`FeedbackRow` 拆成 `FeedbackCore`＋`attemptId`（練習）或＋`decisionRowId`（走讀，是 `decisions` 表那一列的 id，不是決策點代號 d1）。**沒有新增或修改 migration**，只用 0009 的 `decision_feedback`。重點：
- 「發佈所有草稿」同時發佈練習和走讀草稿；確認訊息和結果都分開寫兩個數字（`releaseAllConfirm(練習, 走讀, 名)`、`releasedAll(練習, 走讀)`）。空白草稿一律不發佈。
- 班級頁「待評」欄：**同一欄、數字相加**，括號寫其中走讀幾個（「待評 11 則（3 在走讀）」）。理由：督導一眼要知道總共還剩多少；分兩欄會要加起來。草稿同樣處理。學生重走一遍走讀會產生新的 `decisions` 列，**每一列各算一個待評**（和練習作答「每次作答一列」一致）。選擇題決策點的答案（只有選項、沒有文字）也算待評。
- CSV：加「類型」（練習／走讀）和「走讀場次」兩欄；走讀列的「題目或決策點代號」是 d1 之類。先排學生，再練習列在前、走讀列在後，再依時間。
- 學生端：`/feedback` 頁把練習和走讀的已發佈回饋放同一串（新的在前，「新」標記、未讀數都合計），走讀項顯示模組、場次、學生當時的選擇或作答，連到走讀頁；走讀頁在對應決策點答案下面顯示「督導回饋」卡（只限已發佈；重走一遍後顯示的是最新答案，舊答案的回饋仍在 `/feedback`）。
- 順手修的既有問題：走讀頁完成後，多個已回答的決策點 `aria-label` 都是「已回答」，axe 報 `landmark-unique`。改成「已回答：<決策點題目>」（`DecisionPointView.tsx`）。
- 假後端 `src/feedback/fakeBackend.ts` 加了 Bea 的兩個走讀答案（一個已發佈、一個草稿）；既有 e2e 的數字因此改了：學生首頁「回饋，2 則新的」、「發佈所有草稿（2 則）」。
- 驗證（2026-12-17）：`npm run check` 1654＋142＋106 通過（基線 1620＋142＋106）；`npm run e2e -- --trace off` 244 通過、4 跳過（同樣需要服務金鑰的那四個）；`npm run build` 成功。pglite 的 RLS 測試補了「學生看不到同學／別班的走讀回饋」「學生不能寫」「一答案一列」「刪答案連帶刪回饋」。axe 中英、390／1440 都 0 問題；390px 無橫向捲動；觸控目標 ≥44px。截圖在 `docs/screenshots/decision-feedback/`。
- 督導頁的走讀答案（顧問覆核後補）：每個答案顯示個案前一句話、題目、學生選的選項全文（選擇題）或學生寫的作答，選擇題旁小字標「貼切選項」或「學生選了另一個」，代號（`intake-s1 · d1 · 選項 b`）保留成小字。內容用畫面語言讀（讀不到退回英文）；找不到決策點或場次（內容改版後的舊答案）顯示代號和「找不到這個決策點的內容（可能已改版）」，仍可評分。邏輯在 `src/feedback/decisionContent.ts`。CSV 多一欄「選項文字」（共 14 欄），「作答」只放自由作答。
- **沒測**：真實 Supabase 上的 `decision_feedback` RLS（和練習回饋同一個缺口，要用 B 部分兩個測試學生確認）、Safari／真機。
- 開關沒動：`FEEDBACK_ENABLED` 仍是 `true`（12-17 已打開）；沒改 `content/`；沒推到 `claude/modest-meitner-ttiru5`。

最後一次完整測試（2026-12-17，走讀決策點評分整合後，已上線）：`npm run check` 1654＋142＋106 個通過；`npm run e2e` 244 個通過、4 個跳過（需要服務金鑰）；`npm run build` 成功。沒測：真實 Supabase 上 `attempt_feedback`／`decision_feedback` 的 RLS（Muse M-013 用兩個測試學生驗證）、Safari／真機。

**選項長度第二輪（2026-12-13，分支 `claude/length-bias-2`，未合併，等顧問審閱後合併）**：再改 65 個決策點的 workable／weak 選項（strong、`actual`、`note`、`rationale` 沒改），19 個模組升版並原地改 `content/REVIEW.md` 57 列（擁有人 2026-12-13 批准）；比值 ≥1.4 英 52→0、繁 48→0，貼切選項最長 77%→30%／74%→27%，比值平均 1.04；`npm run check` 1401＋142＋106、端到端 152＋4 跳過。細節：`docs/reviews/2026-12-13-option-length-audit-round2.md`。

2026-12-05 在分支 `claude/dbt-m4-m6b`（DBT 模組 4–6）：`npm run check` 1043＋142＋106 個通過（基線 1042＋142＋106，新增 1 個測試：正式建置只顯示已登記的 DBT 模組）；`npm run e2e` 72 個通過、4 個跳過（基線相同）。審核工作台對三個新模組的自動預檢警告都是 0。

2026-11-24 在分支 `claude/dbt-m1-m3`：`npm run check` 906＋142＋106 個通過（新增 3 個 DBT 建置測試）；`npm run e2e` 52 個通過、4 個跳過（基線相同）。正式建置（`npm run content`）只輸出 `foundations`。DBT 沒有專門的端到端測試，也沒有在真實瀏覽器內看過畫面。

**2026-12-05 分支 `claude/student-extras-on`（未合併到部署分支）**：`npm run check` 1077＋142＋106 通過；`npm run e2e` 77 通過、4 跳過（同樣需服務金鑰的測試）。檔案：`src/progress/rules.ts`、`src/supervisor/{flags,triage}.ts`、`src/extras/{ExtrasContext,lazy,Scaffold}.tsx`、`src/components/DrillCard.tsx`、`src/routes/DrillsPage.tsx`、i18n（`practiceExtras.scaffold`、`practiceExtras.otherModel`，以及字數提示文字）、e2e 與測試。AI 回饋的 Edge Function 仍用 `INPUT_MIN = 20`（功能關閉，未改，AI 開啟前要一併處理）。

**2026-12-06 分支 `claude/compare-check`（未合併到部署分支）：「比較兩個回應」辨別練習。** 補強「自評是弱證據」，不新增任何臨床文字。模組頁在「練習」和「反思」之間有一張選用卡片（extras 開關內，正式建置已打開）。每題取該模組走讀的一個 choice 決策點：顯示決策點的情境句和前一句個案的話，加兩個選項（一個 `strong`，一個 `weak`；沒有 weak 時用 `workable`），順序隨機，不顯示走讀的 `actual`、`rationale`。選完顯示兩個選項各自已審核的 `note` 和貼切程度。一輪最多 5 題（決策點不夠就有幾題抽幾題；基礎階段每個模組至少 3 個可用）。結果「5 題中 n 題」只存 localStorage（`cm.compare.v1`，以 `<階段>/<模組>` 為鍵，只留最新一次），不進進度儲存，不影響過關；可重做（重新抽題）。抽題只看 id 和 `fit`，所以兩種語言抽到同一組題和選項 id；中文未審核退回英文，沿用現有機制。檔案：`src/extras/{compareCheck.ts,CompareCheck.tsx}`、`src/extras/lazy.tsx`、`src/routes/ModulePage.tsx`、i18n 頂層鍵 `compareCheck`（英文和繁中）、`src/styles.css` 尾端、測試 `src/extras/compareCheck.test.ts`、`src/extras/CompareCheck.test.tsx`、`e2e/compare-check.spec.ts`（桌面 1280 和手機 360px，英文和繁中，附截圖檢查）、`e2e/practice-extras.spec.ts` 的 MARKERS 加了 `cm.compare.v1`（確認關閉 extras 的建置不含這段程式）。沒有改 `content/`、`supabase/`。測試：`npm run check` 1164＋142＋106 通過（基線 1146＋142＋106，新增 18）；`npm run e2e` 91 通過、4 跳過（基線 86＋4，新增 5；同一批需服務金鑰的測試）。限制：單元測試和端到端用的夾具每個模組只有 1 個 choice 決策點，所以畫面只走過「1 題中 n 題」；5 題的抽題由單元測試（手造 8 題的模組）和真實內容的測試（8 個基礎階段模組＋EFT、DBT 已審核模組，兩種語言 id 一致）覆蓋，沒有在真實內容的瀏覽器看過 5 題的畫面。介面文字是新寫的（`compareCheck` 底下），擁有人沒審過，請看一眼措辭。clinicmind repo 的 G-E5 文件這個環境讀不到，沒有對照。

**2026-12-10 分支 `claude/learning-evidence`（未合併到部署分支）：學習證據。** 讓系統自己量度學習有沒有發生。程式：`src/evidence/`（純計算：`stats`、`retention`、`discrimination`、`curves`、`cohort`；圖 `charts.tsx`；學生頁 `ProgressPage.tsx`）、`src/routes/supervisor/EvidencePanel.tsx`、`src/extras/lazy.tsx`（`LazyProgressPage`、`LazyEvidencePanel`）、`src/App.tsx`（路由 `/progress`）、`HomeCards`（連結）、`CohortPage`（面板）、i18n 頂層鍵 `evidence`、`styles.css` 尾端、`src/supervisor/fakeTriageBackend.ts`（`sup-evidence` 假資料，只在 e2e 建置）、`e2e/evidence.spec.ts`。沒有改 `content/`、`supabase/`。
- **通則：**樣本少於 5 一律顯示「資料還不夠」且不畫趨勢；趨勢線要至少兩個各有 ≥5 樣本的點。不做顯著性檢定。計算只讀 `itemId`、`createdAt`、`criteriaMet`，不讀作答文字。
- **指標定義：**(1) 保留率：同一題的第一次作答為基準，約 1（相隔 1–2 天）、4（3–6 天）、14（10–21 天）天後的再次作答，比較勾選標準數（0–3）；同日修改和落在視窗外的不算；每視窗取最早一次。(2) 辨別正確率趨勢：「比較兩個回應」每週（週一起算，UTC）選對的題數比例，樣本是題數。(3) 自評校準：自評已過關（該模組任一級過關）的模組裡，辨別題答錯的比例，並按週。(4) 學習曲線：每個（技能、級別、第 1–3 條標準），學生在該技能該級的第 n 題（只計每題第一次作答，依時間）的自評達成率；全班按 n 匯總。
- **督導面板：**全班匯總。保留率每個視窗：每位學生的平均變化 → 全班中位數和四分位（≥5 位學生才顯示），另列變少／不變／變多的人數。不列名、不排名。每條標準的全班曲線（點背後 ≥5 筆作答）。CSV 欄位 `metric,group,point,students,samples,enough,q1,median,q3,rate`，只有匯總數字，不足 5 的格子留空。
- **重要限制（如實）：**(a) 混合複習紀錄（`cm.review.v1`）只有文字、沒有自評，所以**保留率不能用混合複習算**，改用「同一題的再次作答」。要用混合複習量度保留，必須新增一個自評或客觀答案，那是新資料，需擁有人決定。(b) 辨別練習結果（`cm.compare.v1`）只在學生自己的瀏覽器，每個模組只留最近一輪、沒有逐題紀錄；所以辨別趨勢和校準只出現在學生頁（且只在做練習的那個裝置），**督導面板看不到**，面板上有說明。(c) 校準的「自評過關」用的是今天的狀態，不是做比較練習那天的狀態。(d) 全是自評，沒有客觀指標；客觀的前後測要等評估方案獲批准。(e) 沒有對照組，分不出練習效應和真正學習。(f) ~~新頁面沒有加進 `e2e/a11y.spec.ts` 的 axe 掃描~~（2026-12-13 已加，見第 5 節「無障礙與效能」末段）。(g) 介面文字是新寫的，擁有人沒審過，請看一眼措辭。
- **擁有人要決定：**是否做研究、保存期限、是否找統計顧問和第二位評分者（見評估方案第 8 節）。目前沒有收集任何研究資料。

## 2. 擁有人還沒做完的事

1. ~~建立督導帳號。~~ **已完成（擁有人 2026-11-26 回報）。**擁有人已成功登入（電郵確認後被帶到輸入邀請碼的頁面，這是預期行為，因為還沒有 profile）。擁有人第一次在 SQL Editor 貼指令時出錯，原因是貼在舊內容下方並連同整份設定檔再執行了一次。已改給一段不用修改的指令（見 `docs/SETUP.md` B 部分第 3 步），並說明要開新的查詢分頁。下次對話先問這一步成功了沒有。
   正式網址：`https://practice.clinicmind-inquire.workers.dev`。
2. 手動檢查學生隔離（逐步核對表在 `docs/SETUP-class.md`，2026-11-23；同一文件也有 SMTP 設定和開班流程）：用兩個電郵各開一個學生帳號，各做一題，確認互相看不到對方的作答，督導看得到兩人。
3. 全班使用前，在 Supabase 設定自己的 SMTP。內建電郵服務每小時只能發很少的信。
4. ~~套用 `0004_cohort_stages.sql`。~~ **已完成（擁有人 2026-11-26 回報）。** 原步驟：在 Supabase 的 SQL Editor 開一個新的查詢分頁，**只貼 `supabase/migrations/0004_cohort_stages.sql`** 並執行。不急：目前只有一個階段，程式不會讀這張表（有測試；督導的階段區塊在只有一個階段時也不讀）。但要在第二個階段（EFT）的內容上線之前做，否則雲端模式的學生打開階段清單會看到載入錯誤。
5. ~~回答 `content/CLIENT_DBT.md`（Client J）的「需你決定」~~：已於 2026-11-24 回答（照顧問建議）。`content/CLIENT_EFT.md` 已於 2026-11-23 確認。
5a. ~~審核 DBT 模組 1–3~~ **已完成**，2026-11-26 已登記上線（見 `docs/reviews/2026-11-26-owner-review-eft-dbt.md`）。
5b. ~~審核 DBT 模組 4–6~~ **已完成，2026-12-06 已登記上線。**原文：審核 DBT 模組 4–6（`content/{en,zh-Hant}/stages/dbt/dbt-solutions|dbt-dialectics|dbt-tib`）。看預審報告 `docs/reviews/2026-12-05-dbt-m4-m6-prereview.md` 摘要的 5 點，和六個技能譯名。可用審核工作台。審核通過後，先取得擁有人明確同意，才登記 `content/REVIEW.md`。直率溝通和限度說明做錯會傷到關係，建議有受過 DBT 訓練的人在場。
6. ~~審核 EFT 模組 1~~ **已完成：EFT 1–6 在 2026-11-26 登記上線。**原文：審核 EFT 模組 1（`content/en/stages/eft/`、`content/zh-Hant/stages/eft/`），並確認譯名（`docs/plans/2026-11-15-zh-hant.md`「EFT 階段用語」）。孝道和對亡者說話那一層，目前只留在個人經驗層次，是顧問代選的預設，審核時可改。擁有人是否受過 EFT 訓練還沒回答；EFT 的介入做錯會有害，建議另找受過訓練的同行覆核。審核通過後，先取得擁有人明確同意才登記 `content/REVIEW.md`。
7. EFT 內容上線前，先套用 `0004_cohort_stages.sql`（第 4 項）。登記 EFT 模組 1 的那一刻，正式網站才會有第二個階段。

## 3. 已知的缺口（如實列出）

- **4 個端到端測試從未執行**（`e2e/isolation.spec.ts`、`e2e/supervisor.spec.ts`）。它們需要 `E2E_SUPABASE_SERVICE_KEY`，而這把金鑰留在擁有人手上。替代做法是第 2 節的手動檢查。
- 已用公開金鑰實測正式專案：未登入者讀不到、寫不進任何資料表，也呼叫不了函式。已登入用戶之間的隔離，只有行程內 Postgres（pglite）的測試。
- 模組 3–8 的英文內容和全部繁中內容，擁有人說「all ok」後登記。上一個 session 只抽讀了一部分。學生回報內容問題時，先當成真的問題處理。
- 去識別化掃描器的姓名規則會漏也會誤報。8 位數而且以 2、3、5、6、7、9 開頭的數字一律當成電話（high）。

## 4. 已定的決策（照做，要改先問擁有人）

| 決策 | 理由 |
|---|---|
| 全系統一個貫穿個案 Client M，設定在 `content/CLIENT_M.md` | 學生要體驗一個完整療程 |
| 示範回應獨立成檔，學生提交後才載入 | 先自己想，再對照 |
| 過關靠自評（3 條標準中 2 條；每級 10 題中 8 題）。回應長度：**主要是中文（中文字多於一半）時至少 12 個字（不計空白和標點），其他仍是修剪後至少 20 字元**。函式 `responseLongEnough`／`responseLengthAtLeast` 在 `src/progress/rules.ts`；舊規則（修剪後 ≥20）永遠仍算數，所以已過關的題目不會變回未過關（有隨機測試）。純標點 20 字元以上沿用舊規則仍算數。可疑標記「全勾但很短」用同一個函式（英文 40 字元，中文 24 字） | 自評是弱證據，所以督導後台有可疑作答的標記。中文 12 字約等於英文 20 字元（2026-12-05 擁有人決定） |
| 學生端新功能（再改一次、督導準備列印頁、混合複習、漸退支架、對照另一語言示範）**預設打開**（2026-12-05 擁有人決定）。程式預設為開，建置時設 `VITE_PRACTICE_EXTRAS=false` 才關。Cloudflare 不用做任何事 | 擁有人已核准對學生開放。關閉的能力和測試仍在（e2e 用 `dist-extras-off`，埠 4179） |
| 漸退支架：第 1 級作答時列出 3 條標準；第 2、3 級先收起，按「顯示標準」打開。提交後自評照常顯示。注意：舊版作答時**完全不顯示**標準（只在自評時），所以第 1 級現在是「新增」顯示 | 在 extras 開關內 |
| 揭示示範後可按「對照英文／對照繁中」看另一語言的示範；另一語言的該模組已審核才出現，載入失敗就不顯示 | 在 extras 開關內 |
| 選項用「貼切／可行／不貼切」 | 臨床回應很少只有一個正解 |
| 內容按語言分開審核；未審核的繁中模組退回英文並顯示提示 | 審核是上線關卡 |
| 進度以題目 id 為鍵，兩種語言共用 | 切換語言不遺失進度 |
| 報告只接受貼上的文字 | 檔案的中繼資料常含姓名 |
| 報告正文存擁有人的 Google Drive，資料庫只存標題和統計 | 擁有人的要求。細節在規格 §8.5 和階段 3 計畫的「修訂」 |
| 學生不能直接寫入報告表，只能經 Edge Function | 伺服器要再掃描一次 |
| 未來的 `created_at` 會被改成現在 | 「以最新一次作答為準」，未來時間可以令一次作答永遠最新 |
| 走讀不示範風險處置流程，只示範怎樣問 | 風險處置依實習機構守則 |
| 內容不寫診斷名稱、藥物名稱、有版權的量表 | 內容規則，見規格 §5 和工具包規格 §4 |

**簡體中文（zh-Hans，2026-12-10，分支 `claude/zh-hans`）**
- 擁有人批准（顧問轉達）：讓中國內地、新加坡、馬來西亞的受訓治療師也能用。簡體版**由已審核的繁中自動產生，不是重寫**。
- 內容：建置時（`scripts/build-content.ts`，語言 `zh-Hans`）讀 `content/zh-Hant/`，每個字串值經 `scripts/zh-hans.ts` 轉換。**不提交產生的內容**（`public/content/` 本來就不進 git）。不改 `content/zh-Hant/`、`content/en/`。
- 轉換：OpenCC `tw→cn`（只轉字形）＋ `content/zh-Hans-terms.yaml`（優先、最長比對）。**不用 `twp`（詞彙轉換）**：它把「核心」轉成「内核」、「互動」轉成「交互」、「整合」轉成「集成」、「建立關係」轉成「创建关系」。對照表 37 條，每條有理由，狀態都是「待擁有人確認」。「個案」保留「个案」，不是「来访者」。改對照表就會在下次建置全站生效。
- 介面文字：`src/i18n/zh-Hans.ts` 是**產生的檔案，不提交（`.gitignore`），不要手改**。`npm run content` 和 vitest 的 `globalSetup` 都會產生它，做法是把 `zh-Hant.ts` 的原始碼文字整份轉換（所以 `guest`、`evidence` 等日後新增的鍵、以及函式字串都自動有）。**新 checkout 要先跑一次 `npm run content`（`npm run check`、`build`、`dev` 都會）再用 `tsc`。**
- 審核閘門：`content/REVIEW.md` 要有 `<slug> | zh-Hans | <version> | <日期>` 才算審核。**一列都沒有時，建置完全不輸出 `public/content/zh-Hans/`**，App 去讀 `zh-Hans/stages.json` 失敗，就不顯示「简体中文」。有登記的模組顯示簡體，沒登記的模組退回英文並顯示提示（和繁中同規則）。階段是否出現仍由英文決定。
- 驗證閘門關著時不變：用改動前的程式和現在的程式各建一次真實內容，`diff -r` 沒有差異，且沒有 `zh-Hans` 目錄（2026-12-10 實跑）；單元測試和端到端也各有檢查。
- 切換介面：兩種語言可選時和以前一樣（一個按鈕）；三種時顯示另外兩種語言的按鈕，外面包 `role="group"`。已存的選擇保存在 `cm.practice.locale`。已存 `zh-Hans` 但簡體版已不存在時，退回繁中（不寫回儲存）。瀏覽器語言偵測**不變**：`zh-*` 一律給繁中，不自動選簡體。
- 字型：簡體用系統字型（`styles.css` 末尾），不下載 Noto TC。
- AI 回饋：服務只認 `en`／`zh-Hant`，簡體時送 `zh-Hant`（AI 回饋預設關閉；要打開前先處理）。督導後台的抄襲偵測多讀 `zh-Hans` 的示範回應（讀不到就略過）。
- 測試用開閘建置：`e2e/build-variants.sh` 的 `dist-hans`（埠 4180），用測試用的審核列只登記基礎模組 1。

## 5. 踩過的坑

**部署**
- 用的是 Cloudflare **Workers**，設定在 `wrangler.jsonc`。加入「全部轉到 index.html」的 `public/_redirects` 會令部署失敗（被判為無限循環）。深層連結由 `not_found_handling` 處理。
- Supabase 變數在**建置時**讀取。它們要放在 Cloudflare 的 Settings → Build → Variables and secrets。建置紀錄的 `[mode]` 行顯示結果。
- `public/_headers` 的 `connect-src` 寫死了 Supabase 專案網址。換專案要一併改。
- 擁有人找不到「重新部署」按鈕時，推送一個真實的小改動就會觸發建置。

**資料庫**
- `supabase/setup-all.sql` 由 `supabase/migrations/*.sql` 合併而成，有測試檢查兩者一致。新增 migration 後要重新產生它：
  `{ echo "-- GENERATED from supabase/migrations/*.sql. Do not edit. Paste the whole file into the Supabase SQL Editor once, on a new project."; for f in supabase/migrations/*.sql; do echo; echo "-- ===== $(basename $f) ====="; cat "$f"; done; } > supabase/setup-all.sql`
- 正式專案已套用 0001–0003。之後每份新 migration，請擁有人**只貼那一份**到 SQL Editor。`setup-all.sql` 只給全新的專案用。
- 階段 3 計畫寫的檔名要順延：報告表是 `0005_reports.sql`（`0004` 已被 cohort_stages 用掉），保存期限是 `0006_retention.sql`。
- 權限測試用 pglite 加一個模擬 Supabase 的 shim（`supabase/tests/harness.ts`）。Supabase 特有的預設權限不在測試範圍內，所以 migration 明確撤銷了 anon 的全部權限。

**內容**
- 兩種語言的 id、level、skill、決策點、選項 id、`fit` 必須逐一相同，否則建置失敗。
- 改了某模組的 `version`，它就變回未審核，學生會看不到（繁中則退回英文）。改內容時要同時處理 `content/REVIEW.md`，並先取得擁有人同意。
- `drills.yaml` 用 YAML 錨點共用評分標準。同一技能同一級共用一組。
- 繁中用語表在 `docs/plans/2026-11-15-zh-hant.md`。新內容照用。
- choice 決策點的 `actual` 要和其中一個 `strong` 選項的文字完全相同。
- **選項長度（2026-12-13）**：寫新的選擇題時，workable 和 weak 選項要和 strong 一樣具體、一樣長；過早安慰、過早建議的回應也要說得完整像真的。不要把貼切的選項寫成最長。量度用 `npx tsx scripts/option-length-audit.ts`（第二輪後沒有決策點比值 ≥ 1.4）。
- **改版本要連簡中一起登記**：`zh-Hans` 的版本跟著繁中，改了 `module.yaml` 的 `version`，英文、繁中、簡中三種各一列都要改（不是追加，是替換原來的列）。測試用的假審核列（`e2e/build-variants.sh`）已改成讀目前版本，不再寫死。

**介面設計**
- 設計概念寫在 `src/styles.css` 頂部：襯線字是會談中的聲音（個案的話、治療師的回應、學生寫的回應），無襯線字是工具的聲音。梅紫色標記個案，松綠色標記治療師的技藝和進度，赭色只用在學生要行動的地方（決策點、下一個階段）。新增畫面時照這套規則，不要引入新的顏色或字型。
- 字型自帶（fontsource），因為安全標頭只容許載入本站資源。中文字型按字元分割成數百個小檔，只會下載用到的部分。
- 內容的 YAML 用 `>-` 折行時，中文行與行之間會多出空格。繁中的長文字寫成單行字串。

**多階段**
- 內容在 `content/<語言>/stages/<階段>/`。建置輸出 `public/content/<語言>/stages.json`（階段清單，foundations 在前）和各階段的 `index.json`。
- 網址：`/s/:stage`、`/s/:stage/m/:slug/...`。舊的 `/m/:slug/...` 轉到 `/s/foundations/m/:slug/...`。題目 id 沒變，進度照常有效（有測試）。
- 非 foundations 階段的模組 slug 必須以 `<階段>-` 開頭；各階段的 slug 和技能代碼不可重複（建置會報錯）。
- 首頁：只有一個階段時就是 foundations 的頁面（和以前一樣）；多於一個時顯示階段清單。學生只會看到至少有一個已審核模組的階段，所以未審核的新階段不會令介面改變。
- 階段解鎖：表 `cohort_stages(cohort_id, stage)`，有一列就是開放。foundations 不用列。本機模式和督導都全部開放。讀取失敗時顯示錯誤，不會當成開放。
- 「一位個案，十六次會談，八個階段」那句 lede 只在 foundations 顯示。這句裡的「階段」其實指模組，和新的「階段」（course stage）用詞重疊。改動這句要先問擁有人（已審核的介面文字）。
- 測試夾具 `tests/fixtures/content/multi/`（foundations＋`demo`）由 `npx tsx tests/fixtures/generate.ts` 產生。這個指令會重寫全部夾具；執行後看 `git status` 確認舊夾具沒有變動。

**草稿階段（2026-11-23）**
- 建置時，非 foundations 的階段要有至少一個「英文已審核」的模組才會輸出：否則 `stages.json` 沒有它，也沒有該階段的任何檔案。兩種語言一起決定（以英文為準）。目的：正式 Supabase 還沒有 `cohort_stages`，只要出現第二個階段，雲端模式的學生就會讀那張表並看到載入錯誤。
- 草稿階段仍然會被驗證，內容錯誤照樣令建置失敗。`INCLUDE_UNREVIEWED=1`（作者預覽）會輸出所有階段。
- 結果：督導在正式建置也看不到未審核階段。要預覽，用作者預覽建置。
- 驗證：單元測試比較「有草稿階段」和「沒有」的輸出逐位元組相同；用改動前後的程式建置真實內容，`diff -r` 沒有差異；端到端用真實內容建兩個版本（`e2e/build-variants.sh`）：正常建置沒有 EFT，加了測試用審核列則階段和模組 1 正常顯示。
- 階段可以有 `notice`（`stage.yaml`，選填），顯示在階段頁頂部。EFT 用它放喪親與父子關係的內容提示。標籤文字在 i18n 的 `eft.noticeLabel`。
- 技能代碼和模組 slug 規則照舊：EFT 模組 slug 以 `eft-` 開頭。
- 測試夾具 `tests/fixtures/content/draft-stage/`（foundations＋未審核的 `demo`）也由 `generate.ts` 產生。

**無障礙與效能（2026-12-06，分支 `claude/a11y-perf`）**
- 掃描範圍：首頁、模組頁、走讀（選擇、揭示）、練習題（作答、自評、揭示示範、再改一次、AI 檢查）、反思、督導準備單、混合複習、找不到頁面、報告頁、督導後台（班級頁、學生頁；假後端建置）。中英各一，1280px 和 320px。工具：`@axe-core/playwright`（wcag2a/aa、2.1、2.2 aa、best-practice）。
- 修正：(1) 鎖住模組標題對比 4.13 → 4.64（`#6c7976` 改 `#64716e`，同色系只調深淺）；鎖住的步驟數字同色。(2) 練習題「你的作答」「先前作答」由 h3 改 h2（`.h-sub`，外觀同 h3），解決 h1 直接跳 h3。(3) 單獨成行的連結、頁首品牌、帳號連結、跳到內容連結、督導表格連結、`summary` 至少 44px 高（`styles.css` 末尾「touch targets」）。按鈕本來就都 ≥44px。
- 現況：這個範圍內 axe 零違規。端到端 `e2e/a11y.spec.ts` 防回歸：axe 掃描（中英×桌面／320）、320px 無水平捲動且單獨成行的連結和按鈕 ≥44px、用真的 Tab 鍵走過四個頁面每一站都有焦點框、第一個 Tab 是跳到內容並且真的把焦點移到 `main`、字型載入條件。測試用 `reducedMotion: 'reduce'`，否則淡入動畫中途的半透明文字會被誤判對比不足。
- 對話框：系統目前沒有任何對話框（`role=dialog`／`<dialog>`／`aria-modal` 都沒有），所以沒有焦點陷阱要處理。以後加對話框要補焦點管理和測試。焦點管理本來就有：作答→自評→揭示會把焦點移到對應標題，下一題移到題目。
- 效能（模擬正式建置，有 Supabase 變數）：CSS 555 kB（gzip 228）是因為 4 組中文字型各 108 個 `@font-face` 都在主 CSS 裡。現在中文字型 CSS 拆成 `src/fonts/cjk.ts`，只在 (a) 介面是繁中、(b) 揭示另一語言示範（`Scaffold.tsx` 的 `OtherLanguageModel`）時才載入（`src/fonts/loadCjk.ts`）。主 CSS 變 21 kB（gzip 5）；繁中使用者多載 463 kB（gzip 189）的字型 CSS。`vite.config.ts` 的 `woff2Only` 外掛去掉字型套件附帶的舊 WOFF 備援（533→463 kB，且建置不再輸出 ~14 MB 用不到的 `.woff`）。JS 633 kB（gzip 189）→ 580 kB（gzip 171）：督導頁、報告頁用 `React.lazy` 拆出。
- 取捨：英文介面裡的「繁體中文」切換鈕在中文字型 CSS 不載入時，用系統的中文字型顯示（外觀稍有不同，但仍清楚）。若擁有人要它和以前完全一樣，可改成英文時閒置後也載入中文字型（代價：英文使用者也要下載 CSS）。
- **2026-12-13 擴大掃描（分支 `claude/a11y-new-screens`）**：`e2e/a11y.spec.ts` 新增「newer screens」測試，英文／繁中 × 1280／360px，同一套 axe、無水平捲動、44px 檢查：公開入口頁（`/`、`/s/foundations`、`/s/foundations/m/intake`，埠 4180）、自學首頁、「我的進步」`/progress`（虛構作答）、模組頁的「比較兩個回應」卡片（開始前、作答中、作答後、結果）、督導班級頁的證據面板（展開曲線，埠 4177 `sup-evidence`）；另加一個 Tab 鍵走過這些畫面的焦點框測試。找到並修正 3 項：(1) 自學說明條（`role=note`）不在任何 landmark 內（axe `region`）→ `Layout.tsx` 包一層 `<aside>`，外觀不變；(2) 頁首「班級登入」連結（`.reports-link`）手機上只有 24px 高 → 加進 `styles.css` 的 44px 規則；(3) `summary`（督導頁的「使用說明」「顯示曲線」「建立另一個班級」等）和 `select` 沒有網站自己的 3px 焦點框，只有瀏覽器預設的細框 → 加進 `:focus-visible` 規則。沒有改 i18n、`content/`、`supabase/`。沒有留下已知例外。測試 152→165 通過、4 跳過。
- 沒做／沒掃：沒有在真實手機和螢幕閱讀器（VoiceOver／TalkBack／NVDA）上測。axe 只能抓約三分之一的問題。報告撰寫的偵測命中畫面和督導評閱畫面只掃了有限的狀態。Supabase 的 JS（`@supabase/supabase-js`）和 zod 仍在主包，因為登入前就要用；繁中字串也仍在主包。

**自學模式與離線（2026-12-10，分支 `claude/guest-pwa`）**
- 目的（擁有人 2026-12-10 批准）：任何受訓治療師免費、免帳號使用；網路不穩也能練。自學者不碰資料庫，零花費。
- 狀態 `guest`（`AuthStatus`）：雲端模式、未登入、且瀏覽器裡有旗標 `cm.guest.v1 = 'on'`。旗標在 `src/auth/guest.ts`。`RequireAuth` 對 `guest` 用本機 store（和本機模式相同，鍵 `cm.practice.v1`），並把 `ReportsProvider`、`AiProvider` 關掉。不提供 `OpenStagesContext`／`GrantsContext`，所以預設全部階段開放、不讀 `cohort_stages`／`unlocks`（有測試）。路由表在 `RouteTable`，guest 沒有 `/reports*`；`/supervisor*` 本來就只給督導。
- 入口：登入頁（未登入者的落地頁）表單下方的卡片。版面頂端對 guest 常駐一條說明（進度只在這部裝置、清除資料會消失）和「班級登入」連結。字串在頂層鍵 `guest`（英文和繁中，鍵數有測試對齊）。
- 自學者登入班級：`CloudShell` 若有本機作答且旗標是 `on`，先問「把這部裝置的進度帶進班級帳號嗎？」並說明督導會看到。選「帶進來」走既有的 `importLocal`（用學生自己的 token、以 client_id 去重、可重試；RLS 本來就只許寫自己的列，所以不需要新的後端權限），成功後清掉本機資料和旗標。選「重新開始」：什麼都不寫，作答留在這部裝置，旗標改 `declined`，不再問。沒有本機作答就不問。**沒有旗標的人（自學功能上線前存過本機資料的舊使用者）維持原本的自動匯入**，行為不變。限制：選了「重新開始」之後，沒有再把舊作答帶進來的入口。
- PWA：`vite-plugin-pwa`（injectManifest）＋ Workbox；service worker 在 `sw/sw.ts`，快取規則的純函式在 `sw/rules.ts`（有測試）。只有正式建置會註冊（`src/pwa/register.ts`）。新版本不自動重新整理：`PwaBanner` 顯示「有新版本可以使用」和「重新整理以更新」，因為學生可能正在寫答案。
- 快取內容：(1) 預快取 app shell：`index.html`、建置出的 JS、主 CSS、圖示、manifest，共 27 項約 687 KiB；中文字型 CSS（`cjk-*.css`，約 460 kB）不在其中。(2) 課程內容 `/content/**.json`：network-first（4 秒逾時後用快取），所以修正或撤回的內容上線後立刻生效；只留真正的 JSON 回應（Cloudflare 對不存在的檔案回 200 的 index.html，不會被當成內容存起來）。只存使用者打開過的檔案。(3) 字型和 `cjk-*.css`：第一次用到時存（CacheFirst）。**不快取** Supabase 或任何其他網域。
- 已知限制：示範回應 `models.json` 只有學生在線上交過一次該模組的作答後才存得到（刻意：規格要求提交前不載入示範，e2e 有測試）。所以第一次在離線時打開沒交過題的模組，作答和自評都能存，但看不到示範回應。繁中字型只有在線上用過繁中介面後才有，離線切換到繁中時會用系統中文字型。
- 圖示：`public/icons/`。現有品牌色（`--pine` #1f5a52）整面底色＋品牌名第一個字母 C（Newsreader，白色）；沒有新的圖形。由 `node scripts/make-icons.mjs` 產生。擁有人若想換，請告訴我。
- `public/_headers`：`/sw.js`、`/manifest.webmanifest` 設 `Cache-Control: no-cache`（否則新版本到不了裝置）。CSP 不用改：`default-src 'self'` 涵蓋 service worker、manifest、圖示；沒有行內 script。**CSP 與 Cloudflare 的 `not_found_handling` 只用推理核對，沒在真實 Cloudflare 上測過**（預覽伺服器不套用 `_headers`）。上線後請用手機開正式網站，安裝到主畫面，開飛航模式再開一次確認。
- 測試：`src/guest.test.tsx`（13）、`src/pwa/PwaBanner.test.tsx`（4）、`sw/rules.test.ts`（4）、`e2e/guest-pwa.spec.ts`（6，新的建置變體 `dist-guest`，埠 4180：雲端模式但 Supabase 位址不存在，所以任何打到後端的請求都會失敗；測「自學者沒有任何請求送到後端」）。離線測試用 `context.setOffline(true)`；對照組（封鎖 service worker）會失敗，證明測試真的靠它。其他 e2e 一律 `serviceWorkers: 'block'`（`playwright.config.ts`），行為不變。`npm run check` 和 `build` 多了 `tsc --noEmit -p sw`。
- 沒測到：新版本提示在真實瀏覽器的完整更新流程（只有元件單元測試；`SKIP_WAITING` 訊息處理沒有端到端測試）；真實手機和 iOS Safari（iOS 對 PWA 有自己的儲存空間清除規則，自學者 7 天不開可能被清掉進度，這點值得在自學頁面告知，目前說明文字只寫了「清除瀏覽資料」）；擁有人未審過 `guest` 底下的新介面文字。
- 給顧問的設計選擇：登入頁上自學卡片放在登入表單**下方**（班級學生仍是主要使用者）。若要主推自學者，可對調順序，只改 `LoginPage.tsx`。

**公開入口頁與搜尋／分享（2026-12-12，分支 `claude/public-landing`）**
- 入口頁：`src/landing/Landing.tsx`。`RequireAuth` 在未登入時，對公開網址（`src/seo/publicPaths.ts`：`/`、`/s/:stage`、`/s/:stage/m/:slug`）原地顯示入口頁，不跳轉；其他網址仍跳 `/login`（舊行為）。主按鈕呼叫 `startGuest()`，網址不變，所以從搜尋或分享連結進模組頁的人按下去就直接開那個模組。「班級登入」連到 `/login`（帶 `from`）。文字只用現有已審核簡介、介面文字和頁尾免責聲明能支持的內容；沒有成效承諾、人數、評價（有測試擋關鍵字）。
- **改了 2 個既有測試**，因為前提變了：`guest.test.tsx`「登入頁提供自學」改從 `/login` 開始；`auth.test.tsx`「登出後」改為回到入口頁（原本回 `/login`）。`e2e/guest-pwa.spec.ts` 的 `startGuest` 和第一個測試也改為經過入口頁。
- 頁面 title／description：執行時由 `usePageMeta`（入口頁、階段頁、模組頁，隨語言）設定；`RouteRobots` 對非公開網址加 `<meta name="robots" content="noindex">`。
- 靜態檔（`scripts/seo.ts`，由 `vite.config.ts` 外掛在建置後執行）：`robots.txt`（全部允許，故意不 Disallow，否則爬蟲看不到 noindex）、`sitemap.xml`、`s/<階段>.html`、`s/<階段>/m/<模組>.html`（英文的 title／簡介，canonical 和 og:url 用各頁網址）。檔名用 `.html` 而不是資料夾加 `index.html`，因為 `vite preview` 對後者不做無斜線對應；**Cloudflare 對 `/foo` 提供 `foo.html` 是照文件推理，沒在真實 Cloudflare 上測過**。若不生效，網站仍正常（退回 SPA 的 index.html，執行時再設 title）。上線後請開 `view-source:` 檢查一個模組網址。
- 網站網址：建置變數 `SITE_URL`，預設 `https://practice.clinicmind-inquire.workers.dev`。搬到自己的網域時要設，否則預覽圖和 sitemap 指向舊網址。
- 預覽圖和描述不能依語言切換（社群爬蟲不跑 JS），所以 `index.html` 的描述中英並列，`<html lang="en">`。
- `public/_headers` 加了私頁的 `X-Robots-Tag: noindex`；預覽伺服器不套用 `_headers`，只測了檔案內容。清單要和 `scripts/seo.ts` 的 `PRIVATE_PATHS`、`publicPaths.ts` 同步。
- PWA：`s/**` 不進預快取（`vite.config.ts` 的 `globIgnores`）。
- 沒測到：真實 Cloudflare 的 `_headers` 和 `.html` 對應；Threads／Facebook 實際抓到的預覽（要上線後用各平台的分享偵錯工具）；真實手機。

**使用問題修正（2026-12-13，分支 `claude/usability-fixes`）**
1. 語言切換：列出全部語言，目前的是 `aria-current="true"`＋`aria-disabled`（不用 `disabled`，鍵盤焦點才不會消失），外觀是有框的標籤、不可點。切換後焦點留在按下的那顆。（`Layout.tsx`）
2. 中文空格：全站規則是「數字和漢字之間一律有空格」（內容和介面都是，0 例外）。入口頁「基礎 8 個模組」其實有空格，但襯線／無襯線兩種字型交界讓空格看起來很窄，所以加 `.stage-count` 的 `margin-inline-start`。`src/css.test.ts` 掃 `zh-Hant.ts` 和產生的 `zh-Hans.ts`，擋住日後出現數字緊貼漢字。
3. 練習題：重新整理後開在第一個「沒有作答」的題（有未送出的草稿則優先）；加「上一題」；寫作畫面若這題已有作答，也有「下一題」。注意：作答過但沒達標也算「已作答」。
4. 選項次序：走讀的選擇題每次打開頁面洗牌（`src/progress/order.ts`，用種子＋選項 id，所以同一次打開內穩定、兩種語言同序）。「比較兩個回應」本來就隨機（`compareCheck.ts`），沒改；新增測試量測約一半機率貼切選項在前。
5. 自學模式（`status === 'guest'`）：所有已審核模組和級別直接開（`useStageData`、`ModuleGate`、`useCourse`）。班級和本機模式不變（有測試）。
6. 再改一次：加「都不是／其他」；框旁寫「這是練習，不會儲存，也不影響過關」。
7. 走讀完成後有「重新走一次」。不刪除任何紀錄：按下時把當時已有的作答標為「這一輪不算」，新作答另外新增；畫面一律顯示每個決策點「最新」的作答。解鎖仍以任何作答為準。
8. 兩種反思：反思頁和督導準備單各有一句說明。反思頁未儲存的文字存 sessionStorage（`reflectionDrafts.ts`），回到頁面還在；督導準備單有未儲存反思時顯示「有一則反思還沒儲存」，而不是「還沒有寫過反思」；視窗重新取得焦點時重讀。原因：準備單只讀已儲存的反思。
9. 停用按鈕：不再用 `opacity`；主按鈕淺松綠底＋深字（≥6:1），其他停用按鈕字 5.7:1。`css.test.ts` 和 e2e 都量。
10. 「我的進步」空狀態：改成說明先做什麼；督導面板的 `notEnough` 不變。
11. 離線橫額：`cm.pwa.offline-seen.v1`（localStorage）。顯示過一次就記住，不再出現。沒有端到端測試（真 service worker 難以重現「每次都彈出」）；只有單元測試。
12. 「What to aim for」：原本只是清單的 `aria-label`，畫面上從來沒有標題。現在是看得見的 `h2`（三語都是，簡中由繁中產生）。
- 因此改了既有測試：語言切換鍵盤測試（焦點留在按下的鍵）、zh-Hans 只有一個按鈕的斷言、證據頁 `notEnough`、AI 回饋 e2e（重新整理後開在下一題，要按「上一題」）、走讀鍵盤 e2e（選項已洗牌）、字型請求上限 20→30（標題變成可見文字，多載幾個字型分片）。
- 新的介面文字（未審核，請擁有人看措辭）：`drill.previous`、`walkthrough.redo/redoNote`、`reflect.prepRelation`、`practiceExtras.prep.relation/unsavedReflection`、`practiceExtras.revise.focusOther/practiceNote/focusLabelOther`、`evidence.student.starter.*`、`evidence.student.noAttempts`（改寫）。
- 沒測到：真實手機、螢幕閱讀器、真實 Cloudflare。簡體版「What to aim for」只有單元測試。

**沉浸（2026-12-15，分支 `claude/immersive-ambience`）**
- 聲音只在四件事同時成立時播放：這次載入後按過開、偏好是開、這頁是練習頁、分頁在前景（`controller.ts` 的 `reconcile()` 一處判斷）。`AudioContext` 在按鍵當下建立（Safari 要求），引擎程式用動態 `import()`，按之前不建立也不下載。
- 曾經的坑：按下後引擎還沒載完就隱藏分頁，context 會空轉；已在 `reconcile()` 補暫停，有測試。
- 提示條不能用 `role="note"`：自學者說明條已用，既有 e2e 用 `getByRole('note')`。
- 帶 `state` 或 `replace` 的 `<Link>` 要加 `data-no-vt`（轉場接手點擊，不傳遞它們）。
- 專注按鈕在頁首和聲音按鈕同一行，開啟後名稱變「離開專注」；同一時間最多一條新提示（聲景提示讓位給離線／更新／自學者條）。Esc 先關聲景面板，再離開專注模式。專注模式不持久化，離開走讀／練習頁就結束。
- 新增聲景：改 `SCENE_IDS`、`SCENE_BUILDERS`、i18n 的 `ambience.scene`、`defaultSceneFor`，並補測試。
- 偏好在 `localStorage` 的 `cm-ambience`，是裝置偏好，不上雲端。Service worker 沒改，引擎 chunk 由現有規則預快取。
- 判斷題：`/review` 算練習頁，`/supervision-prep`、`/reports*` 不算（`src/ambience/routes.ts`）。

**環境**
- 這個雲端環境的網路是白名單制。名為「ClinicMind」的環境已開放正式的 Supabase 網址。其他網址被擋時，用環境工具提出申請。
- Playwright 和 Chromium 已預裝，直接用。
- 掃描器的測試要用 `npx vitest run --root packages/deid`。`npm run check` 已包含它。
- 開子 session 做獨立工作是可行的（階段 1、2、雙語都這樣做）。子 session 遇到用量上限會直接失敗，要重新送一次訊息。它們完成後不一定會通知，要主動查看。

## 6. 下一步（按次序）

**2026-12-13 更新：現在真正還沒做的事**（以下各段是舊紀錄，已完成的保留作參考）
1. ~~擁有人臨床把關~~ **已完成：擁有人 2026-12-13 同意 6 個選項的措辭，照現版定案。**原文：擁有人臨床把關：選項長度第二輪報告 `docs/reviews/2026-12-13-option-length-audit-round2.md` 列出的 6 個選項（dbt-validation-s2-d4 c、dbt-commitment-s3-d2 a、intervention-s9-d3 c、planning-s7-d3 c、dbt-tib-s11-d4 b、dbt-solutions-s7-d5 b）。要改就改內容、升版、再登記。
2. 開班前：手動檢查學生隔離（第 2 節第 2 項；Muse 任務 M-003）和自設 SMTP（第 2 節第 3 項；Muse 任務 M-005）。兩件都要擁有人授權。
3. 報告功能（階段 3）：仍關閉。要開之前，先套用 `0005`、`0006`，做冒煙測試，擁有人審核規準，再把 `reportsEnabled` 改成讀班級設定（見本節「報告後端」的「仍要做」）。
4. AI 回饋（階段 4）：等擁有人決定預算和帳號（第 4 節及 `docs/plans/2026-11-23-ai-feedback-cost.md` 第 7 節）。在此之前只用虛構答案做校準。
5. 選擇性：辨別練習裡，貼切選項是最短的比例約 22–24%（隨機 33%），長度線索已不明顯，暫不處理。自學者選了「重新開始」之後，沒有再把舊作答帶進來的入口；iOS Safari 長時間不打開可能清掉自學進度，說明文字未提。這兩項都是學生看得到的改動，做之前先問擁有人。


**選項長度偏誤（分支 `claude/length-bias`，2026-12-13）待顧問覆核、擁有人同意後登記**
- 覆核改過的 workable／weak 選項（報告第 7 節列了幾題要臨床眼光看的）。登記：把 `content/REVIEW.md` 裡 18 個模組（名單在報告第 6 節）的英文、繁中、簡中三列從 `1.0.0` 改成 `1.0.1`，之後跑 `npm run check` 和 `npm run e2e`，預期 1400＋142＋106 和 150＋4 跳過。登記前不要合併到 `claude/modest-meitner-ttiru5`，否則正式網站會少 18 個模組。
- 下一輪（選擇性）：處理比值 1.4–3.0 的約 52 個決策點，可用 `npx tsx scripts/option-length-audit.ts` 找出名單，並把 `FIX_RATIO` 調低。

0. **簡體中文（分支 `claude/zh-hans`）待顧問覆核、擁有人看樣本再決定。** 擁有人看 `docs/reviews/2026-12-10-zh-hans-sample.md`，逐條確認 `content/zh-Hans-terms.yaml`（特別是「同理→共情」「个案」「…疗法」）。擁有人明確同意後才登記 `content/REVIEW.md` 的 zh-Hans（一個模組一列）。登記前不要合併到部署分支以外的地方做任何「對學生開放」的宣告。之後可考慮：瀏覽器是 `zh-CN`／`zh-SG`／`zh-MY` 時在簡體可用時預設簡體；AI 回饋的簡體語言代碼；簡體版的 `<html lang>` 字型實測（本機只測過程式，沒在真實手機和 Windows 看過字型）。

**DBT 模組 4–6 待審（分支 `claude/dbt-m4-m6b`，2026-12-05）**
- 範圍：`content/{en,zh-Hant}/stages/dbt/` 下三個新模組、兩個 `stage.yaml`、兩個測試（`scripts/build-content.test.ts` 新增「正式建置只顯示已登記的 DBT 模組」；`scripts/estimate-ai-cost.test.ts` 總題數 510→600）、`docs/plans/2026-11-15-zh-hant.md`（新用語）、預審報告。沒有改 `src/`、`supabase/`、`packages/`、`content/REVIEW.md`、模組 1–3。
- 結構同模組 1–3：每模組 2 項技能、30 題、示範回應、2 個走讀會談（模組 4：第 7、8 次；5：第 9、10 次；6：第 11、12 次）、3 個反思。技能代碼：`solution-generation`／`skills-coaching`、`dialectical-balance`／`irreverent-communication`、`tib-targeting`／`contingency-clarification`。
- 模組 4 教 J 的兩項技能（擁有人 2026-11-24 定）：情緒強烈時先停下來、說出需要而不是指控。用自己的話教，沒有縮寫口訣和步驟清單。J 自己找到「手機放另一個房間＋窗邊」；「他們覺得我很糟」那個想法，治療師提出，J 說那是事實，沒有爭，留在桌上。
- 模組 5 第 9 次：「你要我改，就是說我現在這樣不行」；第 10 次：J 帶著受傷進來時不用直話，穩定後用一次並核對語氣。模組 6 第 11 次：治療師被惱火帶出「這是第二次了」，J 站起來，治療師修復；J 說想停止治療。第 12 次：說明限度、談出「不能來時傳一句短訊息」。
- 要擁有人判斷的點在預審報告「留給擁有人判斷的點」。主要是：直率溝通的防護、限度說明裡的緊急專線、虛構的訊息安排、想法只留在桌上、技能教法的原創性、六個技能譯名。
- 審核通過後，取得擁有人明確同意，才登記 `content/REVIEW.md`。登記一個模組，要英文和繁中各一列。`0004_cohort_stages.sql` 已套用，不用再做。
- 產生審核工作台：`npm run review:workbench -- --stage dbt --module dbt-solutions`（其他兩個同理）。預審報告寫了模組 slug 和題目 id，所以工作台會把報告提到的項目標成「留給你判斷」。

**EFT 模組 4–6 待審（分支 `claude/eft-m4-m6`，2026-11-23）**
- 範圍：`content/{en,zh-Hant}/stages/eft/` 下三個新模組、兩個 `stage.yaml`、兩個測試（EFT 模組清單；總題數 420）、`docs/plans/2026-11-15-zh-hant.md` 新增用語。沒有改 `src/`、`supabase/`、`content/REVIEW.md`。
- 結構同模組 1–3：每模組 2 項技能、30 題、示範回應、2 個走讀會談（模組 4：第 6、8 次；5：第 10、12 次；6：第 13、16 次）、3 個反思。個案弧線照 `CLIENT_EFT.md`；R 在第 6 次對椅子說不，治療師接受。
- 審核人要特別看的臨床問題見交付報告：技能譯名、「強化」、椅子工作的簡介和不適用情況、第 12 次的父親回應、孝道只留在個人經驗層次。
- 審核通過後，取得擁有人明確同意，才登記 `content/REVIEW.md`，並先套用 `0004_cohort_stages.sql`。

0. **多階段支援還欠三件事，階段 5（EFT）內容上線前要補：**
   - ✅ 督導介面開放／關閉階段：班級頁每個班級有「階段」區塊（`StagesPanel`），每個非 foundations 階段一個 checkbox；開放＝新增 `cohort_stages` 列，關閉＝刪除。只有 foundations 時顯示一句說明，不讀 `cohort_stages`。介面文字在 `stageAdmin` 鍵底下。
   - ✅ 督導後台讀取所有階段：`loadCourse()` 回傳 `{ stages, bundles, stageOf }`；班級頁進度表含每個階段的已審核模組；學生頁在多於一個階段時按階段分組（只有一個階段時外觀不變）。
   - ✅ 0004 還沒套用時：階段區塊顯示「請專案擁有人在 Supabase 套用 0004」，班級頁其餘部分照常（有測試；辨識 PostgREST `PGRST205`／Postgres `42P01`）。其他讀取錯誤顯示可重試的錯誤。
   - 這個分支還沒合併到 `claude/modest-meitner-ttiru5`，也還沒在真實瀏覽器內用真實內容看過畫面（只有單元測試和既有端到端）。合併前建議擁有人預覽一次。
   - 階段 4–6 的規格第 4 項：新階段的技能名稱 i18n 鍵尚未存在（現在技能名稱不走 i18n），不用處理，除非日後加進去。
1. **確認雲端模式可用。** 問擁有人第 2 節的第 1–3 項。有問題先修。
2. **階段 3 Task 3–6**（Task 2 已在 `claude/report-compose`，尚待擁有人檢查後合併）。 計畫在 `docs/plans/2026-11-15-practice-phase3.md`，注意頂部的「修訂」和「進度更新」。動工前有兩個未解決的問題要先處理：
   - Edge Function 怎樣部署。擁有人不會用命令列。先確認能否在 Supabase 介面的 Edge Function 編輯器貼上程式碼；每個函式要做成單一檔案才可行。
   - Google Drive 授權。規格 §8.5 選了 OAuth `drive.file`。擁有人要在 Google Cloud 建立 OAuth 用戶端，並取得 refresh token。先寫出逐步指引，並做冒煙測試。行不通就停下來，和擁有人商量改用「正文存資料庫，每日備份到 Drive」。
   - `reports_enabled` 預設關。擁有人已確認實習單位容許上傳去識別化的報告，保存期限是學期結束後 90 天。
3. **階段 5 模組 2–6。** 模組 1 的結構是範本：每個模組 2 項技能、30 題（每級 10 題、每技能每級 5 題）、示範回應、1–2 個走讀會談、3 個反思。弧線在 `content/CLIENT_EFT.md` 第 5 節。每個模組完成後交擁有人審核，不要自行登記。
4. **階段 4、6。** 設計規格在 `docs/specs/2026-11-15-stage4-6-design.md`。每個階段先寫實作計畫，再動工。階段 4 要花錢：成本估算已寫（`docs/plans/2026-11-23-ai-feedback-cost.md`，整班 30 人全課程約 US$3／12／45，低／中／高），等擁有人決定月預算上限和 API 帳號由誰付費（該文件第 7 節）。一致性檢驗設計在 `docs/plans/2026-11-23-ai-feedback-consistency.md`，執行前要擁有人批准、金鑰、並同意第 8 節的補強門檻。資料保存條款尚未核對。
5. **專案 1（收入產品）** 在另一個 repo `clinicmind/clinicmind`，看它的 `docs/roadmap/STATUS.md`。

**報告撰寫介面（階段 3 Task 2）**
- 每個命中會引述命中的文字（`<q>`），學生不用數字元。這段文字只在學生的瀏覽器顯示，不會送出或儲存。
- 開關：`<App reportsEnabled>`。正式建置只有在 `VITE_REPORTS_ENABLED=true` 時才打開（`reportsFlag`），Cloudflare 沒有設這個變數，所以網站不變。關閉時沒有頁首連結，`/reports`、`/reports/new`、`/reports/:id` 都是找不到頁面。
- 後端介面都在 `src/reports/ReportsContext.tsx`：`ReportSubmitter`（照計畫）加 `list`、`get`、`remove`（為了列表、閱讀和刪除，計畫沒寫簽名，是這個 session 補的）。預設實作全部回「尚未開放」。Task 3 接真正的 Edge Function 時，只要提供 `reportsApi`。
- 端到端用第二個建置（`dist-reports`，埠 4174，`VITE_REPORTS_ENABLED=true`＋`VITE_REPORTS_FAKE_API=true`）。假後端 `src/reports/fakeApi.ts` 不會進正式建置（有端到端測試檢查 bundle）。`playwright.config.ts` 現在有兩個 webServer。
- 繁中和英文的規則名稱、改寫建議在 `reports` 鍵底下，按規則代碼索引。英文建議有測試和 `SUGGESTIONS` 對照，防止偏離。沒有改 `packages/deid/`。
- 標題也會掃描：標題有任何命中就不能繼續（計畫只掃正文，這是從嚴的補充）。
- 提交給 `ReportSubmitter` 的只有 `{ title, body }`。`useDeid().summary` 已算好，但伺服器會自己重算，介面目前不送它。
- 命中的位置在介面以 1 起算顯示（「第 154 至 161 字元」）；程式內部仍是 0 起算。
- 「cohort 的 `reports_enabled`」目前以建置開關代替。Task 3 要把它改成讀 cohort 設定。
- 掃描超過 30,000 字元的文字時不執行掃描（避免卡頁），只顯示長度提示。

**報告後端（階段 3 Task 3–4，分支 `claude/reports-backend`）**
- 資料庫：`0005_reports.sql`。`cohorts.reports_enabled`（預設 false，只能由擁有人在 SQL Editor 改）、`reports`（只有標題、`drive_file_id`、`deid_summary`、`status`、`delete_after`，沒有正文欄）、`feedback`（表和權限已建，介面在 Task 4，未做）。學生和督導都沒有 `reports` 的寫入權限；讀取：學生看自己的、督導看本班的、anon 全撤銷（`supabase/tests/reports.test.ts`）。
- 函式：原始碼在 `supabase/functions/reports/src/`（`handler.ts`、`drive.ts`、`entry.ts`），**`supabase/functions/reports/index.ts` 是程式產生的單一檔案**（esbuild 把函式和 `packages/deid` 打包在一起），擁有人貼這個檔案。改了原始碼或掃描器，要跑 `npm run functions` 重新產生；`scripts/build-functions.test.ts` 會檢查檔案是最新的、沒有 import、打包版和原版掃描結果相同。
- 一個函式三個動作：POST JSON `{action:'submit'|'get'|'delete', ...}`。列表不經函式，前端直接用學生自己的 token 讀 `reports` 表（RLS）。
- 提交次序：驗證 token（向 Auth 問）→ 學生且有班 → `reports_enabled` → 長度 200–30,000 → 伺服器再掃 high 級（標題和正文）→ 每 24 小時 5 次（數 `audit_log` 的 `submit_report`，刪報告不會重置）→ 寫 Drive → 寫資料庫 → 失敗則刪 Drive 檔。Drive 失敗直接 502，不暫存正文。`delete_after` ＝ `term_end` ＋ 90 天。`deid_summary` 由伺服器自己重算。
- 錯誤代碼（`error` 欄）：`drive_auth`（token 失效）、`drive_quota`、`drive_unavailable`、`reports_disabled`、`rate_limited`、`title_identifying`、`body_length`、`storage_failed`、`not_allowed`、`unauthorized`、`server_error`。UI 文字在頂層鍵 `reportsBackend.errors`（英文和繁中）。
- Drive：`drive.file` 範圍；資料夾 `ClinicMind Practice Reports`（在「我的雲端硬碟」根目錄，按名稱找或建）→ 以 cohort id 命名的子資料夾 → `<報告id>.txt`。讀取時先查 `trashed`，在回收桶也當成不存在（410）。刪除用永久刪除。每次請求重新換 access token、重新找資料夾（沒有快取，之後有需要再加）。
- 前端：`src/reports/cloudApi.ts`（`createCloudReportsApi`），只有 `VITE_REPORTS_ENABLED=true` 且有 Supabase 變數的建置才會載入（`src/main.tsx` 的條件在建置時替換，另成一個 chunk）。`reportsEnabled` 仍是建置開關，**尚未改成讀 cohort 的 `reports_enabled`**。
- 正式建置不變的證據：同一份內容建置後，加上 `main.tsx` 接線和不加，輸出逐檔相同；整個建置的輸出和改動前不同，只因為新增的 i18n 字串和 `NewReportPage` 多讀一個錯誤代碼，這些只在報告畫面顯示，而報告畫面在正式建置不存在（e2e 有檢查）。e2e 另檢查正式 bundle 不含 `functions/v1/reports`。
- 給擁有人：`docs/SETUP-reports.md`。
- **督導評閱＋保存期限（分支 `claude/reports-review`）**：`0006_retention.sql`（改 `term_end` 同步 `delete_after`；`feedback` 分數檢查、發布需六分＋意見、不能退回草稿、發布時報告標 `reviewed` 並寫 audit，不含文字）。函式新增動作 `purge`（督導；以督導自己的 token 讀過期報告，RLS 限本班；先刪 Drive 檔再刪列；每次最多 50 份；Drive 失效時回 `driveError` 且不刪列）和 `drive_status`（督導；回 `ok|auth|quota|unavailable|not_configured`）。`0006` 比 `0005` 嚴：舊測試的回饋夾具已改成六分。沒有排程（Supabase 網頁介面能否排程未證實），只有「立即清理過期報告」按鈕。前端：`/supervisor/reports`、`/supervisor/reports/:id`、學生報告頁的 `FeedbackView`；介面文字在頂層鍵 `reportsReview`。規準在 `src/reports/rubric.ts`（`RUBRIC_REVIEWED=false`）和 i18n，**不在 `content/`**，未登記審核。擁有人批准後改旗標。
- **仍要做**：套用 `0005`、`0006` 並冒煙測試（真實 Google 和 Supabase，含 Drive 狀態檢查）；擁有人審核規準；把 `reportsEnabled` 改成讀 cohort 設定；刪帳號時清 Drive 檔；報告頁在 `get` 失敗為 502 時目前只顯示通用的載入錯誤。

## 7. 文件地圖

| 檔案 | 內容 |
|---|---|
| `docs/SETUP.md` | 上線和審核的操作步驟（給擁有人） |
| `docs/SETUP-reports.md` | 報告功能：Google Cloud、Supabase 函式和密鑰（給擁有人，未經冒煙測試） |
| `docs/specs/2026-11-15-practice-system-design.md` | 系統設計規格 |
| `docs/specs/2026-11-15-stage4-6-design.md` | AI 回饋、EFT、DBT 的設計規格 |
| `docs/plans/2026-11-15-practice-phase{1,2,3}.md` | 各階段實作計畫（1、2 已完成，留作參考） |
| `docs/plans/2026-11-15-zh-hant.md` | 翻譯規則和用語表 |
| `docs/plans/2026-11-23-ai-feedback-cost.md` | 階段 4 成本估算（離線腳本 `scripts/estimate-ai-cost.ts`，`npx tsx scripts/estimate-ai-cost.ts`） |
| `docs/plans/2026-11-23-ai-feedback-consistency.md` | 階段 4 一致性檢驗設計（未執行） |
| `content/CLIENT_M.md` | Client M 的設定和 8 個模組的療程弧線 |
| `content/CLIENT_EFT.md` | Client R（EFT 階段）的設定、六個模組的弧線，以及擁有人 2026-11-23 的決定 |
| `content/CLIENT_DBT.md` | Client J（DBT 階段）的設定、六個模組的弧線，以及擁有人 2026-11-24 的決定 |
| `docs/research/evaluation-protocol.md` | 學習證據評估方案草稿（可交倫理委員會；目前沒有收集研究資料） |
| `docs/design/2026-12-15-immersive.md` | 沉浸：聲景、專注模式、轉場的設計、理由和調參數表 |
| `docs/audio-previews/` | 三種聲景的 10 秒試聽檔和量到的音量數字 |
| `docs/reviews/` | EFT 和 DBT 內容的預審報告（預審不等於審核） |

## 2026-12-17 按督導回饋修改的成長點和徽章

- `src/growth/afterFeedback.ts`：督導回饋**發佈之後**，學生在同一題用不同的說法重新作答（夠長、達到的標準不少於被回饋的那一次）才算一次「按回饋修改」。每則回饋只算一次，每個新作答只回應一則回饋。倫理和美德模組不算。
- 只用學生本來就看得到的已發佈回饋（`useReleasedFeedback`），不新增讀取、不新增儲存，正式資料庫不用改。
- 成長點：`POINTS.feedback = 3`，比「比上次更好」（2）多，仍受每日上限 30 約束。
- 新徽章 `used-feedback`「用上督導的回饋」（共 13 個）。訪客和本機練習沒有回饋，所以看不到這條規則和這個徽章。

## 2026-12-18 學習成效事件（practice_events）

- 擁有人 12-18 批准在正式資料庫加表。`supabase/migrations/0010_practice_events.sql` 已套用到正式資料庫（migration 名 `practice_events_0010`），並查過：RLS 開、只有 authenticated 可讀自己的列、只可插入 kind/item_id/label/value 四欄、anon 無權限、不能改不能刪、刪帳號連帶刪除。
- 只記「何時」和「多久」：`answer_timed`（寫一個作答用了多少秒，從第一個按鍵到儲存，上限 3600）、`growth_view`、`moment_shown`、`badge_earned`、`reminder_downloaded`。**從不記錄作答內容**；目標、計畫、回訪和筆記仍只存在瀏覽器，也不記「打開回訪」，因為介面承諾回訪不改變督導看到的東西。
- 只有登入的學生會記錄（`AuthGate` 的 `EventsContext`）；訪客、本機練習和督導都不記。寫入失敗一律安靜略過，不影響練習。
- 成長頁有一句說明（`growth.page.measuring`），只在會記錄時顯示。
- 督導看不到這些紀錄；擁有人用 service role 看彙總。分析時用組別層面的數字，不看個別學生。

## 2026-12-18 圖片和影片：只用 Muse 的免費工具

- 擁有人 12-18 先選了官方 Gemini API，同日改為「圖片和影片改由 Muse 做」「照常只用免費資源，不要花額外費用」。所以 Gemini 生成流程（commit 16ca298）已拿走，沒有生成過任何東西，也沒有設過金鑰。
- 新圖片照 M-007／M-012 做法：在 `clinicmind/clinicmind` 的 `inbox/` 開任務，Muse 用免費工具做，交 base64 PNG，擁有人批准後用 `scripts/make-illustrations.py` 轉 WebP。
- 進行中：M-014，七個倫理／美德模組圖示（ethics-boundaries、ethics-care、ethics-culture、ethics-judgement、ethics-records、ethics-risk、virtues）。收到後加進 `make-illustrations.py` 的模組清單。
- 任何一步要付費，就停下問擁有人，不做。

## 2026-12-19 督導頁「回饋之後」

- 擁有人 12-19「我通過所有計劃的決定」。督導班級頁「先看這些」加一節「回饋之後」：過去 28 天督導發佈的練習回饋裏，有多少之後學生在同一題重新作答（規則和學生的「按回饋修改」成長點相同，`src/growth/afterFeedback.ts`），並列出每個學生「n 則裏 m 則」。倫理和美德題不計。
- `src/supervisor/feedbackUse.ts`（純函式，有測試）。資料沿用 `usePending` 已讀的回饋列（`rows`），沒有新增讀取或儲存。只在回饋開關打開時顯示。
- 用意是看回饋有沒有被用上，文字寫明「不是評學生」。
- 七個倫理／美德模組圖示：4 張已接受，在分支 `claude/pcp-ethics-icons`；care、risk、virtues 等 Muse 重做（M-014 覆核）。擁有人看過才合併。

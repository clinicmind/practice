# 報告功能設定（只有專案擁有人能做）

**2026-12-14 更新：** 正文現在預設存在 **Supabase Storage** 的私人儲存桶 `practice-submissions`（由 `0009` 建立，瀏覽器不能直接讀寫，只有函式用 service role 存取）。**不需要做第 1 節的 Google 設定，也不需要貼任何 Google 密鑰。** 只有想沿用舊做法時，才在 Secrets 加 `REPORTS_STORE` ＝ `drive` 並完成第 1 節。舊的 Drive 報告仍會從 Drive 讀出和刪除。雙週提交（自我反思、個案記錄、個案報告）的步驟見第 2.6 節。

（舊說明）報告正文存在你的 Google Drive。資料庫只存標題和統計。函式 `reports` 負責把文字寫進 Drive、讀出來、刪除。

**狀態：未經冒煙測試。** 下面的步驟是按文件寫的，還沒有在真實的 Google 和 Supabase 上走過。第 4 節的冒煙測試通過之前，不要對學生開放。步驟名稱和按鈕可能和你看到的略有不同；差異大時停下來，告訴接手的 session。

**這些機密不可以貼在對話裡，也不可以交給任何人，包括 Claude：** Client secret、Refresh token。只貼在 Supabase 的「Secrets」頁面。

做完這份文件之前，網站不會有任何改變：報告介面預設隱藏（`VITE_REPORTS_ENABLED` 沒有設）。

## 1. Google Cloud（約 7 步，全在瀏覽器完成）

用**要存報告的那個 Google 帳號**登入。檔案會歸這個帳號所有。

1. 開 `https://console.cloud.google.com`。左上角專案選單 → **New project**（新增專案）→ 名稱填 `clinicmind-practice` → **Create**。建好後確認左上角顯示的是這個專案。
2. 左上角三條線選單 → **APIs & Services** → **Library**。搜尋 `Google Drive API` → 點進去 → **Enable**。
3. 左側選單 → **Google Auth Platform**（或 **APIs & Services** → **OAuth consent screen**）→ **Get started**。
   - App name：`ClinicMind Practice`
   - User support email：你的電郵
   - Audience：選 **External**
   - Contact information：你的電郵
   - 勾選同意 → **Create**
4. **這一步最重要：把應用程式設為「正式版」。** 左側 **Audience**（對象）→ Publishing status 區塊 → 按 **Publish app** → 確認。狀態要顯示 **In production**。
   - 如果停在 **Testing**，授權 7 天後失效，報告功能會突然停擺。
   - 本系統只用 `drive.file` 這一個權限。它屬於「非敏感」權限，不需要 Google 審核。如果畫面要求你提交審核，停下來，不要提交，告訴接手的 session。
5. 左側 **Data Access**（資料存取）→ **Add or remove scopes**。在清單或「Manually add scopes」欄位加入 `https://www.googleapis.com/auth/drive.file` → **Update** → **Save**。
6. 左側 **Clients** → **Create client**。
   - Application type：**Web application**
   - Name：`ClinicMind Practice`
   - Authorized redirect URIs → **Add URI** → 貼上 `https://developers.google.com/oauthplayground`
   - **Create**。畫面會顯示 **Client ID** 和 **Client secret**。先留在這一頁，或複製到只有你看得到的地方。
7. 取得 Refresh token（第 4 步完成後才做，否則 token 7 天後失效）：
   1. 開 `https://developers.google.com/oauthplayground`。
   2. 右上角齒輪圖示 → 勾選 **Use your own OAuth credentials** → 貼上 Client ID 和 Client secret → 關閉齒輪面板。
   3. 左側「Step 1」最下面的輸入欄貼上 `https://www.googleapis.com/auth/drive.file` → **Authorize APIs**。
   4. 選你的 Google 帳號 → 按 **Continue**／**Allow**（允許）。
   5. 回到 Playground，「Step 2」→ **Exchange authorization code for tokens**。
   6. 複製 **Refresh token**（一長串，通常 `1//` 開頭）。這是機密。

## 2. Supabase

1. **套用資料表。** 左側 **SQL Editor** → 左上「+」開一個**新的查詢分頁** → 只貼 `supabase/migrations/0005_reports.sql` 的內容 → **Run**。不要貼 `setup-all.sql`。成功時顯示 `Success. No rows returned`。
2. **套用保存期限與評閱規則（`0006`）。** 在 `0005` 成功之後才做。SQL Editor → 「+」開**新的查詢分頁** → 只貼 `supabase/migrations/0006_retention.sql` 的內容 → **Run**。成功時顯示 `Success. No rows returned`。它做兩件事：改學期結束日時，該班報告的刪除日期跟著改；督導的評閱要六個分數加意見才能發布，發布時報告標為已評閱。不要貼 `setup-all.sql`。
3. **貼上函式。**
   1. 左側 **Edge Functions** → **Deploy a new function** → **Via Editor**。
   2. 函式名稱填 `reports`（要完全一樣，小寫）。
   3. 刪掉編輯器裡的範例程式，貼上 `supabase/functions/reports/index.ts` 的**全部內容**。這個檔案是程式產生的單一檔案，不要修改。
   4. **Deploy function**。
   5. 如果之後測試時看到 `Invalid JWT`（在函式程式碼執行之前就被擋下），到這個函式的設定頁，把 **Verify JWT** 關掉再試一次。函式自己會向 Supabase 驗證登入，所以關掉不會讓未登入者通過。這一點尚未證實，見第 5 節。
4. **設定密鑰。** **Edge Functions** → **Secrets**（或 **Manage secrets**）→ 新增三個：
   - `GOOGLE_CLIENT_ID` ＝ 第 1 節第 6 步的 Client ID
   - `GOOGLE_CLIENT_SECRET` ＝ 第 1 節第 6 步的 Client secret
   - `GOOGLE_REFRESH_TOKEN` ＝ 第 1 節第 7 步的 Refresh token

   Supabase 會自動提供 `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY` 給函式。**你不需要複製或貼上任何 Supabase 金鑰。**
5. **為一個測試班開啟報告。** SQL Editor → 新的查詢分頁 → 貼上（把名稱換成測試班的班名）：
   ```sql
   update cohorts set reports_enabled = true where name = '測試班名稱';
   select name, reports_enabled from cohorts;
   ```
   其他班維持關閉。

   > 函式有更新（新增「清理過期報告」和「Drive 連線狀態」兩個動作）。如果你之前已貼過舊版，要把新的 `supabase/functions/reports/index.ts` 全部內容再貼一次並 **Deploy**。

## 2.5 督導後台的新功能（開啟報告功能後才會出現）

- **Google Drive 連線**：督導首頁和「待評閱的報告」頁頂部。授權失效時顯示紅字，並指向本文件第 5 節。
- **待評閱的報告**：列出本班報告（標題、學生、日期、狀態、殘留的可能識別資料數）。點標題讀正文、評分、寫意見。按「儲存草稿」學生看不到；六個向度都有分數並寫了意見，才能按「發布給學生」。
- **立即清理過期報告**：報告頁的按鈕。刪除已過期（學期結束後 90 天）的報告，連 Drive 檔案和回饋。一次最多 50 份，多了就再按一次。
- 規準各級的描述是**草稿**，頁面上會標示「規準尚未審核」。審核並同意後，由接手的 session 把 `src/reports/rubric.ts` 的 `RUBRIC_REVIEWED` 改成 `true`。

## 2.6 雙週提交（`0009`，2026-12-14）

學生每兩星期交三樣：自我反思、個案記錄、個案報告。每一份都先經去識別化檢查。可以從 .docx／.txt／.md 匯入文字（只在瀏覽器讀出文字，檔案本身不上載），也可以「全文遮蓋」一個名字。截止是每期第 14 日澳門時間 23:59；之後仍可補交，標示遲交；學生過了截止日不能自行撤回，督導可以刪除。

1. 先完成第 2 節第 1、2 步（`0005`、`0006`）。
2. SQL Editor → 「+」開**新的查詢分頁** → 只貼 `supabase/migrations/0009_submissions.sql` 的全部內容 → **Run**。它會：在 `cohorts` 加開始日期、在 `reports` 加類別／期別／遲交／存放位置、加兩個資料庫函數、建立私人儲存桶 `practice-submissions`（每檔最多 200 KB，只收純文字）。
3. 左側 **Storage** → 確認有 `practice-submissions`，而且標示為 **Private**。不要加任何 policy。
4. 按第 2 節第 3 步重新貼上 `supabase/functions/reports/index.ts` 和 `supabase/functions/ai-report-draft/index.ts`（如有用 AI 草稿），再 **Deploy**。不需要新增密鑰。
5. 督導登入後到「要評閱的報告」頁 → 「雙週時間表」設定每班的開始日期。沒設定時學生仍可交，只是不分期。
6. 冒煙測試（用測試班、虛構文字）：交一份自我反思 → 督導頁看到類別和期別 → 「提交內容的儲存空間」顯示運作正常 → 學生撤回 → 再交一份選上一期，確認標示遲交。

## 3. 不要做的事

- 不要改名、移動或刪除 Drive 裡的 `ClinicMind Practice Reports` 資料夾。程式按名稱在「我的雲端硬碟」根目錄找它；移走後程式會另建一個新資料夾。
- 不要在 Drive 裡手動刪除報告檔案。要刪報告，用網站上的刪除（會同時刪 Drive 檔和資料庫列）。手動刪除後，學生打開那份報告會看到「檔案已不存在」。
- 檔名只是報告編號，看不出是誰的。編號對應到學生，要查資料庫的 `reports` 表。
- 過期報告要靠督導按「立即清理過期報告」。Supabase 網頁介面能否設定定時執行，尚未證實，所以沒有做排程。
- 刪除某個學生的帳號時，資料庫的報告列會一併刪除，但 Drive 裡的檔案**不會**。目前沒有自動清理；要先在網站上刪掉他的報告，再刪帳號。

## 4. 冒煙測試（尚未做）

這一節要和接手的 session 一起做，因為要用到開啟報告功能的建置。測試項目：

1. 用測試班的學生帳號提交一份**虛構**的乾淨報告。預期：成功；你的 Drive 出現 `ClinicMind Practice Reports` 資料夾，裡面有一個以班級編號命名的子資料夾，內有一個 `.txt` 檔。
2. 提交含電話號碼的虛構報告。預期：被拒絕，Drive 沒有新檔案。
3. 打開剛才的報告。預期：文字完整。
4. 刪除它。預期：Drive 的檔案消失（程式用永久刪除，不經回收桶）。
5. 把 `GOOGLE_REFRESH_TOKEN` 暫時改成錯的值再提交。預期：看到「Google Drive 連結已經失效」的訊息，資料庫沒有新列。測完改回正確的值。

只有全部通過，才可以考慮對學生開放。開放前還需要你確認的事見 `docs/HANDOFF.md`。

## 5. 如果報告停止運作

- 學生看到「Google Drive 連結已經失效」：Refresh token 失效了。最常見原因是應用程式還在 Testing 狀態（回到第 1 節第 4 步檢查），或你在 Google 帳號的「第三方存取權」移除了它。重做第 1 節第 7 步，更新 `GOOGLE_REFRESH_TOKEN`。
- 學生看到「Google Drive 已滿」：清理 Drive 空間。
- 學生看到「Google Drive 沒有回應」：多數是暫時的，稍後再試。

## 6. 尚未證實的地方（如實列出）

- `0006`、清理、Drive 狀態、評閱介面都只在行程內 Postgres 和模擬的 `fetch` 測過，沒有連過真實的 Supabase 或 Google。
- Drive 狀態檢查用「取得 access token＋列出一個檔案」判斷。在 `drive.file` 權限下這個列表呼叫是否可用，尚未證實。
- 「Drive 已滿」只在寫入時才會被發現，狀態檢查看不出來。

- 上面所有 Google 和 Supabase 介面的按鈕名稱、順序，是按文件寫的，沒有在真實畫面上走過。
- 「Verify JWT」是否擋住新式登入憑證，尚未證實。
- `drive.file` 權限下，程式能否在「我的雲端硬碟」根目錄按名稱找到自己建立的資料夾，尚未在真實 Drive 上證實。
- Supabase 網頁編輯器能否接受 25 KB 的單一檔案，尚未證實。
- Google 把「非敏感權限」的正式版應用程式標為不需要審核，這是文件上的說法，尚未證實。

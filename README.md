# 找住速（網頁版，展示版本）

臺南市住宿型長照機構搜尋網站。收錄 156 間機構：

| 類型 | 筆數 | 資料來源 |
|---|---|---|
| 老人福利機構（養護、安養） | 111 | 臺南市〈老人長期照護、養護、安養機構一覽表〉115.01 更新 |
| 住宿式長照機構 | 10 | 衛生福利部〈住宿式長照機構清冊〉115 年 9 月底 |
| 一般護理之家 | 35 | 衛生福利部〈114 年度一般護理之家評鑑合格名單〉 |

推估空位＝總床數減上月底收容人數，只供參考，實際請洽機構。

## 頁面

| 檔案 | 內容 |
|---|---|
| `index.html` | 首頁、快速搜尋 |
| `survey.html` | 完整需求表單 |
| `results.html` | 搜尋結果（篩選、排序、分頁、加入比較） |
| `detail.html?id=E002` | 機構詳情（依網址的 id 顯示不同機構） |
| `compare.html` | 比較清單（最多 4 間，可列印、分享連結） |
| `booking.html?id=E002` | 預約參觀／詢問空床 |
| `tracker.html` | 我的預約 |
| `facility-login.html`、`facility-home.html`、`facility-edit.html` | 機構後台（展示畫面） |

共用樣式 `styles.css`、共用程式 `app.js`、機構資料 `facilities.js`，原始資料表 `tainan_facilities.csv`。所有檔案都放在同一層，沒有子資料夾，上傳時直接全選拖曳即可。

## 用 Google 試算表編輯機構資料

網站開啟時會讀取 Google 試算表，編輯試算表後約 5 分鐘網站就會更新，不用改程式、不用重新上傳。

1. 開啟 <https://sheets.new> 建立空白試算表 →「檔案」→「匯入」→「上傳」，選 `找住速機構資料.xlsx` →「取代試算表」→「匯入資料」。
2. 「檔案」→「共用」→「發布到網路」→ 左邊選 **機構資料**、右邊選 **逗號分隔值 (.csv)** →「發布」，複製產生的連結。
3. 打開 `facilities.js`，把連結貼進最上面的 `window.SHEET_CSV_URL = '';` 引號中間，例如：
   `window.SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-.../pub?gid=0&single=true&output=csv';`
4. 把 `facilities.js`、`app.js` 和 7 個頁面上傳到 GitHub（只需要做這一次）。

注意：
- 試算表第一列的欄位名稱不要改；「機構類型」只能是 老人福利機構／住宿式長照機構／一般護理之家。
- 發布到網路的內容任何人都看得到（本來就是公開名冊，沒問題，但不要在這份試算表放私人資料）。
- 試算表讀不到時（網路問題、取消發布），網站會自動改用 `facilities.js` 裡的備份資料。

## 展示版本的限制

- 比較清單和預約只存在使用者自己的瀏覽器（localStorage），**不會真的傳給機構**。
- 機構後台不驗證帳號密碼，修改不會更新到家屬端。
- 要做成正式服務，需要接上後端（例如 Supabase 或 Firebase）、簡訊驗證與隱私權政策。

## 放上 GitHub Pages

### 方法 A：用 GitHub 網頁上傳（不需要安裝任何東西）
1. 登入 GitHub，右上角「+」→「New repository」，名稱例如 `zhaozhusu`，選 **Public**，按「Create repository」。
2. 在新 repository 頁面點「uploading an existing file」。
3. 把這個資料夾裡的**所有檔案**（15 個）全選拖進去（不要拖外層資料夾本身），按「Commit changes」。
4. 到 repository 的「Settings」→ 左側「Pages」→「Branch」選 `main`、資料夾選 `/ (root)` →「Save」。
5. 等 1～3 分鐘，頁面上方會出現網址，例如 `https://你的帳號.github.io/zhaozhusu/`。

### 方法 B：用 GitHub Desktop
1. 安裝 GitHub Desktop 並登入。
2. 「File」→「Add local repository」→ 選這個資料夾 → 依提示建立 repository。
3. 「Publish repository」，取消勾選「Keep this code private」。
4. 照方法 A 的第 4、5 步開啟 Pages。

之後修改檔案，再上傳（或在 GitHub Desktop 按 Commit、Push），網站幾分鐘內就會更新。

## 在自己電腦預覽

直接用瀏覽器打開 `index.html` 即可，不需要架伺服器。

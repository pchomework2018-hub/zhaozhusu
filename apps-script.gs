/**
 * 找住速：家屬心得後台（Google Apps Script）
 *
 * 這個檔案不用上傳到網站。請貼到 Google 試算表的「擴充功能 → Apps Script」裡，
 * 步驟見 README.md 的「家屬心得」一節。
 *
 * - 星等必填，文字心得可以不寫。
 * - 網站送出的心得會新增到「家屬心得」分頁，「審核通過」預設不勾。
 * - 只有勾選「審核通過」的心得會顯示在網站上。
 * - 「機構回覆」欄填寫的內容會顯示在該則心得下方。
 */

var REVIEW_SHEET = '家屬心得';
var FACILITY_SHEET = '機構資料';
var HEAD = ['送出時間', '編號', '機構名稱', '身分', '暱稱', '環境整潔', '照護人員', '費用透明', '家屬溝通', '心得內容', '曾在本站預約', '審核通過', '機構回覆'];
var COL = {}; HEAD.forEach(function (h, i) { COL[h] = i; });
var ROLES = ['家人目前入住中', '家人曾經入住', '參觀過'];
var DAILY_LIMIT = 300;   // 一天最多收幾則，避免被灌爆
var CACHE_SEC = 60;      // 審核後最多 60 秒網站就會顯示

/** 第一次使用：在編輯器上方選 setup 再按「執行」，授權並建立「家屬心得」分頁。 */
function setup() {
  reviewSheet_();
}

function reviewSheet_() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(REVIEW_SHEET);
  if (!sh) sh = ss.insertSheet(REVIEW_SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold').setBackground('#1F6F5C').setFontColor('#FFFFFF');
    sh.setColumnWidth(COL['機構名稱'] + 1, 260);
    sh.setColumnWidth(COL['心得內容'] + 1, 420);
    sh.setColumnWidth(COL['機構回覆'] + 1, 260);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 讀取已審核的心得：?id=E002 取單一機構；?summary=1 取全部機構的則數與平均分數 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  var cache = CacheService.getScriptCache();
  var cached = cache.get('approved');
  var list = cached ? JSON.parse(cached) : null;
  if (!list) {
    list = approved_();
    try { cache.put('approved', JSON.stringify(list), CACHE_SEC); } catch (err) { /* 資料太大就不快取 */ }
  }
  if (p.summary) {
    var sum = {};
    list.forEach(function (r) {
      var s = sum[r.id] || (sum[r.id] = { n: 0, total: 0, cnt: 0 });
      s.n++;
      ['env', 'care', 'fee', 'talk'].forEach(function (k) { if (r[k]) { s.total += r[k]; s.cnt++; } });
    });
    Object.keys(sum).forEach(function (k) {
      var s = sum[k]; sum[k] = { n: s.n, avg: s.cnt ? Math.round(s.total / s.cnt * 10) / 10 : null };
    });
    return json_({ ok: true, summary: sum });
  }
  var id = String(p.id || '');
  return json_({ ok: true, reviews: list.filter(function (r) { return r.id === id; }) });
}

function approved_() {
  var sh = reviewSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, HEAD.length).getValues();
  var out = [];
  rows.forEach(function (r) {
    var ok = r[COL['審核通過']];
    if (!(ok === true || String(ok).trim() === '通過' || String(ok).toUpperCase() === 'TRUE')) return;
    var t = r[COL['送出時間']];
    out.push({
      id: String(r[COL['編號']]),
      date: t instanceof Date ? Utilities.formatDate(t, 'Asia/Taipei', 'yyyy-MM-dd') : String(t).slice(0, 10),
      role: String(r[COL['身分']]),
      nick: String(r[COL['暱稱']] || '匿名家屬'),
      env: Number(r[COL['環境整潔']]) || 0,
      care: Number(r[COL['照護人員']]) || 0,
      fee: Number(r[COL['費用透明']]) || 0,
      talk: Number(r[COL['家屬溝通']]) || 0,
      text: String(r[COL['心得內容']]),
      reply: String(r[COL['機構回覆']] || '')
    });
  });
  out.reverse(); // 新的在前
  return out;
}

/** 接收網站送出的心得 */
function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    if (d.website) return json_({ ok: true }); // 機器人陷阱欄位：真人看不到，有填就假裝成功
    var id = clean_(d.id, 20);
    var name = facilityName_(id);
    if (!name) return json_({ ok: false, error: '找不到這間機構' });
    if (ROLES.indexOf(d.role) < 0) return json_({ ok: false, error: '請選擇身分' });
    var scores = ['env', 'care', 'fee', 'talk'].map(function (k) {
      var v = Math.round(Number(d[k])); return v >= 1 && v <= 5 ? v : 0;
    });
    if (scores.indexOf(0) >= 0) return json_({ ok: false, error: '四個項目都要評分' });
    var text = clean_(d.text, 1000);
    var nick = clean_(d.nick, 20) || '匿名家屬';

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var props = PropertiesService.getScriptProperties();
      var today = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd');
      var key = 'count-' + today, n = Number(props.getProperty(key) || 0);
      if (n >= DAILY_LIMIT) return json_({ ok: false, error: '今天的心得數量已達上限，請明天再試' });
      props.setProperty(key, String(n + 1));

      var sh = reviewSheet_();
      sh.appendRow([new Date(), id, name, d.role, safe_(nick)].concat(scores, [safe_(text), d.booked ? '是' : '', false, '']));
      sh.getRange(sh.getLastRow(), COL['審核通過'] + 1).insertCheckboxes();
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: '系統忙碌，請稍後再試' });
  }
}

function facilityName_(id) {
  if (!id) return '';
  var sh = SpreadsheetApp.getActive().getSheetByName(FACILITY_SHEET);
  if (!sh) return '';
  var v = sh.getDataRange().getValues();
  var ci = v[0].indexOf('編號'), ni = v[0].indexOf('機構名稱');
  for (var i = 1; i < v.length; i++) if (String(v[i][ci]).trim() === id) return String(v[i][ni]);
  return '';
}

function clean_(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

/** 避免內容被試算表當成公式執行（例如開頭是 = 的文字） */
function safe_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

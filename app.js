/* 找住速：共用程式（頁首頁尾、資料查詢、比較清單、預約紀錄） */
(function () {
  'use strict';
  var Z = window.ZZS = {};
  var BACKUP = window.FACILITIES || [];
  var DATA = [];

  /* ---- 從 Google 試算表讀取機構資料（失敗時用 facilities.js 的備份） ---- */
  var HEAD = {
    '編號': 'id', '機構名稱': 'name', '機構類型': 'type', '床型': 'kinds', '行政區': 'area', '地址': 'addr',
    '電話': 'phone', '床位說明': 'bedsText', '總床數': 'total', '管路床數': 'tube', '上月底收容人數': 'cur',
    '評鑑等級': 'grade', '停業註記': 'note', '許可床數': 'permit', '開放床數': 'open',
    '護理之家評鑑結果': 'evalResult', '評鑑效期至': 'evalTo', '機構代碼': 'code'
  };
  var NUM = { total: 1, tube: 1, cur: 1, permit: 1, open: 1 };
  var SRC = { '老人福利機構': 'elder', '住宿式長照機構': 'ltc', '一般護理之家': 'nh' };

  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function fromSheet(text) {
    var rows = parseCSV(text);
    var keys = (rows.shift() || []).map(function (h) { h = h.trim(); return HEAD[h] || h; });
    if (keys.indexOf('id') < 0 || keys.indexOf('name') < 0) throw new Error('試算表第一列找不到「編號」「機構名稱」欄');
    var list = [];
    rows.forEach(function (r) {
      var f = {};
      keys.forEach(function (k, i) {
        var v = (r[i] == null ? '' : String(r[i])).trim();
        if (NUM[k]) v = v === '' ? 0 : (Number(v.replace(/,/g, '')) || 0);
        f[k] = v;
      });
      if (!f.id || !f.name) return; // 跳過空白列
      f.src = SRC[f.type] || 'nh';
      list.push(f);
    });
    if (!list.length) throw new Error('試算表沒有任何機構資料');
    return list;
  }
  function loadData() {
    var url = window.SHEET_CSV_URL;
    if (!url) return Promise.resolve(BACKUP);
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    return fetch(url, { cache: 'no-store', signal: ctrl && ctrl.signal })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(fromSheet)
      .catch(function (e) { console.warn('[找住速] 讀取 Google 試算表失敗，改用備份資料：', e); return BACKUP; })
      .then(function (list) { clearTimeout(timer); return list; });
  }
  var readyP = loadData().then(function (list) {
    DATA = list; window.FACILITIES = list;
    if (document.readyState === 'loading') return new Promise(function (res) { document.addEventListener('DOMContentLoaded', res); });
  }).then(function () { Z.updateCompareCount(); flushToast(); });
  /* 讀取中提示：超過 0.3 秒還沒讀好才顯示，避免一閃而過 */
  var loadedFlag = false;
  Z.spinner = function (text) { return '<span class="loading-inline" role="status"><span class="spinner" aria-hidden="true"></span>' + Z.esc(text || '讀取中…') + '</span>'; };
  function showLoader() {
    if (loadedFlag || document.getElementById('zzs-loading') || !document.body) return;
    var el = document.createElement('div');
    el.id = 'zzs-loading'; el.className = 'loading-pop'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<span class="spinner" aria-hidden="true"></span><span id="zzs-loading-text">正在讀取最新機構資料，請稍候…</span>';
    document.body.appendChild(el);
    setTimeout(function () { var t = document.getElementById('zzs-loading-text'); if (t && !loadedFlag) t.textContent = '網路比較慢，還在讀取中，請再等一下…'; }, 5000);
  }
  setTimeout(showLoader, 300);
  readyP.then(function () {
    loadedFlag = true;
    var el = document.getElementById('zzs-loading'); if (el) el.parentNode.removeChild(el);
  });
  /* 頁面程式用 ZZS.ready(function () { ... }) 等資料讀好再執行 */
  Z.ready = function (fn) { readyP.then(fn).catch(function (e) { console.error(e); }); };

  Z.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  Z.qs = function (name) { return new URLSearchParams(location.search).get(name); };
  Z.all = function () { return DATA.slice(); };
  Z.get = function (id) { for (var i = 0; i < DATA.length; i++) if (DATA[i].id === id) return DATA[i]; return null; };
  Z.areas = function () {
    var s = {}; DATA.forEach(function (f) { if (f.area) s[f.area] = true; });
    return Object.keys(s).sort(function (a, b) { return a.localeCompare(b, 'zh-Hant'); });
  };

  /* ---- 顯示用文字 ---- */
  var GRADE = { '優': '優等', '甲': '甲等', '乙': '乙等', '丙': '丙等', '丁': '丁等' };
  Z.gradeLabel = function (f) {
    if (f.src === 'elder') return GRADE[f.grade] || f.grade || '資料待補';
    if (f.src === 'nh') return (f.evalResult || '合格') + '（效期至 ' + Z.rocDate(f.evalTo) + '）';
    return '資料待補';
  };
  Z.rocDate = function (s) { s = String(s || ''); return s.length === 7 ? s.slice(0, 3) + '/' + s.slice(3, 5) + '/' + s.slice(5) : s; };
  Z.vacancy = function (f) {
    if (f.src !== 'elder') return null;
    if (f.note) return -1;
    return Math.max(0, f.total - f.cur);
  };
  Z.vacBadge = function (f) {
    var v = Z.vacancy(f);
    if (v === null) return '<span class="badge b-dash">空床：待機構更新</span>';
    if (v === -1) return '<span class="badge b-danger">停業中</span>';
    if (v > 0) return '<span class="badge b-solid">推估空位 ' + v + ' 床</span>';
    return '<span class="badge b-warn">推估已滿床</span>';
  };
  Z.typeBadge = function (f) {
    var label = f.src === 'elder' ? '老人福利機構・' + (f.kinds || '') + '型' : f.type;
    return '<span class="badge ' + (f.src === 'nh' ? 'b-info' : 'b-brand') + '">' + Z.esc(label) + '</span>';
  };
  Z.bedsLabel = function (f) {
    if (f.src === 'elder') return f.bedsText;
    if (f.src === 'ltc') return '許可 ' + f.permit + '・開放 ' + f.open;
    return '待補';
  };
  Z.addrLabel = function (f) { return f.addr || (f.area ? f.area + '・詳細地址待補' : '地址待補'); };
  Z.source = function (f) {
    return f.src === 'elder' ? '臺南市〈老人長期照護、養護、安養機構一覽表〉115 年 1 月更新'
      : f.src === 'ltc' ? '衛生福利部〈住宿式長照機構清冊〉115 年 9 月底'
      : '衛生福利部〈114 年度一般護理之家評鑑合格名單〉';
  };

  /* ---- 本機儲存（比較清單、預約） ---- */
  function load(key, fallback) { try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; } }
  function save(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 私密模式等情況忽略 */ } }
  Z.MAX_COMPARE = 4;
  Z.compareList = function () { return load('zzs-compare', []).filter(Z.get); };
  Z.inCompare = function (id) { return Z.compareList().indexOf(id) >= 0; };
  Z.toggleCompare = function (id) {
    var list = Z.compareList(), i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else if (list.length >= Z.MAX_COMPARE) { alert('比較清單最多 ' + Z.MAX_COMPARE + ' 間，請先移除一間。'); return false; }
    else list.push(id);
    save('zzs-compare', list); Z.updateCompareCount();
    Z.toast(i >= 0 ? '已從比較清單移除' : '已加入比較清單（' + list.length + '/' + Z.MAX_COMPARE + '）');
    return true;
  };
  Z.setCompare = function (ids) { save('zzs-compare', ids.filter(Z.get).slice(0, Z.MAX_COMPARE)); Z.updateCompareCount(); Z.toast('比較清單已更新'); };
  Z.bookings = function () { return load('zzs-bookings', []); };
  Z.isInquiry = function (b) { return b && b.kind === '詢床'; };
  Z.kindLabel = function (b) { return Z.isInquiry(b) ? '詢問空床' : '預約參觀'; };
  Z.addBooking = function (b) { var l = Z.bookings(); l.unshift(b); save('zzs-bookings', l); Z.toastNext(Z.isInquiry(b) ? '詢問已送出' : '預約已送出'); };
  Z.removeBooking = function (key) {
    var all = Z.bookings(), gone = all.filter(function (b) { return b.key === key; })[0];
    save('zzs-bookings', all.filter(function (b) { return b.key !== key; })); Z.updateCompareCount();
    Z.toast(Z.isInquiry(gone) ? '詢問已取消' : '預約已取消');
  };
  Z.checkIds = function () {
    var ids = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('zzs-check-') === 0 && Z.get(k.slice(10)) && Z.checkSummary(k.slice(10))) ids.push(k.slice(10));
      }
    } catch (e) { /* 忽略 */ }
    return ids;
  };
  Z.counts = function () {
    return { compare: Z.compareList().length, bookings: Z.bookings().length, checks: Z.checkIds().length, recent: Z.recent ? Z.recent().length : 0 };
  };
  Z.updateCompareCount = function () {
    var c = Z.counts();
    document.querySelectorAll('[data-compare-count]').forEach(function (el) { el.textContent = c.compare; });
    document.querySelectorAll('[data-rec-count]').forEach(function (el) {
      var n = c[el.getAttribute('data-rec-count')] || 0;
      el.textContent = n;
      var item = el.closest('[data-rec]'); if (item) item.classList.toggle('is-empty', !n);
    });
  };
  /* 其他分頁改了紀錄，這一頁的數字也跟著更新 */
  window.addEventListener('storage', function (e) { if (!e.key || e.key.indexOf('zzs-') === 0) Z.updateCompareCount(); });

  /* ---- 更新提示（幾秒後自動消失） ---- */
  var toastTimer = null;
  Z.toast = function (msg) {
    if (!document.body) return;
    var el = document.getElementById('zzs-toast');
    if (!el) {
      el = document.createElement('div'); el.id = 'zzs-toast'; el.className = 'toast';
      el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.innerHTML = '<span aria-hidden="true">✓</span> ' + Z.esc(msg);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2800);
  };
  /* 會換頁的動作（例如送出預約），把訊息留到下一頁顯示 */
  Z.toastNext = function (msg) { try { sessionStorage.setItem('zzs-toast', msg); } catch (e) { Z.toast(msg); } };
  function flushToast() { try { var m = sessionStorage.getItem('zzs-toast'); if (m) { sessionStorage.removeItem('zzs-toast'); Z.toast(m); } } catch (e) { /* 忽略 */ } }


  /* ---- 參觀檢核表（存在使用者自己的瀏覽器） ---- */
  Z.CHECK = [
    ['環境與設施', [
      ['smell', '室內沒有明顯異味（尿騷味、霉味）'],
      ['clean', '房間與公共區域整潔、採光通風良好'],
      ['bath', '浴廁有扶手、防滑地板與緊急呼叫鈴'],
      ['path', '走道寬敞無雜物，輪椅可以順利通行']
    ]],
    ['人力與照護', [
      ['staff', '照服員人數足夠（可詢問日班、夜班各照顧幾位）'],
      ['respect', '工作人員對住民說話有耐心、尊重'],
      ['resident', '住民衣著整潔、精神狀況良好'],
      ['restraint', '沒有看到不必要的約束（綁手、約束衣）'],
      ['medical', '有固定護理人員，並有醫師定期巡診']
    ]],
    ['安全', [
      ['fire', '有逃生路線圖、滅火器與灑水設備'],
      ['eval', '機構願意說明最近一次評鑑與消防檢查結果']
    ]],
    ['日常生活', [
      ['activity', '有活動、復健或課程時間表'],
      ['meal', '餐點會依咀嚼、吞嚥能力調整']
    ]],
    ['費用與規定', [
      ['fee', '月費包含哪些項目，有書面價目表'],
      ['extra', '尿布、耗材、管路更換等額外費用說明清楚'],
      ['deposit', '保證金與退費規定清楚'],
      ['visit', '探視時間與規定可以接受']
    ]],
    ['與家屬溝通', [
      ['tour', '願意讓家屬看實際生活區，不只是樣品房'],
      ['report', '有固定方式回報長輩狀況（電話、LINE 群組等）']
    ]]
  ];
  Z.CHECK_OPTS = [['good', '好'], ['ok', '普通'], ['warn', '待注意'], ['na', '沒看到']];
  Z.checkData = function (id) { return load('zzs-check-' + id, null); };
  Z.saveCheck = function (id, d, silent) { save('zzs-check-' + id, d); Z.updateCompareCount(); if (!silent) Z.toast('檢核表已儲存'); };
  Z.clearCheck = function (id) { try { localStorage.removeItem('zzs-check-' + id); } catch (e) { /* 忽略 */ } Z.updateCompareCount(); Z.toastNext('檢核表已清除'); };
  Z.checkSummary = function (id) {
    var d = Z.checkData(id); if (!d || !d.items) return null;
    var s = { good: 0, ok: 0, warn: 0, na: 0, done: 0, total: 0 };
    Z.CHECK.forEach(function (sec) { sec[1].forEach(function (it) { s.total++; var v = d.items[it[0]]; if (v) { s[v]++; s.done++; } }); });
    return s.done ? s : null;
  };
  Z.checkSummaryText = function (id) {
    var s = Z.checkSummary(id); if (!s) return '';
    return '好 ' + s.good + '・普通 ' + s.ok + '・待注意 ' + s.warn + (s.na ? '・沒看到 ' + s.na : '');
  };

  /* ---- 家屬心得（Google 試算表 + Apps Script） ---- */
  Z.REVIEW_FIELDS = [['env', '環境整潔'], ['care', '照護人員'], ['fee', '費用透明'], ['talk', '家屬溝通']];
  Z.reviewsOn = function () { return !!window.REVIEW_API_URL; };
  function api(params) {
    var url = window.REVIEW_API_URL + (window.REVIEW_API_URL.indexOf('?') < 0 ? '?' : '&') + new URLSearchParams(params).toString();
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || '讀取失敗'); return j; });
  }
  Z.fetchReviews = function (id) { return api({ id: id }).then(function (j) { return j.reviews || []; }); };
  var summaryP = null;
  Z.fetchReviewSummary = function () {
    if (!Z.reviewsOn()) return Promise.resolve({});
    if (!summaryP) summaryP = api({ summary: 1 }).then(function (j) { return j.summary || {}; }).catch(function (e) { console.warn('[找住速] 讀取心得統計失敗', e); return {}; });
    return summaryP;
  };
  Z.postReview = function (data) {
    // text/plain 是「簡單請求」，Apps Script 不需要處理 CORS 預檢
    return fetch(window.REVIEW_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || '送出失敗'); return j; });
  };
  Z.avgScore = function (reviews) {
    if (!reviews.length) return null;
    var sum = 0, n = 0;
    reviews.forEach(function (r) { Z.REVIEW_FIELDS.forEach(function (f) { var v = Number(r[f[0]]); if (v) { sum += v; n++; } }); });
    return n ? Math.round(sum / n * 10) / 10 : null;
  };
  Z.stars = function (v) {
    var n = Math.round(Number(v) || 0);
    return '<span class="stars" aria-label="' + (Number(v) || 0) + ' 分（滿分 5 分）">' + '★★★★★'.slice(0, n) + '<span class="off">' + '★★★★★'.slice(n) + '</span></span>';
  };
  Z.hasBooked = function (id) { return Z.bookings().some(function (b) { return b.id === id; }); };

  /* ---- 最近瀏覽 ---- */
  Z.MAX_RECENT = 30;
  Z.recent = function () { return load('zzs-recent', []).filter(function (r) { return Z.get(r.id); }); };
  Z.addRecent = function (id) {
    var l = load('zzs-recent', []).filter(function (r) { return r.id !== id; });
    l.unshift({ id: id, t: new Date().toISOString() });
    save('zzs-recent', l.slice(0, Z.MAX_RECENT));
  };
  Z.clearRecent = function () { save('zzs-recent', []); Z.updateCompareCount(); Z.toast('瀏覽紀錄已清除'); };

  /* ---- 紀錄備份與轉移（用連結帶到另一台裝置） ---- */
  var KEYS = ['zzs-compare', 'zzs-bookings', 'zzs-recent', 'zzs-survey'];
  Z.exportRecords = function () {
    var out = { v: 1 };
    KEYS.forEach(function (k) { var v = load(k, null); if (v != null) out[k] = v; });
    var checks = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('zzs-check-') === 0) checks[k.slice(10)] = load(k, null);
    }
    out.checks = checks;
    return out;
  };
  Z.countRecords = function (d) {
    return {
      compare: (d['zzs-compare'] || []).length, bookings: (d['zzs-bookings'] || []).length,
      recent: (d['zzs-recent'] || []).length, checks: Object.keys(d.checks || {}).length
    };
  };
  Z.importRecords = function (d) {
    // 合併，不覆蓋這台裝置原有的紀錄
    var cmp = load('zzs-compare', []);
    (d['zzs-compare'] || []).forEach(function (id) { if (cmp.indexOf(id) < 0 && cmp.length < Z.MAX_COMPARE) cmp.push(id); });
    save('zzs-compare', cmp);
    var bk = load('zzs-bookings', []), keys = bk.map(function (b) { return b.key; });
    (d['zzs-bookings'] || []).forEach(function (b) { if (keys.indexOf(b.key) < 0) bk.push(b); });
    bk.sort(function (a, b) { return String(b.created || '').localeCompare(String(a.created || '')); });
    save('zzs-bookings', bk);
    var rc = load('zzs-recent', []).concat(d['zzs-recent'] || []), seen = {};
    rc.sort(function (a, b) { return String(b.t).localeCompare(String(a.t)); });
    save('zzs-recent', rc.filter(function (r) { if (seen[r.id]) return false; seen[r.id] = 1; return true; }).slice(0, Z.MAX_RECENT));
    if (!load('zzs-survey', null) && d['zzs-survey']) save('zzs-survey', d['zzs-survey']);
    Object.keys(d.checks || {}).forEach(function (id) {
      var mine = Z.checkData(id), theirs = d.checks[id];
      if (!theirs) return;
      if (!mine || String(theirs.updated || '') > String(mine.updated || '')) Z.saveCheck(id, theirs, true);
    });
    Z.updateCompareCount();
    Z.toast('紀錄已匯入');
  };
  function b64url(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64url(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; var s = atob(str), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
  function pipe(bytes, stream) { return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (ab) { return new Uint8Array(ab); }); }
  Z.encodeRecords = function (d) {
    var bytes = new TextEncoder().encode(JSON.stringify(d));
    if (window.CompressionStream) return pipe(bytes, new CompressionStream('deflate-raw')).then(function (b) { return 'z' + b64url(b); });
    return Promise.resolve('p' + b64url(bytes));
  };
  Z.decodeRecords = function (code) {
    var kind = code.charAt(0), bytes = unb64url(code.slice(1));
    var p = kind === 'z' ? pipe(bytes, new DecompressionStream('deflate-raw')) : Promise.resolve(bytes);
    return p.then(function (b) { var d = JSON.parse(new TextDecoder().decode(b)); if (!d || d.v !== 1) throw new Error('格式不符'); return d; });
  };

  /* ---- 頁首頁尾 ---- */
  var LOGO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18V8"/><path d="M3 14h18v4"/><path d="M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/></svg>';
  var REC_TABS = [['bookings', '預約與詢問'], ['checks', '參觀檢核表'], ['recent', '最近瀏覽'], ['compare', '比較清單']];
  Z.REC_TABS = REC_TABS;
  function header(active) {
    var links = [['survey.html', '找機構', 'find'], ['compare.html', '比較清單', 'compare'], ['tracker.html', '我的紀錄', 'tracker']];
    return '<a class="sr-only" href="#main">跳到主要內容</a><div class="wrap">' +
      '<a class="logo" href="index.html"><span class="logo-mark">' + LOGO + '</span><span class="logo-text">找住速<span class="logo-en">Care Go</span></span></a>' +
      '<nav class="nav" aria-label="主選單">' + links.map(function (l) {
        var a = '<a href="' + l[0] + '"' + (l[2] === active ? ' aria-current="page"' : '') + '>' + l[1] + (l[2] === 'compare' ? '（<span data-compare-count>0</span>）' : '') + '</a>';
        if (l[2] !== 'tracker') return a;
        return '<div class="nav-menu">' + a.replace('>我的紀錄<', ' aria-haspopup="true">我的紀錄<span class="caret" aria-hidden="true"></span><') +
          '<div class="nav-drop"><div class="nav-drop-in">' + REC_TABS.map(function (t) {
            return '<a href="tracker.html?tab=' + t[0] + '" data-rec="' + t[0] + '"><span>' + t[1] + '</span><span class="cnt" data-rec-count="' + t[0] + '">0</span></a>';
          }).join('') + '</div></div></div>';
      }).join('') + '</nav>' +
      '<a class="btn" href="facility-login.html">機構登入</a></div>';
  }
  function footer() {
    return '<div class="wrap"><span>資料來源：臺南市社會局、衛生福利部公開名冊。空床為推估值，實際請洽機構。</span><span>找住速 展示版本</span></div>';
  }
  document.addEventListener('DOMContentLoaded', function () {
    var h = document.querySelector('header.site-header'); if (h) h.innerHTML = header(h.getAttribute('data-active'));
    var f = document.querySelector('footer.site-footer'); if (f) f.innerHTML = footer();
    Z.updateCompareCount();
  });

  /* ---- 機構卡片 ---- */
  Z.card = function (f) {
    var on = Z.inCompare(f.id);
    return '<article class="fac">' +
      '<div class="row">' + Z.typeBadge(f) + Z.vacBadge(f) + '</div>' +
      '<h3><a href="detail.html?id=' + f.id + '">' + Z.esc(f.name) + '</a></h3>' +
      '<span class="muted" style="font-size:14px">' + Z.esc(Z.addrLabel(f)) + (f.phone ? '・' + Z.esc(f.phone) : '') + '</span>' +
      '<div class="meta"><span>床位 <b>' + Z.esc(Z.bedsLabel(f)) + '</b></span><span>評鑑 <b>' + Z.esc(Z.gradeLabel(f)) + '</b></span>' +
      (Z.reviewSummary && Z.reviewSummary[f.id] ? '<span>家屬評分 ' + Z.stars(Z.reviewSummary[f.id].avg) + ' <b>' + Z.reviewSummary[f.id].avg + '</b>（' + Z.reviewSummary[f.id].n + ' 則評價）</span>' : '') + '</div>' +
      '<div class="actions">' +
      '<button type="button" class="btn' + (on ? ' on' : '') + '" data-cmp="' + f.id + '" aria-pressed="' + on + '">' + (on ? '✓ 已加入比較' : '＋ 加入比較') + '</button>' +
      '<a class="btn btn-primary" href="detail.html?id=' + f.id + '">查看詳情</a>' +
      '<a class="btn" href="booking.html?id=' + f.id + '">預約參觀</a>' +
      '</div></article>';
  };
  Z.bindCompareButtons = function (root, after) {
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-cmp]'); if (!b) return;
      if (Z.toggleCompare(b.getAttribute('data-cmp'))) {
        var on = Z.inCompare(b.getAttribute('data-cmp'));
        b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.textContent = on ? '✓ 已加入比較' : '＋ 加入比較';
        if (after) after();
      }
    });
  };
})();

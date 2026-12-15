/* 找住速：共用程式（頁首頁尾、資料查詢、比較清單、預約紀錄） */
(function () {
  'use strict';
  var Z = window.ZZS = {};
  var DATA = window.FACILITIES || [];
  Z.dataSource = 'builtin';

  /* ---- 讀取 Google 試算表（有設定網址時） ---- */
  function parseCSV(text) {
    var rows = [], row = [], cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (x) { return x.trim() !== ''; }); });
  }
  var SRC = { '老人福利機構': 'elder', '住宿式長照機構': 'ltc', '一般護理之家': 'nh' };
  function num(v) { var n = parseInt(String(v || '').replace(/[^\d-]/g, ''), 10); return isNaN(n) ? 0 : n; }
  function fromSheet(text) {
    var rows = parseCSV(text), head = rows.shift().map(function (h) { return h.trim(); });
    // 欄位名稱可以有別名（例如團隊把「評鑑等第」改成「評鑑等級」也讀得到）
    var ALIAS = { '目前收容人數': ['上月底收容人數'], '評鑑等第': ['評鑑等級'], '備註': ['停業註記'], '評鑑效期': ['評鑑效期至'] };
    var col = function (r, name) {
      var names = [name].concat(ALIAS[name] || []);
      for (var k = 0; k < names.length; k++) { var i = head.indexOf(names[k]); if (i >= 0) return String(r[i] == null ? '' : r[i]).trim(); }
      return '';
    };
    return rows.map(function (r) {
      var type = col(r, '機構類型'), src = SRC[type];
      if (!src || !col(r, '機構名稱') || col(r, '是否顯示') === '否') return null;
      var f = { id: col(r, '編號'), name: col(r, '機構名稱'), type: type, src: src, area: col(r, '行政區'), addr: col(r, '地址'), phone: col(r, '電話'), note: col(r, '備註'), addrSrc: col(r, '地址來源'), bedsText: col(r, '床位說明'), grade: col(r, '評鑑等第'), mapUrl: col(r, 'Google地圖連結') };
      if (src === 'elder') { f.kinds = col(r, '床型'); f.total = num(col(r, '總床數')); f.tube = num(col(r, '管路床數')); f.cur = num(col(r, '目前收容人數')); }
      else if (src === 'ltc') { f.permit = num(col(r, '許可床數')); f.open = num(col(r, '開放床數')); }
      else { f.evalResult = col(r, '護理之家評鑑結果') || '合格'; f.evalTo = col(r, '評鑑效期'); f.code = col(r, '機構代碼'); }
      if (!f.id) f.id = 'R' + Math.abs(f.name.split('').reduce(function (h, ch) { return (h * 31 + ch.charCodeAt(0)) | 0; }, 7));
      return f;
    }).filter(Boolean);
  }
  var readyQueue = [], isReady = false;
  Z.ready = function (fn) { if (isReady) fn(); else readyQueue.push(fn); };
  function markReady() {
    isReady = true;
    var run = function () { readyQueue.splice(0).forEach(function (fn) { fn(); }); Z.updateCompareCount(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  }
  var url = (window.ZZS_CONFIG || {}).SHEET_CSV_URL;
  if (url) {
    fetch(url, { cache: 'no-store' })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (text) { var list = fromSheet(text); if (!list.length) throw new Error('試算表沒有可用的資料'); DATA = list; Z.dataSource = 'sheet'; })
      .catch(function (err) { console.warn('找住速：讀取試算表失敗，改用內建資料。', err); })
      .then(markReady);
  } else {
    markReady();
  }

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
    if (f.grade) return f.grade;
    if (f.src === 'nh') return (f.evalResult || '合格') + '（效期至 ' + Z.rocDate(f.evalTo) + '）';
    return '資料待補';
  };
  /* Google 地圖：試算表有「Google地圖連結」就直接開該機構頁面，否則用名稱＋地址搜尋 */
  Z.mapLink = function (f) {
    if (/^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.)/.test(f.mapUrl || '')) return f.mapUrl;
    if (!f.addr && !f.name) return '';
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((f.name || '') + ' ' + (f.addr || ''));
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
    if (f.bedsText) return f.bedsText.replace(/（[^）]*）/g, '').trim();
    if (f.src === 'ltc') return '許可 ' + f.permit + '・開放 ' + f.open;
    return '待補';
  };
  Z.addrLabel = function (f) { return f.addr || (f.area ? f.area + '・詳細地址待補' : '地址待補'); };
  Z.source = function (f) {
    return f.src === 'elder' ? '臺南市〈老人長期照護、養護、安養機構一覽表〉115 年 1 月更新'
      : f.src === 'ltc' ? '衛生福利部〈住宿式長照機構清冊〉115 年 9 月底'
      : '衛生福利部〈114 年度一般護理之家評鑑合格名單〉' + (f.addrSrc ? '；地址與電話：' + f.addrSrc + '，2026/12 查詢，建議以機構公告為準' : '');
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
    save('zzs-compare', list); Z.updateCompareCount(); return true;
  };
  Z.setCompare = function (ids) { save('zzs-compare', ids.filter(Z.get).slice(0, Z.MAX_COMPARE)); Z.updateCompareCount(); };
  Z.bookings = function () { return load('zzs-bookings', []); };
  Z.addBooking = function (b) { var l = Z.bookings(); l.unshift(b); save('zzs-bookings', l); };
  Z.removeBooking = function (key) { save('zzs-bookings', Z.bookings().filter(function (b) { return b.key !== key; })); };
  Z.updateCompareCount = function () {
    var n = Z.compareList().length;
    document.querySelectorAll('[data-compare-count]').forEach(function (el) { el.textContent = n; });
  };

  /* ---- 頁首頁尾 ---- */
  var LOGO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18V8"/><path d="M3 14h18v4"/><path d="M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/></svg>';
  function header(active) {
    var links = [['survey.html', '找機構', 'find'], ['compare.html', '比較清單', 'compare'], ['tracker.html', '我的預約', 'tracker']];
    return '<a class="sr-only" href="#main">跳到主要內容</a><div class="wrap">' +
      '<a class="logo" href="index.html"><span class="logo-mark">' + LOGO + '</span>找住速</a>' +
      '<nav class="nav" aria-label="主選單">' + links.map(function (l) {
        return '<a href="' + l[0] + '"' + (l[2] === active ? ' aria-current="page"' : '') + '>' + l[1] + (l[2] === 'compare' ? '（<span data-compare-count>0</span>）' : '') + '</a>';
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
      '<div class="meta"><span>床位 <b>' + Z.esc(Z.bedsLabel(f)) + '</b></span><span>評鑑 <b>' + Z.esc(Z.gradeLabel(f)) + '</b></span></div>' +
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

  /* ---- 機構名稱搜尋 ---- */
  // 台/臺、全半形括號、空白都不影響比對；多個關鍵字用空白分開，需全部符合
  Z.norm = function (s) {
    return String(s || '').toLowerCase().replace(/台/g, '臺').replace(/[\s()（）・、,，.\-－/／]/g, '');
  };
  Z.matches = function (f, q) {
    var hay = Z.norm(f.name + (f.addr || '') + (f.area || '') + f.id);
    return String(q || '').split(/\s+/).every(function (t) { return !t || hay.indexOf(Z.norm(t)) >= 0; });
  };
  // 輸入框下方的機構建議清單：點選直接進機構頁；按 Enter 交給 onEnter
  Z.nameSearch = function (input, onEnter) {
    var wrap = document.createElement('div');
    wrap.className = 'ac';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    var box = document.createElement('ul');
    box.className = 'ac-list'; box.id = input.id + '-list'; box.setAttribute('role', 'listbox'); box.hidden = true;
    wrap.appendChild(box);
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', box.id); input.setAttribute('aria-expanded', 'false'); input.setAttribute('autocomplete', 'off');
    var items = [], cur = -1;
    function close() { box.hidden = true; cur = -1; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
    function hl() {
      [].forEach.call(box.children, function (li, i) { li.setAttribute('aria-selected', i === cur ? 'true' : 'false'); });
      if (cur >= 0) { input.setAttribute('aria-activedescendant', box.children[cur].id); box.children[cur].scrollIntoView({ block: 'nearest' }); }
    }
    function show() {
      var q = input.value.trim();
      if (!q) { close(); return; }
      var all = Z.all().filter(function (f) { return Z.matches(f, q); });
      var nq = Z.norm(q);
      all.sort(function (a, b) { return (Z.norm(a.name).indexOf(nq) < 0) - (Z.norm(b.name).indexOf(nq) < 0); });
      items = all.slice(0, 8); cur = -1;
      box.innerHTML = items.length ? items.map(function (f, i) {
        return '<li role="option" id="' + box.id + '-' + i + '" data-id="' + f.id + '" aria-selected="false"><b>' + Z.esc(f.name) + '</b><span>' + Z.esc(f.type + '・' + (f.area || '地址待補')) + '</span></li>';
      }).join('') + (all.length > items.length ? '<li class="ac-more" aria-disabled="true">還有 ' + (all.length - items.length) + ' 間，按 Enter 看全部</li>' : '')
        : '<li class="ac-more" aria-disabled="true">找不到「' + Z.esc(q) + '」，試試較短的關鍵字</li>';
      box.hidden = false; input.setAttribute('aria-expanded', 'true');
    }
    function go(f) { location.href = 'detail.html?id=' + encodeURIComponent(f.id); }
    input.addEventListener('input', show);
    input.addEventListener('focus', show);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' && !box.hidden) { e.preventDefault(); cur = Math.min(cur + 1, items.length - 1); hl(); }
      else if (e.key === 'ArrowUp' && !box.hidden) { e.preventDefault(); cur = Math.max(cur - 1, -1); hl(); }
      else if (e.key === 'Escape') close();
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (cur >= 0 && items[cur]) go(items[cur]);
        else { close(); if (onEnter) onEnter(input.value.trim()); }
      }
    });
    box.addEventListener('mousedown', function (e) {
      var li = e.target.closest('[data-id]'); if (!li) return;
      e.preventDefault(); go(Z.get(li.getAttribute('data-id')));
    });
    document.addEventListener('click', function (e) { if (!wrap.contains(e.target)) close(); });
  };
})();

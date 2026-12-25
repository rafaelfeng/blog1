// Bank soal: filters with live counts, search, list / grid / problem-set views over
// bank/daftar.json (daftar.js). The page comes with the first rows already drawn; other
// statements are loaded from bank/<id>/soal.html when their row is shown. The state lives in the address (?q=&jj=&b=&t=&s=&k=&y=&j=&bh=&p=&o=&v=), so a
// filtered list can be shared and the back button works.
(function () {
  'use strict';
  var root = document.querySelector('[data-bank]');
  if (!root) return;
  var PAGE = 20;
  var Daftar = window.PBDaftar;
  var names = JSON.parse(document.querySelector('[data-bank-names]').textContent);
  var list = root.querySelector('[data-bank-list]');
  var countEl = root.querySelector('[data-bank-count]');
  var more = root.querySelector('[data-bank-more]');
  var activeEl = root.querySelector('[data-bank-active]');
  var topicsEl = root.querySelector('[data-bank-topics]');
  var search = root.querySelector('[data-f="q"]');
  var sortSel = root.querySelector('[data-f="o"]');
  var KEYS = ['q', 'jj', 'b', 't', 's', 'k', 'y', 'j', 'bh', 'p', 'o', 'v'];
  var FACETS = ['jj', 'b', 's', 'k', 'y', 'j', 'bh'];
  var state = {};
  var data = [], current = [], shown = 0, sets = [];
  var solved = {};
  try { solved = JSON.parse(localStorage.getItem('pb.solved') || '{}'); } catch (e) {}
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function el(tag, cls, html) { var x = document.createElement(tag); if (cls) x.className = cls; if (html !== undefined) x.innerHTML = html; return x; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, ''); }
  function stars(n) { return Daftar.stars(n, names.s[n]); }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function label(k, v) {
    if (k === 'b') return names.b[v] || v;
    if (k === 't') return names.t[v] || v;
    if (k === 'j') return names.j[v] || v;
    if (k === 'bh') return names.bh[v] || v;
    if (k === 's') return '★★★'.slice(0, v) + ' ' + (names.s[v] || '');
    if (k === 'p') { var st = sets.filter(function (x) { return x.key === v; })[0]; return st ? st.name : v; }
    return v;
  }

  // ---------------------------------------------------------------- filtering
  function hay(d) {
    return d._hay || (d._hay = fold([d.l, d.k, d.jj, d.y, d.n, d.r, d.x, d.t.map(function (t) { return names.t[t] || t; }).join(' ')].join(' ')));
  }
  function passes(d, skip) {
    if (skip !== 'jj' && state.jj && d.jj !== state.jj) return false;
    if (skip !== 'b' && state.b && d.b !== state.b) return false;
    if (skip !== 't' && state.t && d.t.indexOf(state.t) < 0) return false;
    if (skip !== 's' && state.s && String(d.s) !== state.s) return false;
    if (skip !== 'k' && state.k && d.k !== state.k) return false;
    if (skip !== 'y' && state.y && String(d.y) !== state.y) return false;
    if (skip !== 'j' && state.j && d.j !== state.j) return false;
    if (skip !== 'bh' && state.bh && d.bh !== state.bh) return false;
    if (skip !== 'p' && state.p && d.p !== state.p) return false;
    if (state.q) {
      var q = fold(state.q).split(/\s+/).filter(Boolean), h = hay(d);
      for (var i = 0; i < q.length; i++) if (h.indexOf(q[i]) < 0) return false;
    }
    return true;
  }
  function sortList(arr) {
    var o = state.o || (state.p ? 'nomor' : '');
    if (!o) return arr; // the file is already in this order
    arr.sort(function (a, b) {
      if (o === 'mudah') return a.g - b.g || (b.y || 0) - (a.y || 0);
      if (o === 'sulit') return b.g - a.g || (b.y || 0) - (a.y || 0);
      if (o === 'nomor') return String(a.k).localeCompare(String(b.k)) || (b.y || 0) - (a.y || 0) || String(a.r).localeCompare(String(b.r)) || a.o - b.o;
      return 0;
    });
    return arr;
  }

  // ---------------------------------------------------------------- sidebar facets with counts
  function facetCounts(key) {
    var c = {};
    data.forEach(function (d) {
      if (!passes(d, key)) return;
      var v = d[key];
      if (v === '' || v == null) return;
      v = String(v);
      c[v] = (c[v] || 0) + 1;
    });
    return c;
  }
  function drawFacets() {
    FACETS.forEach(function (key) {
      var box = root.querySelector('[data-facet="' + key + '"] .bk-opts');
      if (!box) return;
      var c = facetCounts(key);
      var keys = Object.keys(c);
      if (key === 'b') keys.sort(function (a, b) { return Object.keys(names.b).indexOf(a) - Object.keys(names.b).indexOf(b); });
      else if (key === 'y') keys.sort(function (a, b) { return b.localeCompare(a); });
      else if (key === 's') keys.sort();
      else if (key === 'jj') keys.sort(function (a, b) { return ['SD', 'SMP', 'SMA'].indexOf(a) - ['SD', 'SMP', 'SMA'].indexOf(b); });
      else keys.sort(function (a, b) { return c[b] - c[a] || a.localeCompare(b); });
      if (state[key] && keys.indexOf(state[key]) < 0) keys.unshift(state[key]);
      var total = data.filter(function (d) { return passes(d, key); }).length;
      var chips = key === 'y';
      var html = chips ? '' : '<button type="button" class="bk-opt' + (!state[key] ? ' on' : '') + '" data-set="' + key + '" data-val=""><span>Semua</span><span class="n">' + total + '</span></button>';
      var limit = key === 'k' && !root.querySelector('[data-facet="k"]').classList.contains('open') ? 6 : 99;
      keys.forEach(function (v, i) {
        var hiddenCls = i >= limit && state[key] !== v ? ' extra' : '';
        html += '<button type="button" class="' + (chips ? 'bk-chip-opt' : 'bk-opt') + (state[key] === v ? ' on' : '') + hiddenCls + '" data-set="' + key + '" data-val="' + esc(v) + '">' +
          '<span>' + esc(label(key, v)) + '</span><span class="n">' + (c[v] || 0) + '</span></button>';
      });
      if (keys.length > limit) html += '<button type="button" class="bk-more-opts linklike" data-more-opts="' + key + '">Lainnya (' + (keys.length - limit) + ')</button>';
      box.innerHTML = html;
    });
  }

  // topics of the chosen field (or the most used ones) as a row of chips
  function drawTopics() {
    var c = facetCounts('t-dummy');
    c = {};
    data.forEach(function (d) { if (passes(d, 't')) d.t.forEach(function (t) { c[t] = (c[t] || 0) + 1; }); });
    var keys = Object.keys(c).filter(function (t) { return !state.b || names.tb[t] === state.b; }).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 14);
    if (state.t && keys.indexOf(state.t) < 0) keys.unshift(state.t);
    topicsEl.innerHTML = keys.length ? '<span class="mono-label">Topik</span>' + keys.map(function (t) {
      return '<button type="button" class="bk-topic' + (state.t === t ? ' on' : '') + '" data-set="t" data-val="' + esc(state.t === t ? '' : t) + '">' + esc(names.t[t] || t) + ' <span class="n">' + (c[t] || 0) + '</span></button>';
    }).join('') : '';
  }

  function drawActive() {
    var chips = ['p', 'q', 'jj', 'b', 't', 's', 'k', 'y', 'j', 'bh'].filter(function (k) { return state[k]; }).map(function (k) {
      return '<button type="button" class="bk-active-chip" data-set="' + k + '" data-val="" title="Hapus filter"><span class="mono-label">' + ({ p: 'Paket', q: 'Cari', jj: 'Jenjang', b: 'Bidang', t: 'Topik', s: 'Tingkat', k: 'Kompetisi', y: 'Tahun', j: 'Jenis', bh: 'Bahasa' }[k]) + '</span> ' + esc(label(k, state[k])) + ' <span aria-hidden="true">×</span></button>';
    });
    activeEl.innerHTML = chips.length ? chips.join('') + '<button type="button" class="linklike" data-reset>Hapus semua</button>' : '';
  }

  // ---------------------------------------------------------------- views
  // one row (daftar.js); its statement is a small file of its own
  function card(d, i) {
    var li = el('li', 'ps-row reveal' + (solved['bank-' + d.id] ? ' is-solved' : ''), Daftar.baris(d, i, names));
    var stmt = li.querySelector('.bk-stmt');
    fetch(d.id + '/soal.html').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (html) {
      stmt.innerHTML = html;
      stmt.classList.add('loaded');
      if (window.PBTikz && window.PBTikz.render) window.PBTikz.render(stmt);
    }).catch(function () { stmt.textContent = 'Teks soal belum bisa dimuat. Buka halaman soalnya.'; });
    return li;
  }
  var awal = true, teksSiap = false, teksJalan = false;
  // the text of the problems, only when somebody searches
  function muatTeks() {
    if (teksJalan || !data.length) return;
    teksJalan = true;
    Daftar.teks('').then(function (x) { data.forEach(function (d, i) { d.x = x[i]; d._hay = null; }); }).catch(function (e) { if (window.console) console.error(e); }).then(function () { teksSiap = true; if (state.q) apply(false); });
  }
  function page(n) {
    var slice = current.slice(shown, shown + (n === 0 ? 0 : PAGE));
    slice.forEach(function (d, k) { list.appendChild(card(d, shown + k)); });
    shown += slice.length;
    more.hidden = shown >= current.length;
    countEl.textContent = (current.length ? 'Menampilkan 1–' + shown + ' dari ' + current.length + ' soal' : teksSiap ? 'Tidak ada soal' : '') + (state.q && !teksSiap ? ' Masih mencari di dalam teks soal…' : '');
    observe();
  }
  function drawSets() {
    var by = {};
    current.forEach(function (d) { (by[d.p] = by[d.p] || []).push(d); });
    var arr = sets.filter(function (s) { return by[s.key]; });
    list.innerHTML = '';
    arr.forEach(function (s, i) {
      var ds = by[s.key];
      var st = [0, 0, 0, 0];
      ds.forEach(function (d) { st[d.s]++; });
      var fields = {};
      ds.forEach(function (d) { if (d.b) fields[d.b] = (fields[d.b] || 0) + 1; });
      var bars = Object.keys(fields).sort(function (a, b) { return fields[b] - fields[a]; }).map(function (b) {
        return '<span class="bk-bar" style="flex:' + fields[b] + '" title="' + esc(names.b[b] || b) + ': ' + fields[b] + '"></span>';
      }).join('');
      var li = el('li', 'bk-card bk-set reveal');
      li.innerHTML = '<a class="bk-num" href="paket/' + encodeURIComponent(s.key) + '/index.html" tabindex="-1" aria-hidden="true">' + pad(i + 1) + '</a>' +
        '<div class="bk-body"><div class="bk-meta"><a class="bk-label" href="paket/' + encodeURIComponent(s.key) + '/index.html">' + esc(s.name) + '</a>' +
        (s.n ? '<span class="mono-dim">' + esc(s.n) + '</span>' : '') + '</div>' +
        '<p class="bk-set-sub"><span class="mono-label">' + ds.length + ' soal</span>' + (ds.length !== s.total ? ' <span class="mono-dim">dari ' + s.total + '</span>' : '') +
        ' · ' + [1, 2, 3].filter(function (n) { return st[n]; }).map(function (n) { return stars(n) + ' ' + st[n]; }).join(' &nbsp; ') + '</p>' +
        '<div class="bk-bars" aria-hidden="true">' + bars + '</div>' +
        '<div class="bk-foot">' + Object.keys(fields).map(function (b) { return '<span class="bk-chip static">' + esc(names.b[b] || b) + ' ' + fields[b] + '</span>'; }).join('') +
        '<a class="bk-open" href="paket/' + encodeURIComponent(s.key) + '/index.html">Buka paket <span aria-hidden="true">→</span></a></div></div>';
      list.appendChild(li);
    });
    more.hidden = true;
    countEl.textContent = arr.length + ' paket · ' + current.length + ' soal';
    if (!arr.length) list.appendChild(el('li', 'bk-empty', 'Tidak ada paket yang cocok.'));
    observe();
  }

  function apply(push) {
    if (state.q) muatTeks();
    current = sortList(data.filter(function (d) { return passes(d); }));
    var view = state.v || 'list';
    root.setAttribute('data-mode', view);
    root.querySelectorAll('[data-view]').forEach(function (b) { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(b.getAttribute('data-view') === view)); });
    drawFacets();
    drawTopics();
    drawActive();
    if (awal && view === 'list' && current.length === data.length && !state.o) { // the rows that came with the page
      awal = false;
      shown = list.querySelectorAll('.ps-row').length;
      list.querySelectorAll('[data-id]').forEach(function (li) { if (solved['bank-' + li.getAttribute('data-id')]) li.classList.add('is-solved'); });
      page(0);
      save(push);
      return;
    }
    awal = false;
    list.innerHTML = '';
    root.classList.remove('bk-tunggu');
    shown = 0;
    if (view === 'paket') drawSets();
    else {
      if (!current.length && (teksSiap || !state.q)) list.appendChild(el('li', 'bk-empty', 'Belum ada soal yang cocok. Coba lepas salah satu saringannya.'));
      page();
    }
    acakBtn.disabled = !current.length;
    save(push);
  }

  // ---------------------------------------------------------------- reveal on scroll
  var io = !reduce && 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -40px 0px' }) : null;
  function observe() {
    var cards = list.querySelectorAll('.reveal:not(.in)');
    cards.forEach(function (c, k) {
      if (!io) { c.classList.add('in'); return; }
      c.style.transitionDelay = Math.min(k, 8) * 35 + 'ms';
      io.observe(c);
    });
  }

  // ---------------------------------------------------------------- address bar
  // Without a level in the address the list starts with the reader's own (fokus-awal.js). Links to
  // one competition, year or paper and searches show everything they name. "jj=semua" = all levels.
  function fokus(p) {
    var f = window.PBFokus && window.PBFokus.get().j;
    return f && !['jj', 'k', 'y', 'p', 'q'].some(function (k) { return p.get(k); }) ? f : '';
  }
  function save(push) {
    var p = new URLSearchParams();
    KEYS.forEach(function (k) { if (state[k]) p.set(k, state[k]); });
    if (!state.jj && fokus(p)) p.set('jj', 'semua');
    var s = p.toString();
    var url = location.pathname + (s ? '?' + s : '');
    if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
  }
  function load() {
    var p = new URLSearchParams(location.search);
    state = {};
    KEYS.forEach(function (k) { var v = p.get(k); if (v) state[k] = v; });
    if (state.jj === 'semua') state.jj = ''; else if (fokus(p)) state.jj = fokus(p);
    search.value = state.q || '';
    sortSel.value = state.o || '';
  }

  // ---------------------------------------------------------------- events
  root.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-set], [data-view], [data-reset], [data-more-opts], [data-bank-filter-toggle]');
    if (!t || !root.contains(t)) return;
    if (t.hasAttribute('data-bank-filter-toggle')) {
      var open = root.classList.toggle('side-open');
      t.setAttribute('aria-expanded', String(open));
      return;
    }
    if (t.hasAttribute('data-more-opts')) {
      root.querySelector('[data-facet="' + t.getAttribute('data-more-opts') + '"]').classList.add('open');
      drawFacets();
      return;
    }
    if (t.hasAttribute('data-reset')) { state = { v: state.v }; search.value = ''; sortSel.value = ''; apply(true); return; }
    if (t.tagName === 'BUTTON' && t.hasAttribute('data-view')) { state.v = t.getAttribute('data-view') === 'list' ? '' : t.getAttribute('data-view'); apply(true); return; }
    var k = t.getAttribute('data-set'), v = t.getAttribute('data-val');
    if (k === 't' && v && names.tb[v] && state.b && names.tb[v] !== state.b) state.b = '';
    if (k === 'b' && v !== state.b) state.t = '';
    state[k] = state[k] === v ? '' : v;
    if (k === 'q') search.value = '';
    apply(true);
  });
  // a random problem from the current filters, one that is not marked done if there is any left
  function acak() {
    var baru = current.filter(function (d) { return !solved['bank-' + d.id]; }), dari = baru.length ? baru : current;
    return dari.length ? dari[Math.floor(Math.random() * dari.length)].id + '/index.html' : '';
  }
  var acakBtn = root.querySelector('[data-bank-acak]');
  var mauAcak = new URLSearchParams(location.search).get('acak');
  // pressed before the list has arrived: go as soon as it is there
  acakBtn.addEventListener('click', function () { var u = acak(); if (u) location.href = u; else if (!data.length) { mauAcak = true; acakBtn.textContent = 'Memilih soal…'; } });
  var timer;
  search.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { state.q = search.value.trim(); apply(false); }, 180); });
  sortSel.addEventListener('change', function () { state.o = sortSel.value; apply(true); });
  search.addEventListener('focus', muatTeks);
  more.addEventListener('click', function () { page(); });
  document.addEventListener('pb-fokus', function () { if (!data.length) return; state.jj = window.PBFokus.get().j; apply(true); });
  window.addEventListener('popstate', function () { load(); apply(false); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === '/' && document.activeElement !== search && !/input|textarea|select/i.test((document.activeElement || {}).tagName || '')) { ev.preventDefault(); search.focus(); }
  });

  function siap(d) {
    data = d;
    // problem sets: competition + year + round, with their size
    var by = {};
    data.forEach(function (x) {
      var s = by[x.p] || (by[x.p] = { key: x.p, k: x.k, y: x.y, r: x.r, jj: x.jj, n: x.n, total: 0 });
      s.total++;
    });
    sets = Object.keys(by).map(function (k) { var s = by[k]; s.name = [s.k, s.y, s.jj !== 'SMA' && s.key.split('-').indexOf(String(s.jj).toLowerCase()) >= 0 ? s.jj : '', s.r].filter(Boolean).join(' ') || 'Lainnya'; return s; });
    sets.sort(function (a, b) { return (b.y || 0) - (a.y || 0) || String(a.k).localeCompare(String(b.k)) || String(a.r).localeCompare(String(b.r)); });
    // old links (?g1=&g2=, ?n=) still open the list
    load();
    apply(false);
    // bank/index.html?acak=1 (front page) goes straight to a problem
    var u = mauAcak && acak();
    if (u) location.replace(u);
  }
  function muat() {
    if (location.search) countEl.textContent = 'Memuat daftar soal…';
    var lambat = setTimeout(function () { countEl.textContent = 'Masih memuat daftar soal. Koneksimu sedang lambat.'; }, 6000);
    Daftar.muat('').then(function (d) { clearTimeout(lambat); siap(d); }).catch(function (e) {
      if (window.console) console.error(e);
      clearTimeout(lambat);
      acakBtn.textContent = 'Soal acak';
      countEl.textContent = 'Daftar soal gagal dimuat.';
      list.innerHTML = '';
      awal = false;
      root.classList.remove('bk-tunggu');
      var li = el('li', 'bk-empty', '<p>Periksa koneksi internetmu, lalu muat lagi.</p>'), b = el('button', 'btn', 'Muat lagi');
      b.type = 'button';
      b.addEventListener('click', muat);
      li.appendChild(b);
      list.appendChild(li);
    });
  }
  muat();
})();

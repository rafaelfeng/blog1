// Paket soal and practice sets (pages from scripts/lib/bank-paket.js):
//   - list of paket: progress bar per paket, sort by year
//   - one paket / one practice set: answer check for every problem, progress
//   - Buat latihan: pick problems from bank/daftar.json (daftar.js) by topic, difficulty, competition…
//   - cetak.html of a practice set: fill the printable sheet, then print-image.js draws it
// Progress is the same store as the problem pages (pb.solved, keyed by page id).
(function () {
  'use strict';
  var STORE = 'pb.solved';
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function solved() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } }
  function markSolved(pid) { var s = solved(); s[pid] = 1; try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function root() { return document.body.getAttribute('data-root') || ''; }

  function sha256Hex(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  // same canonical form as the build (scripts/lib/answers.js); letters for multiple choice
  function normalize(a) {
    var t = String(a).trim();
    if (/^\(?[A-Ea-e]\)?\.?$/.test(t)) return t.replace(/[().]/g, '').toUpperCase();
    return window.OSNAnswers ? window.OSNAnswers.canon(t) : t.replace(/\s+/g, '');
  }

  // ---------------------------------------------------------------- answer check on many problems
  function paintProgress() {
    var items = $all('.ps-item, .ps-row[data-pid]');
    if (!items.length) return;
    var s = solved(), done = 0;
    items.forEach(function (it) {
      var on = !!s[it.getAttribute('data-pid')];
      it.classList.toggle('is-solved', on);
      var tg = $('[data-ps-done-toggle]', it);
      if (tg) { tg.hidden = false; tg.setAttribute('aria-pressed', String(on)); tg.textContent = !on ? 'Tandai selesai' : it.classList.contains('ps-row') ? 'Selesai' : '✓ Selesai (batalkan)'; }
      if (on) done++;
    });
    $all('[data-ps-dot]').forEach(function (d) { d.classList.toggle('on', !!s[d.getAttribute('data-ps-dot')]); });
    var p = $('[data-ps-progress]');
    if (p) p.textContent = done + ' dari ' + items.length + ' soal selesai';
    // the front page offers to go on with this paper (jejak.js)
    var paper = $('[data-ps-paper]');
    if (paper) try { localStorage.setItem('pb.terakhir', JSON.stringify({ key: paper.getAttribute('data-ps-paper'), judul: paper.getAttribute('data-ps-title'), done: done, total: items.length })); } catch (e) {}
  }
  function wireChecks(scope) {
    $all('[data-ps-check]', scope).forEach(function (f) {
      if (f._wired) return;
      f._wired = true;
      var out = $('.ps-result', f);
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var v = f.a.value.trim();
        if (!v) return;
        var pid = f.getAttribute('data-pid');
        var hashes = f.getAttribute('data-hash').split(',');
        sha256Hex(pid + '|' + normalize(v)).then(function (h) {
          var ok = hashes.indexOf(h) >= 0;
          out.className = 'ps-result ' + (ok ? 'ok' : 'no');
          out.textContent = ok ? 'Benar!' : 'Belum tepat, coba lagi.';
          if (ok) { markSolved(pid); paintProgress(); }
        });
      });
    });
  }
  wireChecks(document);
  paintProgress();
  // problems without an answer key: mark them done by hand
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-ps-done-toggle]');
    if (!b) return;
    var pid = b.closest('[data-pid]').getAttribute('data-pid');
    var s = solved();
    if (s[pid]) delete s[pid]; else s[pid] = 1;
    try { localStorage.setItem(STORE, JSON.stringify(s)); } catch (e) {}
    paintProgress();
  });

  // ---------------------------------------------------------------- list of paket
  var lists = $all('[data-ps-list]');
  if (lists.length) {
    var s = solved();
    $all('.ps-card').forEach(function (c) {
      var ids = (c.getAttribute('data-ids') || '').split(',').filter(Boolean);
      var done = ids.filter(function (id) { return s['bank-' + id]; }).length;
      $('[data-ps-bar]', c).style.width = (ids.length ? Math.round(100 * done / ids.length) : 0) + '%';
      $('[data-ps-done]', c).textContent = done ? done + '/' + ids.length + ' selesai' : '';
    });
    var sort = $('[data-ps-sort]');
    if (sort) sort.addEventListener('change', function () {
      lists.forEach(function (ol) {
        var cards = $all('.ps-card', ol);
        cards.sort(function (a, b) {
          if (!sort.value) return a.getAttribute('data-order') - b.getAttribute('data-order');
          var d = Number(a.getAttribute('data-year') || 0) - Number(b.getAttribute('data-year') || 0);
          return sort.value === 'baru' ? -d : d;
        });
        cards.forEach(function (c, i) { $('.ps-num', c).textContent = ('0' + (i + 1)).slice(-2); ol.appendChild(c); });
      });
    });
  }

  // ---------------------------------------------------------------- practice sets
  var DATA = null;
  function data() {
    if (DATA) return Promise.resolve(DATA);
    return window.PBDaftar.muat(root() + 'bank/').then(function (d) { DATA = d; return d; });
  }
  function statement(id) {
    return fetch(root() + 'bank/' + encodeURIComponent(id) + '/soal.html').then(function (r) { return r.ok ? r.text() : ''; })
      // soal.html is written for bank/index.html, where ../ is the site root
      .then(function (t) { return t.replace(/(src|href)="\.\.\//g, '$1="' + root()); });
  }
  function hashState() {
    var h = new URLSearchParams(location.hash.slice(1));
    return { ids: (h.get('ids') || '').split(',').filter(Boolean), judul: h.get('judul') || '' };
  }
  function stateHash(ids, judul) { return '#ids=' + ids.join(',') + (judul ? '&judul=' + encodeURIComponent(judul) : ''); }
  function sourcesOf(list) {
    var seen = {}, out = [];
    list.forEach(function (p) {
      var k = (p.at || p.l) + '|' + (p.li || '') + '|' + (p.u || '');
      if (!seen[k]) { seen[k] = 1; out.push({ at: p.at || p.l, li: p.li || '', u: p.u || '' }); }
    });
    return out;
  }
  var STARS = function (n) { n = Math.max(1, Math.min(3, n || 1)); return '<span class="stars">' + '★★★'.slice(0, n) + '<span class="off">' + '☆☆☆'.slice(0, 3 - n) + '</span></span>'; };

  var form = $('[data-lt-form]');
  if (form) {
    var names = JSON.parse(($('[data-lt-names]') || {}).textContent || '{}');
    var result = $('[data-lt-result]'), itemsEl = $('[data-lt-items]'), title = $('[data-lt-title]'), count = $('[data-lt-count]');
    var current = [];
    // topics follow the chosen field
    var syncTopics = function () {
      $all('optgroup', form.t).forEach(function (g) { g.hidden = g.disabled = !!form.b.value && g.getAttribute('data-b') !== form.b.value; });
      if (form.t.selectedOptions[0] && form.t.selectedOptions[0].parentNode.disabled) form.t.value = '';
    };
    form.b.addEventListener('change', syncTopics);
    var pool = function (d) {
      var s = solved();
      var lo = Number(form.g1.value), hi = Number(form.g2.value);
      if (lo > hi) { var x = lo; lo = hi; hi = x; }
      return d.filter(function (p) {
        return (!form.jj.value || p.jj === form.jj.value) && (!form.b.value || p.b === form.b.value) && (!form.t.value || (p.t || []).indexOf(form.t.value) >= 0) &&
          p.g >= lo && p.g <= hi && (!form.k.value || p.k === form.k.value) && (!form.j.value || p.j === form.j.value) &&
          !(form.x.checked && s['bank-' + p.id]);
      });
    };
    var showCount = function () { data().then(function (d) { var n = pool(d).length; count.textContent = n + ' soal cocok'; }); };
    $all('select, input', form).forEach(function (x) { x.addEventListener('change', showCount); });
    var ikutFokus = function () { form.jj.value = window.PBFokus ? window.PBFokus.get().j : ''; showCount(); };
    ikutFokus();
    document.addEventListener('pb-fokus', ikutFokus);

    var titleFor = function () {
      var t = form.t.value ? form.t.selectedOptions[0].textContent : form.b.value ? form.b.selectedOptions[0].textContent : 'Campuran';
      return 'Latihan ' + (form.jj.value ? form.jj.value + ' ' : '') + t + ', tingkat ' + form.g1.value + (form.g2.value !== form.g1.value ? '–' + form.g2.value : '') + (form.k.value ? ', ' + form.k.value : '');
    };
    var draw = function (list, judul) {
      current = list;
      result.hidden = false;
      title.textContent = judul + ' (' + list.length + ' soal)';
      itemsEl.innerHTML = list.map(function (p, i) {
        var pid = 'bank-' + p.id;
        return '<li class="ps-item" id="soal-' + (i + 1) + '" data-pid="' + esc(pid) + '">' +
          '<div class="ps-item-head"><span class="ps-n">' + (i + 1) + '</span>' + STARS(p.s) +
          '<span class="mono-dim">' + esc(names.j[p.j] || p.j || '') + ' · tingkat ' + p.g + '</span><span class="ps-solved mono-dim">✓ selesai</span>' +
          '<a class="ps-link mono-dim" href="../' + esc(p.id) + '/index.html">Halaman soal ›</a></div>' +
          '<div class="soal-statement" data-stmt="' + esc(p.id) + '"><p class="mono-dim">Memuat…</p></div>' +
          '<p class="ps-src mono-dim">' + esc(p.l) + (p.at ? ' · ' + esc(p.at) : '') + '</p>' +
          (p.ah ? '<form class="ps-answer" data-ps-check data-hash="' + esc(p.ah) + '" data-pid="' + esc(pid) + '"><label><span class="mono-label">Jawaban</span> <input name="a" autocomplete="off" spellcheck="false" placeholder="' + (p.j === 'pilihan-ganda' ? 'A, B, C, D, atau E' : 'misalnya 12, -3/4, 2√3') + '"></label><button class="btn btn-ghost" type="submit">Periksa</button><span class="ps-result" aria-live="polite"></span></form>' : '<p class="ps-noanswer"><button type="button" class="btn btn-ghost" data-ps-done-toggle>Tandai selesai</button></p>') +
          '</li>';
      }).join('');
      list.forEach(function (p) {
        statement(p.id).then(function (html) {
          var box = $('[data-stmt="' + p.id + '"]', itemsEl);
          if (!box) return;
          box.innerHTML = html;
          if (window.PBTikz && window.PBTikz.render) window.PBTikz.render(box);
        });
      });
      wireChecks(itemsEl);
      paintProgress();
      var src = sourcesOf(list);
      $('[data-lt-sources]').innerHTML = 'Sumber: ' + src.map(function (s) { return s.u ? '<a href="' + esc(s.u) + '" rel="noopener" target="_blank">' + esc(s.at) + '</a>' : esc(s.at); }).join('; ');
      var h = stateHash(list.map(function (p) { return p.id; }), judul);
      try { history.replaceState(null, '', h); } catch (e) {}
      $('[data-lt-print]').href = 'cetak.html' + h;
    };
    var make = function () {
      data().then(function (d) {
        var list = pool(d);
        // a fair draw: shuffle, take n, then order by difficulty unless random order is asked
        for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = list[i]; list[i] = list[j]; list[j] = t; }
        list = list.slice(0, Number(form.n.value));
        if (form.o.value === 'mudah') list.sort(function (a, b) { return a.g - b.g || String(a.l).localeCompare(String(b.l)); });
        if (!list.length) { result.hidden = false; title.textContent = 'Tidak ada soal yang cocok. Longgarkan pilihannya.'; itemsEl.innerHTML = ''; return; }
        draw(list, titleFor());
        result.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    };
    form.addEventListener('submit', function (ev) { ev.preventDefault(); make(); });
    $('[data-lt-again]').addEventListener('click', make);
    $('[data-lt-share]').addEventListener('click', function (ev) {
      ev.preventDefault();
      var a = ev.currentTarget;
      (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(function () { a.textContent = 'Tautan disalin'; }, function () { a.textContent = 'Salin dari bilah alamat'; });
    });
    // a shared link: the same problems again
    var st = hashState();
    if (st.ids.length) data().then(function (d) {
      var by = {}; d.forEach(function (p) { by[p.id] = p; });
      draw(st.ids.map(function (id) { return by[id]; }).filter(Boolean), st.judul || 'Paket latihan');
    });
  }

  // ---------------------------------------------------------------- print a practice set
  if (document.body.classList.contains('lt-print')) {
    var st2 = hashState();
    var sheetEl = $('[data-ps-sheet]');
    if (sheetEl) {
      var relHref = 'index.html' + location.hash;
      sheetEl.setAttribute('data-qr-href', location.hash && relHref.length <= 100 ? relHref : 'index.html');
    }
    var back = $('.print-toolbar a');
    if (back) back.href = 'index.html' + location.hash;
    var heading = st2.judul || 'Paket latihan';
    $('[data-ps-heading]').textContent = heading;
    var coverTpl = document.querySelector('template[data-print-cover]');
    var coverSet = function (sel, text) { var x = coverTpl && coverTpl.content.querySelector(sel); if (x) x.textContent = text; };
    coverSet('[data-ps-cover-heading]', heading);
    document.title = 'Cetak: ' + heading;
    var hints = $('[data-print-hints]'); if (hints) hints.remove();
    data().then(function (d) {
      var by = {}; d.forEach(function (p) { by[p.id] = p; });
      var list = st2.ids.map(function (id) { return by[id]; }).filter(Boolean);
      return Promise.all(list.map(function (p) { return statement(p.id); })).then(function (htmls) {
        $('[data-ps-print-list]').innerHTML = list.map(function (p, i) {
          return '<li class="pp-soal"><div class="soal-num"><span class="num">' + (i + 1) + '</span>' + STARS(p.s) + (p.j === 'uraian' ? '<span class="pen">✒</span>' : '') + '</div>' +
            '<div class="soal-body">' + htmls[i] + '<p class="pp-src">' + esc(p.l) + '</p></div></li>';
        }).join('');
        coverSet('[data-ps-cover-count]', list.length + ' soal');
        var src = sourcesOf(list);
        $('[data-ps-sources] .pp-sources').innerHTML = src.map(function (s) { return '<li><strong>' + esc(s.at) + '</strong>. ' + (s.li ? 'Lisensi/izin: ' + esc(s.li) + '.' : '') + (s.u ? ' ' + esc(s.u) : '') + '</li>'; }).join('');
        var foot = $('.pp-footer');
        if (foot) foot.lastChild.textContent = ' · ' + src.map(function (s) { return '© ' + s.at; }).join(' · ').slice(0, 160);
        var name = $('[data-print-name]');
        var tikz = window.PBTikz && window.PBTikz.render ? window.PBTikz.render(document.querySelector('.sheet')) : null;
        return Promise.resolve(tikz).then(function () { if (window.PBPrint) return window.PBPrint.render({ name: name ? name.value : '' }); });
      });
    });
  }
})();

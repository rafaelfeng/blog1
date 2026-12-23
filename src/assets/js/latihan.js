// Random practice sets and timed mock exams (latihan.html).
// Problems come from paket.json; statements are read from each problem page,
// so nothing new is published. A set is fully described by its URL
// (#mode=..&n=..&l=..&ch=..&seed=..), so a teacher can share the same set.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var form = $('[data-pk-form]'), out = $('[data-pk-out]'), note = $('[data-pk-note]');
  if (!form) return;
  var enc = new TextEncoder();
  var hex = function (buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); };
  var sha256Hex = function (t) { return crypto.subtle.digest('SHA-256', enc.encode(t)).then(hex); };
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var SOLVED_STORE = 'pb.solved';
  var markSolved = function (id) {
    try { var s = JSON.parse(localStorage.getItem(SOLVED_STORE) || '{}'); s[id] = 1; localStorage.setItem(SOLVED_STORE, JSON.stringify(s)); } catch (e) {}
  };

  // small seeded generator, so a shared link gives the same set
  function rng(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  var data = null;
  var load = function () { return data ? Promise.resolve(data) : fetch('paket.json').then(function (r) { return r.json(); }).then(function (d) { data = d; return d; }); };

  // ---- form <-> URL
  var chBoxes = $all('input[name="ch"]', form);
  var syncParts = function () {
    $all('[data-pk-part]', form).forEach(function (pb) {
      var mine = chBoxes.filter(function (b) { return b.getAttribute('data-part') === pb.getAttribute('data-pk-part'); });
      var on = mine.filter(function (b) { return b.checked; }).length;
      pb.checked = on === mine.length; pb.indeterminate = on > 0 && on < mine.length;
    });
    var n = chBoxes.filter(function (b) { return b.checked; }).length;
    $('[data-pk-chcount]').textContent = n === chBoxes.length ? '(semua ' + n + ' bab)' : '(' + n + ' dari ' + chBoxes.length + ' bab)';
  };
  $all('[data-pk-part]', form).forEach(function (pb) {
    pb.addEventListener('change', function () {
      chBoxes.forEach(function (b) { if (b.getAttribute('data-part') === pb.getAttribute('data-pk-part')) b.checked = pb.checked; });
      syncParts();
    });
  });
  chBoxes.forEach(function (b) { b.addEventListener('change', syncParts); });
  var syncMode = function () { $('[data-pk-time]').hidden = form.mode.value !== 'simulasi'; };
  form.mode.addEventListener('change', syncMode);

  var readForm = function () {
    return {
      mode: form.mode.value, n: +form.n.value, t: +form.t.value,
      l: $all('input[name="l"]:checked', form).map(function (x) { return x.value; }).join(''),
      ch: chBoxes.length === chBoxes.filter(function (b) { return b.checked; }).length ? 'all' : chBoxes.filter(function (b) { return b.checked; }).map(function (b) { return b.value; }).join(','),
    };
  };
  var writeForm = function (o) {
    if (o.mode) form.mode.value = o.mode;
    if (o.n) form.n.value = o.n;
    if (o.t) form.t.value = o.t;
    if (o.l) $all('input[name="l"]', form).forEach(function (x) { x.checked = o.l.indexOf(x.value) >= 0; });
    if (o.ch) { var set = o.ch === 'all' ? null : o.ch.split(','); chBoxes.forEach(function (b) { b.checked = !set || set.indexOf(b.value) >= 0; }); }
    syncParts(); syncMode();
  };
  var toHash = function (o) { return Object.keys(o).map(function (k) { return k + '=' + encodeURIComponent(o[k]); }).join('&'); };
  var fromHash = function () {
    var o = {};
    location.hash.replace(/^#/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    return o;
  };

  // ---- build a set
  var pick = function (o) {
    var chs = o.ch === 'all' ? null : o.ch.split(',');
    var pool = data.filter(function (p) {
      if (chs && chs.indexOf(p.c) < 0) return false;
      if (o.l.indexOf(String(p.l)) < 0) return false;
      if (o.mode === 'simulasi' && !p.a) return false;
      return true;
    });
    var r = rng(+o.seed);
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return { pool: pool.length, list: pool.slice(0, o.n).sort(function (a, b) { return a.l - b.l || data.indexOf(a) - data.indexOf(b); }) };
  };

  var fetchStatement = function (p) {
    return fetch(p.h).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var st = doc.querySelector('.soal-statement');
      return st ? st.innerHTML : '';
    });
  };

  var timer = null;
  var render = function (o) {
    clearInterval(timer);
    var res = pick(o);
    if (!res.list.length) { out.hidden = true; note.textContent = 'Tidak ada soal yang cocok. Tambah bab atau tingkat.'; return; }
    note.textContent = res.pool < o.n ? 'Hanya ada ' + res.pool + ' soal yang cocok.' : '';
    var sim = o.mode === 'simulasi';
    out.hidden = false;
    out.innerHTML = '<div class="pk-head"><h2>' + (sim ? 'Simulasi' : 'Paket latihan') + ' · ' + res.list.length + ' soal</h2>' +
      '<span class="pk-code">Kode paket <strong>' + esc(o.seed) + '</strong> · <a href="#' + esc(toHash(o)) + '" data-pk-link>tautan untuk dibagikan</a></span>' +
      (sim ? '<span class="pk-timer" data-pk-timer></span>' : '') + '</div>' +
      '<ol class="pk-list">' + res.list.map(function (p, k) {
        return '<li class="pk-item" data-id="' + esc(p.id) + '"><div class="pk-item-head"><span class="pk-no">' + (k + 1) + '</span>' +
          '<a href="' + esc(p.h) + '" target="_blank" rel="noopener">Soal ' + esc(p.n) + '</a> <span class="stars">' + '★★★'.slice(0, p.l) + '<span class="off">' + '☆☆☆'.slice(p.l) + '</span></span>' +
          (p.u ? ' <span class="jenis uraian">uraian</span>' : '') + '<span class="pk-meta">' + esc(p.ct) + (p.s ? ' · ' + esc(p.s) : '') + '</span></div>' +
          '<div class="pk-statement soal-statement protectable" data-pk-st>Memuat…</div>' +
          (sim ? '<label class="pk-answer">Jawaban <input type="text" autocomplete="off" spellcheck="false" data-pk-ans></label><span class="pk-mark" data-pk-mark></span>' : '') +
          '</li>';
      }).join('') + '</ol>' +
      (sim ? '<div class="pk-finish"><button class="btn" type="button" data-pk-done>Selesai dan nilai</button><p class="check-help">Tulis jawaban eksak, misalnya <code>12</code>, <code>-3/4</code>, <code>2√3</code>, <code>(1+sqrt5)/2</code>.</p><p class="pk-score" data-pk-score aria-live="polite"></p></div>' : '');
    var items = $all('.pk-item', out);
    res.list.forEach(function (p, k) {
      fetchStatement(p).then(function (h) {
        var st = $('[data-pk-st]', items[k]);
        st.innerHTML = h || '<em>Soal tidak dapat dimuat.</em>';
        if (window.PBKelas) window.PBKelas.isi(st); // the statement of a paid chapter
      });
    });
    if (sim) {
      var end = Date.now() + o.t * 60000, done = false;
      var tEl = $('[data-pk-timer]', out);
      var tick = function () {
        var s = Math.max(0, Math.round((end - Date.now()) / 1000));
        tEl.textContent = 'Sisa waktu ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
        tEl.classList.toggle('low', s < 300);
        if (!s) finish();
      };
      var finish = function () {
        if (done) return; done = true; clearInterval(timer);
        tEl.textContent = 'Waktu selesai';
        Promise.all(res.list.map(function (p, k) {
          var inp = $('[data-pk-ans]', items[k]); inp.disabled = true;
          var v = inp.value.trim();
          if (!v) return Promise.resolve(false);
          return sha256Hex(p.id + '|' + window.OSNAnswers.canon(v)).then(function (h) { return p.a.split(',').indexOf(h) >= 0; });
        })).then(function (oks) {
          var right = 0;
          oks.forEach(function (ok, k) {
            var m = $('[data-pk-mark]', items[k]);
            m.textContent = ok ? '✓ Benar' : '✗ Belum tepat';
            m.className = 'pk-mark ' + (ok ? 'ok' : 'no');
            if (ok) { right++; markSolved(res.list[k].id); }
          });
          $('[data-pk-score]', out).innerHTML = 'Nilai: <strong>' + right + ' dari ' + oks.length + '</strong> benar. Buka soal yang belum tepat untuk melihat petunjuknya.';
          $('[data-pk-done]', out).disabled = true;
        });
      };
      $('[data-pk-done]', out).addEventListener('click', finish);
      tick(); timer = setInterval(tick, 1000);
    }
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var o = readForm();
    if (!o.l) { note.textContent = 'Pilih paling sedikit satu tingkat.'; return; }
    o.seed = String(Math.floor(Math.random() * 90000) + 10000);
    history.replaceState(null, '', '#' + toHash(o));
    load().then(function () { render(o); });
  });

  syncParts(); syncMode();
  var h = fromHash();
  if (h.seed) { writeForm(h); load().then(function () { render({ mode: h.mode || 'paket', n: +h.n || 10, t: +h.t || 60, l: h.l || '12', ch: h.ch || 'all', seed: h.seed }); }); }
})();

// Browser side: solutions for Kelas 1 (login in akun.js), hints, answer checks,
// filters, progress and the print page options. No libraries needed.
(function () {
  'use strict';

  var ROOT = document.body.getAttribute('data-root') || '';
  var SOLVED_STORE = 'pb.solved';
  var enc = new TextEncoder();

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function sha256Hex(text) { return crypto.subtle.digest('SHA-256', enc.encode(text)).then(hex); }

  // ---------------------------------------------------------------- account (akun.js)
  var Akun = window.PBAkun;
  var BUKU = document.body.getAttribute('data-book') || '';
  // Kelas 1 (teachers and Kelas 1 buyers) of the book of this page holds the solution key
  function isTeacher() { return Akun.boleh('k1', BUKU); }
  // which key opens the solutions of this page: k1 (book) or, for the problem bank with the
  // server on, 'soal': the key of each problem, which soal.js gets for members
  var SOL = ($('script[data-solution-payload]') || document.body).getAttribute('data-kunci') || 'k1';
  function bolehSolusi() { return SOL === 'soal' ? !!Akun.get() : Akun.boleh(SOL, BUKU); }
  function importContentKey() { return SOL === 'soal' ? Promise.resolve(null) : Akun.key(SOL, BUKU); }
  function login(username, password) { return Akun.login(username, password); }

  function decryptPayload(key, payload) {
    if (!payload || !payload.ct) return Promise.resolve(null);
    return Akun.decryptText(key, payload).then(function (t) { return t.replace(/\{\{ROOT\}\}/g, ROOT); });
  }

  // Fill every solution container on the page. The payloads sit in the page itself; when
  // they do not open (the page came from the browser cache of an older build), the keys
  // are refreshed and the payloads are read again from a fresh copy of the page.
  function decryptAll(scripts) {
    return importContentKey().then(function (key) {
      return Promise.all(scripts.map(function (s) {
        var payload = JSON.parse(s.textContent);
        var holder = s.parentNode.querySelector('[data-solution]');
        return (SOL === 'soal' ? payload.ct ? window.PBSoal.solusi(payload.id, payload) : Promise.resolve(null) : decryptPayload(key, payload)).then(function (html) {
          holder.innerHTML = html || '<p><em>Solusi untuk soal ini belum ditulis.</em></p>';
          holder.hidden = false;
          var lock = s.parentNode.querySelector('[data-solution-locked]');
          if (lock) lock.hidden = true;
        });
      }));
    });
  }
  function freshPayloads(scripts) {
    return fetch(location.href.split('#')[0], { cache: 'no-cache' }).then(function (r) { return r.text(); }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var fresh = Array.prototype.slice.call(doc.querySelectorAll('script[data-solution-payload]'));
      scripts.forEach(function (s, i) { if (fresh[i]) s.textContent = fresh[i].textContent; });
    });
  }
  function revealSolutions() {
    var scripts = $all('script[data-solution-payload]');
    if (!scripts.length || !bolehSolusi()) return Promise.resolve(false);
    return decryptAll(scripts).then(function () { return true; }, function (e) {
      // soal.js has tried again with fresh keys already; the lock stays and the statement says why
      if (SOL === 'soal') { updateTeacherUi(); return false; }
      return Akun.recover().then(function (again) {
        if (!again) { updateTeacherUi(); return false; }
        if (!bolehSolusi()) { updateTeacherUi(); return false; }
        return freshPayloads(scripts).then(function () { return decryptAll(scripts); }).then(function () { return true; }, function () {
          Akun.stale(); return false;
        });
      });
    });
  }

  function updateTeacherUi() {
    var t = isTeacher(), a = Akun.get();
    if (window.PBPeran) window.PBPeran(1); // header and footer (not on print pages)
    $all('[data-opt-solutions-wrap]').forEach(function (w) { w.hidden = !bolehSolusi() || w.dataset.has === '0'; });
    // a logged-in reader without Kelas 1: no "Masuk" button on the solution lock, and the
    // text for the class they have (data-lock-in="0" without the book, "2" for Kelas 2)
    var kelas = String(Akun.kelas(BUKU) || 0);
    $all('[data-lock-out]').forEach(function (w) { w.hidden = !!a; });
    $all('[data-lock-in]').forEach(function (w) { w.hidden = !a || !!w.getAttribute('data-lock-in') && w.getAttribute('data-lock-in') !== kelas; });
    $all('.teacher-only').forEach(function (w) { w.hidden = !t; });
  }

  // logged in or out in another tab: this page follows
  window.addEventListener('storage', function (ev) {
    if (ev.key === Akun.STORE || ev.key === null) updateTeacherUi();
  });
  $all('[data-logout]').forEach(function (b) {
    b.addEventListener('click', function () { b.disabled = true; Promise.resolve(Akun.logout()).then(function () { if (document.body.classList.contains('login-page')) location.reload(); else location.href = ROOT + 'index.html'; }); });
  });
  // the back button after logging out: a kept page must not show the account again
  var siapa = (Akun.get() || {}).id;
  window.addEventListener('pageshow', function (ev) { if (ev.persisted && siapa && (Akun.get() || {}).id !== siapa) location.reload(); });
  $all('[data-login-return]').forEach(function (a) { a.href = a.getAttribute('href') + Akun.sini(); });
  // The header: back to the problem, contest or book that is open. From the front page and the page
  // about the classes there is nothing to go back to, so the login chooses the page.
  if (!document.body.matches('.landing, .login-page, .kelas-umum, .akun-page')) $all('[data-login-link]').forEach(function (a) { a.href = a.getAttribute('href') + Akun.sini(); });

  // after signing up here the reader goes on to this page of the site, not back to where they were
  $all('[data-lalu-ke]').forEach(function (a) {
    a.href = a.getAttribute('href') + '?next=' + encodeURIComponent(new URL(ROOT + a.getAttribute('data-lalu-ke'), location.href).pathname);
  });

  // ---------------------------------------------------------------- login page
  var form = $('[data-login-form]');
  if (form) {
    var msg = $('[data-login-msg]');
    var pwBtn = $('[data-pw-toggle]');
    if (pwBtn) pwBtn.addEventListener('click', function () {
      var show = form.password.type === 'password';
      form.password.type = show ? 'text' : 'password';
      pwBtn.textContent = show ? 'Sembunyikan' : 'Lihat';
      pwBtn.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
    });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      msg.className = 'login-msg';
      msg.textContent = 'Memeriksa…';
      var btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      login(form.username.value, form.password.value).then(function () {
        msg.className = 'login-msg ok';
        msg.textContent = 'Berhasil masuk.';
        var next = Akun.aman(new URLSearchParams(location.search).get('next')), baru = false;
        // the first login after confirming the email, perhaps on another device
        try {
          var k = JSON.parse(localStorage.getItem('pb.konfirmasi') || 'null');
          if (k && Akun.sama(k.email, form.username.value)) { baru = true; next = next || Akun.aman(k.next); localStorage.removeItem('pb.konfirmasi'); }
        } catch (e) {}
        if (!next) msg.textContent = 'Berhasil masuk. Menyiapkan halamanmu…';
        return window.PBTujuan.pergi(next, baru);
      }, function (e) {
        msg.className = 'login-msg no';
        msg.textContent = e && e.net || (e instanceof TypeError) ? 'Tidak bisa menghubungi situs. Periksa koneksi lalu coba lagi.' : e && e.pesan || 'Nama pengguna atau kata sandi salah. Perhatikan huruf besar-kecil kata sandi.';
        btn.disabled = false;
      });
    });
  }

  // ---------------------------------------------------------------- hints
  var nextHint = $('[data-next-hint]'), shown = 0;
  if (nextHint) {
    var items = $all('[data-hint]');
    nextHint.addEventListener('click', function () {
      if (shown < items.length) items[shown++].hidden = false;
      nextHint.textContent = shown < items.length ? 'Buka petunjuk ' + (shown + 1) + ' dari ' + items.length : 'Semua petunjuk sudah dibuka';
      nextHint.disabled = shown >= items.length;
      if (items.length === 1) nextHint.hidden = true;
    });
  }

  // ---------------------------------------------------------------- drop-down buttons under a problem (scripts/lib/laci.js)
  $all('[data-laci]').forEach(function (b) {
    var id = b.getAttribute('data-laci'), isi = document.getElementById(id);
    function buka(ya) {
      isi.hidden = !ya;
      b.setAttribute('aria-expanded', String(ya));
      // the first hint comes with the button; the next ones are asked for one by one
      if (ya && id === 'petunjuk' && nextHint && !shown) nextHint.click();
    }
    b.addEventListener('click', function () { buka(isi.hidden); });
    if (location.hash === '#' + id) buka(true);
  });

  // ---------------------------------------------------------------- progress
  function solvedSet() { try { return JSON.parse(localStorage.getItem(SOLVED_STORE) || '{}'); } catch (e) { return {}; } }
  function markSolved(id) { var s = solvedSet(); s[id] = 1; try { localStorage.setItem(SOLVED_STORE, JSON.stringify(s)); } catch (e) {} }

  // ---------------------------------------------------------------- answer check
  var check = $('[data-answer-hash]');
  if (check) {
    var hashes = check.getAttribute('data-answer-hash').split(',');
    var pid = check.getAttribute('data-problem-id');
    var result = $('[data-check-result]');
    // same canonical form as the build (scripts/lib/answers.js); letters for multiple choice
    var normalize = function (a) {
      var t = String(a).trim();
      if (/^\(?[A-Ea-e]\)?$/.test(t)) return t.replace(/[()]/g, '').toUpperCase();
      return window.OSNAnswers ? window.OSNAnswers.canon(t) : t.replace(/\s+/g, '');
    };
    var test = function (answer) {
      return sha256Hex(pid + '|' + normalize(answer)).then(function (h) { return hashes.indexOf(h) >= 0; });
    };
    var show = function (ok) {
      result.className = 'check-result ' + (ok ? 'ok' : 'no');
      result.textContent = ok ? 'Benar! Bagus sekali.' : 'Belum tepat, tapi jangan menyerah dulu. Periksa lagi bentuk jawabanmu, atau buka petunjuk.';
      if (ok) markSolved(pid);
    };
    if (check.getAttribute('data-mode') === 'choice') {
      $all('.choice').forEach(function (b) {
        b.addEventListener('click', function () {
          test(b.getAttribute('data-choice')).then(function (ok) {
            $all('.choice').forEach(function (x) { x.classList.remove('is-right', 'is-wrong'); });
            b.classList.add(ok ? 'is-right' : 'is-wrong');
            show(ok);
          });
        });
      });
    } else {
      var f = $('[data-check-form]');
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        if (f.answer.value.trim()) test(f.answer.value).then(show);
      });
    }
  }

  // ---------------------------------------------------------------- chapter page: progress + filters
  var rows = $all('.prob-row');
  if (rows.length) {
    var solved = solvedSet();
    var done = 0;
    rows.forEach(function (r) { if (solved[r.getAttribute('data-id')]) { r.classList.add('solved'); done++; } });
    var prog = $('[data-progress]');
    if (prog) prog.textContent = done ? 'Kamu sudah menandai ' + done + ' dari ' + rows.length + ' soal di bab ini.' : '';
    var fl = $('[data-filter-level]'), fj = $('[data-filter-jenis]');
    var apply = function () {
      rows.forEach(function (r) {
        r.hidden = !((!fl.value || r.getAttribute('data-level') === fl.value) &&
          (!fj.value || r.getAttribute('data-jenis') === fj.value));
      });
    };
    if (fl && fj) [fl, fj].forEach(function (el) { el.addEventListener('change', apply); });
  }

  // problem page: "mark as done" toggle (stored in this browser only)
  var doneBtn = $('[data-mark-done]');
  if (doneBtn) {
    var pidDone = $('article.problem').getAttribute('data-problem');
    var paint = function () {
      var on = !!solvedSet()[pidDone];
      doneBtn.textContent = on ? '✓ Sudah dikerjakan' : 'Tandai sudah dikerjakan';
      doneBtn.classList.toggle('is-done', on);
    };
    doneBtn.addEventListener('click', function () {
      var s = solvedSet();
      if (s[pidDone]) delete s[pidDone]; else s[pidDone] = 1;
      try { localStorage.setItem(SOLVED_STORE, JSON.stringify(s)); } catch (e) {}
      paint();
    });
    paint();
  }

  // ---------------------------------------------------------------- book page: search problems and materials
  // Ranked search: every word of the query (or one of its synonyms) must match
  // somewhere; matches in the problem number, source, chapter title and topic
  // (section and theorem titles of the chapter) count more than the statement.
  var gs = $('[data-global-search]');
  if (gs) {
    var data = null, out = $('[data-search-results]'), countEl = $('[data-search-count]');
    var fKind = $('[data-search-kind]'), fLevel = $('[data-search-level]'), fJenis = $('[data-search-jenis]');
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var fold = function (t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ''); };
    // English and short names -> the book's words
    var SYN = {
      gcd: ['fpb'], lcm: ['kpk'], fpb: ['gcd'], kpk: ['lcm'], mod: ['modulo', 'kongruen'], modulo: ['kongruen', 'mod'], modular: ['kongruen', 'modulo'],
      congruence: ['kongruen'], inequality: ['ketaksamaan'], inequalities: ['ketaksamaan'], prime: ['prima'], primes: ['prima'],
      probability: ['peluang'], expected: ['harapan'], expectation: ['harapan'], graph: ['graf'], graphs: ['graf'], tree: ['pohon'],
      pigeonhole: ['sarang merpati', 'pigeonhole'], circle: ['lingkaran'], circles: ['lingkaran'], triangle: ['segitiga'], triangles: ['segitiga'],
      quadrilateral: ['segiempat'], cyclic: ['tali busur', 'konsiklik'], tangent: ['singgung'], angle: ['sudut'], angles: ['sudut'], area: ['luas'],
      similar: ['sebangun'], similarity: ['kesebangunan', 'sebangun'], congruent: ['kongruen'], incircle: ['lingkaran dalam'], circumcircle: ['lingkaran luar'],
      sequence: ['barisan'], sequences: ['barisan'], series: ['deret'], sum: ['jumlah'], polynomial: ['polinom', 'suku banyak'], polynomials: ['polinom'],
      quadratic: ['kuadrat'], function: ['fungsi'], functions: ['fungsi'], functional: ['fungsional'], equation: ['persamaan'], equations: ['persamaan'],
      system: ['sistem'], absolute: ['mutlak'], exponent: ['eksponen'], log: ['logaritma'], logarithm: ['logaritma'], root: ['akar'], roots: ['akar'],
      induction: ['induksi'], recurrence: ['rekursi', 'rekurensi'], recursion: ['rekursi'], invariant: ['invarian'], coloring: ['pewarnaan'], colouring: ['pewarnaan'],
      game: ['permainan'], games: ['permainan'], counting: ['pencacahan', 'cara'], permutation: ['permutasi'], permutations: ['permutasi'],
      combination: ['kombinasi'], combinations: ['kombinasi'], binomial: ['binomial', 'kombinasi'], divisibility: ['keterbagian', 'habis dibagi'],
      divisor: ['pembagi', 'faktor'], divisors: ['pembagi', 'faktor'], remainder: ['sisa'], digit: ['digit', 'angka'], digits: ['digit', 'angka'], base: ['basis'],
      floor: ['lantai', 'floor'], ceiling: ['atap'], diophantine: ['diophantine'], trig: ['trigonometri'], trigonometry: ['trigonometri'],
      coordinate: ['koordinat'], coordinates: ['koordinat'], centroid: ['titik berat'], orthocenter: ['titik tinggi'], incenter: ['pusat lingkaran dalam'],
      'am-gm': ['am-gm', 'rataan'], amgm: ['am-gm', 'rataan'], mean: ['rataan'], extremal: ['ekstremal'], algebra: ['aljabar'], geometry: ['geometri'],
      combinatorics: ['kombinatorik'], 'number': ['bilangan'], theory: ['teori'], proof: ['uraian', 'buktikan'], crt: ['chinese remainder', 'sisa cina'],
      soal: [], latihan: [], a: [], an: [], of: [], the: [], and: [], dan: [], di: [], yang: [], untuk: [], ke: [], dari: [],
    };
    var tokens = function (q) { return fold(q).split(/[\s,;]+/).filter(Boolean); };
    var prepared = function (d) {
      if (!d._f) d._f = { n: fold(d.n), s: fold(d.s), c: fold(d.c), k: fold(d.k), ti: fold(d.title), t: fold(d.t) };
      return d._f;
    };
    var wordRe = function (w) { return new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); };
    // score of one query word (with its synonyms) on one entry; 0 = no match
    var scoreWord = function (f, w) {
      var alts = [w].concat(SYN[w] || []), best = 0;
      alts.forEach(function (a, i) {
        var re = wordRe(a), sc = 0;
        if (f.n === a || f.n.indexOf(a + ' ') === 0) sc = Math.max(sc, 12);
        if (re.test(f.s)) sc = Math.max(sc, 8);
        if (re.test(f.ti)) sc = Math.max(sc, 9);
        if (re.test(f.c)) sc = Math.max(sc, 7);
        if (re.test(f.k)) sc = Math.max(sc, 5);
        if (re.test(f.t)) sc = Math.max(sc, 2 + Math.min(2, f.t.split(a).length - 2));
        else if (a.length >= 4 && f.t.indexOf(a) >= 0) sc = Math.max(sc, 1);
        if (i > 0) sc *= 0.9; // synonym
        best = Math.max(best, sc);
      });
      return best;
    };
    var run = function () {
      var q = gs.value.trim();
      var words = tokens(q).filter(function (w) { return !(SYN[w] && !SYN[w].length); });
      // "bab 19" means chapter 19
      var babNo = null;
      var mBab = /\bbab\s+(\d+)\b/i.exec(q);
      if (mBab) { babNo = mBab[1]; words = words.filter(function (w) { return w !== 'bab' && w !== babNo; }); }
      var kind = fKind.value, lv = fLevel.value, jn = fJenis.value;
      if (!words.length && !babNo && !(lv || jn)) { out.hidden = true; out.innerHTML = ''; countEl.textContent = ''; return; }
      var hits = [];
      data.forEach(function (d, idx) {
        var isM = !!d.m;
        if (kind === 'soal' && isM) return;
        if (kind === 'materi' && !isM) return;
        if ((lv || jn) && isM) return;
        if (lv && String(d.l) !== lv) return;
        if (jn === 'isian' && d.u) return;
        if (jn === 'uraian' && !d.u) return;
        if (jn === 'auto' && !d.a) return;
        if (babNo && String(d.n).split(/[ .]/).filter(function (x) { return /^\d+$/.test(x); })[0] !== babNo) return;
        var f = prepared(d), score = 0;
        for (var i = 0; i < words.length; i++) {
          var sc = scoreWord(f, words[i]);
          if (!sc) return;
          score += sc;
        }
        // the whole phrase in a title or statement
        var phrase = fold(q);
        if (words.length > 1 && (f.ti.indexOf(phrase) >= 0 || f.c.indexOf(phrase) >= 0)) score += 10;
        else if (words.length > 1 && f.t.indexOf(phrase) >= 0) score += 4;
        if (d.m === 1) score += 1; // a section about the topic first, then its theorems
        hits.push({ d: d, score: score, idx: idx });
      });
      hits.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
      countEl.textContent = hits.length ? hits.length + ' hasil' : '';
      var mark = function (text) {
        var t = esc(text);
        words.forEach(function (w) {
          [w].concat(SYN[w] || []).forEach(function (a) {
            if (a.length < 2) return;
            t = t.replace(new RegExp('(' + a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi'), '<mark>$1</mark>');
          });
        });
        return t;
      };
      var snippet = function (d) {
        var t = d.t, f = prepared(d).t, at = -1;
        words.forEach(function (w) { if (at < 0) at = f.indexOf(w); });
        var from = at > 60 ? at - 50 : 0;
        var s = t.slice(from, from + 170);
        return (from ? '…' : '') + s + (t.length > from + 170 ? '…' : '');
      };
      out.innerHTML = hits.length ? hits.slice(0, 80).map(function (h) {
        var d = h.d;
        if (d.m) {
          return '<li class="sr-materi"><a href="' + esc(d.h) + '"><span class="sr-num">' + esc(d.n) + '</span><span class="sr-text"><strong>' + mark(d.title) + '</strong> · ' + mark(snippet(d)) + '</span><span class="sr-meta">Materi · ' + esc(d.c) + '</span></a></li>';
        }
        return '<li><a href="' + esc(d.h) + '"><span class="sr-num">' + esc(d.n) + '</span><span class="sr-text">' + (d.s ? '<strong>(' + mark(d.s) + ')</strong> ' : '') + mark(snippet(d)) + '</span><span class="sr-meta">' + esc(d.c) + ' · ' + '★★★'.slice(0, d.l) + (d.u ? ' · uraian' : d.a ? ' · cek jawaban' : '') + '</span></a></li>';
      }).join('') : '<li><a>Tidak ada yang cocok. Coba kata lain, misalnya nama teorema atau nama kompetisi.</a></li>';
      out.hidden = false;
      try { history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) + '#cari' : location.pathname); } catch (e) {}
    };
    var load = function () {
      if (data) return run();
      fetch('search.json').then(function (r) { return r.json(); }).then(function (d) { data = d; run(); });
    };
    gs.addEventListener('input', load);
    [fKind, fLevel, fJenis].forEach(function (el) { el.addEventListener('change', load); });
    var q0 = new URLSearchParams(location.search).get('q');
    if (q0) { gs.value = q0; load(); }
  }

  // ---------------------------------------------------------------- print page
  var printBtn = $('[data-print]');
  if (printBtn) {
    var optHints = $('[data-opt-hints]'), optSol = $('[data-opt-solutions]');
    var sync = function () {
      // offer only what this page has: hints that are shown, solutions this reader can open
      var anyHint = $all('[data-print-hints] .pp-pet').some(function (x) { return !x.hidden; });
      var anySol = bolehSolusi() && $all('[data-print-solution] [data-solution]').some(function (x) { return x.innerHTML.trim(); });
      $all('[data-print-hints]').forEach(function (h) { h.hidden = !(anyHint && optHints.checked); });
      $all('[data-print-solution]').forEach(function (s) { s.hidden = !(anySol && optSol.checked); });
      $all('[data-opt-hints-wrap]').forEach(function (w) { w.hidden = !anyHint; });
      $all('[data-opt-solutions-wrap]').forEach(function (w) { w.hidden = !anySol; });
    };
    // pages are printed as images with a watermark (print-image.js)
    var nameInp = $('[data-print-name]');
    var me = Akun.get();
    // the reader's name and school go into the watermark of every printed page
    if (nameInp && me) { nameInp.value = [me.nama, me.sekolah].filter(Boolean).join(', ') + ' · ' + me.id; nameInp.readOnly = true; }
    var rerender = function () { if (window.PBPrint) window.PBPrint.render({ name: nameInp ? nameInp.value : '' }); };
    var timer = null;
    [optHints, optSol, $('[data-opt-ruang]'), $('[data-opt-sampul]')].forEach(function (el) { el.addEventListener('change', function () { sync(); rerender(); }); });
    if (nameInp) nameInp.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(rerender, 700); });
    printBtn.addEventListener('click', function () {
      clearTimeout(timer);
      var go = function () { window.print(); };
      if (!window.PBPrint) return go();
      printBtn.disabled = true;
      // a fresh print ID for every print
      (window.PBPrint.forPrint || window.PBPrint.render)({ name: nameInp ? nameInp.value : '' }).then(function () { printBtn.disabled = false; go(); }, function () { printBtn.disabled = false; });
    });
    sync();
    // paid problems are filled in by kelas.js first
    Promise.all([window.PBKelas && window.PBKelas.ready, window.PBSoal && window.PBSoal.siap]).then(function () {
      // nothing on this sheet is open to this reader: one clear screen instead of a page of locks
      var kunci = $all('.pp-list .kunci-kelas[data-src]');
      if (kunci.length && kunci.length === $all('.pp-soal').length && !Akun.kelas(BUKU)) {
        var bab = $('.ct-kembali').getAttribute('href'), beli = $('a[href]:not([data-login-return])', kunci[0]), A = [{ teks: 'Kembali ke bab', ke: bab }];
        if (!me) A.unshift({ teks: 'Masuk', ke: ROOT + 'login.html' + Akun.sini() });
        if (beli) A.unshift({ teks: 'Lihat keanggotaan', ke: beli.getAttribute('href') });
        window.PBGalat.layar({ jenis: 'kunci', judul: 'Lembar ini untuk anggota buku', isi: 'Soal di bab ini untuk pemilik buku. Kalau kamu sudah punya, masuk dulu dengan akunmu.', aksi: A });
        return;
      }
      return revealSolutions().then(function () { sync(); rerender(); });
    });
  } else {
    revealSolutions();
  }

  // ---------------------------------------------------------------- light copy protection
  if (document.body.classList.contains('protect')) {
    document.addEventListener('contextmenu', function (ev) {
      if (ev.target.closest('.protectable, .question-box, .solution-content, .pp-list')) ev.preventDefault();
    });
    document.addEventListener('copy', function (ev) {
      var sel = window.getSelection();
      if (sel && sel.anchorNode && sel.anchorNode.parentElement && sel.anchorNode.parentElement.closest('.protectable, .question-box, .pp-list')) ev.preventDefault();
    });
  }

  // ---------------------------------------------------------------- language of a bank problem (ID / EN / both)
  var langBtns = document.querySelectorAll('[data-lang]');
  if (langBtns.length) {
    var setLang = function (l) {
      document.querySelectorAll('[data-lang-pane]').forEach(function (p) {
        p.hidden = !(l === 'both' || p.getAttribute('data-lang-pane') === l || p.hasAttribute('data-only'));
        p.classList.toggle('pane-both', l === 'both');
      });
      langBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === l)); });
      try { localStorage.setItem('pb.lang', l); } catch (e) {}
    };
    langBtns.forEach(function (b) { b.addEventListener('click', function () { setLang(b.getAttribute('data-lang')); }); });
    var savedLang = null;
    try { savedLang = localStorage.getItem('pb.lang'); } catch (e) {}
    if (savedLang && savedLang !== 'id') setLang(savedLang);
  }

  // ---------------------------------------------------------------- main menu
  var navToggle = document.querySelector('[data-nav-toggle]');
  if (navToggle) {
    var mainNav = document.getElementById('menu-utama'), kepala = document.querySelector('.topbar');
    var openNav = function (on) { mainNav.classList.toggle('is-open', on); navToggle.setAttribute('aria-expanded', String(on)); };
    var closeMenus = function () { kepala.querySelectorAll('details[open]').forEach(function (d) { d.open = false; }); };
    navToggle.addEventListener('click', function () { openNav(!mainNav.classList.contains('is-open')); });
    // the tool of this page in the bar for correctors, organizers and managers
    document.querySelectorAll('.alat a').forEach(function (x) { if (x.pathname === location.pathname) x.setAttribute('aria-current', 'page'); });
    // one menu at a time, also in browsers without <details name>
    kepala.querySelectorAll('details').forEach(function (d) {
      d.addEventListener('toggle', function () { if (d.open) kepala.querySelectorAll('details[open]').forEach(function (x) { if (x !== d) x.open = false; }); });
    });
    document.addEventListener('click', function (ev) {
      if (navToggle.contains(ev.target)) return;
      // a link in the menu may point to a place on this same page
      if (!kepala.contains(ev.target) || ev.target.closest('a')) { closeMenus(); openNav(false); }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape') return;
      var d = kepala.querySelector('details[open]');
      if (d) { closeMenus(); d.querySelector('summary').focus(); }
      else if (mainNav.classList.contains('is-open')) { openNav(false); navToggle.focus(); }
    });
  }

  // for the lists that bank-list.js fills in; every other movement is in gerak.js
  document.documentElement.classList.add('js-motion');

  updateTeacherUi();

  // keeps files whose name belongs to their content, so later pages do not download them again (sw.js)
  if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register(ROOT + 'sw.js').catch(function () {}); });
})();

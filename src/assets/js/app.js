// Browser side: teacher login, decrypting solutions, hints, answer checks,
// filters, progress and the print page options. No libraries needed.
(function () {
  'use strict';

  var ROOT = document.body.getAttribute('data-root') || '';
  var KEY_STORE = 'pb.teacherKey';
  var SOLVED_STORE = 'pb.solved';
  var enc = new TextEncoder();
  var dec = new TextDecoder();

  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function fromB64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function toB64(u) { var s = ''; u = new Uint8Array(u); for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function sha256Hex(text) { return crypto.subtle.digest('SHA-256', enc.encode(text)).then(hex); }

  // ---------------------------------------------------------------- teacher key
  function getKeyRaw() { try { return sessionStorage.getItem(KEY_STORE); } catch (e) { return null; } }
  function setKeyRaw(v) { try { if (v) sessionStorage.setItem(KEY_STORE, v); else sessionStorage.removeItem(KEY_STORE); } catch (e) {} }
  function isTeacher() { return !!getKeyRaw(); }

  function importContentKey() {
    var raw = getKeyRaw();
    if (!raw) return Promise.resolve(null);
    return crypto.subtle.importKey('raw', fromB64(raw), 'AES-GCM', false, ['decrypt']);
  }

  function login(username, password) {
    return fetch(ROOT + 'assets/teachers.json', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (list) {
        return sha256Hex('teacher:' + username.trim().toLowerCase()).then(function (u) {
          var entry = list.filter(function (t) { return t.u === u; })[0];
          if (!entry) throw new Error('bad');
          return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
            .then(function (base) {
              return crypto.subtle.deriveKey(
                { name: 'PBKDF2', salt: fromB64(entry.salt), iterations: entry.iter, hash: 'SHA-256' },
                base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
            })
            .then(function (kek) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(entry.iv) }, kek, fromB64(entry.key)); })
            .then(function (ck) { setKeyRaw(toB64(ck)); try { sessionStorage.setItem('pb.teacherName', username.trim()); } catch (e) {} });
        });
      });
  }

  function decryptPayload(key, payload) {
    if (!payload || !payload.ct) return Promise.resolve(null);
    return crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromB64(payload.iv), additionalData: enc.encode(payload.id) },
      key, fromB64(payload.ct)
    ).then(function (pt) { return dec.decode(pt).replace(/\{\{ROOT\}\}/g, ROOT); });
  }

  // Fill every solution container on the page.
  function revealSolutions() {
    var scripts = $all('script[data-solution-payload]');
    if (!scripts.length || !isTeacher()) return Promise.resolve(false);
    return importContentKey().then(function (key) {
      return Promise.all(scripts.map(function (s) {
        var payload = JSON.parse(s.textContent);
        var holder = s.parentNode.querySelector('[data-solution]');
        return decryptPayload(key, payload).then(function (html) {
          holder.innerHTML = html || '<p><em>Solusi untuk soal ini belum ditulis.</em></p>';
          holder.hidden = false;
          var lock = s.parentNode.querySelector('[data-solution-locked]');
          if (lock) lock.hidden = true;
        });
      }));
    }).then(function () { return true; }, function () {
      // key from an older build: ask the teacher to log in again
      setKeyRaw(null);
      updateTeacherUi();
      return false;
    });
  }

  function updateTeacherUi() {
    var t = isTeacher();
    $all('[data-login-link]').forEach(function (a) { a.hidden = t; });
    $all('[data-teacher-badge]').forEach(function (b) { b.hidden = !t; });
    $all('[data-opt-solutions-wrap]').forEach(function (w) { w.hidden = !t; });
    $all('.teacher-only').forEach(function (w) { w.hidden = !t; });
  }

  // Teacher edition PDF: fetch the encrypted file, decrypt in the browser, hand it over as a download.
  $all('[data-guru-pdf]').forEach(function (b) {
    b.addEventListener('click', function () {
      var label = b.textContent;
      b.disabled = true; b.textContent = 'Menyiapkan PDF…';
      Promise.all([importContentKey(), fetch(b.getAttribute('data-guru-pdf')).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })])
        .then(function (res) {
          var buf = new Uint8Array(res[1]);
          return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12), additionalData: enc.encode(b.getAttribute('data-aad')) }, res[0], buf.slice(12));
        })
        .then(function (pdf) {
          var url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
          var a = document.createElement('a'); a.href = url; a.download = b.getAttribute('data-filename') || 'buku-guru.pdf';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
          b.textContent = label;
        }, function () { b.textContent = 'Gagal. Masuk ulang sebagai guru lalu coba lagi.'; })
        .then(function () { b.disabled = false; });
    });
  });

  $all('[data-logout]').forEach(function (b) {
    b.addEventListener('click', function () { setKeyRaw(null); try { sessionStorage.removeItem('pb.teacherName'); } catch (e) {} location.reload(); });
  });
  $all('[data-login-return]').forEach(function (a) {
    a.href = a.getAttribute('href') + '?next=' + encodeURIComponent(location.pathname + location.hash);
  });

  // ---------------------------------------------------------------- login page
  var form = $('[data-login-form]');
  if (form) {
    var msg = $('[data-login-msg]');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      msg.className = 'login-msg';
      msg.textContent = 'Memeriksa…';
      var btn = form.querySelector('button');
      btn.disabled = true;
      login(form.username.value, form.password.value).then(function () {
        msg.className = 'login-msg ok';
        msg.textContent = 'Berhasil masuk.';
        var next = new URLSearchParams(location.search).get('next');
        // only same-site paths
        location.href = next && next.charAt(0) === '/' && next.charAt(1) !== '/' ? next : ROOT + 'index.html';
      }, function () {
        msg.className = 'login-msg no';
        msg.textContent = 'Nama pengguna atau kata sandi salah.';
        btn.disabled = false;
      });
    });
  }

  // ---------------------------------------------------------------- hints
  var nextHint = $('[data-next-hint]');
  if (nextHint) {
    var items = $all('[data-hint]');
    var shown = 0;
    nextHint.addEventListener('click', function () {
      if (shown < items.length) items[shown++].hidden = false;
      nextHint.textContent = shown < items.length ? 'Buka petunjuk ' + (shown + 1) + ' dari ' + items.length : 'Semua petunjuk sudah dibuka';
      nextHint.disabled = shown >= items.length;
    });
  }

  // ---------------------------------------------------------------- progress
  function solvedSet() { try { return JSON.parse(localStorage.getItem(SOLVED_STORE) || '{}'); } catch (e) { return {}; } }
  function markSolved(id) { var s = solvedSet(); s[id] = 1; try { localStorage.setItem(SOLVED_STORE, JSON.stringify(s)); } catch (e) {} }

  // ---------------------------------------------------------------- answer check
  var check = $('[data-answer-hash]');
  if (check) {
    var hashes = check.getAttribute('data-answer-hash').split(',');
    var pid = check.getAttribute('data-problem-id');
    var result = $('[data-check-result]');
    var normalize = function (a) { return String(a).trim().replace(/\s+/g, '').replace(/^\((.*)\)$/, '$1').toUpperCase(); };
    var test = function (answer) {
      return sha256Hex(pid + '|' + normalize(answer)).then(function (h) { return hashes.indexOf(h) >= 0; });
    };
    var show = function (ok) {
      result.className = 'check-result ' + (ok ? 'ok' : 'no');
      result.textContent = ok ? 'Benar! Bagus sekali.' : 'Belum tepat. Coba lagi, atau buka petunjuk.';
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

  // ---------------------------------------------------------------- book page: search all problems
  var gs = $('[data-global-search]');
  if (gs) {
    var data = null, out = $('[data-search-results]');
    var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var run = function () {
      var q = gs.value.toLowerCase().trim();
      if (q.length < 2) { out.hidden = true; out.innerHTML = ''; return; }
      var words = q.split(/\s+/);
      var hits = data.filter(function (d) {
        var hay = (d.n + ' ' + d.s + ' ' + d.c + ' ' + d.t).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      }).slice(0, 60);
      out.innerHTML = hits.length ? hits.map(function (d) {
        return '<li><a href="' + esc(d.h) + '"><span class="sr-num">' + esc(d.n) + '</span><span class="sr-text">' + (d.s ? '<strong>(' + esc(d.s) + ')</strong> ' : '') + esc(d.t.slice(0, 160)) + (d.t.length > 160 ? '…' : '') + '</span><span class="sr-meta">' + esc(d.c) + ' · ' + '★★★'.slice(0, d.l) + (d.u ? ' · uraian' : '') + '</span></a></li>';
      }).join('') : '<li><a>Tidak ada soal yang cocok.</a></li>';
      out.hidden = false;
    };
    gs.addEventListener('input', function () {
      if (data) return run();
      fetch('search.json').then(function (r) { return r.json(); }).then(function (d) { data = d; run(); });
    });
  }

  // ---------------------------------------------------------------- print page
  var printBtn = $('[data-print]');
  if (printBtn) {
    var optHints = $('[data-opt-hints]'), optSol = $('[data-opt-solutions]');
    var sync = function () {
      var withSol = isTeacher() && optSol.checked;
      $all('[data-print-hints]').forEach(function (h) { h.hidden = !optHints.checked; });
      $all('[data-print-solution]').forEach(function (s) { s.hidden = !(withSol && s.querySelector('[data-solution]').innerHTML); });
      $all('[data-edition]').forEach(function (e) { e.textContent = withSol ? 'EDISI GURU' : 'EDISI SISWA'; });
    };
    // pages are printed as images with a watermark (print-image.js)
    var nameInp = $('[data-print-name]');
    var teacherName = '';
    try { teacherName = sessionStorage.getItem('pb.teacherName') || ''; } catch (e) {}
    if (nameInp) nameInp.value = isTeacher() ? (teacherName ? 'Guru: ' + teacherName : 'Guru') : '';
    var rerender = function () { if (window.PBPrint) window.PBPrint.render({ name: nameInp ? nameInp.value : '' }); };
    var timer = null;
    [optHints, optSol].forEach(function (el) { el.addEventListener('change', function () { sync(); rerender(); }); });
    if (nameInp) nameInp.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(rerender, 700); });
    printBtn.addEventListener('click', function () {
      clearTimeout(timer);
      var go = function () { window.print(); };
      if (!window.PBPrint) return go();
      printBtn.disabled = true;
      // a fresh print ID for every print
      window.PBPrint.render({ name: nameInp ? nameInp.value : '' }).then(function () { printBtn.disabled = false; go(); }, function () { printBtn.disabled = false; });
    });
    sync();
    revealSolutions().then(function () { sync(); rerender(); });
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

  updateTeacherUi();
})();

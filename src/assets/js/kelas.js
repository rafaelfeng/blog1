// Paid book classes, verified by hand (site.yml -> jual; scripts/lib/kelas.js).
//
// - Placeholders <div class="kunci-kelas" data-kelas="2" data-src="kelas/<buku>/<bab>/latihan.json"
//   data-key="soal-1-1" data-field="statement"> are filled with the decrypted content when
//   the logged-in account has the key of that class (akun.js).
// - Book PDFs ([data-pdf-src]) are decrypted in the browser and every page is stamped
//   with the reader's name, school, email and account ID (pdf-lib) before the download.
// - The account page (akun.html) and the order form (beli.html), which opens WhatsApp
//   with the order filled in; the payment is checked and the account made by hand.
(function () {
  'use strict';
  var ROOT = document.body.getAttribute('data-root') || '';
  var Akun = window.PBAkun;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var NAMA = { 1: 'Kelas 1', 2: 'Kelas 2' };
  // Kelas 1 may open everything of Kelas 2
  function allowed(k) { var mine = Akun.kelas(); return !!mine && mine <= k; }

  // ---------------------------------------------------------------- paid content
  // Encrypted files are always checked with the server (cache: 'no-cache', a cheap 304 when
  // unchanged): each build can make new keys, so an old copy from the browser cache would
  // not open with the newest keys. If a file still does not open, the keys are refreshed
  // (Akun.recover) and the file is fetched once more.
  var cache = {};
  function getEnc(src) {
    return fetch(ROOT + src, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function openSrc(src) {
    return Promise.all([Akun.key('k2'), getEnc(src)]).then(function (x) { return Akun.decryptText(x[0], x[1]); });
  }
  function fetchSrc(src) {
    if (!cache[src]) {
      cache[src] = openSrc(src).catch(function (e) {
        if (!e || e.name !== 'OperationError') throw e;
        return Akun.recover().then(function (again) {
          if (!again) throw e;
          return openSrc(src);
        });
      }).then(function (t) { return /latihan\.json$/.test(src) ? JSON.parse(t) : t; });
      cache[src].catch(function () { delete cache[src]; });
    }
    return cache[src];
  }
  function fill(el, html) {
    var div = document.createElement('div');
    div.innerHTML = String(html || '').replace(/\{\{ROOT\}\}/g, ROOT);
    el.replaceWith.apply(el, Array.prototype.slice.call(div.childNodes));
  }
  function fillPlaceholders() {
    var jobs = [];
    var hintKey = null;
    $all('.kunci-kelas[data-src]').forEach(function (el) {
      var k = Number(el.getAttribute('data-kelas'));
      var src = el.getAttribute('data-src'), key = el.getAttribute('data-key'), field = el.getAttribute('data-field');
      if (field === 'statement' && !hintKey) hintKey = { src: src, key: key };
      if (!allowed(k)) return;
      var p = el.querySelector('p');
      jobs.push(fetchSrc(src).then(function (data) {
        var html = data;
        if (key) { var x = data[key]; html = field ? x && x[field] : x; }
        fill(el, html == null ? '' : html);
      }, function (e) {
        delete cache[src];
        // a failed download (offline, a deploy in progress) is not a reason to log out
        if (e && e.name === 'OperationError') { if (Akun.get()) { Akun.stale(); if (p) p.textContent = 'Isi belum bisa dibuka karena situs sedang diperbarui. Muat ulang dalam 1–2 menit.'; } }
        else if (p) p.textContent = 'Isi belum bisa dimuat (koneksi terputus?). Muat ulang halaman untuk mencoba lagi.';
      }));
    });
    // hints of a problem page (in the same latihan.json as its statement)
    var hb = $('[data-paid-hints]');
    if (hb && hintKey && allowed(2)) {
      jobs.push(fetchSrc(hintKey.src).then(function (data) {
        var hints = (data[hintKey.key] || {}).hints || [];
        if (!hints.length) return;
        var list = $('[data-paid-hint-list]', hb), btn = $('[data-paid-next-hint]', hb), shown = 0;
        hints.forEach(function (h, i) {
          var d = document.createElement('div');
          d.className = 'hint-item'; d.hidden = true;
          d.innerHTML = '<div class="petunjuk"><span class="petunjuk-label">Petunjuk ' + (i + 1) + '.</span> ' + h.replace(/\{\{ROOT\}\}/g, ROOT) + '</div>';
          list.appendChild(d);
        });
        hb.hidden = false;
        btn.addEventListener('click', function () {
          if (shown < hints.length) list.children[shown++].hidden = false;
          btn.textContent = shown < hints.length ? 'Buka petunjuk ' + (shown + 1) + ' dari ' + hints.length : 'Semua petunjuk sudah dibuka';
          btn.disabled = shown >= hints.length;
        });
      }, function () {}));
    }
    // print pages: hints of paid problems
    $all('[data-paid-hint-of]').forEach(function (x) {
      if (!allowed(2)) return;
      jobs.push(fetchSrc(x.getAttribute('data-src')).then(function (data) {
        var hints = (data[x.getAttribute('data-paid-hint-of')] || {}).hints || [];
        if (!hints.length) return;
        x.querySelector('[data-hint-body]').innerHTML = hints.map(function (h, k) { return '<p>' + (hints.length > 1 ? '<strong>(' + (k + 1) + ')</strong> ' : '') + h.replace(/\{\{ROOT\}\}/g, ROOT) + '</p>'; }).join('');
        x.hidden = false;
      }, function () {}));
    });
    return Promise.all(jobs);
  }

  // ---------------------------------------------------------------- PDF with watermark
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function loadScript(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = no;
      document.head.appendChild(s);
    });
  }
  // the stamping itself in the page (when a worker cannot run)
  function stampHere(bytes, a) {
    return Promise.all([window.PDFLib ? null : loadScript(ROOT + 'assets/vendor/pdf-lib.min.js'), window.PBTanda ? null : loadScript(ROOT + 'assets/js/pdf-tanda.js')])
      .then(function () { return window.PBTanda.stamp(window.PDFLib, bytes, a, today()); });
  }
  // stamp the owner's name on every page, in a Web Worker (assets/js/pdf-tanda.js)
  function watermark(bytes, a) {
    var who = { nama: a.nama, sekolah: a.sekolah, email: a.email, id: a.id };
    return new Promise(function (ok, no) {
      var w;
      try { w = new Worker(ROOT + 'assets/js/pdf-tanda.js'); } catch (e) { no(e); return; }
      var lib = new URL(ROOT + 'assets/vendor/pdf-lib.min.js', location.href).href;
      w.onmessage = function (ev) { w.terminate(); if (ev.data.error) no(new Error(ev.data.error)); else ok(new Uint8Array(ev.data.pdf)); };
      w.onerror = function (e) { w.terminate(); e.preventDefault && e.preventDefault(); no(new Error(e.message || 'worker')); };
      var copy = bytes.slice(0);
      w.postMessage({ lib: lib, pdf: copy, who: who, today: today() }, [copy]);
    }).catch(function () { return stampHere(new Uint8Array(bytes), who); });
  }
  function bindPdfButtons() {
    $all('[data-pdf-src]').forEach(function (b) {
      var k = Number(b.getAttribute('data-kelas'));
      var a = Akun.get();
      if (b.hasAttribute('data-only-allowed')) b.hidden = !allowed(k);
      b.addEventListener('click', function () {
        if (!Akun.get()) { location.href = ROOT + 'login.html?next=' + encodeURIComponent(location.pathname); return; }
        if (!allowed(k)) { location.href = ROOT + 'beli.html?kelas=' + k; return; }
        a = Akun.get();
        var label = b.textContent;
        b.disabled = true; b.textContent = 'Mengunduh…';
        var openPdf = function () {
          return Promise.all([Akun.key(k === 1 ? 'k1' : 'k2'), fetch(b.getAttribute('data-pdf-src'), { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(function (e) { e.stage = 'net'; throw e; })])
            .then(function (res) {
              var buf = new Uint8Array(res[1]);
              return crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12), additionalData: new TextEncoder().encode(b.getAttribute('data-aad')) }, res[0], buf.slice(12));
            });
        };
        openPdf()
          .catch(function (e) {
            if (!e || e.name !== 'OperationError') throw e;
            // keys from an older build: take the newest ones and try once more
            return Akun.recover().then(function (again) { if (!again) throw e; a = Akun.get(); return openPdf(); });
          })
          .then(function (pdf) { b.textContent = 'Memberi nama di setiap halaman…'; return watermark(pdf, a); })
          .then(function (pdf) {
            var name = b.getAttribute('data-filename') || 'buku.pdf';
            var url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
            var link = document.createElement('a'); link.href = url; link.download = name;
            document.body.appendChild(link); link.click(); link.remove();
            // some browsers (Safari, or a download that took long) ignore the automatic
            // click: leave a link the reader can press themselves
            var keep = b.parentNode.querySelector('[data-pdf-siap]');
            if (!keep) { keep = document.createElement('a'); keep.className = 'btn btn-ghost pdf-siap'; keep.setAttribute('data-pdf-siap', ''); b.parentNode.insertBefore(keep, b.nextSibling); }
            if (keep.href && /^blob:/.test(keep.href)) URL.revokeObjectURL(keep.href);
            keep.href = url; keep.download = name; keep.textContent = 'Simpan PDF (' + Math.round(pdf.byteLength / 1048576 * 10) / 10 + ' MB)';
            b.textContent = label;
          }, function (e) {
            if (!Akun.get()) b.textContent = 'Sesi berakhir. Masuk lagi.';
            else if (e && e.name === 'OperationError') { Akun.stale(); b.textContent = 'Situs sedang diperbarui. Coba lagi dalam 1–2 menit.'; }
            else if (e && e.stage === 'net') b.textContent = 'Gagal mengunduh (koneksi?). Coba lagi.';
            else { b.textContent = 'Gagal menyiapkan PDF. Coba lagi.'; if (window.console) console.error('PDF:', e); }
          })
          .then(function () { b.disabled = false; });
      });
    });
  }

  // ---------------------------------------------------------------- account page
  function accountPage() {
    var box = $('[data-akun-status]');
    if (!box) return;
    var a = Akun.get();
    $all('[data-akun-in]').forEach(function (x) { x.hidden = !a; });
    $all('[data-akun-out]').forEach(function (x) { x.hidden = !!a; });
    if (!a) return;
    var rows = [['Nama', a.nama], ['Sekolah', a.sekolah], ['Email', a.email], ['Nama pengguna', a.server ? '' : a.u], ['Kelas', a.peran === 'guru' ? 'Guru (Kelas 1)' : (NAMA[a.kelas] || 'Anggota (gratis)') + (a.sampai ? ', sampai ' + new Date(a.sampai).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '')], ['ID tanda air', a.id]]
      .filter(function (r) { return r[1]; });
    box.innerHTML = '<dl class="akun-dl">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      '<p class="muted">' + (!a.kelas ? 'Bank soal, solusinya, dan kontes terbuka untukmu.' : a.kelas === 1 ? 'Anda dapat membuka materi, soal, petunjuk, jawaban, dan penyelesaian.' : 'Anda dapat membuka materi, soal, dan petunjuk. Jawaban dan penyelesaian ada di Kelas 1.') + '</p>';
  }

  // ---------------------------------------------------------------- order form
  function rupiah(n) { return 'Rp' + Number(n).toLocaleString('id-ID'); }
  function copyText(t, btn) {
    var done = function () { if (!btn) return; var o = btn.textContent; btn.textContent = 'Tersalin ✓'; setTimeout(function () { btn.textContent = o; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(done, function () { fallback(); });
    fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      ta.remove();
    }
  }
  function buyPage() {
    var form = $('[data-beli-form]');
    if (!form) return;
    var cfg = JSON.parse($('[data-beli-config]').textContent);
    var out = $('[data-beli-hasil]');
    var radios = $all('input[name="kelas"]');
    var steps = $all('[data-langkah] li');
    var SAVE = 'pb.beli';
    var message = '';
    function step(n) { steps.forEach(function (li, i) { li.className = i < n ? 'selesai' : i === n ? 'aktif' : ''; }); }
    function kelas() { var r = radios.filter(function (x) { return x.checked; })[0]; return r ? r.value : ''; }
    function showKelas() {
      var k = kelas();
      $all('[data-kartu]').forEach(function (c) { c.classList.toggle('dipilih', c.getAttribute('data-kartu') === k); });
      $('[data-r-kelas]').textContent = k ? NAMA[k] + (k === '1' ? ' (guru, dengan penyelesaian)' : ' (siswa)') : 'Belum memilih kelas';
      $('[data-r-harga]').textContent = k ? rupiah(cfg.harga[k]) : '–';
      if (k) $('[data-err-kelas]').hidden = true;
      if (out.hidden) step(k ? 1 : 0);
    }
    // keep what was typed (a reload or a trip to WhatsApp does not lose it)
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(SAVE) || '{}') || {}; } catch (e) {}
    ['nama', 'email', 'wa', 'sekolah', 'kota', 'peran', 'catatan'].forEach(function (n) { if (saved[n] && form.elements[n]) form.elements[n].value = saved[n]; });
    var q = new URLSearchParams(location.search).get('kelas') || saved.kelas;
    radios.forEach(function (r) { r.checked = r.value === q; });
    function keep() {
      var d = { kelas: kelas() };
      ['nama', 'email', 'wa', 'sekolah', 'kota', 'peran', 'catatan'].forEach(function (n) { d[n] = form.elements[n].value; });
      try { localStorage.setItem(SAVE, JSON.stringify(d)); } catch (e) {}
    }
    form.addEventListener('input', keep);
    radios.forEach(function (r) {
      r.addEventListener('change', function () {
        showKelas(); keep();
        if (window.innerWidth < 900 || !form.nama.value) $('#data').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
    showKelas();

    // signed-in readers: say what they already have
    var me = Akun.get(), sudah = $('[data-beli-sudah]');
    if (me && sudah) {
      sudah.hidden = false;
      sudah.innerHTML = 'Anda sudah masuk sebagai <strong>' + esc(me.nama || me.u) + '</strong> (' + esc(Akun.label()) + ').' +
        (me.kelas === 1 ? ' Akun Anda sudah membuka semua isi buku. <a href="' + ROOT + 'akun.html">Buka akun</a>' : ' Ingin naik ke Kelas 1? Pilih Kelas 1 dan tulis nama pengguna Anda di catatan.');
    }

    function check(input, ok) {
      var err = input.parentNode.querySelector('.beli-err');
      input.classList.toggle('salah', !ok);
      input.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (err) err.hidden = ok;
      return ok;
    }
    function waDigits(v) { var d = String(v).replace(/\D/g, ''); return d.indexOf('62') === 0 ? '0' + d.slice(2) : d; }
    var RULE = {
      nama: function (v) { return v.trim().length >= 3; },
      email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()); },
      wa: function (v) { return /^08\d{7,12}$/.test(waDigits(v)); },
      sekolah: function (v) { return v.trim().length >= 2; },
      kota: function (v) { return v.trim().length >= 2; },
    };
    function validate() {
      var f = form.elements, ok = true, first = null;
      Object.keys(RULE).forEach(function (n) { if (!check(f[n], RULE[n](f[n].value))) { ok = false; first = first || f[n]; } });
      if (!kelas()) { ok = false; $('[data-err-kelas]').hidden = false; first = first || $('#pilih'); }
      if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (first.focus) setTimeout(function () { first.focus({ preventScroll: true }); }, 300); }
      return ok;
    }
    // a field marked wrong is checked again while typing (only that field, without scrolling)
    Object.keys(RULE).forEach(function (n) {
      var el = form.elements[n];
      el.addEventListener('input', function () { if (el.classList.contains('salah')) check(el, RULE[n](el.value)); });
    });

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!validate()) return;
      var f = form.elements;
      var k = kelas();
      var harga = cfg.harga[k];
      var rek = cfg.rekening;
      var lines = [
        'Halo, saya ingin membeli buku "' + cfg.buku + '".',
        '',
        'Kelas: ' + NAMA[k] + ' (' + (k === '1' ? 'guru, dengan jawaban dan penyelesaian' : 'siswa, tanpa penyelesaian') + '), ' + rupiah(harga) + ', seumur hidup',
        'Nama lengkap: ' + f.nama.value.trim(),
        'Email: ' + f.email.value.trim(),
        'No. WhatsApp: ' + waDigits(f.wa.value),
        'Sekolah / lembaga: ' + f.sekolah.value.trim(),
        'Kota / provinsi: ' + f.kota.value.trim(),
        'Saya: ' + f.peran.value,
      ];
      if (me) lines.push('Akun sekarang: ' + (me.u || '') + ' (' + Akun.label() + ')');
      if (f.catatan.value.trim()) lines.push('Catatan: ' + f.catatan.value.trim());
      lines.push('', 'Sudah transfer ' + rupiah(harga) + ' ke ' + rek.bank + ' ' + rek.nomor + ' a.n. ' + rek.nama + '. Bukti transfer saya lampirkan.');
      message = lines.join('\n');
      out.hidden = false;
      $('[data-beli-harga]', out).textContent = rupiah(harga);
      $('[data-salin-harga]', out).setAttribute('data-nilai', String(harga));
      $('[data-beli-wa]', out).href = 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent(message);
      step(2);
      out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('[data-beli-wa]', out).addEventListener('click', function () { step(3); });
    $('[data-salin-pesan]', out).addEventListener('click', function (ev) { copyText(message, ev.currentTarget); });
    $('[data-salin-harga]', out).addEventListener('click', function (ev) { copyText(ev.currentTarget.getAttribute('data-nilai') || '', ev.currentTarget); });
    $('[data-ubah]', out).addEventListener('click', function () { out.hidden = true; showKelas(); $('#data').scrollIntoView({ behavior: 'smooth' }); });
    $all('[data-salin]').forEach(function (b) { b.addEventListener('click', function () { copyText(b.getAttribute('data-salin'), b); }); });
  }

  function updateNav() {
    var a = Akun.get();
    $all('[data-beli-nav]').forEach(function (x) { x.hidden = !!(a && a.kelas === 1); });
  }

  updateNav();
  accountPage();
  buyPage();
  bindPdfButtons();
  window.PBKelas = { ready: fillPlaceholders() };
})();

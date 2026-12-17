// Paid book classes: accounts (Supabase Auth), the buyer's class, and the paid content.
// Loaded only when site.yml has jual.aktif: true (see scripts/lib/kelas.js).
//
// Placeholders  <div class="kunci-kelas" data-kelas="2" data-src="kelas-2/bab/latihan.json" data-key="soal-1-1" data-field="statement">
// are replaced by the content from the private bucket "buku" when the buyer's class allows it.
// Supabase decides that (storage policy "buku sesuai kelas"); this script only asks.
(function () {
  'use strict';
  var body = document.body;
  var ROOT = body.getAttribute('data-root') || '';
  var URL_ = body.getAttribute('data-sb-url'), KEY = body.getAttribute('data-sb-key');
  var NAMA = { 1: 'Kelas 1', 2: 'Kelas 2', 3: 'Kelas 3' };
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rupiah(n) { return 'Rp' + Number(n).toLocaleString('id-ID'); }

  if (!URL_ || !KEY || !window.supabase) {
    $all('.kunci-kelas').forEach(function (el) { el.querySelector('p') && (el.querySelector('p').textContent = 'Penjualan kelas belum diatur (site.yml: jual.supabase_url).'); });
    return;
  }
  var sb = window.supabase.createClient(URL_, KEY);
  var state = { user: null, kelas: null };

  function refreshState() {
    return sb.auth.getSession().then(function (r) {
      state.user = r.data.session ? r.data.session.user : null;
      if (!state.user) { state.kelas = null; return state; }
      return sb.rpc('kelas_saya').then(function (k) { state.kelas = k.data || null; return state; });
    });
  }

  // ---------------------------------------------------------------- paid content
  var cache = {};
  function fetchSrc(src) {
    if (!cache[src]) {
      cache[src] = sb.storage.from('buku').download(src).then(function (r) {
        if (r.error) throw r.error;
        return r.data.text();
      }).then(function (t) { return /\.json$/.test(src) ? JSON.parse(t) : t; });
    }
    return cache[src];
  }
  function fill(el, html) {
    var div = document.createElement('div');
    div.innerHTML = String(html || '').replace(/\{\{ROOT\}\}/g, ROOT);
    el.replaceWith.apply(el, Array.prototype.slice.call(div.childNodes));
  }
  function lockedText(k) {
    if (!state.user) return 'Masuk atau beli ' + NAMA[k] + ' untuk membuka isi ini.';
    if (!state.kelas) return 'Akun Anda belum punya kelas. Beli ' + NAMA[k] + (k > 1 ? ' atau kelas yang lebih lengkap' : '') + ' untuk membuka isi ini.';
    return 'Isi ini untuk ' + NAMA[k] + (k > 1 ? ' ke atas' : '') + '. Anda pemilik ' + NAMA[state.kelas] + '; naik kelas cukup bayar selisihnya.';
  }
  function fillPlaceholders() {
    var hintKey = null;
    $all('.kunci-kelas[data-src]').forEach(function (el) {
      var k = Number(el.getAttribute('data-kelas'));
      var src = el.getAttribute('data-src'), key = el.getAttribute('data-key'), field = el.getAttribute('data-field');
      if (field === 'statement' && !hintKey) hintKey = { src: src, key: key };
      var p = el.querySelector('p');
      if (!state.kelas || state.kelas > k) {
        if (p) p.innerHTML = '<strong>' + esc(lockedText(k)) + '</strong> <a href="' + ROOT + 'akun.html">' + (state.user ? 'Lihat kelas' : 'Masuk atau beli') + ' ›</a>';
        return;
      }
      fetchSrc(src).then(function (data) {
        var html = data;
        if (key) { var x = data[key]; html = field ? x && x[field] : x; }
        if (html === undefined || html === null) html = field ? '' : '<p><em>Belum ada isinya.</em></p>';
        fill(el, html);
      }, function () { if (p) p.textContent = 'Isi tidak bisa dimuat. Coba muat ulang halaman.'; });
    });
    // hints of a problem page (in the same latihan.json as its statement)
    var hb = $('[data-paid-hints]');
    if (hb && hintKey && state.kelas && state.kelas <= 2) {
      fetchSrc(hintKey.src).then(function (data) {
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
      });
    }
    // PDF editions
    $all('[data-pdf-src]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = Number(b.getAttribute('data-kelas'));
        if (!state.kelas || state.kelas > k) { location.href = ROOT + 'akun.html'; return; }
        sb.storage.from('buku').createSignedUrl(b.getAttribute('data-pdf-src'), 120, { download: true }).then(function (r) {
          if (r.error) { alert('PDF tidak bisa diunduh: ' + r.error.message); return; }
          location.href = r.data.signedUrl;
        });
      });
    });
  }

  function updateNav() {
    var a = $('[data-akun-nav]');
    if (a) a.textContent = state.user ? (state.kelas ? NAMA[state.kelas] : 'Akun') : 'Masuk';
  }

  // ---------------------------------------------------------------- account page
  function accountPage() {
    var status = $('[data-akun-status]');
    if (!status) return;
    var masuk = $('[data-akun-masuk]'), form = $('[data-akun-form]'), msg = $('[data-akun-msg]');
    var produkEl = $('[data-akun-produk]'), riwayat = $('[data-akun-riwayat]'), pesananEl = $('[data-akun-pesanan]');
    var params = new URLSearchParams(location.search);

    function drawStatus() {
      if (!state.user) { status.innerHTML = '<p>Anda belum masuk.</p>'; masuk.hidden = false; riwayat.hidden = true; return; }
      masuk.hidden = true;
      status.innerHTML = '<p>Masuk sebagai <strong>' + esc(state.user.email) + '</strong>. ' +
        (state.kelas ? 'Kelas Anda: <strong>' + NAMA[state.kelas] + '</strong>.' : 'Belum punya kelas.') +
        ' <button type="button" class="linklike" data-keluar>Keluar</button></p>';
      $('[data-keluar]', status).addEventListener('click', function () { sb.auth.signOut().then(function () { location.reload(); }); });
      sb.from('pesanan').select('id, kelas, harga, status, dibuat, redirect_url').order('dibuat', { ascending: false }).then(function (r) {
        var rows = r.data || [];
        riwayat.hidden = !rows.length;
        var label = { menunggu: 'menunggu pembayaran', lunas: 'lunas', gagal: 'gagal', kedaluwarsa: 'kedaluwarsa', dikembalikan: 'dana dikembalikan' };
        pesananEl.innerHTML = rows.map(function (o) {
          return '<li>' + new Date(o.dibuat).toLocaleString('id-ID') + ' · ' + NAMA[o.kelas] + ' · ' + rupiah(o.harga) + ' · <strong>' + label[o.status] + '</strong>' +
            (o.status === 'menunggu' && o.redirect_url ? ' · <a href="' + esc(o.redirect_url) + '">lanjutkan pembayaran</a>' : '') + '</li>';
        }).join('');
      });
    }
    function drawProducts() {
      sb.from('produk').select('*').eq('aktif', true).order('kelas').then(function (r) {
        var list = r.data || [];
        if (!list.length) { produkEl.innerHTML = '<p class="muted">Belum ada kelas yang dijual.</p>'; return; }
        var ownedPrice = state.kelas ? (list.filter(function (p) { return p.kelas === state.kelas; })[0] || {}).harga || 0 : 0;
        produkEl.innerHTML = '';
        list.forEach(function (p) {
          var owned = state.kelas && state.kelas <= p.kelas;
          var price = Math.max(0, p.harga - ownedPrice);
          var card = document.createElement('div');
          card.className = 'akun-card' + (owned ? ' owned' : '');
          card.innerHTML = '<h3>' + esc(p.nama) + '</h3><p>' + esc(p.isi) + '</p><p class="akun-harga">' +
            (p.harga > 0 ? (state.kelas && !owned && ownedPrice ? '<s>' + rupiah(p.harga) + '</s> ' + rupiah(price) + ' (naik kelas)' : rupiah(p.harga)) : 'Harga belum diatur') + '</p>';
          var b = document.createElement('button');
          b.className = 'btn';
          b.textContent = owned ? (state.kelas === p.kelas ? 'Kelas Anda' : 'Sudah termasuk') : 'Beli';
          b.disabled = owned || !(p.harga > 0);
          b.addEventListener('click', function () {
            if (!state.user) { masuk.scrollIntoView({ behavior: 'smooth' }); msg.textContent = 'Masuk atau daftar dulu, lalu pilih kelasnya.'; return; }
            b.disabled = true; b.textContent = 'Menyiapkan pembayaran…';
            sb.functions.invoke('buat-pesanan', { body: { kelas: p.kelas } }).then(function (res) {
              if (res.error || !res.data || !res.data.redirect_url) {
                var m = (res.data && res.data.error) || (res.error && res.error.message) || 'gagal';
                alert('Pembayaran belum bisa dibuat: ' + m);
                b.disabled = false; b.textContent = 'Beli';
                return;
              }
              location.href = res.data.redirect_url;
            });
          });
          card.appendChild(b);
          produkEl.appendChild(card);
        });
      });
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var aksi = ev.submitter ? ev.submitter.value : 'masuk';
      var email = form.email.value.trim(), pw = form.password.value;
      msg.textContent = '…';
      var p = aksi === 'tautan'
        ? sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.href.split('?')[0] } }).then(function (r) { if (!r.error) msg.textContent = 'Tautan masuk sudah dikirim ke ' + email + '.'; return r; })
        : aksi === 'daftar'
          ? sb.auth.signUp({ email: email, password: pw, options: { emailRedirectTo: location.href.split('?')[0] } }).then(function (r) { if (!r.error) msg.textContent = r.data.session ? 'Akun dibuat.' : 'Akun dibuat. Buka email Anda untuk konfirmasi, lalu masuk.'; return r; })
          : sb.auth.signInWithPassword({ email: email, password: pw });
      p.then(function (r) {
        if (r.error) { msg.textContent = r.error.message; return; }
        if (r.data && r.data.session) refreshState().then(render);
      });
    });
    function render() { updateNav(); drawStatus(); drawProducts(); }
    render();
    // back from the payment page: wait for the payment notification to arrive
    var id = params.get('pesanan') || params.get('order_id');
    if (id && state.user) {
      var tries = 0;
      status.insertAdjacentHTML('beforeend', '<p class="akun-wait" data-akun-wait>Memeriksa pembayaran…</p>');
      (function poll() {
        sb.from('pesanan').select('status, kelas').eq('id', id).maybeSingle().then(function (r) {
          var w = $('[data-akun-wait]');
          var st = r.data && r.data.status;
          if (st === 'lunas') { refreshState().then(render).then(function () { status.insertAdjacentHTML('beforeend', '<p class="akun-ok">Pembayaran diterima. ' + NAMA[r.data.kelas] + ' sudah aktif.</p>'); }); return; }
          if (st && st !== 'menunggu') { if (w) w.textContent = 'Pembayaran ' + st + '.'; return; }
          if (++tries > 40) { if (w) w.textContent = 'Pembayaran belum tercatat. Jika sudah membayar, muat ulang halaman ini beberapa menit lagi.'; return; }
          setTimeout(poll, 3000);
        });
      })();
    }
  }

  refreshState().then(function () {
    updateNav();
    fillPlaceholders();
    accountPage();
  });
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') refreshState().then(updateNav); });
})();

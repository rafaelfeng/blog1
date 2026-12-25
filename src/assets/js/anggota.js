// Pages of members (server.js, akun.js): the time limit for visitors, sign-up, password,
// account, book order, and the manager's page (kelola.html).
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun;
  if (!S || !Akun) return;
  var ROOT = document.body.getAttribute('data-root') || '';
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) { if (k === 'klik') x.addEventListener('click', sifat[k]); else x.setAttribute(k, sifat[k]); });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '') x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  function rupiah(n) { return 'Rp' + Number(n).toLocaleString('id-ID'); }
  function tanggal(ms, jam) { return new Date(ms).toLocaleString('id-ID', jam ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }); }
  // the page to go to afterwards, only of this site (akun.js)
  function tujuan() { return Akun.aman(new URLSearchParams(location.search).get('next')); }
  function sekarangJalur() { return encodeURIComponent(location.pathname + location.search + location.hash); }
  var PESAN = {
    net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', ramai: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.',
    habis: 'Sesimu berakhir. Masuk lagi.', masuk: 'Sesimu berakhir. Masuk lagi.',
    user_already_exists: 'Email ini sudah terdaftar. Masuk saja, atau pakai "Lupa kata sandi".', 'surel dipakai': 'Kotak email ini sudah punya akun, dengan penulisan yang sedikit berbeda. Satu email hanya untuk satu akun. Masuk dengan alamat yang dulu kamu pakai, atau hubungi kami.', email_exists: 'Email ini sudah terdaftar. Masuk saja, atau pakai "Lupa kata sandi".',
    weak_password: 'Kata sandi terlalu lemah. Pakai minimal 8 karakter.', same_password: 'Kata sandi baru harus berbeda dari yang lama.',
    email_address_invalid: 'Alamat email ini tidak diterima. Periksa penulisannya.', validation_failed: 'Alamat email belum benar.',
    signup_disabled: 'Pendaftaran sedang ditutup.', nama: 'Isi nama lengkap.', 'sudah punya': 'Akunmu sudah memiliki kelas ini.',
    'bukan pengelola': 'Akun ini bukan pengelola situs.', otp_expired: 'Kode atau tautan itu salah, sudah dipakai, atau kedaluwarsa. Minta yang baru.', over_email_send_rate_limit: 'Email baru saja dikirim. Tunggu satu menit sebelum meminta lagi.',
    email_address_not_authorized: 'Situs ini belum bisa mengirim email ke alamat itu. Hubungi kami lewat WhatsApp.', unexpected_failure: 'Email belum bisa dikirim. Coba lagi beberapa menit lagi.', 'tanpa email': 'Tulis dulu emailmu di bawah.',
    reauthentication_needed: 'Keluar dan masuk lagi dulu, lalu ganti kata sandi.',
  };
  function pesan(e) { return PESAN[e.kode] || 'Belum berhasil (' + (e.kode || e.message) + '). Coba lagi.'; }

  // ---------------------------------------------------------------- visitors
  // The time is counted in this browser, so clearing its data starts it again. It is an
  // invitation to sign up; what must stay closed (solutions, the book) is encrypted.
  (function () {
    var batas = Number(document.body.getAttribute('data-tamu')) * 60;
    if (!batas || Akun.get()) return;
    var KUNCI = 'pb.tamu', hari = new Date().toLocaleDateString('sv'), kini = 0;
    function baca() { try { var x = JSON.parse(localStorage.getItem(KUNCI) || '{}'); return x.hari === hari ? Number(x.detik) || 0 : 0; } catch (e) { return kini; } }
    function tulis(n) { kini = n; try { localStorage.setItem(KUNCI, JSON.stringify({ hari: hari, detik: n })); } catch (e) {} }
    var ajak = function (teks, kelas) { return el('a', teks, { 'class': kelas, href: ROOT + 'daftar.html?next=' + sekarangJalur() }); };
    var masuk = function () { return el('a', 'Masuk', { href: ROOT + 'login.html?next=' + sekarangJalur() }); };
    var sisa = el('strong'), pita = el('div', [el('span', ['Tanpa akun, sisa waktu melihat soal hari ini ', sisa, '.']), ajak('Daftar gratis', 'btn'), masuk()], { 'class': 'ag-pita no-print' });
    var timer;
    function tutup() {
      clearInterval(timer);
      pita.remove();
      window.PBGalat.layar({ jenis: 'waktu', isi: 'Daftar gratis untuk membuka seluruh bank soal tanpa batas waktu, melihat solusinya, dan ikut kontes. Tanpa akun, kamu bisa melihat soal lagi besok.',
        aksi: [{ teks: 'Daftar gratis', ke: ROOT + 'daftar.html?next=' + sekarangJalur() }, { teks: 'Masuk', ke: ROOT + 'login.html?next=' + sekarangJalur() }] });
    }
    function tampil(n) {
      if (n >= batas) return tutup();
      var s = batas - n;
      sisa.textContent = s > 60 ? Math.ceil(s / 60) + ' menit' : s + ' detik';
    }
    document.body.appendChild(pita);
    timer = setInterval(function () {
      if (document.hidden) return;
      if (Akun.get()) { clearInterval(timer); pita.remove(); return; } // logged in from another tab
      var n = baca() + 1;
      tulis(n); tampil(n);
    }, 1000);
    tampil(baca());
  })();

  // ---------------------------------------------------------------- forms
  $all('[data-bawa-next]').forEach(function (a) { if (tujuan()) a.href = a.getAttribute('href') + '?next=' + encodeURIComponent(new URLSearchParams(location.search).get('next')); });
  if ($('[data-habis]')) try { if (sessionStorage.getItem('pb.habis')) { sessionStorage.removeItem('pb.habis'); $('[data-habis]').hidden = false; } } catch (e) {}
  if ((!$('[data-habis]') || $('[data-habis]').hidden) && /\/kursus\//.test(tujuan() || '') && $('[data-untuk-kelas]')) $('[data-untuk-kelas]').hidden = false; // sent here by the gate of the course area
  // kirim(form) -> promise; the button is off meanwhile and errors are shown in the form
  function formulir(sel, kirim) {
    var f = $(sel);
    if (!f) return null;
    var kabar = $('[data-kabar]', f), tombol = $('button[type=submit]', f);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!f.reportValidity()) return;
      tombol.disabled = true; kabar.className = 'login-msg'; kabar.textContent = 'Sebentar…';
      kirim(f).then(function (t) { kabar.className = 'login-msg ok'; kabar.textContent = t || 'Tersimpan.'; }, function (e) {
        kabar.className = 'login-msg no'; kabar.textContent = pesan(e);
      }).then(function () { tombol.disabled = false; });
    });
    return f;
  }
  function data(f) { var d = {}; ['nama', 'peran', 'sekolah', 'provinsi', 'wa'].forEach(function (n) { d[n] = f.elements[n].value.trim(); }); d.peran = window.PBFokus.kePeran(d.peran); return d; }

  var daftar = formulir('[data-daftar]', function (f) {
    return S.daftar(f.email.value, f.sandi.value, data(f)).then(function (langsung) {
      if (!langsung) {
        try { localStorage.setItem('pb.konfirmasi', JSON.stringify({ email: f.email.value.trim(), next: new URLSearchParams(location.search).get('next') })); } catch (e) {}
        location.href = ROOT + 'konfirmasi.html';
        return 'Periksa emailmu.';
      }
      return Akun.ambilAnggota().then(function () { window.PBTujuan.pergi(tujuan(), true); return 'Akunmu siap. Menyiapkan halamanmu…'; });
    });
  });
  // tujuan.js comes after this file. An old account by user name may make one with an email here
  if (daftar && (Akun.get() || {}).server && S.ada()) document.addEventListener('DOMContentLoaded', function () { window.PBTujuan.pergi(tujuan(), true); });

  // sandi.html: ask for the email, or (from the link in it) type the new password
  if ($('[data-sandi]')) {
    var t = S.dariTautan(), hashSandi = new URLSearchParams(location.search).get('token_hash');
    if (t && t !== 'ok') $('[data-sandi-galat]').hidden = false;
    $('[data-sandi-baru]').hidden = t !== 'ok' && !hashSandi;
    $('[data-sandi-minta]').hidden = t === 'ok' || !!hashSandi;
  }
  // Links that a mail template sends to another page than intended (Site URL instead of ours)
  (function () {
    var h = location.hash, q = new URLSearchParams(h.slice(1)), di = /(konfirmasi|sandi)(\.html)?$/.test(location.pathname);
    if (di || !(q.get('access_token') || q.get('error_code'))) return;
    location.replace(ROOT + (q.get('type') === 'recovery' ? 'sandi.html' : 'konfirmasi.html') + h);
  })();

  // konfirmasi.html: "check your email", the link of the email, and a link that no longer works
  (function () {
    var k = $('[data-konfirmasi]');
    if (!k) return;
    var ingat = {}, q = new URLSearchParams(location.search), hash = q.get('token_hash');
    try { ingat = JSON.parse(localStorage.getItem('pb.konfirmasi') || '{}') || {}; } catch (e) {}
    function layar(n) { $all('[data-layar]', k).forEach(function (x) { x.hidden = x.getAttribute('data-layar') !== n; }); var h = $('[data-layar="' + n + '"] h1', k); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    function selesai() {
      return Akun.ambilAnggota().then(function () {
        try { localStorage.removeItem('pb.konfirmasi'); } catch (e) {}
        layar('siap');
        return window.PBTujuan.pergi(Akun.aman(ingat.next), true);
      });
    }
    function kadaluwarsa() { layar('habis'); }
    $all('[data-email]', k).forEach(function (x) { x.textContent = ingat.email || 'alamat yang kamu daftarkan'; });
    $all('input[name=email]', k).forEach(function (x) { x.value = ingat.email || ''; });
    if (Akun.get() && !hash && !location.hash) { layar('siap'); return; }
    var t = S.dariTautan();
    if (t === 'ok') { layar('tunggu'); selesai().catch(function (e) { layar('habis'); $('[data-layar="habis"] [data-kabar]', k).textContent = pesan(e); }); }
    else if (t || q.get('error_code')) kadaluwarsa();
    // Mail programs open links to check them. Only a press on the button uses this one up.
    else if (hash) layar('aktifkan');
    else { layar('periksa'); if (q.get('belum')) $('[data-belum]', k).hidden = false; }
    $('[data-aktifkan]', k).addEventListener('click', function (ev) {
      var b = ev.currentTarget, kabar = $('[data-layar="aktifkan"] [data-kabar]', k);
      b.disabled = true; kabar.className = 'login-msg'; kabar.textContent = 'Sebentar…';
      S.buktikan(q.get('type') === 'email' ? 'email' : 'signup', { token_hash: hash }).then(function () { history.replaceState(null, '', location.pathname); return selesai(); }).catch(function (e) {
        b.disabled = false;
        if (e.net || e.kode === 'ramai') { kabar.className = 'login-msg no'; kabar.textContent = pesan(e); } else kadaluwarsa();
      });
    });
    formulir('[data-kode]', function (f) {
      var email = (ingat.email || '').trim();
      if (!email) throw { kode: 'tanpa email' };
      return S.buktikan('signup', { email: email, token: f.kode.value.replace(/\D/g, '') }).then(selesai).then(function () { return 'Akunmu aktif.'; });
    });
    if (!ingat.email) $('[data-kode]', k).hidden = true;
    // one email a minute (the login server refuses more)
    $all('[data-ulang]', k).forEach(function (f, i) {
      f.setAttribute('data-ulang', i);
      formulir('[data-ulang="' + i + '"]', function () {
        var email = f.email.value.trim();
        return S.kirimUlang(email).then(function () {
          ingat.email = email;
          try { localStorage.setItem('pb.konfirmasi', JSON.stringify(ingat)); } catch (e) {}
          $all('[data-email]', k).forEach(function (x) { x.textContent = email; });
          $('[data-kode]', k).hidden = false;
          var b = $('button[type=submit]', f), n = 60, asal = b.textContent;
          setTimeout(function () { b.disabled = true; }, 0);
          var jam = setInterval(function () { n--; b.textContent = n > 0 ? 'Kirim lagi dalam ' + n + ' detik' : asal; if (n <= 0) { clearInterval(jam); b.disabled = false; } }, 1000);
          layar('periksa');
          return 'Email baru sudah dikirim ke ' + email + '. Tautan yang lama tidak berlaku lagi.';
        });
      });
    });
  })();

  // what the pages promise depends on whether Supabase confirms addresses by email
  if ($('[data-pakai-email], [data-tanpa-email]')) S.konfirmasi().then(function (ya) {
    $all('[data-pakai-email]').forEach(function (x) { x.hidden = !ya; });
    $all('[data-tanpa-email]').forEach(function (x) { x.hidden = ya; });
  }).catch(function () {});

  // the link of the email opens a new tab: the page they wanted is kept here meanwhile
  formulir('[data-lupa]', function (f) { return S.lupa(f.email.value).then(function () { try { localStorage.setItem('pb.lupa', new URLSearchParams(location.search).get('next') || ''); } catch (e) {} return 'Jika email itu terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Periksa juga folder spam.'; }); });
  formulir('[data-ganti]', function (f) {
    // the token of the email is used only now, so a mail program that opens the link does no harm
    var bukti = !hashSandi ? Promise.resolve() : S.buktikan('recovery', { token_hash: hashSandi }).then(function () { hashSandi = null; history.replaceState(null, '', location.pathname); }, function (e) {
      if (!e.net && e.kode !== 'ramai') { hashSandi = null; $('[data-sandi-galat]').hidden = false; $('[data-sandi-baru]').hidden = true; $('[data-sandi-minta]').hidden = false; }
      throw e;
    });
    return bukti.then(function () { return S.gantiSandi(f.sandi.value); }).then(Akun.ambilAnggota).then(function () {
      f.reset();
      if (!$('[data-sandi]')) return 'Kata sandi diganti.';
      var n = null;
      try { n = localStorage.getItem('pb.lupa'); localStorage.removeItem('pb.lupa'); } catch (e) {}
      window.PBTujuan.pergi(Akun.aman(n), false);
      return 'Kata sandi diganti. Menyiapkan halamanmu…';
    });
  });

  // the account page itself is in halaman-akun.js
  formulir('[data-profil]', function (f) { return S.rpc('simpan_profil', { p: data(f) }).then(Akun.ambilAnggota).then(function () { document.dispatchEvent(new Event('pb-akun')); return 'Tersimpan.'; }); });

  // ---------------------------------------------------------------- book order (beli.html)
  (function () {
    var f = $('[data-pesan-form]');
    if (!f) return;
    var cfg = JSON.parse($('[data-beli-config]').textContent), hasil = $('[data-beli-hasil]');
    var akun = Akun.get(), kelas = Akun.kelas(cfg.slug), kotak = $('[data-pesan-akun]'), kirim = $('[data-pesan-kirim]'), err = $('[data-pesan-err]');
    var radio = $all('input[name="kelas"]'), langkah = $all('[data-langkah] li'), teks = '';
    var NAMA = { 1: 'Kelas 1 (guru, dengan penyelesaian)', 2: 'Kelas 2 (siswa)' };
    function pilihan() { var r = radio.filter(function (x) { return x.checked; })[0]; return r ? r.value : ''; }
    function posisi(n) { langkah.forEach(function (li, i) { li.className = i < n ? 'selesai' : i === n ? 'aktif' : ''; }); }
    function salin(t, b) { navigator.clipboard.writeText(t).then(function () { var o = b.textContent; b.textContent = 'Tersalin ✓'; setTimeout(function () { b.textContent = o; }, 1600); }, function () {}); }
    function tampil() {
      var k = pilihan();
      $all('[data-kartu]').forEach(function (c) { c.classList.toggle('dipilih', c.getAttribute('data-kartu') === k); });
      $('[data-r-kelas]').textContent = k ? NAMA[k] : 'Belum memilih kelas';
      $('[data-r-harga]').textContent = k ? rupiah(cfg.harga[k]) : '–';
      if (k) $('[data-err-kelas]') && ($('[data-err-kelas]').hidden = true);
      if (hasil.hidden) posisi(akun ? 1 : 0);
    }
    var awal = new URLSearchParams(location.search).get('kelas');
    radio.forEach(function (r) { r.checked = r.value === awal; r.addEventListener('change', function () { hasil.hidden = true; tampil(); }); });
    if (!akun) {
      kotak.replaceChildren(el('p', 'Keanggotaan buku menempel pada akunmu. Daftar dulu (gratis), lalu kamu kembali ke halaman ini.'),
        el('p', [el('a', 'Daftar gratis', { 'class': 'btn', href: 'daftar.html?next=' + sekarangJalur() }), el('a', 'Masuk', { 'class': 'btn btn-ghost', href: 'login.html?next=' + sekarangJalur() })], { 'class': 'akun-actions' }));
    } else if (!akun.server) {
      kotak.replaceChildren(el('p', 'Kamu masuk dengan akun lama (' + (akun.nama || akun.u) + '). Untuk membeli buku ini atau naik kelas, hubungi kami lewat WhatsApp.'));
    } else {
      kotak.replaceChildren(el('p', ['Masuk sebagai ', el('strong', akun.nama), ' (' + akun.email + '). Nama, sekolah, dan email ini dicetak pada setiap halaman PDF. ', el('a', 'Ubah data', { href: 'akun.html' })]),
        kelas ? el('p', 'Akunmu sudah ' + NAMA[kelas] + '.' + (kelas === 2 ? ' Kamu bisa naik ke Kelas 1.' : ''), { 'class': 'muted' }) : '');
      kirim.hidden = kelas === 1;
      radio.forEach(function (r) { if (kelas && Number(r.value) >= kelas) { r.disabled = true; r.checked = false; } });
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (kirim.hidden || kirim.disabled) return;
      err.hidden = true;
      if (!pilihan()) { err.textContent = 'Pilih kelas di atas dulu.'; err.hidden = false; return; }
      kirim.disabled = true;
      S.rpc('pesan_kelas', { kelas: Number(pilihan()), slug_buku: cfg.slug }).then(function (p) {
        teks = ['Halo, saya ingin menjadi anggota buku "' + cfg.buku + '".', '', 'Pesanan nomor: ' + p.no, 'Kelas: ' + NAMA[p.kelas] + ', ' + rupiah(p.harga), 'Nama: ' + akun.nama, 'Email akun: ' + akun.email, '',
          'Sudah transfer ' + rupiah(p.harga) + ' ke ' + cfg.rekening.bank + ' ' + cfg.rekening.nomor + ' a.n. ' + cfg.rekening.nama + '. Bukti transfer saya lampirkan.'].join('\n');
        hasil.hidden = false;
        $('[data-beli-harga]').textContent = rupiah(p.harga);
        $('[data-salin-harga]').onclick = function (e) { salin(String(p.harga), e.currentTarget); };
        $('[data-beli-unggah]').href = ROOT + 'bayar.html?untuk=buku-' + p.no;
        $('[data-beli-wa]').href = 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent(teks);
        posisi(2);
        hasil.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(function (e) { err.textContent = pesan(e); err.hidden = false; }).then(function () { kirim.disabled = false; });
    });
    $all('[data-beli-wa], [data-beli-unggah]').forEach(function (b) { b.addEventListener('click', function () { posisi(3); }); });
    $('[data-salin-pesan]').addEventListener('click', function (e) { salin(teks, e.currentTarget); });
    $('[data-ubah]').addEventListener('click', function () { hasil.hidden = true; tampil(); $('#pilih').scrollIntoView({ behavior: 'smooth' }); });
    $all('[data-salin]').forEach(function (b) { b.addEventListener('click', function () { salin(b.getAttribute('data-salin'), b); }); });
    tampil();
  })();

  // ---------------------------------------------------------------- manager
  (function () {
    var k = $('[data-kelola]');
    if (!k) return;
    var kabar = $('[data-kabar]', k), mulai = 0, tunda, buku = [];
    function gagal(e) { kabar.className = 'login-msg no'; kabar.textContent = pesan(e); }
    function lapor(t) { kabar.className = 'login-msg ok'; kabar.textContent = t; }
    function nomorWa(s) { var d = String(s || '').replace(/\D/g, ''); return d.charAt(0) === '0' ? '62' + d.slice(1) : d; }
    function wa(x, teks, label) { return nomorWa(x.wa) ? el('a', label || 'WhatsApp', { href: 'https://wa.me/' + nomorWa(x.wa) + '?text=' + encodeURIComponent(teks), target: '_blank', rel: 'noopener' }) : ''; }
    function tombol(t, f, ghost) { return el('button', t, { type: 'button', 'class': 'btn' + (ghost ? ' btn-ghost' : ''), klik: f }); }
    // asks once more on the button itself before doing something that matters
    function yakin(t, f) {
      var b = tombol(t, function () {
        if (b.dataset.yakin) { b.disabled = true; f().catch(gagal).then(function () { b.disabled = false; delete b.dataset.yakin; b.textContent = t; }); return; }
        b.dataset.yakin = 1; b.textContent = 'Yakin? ' + t;
        setTimeout(function () { if (!b.disabled) { delete b.dataset.yakin; b.textContent = t; } }, 5000);
      }, true);
      return b;
    }
    function tabel(kepala, baris, kosong) {
      if (!baris.length) return el('p', kosong, { 'class': 'muted' });
      return el('div', el('table', [el('thead', el('tr', kepala.map(function (h) { return el('th', h, { scope: 'col' }); }))), el('tbody', baris.map(function (b) { return el('tr', b.map(function (c, i) { return el('td', c, { 'data-judul': kepala[i] }); })); }))]), { 'class': 'ag-tabel' });
    }
    function judul(slug) { var b = buku.filter(function (x) { return x.slug === slug; })[0]; return b ? b.judul : slug; }
    function siapa(x) { return [el('strong', x.nama), el('br'), x.email, x.sekolah ? el('br') : '', x.sekolah]; }
    function setKelas(x, slug, n, sampai) {
      return S.rpc('kelola_kelas', { anggota: x.id, kelas: n, sampai: sampai || null, slug_buku: slug }).then(function () { lapor(x.nama + (n ? ' sekarang Kelas ' + n : ' tidak lagi memiliki buku') + ' (' + judul(slug) + ').'); return muat(); });
    }
    function anggota(x) {
      var kelas = el('select', [['', 'Tanpa buku'], ['2', 'Kelas 2'], ['1', 'Kelas 1']].map(function (o) { return el('option', o[1], { value: o[0] }); }), { 'aria-label': 'Kelas ' + x.nama });
      var pilihBuku = el('select', buku.map(function (b) { return el('option', b.judul, { value: b.slug }); }), { 'aria-label': 'Buku ' + x.nama });
      var sampai = el('input', null, { type: 'date', 'aria-label': 'Berlaku sampai (kosong = seumur hidup)', title: 'Kosong = seumur hidup' });
      // the chosen book's membership; starts at a book that this member has
      var tampilBuku = function () {
        var p = x.punya[pilihBuku.value] || {};
        kelas.value = p.kelas || '';
        sampai.value = p.sampai ? new Date(p.sampai).toLocaleDateString('sv') : '';
      };
      pilihBuku.value = Object.keys(x.punya)[0] || (buku[0] || {}).slug || '';
      pilihBuku.hidden = buku.length < 2;
      pilihBuku.addEventListener('change', tampilBuku);
      tampilBuku();
      var simpan = tombol('Simpan', function () { setKelas(x, pilihBuku.value, Number(kelas.value) || null, sampai.value ? new Date(sampai.value + 'T23:59:59').toISOString() : null).catch(gagal); }, true);
      var sandi = yakin('Sandi baru', function () {
        return S.rpc('kelola_sandi', { anggota: x.id }).then(function (p) {
          sel.replaceChildren(el('code', p), el('br'), wa(x, 'Halo ' + x.nama + ', kata sandi barumu: ' + p + '\nMasuk dengan email ' + x.email + ', lalu ganti kata sandinya di halaman Akun.', 'Kirim lewat WhatsApp'));
          lapor('Kata sandi baru untuk ' + x.nama + ' hanya tampil sekali. Kirimkan kepada pemiliknya.');
        });
      });
      var sel = el('div', sandi);
      return [siapa(x), [window.PBFokus.namaPeran(x.peran), x.provinsi].filter(Boolean).join(', '), tanggal(x.dibuat), el('div', [pilihBuku, kelas, sampai, simpan], { 'class': 'ag-atur' }), el('div', [wa(x, 'Halo ' + x.nama + ', '), sel])];
    }
    function muat() {
      return S.rpc('kelola_anggota', { cari: $('[data-cari]').value, mulai: mulai }).then(function (d) {
        buku = d.buku;
        $('[data-isi]').hidden = false;
        $('[data-jumlah]').textContent = d.jumlah.toLocaleString('id-ID') + ' anggota terdaftar.';
        $('[data-daftar-pesanan]').replaceChildren(tabel(['Nomor', 'Pemesan', 'Pesanan', 'Tanggal', ''], d.pesanan.map(function (p) {
          return [p.no, siapa(p), judul(p.buku) + ', Kelas ' + p.kelas + ', ' + rupiah(p.harga), tanggal(p.dibuat, true), el('div', [
            el('a', 'Periksa pembayaran', { 'class': 'btn', href: 'kelola-bayar.html?catat=buku-' + p.no }),
            yakin('Batalkan', function () { return S.rpc('kelola_batal', { pesanan: p.no }).then(muat); }), wa(p, 'Halo ' + p.nama + ', tentang pesanan nomor ' + p.no + ': ')], { 'class': 'ag-atur' })];
        }), 'Tidak ada pesanan yang menunggu.'));
        // two accounts of one mailbox, from before that was refused (situs.jaga_surel)
        var kembar = d.kembar || [];
        $('[data-kembar]').hidden = !kembar.length;
        $('[data-daftar-kembar]').replaceChildren(tabel(['Akun', 'Terdaftar', 'Isi', ''], kembar.reduce(function (L, g) { return L.concat(g); }, []).map(function (x) {
          return [siapa(x), tanggal(x.dibuat), x.buku + ' buku, ' + x.kontes + ' kontes', wa(x, 'Halo ' + x.nama + ', emailmu dipakai di lebih dari satu akun. Akun mana yang ingin kamu pakai?')];
        }), ''));
        $('[data-daftar-anggota]').replaceChildren(tabel(['Anggota', 'Data', 'Terdaftar', 'Buku', ''], d.anggota.map(anggota), 'Tidak ada anggota yang cocok.'));
        $('[data-sebelum]').hidden = !mulai; $('[data-sesudah]').hidden = d.anggota.length < 50;
      });
    }
    $('[data-cari]').addEventListener('input', function () { clearTimeout(tunda); tunda = setTimeout(function () { mulai = 0; muat().catch(gagal); }, 350); });
    $('[data-sebelum]').addEventListener('click', function () { mulai = Math.max(0, mulai - 50); muat().catch(gagal); });
    $('[data-sesudah]').addEventListener('click', function () { mulai += 50; muat().catch(gagal); });
    if (!S.ada()) { location.replace('login.html?next=' + sekarangJalur()); return; }
    muat().then(function () { kabar.textContent = ''; }).catch(gagal);
  })();
})();

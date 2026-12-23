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
  // same rule as the login form: only paths of this site
  function tujuan() { var n = new URLSearchParams(location.search).get('next'); return n && /^\/(?![\/\\])/.test(n) ? n : null; }
  function sekarangJalur() { return encodeURIComponent(location.pathname + location.search + location.hash); }
  var PESAN = {
    net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', ramai: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.',
    habis: 'Sesimu berakhir. Masuk lagi.', masuk: 'Sesimu berakhir. Masuk lagi.',
    user_already_exists: 'Email ini sudah terdaftar. Masuk saja, atau pakai "Lupa kata sandi".', email_exists: 'Email ini sudah terdaftar. Masuk saja, atau pakai "Lupa kata sandi".',
    weak_password: 'Kata sandi terlalu lemah. Pakai minimal 8 karakter.', same_password: 'Kata sandi baru harus berbeda dari yang lama.',
    email_address_invalid: 'Alamat email ini tidak diterima. Periksa penulisannya.', validation_failed: 'Alamat email belum benar.',
    signup_disabled: 'Pendaftaran sedang ditutup.', nama: 'Isi nama lengkap.', 'sudah punya': 'Akunmu sudah memiliki kelas ini.',
    'bukan pengelola': 'Akun ini bukan pengelola situs.', reauthentication_needed: 'Keluar dan masuk lagi dulu, lalu ganti kata sandi.',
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
      var judul = el('h1', 'Waktu melihat tanpa akun sudah habis', { tabindex: '-1' });
      var m = $('main');
      m.className = 'container';
      m.replaceChildren(el('section', [judul,
        el('p', 'Daftar gratis untuk membuka seluruh bank soal tanpa batas waktu, melihat solusinya, dan ikut kontes. Tanpa akun, kamu bisa melihat soal lagi besok.'),
        el('p', [ajak('Daftar gratis', 'btn'), masuk()], { 'class': 'akun-actions' })], { 'class': 'login-card' }));
      document.body.classList.remove('print-view');
      judul.focus({ preventScroll: true }); window.scrollTo(0, 0);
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
  $all('[data-bawa-next]').forEach(function (a) { if (tujuan()) a.href = a.getAttribute('href') + '?next=' + encodeURIComponent(tujuan()); });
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
  function data(f) { var d = {}; ['nama', 'peran', 'sekolah', 'provinsi', 'wa'].forEach(function (n) { d[n] = f.elements[n].value.trim(); }); return d; }

  var daftar = formulir('[data-daftar]', function (f) {
    return S.daftar(f.email.value, f.sandi.value, data(f)).then(function (langsung) {
      if (!langsung) return 'Hampir selesai. Buka tautan konfirmasi yang kami kirim ke ' + f.email.value.trim() + ', lalu masuk.';
      return Akun.ambilAnggota().then(function () { location.replace(tujuan() || ROOT + 'akun.html'); return 'Akunmu siap.'; });
    });
  });
  if (daftar && Akun.get()) location.replace(tujuan() || ROOT + 'akun.html');

  // sandi.html: ask for the email, or (from the link in it) type the new password
  if ($('[data-sandi]')) {
    var t = S.dariTautan();
    if (t && t !== 'ok') $('[data-sandi-galat]').hidden = false;
    $('[data-sandi-baru]').hidden = t !== 'ok';
    $('[data-sandi-minta]').hidden = t === 'ok';
  }
  formulir('[data-lupa]', function (f) { return S.lupa(f.email.value).then(function () { return 'Jika email itu terdaftar, tautan untuk membuat kata sandi baru sudah dikirim. Periksa juga folder spam.'; }); });
  formulir('[data-ganti]', function (f) {
    return S.gantiSandi(f.sandi.value).then(Akun.ambilAnggota).then(function () { if ($('[data-sandi]')) location.replace(ROOT + 'akun.html'); f.reset(); return 'Kata sandi diganti.'; });
  });

  // ---------------------------------------------------------------- account page
  var profil = formulir('[data-profil]', function (f) { return S.rpc('simpan_profil', { p: data(f) }).then(Akun.ambilAnggota).then(function () { return 'Tersimpan.'; }); });
  if (profil) {
    var a = Akun.get();
    $all('[data-anggota]').forEach(function (x) { x.hidden = !(a && a.server); });
    if (a && a.server) {
      ['nama', 'peran', 'sekolah', 'provinsi', 'wa'].forEach(function (n) { if (a[n]) profil.elements[n].value = a[n]; });
      var tampilStatus = function () {
        var b = Akun.get() || a, ps = $('[data-pesanan]');
        $all('[data-pengelola]').forEach(function (x) { x.hidden = !b.pengelola; });
        $all('[data-tanpa-buku]').forEach(function (x) { x.hidden = !!b.kelas; });
        ps.hidden = !b.pesanan;
        if (b.pesanan) ps.textContent = 'Pesanan nomor ' + b.pesanan.no + ' (Kelas ' + b.pesanan.kelas + ', ' + rupiah(b.pesanan.harga) + ') menunggu pemeriksaan pembayaran.';
      };
      tampilStatus();
      Akun.segar.then(tampilStatus);
    }
  }

  // ---------------------------------------------------------------- book order (beli.html)
  (function () {
    var f = $('[data-pesan-form]');
    if (!f) return;
    var cfg = JSON.parse($('[data-beli-config]').textContent), hasil = $('[data-beli-hasil]');
    var akun = Akun.get(), kotak = $('[data-pesan-akun]'), kirim = $('[data-pesan-kirim]'), err = $('[data-pesan-err]');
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
      kotak.replaceChildren(el('p', 'Kamu masuk dengan akun lama (' + (akun.nama || akun.u) + ', ' + Akun.label() + '), yang sudah membuka buku. Untuk naik kelas, hubungi kami lewat WhatsApp.'));
    } else {
      kotak.replaceChildren(el('p', ['Masuk sebagai ', el('strong', akun.nama), ' (' + akun.email + '). Nama, sekolah, dan email ini dicetak pada setiap halaman PDF. ', el('a', 'Ubah data', { href: 'akun.html' })]),
        akun.kelas ? el('p', 'Akunmu sudah ' + NAMA[akun.kelas] + '.' + (akun.kelas === 2 ? ' Kamu bisa naik ke Kelas 1.' : ''), { 'class': 'muted' }) : '');
      kirim.hidden = akun.kelas === 1;
      radio.forEach(function (r) { if (akun.kelas && Number(r.value) >= akun.kelas) { r.disabled = true; r.checked = false; } });
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (kirim.hidden || kirim.disabled) return;
      err.hidden = true;
      if (!pilihan()) { err.textContent = 'Pilih kelas di atas dulu.'; err.hidden = false; return; }
      kirim.disabled = true;
      S.rpc('pesan_kelas', { kelas: Number(pilihan()) }).then(function (p) {
        teks = ['Halo, saya ingin menjadi anggota buku "' + cfg.buku + '".', '', 'Pesanan nomor: ' + p.no, 'Kelas: ' + NAMA[p.kelas] + ', ' + rupiah(p.harga), 'Nama: ' + akun.nama, 'Email akun: ' + akun.email, '',
          'Sudah transfer ' + rupiah(p.harga) + ' ke ' + cfg.rekening.bank + ' ' + cfg.rekening.nomor + ' a.n. ' + cfg.rekening.nama + '. Bukti transfer saya lampirkan.'].join('\n');
        hasil.hidden = false;
        $('[data-beli-harga]').textContent = rupiah(p.harga);
        $('[data-salin-harga]').onclick = function (e) { salin(String(p.harga), e.currentTarget); };
        $('[data-beli-wa]').href = 'https://wa.me/' + cfg.whatsapp + '?text=' + encodeURIComponent(teks);
        posisi(2);
        hasil.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }).catch(function (e) { err.textContent = pesan(e); err.hidden = false; }).then(function () { kirim.disabled = false; });
    });
    $('[data-beli-wa]').addEventListener('click', function () { posisi(3); });
    $('[data-salin-pesan]').addEventListener('click', function (e) { salin(teks, e.currentTarget); });
    $('[data-ubah]').addEventListener('click', function () { hasil.hidden = true; tampil(); $('#pilih').scrollIntoView({ behavior: 'smooth' }); });
    $all('[data-salin]').forEach(function (b) { b.addEventListener('click', function () { salin(b.getAttribute('data-salin'), b); }); });
    tampil();
  })();

  // ---------------------------------------------------------------- manager
  (function () {
    var k = $('[data-kelola]');
    if (!k) return;
    var kabar = $('[data-kabar]', k), mulai = 0, tunda;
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
      return el('div', el('table', [el('thead', el('tr', kepala.map(function (h) { return el('th', h, { scope: 'col' }); }))), el('tbody', baris.map(function (b) { return el('tr', b.map(function (c) { return el('td', c); })); }))]), { 'class': 'ag-tabel' });
    }
    function siapa(x) { return [el('strong', x.nama), el('br'), x.email, x.sekolah ? el('br') : '', x.sekolah]; }
    function setKelas(x, n, sampai) {
      return S.rpc('kelola_kelas', { anggota: x.id, kelas: n, sampai: sampai || null }).then(function () { lapor(x.nama + (n ? ' sekarang Kelas ' + n + '.' : ' tidak lagi memiliki buku.')); return muat(); });
    }
    function anggota(x) {
      var kelas = el('select', [['', 'Tanpa buku'], ['2', 'Kelas 2'], ['1', 'Kelas 1']].map(function (o) { return el('option', o[1], { value: o[0] }); }), { 'aria-label': 'Kelas ' + x.nama });
      kelas.value = x.kelas || '';
      var sampai = el('input', null, { type: 'date', 'aria-label': 'Berlaku sampai (kosong = seumur hidup)', title: 'Kosong = seumur hidup' });
      if (x.sampai) sampai.value = new Date(x.sampai).toLocaleDateString('sv');
      var simpan = tombol('Simpan', function () { setKelas(x, Number(kelas.value) || null, sampai.value ? new Date(sampai.value + 'T23:59:59').toISOString() : null).catch(gagal); }, true);
      var sandi = yakin('Sandi baru', function () {
        return S.rpc('kelola_sandi', { anggota: x.id }).then(function (p) {
          sel.replaceChildren(el('code', p), el('br'), wa(x, 'Halo ' + x.nama + ', kata sandi barumu: ' + p + '\nMasuk dengan email ' + x.email + ', lalu ganti kata sandinya di halaman Akun.', 'Kirim lewat WhatsApp'));
          lapor('Kata sandi baru untuk ' + x.nama + ' hanya tampil sekali. Kirimkan kepada pemiliknya.');
        });
      });
      var sel = el('div', sandi);
      return [siapa(x), [x.peran, x.provinsi].filter(Boolean).join(', '), tanggal(x.dibuat), el('div', [kelas, sampai, simpan], { 'class': 'ag-atur' }), el('div', [wa(x, 'Halo ' + x.nama + ', '), sel])];
    }
    function muat() {
      return S.rpc('kelola_anggota', { cari: $('[data-cari]').value, mulai: mulai }).then(function (d) {
        $('[data-isi]').hidden = false;
        $('[data-jumlah]').textContent = d.jumlah.toLocaleString('id-ID') + ' anggota terdaftar.';
        $('[data-daftar-pesanan]').replaceChildren(tabel(['Nomor', 'Pemesan', 'Pesanan', 'Tanggal', ''], d.pesanan.map(function (p) {
          return [p.no, siapa(p), 'Kelas ' + p.kelas + ', ' + rupiah(p.harga), tanggal(p.dibuat, true), el('div', [
            tombol('Aktifkan', function (ev) { ev.currentTarget.disabled = true; setKelas(p, p.kelas).catch(gagal); }),
            yakin('Batalkan', function () { return S.rpc('kelola_batal', { pesanan: p.no }).then(muat); }), wa(p, 'Halo ' + p.nama + ', tentang pesanan nomor ' + p.no + ': ')], { 'class': 'ag-atur' })];
        }), 'Tidak ada pesanan yang menunggu.'));
        $('[data-daftar-anggota]').replaceChildren(tabel(['Anggota', 'Data', 'Terdaftar', 'Buku', ''], d.anggota.map(anggota), 'Tidak ada anggota yang cocok.'));
        $('[data-sebelum]').hidden = !mulai; $('[data-sesudah]').hidden = d.anggota.length < 50;
      });
    }
    // spreadsheet programs run a cell that starts with = + - @, so such text gets an apostrophe
    function csv(baris) { return '\ufeff' + baris.map(function (b) { return b.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@\t]/.test(c) && isNaN(Number(c))) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'); }
    function kontes() {
      return S.rpc('kelola_kontes').then(function (d) {
        $('[data-daftar-kontes]').replaceChildren(tabel(['Kontes', 'Mulai', 'Hasil', 'Peserta', ''], d.map(function (x) {
          return [x.nama, tanggal(x.mulai, true), tanggal(x.hasil, true), x.peserta, tombol('Unduh nilai (CSV)', function () {
            S.rpc('kelola_kontes', { slug: x.slug }).then(function (p) {
              var isi = csv([['Nama', 'Sekolah', 'Provinsi', 'Email', 'WhatsApp', 'Mulai', 'Kumpul', 'Nilai', 'Benar', 'Salah', 'Kosong']].concat(p.map(function (r) {
                return [r.nama, r.sekolah, r.provinsi, r.email, r.wa, tanggal(r.mulai, true), r.kumpul ? tanggal(r.kumpul, true) : '', r.nilai, r.benar, r.salah, r.kosong];
              })));
              var a = el('a', null, { href: URL.createObjectURL(new Blob([isi], { type: 'text/csv' })), download: x.slug + '.csv' });
              a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
            }).catch(gagal);
          }, true)];
        }), 'Belum ada kontes resmi. Cara membuatnya: docs/contest-system.md di repositori.'));
      });
    }
    $('[data-cari]').addEventListener('input', function () { clearTimeout(tunda); tunda = setTimeout(function () { mulai = 0; muat().catch(gagal); }, 350); });
    $('[data-sebelum]').addEventListener('click', function () { mulai = Math.max(0, mulai - 50); muat().catch(gagal); });
    $('[data-sesudah]').addEventListener('click', function () { mulai += 50; muat().catch(gagal); });
    if (!S.ada()) { location.replace('login.html?next=' + sekarangJalur()); return; }
    muat().then(function () { kabar.textContent = ''; return kontes(); }).catch(gagal);
  })();
})();

// Pages for organizers who rent the site (scripts/lib/sewa-templates.js, docs/rental.md): request,
// own space, public page, and the site manager's overview. What each account may do is decided by
// the functions sewa_* and kelola_sewa* in supabase/skema.sql; this file only shows it.
(function () {
  'use strict';
  var S = window.PBServer, cfg = document.querySelector('[data-sewa]');
  if (!S || !cfg) return;
  cfg = JSON.parse(cfg.textContent);
  var ROOT = document.body.getAttribute('data-root') || '', kabar = $('[data-kabar]'), O = new URLSearchParams(location.search).get('o') || '';
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) {
      var v = sifat[k];
      if (/^on/.test(k)) x.addEventListener(k.slice(2), v); else if (v === true) x.setAttribute(k, ''); else if (v !== false && v != null) x.setAttribute(k, v);
    });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '' && c !== false) x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  function tombol(t, f, ghost) { return el('button', t, { type: 'button', 'class': 'btn' + (ghost ? ' btn-ghost' : ''), onclick: f }); }
  // asks once more on the button itself before doing something that matters
  function yakin(t, f) {
    var b = tombol(t, function () {
      if (b.dataset.yakin) { kerjakan(b, f).then(function () { delete b.dataset.yakin; b.textContent = t; }); return; }
      b.dataset.yakin = 1; b.textContent = 'Yakin? ' + t;
      setTimeout(function () { if (!b.disabled) { delete b.dataset.yakin; b.textContent = t; } }, 5000);
    }, true);
    return b;
  }
  function kerjakan(b, f) { b.disabled = true; return f().catch(gagal).then(function () { b.disabled = false; }); }
  function angka(n) { return Number(n || 0).toLocaleString('id-ID'); }
  function mb(n) { return (n / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }); }
  function tanggal(ms) { return ms ? new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : ''; }
  function nomorWa(s) { var d = String(s || '').replace(/\D/g, ''); return d.charAt(0) === '0' ? '62' + d.slice(1) : d; }
  function wa(nomor, teks, label, kelas) { return nomorWa(nomor) ? el('a', label, { href: 'https://wa.me/' + nomorWa(nomor) + '?text=' + encodeURIComponent(teks), target: '_blank', rel: 'noopener', 'class': kelas }) : ''; }
  function namaPaket(kode) { var p = cfg.paket.filter(function (x) { return x.kode === kode; })[0]; return p ? p.nama : kode; }
  function halamanUmum(slug) { return new URL(ROOT + 'kontes/oleh/index.html?o=' + slug, location.href).href; }
  var PESAN = {
    net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', habis: 'Sesimu berakhir. Masuk lagi.', masuk: 'Sesimu berakhir. Masuk lagi.',
    'bukan pengelola': 'Akun ini tidak punya akses ke ruang ini.', 'bukan pemilik': 'Hanya pemilik ruang yang bisa mengubah tim.', 'alamat dipakai': 'Alamat halaman itu sudah dipakai. Pilih yang lain.',
    alamat: 'Alamat halaman: 3 sampai 40 huruf kecil, angka, atau tanda hubung.', nama: 'Isi nama penyelenggara.', wa: 'Isi nomor WhatsApp yang bisa dihubungi.', paket: 'Paket itu tidak ada lagi. Muat ulang halaman ini.',
    'email tidak ada': 'Belum ada akun dengan email itu. Minta orangnya mendaftar dulu di situs ini.', pemilik: 'Pemilik ruang tidak bisa dikeluarkan.', logo: 'Logo atau warna itu tidak bisa dipakai. Pilih PNG, JPG, atau WebP.',
    'tidak ada': 'Penyelenggara ini tidak ditemukan.', 'masih ada kontes': 'Ruang ini masih punya kontes, jadi tidak bisa dihapus. Hentikan saja.', PGRST202: 'Basis data situs belum diperbarui. Jalankan lagi supabase/skema.sql di Supabase.',
  };
  function pesan(e) { if (e.kode === 'maksimal') return $('[data-minta]') ? 'Kamu masih punya tiga permintaan yang belum disetujui.' : 'Satu ruang paling banyak 20 orang.'; return PESAN[e.kode] || (/schema cache/.test(e.message) ? PESAN.PGRST202 : 'Belum berhasil (' + (e.kode || e.message) + '). Coba lagi.'); }
  function gagal(e) { bilang(pesan(e), 'no'); }
  function bilang(t, jenis) { kabar.className = 'login-msg' + (jenis ? ' ' + jenis : ''); kabar.textContent = t; if (jenis) kabar.scrollIntoView({ block: 'nearest' }); }
  function keLogin(hal) { return ROOT + hal + '?next=' + encodeURIComponent(location.pathname + location.search + location.hash); }
  function isian(label, x, ket) { return el('label', [label + ' ', ket ? el('small', ket) : '', x]); }
  function input(nilai, sifat) { var x = el(sifat && sifat.rows ? 'textarea' : 'input', null, sifat); x.value = nilai == null ? '' : nilai; return x; }
  function meteran(label, n, maks, satuan) {
    var penuh = n >= maks;
    return el('div', [el('dt', label), el('dd', [el('strong', satuan ? mb(n) : angka(n)), ' dari ' + angka(satuan ? maks / 1048576 : maks) + (satuan || ''),
      el('span', el('span', null, { style: 'width:' + Math.min(100, maks ? 100 * n / maks : 0) + '%' }), { 'class': 'sw-bar' + (penuh ? ' penuh' : ''), 'aria-hidden': 'true' })])]);
  }
  function logo(x, kelas) {
    if (/^data:image\/(png|jpeg|webp);base64,/.test(x.logo || '')) return el('img', null, { src: x.logo, alt: '', 'class': kelas });
    return el('span', String(x.nama || '?').trim().split(/\s+/).slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase(), { 'class': kelas + ' sw-inisial', 'aria-hidden': 'true' });
  }
  function warnai(x, w) { if (/^#[0-9A-F]{6}$/i.test(w)) { x.style.setProperty('--merek', w); x.style.setProperty('--di-merek', window.PBMerek.teks(w)); } return x; }
  var STATUS = { menunggu: 'Menunggu persetujuan', aktif: 'Aktif', henti: 'Dihentikan', ditolak: 'Ditolak' };
  function status(x) {
    var habis = x.status === 'aktif' && x.sampai <= Date.now();
    return el('span', habis ? 'Masa sewa habis' : STATUS[x.status], { 'class': 'sw-status', 'data-s': habis ? 'henti' : x.status });
  }

  // ---------------------------------------------------------------- sewa.html
  function minta() {
    var f = $('[data-minta]'), punya = $('[data-minta-punya]'), disentuh = false;
    if (!S.ada()) {
      f.hidden = true;
      var m = $('[data-minta-masuk]');
      m.hidden = false;
      m.querySelectorAll('a').forEach(function (a) { a.href = keLogin(a.getAttribute('href')); });
      return;
    }
    function alamat() { $('[data-alamat]').textContent = f.slug.value ? 'Halamanmu: …/kontes/oleh/?o=' + f.slug.value : 'huruf kecil, angka, dan tanda hubung'; }
    f.nama.addEventListener('input', function () { if (!disentuh) f.slug.value = f.nama.value.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, ''); alamat(); });
    f.slug.addEventListener('input', function () { disentuh = !!f.slug.value; alamat(); });
    function daftar() {
      return S.rpc('sewa_saya').then(function (d) {
        if (!d.length) return punya.replaceChildren();
        punya.replaceChildren(el('section', [el('h2', 'Ruangmu'), el('ul', d.map(function (x) {
          return el('li', [el('strong', x.nama), status(x),
            x.status === 'menunggu' ? wa(cfg.wa, 'Halo, saya mengajukan ruang penyelenggara "' + x.nama + '" (' + x.slug + '), paket ' + namaPaket(x.paket) + '. Mohon disetujui.', 'Kabari pengelola lewat WhatsApp') : '',
            x.status === 'menunggu' ? el('a', 'Kirim bukti pembayaran', { href: 'bayar.html?untuk=sewa-' + x.slug }) : '',
            x.catatan ? el('span', 'Catatan: ' + x.catatan, { 'class': 'muted' }) : '',
            x.status === 'aktif' ? el('a', 'Buka ruang', { href: 'penyelenggara.html?o=' + x.slug }) : '']);
        }), { 'class': 'sw-punya' })]));
      });
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!f.reportValidity()) return;
      bilang('Mengirim…');
      kerjakan($('button[type=submit]', f), function () {
        return S.rpc('sewa_ajukan', { p: { nama: f.nama.value, slug: f.slug.value, wa: f.wa.value, tentang: f.tentang.value, keperluan: f.keperluan.value, paket: f.paket.value } }).then(function () {
          f.reset(); disentuh = false; alamat();
          bilang('Permintaan terkirim. Kabari pengelola lewat tombol WhatsApp di atas supaya lebih cepat diperiksa.', 'ok');
          return daftar().then(function () { punya.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
        });
      });
    });
    var akun = window.PBAkun && window.PBAkun.get();
    if (akun && akun.wa) f.wa.value = akun.wa;
    daftar().catch(gagal);
  }

  // ---------------------------------------------------------------- penyelenggara.html
  // a small PNG or WebP of the chosen picture, at most 360 px wide and 200 px high
  function kecilkan(file) {
    return new Promise(function (ok, no) {
      var g = new Image(), u = URL.createObjectURL(file);
      g.onload = function () {
        URL.revokeObjectURL(u);
        var z = Math.min(1, 360 / g.naturalWidth, 200 / g.naturalHeight), t = '';
        for (var i = 0; i < 4 && (!t || t.length > 190000); i++, z *= 0.7) {
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(g.naturalWidth * z)); c.height = Math.max(1, Math.round(g.naturalHeight * z));
          c.getContext('2d').drawImage(g, 0, 0, c.width, c.height);
          t = c.toDataURL('image/png');
          if (t.length > 190000) t = c.toDataURL('image/webp', 0.85);
        }
        ok(t);
      };
      g.onerror = function () { URL.revokeObjectURL(u); no({ kode: 'logo', message: 'logo' }); };
      g.src = u;
    });
  }
  function pilihRuang(d) {
    var akar = $('[data-ruang-sewa]');
    bilang('');
    if (d.length === 1 && d[0].status === 'aktif') { location.replace('penyelenggara.html?o=' + d[0].slug); return; }
    akar.replaceChildren(d.length ? el('ul', d.map(function (x) {
      return el('li', [logo(x, 'sw-logo'), el('div', [el('h2', x.nama), el('p', [status(x), x.sampai ? ' Berlaku sampai ' + tanggal(x.sampai) : '']), x.catatan ? el('p', 'Catatan: ' + x.catatan, { 'class': 'muted' }) : '']),
        x.status === 'aktif' ? el('a', 'Buka ruang', { href: 'penyelenggara.html?o=' + x.slug, 'class': 'btn' }) : '']);
    }), { 'class': 'sw-daftar' }) : el('p', 'Kamu belum punya ruang penyelenggara.'), el('p', el('a', d.length ? 'Ajukan ruang lain' : 'Lihat paket dan ajukan ruang', { href: 'sewa.html', 'class': 'btn btn-ghost' }), { 'class': 'akun-actions' }));
  }
  function ruang() {
    if (!S.ada()) { location.replace(keLogin('login.html')); return; }
    if (!O) { S.rpc('sewa_saya').then(pilihRuang).catch(gagal); return; }
    var akar = $('[data-ruang-sewa]');
    function muat() {
      return Promise.all([S.rpc('sewa_ruang', { slug: O }), S.rpc('sewa_kontes', { slug: O })]).then(function (r) { gambar(r[0], r[1]); });
    }
    function kepala(x, utama) {
      return warnai(el('header', [logo(x, 'sw-logo'), el('div', [el(utama ? 'h1' : 'p', x.nama, { 'class': 'sw-kepala-nama' }), el('p', x.tentang || 'Belum ada keterangan')])], { 'class': 'sw-kepala' }), x.warna);
    }
    function gambar(x, kontes) {
      bilang('');
      $('[data-judul]').hidden = true; // the name in the colored band is the title now
      var habis = x.sampai <= Date.now(), dekat = x.sampai - Date.now() < 14 * 86400000, p = x.pakai, tautan = halamanUmum(x.slug);
      var perpanjang = wa(cfg.wa, 'Halo, saya ingin memperpanjang ruang penyelenggara "' + x.nama + '" (' + x.slug + '), paket ' + namaPaket(x.paket) + '.', 'Perpanjang lewat WhatsApp', 'btn btn-ghost');
      var salin = tombol('Salin tautan', function () { navigator.clipboard.writeText(tautan).then(function () { bilang('Tautan halaman umum disalin.', 'ok'); }, function () { bilang(tautan); }); }, true);
      var kini = Date.now();
      akar.replaceChildren.apply(akar, [
        kepala(x, true),
        habis || dekat ? el('p', [habis ? 'Masa sewa habis pada ' + tanggal(x.sampai) + '. Kamu masih bisa menilai dan mengumumkan hasil, tetapi belum bisa membuat kontes baru.' : 'Masa sewa berakhir pada ' + tanggal(x.sampai) + '. Kontes harus ditutup sebelum tanggal itu.', perpanjang, x.sampai - Date.now() < 30 * 86400000 ? el('a', 'Kirim bukti pembayaran', { href: 'bayar.html?untuk=sewa-' + x.slug, 'class': 'btn btn-ghost' }) : ''], { 'class': 'sw-ingat' }) : '',
        el('p', [el('a', 'Kelola kontes', { href: 'sewa-kontes.html?o=' + x.slug, 'class': 'btn' }), el('a', 'Lihat halaman umum', { href: tautan, 'class': 'btn btn-ghost' }), salin], { 'class': 'akun-actions' }),
        el('section', [el('h2', 'Paket ' + namaPaket(x.paket)), el('dl', [
          meteran('Kontes dibuat', p.terpakai, x.maks_kontes), meteran('Peserta di kontes teramai', p.terbanyak, x.maks_peserta), meteran('Foto jawaban', p.foto, x.maks_foto * 1048576, ' MB'),
          el('div', [el('dt', 'Berlaku sampai'), el('dd', el('strong', tanggal(x.sampai)))])], { 'class': 'sw-angka' })]),
        el('section', [el('h2', 'Kontes'), kontes.length ? el('ul', kontes.map(function (k) {
          var s = !k.terbit ? 'Draf' : kini < k.mulai ? 'Akan datang' : kini < k.selesai ? 'Berlangsung' : 'Selesai';
          return el('li', [el('a', k.nama, { href: 'sewa-kontes.html?o=' + x.slug + '&k=' + k.slug }), el('span', s + ', ' + tanggal(k.mulai), { 'class': 'muted' }), el('strong', angka(k.peserta) + ' peserta')]);
        }), { 'class': 'ak-kontes' }) : el('p', 'Belum ada kontes. Buka Kelola kontes untuk membuat yang pertama.', { 'class': 'muted' })]),
        tampilan(x), tim(x),
      ].filter(Boolean));
    }
    function tampilan(x) {
      var d = { logo: x.logo, warna: x.warna }, contoh = el('div'), tentang = input(x.tentang, { maxlength: 400, rows: 2 }), nomor = input(x.wa, { type: 'tel', maxlength: 20 });
      var warna = input(x.warna.toLowerCase(), { type: 'color' }), berkas = el('input', null, { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
      function segar() { contoh.replaceChildren(kepala({ nama: x.nama, tentang: tentang.value, logo: d.logo, warna: d.warna })); buang.hidden = !d.logo; }
      var buang = tombol('Hapus logo', function () { d.logo = ''; berkas.value = ''; segar(); }, true);
      warna.addEventListener('input', function () { d.warna = warna.value; segar(); });
      tentang.addEventListener('input', segar);
      berkas.addEventListener('change', function () { if (berkas.files[0]) kecilkan(berkas.files[0]).then(function (t) { d.logo = t; segar(); }, gagal); });
      var simpan = tombol('Simpan tampilan', function () {
        kerjakan(simpan, function () { return S.rpc('sewa_tampilan', { slug: O, p: { tentang: tentang.value, wa: nomor.value, warna: d.warna, logo: d.logo } }).then(muat).then(function () { bilang('Tampilan disimpan.', 'ok'); }); });
      });
      segar();
      return el('section', [el('h2', 'Tampilan'), el('p', 'Logo, nama, dan warna ini muncul di halaman umummu dan di atas setiap kontesmu.', { 'class': 'muted' }), contoh,
        el('div', [el('div', [isian('Logo', berkas, 'PNG, JPG, atau WebP'), isian('Warna', warna)], { 'class': 'ag-dua' }), isian('Keterangan singkat', tentang), isian('No. WhatsApp', nomor, 'hanya untuk pengelola situs'),
          el('p', [simpan, buang], { 'class': 'akun-actions' }), el('p', ['Nama dan alamat halaman sudah tercetak di sertifikat dan tautan. ', wa(cfg.wa, 'Halo, saya ingin mengubah nama ruang "' + x.nama + '" (' + x.slug + ') menjadi: ', 'Minta perubahan lewat WhatsApp')], { 'class': 'login-note' })], { 'class': 'login-card sw-form' })]);
    }
    function tim(x) {
      var surel = input('', { type: 'email', maxlength: 120, autocomplete: 'off', 'aria-label': 'Email anggota tim' }), pemilik = x.peran === 'pemilik';
      function atur(email, ya, t) { return S.rpc('sewa_tim', { slug: O, surel: email, ya: ya }).then(muat).then(function () { bilang(t, 'ok'); }); }
      var tambah = tombol('Tambahkan', function () { if (!surel.value.trim() || !surel.reportValidity()) return; kerjakan(tambah, function () { return atur(surel.value, true, surel.value.trim() + ' sekarang bisa mengelola kontes di ruang ini.'); }); });
      return el('section', [el('h2', 'Tim'), el('p', 'Anggota tim bisa membuat dan mengelola semua kontes di ruang ini. Untuk orang yang hanya memeriksa jawaban, tambahkan mereka sebagai pemeriksa di kontesnya.', { 'class': 'muted' }),
        el('ul', x.tim.map(function (t) {
          return el('li', [el('span', [el('strong', t.nama), el('span', t.email, { 'class': 'muted' })]), el('span', t.peran === 'pemilik' ? 'Pemilik' : 'Pengurus'),
            pemilik && t.peran !== 'pemilik' ? yakin('Keluarkan', function () { return atur(t.email, false, t.nama + ' dikeluarkan dari tim.'); }) : '']);
        }), { 'class': 'sw-tim' }), pemilik ? el('div', [surel, tambah], { 'class': 'ag-atur' }) : '']);
    }
    muat().catch(gagal);
  }

  // ---------------------------------------------------------------- kontes/oleh/?o=
  function oleh() {
    var akar = $('[data-oleh]'), Lib = window.KontesLib;
    S.rpc('sewa_halaman', { slug: O }, { tamu: true }).then(function (x) {
      document.title = document.title.replace(/^[^·]*/, x.nama + ' ');
      $('[data-oleh-nama]').textContent = x.nama;
      var selisih = x.sekarang - Date.now(), grup = { jalan: [], nanti: [], selesai: [] };
      x.kontes.forEach(function (k) { grup[Lib.status(k, Date.now() + selisih)].push(k); });
      grup.nanti.reverse(); // the next one first
      akar.replaceChildren.apply(akar, [warnai(el('header', [logo(x, 'sw-logo'), el('div', [el('h1', x.nama), x.tentang ? el('p', x.tentang) : ''])], { 'class': 'sw-kepala' }), x.warna)]
        .concat([['jalan', 'Sedang berlangsung'], ['nanti', 'Akan datang'], ['selesai', 'Sudah selesai']].filter(function (g) { return grup[g[0]].length; }).map(function (g) {
          return el('section', [el('h2', g[1]), el('ol', grup[g[0]].map(function (k) {
            return el('li', [el('div', [el('h3', el('a', k.nama, { href: '../ikut/index.html?k=' + k.slug })), el('p', k.deskripsi, { 'class': 'kt-card-desc' })]),
              el('dl', [['Mulai', Lib.waktu(k.mulai)], ['Ditutup', Lib.waktu(k.selesai)], ['Waktu pengerjaan', Lib.lama(k.durasi)], ['Soal', Lib.jumlahSoal(k)]].map(function (f) { return el('div', [el('dt', f[0]), el('dd', f[1])]); }), { 'class': 'kt-facts' })], { 'class': 'kt-card' });
          }), { 'class': 'kt-list' })], { 'class': 'sw-grup' });
        }))
        .concat(x.kontes.length ? [] : [el('p', 'Belum ada kontes. Kontes berikutnya akan muncul di sini.', { 'class': 'muted' })]));
    }).catch(function (e) {
      akar.replaceChildren(el('h1', e.kode === 'tidak ada' ? 'Penyelenggara tidak ditemukan' : 'Halaman belum bisa dimuat'), el('p', e.kode === 'tidak ada' ? 'Alamatnya mungkin salah ketik, atau ruang ini sudah ditutup.' : pesan(e)),
        el('p', el('a', 'Lihat semua kontes', { href: '../index.html', 'class': 'btn' })));
    });
  }

  // ---------------------------------------------------------------- kelola-sewa.html
  function kelola() {
    var akar = $('[data-kelola-sewa]'), terbuka = {};
    if (!S.ada()) { location.replace(keLogin('login.html')); return; }
    function atur(x, p, t) { return S.rpc('kelola_sewa_atur', { slug: x.slug, p: p }).then(muat).then(function () { bilang(t, 'ok'); }); }
    function pemilik(x) {
      return el('p', [(x.pemilik || []).map(function (a) { return a.nama + ' (' + a.email + ')'; }).join(', ') || 'Tanpa pemilik', ' ', wa(x.wa, 'Halo, tentang ruang penyelenggara "' + x.nama + '": ', 'WhatsApp')], { 'class': 'sw-pemilik' });
    }
    function permintaan(x) {
      var p = cfg.paket.filter(function (q) { return q.kode === x.paket; })[0], alasan = input('', { maxlength: 400, placeholder: 'Alasan penolakan (dilihat pemohon)', 'aria-label': 'Alasan penolakan untuk ' + x.nama });
      var setuju = tombol('Setujui', function () { kerjakan(setuju, function () { return atur(x, { status: 'aktif' }, x.nama + ' disetujui. Ruangnya langsung terbuka di akun pemiliknya.'); }); });
      return el('li', [el('h3', x.nama), pemilik(x), el('p', 'Paket ' + namaPaket(x.paket) + (p ? ': ' + angka(p.kontes) + ' kontes, ' + angka(p.peserta) + ' peserta, ' + angka(p.hari) + ' hari' + (p.harga ? ', Rp' + angka(p.harga) : '') : '') + '. Diajukan ' + tanggal(x.dibuat) + '. Alamat: ' + x.slug),
        x.keperluan ? el('blockquote', x.keperluan) : '', el('div', [setuju, el('a', 'Periksa pembayaran', { href: 'kelola-bayar.html?catat=sewa-' + x.slug, 'class': 'btn btn-ghost' }), alasan, yakin('Tolak', function () { return atur(x, { status: 'ditolak', catatan: alasan.value || ' ' }, x.nama + ' ditolak.'); })], { 'class': 'ag-atur' })]);
    }
    function sewa(x) {
      var d = {}, p = x.pakai;
      var f = { nama: input(x.nama, { maxlength: 80 }), maks_kontes: input(x.maks_kontes, { type: 'number', min: 0 }), maks_peserta: input(x.maks_peserta, { type: 'number', min: 0 }), maks_foto: input(x.maks_foto, { type: 'number', min: 0 }),
        sampai: input(x.sampai ? new Date(x.sampai + 7 * 3600000).toISOString().slice(0, 10) : '', { type: 'date' }), catatan: input(x.catatan, { maxlength: 400 }) };
      Object.keys(f).forEach(function (n) { f[n].addEventListener('input', function () { d[n] = n === 'sampai' ? (f[n].value ? Date.parse(f[n].value + 'T23:59:59+07:00') : null) : f[n].type === 'number' ? Number(f[n].value) : f[n].value; }); });
      var tampil = el('input', null, { type: 'checkbox', onchange: function () { d.tampil = tampil.checked; } }); tampil.checked = x.tampil;
      var paket = el('select', cfg.paket.map(function (q) { return el('option', q.nama, { value: q.kode }); }), { 'aria-label': 'Paket perpanjangan ' + x.nama }); paket.value = x.paket;
      if (!paket.value) paket.value = cfg.paket[0].kode;
      var simpan = tombol('Simpan', function () { kerjakan(simpan, function () { return atur(x, d, 'Pengaturan ' + x.nama + ' disimpan.'); }); }, true);
      var rinci = el('details', [el('summary', 'Atur'), el('div', [
        el('div', [paket, yakin('Mulai masa sewa baru', function () { return atur(x, { perpanjang: true, paket: paket.value }, x.nama + ' diperpanjang dengan paket ' + namaPaket(paket.value) + '. Hitungan kontes mulai dari nol.'); })], { 'class': 'ag-atur' }),
        el('div', [isian('Batas kontes', f.maks_kontes), isian('Batas peserta per kontes', f.maks_peserta), isian('Batas foto (MB)', f.maks_foto), isian('Berlaku sampai', f.sampai)], { 'class': 'sw-empat' }),
        isian('Nama', f.nama), isian('Catatan untuk penyewa', f.catatan), el('label', [tampil, el('span', 'Tampilkan kontesnya di daftar kontes situs')], { 'class': 'ag-setuju' }),
        el('p', [simpan, x.status === 'aktif' ? yakin('Hentikan', function () { return atur(x, { status: 'henti' }, x.nama + ' dihentikan. Halamannya tertutup dan timnya tidak bisa masuk.'); }) : tombol('Aktifkan lagi', function () { atur(x, { status: 'aktif' }, x.nama + ' aktif lagi.').catch(gagal); }, true),
          p.kontes ? '' : yakin('Hapus', function () { return S.rpc('kelola_sewa_hapus', { slug: x.slug }).then(muat).then(function () { bilang(x.nama + ' dihapus.', 'ok'); }); })], { 'class': 'akun-actions' }),
      ], { 'class': 'login-card sw-form' })]);
      rinci.open = !!terbuka[x.slug];
      rinci.addEventListener('toggle', function () { terbuka[x.slug] = rinci.open; });
      return el('li', [el('p', [status(x), el('span', 'Paket ' + namaPaket(x.paket) + (x.sampai ? ', sampai ' + tanggal(x.sampai) : ''), { 'class': 'muted' })], { 'class': 'sw-atas' }),
        el('h3', x.status === 'aktif' ? el('a', x.nama, { href: 'penyelenggara.html?o=' + x.slug }) : x.nama), pemilik(x),
        el('dl', [meteran('Kontes', p.terpakai, x.maks_kontes), meteran('Peserta di kontes teramai', p.terbanyak, x.maks_peserta), meteran('Foto', p.foto, x.maks_foto * 1048576, ' MB'),
          el('div', [el('dt', 'Peserta seluruhnya'), el('dd', [el('strong', angka(p.orang)), ' orang, ' + angka(p.pengerjaan) + ' kali ikut'])]),
          el('div', [el('dt', 'Kontes terakhir'), el('dd', p.berjalan ? el('strong', angka(p.berjalan) + ' sedang berlangsung') : p.terakhir ? tanggal(p.terakhir) : 'Belum ada')])], { 'class': 'sw-angka' }), rinci]);
    }
    function muat() {
      return S.rpc('kelola_sewa').then(function (d) {
        bilang('');
        var tunggu = d.lembaga.filter(function (x) { return x.status === 'menunggu'; }), ada = d.lembaga.filter(function (x) { return x.sejak; }), tolak = d.lembaga.filter(function (x) { return x.status === 'ditolak' && !x.sejak; });
        var hidup = ada.filter(function (x) { return x.status === 'aktif' && x.sampai > Date.now(); });
        function jumlah(n) { return ada.reduce(function (s, x) { return s + x.pakai[n]; }, 0); }
        akar.replaceChildren.apply(akar, [
          el('dl', [el('div', [el('dt', 'Penyewa aktif'), el('dd', angka(hidup.length))]), el('div', [el('dt', 'Kontes berlangsung'), el('dd', angka(jumlah('berjalan')))]), el('div', [el('dt', 'Kali peserta ikut'), el('dd', angka(jumlah('pengerjaan')))]),
            el('div', [el('dt', 'Foto seluruh situs, dari 350 MB'), el('dd', mb(d.foto) + ' MB')])], { 'class': 'ak-angka' }),
          el('h2', 'Permintaan' + (tunggu.length ? ' (' + tunggu.length + ')' : '')), tunggu.length ? el('ul', tunggu.map(permintaan), { 'class': 'sw-kartu' }) : el('p', 'Tidak ada permintaan yang menunggu.', { 'class': 'muted' }),
          el('h2', 'Penyewa'), ada.length ? el('ul', ada.map(sewa), { 'class': 'sw-kartu' }) : el('p', 'Belum ada penyewa.', { 'class': 'muted' }),
          tolak.length ? el('details', [el('summary', 'Permintaan yang ditolak (' + tolak.length + ')'), el('ul', tolak.map(function (x) {
            return el('li', [el('h3', x.nama), pemilik(x), x.catatan ? el('p', 'Alasan: ' + x.catatan) : '', el('p', [tombol('Setujui', function () { atur(x, { status: 'aktif', catatan: ' ' }, x.nama + ' disetujui.').catch(gagal); }, true), yakin('Hapus', function () { return S.rpc('kelola_sewa_hapus', { slug: x.slug }).then(muat); })], { 'class': 'akun-actions' })]);
          }), { 'class': 'sw-kartu' })]) : '',
        ].filter(Boolean));
      });
    }
    muat().catch(gagal);
  }

  if ($('[data-minta]')) minta();
  if ($('[data-ruang-sewa]')) ruang();
  if ($('[data-oleh]')) oleh();
  if ($('[data-kelola-sewa]')) kelola();
})();

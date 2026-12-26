// kursus/index.html: the open classes; kursus/kelas.html?k=: one class with its syllabus; enrollment
// from both. Until the database has a class (or when it cannot be reached) the list says what the
// build wrote (scripts/lib/kursus-templates.js).
(function () {
  'use strict';
  var K = window.Kursus, daftar = document.querySelector('[data-kursus-daftar]'), satu = document.querySelector('[data-kursus-info]');
  if (!K || !(daftar || satu)) return;
  var A = K.A, el = A.el, X = window.PBKelas, sisa = X.sisa;
  var S = window.PBServer, Akun = window.PBAkun, B = window.PBBayar, ROOT = document.body.getAttribute('data-root') || '';
  // Both lists are open to visitors. A session that has ended makes the reader a visitor again
  function minta(nama, isi) {
    return K.rpc(nama, isi, { tamu: true }).catch(function (e) { if (e.kode === 'habis' && !S.ada()) return K.rpc(nama, isi, { tamu: true }); throw e; });
  }
  var semua = null;
  function daftarSemua() { return semua = semua || minta('kursus_daftar'); }
  // the address that opens the window again, also after the login
  function alamatDaftar(k, n) { return new URL('kelas.html?k=' + k.slug + '&daftar=' + n, location.href); }
  function bersihkan() { var u = new URL(location.href); u.searchParams.delete('daftar'); u.searchParams.delete('grup'); history.replaceState(null, '', u); }

  // rows to choose one of. L: [{ v, nama, ket, harga }]
  function pilihSatu(nama, judul, L, kini, f) {
    return el('fieldset', [el('legend', judul)].concat(L.map(function (o) {
      var r = el('input', null, { type: 'radio', name: nama, value: o.v });
      r.checked = o.v === kini; r.addEventListener('change', function () { f(o.v); });
      return el('label', [r, el('span', [el('b', o.nama), o.ket ? el('small', o.ket) : '']), el('strong', o.harga)]);
    })), { 'class': 'ku-grup' });
  }
  function barisGrup(k) { return X.grup(k).map(function (g) { return { v: g.orang, nama: X.berapa(g.orang), ket: g.orang > 1 ? X.perOrang(g) : '', harga: K.rupiah(g.total) }; }); }
  function isianWa() {
    return A.isian('Nomor WhatsApp', { type: 'tel', required: true, maxlength: 20, autocomplete: 'tel', inputmode: 'tel', pattern: '[0-9+\\(\\) .\\-]{9,20}', title: 'Paling sedikit 9 angka, misalnya 0812 3456 7890', placeholder: '0812 3456 7890', nilai: (Akun.get() || {}).wa || '' }, 'Wajib diisi. Kabar kelas dan pembayaranmu kami kirim ke sini.');
  }
  // what a visitor finds at the end of each window: an account first, then back to the same window
  function lewatMasuk(ke) {
    var q = '?next=' + encodeURIComponent(ke.pathname + ke.search);
    return { isi: el('p', ['Kamu perlu akun untuk mendaftar. Gratis, dan setelah itu kamu langsung kembali ke formulir ini. Sudah punya akun? ', el('a', 'Masuk', { href: ROOT + 'login.html' + q })], { 'class': 'ku-akun' }), pergi: function () { location.href = ROOT + 'daftar.html' + q; return new Promise(function () {}); } };
  }

  // The one window for enrollment, from every button: package, alone or with friends, WhatsApp number and
  // the payment. n: how many friends enroll together. The reader pays for all of them and gets the code.
  function ikut(awal, n) {
    return daftarSemua().catch(function () { return []; }).then(function (D) {
      var k = awal, P = X.paket(D, k).filter(function (x) { return X.buka(x) && !x.saya; }), tamu = !S.ada(), jadi;
      function pilihan() { return X.grup(k).filter(function (g) { return g.orang === n; })[0]; }
      function total() { var g = pilihan(); return g ? g.total : k.harga; }
      if (!pilihan()) n = 1;
      var grup = el('div'), uang = el('div'), jumlah = el('strong'), ket = el('span'), tombol;
      var wa = isianWa(), pesan = A.isian('Pesan (boleh kosong)', { rows: 2, maxlength: 600, placeholder: 'Pengalaman olimpiade, target, atau hal yang ingin ditanyakan' });
      var tanggal = A.isian('Tanggal transfer', { type: 'date', required: true, max: B.kini(), nilai: B.kini() }), foto = B.pilihFoto(true), nanti = K.centang('Aku transfer nanti. Simpan dulu pendaftaranku.'), rek = B.rekening();
      var kirimBukti = el('div', [tanggal, foto]);
      nanti.masukan.addEventListener('change', lukis);
      function lukis() {
        var bayar = k.harga > 0, tunda = nanti.masukan.checked;
        grup.replaceChildren(X.grup(k).length ? pilihSatu('d-grup', 'Daftar dengan', barisGrup(k), n, function (v) { n = v; lukis(); }) : '');
        jumlah.textContent = bayar ? K.rupiah(total()) : 'Gratis';
        ket.textContent = !bayar ? 'Tempatmu dibuka setelah pendaftaran diperiksa.' : (n > 1 ? 'Untuk ' + n + ' orang, dibayar sekali. Setelah mendaftar kamu dapat kode untuk ' + (n - 1) + ' temanmu.' : 'Tempatmu dibuka setelah pembayaran diperiksa.');
        uang.hidden = !bayar || tamu; kirimBukti.hidden = tunda;
        tanggal.masukan.required = foto.masukan.required = bayar && !tunda && !tamu;
        if (tombol && !tamu) tombol.textContent = bayar && !tunda ? 'Kirim pendaftaran dan bukti' : 'Kirim pendaftaran';
      }
      var akun = tamu && lewatMasuk(alamatDaftar(k, n));
      uang.append.apply(uang, [rek, kirimBukti, nanti].filter(Boolean));
      var isi = el('div', [
        P.length > 1 ? pilihSatu('d-paket', 'Paket', P.map(function (x) { return { v: x.slug, nama: X.namaPaket(x), ket: '', harga: K.harga(x) }; }), k.slug, function (v) { k = P.filter(function (x) { return x.slug === v; })[0]; if (!pilihan()) n = 1; lukis(); }) : '',
        grup, el('p', [jumlah, ket], { 'class': 'ku-total', role: 'status' }), tamu ? '' : wa, uang, tamu ? akun.isi : pesan], { 'class': 'ku-form' });
      // the choice made here goes along through the login
      if (tamu) isi.addEventListener('change', function () { var a = lewatMasuk(alamatDaftar(k, n)); akun.isi.replaceWith(a.isi); akun = a; });
      lukis();
      var hasil = A.dialog('Daftar ' + (P.length > 1 ? k.seri : k.nama), isi, tamu ? 'Buat akun gratis' : 'Kirim pendaftaran', function () {
        if (tamu) return akun.pergi();
        var p = { wa: wa.masukan.value, pesan: pesan.masukan.value, orang: n };
        return (k.harga > 0 && !nanti.masukan.checked ? foto.data() : Promise.resolve('')).then(function (d) {
          if (d) p.bayar = { jumlah: total(), tanggal: tanggal.masukan.value, data: d };
          return K.rpc('kursus_ikut', { kode: k.slug, p: p });
        }).then(function (d) {
          jadi = d;
          // a server with an older kursus.sql took the registration but not the proof; it can be sent from the next page too
          if (p.bayar && !d.bukti && d.status === 'menunggu') return B.rpc('bayar_kirim', { p: Object.assign({ jenis: 'daftar', rujuk: String(d.no), judul: '', pesan: '' }, p.bayar) }).catch(function () {});
        }, function (e) { if (p.bayar && ['jumlah', 'tanggal', 'berkas', 'terlalu besar', 'penuh'].indexOf(e.message) >= 0) e.teks = B.PESAN[e.message]; throw e; });
      });
      tombol = A.$('[type=submit]', isi.closest('form')); lukis();
      return hasil.then(function (ya) { if (ya) location.href = 'saya.html#daftar-' + jadi.no; else bersihkan(); });
    });
  }
  // into the group of a friend, who pays
  function ikutGrup(k, kode) {
    var tamu = !S.ada(), jadi, wa = isianWa(), akun = tamu && lewatMasuk(new URL('kelas.html?k=' + k.slug + '&grup=' + encodeURIComponent(kode || ''), location.href));
    var sandi = A.isian('Kode grup', { required: true, maxlength: 12, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCD-1234', nilai: kode || '' });
    if (tamu) sandi.masukan.addEventListener('input', function () { var a = lewatMasuk(new URL('kelas.html?k=' + k.slug + '&grup=' + encodeURIComponent(sandi.masukan.value), location.href)); akun.isi.replaceWith(a.isi); akun = a; });
    A.dialog('Masuk ke grup teman', [el('p', 'Untuk ' + k.nama + '. Kamu tidak perlu membayar: temanmu yang membuat grup membayar untuk semuanya.'), sandi, tamu ? akun.isi : wa], tamu ? 'Buat akun gratis' : 'Masuk ke grup', function () {
      if (tamu) return akun.pergi();
      return K.rpc('kursus_ikut', { kode: k.slug, p: { sandi: sandi.masukan.value, wa: wa.masukan.value } }).then(function (d) { jadi = d; });
    }).then(function (ya) { if (ya) location.href = jadi.status === 'aktif' ? 'ruang.html?k=' + k.slug : 'saya.html#daftar-' + jadi.no; else bersihkan(); });
  }
  function aksi(k) {
    if (k.saya === 'aktif') return el('a', 'Masuk ke kelas', { 'class': 'btn', href: 'ruang.html?k=' + k.slug });
    if (k.saya === 'menunggu') return el('a', 'Lihat pendaftaranmu', { 'class': 'btn btn-ghost', href: 'saya.html' });
    if (k.status !== 'buka') return el('small', 'Pendaftaran ditutup');
    if (sisa(k) < 1) return el('small', 'Kelas penuh');
    return A.tombol('Daftar kelas ini', function () { ikut(k, k.pilih || 1); });
  }
  // "OSN-K" stays on one line in the large title
  function judul(t) { return t.split(' ').flatMap(function (x, i) { return [i ? ' ' : '', /-/.test(x) ? el('span', x, { style: 'white-space:nowrap' }) : x]; }); }
  function tanggal(k) { return k.mulai ? 'Mulai ' + K.tglIso(k.mulai) + (k.selesai ? ' sampai ' + K.tglIso(k.selesai) : '') : ''; }
  function alamat(k) { return 'kelas.html?k=' + k.slug; }
  // the seats on a piece of the ruler; nothing for a class without a limit
  function kursi(k) {
    var n = sisa(k);
    if (!k.kuota || k.status !== 'buka') return '';
    return el('p', [el('i', null, { style: '--isi:' + Math.min(100, 100 * k.terisi / k.kuota) + '%;--n:' + (k.kuota > 40 ? 20 : k.kuota), 'aria-hidden': 'true' }), el('span', n ? 'Sisa ' + n + ' dari ' + k.kuota + ' tempat' : 'Semua ' + k.kuota + ' tempat sudah terisi')], { 'class': 'kl-kursi' });
  }

  // alone or with friends: the choice stands beside the button, with the whole price and the price of one
  function pilihGrup(k, tombol, besar) {
    var G = X.grup(k);
    if (!G.length || !X.buka(k) || k.saya === 'aktif' || k.saya === 'menunggu') return el('div');
    function pilih(g) { k.pilih = g.orang; besar.textContent = K.rupiah(g.total); tombol.textContent = g.orang > 1 ? 'Daftar ' + X.berapa(g.orang).toLowerCase() : 'Daftar kelas ini'; }
    return pilihSatu('grup', 'Daftar dengan', barisGrup(k), 1, function (n) { pilih(G.filter(function (g) { return g.orang === n; })[0]); });
  }

  // ---------------------------------------------------------------- the list
  function kartu(k) {
    var href = alamat(k), punya = k.saya === 'aktif', status = punya ? 'Kelasmu' : k.saya === 'menunggu' ? 'Pendaftaranmu sedang diperiksa' : k.status !== 'buka' ? 'Pendaftaran ditutup' : '';
    var gambar = X.sampul(k);
    if (k.jenjang) gambar.appendChild(el('span', k.jenjang));
    return el('li', [gambar, el('div', [el('h3', el('a', k.nama, { href: punya ? 'ruang.html?k=' + k.slug : href })), k.ket ? el('p', X.ringkas(k.ket, 130)) : '',
      el('ul', [X.jadwal(k), k.status === 'buka' ? X.mulai(k) : tanggal(k), X.guru(k) && 'Bersama ' + X.guru(k), k.jenis === 'kelompok' ? '' : 'Kelas ' + K.JENIS[k.jenis].toLowerCase(), X.buka(k) && X.hemat(k)].filter(Boolean).map(function (t) { return el('li', t); }), { 'class': 'ku-fakta' }),
      kursi(k), el('p', [el('strong', K.harga(k)), status ? el('span', status) : X.buka(k) ? A.tombol('Daftar', function () { ikut(k, 1); }) : ''], { 'class': 'ku-harga' })])], { 'data-tutup': X.buka(k) || k.saya ? null : '1' });
  }
  // the class at the top: those the manager marked, otherwise the first that takes pupils. Several share
  // the place; the reader changes between them, nothing moves by itself.
  function poster(k) {
    return [X.sampul(k), el('div', [el('h2', el('a', k.nama, { href: alamat(k) })), el('p', k.promo_teks || X.ringkas(k.ket, 150) || 'Pendaftaran sedang dibuka.'),
      el('dl', [['Jadwal', X.jadwal(k).replace('Jadwal menyusul', 'Menyusul')], ['Mulai', k.mulai ? X.mulai(k).replace(/^Mulai /, '').replace(/^./, function (c) { return c.toUpperCase(); }) : ''], ['Pengajar', X.guru(k)], ['Biaya', K.harga(k)], ['Bareng teman', X.buka(k) ? X.hemat(k) : '']].filter(function (f) { return f[1]; }).map(function (f) { return el('div', [el('dt', f[0]), el('dd', f[1])]); })),
      kursi(k), X.buka(k) && !k.saya ? A.tombol('Daftar kelas ini', function () { ikut(k, 1); }) : el('a', k.saya === 'aktif' ? 'Masuk ke kelas' : 'Lihat kelas ini', { 'class': 'btn', href: k.saya === 'aktif' ? 'ruang.html?k=' + k.slug : alamat(k), 'aria-label': 'Lihat kelas ' + k.nama })])];
  }
  function atas(D) {
    var U = D.filter(function (k) { return k.unggulan && X.buka(k); }).slice(0, 4), tempat = A.$('[data-kursus-unggulan]');
    if (!U.length) U = D.filter(X.buka).slice(0, 1);
    if (!U.length || !tempat) return;
    var isi = el('div', null, { 'class': 'kl-poster', 'aria-live': U.length > 1 ? 'polite' : null });
    function lukis(k) { isi.dataset.w = X.warna(k.slug); isi.replaceChildren.apply(isi, poster(k)); }
    lukis(U[0]);
    tempat.replaceChildren(isi);
    if (U.length > 1) tempat.appendChild(K.saring(U.map(function (k) { return [k.slug, k.nama]; }), U[0].slug, function (s) { lukis(U.filter(function (k) { return k.slug === s; })[0]); }, 'Kelas pilihan'));
  }
  function buka(ada) { A.$('[data-kursus-muat]').hidden = true; A.$('[data-kursus-kosong]').hidden = ada; A.$('[data-kursus-ada]').hidden = !ada; }
  if (daftar) daftarSemua().then(function (d) {
    if (!d.length) return buka(false);
    var ada = ['SD', 'SMP', 'SMA'].filter(function (j) { return d.some(function (k) { return k.jenjang === j; }); }), fokus = window.PBFokus && window.PBFokus.get().j, saring = A.$('[data-kursus-saring]');
    // the school level that the reader chose for the whole site
    var mau = { j: ada.length > 1 && ada.indexOf(fokus) >= 0 ? fokus : '', cari: '', buka: false }, hasil = el('p', '', { 'class': 'muted', role: 'status' });
    function lukis() {
      var kata = mau.cari.toLowerCase().split(/\s+/).filter(Boolean), L = d.filter(function (k) {
        var t = [k.nama, k.ket, k.jadwal, X.guru(k), k.jenjang, K.JENIS[k.jenis]].join(' ').toLowerCase();
        return (!mau.j || !k.jenjang || k.jenjang === mau.j) && (!mau.buka || X.buka(k)) && kata.every(function (w) { return t.indexOf(w) >= 0; });
      });
      daftar.dataset.jumlah = Math.min(d.length, 3);
      daftar.replaceChildren.apply(daftar, L.map(kartu));
      hasil.textContent = L.length ? (L.length < d.length ? L.length + ' dari ' + d.length + ' kelas' : '') : 'Tidak ada kelas yang cocok. Ubah pilihan atau katanya.';
    }
    if (ada.length > 1) saring.appendChild(K.saring([['', 'Semua']].concat(ada.map(function (j) { return [j, j]; })), mau.j, function (j) { mau.j = j; lukis(); }, 'Jenjang'));
    if (d.some(X.buka) && !d.every(X.buka) && d.length > 2) { var c = K.centang('Masih menerima murid'); c.masukan.addEventListener('change', function () { mau.buka = c.masukan.checked; lukis(); }); saring.appendChild(c); }
    if (d.length > 6) saring.appendChild(el('input', null, { type: 'search', placeholder: 'Cari materi, pengajar, atau hari', 'aria-label': 'Cari kelas', oninput: function (ev) { mau.cari = ev.target.value; lukis(); } }));
    if (saring.firstChild) saring.appendChild(hasil);
    var n = d.filter(X.buka).length, angka = A.$('[data-kursus-angka]');
    if (n && angka) { A.$('dd', angka).textContent = n; angka.hidden = false; }
    lukis(); atas(d); buka(true);
  }).catch(function (e) {
    // until the new kursus.sql is run, the server answers members only
    if (!S.ada() && e.status === 401) return A.$('[data-kursus-muat]').replaceChildren('Masuk dulu untuk melihat kelas yang dibuka. ', el('a', 'Masuk', { href: ROOT + 'login.html' + Akun.sini() }));
    buka(false);
  });

  // ---------------------------------------------------------------- one class
  // before the new kursus.sql is run, the list still has enough of a class to enroll
  function satuKelas() {
    var kode = K.param('k');
    return minta('kursus_info', { kode: kode }).catch(function (e) {
      if (!/PGRST202|schema cache/.test(e.kode + e.message)) throw e;
      return daftarSemua().then(function (d) { var k = d.filter(function (x) { return x.slug === kode; })[0]; if (!k) throw e; return Object.assign({ bab: [], sesi: [], untuk: '', capaian: '' }, k); });
    });
  }
  if (satu) satuKelas().then(function (k) {
    K.judul(k.nama);
    var fakta = [['Jenjang', k.jenjang || 'Semua jenjang'], ['Bentuk', 'Kelas ' + K.JENIS[k.jenis].toLowerCase()], ['Jadwal', X.jadwal(k).replace('Jadwal menyusul', 'Menyusul, diumumkan di halaman ini')], ['Tanggal', tanggal(k).replace(/^Mulai /, '')], ['Pengajar', X.guru(k)]];
    function bagian(judul, isi) { return el('section', [el('h2', judul)].concat(isi)); }
    var bio = k.pengajar.filter(function (g) { return g.bio; });
    var url = location.origin + location.pathname + '?k=' + k.slug, daftarkan = aksi(k), besar = el('strong', K.harga(k)), paket = el('nav', null, { 'class': 'ku-paket', 'aria-label': 'Pilihan paket', hidden: true });
    var bebas = k.saya !== 'aktif' && k.saya !== 'menunggu', kodeku = K.param('grup'), kode = bebas && (kodeku || X.grup(k).length) ? el('button', 'Punya kode grup dari teman?', { type: 'button', 'class': 'ku-kode', onclick: function () { ikutGrup(k); } }) : '';
    // with prices for friends the choice and the button come before the facts
    var beli = pilihGrup(k, daftarkan, besar);
    // on a phone the price stays in sight below, until the box with the button is on the screen
    var pita = X.buka(k) && !k.saya ? el('div', [el('strong', K.harga(k)), el('a', 'Daftar', { 'class': 'btn', href: '#daftar' })], { 'class': 'ku-pita' }) : '';
    satu.replaceChildren(el('header', [el('div', [el('p', el('a', 'Semua kelas', { href: 'index.html#kelas' })), el('h1', judul(k.nama)), k.ket ? K.paragraf(k.ket, 'lead') : '', k.status === 'buka' && k.mulai ? el('p', X.mulai(k), { 'class': 'ku-mulai' }) : '']), X.sampul(k)], { 'class': 'ku-kepala', 'data-w': X.warna(k.slug) }), el('div', [el('div', [
      k.termasuk ? bagian('Termasuk di paket ini', el('ul', k.termasuk.split('\n').filter(Boolean).map(function (x) { return el('li', x); }), { 'class': 'rk-capaian' })) : '',
      k.untuk ? bagian('Cocok untuk', K.paragraf(k.untuk)) : '',
      k.capaian ? bagian('Setelah kelas ini kamu bisa', el('ul', k.capaian.split('\n').filter(Boolean).map(function (x) { return el('li', x); }), { 'class': 'rk-capaian' })) : '',
      k.bab.length ? bagian('Silabus', el('ol', k.bab.map(function (b) { return el('li', [el('h3', b.judul), b.ket ? el('p', b.ket) : '', b.sesi ? el('p', b.sesi + ' pertemuan', { 'class': 'muted' }) : '']); }), { 'class': 'rk-silabus' })) : '',
      // a class without a description yet still says what a pupil gets
      k.untuk || k.capaian || k.bab.length ? '' : A.$('[data-kursus-isi]').content.cloneNode(true),
      k.pengajar.length ? bagian('Pengajar', bio.length ? bio.map(function (g) { return K.paragraf([el('strong', g.nama + '. '), g.bio]); }).concat(k.pengajar.length > bio.length ? el('p', 'Juga ' + k.pengajar.filter(function (g) { return !g.bio; }).map(function (g) { return g.nama; }).join(', ') + '.') : '') : el('p', X.guru(k))) : '',
      k.sesi.length ? bagian('Pertemuan terdekat', el('ul', k.sesi.map(function (s) { return el('li', [el('div', [el('strong', K.tanggal(s.mulai)), s.judul ? el('span', s.judul, { 'class': 'muted' }) : '']), el('span', K.rentang(s))]); }), { 'class': 'ks-baris' })) : '']),
    el('aside', [paket, besar, kursi(k)].concat(beli.firstChild ? [beli, daftarkan, kode] : [], el('dl', fakta.filter(function (f) { return f[1]; }).map(function (f) { return el('div', [el('dt', f[0]), el('dd', f[1])]); })), beli.firstChild ? [] : [daftarkan, kode], el('p', [el('span', 'Bagikan kelas ini'), el('a', 'WhatsApp', { href: 'https://wa.me/?text=' + encodeURIComponent(k.nama + ' di ' + (K.cfg.nama || document.title) + ': ' + url), target: '_blank', rel: 'noopener' }), el('button', 'Salin tautan', { type: 'button', onclick: function () { A.salin(url, 'Tautan kelas disalin.'); } })], { 'class': 'ku-bagi' })), { id: 'daftar', 'aria-label': 'Harga dan pendaftaran' })], { 'class': 'rk-satu' }));
    if (pita) { satu.appendChild(pita); if ('IntersectionObserver' in window) new IntersectionObserver(function (E) { pita.hidden = E[0].isIntersecting; }).observe(A.$('#daftar')); }
    // the link of a friend: kelas.html?k=..&grup=CODE
    if (bebas && kodeku) ikutGrup(k, kodeku);
    // back from the login, or a link straight to the window: kelas.html?k=..&daftar=2
    else if (bebas && K.param('daftar') && X.buka(k)) ikut(k, Number(K.param('daftar')));
    // the other packages of the same camp, and other classes, the same level first
    daftarSemua().then(function (d) {
      var S = X.paket(d, k);
      if (S.length > 1) { paket.append.apply(paket, S.map(function (x) { return el('a', [el('b', X.namaPaket(x)), el('span', K.harga(x))], { href: alamat(x), 'aria-current': x.slug === k.slug ? 'page' : null }); })); paket.hidden = false; }
      var L = d.filter(function (x) { return x.slug !== k.slug && S.indexOf(x) < 0 && X.buka(x) && !x.saya; }).sort(function (a, b) { return (b.jenjang === k.jenjang) - (a.jenjang === k.jenjang); }).slice(0, 3), lain = A.$('[data-kursus-lain]'), ul = A.$('ul', lain);
      if (!L.length) return;
      ul.dataset.jumlah = '3'; ul.append.apply(ul, L.map(kartu)); lain.hidden = false;
    }).catch(function () {});
  }).catch(function (e) {
    satu.replaceChildren(el('div', K.kosongHalaman(/PGRST202|schema cache/.test(e.kode + e.message) ? 'Halaman kelas belum tersedia' : e.message === 'tidak ada' ? 'Kelas ini tidak ada di daftar' : 'Kelas belum bisa dimuat', e.message === 'tidak ada' ? 'Mungkin sudah selesai, atau kelas privat.' : A.pesan(e), el('a', 'Lihat semua kelas', { 'class': 'btn', href: 'index.html#kelas' })), { style: 'padding-top:40px' }));
  });
})();

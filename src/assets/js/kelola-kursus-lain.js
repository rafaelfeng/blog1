// kelola-kursus.html, second part: the tabs with tickets and with the fees of the tutors.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, KK = window.KursusKelola = {}, terbuka = {};
  var JENIS = { privat: 'Kelas privat', kelas: 'Masalah di kelas', pengganti: 'Pengganti pengajar', lain: 'Pertanyaan' }, STATUS = { baru: ['Baru', 'tunggu'], proses: ['Diproses', 'jalan'], selesai: ['Selesai', 'beres'] };

  // who can stand in: free at the hour the session starts first, then the others
  function pengganti(c, t) {
    var x = new Date(t.sesi + 7 * 3600000), w = ((x.getUTCDay() + 6) % 7 + 1) * 100 + x.getUTCHours(), kelas = c.d.kelas.filter(function (k) { return k.slug === t.kursus; })[0];
    var L = c.d.pengajar.filter(function (g) { return g.status === 'aktif' && g.id !== t.dari.id; }).map(function (g) {
      var luang = g.waktu.indexOf(w) >= 0, cocok = !kelas || !kelas.jenjang || g.jenjang.indexOf(kelas.jenjang) >= 0;
      return { g: g, n: (luang ? 4 : 0) + (g.ganti ? 2 : 0) + (cocok ? 1 : 0), ket: [luang ? 'luang' : 'tidak menandai luang', g.ganti ? 'bersedia menggantikan' : '', cocok ? '' : 'jenjang lain'].filter(Boolean).join(', ') };
    }).sort(function (a, b) { return b.n - a.n; });
    if (!L.length) return A.bilang('Belum ada pengajar aktif lain.', 'no');
    var pilih = K.pilihan('Pengganti', L.map(function (x) { return [x.g.id, x.g.nama + ' (' + x.ket + ')']; }), L[0].g.id, 'Tanyakan dulu kesediaannya. Setelah dipilih, sesi ini muncul di halaman Mengajar miliknya.'), hubungi = el('p');
    function segar() { var g = L.filter(function (x) { return x.g.id === pilih.masukan.value; })[0].g; hubungi.replaceChildren(K.wa(g.wa, 'Halo ' + g.nama + ', bisakah menggantikan ' + (t.nama || '') + ' pada ' + K.tanggal(t.sesi) + ' pukul ' + K.jam(t.sesi) + ' WIB?', 'Tanya ' + g.nama + ' lewat WhatsApp') || ''); }
    pilih.masukan.addEventListener('change', segar); segar();
    c.dialog('Pilih pengganti', [el('p', t.nama + ', ' + K.tanggal(t.sesi) + ', ' + K.jam(t.sesi) + ' WIB.'), pilih, hubungi], 'Pasangkan', function () {
      var nama = L.filter(function (x) { return x.g.id === pilih.masukan.value; })[0].g.nama;
      return K.rpc('kelola_kursus_ganti', { nomor: t.nosesi, siapa: pilih.masukan.value }).then(function () { return K.rpc('kursus_tiket_balas', { nomor: t.no, p: { isi: 'Sesi ini akan diajar oleh ' + nama + '.', status: 'selesai' } }); });
    }, 'Pengganti dipasangkan.');
  }
  function tiket(c, t) {
    var s = STATUS[t.status], balas = A.isian('Balasan', { rows: 3, maxlength: 4000 });
    function kirim(status, kabar) { return function (ev) { if (!status && !balas.masukan.value.trim()) return A.bilang('Tulis dulu balasannya.', 'no'); var p = { isi: balas.masukan.value }; if (status) p.status = status; c.lakukan('kursus_tiket_balas', { nomor: t.no, p: p }, kabar)(ev); }; }
    var x = el('details', [el('summary', [el('span', [el('strong', t.judul), el('span', [JENIS[t.jenis], t.dari.nama, t.nama, A.jamPendek(t.berubah)].filter(Boolean).join(' · '))], { 'class': 'ks-sesi-nama' }), el('span', K.pil(s[0], s[1]), { 'class': 'ks-pil-baris' })]),
      el('div', [el('p', c.kontak(t.dari)), K.percakapan(t, t.dari.nama), balas, el('p', [A.tombol('Kirim balasan', kirim('', 'Balasan terkirim.')), t.jenis === 'pengganti' && t.sesi && t.status !== 'selesai' ? A.tombol('Pilih pengganti', function () { pengganti(c, t); }, true) : '',
        t.status === 'selesai' ? A.tombol('Buka lagi', kirim('proses', 'Tiket dibuka lagi.'), true) : A.tombol('Tandai selesai', kirim('selesai', 'Tiket selesai.'), true)], { 'class': 'akun-actions' })], { 'class': 'ks-sesi-isi ks-polos' })]);
    x.open = !!terbuka[t.no];
    x.addEventListener('toggle', function () { terbuka[t.no] = x.open; });
    return x;
  }
  KK.tiket = function (c) {
    var L = c.d.tiket, n = L.filter(function (t) { return t.status === 'baru'; }).length;
    return ['tiket', 'Tiket', n || '', function () { return L.length ? el('div', L.map(function (t) { return tiket(c, t); }), { 'class': 'ks-sesi' }) : K.kosong('Belum ada tiket', 'Pertanyaan, permintaan kelas privat, laporan, dan permintaan pengganti masuk ke sini.'); }, true];
  };
  KK.honor = function (c) {
    return ['honor', 'Honor', '', function () {
      var isi = el('div'), minta = 0, bulan = K.pilihBulan(lukis);
      function lukis(b) {
        var ini = ++minta;
        K.rpc('kelola_kursus_honor', { bulan: b }).then(function (L) {
          if (ini !== minta) return;
          function bayar(g, sudah) { return function () { K.rpc('kelola_kursus_bayar', { siapa: g.id, p: g.sesi.map(function (s) { return s.no; }), sudah: sudah }).then(function () { lukis(b); A.bilang(sudah ? 'Ditandai sudah dibayar.' : 'Tanda bayar dicabut.', 'ok'); }, A.gagal); }; }
          var semua = [].concat.apply([], L.map(function (g) { return g.sesi; })), total = semua.reduce(function (a, s) { return a + s.honor; }, 0), sisa = semua.reduce(function (a, s) { return a + (s.dibayar ? 0 : s.honor); }, 0);
          isi.replaceChildren.apply(isi, L.length ? [el('div', [el('p', ['Total ', el('strong', K.rupiah(total)), ', belum dibayar ', el('strong', K.rupiah(sisa)), '.']), A.tombol('Unduh CSV', function () {
            A.unduh(A.csv([['Pengajar', 'Tanggal', 'Kelas', 'Topik', 'Menit', 'Pengganti', 'Honor', 'Dibayar']].concat([].concat.apply([], L.map(function (g) { return g.sesi.map(function (s) { return [g.nama, K.isoHari(s.mulai), s.nama, s.judul, s.menit, s.ganti ? 'ya' : '', s.honor, s.dibayar ? K.isoHari(s.dibayar) : '']; }); })))), 'honor-' + b + '.csv');
          }, true)], { 'class': 'ka-antara' })].concat(L.map(function (g) {
            var belum = g.sesi.some(function (s) { return !s.dibayar; });
            return el('section', [el('div', [el('h2', g.nama), belum ? A.tombol('Tandai sudah dibayar', bayar(g, true)) : A.tombol('Cabut tanda bayar', bayar(g, false), true)], { 'class': 'ka-antara' }), K.tabelHonor(g.sesi)]);
          })) : [el('p', 'Belum ada jurnal yang terisi di bulan ini.', { 'class': 'ka-info' })]);
        }, function (e) { if (ini === minta) isi.replaceChildren(el('p', A.pesan(e), { 'class': 'login-msg no' })); });
      }
      bulan.segar();
      return [el('p', 'Dihitung dari jurnal yang sudah diisi. Honor per sesi diatur di tiap kelas; transfernya tetap kamu lakukan sendiri.', { 'class': 'muted' }), bulan, isi];
    }];
  };
})();

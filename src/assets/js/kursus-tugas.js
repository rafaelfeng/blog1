// The tab "Tugas" of a class (kursus/ruang.html). Pupils get the list with their marks; tutors make,
// show, copy and mark quizzes from here. See kursus-susun.js, kursus-kerja.js, kursus-periksa.js.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el;
  var STATUS = { nanti: ['Belum dibuka', ''], belum: ['Belum dikerjakan', 'tunggu'], jalan: ['Sedang dikerjakan', 'jalan'], lewat: ['Tidak dikerjakan', 'batal'], dikoreksi: ['Sedang dinilai', ''], selesai: ['Selesai', 'beres'] };
  function waktu(t) { return [t.soal + ' soal', t.menit ? t.menit + ' menit' : '', t.buka > Date.now() ? 'dibuka ' + A.jamPendek(t.buka) : '', t.tutup ? 'tenggat ' + A.jamPendek(t.tutup) : 'tanpa tenggat'].filter(Boolean).join(', '); }

  function murid(t) {
    var s = STATUS[t.status];
    return el('li', [el('div', [el('a', t.judul, { href: 'tugas.html?t=' + t.no }), el('span', waktu(t), { 'class': 'muted' })]),
      t.hasil ? el('strong', A.angka(t.hasil.nilai) + ' / ' + A.angka(t.hasil.maks), { 'class': 'ks-nilai' }) : K.pil(s[0], s[1])]);
  }
  function salin(c, t) {
    K.rpc('kursus_saya').then(function (s) {
      var L = [[c.kode, c.d.nama + ' (kelas ini)']].concat(s.mengajar.filter(function (k) { return k.slug !== c.kode && !k.ganti; }).map(function (k) { return [k.slug, k.nama]; }));
      var ke = K.pilihan('Salin ke kelas', L, L[L.length > 1 ? 1 : 0][0]);
      return A.dialog('Salin "' + t.judul + '"', [el('p', 'Salinannya masih tersembunyi. Atur waktunya di kelas tujuan, lalu tampilkan.'), ke], 'Salin', function () { return K.rpc('kursus_tugas_salin', { nomor: t.no, kode: ke.masukan.value }); })
        .then(function (ya) { if (ya) c.muat().then(function () { A.bilang('Tugas disalin.', 'ok'); }); });
    }).catch(A.gagal);
  }
  function guru(c, t) {
    function atur(p, kabar) { return function () { c.simpan('kursus_tugas_atur', { nomor: t.no, p: p }, kabar).catch(A.gagal); }; }
    return el('li', [el('div', [el('a', t.judul, { href: 'periksa.html?t=' + t.no }), el('span', waktu(t), { 'class': 'muted' }), el('span', t.kumpul + ' lembar terkumpul' + (t.mulai > t.kumpul ? ', ' + (t.mulai - t.kumpul) + ' masih mengerjakan' : ''), { 'class': 'muted' }),
      el('span', [t.tampil ? K.pil('Tampil', 'beres') : K.pil('Tersembunyi'), t.perlu ? K.pil(t.perlu + ' perlu dinilai', 'tunggu') : '', t.nilaiTampil ? '' : K.pil('Nilai belum dibagikan')], { 'class': 'ks-pil-baris' })]),
    el('p', [t.tampil && c.d.versi && t.buka <= Date.now() && !(t.tutup <= Date.now() && t.tutup) && t.kumpul < c.d.murid.length ? A.tombol('Ingatkan', function (ev) { var b = ev.currentTarget; b.disabled = true; K.rpc('kursus_ingatkan', { nomor: t.no }).then(function (n) { A.bilang(n + ' murid yang belum mengumpulkan mendapat kabar.', 'ok'); }, function (e) { b.disabled = false; A.gagal(e); }); }, true) : '', t.mulai ? el('a', t.perlu ? 'Nilai' : 'Lihat hasil', { 'class': 'btn' + (t.perlu ? '' : ' btn-ghost'), href: 'periksa.html?t=' + t.no }) : '',
      t.tampil ? A.tombol('Sembunyikan', atur({ tampil: false }, 'Tugas disembunyikan dari murid.'), true) : A.tombol('Tampilkan', atur({ tampil: true }, 'Murid sekarang bisa melihat tugas ini.')),
      A.tombol(t.nilaiTampil ? 'Tahan nilai' : 'Bagikan nilai', atur({ nilaiTampil: !t.nilaiTampil }, t.nilaiTampil ? 'Nilai disembunyikan dari murid.' : 'Murid sekarang bisa melihat nilainya.'), true),
      el('a', 'Ubah', { 'class': 'btn btn-ghost', href: 'susun.html?k=' + c.kode + '&t=' + t.no }), A.tombol('Salin', function () { salin(c, t); }, true),
      A.tombol('Hapus', function () { c.dialog('Hapus "' + t.judul + '"?', el('p', t.mulai ? t.mulai + ' lembar jawaban, foto, dan nilainya ikut terhapus dan tidak bisa dikembalikan. Kalau hanya ingin menutupnya, pilih Sembunyikan.' : 'Belum ada murid yang mengerjakannya.'), 'Hapus tugas', function () { return K.rpc('kursus_tugas_hapus', { nomor: t.no, yakin: true }); }, 'Tugas dihapus.', true); }, true)], { 'class': 'akun-actions' })]);
  }
  (window.KursusTab = window.KursusTab || {}).tugas = function (c) {
    var L = c.d.tugas, n = c.atur ? L.reduce(function (a, t) { return a + t.perlu; }, 0) : L.filter(function (t) { return t.status === 'belum' || t.status === 'jalan'; }).length;
    return ['tugas', 'Tugas', n || '', function () {
      var baru = c.atur ? el('a', 'Buat tugas', { 'class': 'btn', href: 'susun.html?k=' + c.kode }) : '';
      if (!L.length) return K.kosong('Belum ada tugas', c.atur ? 'Tulis soal sendiri atau ambil dari bank soal. Pilihan ganda dan isian dinilai otomatis.' : 'Tugas dan kuis dari pengajar muncul di sini.', baru || null);
      return [baru ? el('p', baru, { 'class': 'akun-actions ks-atas' }) : '', el('ul', L.map(c.atur ? function (t) { return guru(c, t); } : murid), { 'class': 'ks-baris' })];
    }, true];
  };
})();

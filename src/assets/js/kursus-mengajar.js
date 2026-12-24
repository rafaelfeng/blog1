// kursus/mengajar.html, the room of a tutor: today, calendar, classes, fee, free hours and profile.
// Someone who is not a tutor yet sees the application (kursus-pengajar.js).
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-mengajar]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, d = null, sesi = [];

  function telat(s) { return s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now(); }
  function kelas(k) {
    return P.kelas(k, 'ruang.html?k=' + k.slug, [k.ganti ? 'kamu pengganti di kelas ini' : k.terisi + ' murid', k.jadwal, k.status === 'selesai' ? 'sudah selesai' : ''].filter(Boolean).join(', '));
  }
  function hariIni() {
    var kini = K.hariKe(Date.now()), hari = sesi.filter(function (s) { return s.status === 'jadwal' && K.hariKe(s.mulai) === kini && !telat(s); }).length, jurnal = sesi.filter(telat), lembar = d.periksa.reduce(function (a, t) { return a + t.lembar; }, 0), tanya = d.tanya || [];
    var L = jurnal.map(function (s) { return { judul: 'Isi jurnal ' + (s.judul || s.nama), ket: s.nama + ', ' + K.kapan(s.mulai).toLowerCase(), href: P.ruang(s), k: s.kursus, tanda: K.hariKe(s.mulai) < kini ? 'terlambat' : 'hari ini', dekat: K.hariKe(s.mulai) < kini }; })
      .concat(tanya.map(function (q) { return { judul: q.judul, ket: 'Pertanyaan ' + q.dari + ', ' + q.nama, href: 'ruang.html?k=' + q.kursus + '#tanya-' + q.no, k: q.kursus, tanda: A.lalu(Date.now() - q.waktu), dekat: Date.now() - q.waktu > 2 * 86400000 }; }),
        d.periksa.map(function (t) { return { judul: 'Nilai ' + t.judul, ket: t.nama, href: 'periksa.html?t=' + t.no, k: t.kursus, tanda: t.lembar + ' lembar' }; }));
    var ringkas = P.kalimat([hari ? hari + ' kelas untuk diajar' : '', jurnal.length ? jurnal.length + ' jurnal yang belum diisi' : '', tanya.length ? tanya.length + ' pertanyaan' : '', lembar ? lembar + ' lembar untuk dinilai' : '']), aktif = d.mengajar.filter(function (k) { return k.status !== 'selesai'; });
    return [el('header', [el('h1', P.sapa(P.namaku())), el('p', ringkas ? 'Ada ' + ringkas + '.' : 'Tidak ada yang menunggu hari ini.')], { 'class': 'rk-sapa' }),
      sesi.length ? P.penggaris({ sesi: sesi }) : '',
      el('div', [el('div', [P.berikut(sesi, function (s) { return [K.masukSesi(s), el('a', 'Buka kelas', { 'class': 'btn btn-ghost', href: P.ruang(s) })]; }), P.bagian('Kelas yang kamu ajar', aktif.length ? P.daftarKelas(aktif.map(kelas)) : el('p', 'Belum ada kelas. Pengelola akan memasangkanmu dengan kelas. Sambil menunggu, isi waktu luangmu supaya mudah dicocokkan.', { 'class': 'ka-info' }))]),
        el('div', P.bagian('Perlu dikerjakan', P.perlu(L, 'Jurnal, pertanyaan, dan penilaian sudah beres.')))], { 'class': 'rk-dua' })];
  }
  function jadwal() {
    var depan = sesi.some(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); });
    return [depan ? el('p', A.tombol('Simpan ke kalender ponsel', function () { K.ics(sesi); }, true), { 'class': 'akun-actions' }) : '', P.penggaris({ sesi: sesi }), P.bagian('Sebulan', K.kalender(sesi, P.agenda()))];
  }
  function semuaKelas() {
    if (!d.mengajar.length) return [K.kosong('Belum ada kelas', 'Pengelola yang memasangkan pengajar dengan kelas.', el('a', 'Isi waktu luang', { 'class': 'btn', href: '#profil' }))];
    var lama = d.mengajar.filter(function (k) { return k.status === 'selesai'; }), aktif = d.mengajar.filter(function (k) { return k.status !== 'selesai'; });
    return [aktif.length ? P.daftarKelas(aktif.map(kelas)) : el('p', 'Tidak ada kelas yang sedang berjalan.', { 'class': 'ka-info' }), lama.length ? P.bagian('Sudah selesai', P.daftarKelas(lama.map(kelas))) : ''];
  }

  function gambar() {
    var g = d.pengajar, X = window.KursusPengajar;
    if (!g || g.status !== 'aktif') { window.onhashchange = null; K.judul('Mengajar'); K.remah('Mengajar'); return X.lamar(akar, g, muat); }
    sesi = d.sesi.filter(function (s) { return s.ajar; });
    K.layar(akar, { 'hari-ini': ['Hari ini', hariIni, true], jadwal: ['Jadwal', jadwal], kelas: ['Kelas', semuaKelas], honor: ['Honor', function () { return X.rekap(); }], profil: ['Waktu luang dan profil', function () { return X.luang(g); }] });
  }
  function muat() { return K.rpc('kursus_saya').then(function (x) { d = x; gambar(); }).catch(K.galatHalaman(akar, muat)); }
  muat();
})();

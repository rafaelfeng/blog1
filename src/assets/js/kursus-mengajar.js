// kursus/mengajar.html, the room of a tutor: today, calendar, classes, fee, free hours and profile.
// Others do not get here: the gate (gerbang.js) opens only for tutors.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-mengajar]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, d = null, sesi = [], kinerja = null;

  function telat(s) { return s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now(); }
  function kelas(k) {
    var n = sesi.filter(function (s) { return s.kursus === k.slug && telat(s); }).length, depan = sesi.filter(function (s) { return s.kursus === k.slug && s.status === 'jadwal' && s.mulai > Date.now(); })[0];
    return P.kartuKelas(k, 'ruang.html?k=' + k.slug, [k.ganti ? 'kamu pengganti di kelas ini' : k.terisi + ' murid', depan ? P.nanti(depan) : k.jadwal, k.status === 'selesai' ? 'sudah selesai' : ''].filter(Boolean).join(', '), n ? K.pil(n + ' jurnal menunggu', 'tunggu') : '');
  }
  // ---- the figures (kursus_kinerja); without supabase/alat-kursus.sql they stay out
  function jam(menit) { return A.angka(Math.round(menit / 6) / 10) + ' jam'; }
  function namaBulan(b) { return new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(new Date(b + '-15T00:00:00Z')); }
  function angka() {
    if (!kinerja) return '';
    var B = kinerja.bulan, ini = B[B.length - 1], lalu = B[B.length - 2], J = kinerja.jurnal, U = kinerja.umpan, belum = B.reduce(function (a, x) { return a + x.honor - x.dibayar; }, 0);
    return P.kartu([
      { nama: 'Jam mengajar bulan ini', isi: jam(ini.menit), ket: ini.sesi + ' sesi, bulan lalu ' + jam(lalu.menit), href: '#honor' },
      { nama: 'Jurnal tepat waktu', isi: J.dari ? J.tepat + ' dari ' + J.dari : 'Belum ada', ket: 'dalam 24 jam, tiga bulan terakhir', sisi: J.dari ? P.donat(100 * J.tepat / J.dari, 'Jurnal tepat waktu') : '' },
      { nama: 'Penilaian murid', isi: U ? A.angka(U.rata) + ' dari 5' : 'Belum cukup', ket: U ? 'rata-rata ' + U.dari + ' penilaian' : 'tampil setelah 5 penilaian dari 3 murid', sisi: U ? P.donat(100 * U.rata / 5, 'Penilaian murid') : '' },
      { nama: 'Honor bulan ini', isi: K.rupiah(ini.honor), ket: belum ? K.rupiah(belum) + ' belum dibayar' : 'semua sudah dibayar', href: '#honor' }]);
  }
  function grafikJam() {
    if (!kinerja) return '';
    return el('div', [P.bagian('Jam mengajar, enam bulan', P.kolom(kinerja.bulan.map(function (b) { return { nama: namaBulan(b.bulan), n: b.menit, teks: b.menit ? A.angka(Math.round(b.menit / 6) / 10) : '0' }; }), 'Jam mengajar per bulan')),
      P.bagian('Sejak awal', P.angka([['jam mengajar', A.angka(Math.round(kinerja.total.menit / 6) / 10)], ['sesi selesai', String(kinerja.total.sesi)], ['murid aktif', String(kinerja.murid)]]))], { 'class': 'rk-dua ra-honor' });
  }

  // the list of kursus-diminta.js stands between the greeting and the figures
  var diminta = null;
  function hariIni() {
    diminta = diminta || document.querySelector('[data-diminta]');
    var kini = K.hariKe(Date.now()), hari = sesi.filter(function (s) { return s.status === 'jadwal' && K.hariKe(s.mulai) === kini && !telat(s); }).length, jurnal = sesi.filter(telat), lembar = d.periksa.reduce(function (a, t) { return a + t.lembar; }, 0), tanya = d.tanya || [];
    var L = jurnal.map(function (s) { return { judul: 'Isi jurnal ' + (s.judul || s.nama), ket: s.nama + ', ' + K.kapan(s.mulai).toLowerCase(), href: P.ruang(s), k: s.kursus, tanda: K.hariKe(s.mulai) < kini ? 'terlambat' : 'hari ini', dekat: K.hariKe(s.mulai) < kini }; })
      .concat(tanya.map(function (q) { return { judul: q.judul, ket: 'Pertanyaan ' + q.dari + ', ' + q.nama, href: 'ruang.html?k=' + q.kursus + '#tanya-' + q.no, k: q.kursus, tanda: A.lalu(Date.now() - q.waktu), dekat: Date.now() - q.waktu > 2 * 86400000 }; }),
        d.periksa.map(function (t) { return { judul: 'Nilai ' + t.judul, ket: t.nama, href: 'periksa.html?t=' + t.no, k: t.kursus, tanda: t.lembar + ' lembar' }; }));
    var ringkas = P.kalimat([hari ? hari + ' kelas untuk diajar' : '', jurnal.length ? jurnal.length + ' jurnal yang belum diisi' : '', tanya.length ? tanya.length + ' pertanyaan' : '', lembar ? lembar + ' lembar untuk dinilai' : '']), aktif = d.mengajar.filter(function (k) { return k.status !== 'selesai'; });
    return [P.sambut(P.sapa(P.namaku()), ringkas ? 'Ada ' + ringkas + '.' : 'Tidak ada yang menunggu hari ini.', P.berikut(sesi, function (s) { return [K.masukSesi(s), el('a', 'Buka kelas', { 'class': 'btn btn-ghost', href: P.ruang(s) })]; })),
      diminta || '', angka(), sesi.length ? P.penggaris({ sesi: sesi }) : '',
      el('div', [el('div', [P.bagian('Perlu dikerjakan', P.perlu(L, 'Jurnal, pertanyaan, dan penilaian sudah beres.')), P.bagian('Kelas yang kamu ajar', aktif.length ? P.kartuDaftar(aktif.map(kelas)) : el('p', 'Belum ada kelas. Pengelola akan memasangkanmu dengan kelas. Sambil menunggu, isi waktu luangmu supaya mudah dicocokkan.', { 'class': 'ka-info' }))]),
        el('aside', [el('section', [el('h2', 'Kalender'), K.kalender(sesi, P.agenda())])], { 'class': 'ra-sisi', 'aria-label': 'Kalender' })], { 'class': 'ra-ruang' })];
  }
  function jadwal() {
    var depan = sesi.some(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); });
    return [depan ? el('p', A.tombol('Simpan ke kalender ponsel', function () { K.ics(sesi); }, true), { 'class': 'akun-actions' }) : '', P.penggaris({ sesi: sesi }), P.bagian('Sebulan', K.kalender(sesi, P.agenda()))];
  }
  function semuaKelas() {
    if (!d.mengajar.length) return [K.kosong('Belum ada kelas', 'Pengelola yang memasangkan pengajar dengan kelas.', el('a', 'Isi waktu luang', { 'class': 'btn', href: '#profil' }))];
    var isi = el('div'), status = 'jalan', cari = el('input', null, { type: 'search', placeholder: 'Cari kelas', 'aria-label': 'Cari kelas' });
    function lukis() {
      var q = cari.value.trim().toLowerCase(), L = d.mengajar.filter(function (k) { return (status === '' || (k.status === 'selesai') === (status === 'selesai')) && (k.nama + ' ' + k.jenjang).toLowerCase().indexOf(q) >= 0; });
      isi.replaceChildren(L.length ? P.kartuDaftar(L.map(kelas)) : el('p', q ? 'Tidak ada kelas yang cocok.' : 'Tidak ada kelas di bagian ini.', { 'class': 'ka-info' }));
    }
    cari.addEventListener('input', lukis); lukis();
    return [el('div', [K.saring([['jalan', 'Berjalan'], ['selesai', 'Selesai'], ['', 'Semua']], 'jalan', function (v) { status = v; lukis(); }, 'Status kelas'), d.mengajar.length > 3 ? cari : ''], { 'class': 'ra-cari' }), isi];
  }

  function gambar() {
    var g = d.pengajar, X = window.KursusPengajar;
    if (!g || g.status !== 'aktif') { window.onhashchange = null; K.judul('Mengajar'); K.remah('Mengajar'); if (g) X.henti(akar, g); return; }
    sesi = d.sesi.filter(function (s) { return s.ajar; });
    K.layar(akar, { 'hari-ini': ['Hari ini', hariIni, true], jadwal: ['Jadwal', jadwal], kelas: ['Kelas', semuaKelas], honor: ['Honor', function () { return [grafikJam()].concat(X.rekap()); }], profil: ['Waktu luang dan profil', function () { return X.luang(g); }] });
  }
  function muat() { return Promise.all([K.rpc('kursus_saya'), K.rpc('kursus_kinerja').catch(function () { return null; })]).then(function (x) { d = x[0]; kinerja = x[1]; gambar(); }).catch(K.galatHalaman(akar, muat)); }
  muat();
})();

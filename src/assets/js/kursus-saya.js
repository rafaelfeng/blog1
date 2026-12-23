// kursus/saya.html (pupils) and kursus/mengajar.html (tutors): the next session, work that waits,
// classes and the calendar. One answer of the server serves both (kursus_saya).
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kelasku], [data-mengajar]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, mengajar = akar.hasAttribute('data-mengajar');

  function bagian(judul, isi, sisi) { return el('section', [el('div', [el('h2', judul), sisi || ''], { 'class': 'ka-antara' })].concat(isi)); }
  function berikut(sesi) {
    var s = sesi.filter(function (x) { return x.status === 'jadwal' && x.mulai + x.menit * 60000 > Date.now(); })[0];
    if (!s) return '';
    var hitung = el('strong', '', { 'class': 'ks-hitung' });
    (function detak() {
      var t = s.mulai - Date.now();
      hitung.textContent = t <= 0 ? 'Sedang berlangsung' : 'Mulai ' + A.sisa(t) + ' lagi';
      if (document.contains(hitung) || t > 0) setTimeout(detak, 1000);
    })();
    return el('section', [el('div', [el('p', s.judul ? s.nama : 'Sesi berikutnya'), el('h2', s.judul || s.nama), el('p', K.kapan(s.mulai) + ', ' + K.rentang(s)), s.siapkan ? K.berTautan('Siapkan: ' + s.siapkan) : '', s.tempat && !K.tautan(s.tempat) ? el('p', 'Tempat: ' + s.tempat) : '']),
      el('div', [hitung, el('p', [K.masukSesi(s), el('a', 'Buka kelas', { 'class': 'btn btn-ghost', href: 'ruang.html?k=' + s.kursus + '#sesi-' + s.no })], { 'class': 'akun-actions' })])], { 'class': 'ks-berikut' });
  }
  function agenda(s) {
    var st = K.statusSesi(s);
    return el('a', [el('span', K.jam(s.mulai)), el('span', [el('strong', s.nama), el('span', [K.kapan(s.mulai), s.judul].filter(Boolean).join(' · '))]), st[1] ? K.pil(st[0], st[1]) : ''], { href: 'ruang.html?k=' + s.kursus + '#sesi-' + s.no, 'data-batal': s.status === 'batal' ? '1' : null });
  }
  function kalender(sesi) {
    return bagian('Kalender', K.kalender(sesi, agenda), sesi.some(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); }) ? A.tombol('Simpan ke kalender', function () { K.ics(sesi); }, true) : '');
  }
  function kelas(k, href, ket) {
    return el('li', el('a', [el('span', [K.pil(K.JENIS[k.jenis], k.jenis), k.jenjang ? K.pil(k.jenjang) : ''], { 'class': 'ks-pil-baris' }), el('strong', k.nama), el('span', ket)], { href: href }));
  }

  // ---------------------------------------------------------------- pupils
  function pendaftaran(k) {
    var r = K.cfg.rekening, bayar = k.harga > 0;
    return el('li', [el('div', [el('h3', k.nama), el('p', 'Pendaftaran nomor ' + k.no + '. ' + K.harga(k) + '.'),
      bayar && r ? el('p', ['Transfer ke ' + r.bank + ' ', el('strong', r.nomor), ' a.n. ' + r.nama + ', lalu kirim buktinya lewat WhatsApp.']) : el('p', 'Pengelola akan memeriksa pendaftaranmu.')]),
    el('p', [K.wa(K.cfg.wa, 'Halo, saya mendaftar kelas "' + k.nama + '", nomor pendaftaran ' + k.no + (bayar ? ', ' + K.harga(k) + '. Ini bukti transfernya:' : '. Mohon diperiksa.'), bayar ? 'Kirim bukti transfer' : 'Kabari pengelola', 'btn'),
      A.tombol('Batalkan', function () { A.dialog('Batalkan pendaftaran?', el('p', 'Pendaftaranmu di ' + k.nama + ' dihapus. Kalau sudah transfer, hubungi pengelola dulu.'), 'Batalkan pendaftaran', function () { return K.rpc('kursus_ikut_batal', { kode: k.slug }); }, true).then(function (ya) { if (ya) muat(); }); }, true)], { 'class': 'akun-actions' })], { id: 'daftar-' + k.no });
  }
  var TUGAS = { belum: ['Belum dikerjakan', 'tunggu'], jalan: ['Sedang dikerjakan', 'jalan'], nanti: ['Belum dibuka', ''] };
  function tugas(t) {
    var s = TUGAS[t.status];
    return el('li', [el('div', [el('a', t.judul, { href: 'tugas.html?t=' + t.no }), el('span', [t.nama, t.status === 'nanti' ? 'dibuka ' + A.jamPendek(t.buka) : t.tutup ? 'tenggat ' + A.jamPendek(t.tutup) : 'tanpa tenggat'].join(' · '), { 'class': 'muted' })]), K.pil(s[0], s[1])]);
  }
  function murid(d) {
    var aktif = d.kelas.filter(function (k) { return k.terbuka; }), tunggu = d.kelas.filter(function (k) { return k.ikut === 'menunggu'; }), lain = d.kelas.filter(function (k) { return !k.terbuka && k.ikut !== 'menunggu'; });
    var kerja = d.tugas.filter(function (t) { return TUGAS[t.status]; }), sesi = d.sesi.filter(function (s) { return !s.ajar; });
    if (!d.kelas.length) {
      akar.replaceChildren(K.kosong('Kamu belum ikut kelas', 'Setelah terdaftar, jadwal, materi, tugas, dan catatan setiap pertemuan muncul di sini.', [el('a', 'Lihat kelas yang dibuka', { 'class': 'btn', href: 'index.html' }), el('a', 'Minta kelas privat', { 'class': 'btn btn-ghost', href: 'bantuan.html#privat' })]));
      return;
    }
    A.tambah((akar.replaceChildren(), akar), [
      tunggu.length ? bagian('Menunggu persetujuan', el('ul', tunggu.map(pendaftaran), { 'class': 'ks-tunggu' })) : '',
      berikut(sesi),
      aktif.length ? el('div', [el('div', [
        bagian('Tugas', kerja.length ? el('ul', kerja.map(tugas), { 'class': 'ks-baris' }) : el('p', 'Tidak ada tugas yang menunggu.', { 'class': 'muted' })),
        bagian('Kelasmu', el('ul', aktif.map(function (k) { return kelas(k, 'ruang.html?k=' + k.slug, k.jadwal || k.pengajar.map(function (g) { return g.nama; }).join(', ')); }), { 'class': 'ks-kelas' })),
        d.rapor.length ? bagian('Rapor', el('ul', d.rapor.map(function (r) { return el('li', [el('div', [el('a', r.periode, { href: 'rapor.html?n=' + r.no }), el('span', r.nama + ' · terbit ' + K.tglPendek(r.terbit), { 'class': 'muted' })])]); }), { 'class': 'ks-baris' })) : '',
      ]), kalender(sesi)], { 'class': 'ks-dua' }) : '',
      lain.length ? bagian('Kelas lain', el('ul', lain.map(function (k) {
        return el('li', [el('div', [el('strong', k.nama), k.catatan ? el('span', 'Catatan: ' + k.catatan, { 'class': 'muted' }) : '']), K.pil(k.ikut === 'ditolak' ? 'Tidak diterima' : k.ikut === 'berhenti' ? 'Berhenti' : k.sampai ? 'Masa kelas sampai ' + K.tglIso(k.sampai) : 'Belum dibuka', 'batal')]);
      }), { 'class': 'ks-baris' })) : '',
      el('p', [el('a', 'Cari kelas lain', { href: 'index.html' }), el('a', 'Minta kelas privat', { href: 'bantuan.html#privat' }), el('a', 'Bantuan', { href: 'bantuan.html' })], { 'class': 'ks-kaki' }),
    ]);
    // the enrollment that was just made
    var h = /^#daftar-\d+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if (h) { A.bilang('Pendaftaran terkirim.', 'ok'); h.scrollIntoView({ block: 'center' }); }
  }

  // ---------------------------------------------------------------- tutors
  function guru(d) {
    var g = d.pengajar;
    if (!g || g.status !== 'aktif') { if (window.KursusLamar) window.KursusLamar(akar, g, muat); else akar.replaceChildren(K.kosong('Akun ini belum terdaftar sebagai pengajar', 'Hubungi pengelola situs untuk mulai mengajar di sini.')); return; }
    var sesi = d.sesi.filter(function (s) { return s.ajar; }), jurnal = sesi.filter(function (s) { return s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now(); });
    var perlu = jurnal.map(function (s) { return el('li', [el('div', [el('a', 'Isi jurnal ' + s.nama, { href: 'ruang.html?k=' + s.kursus + '#sesi-' + s.no }), el('span', K.kapan(s.mulai) + ', ' + K.rentang(s), { 'class': 'muted' })]), K.pil('Jurnal', 'tunggu')]); })
      .concat(d.periksa.map(function (t) { return el('li', [el('div', [el('a', 'Nilai ' + t.judul, { href: 'periksa.html?t=' + t.no }), el('span', t.nama, { 'class': 'muted' })]), K.pil(t.lembar + ' lembar', 'tunggu')]); }));
    A.tambah((akar.replaceChildren(), akar), [berikut(sesi), el('div', [el('div', [
      bagian('Perlu dikerjakan', perlu.length ? el('ul', perlu, { 'class': 'ks-baris' }) : el('p', 'Semua jurnal terisi dan semua tugas sudah dinilai.', { 'class': 'muted' })),
      bagian('Kelas yang kamu ajar', d.mengajar.length ? el('ul', d.mengajar.map(function (k) { return kelas(k, 'ruang.html?k=' + k.slug, k.ganti ? 'Kamu pengganti' : k.terisi + ' murid' + (k.jadwal ? ' · ' + k.jadwal : '')); }), { 'class': 'ks-kelas' }) : el('p', 'Belum ada kelas. Pengelola akan memasangkanmu dengan kelas.', { 'class': 'muted' })),
      el('div', null, { 'data-alat-pengajar': '' }),
    ]), kalender(sesi)], { 'class': 'ks-dua' })]);
    if (window.KursusPengajar) window.KursusPengajar(akar.querySelector('[data-alat-pengajar]'), g);
  }
  function muat() { return K.rpc('kursus_saya').then(mengajar ? guru : murid).catch(K.galatHalaman(akar, muat)); }
  muat();
})();

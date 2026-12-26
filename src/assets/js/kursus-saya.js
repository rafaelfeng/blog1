// kursus/saya.html, the room of a pupil: today, calendar, tasks, progress, invoices, parents.
// Everything comes from one answer of the server (kursus_saya); d.versi 2 has the newer parts.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kelasku]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, d = null, kerja = [], aktif = [], sesi = [], pr = [];
  var TUGAS = { belum: ['Belum dikerjakan', 'tunggu'], jalan: ['Sedang dikerjakan', 'jalan'], nanti: ['Belum dibuka', ''], lewat: ['Tidak dikerjakan', 'batal'], dikoreksi: ['Sedang dinilai', ''], selesai: ['Selesai', 'beres'] };
  function lama() { return K.kosong('Bagian ini belum tersedia', 'Pengelola perlu memperbarui basis data situs dulu.'); }

  // the group of the reader: who is in it, and the code while there is room
  function grup(k) {
    var g = k.grupku; if (!g) return '';
    var kode = g.kode.slice(0, 4) + '-' + g.kode.slice(4), url = new URL('kelas.html?k=' + k.slug + '&grup=' + g.kode, location.href).href, sisa = g.orang - g.isi.length;
    return el('div', [el('p', [el('strong', 'Grup ' + g.orang + ' orang'), ': ' + g.isi.join(', ')]), el('p', sisa ? 'Masih kurang ' + sisa + ' orang.' : 'Sudah lengkap.'),
      sisa ? el('p', ['Kode untuk temanmu ', el('span', kode, { 'class': 'rk-kode' })]) : '',
      sisa ? el('p', [el('a', 'Ajak lewat WhatsApp', { 'class': 'btn btn-ghost', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent('Ayo ikut ' + k.nama + ' bareng aku. Biayanya sudah masuk grupku. Buka ' + url + ' lalu masuk dengan akunmu. Kode grupnya ' + kode + '.') }), A.tombol('Salin tautan', function () { A.salin(url, 'Tautan grup disalin.'); }, true)], { 'class': 'akun-actions' }) : ''], { 'class': 'ks-grup' });
  }
  function pendaftaran(k) {
    var g = k.grupku, teman = g && !g.ketua, harga = k.bayar == null ? k.harga : k.bayar, r = K.cfg.rekening, bayar = harga > 0, biaya = g && g.ketua ? K.rupiah(harga) + ' untuk ' + g.orang + ' orang' : K.harga(k);
    return el('li', [el('div', [el('h3', k.nama), el('p', 'Pendaftaran nomor ' + k.no + '. ' + (teman ? 'Dibayar oleh ' + g.dari + ', kamu tidak perlu membayar.' : biaya + '.')),
      bayar && r ? el('p', ['Transfer ke ' + r.bank + ' ', el('strong', r.nomor), ' a.n. ' + r.nama + ', lalu kirim buktinya di sini atau lewat WhatsApp.']) : el('p', teman ? 'Kelasmu terbuka begitu pembayaran grupnya diterima.' : 'Pengelola akan memeriksa pendaftaranmu.'), grup(k)]),
    el('p', [bayar ? window.PBBayar.tombol({ jenis: 'daftar', rujuk: k.no, judul: 'Pendaftaran ' + k.nama + (g ? ', grup ' + g.orang + ' orang' : ''), harga: harga }) : '', K.wa(K.cfg.wa, 'Halo, saya mendaftar kelas "' + k.nama + '", nomor pendaftaran ' + k.no + (bayar ? ', ' + biaya + '. Ini bukti transfernya:' : '. Mohon diperiksa.'), bayar ? 'Lewat WhatsApp' : 'Kabari pengelola', bayar ? 'btn btn-ghost' : 'btn'),
      A.tombol('Batalkan', function () { A.dialog('Batalkan pendaftaran?', el('p', 'Pendaftaranmu di ' + k.nama + ' dihapus. ' + (g && g.ketua && g.isi.length > 1 ? 'Pendaftaran teman-teman di grupmu ikut dibatalkan. ' : '') + 'Kalau sudah transfer, hubungi pengelola dulu.'), 'Batalkan pendaftaran', function () { return K.rpc('kursus_ikut_batal', { kode: k.slug }); }, true).then(function (ya) { if (ya) muat(); }); }, true)], { 'class': 'akun-actions' })], { id: 'daftar-' + k.no });
  }
  function kurang(k) { return k.grupku && k.grupku.ketua && k.grupku.isi.length < k.grupku.orang; }
  function kelas(L) {
    return P.kartuDaftar(L.map(function (k) {
      var depan = sesi.filter(function (s) { return s.kursus === k.slug && s.status === 'jadwal' && s.mulai + s.menit * 60000 > Date.now(); })[0], n = kerja.filter(function (t) { return t.kursus === k.slug && t.status !== 'nanti'; }).length;
      return P.kartuKelas(k, 'ruang.html?k=' + k.slug, [k.pengajar.map(function (g) { return g.nama; }).join(', '), depan ? P.nanti(depan) : k.jadwal].filter(Boolean).join(', '), n ? K.pil(n + ' tugas', 'tunggu') : '');
    }));
  }
  function rata(N) { return N.length ? N.reduce(function (a, x) { return a + x.v; }, 0) / N.length : null; }
  // the last simulation stands in this browser (simulasi.js)
  function simulasi() {
    var L = []; try { L = JSON.parse(localStorage.getItem('pb.simulasi')) || []; } catch (e) {}
    return Array.isArray(L) ? L : [];
  }
  function angka() {
    var h = P.hadir(sesi), N = P.persen(d.tugas), r = rata(N), beres = pr.filter(function (s) { return s.prBeres; }).length, S = simulasi();
    return P.kartu([
      { nama: 'Kehadiran', isi: h.total ? (h.hadir || 0) + ' dari ' + h.total : 'Belum ada', ket: 'sesi dalam dua bulan', sisi: h.total ? P.donat(100 * (h.hadir || 0) / h.total, 'Kehadiran') : '', href: '#kemajuan' },
      { nama: 'Rata-rata nilai', isi: r == null ? 'Belum ada' : A.angka(Math.round(r)), ket: N.length ? 'dari ' + N.length + ' tugas' : 'tugas yang dinilai', sisi: r == null ? '' : P.donat(r, 'Rata-rata nilai'), href: '#kemajuan' },
      { nama: 'Pekerjaan rumah', isi: pr.length ? beres + ' dari ' + pr.length : 'Belum ada', ket: 'sudah selesai', sisi: pr.length ? P.donat(100 * beres / pr.length, 'Pekerjaan rumah selesai') : '', href: '#tugas' },
      { nama: 'Simulasi ujian', isi: S.length ? S.length + ' kali' : 'Coba satu', ket: 'naskah asli dengan batas waktu', href: K.ROOT + 'simulasi/index.html' + (S.length ? '#riwayat' : '') }]);
  }
  function ingatPr(s) { return { judul: 'Pekerjaan rumah ' + (s.judul || s.nama), ket: s.pr.length > 110 ? s.pr.slice(0, 108) + '…' : s.pr, href: P.ruang(s), k: s.kursus, kotak: P.pr(s), urut: s.mulai + 7 * 86400000 }; }

  // ---------------------------------------------------------------- today
  function hariIni() {
    var tunggu = d.kelas.filter(function (k) { return k.ikut === 'menunggu'; }), kini = K.hariKe(Date.now()), hari = sesi.filter(function (s) { return s.status === 'jadwal' && K.hariKe(s.mulai) === kini; }).length;
    if (!d.kelas.length) return [el('h1', P.sapa(P.namaku())), K.kosong('Kamu belum ikut kelas', 'Begitu kamu terdaftar di sebuah kelas, jadwal, materi, dan tugasnya muncul di sini.', [el('a', 'Lihat kelas yang dibuka', { 'class': 'btn', href: 'index.html#kelas' }), el('a', 'Minta kelas privat', { 'class': 'btn btn-ghost', href: 'bantuan.html#privat' })])];
    var bayar = (d.tagihan || []).filter(function (t) { return t.status === 'belum'; });
    var L = kerja.filter(function (t) { return t.status !== 'nanti'; }).map(function (t) { return { judul: t.judul, ket: t.nama + (t.status === 'jalan' ? ', sedang kamu kerjakan' : ''), href: 'tugas.html?t=' + t.no, k: t.kursus, tanda: t.tutup ? P.tenggat(t.tutup) : '', dekat: t.tutup && t.tutup - Date.now() < 2 * 86400000, urut: t.tutup || Infinity }; })
      .concat(pr.filter(function (s) { return !s.prBeres; }).map(ingatPr), bayar.map(function (t) { return { judul: 'Bayar ' + t.judul, ket: K.rupiah(t.jumlah) + ', ' + t.nama, href: '#tagihan', tanda: t.tenggat ? K.tglIso(t.tenggat) : '', dekat: t.tenggat && t.tenggat <= K.isoHari(Date.now()), urut: t.tenggat ? Date.parse(t.tenggat) : Infinity }; }))
      .sort(function (a, b) { return a.urut - b.urut; });
    var ringkas = P.kalimat([hari ? hari + ' kelas hari ini' : '', kerja.length ? kerja.length + ' tugas yang menunggu' : '', bayar.length ? bayar.length + ' tagihan' : '']);
    return [P.sambut(P.sapa(P.namaku()), aktif.length ? ringkas ? 'Ada ' + ringkas + '.' : 'Hari ini kosong. Tidak ada kelas atau tugas yang menunggu.' : '', aktif.length ? P.berikut(sesi, function (s) { return [K.masukSesi(s), el('a', 'Buka kelas', { 'class': 'btn btn-ghost', href: P.ruang(s) }), s.izin ? el('span', 'Kamu izin untuk sesi ini.') : P.tombolIzin(s, muat)]; }) : ''),
      tunggu.length ? P.bagian('Menunggu persetujuan', el('ul', tunggu.map(pendaftaran), { 'class': 'ks-tunggu' })) : '',
      // paid, but friends are still missing
      aktif.some(kurang) ? P.bagian('Ajak temanmu masuk', el('ul', aktif.filter(kurang).map(function (k) { return el('li', [el('h3', k.nama), grup(k)]); }), { 'class': 'ks-tunggu' })) : '',
      aktif.length ? angka() : '', aktif.length ? P.penggaris({ sesi: sesi, tugas: kerja }) : '',
      aktif.length ? el('div', [el('div', [P.bagian('Perlu dikerjakan', P.perlu(L.slice(0, 8), 'Semua tugas dan pekerjaan rumah sudah beres.'), L.length > 8 ? el('a', 'Semua ' + L.length, { href: '#tugas' }) : ''), P.bagian('Kelasmu', kelas(aktif))]),
        el('aside', [el('section', [el('h2', 'Kalender'), K.kalender(sesi, P.agenda())])], { 'class': 'ra-sisi', 'aria-label': 'Kalender' })], { 'class': 'ra-ruang' }) : '',
      kelasLain()];
  }
  function kelasLain() {
    var L = d.kelas.filter(function (k) { return !k.terbuka && k.ikut !== 'menunggu'; });
    return L.length ? P.bagian('Kelas sebelumnya', el('ul', L.map(function (k) {
      return el('li', [el('div', [el('strong', k.nama), k.catatan ? el('span', 'Catatan: ' + k.catatan, { 'class': 'muted' }) : '']), K.pil(k.ikut === 'ditolak' ? 'Tidak diterima' : k.ikut === 'berhenti' ? 'Berhenti' : k.sampai ? 'Masa kelas sampai ' + K.tglIso(k.sampai) : 'Belum dibuka', 'batal')]);
    }), { 'class': 'ks-baris' })) : '';
  }

  function jadwal() {
    var depan = sesi.some(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); });
    return [depan ? el('p', A.tombol('Simpan ke kalender ponsel', function () { K.ics(sesi); }, true), { 'class': 'akun-actions' }) : '', P.penggaris({ sesi: sesi, tugas: d.tugas }), P.bagian('Sebulan', K.kalender(sesi, P.agenda()))];
  }

  // ---------------------------------------------------------------- tasks
  function tugasBaris(t) {
    var s = TUGAS[t.status];
    return el('li', [el('div', [el('a', t.judul, { href: 'tugas.html?t=' + t.no }), el('span', [t.nama, t.status === 'nanti' ? 'dibuka ' + A.jamPendek(t.buka) : t.tutup ? 'tenggat ' + A.jamPendek(t.tutup) : 'tanpa tenggat'].join(', '), { 'class': 'muted' })]),
      t.hasil ? el('strong', A.angka(t.hasil.nilai) + ' / ' + A.angka(t.hasil.maks), { 'class': 'ks-nilai' }) : K.pil(s[0], s[1])]);
  }
  function tugas() {
    var isi = el('div'), B = { belum: kerja, selesai: d.tugas.filter(function (t) { return kerja.indexOf(t) < 0; }).reverse() };
    function lukis(j) {
      isi.replaceChildren();
      A.tambah(isi, j === 'pr' ? P.perlu(pr.map(ingatPr), 'Belum ada pekerjaan rumah dalam dua bulan terakhir.') : B[j].length ? el('ul', B[j].map(tugasBaris), { 'class': 'ks-baris' }) : el('p', j === 'belum' ? 'Tidak ada tugas yang menunggu.' : 'Tugas yang sudah selesai atau lewat tenggat muncul di sini.', { 'class': 'ka-info' }));
    }
    lukis('belum');
    return [K.saring([['belum', 'Perlu dikerjakan (' + kerja.length + ')'], ['selesai', 'Selesai']].concat(d.versi ? [['pr', 'Pekerjaan rumah (' + pr.filter(function (s) { return !s.prBeres; }).length + ')']] : []), 'belum', lukis, 'Tugas'), isi];
  }

  // ---------------------------------------------------------------- progress
  function kemajuan() {
    var isi = el('div'), ikut = d.kelas.filter(function (k) { return k.terbuka; });
    function lukis(k) {
      var S = sesi.filter(function (s) { return !k || s.kursus === k; }), h = P.hadir(S), N = P.persen(d.tugas.filter(function (t) { return !k || t.kursus === k; }).slice().sort(function (a, b) { return a.no - b.no; })), r = rata(N);
      isi.replaceChildren(); A.tambah(isi, [
        P.angka([['kehadiran', h.total ? Math.round(100 * (h.hadir || 0) / h.total) + '%' : '–'], ['rata-rata nilai tugas', N.length ? A.angka(Math.round(r)) : '–'], ['tugas dinilai', String(N.length)]]),
        el('div', [P.bagian('Nilai tugas', N.length ? P.grafik(N) : el('p', 'Grafik muncul setelah ada tugas yang dinilai.', { 'class': 'ka-info' })),
          P.bagian('Kehadiran', h.total ? [P.jejak(S), el('p', 'Hadir ' + (h.hadir || 0) + ' dari ' + h.total + ' sesi dalam dua bulan terakhir.')] : el('p', 'Belum ada sesi yang tercatat.', { 'class': 'ka-info' }))], { 'class': 'rk-dua' })]);
    }
    lukis('');
    return [ikut.length > 1 ? K.saring([['', 'Semua kelas']].concat(ikut.map(function (k) { return [k.slug, k.nama]; })), '', lukis, 'Kelas') : '', isi,
      P.bagian('Rapor', d.rapor.length ? el('ul', d.rapor.map(function (r) { return el('li', [el('div', [el('a', r.periode, { href: 'rapor.html?n=' + r.no }), el('span', r.nama + ', terbit ' + K.tglPendek(r.terbit), { 'class': 'muted' })]), el('a', 'Buka', { 'class': 'btn btn-ghost', href: 'rapor.html?n=' + r.no })]); }), { 'class': 'ks-baris' }) : el('p', 'Rapor muncul di sini setelah diterbitkan pengajar.', { 'class': 'ka-info' }))];
  }

  // ---------------------------------------------------------------- parents
  function keluarga() {
    if (!d.versi) return lama();
    var kotak = el('div');
    function kode() { K.rpc('kursus_wali_kode').then(function (x) { kotak.replaceChildren(el('p', [el('span', x.kode.slice(0, 4) + '-' + x.kode.slice(4), { 'class': 'rk-kode' })]), el('p', 'Berlaku untuk satu orang sampai ' + A.jamPendek(x.sampai) + ' WIB. Berikan hanya ke orang tua atau walimu.'), el('p', A.tombol('Salin kode', function () { A.salin(x.kode, 'Kode disalin.'); }, true), { 'class': 'akun-actions' })); }, A.gagal); }
    return [el('p', 'Orang tua bisa melihat jadwal, kehadiran, nilai, rapor, dan tagihanmu dari akun mereka sendiri. Mereka tidak bisa melihat pertanyaanmu di kelas atau jawabanmu di tugas.', { 'class': 'lead' }),
      d.wali.length ? P.bagian('Yang mengikuti kelasmu', el('ul', d.wali.map(function (w) { return el('li', [el('strong', w.nama), A.tombol('Putuskan', function () { A.dialog('Putuskan ' + w.nama + '?', el('p', 'Akun ini tidak bisa lagi melihat kelasmu.'), 'Putuskan', function () { return K.rpc('kursus_wali_lepas', { siapa: w.id }); }, true).then(function (ya) { if (ya) muat(); }); }, true)]); }), { 'class': 'ks-baris' })) : '',
      P.bagian(d.wali.length ? 'Tambah orang tua' : 'Undang orang tua', [el('ol', [el('li', 'Buat kode di bawah ini.'), el('li', ['Minta orang tuamu masuk dengan akunnya sendiri, lalu buka ', el('strong', 'Untuk orang tua'), ' di menu Kelas.']), el('li', 'Mereka memasukkan kodenya di sana.')]), el('p', A.tombol('Buat kode', kode), { 'class': 'akun-actions' }), kotak])];
  }

  function gambar() {
    aktif = d.kelas.filter(function (k) { return k.terbuka; }); sesi = d.sesi.filter(function (s) { return !s.ajar; });
    kerja = d.tugas.filter(function (t) { return /^(belum|jalan|nanti)$/.test(t.status); });
    pr = d.versi ? sesi.filter(function (s) { return s.status === 'selesai' && s.pr; }).reverse() : [];
    K.layar(akar, { 'hari-ini': ['Hari ini', hariIni, true], jadwal: ['Jadwal', jadwal], tugas: ['Tugas', tugas], kemajuan: ['Kemajuan', kemajuan], tagihan: ['Tagihan', function () { return d.versi ? P.tagihan(d.tagihan, muat) : lama(); }], keluarga: ['Orang tua', keluarga] });
    // the enrollment that was just made
    var h = /^#daftar-\d+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if (h) { A.bilang('Pendaftaran terkirim.', 'ok'); h.scrollIntoView({ block: 'center' }); }
  }
  function muat() { return K.rpc('kursus_saya').then(function (x) { d = x; gambar(); }).catch(K.galatHalaman(akar, muat)); }
  muat();
})();

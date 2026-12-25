// kursus/keluarga.html, the room of a parent: how each child is doing, the calendar with "cannot come",
// marks and reports, and the invoices. A child gives a code once (kursus-saya.js, "Orang tua").
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-keluarga]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, d = null, siapa = null;

  function formKode(muda) {
    var kode = A.isian('Kode dari anakmu', { required: true, maxlength: 12, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'ABCD-1234' }), b = el('button', 'Hubungkan', { type: 'submit', 'class': muda ? 'btn btn-ghost' : 'btn' });
    var f = el('form', [kode, el('p', b, { 'class': 'akun-actions' })], { 'class': 'ks-sempit' });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); b.disabled = true;
      K.rpc('kursus_wali_pasang', { kode: kode.masukan.value.toUpperCase().replace(/[^A-Z0-9]/g, '') }).then(function (nama) { return muat().then(function () { A.bilang('Akunmu sekarang terhubung dengan ' + nama + '.', 'ok'); }); }).catch(function (e) { b.disabled = false; A.gagal(e); });
    });
    return f;
  }
  function kosong() {
    window.onhashchange = null; K.judul('Ruang orang tua'); K.remah('Ruang orang tua');
    akar.replaceChildren(el('h1', 'Ikuti belajar anakmu'), el('p', 'Ikuti perkembangan anakmu dari akunmu sendiri: jadwal, kehadiran, nilai, rapor, dan tagihannya. Hubungkan dulu dengan kode dari anakmu.', { 'class': 'lead' }),
      P.bagian('Cara mendapatkan kode', el('ol', [el('li', 'Anakmu masuk ke akunnya dan membuka ruang belajar.'), el('li', ['Ia memilih ', el('strong', 'Orang tua'), ', lalu ', el('strong', 'Buat kode'), '.']), el('li', 'Tulis kode itu di bawah. Kodenya berlaku tiga hari dan hanya untuk satu orang.')])), formKode());
  }

  // the parts are the same for every child; the choice stays while you move between them
  function untukAnak(isi) {
    return function () {
      var kotak = el('div');
      function lukis(id) { siapa = id; var a = d.anak.filter(function (x) { return x.id === id; })[0]; kotak.replaceChildren(); A.tambah(kotak, isi(a)); }
      if (!d.anak.some(function (x) { return x.id === siapa; })) siapa = d.anak[0].id;
      lukis(siapa);
      return [d.anak.length > 1 ? K.saring(d.anak.map(function (x) { return [x.id, x.nama]; }), siapa, lukis, 'Anak') : '', kotak];
    };
  }
  function tanpaTautan(s) { return null; }
  function agenda(s) { return P.agenda(tanpaTautan)(s); }
  var HADIR = { hadir: ['Hadir', 'beres'], izin: ['Izin', ''], sakit: ['Sakit', ''], alpa: ['Tanpa kabar', 'batal'] };

  function ringkasan(a) {
    var aktif = a.kelas.filter(function (k) { return k.ikut === 'aktif'; }), h = P.hadir(a.sesi), N = P.persen(a.tugas.slice().sort(function (x, y) { return x.no - y.no; })), buka = a.tagihan.filter(function (t) { return t.status === 'belum'; });
    var lewat = a.tugas.filter(function (t) { return t.status === 'lewat' && t.tutup > Date.now() - 14 * 86400000; }), kerja = a.tugas.filter(function (t) { return t.status === 'belum' || t.status === 'jalan'; });
    var L = buka.map(function (t) { return { judul: 'Bayar ' + t.judul, ket: K.rupiah(t.jumlah) + ', ' + t.nama, href: '#tagihan', k: t.kursus, tanda: t.tenggat ? K.tglIso(t.tenggat) : '', dekat: t.tenggat && t.tenggat <= K.isoHari(Date.now()) }; })
      .concat(kerja.map(function (t) { return { judul: t.judul, ket: t.nama + ', belum dikerjakan', k: t.kursus, tanda: t.tutup ? P.tenggat(t.tutup) : '', dekat: t.tutup && t.tutup - Date.now() < 86400000 }; }),
        lewat.map(function (t) { return { judul: t.judul, ket: t.nama + ', tidak dikerjakan', k: t.kursus, tanda: 'lewat tenggat', dekat: true }; }));
    var catatan = a.sesi.filter(function (s) { return s.catatan; }).slice(-4).reverse(), depan = a.sesi.filter(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); })[0];
    if (!a.kelas.length) return K.kosong(a.nama + ' belum ikut kelas', 'Setelah terdaftar, kehadiran dan nilainya muncul di sini.', el('a', 'Lihat kelas yang dibuka', { 'class': 'btn', href: 'index.html#kelas' }));
    return [el('header', [el('h1', a.nama), el('p', depan ? 'Kelas berikutnya ' + K.kapan(depan.mulai).toLowerCase() + ' pukul ' + K.jam(depan.mulai) + ' WIB: ' + (depan.judul ? depan.judul + ', ' : '') + depan.nama + '.' : 'Belum ada sesi berikutnya yang dijadwalkan.')], { 'class': 'rk-sapa' }),
      P.angka([['kehadiran', h.total ? Math.round(100 * (h.hadir || 0) / h.total) + '%' : '–'], ['rata-rata nilai tugas', N.length ? A.angka(Math.round(N.reduce(function (x, y) { return x + y.v; }, 0) / N.length)) : '–'], ['kelas yang diikuti', String(aktif.length)]]),
      el('div', [el('div', [P.bagian('Kelas', el('ul', a.kelas.map(function (k) {
        var kini = k.bab.filter(function (b) { return !b.selesai; })[0], m = k.maju;
        return el('li', [el('div', [el('strong', k.nama), el('span', [k.pengajar.map(function (g) { return g.nama; }).join(', '), k.jadwal].filter(Boolean).join(', '), { 'class': 'muted' }), k.ikut === 'menunggu' ? el('span', 'Pendaftaran menunggu persetujuan') : kini ? el('span', 'Sedang belajar: ' + kini.judul) : '', k.sampai ? el('span', 'Dibayar sampai ' + K.tglIso(k.sampai), { 'class': 'muted' }) : '']), m.dari ? el('div', [K.ukur(m.sesi, m.dari, m.sesi + ' dari ' + m.dari + ' sesi selesai'), el('small', m.sesi + ' dari ' + m.dari + ' sesi')], { 'class': 'rk-sisi' }) : '']);
      }), { 'class': 'ks-baris' })),
      P.bagian('Catatan pengajar', catatan.length ? el('ul', catatan.map(function (s) { return el('li', el('div', [K.paragraf(s.catatan), el('span', (s.judul || s.nama) + ', ' + K.tglPendek(s.mulai), { 'class': 'muted' })])); }), { 'class': 'ks-baris' }) : el('p', 'Catatan untuk ' + a.nama + ' muncul di sini setelah ditulis pengajar.', { 'class': 'ka-info' }))]),
      el('div', P.bagian('Perlu diperhatikan', P.perlu(L, 'Tidak ada tagihan atau tugas yang menunggu.')))], { 'class': 'rk-dua' }),
      el('details', [el('summary', 'Hubungkan anak lain, atau putuskan'), formKode(true), el('p', A.tombol('Putuskan dari ' + a.nama, function () { A.dialog('Putuskan dari ' + a.nama + '?', el('p', 'Kamu tidak lagi melihat kelasnya. Untuk menghubungkan lagi, minta kode baru.'), 'Putuskan', function () { return K.rpc('kursus_wali_lepas', { siapa: a.id }); }, true).then(function (ya) { if (ya) muat(); }); }, true), { 'class': 'akun-actions' })], { 'class': 'rk-lain' })];
  }
  function jadwal(a) {
    var depan = a.sesi.filter(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); }).slice(0, 6), lalu = a.sesi.filter(function (s) { return s.status === 'selesai'; }).slice(-10).reverse();
    return [P.penggaris({ sesi: a.sesi, tugas: a.tugas, ke: tanpaTautan, keTugas: tanpaTautan }),
      el('div', [el('div', [P.bagian('Sesi berikutnya', depan.length ? el('ul', depan.map(function (s) { return el('li', [el('div', [el('strong', s.judul || s.nama), el('span', (s.judul ? s.nama + ', ' : '') + K.kapan(s.mulai) + ', ' + K.rentang(s), { 'class': 'muted' }), s.izin ? el('span', 'Izin: ' + s.izin) : '']), P.tombolIzin(s, muat, a)]); }), { 'class': 'ks-baris' }) : el('p', 'Belum ada sesi berikutnya.', { 'class': 'ka-info' })),
        P.bagian('Yang sudah dipelajari', lalu.length ? el('ul', lalu.map(function (s) { var x = HADIR[s.hadir]; return el('li', [el('div', [el('strong', s.judul || s.nama), el('span', K.tglPendek(s.mulai) + (s.judul ? ', ' + s.nama : ''), { 'class': 'muted' }), K.paragraf(s.ringkas), s.pr ? el('span', 'Pekerjaan rumah ' + (s.prBeres ? 'sudah selesai' : 'belum ditandai selesai') + ': ' + s.pr) : '']), x ? K.pil(x[0], x[1]) : '']); }), { 'class': 'ks-baris' }) : el('p', 'Jurnal setiap sesi muncul di sini.', { 'class': 'ka-info' }))]),
      el('div', P.bagian('Sebulan', K.kalender(a.sesi, agenda)))], { 'class': 'rk-dua' })];
  }
  function nilai(a) {
    var N = P.persen(a.tugas.slice().sort(function (x, y) { return x.no - y.no; })), h = P.hadir(a.sesi), T = { belum: 'Belum dikerjakan', jalan: 'Sedang dikerjakan', nanti: 'Belum dibuka', lewat: 'Tidak dikerjakan', dikoreksi: 'Sedang dinilai', selesai: 'Selesai' };
    return [el('div', [P.bagian('Nilai tugas', N.length ? P.grafik(N) : el('p', 'Grafik muncul setelah ada tugas yang dinilai.', { 'class': 'ka-info' })), P.bagian('Kehadiran', h.total ? [P.jejak(a.sesi), el('p', 'Hadir ' + (h.hadir || 0) + ' dari ' + h.total + ' sesi dalam dua bulan terakhir' + (h.alpa ? ', ' + h.alpa + ' kali tanpa kabar' : '') + '.')] : el('p', 'Belum ada sesi yang tercatat.', { 'class': 'ka-info' }))], { 'class': 'rk-dua' }),
      P.bagian('Rapor', a.rapor.length ? el('ul', a.rapor.map(function (r) { return el('li', [el('div', [el('a', r.periode, { href: 'rapor.html?n=' + r.no }), el('span', r.nama + ', terbit ' + K.tglPendek(r.terbit), { 'class': 'muted' })]), el('a', 'Buka', { 'class': 'btn btn-ghost', href: 'rapor.html?n=' + r.no })]); }), { 'class': 'ks-baris' }) : el('p', 'Rapor muncul di sini setelah diterbitkan pengajar.', { 'class': 'ka-info' })),
      a.tugas.length ? P.bagian('Semua tugas', el('ul', a.tugas.map(function (t) { return el('li', [el('div', [el('strong', t.judul), el('span', t.nama + (t.tutup ? ', tenggat ' + A.jamPendek(t.tutup) : ''), { 'class': 'muted' })]), t.hasil ? el('strong', A.angka(t.hasil.nilai) + ' / ' + A.angka(t.hasil.maks), { 'class': 'ks-nilai' }) : K.pil(T[t.status], t.status === 'lewat' ? 'batal' : '')]); }), { 'class': 'ks-baris' })) : ''];
  }

  function gambar() {
    if (!d.anak.length) return kosong();
    K.layar(akar, { ringkasan: ['Ringkasan', untukAnak(ringkasan), true], jadwal: ['Jadwal', untukAnak(jadwal)], nilai: ['Nilai', untukAnak(nilai)], tagihan: ['Tagihan', untukAnak(function (a) { return P.tagihan(a.tagihan, muat); })] });
  }
  function muat() { return K.rpc('kursus_keluarga').then(function (x) { d = x; gambar(); }).catch(K.galatHalaman(akar, muat)); }
  muat();
})();

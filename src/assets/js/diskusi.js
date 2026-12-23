// Under a problem of the bank: its topic of the forum, and the form "Laporkan kesalahan"
// (docs/diskusi.md). The posts themselves are drawn by utas.js.
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun, D = window.PBDiskusi, kotak = document.querySelector('[data-diskusi]');
  if (!S || !D || !kotak) return;
  function $(s, r) { return (r || document).querySelector(s); }
  var el = D.el, tombol = D.tombol, kode = kotak.getAttribute('data-diskusi'), wadah = $('[data-dk-isi]', kotak), topik = null;

  // ---------------------------------------------------------------- error report
  var JENIS = [['soal', 'Teks soal salah atau tidak lengkap'], ['jawaban', 'Jawaban salah'], ['solusi', 'Penyelesaian salah atau kurang jelas'], ['gambar', 'Gambar salah atau tidak muncul'], ['terjemahan', 'Terjemahan salah'], ['sumber', 'Sumber atau tahun salah'], ['lain', 'Lainnya']];
  function namaJenis(j) { return JENIS.filter(function (x) { return x[0] === j; })[0][1]; }
  var lapor = $('[data-lapor-soal]');
  if (lapor) lapor.addEventListener('click', function () {
    if (!D.anggota()) { location.href = D.ROOT + 'login.html?next=' + encodeURIComponent(location.pathname + location.search); return; }
    D.dialog('Laporkan kesalahan', [
      D.isian('Yang salah', el('select', JENIS.map(function (j) { return el('option', j[1], { value: j[0] }); }), { name: 'jenis' })),
      D.isian('Jelaskan kesalahannya', el('textarea', null, { name: 'teks', rows: 5, minlength: 5, maxlength: 2000, required: true, placeholder: 'Misalnya: seharusnya $x^2+1$, bukan $x^2-1$' })),
    ], 'Kirim laporan', function (f) {
      return S.rpc('diskusi_lapor_soal', { kode: kode, jenis: f.elements.jenis.value, teks: f.elements.teks.value }).then(function () {
        if (topik && topik.data()) topik.muat().catch(function () {});
        return 'Terima kasih. Pengelola akan memeriksa laporanmu, dan jawabannya muncul di bawah soal ini.';
      });
    });
  });

  if (!D.anggota()) {
    var a = Akun.get();
    if (a) wadah.replaceChildren(el('p', a.server ? ['Sesimu berakhir. ', el('a', 'Masuk lagi', { href: D.ROOT + 'login.html?next=' + encodeURIComponent(location.pathname) }), ' untuk membuka diskusi.'] : 'Diskusi terbuka untuk akun yang masuk dengan email. Akun lama dengan nama pengguna belum bisa ikut.', { 'class': 'dk-tamu' }));
    return;
  }

  var STATUS = { baru: 'Menunggu diperiksa', selesai: 'Sudah diperbaiki', tolak: 'Sudah diperiksa, tidak diubah' };
  var laporanku = el('ul', null, { 'class': 'dk-laporanku', 'aria-label': 'Laporanmu tentang soal ini', hidden: true }), isi = el('div', null, { 'class': 'ut' });
  function mulai() {
    wadah.replaceChildren(el('p', 'Memuat diskusi…', { 'class': 'muted', role: 'status' }));
    topik = D.utas(isi, {
      kode: kode, kosong: 'Belum ada diskusi untuk soal ini. Mulai dengan pertanyaan atau cara lain.',
      link: function (no) { return '#komentar-' + no; },
      setelah: function (d) {
        $('#dk-judul').replaceChildren('Diskusi' + (d.topik.jumlah ? ' (' + d.topik.jumlah + ')' : ''), el('a', 'Buka di forum', { href: D.ROOT + 'forum/index.html?t=' + encodeURIComponent(kode), 'class': 'dk-forum' }));
        laporanku.hidden = !d.laporanku.length;
        laporanku.replaceChildren.apply(laporanku, d.laporanku.map(function (l) {
          return el('li', [el('strong', STATUS[l.status] + '. '), 'Laporanmu (' + namaJenis(l.jenis).toLowerCase() + ', ' + D.tanggal(l.dibuat) + ')', l.tanggapan ? ': ' + l.tanggapan : '.']);
        }));
        if (!isi.isConnected) wadah.replaceChildren(laporanku, isi);
      },
    });
    topik.muat(/^#komentar-\d+$/.test(location.hash) ? location.hash.slice(10) : null).catch(function (e) {
      // before supabase/forum.sql has been run there is no discussion to show
      if (e.kode === 'PGRST202' && !(Akun.get() || {}).pengelola) { kotak.hidden = true; if (lapor) lapor.hidden = true; return; }
      wadah.replaceChildren(el('p', D.pesan(e), { 'class': 'login-msg no', role: 'status' }), el('p', tombol('Coba lagi', mulai), { 'class': 'akun-actions' }));
    });
  }
  // asked for only when the reader comes near it
  if (/^#(diskusi|komentar-\d+)$/.test(location.hash) || !window.IntersectionObserver) mulai();
  else {
    var amati = new IntersectionObserver(function (x) { if (x.some(function (y) { return y.isIntersecting; })) { amati.disconnect(); mulai(); } }, { rootMargin: '300px' });
    wadah.replaceChildren(el('p', 'Memuat diskusi…', { 'class': 'muted' }));
    amati.observe(kotak);
  }
})();

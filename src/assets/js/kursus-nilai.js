// The tab "Murid" for tutors: attendance, the mark book of all quizzes, and private notes about a pupil.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, NAMA = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' };
  function catat(c, m) {
    var isi = A.isian('Catatan', { rows: 6, maxlength: 2000, nilai: m.catatan }, 'Hanya dibaca pengajar kelas ini dan pengelola, tidak oleh murid.');
    c.dialog('Catatan tentang ' + m.nama, isi, 'Simpan', function () { return K.rpc('kursus_catatan', { kode: c.kode, siapa: m.id, p: { isi: isi.masukan.value } }); }, 'Catatan disimpan.');
  }
  function daftar(c) {
    var d = c.d, sesi = d.sesi.filter(function (s) { return s.status === 'selesai'; });
    return el('ul', d.murid.map(function (m) {
      var n = {}, total = 0;
      sesi.forEach(function (s) { var h = s.hadir[m.id]; if (h) { n[h.s] = (n[h.s] || 0) + 1; total++; } });
      return el('li', [el('div', [el('strong', m.nama), el('span', [m.kelas.replace(/,.*/, ''), m.sekolah].filter(Boolean).join(', '), { 'class': 'muted' }), m.pesan ? K.paragraf('“' + m.pesan + '”', 'muted') : '', m.catatan ? K.paragraf(m.catatan, 'ks-catatan') : '']),
        el('div', [el('div', sesi.slice(-20).map(function (s) { var h = s.hadir[m.id]; return el('i', null, { 'data-h': h ? h.s : '', title: K.tglPendek(s.mulai) + ': ' + (h ? NAMA[h.s] : 'tidak tercatat') }); }), { 'class': 'ks-jejak', 'aria-hidden': 'true' }),
          el('span', total ? 'Hadir ' + (n.hadir || 0) + ' dari ' + total + ' sesi' : 'Belum ada kehadiran'), c.atur && m.catatan !== undefined ? A.tombol(m.catatan ? 'Ubah catatan' : 'Tulis catatan', function () { catat(c, m); }, true, { 'class': 'ks-tautan' }) : ''], { 'class': 'ks-murid-kanan' })]);
    }), { 'class': 'ks-baris' });
  }
  function buku(c, tempat) {
    K.rpc('kursus_buku_nilai', { kode: c.kode }).then(function (x) {
      if (!x.tugas.length) return tempat.replaceChildren(el('p', 'Buku nilai terisi setelah ada tugas yang tampil.', { 'class': 'ka-info' }));
      function persen(n, t) { return n && n.beres && t.maks ? 100 * n.n / t.maks : null; }
      function rata(L) { L = L.filter(function (v) { return v != null; }); return L.length ? L.reduce(function (a, b) { return a + b; }, 0) / L.length : null; }
      function angka(v) { return v == null ? '–' : A.angka(Math.round(v)); }
      var baris = x.murid.map(function (m) { var N = x.tugas.map(function (t) { return persen(m.nilai[t.no], t); }); return { m: m, N: N, r: rata(N) }; });
      tempat.replaceChildren(el('div', [el('p', 'Dalam persen dari nilai tertinggi. Rata-rata hanya menghitung tugas yang sudah dinilai.', { 'class': 'muted' }), A.tombol('Unduh CSV', function () {
        A.unduh(A.csv([['Nama', 'Rata-rata (%)'].concat(x.tugas.map(function (t) { return t.judul + ' (maks ' + t.maks + ')'; }))].concat(baris.map(function (b) { return [b.m.nama, b.r == null ? '' : Math.round(b.r * 10) / 10].concat(x.tugas.map(function (t) { var n = b.m.nilai[t.no]; return n && n.beres ? n.n : ''; })); }))), 'nilai-' + c.kode + '.csv');
      }, true)], { 'class': 'ka-antara' }), el('div', el('table', [el('thead', el('tr', [el('th', 'Murid'), el('th', 'Rata-rata')].concat(x.tugas.map(function (t) { return el('th', el('a', t.judul, { href: 'periksa.html?t=' + t.no })); })))),
        el('tbody', baris.map(function (b) { return el('tr', [el('th', b.m.nama, { scope: 'row' }), el('td', el('strong', angka(b.r)))].concat(b.N.map(function (v, i) { var n = b.m.nilai[x.tugas[i].no]; return el('td', n && !n.beres ? 'perlu dinilai' : angka(v), { 'data-s': n && !n.beres ? 'tunggu' : v == null ? 'kosong' : v >= 80 ? 'benar' : v >= 50 ? 'sebagian' : 'salah' }); }))); })),
        el('tfoot', el('tr', [el('th', 'Rata-rata kelas', { scope: 'row' }), el('td', angka(rata(baris.map(function (b) { return b.r; }))))].concat(x.tugas.map(function (t, i) { return el('td', angka(rata(baris.map(function (b) { return b.N[i]; })))); }))))]), { 'class': 'ks-tabel', tabindex: '0', role: 'region', 'aria-label': 'Buku nilai' }));
    }).catch(function (e) { tempat.replaceChildren(el('p', A.pesan(e), { 'class': 'ka-info' })); });
  }
  (window.KursusTab = window.KursusTab || {}).murid = function (c) {
    return ['murid', 'Murid', c.d.murid.length || '', function () {
      if (!c.d.murid.length) return K.kosong('Belum ada murid', 'Murid muncul di sini setelah pendaftarannya disetujui pengelola.');
      var tempat = el('div', el('p', 'Memuat…', { 'class': 'muted' }));
      var penuh = c.atur && c.d.versi; if (penuh) buku(c, tempat);
      return [el('h2', 'Kehadiran'), daftar(c)].concat(penuh ? [el('h2', 'Buku nilai'), tempat] : []);
    }];
  };
})();

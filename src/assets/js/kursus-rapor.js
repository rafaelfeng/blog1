// Progress reports: the tab "Rapor" of a class (kursus/ruang.html) and one report to read, print or
// save as PDF (kursus/rapor.html?n=). Attendance, topics and marks are counted by the server and
// stay as they were on the day the report was published.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, akar = document.querySelector('[data-rapor]');
  var ASPEK = [['paham', 'Pemahaman konsep'], ['mandiri', 'Bekerja mandiri'], ['aktif', 'Keaktifan di kelas'], ['tekun', 'Ketekunan dan PR']], NILAI = ['', 'Perlu dibantu', 'Berkembang', 'Baik', 'Sangat baik'];

  // ---------------------------------------------------------------- the tab; writing one is in kursus-guru-tab.js
  (window.KursusTab = window.KursusTab || {}).rapor = function (c) {
    var L = c.d.rapor, G = c.atur && window.KursusGuru;
    return ['rapor', 'Rapor', L.length || '', function () {
      var baru = G && c.d.murid.length ? A.tombol('Tulis rapor', function () { G.rapor(c); }) : '';
      if (!L.length) return K.kosong('Belum ada rapor', c.atur ? 'Rapor merangkum kehadiran, materi, dan nilai tugas satu murid, ditambah penilaianmu.' : 'Rapor muncul di sini setelah diterbitkan pengajar.', baru || null);
      return [baru ? el('p', baru, { 'class': 'akun-actions ks-atas' }) : '', el('ul', L.map(function (r) {
        return el('li', [el('div', [el('a', (r.nama ? r.nama + ', ' : '') + r.periode, { href: 'rapor.html?n=' + r.no }), el('span', K.tglIso(r.dari) + ' sampai ' + K.tglIso(r.hingga), { 'class': 'muted' })]),
          el('p', G ? G.raporBaris(c, r) : el('a', 'Buka', { 'class': 'btn btn-ghost', href: 'rapor.html?n=' + r.no }), { 'class': 'akun-actions' })]);
      }), { 'class': 'ks-baris' })];
    }];
  };

  // ---------------------------------------------------------------- one report
  if (!akar || !K.wajibMasuk()) return;
  function gambar(r) {
    var h = r.angka.hadir, total = h.hadir + h.izin + h.sakit + h.alpa, T = r.angka.tugas, i = r.isi;
    document.title = 'Rapor ' + r.murid + ', ' + r.periode; K.remah('Rapor ' + r.murid);
    akar.replaceChildren(el('article', [
      el('header', [el('div', [el('p', K.cfg.nama), el('h1', 'Rapor ' + r.murid), el('p', [r.kursus, r.periode, K.tglIso(r.dari) + ' sampai ' + K.tglIso(r.hingga)].join(', '))]), r.terbit ? '' : K.pil('Draf, belum terbit', 'tunggu')]),
      el('div', ASPEK.map(function (a) { var n = Number(i[a[0]] || 0); return el('div', [K.sudut(n, 4, a[1] + ': ' + (NILAI[n] || 'belum dinilai')), el('strong', a[1]), el('span', NILAI[n] || 'Belum dinilai')]); }), { 'class': 'ks-rapor-aspek' }),
      el('section', [el('h2', 'Kehadiran'), el('p', total ? [el('strong', 'Hadir ' + h.hadir + ' dari ' + total + ' sesi'), [['izin', h.izin], ['sakit', h.sakit], ['tanpa kabar', h.alpa]].filter(function (x) { return x[1]; }).map(function (x) { return ', ' + x[0] + ' ' + x[1]; }).join('') + '.'] : 'Belum ada sesi yang tercatat di periode ini.')]),
      r.angka.materi.length ? el('section', [el('h2', 'Yang dipelajari'), el('ul', r.angka.materi.map(function (m) { return el('li', m); }))]) : '',
      T.length ? el('section', [el('h2', 'Nilai tugas'), el('table', [el('tbody', T.map(function (t) { return el('tr', [el('th', t.judul, { scope: 'row' }), el('td', A.angka(t.nilai) + ' / ' + A.angka(t.maks)), el('td', el('div', el('span', null, { style: 'width:' + (t.maks ? Math.round(100 * t.nilai / t.maks) : 0) + '%' }), { 'class': 'ka-maju' }))]); }))])]) : '',
      ['kuat', 'tingkatkan', 'saran'].map(function (k, n) { return i[k] ? el('section', [el('h2', ['Yang sudah kuat', 'Yang perlu ditingkatkan', 'Saran untuk belajar di rumah'][n]), K.paragraf(i[k])]) : ''; }),
      el('footer', ['Ditulis oleh ' + r.pengajar, r.terbit ? ', ' + K.tglPendek(r.terbit) : '', '.']),
    ].flat(), { 'class': 'ks-rapor' }), el('p', [A.tombol('Cetak atau simpan PDF', function () { window.print(); }), A.tombol('Kembali', function () { if (history.length > 1) history.back(); else location.href = 'saya.html'; }, true)], { 'class': 'akun-actions ks-atas' }));
  }
  function awal() { K.rpc('kursus_rapor', { nomor: Number(K.param('n')) }).then(gambar).catch(K.galatHalaman(akar, awal)); }
  awal();
})();

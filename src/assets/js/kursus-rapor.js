// Progress reports: the tab "Rapor" of a class (kursus/ruang.html) and one report to read, print or
// save as PDF (kursus/rapor.html?n=). Attendance, topics and marks are counted by the server and
// stay as they were on the day the report was published.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, akar = document.querySelector('[data-rapor]');
  var ASPEK = [['paham', 'Pemahaman konsep'], ['mandiri', 'Bekerja mandiri'], ['aktif', 'Keaktifan di kelas'], ['tekun', 'Ketekunan dan PR']], NILAI = ['', 'Perlu dibantu', 'Berkembang', 'Baik', 'Sangat baik'];

  // ---------------------------------------------------------------- the tab
  function tulis(c, r) {
    var lama = !!r, d = c.d, i;
    r = r || { isi: {} }; i = r.isi;
    var murid = lama ? el('p', el('strong', r.nama)) : K.pilihan('Murid', d.murid.map(function (m) { return [m.id, m.nama]; }), d.murid[0].id);
    var kini = K.isoHari(Date.now()), periode = A.isian('Periode', { maxlength: 80, required: true, nilai: r.periode || K.bulan(Date.now()) }), dari = A.isian('Dari', { type: 'date', required: true, nilai: r.dari || kini.slice(0, 8) + '01' }), hingga = A.isian('Sampai', { type: 'date', required: true, nilai: r.hingga || kini });
    var nilai = ASPEK.map(function (a) {
      return el('fieldset', [el('legend', a[1]), el('div', [1, 2, 3, 4].map(function (n) { var x = el('input', null, { type: 'radio', name: 'r-' + a[0], value: n }); x.checked = String(i[a[0]] || '') === String(n); return el('label', [x, el('span', NILAI[n])]); }), { 'class': 'ks-pilih' })], { 'class': 'ks-aspek' });
    });
    var kuat = A.isian('Yang sudah kuat', { rows: 3, maxlength: 2000, nilai: i.kuat || '' }), tingkat = A.isian('Yang perlu ditingkatkan', { rows: 3, maxlength: 2000, nilai: i.tingkatkan || '' }), saran = A.isian('Saran untuk belajar di rumah', { rows: 3, maxlength: 2000, nilai: i.saran || '' });
    var terbit = K.centang('Terbitkan ke murid', !!r.terbit);
    c.dialog(lama ? 'Ubah rapor' : 'Tulis rapor', [murid, periode, K.baris(dari, hingga), el('p', 'Kehadiran, materi, dan nilai tugas di antara dua tanggal itu dihitung sendiri.', { 'class': 'muted' })].concat(nilai, kuat, tingkat, saran, terbit), 'Simpan', function () {
      var isi = { kuat: kuat.masukan.value, tingkatkan: tingkat.masukan.value, saran: saran.masukan.value };
      ASPEK.forEach(function (a, n) { var x = A.$('input:checked', nilai[n]); isi[a[0]] = x ? x.value : ''; });
      var p = { periode: periode.masukan.value, dari: dari.masukan.value, hingga: hingga.masukan.value, isi: isi, terbit: terbit.masukan.checked };
      if (lama) p.no = r.no; else p.id = murid.masukan.value;
      return K.rpc('kursus_rapor_simpan', { kode: c.kode, p: p });
    }, 'Rapor disimpan.');
  }
  (window.KursusTab = window.KursusTab || {}).rapor = function (c) {
    var L = c.d.rapor;
    return ['rapor', 'Rapor', L.length || '', function () {
      var baru = c.atur && c.d.murid.length ? A.tombol('Tulis rapor', function () { tulis(c); }) : '';
      if (!L.length) return K.kosong('Belum ada rapor', c.atur ? 'Rapor merangkum kehadiran, materi, dan nilai tugas satu murid, ditambah penilaianmu.' : 'Rapor muncul di sini setelah diterbitkan pengajar.', baru || null);
      return [baru ? el('p', baru, { 'class': 'akun-actions ks-atas' }) : '', el('ul', L.map(function (r) {
        return el('li', [el('div', [el('a', (r.nama ? r.nama + ', ' : '') + r.periode, { href: 'rapor.html?n=' + r.no }), el('span', K.tglIso(r.dari) + ' sampai ' + K.tglIso(r.hingga), { 'class': 'muted' })]),
          el('p', [c.atur ? K.pil(r.terbit ? 'Terbit' : 'Draf', r.terbit ? 'beres' : '') : '', c.atur ? A.tombol('Ubah', function () { tulis(c, r); }, true) : el('a', 'Buka', { 'class': 'btn btn-ghost', href: 'rapor.html?n=' + r.no }),
            c.atur ? A.tombol('Hapus', function () { c.dialog('Hapus rapor ' + r.nama + '?', el('p', r.periode), 'Hapus', function () { return K.rpc('kursus_rapor_hapus', { nomor: r.no }); }, 'Rapor dihapus.', true); }, true) : ''], { 'class': 'akun-actions' })]);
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

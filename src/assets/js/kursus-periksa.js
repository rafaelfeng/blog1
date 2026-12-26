// kursus/periksa.html?t=<quiz>: the tutor marks the sheets of a quiz and sees how the class did.
// Automatic marks can be replaced; an empty box means automatic again.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-periksa]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, no = Number(K.param('t')), d = null, siapa = null;
  function perlu(m) { return m.selesai && !m.beres; }
  function status(m) { return !m.mulai ? ['Belum mulai', ''] : !m.selesai ? ['Mengerjakan', 'jalan'] : perlu(m) ? ['Perlu dinilai', 'tunggu'] : ['Selesai', 'beres']; }

  function lembar(m, segarkan) {
    if (!m.selesai) return K.kosong(m.mulai ? m.nama + ' masih mengerjakan' : m.nama + ' belum mulai', m.mulai ? 'Lembarnya terbuka setelah dikumpulkan atau waktunya habis.' : '');
    var kotak = [], komentar = A.isian('Komentar untuk ' + m.nama, { rows: 3, maxlength: 2000, nilai: m.komentar }, 'Dibaca murid bersama nilainya.');
    var isi = d.butir.map(function (b, i) {
      var j = m.jawab[i], ada = j.isi || j.foto.length, x = el('input', null, { type: 'number', step: 'any', max: b.poin, min: Math.min(0, b.salah), 'aria-label': 'Nilai soal ' + b.no, placeholder: b.jenis === 'uraian' ? '' : A.angka(j.manual ? 0 : j.nilai) }), c = el('textarea', null, { rows: 2, maxlength: 1000, 'aria-label': 'Catatan soal ' + b.no, placeholder: 'Catatan untuk murid (boleh kosong)' });
      if (j.manual) x.value = j.nilai;
      c.value = j.catatan;
      kotak.push({ no: b.no, x: x, c: c });
      return el('section', [el('div', [el('h3', 'Soal ' + b.no), ada ? '' : K.pil('Kosong'), b.jenis !== 'uraian' && ada ? K.pil(j.benar ? 'Benar' : 'Salah', j.benar ? 'beres' : 'batal') : ''], { 'class': 'ks-soal-atas' }),
        el('details', [el('summary', 'Lihat soal' + (b.bahas ? ' dan pembahasan' : '')), K.isiSoal(b), b.bahas ? el('div', [el('strong', 'Pembahasan'), A.html(K.latex(b.bahas))]) : '']),
        K.jawaban({ jenis: b.jenis, opsi: b.opsi, kunci: b.kunci, jawab: j.isi, foto: j.foto, benar: j.benar }, true),
        el('div', [el('label', [x, el('span', 'dari ' + A.angka(b.poin))], { 'class': 'ks-beri' }), b.jenis === 'uraian' && b.poin % 1 === 0 && b.poin <= 10 ? el('span', Array.apply(null, Array(b.poin + 1)).map(function (_, n) { return A.tombol(String(n), function () { x.value = n; x.dispatchEvent(new Event('input')); }, true, { 'aria-label': 'Beri nilai ' + n + ' untuk soal ' + b.no }); }), { 'class': 'ks-angka' }) : ''], { 'class': 'ks-nilai-baris' }), c], { 'class': 'ks-kotak' });
    });
    function simpan(selesai) {
      return function (ev) {
        var b = ev.currentTarget; b.disabled = true;
        K.rpc('kursus_nilai', { nomor: no, siapa: m.id, p: { butir: kotak.map(function (k) { return { no: k.no, nilai: k.x.value === '' ? null : Number(k.x.value), catatan: k.c.value }; }), komentar: komentar.masukan.value, selesai: selesai } }).then(ambil).then(function () {
          var L = d.murid.filter(perlu);
          if (selesai) siapa = (L[0] || { id: m.id }).id;
          segarkan(); A.bilang(!selesai ? 'Tersimpan.' : L.length ? 'Nilai ' + m.nama + ' selesai. Lanjut ke ' + L[0].nama + '.' : 'Semua lembar sudah dinilai.', 'ok');
          if (selesai && L.length) akar.scrollIntoView();
        }, function (e) { b.disabled = false; A.gagal(e); });
      };
    }
    return [el('div', [el('h2', m.nama), el('strong', A.angka(m.total.nilai) + ' / ' + A.angka(m.total.maks), { 'class': 'ks-nilai' })], { 'class': 'ka-antara' }), el('p', m.kumpul ? 'Dikumpulkan ' + A.jamPendek(m.kumpul) + ' WIB, setelah ' + Math.max(1, Math.round((m.kumpul - m.mulai) / 60000)) + ' menit.' : '', { 'class': 'muted' })].concat(isi, el('section', [komentar, el('p', [A.tombol(m.beres ? 'Simpan perubahan' : 'Selesai dinilai', simpan(true)), m.beres ? '' : A.tombol('Simpan dulu', simpan(false), true)], { 'class': 'akun-actions' })], { 'class': 'ks-kotak' }));
  }
  function tabLembar() {
    var kiri = el('div', null, { 'class': 'ks-murid-daftar', role: 'group', 'aria-label': 'Murid' }), kanan = el('div');
    function segarkan() {
      if (!siapa) siapa = (d.murid.filter(perlu)[0] || d.murid.filter(function (m) { return m.selesai; })[0] || d.murid[0]).id;
      kiri.replaceChildren.apply(kiri, d.murid.map(function (m) { var s = status(m); return el('button', [el('strong', m.nama), m.beres ? el('span', A.angka(m.total.nilai)) : K.pil(s[0], s[1])], { type: 'button', 'aria-pressed': String(m.id === siapa), onclick: function () { siapa = m.id; segarkan(); } }); }));
      var lencana = A.$('.ka-tab small', akar), n = d.murid.filter(perlu).length;
      if (lencana) { lencana.textContent = n; lencana.hidden = !n; }
      kanan.replaceChildren(); A.tambah(kanan, lembar(d.murid.filter(function (m) { return m.id === siapa; })[0], segarkan));
    }
    if (!d.murid.length) return K.kosong('Belum ada murid', 'Kelas ini belum punya murid aktif.');
    segarkan();
    return el('div', [kiri, kanan], { 'class': 'ks-periksa' });
  }
  function tabRekap() {
    var L = d.murid.filter(function (m) { return m.selesai; });
    if (!L.length) return K.kosong('Belum ada lembar yang terkumpul', 'Rekap muncul setelah murid mengumpulkan.');
    var maks = L[0].total.maks, rata = L.reduce(function (a, m) { return a + m.total.nilai; }, 0) / L.length;
    function sel(j, b) { return el('td', A.angka(j.nilai), { 'data-s': !(j.isi || j.foto.length) ? 'kosong' : j.nilai >= b.poin ? 'benar' : j.nilai > 0 ? 'sebagian' : b.jenis === 'uraian' && !j.manual ? 'tunggu' : 'salah' }); }
    return [el('div', [el('p', ['Rata-rata ', el('strong', A.angka(rata) + ' dari ' + A.angka(maks)), ', nilai tengah ', el('strong', A.angka(window.KontesLib.median(L.map(function (m) { return m.total.nilai; })))), ', ' + L.length + ' dari ' + d.murid.length + ' murid.']), A.tombol('Unduh CSV', function () {
      A.unduh(A.csv([['Nama', 'Nilai', 'Maksimal'].concat(d.butir.map(function (b) { return 'Soal ' + b.no; }), 'Dikumpulkan')].concat(L.map(function (m) { return [m.nama, m.total.nilai, m.total.maks].concat(m.jawab.map(function (j) { return j.nilai; }), A.jamPendek(m.kumpul)); }))), 'nilai-' + no + '.csv');
    }, true)], { 'class': 'ka-antara' }),
    el('div', el('table', [el('thead', el('tr', [el('th', 'Murid'), el('th', 'Nilai')].concat(d.butir.map(function (b) { return el('th', b.no, { title: 'Soal ' + b.no }); })))),
      el('tbody', L.slice().sort(function (a, b) { return b.total.nilai - a.total.nilai; }).map(function (m) { return el('tr', [el('th', m.nama, { scope: 'row' }), el('td', el('strong', A.angka(m.total.nilai)))].concat(m.jawab.map(function (j, i) { return sel(j, d.butir[i]); }))); })),
      el('tfoot', el('tr', [el('th', 'Rata-rata', { scope: 'row' }), el('td', A.angka(rata))].concat(d.butir.map(function (b, i) { return el('td', A.angka(L.reduce(function (a, m) { return a + m.jawab[i].nilai; }, 0) / L.length)); }))))]), { 'class': 'ks-tabel', tabindex: '0', role: 'region', 'aria-label': 'Nilai per soal' }),
    el('p', 'Hijau: penuh. Kuning: sebagian. Merah: salah. Abu-abu: kosong.', { 'class': 'muted' })];
  }
  function ambil() { return K.rpc('kursus_tugas_guru', { nomor: no }).then(function (x) { d = x; }); }
  function muat() {
    return ambil().then(function () {
      var isi = el('div'), n = d.murid.filter(perlu).length;
      K.judul(d.judul); K.remah([el('a', d.nama, { href: 'ruang.html?k=' + d.kursus + '#tugas' }), ' / ' + d.judul]);
      function bagi() { K.rpc('kursus_tugas_atur', { nomor: no, p: { nilaiTampil: !d.nilaiTampil } }).then(muat).then(function () { A.bilang(d.nilaiTampil ? 'Murid sekarang bisa melihat nilainya.' : 'Nilai disembunyikan dari murid.', 'ok'); }).catch(A.gagal); }
      akar.replaceChildren(el('header', [el('div', [el('h1', d.judul), el('p', d.nilaiTampil ? 'Nilai terlihat oleh murid setelah selesai dinilai.' : 'Nilai belum dibagikan ke murid.', { 'class': 'muted' })]), el('p', [A.tombol(d.nilaiTampil ? 'Tahan nilai' : 'Bagikan nilai', bagi, d.nilaiTampil), el('a', 'Ubah tugas', { 'class': 'btn btn-ghost', href: 'susun.html?k=' + d.kursus + '&t=' + no })], { 'class': 'akun-actions' })], { 'class': 'ks-kepala' }), isi);
      K.tab(isi, [['lembar', 'Lembar jawaban', n || '', tabLembar, true], ['rekap', 'Rekap nilai', '', tabRekap], ['pengawasan', 'Pengawasan', '', function () { return window.PBJagaAtur.laporan('kuis', no, 'murid'); }]], 'Bagian penilaian');
    });
  }
  function awal() { muat().catch(K.galatHalaman(akar, awal)); }
  awal();
})();

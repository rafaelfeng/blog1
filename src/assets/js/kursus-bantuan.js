// kursus/bantuan.html: questions and requests to the manager (tickets). #privat opens the request for a
// private class at once. Only the writer and the managers read a ticket, never the tutor of the class.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-bantuan]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, d = null;
  var JENIS = { privat: 'Kelas privat', kelas: 'Masalah di kelas', pengganti: 'Pengganti pengajar', lain: 'Pertanyaan' }, STATUS = { baru: ['Terkirim', 'tunggu'], proses: ['Dibalas', 'jalan'], selesai: ['Selesai', 'beres'] };
  function terkirim(ya) { if (ya) muat().then(function () { A.bilang('Terkirim. Jawabannya muncul di halaman ini.', 'ok'); }, A.gagal); }

  function privat() {
    var jenjang = K.pilihan('Jenjang', [['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']], ((window.PBFokus && window.PBFokus.get().j) || 'SMA').replace(/^(?!SD$|SMP$|SMA$).*/, 'SMA')), topik = A.isian('Materi atau target', { rows: 3, maxlength: 1500, required: true, placeholder: 'Persiapan OSN-K, ingin kuat di geometri' });
    var waktu = A.isian('Hari dan jam yang cocok', { rows: 2, maxlength: 500, required: true, placeholder: 'Selasa atau Kamis, 19.00 sampai 21.00 WIB' }), orang = A.isian('Jumlah murid', { type: 'number', min: 1, max: 20, nilai: 1 });
    A.dialog('Minta kelas privat', [el('p', 'Ceritakan apa yang kamu butuhkan. Kami balas dengan pengajar, jadwal, dan biayanya. Belum ada yang perlu dibayar.'), K.baris(jenjang, orang), topik, waktu], 'Kirim permintaan', function () {
      return K.rpc('kursus_tiket_buat', { p: { jenis: 'privat', judul: 'Kelas privat ' + jenjang.masukan.value, isi: 'Materi: ' + topik.masukan.value + '\nWaktu: ' + waktu.masukan.value + '\nJumlah murid: ' + orang.masukan.value } });
    }).then(terkirim);
  }
  function tanya() {
    var kelas = d.kelas.length ? K.pilihan('Tentang', [['', 'Hal umum']].concat(d.kelas.map(function (k) { return [k.slug, k.nama]; })), '') : null, judul = A.isian('Judul', { maxlength: 160, required: true }), isi = A.isian('Pesan', { rows: 6, maxlength: 4000, required: true });
    A.dialog('Tulis pesan ke pengelola', [kelas || '', judul, isi], 'Kirim', function () {
      var k = kelas ? kelas.masukan.value : '';
      return K.rpc('kursus_tiket_buat', { p: { jenis: k ? 'kelas' : 'lain', kursus: k, judul: judul.masukan.value, isi: isi.masukan.value } });
    }).then(terkirim);
  }
  function tiket(t, i) {
    var s = STATUS[t.status], balas = A.isian('Balasan', { rows: 3, maxlength: 4000 });
    var x = el('details', [el('summary', [el('span', [el('strong', t.judul), el('span', [JENIS[t.jenis], t.nama, A.jamPendek(t.berubah)].filter(Boolean).join(', '))], { 'class': 'ks-sesi-nama' }), el('span', K.pil(s[0], s[1]), { 'class': 'ks-pil-baris' })]),
      el('div', [K.percakapan(t, 'Kamu'), balas, el('p', [A.tombol('Kirim', function (ev) { var b = ev.currentTarget; if (!balas.masukan.value.trim()) return A.bilang('Tulis dulu pesannya.', 'no'); b.disabled = true; K.rpc('kursus_tiket_balas', { nomor: t.no, p: { isi: balas.masukan.value } }).then(muat).then(function () { A.bilang('Terkirim.', 'ok'); }, function (e) { b.disabled = false; A.gagal(e); }); }),
        t.status !== 'selesai' ? A.tombol('Sudah beres', function () { K.rpc('kursus_tiket_balas', { nomor: t.no, p: { isi: '', status: 'selesai' } }).then(muat).catch(A.gagal); }, true) : ''], { 'class': 'akun-actions' })], { 'class': 'ks-sesi-isi ks-polos' })]);
    x.open = i === 0 && t.status === 'proses';
    return x;
  }
  function muat() {
    return K.rpc('kursus_tiket_saya').then(function (x) {
      d = x;
      var aksi = el('p', [A.tombol('Tulis pesan', tanya), A.tombol('Minta kelas privat', privat, true)], { 'class': 'akun-actions ks-atas' });
      akar.replaceChildren(el('h1', 'Bantuan'), el('p', 'Mau bertanya, melapor, atau minta kelas privat? Tulis saja. Yang membaca hanya pengelola situs, bukan pengajarmu.', { 'class': 'lead' }), aksi, d.tiket.length ? el('div', d.tiket.map(tiket), { 'class': 'ks-sesi' }) : K.kosong('Belum ada pesan', 'Balasan pengelola nanti muncul di sini.'));
    });
  }
  function awal() { muat().then(function () { if (location.hash === '#privat') { history.replaceState(null, '', location.pathname); privat(); } }).catch(K.galatHalaman(akar, awal)); }
  awal();
})();

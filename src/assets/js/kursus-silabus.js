// The tab "Silabus" of a class: chapters in order, each with its sessions. Tutors write the list, tick
// a chapter off, and choose the chapter of a session in its form (kursus-ruang.js).
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el;

  function sunting(c) {
    var daftar = el('div', null, { 'class': 'rk-bab-tulis' });
    function baris(b) {
      var judul = A.isian('Judul bab', { maxlength: 160, required: true, nilai: b.judul || '' }), ket = A.isian('Isi bab', { rows: 2, maxlength: 600, nilai: b.ket || '', placeholder: 'Boleh kosong' }), x;
      function geser(n) { var s = n < 0 ? x.previousElementSibling : x.nextElementSibling; if (s) { if (n < 0) daftar.insertBefore(x, s); else daftar.insertBefore(s, x); } }
      x = el('section', [judul, ket, el('p', [A.tombol('Naik', function () { geser(-1); }, true), A.tombol('Turun', function () { geser(1); }, true), A.tombol('Hapus', function () { x.remove(); }, true)], { 'class': 'akun-actions' })], { 'class': 'ks-soalan' });
      x.baca = function () { var o = { judul: judul.masukan.value, ket: ket.masukan.value }; if (b.no) o.no = b.no; return o; };
      return x;
    }
    (c.d.bab.length ? c.d.bab : [{}]).forEach(function (b) { daftar.appendChild(baris(b)); });
    c.dialog('Silabus ' + c.d.nama, [el('p', 'Silabus terbaca oleh semua orang di halaman kelas. Menghapus bab tidak menghapus sesinya.'), daftar, el('p', A.tombol('Tambah bab', function () { var x = baris({}); daftar.appendChild(x); A.$('input', x).focus(); }, true), { 'class': 'akun-actions' })], 'Simpan silabus', function () {
      return K.rpc('kursus_silabus', { kode: c.kode, p: { bab: Array.prototype.map.call(daftar.children, function (x) { return x.baca(); }) } });
    }, 'Silabus disimpan.');
  }

  (window.KursusTab = window.KursusTab || {}).silabus = function (c) {
    var B = c.d.bab, kini = B.filter(function (b) { return !b.selesai; })[0];
    return ['silabus', 'Silabus', '', function () {
      var atur = c.atur ? el('p', A.tombol(B.length ? 'Ubah silabus' : 'Tulis silabus', function () { sunting(c); }, !!B.length), { 'class': 'akun-actions ks-atas' }) : '';
      if (!B.length) return K.kosong('Belum ada silabus', c.atur ? 'Tulis urutan babnya. Calon murid membacanya sebelum mendaftar, dan murid tahu kelasnya sudah sampai mana.' : 'Urutan bab muncul di sini setelah ditulis pengajar.', atur || null);
      return [atur, el('ol', B.map(function (b) {
        var S = c.d.sesi.filter(function (s) { return s.bab === b.no && s.status !== 'batal'; });
        return el('li', [el('h3', b.judul), b.ket ? el('p', b.ket) : '',
          S.length ? el('ul', S.map(function (s) { return el('li', el('a', (s.judul || 'Sesi') + ', ' + K.tglPendek(s.mulai).replace(/ \d+$/, ''), { href: '#sesi-' + s.no, onclick: function () { c.buka(s.no); } })); })) : '',
          el('div', c.atur ? A.tombol(b.selesai ? 'Buka lagi' : 'Tandai selesai', function () { c.simpan('kursus_bab_beres', { nomor: b.no, sudah: !b.selesai }, b.selesai ? 'Bab dibuka lagi.' : 'Bab ditandai selesai.').catch(A.gagal); }, true) : b.selesai ? K.pil('Selesai', 'beres') : b === kini ? K.pil('Sedang dipelajari', 'jalan') : '', { 'class': 'rk-kanan' })], { 'data-s': b.selesai ? 'selesai' : b === kini ? 'kini' : '' });
      }), { 'class': 'rk-silabus ks-atas' })];
    }];
  };
})();

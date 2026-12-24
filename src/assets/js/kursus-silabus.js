// The tab "Silabus" of a class: chapters in order, each with its sessions. Writing the list and ticking
// a chapter off is in kursus-guru-tab.js.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el;
  (window.KursusTab = window.KursusTab || {}).silabus = function (c) {
    var B = c.d.bab, kini = B.filter(function (b) { return !b.selesai; })[0], G = c.atur && window.KursusGuru;
    return ['silabus', 'Silabus', '', function () {
      var atur = G ? el('p', G.silabus(c), { 'class': 'akun-actions ks-atas' }) : '';
      if (!B.length) return K.kosong('Belum ada silabus', G ? 'Tulis urutan babnya. Calon murid membacanya sebelum mendaftar, dan murid tahu kelasnya sudah sampai mana.' : 'Urutan bab muncul di sini setelah ditulis pengajar.', atur || null);
      return [atur, el('ol', B.map(function (b) {
        var S = c.d.sesi.filter(function (s) { return s.bab === b.no && s.status !== 'batal'; });
        return el('li', [el('h3', b.judul), b.ket ? el('p', b.ket) : '',
          S.length ? el('ul', S.map(function (s) { return el('li', el('a', (s.judul || 'Sesi') + ', ' + K.tglPendek(s.mulai).replace(/ \d+$/, ''), { href: '#sesi-' + s.no, onclick: function () { c.buka(s.no); } })); })) : '',
          el('div', G ? G.babBeres(c, b) : b.selesai ? K.pil('Selesai', 'beres') : b === kini ? K.pil('Sedang dipelajari', 'jalan') : '', { 'class': 'rk-kanan' })], { 'data-s': b.selesai ? 'selesai' : b === kini ? 'kini' : '' });
      }), { 'class': 'rk-silabus ks-atas' })];
    }];
  };
})();

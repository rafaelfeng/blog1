// sewa-kontes.html?o=<address>: the contest manager works in one organizer's space. Its two calls
// that are not about one contest go to the functions of that space; the server checks every call.
(function () {
  'use strict';
  var S = window.PBServer, o = new URLSearchParams(location.search).get('o') || '';
  if (!S) return;
  if (!/^[a-z0-9-]{3,40}$/.test(o)) { location.replace('penyelenggara.html'); return; }
  var asli = S.rpc;
  S.rpc = function (nama, isi, opsi) {
    if (nama === 'kelola_kontes' && !(isi && isi.slug)) return asli('sewa_kontes', { slug: o }, opsi);
    if (nama === 'kelola_kontes_simpan') return asli('sewa_kontes_simpan', { slug: o, p: isi.p }, opsi);
    return asli(nama, isi, opsi);
  };
  var a = document.querySelector('[data-ruang-tautan]');
  if (a) a.href = 'penyelenggara.html?o=' + o;
})();

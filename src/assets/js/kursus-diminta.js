// kursus/mengajar.html, above "Hari ini": what the console of the managers still
// misses from this tutor (docs/konsol.md). Says nothing while supabase/konsol.sql has not
// been run or nothing is due.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-mengajar]');
  if (!K || !akar || !window.PBServer || !window.PBServer.ada()) return;
  var A = K.A, el = A.el, P = K.papan, H = window.KonsolHitung, kotak = el('div', null, { 'data-diminta': '', hidden: true });
  kotak.style.marginBottom = '34px';
  akar.parentNode.insertBefore(kotak, akar);
  function sini() { kotak.hidden = !kotak.firstChild || !/^#?(hari-ini)?$/.test(location.hash); }
  window.addEventListener('hashchange', sini);

  function lukis(d) {
    var kini = Date.now(), L = [];
    d.sesi.forEach(function (s) {
      var p = H.periksa(s, d.aturan, kini), nama = s.judul || s.nama, t = s.tinjau;
      if (t && t.status === 'perbaiki') L.push({ judul: 'Lengkapi jurnal ' + nama, ket: 'Catatan pengelola: ' + t.catatan, href: P.ruang(s), k: s.kursus, tanda: 'dikembalikan', dekat: true });
      if (s.status === 'jadwal' && s.mulai > kini && p.materi.s === 'nanti') L.push({ judul: 'Bagikan materi ' + nama, ket: 'Tautan Google Drive, sebelum ' + K.kapan(p.materi.batas).toLowerCase() + ' pukul ' + K.jam(p.materi.batas), href: 'ruang.html?k=' + s.kursus + '#materi', k: s.kursus, tanda: 'materi' });
      if (s.status === 'selesai' && !s.rekaman && (p.rekaman.s === 'lewat' || p.rekaman.s === 'nanti')) L.push({ judul: 'Tambahkan rekaman ' + nama, ket: 'Ubah jurnalnya, lalu tempel tautan Google Drive.', href: P.ruang(s), k: s.kursus, tanda: p.rekaman.s === 'lewat' ? 'terlambat' : 'rekaman', dekat: p.rekaman.s === 'lewat' });
    });
    kotak.replaceChildren(); if (L.length) A.tambah(kotak, P.bagian('Diminta pengelola', P.perlu(L, '')));
    sini();
  }
  window.PBServer.rpc('kursus_pantau', {}).then(lukis, function () {});
})();

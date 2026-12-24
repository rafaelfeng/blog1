// kursus/mengajar.html, above "Hari ini": the button that says a session has started, and what the
// console of the managers still misses (docs/konsol.md). Says nothing while supabase/konsol.sql has not
// been run or nothing is due.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-mengajar]');
  if (!K || !akar || !window.PBServer || !window.PBServer.ada()) return;
  var A = K.A, el = A.el, P = K.papan, H = window.KonsolHitung, kotak = el('div', null, { 'class': 'km', hidden: true }), jam = 0;
  akar.parentNode.insertBefore(kotak, akar);
  function sini() { kotak.hidden = !kotak.firstChild || !/^#?(hari-ini)?$/.test(location.hash); }
  window.addEventListener('hashchange', sini);

  function sesi(s) {
    var tombol = s.masuk ? el('strong', 'Dimulai ' + K.jam(s.masuk) + ' WIB') : A.tombol('Mulai sesi', function () {
      tombol.disabled = true;
      K.rpc('kursus_masuk', { nomor: s.no }).then(function () { A.bilang('Sesi dimulai. Selamat mengajar!', 'ok'); return muat(); }, function (e) { tombol.disabled = false; A.gagal(e); });
    });
    return el('section', [el('div', [el('h2', s.judul || s.nama), el('p', s.nama + ', ' + K.rentang(s))]), el('p', tombol)], { 'class': 'km-sesi', 'data-jalan': s.masuk ? '1' : null });
  }
  function lukis(d) {
    var kini = Date.now(), L = [];
    var dekat = d.sesi.filter(function (s) { return s.status === 'jadwal' && kini > s.mulai - 30 * 60000 && kini < s.mulai + s.menit * 60000; });
    d.sesi.forEach(function (s) {
      var p = H.periksa(s, d.aturan, kini), nama = s.judul || s.nama, t = s.tinjau;
      if (t && t.status === 'perbaiki') L.push({ judul: 'Lengkapi jurnal ' + nama, ket: 'Catatan pengelola: ' + t.catatan, href: P.ruang(s), k: s.kursus, tanda: 'dikembalikan', dekat: true });
      if (s.status === 'jadwal' && s.mulai > kini && p.materi.s === 'nanti') L.push({ judul: 'Bagikan materi ' + nama, ket: 'Tautan Google Drive, sebelum ' + K.kapan(p.materi.batas).toLowerCase() + ' pukul ' + K.jam(p.materi.batas), href: 'ruang.html?k=' + s.kursus + '#materi', k: s.kursus, tanda: 'materi' });
      if (s.status === 'selesai' && !s.rekaman && (p.rekaman.s === 'lewat' || p.rekaman.s === 'nanti')) L.push({ judul: 'Tambahkan rekaman ' + nama, ket: 'Ubah jurnalnya, lalu tempel tautan Google Drive.', href: P.ruang(s), k: s.kursus, tanda: p.rekaman.s === 'lewat' ? 'terlambat' : 'rekaman', dekat: p.rekaman.s === 'lewat' });
    });
    kotak.replaceChildren(); A.tambah(kotak, dekat.map(sesi).concat(L.length ? P.bagian('Diminta pengelola', P.perlu(L, '')) : ''));
    sini();
  }
  function muat() {
    clearTimeout(jam);
    // again after five minutes, so that the button is there when the session comes near
    return window.PBServer.rpc('kursus_pantau', {}).then(function (d) { lukis(d); jam = setTimeout(muat, 300000); }, function () {});
  }
  muat();
})();

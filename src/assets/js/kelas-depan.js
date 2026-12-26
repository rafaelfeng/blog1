// The classes on the front page: first the reader's own, then those that take pupils, the reader's level
// first. A visitor sees the part only when a class is open.
(function () {
  'use strict';
  var kotak = document.querySelector('[data-depan-kelas]'), S = window.PBServer, X = window.PBKelas;
  if (!kotak) return;
  if (!S || !X) { kotak.hidden = true; return; }
  var isi = kotak.querySelector('[data-dk-isi]');
  function el(tag, anak, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) { x.setAttribute(k, sifat[k]); });
    [].concat(anak || []).forEach(function (c) { if (c) x.append(c); });
    return x;
  }
  function punyaku(k) { return k.saya === 'aktif' || k.saya === 'menunggu'; }
  function kartu(k) {
    var punya = k.saya === 'aktif', sisa = X.sisa(k), guru = X.guru(k);
    var status = punya ? 'Kelasmu' : k.saya === 'menunggu' ? 'Pendaftaranmu sedang diperiksa' : X.harga(k) + (sisa <= 5 ? ', sisa ' + sisa + ' tempat' : '');
    return el('li', el('a', [X.sampul(k), el('span', [el('strong', k.nama), el('span', [k.jenjang, k.jadwal].filter(Boolean).join(', ')), guru ? el('span', 'Bersama ' + guru) : '', el('b', status)])],
      { href: 'kursus/' + (k.saya === 'menunggu' ? 'saya.html' : (punya ? 'ruang' : 'kelas') + '.html?k=' + encodeURIComponent(k.slug)) }));
  }
  S.rpc('kursus_daftar', {}, { tamu: true }).then(function (D) {
    var j = window.PBFokus && window.PBFokus.get().j;
    function urut(k) { return (k.saya === 'aktif' ? 0 : k.saya === 'menunggu' ? 1 : 2) * 2 + (j && k.jenjang && k.jenjang !== j ? 1 : 0); }
    var L = D.filter(function (k) { return punyaku(k) || X.buka(k); }).map(function (k, i) { return [urut(k), i, k]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).slice(0, 3).map(function (x) { return x[2]; });
    kotak.hidden = !L.length && !S.ada();
    if (L.length && L.every(punyaku)) kotak.querySelector('[data-dk-judul]').textContent = 'Kelasmu';
    isi.replaceChildren(L.length ? el('ul', L.map(kartu), { 'class': 'ld-dk', 'data-jumlah': L.length }) : el('p', 'Belum ada kelas yang menerima murid baru. Begitu dibuka, kelasnya muncul di sini.', { 'class': 'ld-dk-muat' }));
  }).catch(function () { kotak.hidden = true; });
})();

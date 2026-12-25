// Tools beside a timed paper: text size, a clock that can be hidden,
// full screen and the list of keys. Used by the simulation page (simulasi.js), the contest room
// (kontes.js) and quizzes of a class (kursus-kerja.js). Looks: src/assets/css/alat-ujian.css.
(function () {
  'use strict';
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) { if (/^on/.test(k)) x.addEventListener(k.slice(2), sifat[k]); else if (sifat[k] != null && sifat[k] !== false) x.setAttribute(k, sifat[k] === true ? '' : sifat[k]); });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c || c === 0) x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  var GAMBAR = {
    teks: 'M4 18L9 6l5 12M5.8 14h6.4M15 18l3-7 3 7M16 15.6h4', jam: 'M12 4.5a8 8 0 100 16 8 8 0 000-16zM12 8v4.5l3 2', penuh: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', tombol: 'M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M8 14.5h8',
  };
  function ikon(n) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', GAMBAR[n]); s.appendChild(p);
    return s;
  }
  function tombol(n, t, f, sifat) { return el('button', [ikon(n), el('span', t)], Object.assign({ type: 'button', 'class': 'au-tombol', title: t, onclick: f }, sifat)); }

  // o: { jam: element of the clock, tombol: [[key, what it does]] }
  function pasang(o) {
    var akar = document.documentElement, bilah, ukur = 0;
    try { ukur = Number(localStorage.getItem('pb.ujian.teks')) || 0; } catch (e) {}
    function teks(n) { ukur = n % 3; akar.setAttribute('data-au-teks', ukur); try { localStorage.setItem('pb.ujian.teks', ukur); } catch (e) {} }
    teks(ukur);
    var jam = o.jam ? tombol('jam', 'Sembunyikan jam', function () { var ya = o.jam.classList.toggle('au-tutup'); jam.setAttribute('aria-pressed', String(ya)); jam.title = jam.lastChild.textContent = ya ? 'Tampilkan jam' : 'Sembunyikan jam'; }, { 'aria-pressed': 'false' }) : '';
    var penuh = document.documentElement.requestFullscreen ? tombol('penuh', 'Layar penuh', function () { if (document.fullscreenElement) document.exitFullscreen(); else akar.requestFullscreen().catch(function () {}); }) : '';
    var bantu = o.tombol ? tombol('tombol', 'Pintasan', function () {
      var d = el('dialog', [el('h2', 'Pintasan papan ketik'), el('dl', o.tombol.map(function (t) { return el('div', [el('dt', el('kbd', t[0])), el('dd', t[1])]); })), el('form', el('button', 'Tutup', { 'class': 'btn' }), { method: 'dialog' })], { 'class': 'kt-dialog au-pintasan' });
      d.addEventListener('close', function () { d.remove(); }); document.body.appendChild(d); d.showModal();
    }, { 'class': 'au-tombol au-lebar' }) : '';
    bilah = el('div', [tombol('teks', 'Ukuran teks', function () { teks(ukur + 1); }), jam, penuh, bantu], { 'class': 'au-bilah', role: 'toolbar', 'aria-label': 'Alat ujian' });
    return { bilah: bilah, lepas: function () { akar.removeAttribute('data-au-teks'); if (document.fullscreenElement) document.exitFullscreen(); } };
  }
  // a page with all problems below each other. o: { bar: element that gets the tools, jam }
  function gulung(o) {
    var a = pasang({ jam: o.jam });
    o.bar.appendChild(a.bilah);
    return { lepas: function () { a.bilah.remove(); a.lepas(); } };
  }
  window.PBUjian = { pasang: pasang, gulung: gulung, el: el, ikon: ikon };
})();

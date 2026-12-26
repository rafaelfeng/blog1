// Tools beside a timed paper: scratch paper for every problem, text size, a clock that can be hidden,
// full screen and the list of keys. Used by the simulation page (simulasi.js), the contest room
// (kontes.js) and quizzes of a class (kursus-kerja.js). Looks: src/assets/css/alat-ujian.css.
// Nothing here is sent anywhere; scratch paper stays in the memory of the page.
(function () {
  'use strict';
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) { if (/^on/.test(k)) x.addEventListener(k.slice(2), sifat[k]); else if (sifat[k] != null && sifat[k] !== false) x.setAttribute(k, sifat[k] === true ? '' : sifat[k]); });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c || c === 0) x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  var GAMBAR = {
    coret: 'M4 20l1-4L16 5l3 3L8 19zM13.5 7.5l3 3M4 20h9', teks: 'M4 18L9 6l5 12M5.8 14h6.4M15 18l3-7 3 7M16 15.6h4', jam: 'M12 4.5a8 8 0 100 16 8 8 0 000-16zM12 8v4.5l3 2', penuh: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', tombol: 'M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M8 14.5h8',
    pena: 'M4 20l1-4L16 5l3 3L8 19z', hapus: 'M5 15l8-9 6 5-8 9H8zM9 11l6 5', urung: 'M9 7L4 12l5 5M4 12h10a5 5 0 010 10', bersih: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', tutup: 'M6 6l12 12M18 6L6 18',
  };
  function ikon(n) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', GAMBAR[n]); s.appendChild(p);
    return s;
  }
  function tombol(n, t, f, sifat) { return el('button', [ikon(n), el('span', t)], Object.assign({ type: 'button', 'class': 'au-tombol', title: t, onclick: f }, sifat)); }

  // ---- scratch paper: strokes as numbers, so that a sheet can be drawn again at any size
  function kertas(kini) {
    var lembar = {}, alat = 'pena', garis = null, no = null, kanvas = el('canvas', null, { 'aria-label': 'Kertas coretan. Pakai tetikus, jari, atau pena.' }), judul = el('strong', ''), x = kanvas.getContext('2d'), panel;
    function gores(g) {
      x.globalCompositeOperation = g.h ? 'destination-out' : 'source-over'; x.lineWidth = g.h ? 26 : 2.2; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = getComputedStyle(kanvas).color;
      x.beginPath(); x.moveTo(g.p[0], g.p[1]); for (var i = 2; i < g.p.length; i += 2) x.lineTo(g.p[i], g.p[i + 1]);
      if (g.p.length === 2) x.lineTo(g.p[0] + .1, g.p[1]);
      x.stroke();
    }
    function lukis() {
      var k = Math.min(2, window.devicePixelRatio || 1), w = kanvas.clientWidth, h = kanvas.clientHeight;
      if (!w) return;
      kanvas.width = w * k; kanvas.height = h * k; x.setTransform(k, 0, 0, k, 0, 0);
      (lembar[no] || []).forEach(gores);
    }
    function titik(ev) { var r = kanvas.getBoundingClientRect(); return [Math.round(10 * (ev.clientX - r.left)) / 10, Math.round(10 * (ev.clientY - r.top)) / 10]; }
    kanvas.addEventListener('pointerdown', function (ev) { if (ev.button) return; ev.preventDefault(); try { kanvas.setPointerCapture(ev.pointerId); } catch (e) {} garis = { h: alat === 'hapus' ? 1 : 0, p: titik(ev) }; (lembar[no] = lembar[no] || []).push(garis); gores(garis); });
    kanvas.addEventListener('pointermove', function (ev) { if (!garis) return; garis.p = garis.p.concat(titik(ev)); gores({ h: garis.h, p: garis.p.slice(-4) }); });
    ['pointerup', 'pointercancel'].forEach(function (n) { kanvas.addEventListener(n, function () { garis = null; }); });
    var pena = tombol('pena', 'Pena', function () { pilih('pena'); }), hapus = tombol('hapus', 'Penghapus', function () { pilih('hapus'); });
    function pilih(a) { alat = a; pena.setAttribute('aria-pressed', String(a === 'pena')); hapus.setAttribute('aria-pressed', String(a === 'hapus')); }
    panel = el('aside', [el('div', [judul, pena, hapus, tombol('urung', 'Urungkan', function () { (lembar[no] || []).pop(); lukis(); }), tombol('bersih', 'Bersihkan', function () { lembar[no] = []; lukis(); }), tombol('tutup', 'Tutup coretan', function () { buka(false); })], { 'class': 'au-kertas-atas' }), kanvas], { 'class': 'au-kertas', hidden: true, 'aria-label': 'Kertas coretan' });
    pilih('pena');
    function segar() { if (panel.hidden) return; no = kini(); judul.textContent = 'Coretan soal ' + no; lukis(); }
    function buka(ya) { panel.hidden = !ya; document.documentElement.classList.toggle('au-coret', ya); if (panel.onubah) panel.onubah(ya); segar(); }
    window.addEventListener('resize', segar);
    return { panel: panel, buka: buka, segar: segar, terbuka: function () { return !panel.hidden; } };
  }

  // o: { kini(): number of the problem on the screen, jam: element of the clock, tombol: [[key, what it does]],
  //      coretan: false leaves the scratch paper out (quizzes of a class) }
  function pasang(o) {
    var akar = document.documentElement, bilah, K = o.coretan === false ? null : kertas(o.kini), ukur = 0;
    try { ukur = Number(localStorage.getItem('pb.ujian.teks')) || 0; } catch (e) {}
    function teks(n) { ukur = n % 3; akar.setAttribute('data-au-teks', ukur); try { localStorage.setItem('pb.ujian.teks', ukur); } catch (e) {} }
    teks(ukur);
    var coret = K ? tombol('coret', 'Coretan', function () { K.buka(!K.terbuka()); }, { 'aria-pressed': 'false' }) : '';
    if (K) K.panel.onubah = function (ya) { coret.setAttribute('aria-pressed', String(ya)); };
    var jam = o.jam ? tombol('jam', 'Sembunyikan jam', function () { var ya = o.jam.classList.toggle('au-tutup'); jam.setAttribute('aria-pressed', String(ya)); jam.title = jam.lastChild.textContent = ya ? 'Tampilkan jam' : 'Sembunyikan jam'; }, { 'aria-pressed': 'false' }) : '';
    var penuh = document.documentElement.requestFullscreen ? tombol('penuh', 'Layar penuh', function () { if (document.fullscreenElement) document.exitFullscreen(); else akar.requestFullscreen().catch(function () {}); }) : '';
    var bantu = o.tombol ? tombol('tombol', 'Pintasan', function () {
      var d = el('dialog', [el('h2', 'Pintasan papan ketik'), el('dl', o.tombol.map(function (t) { return el('div', [el('dt', el('kbd', t[0])), el('dd', t[1])]); })), el('form', el('button', 'Tutup', { 'class': 'btn' }), { method: 'dialog' })], { 'class': 'kt-dialog au-pintasan' });
      d.addEventListener('close', function () { d.remove(); }); document.body.appendChild(d); d.showModal();
    }, { 'class': 'au-tombol au-lebar' }) : '';
    bilah = el('div', [coret, tombol('teks', 'Ukuran teks', function () { teks(ukur + 1); }), jam, penuh, bantu], { 'class': 'au-bilah', role: 'toolbar', 'aria-label': 'Alat ujian' });
    if (K) document.body.appendChild(K.panel);
    return { bilah: bilah, segar: K ? K.segar : function () {}, coret: function () { if (K) coret.click(); }, lepas: function () { if (K) { K.buka(false); K.panel.remove(); } akar.removeAttribute('data-au-teks'); if (document.fullscreenElement) document.exitFullscreen(); } };
  }
  // a page with all problems below each other: the paper follows the problem that is being read.
  // o: { bar: element that gets the tools, soal(): the problems, nomor(x): number of one, jam, coretan,
  //      petak: links to the problems, atas: the sticky bar (its height goes to --ru-atas) }
  function gulung(o) {
    function dibaca() {
      var L = o.soal(), kini = L[0], batas = window.innerHeight * .4;
      L.forEach(function (x) { if (x.getBoundingClientRect().top < batas) kini = x; });
      return kini;
    }
    // the number of the problem that is being read, in view also where the numbers are one long row
    function tandai() {
      var x = dibaca();
      if (o.petak && x) Array.prototype.forEach.call(o.petak.querySelectorAll('a'), function (y) {
        if (y.getAttribute('href') !== '#' + x.id) { y.removeAttribute('aria-current'); return; }
        if (y.hasAttribute('aria-current')) return;
        y.setAttribute('aria-current', 'true');
        var p = o.petak.getBoundingClientRect(), r = y.getBoundingClientRect();
        o.petak.scrollBy({ left: r.left - p.left - p.width / 2 + r.width / 2, top: r.top < p.top || r.bottom > p.bottom ? r.top - p.top - p.height / 2 : 0 });
      });
      a.segar();
    }
    var jam = 0, a = pasang({ jam: o.jam, coretan: o.coretan, kini: function () { var x = dibaca(); return x ? o.nomor(x) : 1; } }), geser = function () { clearTimeout(jam); jam = setTimeout(tandai, 120); };
    window.addEventListener('scroll', geser, { passive: true });
    var ukur = o.atas && window.ResizeObserver ? new ResizeObserver(function () { document.body.style.setProperty('--ru-atas', o.atas.offsetHeight + 'px'); }) : null;
    if (ukur) ukur.observe(o.atas);
    geser();
    o.bar.appendChild(a.bilah);
    return { lepas: function () { window.removeEventListener('scroll', geser); clearTimeout(jam); if (ukur) ukur.disconnect(); a.bilah.remove(); a.lepas(); } };
  }
  window.PBUjian = { pasang: pasang, gulung: gulung, el: el, ikon: ikon };
})();

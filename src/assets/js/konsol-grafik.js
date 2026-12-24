// The charts of the console: columns per month (one or more series on top of each other), lines per
// month, and bars. Drawn at the real width of their box, with the numbers under the pointer or the
// arrow keys and the same numbers in a table. Colours: --kn-1, --kn-2, --kn-3 in konsol.css.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, NS = 'http://www.w3.org/2000/svg', BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  function svg(tag, sifat, isi) { var x = document.createElementNS(NS, tag); Object.keys(sifat || {}).forEach(function (k) { x.setAttribute(k, sifat[k]); }); if (isi != null) x.textContent = isi; return x; }
  function bulan(b, panjang) { return BULAN[Number(b.slice(5)) - 1] + (panjang ? ' ' + b.slice(0, 4) : ''); }
  // a round number at or above n: 1, 2, 2.5 or 5 times a power of ten
  function atas(n, bulat) { if (n <= 0) return bulat ? 4 : 1; var p = Math.pow(10, Math.floor(Math.log10(n))), x = [1, 2, 2.5, 5, 10].filter(function (k) { return k * p >= n; })[0] * p; return bulat ? Math.max(4, Math.ceil(x / 4) * 4) : x; }
  function pendek(n) { return n >= 1e9 ? A.angka(Math.round(n / 1e8) / 10) + ' M' : n >= 1e6 ? A.angka(Math.round(n / 1e4) / 100) + ' jt' : n >= 1e4 ? A.angka(Math.round(n / 1e3)) + ' rb' : A.angka(n); }

  // o: { judul, ket, bulan: ['2026-12'], deret: [{ nama, nilai: [number | null] }], format, garis: lines instead of columns, maks }
  function grafik(o) {
    var f = o.format || A.angka, kotak = el('div', null, { 'class': 'kn-lukis', tabindex: '0', role: 'group', 'aria-label': o.judul + ', grafik. Panah kiri dan kanan membacakan tiap bulan.' }), info = el('div', null, { 'class': 'kn-info', role: 'status', hidden: true }), pilih = -1, geo = null;
    var jum = o.bulan.map(function (b, i) { return o.deret.reduce(function (n, d) { return n + (d.nilai[i] || 0); }, 0); }), ada = o.deret.some(function (d) { return d.nilai.some(function (v) { return v; }); });
    function lukis() {
      var W = Math.max(260, kotak.clientWidth), T = 212, kiri = 46, bawah = 26, n = o.bulan.length, maks = o.maks || atas(o.garis ? Math.max.apply(null, [].concat.apply([], o.deret.map(function (d) { return d.nilai.map(Number); }))) : Math.max.apply(null, jum), !o.uang), lebar = (W - kiri) / n, tinggi = T - bawah - 10;
      var Y = function (v) { return 10 + tinggi * (1 - v / maks); }, X = function (i) { return kiri + lebar * (i + .5); }, g = svg('svg', { width: W, height: T, 'aria-hidden': 'true' });
      [0, .5, 1].forEach(function (q) { g.appendChild(svg('path', { 'class': 'g', d: 'M' + kiri + ' ' + Math.round(Y(maks * q)) + '.5H' + W })); g.appendChild(svg('text', { x: kiri - 8, y: Y(maks * q) + 4, 'text-anchor': 'end' }, o.maks === 100 ? q * 100 + '%' : pendek(maks * q))); });
      var sorot = svg('rect', { 'class': 's', x: 0, y: 4, width: lebar, height: T - bawah - 4, rx: 6, visibility: 'hidden' }); g.appendChild(sorot);
      var tebal = Math.min(24, lebar * .56), jarak = Math.ceil(34 / lebar);
      o.bulan.forEach(function (b, i) { if ((n - 1 - i) % jarak === 0) g.appendChild(svg('text', { x: X(i), y: T - 6, 'text-anchor': 'middle' }, bulan(b))); });
      if (o.garis) o.deret.forEach(function (d, k) {
        var m = '', lepas = true;
        d.nilai.forEach(function (v, i) { if (v == null) { lepas = true; return; } m += (lepas ? 'M' : 'L') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); lepas = false; });
        g.appendChild(svg('path', { 'class': 'l w' + (k + 1), d: m || 'M0 0' }));
        d.nilai.forEach(function (v, i) { if (v != null) g.appendChild(svg('circle', { 'class': 't w' + (k + 1), cx: X(i), cy: Y(v), r: 4.5 })); });
      });
      else o.bulan.forEach(function (b, i) {
        var y = Y(0), isi = o.deret.map(function (d, k) { return { v: d.nilai[i] || 0, k: k }; }).filter(function (x) { return x.v > 0; });
        isi.forEach(function (x, j) {
          var h = tinggi * x.v / maks, puncak = j === isi.length - 1, t = Math.max(1, h - (j ? 2 : 0)), r = puncak ? Math.min(4, t) : 0, dasar = y - (j ? 2 : 0), a = X(i) - tebal / 2;
          g.appendChild(svg('path', { 'class': 'b w' + (x.k + 1), d: 'M' + a + ' ' + dasar + 'v' + -(t - r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (tebal - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'v' + (t - r) + 'z' }));
          y -= h;
        });
      });
      kotak.replaceChildren(g, info);
      geo = { X: X, lebar: lebar, kiri: kiri, W: W, sorot: sorot };
      if (pilih >= 0) sorotKe(pilih);
    }
    function sorotKe(i) {
      pilih = i;
      if (i < 0 || i >= o.bulan.length) { pilih = -1; info.hidden = true; if (geo) geo.sorot.setAttribute('visibility', 'hidden'); return; }
      geo.sorot.setAttribute('visibility', 'visible'); geo.sorot.setAttribute('x', geo.kiri + geo.lebar * i);
      info.replaceChildren(el('strong', bulan(o.bulan[i], true)));
      o.deret.forEach(function (d, k) { info.appendChild(el('span', [el('i', null, { 'class': 'w' + (k + 1) }), d.nama, el('b', d.nilai[i] == null ? '-' : f(d.nilai[i]))])); });
      if (o.deret.length > 1 && !o.garis) info.appendChild(el('span', ['Jumlah', el('b', f(jum[i]))], { 'class': 'kn-total' }));
      info.hidden = false;
      var w = info.offsetWidth; info.style.left = Math.max(0, Math.min(geo.W - w, geo.X(i) - w / 2)) + 'px';
    }
    kotak.addEventListener('pointermove', function (ev) { var i = Math.floor((ev.clientX - kotak.getBoundingClientRect().left - geo.kiri) / geo.lebar); if (i !== pilih) sorotKe(i); });
    kotak.addEventListener('pointerleave', function () { sorotKe(-1); });
    kotak.addEventListener('blur', function () { sorotKe(-1); });
    kotak.addEventListener('keydown', function (ev) { var d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0; if (!d) return; ev.preventDefault(); sorotKe(pilih < 0 ? o.bulan.length - 1 : Math.max(0, Math.min(o.bulan.length - 1, pilih + d))); });
    if (ada) new ResizeObserver(function () { if (kotak.clientWidth && (!geo || Math.abs(geo.W - kotak.clientWidth) > 1)) lukis(); }).observe(kotak);
    else kotak = el('p', o.kosong || 'Belum ada data di rentang ini.', { 'class': 'kn-kosong' });
    return el('section', [el('header', [el('div', [el('h3', o.judul), o.ket ? el('p', o.ket) : '']), o.deret.length > 1 ? el('p', o.deret.map(function (d, k) { return el('span', [el('i', null, { 'class': 'w' + (k + 1) }), d.nama]); }), { 'class': 'kn-legenda' }) : '']), kotak,
      ada ? el('details', [el('summary', 'Lihat angkanya'), tabel(['Bulan'].concat(o.deret.map(function (d) { return d.nama; })), o.bulan.map(function (b, i) { return [bulan(b, true)].concat(o.deret.map(function (d) { return d.nilai[i] == null ? '-' : f(d.nilai[i]); })); }))], { 'class': 'kn-rinci' }) : ''], { 'class': 'kn-kartu kn-grafik' });
  }
  // kepala: the names of the columns; the first one is text, and so is a name that begins with a space
  function tabel(kepala, baris) {
    var angka = kepala.map(function (h, i) { return i > 0 && !/^\s/.test(h); });
    return el('div', el('table', [el('thead', el('tr', kepala.map(function (h, i) { return el('th', h.trim(), { scope: 'col', 'class': angka[i] ? 'n' : null }); }))), el('tbody', baris.map(function (b) { return el('tr', b.map(function (c, i) { return el(i ? 'td' : 'th', c, { scope: i ? null : 'row', 'class': angka[i] ? 'n' : null, 'data-judul': kepala[i].trim() }); })); }))]), { 'class': 'kn-tabel' });
  }
  // names with a bar each. L: [{ nama, jumlah }]
  function batang(judul, L, ket) {
    var maks = Math.max.apply(null, L.map(function (x) { return x.jumlah; }).concat(1)), total = L.reduce(function (n, x) { return n + x.jumlah; }, 0);
    return el('section', [el('header', el('div', [el('h3', judul), ket ? el('p', ket) : ''])), L.length ? el('ul', L.map(function (x) { var i = el('i'); i.style.width = 100 * x.jumlah / maks + '%'; return el('li', [el('span', x.nama), el('span', i, { 'class': 'kn-jalur' }), el('b', A.angka(x.jumlah)), el('small', Math.round(100 * x.jumlah / total) + '%')]); }), { 'class': 'kn-batang' }) : el('p', 'Belum ada data.', { 'class': 'kn-kosong' })], { 'class': 'kn-kartu' });
  }
  // the share that is on time as an angle, the sign of the site: 180 degrees is everything
  function busur(p, label) {
    var g = svg('svg', { viewBox: '0 0 200 112', role: 'img', 'aria-label': label + ': ' + (p == null ? 'belum ada data' : p + ' persen') }), a = Math.PI * (p || 0) / 100, t = function (r) { return (100 - r * Math.cos(a)).toFixed(1) + ' ' + (100 - r * Math.sin(a)).toFixed(1); };
    g.appendChild(svg('path', { 'class': 'dasar', d: 'M16 100A84 84 0 0 1 184 100' }));
    for (var i = 0; i <= 18; i++) { var u = Math.PI * i / 18, c = Math.cos(u), s = Math.sin(u), r = i % 3 ? 66 : 62; g.appendChild(svg('path', { 'class': 'skala', d: 'M' + (100 - 71 * c).toFixed(1) + ' ' + (100 - 71 * s).toFixed(1) + 'L' + (100 - r * c).toFixed(1) + ' ' + (100 - r * s).toFixed(1) })); }
    if (p) g.appendChild(svg('path', { 'class': 'isi', 'data-s': p >= 85 ? 'baik' : p >= 60 ? 'cukup' : 'kurang', d: 'M16 100A84 84 0 0 1 ' + t(84) }));
    return el('div', [g, el('strong', p == null ? '-' : p + '%'), el('span', label)], { 'class': 'kn-busur' });
  }
  window.KonsolGrafik = { grafik: grafik, tabel: tabel, batang: batang, busur: busur, bulan: bulan, pendek: pendek };
})();

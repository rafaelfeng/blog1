// Pictures in the text of contest problems and quiz questions, written as code: TikZ and Asymptote.
// The browser of the writer compiles each picture once; what is stored is the finished SVG, so
// participants download no compiler and all see the same picture.
//
//   PBGambar.render(src)        LaTeX -> HTML. A picture that is not compiled yet becomes a
//                               <script type="text/tikz | text/asymptote"> with its code
//   PBGambar.render(src, true)  the same for saving: what is not compiled stays a live picture
//   PBGambar.lukis(el)          compiles the pictures of that kind inside el and shows them, with the
//                               part that is downloaded, or the fault and a button to try again
//   PBGambar.alatFoto(area, el) button to add a PNG or JPG to a text field; el is its preview. The
//                               text gets \includegraphics{foto-<hash>}, the picture travels like a
//                               finished drawing
//   PBGambar.siapkan([src])     compiles all pictures of these texts; call it before saving
//   PBGambar.panaskan()         starts the download of TikZJax, for pages where pictures are written
//   PBGambar.kurang([src])      true if an Asymptote picture in them has no result yet
//   PBGambar.salah(src)         messages of the pictures in src that could not be compiled
//   PBGambar.kemas(src, more, p) src plus one comment line with the finished pictures of src and more
//                               (p: only the uploaded ones)
//   PBGambar.buka(src)          takes that line off again and remembers its pictures
//
// TikZ: PBTikz.gambar, TikZJax in a worker (scripts/lib/tikzjax.js). Asymptote: assets/asymptote/pekerja.js, a Web Worker.
// The labels of an Asymptote picture are set by TikZJax too: one sheet with all labels, measured,
// cut up, and put on the places that the compiler left for them.
//
// Small and fast: a picture is rewritten as a few flat elements (ringkas), stored deflated behind
// the text, and kept in this browser, so the same code is not compiled twice.
(function () {
  'use strict';
  var FOTO = /^foto-[0-9a-z]+$/, DATA = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+\/]+=*$/;
  var jadi = {}, gagal = {}, catat = {}, antre = {}, SVG = 'http://www.w3.org/2000/svg';
  var skrip = document.currentScript, DASAR = skrip ? skrip.src.replace(/js\/[^\/]+$/, '') : 'assets/';
  var pre = '', preSiap = window.PBTikz ? window.PBTikz.preamble().then(function (t) { pre = t; }, function () {}) : Promise.resolve();
  function aman(t) { return window.OSNTex ? window.OSNTex.escapeHtml(t) : String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // a short name for a piece of code (cyrb53)
  function kunci(jenis, kode) {
    if (jenis === 'foto') return kode; // the name of an uploaded picture is made from its content
    var t = jenis + '\n' + kode.replace(/\r/g, '').trim(), a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < t.length; i++) { var c = t.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  // ---- text
  // Asymptote code goes past tex.js as \includegraphics{asy:n}: % and // are no comments there
  function asing(src) {
    var asy = [], t = String(src || '').replace(/\[asy\]([\s\S]*?)\[\/asy\]|\\begin\{asy\}([\s\S]*?)\\end\{asy\}/g, function (_, a, b) { asy.push((a == null ? b : a).trim()); return '\n\n\\includegraphics{asy:' + (asy.length - 1) + '}\n\n'; });
    return { teks: window.OSNTex.stripComments(t), asy: asy };
  }
  function bungkus(k, x) { return '<figure class="tikz-figure gambar-tex">' + x + '</figure>'; }
  function proses(src, f) {
    var s = asing(src), hias = '', T = window.OSNTex;
    return T.renderBlocks(s.teks, {
      warn: function () {}, ref: function (k) { return T.escapeHtml(k); },
      addTikzPrefix: function (k) { hias += k + '\n'; }, tikzPrefix: function () { return hias; },
      tikz: function (kode) { return f('tikz', kode.trim()); },
      image: function (n, opsi) { var m = /^asy:(\d+)$/.exec(n); return m && s.asy[m[1]] != null ? f('asy', s.asy[m[1]]) : f(FOTO.test(n) ? 'foto' : 'berkas', n, opsi); },
    });
  }
  function render(src, simpan) {
    src = buka(src);
    if (!src.trim()) return '';
    // \choices are buttons on the pages of the problem bank; aman.js lets no button through
    return proses(src, function (jenis, kode, opsi) {
      if (jenis === 'berkas') return window.PBGambar.penulis && !simpan ? '<div class="gambar-kurang" title="' + aman(kode) + '"></div>' : '<p>[gambar ' + aman(kode) + ' belum diunggah]</p>';
      var k = kunci(jenis, kode);
      if (jenis === 'foto') { var f = foto(k); return f ? bungkus(k, '<img alt="Gambar soal" src="' + f + '"' + lebar(opsi) + '>') : '<p class="kt-galat">Gambar ' + aman(kode) + ' tidak ditemukan. Unggah lagi gambarnya.</p>'; }
      if (jadi[k]) return bungkus(k, jadi[k]);
      if (gagal[k] && (simpan || !window.PBGambar.penulis)) return '<p class="kt-galat">Gambar tidak bisa dibuat: ' + aman(gagal[k]) + '</p>';
      // a writer sees mistakes in the code, so there both kinds are compiled by lukis()
      if (jenis === 'asy' || (window.PBGambar.penulis && !simpan)) return '<figure class="tikz-figure"><script type="text/asymptote" data-jenis="' + jenis + '">' + kode.replace(/<\/script/gi, '<\\/script') + '</script></figure>';
      return window.PBTikz && window.PBTikz.supported(kode) ? '<div class="tikz-browser">' + window.PBTikz.tag(kode, pre) + '</div>' : '<p>[gambar ini tidak didukung]</p>';
    }).replace(/<button type="button" class="choice" data-choice="[A-H]">([\s\S]*?)<\/button>/g, '<span class="choice">$1</span>');
  }
  function daftar(src) {
    var x = [];
    try { proses(buka(src), function (jenis, kode) { if (jenis !== 'berkas') x.push({ jenis: jenis, kode: kode, k: kunci(jenis, kode) }); return ''; }); } catch (e) { /* the form shows errors in the text itself */ }
    return x;
  }

  // ---- finished pictures as a comment line behind the text
  var TANDA = '\n%%GAMBAR ';
  function buka(src) {
    src = String(src == null ? '' : src);
    var i = src.lastIndexOf(TANDA);
    if (i < 0) return src.replace(/\n%%G[AMBR]*$/, ''); // that line, cut off right at its start
    try { var x = JSON.parse(src.slice(i + TANDA.length)); Object.keys(x).forEach(function (k) { if (typeof x[k] === 'string') jadi[k] = besar(x[k]); }); } catch (e) { /* cut off by an older database: the pictures are drawn again */ }
    return src.slice(0, i);
  }
  // A picture as a short word: deflate with a dictionary of what such SVG usually holds, base64.
  // The dictionary belongs to the mark "1": to change it, add a "2" and keep reading "1".
  var Z = window.PBKempis, KAMUS = Z && Z.teks('0123456789.-,cmsy10cmmi7cmmi5cmr5cmr7cmex10cmmi10cmr10msbm10<g transform="matrix(<path fill="url(#" clip-path="url(#asy-clip-1)"/><path fill="#3b3b3b" stroke="none"/><text fill="#3b3b3b" font-size="7" stroke-dasharray="3 3" stroke-width=".4"/><path fill="none" stroke="#3b3b3b" d="M</text><text font-family="cmmi10" font-size="10" x="" y="<svg viewBox="0 0  width="pt" height="pt" role="img" stroke-linecap="round" stroke-linejoin="round" stroke-miterlimit="10" stroke-width=".5"><path fill="none" stroke="#000" d="M"/></text></svg>');
  function kecil(svg) {
    if (!Z || DATA.test(svg)) return svg;
    var b = Z.kecil(Z.teks(svg), KAMUS), t = '';
    for (var i = 0; i < b.length; i++) t += String.fromCharCode(b[i]);
    t = '1' + btoa(t);
    return t.length < svg.length ? t : svg;
  }
  function besar(t) {
    if (t.charAt(0) === '<' || DATA.test(t)) return t;
    if (!Z || t.charAt(0) !== '1') throw new Error('gambar');
    var s = atob(t.slice(1)), b = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return Z.baca(Z.besar(b, KAMUS));
  }
  function kemas(src, lagi, hanyaFoto) {
    var x = {}, ada = false; src = buka(src);
    [src].concat(lagi || []).forEach(function (s) { daftar(s).forEach(function (g) { if (g.jenis === 'foto') foto(g.k); if (jadi[g.k] && (!hanyaFoto || g.jenis === 'foto')) { x[g.k] = kecil(jadi[g.k]); ada = true; } }); });
    return ada ? src.replace(/\s+$/, '') + TANDA + JSON.stringify(x) : src;
  }

  // ---- TikZ, away from the page
  function bersih(svg) { // through aman.js, as everything that is shown later
    var d = document.createElement('div'); window.PBAman.isi(d, svg);
    var x = d.querySelector('svg'), t = x && ringkas(x);
    return t || d.innerHTML.replace(/(\d\.\d\d)\d+/g, '$1').replace(/>\s+</g, '><').replace(/ (?:version="1\.1"|xmlns(?::xlink)?="[^"]*"|alignment-baseline="baseline")/g, '').replace(/><\/(?:path|rect|use)>/g, '/>');
  }
  // ---- the same drawing with less text. The compilers write nested groups, one path for every
  // stroke and circles of up to 400 pieces. Here every element gets its final coordinates (0.01pt),
  // arcs become arcs, and neighbors of one style become one element. Returns '' for drawings with
  // clipping, patterns or anything else that cannot be written flat; those are only cleaned.
  function ringkas(s) {
    if (s.querySelector(':not(g):not(path):not(rect):not(text)') || s.querySelector('[opacity],[clip-path],[mask],[style],[marker-end],[marker-start]')) return '';
    var B = (s.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), keluar = [], bisa = B.length === 4 && B.every(isFinite);
    var CORET = ['stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-opacity'], BAWAAN = { 'stroke-width': '1', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', 'stroke-dasharray': 'none', 'stroke-dashoffset': '0', 'stroke-opacity': '1' };
    function bulat(v) { return Math.round(v * 100); }
    function angka(v) { return (v / 100).toString().replace(/^(-?)0\./, '$1.'); }
    function deret(L) { return L.map(angka).join(' ').replace(/ -/g, '-'); }
    function warna(c) {
      var m = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(c); if (m) c = '#' + m.slice(1).map(function (v) { return ('0' + Number(v).toString(16)).slice(-2); }).join('');
      if (c === 'black') return '#000';
      return c.replace(/^#(.)\1(.)\2(.)\3$/, '#$1$2$3');
    }
    Array.prototype.forEach.call(s.querySelectorAll('path,rect,text'), function (x) {
      if (!bisa) return;
      var m = matriks(x, s), z = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)), isi = warna(warisan(x, s, 'fill') || s.getAttribute('fill') || '#000'), garis = warna(warisan(x, s, 'stroke') || 'none'), S = {};
      function titik(X, Y) { return [m.a * X + m.c * Y + m.e - B[0], m.b * X + m.d * Y + m.f - B[1]]; }
      if (x.localName === 'text') {
        var t = x.textContent, h = parseFloat(warisan(x, s, 'font-size')) || 10, p = titik(Number(x.getAttribute('x')), Number(x.getAttribute('y')));
        if (!t) return;
        if (x.children.length || garis !== 'none' || warisan(x, s, 'fill-opacity') || /[<&\s]/.test(t)) { bisa = false; return; }
        S = { fill: isi, 'font-family': warisan(x, s, 'font-family') };
        var tegak = Math.abs(m.b) + Math.abs(m.c) < 1e-4 && Math.abs(m.a - m.d) < 1e-4 && m.a > 0;
        S['font-size'] = tegak ? angka(bulat(h * m.a)) : angka(bulat(h));
        if (tegak) keluar.push({ teks: t, x: [bulat(p[0])], y: [bulat(p[1])], S: S });
        else keluar.push({ teks: t, x: [0], y: [0], S: S, T: [m.a, m.b, m.c, m.d].map(function (v) { return +v.toFixed(4); }).concat(+p[0].toFixed(2), +p[1].toFixed(2)).join(' ') });
        return;
      }
      if (isi === 'none' && garis === 'none') return;
      var d;
      if (x.localName === 'rect') {
        var a = ['x', 'y', 'width', 'height'].map(function (n) { return Number(x.getAttribute(n)) || 0; });
        if (x.getAttribute('rx') || x.getAttribute('ry')) { bisa = false; return; }
        d = [['M', titik(a[0], a[1])], ['L', titik(a[0] + a[2], a[1])], ['L', titik(a[0] + a[2], a[1] + a[3])], ['L', titik(a[0], a[1] + a[3])], ['Z']];
      } else {
        d = []; var kata = (x.getAttribute('d') || '').match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) || [], i = 0, k = '';
        while (i < kata.length) {
          if (/^[a-zA-Z]$/.test(kata[i])) k = kata[i++]; else if (k === 'M') k = 'L';
          var n = { M: 1, L: 1, C: 3, Z: 0 }[k];
          if (n == null || (n === 0 && /^[-\d.]/.test(kata[i] || ''))) { bisa = false; return; }
          var P = [k]; for (var j = 0; j < n; j++, i += 2) P.push(titik(Number(kata[i]), Number(kata[i + 1])));
          d.push(P);
        }
      }
      if (garis !== 'none') {
        if (Math.abs(m.a * m.c + m.b * m.d) > 1e-3 || Math.abs(Math.hypot(m.a, m.b) - Math.hypot(m.c, m.d)) > 1e-3) { bisa = false; return; }
        CORET.forEach(function (c) {
          var v = warisan(x, s, c) || s.getAttribute(c) || BAWAAN[c];
          if (/width|dash/.test(c) && v !== 'none') v = v.split(/[\s,]+/).map(function (q) { return angka(bulat(parseFloat(q) * z)); }).join(' ');
          S[c] = v;
        });
        if (S['stroke-linejoin'] === 'round') S['stroke-miterlimit'] = '4';
        if (S['stroke-dasharray'] === 'none') S['stroke-dashoffset'] = '0';
      }
      S.fill = isi; S.stroke = garis;
      ['fill-rule', 'fill-opacity'].forEach(function (c) { var v = warisan(x, s, c); if (v && isi !== 'none' && v !== 'nonzero' && v !== '1') S[c] = v; });
      var t2 = jalur(d, bulat, angka, deret);
      if (t2) keluar.push({ d: t2, S: S });
    });
    if (!bisa) return '';
    // neighbors of one style
    var L = [];
    keluar.forEach(function (e) {
      var a = L[L.length - 1]; e.gaya = JSON.stringify(e.S);
      if (a && a.gaya === e.gaya && a.d && e.d && e.S.fill === 'none' && !(Number(e.S['stroke-opacity']) < 1)) { a.d += e.d; return; }
      if (a && a.gaya === e.gaya && a.teks && e.teks && !a.T && !e.T && e.teks.length === 1 && a.satu) { a.teks += e.teks; a.x.push(e.x[0]); a.y.push(e.y[0]); return; }
      e.satu = e.teks && e.teks.length === 1; L.push(e);
    });
    // what all lines share stands once, on the svg
    var bersama = {}, G = L.filter(function (e) { return e.d && e.S.stroke !== 'none'; });
    CORET.forEach(function (c) { if (G.length && G.every(function (e) { return e.S[c] === G[0].S[c]; })) bersama[c] = G[0].S[c]; });
    function sifat(S, tanpa) { return Object.keys(S).map(function (c) { return tanpa && tanpa[c] === S[c] || !tanpa && BAWAAN[c] === S[c] || tanpa && !(c in tanpa) && BAWAAN[c] === S[c] || c === 'stroke' && S[c] === 'none' || c === 'fill' && S[c] === '#000' ? '' : ' ' + c + '="' + aman(S[c]) + '"'; }).join(''); }
    var W = angka(bulat(B[2])), H = angka(bulat(B[3]));
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + 'pt" height="' + H + 'pt" role="img"' + sifat(bersama) + '>' + L.map(function (e) {
      if (e.d) return '<path' + sifat(e.S, bersama) + ' d="' + e.d + '"/>';
      var y = e.y.every(function (v) { return v === e.y[0]; }) ? [e.y[0]] : e.y;
      return '<text' + sifat(e.S, bersama) + (e.T ? ' transform="matrix(' + e.T + ')"' : ' x="' + e.x.map(angka).join(' ') + '" y="' + y.map(angka).join(' ') + '"') + '>' + aman(e.teks) + '</text>';
    }).join('') + '</svg>';
  }
  // path data with relative steps; d: [['M', p], ['L', p], ['C', p, p, p], ['Z']]
  function jalur(d, bulat, angka, deret) {
    var t = '', kini = [0, 0], awal = [0, 0], asli = [0, 0];
    function ke(p) { var q = [bulat(p[0]), bulat(p[1])], r = [q[0] - kini[0], q[1] - kini[1]]; return { q: q, r: r }; }
    for (var i = 0; i < d.length; i++) {
      var c = d[i], g;
      if (c[0] === 'M') {
        if (!d[i + 1] || d[i + 1][0] === 'M') continue;
        kini = [bulat(c[1][0]), bulat(c[1][1])]; awal = kini; asli = c[1]; t += 'M' + deret(kini);
      } else if (c[0] === 'Z') { t += 'z'; kini = awal; }
      else if (c[0] === 'L') {
        // a step back to the start before "close" says nothing new
        g = ke(c[1]); asli = c[1];
        if (!(d[i + 1] && d[i + 1][0] === 'Z' && g.q[0] === awal[0] && g.q[1] === awal[1])) t += g.r[1] === 0 ? 'h' + angka(g.r[0]) : g.r[0] === 0 ? 'v' + angka(g.r[1]) : 'l' + deret(g.r);
        kini = g.q;
      } else {
        var b = busur(d, i, asli);
        if (b) {
          b.ke.forEach(function (p) { g = ke(p[0]); t += 'a' + deret([bulat(p[1]), bulat(p[1])]) + ' 0 0 ' + b.arah + ' ' + deret(g.r); kini = g.q; });
          i = b.akhir; asli = d[i][3];
        } else {
          var u = ke(c[1]).r, v = ke(c[2]).r; g = ke(c[3]); t += 'c' + deret(u.concat(v, g.r)); kini = g.q; asli = c[3];
        }
      }
    }
    return t;
  }
  // curves from place i on that together are one circular arc
  function busur(d, i, dari) {
    function tengah(p, c) { return [0, 1].map(function (k) { return (p[k] + 3 * c[1][k] + 3 * c[2][k] + c[3][k]) / 8; }); }
    var c = d[i], a = dari, b = tengah(a, c), e = c[3], D = 2 * (a[0] * (b[1] - e[1]) + b[0] * (e[1] - a[1]) + e[0] * (a[1] - b[1]));
    // of a circle in many pieces three near points say little: take them further apart
    for (var n = i; n + 1 < d.length && d[n + 1][0] === 'C' && n - i < 40; n++);
    if (n > i) { b = d[i + Math.floor((n - i) / 3)][3]; e = d[i + Math.floor(2 * (n - i) / 3)][3]; if (b === e) { b = tengah(a, c); } D = 2 * (a[0] * (b[1] - e[1]) + b[0] * (e[1] - a[1]) + e[0] * (a[1] - b[1])); }
    if (Math.abs(D) < 1e-3) return null;
    function q(p) { return p[0] * p[0] + p[1] * p[1]; }
    var o = [(q(a) * (b[1] - e[1]) + q(b) * (e[1] - a[1]) + q(e) * (a[1] - b[1])) / D, (q(a) * (e[0] - b[0]) + q(b) * (a[0] - e[0]) + q(e) * (b[0] - a[0])) / D], r = Math.hypot(a[0] - o[0], a[1] - o[1]);
    if (!(r < 5000)) return null;
    function pada(p) { return Math.abs(Math.hypot(p[0] - o[0], p[1] - o[1]) - r) < 0.015 + r * 4e-4; }
    function sudut(p, s) { return Math.atan2((p[0] - o[0]) * (s[1] - o[1]) - (p[1] - o[1]) * (s[0] - o[0]), (p[0] - o[0]) * (s[0] - o[0]) + (p[1] - o[1]) * (s[1] - o[1])); }
    function di(p, c, u) { var v = 1 - u; return [0, 1].map(function (k) { return v * v * v * p[k] + 3 * v * v * u * c[1][k] + 3 * v * u * u * c[2][k] + u * u * u * c[3][k]; }); }
    // a quarter of an ellipse meets a circle at its ends and in the middle, so look at more points
    function bulatkah(p, c) { return [0.12, 0.25, 0.5, 0.75, 0.88, 1].every(function (u) { return pada(di(p, c, u)); }); }
    var simpul = [[dari, 0]], arah = 0;
    for (var j = i; j < d.length && d[j][0] === 'C'; j++) {
      var p = simpul[simpul.length - 1][0], x = simpul[simpul.length - 1][1], t = tengah(p, d[j]), h = sudut(p, t) + sudut(t, d[j][3]);
      if (!bulatkah(p, d[j]) || (arah && h * arah <= 0) || h === 0 || Math.abs(h) > 3 || Math.abs(x + h) > 6.2842) break;
      arah = h < 0 ? -1 : 1; simpul.push([d[j][3], x + h]);
    }
    if (simpul.length < 2) return null;
    // Two forms are safe against rounding. Exactly half a circle: its center is the middle of its ends
    // when the radius is rounded down (SVG makes it larger until it fits). Or at most 2.2 radians.
    var ke = [], n0 = 0, akhir = simpul.length - 1;
    while (n0 < akhir) {
      var m = 0, y = n0 + 1;
      for (var q1 = n0 + 1; q1 <= akhir; q1++) {
        var l = Math.abs(simpul[q1][1] - simpul[n0][1]);
        if (Math.abs(l - Math.PI) < 2e-3) m = q1;
        if (l <= 2.2) y = q1;
      }
      var z = m || y, P = simpul[n0][0], Q = simpul[z][0];
      if (!m && Math.abs(simpul[z][1] - simpul[n0][1]) > 2.6) return null;
      ke.push([Q, m ? Math.floor(50 * Math.hypot(P[0] - Q[0], P[1] - Q[1]) - 1) / 100 : r]); n0 = z;
    }
    return { arah: arah > 0 ? 1 : 0, ke: ke, akhir: i + akhir - 1 };
  }
  var siap = { asy: false }; // downloaded and running
  function tikzMentah(kode, o) {
    return window.PBTikz.gambar(kode, pre, o).then(function (t) {
      // names inside the drawing are the same in every drawing of TikZ
      var n = 'g' + kunci('tikz', kode), d = document.createElement('div');
      window.PBAman.isi(d, t.replace(/(\bid="|url\(#|href="#)(?=pgf)/g, '$1' + n));
      var s = d.querySelector('svg');
      if (!s) throw { teks: 'Kode ini tidak menggambar apa pun.' };
      return s;
    });
  }
  function tikz(kode) {
    if (!window.PBTikz.supported(kode)) return Promise.reject({ teks: 'Kode ini memakai paket yang tidak ada di situs ini, misalnya tkz-euclide. Tulis dengan perintah TikZ biasa.' });
    return preSiap.then(function () {
      // every library costs time for every picture: first only what the code seems to use, then all
      return tikzMentah(kode, { hemat: true }).catch(function (e) { if (e.muat) throw e; return tikzMentah(kode); });
    }).then(function (s) {
      // a symbol is cut at the size of the whole picture, too small for the long lines of some hatches
      return bersih(s.outerHTML.replace(/<symbol /g, '<symbol overflow="visible" '));
    });
  }

  // ---- labels of Asymptote pictures
  var ukuran = {}; // text -> { w, t, d, isi: [SVG text], x, y } measured at 10pt, or { salah }
  function lembar(L) {
    var isi = L.map(function (t, i) { return '\\node[anchor=base west] (n) at (0,' + -3 * i + ') {' + t + '};\\draw[line width=.1pt] (n.south west) rectangle (n.north east);\\draw[line width=.1pt] (n.base west) -- (n.base east);'; }).join('\n');
return '\\begin{tikzpicture}[inner sep=0pt,outer sep=0pt]' + isi + '\\end{tikzpicture}';
  }
  function matriks(x, akar) {
    var m = akar.createSVGMatrix();
    for (; x && x !== akar; x = x.parentNode) { var t = x.transform && x.transform.baseVal.consolidate(); if (t) m = t.matrix.multiply(m); }
    return m;
  }
  function warisan(x, akar, n) { for (; x && x !== akar; x = x.parentNode) if (x.getAttribute && x.getAttribute(n)) return x.getAttribute(n); return ''; }
  function gunting(s, L) {
    var kumpul = [], n = 0, kotak = null;
    Array.prototype.forEach.call(s.querySelectorAll('text,rect,path'), function (x) {
      var m = matriks(x, s);
      if (x.localName === 'path' && warisan(x, s, 'stroke-width') === '0.1') {
        var z = (x.getAttribute('d').match(/-?[\d.]+(?:e-?\d+)?/gi) || []).map(Number), P = [];
        for (var i = 0; i + 1 < z.length; i += 2) P.push({ x: m.a * z[i] + m.c * z[i + 1] + m.e, y: m.b * z[i] + m.d * z[i + 1] + m.f });
        var X = P.map(function (p) { return p.x; }), Y = P.map(function (p) { return p.y; });
        var k = { x: Math.min.apply(null, X), X: Math.max.apply(null, X), y: Math.min.apply(null, Y), Y: Math.max.apply(null, Y) };
        if (!kotak) { kotak = k; return; }
        ukuran[L[n++]] = { w: Math.max(0.1, kotak.X - kotak.x), t: Math.max(0.1, k.Y - kotak.y), d: Math.max(0, kotak.Y - k.Y), isi: kumpul, x: kotak.x, y: kotak.Y };
        kumpul = []; kotak = null; return;
      }
      var c = document.createElementNS(SVG, 'g'), y = x.cloneNode(true);
      var M = [m.a, m.b, m.c, m.d, m.e, m.f].map(function (v) { return +v.toFixed(4); }).join(' ');
      if (M !== '1 0 0 1 0 0') c.setAttribute('transform', 'matrix(' + M + ')');
      ['fill', 'stroke', 'stroke-width'].forEach(function (a) { var v = warisan(x, s, a); if (v) y.setAttribute(a, v); });
      if (x.localName === 'text' && !y.getAttribute('stroke')) y.setAttribute('stroke', 'none');
      c.appendChild(y); kumpul.push(c.outerHTML);
    });
    if (n !== L.length) throw { teks: 'label' };
  }
  function ukur(L) {
    L = L.filter(function (t) { return !ukuran[t]; });
    if (!L.length) return Promise.resolve();
    return tikzMentah(lembar(L), { sheet: true }).then(function (s) { gunting(s, L); }).catch(function (e) {
      if (e && e.muat) throw e;
      if (L.length === 1) { ukuran[L[0]] = { salah: true }; return; }
      // one bad label spoils the sheet: find it
      return L.reduce(function (p, t) { return p.then(function () { return ukur([t]); }); }, Promise.resolve());
    });
  }

  // ---- Asymptote
  var pekerja = null, nomor = 0, tunggu = {}, jamKerja = 0;
  function jalankan(kode, label) {
    return new Promise(function (ok, no) {
      if (!pekerja) {
        pekerja = new Worker(DASAR + 'asymptote/pekerja.js', { type: 'module' });
        pekerja.onmessage = function (ev) {
          if (ev.data.type === 'unduh') { clearTimeout(jamKerja); jamKerja = setTimeout(function () { bubar({ muat: true, teks: 'tidak ada jawaban' }); }, 150000); kemajuan('asy', ev.data.n / ev.data.dari); return; }
          var t = tunggu[ev.data.nomor]; delete tunggu[ev.data.nomor]; if (!ev.data.muat) siap.asy = true; if (!Object.keys(tunggu).length) clearTimeout(jamKerja); if (t) { if (ev.data.svg) t.ok(ev.data); else t.no({ muat: ev.data.muat, log: ev.data.salah, teks: /out of memory/.test(ev.data.salah) ? 'Kodenya memakai terlalu banyak memori. Periksa perulangannya.' : ev.data.salah }); } };
        pekerja.onerror = function (ev) { bubar({ muat: true, teks: (ev && ev.message) || 'pekerja.js tidak termuat' }); };
      }
      tunggu[++nomor] = { ok: ok, no: no };
      clearTimeout(jamKerja);
      // the first drawing also waits for the download; an endless loop must not go on for ever
      jamKerja = setTimeout(function () { bubar({ teks: 'Terlalu lama. Periksa perulangan di kodenya, atau coba lagi kalau koneksinya lambat.' }); }, siap.asy ? 30000 : 150000);
      pekerja.postMessage({ nomor: nomor, kode: kode, label: label || [] });
    });
  }
  function bubar(e) { clearTimeout(jamKerja); if (pekerja) pekerja.terminate(); pekerja = null; var t = tunggu; tunggu = {}; Object.keys(t).forEach(function (n) { t[n].no(e); }); }

  function asy(kode) {
    // the frame of the page decides about output; "import olympiad" is left out by many writers
    var k = kode.replace(/^[ \t]*(?:settings\.\w+|defaultfilename|outformat)\s*=[^;\n]*;/gm, '').replace(/^[ \t]*(?:usepackage|texpreamble|shipout)\s*\([^;\n]*\)\s*;/gm, '');
    // the converter to SVG has no patterns and would leave the area empty without a word
    if (/\bimport\s+patterns\b|\bpattern\s*\(/.test(k)) return Promise.reject({ teks: 'Arsiran (patterns) Asymptote tidak didukung. Pakai warna, atau gambar dengan TikZ.' });
    var coba = [k, 'import olympiad;' + k, 'import cse5;' + k];
    function pertama(i) {
      return jalankan(coba[i]).then(function (r) { k = coba[i]; return r; }, function (e) {
        if (!e.muat && /no matching|could not load/.test(e.teks) && i + 1 < coba.length && !(i === 0 && /import\s+(?:cse5|geometry)/.test(k))) return pertama(i + 1).catch(function (e2) { throw e2.muat ? e2 : e; });
        throw e;
      });
    }
    function kedua(r, sisa) {
      var L = r.label.map(function (l) { return l[4]; }).filter(function (t, i, a) { return a.indexOf(t) === i && t.trim(); });
      if (!L.length || !sisa) return r;
      var baru = L.filter(function (t) { return !ukuran[t]; }).length || sisa === 3;
      if (!baru) return r;
      return ukur(L).then(function () {
        var buruk = L.filter(function (t) { return ukuran[t].salah; });
        if (buruk.length) throw { teks: 'Label ini tidak bisa dibaca LaTeX: ' + buruk.join(', ') };
        return jalankan(k, L.map(function (t) { var u = ukuran[t]; return [t, +u.w.toFixed(3), +u.t.toFixed(3), +u.d.toFixed(3)]; }));
      }).then(function (r2) { return kedua(r2, sisa - 1); });
    }
    return pertama(0).then(function (r) { return kedua(r, 3); }).then(pasang);
  }
  // the text of each label on its colored box; the color of the pen in place of black
  function pasang(r) {
    var nama = {}; r.label.forEach(function (l) { nama[l[0]] = l; });
    var svg = r.svg.replace(/<path d="([^"]*)" fill="rgb\(255,(\d+),(\d+)\)"([^>]*)\/>/g, function (semua, d, g, b, sisa) {
      var l = nama[Number(g) * 256 + Number(b)], z = (d.match(/-?[\d.]+(?:e-?\d+)?/gi) || []).map(Number);
      if (!l || z.length < 8 || /C/.test(d)) return semua;
      var u = ukuran[l[4]];
      if (!u || !u.isi) return '';
      var H = u.t + u.d, a = (z[2] - z[0]) / u.w, c = (z[3] - z[1]) / u.w, e = -(z[6] - z[0]) / H, f = -(z[7] - z[1]) / H;
      var warna = 'rgb(' + [l[1], l[2], l[3]].map(function (v) { return Math.round(255 * v); }).join(',') + ')', isi = u.isi.join('');
      if (warna !== 'rgb(0,0,0)') isi = isi.replace(/(fill|stroke)="(?:black|#000|#000000)"/g, '$1="' + warna + '"');
      // clip-path stays outside: inside it would be read in the coordinates of the label
      return '<g' + sisa.replace(/fill-rule="[^"]*"/, '') + '><g transform="matrix(' + [a, c, e, f, z[0] - a * u.x - e * u.y, z[1] - c * u.x - f * u.y].map(function (v) { return +v.toFixed(5); }).join(' ') + ')">' + isi + '</g></g>';
    });
    // a letter such as O reaches a little under its line, so the picture gets a margin of 1pt
    return bersih(svg.replace(/(<svg[^>]*?) width="([\d.]+)" height="([\d.]+)" viewBox="[^"]*"/, function (_, x, w, h) {
      w = (Number(w) + 2).toFixed(2); h = (Number(h) + 2).toFixed(2);
      return x + ' width="' + w + 'pt" height="' + h + 'pt" viewBox="-1 -1 ' + w + ' ' + h + '" role="img"';
    }));
  }

  // ---- finished pictures of this browser: a page that is opened again draws nothing
  var LACI = 'pb.gambar.1', laci = null;
  function simpanan() { if (!laci) { try { laci = JSON.parse(localStorage.getItem(LACI)) || {}; } catch (e) { laci = {}; } } return laci; }
  function titip(k, svg) {
    var x = simpanan(), n; x[k] = kecil(svg);
    n = Object.keys(x); n.slice(0, Math.max(0, n.length - 200)).forEach(function (y) { delete x[y]; });
    try { localStorage.setItem(LACI, JSON.stringify(x)); } catch (e) { try { laci = {}; localStorage.removeItem(LACI); } catch (e2) { /* storage is off */ } }
  }
  function panaskan() { if (window.PBTikz) window.PBTikz.panaskan(); }

  // ---- compile once, Asymptote one after the other: an endless loop then stops only itself
  var giliranAsy = Promise.resolve();
  function asyGiliran(kode) { var f = function () { return asy(kode); }, x = giliranAsy.then(f); giliranAsy = x.then(null, function () {}); return x; }
  function buat(jenis, kode) {
    var k = kunci(jenis, kode);
    if (jadi[k]) return Promise.resolve(jadi[k]);
    if (jenis === 'foto') return foto(k) ? Promise.resolve(foto(k)) : Promise.reject({ teks: gagal[k] = 'Gambar yang diunggah tidak ditemukan. Unggah lagi gambarnya.' });
    if (gagal[k]) return Promise.reject({ teks: gagal[k], log: catat[k] }); // until "Coba lagi"
    if (simpanan()[k]) { try { jadi[k] = besar(simpanan()[k]); return Promise.resolve(jadi[k]); } catch (e) { /* made anew */ } }
    // the names inside a picture (clip paths) must be unique in the page
    if (!antre[k]) antre[k] = (jenis === 'asy' ? asyGiliran(kode).then(function (s) { return s.replace(/(\bid="|url\(#)(?=asy)/g, '$1' + k + '-'); }) : tikz(kode)).then(function (s) { jadi[k] = s; titip(k, s); delete gagal[k]; delete antre[k]; return s; }, function (e) {
      delete antre[k];
      if (!e || !e.muat) { catat[k] = (e && e.log) || ''; gagal[k] = (e && e.teks) || String((e && e.message) || e); } // no connection is not a fault in the code
      throw e;
    });
    return antre[k];
  }
  function siapkan(teks, kabar) {
    var x = [], ada = {}; [].concat(teks).forEach(function (t) { daftar(t).forEach(function (g) { if (!ada[g.k] && !jadi[g.k]) { ada[g.k] = 1; x.push(g); } }); });
    var n = 0, putus = false;
    return x.reduce(function (p, g) { return p.then(function () { if (kabar) kabar(++n, x.length); return buat(g.jenis, g.kode).catch(function (e) { if (e && e.muat) putus = true; }); }); }, Promise.resolve()).then(function () { return { jumlah: x.length, putus: putus }; });
  }
  // an Asymptote picture without a result: there is no live version of it in the contest room
  function kurang(teks) { return [].concat(teks).some(function (t) { return daftar(t).some(function (g) { return g.jenis === 'asy' && !jadi[g.k]; }); }); }
  function salah(src) { return daftar(src).filter(function (g) { return gagal[g.k]; }).map(function (g) { return gagal[g.k]; }); }

  // ---- pictures from a file: PNG, JPG and so on, made small, named by their content
  var RAK = 'pb.foto.1'; // in this browser until the text is saved
  function rak() { try { return JSON.parse(localStorage.getItem(RAK)) || {}; } catch (e) { return {}; } }
  function foto(k) {
    if (!jadi[k]) { var x = rak()[k]; if (typeof x === 'string') jadi[k] = x; }
    if (jadi[k] && !DATA.test(jadi[k])) delete jadi[k];
    return jadi[k] || '';
  }
  function simpanFoto(k, uri) {
    var x = rak(); delete x[k]; x[k] = uri;
    for (var n = Object.keys(x); n.length; n.shift()) { if (n.length <= 40) { try { localStorage.setItem(RAK, JSON.stringify(x)); return; } catch (e) { /* full: without the oldest */ } } delete x[n[0]]; }
  }
  function lebar(opsi) {
    var m = /(?:^|,)\s*width\s*=\s*([\d.]*)\s*(\\(?:text|line|column)width|cm|mm|in|pt)/.exec(opsi || '');
    if (!m || (m[2].charAt(0) !== '\\' && !Number(m[1]))) return '';
    return ' style="width:' + (m[2].charAt(0) === '\\' ? Math.min(100, Math.round(100 * (m[1] === '' ? 1 : Number(m[1]) || 1))) + '%' : Math.min(40, Number(m[1])) + m[2]) + '"';
  }
  function unggah(berkas) {
    if (!berkas || !/^image\//.test(berkas.type)) return Promise.reject({ teks: 'Pilih gambar PNG, JPG, atau WebP.' });
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(berkas), g = new Image();
      g.onload = function () { ok(g); setTimeout(function () { URL.revokeObjectURL(u); }, 5000); };
      g.onerror = function () { URL.revokeObjectURL(u); no({ teks: 'Gambar ini tidak bisa dibaca peramban. Simpan sebagai PNG atau JPG dulu.' }); };
      g.src = u;
    }).then(function (g) {
      var W = g.naturalWidth || 800, H = g.naturalHeight || 600, z = Math.min(1, 1200 / Math.max(W, H)), mutu = 0.82, uri = '';
      for (var i = 0; i < 8; i++) {
        var c = document.createElement('canvas'), x = c.getContext('2d');
        c.width = Math.max(1, Math.round(W * z)); c.height = Math.max(1, Math.round(H * z));
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(g, 0, 0, c.width, c.height);
        // a drawing with few colors is often smallest as PNG; a browser without WebP answers with PNG
        [c.toDataURL('image/webp', mutu), c.toDataURL('image/png'), c.toDataURL('image/jpeg', mutu)].forEach(function (t) { if (DATA.test(t) && (!uri || t.length < uri.length)) uri = t; });
        if (uri.length < 70000) break;
        z *= 0.82; mutu = Math.max(0.5, mutu - 0.06);
      }
      if (!uri) throw { teks: 'Gambar ini tidak bisa diolah.' };
      var k = 'foto-' + kunci('data', uri);
      jadi[k] = uri; delete gagal[k]; simpanFoto(k, uri);
      return k;
    });
  }
  function ganti(teks, nama, k) {
    return String(teks).replace(/(\\includegraphics\s*(?:\[[^\]]*\])?\s*\{)([^{}]*)\}/g, function (semua, a, n) { return n.trim() === nama ? a + k + '}' : semua; });
  }
  function buatEl(tag, kelas, teks) { var x = document.createElement(tag); if (kelas) x.className = kelas; if (teks) x.textContent = teks; return x; }
  function pilihFoto(teks, siapkah, kelas) { // a button that opens the choice of a file
    var l = buatEl('label', kelas || 'btn btn-ghost gambar-pilih'), s = buatEl('span', '', teks), i = buatEl('input');
    i.type = 'file'; i.accept = 'image/*'; l.append(s, i);
    i.addEventListener('change', function (ev) { ev.stopPropagation(); var f = i.files[0]; i.value = ''; if (f) siapkah(f, function (t) { s.textContent = t || teks; }); });
    i.addEventListener('input', function (ev) { ev.stopPropagation(); });
    return l;
  }
  // the button under a text field, pasting a picture into the field, and names of files that the
  // text asks for (\includegraphics{a.png}) in its preview
  function alatFoto(area, pratinjau) {
    var kotak = buatEl('div', 'gambar-alat'), kabar = buatEl('small');
    kabar.setAttribute('role', 'status');
    function ubah(t) { area.value = t; area.dispatchEvent(new Event('input', { bubbles: true })); }
    function masuk(f) {
      kabar.textContent = 'Mengecilkan gambar…';
      unggah(f).then(function (k) {
        var a = area.selectionStart, t = area.value; if (a == null || document.activeElement !== area && a === 0) a = t.length;
        ubah(t.slice(0, a).replace(/\s*$/, '') + (t.slice(0, a).trim() ? '\n\n' : '') + '\\includegraphics{' + k + '}\n\n' + t.slice(area.selectionEnd > a ? area.selectionEnd : a).replace(/^\s+/, ''));
        kabar.textContent = 'Gambar masuk, ' + Math.max(1, Math.round(jadi[k].length / 1024)) + ' KB.';
      }).catch(function (e) { kabar.textContent = e.teks || String(e); });
    }
    area.addEventListener('paste', function (ev) {
      var f = ev.clipboardData && Array.prototype.find.call(ev.clipboardData.files || [], function (x) { return /^image\//.test(x.type); });
      if (f && !ev.clipboardData.getData('text/plain')) { ev.preventDefault(); masuk(f); }
    });
    if (pratinjau) pratinjau.addEventListener('gambar-foto', function (ev) { ubah(ganti(area.value, ev.detail.nama, ev.detail.k)); });
    kotak.append(pilihFoto('Tambah gambar', masuk), kabar);
    return kotak;
  }

  // ---- showing
  var bagian = { tikz: 0, asy: 0 };
  function tulisTunggu(w, jenis) {
    var b = bagian[jenis], s = jenis === 'tikz' ? window.PBTikz.siap() : siap.asy;
    w.textContent = s || b >= 1 ? 'Menggambar…' : 'Mengunduh program gambar' + (b ? ', ' + Math.floor(100 * b) + '%' : '…') + (b ? '. Hanya sekali.' : '');
  }
  function kemajuan(jenis, b) {
    bagian[jenis] = b;
    document.querySelectorAll('.gambar-tunggu[data-jenis="' + jenis + '"]').forEach(function (w) { tulisTunggu(w, jenis); });
  }
  if (window.PBTikz) window.PBTikz.kemajuan = function (b) { kemajuan('tikz', b); };
  function tampilGagal(w, e, jenis, kode, lagi) {
    var muat = e && e.muat, teks = (e && e.teks) || String((e && e.message) || e), penulis = window.PBGambar.penulis;
    w.className = 'kt-galat gambar-gagal'; w.removeAttribute('role');
    w.replaceChildren(buatEl('strong', '', muat ? 'Program gambar belum bisa diunduh.' : penulis ? 'Gambar ini tidak bisa dibuat.' : 'Gambar ini belum bisa ditampilkan.'),
      buatEl('p', '', muat ? 'Periksa koneksi lalu coba lagi. Bagian yang sudah terunduh tidak diulang.' : penulis ? teks : 'Coba lagi. Kalau tetap gagal, beri tahu pengajar atau panitia.'));
    var b = buatEl('span', 'gambar-tombol'), u = buatEl('button', 'btn btn-ghost', 'Coba lagi');
    u.type = 'button'; u.onclick = lagi; b.appendChild(u);
    if (penulis) {
      var s = buatEl('button', 'btn btn-ghost', 'Salin laporan'); s.type = 'button';
      s.onclick = function () { navigator.clipboard.writeText('Jenis: ' + jenis + '\nPesan: ' + teks + '\nPeramban: ' + navigator.userAgent + '\n\n' + kode + '\n\n' + ((e && e.log) || '')).then(function () { s.textContent = 'Tersalin'; }, function () { s.textContent = 'Tidak bisa disalin'; }); };
      b.appendChild(s);
    }
    w.appendChild(b);
  }
  function lukis(x) {
    Array.prototype.forEach.call(x.querySelectorAll('script[type="text/asymptote"],script[type="text/tikz"]'), function (s) {
      var kode = s.textContent.trim(), jenis = s.type === 'text/tikz' || s.getAttribute('data-jenis') === 'tikz' ? 'tikz' : 'asy', w = document.createElement('div');
      s.replaceWith(w);
      function mulai() {
        w.className = 'gambar-tunggu'; w.setAttribute('data-jenis', jenis); w.setAttribute('role', 'status'); tulisTunggu(w, jenis);
        buat(jenis, kode).then(function (h) { window.PBAman.isi(w, h); w.className = 'gambar-tex'; w.removeAttribute('role'); }, function (e) {
          tampilGagal(w, e, jenis, kode, function () { delete gagal[kunci(jenis, kode)]; mulai(); });
        });
      }
      // wait until typing stops: every change of the text makes this element anew
      var ketik = window.PBGambar.penulis && document.activeElement && document.activeElement.tagName === 'TEXTAREA';
      if (!ketik) { mulai(); return; }
      w.className = 'gambar-tunggu'; w.setAttribute('data-jenis', jenis); tulisTunggu(w, jenis);
      setTimeout(function () { if (document.contains(w)) mulai(); }, 700);
    });
    Array.prototype.forEach.call(x.querySelectorAll('.gambar-kurang'), function (w) {
      var nama = w.getAttribute('title') || ''; w.removeAttribute('title');
      w.replaceChildren(buatEl('span', '', 'Gambar ' + nama + ' ada di berkas terpisah.'), pilihFoto('Unggah ' + nama, function (f, kabar) {
        unggah(f).then(function (k) { w.dispatchEvent(new CustomEvent('gambar-foto', { bubbles: true, detail: { nama: nama, k: k } })); }, function (e) { kabar(e.teks || String(e)); });
      }));
    });
  }
  window.PBGambar = { penulis: false, panaskan: panaskan, ringkas: ringkas, render: render, lukis: lukis, siapkan: siapkan, salah: salah, kurang: kurang, kemas: kemas, buka: buka, buat: buat, kunci: kunci, unggah: unggah, ganti: ganti, alatFoto: alatFoto };
})();

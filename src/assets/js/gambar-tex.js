// Pictures in the text of contest problems and quiz questions, written as code: TikZ and Asymptote.
// The browser of the writer compiles each picture once; what is stored is the finished SVG, so
// participants download no compiler and all see the same picture.
//
//   PBGambar.render(src)        LaTeX -> HTML. A picture that is not compiled yet becomes a
//                               <script type="text/tikz | text/asymptote"> with its code
//   PBGambar.render(src, true)  the same for saving: what is not compiled stays a live picture
//   PBGambar.lukis(el)          compiles the pictures of that kind inside el and shows them. On pages
//                               for writers (PBGambar.penulis = true) at once, elsewhere Asymptote
//                               only after a press on a button (9 MB)
//   PBGambar.siapkan([src])     compiles all pictures of these texts; call it before saving
//   PBGambar.kurang([src])      true if an Asymptote picture in them has no result yet
//   PBGambar.salah(src)         messages of the pictures in src that could not be compiled
//   PBGambar.kemas(src, more)   src plus one comment line with the finished pictures of src and more
//   PBGambar.buka(src)          takes that line off again and remembers its pictures
//
// TikZ: TikZJax (scripts/lib/tikzjax.js). Asymptote: assets/asymptote/pekerja.js, a Web Worker.
// The labels of an Asymptote picture are set by TikZJax too: one sheet with all labels, measured,
// cut up, and put on the places that the compiler left for them.
(function () {
  'use strict';
  var jadi = {}, gagal = {}, antre = {}, SVG = 'http://www.w3.org/2000/svg';
  var skrip = document.currentScript, DASAR = skrip ? skrip.src.replace(/js\/[^\/]+$/, '') : 'assets/';
  var pre = '', preSiap = window.PBTikz ? window.PBTikz.preamble().then(function (t) { pre = t; }, function () {}) : Promise.resolve();
  function aman(t) { return window.OSNTex ? window.OSNTex.escapeHtml(t) : String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

  // a short name for a piece of code (cyrb53)
  function kunci(jenis, kode) {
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
      image: function (n) { var m = /^asy:(\d+)$/.exec(n); return m && s.asy[m[1]] != null ? f('asy', s.asy[m[1]]) : '<p>[gambar ' + T.escapeHtml(n) + ' tidak ada di sini, pakai TikZ atau Asymptote]</p>'; },
    });
  }
  function render(src, simpan) {
    src = buka(src);
    if (!src.trim()) return '';
    // \choices are buttons on the pages of the problem bank; aman.js lets no button through
    return proses(src, function (jenis, kode) {
      var k = kunci(jenis, kode);
      if (jadi[k]) return bungkus(k, jadi[k]);
      if (gagal[k]) return '<p class="kt-galat">Gambar tidak bisa dibuat: ' + aman(gagal[k]) + '</p>';
      // a writer sees mistakes in the code, so there both kinds are compiled by lukis()
      if (jenis === 'asy' || (window.PBGambar.penulis && !simpan)) return '<figure class="tikz-figure"><script type="text/asymptote" data-jenis="' + jenis + '">' + kode.replace(/<\/script/gi, '<\\/script') + '</script></figure>';
      return window.PBTikz && window.PBTikz.supported(kode) ? '<div class="tikz-browser">' + window.PBTikz.tag(kode, pre) + '</div>' : '<p>[gambar ini tidak didukung]</p>';
    }).replace(/<button type="button" class="choice" data-choice="[A-H]">([\s\S]*?)<\/button>/g, '<span class="choice">$1</span>');
  }
  function daftar(src) {
    var x = [];
    try { proses(buka(src), function (jenis, kode) { x.push({ jenis: jenis, kode: kode, k: kunci(jenis, kode) }); return ''; }); } catch (e) { /* the form shows errors in the text itself */ }
    return x;
  }

  // ---- finished pictures as a comment line behind the text
  var TANDA = '\n%%GAMBAR ';
  function buka(src) {
    src = String(src == null ? '' : src);
    var i = src.lastIndexOf(TANDA);
    if (i < 0) return src.replace(/\n%%G[AMBR]*$/, ''); // that line, cut off right at its start
    try { var x = JSON.parse(src.slice(i + TANDA.length)); Object.keys(x).forEach(function (k) { if (typeof x[k] === 'string') jadi[k] = x[k]; }); } catch (e) { /* cut off by an older database: the pictures are drawn again */ }
    return src.slice(0, i);
  }
  function kemas(src, lagi) {
    var x = {}, ada = false; src = buka(src);
    [src].concat(lagi || []).forEach(function (s) { daftar(s).forEach(function (g) { if (jadi[g.k]) { x[g.k] = jadi[g.k]; ada = true; } }); });
    return ada ? src.replace(/\s+$/, '') + TANDA + JSON.stringify(x) : src;
  }

  // ---- TikZ, away from the page
  function bersih(svg) { // through aman.js, as everything that is shown later
    var d = document.createElement('div'); window.PBAman.isi(d, svg);
    return d.innerHTML.replace(/(\d\.\d{3})\d+/g, '$1').replace(/>\s+</g, '><');
  }
  var giliran = Promise.resolve();
  function tikzMentah(tag) {
    function mulai() {
      return window.PBTikz.load().then(null, function () { throw { muat: true }; }).then(function () {
        return new Promise(function (ok, no) {
          var d = document.createElement('div'), beres = false, jam = setTimeout(function () { selesai(no, { teks: 'Terlalu lama. Sederhanakan gambarnya.' }); }, 60000);
          d.setAttribute('aria-hidden', 'true'); d.style.cssText = 'position:absolute;left:-9999px;top:0;width:10px;height:10px;overflow:hidden';
          function selesai(f, x) { if (beres) return; beres = true; clearTimeout(jam); lihat.disconnect(); d.remove(); f(x); }
          // TikZJax puts a picture of a broken link in place of a drawing with an error
          var lihat = new MutationObserver(function () { if (d.querySelector('img')) selesai(no, { teks: 'LaTeX menolak kode TikZ ini. Periksa perintah, titik koma, dan pustakanya.' }); });
          d.addEventListener('tikzjax-load-finished', function () { var s = d.querySelector('svg'); if (s) selesai(ok, s.cloneNode(true)); });
          lihat.observe(d, { childList: true, subtree: true });
          // filled first: TikZJax takes a script twice, and loses it, when it is added after its box
          d.innerHTML = tag; document.body.appendChild(d); // text/tikz is not a script to the browser
        });
      });
    }
    var x = giliran.then(mulai, mulai); giliran = x.then(null, function () {});
    return x;
  }
  function tikz(kode) {
    if (!window.PBTikz.supported(kode)) return Promise.reject({ teks: 'Kode ini memakai paket yang tidak ada di situs ini, misalnya tkz-euclide. Tulis dengan perintah TikZ biasa.' });
    return preSiap.then(function () { return tikzMentah(window.PBTikz.tag(kode, pre)); }).then(function (s) {
      // a symbol is cut at the size of the whole picture, too small for the long lines of some hatches
      return bersih(s.outerHTML.replace(/<symbol /g, '<symbol overflow="visible" '));
    });
  }

  // ---- labels of Asymptote pictures
  var ukuran = {}; // text -> { w, t, d, isi: [SVG text], x, y } measured at 10pt, or { salah }
  function lembar(L) {
    var isi = L.map(function (t, i) { return '\\node[anchor=base west] (n) at (0,' + -3 * i + ') {' + t + '};\\draw[line width=.1pt] (n.south west) rectangle (n.north east);\\draw[line width=.1pt] (n.base west) -- (n.base east);'; }).join('\n');
    return '<script type="text/tikz" data-show-console="false" data-tex-packages="{&quot;amsmath&quot;:&quot;&quot;,&quot;amssymb&quot;:&quot;&quot;}">\\begin{tikzpicture}[inner sep=0pt,outer sep=0pt]' + isi.replace(/<\/script/gi, '') + '\\end{tikzpicture}</script>';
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
    return tikzMentah(lembar(L)).then(function (s) { gunting(s, L); }).catch(function (e) {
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
        pekerja.onmessage = function (ev) { var t = tunggu[ev.data.nomor]; delete tunggu[ev.data.nomor]; if (!Object.keys(tunggu).length) clearTimeout(jamKerja); if (t) { if (ev.data.svg) t.ok(ev.data); else t.no({ muat: ev.data.muat, teks: /out of memory/.test(ev.data.salah) ? 'Kodenya memakai terlalu banyak memori. Periksa perulangannya.' : ev.data.salah }); } };
        pekerja.onerror = function () { bubar({ muat: true }); };
      }
      tunggu[++nomor] = { ok: ok, no: no };
      clearTimeout(jamKerja);
      // the first drawing also waits for the download; an endless loop must not go on for ever
      jamKerja = setTimeout(function () { bubar({ teks: 'Terlalu lama. Periksa perulangan di kodenya, atau coba lagi kalau koneksinya lambat.' }); }, 90000);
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

  // ---- compile once, Asymptote one after the other: an endless loop then stops only itself
  var giliranAsy = Promise.resolve();
  function asyGiliran(kode) { var f = function () { return asy(kode); }, x = giliranAsy.then(f); giliranAsy = x.then(null, function () {}); return x; }
  function buat(jenis, kode) {
    var k = kunci(jenis, kode);
    if (jadi[k]) return Promise.resolve(jadi[k]);
    // the names inside a picture (clip paths) must be unique in the page
    if (!antre[k]) antre[k] = (jenis === 'asy' ? asyGiliran(kode).then(function (s) { return s.replace(/(\bid="|url\(#)(?=asy)/g, '$1' + k + '-'); }) : tikz(kode)).then(function (s) { jadi[k] = s; delete gagal[k]; delete antre[k]; return s; }, function (e) {
      delete antre[k];
      if (!e || !e.muat) gagal[k] = (e && e.teks) || String((e && e.message) || e); // no connection is not a fault in the code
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

  function lukis(x) {
    Array.prototype.forEach.call(x.querySelectorAll('script[type="text/asymptote"]'), function (s) {
      var kode = s.textContent, jenis = s.getAttribute('data-jenis') === 'tikz' ? 'tikz' : 'asy', w = document.createElement('div');
      w.className = 'gambar-tunggu';
      s.replaceWith(w);
      function mulai() {
        w.textContent = 'Menggambar…'; w.setAttribute('role', 'status');
        buat(jenis, kode).then(function (h) { window.PBAman.isi(w, h); w.className = 'gambar-tex'; w.removeAttribute('role'); }, function (e) {
          w.className = 'kt-galat'; w.textContent = e && e.muat ? 'Gambar belum bisa dimuat. Periksa koneksi lalu coba lagi.' : 'Gambar tidak bisa dibuat: ' + ((e && e.teks) || e);
        });
      }
      // wait until typing stops: every change of the text makes this element anew
      if (window.PBGambar.penulis) { w.textContent = 'Menggambar…'; setTimeout(function () { if (document.contains(w)) mulai(); }, 900); return; }
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost'; b.textContent = 'Tampilkan gambar (mengunduh 9 MB)'; b.onclick = mulai; w.appendChild(b);
    });
    if (window.PBTikz && x.querySelector('script[type="text/tikz"]')) window.PBTikz.load().catch(function () {});
  }
  window.PBGambar = { penulis: false, render: render, lukis: lukis, siapkan: siapkan, salah: salah, kurang: kurang, kemas: kemas, buka: buka, buat: buat, kunci: kunci };
})();

// How a class looks everywhere: its colour, its drawing and the few facts that sell it. Used by the
// open pages of the courses (kursus.js), the pop-up (promo.js), the room of the manager and, while
// building, by scripts/lib/kursus-templates.js. Needs no other script.
//
// No class needs a picture of its own: the drawing is a geometric construction that fits the name, or
// the one that the manager chose (k.sampul 1 to 6). Colours are in src/assets/css/kelas-kartu.css.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else { root.PBKelas = factory(); root.PBWarna = root.PBKelas.warna; }
})(this, function () {
  'use strict';
  var L = 400, T = 240; // size of a drawing
  function acak(k) { for (var i = 0, n = 7, s = String(k || ''); i < s.length; i++) n = (n * 31 + s.charCodeAt(i)) % 9973; return n; }
  // each class keeps one of six colours, so it is recognised on the ruler, in the calendar and in the menu
  function warna(k) { return acak(k) % 6; }
  function b(n) { return String(Math.round(n * 10) / 10); }
  function jalur(P, tutup) { return P.map(function (p, i) { return (i ? 'L' : 'M') + b(p[0]) + ' ' + b(p[1]); }).join('') + (tutup ? 'Z' : ''); }
  function garis(d, kelas) { return '<path class="' + kelas + '" d="' + d + '"/>'; }
  function bulat(p, r, kelas) { return '<circle class="' + kelas + '" cx="' + b(p[0]) + '" cy="' + b(p[1]) + '" r="' + b(r) + '"/>'; }
  function jarak(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1]); }

  // ---- the drawings. n: a number of the class, for small differences between two classes
  // a triangle with its circles; the inscribed one is marked
  function segitiga(n) {
    var A = [130 + n % 5 * 28, 34], B = [84, 200], C = [326, 200], a = jarak(B, C), p = jarak(A, C), c = jarak(A, B), s = a + p + c;
    var I = [(a * A[0] + p * B[0] + c * C[0]) / s, (a * A[1] + p * B[1] + c * C[1]) / s], r = B[1] - I[1];
    // centre of the outer circle: on the middle of BC, as far from A as from B
    var x = (B[0] + C[0]) / 2, y = (A[0] * A[0] + A[1] * A[1] - B[0] * B[0] - B[1] * B[1] - 2 * x * (A[0] - B[0])) / (2 * (A[1] - B[1])), O = [x, y];
    return bulat(O, jarak(O, B), 'g') + bulat(I, r, 'k') + [A, B, C].map(function (P) { return garis(jalur([P, I]), 't'); }).join('') + garis(jalur([A, B, C], true), 'g') + [A, B, C, I].map(function (P) { return bulat(P, 5, 'p'); }).join('');
  }
  // the flower of six petals that everybody draws first with a pair of compasses
  function bunga(n) {
    var r = 66, O = [200, 120], P = [], s = '', g = n % 2 ? Math.PI / 6 : 0;
    for (var i = 0; i < 6; i++) P.push([O[0] + r * Math.cos(g + i * Math.PI / 3), O[1] + r * Math.sin(g + i * Math.PI / 3)]);
    P.forEach(function (p) { s += '<path class="k" d="M' + b(O[0]) + ' ' + b(O[1]) + 'A' + r + ' ' + r + ' 0 0 1 ' + b(p[0]) + ' ' + b(p[1]) + 'A' + r + ' ' + r + ' 0 0 1 ' + b(O[0]) + ' ' + b(O[1]) + 'Z"/>'; });
    P.forEach(function (p) { s += bulat(p, r, 'g'); });
    return s + bulat(O, r, 'g') + bulat(O, 2 * r, 't') + P.concat([O]).map(function (p) { return bulat(p, 4, 'p'); }).join('');
  }
  // straight lines that make a parabola
  function singgung(n) {
    var k = 13 + n % 4, x0 = 58, y0 = 212, w = 292, h = 184, s = '', K = [];
    for (var u = 0; u <= 24; u++) { var t = u / 24; K.push([x0 + w * t * t, y0 - h * (1 - t) * (1 - t)]); }
    s += garis(jalur([[x0, y0]].concat(K), true), 'k');
    for (var i = 1; i < k; i++) s += garis(jalur([[x0 + w * i / k, y0], [x0, y0 - h * (k - i) / k]]), 't');
    return s + garis(jalur([[x0, y0 - h - 16], [x0, y0], [x0 + w + 16, y0]]), 'g') + garis(jalur(K), 'g');
  }
  // a path on a grid that never crosses the diagonal
  function kisi(n) {
    var d = 30, m = 7, x0 = 95, y0 = 225, s = '', P = [[0, 0]], x = 0, y = 0, z = n + 11;
    for (var i = 0; i <= m; i++) for (var j = 0; j <= m; j++) s += bulat([x0 + i * d, y0 - j * d], 2.4, 'p');
    while (x < m || y < m) { z = (z * 73 + 41) % 997; if (x < m && (x === y || y === m || z % 5 < 3)) x++; else y++; P.push([x, y]); }
    var Q = P.map(function (p) { return [x0 + p[0] * d, y0 - p[1] * d]; });
    return garis(jalur(Q, true), 'k') + garis(jalur([[x0, y0], [x0 + m * d, y0 - m * d]]), 't') + s + garis(jalur(Q), 'g') + bulat(Q[0], 6, 'p') + bulat(Q[Q.length - 1], 6, 'p');
  }
  // the numbers in a spiral, the primes marked
  function prima(n) {
    var q = 20, x = 10, y = 6, a = 1, langkah = 1, s = '', arah = [[1, 0], [0, -1], [-1, 0], [0, 1]], k = n % 4;
    function pr(v) { if (v < 2) return false; for (var i = 2; i * i <= v; i++) if (v % i === 0) return false; return true; }
    function satu() { if (x >= 0 && x < 20 && y >= 0 && y < 12) s += '<rect class="' + (pr(a) ? 'k' : 'r') + '" x="' + (x * q + 3) + '" y="' + (y * q + 3) + '" width="14" height="14" rx="3"/>'; a++; }
    satu();
    while (langkah < 23) { for (var c = 0; c < 2; c++) { for (var i = 0; i < langkah; i++) { x += arah[k % 4][0]; y += arah[k % 4][1]; satu(); } k++; } langkah++; }
    return s;
  }
  // squares on the sides of right triangles, again and again
  function pohon(n) {
    var s = '', g = (38 + n % 4 * 4) * Math.PI / 180;
    (function tumbuh(p, q, sisa) {
      var dx = q[0] - p[0], dy = q[1] - p[1], a = [p[0] + dy, p[1] - dx], c = [q[0] + dy, q[1] - dx];
      s += garis(jalur([p, q, c, a], true), sisa ? 'g' : 'k g');
      if (!sisa) return;
      var e = Math.cos(g), f = Math.sin(g), x = [a[0] + e * (e * dx + f * dy), a[1] + e * (e * dy - f * dx)];
      tumbuh(a, x, sisa - 1); tumbuh(x, c, sisa - 1);
    })([176, 236], [230, 236], 5);
    return s;
  }
  var GAMBAR = [['Segitiga', segitiga], ['Lingkaran', bunga], ['Garis singgung', singgung], ['Jalur di kisi', kisi], ['Bilangan prima', prima], ['Pohon Pythagoras', pohon]];
  function motif(k) {
    var n = acak(k.slug), t = String(k.nama || '').toLowerCase();
    if (k.sampul >= 1 && k.sampul <= 6) return Number(k.sampul);
    if (/geometri/.test(t)) return 1 + n % 2;
    if (/aljabar|fungsi|ketaksamaan|polinom/.test(t)) return 3;
    if (/kombinatori|peluang|diskri?t/.test(t)) return 4;
    if (/bilangan/.test(t)) return 5;
    return 1 + n % 6;
  }
  function svg(k) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + L + ' ' + T + '" preserveAspectRatio="xMidYMid ' + (motif(k) === 5 ? 'slice' : 'meet') + '" aria-hidden="true">' + GAMBAR[motif(k) - 1][1](acak(k.slug)) + '</svg>'; }
  function sampul(k) {
    var x = document.createElement('div');
    x.className = 'kl-sampul'; x.setAttribute('data-w', warna(k.slug));
    x.appendChild(document.importNode(new DOMParser().parseFromString(svg(k), 'image/svg+xml').documentElement, true));
    return x;
  }

  // ---- facts
  var JENIS = { privat: 'Privat', kelompok: 'Kelompok', intensif: 'Intensif' }, SATUAN = { paket: '', bulan: ' per bulan', sesi: ' per sesi' };
  function harga(k) { return k.harga ? 'Rp' + Number(k.harga).toLocaleString('id-ID') + (SATUAN[k.satuan] || '') : 'Gratis'; }
  // prices for friends who enroll together: [{ orang, total }], the price of one person first
  var ORANG = ['', 'Sendiri', 'Berdua', 'Bertiga', 'Berempat', 'Berlima'];
  function rupiah(n) { return 'Rp' + Number(n).toLocaleString('id-ID'); }
  function berapa(n) { return ORANG[n] || 'Ber-' + n; }
  function grup(k) { return k.harga && (k.grup || []).length ? [{ orang: 1, total: k.harga }].concat(k.grup) : []; }
  function perOrang(g) { return rupiah(Math.ceil(g.total / g.orang)) + ' per orang'; }
  // the best of them in one line, for a card
  function hemat(k) { var g = grup(k).slice(1).sort(function (a, b) { return a.total / a.orang - b.total / b.orang; })[0]; return g ? berapa(g.orang) + ' ' + perOrang(g) : ''; }
  // packages of one camp stand together (k.seri); the name of a package is what is left of its name
  function paket(D, k) { return k.seri ? D.filter(function (x) { return x.seri === k.seri; }).sort(function (a, b) { return b.harga - a.harga; }) : []; }
  function namaPaket(k) { var n = k.nama.indexOf(k.seri) === 0 ? k.nama.slice(k.seri.length).replace(/^[\s:,-]+/, '') : ''; return n || k.nama; }
  function jadwal(k) { return k.jadwal || (k.status === 'buka' && !k.mulai ? 'Jadwal menyusul' : ''); }
  function sisa(k) { return k.kuota ? Math.max(0, k.kuota - k.terisi) : Infinity; }
  function buka(k) { return k.status === 'buka' && sisa(k) > 0; } // takes new pupils
  function guru(k) { return (k.pengajar || []).map(function (g) { return g.nama; }).join(', '); }
  // days until a class begins, by the calendar of Jakarta; null without a date
  function hariLagi(k, kini) { return k.mulai ? Math.round(Date.parse(k.mulai + 'T00:00:00Z') / 86400000) - Math.floor(((kini || Date.now()) + 7 * 3600000) / 86400000) : null; }
  function mulai(k, kini) {
    var n = hariLagi(k, kini);
    if (n === null) return '';
    return n < 0 ? 'Sudah berjalan' : n === 0 ? 'Mulai hari ini' : n === 1 ? 'Mulai besok' : n < 15 ? 'Mulai ' + n + ' hari lagi' : 'Mulai ' + new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(k.mulai + 'T00:00:00Z'));
  }
  function ringkas(t, n) { t = String(t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t; }

  // ---- which class the pop-up shows: takes pupils, not switched off, not the reader's own, not
  // closed by the reader lately. The level that the reader chose first, then the order of the server
  // (at the top of kursus/, then the nearest start).
  function pilihPromo(D, o) {
    var C = D.filter(function (k) { return buka(k) && k.promo !== false && !k.saya && !((o.tutup || {})[k.slug] > o.kini); });
    return C.filter(function (k) { return o.jenjang && k.jenjang === o.jenjang; })[0] || C.filter(function (k) { return !o.jenjang || !k.jenjang; })[0] || C[0] || null;
  }

  return { warna: warna, motif: motif, svg: svg, sampul: sampul, GAMBAR: GAMBAR.map(function (g) { return g[0]; }), JENIS: JENIS, SATUAN: SATUAN, harga: harga, grup: grup, berapa: berapa, perOrang: perOrang, hemat: hemat, paket: paket, namaPaket: namaPaket, jadwal: jadwal, sisa: sisa, buka: buka, guru: guru, mulai: mulai, hariLagi: hariLagi, ringkas: ringkas, pilihPromo: pilihPromo };
});

// sertifikat.html: checks a certificate by its number, shows it, and makes the PDF. The server
// (kontes_sertifikat) says what is on it; a changed PDF does not match what this page shows.
(function () {
  'use strict';
  var A = window.KontesAlat, Lib = window.KontesLib, el = A.el, kotak = A.$('[data-sertifikat]'), form = A.$('[data-kode-sertifikat]');
  if (!kotak || !window.PBServer) return;
  var LEBAR = 842, TINGGI = 595; // A4 on its side, in points
  function alamat(kode) { return new URL('sertifikat.html?kode=' + encodeURIComponent(kode), location.href).href; }
  function tanggal(t) { return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }); }
  function pisah(kode) { return kode.replace(/(.{4})(?=.)/g, '$1-'); }

  // Everything on the paper. The preview (SVG) and the PDF draw the same list. f: b bold serif,
  // s serif, h sans, hb bold sans; a: middle or start; w: widest, smaller letters if it does not fit.
  function rancang(d) {
    var m = Lib.penghargaan(d.nilai, d.medali), tengah = LEBAR / 2, situs = kotak.getAttribute('data-situs'), g = '#5B5B57', k = '#1B1B1B', isi = [];
    function t(teks, y, s, f, c, x, a, w) { isi.push({ j: 't', t: String(teks), x: x == null ? tengah : x, y: y, s: s, f: f, c: c || k, a: a || 'middle', w: w || 660 }); }
    isi.push({ j: 'k', x: 22, y: 22, w: LEBAR - 44, h: TINGGI - 44, g: 2.2, c: k }, { j: 'k', x: 29, y: 29, w: LEBAR - 58, h: TINGGI - 58, g: 0.6, c: k });
    isi.push({ j: 'logo', x: tengah - 21, y: 56, s: 42 });
    t(d.penyelenggara || situs, 122, 13, 'hb');
    t(m ? 'Sertifikat Penghargaan' : 'Sertifikat Peserta', 176, 38, 'b');
    t('diberikan kepada', 210, 13, 'h', g);
    t(d.nama, 262, 36, 'b');
    isi.push({ j: 'g', x1: tengah - 170, x2: tengah + 170, y: 277 });
    if (d.sekolah) t(d.sekolah, 300, 14, 'h', g);
    t(m ? 'sebagai peraih' : 'yang telah mengikuti', 338, 13, 'h', g);
    if (m) t('Medali ' + m, 372, 26, 'b');
    t((m ? 'dalam ' : '') + d.kontes, m ? 402 : 374, m ? 17 : 24, m ? 's' : 'b');
    t('Nilai ' + A.angka(d.nilai) + ' dari ' + A.angka(d.maks) + '   ·   Peringkat ' + d.peringkat + ' dari ' + d.peserta + ' peserta', 434, 13, 'h');
    t('Kontes berlangsung', 502, 10, 'h', g, 62, 'start', 230); t(tanggal(d.mulai), 518, 12, 'hb', k, 62, 'start', 230);
    t('Diterbitkan', 540, 10, 'h', g, 62, 'start', 230); t(tanggal(d.terbit), 556, 12, 'hb', k, 62, 'start', 230);
    isi.push({ j: 'qr', x: LEBAR - 62 - 76, y: 484, s: 76 });
    t('Periksa keasliannya dengan kode QR atau di', 512, 10, 'h', g, tengah, 'middle', 330); t(alamat('').replace(/^https?:\/\/|\?.*$/g, ''), 527, 10, 'h', k, tengah, 'middle', 330);
    t('Kode ' + pisah(d.kode), 547, 13, 'hb', k, tengah, 'middle', 330);
    return isi;
  }

  var ukur = document.createElement('canvas').getContext('2d');
  var HURUF = { b: ['700', 'Times New Roman, Liberation Serif, Times, serif'], s: ['400', 'Times New Roman, Liberation Serif, Times, serif'], h: ['400', 'Arial, Helvetica, sans-serif'], hb: ['700', 'Arial, Helvetica, sans-serif'] };
  function svg(isi, qr, label) {
    var N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg');
    function u(nama, sifat, teks) { var x = document.createElementNS(N, nama); Object.keys(sifat).forEach(function (n) { x.setAttribute(n, sifat[n]); }); if (teks != null) x.textContent = teks; s.appendChild(x); return x; }
    s.setAttribute('viewBox', '0 0 ' + LEBAR + ' ' + TINGGI); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label);
    u('rect', { width: LEBAR, height: TINGGI, fill: '#fff' });
    isi.forEach(function (x) {
      if (x.j === 'k') u('rect', { x: x.x, y: x.y, width: x.w, height: x.h, fill: 'none', stroke: x.c, 'stroke-width': x.g });
      else if (x.j === 'g') u('line', { x1: x.x1, x2: x.x2, y1: x.y, y2: x.y, stroke: '#B9B6AE', 'stroke-width': 0.8 });
      else if (x.j === 'qr') u('image', { x: x.x, y: x.y, width: x.s, height: x.s, href: qr });
      else if (x.j === 'logo') {
        u('rect', { x: x.x, y: x.y, width: x.s, height: x.s, rx: x.s * 0.234, fill: '#1B1B1B' });
        var z = x.s / 64, p = 'translate(' + x.x + ' ' + x.y + ') scale(' + z + ')';
        u('circle', { cx: 32, cy: 33, r: 17, fill: 'none', stroke: '#8E8C87', 'stroke-width': 2.4, transform: p });
        u('path', { d: 'M29.05 16.26 L16.59 40.18 L47.01 40.98 Z', fill: 'none', stroke: '#fff', 'stroke-width': 3.4, 'stroke-linejoin': 'round', transform: p });
        u('circle', { cx: 29.05, cy: 16.26, r: 4.6, fill: '#fff', transform: p }); u('circle', { cx: 29.05, cy: 16.26, r: 2, fill: '#1B1B1B', transform: p });
      } else {
        var h = HURUF[x.f]; ukur.font = h[0] + ' 100px ' + h[1];
        var w = ukur.measureText(x.t).width / 100, ukuran = Math.min(x.s, x.w / w);
        u('text', { x: x.x, y: x.y, 'font-size': ukuran, 'font-family': h[1], 'font-weight': h[0], 'text-anchor': x.a, fill: x.c }, x.t);
      }
    });
    return s;
  }

  var skrip = {};
  function muat(src) {
    return skrip[src] || (skrip[src] = new Promise(function (ok, no) { var s = el('script', null, { src: src, onload: ok, onerror: function () { delete skrip[src]; no({ kode: 'net' }); } }); document.head.appendChild(s); }));
  }
  function qrDari(kode) { return muat('assets/js/print-image.js').then(function () { return window.PBPrint.qr(alamat(kode)); }); }
  // the fonts that every PDF reader has know only Western letters; other text becomes a picture
  function barat(t) { return /^[\x20-\x7e\u00a0-\u00ff]*$/.test(t); }
  function gambarTeks(x) {
    var c = document.createElement('canvas'), h = HURUF[x.f], z = 4;
    ukur.font = h[0] + ' 100px ' + h[1];
    var s = Math.min(x.s, 100 * x.w / ukur.measureText(x.t).width), w = ukur.measureText(x.t).width * s / 100 + 4;
    c.width = Math.ceil(w * z); c.height = Math.ceil(s * 1.6 * z);
    var g = c.getContext('2d'); g.scale(z, z); g.font = h[0] + ' ' + s + 'px ' + h[1]; g.fillStyle = x.c; g.fillText(x.t, 2, s * 1.15);
    return { url: c.toDataURL('image/png'), w: w, h: s * 1.6, dasar: s * 1.15 };
  }
  function pdf(isi, qr, d) {
    return muat('assets/vendor/pdf-lib.min.js').then(function () { return window.PDFLib.PDFDocument.create(); }).then(function (doc) {
      var P = window.PDFLib, F = P.StandardFonts;
      doc.setTitle('Sertifikat ' + d.nama + ', ' + d.kontes); doc.setSubject('Kode ' + d.kode + ', ' + alamat(d.kode)); doc.setCreator(kotak.getAttribute('data-situs'));
      return Promise.all([doc.embedFont(F.TimesRomanBold), doc.embedFont(F.TimesRoman), doc.embedFont(F.Helvetica), doc.embedFont(F.HelveticaBold), doc.embedPng(qr)]).then(function (r) {
        var huruf = { b: r[0], s: r[1], h: r[2], hb: r[3] }, hal = doc.addPage([LEBAR, TINGGI]);
        function warna(c) { return P.rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255); }
        return isi.reduce(function (janji, x) {
          return janji.then(function () {
            if (x.j === 'k') hal.drawRectangle({ x: x.x, y: TINGGI - x.y - x.h, width: x.w, height: x.h, borderColor: warna(x.c), borderWidth: x.g });
            else if (x.j === 'g') hal.drawLine({ start: { x: x.x1, y: TINGGI - x.y }, end: { x: x.x2, y: TINGGI - x.y }, thickness: 0.8, color: warna('#B9B6AE') });
            else if (x.j === 'qr') hal.drawImage(r[4], { x: x.x, y: TINGGI - x.y - x.s, width: x.s, height: x.s });
            else if (x.j === 'logo') {
              var z = x.s / 64, o = { x: x.x, y: TINGGI - x.y, scale: z };
              hal.drawSvgPath('M15 0 H49 A15 15 0 0 1 64 15 V49 A15 15 0 0 1 49 64 H15 A15 15 0 0 1 0 49 V15 A15 15 0 0 1 15 0 Z', Object.assign({ color: warna('#1B1B1B') }, o));
              hal.drawCircle({ x: x.x + 32 * z, y: TINGGI - x.y - 33 * z, size: 17 * z, borderColor: warna('#8E8C87'), borderWidth: 2.4 * z });
              hal.drawSvgPath('M29.05 16.26 L16.59 40.18 L47.01 40.98 Z', Object.assign({ borderColor: P.rgb(1, 1, 1), borderWidth: 3.4 }, o));
              hal.drawCircle({ x: x.x + 29.05 * z, y: TINGGI - x.y - 16.26 * z, size: 4.6 * z, color: P.rgb(1, 1, 1) });
              hal.drawCircle({ x: x.x + 29.05 * z, y: TINGGI - x.y - 16.26 * z, size: 2 * z, color: warna('#1B1B1B') });
            } else if (barat(x.t)) {
              var f = huruf[x.f], s = Math.min(x.s, x.w / f.widthOfTextAtSize(x.t, 1)), w = f.widthOfTextAtSize(x.t, s);
              hal.drawText(x.t, { x: x.a === 'middle' ? x.x - w / 2 : x.x, y: TINGGI - x.y, size: s, font: f, color: warna(x.c) });
            } else {
              var g = gambarTeks(x);
              return doc.embedPng(g.url).then(function (p) { hal.drawImage(p, { x: x.a === 'middle' ? x.x - g.w / 2 : x.x - 2, y: TINGGI - x.y - (g.h - g.dasar), width: g.w, height: g.h }); });
            }
            return null;
          });
        }, Promise.resolve());
      }).then(function () { return doc.save(); });
    });
  }

  function periksa(kode) {
    kode = String(kode).toUpperCase().replace(/[^0-9A-F]/g, '');
    kotak.replaceChildren(el('p', 'Memeriksa…', { 'class': 'ka-muat' }));
    A.rpc('kontes_sertifikat', { kode: kode }, { tamu: true }).then(function (d) {
      if (!d) { kotak.replaceChildren(el('div', [el('strong', 'Kode ini tidak ditemukan.'), el('p', 'Periksa lagi kodenya: 12 huruf dan angka, dengan huruf A sampai F saja. Sertifikat juga belum bisa diperiksa sebelum hasil kontesnya keluar.')], { 'class': 'ka-kosong' })); return null; }
      return qrDari(d.kode).then(function (qr) {
        var isi = rancang(d), m = Lib.penghargaan(d.nilai, d.medali);
        var b = A.tombol('Unduh PDF', function () {
          b.disabled = true; b.textContent = 'Menyiapkan…';
          pdf(isi, qr, d).then(function (x) { A.unduh(new Blob([x], { type: 'application/pdf' }), 'sertifikat-' + d.kode + '.pdf'); }).catch(A.gagal).then(function () { b.disabled = false; b.textContent = 'Unduh PDF'; });
        });
        kotak.replaceChildren(
          el('div', [el('strong', '✓ Sertifikat ini asli'), el('p', [d.nama, m ? 'Medali ' + m : 'Peserta', d.kontes, 'peringkat ' + d.peringkat + ' dari ' + d.peserta].join(' · '))], { 'class': 'ka-asli' }),
          el('div', svg(isi, qr, 'Sertifikat ' + d.nama + ', ' + d.kontes + ', nilai ' + d.nilai + ' dari ' + d.maks), { 'class': 'ka-sertifikat' }),
          el('p', [b, A.tombol('Salin tautan', function () { A.salin(alamat(d.kode), 'Tautan disalin.'); }, true)], { 'class': 'akun-actions' }));
      });
    }).catch(function (e) { kotak.replaceChildren(el('div', [el('strong', A.pesan(e)), A.tombol('Coba lagi', function () { periksa(kode); })], { 'class': 'ka-kosong' })); });
  }
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var k = form.kode.value.trim();
    history.replaceState(null, '', location.pathname + '?kode=' + encodeURIComponent(k)); periksa(k);
  });
  var awal = new URLSearchParams(location.search).get('kode');
  if (awal) { form.kode.value = awal; periksa(awal); }
})();

// Stamps a book PDF with the owner's name (pdf-lib). Runs as a Web Worker, so the page
// stays responsive and a tab in the background is not slowed down; kelas.js falls back
// to running the same function in the page when a worker cannot start.
//
// message in:  { lib: url of pdf-lib.min.js, pdf: ArrayBuffer, who: { nama, sekolah, email, id }, today }
// message out: { pdf: ArrayBuffer } or { error }
(function (self) {
  'use strict';

  // the standard PDF font only has Western characters
  function plain(s) {
    return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?');
  }

  function stamp(L, bytes, a, today) {
    // parseSpeed / objectsPerTick: by default pdf-lib pauses with setTimeout every 50-100
    // objects, which a browser slows down to once a second in a background tab (minutes
    // for a whole book). Infinity = no pauses.
    return L.PDFDocument.load(bytes, { parseSpeed: Infinity, updateMetadata: false }).then(function (doc) {
      return doc.embedFont(L.StandardFonts.Helvetica).then(function (font) {
        var who = plain(a.nama + (a.sekolah ? ', ' + a.sekolah : ''));
        var line = 'Milik ' + who + (a.email ? ' \u00b7 ' + plain(a.email) : '') + ' \u00b7 ID ' + a.id + ' \u00b7 diunduh ' + today + ' \u00b7 tidak untuk disebarkan';
        var big = plain(a.nama) + ' \u00b7 ' + a.id;
        doc.getPages().forEach(function (pg) {
          var w = pg.getWidth(), h = pg.getHeight();
          var size = Math.min(7, 7 * (w - 40) / font.widthOfTextAtSize(line, 7));
          pg.drawText(line, { x: (w - font.widthOfTextAtSize(line, size)) / 2, y: 10, size: size, font: font, color: L.grayscale(0.4) });
          var ang = Math.atan2(h, w);
          var bs = Math.min(44, 0.6 * Math.sqrt(w * w + h * h) / font.widthOfTextAtSize(big, 1));
          var bw = font.widthOfTextAtSize(big, bs);
          pg.drawText(big, { x: w / 2 - Math.cos(ang) * bw / 2 + Math.sin(ang) * bs / 3, y: h / 2 - Math.sin(ang) * bw / 2 - Math.cos(ang) * bs / 3, size: bs, font: font, color: L.grayscale(0.5), opacity: 0.07, rotate: L.degrees(ang * 180 / Math.PI) });
        });
        doc.setSubject('Milik ' + who + ' (ID ' + a.id + ')');
        doc.setKeywords(['ID ' + a.id, who]);
        return doc.save({ objectsPerTick: Infinity });
      });
    });
  }

  if (typeof window === 'undefined' && typeof importScripts === 'function') {
    // inside the worker
    self.onmessage = function (ev) {
      var m = ev.data;
      try { if (!self.PDFLib) importScripts(m.lib); } catch (e) { self.postMessage({ error: 'pdf-lib: ' + e.message }); return; }
      stamp(self.PDFLib, new Uint8Array(m.pdf), m.who, m.today).then(function (out) {
        var buf = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
        self.postMessage({ pdf: buf }, [buf]);
      }, function (e) { self.postMessage({ error: String(e && e.message || e) }); });
    };
  } else {
    self.PBTanda = { stamp: stamp };
  }
})(self);

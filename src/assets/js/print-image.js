// Print pages as images: the sheet is cut into A4 pages, each page is drawn to an
// image with a unique watermark (for bank-print a QR code instead),
// and only the images are shown and printed.
// The printed PDF therefore has no text to select or copy.
//
// Used by the print pages together with html-to-image (assets/vendor/html-to-image.js).
// app.js calls PBPrint.render() whenever the options change.
(function () {
  'use strict';
  var PAGE_W = 794, PAGE_H = 1123;             // A4 at 96 dpi
  var SCALE = 2;                               // image resolution: 2 x 96 dpi

  function $(s, r) { return (r || document).querySelector(s); }
  function pilih(s) { var x = $(s); return !!(x && x.checked); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  // hidden inside the sheet (options such as hints), not counting the sheet itself:
  // the sheet is hidden once its images are shown, and is laid out again on every change
  function visible(n) {
    for (var x = n; x && !(x.classList && x.classList.contains('sheet')); x = x.parentElement) if (x.hidden) return false;
    return !!n;
  }

  function printId() {
    var a = new Uint8Array(4); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function stamp() {
    var d = new Date();
    var p = function (x) { return ('0' + x).slice(-2); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  // The things to lay out, in order. `make` returns a fresh copy for the page.
  function blocksOf(sheet) {
    var out = [];
    var add = function (node, wrap, opts) {
      out.push({ make: function () {
        var c = node.cloneNode(true);
        if (!wrap) return c;
        var w = wrap.cloneNode(false); w.appendChild(c); return w;
      }, breakBefore: opts && opts.breakBefore, keepNext: opts && opts.keepNext });
    };
    Array.prototype.forEach.call(sheet.children, function (n) {
      if (!visible(n) || n.matches('.pp-running, .pp-footer, script')) return;
      if (n.matches('ol.pp-list')) {
        Array.prototype.forEach.call(n.children, function (li) {
          var x = li;
          if (pilih('[data-opt-ruang]')) { x = li.cloneNode(true); $('.pp-isi', x).appendChild(el('div', 'pp-ruang')); }
          add(x, n);
        });
        return;
      }
      if (n.matches('section')) {
        var first = true;
        if (n.matches('.pp-solusi')) { solusi(n, out); return; }
        Array.prototype.forEach.call(n.children, function (c) {
          if (!visible(c) || c.tagName === 'SCRIPT') return;
          var wrap = n.cloneNode(false); wrap.removeAttribute('hidden');
          add(c, wrap, { breakBefore: first && pilih('[data-opt-ruang]'), keepNext: c.matches('h2, h3') });
          first = false;
        });
        return;
      }
      add(n, null, { keepNext: n.matches('h2, h3') });
    });
    return out;
  }

  // Solutions: problems with only an answer go together in one table, the others follow in full.
  // They start on a page of their own, so the problems can be handed out without them.
  function solusi(sec, out) {
    var singkat = [], panjang = [];
    Array.prototype.forEach.call(sec.children, function (x) {
      var isi = $('[data-solution]', x);
      if (!isi || !isi.children.length) return;
      (isi.children.length === 1 && isi.firstElementChild.matches('.kunci') ? singkat : panjang).push(x);
    });
    var mulai = true;
    function blok(isi, opts) {
      opts.breakBefore = mulai; mulai = false;
      opts.make = function () { var w = el('section', 'pp-solusi'); w.appendChild(isi.cloneNode(true)); return w; };
      out.push(opts);
    }
    if (singkat.length) {
      var tabel = el('div', 'pp-kunci');
      singkat.forEach(function (x) {
        var sel = el('div', 'pp-kunci-sel'), isi = $('.kunci', x).cloneNode(true), label = $('.kunci-label', isi);
        if (label) label.remove();
        sel.appendChild($('.pp-no', x).cloneNode(true)); sel.appendChild(isi); tabel.appendChild(sel);
      });
      blok(el('h2', 'pp-bagian', 'Kunci jawaban'), { keepNext: true });
      blok(tabel, {});
    }
    if (panjang.length) {
      blok(el('h2', 'pp-bagian', 'Penyelesaian'), { keepNext: true });
      panjang.forEach(function (x) { rapikan(x); blok(x, { potong: true }); });
    }
  }

  // Text after a formula on its own line stands loose in the HTML; it becomes a paragraph here, so
  // a page never ends in the middle of a sentence.
  var BLOK = /^(P|DIV|OL|UL|FIGURE|TABLE|H[1-6])$/;
  function rapikan(x) {
    Array.prototype.forEach.call(x.querySelectorAll('.pp-isi, .pp-isi div:not(.math-display, .kunci)'), function (d) {
      var p = null;
      Array.prototype.slice.call(d.childNodes).forEach(function (n) {
        if (BLOK.test(n.nodeName)) { p = null; return; }
        if (!p && !(n.textContent.trim() && n.previousSibling && BLOK.test((n.previousElementSibling || {}).nodeName))) return;
        if (!p) { p = el('p'); d.insertBefore(p, n); }
        p.appendChild(n);
      });
    });
  }

  // Copies of a picture load anew; without them a page is measured too short. Resolves when all are there.
  function termuat(nodes) {
    return Promise.all([].concat.apply([], nodes.map(function (n) { return Array.prototype.slice.call(n.querySelectorAll('img')); })).map(function (i) {
      return i.complete ? null : new Promise(function (ok) { i.addEventListener('load', ok); i.addEventListener('error', ok); });
    }));
  }

  // Makes a block fit the width of the page: a wide formula gets smaller letters, a long answer more columns.
  function paskan(node) {
    // a fixed size, so another copy of the block takes the same room before its picture has loaded
    Array.prototype.forEach.call(node.querySelectorAll('.img-figure img'), function (i) {
      if (i.naturalWidth && i.offsetWidth) { var w = i.offsetWidth, h = i.offsetHeight; i.style.width = w + 'px'; i.style.height = h + 'px'; }
    });
    Array.prototype.forEach.call(node.querySelectorAll('.math-display, .tex-table'), function (m) {
      if (m.scrollWidth > m.clientWidth + 1) m.style.fontSize = Math.max(.55, Math.floor(m.clientWidth / m.scrollWidth * 98) / 100) + 'em';
    });
    Array.prototype.forEach.call(node.querySelectorAll('.pp-kunci-sel'), function (s) {
      [2, 4].forEach(function (n) { if (s.scrollWidth > s.clientWidth + 1 || s.offsetHeight > 64) s.style.gridColumnEnd = 'span ' + n; });
    });
  }

  function newPage(stage, info, n) {
    var page = el('div', 'sheet pp-page');
    var head = info.running.cloneNode(true);
    var body = el('div', 'pp-page-body');
    var foot = el('div', 'pp-page-foot');
    foot.appendChild(el('span', '', info.footLeft));
    foot.appendChild(el('span', 'pp-page-no', String(n)));
    if (n === 1) page.classList.add('pp-pertama'); // the head of the sheet takes the place of the running title
    var qr = qrBadge(info.qrSrc, info.qrUrl);
    if (qr) page.appendChild(qr);
    page.appendChild(head); page.appendChild(body); page.appendChild(foot);
    stage.appendChild(page);
    return { page: page, body: body };
  }
  function qrTargetUrl(sheet) {
    var href = (sheet && sheet.getAttribute('data-qr-href')) || 'index.html';
    var fallback = (sheet && sheet.getAttribute('data-qr-url')) || '';
    var isLocal = /^file:$/i.test(location.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
    if (isLocal && fallback) return fallback;
    try { return new URL(href, location.href).href; } catch (e) { return fallback; }
  }

  function qrBadge(src, url) {
    if (!src) return null;
    var d = el('div', 'pp-qr');
    d.setAttribute('title', url || '');
    var img = new Image(); img.src = src; img.alt = 'QR';
    d.appendChild(img);
    return d;
  }

  // Minimal pure-JS QR encoder (ISO/IEC 18004 Byte mode, EC Level M, Versions 1-10).
  var QR_M = [
    null,
    [16, 10, 1, 16, 0, 0],
    [28, 16, 1, 28, 0, 0],
    [44, 26, 1, 44, 0, 0],
    [64, 18, 2, 32, 0, 0],
    [86, 24, 2, 43, 0, 0],
    [108, 16, 4, 27, 0, 0],
    [124, 18, 4, 31, 0, 0],
    [154, 22, 2, 38, 2, 39],
    [182, 22, 3, 36, 2, 37],
    [216, 26, 4, 43, 1, 44],
  ];
  var QR_ALIGN = [
    null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
  ];
  var QR_EXP = new Array(512), QR_LOG = new Array(256);
  (function () {
    for (var i = 0, x = 1; i < 255; i++) {
      QR_EXP[i] = x; QR_LOG[x] = i;
      x <<= 1; if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) QR_EXP[j] = QR_EXP[j - 255];
  })();
  function gfMul(a, b) { return a && b ? QR_EXP[QR_LOG[a] + QR_LOG[b]] : 0; }
  function rsEncode(data, ecLen) {
    var g = [1], i, j, k;
    for (i = 0; i < ecLen; i++) {
      var next = new Array(g.length + 1);
      for (k = 0; k <= g.length; k++) next[k] = 0;
      for (j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= gfMul(g[j], QR_EXP[i]); }
      g = next;
    }
    var res = data.slice();
    for (i = 0; i < ecLen; i++) res.push(0);
    for (i = 0; i < data.length; i++) {
      var c = res[i];
      if (!c) continue;
      for (j = 1; j < g.length; j++) res[i + j] ^= gfMul(g[j], c);
    }
    return res.slice(data.length);
  }
  function bchFormat(mask) {
    var d = mask << 10; // EC Level M indicator bits = 00
    for (var i = 4; i >= 0; i--) if (d & (1 << (i + 10))) d ^= 0x537 << i;
    return ((mask << 10) | d) ^ 0x5412;
  }
  function bchVersion(v) {
    var d = v << 12;
    for (var i = 5; i >= 0; i--) if (d & (1 << (i + 12))) d ^= 0x1f25 << i;
    return (v << 12) | d;
  }
  function qrMaskFn(id, r, c) {
    switch (id) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      default: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
  }
  function qrPenalty(m) {
    var n = m.length, pen = 0, r, c, run, pat;
    function scoreLine(line) {
      var p = 0, s = 1;
      for (var i = 1; i < n; i++) {
        if (line[i] === line[i - 1]) s++;
        else { if (s >= 5) p += 3 + (s - 5); s = 1; }
      }
      if (s >= 5) p += 3 + (s - 5);
      for (var j = 0; j <= n - 11; j++) {
        var a = line[j] && !line[j + 1] && line[j + 2] && line[j + 3] && line[j + 4] && !line[j + 5] && line[j + 6] && !line[j + 7] && !line[j + 8] && !line[j + 9] && !line[j + 10];
        var b = !line[j] && !line[j + 1] && !line[j + 2] && !line[j + 3] && line[j + 4] && !line[j + 5] && line[j + 6] && line[j + 7] && line[j + 8] && !line[j + 9] && line[j + 10];
        if (a || b) p += 40;
      }
      return p;
    }
    var col = new Array(n), dark = 0;
    for (r = 0; r < n; r++) {
      pen += scoreLine(m[r]);
      for (c = 0; c < n; c++) {
        dark += m[r][c];
        if (r < n - 1 && c < n - 1 && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) pen += 3;
      }
    }
    for (c = 0; c < n; c++) {
      for (r = 0; r < n; r++) col[r] = m[r][c];
      pen += scoreLine(col);
    }
    return pen + Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
  }
  function qrDataUrl(text) {
    if (!text) return null;
    var bytes = typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text) : Array.prototype.map.call(text, function (ch) { return ch.charCodeAt(0) & 255; });
    var v = 0, spec = null, ccBits = 8;
    for (var k = 1; k < QR_M.length; k++) {
      var cb = k <= 9 ? 8 : 16;
      if (bytes.length <= Math.floor((QR_M[k][0] * 8 - 4 - cb) / 8)) { v = k; spec = QR_M[k]; ccBits = cb; break; }
    }
    if (!spec) return null;
    var totalData = spec[0], ecLen = spec[1], g1B = spec[2], g1D = spec[3], g2B = spec[4], g2D = spec[5];
    var bits = [];
    function pushBits(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); }
    pushBits(4, 4); pushBits(bytes.length, ccBits);
    for (var bi = 0; bi < bytes.length; bi++) pushBits(bytes[bi], 8);
    var maxBits = totalData * 8;
    for (var t = 0; t < 4 && bits.length < maxBits; t++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var cw = [];
    for (var ci = 0; ci < bits.length; ci += 8) {
      var bv = 0; for (var b2 = 0; b2 < 8; b2++) bv = (bv << 1) | bits[ci + b2];
      cw.push(bv);
    }
    for (var p = 0; cw.length < totalData; p++) cw.push(p % 2 ? 0x11 : 0xec);
    var blocks = [], pos = 0;
    for (var g1 = 0; g1 < g1B; g1++) { blocks.push(cw.slice(pos, pos + g1D)); pos += g1D; }
    for (var g2 = 0; g2 < g2B; g2++) { blocks.push(cw.slice(pos, pos + g2D)); pos += g2D; }
    var ecs = blocks.map(function (bl) { return rsEncode(bl, ecLen); });
    var stream = [], maxD = Math.max(g1D, g2D);
    for (var di = 0; di < maxD; di++) for (var bl1 = 0; bl1 < blocks.length; bl1++) if (di < blocks[bl1].length) stream.push(blocks[bl1][di]);
    for (var ei = 0; ei < ecLen; ei++) for (var bl2 = 0; bl2 < ecs.length; bl2++) stream.push(ecs[bl2][ei]);

    var S = 17 + 4 * v;
    var base = [], res = [];
    for (var rr = 0; rr < S; rr++) { base.push(new Array(S)); res.push(new Array(S)); for (var cc = 0; cc < S; cc++) { base[rr][cc] = 0; res[rr][cc] = false; } }
    function setR(r, c, val) { if (r >= 0 && r < S && c >= 0 && c < S) { base[r][c] = val ? 1 : 0; res[r][c] = true; } }
    function finder(r0, c0) {
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var dark = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setR(r0 + dr, c0 + dc, dark ? 1 : 0);
      }
    }
    finder(0, 0); finder(0, S - 7); finder(S - 7, 0);
    var al = QR_ALIGN[v];
    for (var a1 = 0; a1 < al.length; a1++) for (var a2 = 0; a2 < al.length; a2++) {
      var ar = al[a1], ac = al[a2];
      if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= S - 9) || (ar >= S - 9 && ac <= 8)) continue;
      for (var dr2 = -2; dr2 <= 2; dr2++) for (var dc2 = -2; dc2 <= 2; dc2++) setR(ar + dr2, ac + dc2, Math.max(Math.abs(dr2), Math.abs(dc2)) !== 1 ? 1 : 0);
    }
    for (var ti = 8; ti < S - 8; ti++) { setR(6, ti, ti % 2 === 0 ? 1 : 0); setR(ti, 6, ti % 2 === 0 ? 1 : 0); }
    setR(S - 8, 8, 1);
    for (var fi = 0; fi < 9; fi++) { if (fi !== 6) { res[8][fi] = true; res[fi][8] = true; } }
    for (var fi2 = 0; fi2 < 8; fi2++) { res[8][S - 1 - fi2] = true; if (fi2 < 7) res[S - 1 - fi2][8] = true; }
    if (v >= 7) {
      var vi = bchVersion(v);
      for (var vk = 0; vk < 18; vk++) {
        var vb = (vi >> vk) & 1, vr = Math.floor(vk / 3), vc = S - 11 + (vk % 3);
        setR(vr, vc, vb); setR(vc, vr, vb);
      }
    }

    var allBits = [];
    for (var si = 0; si < stream.length; si++) for (var sb = 7; sb >= 0; sb--) allBits.push((stream[si] >> sb) & 1);
    var up = true, idx = 0;
    for (var right = S - 1; right > 0; right -= 2) {
      if (right === 6) right--;
      for (var step = 0; step < S; step++) {
        var row = up ? S - 1 - step : step;
        for (var dx = 0; dx < 2; dx++) {
          var col = right - dx;
          if (!res[row][col]) base[row][col] = idx < allBits.length ? allBits[idx++] : 0;
        }
      }
      up = !up;
    }

    var best = null, bestPen = Infinity;
    for (var mk = 0; mk < 8; mk++) {
      var grid = base.map(function (ln, r) { return ln.map(function (val, c) { return !res[r][c] && qrMaskFn(mk, r, c) ? val ^ 1 : val; }); });
      var fmt = bchFormat(mk);
      for (var fk = 0; fk < 15; fk++) {
        var fb = (fmt >> fk) & 1;
        if (fk < 6) grid[fk][8] = fb;
        else if (fk === 6) grid[7][8] = fb;
        else if (fk === 7) grid[8][8] = fb;
        else if (fk === 8) grid[8][7] = fb;
        else grid[8][14 - fk] = fb;
        if (fk < 8) grid[8][S - 1 - fk] = fb;
        else grid[S - 15 + fk][8] = fb;
      }
      var pen = qrPenalty(grid);
      if (pen < bestPen) { bestPen = pen; best = grid; }
    }

    var quiet = 4, total = S + quiet * 2, cell = Math.max(4, Math.floor(260 / total));
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = total * cell;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111111';
    for (var r3 = 0; r3 < S; r3++) for (var c3 = 0; c3 < S; c3++) if (best[r3][c3]) ctx.fillRect((c3 + quiet) * cell, (r3 + quiet) * cell, cell, cell);
    return canvas.toDataURL('image/png');
  }

  // the cover, when the reader asks for one
  function coverPage(stage, name, info) {
    var tpl = $('template[data-print-cover]');
    if (!tpl || !pilih('[data-opt-sampul]')) return null;
    var page = el('div', 'sheet pp-page pp-cover');
    page.appendChild(tpl.content.cloneNode(true));
    var qr = qrBadge(info.qrSrc, info.qrUrl);
    if (qr) page.appendChild(qr);
    var who = page.querySelector('[data-cover-name]');
    if (who && name) { who.textContent = 'Untuk: ' + name; who.hidden = false; }
    stage.appendChild(page);
    return { page: page };
  }
  function overflows(body) { return body.scrollHeight > body.clientHeight + 1; }

  // Move the end of `node` into a copy until the page fits; returns the copy (the rest) or null.
  // utuh: paragraphs stay whole.
  function split(node, body, utuh) {
    var rest = node.cloneNode(false);
    rest.removeAttribute('id');
    while (overflows(body) && node.childNodes.length) {
      var last = node.lastChild;
      node.removeChild(last);
      rest.insertBefore(last, rest.firstChild);
      if (!overflows(body)) {
        // the last piece was too big as a whole: put it back and split inside it
        if (last.nodeType === 1 && last.childNodes.length > 1 && !(utuh && /^(P|LI|TABLE)$/.test(last.tagName)) && !/^(svg|SVG|FIGURE|TABLE)$/.test(last.tagName) && !last.classList.contains('katex-display') && !last.classList.contains('math-display')) {
          rest.removeChild(last);
          node.appendChild(last);
          var inner = split(last, body, utuh);
          if (inner) rest.insertBefore(inner, rest.firstChild);
          if (!last.childNodes.length) node.removeChild(last);
        }
        break;
      }
    }
    return rest.childNodes.length ? rest : null;
  }

  // the height left on the page above the end, from the top of this block
  function sisa(cur, node) { return cur.body.getBoundingClientRect().bottom - node.getBoundingClientRect().top; }

  // The space for answers grows until the page is full; pages without it stay as they are.
  function isiRuang(p) {
    var ruang = p.body.querySelectorAll('.pp-ruang'), akhir = p.body.lastElementChild;
    if (!ruang.length) return;
    var tambah = Math.floor((sisa(p, akhir) - akhir.offsetHeight) / ruang.length / 26) * 26; // whole squares
    if (tambah > 0) Array.prototype.forEach.call(ruang, function (r) { r.style.height = r.offsetHeight + tambah + 'px'; });
  }

  function paginate(queue, stage, info) {
    var pages = [];
    var cur = null;
    var start = function () { cur = newPage(stage, info, pages.length + 1); pages.push(cur); };
    start();
    for (var i = 0; i < queue.length; i++) {
      var q = queue[i];
      if (q.breakBefore && cur.body.childNodes.length) start();
      cur.body.appendChild(q.node);
      paskan(q.node);
      if (!overflows(cur.body)) {
        // a heading at the bottom of a page goes with the next block
        if (q.keepNext && queue[i + 1]) {
          var ikut = queue[i + 1].node;
          cur.body.appendChild(ikut);
          paskan(ikut);
          var bad = overflows(cur.body) && !(queue[i + 1].potong && sisa(cur, ikut) > 200);
          cur.body.removeChild(ikut);
          if (bad && cur.body.childNodes.length > 1) { cur.body.removeChild(q.node); start(); cur.body.appendChild(q.node); }
        }
        continue;
      }
      if (cur.body.childNodes.length > 1) {
        // a long solution starts here when there is room for a good part of it
        if (q.potong && sisa(cur, q.node) > 150) {
          var utuh = q.node.cloneNode(true), lanjut = split(q.node, cur.body, true);
          if (lanjut && !overflows(cur.body) && q.node.offsetHeight > 90) {
            Array.prototype.forEach.call(lanjut.querySelectorAll('.pp-no'), function (x) { x.remove(); });
            queue.splice(i + 1, 0, { node: lanjut, potong: true }); start(); continue;
          }
          cur.body.replaceChild(utuh, q.node); q.node = utuh;
        }
        cur.body.removeChild(q.node);
        start();
        cur.body.appendChild(q.node);
        if (!overflows(cur.body)) continue;
      }
      // alone on the page and still too tall: split it across pages
      var rest = split(q.node, cur.body);
      if (!q.node.childNodes.length && rest) { // could not keep anything: leave it whole (clipped)
        while (rest.firstChild) q.node.appendChild(rest.firstChild);
        rest = null;
      }
      if (rest) { queue.splice(i + 1, 0, { node: rest }); start(); }
    }
    if (!pages[pages.length - 1].body.childNodes.length && pages.length > 1) { stage.removeChild(pages.pop().page); }
    pages.forEach(isiRuang);
    pages.forEach(function (p, k) { p.page.querySelector('.pp-page-no').textContent = (k + 1) + ' / ' + pages.length; });
    return pages;
  }

  function drawWatermark(ctx, w, h, text) {
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = '#121A3E';
    ctx.font = 'bold ' + (19 * SCALE) + 'px Arial, sans-serif';
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);
    var tw = ctx.measureText(text).width + 60 * SCALE;
    for (var y = -h; y < h; y += 210 * SCALE) {
      var off = (y / (210 * SCALE)) % 2 ? tw / 2 : 0;
      for (var x = -w - tw; x < w + tw; x += tw) ctx.fillText(text, x + off, y);
    }
    ctx.restore();
  }

  // Only these computed styles are copied into each page image (html-to-image copies all
  // ~400 by default, which made every page slow). They cover layout, text, KaTeX and SVG.
  var STYLE_PROPS = ('display position top right bottom left float clear z-index box-sizing overflow overflow-x overflow-y visibility opacity ' +
    'width height min-width min-height max-width max-height ' +
    'margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left ' +
    'border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style ' +
    'border-top-color border-right-color border-bottom-color border-left-color border-top-left-radius border-top-right-radius border-bottom-left-radius border-bottom-right-radius ' +
    'border-collapse border-spacing table-layout caption-side empty-cells ' +
    'color background-color background-image background-size background-position background-repeat background-clip background-origin ' +
    'font-family font-size font-style font-weight font-variant font-stretch font-feature-settings font-kerning line-height letter-spacing word-spacing ' +
    'text-align text-indent text-transform text-decoration-line text-decoration-color text-decoration-style text-shadow white-space word-break overflow-wrap hyphens tab-size direction unicode-bidi writing-mode ' +
    'vertical-align list-style-type list-style-position list-style-image counter-reset counter-increment ' +
    'flex-direction flex-wrap flex-grow flex-shrink flex-basis justify-content align-items align-content align-self order row-gap column-gap ' +
    'grid-template-columns grid-template-rows grid-column-start grid-column-end grid-row-start grid-row-end grid-auto-flow ' +
    'column-count column-width column-rule-width column-rule-style column-rule-color ' +
    'transform transform-origin box-shadow outline-width outline-style outline-color object-fit object-position ' +
    'fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset stroke-linecap stroke-linejoin stroke-miterlimit ' +
    'text-anchor dominant-baseline font-synthesis -webkit-text-stroke-width print-color-adjust').split(' ');

  var busy = null, again = null, last = null;
  function render(opts) {
    opts = opts || {};
    if (busy) { again = opts; return busy; }
    var sheet = document.querySelector('.sheet:not(.pp-page)');
    var out = document.querySelector('.pp-images');
    var status = document.querySelector('[data-print-status]');
    if (!sheet || !window.htmlToImage) return Promise.resolve();
    if (!out) { out = el('div', 'pp-images'); sheet.parentNode.insertBefore(out, sheet.nextSibling); }

    var name = (opts.name || '').trim();
    var id = printId();
    var when = stamp();
    var mark = (name ? name + ' · ' : '') + when + ' · ID ' + id;
    var isBankPrint = document.body.classList.contains('bank-print');
    var qrUrl = isBankPrint ? qrTargetUrl(sheet) : '';
    var qrSrc = qrUrl ? qrDataUrl(qrUrl) : null;
    var info = {
      running: sheet.querySelector('.pp-running'),
      footLeft: mark,
      isBankPrint: isBankPrint,
      qrUrl: qrUrl,
      qrSrc: qrSrc,
    };
    if (status) { status.hidden = false; status.textContent = 'Menyiapkan halaman cetak…'; }

    var stage = el('div', 'pp-stage');
    document.body.appendChild(stage);
    stage.classList.toggle('pp-berruang', pilih('[data-opt-ruang]'));
    // pages are measured, so their letters must be there first
    var fonts = document.fonts && document.fonts.load ? Promise.all(['500 15px "Plus Jakarta Sans"', '15px KaTeX_Main', 'bold 15px KaTeX_Main', 'italic 15px KaTeX_Main', 'italic 15px KaTeX_Math'].map(function (f) { return document.fonts.load(f).catch(function () {}); })).then(function () { return document.fonts.ready; }) : Promise.resolve();
    Array.prototype.forEach.call(sheet.querySelectorAll('img'), function (i) { i.loading = 'eager'; });
    var antre = blocksOf(sheet).map(function (b) { return { node: b.make(), breakBefore: b.breakBefore, keepNext: b.keepNext, potong: b.potong }; });
    var gambar = termuat(antre.map(function (q) { return q.node; }));
    busy = Promise.all([fonts, gambar]).then(function () {
      var pages = paginate(antre, stage, info);
      var cover = coverPage(stage, name, info);
      if (cover) pages.unshift(cover);
      var imgs = new Array(pages.length), done = 0;
      // The fonts (KaTeX, Plus Jakarta Sans) are read and embedded ONCE for all pages instead of once
      // per page (again for every new version: it may use more fonts than the one before), the image is encoded off the main thread (toBlob), and two pages are
      // drawn at a time.
      var opt = { pixelRatio: SCALE, width: PAGE_W, height: PAGE_H, backgroundColor: '#ffffff', cacheBust: false, includeStyleProperties: STYLE_PROPS };
      var fontsCss = window.htmlToImage.getFontEmbedCSS(stage).catch(function () {}).then(function (css) { opt.fontEmbedCSS = css; });
      function one(k) {
        var p = pages[k];
        return window.htmlToImage.toCanvas(p.page, opt).then(function (canvas) {
          if (!isBankPrint) drawWatermark(canvas.getContext('2d'), canvas.width, canvas.height, mark);
          return new Promise(function (ok) { canvas.toBlob(ok, 'image/png'); });
        }).then(function (blob) {
          var img = new Image();
          img.className = 'pp-img';
          img.alt = 'Halaman ' + (k + 1);
          img.draggable = false;
          img.src = URL.createObjectURL(blob);
          imgs[k] = img;
          done++;
          if (status) status.textContent = 'Menyiapkan halaman ' + done + ' dari ' + pages.length + '…';
        });
      }
      var next = 0;
      function worker() { if (next >= pages.length) return Promise.resolve(); var k = next++; return one(k).then(worker); }
      var chain = fontsCss.then(function () { return termuat([stage]); }).then(function () { return Promise.all([worker(), worker()]); });
      return chain.then(function () {
        Array.prototype.forEach.call(out.querySelectorAll('img'), function (i) { if (/^blob:/.test(i.src)) URL.revokeObjectURL(i.src); });
        out.innerHTML = '';
        imgs.forEach(function (i) { out.appendChild(i); });
        sheet.hidden = true;
        document.body.classList.add('pp-ready');
        if (status) { status.textContent = pages.length + ' halaman siap dicetak · ID ' + id; }
        last = { id: id, pages: pages.length, name: name, printed: false };
        return last;
      });
    }).then(function (res) {
      stage.remove(); busy = null;
      if (again) { var o = again; again = null; return render(o); }
      return res;
    }, function (e) {
      stage.remove(); busy = null;
      if (status) status.textContent = 'Gagal menyiapkan halaman: ' + e.message;
      throw e;
    });
    return busy;
  }

  // For the Print button: the pages already prepared are used if they carry this name and
  // were not printed yet (every print still gets its own ID); otherwise they are made again.
  function forPrint(opts) {
    var name = ((opts || {}).name || '').trim();
    var wait = busy || Promise.resolve(last);
    return wait.then(function (r) {
      r = last;
      if (r && !r.printed && r.name === name && !again) { r.printed = true; return r; }
      return render(opts).then(function (x) { if (x) x.printed = true; return x; });
    });
  }

  window.PBPrint = { qr: qrDataUrl, render: render, forPrint: forPrint, whenReady: function () { return busy || Promise.resolve(); } };
})();

// Print pages as images: the sheet is cut into A4 pages, each page is drawn to an
// image with a unique watermark, and only the images are shown and printed.
// The printed PDF therefore has no text to select or copy.
//
// Used by the print pages together with html-to-image (assets/vendor/html-to-image.js).
// app.js calls PBPrint.render() whenever the options change.
(function () {
  'use strict';
  var PAGE_W = 794, PAGE_H = 1123;             // A4 at 96 dpi
  var PAD = { t: 72, r: 87, b: 64, l: 87 };    // page margins (header and footer sit inside)
  var SCALE = 2;                               // image resolution: 2 x 96 dpi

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
      if (n.matches('ol.pp-list')) { Array.prototype.forEach.call(n.children, function (li) { add(li, n); }); return; }
      if (n.matches('section')) {
        var first = true;
        Array.prototype.forEach.call(n.children, function (c) {
          if (!visible(c) || c.tagName === 'SCRIPT') return;
          var wrap = n.cloneNode(false); wrap.removeAttribute('hidden');
          add(c, wrap, { breakBefore: first && n.matches('.pp-solusi'), keepNext: c.matches('h2, h3') });
          first = false;
        });
        return;
      }
      add(n, null, { keepNext: n.matches('h2, h3') });
    });
    return out;
  }

  function newPage(stage, info, n) {
    var page = el('div', 'sheet pp-page');
    var head = info.running.cloneNode(true);
    var body = el('div', 'pp-page-body');
    var foot = el('div', 'pp-page-foot');
    foot.appendChild(el('span', '', info.footLeft));
    foot.appendChild(el('span', 'pp-page-no', String(n)));
    page.appendChild(holo(true)); page.appendChild(holo(false));
    page.appendChild(head); page.appendChild(body); page.appendChild(foot);
    stage.appendChild(page);
    return { page: page, body: body };
  }
  // the cover's spiral on every page: faint across the page, and as a small
  // iridescent seal (a "hologram") in the top corner
  var LATAR = (document.body.dataset.root || '') + 'assets/img/latar.svg';
  function holo(seal) {
    var d = el('div', seal ? 'pp-holo-seal' : 'pp-holo-bg');
    d.setAttribute('aria-hidden', 'true');
    var img = new Image(); img.src = LATAR; img.alt = '';
    d.appendChild(img);
    if (seal) d.appendChild(el('span', 'pp-holo-shine'));
    return d;
  }
  // a first page in the style of the book cover: the spiral vector with a gray band
  function coverPage(stage, name) {
    var tpl = document.querySelector('template[data-print-cover]');
    if (!tpl) return null;
    var page = el('div', 'sheet pp-page pp-cover');
    page.appendChild(tpl.content.cloneNode(true));
    page.appendChild(holo(true));
    var who = page.querySelector('[data-cover-name]');
    if (who && name) { who.textContent = 'Untuk: ' + name; who.hidden = false; }
    stage.appendChild(page);
    var img = page.querySelector('img');
    var ready = img && !img.complete ? new Promise(function (r) { img.onload = img.onerror = r; }) : Promise.resolve();
    return { page: page, ready: ready, cover: true };
  }
  function overflows(body) { return body.scrollHeight > body.clientHeight + 1; }

  // Move the end of `node` into a copy until the page fits; returns the copy (the rest) or null.
  function split(node, body) {
    var rest = node.cloneNode(false);
    rest.removeAttribute('id');
    while (overflows(body) && node.childNodes.length) {
      var last = node.lastChild;
      node.removeChild(last);
      rest.insertBefore(last, rest.firstChild);
      if (!overflows(body)) {
        // the last piece was too big as a whole: put it back and split inside it
        if (last.nodeType === 1 && last.childNodes.length > 1 && !/^(svg|SVG|FIGURE|TABLE)$/.test(last.tagName) && !last.classList.contains('katex-display') && !last.classList.contains('math-display')) {
          rest.removeChild(last);
          node.appendChild(last);
          var inner = split(last, body);
          if (inner) rest.insertBefore(inner, rest.firstChild);
          if (!last.childNodes.length) node.removeChild(last);
        }
        break;
      }
    }
    return rest.childNodes.length ? rest : null;
  }

  function paginate(sheet, stage, info) {
    var blocks = blocksOf(sheet);
    var pages = [];
    var cur = null;
    var start = function () { cur = newPage(stage, info, pages.length + 1); pages.push(cur); };
    start();
    var queue = blocks.map(function (b) { return { node: b.make(), breakBefore: b.breakBefore, keepNext: b.keepNext }; });
    for (var i = 0; i < queue.length; i++) {
      var q = queue[i];
      if (q.breakBefore && cur.body.childNodes.length) start();
      cur.body.appendChild(q.node);
      if (!overflows(cur.body)) {
        // a heading at the bottom of a page goes with the next block
        if (q.keepNext && queue[i + 1]) {
          cur.body.appendChild(queue[i + 1].node);
          var bad = overflows(cur.body);
          cur.body.removeChild(queue[i + 1].node);
          if (bad && cur.body.childNodes.length > 1) { cur.body.removeChild(q.node); start(); cur.body.appendChild(q.node); }
        }
        continue;
      }
      if (cur.body.childNodes.length > 1) {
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
    pages.forEach(function (p, k) { p.page.querySelector('.pp-page-no').textContent = (k + 1) + ' / ' + pages.length; });
    return pages;
  }

  function drawWatermark(ctx, w, h, text) {
    ctx.save();
    ctx.globalAlpha = 0.075;
    ctx.fillStyle = '#1E1E1E';
    ctx.font = 'bold ' + (19 * SCALE) + 'px Arial, sans-serif';
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-Math.PI / 6);
    var tw = ctx.measureText(text).width + 60 * SCALE;
    for (var y = -h; y < h; y += 150 * SCALE) {
      var off = (y / (150 * SCALE)) % 2 ? tw / 2 : 0;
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

  // the @font-face CSS with the fonts inlined, built once per page view (it is the same
  // for every printed page)
  var fontCss = null;
  function fontCssFor(node) {
    if (!fontCss) fontCss = window.htmlToImage.getFontEmbedCSS(node).catch(function () { fontCss = null; return undefined; });
    return fontCss;
  }

  var busy = null, again = false, last = null;
  function render(opts) {
    opts = opts || {};
    if (busy) { again = true; return busy; }
    var sheet = document.querySelector('.sheet:not(.pp-page)');
    var out = document.querySelector('.pp-images');
    var status = document.querySelector('[data-print-status]');
    if (!sheet || !window.htmlToImage) return Promise.resolve();
    if (!out) { out = el('div', 'pp-images'); sheet.parentNode.insertBefore(out, sheet.nextSibling); }

    var name = (opts.name || '').trim();
    var id = printId();
    var when = stamp();
    var mark = (name ? name + ' · ' : '') + when + ' · ID ' + id;
    var info = {
      running: sheet.querySelector('.pp-running'),
      footLeft: (document.body.dataset.siteName || 'Bank Soal Olimpiade') + ' · ' + mark,
    };
    if (status) { status.hidden = false; status.textContent = 'Menyiapkan halaman cetak…'; }

    var stage = el('div', 'pp-stage');
    document.body.appendChild(stage);
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    busy = fonts.then(function () {
      var pages = paginate(sheet, stage, info);
      var cover = coverPage(stage, name);
      if (cover) pages.unshift(cover);
      var imgs = new Array(pages.length), done = 0;
      // The fonts (KaTeX, Arial) are read and embedded ONCE for all pages instead of once
      // per page, the image is encoded off the main thread (toBlob), and two pages are
      // drawn at a time.
      var opt = { pixelRatio: SCALE, width: PAGE_W, height: PAGE_H, backgroundColor: '#ffffff', cacheBust: false, includeStyleProperties: STYLE_PROPS };
      var fontsCss = fontCssFor(stage).then(function (css) { opt.fontEmbedCSS = css; });
      function one(k) {
        var p = pages[k];
        return window.htmlToImage.toCanvas(p.page, opt).then(function (canvas) {
          drawWatermark(canvas.getContext('2d'), canvas.width, canvas.height, mark);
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
      var chain = Promise.all([cover ? cover.ready : null, fontsCss]).then(function () { return Promise.all([worker(), worker()]); });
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
      if (again) { again = false; return render(opts); }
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

  window.PBPrint = { render: render, forPrint: forPrint, whenReady: function () { return busy || Promise.resolve(); } };
})();

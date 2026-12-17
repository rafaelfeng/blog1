// Figures in the editor.
//
//   Editor.Figures.preview(tex)  -> Promise<svg html | null>
//   Editor.Figures.edit(tex|null) -> Promise<{ tex } | { remove: true } | null>
//
// New figures are drawn in a small geometry tool (points, segments, circles,
// polygons, text) that writes TikZ in the book's colors. The drawing is kept in a
// "% fig:{...}" comment inside the picture, so it can be opened in the tool again;
// LaTeX ignores the comment. Existing hand-written TikZ opens as code, with the
// picture from the last site build as preview.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var COLORS = { gbA: '#6B6B6B', gbB: '#1E1E1E', gbSorot: '#3A3A3A', gbAksen: '#8C8C8C', grafit: '#3B3B3B', gbIsi: '#E2E2E2' };
  var COLOR_NAMES = { gbA: 'Abu sedang', gbB: 'Tinta', gbSorot: 'Grafit tua', gbAksen: 'Abu muda', grafit: 'Grafit' };
  var UNIT = 40; // px per TikZ unit in the tool

  // ------------------------------------------------------------------ preview of existing pictures
  var indexP = null;
  function figIndex() {
    if (!indexP) indexP = fetch('fig/index.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }, function () { return {}; });
    return indexP;
  }
  function sha16(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('').slice(0, 16);
    });
  }
  function pictures(tex) {
    var out = [], re = /\\begin\{tikzpicture\}/g, m;
    while ((m = re.exec(tex))) {
      var e = tex.indexOf('\\end{tikzpicture}', m.index);
      if (e < 0) break;
      out.push(tex.slice(m.index, e + '\\end{tikzpicture}'.length));
      re.lastIndex = e;
    }
    return out;
  }
  function modelOf(tex) {
    var m = /%\s*fig:(\{.*\})\s*$/m.exec(tex || '');
    if (!m) return null;
    try { return JSON.parse(m[1]); } catch (e) { return null; }
  }
  // the picture from the last site build, if this exact code was built
  function builtPreview(tex) {
    var pics = pictures(tex);
    if (!pics.length) return Promise.resolve(null);
    return figIndex().then(function (idx) {
      return Promise.all(pics.map(function (p) {
        return sha16(OSNTex.figureKeySource(p)).then(function (k) {
          if (!idx[k]) return null;
          return fetch('fig/' + idx[k] + '.svg').then(function (r) { return r.ok ? r.text() : null; });
        });
      }));
    }).then(function (svgs) {
      if (svgs.some(function (x) { return !x; })) return null;
      svgs = svgs.map(function (s) { return s.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, ''); });
      return svgs.join('');
    });
  }
  // preview for the page: the built picture, or else the live drawing of the code,
  // so an edited figure shows its change at once
  function preview(tex) {
    return builtPreview(tex).then(function (svg) {
      if (svg) return svg;
      var pics = pictures(tex);
      if (!pics.length || !E.TikzLive) return null;
      return E.TikzLive.loadPreamble().then(function () {
        return pics.map(function (p) {
          try { var el = E.TikzLive.render(E.TikzLive.parse(p), { px: 40 }); el.classList.add('tl-preview'); return el.outerHTML; } catch (e) { return ''; }
        }).join('') || null;
      });
    });
  }

  // ------------------------------------------------------------------ model -> TikZ
  function r3(x) { return Math.round(x * 1000) / 1000; }
  function byId(model, id) { for (var i = 0; i < model.items.length; i++) if (model.items[i].id === id) return model.items[i]; return null; }
  function dist(a, b) { return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)); }
  var POS = { n: 'above', s: 'below', e: 'right', w: 'left', ne: 'above right', nw: 'above left', se: 'below right', sw: 'below left' };

  // 'auto' label position: point away from the centre of all points
  function autoPos(model, p) {
    var pts = model.items.filter(function (it) { return it.t === 'pt'; });
    if (pts.length < 2) return 'ne';
    var cx = 0, cy = 0;
    pts.forEach(function (q) { cx += q.x; cy += q.y; });
    cx /= pts.length; cy /= pts.length;
    var dx = p.x - cx, dy = p.y - cy;
    if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return 'ne';
    var a = Math.atan2(dy, dx) * 180 / Math.PI;
    var dirs = ['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'];
    return dirs[((Math.round(a / 45) % 8) + 8) % 8];
  }
  function posOf(model, p) { return !p.pos || p.pos === 'auto' ? autoPos(model, p) : p.pos; }

  function toTikz(model) {
    var L = [];
    L.push('\\begin{center}');
    L.push('\\begin{tikzpicture}[scale=' + (model.scale || 1) + ', line cap=round, line join=round]');
    var pts = model.items.filter(function (it) { return it.t === 'pt'; });
    pts.forEach(function (p) { L.push('  \\coordinate (' + p.id + ') at (' + r3(p.x) + ',' + r3(p.y) + ');'); });
    model.items.forEach(function (it) {
      var col = it.color || 'gbA';
      if (it.t === 'poly' && it.pts.length > 2) {
        L.push('  \\filldraw[fill=gbIsi, draw=' + col + ', thick] ' + it.pts.map(function (id) { return '(' + id + ')'; }).join(' -- ') + ' -- cycle;');
      } else if (it.t === 'seg') {
        L.push('  \\draw[' + col + ', thick' + (it.dashed ? ', dashed' : '') + '] (' + it.a + ') -- (' + it.b + ');');
      } else if (it.t === 'circ') {
        var c = byId(model, it.c), q = byId(model, it.p);
        if (c && q) L.push('  \\draw[' + col + ', thick] (' + it.c + ') circle (' + r3(dist(c, q)) + ');');
      } else if (it.t === 'text') {
        L.push('  \\node[text=grafit] at (' + r3(it.x) + ',' + r3(it.y) + ') {' + it.text + '};');
      }
    });
    pts.forEach(function (p) {
      var lab = p.label ? ' node[' + (POS[posOf(model, p)] || 'above right') + '] {' + p.label + '}' : '';
      if (p.hidden) { if (lab) L.push('  \\path (' + p.id + ')' + lab + ';'); }
      else L.push('  \\fill[grafit] (' + p.id + ') circle (1.5pt)' + lab + ';');
    });
    var keep = { v: 1, scale: model.scale || 1, items: model.items };
    L.push('  % fig:' + JSON.stringify(keep));
    L.push('\\end{tikzpicture}');
    L.push('\\end{center}');
    return L.join('\n');
  }

  // ------------------------------------------------------------------ model -> SVG (tool canvas and preview)
  function sv(tag, attrs, parent) {
    var el = document.createElementNS(SVGNS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function bounds(model) {
    var xs = [], ys = [];
    model.items.forEach(function (it) {
      if (it.t === 'pt' || it.t === 'text') { xs.push(it.x); ys.push(it.y); }
      if (it.t === 'circ') { var c = byId(model, it.c), q = byId(model, it.p); if (c && q) { var r = dist(c, q); xs.push(c.x - r, c.x + r); ys.push(c.y - r, c.y + r); } }
    });
    if (!xs.length) return { x0: 0, y0: 0, x1: 4, y1: 3 };
    return { x0: Math.min.apply(null, xs) - 0.6, y0: Math.min.apply(null, ys) - 0.6, x1: Math.max.apply(null, xs) + 0.6, y1: Math.max.apply(null, ys) + 0.6 };
  }
  // view: { x0, y1, w, h } in TikZ units, or null to fit the drawing
  function drawSvg(model, view, opts) {
    opts = opts || {};
    var b = view || bounds(model);
    var w = (view ? view.w : b.x1 - b.x0), hh = (view ? view.h : b.y1 - b.y0);
    var x0 = b.x0, y1 = view ? view.y1 : b.y1;
    var svg = sv('svg', { xmlns: SVGNS, viewBox: '0 0 ' + w * UNIT + ' ' + hh * UNIT, width: w * UNIT, height: hh * UNIT, class: 'fig-svg' });
    var X = function (x) { return (x - x0) * UNIT; };
    var Y = function (y) { return (y1 - y) * UNIT; };
    if (opts.grid) {
      var g = sv('g', { class: 'fig-grid' }, svg);
      for (var gx = Math.ceil(x0); gx <= x0 + w; gx++) sv('line', { x1: X(gx), y1: 0, x2: X(gx), y2: hh * UNIT }, g);
      for (var gy = Math.ceil(y1 - hh); gy <= y1; gy++) sv('line', { x1: 0, y1: Y(gy), x2: w * UNIT, y2: Y(gy) }, g);
    }
    model.items.forEach(function (it) {
      var col = COLORS[it.color || 'gbA'];
      if (it.t === 'poly' && it.pts.length > 2) {
        var pp = it.pts.map(function (id) { var p = byId(model, id); return p ? X(p.x) + ',' + Y(p.y) : ''; }).join(' ');
        sv('polygon', { points: pp, fill: COLORS.gbIsi, stroke: col, 'stroke-width': 1.6, 'data-id': it.id }, svg);
      } else if (it.t === 'seg') {
        var a = byId(model, it.a), c = byId(model, it.b);
        if (a && c) sv('line', { x1: X(a.x), y1: Y(a.y), x2: X(c.x), y2: Y(c.y), stroke: col, 'stroke-width': 1.6, 'stroke-dasharray': it.dashed ? '5 4' : '', 'data-id': it.id }, svg);
      } else if (it.t === 'circ') {
        var cc = byId(model, it.c), q = byId(model, it.p);
        if (cc && q) sv('circle', { cx: X(cc.x), cy: Y(cc.y), r: dist(cc, q) * UNIT, fill: 'none', stroke: col, 'stroke-width': 1.6, 'data-id': it.id }, svg);
      } else if (it.t === 'text') {
        var t = sv('text', { x: X(it.x), y: Y(it.y), 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-family': 'Arial', 'font-size': 14, fill: COLORS.grafit, 'data-id': it.id }, svg);
        t.textContent = it.text.replace(/\$/g, '');
      }
    });
    var OFF = { n: [0, -12], s: [0, 16], e: [12, 4], w: [-12, 4], ne: [9, -8], nw: [-9, -8], se: [9, 15], sw: [-9, 15] };
    var ANCH = { n: 'middle', s: 'middle', e: 'start', w: 'end', ne: 'start', nw: 'end', se: 'start', sw: 'end' };
    model.items.filter(function (it) { return it.t === 'pt'; }).forEach(function (p) {
      if (!p.hidden || opts.grid) sv('circle', { cx: X(p.x), cy: Y(p.y), r: opts.grid ? 4.5 : 2.5, fill: p.hidden ? '#bbb' : COLORS.grafit, 'data-id': p.id, class: 'fig-pt' + (opts.selected === p.id ? ' sel' : '') }, svg);
      if (p.label) {
        var ps = posOf(model, p);
        var o = OFF[ps];
        var lt = sv('text', { x: X(p.x) + o[0], y: Y(p.y) + o[1], 'text-anchor': ANCH[ps], 'font-family': 'Arial', 'font-style': 'italic', 'font-size': 15, fill: COLORS.grafit }, svg);
        lt.textContent = p.label.replace(/\$/g, '').replace(/\\/g, '');
      }
    });
    return svg;
  }

  // ------------------------------------------------------------------ the drawing tool
  function nextName(model) {
    var used = {};
    model.items.forEach(function (it) { used[it.id] = 1; });
    var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (var k = 0; ; k++) {
      var n = A[k % 26] + (k >= 26 ? Math.floor(k / 26) : '');
      if (!used[n]) return n;
    }
  }
  function uid(model, prefix) { var k = 1; while (byId(model, prefix + k)) k++; return prefix + k; }

  function tool(model) {
    return new Promise(function (resolve) {
      model = JSON.parse(JSON.stringify(model || { v: 1, scale: 1, items: [] }));
      var view = { x0: -1, y1: 5, w: 12, h: 7 };
      var b = model.items.length ? bounds(model) : null;
      if (b) view = { x0: Math.floor(b.x0) - 1, y1: Math.ceil(b.y1) + 1, w: Math.max(12, Math.ceil(b.x1 - b.x0) + 2), h: Math.max(7, Math.ceil(b.y1 - b.y0) + 2) };
      var mode = 'pt', pending = [], selected = null, drag = null, history = [];
      var canvas = h('div.fig-canvas');
      var side = h('div.fig-side');
      var hint = h('p.fig-hint');
      var color = 'gbA';

      var MODES = [
        ['move', '✥ Pilih / geser', 'Klik titik untuk memberi nama, seret untuk memindahkan.'],
        ['pt', '• Titik', 'Klik di kanvas untuk menaruh titik (menempel ke kisi 0,5).'],
        ['seg', '╱ Ruas garis', 'Klik dua titik (atau dua tempat kosong).'],
        ['circ', '◯ Lingkaran', 'Klik titik pusat, lalu titik yang dilalui lingkaran.'],
        ['poly', '△ Poligon', 'Klik titik-titik sudutnya, lalu klik titik pertama lagi untuk menutup.'],
        ['text', 'T Teks', 'Klik tempat teks; boleh memakai $...$.'],
        ['del', '✕ Hapus', 'Klik benda yang ingin dihapus.'],
      ];
      var modeBtns = h('div.fig-modes', null, MODES.map(function (m) {
        return h('button.vm-tb', { 'data-mode': m[0], onclick: function (e) { e.preventDefault(); setMode(m[0]); } }, m[1]);
      }));
      var colorSel = h('select', { onchange: function () { color = colorSel.value; } }, Object.keys(COLOR_NAMES).map(function (k) { return h('option', { value: k }, COLOR_NAMES[k]); }));
      var scaleInp = h('input', { type: 'number', step: '0.1', min: '0.3', max: '3', value: model.scale || 1, style: 'width:5em', onchange: function () { model.scale = Number(scaleInp.value) || 1; } });

      function setMode(m) {
        mode = m; pending = [];
        Array.prototype.forEach.call(modeBtns.children, function (b) { b.classList.toggle('active', b.dataset.mode === m); });
        hint.textContent = MODES.filter(function (x) { return x[0] === m; })[0][2];
        draw();
      }
      function snapshot() { history.push(JSON.stringify(model.items)); if (history.length > 50) history.shift(); }

      function draw() {
        canvas.innerHTML = '';
        var svg = drawSvg(model, view, { grid: true, selected: selected });
        pending.forEach(function (id) { var p = byId(model, id); if (p) sv('circle', { cx: (p.x - view.x0) * UNIT, cy: (view.y1 - p.y) * UNIT, r: 8, fill: 'none', stroke: COLORS.gbSorot, 'stroke-width': 2 }, svg); });
        canvas.appendChild(svg);
        svg.addEventListener('mousedown', onDown);
        svg.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        drawSide();
      }
      function toUnits(ev) {
        var r = canvas.querySelector('svg').getBoundingClientRect();
        var x = view.x0 + (ev.clientX - r.left) / UNIT, y = view.y1 - (ev.clientY - r.top) / UNIT;
        return { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2, rx: x, ry: y };
      }
      function hitPoint(u) {
        var best = null, bd = 0.3;
        model.items.forEach(function (it) { if (it.t === 'pt') { var d = Math.sqrt((it.x - u.rx) * (it.x - u.rx) + (it.y - u.ry) * (it.y - u.ry)); if (d < bd) { bd = d; best = it; } } });
        return best;
      }
      function pointAt(u) {
        var p = hitPoint(u);
        if (p) return p;
        p = { t: 'pt', id: nextName(model), x: u.x, y: u.y, label: '', pos: 'auto' };
        p.label = '$' + p.id + '$';
        model.items.push(p);
        return p;
      }
      function onDown(ev) {
        var u = toUnits(ev);
        var target = ev.target.getAttribute && ev.target.getAttribute('data-id');
        if (mode === 'move') {
          var p = hitPoint(u);
          selected = p ? p.id : null;
          if (p) { snapshot(); drag = p; }
          draw(); return;
        }
        if (mode === 'del') {
          var id = target || (hitPoint(u) || {}).id;
          if (!id) return;
          snapshot();
          model.items = model.items.filter(function (it) {
            return it.id !== id && it.a !== id && it.b !== id && it.c !== id && it.p !== id && !(it.pts && it.pts.indexOf(id) >= 0);
          });
          draw(); return;
        }
        snapshot();
        if (mode === 'pt') { var np = pointAt(u); selected = np.id; draw(); return; }
        if (mode === 'text') {
          var t = prompt('Teks (boleh memakai $...$):', '');
          if (t) model.items.push({ t: 'text', id: uid(model, 't'), x: u.x, y: u.y, text: t });
          draw(); return;
        }
        var q = pointAt(u);
        if (mode === 'poly' && pending.length >= 3 && q.id === pending[0]) {
          model.items.unshift({ t: 'poly', id: uid(model, 'poly'), pts: pending.slice(), color: color });
          pending = []; draw(); return;
        }
        if (pending[pending.length - 1] !== q.id) pending.push(q.id);
        if (mode === 'seg' && pending.length === 2) { model.items.push({ t: 'seg', id: uid(model, 's'), a: pending[0], b: pending[1], color: color }); pending = []; }
        if (mode === 'circ' && pending.length === 2) { model.items.push({ t: 'circ', id: uid(model, 'c'), c: pending[0], p: pending[1], color: color }); pending = []; }
        draw();
      }
      function onMove(ev) {
        if (!drag) return;
        var u = toUnits(ev);
        drag.x = ev.shiftKey ? Math.round(u.rx * 100) / 100 : u.x;
        drag.y = ev.shiftKey ? Math.round(u.ry * 100) / 100 : u.y;
        var svg = drawSvg(model, view, { grid: true, selected: selected });
        canvas.replaceChild(svg, canvas.firstChild);
        svg.addEventListener('mousedown', onDown);
        svg.addEventListener('mousemove', onMove);
      }
      function onUp() { if (drag) { drag = null; draw(); } }

      function drawSide() {
        side.innerHTML = '';
        var p = selected && byId(model, selected);
        if (p) {
          var lab = h('input', { value: p.label || '', oninput: function () { p.label = lab.value; redrawOnly(); } });
          var pos = h('select', { onchange: function () { p.pos = pos.value; redrawOnly(); } }, [h('option', { value: 'auto', selected: !p.pos || p.pos === 'auto' }, 'otomatis')].concat(Object.keys(POS).map(function (k) { return h('option', { value: k, selected: p.pos === k }, POS[k]); })));
          var hid = h('input', { type: 'checkbox', checked: !!p.hidden, onchange: function () { p.hidden = hid.checked; redrawOnly(); } });
          var xi = h('input', { type: 'number', step: '0.5', value: p.x, style: 'width:5em', onchange: function () { p.x = Number(xi.value); redrawOnly(); } });
          var yi = h('input', { type: 'number', step: '0.5', value: p.y, style: 'width:5em', onchange: function () { p.y = Number(yi.value); redrawOnly(); } });
          E.append(side,
            h('h4', null, 'Titik ' + p.id),
            h('label.field', null, h('span.field-label', null, 'Nama (LaTeX)'), lab),
            h('label.field', null, h('span.field-label', null, 'Letak nama'), pos),
            h('label.field.inline', null, h('span.field-label', null, 'x'), xi, h('span.field-label', null, 'y'), yi),
            h('label.field.inline', null, hid, h('span', null, 'Sembunyikan titiknya (nama tetap tampil)')));
        } else {
          side.appendChild(h('p.muted', null, 'Pilih sebuah titik dengan "Pilih / geser" untuk mengubah nama dan letaknya.'));
        }
      }
      function redrawOnly() {
        var svg = drawSvg(model, view, { grid: true, selected: selected });
        canvas.replaceChild(svg, canvas.firstChild);
        svg.addEventListener('mousedown', onDown);
        svg.addEventListener('mousemove', onMove);
      }

      var codeTa = h('textarea.tex', { rows: 10, spellcheck: 'false', readonly: true });
      var codeBox = h('details.vm-code', null, h('summary', null, 'Lihat kode TikZ'), codeTa);
      codeBox.addEventListener('toggle', function () { codeTa.value = toTikz(model); });

      var body = h('div.fig-tool', null,
        modeBtns,
        h('div.fig-opts', null,
          h('label.field.inline', null, h('span.field-label', null, 'Warna garis'), colorSel),
          h('label.field.inline', null, h('span.field-label', null, 'Skala di buku'), scaleInp),
          h('button.vm-tb', { onclick: function (e) { e.preventDefault(); if (history.length) { model.items = JSON.parse(history.pop()); draw(); } } }, '↶ Urungkan'),
          h('button.vm-tb', { onclick: function (e) { e.preventDefault(); view.w += 2; view.h += 1; draw(); } }, '＋ Kanvas')),
        hint,
        h('div.fig-main', null, canvas, side),
        codeBox);
      var dlg = h('dialog.vm-dialog.fig-dialog');
      E.append(dlg, h('div.vm-dialog-inner', null, h('h3', null, 'Alat gambar'), body, h('div.actions.vm-dialog-actions', null,
        h('span.grow'),
        h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(null); } }, 'Batal'),
        h('button.btn', { onclick: function () { dlg.close(); resolve(model.items.length ? toTikz(model) : null); } }, 'Selesai'))));
      document.body.appendChild(dlg);
      dlg.addEventListener('close', function () { window.removeEventListener('mouseup', onUp); dlg.remove(); });
      dlg.addEventListener('cancel', function () { resolve(null); });
      dlg.showModal();
      setMode(model.items.length ? 'move' : 'pt');
    });
  }

  // ------------------------------------------------------------------ the figure editor
  // GeoGebra-style editing of TikZ (Editor.TikzLive): the picture and the code are
  // two views of the same text. Dragging a free point rewrites its numbers in the
  // code; typing in the code redraws the picture. Constructions (midpoint,
  // intersection, perpendicular foot, parallel) are written as TikZ calc or
  // tkz-euclide commands, so the points that depend on them follow when the free
  // points move, in the editor and in the book.
  var EMPTY = '\\begin{center}\n\\begin{tikzpicture}[scale=1]\n\\end{tikzpicture}\n\\end{center}';
  function liveEditor(tex) {
    var TL = E.TikzLive;
    var original = tex || '';
    return new Promise(function (resolve) {
      var src = tex || EMPTY, scene = null, view = null, px = 50, mode = 'move', pending = [], selected = null, raf = 0;
      var ta = h('textarea.tex.tl-code', { rows: 22, spellcheck: 'false' });
      ta.value = src;
      var canvas = h('div.tl-canvas');
      var status = h('p.tl-status.muted');
      var hint = h('p.fig-hint');
      var snapSel = h('select', null, [h('option', { value: '0.5' }, 'Kisi 0,5'), h('option', { value: '0.1', selected: true }, 'Kisi 0,1'), h('option', { value: '0' }, 'Bebas')]);
      var labelsCb = h('input', { type: 'checkbox', checked: true });
      var gridCb = h('input', { type: 'checkbox', checked: true, onchange: function () { draw(); } });
      var MODES = [
        ['move', '✥ Geser', 'Seret titik bebas (bulatan merah/biru) untuk memindahkannya; titik hasil konstruksi (hitam) ikut bergerak. Kotak kecil mengubah jari-jari. Kode di kanan ikut berubah, dan mengetik di kode langsung menggambar ulang.'],
        ['pt', '• Titik', 'Klik untuk menambah titik bebas bernama.'],
        ['seg', '╱ Ruas', 'Klik dua titik (atau dua tempat kosong).'],
        ['circ', '◯ Lingkaran', 'Klik pusat, lalu titik yang dilalui lingkaran.'],
        ['mid', '⊹ Titik tengah', 'Klik dua titik, atau satu ruas garis.'],
        ['int', '✕ Perpotongan', 'Klik dua benda (ruas garis atau lingkaran). Titik potongnya ikut bergerak bila bendanya digeser.'],
        ['perp', '⊥ Tegak lurus', 'Klik sebuah titik, lalu ruas garis: dibuat garis tegak lurus ke ruas itu beserta titik kakinya.'],
        ['par', '∥ Sejajar', 'Klik sebuah titik, lalu ruas garis: dibuat ruas sejajar melalui titik itu.'],
        ['text', 'T Teks', 'Klik tempat teks; boleh memakai $...$.'],
        ['del', '⌫ Hapus', 'Klik garis, lingkaran, titik, atau teks untuk menghapus perintahnya dari kode.'],
      ];
      var modeBtns = h('div.fig-modes', null, MODES.map(function (m) {
        return h('button.vm-tb', { 'data-mode': m[0], title: m[2], onclick: function (ev) { ev.preventDefault(); setMode(m[0]); } }, m[1]);
      }));
      function setMode(m) {
        mode = m; pending = [];
        Array.prototype.forEach.call(modeBtns.children, function (b) { b.classList.toggle('active', b.dataset.mode === m); });
        hint.textContent = MODES.filter(function (x) { return x[0] === m; })[0][2];
        draw();
      }
      function say(msg) { status.textContent = msg; status.classList.add('tl-warn'); }
      function reparse(fit) {
        status.classList.remove('tl-warn');
        try { scene = TL.parse(src); } catch (err) { say('Kode belum bisa dibaca: ' + err.message); return; }
        if (fit || !view) {
          var b = TL.bounds(scene);
          if (!scene.shapes.length && !scene.points.length) b = { x0: -1, y0: -1, x1: 7, y1: 5 };
          view = { x0: b.x0 - 0.6, y0: b.y0 - 0.6, x1: b.x1 + 0.6, y1: b.y1 + 0.6 };
          var cw = canvas.clientWidth - 24, ch = Math.max(260, canvas.clientHeight - 24);
          if (cw > 100) px = Math.max(24, Math.min(110, Math.min(cw / (view.x1 - view.x0 + 1.2), ch / (view.y1 - view.y0 + 1.2))));
        }
        var msg = [];
        if (scene.skipped.length) msg.push('Tidak tampil di gambar kiri: ' + scene.skipped.slice(0, 4).map(function (x) { return x.replace(/\s+/g, ' '); }).join('; ') + (scene.skipped.length > 4 ? '; …' : '') + '.');
        if (scene.partial) msg.push('Sebagian lintasan (plot, fungsi) tidak digambar.');
        msg.push('Gambar kiri adalah pratinjau langsung; gambar akhir dibuat LaTeX saat situs dibangun ulang.');
        status.textContent = msg.join(' ');
      }
      function draw() {
        if (!scene) return;
        // the picture always fills the canvas, so every visible spot can be clicked
        var dv = { x0: view.x0, y0: view.y0, x1: view.x1, y1: view.y1 }, cw = canvas.clientWidth - 2, ch = canvas.clientHeight - 2;
        var ex = (cw / px - 1.2) - (dv.x1 - dv.x0), ey = (ch / px - 1.2) - (dv.y1 - dv.y0);
        if (cw > 100 && ex > 0) { dv.x0 -= ex / 2; dv.x1 += ex / 2; }
        if (ch > 100 && ey > 0) { dv.y0 -= ey / 2; dv.y1 += ey / 2; }
        var svg = TL.render(scene, { view: dv, px: px, handles: true, points: true, grid: gridCb.checked, selected: selected });
        var m = svg._map;
        pending.forEach(function (p) {
          var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          c.setAttribute('cx', (p.x - m.x0) * m.px); c.setAttribute('cy', (m.y1 - p.y) * m.px); c.setAttribute('r', 11); c.setAttribute('class', 'tl-pending');
          svg.appendChild(c);
          if (p.obj) { var hl = TL.objectSvg(p.obj, m); hl.setAttribute('class', 'tl-pending-obj'); svg.appendChild(hl); }
        });
        canvas.innerHTML = '';
        canvas.appendChild(svg);
        svg.addEventListener('pointerdown', onDown);
      }
      function later() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw(); }); }
      function world(ev) {
        var svg = canvas.querySelector('svg'), r = svg.getBoundingClientRect(), m = svg._map, k = r.width / svg.viewBox.baseVal.width;
        var x = m.x0 + (ev.clientX - r.left) / k / m.px, y = m.y1 - (ev.clientY - r.top) / k / m.px;
        var sn = ev.shiftKey ? 0 : Number(snapSel.value);
        return sn ? { x: Math.round(x / sn) * sn, y: Math.round(y / sn) * sn, rx: x, ry: y } : { x: x, y: y, rx: x, ry: y };
      }
      function setSrc(t, fit) { src = t; ta.value = t; reparse(fit); draw(); }
      var tol = function () { return 12 / px; };
      function nearPoint(u) {
        var best = null, bd = tol();
        scene.points.forEach(function (p) { var d = Math.hypot(p.x - u.rx, p.y - u.ry); if (d < bd) { bd = d; best = { x: p.x, y: p.y, name: p.name }; } });
        if (best) return best;
        scene.handles.forEach(function (g) { if (g.labelOnly) return; var d = Math.hypot(g.x - u.rx, g.y - u.ry); if (d < bd) { bd = d; best = { x: g.x, y: g.y, name: g.name || null }; } });
        return best;
      }
      function nearObject(u) {
        var best = null, bd = tol();
        scene.objects.forEach(function (o) {
          var d;
          if (o.t === 'line') { var f = TL.footOn(o.a, o.b, { x: u.rx, y: u.ry }, true); d = Math.hypot(f.x - u.rx, f.y - u.ry); }
          else d = Math.abs(Math.hypot(u.rx - o.c.x, u.ry - o.c.y) - o.r);
          if (d < bd) { bd = d; best = o; }
        });
        return best;
      }
      function nextName(taken) {
        var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        for (var k = 0; ; k++) { var n = A[k % 26] + (k >= 26 ? Math.floor(k / 26) : ''); if (!scene.names[n] && !(taken && taken[n])) return n; }
      }
      // code is collected, then inserted once
      function Batch() { this.lines = []; this.taken = {}; }
      Batch.prototype.name = function () { var n = nextName(this.taken); this.taken[n] = 1; return n; };
      Batch.prototype.local = function (p) { var l = TL.worldToLocal(scene, p.x, p.y); return TL.fmt(l.x) + ',' + TL.fmt(l.y); };
      // a name for a clicked place: an existing named point, or a new free point
      Batch.prototype.ensure = function (p, dot) {
        if (p.name) return p.name;
        var n = this.name();
        this.lines.push('\\coordinate (' + n + ') at (' + this.local(p) + ');');
        if (dot) this.dot(n);
        p.name = n;
        return n;
      };
      Batch.prototype.dot = function (n) { this.lines.push('\\fill[grafit] (' + n + ') circle (1.5pt) node[above right] {$' + n + '$};'); };
      Batch.prototype.done = function () { if (this.lines.length) setSrc(TL.insert(src, scene, this.lines.join('\n')), false); pending = []; draw(); };
      function ends(o, b) {
        var A = { x: o.a.x, y: o.a.y, name: o.a.nm }, B = { x: o.b.x, y: o.b.y, name: o.b.nm };
        return [b.ensure(A, false), b.ensure(B, false)];
      }
      function onDown(ev) {
        var u = world(ev), t = ev.target;
        ev.preventDefault();
        if (mode === 'move') {
          var hi = t.getAttribute('data-handle'), ri = t.getAttribute('data-radius');
          if (hi == null && ri == null) {
            if (t.getAttribute('data-point')) say('Titik ' + t.getAttribute('data-point') + ' hasil konstruksi: geser titik-titik bebas yang membentuknya.');
            return;
          }
          var base = src, baseScene = scene;
          var drag = hi != null ? { h: baseScene.handles[+hi] } : { r: baseScene.radii[+ri] };
          selected = hi != null ? +hi : null;
          var mv = function (e2) {
            var w = world(e2);
            src = drag.h ? TL.move(base, baseScene, drag.h, w.x, w.y, { labels: labelsCb.checked })
              : TL.setRadius(base, drag.r, Math.max(0.05, Math.hypot(w.rx - drag.r.cx, w.ry - drag.r.cy)));
            ta.value = src;
            try { scene = TL.parse(src); } catch (err) { return; }
            later();
          };
          var up = function () { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); reparse(false); draw(); };
          document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
          return;
        }
        if (mode === 'del') {
          var el = t.closest && t.closest('[data-stmt],[data-point]');
          var si = el && el.getAttribute('data-stmt');
          if (si == null && el && el.getAttribute('data-point')) { var pd = scene.pointStmt[el.getAttribute('data-point')]; if (pd != null) si = pd; }
          if (si == null) { var ob = nearObject(u); if (ob) si = ob.stmt; }
          if (si == null || si === '' || +si < 0 || !scene.stmts[+si] || scene.stmts[+si].start < 0) return;
          setSrc(TL.removeStmt(src, scene, +si), false); return;
        }
        var b = new Batch();
        if (mode === 'text') {
          var txt = prompt('Teks (boleh memakai $...$):', '');
          if (txt) { b.lines.push('\\node at (' + b.local(u) + ') {' + txt + '};'); b.done(); }
          return;
        }
        if (mode === 'pt') { var n0 = b.ensure({ x: u.x, y: u.y }, true); selected = null; b.done(); return; }
        var p = nearPoint(u), o = p ? null : nearObject(u);
        if (mode === 'seg' || mode === 'circ' || (mode === 'mid' && !o) || ((mode === 'perp' || mode === 'par') && pending.length === 0)) {
          if (mode === 'mid' && !p && !o) { say('Klik dua titik atau sebuah ruas garis.'); return; }
          if ((mode === 'perp' || mode === 'par') && !p) { if (o && o.t === 'line') say('Klik titiknya dulu, baru ruas garisnya.'); }
          pending.push(p || { x: u.x, y: u.y });
          if (pending.length < 2) {
            if ((mode === 'perp' || mode === 'par')) hint.textContent = 'Sekarang klik ruas garisnya.';
            return draw();
          }
        } else if (mode === 'mid' && o && o.t === 'line') {
          var nn = ends(o, b), M = b.name();
          b.lines.push('\\coordinate (' + M + ') at ($(' + nn[0] + ')!0.5!(' + nn[1] + ')$);'); b.dot(M); return b.done();
        } else if (mode === 'int') {
          if (!o) { say('Klik tepat pada ruas garis atau lingkaran.'); return; }
          pending.push({ x: u.rx, y: u.ry, obj: o });
          if (pending.length < 2) return draw();
        } else if (mode === 'perp' || mode === 'par') {
          if (!o || o.t !== 'line') { say('Klik sebuah ruas garis.'); return; }
          pending.push({ x: u.rx, y: u.ry, obj: o });
        }
        // two clicks collected
        var q0 = pending[0], q1 = pending[1];
        if (mode === 'seg') { var s0 = b.ensure(q0, true), s1 = b.ensure(q1, true); b.lines.push('\\draw (' + s0 + ') -- (' + s1 + ');'); }
        else if (mode === 'circ') { var c0 = b.ensure(q0, true), c1 = b.ensure(q1, true); b.lines.push('\\tkzDrawCircle(' + c0 + ',' + c1 + ')'); }
        else if (mode === 'mid') { var m0 = b.ensure(q0, true), m1 = b.ensure(q1, true), Mm = b.name(); b.lines.push('\\coordinate (' + Mm + ') at ($(' + m0 + ')!0.5!(' + m1 + ')$);'); b.dot(Mm); }
        else if (mode === 'perp' || mode === 'par') {
          var P0 = b.ensure(q0, true), ln = ends(q1.obj, b);
          if (mode === 'perp') { var Hh = b.name(); b.lines.push('\\coordinate (' + Hh + ') at ($(' + ln[0] + ')!(' + P0 + ')!(' + ln[1] + ')$);'); b.lines.push('\\draw[dashed] (' + P0 + ') -- (' + Hh + ');'); b.dot(Hh); }
          else b.lines.push('\\draw ($(' + P0 + ')-0.5*(' + ln[1] + ')+0.5*(' + ln[0] + ')$) -- ($(' + P0 + ')+0.5*(' + ln[1] + ')-0.5*(' + ln[0] + ')$);');
          hint.textContent = MODES.filter(function (x) { return x[0] === mode; })[0][2];
        } else if (mode === 'int') {
          var o1 = q0.obj, o2 = q1.obj;
          if (o1 === o2) { pending = []; say('Pilih dua benda yang berbeda.'); return draw(); }
          if (o1.t === 'circle' && o2.t === 'line') { var tmp = o1; o1 = o2; o2 = tmp; }
          var circleName = function (c) {
            if (!c.tn) return null;
            return [b.ensure({ x: c.c.x, y: c.c.y, name: c.c.nm }, false), c.tn];
          };
          if (o1.t === 'line' && o2.t === 'line') {
            var l1 = ends(o1, b), l2 = ends(o2, b);
            var same = l1.filter(function (n) { return l2.indexOf(n) >= 0; })[0];
            if (same) { pending = []; say('Kedua ruas sudah bertemu di titik ' + same + '.'); return draw(); }
            var I = b.name();
            if (!TL.interLL(o1.a, o1.b, o2.a, o2.b)) { pending = []; say('Kedua garis sejajar, tidak berpotongan.'); return draw(); }
            b.lines.push('\\coordinate (' + I + ') at (intersection of ' + l1[0] + '--' + l1[1] + ' and ' + l2[0] + '--' + l2[1] + ');'); b.dot(I);
          } else {
            var cA = o1.t === 'circle' ? circleName(o1) : null, cB = circleName(o2);
            if ((o1.t === 'circle' && !cA) || !cB) { pending = []; say('Lingkaran ini ditulis dengan jari-jari angka. Untuk mencari titik potong, buat lingkaran dengan alat Lingkaran (pusat dan titik yang dilalui).'); return draw(); }
            var X1 = b.name(), X2 = b.name();
            if (o1.t === 'line') { var ll = ends(o1, b); b.lines.push('\\tkzInterLC(' + ll[0] + ',' + ll[1] + ')(' + cB[0] + ',' + cB[1] + ') \\tkzGetPoints{' + X1 + '}{' + X2 + '}'); }
            else b.lines.push('\\tkzInterCC(' + cA[0] + ',' + cA[1] + ')(' + cB[0] + ',' + cB[1] + ') \\tkzGetPoints{' + X1 + '}{' + X2 + '}');
            b.dot(X1); b.dot(X2);
          }
        }
        b.done();
      }
      ta.addEventListener('input', E.debounce(function () { src = ta.value; reparse(false); draw(); }, 150));

      var built = h('div.fig-preview', null, h('p.muted', null, 'Memuat…'));
      var builtBox = h('details.tl-built', null, h('summary', null, 'Gambar dari build terakhir (LaTeX)'), built);
      builtBox.addEventListener('toggle', function () {
        if (!builtBox.open) return;
        builtPreview(src).then(function (svg) { built.innerHTML = svg || '<p class="muted">Kode ini berbeda dari build terakhir, atau belum pernah dibangun. Gambar akhirnya tampil setelah disimpan dan situs dibangun ulang.</p>'; });
      });
      var finish = function () {
        var out = src;
        // a drawing-tool comment no longer matches once the code is edited here
        if (out !== original) out = out.replace(/^[ \t]*% fig:\{.*\}[ \t]*\n?/m, '');
        return out;
      };
      var dlg = h('dialog.vm-dialog.fig-dialog.tl-dialog');
      E.append(dlg, h('div.vm-dialog-inner', null, h('h3', null, 'Gambar: seret di kiri atau ubah kode di kanan'),
        modeBtns,
        h('div.fig-opts', null,
          h('label.field.inline', null, h('span.field-label', null, 'Menempel'), snapSel),
          h('label.field.inline', null, labelsCb, h('span', null, 'Nama titik ikut bergeser')),
          h('label.field.inline', null, gridCb, h('span', null, 'Kisi')),
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); px = Math.max(16, px / 1.25); draw(); } }, '－'),
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); px = Math.min(160, px * 1.25); draw(); } }, '＋'),
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); reparse(true); draw(); } }, '⤢ Pas'),
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); setSrc(tex || EMPTY, true); } }, '↺ Kembalikan')),
        hint,
        h('div.tl-main', null, canvas, ta),
        status,
        builtBox,
        h('div.actions.vm-dialog-actions', null,
          tex ? h('button.btn.btn-danger', { onclick: function () { dlg.close(); resolve({ remove: true }); } }, 'Hapus gambar') : null,
          h('span.grow'),
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(null); } }, 'Batal'),
          h('button.btn', { onclick: function () { var out = finish(); dlg.close(); resolve(out === original || (!tex && out === EMPTY) ? null : { tex: out }); } }, 'Selesai'))));
      document.body.appendChild(dlg);
      dlg.addEventListener('close', function () { dlg.remove(); });
      dlg.addEventListener('cancel', function () { resolve(null); });
      dlg.showModal();
      TL.loadPreamble().then(function () { reparse(true); setMode(tex ? 'move' : 'pt'); });
    });
  }

  function edit(tex) { return liveEditor(tex || ''); }

  E.Figures = { preview: preview, edit: edit, toTikz: toTikz, drawSvg: drawSvg };
})();

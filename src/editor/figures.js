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
  var COLORS = { gbA: '#53603F', gbB: '#23324A', gbSorot: '#6B2C2F', gbAksen: '#A77B3F', grafit: '#3B3B38', gbIsi: '#E9E2D2' };
  var COLOR_NAMES = { gbA: 'Zaitun', gbB: 'Navy', gbSorot: 'Oxblood', gbAksen: 'Oker', grafit: 'Grafit' };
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
  function preview(tex) {
    var model = modelOf(tex);
    if (model) return Promise.resolve(new XMLSerializer().serializeToString(drawSvg(model, null)));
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
      svgs = svgs.filter(Boolean).map(function (s) { return s.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, ''); });
      return svgs.length ? svgs.join('') : null;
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

  // existing TikZ without a drawing model: edit as code
  function codeEditor(tex) {
    return new Promise(function (resolve) {
      var ta = h('textarea.tex', { rows: 16, spellcheck: 'false' });
      ta.value = tex;
      var pv = h('div.fig-preview', null, h('p.muted', null, 'Memuat pratinjau…'));
      preview(tex).then(function (svg) { pv.innerHTML = svg || '<p class="muted">Belum ada pratinjau untuk kode ini. Gambar akan tampil di situs dan PDF setelah dibangun ulang.</p>'; });
      ta.addEventListener('input', E.debounce(function () {
        preview(ta.value).then(function (svg) { pv.innerHTML = svg || '<p class="muted">Kode berubah: pratinjau tampil setelah disimpan dan situs dibangun ulang (beberapa menit).</p>'; });
      }, 400));
      var dlg = h('dialog.vm-dialog');
      E.append(dlg, h('div.vm-dialog-inner', null, h('h3', null, 'Gambar (kode TikZ)'),
        h('p.muted', null, 'Gambar ini ditulis langsung dalam TikZ. Ubah kodenya di sini, atau ganti dengan gambar baru dari alat gambar.'),
        h('div.fig-code', null, ta, pv),
        h('div.actions.vm-dialog-actions', null,
          h('button.btn.btn-danger', { onclick: function () { dlg.close(); resolve({ remove: true }); } }, 'Hapus gambar'),
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); tool(null).then(function (t) { resolve(t ? { tex: t } : null); }); } }, 'Ganti dengan alat gambar'),
          h('span.grow'),
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(null); } }, 'Batal'),
          h('button.btn', { onclick: function () { dlg.close(); resolve({ tex: ta.value }); } }, 'Selesai'))));
      document.body.appendChild(dlg);
      dlg.addEventListener('close', function () { dlg.remove(); });
      dlg.showModal();
    });
  }

  function edit(tex) {
    if (!tex) return tool(null).then(function (t) { return t ? { tex: t } : null; });
    var model = modelOf(tex);
    if (model) return tool(model).then(function (t) { return t ? { tex: t } : null; });
    return codeEditor(tex);
  }

  E.Figures = { preview: preview, edit: edit, toTikz: toTikz, drawSvg: drawSvg };
})();

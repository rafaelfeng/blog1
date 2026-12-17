// Live, draggable view of hand-written TikZ (in the spirit of tikzgebra).
//
//   Editor.TikzLive.parse(tex)            -> scene (shapes, handles, statements)
//   Editor.TikzLive.render(scene, opts)   -> <svg>
//   Editor.TikzLive.move(tex, scene, handle, x, y) -> new tex
//
// The TikZ source stays the source of truth. A small interpreter reads the common
// commands (\draw, \fill, \filldraw, \path, \node, \coordinate, scopes with
// shifts, --, |-, -|, circle, arc, rectangle, grid, node, coordinate, cycle,
// relative ++ points, ($(A)!t!(B)$) and ($(A)+(x,y)$)) and remembers where every
// number literal sits in the text. Dragging a point rewrites only those numbers,
// so the rest of the hand-written code is kept as it was. Points written several
// times with the same numbers (as in GeoGebra exports) move together, and a
// named \coordinate moves everything that uses it. Commands it cannot read
// (\foreach, \pic, macros) are left alone and listed as "not shown".
(function () {
  'use strict';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var PALETTE = {
    gbA: '#6B6B6B', gbB: '#1E1E1E', gbSorot: '#3A3A3A', gbAksen: '#8C8C8C', grafit: '#3B3B3B', gbIsi: '#E2E2E2',
    aksen: '#3A3A3A', tinta: '#1E1E1E', cor1: '#5E5E5E', cor2: '#1E1E1E', peringatan: '#8C8C8C',
    black: '#000000', white: '#ffffff', red: '#cc2222', blue: '#2244cc', green: '#228833', gray: '#808080', grey: '#808080',
    darkgray: '#404040', lightgray: '#bfbfbf', orange: '#ff8000', yellow: '#e6c700', cyan: '#00aacc', magenta: '#cc00aa',
    violet: '#7f00ff', purple: '#800080', brown: '#8b5a2b', teal: '#008080', olive: '#808000', pink: '#ff99bb', lime: '#99dd00',
  };
  var UNITS = { cm: 1, mm: 0.1, pt: 1 / 28.4527, bp: 2.54 / 72, 'in': 2.54, ex: 0.15, em: 0.35 };

  // ------------------------------------------------------------------ small readers
  function skipWs(s, i) {
    for (;;) {
      while (i < s.length && /\s/.test(s[i])) i++;
      if (s[i] === '%' && s[i - 1] !== '\\') { while (i < s.length && s[i] !== '\n') i++; continue; }
      return i;
    }
  }
  // matching close for ( [ {, aware of nesting of all three
  function matchClose(s, i) {
    var open = s[i], close = { '(': ')', '[': ']', '{': '}' }[open], depth = 0;
    for (var j = i; j < s.length; j++) {
      var c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      if (open !== '{') {
        if (c === open && depth === 0) depth += 0;
      }
      if (open === '{') { if (depth === 0) return j; continue; }
      if (depth === 0 && c === close) {
        // nested parens inside parens, e.g. ($(A)!0.5!(B)$)
        if (open === '(') {
          var inner = s.slice(i + 1, j);
          var opens = (inner.match(/\(/g) || []).length, closes = (inner.match(/\)/g) || []).length;
          if (opens > closes) continue;
        }
        if (open === '[') {
          var inn = s.slice(i + 1, j);
          if ((inn.match(/\[/g) || []).length > (inn.match(/\]/g) || []).length) continue;
        }
        return j;
      }
    }
    return -1;
  }
  // "3.5cm" -> 3.5 (in cm); bare numbers are in the current unit (1)
  function dim(t) {
    var m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+))\s*(cm|mm|pt|bp|in|ex|em)?\s*$/.exec(t);
    if (!m) return null;
    return { v: parseFloat(m[1]), unit: m[2] || '', cm: parseFloat(m[1]) * (m[2] ? UNITS[m[2]] : 1) };
  }
  // simple arithmetic in coordinates, e.g. (2*1.5, 3/2), ({90+72*2}:1.4), (\\r*cos(30), 0)
  var MACROS = {};
  function num(t) {
    var d = dim(t);
    if (d) return d;
    var x = String(t).trim().replace(/^\{([\s\S]*)\}$/, '$1');
    var macro = false;
    x = x.replace(/\\([a-zA-Z]+)/g, function (_, n) { macro = true; return MACROS[n] != null ? '(' + MACROS[n] + ')' : '\\' + n; });
    var unit = 1;
    var mu = /^(.*?)(cm|mm|pt)\)?$/.exec(x.replace(/\s+/g, ''));
    if (mu && !/[a-z]$/.test(mu[1])) { x = x.replace(/(cm|mm|pt)(\)?)\s*$/, '$2').replace(/(\d)\s*(cm|mm|pt)/g, '$1'); unit = UNITS[mu[2]]; }
    if (/^[-+*/().\d\s]*(?:(?:sin|cos|tan|sqrt|pi|abs)[-+*/().\d\s]*)*$/.test(x) && /\d/.test(x)) {
      try {
        var v = Function('sin', 'cos', 'tan', 'sqrt', 'pi', 'abs', 'return (' + x + ')')(
          function (a) { return Math.sin(a * Math.PI / 180); }, function (a) { return Math.cos(a * Math.PI / 180); }, function (a) { return Math.tan(a * Math.PI / 180); },
          Math.sqrt, Math.PI, Math.abs);
        if (isFinite(v)) return { v: v, unit: '', cm: v * unit, expr: true };
      } catch (e) {}
    }
    return null;
  }
  function splitTop(s, sep) {
    var out = [], depth = 0, last = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') depth--;
      else if (c === sep && depth === 0) { out.push(s.slice(last, i)); last = i + 1; }
    }
    out.push(s.slice(last));
    return out;
  }
  function parseOpts(t) {
    var o = {};
    splitTop(t || '', ',').forEach(function (kv) {
      kv = kv.trim();
      if (!kv) return;
      var k = kv.indexOf('=');
      if (k < 0) o[kv] = true;
      else o[kv.slice(0, k).trim()] = kv.slice(k + 1).trim().replace(/^\{(.*)\}$/, '$1');
    });
    return o;
  }

  // ------------------------------------------------------------------ colors
  function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function rgbHex(c) { return '#' + c.map(function (x) { return ('0' + Math.round(Math.max(0, Math.min(255, x))).toString(16)).slice(-2); }).join(''); }
  function color(name, defs) {
    if (!name || name === true) return null;
    name = String(name).trim();
    if (name === 'none') return 'none';
    // a!p!b!q... : xcolor mixing
    var parts = name.split('!');
    var base = PALETTE[parts[0]] || (defs && defs[parts[0]]);
    if (!base) return null;
    var c = hexRgb(base);
    for (var i = 1; i < parts.length; i += 2) {
      var p = parseFloat(parts[i]) / 100;
      var other = parts[i + 1] ? (PALETTE[parts[i + 1]] || (defs && defs[parts[i + 1]]) || '#ffffff') : '#ffffff';
      var o = hexRgb(other);
      c = c.map(function (x, k) { return x * p + o[k] * (1 - p); });
    }
    return rgbHex(c);
  }

  // ------------------------------------------------------------------ style of a path or node
  function styleOf(opts, cmd, defs, inherit) {
    var st = { stroke: null, fill: null, width: 0.4, dash: '', opacity: 1, fillOpacity: 1, arrowEnd: false, arrowStart: false };
    if (inherit) for (var k0 in inherit) st[k0] = inherit[k0];
    if (cmd === 'draw' || cmd === 'filldraw') st.stroke = st.stroke || '#000000';
    if (cmd === 'fill' || cmd === 'filldraw') st.fill = st.fill || '#000000';
    Object.keys(opts).forEach(function (k) {
      var v = opts[k];
      if (v === true) {
        var c = color(k, defs);
        if (c) { if (cmd === 'fill') st.fill = c; else { st.stroke = c; if (cmd === 'filldraw' && !opts.fill) st.fill = c; } return; }
        if (k === 'dashed') st.dash = '4 3';
        else if (k === 'densely dashed') st.dash = '3 2';
        else if (k === 'loosely dashed') st.dash = '6 5';
        else if (k === 'dotted' || k === 'densely dotted') st.dash = '1 2.5';
        else if (k === 'thin') st.width = 0.4;
        else if (k === 'semithick') st.width = 0.6;
        else if (k === 'thick') st.width = 0.8;
        else if (k === 'very thick') st.width = 1.2;
        else if (k === 'ultra thick') st.width = 1.6;
        else if (k === 'very thin') st.width = 0.2;
        else if (k === 'draw') st.stroke = st.stroke || '#000000';
        else if (/^(->|-latex|-stealth|-Stealth|-Latex|->>|-triangle 45)$/.test(k)) st.arrowEnd = true;
        else if (/^(<-|latex-|stealth-)$/.test(k)) st.arrowStart = true;
        else if (/^(<->|latex-latex|stealth-stealth|<<->>)$/.test(k)) { st.arrowEnd = st.arrowStart = true; }
        return;
      }
      if (k === 'color') { var cc = color(v, defs); if (cc) { st.stroke = cc; st.textColor = cc; } }
      else if (k === 'draw') st.stroke = color(v, defs) || '#000000';
      else if (k === 'fill') st.fill = color(v, defs);
      else if (k === 'text') st.textColor = color(v, defs);
      else if (k === 'line width') { var d = dim(v); if (d) st.width = d.unit === 'pt' || !d.unit ? d.v : d.cm * 28.45; }
      else if (k === 'opacity') st.opacity = parseFloat(v);
      else if (k === 'fill opacity') st.fillOpacity = parseFloat(v);
    });
    return st;
  }

  // ------------------------------------------------------------------ transforms
  function T0() { return { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 }; }
  function apply(T, x, y) { return { x: T.a * x + T.c * y + T.tx, y: T.b * x + T.d * y + T.ty }; }
  function invert(T, x, y) {
    var det = T.a * T.d - T.b * T.c, X = x - T.tx, Y = y - T.ty;
    return { x: (T.d * X - T.c * Y) / det, y: (-T.b * X + T.a * Y) / det };
  }
  function withOpts(T, o) {
    var R = { a: T.a, b: T.b, c: T.c, d: T.d, tx: T.tx, ty: T.ty };
    var shift = function (dx, dy) { var p = apply(R, dx, dy), q = apply(R, 0, 0); R.tx += p.x - q.x; R.ty += p.y - q.y; };
    if (o.shift) { var m = /^\(?\s*([^,]+),([^)]+)\)?$/.exec(o.shift.replace(/^\{|\}$/g, '')); if (m) { var sx = num(m[1]), sy = num(m[2]); if (sx && sy) shift(sx.cm, sy.cm); } }
    if (o.xshift) { var xs = num(o.xshift); if (xs) shift(xs.cm, 0); }
    if (o.yshift) { var ys = num(o.yshift); if (ys) shift(0, ys.cm); }
    if (o.scale) { var s = parseFloat(o.scale); if (s) { R.a *= s; R.b *= s; R.c *= s; R.d *= s; } }
    if (o.xscale) { var s1 = parseFloat(o.xscale); if (s1) { R.a *= s1; R.b *= s1; } }
    if (o.yscale) { var s2 = parseFloat(o.yscale); if (s2) { R.c *= s2; R.d *= s2; } }
    if (o.x) { var ux = dim(o.x); if (ux && ux.unit) { R.a *= ux.cm; R.b *= ux.cm; } }
    if (o.y) { var uy = dim(o.y); if (uy && uy.unit) { R.c *= uy.cm; R.d *= uy.cm; } }
    if (o.rotate) { var an = parseFloat(o.rotate) * Math.PI / 180, ca = Math.cos(an), sa = Math.sin(an); var a = R.a, b = R.b, c = R.c, d = R.d; R.a = a * ca + c * sa; R.b = b * ca + d * sa; R.c = -a * sa + c * ca; R.d = -b * sa + d * ca; }
    return R;
  }
  // a length in the picture's units -> world length (uses the x scale)
  function lenScale(T) { return Math.sqrt(Math.abs(T.a * T.d - T.b * T.c)); }

  // ------------------------------------------------------------------ geometry
  function foot(A, B, P) {
    var dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy || 1, t = ((P.x - A.x) * dx + (P.y - A.y) * dy) / l2;
    return { x: A.x + t * dx, y: A.y + t * dy };
  }
  function footOn(A, B, P, clamp) {
    var dx = B.x - A.x, dy = B.y - A.y, l2 = dx * dx + dy * dy || 1, t = ((P.x - A.x) * dx + (P.y - A.y) * dy) / l2;
    if (clamp) t = Math.max(0, Math.min(1, t));
    return { x: A.x + t * dx, y: A.y + t * dy };
  }
  function interLL(A, B, C, D) {
    var d = (A.x - B.x) * (C.y - D.y) - (A.y - B.y) * (C.x - D.x);
    if (Math.abs(d) < 1e-12) return null;
    var a = A.x * B.y - A.y * B.x, b = C.x * D.y - C.y * D.x;
    return { x: (a * (C.x - D.x) - (A.x - B.x) * b) / d, y: (a * (C.y - D.y) - (A.y - B.y) * b) / d };
  }
  function interLC(A, B, O, r) {
    var dx = B.x - A.x, dy = B.y - A.y, fx = A.x - O.x, fy = A.y - O.y;
    var a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r, disc = b * b - 4 * a * c;
    if (disc < 0 || !a) return [];
    var sq = Math.sqrt(disc), t1 = (-b - sq) / (2 * a), t2 = (-b + sq) / (2 * a);
    return [{ x: A.x + t1 * dx, y: A.y + t1 * dy }, { x: A.x + t2 * dx, y: A.y + t2 * dy }]; // same order as tkz-euclide
  }
  function interCC(O1, r1, O2, r2) {
    var dx = O2.x - O1.x, dy = O2.y - O1.y, d = Math.hypot(dx, dy);
    if (!d || d > r1 + r2 || d < Math.abs(r1 - r2)) return [];
    var a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    var mx = O1.x + a * dx / d, my = O1.y + a * dy / d;
    return [{ x: mx - hh * dy / d, y: my + hh * dx / d }, { x: mx + hh * dy / d, y: my - hh * dx / d }]; // same order as tkz-euclide
  }

  // ------------------------------------------------------------------ \foreach
  // \foreach \x in {1,2,...,5} {body}   or   \foreach \a/\b in {0/A,1/B} \draw ...;
  function expandList(items) {
    var out = [];
    for (var k = 0; k < items.length; k++) {
      var it = items[k].trim();
      if (it === '...' && out.length && k + 1 < items.length) {
        var a = parseFloat(out[out.length - 1]), prev = out.length > 1 ? parseFloat(out[out.length - 2]) : a - 1, stop = parseFloat(items[k + 1]);
        var step = out.length > 1 ? a - prev : (stop >= a ? 1 : -1);
        if (isNaN(a) || isNaN(stop) || !step) continue;
        for (var v = a + step, n = 0; (step > 0 ? v < stop - 1e-9 : v > stop + 1e-9) && n < 500; v += step, n++) out.push(String(Math.round(v * 1e6) / 1e6));
        continue;
      }
      out.push(it);
    }
    return out;
  }
  function foreachAt(tex, i, end) {
    var m = /^\\foreach\s*((?:\\[a-zA-Z]+\s*\/?\s*)+)\s*(?:\[[^\]]*\]\s*)?in\s*/.exec(tex.slice(i, end));
    if (!m) return null;
    var vars = m[1].split('/').map(function (v) { return v.trim().replace(/^\\/, ''); });
    var k = i + m[0].length, list;
    if (tex[k] === '{') { var c = matchClose(tex, k); list = tex.slice(k + 1, c); k = c + 1; }
    else if (tex[k] === '\\') { var mm = /^\\([a-zA-Z]+)/.exec(tex.slice(k)); list = MACROS[mm[1]] || ''; k += mm[0].length; }
    else return null;
    k = skipWs(tex, k);
    var body, stop;
    if (tex[k] === '{') { var c2 = matchClose(tex, k); body = tex.slice(k + 1, c2); stop = c2 + 1; }
    else {
      var depth = 0, q = k;
      for (; q < end; q++) { var ch = tex[q]; if (ch === '{' || ch === '(' || ch === '[') depth++; else if (ch === '}' || ch === ')' || ch === ']') depth--; else if (ch === ';' && depth <= 0) break; }
      body = tex.slice(k, q + 1); stop = q + 1;
    }
    var items = expandList(splitTop(list, ',')).map(function (it) { return splitTop(it.trim(), '/').map(function (x) { return x.trim(); }); });
    return { vars: vars, items: items.slice(0, 400), body: body, end: stop };
  }

  // ------------------------------------------------------------------ the interpreter
  function parse(tex) {
    var scene = { shapes: [], literals: [], radii: [], stmts: [], skipped: [], names: {}, pic: null };
    var b = tex.indexOf('\\begin{tikzpicture}');
    var e = tex.lastIndexOf('\\end{tikzpicture}');
    if (b < 0 || e < 0) return scene;
    var i = b + '\\begin{tikzpicture}'.length;
    var T = T0();
    i = skipWs(tex, i);
    if (tex[i] === '[') { var ce = matchClose(tex, i); T = withOpts(T, parseOpts(tex.slice(i + 1, ce))); i = ce + 1; }
    scene.pic = { start: b, bodyStart: i, end: e };
    var stack = [], defs = {}, names = scene.names, styleStack = [null], noLit = false;
    MACROS = {};

    var tkzLast = [];
    scene.pointStmt = {};
    function setName(n, p, idx) { names[n] = p; if (idx != null) scene.pointStmt[n] = idx; }
    function nm2(t) { return String(t).trim(); }
    function P(n) { var q = names[nm2(n)]; return q ? { x: q.x, y: q.y, nm: nm2(n) } : null; }
    function pairList(v) { return v.split(',').map(nm2); }
    function tkz(cmd, opt, args, Tc, idx, synthetic) {
      var o = parseOpts(opt), st = styleOf(o, 'draw', defs, styleStack[styleStack.length - 1]);
      var a = args.map(function (x) { return x.v; });
      var seg = function (A, B) { if (A && B) scene.shapes.push({ t: 'path', sub: { pts: [A, B], closed: false }, style: st, stmt: idx }); };
      if (cmd === 'tkzDefPoint' && args[0] && args[1]) {
        var xy = splitTop(a[0], ','), x = num(xy[0]), y = num(xy[1] || '');
        if (x && y) {
          var p = apply(Tc, x.cm, y.cm); setName(nm2(a[1]), p, idx);
          if (!synthetic && !x.expr && !y.expr) addLiteral({ start: args[0].start, end: args[0].end, ux: x.unit, uy: y.unit, T: Tc, owner: idx, name: nm2(a[1]) }, p, 'coord', idx);
        }
      } else if (cmd === 'tkzDefPoints' && a[0]) {
        a[0].split(',').forEach(function (e) { var f = e.split('/'); if (f.length === 3) { var x = num(f[0]), y = num(f[1]); if (x && y) setName(nm2(f[2]), apply(Tc, x.cm, y.cm), idx); } });
      } else if (cmd === 'tkzDefMidPoint' && a[0]) {
        var m = pairList(a[0]).map(P); tkzLast = m[0] && m[1] ? [{ x: (m[0].x + m[1].x) / 2, y: (m[0].y + m[1].y) / 2 }] : [];
      } else if (cmd === 'tkzInterLL' && a[1]) {
        var l1 = pairList(a[0]).map(P), l2 = pairList(a[1]).map(P);
        tkzLast = l1.concat(l2).every(Boolean) ? [interLL(l1[0], l1[1], l2[0], l2[1])].filter(Boolean) : [];
      } else if (cmd === 'tkzInterLC' && a[1]) {
        var ln = pairList(a[0]).map(P), cc = pairList(a[1]);
        var O = P(cc[0]), rr = o.R ? (num(cc[1]) || {}).cm * lenScale(Tc) : (P(cc[1]) ? Math.hypot(P(cc[1]).x - O.x, P(cc[1]).y - O.y) : NaN);
        tkzLast = ln[0] && ln[1] && O && rr ? interLC(ln[0], ln[1], O, rr) : [];
      } else if (cmd === 'tkzInterCC' && a[1]) {
        var c1 = pairList(a[0]), c2 = pairList(a[1]), O1 = P(c1[0]), O2 = P(c2[0]), T1 = P(c1[1]), T2 = P(c2[1]);
        tkzLast = O1 && O2 && T1 && T2 ? interCC(O1, Math.hypot(T1.x - O1.x, T1.y - O1.y), O2, Math.hypot(T2.x - O2.x, T2.y - O2.y)) : [];
      } else if (cmd === 'tkzDefPointBy' && a[0]) {
        var pr = /projection\s*=\s*onto\s+([^-\s]+)\s*--\s*([^\s,\]]+)/.exec(opt), X = P(a[0]);
        tkzLast = pr && X && P(pr[1]) && P(pr[2]) ? [foot(P(pr[1]), P(pr[2]), X)] : [];
      } else if (cmd === 'tkzGetPoint' && a[0]) {
        if (tkzLast[0]) setName(nm2(a[0]), tkzLast[0], idx);
      } else if (cmd === 'tkzGetPoints' && a[1]) {
        if (tkzLast[0]) setName(nm2(a[0]), tkzLast[0], idx);
        if (tkzLast[1]) setName(nm2(a[1]), tkzLast[1], idx);
      } else if (cmd === 'tkzGetFirstPoint' && a[0]) { if (tkzLast[0]) setName(nm2(a[0]), tkzLast[0], idx); }
      else if (cmd === 'tkzGetSecondPoint' && a[0]) { if (tkzLast[1]) setName(nm2(a[0]), tkzLast[1], idx); }
      else if ((cmd === 'tkzDrawSegment' || cmd === 'tkzDrawLine') && a[0]) {
        var sg = pairList(a[0]).map(P); seg(sg[0], sg[1]);
      } else if (cmd === 'tkzDrawSegments' && a[0]) {
        a[0].trim().split(/\s+/).forEach(function (pq) { var sg2 = pairList(pq).map(P); seg(sg2[0], sg2[1]); });
      } else if (cmd === 'tkzDrawPolygon' && a[0]) {
        var pts = pairList(a[0]).map(P);
        if (pts.every(Boolean)) scene.shapes.push({ t: 'path', sub: { pts: pts, closed: true }, style: st, stmt: idx });
      } else if (cmd === 'tkzDrawCircle' && a[0]) {
        var cc2 = pairList(a[0]), Oc = P(cc2[0]), Tt = P(cc2[1]);
        if (Oc && Tt) scene.shapes.push({ t: 'path', sub: { circle: { x: Oc.x, y: Oc.y, r: Math.hypot(Tt.x - Oc.x, Tt.y - Oc.y), cn: Oc.nm, tn: Tt.nm } }, style: st, stmt: idx });
      } else if ((cmd === 'tkzDrawPoint' || cmd === 'tkzDrawPoints') && a[0]) {
        pairList(a[0]).map(P).forEach(function (q) { if (q) scene.shapes.push({ t: 'path', sub: { circle: { x: q.x, y: q.y, r: 0.05, dot: true } }, style: { stroke: null, fill: st.stroke || '#3B3B3B', width: 0, dash: '', opacity: 1, fillOpacity: 1 }, stmt: idx }); });
      } else if ((cmd === 'tkzLabelPoint' || cmd === 'tkzLabelPoints') && a[0]) {
        var lo = {}; Object.keys(o).forEach(function (k2) { if (ANCHOR[k2]) lo[k2] = true; });
        if (!Object.keys(lo).length) lo['below right'] = true;
        if (cmd === 'tkzLabelPoint') { var q1 = P(pairList(a[0])[0]); if (q1) scene.shapes.push({ t: 'text', x: q1.x, y: q1.y, text: a[1] || '', opts: lo, style: st, stmt: idx }); }
        else pairList(a[0]).forEach(function (n) { var q2 = P(n); if (q2) scene.shapes.push({ t: 'text', x: q2.x, y: q2.y, text: '$' + n + '$', opts: lo, style: st, stmt: idx }); });
      } else {
        scene.skipped.push('\\' + cmd);
      }
    }

    // "A", "A.north", "1,2", "30:2" -> world point
    function pointText(t, Tc) {
      t = String(t).trim().replace(/^\((.*)\)$/, '$1').trim();
      var nm = t.split('.')[0].trim();
      if (names[nm]) return { x: names[nm].x, y: names[nm].y };
      var m2 = /^([^,:]+):([^,:]+)$/.exec(t);
      if (m2) { var an = num(m2[1]), r = num(m2[2]); if (an && r) return apply(Tc, r.cm * Math.cos(an.v * Math.PI / 180), r.cm * Math.sin(an.v * Math.PI / 180)); return null; }
      var parts = splitTop(t, ',');
      if (parts.length === 2) { var x = num(parts[0]), y = num(parts[1]); if (x && y) return apply(Tc, x.cm, y.cm); }
      return null;
    }
    // TikZ calc: sums of (scaled) coordinates with partway (A)!t!(B), rotated
    // (A)!t!30:(B), distance (A)!2cm!(B) and projection (A)!(P)!(B) modifiers
    function calc(expr, Tc) {
      var s2 = expr.replace(/\s+/g, ' ').trim(), k = 0;
      var ws = function () { while (s2[k] === ' ') k++; };
      function coord() {
        ws();
        if (s2[k] !== '(') throw 0;
        var c = matchClose(s2, k); var inner = s2.slice(k + 1, c); k = c + 1;
        var P = /^\$/.test(inner.trim()) ? calc(inner.trim().replace(/^\$|\$$/g, ''), Tc) : pointText(inner, Tc);
        if (!P) throw 0;
        for (;;) {
          ws();
          if (s2[k] !== '!') return P;
          k++; ws();
          if (s2[k] === '(') {
            var c1 = matchClose(s2, k); var Q = pointText(s2.slice(k + 1, c1), Tc); k = c1 + 1; ws();
            if (s2[k] !== '!') throw 0; k++; ws();
            var c2 = matchClose(s2, k); var B = pointText(s2.slice(k + 1, c2), Tc); k = c2 + 1;
            if (!Q || !B) throw 0;
            P = foot(P, B, Q);
            continue;
          }
          var e2 = s2.indexOf('!', k); if (e2 < 0) throw 0;
          var tv = s2.slice(k, e2).trim(); k = e2 + 1; ws();
          var ang = 0, ma = /^([-\d.]+)\s*:/.exec(s2.slice(k));
          if (ma) { ang = parseFloat(ma[1]); k += ma[0].length; ws(); }
          var c3 = matchClose(s2, k); var B2 = pointText(s2.slice(k + 1, c3), Tc); k = c3 + 1;
          if (!B2) throw 0;
          var dx = B2.x - P.x, dy = B2.y - P.y, len = Math.hypot(dx, dy) || 1;
          var dv = dim(tv), t = dv && dv.unit ? dv.cm * lenScale(Tc) / len : (num(tv) || { v: NaN }).v;
          if (isNaN(t)) throw 0;
          var ca = Math.cos(ang * Math.PI / 180), sa = Math.sin(ang * Math.PI / 180);
          P = { x: P.x + t * (dx * ca - dy * sa), y: P.y + t * (dx * sa + dy * ca) };
        }
      }
      function term() {
        ws();
        var f = 1, mf = /^([-\d.]+)\s*\*/.exec(s2.slice(k));
        if (mf) { f = parseFloat(mf[1]); k += mf[0].length; }
        var P = coord();
        return { x: P.x * f, y: P.y * f };
      }
      try {
        ws();
        var sign = 1;
        if (s2[k] === '-') { sign = -1; k++; } else if (s2[k] === '+') k++;
        var T1 = term(), R = { x: sign * T1.x, y: sign * T1.y };
        for (;;) {
          ws();
          if (k >= s2.length) return R;
          var op = s2[k]; if (op !== '+' && op !== '-') return null; k++;
          var T2 = term(); R = { x: R.x + (op === '+' ? T2.x : -T2.x), y: R.y + (op === '+' ? T2.y : -T2.y) };
        }
      } catch (err) { return null; }
    }

    function readCoord(s, k, cur, Tc, owner) {
      // s[k] is '('; returns { p, end, literal? }
      var close = matchClose(s, k);
      if (close < 0) return null;
      var body = s.slice(k + 1, close).trim();
      var abs = k + 1 + s.slice(k + 1, close).indexOf(body);
      var res = { end: close + 1, p: null };
      var m;
      if (/^\$[\s\S]*\$$/.test(body)) {
        res.p = calc(body.slice(1, -1), Tc);
        res.dep = true;
        return res;
      }
      var mi = /^intersection\s+of\s+(.+?)\s*--\s*(.+?)\s+and\s+(.+?)\s*--\s*(.+)$/.exec(body);
      if (mi) {
        var q = [mi[1], mi[2], mi[3], mi[4]].map(function (x) { return pointText(x, Tc); });
        if (q.every(Boolean)) res.p = interLL(q[0], q[1], q[2], q[3]);
        res.dep = true;
        return res;
      }
      if ((m = /^([^,:]+):([^,:]+)$/.exec(body))) {
        var an = num(m[1]), r = num(m[2]);
        if (an && r) { var rad = an.v * Math.PI / 180; res.p = apply(Tc, r.cm * Math.cos(rad), r.cm * Math.sin(rad)); res.polar = true; }
        return res;
      }
      var parts = splitTop(body, ',');
      if (parts.length === 2) {
        var x = num(parts[0]), y = num(parts[1]);
        if (x && y) {
          res.p = apply(Tc, x.cm, y.cm);
          res.local = { x: x.cm, y: y.cm };
          if (!x.expr && !y.expr) res.literal = { start: abs, end: abs + body.length, ux: x.unit, uy: y.unit, T: Tc, owner: owner };
        }
        return res;
      }
      var nm = body.split('.')[0].trim();
      if (names[nm]) { res.p = { x: names[nm].x, y: names[nm].y }; res.name = nm; }
      return res;
    }

    function addLiteral(lit, p, kind, stmt) {
      if (noLit) return;
      lit.x = p.x; lit.y = p.y; lit.kind = kind; lit.stmt = stmt;
      scene.literals.push(lit);
    }

    function runPath(s, off, cmd, opts, Tc, stmtIdx) {
      // s: statement text after the command; off: its position in tex
      var st = styleOf(opts, cmd, defs, styleStack[styleStack.length - 1]);
      var sub = [], subs = [], cur = null, k = 0, pending = null, lastMove = null, rectFrom = null, gridFrom = null;
      var flush = function () { if (sub.length > 1) subs.push({ pts: sub, closed: false }); sub = []; };
      var nodeAt = function (p, o2, text) { scene.shapes.push({ t: 'text', x: p.x, y: p.y, text: text, opts: o2, style: styleOf(o2, 'node', defs, st), stmt: stmtIdx }); };
      while (k < s.length) {
        k = skipWs(s, k);
        if (k >= s.length) break;
        var c = s[k];
        if (c === '[') { var ce2 = matchClose(s, k); if (ce2 < 0) break; var o3 = parseOpts(s.slice(k + 1, ce2)); st = styleOf(o3, cmd, defs, st); if (o3.shift || o3.xshift || o3.yshift) Tc = withOpts(Tc, o3); k = ce2 + 1; continue; }
        if (s.slice(k, k + 2) === '--' || s.slice(k, k + 2) === '-|' || s.slice(k, k + 2) === '|-') { pending = s.slice(k, k + 2); k += 2; continue; }
        if (/^to\b/.test(s.slice(k))) { pending = '--'; k += 2; continue; }
        if (s.slice(k, k + 2) === '..') { var nx = s.indexOf('..', k + 2); if (nx < 0) break; k = nx + 2; pending = '--'; continue; }
        var rel = 0;
        if (s.slice(k, k + 2) === '++') { rel = 2; k += 2; k = skipWs(s, k); }
        else if (c === '+' && s[k + 1] === '(') { rel = 1; k += 1; }
        if (s[k] === '(') {
          var rc = readCoord(s, k, cur, rel ? withOpts(T0(), {}) : Tc, stmtIdx);
          if (!rc) break;
          var p = rc.p;
          if (p && rel && cur) {
            var o = apply(Tc, 0, 0), q = rc.local ? apply(Tc, rc.local.x, rc.local.y) : null;
            p = q ? { x: cur.x + q.x - o.x, y: cur.y + q.y - o.y } : null;
          }
          if (rc.literal && p && !rel) addLiteral(rc.literal, p, 'path', stmtIdx), rc.literal.start += off, rc.literal.end += off;
          k = rc.end;
          if (!p) { scene.partial = true; pending = null; continue; }
          if (rc.name && !rel) p = { x: p.x, y: p.y, nm: rc.name };
          if (rectFrom) { subs.push({ pts: [rectFrom, { x: p.x, y: rectFrom.y }, p, { x: rectFrom.x, y: p.y }], closed: true }); rectFrom = null; sub = []; }
          else if (gridFrom) { subs.push({ grid: [gridFrom, p], step: parseFloat(opts.step) || 1 }); gridFrom = null; sub = []; }
          else if (pending && cur) {
            if (pending === '-|') sub.push({ x: p.x, y: cur.y });
            else if (pending === '|-') sub.push({ x: cur.x, y: p.y });
            sub.push(p);
          } else { flush(); sub = [p]; lastMove = p; }
          if (rel !== 1) cur = p;
          pending = null;
          continue;
        }
        var w = /^[a-zA-Z]+/.exec(s.slice(k));
        if (!w) { k++; continue; }
        var word = w[0];
        k += word.length;
        if (word === 'cycle') { if (sub.length > 1) { subs.push({ pts: sub, closed: true }); sub = []; } cur = lastMove; continue; }
        if (word === 'rectangle') { rectFrom = cur; continue; }
        if (word === 'grid') { gridFrom = cur; continue; }
        if (word === 'circle' || word === 'ellipse') {
          k = skipWs(s, k);
          var r = null, rspan = null;
          if (s[k] === '[') { var ce3 = matchClose(s, k); var ro = parseOpts(s.slice(k + 1, ce3)); var rd = ro.radius ? num(ro.radius) : null; if (rd) r = rd; k = ce3 + 1; }
          else if (s[k] === '(') {
            var ce4 = matchClose(s, k), body = s.slice(k + 1, ce4);
            var rr = body.split(' and ')[0], rd2 = num(rr);
            if (rd2) { r = rd2; if (!rd2.expr) { var lead = body.indexOf(rr.trim()); rspan = { start: off + k + 1 + lead, end: off + k + 1 + lead + rr.trim().length, unit: rd2.unit }; } }
            k = ce4 + 1;
          }
          if (r && cur) {
            var R = r.cm * lenScale(Tc);
            subs.push({ circle: { x: cur.x, y: cur.y, r: R, cn: cur.nm } });
            if (rspan && R > 0.08) scene.radii.push({ start: rspan.start, end: rspan.end, unit: rspan.unit, cx: cur.x, cy: cur.y, r: R, scale: lenScale(Tc), stmt: stmtIdx });
          }
          continue;
        }
        if (word === 'arc') {
          k = skipWs(s, k);
          var a0, a1, ra;
          if (s[k] === '(') { var ce5 = matchClose(s, k); var ab = s.slice(k + 1, ce5).split(':'); if (ab.length === 3) { a0 = parseFloat(ab[0]); a1 = parseFloat(ab[1]); ra = num(ab[2]); } k = ce5 + 1; }
          else if (s[k] === '[') { var ce6 = matchClose(s, k); var ao = parseOpts(s.slice(k + 1, ce6)); a0 = parseFloat(ao['start angle']); a1 = parseFloat(ao['end angle']); if (isNaN(a1) && ao['delta angle']) a1 = a0 + parseFloat(ao['delta angle']); ra = num(ao.radius || ''); k = ce6 + 1; }
          if (cur && ra && !isNaN(a0) && !isNaN(a1)) {
            var RR = ra.cm * lenScale(Tc), cx = cur.x - RR * Math.cos(a0 * Math.PI / 180), cy = cur.y - RR * Math.sin(a0 * Math.PI / 180);
            var n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 6));
            if (!sub.length) sub.push(cur);
            for (var j = 1; j <= n; j++) { var t = (a0 + (a1 - a0) * j / n) * Math.PI / 180; sub.push({ x: cx + RR * Math.cos(t), y: cy + RR * Math.sin(t) }); }
            cur = sub[sub.length - 1];
          }
          continue;
        }
        if (word === 'node' || word === 'coordinate') {
          var o4 = {}, name = null, text = null, at = null;
          for (var guard = 0; guard < 6; guard++) {
            k = skipWs(s, k);
            if (s[k] === '[') { var ce7 = matchClose(s, k); var oo = parseOpts(s.slice(k + 1, ce7)); for (var kk in oo) o4[kk] = oo[kk]; k = ce7 + 1; continue; }
            if (s[k] === '(' && !name && !/^at\b/.test(s.slice(k))) { var ce8 = matchClose(s, k); name = s.slice(k + 1, ce8).trim(); k = ce8 + 1; continue; }
            if (/^at\b/.test(s.slice(k))) {
              k = skipWs(s, k + 2);
              var rc2 = readCoord(s, k, cur, Tc, stmtIdx);
              if (rc2) { at = rc2.p; if (rc2.literal && at) { rc2.literal.start += off; rc2.literal.end += off; addLiteral(rc2.literal, at, word === 'node' ? 'node' : 'coord', stmtIdx); } k = rc2.end; }
              continue;
            }
            if (word === 'node' && s[k] === '{') { var ce9 = matchClose(s, k); text = s.slice(k + 1, ce9); k = ce9 + 1; }
            break;
          }
          var pos = at || cur || apply(Tc, 0, 0);
          if (o4.xshift || o4.yshift) { var xs1 = o4.xshift ? num(o4.xshift) : null, ys1 = o4.yshift ? num(o4.yshift) : null; pos = { x: pos.x + (xs1 ? xs1.cm : 0), y: pos.y + (ys1 ? ys1.cm : 0) }; }
          if (pos && name) setName(name, { x: pos.x, y: pos.y }, stmtIdx);
          if (pos && word === 'node' && text != null) nodeAt(pos, o4, text);
          if (pos && o4.label) { var lb = /^(?:([a-z ]+):)?([\s\S]*)$/.exec(o4.label); nodeAt(pos, lb[1] ? (function () { var q = {}; q[lb[1].trim()] = true; return q; })() : { above: true }, lb[2]); }
          continue;
        }
        if (/^(plot|sin|cos|parabola|let|foreach|edge|svg|decorate)$/.test(word)) { scene.partial = true; break; }
      }
      flush();
      subs.forEach(function (sp) { scene.shapes.push({ t: 'path', sub: sp, style: st, stmt: stmtIdx }); });
    }

    function run(tex, i, end, synthetic) {
    while (i < end) {
      i = skipWs(tex, i);
      if (i >= end) break;
      if (tex[i] !== '\\') {
        if (tex[i] === '{' || tex[i] === '}') { i++; continue; }
        var semi = tex.indexOf(';', i); var nl = tex.indexOf('\\', i);
        i = nl > 0 && nl < end ? nl : end; continue;
      }
      var m = /^\\([a-zA-Z]+)/.exec(tex.slice(i));
      if (!m) { i += 2; continue; }
      var cmd = m[1], sStart = i, j = i + m[0].length;
      if (cmd === 'begin' && /^\\begin\{scope\}/.test(tex.slice(i))) {
        j = skipWs(tex, i + '\\begin{scope}'.length);
        var so = {};
        if (tex[j] === '[') { var cq = matchClose(tex, j); so = parseOpts(tex.slice(j + 1, cq)); j = cq + 1; }
        stack.push(T); T = withOpts(T, so);
        styleStack.push(styleOf(so, 'scope', defs, styleStack[styleStack.length - 1]));
        i = j; continue;
      }
      if (cmd === 'end' && /^\\end\{scope\}/.test(tex.slice(i))) { T = stack.pop() || T0(); styleStack.pop(); i += '\\end{scope}'.length; continue; }
      if (cmd === 'colorlet' || cmd === 'definecolor') {
        var args = [], q2 = j;
        for (var a = 0; a < (cmd === 'colorlet' ? 2 : 3); a++) { q2 = skipWs(tex, q2); if (tex[q2] !== '{') break; var cz = matchClose(tex, q2); args.push(tex.slice(q2 + 1, cz)); q2 = cz + 1; }
        if (cmd === 'colorlet' && args.length === 2) { var cl = color(args[1], defs); if (cl) defs[args[0]] = cl; }
        if (cmd === 'definecolor' && args.length === 3 && /^(rgb|RGB|HTML)$/.test(args[1])) {
          var v = args[2].split(',').map(parseFloat);
          defs[args[0]] = args[1] === 'HTML' ? '#' + args[2] : rgbHex(args[1] === 'rgb' ? v.map(function (x) { return x * 255; }) : v);
        }
        i = q2; continue;
      }
      if (/^(draw|fill|filldraw|path|clip|node|coordinate|shade|shadedraw|pattern)$/.test(cmd)) {
        // statement until ; at depth 0
        var depth = 0, k3 = j;
        for (; k3 < end; k3++) {
          var ch = tex[k3];
          if (ch === '\\') { k3++; continue; }
          if (ch === '%') { while (k3 < end && tex[k3] !== '\n') k3++; continue; }
          if (ch === '{' || ch === '(' || ch === '[') depth++;
          else if (ch === '}' || ch === ')' || ch === ']') depth--;
          else if (ch === ';' && depth <= 0) break;
        }
        var stmtIdx = scene.stmts.length;
        scene.stmts.push(synthetic ? { start: -1, end: -1, cmd: cmd } : { start: sStart, end: Math.min(end, k3 + 1), cmd: cmd });
        var shapesBefore = scene.shapes.length, litsBefore = scene.literals.length;
        noLit = synthetic;
        var body = tex.slice(j, k3);
        var Tc = T;
        var bodyOff = j, opts = {};
        var k4 = skipWs(body, 0);
        if (body[k4] === '[' && cmd !== 'node' && cmd !== 'coordinate') {
          var cw = matchClose(body, k4); opts = parseOpts(body.slice(k4 + 1, cw));
          if (opts.shift || opts.xshift || opts.yshift || opts.scale || opts.rotate) Tc = withOpts(T, opts);
          body = body.slice(cw + 1); bodyOff = j + cw + 1;
        }
        var pcmd = cmd === 'node' || cmd === 'coordinate' ? 'path' : cmd === 'shadedraw' ? 'filldraw' : cmd === 'shade' ? 'fill' : cmd;
        var src = cmd === 'node' || cmd === 'coordinate' ? cmd + ' ' + body : body;
        var offAdj = cmd === 'node' || cmd === 'coordinate' ? bodyOff - (cmd.length + 1) : bodyOff;
        try { runPath(src, offAdj, pcmd, opts, Tc, stmtIdx); } catch (err) { scene.skipped.push(tex.slice(sStart, Math.min(k3 + 1, sStart + 60))); }
        // a statement that only places text: its points are label positions
        if (cmd !== 'coordinate' && !/\bcoordinate\b/.test(body) && !scene.shapes.slice(shapesBefore).some(function (sh) { return sh.t === 'path'; })) scene.literals.slice(litsBefore).forEach(function (l) { l.kind = 'node'; });
        i = k3 + 1; continue;
      }
      if (cmd === 'def') {
        var md = /^\\def\\([a-zA-Z]+)\s*\{([^{}]*)\}/.exec(tex.slice(i));
        if (md) { MACROS[md[1]] = md[2]; i += md[0].length; continue; }
        var md2 = /^\\def\\[a-zA-Z]+(?:#\d)*\s*(?=\{)/.exec(tex.slice(i));
        if (md2) { var dz = matchClose(tex, i + md2[0].length); if (dz > 0) { i = dz + 1; continue; } }
      }
      if (cmd === 'pgfmathsetmacro') {
        var mp = /^\\pgfmathsetmacro\s*\{?\\([a-zA-Z]+)\}?\s*\{([^{}]*)\}/.exec(tex.slice(i));
        if (mp) { var vv = num(mp[2]); if (vv) MACROS[mp[1]] = vv.v; i += mp[0].length; continue; }
      }
      if (/^tkz/.test(cmd)) {
        // tkz-euclide: read [opt], (args) and {args} that follow
        var q4 = j, targs = [], topt = '';
        for (;;) {
          var q5 = q4; while (q5 < end && /[ \t]/.test(tex[q5])) q5++;
          var c6 = tex[q5];
          if (c6 === '[' || c6 === '(' || c6 === '{') { var cz2 = matchClose(tex, q5); if (cz2 < 0) break; var inside = tex.slice(q5 + 1, cz2); if (c6 === '[') topt = inside; else targs.push({ k: c6, v: inside, start: q5 + 1, end: cz2 }); q4 = cz2 + 1; continue; }
          break;
        }
        var tIdx = scene.stmts.length;
        scene.stmts.push(synthetic ? { start: -1, end: -1, cmd: cmd } : { start: sStart, end: q4, cmd: cmd });
        tkz(cmd, topt, targs, T, tIdx, synthetic);
        i = q4; continue;
      }
      if (cmd === 'pic') {
        // \pic[draw, "label", angle radius=.., angle eccentricity=..] {angle=A--B--C}
        var pe = tex.indexOf(';', i);
        var pm = /^\\pic\s*(?:\[([\s\S]*?)\])?\s*\{\s*(right angle|angle)\s*=\s*\(?([^-()]+?)\)?\s*--\s*\(?([^-()]+?)\)?\s*--\s*\(?([^-()]+?)\)?\s*\}/.exec(tex.slice(i, pe + 1));
        var P1 = pm && names[pm[3].trim()], P2 = pm && names[pm[4].trim()], P3 = pm && names[pm[5].trim()];
        if (pm && P1 && P2 && P3) {
          var po = parseOpts((pm[1] || '').replace(/"[^"]*"/g, '')), lab = /"([^"]*)"/.exec(pm[1] || '');
          var arad = po['angle radius'] ? num(po['angle radius']) : null, rr = (arad ? arad.cm : 0.5) * lenScale(T);
          var t1 = Math.atan2(P1.y - P2.y, P1.x - P2.x), t2 = Math.atan2(P3.y - P2.y, P3.x - P2.x);
          var dt = t2 - t1; while (dt <= -Math.PI) dt += 2 * Math.PI; while (dt > Math.PI) dt -= 2 * Math.PI;
          if (dt < 0) { var tt = t1; t1 = t2; t2 = tt; dt = -dt; }
          var pst = styleOf(po, po.draw || po.fill ? 'path' : 'draw', defs, styleStack[styleStack.length - 1]);
          var ptsA = [];
          if (pm[2] === 'right angle') { var u1 = { x: Math.cos(t1) * rr * 0.6, y: Math.sin(t1) * rr * 0.6 }, u2 = { x: Math.cos(t1 + dt) * rr * 0.6, y: Math.sin(t1 + dt) * rr * 0.6 }; ptsA = [{ x: P2.x + u1.x, y: P2.y + u1.y }, { x: P2.x + u1.x + u2.x, y: P2.y + u1.y + u2.y }, { x: P2.x + u2.x, y: P2.y + u2.y }]; }
          else for (var q = 0; q <= 16; q++) { var ang = t1 + dt * q / 16; ptsA.push({ x: P2.x + rr * Math.cos(ang), y: P2.y + rr * Math.sin(ang) }); }
          var sIdx = scene.stmts.length;
          scene.stmts.push(synthetic ? { start: -1, end: -1, cmd: 'pic' } : { start: sStart, end: pe + 1, cmd: 'pic' });
          if (pst.fill) scene.shapes.push({ t: 'path', sub: { pts: [P2].concat(ptsA), closed: true }, style: { stroke: null, fill: pst.fill, width: 0, dash: '', opacity: 1, fillOpacity: pst.fillOpacity }, stmt: sIdx });
          scene.shapes.push({ t: 'path', sub: { pts: ptsA, closed: false }, style: pst, stmt: sIdx });
          if (lab) {
            var ecc = parseFloat(po['angle eccentricity']) || 0.6, mid = t1 + dt / 2;
            scene.shapes.push({ t: 'text', x: P2.x + rr * ecc * Math.cos(mid), y: P2.y + rr * ecc * Math.sin(mid), text: lab[1], opts: {}, style: pst, stmt: sIdx });
          }
          i = pe + 1; continue;
        }
      }
      if (cmd === 'foreach') {
        var fe = foreachAt(tex, i, end);
        if (fe) {
          fe.items.forEach(function (vals) {
            var body = fe.body;
            fe.vars.forEach(function (v, k) { body = body.replace(new RegExp('\\\\' + v + '(?![a-zA-Z])', 'g'), vals[k] != null ? vals[k] : vals[0]); });
            run(body, 0, body.length, true);
          });
          i = fe.end; continue;
        }
      }
      // anything else: \pic, macros: not drawn
      if (!/^(scriptsize|small|tiny|footnotesize|normalsize|large|Large|huge|bfseries|itshape|centering|tikzset|newcommand|renewcommand|def|pgfmathsetmacro|usetikzlibrary)$/.test(cmd)) {
        var k5 = j, d2 = 0;
        for (; k5 < end; k5++) { var c5 = tex[k5]; if (c5 === '\\' && d2 === 0 && k5 > j && tex[k5 - 1] !== '\\' && /\n\s*$/.test(tex.slice(j, k5))) break; if (c5 === '{') d2++; else if (c5 === '}') { d2--; if (d2 === 0 && cmd !== 'foreach' && cmd !== 'pic') { k5++; break; } } else if (c5 === ';' && d2 === 0) { k5++; break; } }
        scene.skipped.push(tex.slice(sStart, k5).trim().split('\n')[0].slice(0, 70));
        i = k5; continue;
      }
      // skip simple macros and their braced argument
      i = j; var q3 = skipWs(tex, i);
      if (cmd === 'def' || cmd === 'pgfmathsetmacro' || cmd === 'newcommand' || cmd === 'tikzset') { while (tex[q3] === '{' || tex[q3] === '\\') { if (tex[q3] === '\\') { var mm2 = /^\\[a-zA-Z]+/.exec(tex.slice(q3)); q3 += mm2 ? mm2[0].length : 1; } else q3 = matchClose(tex, q3) + 1; q3 = skipWs(tex, q3); } i = q3; }
    }
    }
    run(tex, i, e, false);

    // handles: literal points grouped by position (GeoGebra exports repeat points)
    var groups = {};
    scene.literals.forEach(function (l) {
      var key = l.x.toFixed(4) + ',' + l.y.toFixed(4);
      (groups[key] = groups[key] || { x: l.x, y: l.y, lits: [], kinds: {} }).lits.push(l);
      groups[key].kinds[l.kind] = 1;
    });
    scene.handles = Object.keys(groups).map(function (k) {
      var g = groups[k];
      g.labelOnly = !!(g.kinds.node && !g.kinds.path && !g.kinds.coord);
      // name: \coordinate (A) at ... gives the handle a name
      g.lits.forEach(function (l) {
        if (l.name) { g.name = l.name; return; }
        var st = scene.stmts[l.stmt];
        if (st && st.cmd === 'coordinate') { var nm = /\(([^()]+)\)\s*at/.exec(tex.slice(st.start, st.end)); if (nm) g.name = nm[1].trim(); }
      });
      return g;
    });
    // objects the construction tools can click: segments and circles
    scene.objects = [];
    scene.shapes.forEach(function (sh) {
      if (sh.t !== 'path') return;
      var sp = sh.sub;
      if (sp.circle && !sp.dot && sp.circle.r > 0.06) scene.objects.push({ t: 'circle', c: { x: sp.circle.x, y: sp.circle.y, nm: sp.circle.cn }, r: sp.circle.r, tn: sp.circle.tn, stmt: sh.stmt });
      if (sp.pts && sp.pts.length >= 2 && sp.pts.length <= 12) {
        for (var k = 0; k + 1 < sp.pts.length; k++) scene.objects.push({ t: 'line', a: sp.pts[k], b: sp.pts[k + 1], stmt: sh.stmt });
        if (sp.closed) scene.objects.push({ t: 'line', a: sp.pts[sp.pts.length - 1], b: sp.pts[0], stmt: sh.stmt });
      }
    });
    // named points; free ones have a handle at the same place
    scene.points = Object.keys(names).map(function (n) {
      var q = names[n];
      var free = scene.handles.some(function (g) { return g.name === n; });
      return { name: n, x: q.x, y: q.y, free: free };
    });
    return scene;
  }

  // ------------------------------------------------------------------ rewriting numbers
  function fmt(v) {
    var s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, '');
    return s === '-0' ? '0' : s;
  }
  function edits(tex, list) {
    list.sort(function (a, b) { return b.start - a.start; });
    var out = tex, last = Infinity;
    list.forEach(function (e) { if (e.end <= last) { out = out.slice(0, e.start) + e.text + out.slice(e.end); last = e.start; } });
    return out;
  }
  function litText(l, x, y) {
    var p = invert(l.T, x, y);
    var u = function (v, unit) { return fmt(unit ? v / UNITS[unit] : v) + (unit || ''); };
    return u(p.x, l.ux) + ',' + u(p.y, l.uy);
  }
  // move a handle (and labels that sit next to it) to world point (x, y)
  function move(tex, scene, handle, x, y, opts) {
    var dx = x - handle.x, dy = y - handle.y, list = [];
    handle.lits.forEach(function (l) { list.push({ start: l.start, end: l.end, text: litText(l, x, y) }); });
    if (!opts || opts.labels !== false) {
      scene.handles.forEach(function (g) {
        if (g === handle || !g.labelOnly) return;
        var d = Math.sqrt((g.x - handle.x) * (g.x - handle.x) + (g.y - handle.y) * (g.y - handle.y));
        if (d < 0.75) g.lits.forEach(function (l) { list.push({ start: l.start, end: l.end, text: litText(l, g.x + dx, g.y + dy) }); });
      });
    }
    return edits(tex, list);
  }
  function setRadius(tex, rad, r) {
    var cm = r / (rad.scale || 1);
    return edits(tex, [{ start: rad.start, end: rad.end, text: fmt(rad.unit ? cm / UNITS[rad.unit] : cm) + (rad.unit || '') }]);
  }
  function removeStmt(tex, scene, idx) {
    var st = scene.stmts[idx];
    if (!st) return tex;
    var s = st.start, e = st.end;
    while (s > 0 && /[ \t]/.test(tex[s - 1])) s--;
    if (tex[e] === '\n') e++;
    return tex.slice(0, s) + tex.slice(e);
  }
  function insert(tex, scene, code) {
    var at = scene.pic ? scene.pic.end : tex.length;
    var indent = (/\n([ \t]*)\\(draw|node|coordinate|fill)/.exec(tex) || [, '  '])[1];
    return tex.slice(0, at).replace(/[ \t]*$/, '') + code.split('\n').map(function (l) { return indent + l.replace(/^\s+/, ''); }).join('\n') + '\n' + tex.slice(at);
  }
  function worldToLocal(scene, x, y) {
    // for inserted code: picture-level transform only
    var T = T0(), tex = scene._tex || '';
    var m = /\\begin\{tikzpicture\}\s*\[([^\]]*)\]/.exec(tex);
    if (m) T = withOpts(T, parseOpts(m[1]));
    return invert(T, x, y);
  }

  // ------------------------------------------------------------------ rendering
  function bounds(scene) {
    var xs = [], ys = [];
    var add = function (p) { xs.push(p.x); ys.push(p.y); };
    scene.shapes.forEach(function (s) {
      if (s.t === 'text') add(s);
      else if (s.sub.pts) s.sub.pts.forEach(add);
      else if (s.sub.circle) { var c = s.sub.circle; add({ x: c.x - c.r, y: c.y - c.r }); add({ x: c.x + c.r, y: c.y + c.r }); }
      else if (s.sub.grid) s.sub.grid.forEach(add);
    });
    if (!xs.length) return { x0: -1, y0: -1, x1: 5, y1: 4 };
    return { x0: Math.min.apply(null, xs), y0: Math.min.apply(null, ys), x1: Math.max.apply(null, xs), y1: Math.max.apply(null, ys) };
  }
  function sv(tag, attrs, parent) {
    var el = document.createElementNS(SVGNS, tag);
    for (var k in attrs) if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== '') el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  var ANCHOR = {
    above: [0, -1], below: [0, 1], left: [-1, 0], right: [1, 0],
    'above left': [-1, -1], 'above right': [1, -1], 'below left': [-1, 1], 'below right': [1, 1],
    north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0], 'north east': [-1, 1], 'north west': [1, 1], 'south east': [-1, -1], 'south west': [1, -1],
  };
  var labelMemo = {};
  function textHtml(t) {
    if (Object.prototype.hasOwnProperty.call(labelMemo, t)) return labelMemo[t];
    var h = textHtml0(t);
    if (Object.keys(labelMemo).length > 500) labelMemo = {};
    return (labelMemo[t] = h);
  }
  function textHtml0(t) {
    var tex = String(t).replace(/\\\\/g, ' ').replace(/^\s*\\(scriptsize|small|tiny|footnotesize|normalsize)\s*/, '');
    try { if (window.OSNTex) return OSNTex.renderInline(tex, { warn: function () {}, counters: {} }); } catch (e) {}
    return String(tex).replace(/[$\\{}]/g, '');
  }
  // opts: { view: {x0,y0,x1,y1}, px, handles: bool, selected }
  function render(scene, opts) {
    opts = opts || {};
    var b = opts.view || bounds(scene);
    var pad = 0.6, px = opts.px || 50;
    var x0 = b.x0 - pad, y1 = b.y1 + pad, W = (b.x1 - b.x0 + 2 * pad), H = (b.y1 - b.y0 + 2 * pad);
    var svg = sv('svg', { xmlns: SVGNS, viewBox: '0 0 ' + (W * px) + ' ' + (H * px), width: W * px, height: H * px, class: 'tl-svg' });
    var X = function (x) { return (x - x0) * px; }, Y = function (y) { return (y1 - y) * px; };
    svg._map = { x0: x0, y1: y1, px: px };
    if (opts.grid) {
      var g = sv('g', { class: 'tl-grid' }, svg);
      for (var gx = Math.ceil(x0); gx <= x0 + W; gx++) sv('line', { x1: X(gx), y1: 0, x2: X(gx), y2: H * px, class: gx === 0 ? 'axis' : '' }, g);
      for (var gy = Math.ceil(y1 - H); gy <= y1; gy++) sv('line', { x1: 0, y1: Y(gy), x2: W * px, y2: Y(gy), class: gy === 0 ? 'axis' : '' }, g);
    }
    var defsEl = sv('defs', {}, svg);
    var mk = sv('marker', { id: 'tl-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 4, markerHeight: 4, orient: 'auto-start-reverse' }, defsEl);
    sv('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'context-stroke' }, mk);
    var lw = function (w) { return Math.max(0.8, w * 2.2); };
    scene.shapes.forEach(function (s) {
      var st = s.style;
      if (s.t === 'text') {
        var dir = [0, 0];
        Object.keys(s.opts || {}).forEach(function (k) { if (ANCHOR[k]) dir = ANCHOR[k]; if (k === 'anchor' && ANCHOR[s.opts[k]]) dir = ANCHOR[s.opts[k]]; });
        var fo = sv('foreignObject', { x: X(s.x) - 150, y: Y(s.y) - 40, width: 300, height: 80, 'data-stmt': s.stmt, class: 'tl-text' }, svg);
        var div = document.createElement('div');
        div.className = 'tl-label';
        div.style.cssText = 'position:absolute;left:150px;top:40px;white-space:nowrap;font:' + (/\\(scriptsize|tiny|footnotesize)/.test(s.text) ? 11 : 14) + 'px Arial;color:' + (st.textColor || st.stroke && st.stroke !== '#000000' && s.opts.color ? st.stroke : '#222') + ';transform:translate(' + (dir[0] === 0 ? '-50%' : dir[0] > 0 ? '4px' : 'calc(-100% - 4px)') + ',' + (dir[1] === 0 ? '-50%' : dir[1] > 0 ? '3px' : 'calc(-100% - 3px)') + ')';
        div.innerHTML = textHtml(s.text);
        fo.appendChild(div);
        return;
      }
      var sp = s.sub, common = { stroke: st.stroke || 'none', 'stroke-width': lw(st.width), 'stroke-dasharray': st.dash, fill: st.fill || 'none', 'fill-opacity': st.fillOpacity !== 1 ? st.fillOpacity : null, opacity: st.opacity !== 1 ? st.opacity : null, 'data-stmt': s.stmt, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
      if (!st.stroke && !st.fill) { if (opts.handles) { common.stroke = '#c8c8c8'; common['stroke-dasharray'] = '2 3'; common['stroke-width'] = 1; } else return; }
      if (sp.circle) { common.cx = X(sp.circle.x); common.cy = Y(sp.circle.y); common.r = sp.circle.r * px; sv('circle', common, svg); return; }
      if (sp.grid) {
        var a = sp.grid[0], c = sp.grid[1], stp = sp.step, gg = sv('g', common, svg);
        for (var xx = Math.min(a.x, c.x); xx <= Math.max(a.x, c.x) + 1e-9; xx += stp) sv('line', { x1: X(xx), y1: Y(a.y), x2: X(xx), y2: Y(c.y) }, gg);
        for (var yy = Math.min(a.y, c.y); yy <= Math.max(a.y, c.y) + 1e-9; yy += stp) sv('line', { x1: X(a.x), y1: Y(yy), x2: X(c.x), y2: Y(yy) }, gg);
        return;
      }
      if (!sp.pts.length) return;
      common.d = sp.pts.map(function (p, k) { return (k ? 'L' : 'M') + X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1); }).join(' ') + (sp.closed ? ' Z' : '');
      if (st.arrowEnd) common['marker-end'] = 'url(#tl-arrow)';
      if (st.arrowStart) common['marker-start'] = 'url(#tl-arrow)';
      sv('path', common, svg);
    });
    if (opts.points && scene.points) {
      var pg = sv('g', { class: 'tl-points' }, svg);
      scene.points.forEach(function (p) {
        if (p.free || !isFinite(p.x) || !isFinite(p.y)) return; // free points already have a handle
        var el = sv('circle', { cx: X(p.x), cy: Y(p.y), r: 4.5, class: 'tl-pt dep', 'data-point': p.name }, pg);
        var t = sv('title', {}, el); t.textContent = p.name + ' (' + fmt(p.x) + ', ' + fmt(p.y) + ')';
      });
    }
    if (opts.handles) {
      var hg = sv('g', { class: 'tl-handles' }, svg);
      scene.radii.forEach(function (r, k) { sv('rect', { x: X(r.cx + r.r) - 5, y: Y(r.cy) - 5, width: 10, height: 10, class: 'tl-rh', 'data-radius': k }, hg); });
      scene.handles.forEach(function (g, k) {
        if (g.labelOnly && !opts.showLabels) return;
        var el = sv('circle', { cx: X(g.x), cy: Y(g.y), r: g.labelOnly ? 4 : 6, class: 'tl-h' + (g.labelOnly ? ' lab' : '') + (g.name ? ' named' : '') + (opts.selected === k ? ' sel' : ''), 'data-handle': k }, hg);
        var t = sv('title', {}, el); t.textContent = (g.name ? g.name + ' ' : '') + '(' + fmt(g.x) + ', ' + fmt(g.y) + ')';
      });
    }
    return svg;
  }

  // one construction object (line or circle) as an svg element, for highlighting
  function objectSvg(o, m) {
    var X = function (x) { return (x - m.x0) * m.px; }, Y = function (y) { return (m.y1 - y) * m.px; };
    if (o.t === 'circle') return sv('circle', { cx: X(o.c.x), cy: Y(o.c.y), r: o.r * m.px, fill: 'none' });
    return sv('line', { x1: X(o.a.x), y1: Y(o.a.y), x2: X(o.b.x), y2: Y(o.b.y) });
  }

  // colors defined in latex/tikz-preamble.tex (the build copies it next to the editor)
  function addColors(text) {
    var re = /\\definecolor\{([^}]*)\}\{([^}]*)\}\{([^}]*)\}|\\colorlet\{([^}]*)\}\{([^}]*)\}/g, m;
    while ((m = re.exec(text))) {
      if (m[1]) {
        if (m[2] === 'HTML') PALETTE[m[1]] = '#' + m[3];
        else if (m[2] === 'rgb') PALETTE[m[1]] = rgbHex(m[3].split(',').map(function (x) { return parseFloat(x) * 255; }));
        else if (m[2] === 'RGB') PALETTE[m[1]] = rgbHex(m[3].split(',').map(parseFloat));
      } else { var c = color(m[5]); if (c) PALETTE[m[4]] = c; }
    }
  }
  var preambleP = null;
  function loadPreamble() {
    if (!preambleP) preambleP = fetch('tikz-preamble.tex').then(function (r) { return r.ok ? r.text() : ''; }, function () { return ''; }).then(addColors);
    return preambleP;
  }

  window.Editor = window.Editor || {};
  if (typeof fetch === "function" && typeof document !== "undefined") loadPreamble();
  window.Editor.TikzLive = { loadPreamble: loadPreamble, addColors: addColors, parse: function (t) { var s = parse(t); s._tex = t; return s; }, render: render, move: move, setRadius: setRadius, removeStmt: removeStmt, insert: insert, worldToLocal: worldToLocal, bounds: bounds, fmt: fmt, objectSvg: objectSvg, footOn: footOn, foot: foot, interLL: interLL, interLC: interLC, interCC: interCC };
})();

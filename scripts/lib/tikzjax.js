// TikZ drawn in the browser with TikZJax (TeX compiled to WebAssembly, served from
// assets/vendor/tikzjax-<version>/, see inti-tikz.js, package @drgrice1/tikzjax, GPL-3.0). Used where no picture
// compiled by LaTeX exists yet:
//   - the editor's preview, so a picture shows while it is being written;
//   - a site page built on a machine without LaTeX (instead of "[diagram not compiled]").
// The final pictures of the site are still made by LaTeX + dvisvgm (scripts/lib/tikz.js).
//
//   PBTikz.tag(code, preamble)   -> '<script type="text/tikz" ...>code</script>' (Node and browser)
//   PBTikz.supported(code)       -> false for pictures that need packages TikZJax lacks (tkz-euclide)
//   PBTikz.load()                -> loads TikZJax once (browser); it then draws every text/tikz script
//   PBTikz.gambar(code, preamble, { hemat, sheet }) -> Promise of the SVG text. Talks to the worker of
//                               TikZJax without tikzjax.js, which waits for ever when the storage of
//                               the browser has a fault. Fails with { muat: true, teks } for a
//                               download, with { teks, log } for a fault in the code
//   PBTikz.render(element)       -> draws the text/tikz scripts inside it with gambar()
//   PBTikz.panaskan()            -> starts the download for gambar(); PBTikz.kemajuan = function (part)
//   PBTikz.preamble()            -> Promise of the site's TikZ preamble (editor: editor/tikz-preamble.tex)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PBTikz = factory(); // not "TikzJax": tikzjax.js does nothing when window.TikzJax is already set
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // the libraries of latex/tikz-preamble.tex that TikZJax ships
  var LIBS = 'calc,angles,positioning,intersections,quotes,decorations.markings,decorations.pathreplacing,patterns,arrows,arrows.meta,shapes.geometric,through,trees,fadings';
  // others that it ships, loaded only for a picture that uses them
  var LAIN = [[/snake|zigzag|coil|random steps|\bbumps\b/, 'decorations.pathmorphing'], [/cross out|strike out|rounded rectangle|chamfered/, 'shapes.misc'], [/on background layer|background rectangle/, 'backgrounds'],
    [/\bfit\s*=/, 'fit'], [/\\matrix\b|matrix of/, 'matrix'], [/shadow/, 'shadows'], [/\bshading\s*=|ball color/, 'shadings'], [/callout/, 'shapes.callouts'], [/rectangle split|circle split/, 'shapes.multipart'],
    [/\bstate\b|automaton/, 'automata'], [/canvas is [xyz]{2}/, '3d'], [/start chain/, 'chains'], [/text along path/, 'decorations.text'], [/\bbend\b.*flex|\bbending\b/, 'bending'], [/\bspy\b/, 'spy'], [/cloud|starburst|signal/, 'shapes.symbols'], [/single arrow|double arrow/, 'shapes.arrows'], [/Dots\[|Lines\[|Stars\[/, 'patterns.meta']];

  // The site's preamble without what TikZJax cannot load itself (packages and libraries are
  // passed as attributes; fonts and tkz-euclide are not available in the browser).
  function safePreamble(pre, withPlots) {
    var s = String(pre || '').replace(/%.*$/gm, '');
    s = s.replace(/\\usepackage(\[[^\]]*\])?\{[^}]*\}/g, '');
    s = s.replace(/\\usetikzlibrary\{[^}]*\}/g, '');
    s = s.replace(/\\renewcommand\{\\familydefault\}\{[^}]*\}/g, '');
    if (!withPlots) s = s.replace(/\\pgfplotsset\{[^}]*\}/g, '');
    // helpers built on tkz-euclide
    s = s.split('\n').filter(function (l) { return !/\\tkz/.test(l); }).join('\n');
    return s.replace(/\n{2,}/g, '\n').trim();
  }

  // TikZJax has no place for the definition of a hatch pattern and typesets it as text in an empty
  // font, so the area stays white. Written into the drawing itself, the definition works.
  var ARSIR = '\\makeatletter\\def\\pgf@sys@svg@make@defs#1#2{\\pgfsysprotocol@literal{#2}}\\def\\pgf@sys@svg@ref@defs#1{}\\makeatother';

  function supported(code) {
    return !/\\tkz[A-Z]|\\usepackage|\\begin\{(?:circuitikz|forest)\}/.test(code || '');
  }

  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // which of LIBS a picture seems to use; only a guess, so gambar-tex.js tries again with all
  var PAKAI = { calc: /\(\s*\$|\$\s*\(|\\cakram/, angles: /angle/, positioning: /\bof\b|node distance/, intersections: /intersection|name path/, quotes: /["\u201c]|\bpic\b/, 'decorations.markings': /mark/,
    'decorations.pathreplacing': /brace|decorat/, patterns: /pattern/, arrows: /arrow|latex|stealth|triangle|>=|-\w*\{|\|-|-\|/i, 'arrows.meta': /[<>]|arrow|[A-Z]\w+\s*[\[\]}]|-\{|\{-|\|-|-\|/, 'shapes.geometric': /polygon|star|diamond|ellipse|trapezium|cylinder|kite|dart|semicircle|isosceles|sector|shape/,
    through: /through/, trees: /child|grow|sibling|level/, fadings: /fad/ };
  // GeoGebra names its colors after their value (q = 0, r = 1 ... z = 9: ududff is 4d4dff) and defines
  // them outside the picture, so they are missing when only the picture is copied
  function warnaGeogebra(code) {
    var ada = {};
    return (String(code).match(/\b[a-fq-z]{6}\b/g) || []).filter(function (n) { return ada[n] ? false : (ada[n] = true); }).map(function (n) {
      return '\n\\definecolor{' + n + '}{HTML}{' + n.replace(/[q-z]/g, function (h) { return h.charCodeAt(0) - 113; }).toUpperCase() + '}';
    }).join('');
  }
  // hemat: only the libraries that the code seems to use
  function susun(code, preamble, hemat) {
    var libs = hemat ? LIBS.split(',').filter(function (l) { return PAKAI[l].test(code); }).join(',') : LIBS;
    var plots = /\\begin\{(?:axis|semilogxaxis|semilogyaxis|loglogaxis)\}/.test(code);
    var pk = { amsmath: '', amssymb: '' };
    if (plots) pk.pgfplots = '';
    if (/\\begin\{tikzcd\}/.test(code)) pk['tikz-cd'] = '';
    return { texPackages: JSON.stringify(pk), tikzLibraries: LAIN.reduce(function (s, l) { return l[0].test(code) ? s + (s ? ',' : '') + l[1] : s; }, libs),
      addToPreamble: safePreamble(preamble, plots) + warnaGeogebra(code) + (/pattern/.test(code) ? '\n' + ARSIR : '') };
  }
  function tag(code, preamble, hemat) {
    var x = susun(code, preamble, hemat);
    return '<script type="text/tikz" data-show-console="false" data-tex-packages="' + escAttr(x.texPackages) + '" data-tikz-libraries="' + x.tikzLibraries +
      '" data-add-to-preamble="' + escAttr(x.addToPreamble) + '">' + String(code).trim().replace(/<\/script/gi, '<\\/script') + '</script>';
  }

  // ---------------------------------------------------------------- browser only
  var base = null, loading = null, pre = null, ke = 0;
  if (typeof document !== 'undefined') {
    var me = document.currentScript;
    base = me && me.src ? me.src.replace(/js\/[^\/]+$/, '') : null;
  }
  function load() {
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      if (!base) { reject(new Error('TikzJax: unknown assets folder')); return; }
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = base + 'vendor/tikzjax-1.0.0-beta24.b2/fonts.css';
      document.head.appendChild(l);
      var s = document.createElement('script');
      s.src = base + 'vendor/tikzjax-1.0.0-beta24.b2/tikzjax.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('TikzJax: tikzjax.js tidak termuat')); };
      document.head.appendChild(s);
    });
    return loading;
  }
  // ---- the worker of TikZJax, addressed directly (protocol of the package threads)
  var mesin = null, giliran = Promise.resolve();
  function nyalakan() {
    if (mesin) return mesin;
    var m = { log: [], tunggu: {}, no: 0, siap: false }, w;
    mesin = m;
    m.mati = function (e) { if (mesin === m) mesin = null; if (w) w.terminate(); var t = m.tunggu; m.tunggu = {}; Object.keys(t).forEach(function (n) { t[n].no(e); }); };
    m.minta = function (cara, isi) { return new Promise(function (ok, no) { m.tunggu[++m.no] = { ok: ok, no: no }; w.postMessage({ type: 'run', uid: m.no, method: cara, args: isi }); }); };
    m.muat = new Promise(function (ok, no) {
      var folder = new URL(base + 'vendor/tikzjax-1.0.0-beta24.b2', location.href).href, jam = 0;
      // unduh.js tries every part again by itself; this is for a worker that does not say anything
      function hidup() { clearTimeout(jam); jam = setTimeout(function () { gagal('tidak ada jawaban'); }, 150000); }
      function gagal(t) { clearTimeout(jam); var e = { muat: true, teks: String(t) }; no(e); m.mati(e); }
      try { w = new Worker(folder + '/run-tex.js'); } catch (e) { gagal(e.message); return; }
      hidup();
      w.onerror = function (ev) { if (ev.preventDefault) ev.preventDefault(); gagal(ev.message || 'run-tex.js tidak termuat'); };
      w.onmessage = function (ev) {
        var d = ev.data, t;
        if (typeof d === 'string') { m.log.push(d); if (m.log.length > 400) m.log.shift(); return; }
        if (!d || !d.type) return;
        if (d.type === 'unduh') { hidup(); m.bagian = d.n / d.dari; if (api.kemajuan) api.kemajuan(m.bagian); return; }
        if (d.type === 'init') { m.minta('load', [folder]).then(function () { clearTimeout(jam); m.siap = true; ok(m); }, function (e) { gagal(e.message || e); }); return; }
        if (d.type === 'uncaughtError') { m.mati({ teks: (d.error && d.error.message) || 'TeX berhenti' }); return; }
        t = m.tunggu[d.uid];
        if (!t || (d.type !== 'result' && d.type !== 'error')) return;
        delete m.tunggu[d.uid];
        if (d.type === 'result') t.ok(d.payload); else t.no(d.error || {});
      };
    });
    m.muat.catch(function () {});
    return m;
  }
  // what TeX says about the first fault, for the writer
  function sebab(log) {
    var i = log.findIndex(function (l) { return /^! /.test(l); });
    if (i < 0) return '';
    var t = log[i].slice(2), j = i + 1;
    while (j < log.length && j < i + 12 && !/^l\.\d+/.test(log[j])) j++;
    var l = /^l\.\d+ ?(.*)$/.exec(log[j] || '');
    return t + (l && l[1].trim() ? ' Di dekat: ' + l[1].trim().slice(-80) : '');
  }
  function gambar(code, preamble, o) {
    o = o || {};
    var x = o.sheet ? { texPackages: '{"amsmath":"","amssymb":""}' } : susun(code, preamble, o.hemat);
    x.showConsole = 'true';
    function kerja() {
      var m = nyalakan();
      return m.muat.then(function () {
        m.log = [];
        // a drawing without end is stopped with its worker; the next one starts a new worker
        var jam = setTimeout(function () { m.mati({ teks: 'Terlalu lama. Sederhanakan gambarnya.' }); }, 30000);
        return m.minta('texify', [String(code).trim(), x]).then(function (svg) {
          clearTimeout(jam);
          if (!/<svg[\s>]/.test(svg)) throw { teks: sebab(m.log) || 'Kode ini tidak menggambar apa pun.' };
          return svg;
        }).catch(function (e) {
          clearTimeout(jam);
          m.mati({ teks: 'TeX berhenti' }); // its memory is in an unknown state
          throw { teks: sebab(m.log) || e.teks || 'LaTeX menolak kode ini.', log: m.log.slice(-40).join('\n') };
        });
      });
    }
    var h = giliran.then(kerja); giliran = h.then(null, function () {});
    return h;
  }
  // draws the pictures inside x that are still code; resolves when all are done
  function render(x) {
    var s = Array.prototype.slice.call((x || document).querySelectorAll('script[type="text/tikz"]'));
    return Promise.all(s.map(function (k) {
      var kode = k.textContent.trim(), w = document.createElement('span');
      w.className = 'tikz-tunggu'; k.replaceWith(w);
      function satu() {
        w.textContent = 'Menggambar…';
        return preamble().then(function (p) { return gambar(kode, p, { hemat: true }).catch(function (e) { if (e.muat) throw e; return gambar(kode, p); }); }).then(function (t) {
          t = t.replace(/(\bid="|url\(#|href="#)(?=pgf)/g, '$1t' + (++ke) + '-');
          if (window.PBAman) window.PBAman.isi(w, t); else w.innerHTML = t;
        }).catch(function (e) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost'; b.textContent = 'Coba lagi'; b.onclick = satu;
          w.replaceChildren(e.muat ? 'Gambar belum bisa dimuat. ' : 'Gambar ini belum bisa ditampilkan. ', b);
        });
      }
      return satu();
    }));
  }
  function preamble() {
    if (pre) return pre;
    pre = fetch(base ? base.replace(/assets\/$/, 'editor/tikz-preamble.tex') : 'tikz-preamble.tex').then(function (r) { return r.ok ? r.text() : ''; }, function () { return ''; });
    return pre;
  }
  // a page with pictures the build could not compile: draw them here
  if (typeof document !== 'undefined') {
    var go = function () { if (!loading && !window.PBGambar) render(document); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
    else go();
  }

  var api = { kemajuan: null, siap: function () { return !!(mesin && mesin.siap); }, gambar: gambar, render: render, panaskan: function () { nyalakan(); }, tag: tag, supported: supported, safePreamble: safePreamble, load: load, preamble: preamble, LIBS: LIBS };
  return api;
});

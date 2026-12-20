// TikZ drawn in the browser with TikZJax (TeX compiled to WebAssembly, served from
// assets/vendor/tikzjax/, package @drgrice1/tikzjax, GPL-3.0). Used where no picture
// compiled by LaTeX exists yet:
//   - the editor's preview, so a picture shows while it is being written;
//   - a site page built on a machine without LaTeX (instead of "[diagram not compiled]").
// The final pictures of the site are still made by LaTeX + dvisvgm (scripts/lib/tikz.js).
//
//   PBTikz.tag(code, preamble)   -> '<script type="text/tikz" ...>code</script>' (Node and browser)
//   PBTikz.supported(code)       -> false for pictures that need packages TikZJax lacks (tkz-euclide)
//   PBTikz.load()                -> loads TikZJax once (browser); it then draws every text/tikz script
//   PBTikz.preamble()            -> Promise of the site's TikZ preamble (editor: editor/tikz-preamble.tex)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PBTikz = factory(); // not "TikzJax": tikzjax.js does nothing when window.TikzJax is already set
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // the libraries of latex/tikz-preamble.tex that TikZJax ships
  var LIBS = 'calc,angles,positioning,intersections,quotes,decorations.markings,decorations.pathreplacing,patterns,arrows,arrows.meta,shapes.geometric,through,trees,fadings';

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

  function supported(code) {
    return !/\\tkz[A-Z]|\\usepackage|\\begin\{(?:circuitikz|forest)\}/.test(code || '');
  }

  function escAttr(s) {
    return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function tag(code, preamble) {
    var plots = /\\begin\{(?:axis|semilogxaxis|semilogyaxis|loglogaxis)\}/.test(code);
    var pk = { amsmath: '', amssymb: '' };
    if (plots) pk.pgfplots = '';
    if (/\\begin\{tikzcd\}/.test(code)) pk['tikz-cd'] = '';
    var body = String(code).trim().replace(/<\/script/gi, '<\\/script');
    return '<script type="text/tikz" data-show-console="false" data-tex-packages="' + escAttr(JSON.stringify(pk)) +
      '" data-tikz-libraries="' + LIBS + '" data-add-to-preamble="' + escAttr(safePreamble(preamble, plots)) + '">' + body + '</script>';
  }

  // ---------------------------------------------------------------- browser only
  var base = null, loading = null, pre = null;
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
      l.href = base + 'vendor/tikzjax/fonts.css';
      document.head.appendChild(l);
      var s = document.createElement('script');
      s.src = base + 'vendor/tikzjax/tikzjax.js';
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('TikzJax: tikzjax.js tidak termuat')); };
      document.head.appendChild(s);
    });
    return loading;
  }
  function preamble() {
    if (pre) return pre;
    pre = fetch(base ? base.replace(/assets\/$/, 'editor/tikz-preamble.tex') : 'tikz-preamble.tex').then(function (r) { return r.ok ? r.text() : ''; }, function () { return ''; });
    return pre;
  }
  // a page with pictures the build could not compile: draw them here
  if (typeof document !== 'undefined') {
    var go = function () { if (document.querySelector('script[type="text/tikz"]')) load().catch(function () {}); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go);
    else go();
  }

  return { tag: tag, supported: supported, safePreamble: safePreamble, load: load, preamble: preamble, LIBS: LIBS };
});

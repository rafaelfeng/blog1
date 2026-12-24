// TikZ drawn in the browser with TikZJax (TeX compiled to WebAssembly, served from
// assets/vendor/tikzjax-<version>/, package @drgrice1/tikzjax, GPL-3.0). Used where no picture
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
  // hemat: only the libraries that the code seems to use
  function tag(code, preamble, hemat) {
    var libs = hemat ? LIBS.split(',').filter(function (l) { return PAKAI[l].test(code); }).join(',') : LIBS;
    var plots = /\\begin\{(?:axis|semilogxaxis|semilogyaxis|loglogaxis)\}/.test(code);
    var pk = { amsmath: '', amssymb: '' };
    if (plots) pk.pgfplots = '';
    if (/\\begin\{tikzcd\}/.test(code)) pk['tikz-cd'] = '';
    var body = String(code).trim().replace(/<\/script/gi, '<\\/script');
    return '<script type="text/tikz" data-show-console="false" data-tex-packages="' + escAttr(JSON.stringify(pk)) +
      '" data-tikz-libraries="' + LAIN.reduce(function (s, l) { return l[0].test(code) ? s + (s ? ',' : '') + l[1] : s; }, libs) + '" data-add-to-preamble="' + escAttr(safePreamble(preamble, plots) + (/pattern/.test(code) ? '\n' + ARSIR : '')) + '">' + body + '</script>';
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
      l.href = base + 'vendor/tikzjax-1.0.0-beta24/fonts.css';
      document.head.appendChild(l);
      var s = document.createElement('script');
      s.src = base + 'vendor/tikzjax-1.0.0-beta24/tikzjax.js';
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

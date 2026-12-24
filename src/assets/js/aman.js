// Cleans the HTML of contest problems before it goes into a page: PBAman.isi(element, text)
// instead of element.innerHTML = text.
//
// Problems of a rented space (docs/rental.md) are written by people who do not run this site, and
// the server stores what their browser sent. Without this, a problem could carry a script that
// takes over the account of everyone who opens it. Only the elements and attributes that tex.js,
// KaTeX and the TikZ pictures use are kept; everything else is dropped.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.PBAman = factory(root);
})(typeof self !== 'undefined' ? self : this, function (win) {
  'use strict';
  var doc = win.document;
  function set(t) { var s = Object.create(null); t.split(' ').forEach(function (x) { s[x] = true; }); return s; }
  // names in small letters; foreignObject, style, use of other files, forms and frames are left out on purpose
  var UNSUR = set('p div span br hr b strong i em u s small sub sup blockquote pre code ul ol li dl dt dd table caption colgroup col thead tbody tfoot tr th td figure figcaption img a h3 h4 h5 h6 details summary section ' +
    'math semantics annotation mrow mi mo mn ms mtext mspace mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub msup msubsup munder mover munderover mmultiscripts mprescripts mtable mtr mtd mlabeledtr ' +
    'svg g path line rect circle ellipse polygon polyline text tspan defs clippath mask pattern lineargradient radialgradient stop marker symbol use');
  var SIFAT = set('class title alt width height colspan rowspan start reversed type value lang dir role open align valign span ' +
    'xmlns display mathvariant mathsize mathcolor mathbackground stretchy fence separator lspace rspace minsize maxsize movablelimits accent accentunder linethickness columnalign rowalign columnspacing rowspacing columnlines rowlines frame framespacing side width height depth voffset scriptlevel displaystyle encoding symmetric largeop notation equalcolumns equalrows ' +
    'viewbox preserveaspectratio version d x y x1 y1 x2 y2 cx cy r rx ry dx dy fx fy points transform fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset opacity clip-path clip-rule clippathunits mask maskunits maskcontentunits patternunits patterncontentunits patterntransform gradientunits gradienttransform spreadmethod offset stop-color stop-opacity markerwidth markerheight markerunits refx refy orient marker-start marker-mid marker-end font-family font-size font-style font-weight text-anchor dominant-baseline alignment-baseline overflow id');
  // nothing that can lay a box over the page: no fixed position, z-index, background picture or variable
  var GAYA = /^(?:width|height|(?:min|max)-(?:width|height)|margin(?:-(?:top|right|bottom|left))?|padding(?:-(?:top|right|bottom|left))?|top|right|bottom|left|vertical-align|text-align|text-indent|line-height|color|background-color|border(?:-(?:top|right|bottom|left))?(?:-(?:width|style|color))?|border-collapse|font-(?:size|style|weight)|display|fill|stroke|stroke-width|opacity|white-space|list-style-type|position)$/;
  function gaya(t) {
    return String(t).split(';').map(function (b) {
      var i = b.indexOf(':'), n = b.slice(0, i).trim().toLowerCase(), v = b.slice(i + 1).trim();
      if (i < 0 || !GAYA.test(n) || /[\\<>{}@]|\/\*|url|expression|var\(|env\(/i.test(v)) return '';
      if (n === 'position' && !/^(relative|static)$/i.test(v)) return '';
      return n + ':' + v;
    }).filter(Boolean).join(';');
  }
  function gambar(v) {
    if (/^data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,]/i.test(v)) return true;
    // a picture of this site itself; another site would see who opens the problem, and when
    try { var u = new URL(v, win.location.href); return u.origin === win.location.origin && /^https?:$/.test(u.protocol); } catch (e) { return false; }
  }
  function sifat(x) {
    var tag = x.localName.toLowerCase(), svg = x.namespaceURI === 'http://www.w3.org/2000/svg';
    Array.prototype.slice.call(x.attributes).forEach(function (a) {
      var n = a.name.toLowerCase(), v = a.value, boleh = false;
      if (n === 'style') { v = gaya(v); if (v) x.setAttribute('style', v); boleh = !!v; }
      else if (n === 'src') boleh = tag === 'img' && gambar(v);
      else if (n === 'href' && tag === 'a' && !svg) boleh = /^https?:\/\//i.test(v);
      else if (n === 'href' || n === 'xlink:href') boleh = svg && tag !== 'a' && /^#[\w.:-]+$/.test(v);
      else if (n === 'id') boleh = svg && /^[\w.:-]+$/.test(v); // elsewhere an id could stand in for one of the page
      else if (/^aria-[a-z]+$/.test(n)) boleh = true;
      else if (/^xmlns(:xlink)?$/.test(n)) boleh = true;
      else if (SIFAT[n]) boleh = !/url\s*\(/i.test(v) || /^\s*url\(\s*['"]?#[\w.:-]+['"]?\s*\)\s*$/i.test(v);
      if (!boleh) x.removeAttribute(a.name);
    });
    if (tag === 'a') { x.setAttribute('rel', 'noopener nofollow'); x.setAttribute('target', '_blank'); }
  }
  // Source of a picture: the browser does not run a script of this type, TikZJax or gambar-tex.js draws it
  function tikz(x) {
    if (x.localName !== 'script' || x.namespaceURI !== 'http://www.w3.org/1999/xhtml' || !/^text\/(?:tikz|asymptote)$/.test(x.getAttribute('type'))) return false;
    Array.prototype.slice.call(x.attributes).forEach(function (a) { if (a.name !== 'type' && !/^data-[a-z-]+$/.test(a.name)) x.removeAttribute(a.name); });
    return true;
  }
  function bersihkan(induk, denganTikz) {
    Array.prototype.slice.call(induk.childNodes).forEach(function (x) {
      if (x.nodeType === 3) return;
      if (x.nodeType !== 1) { x.remove(); return; }
      if (denganTikz && tikz(x)) return;
      if (!UNSUR[x.localName.toLowerCase()]) { x.remove(); return; }
      sifat(x); bersihkan(x, denganTikz);
    });
    return induk;
  }
  // DOMParser makes a document that runs and loads nothing. The clean elements are moved over as
  // they are: writing them out as text and reading that again could give other elements.
  function pecahan(t, denganTikz) {
    var b = new win.DOMParser().parseFromString('<!DOCTYPE html><body>' + String(t == null ? '' : t), 'text/html').body, f = doc.createDocumentFragment();
    bersihkan(b, denganTikz);
    while (b.firstChild) f.appendChild(doc.adoptNode(b.firstChild));
    return f;
  }
  // Finished pictures keep their labels as text in the fonts of TeX.
  var skrip = doc.currentScript, HURUF = skrip && skrip.src ? skrip.src.replace(/js\/[^\/]+$/, 'vendor/tikzjax-1.0.0-beta24.b2/fonts.css') : '', huruf = false;
  function isi(x, t) {
    x.replaceChildren(pecahan(t, true));
    if (HURUF && !huruf && x.querySelector('svg text[font-family]')) { huruf = true; var l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = HURUF; doc.head.appendChild(l); }
    return x;
  }

  // TikZJax turns the finished drawing into elements with createContextualFragment, and raw HTML can
  // be written from TeX (\special). So on pages with this file its output is cleaned as well.
  if (win.Range) win.Range.prototype.createContextualFragment = function (t) { return pecahan(t, false); };
  return { isi: isi };
});

// Intake: turns a TeX file, or plain text (typed, pasted, or taken from a PDF), into
// problem drafts in the house style of the bank soal (content/bank/README.md).
//
// Shared by scripts/intake.js (command line and GitHub Action, which also reads PDFs)
// and the web editor (tab "Masukan", for .tex / .txt / pasted text).
//
//   Intake.convert({ name, text, kind: 'tex' | 'text' })
//     -> { problems: [{ nomor, statement, hints, solution, answer, flags, original }], notes: [] }
//
// Nothing here knows where a problem comes from; the source sheet of the batch is
// added by the caller. Every draft keeps its original text so a reviewer can compare.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Intake = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FLAG_TEXT = {
    rumus: 'Rumus dibuat dari teks biasa: periksa setiap $...$',
    gambar: 'Soal memakai gambar: periksa gambar yang dipotong dari PDF, atau gambar ulang dengan TikZ',
    pendek: 'Soal sangat pendek: mungkin terpotong',
    kurung: 'Kurung kurawal tidak seimbang',
    makro: 'Ada perintah LaTeX yang tidak dikenal: periksa hasilnya',
    pilihan: 'Pilihan ganda: periksa format pilihan (A)-(E)',
    tahun: 'Tahun tidak tertulis di judul bagian: periksa tahun dan babak',
    ocr: 'Teks dibaca dengan OCR dari hasil pindai: periksa setiap kata dan rumus',
    gemini: 'Teks dan rumus dibaca oleh Gemini dari gambar halaman: bandingkan dengan PDF aslinya',
    katex: 'Ada rumus yang gagal ditampilkan (KaTeX): perbaiki sebelum diterbitkan',
    tikz: 'Gambar TikZ gagal dikompilasi dengan LaTeX: perbaiki kodenya sebelum diterbitkan',
  };

  // ------------------------------------------------------------------ helpers
  function readGroup(s, i) {
    var d = 0;
    for (var k = i; k < s.length; k++) {
      var c = s[k];
      if (c === '\\') { k++; continue; }
      if (c === '{') d++;
      else if (c === '}' && --d === 0) return [s.slice(i + 1, k), k + 1];
    }
    return null;
  }
  function balanced(s) {
    var d = 0;
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '{') d++;
      else if (s[i] === '}' && --d < 0) return false;
    }
    return d === 0;
  }
  function stripComments(s) {
    return s.split('\n').map(function (l) {
      for (var i = 0; i < l.length; i++) {
        if (l[i] === '\\') { i++; continue; }
        if (l[i] === '%') return l.slice(0, i);
      }
      return l;
    }).join('\n');
  }
  function tidy(s) {
    return String(s || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();
  }

  // ------------------------------------------------------------------ TeX
  // simple user macros: \newcommand{\R}{\mathbb{R}}, \def\N{\mathbb N}, \newcommand{\abs}[1]{\left|#1\right|}
  function collectMacros(src) {
    var macros = {}, re = /\\(?:re)?newcommand\*?\s*\{?\\([A-Za-z]+)\}?\s*(?:\[(\d)\])?\s*\{/g, m;
    while ((m = re.exec(src))) {
      var g = readGroup(src, re.lastIndex - 1);
      if (g) { macros[m[1]] = { n: Number(m[2] || 0), body: g[0] }; re.lastIndex = g[1]; }
    }
    var re2 = /\\def\\([A-Za-z]+)\s*((?:#\d)*)\s*\{/g;
    while ((m = re2.exec(src))) {
      var g2 = readGroup(src, re2.lastIndex - 1);
      if (g2) { macros[m[1]] = { n: (m[2].match(/#/g) || []).length, body: g2[0] }; re2.lastIndex = g2[1]; }
    }
    return macros;
  }
  // well-known contest-file macros, mapped to the book's notation
  var KNOWN = {
    R: '\\mathbb{R}', N: '\\mathbb{N}', Z: '\\mathbb{Z}', Q: '\\mathbb{Q}', C: '\\mathbb{C}',
    RR: '\\mathbb{R}', NN: '\\mathbb{N}', ZZ: '\\mathbb{Z}', QQ: '\\mathbb{Q}', CC: '\\mathbb{C}',
    leq: '\\le', geq: '\\ge', leqslant: '\\le', geqslant: '\\ge', neq: '\\ne',
  };
  function expandMacros(s, macros) {
    var names = Object.keys(macros).sort(function (a, b) { return b.length - a.length; });
    for (var pass = 0; pass < 3; pass++) {
      var changed = false;
      names.forEach(function (name) {
        var mac = macros[name], re = new RegExp('\\\\' + name + '(?![A-Za-z])', 'g'), out = '', last = 0, m;
        while ((m = re.exec(s))) {
          var at = re.lastIndex, args = [];
          for (var k = 0; k < mac.n; k++) {
            while (s[at] === ' ') at++;
            if (s[at] === '{') { var g = readGroup(s, at); if (!g) break; args.push(g[0]); at = g[1]; }
            else { args.push(s[at] || ''); at++; }
          }
          var body = mac.body.replace(/#(\d)/g, function (_, d) { return args[Number(d) - 1] || ''; });
          out += s.slice(last, m.index) + body;
          last = at; re.lastIndex = at; changed = true;
        }
        s = out + s.slice(last);
      });
      if (!changed) break;
    }
    return s;
  }
  function houseStyleTex(s) {
    s = s
      .replace(/\$\$([\s\S]+?)\$\$/g, function (_, m) { return '\n\\[' + m.trim() + '\\]\n'; })
      .replace(/\\\(([\s\S]+?)\\\)/g, function (_, m) { return '$' + m.trim() + '$'; })
      .replace(/\\begin\{(equation\*|displaymath)\}([\s\S]*?)\\end\{\1\}/g, function (_, e, m) { return '\n\\[' + m.trim() + '\\]\n'; })
      .replace(/\\begin\{equation\}([\s\S]*?)\\end\{equation\}/g, function (_, m) { return '\n\\[' + m.replace(/\\label\{[^}]*\}/g, '').trim() + '\\]\n'; })
      .replace(/\\(?:noindent|medskip|bigskip|smallskip|newpage|clearpage|pagebreak|hfill|vfill|centering|par)\b\s*/g, ' ')
      .replace(/\\(?:vspace|hspace)\*?\{[^}]*\}/g, ' ')
      // a heading between two problems ("Hari Kedua") is not part of the problem above it
      .replace(/\\(?:sub)*section\*?\{[^}]*\}/g, ' ')
      .replace(/\\mathbb\s*([A-Za-z])(?![A-Za-z{])/g, '\\mathbb{$1}')
      .replace(/\\(leq|leqslant)(?![A-Za-z])/g, '\\le').replace(/\\(geq|geqslant)(?![A-Za-z])/g, '\\ge')
      .replace(/\\neq(?![A-Za-z])/g, '\\ne')
      .replace(/\\textup\{\(([a-z])\)\}/g, '($1)')
      .replace(/\(\s*\d+\s*(?:points?|poin|marks?)\s*\)/gi, '');
    // empty boxes to fill in (\framebox, \fbox, \makebox): KaTeX draws \boxed, in math only
    s = s.replace(/\\(?:framebox|fbox|makebox)(?:\[[^\]]*\])*\{/g, '\\boxed{');
    s = s.split(/(\$[^$]*\$|\\\[[\s\S]*?\\\])/).map(function (seg, i) {
      if (i % 2) return seg;
      return seg.replace(/\\boxed\{/g, '\u0001').replace(/\u0001((?:[^{}]|\{[^{}]*\})*)\}/g, '$\\boxed{$1}$')
        // ½ and friends in text
        .replace(/(\d)?([½⅓⅔¼¾])/g, function (_, d, f) { return '$' + (d || '') + { '½': '\\frac12', '⅓': '\\frac13', '⅔': '\\frac23', '¼': '\\frac14', '¾': '\\frac34' }[f] + '$'; });
    }).join('');
    return tidy(s);
  }
  function envBodies(src, names) {
    // top-level occurrences of any env in names, in order: [{ name, body, start, end }]
    var out = [], re = new RegExp('\\\\begin\\{(' + names.join('|') + ')\\}(\\[[^\\]]*\\])?', 'g'), m;
    while ((m = re.exec(src))) {
      var endTag = '\\end{' + m[1] + '}';
      var depth = 1, at = re.lastIndex, open = '\\begin{' + m[1] + '}';
      while (depth > 0) {
        var nb = src.indexOf(open, at), ne = src.indexOf(endTag, at);
        if (ne < 0) { at = -1; break; }
        if (nb >= 0 && nb < ne) { depth++; at = nb + open.length; } else { depth--; at = ne + endTag.length; }
      }
      if (at < 0) break;
      out.push({ name: m[1], opt: m[2] ? m[2].slice(1, -1) : '', body: src.slice(re.lastIndex, at - endTag.length), start: m.index, end: at });
      re.lastIndex = at;
    }
    return out;
  }
  var PROB_ENVS = ['problem', 'soal', 'prob', 'exercise', 'question', 'pr', 'masalah'];
  var SOL_ENVS = ['solution', 'sol', 'proof', 'penyelesaian', 'solusi', 'jawab', 'answer'];
  var HINT_CMDS = ['hint', 'petunjuk'];

  function fromTex(text) {
    var notes = [];
    var src = text.replace(/\r\n?/g, '\n');
    var macros = collectMacros(src);
    var docStart = src.indexOf('\\begin{document}');
    var body = docStart >= 0 ? src.slice(docStart + 16, src.indexOf('\\end{document}') > 0 ? src.indexOf('\\end{document}') : undefined) : src;
    body = uncommentPictures(body);
    body = stripComments(body);
    Object.keys(KNOWN).forEach(function (k) { if (!macros[k]) macros[k] = { n: 0, body: KNOWN[k] }; });
    body = expandMacros(body, macros);
    body = body.replace(/\\(?:maketitle|tableofcontents)\b/g, '').replace(/\\(?:title|author|date)\{[^}]*\}/g, '');

    function itemsOf(body) {
      var items = [];
      var envs = envBodies(body, PROB_ENVS.concat(SOL_ENVS));
      if (envs.some(function (e) { return PROB_ENVS.indexOf(e.name) >= 0; })) {
        envs.forEach(function (e) {
          if (PROB_ENVS.indexOf(e.name) >= 0) items.push({ statement: e.body, solution: '', nomor: (/\d+|[ACGN]\d+/.exec(e.opt) || [null])[0] });
          else if (items.length) items[items.length - 1].solution += (items[items.length - 1].solution ? '\n\n' : '') + e.body;
        });
        notes.push('dipisah menurut lingkungan \\begin{' + envs[0].name + '}');
      } else {
        var lists = envBodies(body, ['enumerate']);
        var heads = /\\(?:section|subsection|subsubsection|paragraph)\*?\{\s*(?:Problem|Soal|Question|Masalah)\s*(?:No\.?\s*)?([A-Z]?\d+)[^}]*\}|\\textbf\{\s*(?:Problem|Soal)\s*([A-Z]?\d+)\.?\s*\}/g;
        if (heads.test(body)) {
          heads.lastIndex = 0;
          var marks = [], m;
          while ((m = heads.exec(body))) marks.push({ at: m.index, end: heads.lastIndex, nomor: m[1] || m[2] });
          marks.forEach(function (mk, i) {
            var chunk = body.slice(mk.end, i + 1 < marks.length ? marks[i + 1].at : body.length);
            var sp = splitSolution(chunk);
            items.push({ statement: sp.statement, solution: sp.solution, nomor: mk.nomor });
          });
          notes.push('dipisah menurut judul "Problem N" / "Soal N"');
        } else if (lists.length) {
          // every numbered list in order ("Section A" 1-12, "Section B" 13-15), numbering going on
          // from list to list unless a list says [start=N]; a short list before the main one
          // (instructions for the paper) is not a problem list
          var big = lists.slice().sort(function (a, b) { return b.body.length - a.body.length; })[0];
          var no = 0;
          lists.forEach(function (l) {
            if (l.start < big.start && l.body.length < big.body.length * 0.2) return;
            var st = /start\s*=\s*(\d+)/.exec(l.opt);
            if (st) no = Number(st[1]) - 1;
            topLevelItems(l.body).forEach(function (it) { var sp = splitSolution(it); no++; items.push({ statement: sp.statement, solution: sp.solution, nomor: String(no) }); });
          });
          notes.push('dipisah menurut \\item di daftar bernomor');
        } else {
          // no structure: fall back to the plain-text splitter on the TeX body
          return null;
        }
      }
      return items;
    }
    // several rounds in one file (\section*{... Individual Contest}, \section*{... Team Contest}):
    // each section's problems keep their own year, round and individual/team
    var items = [];
    var parts = sectionsOf(body);
    if (parts.length >= 2) {
      parts.forEach(function (sc) {
        var its = itemsOf(sc.body);
        if (!its || !its.length) return;
        var info = sectionInfo(sc.title);
        its.forEach(function (it) { it.section = info; items.push(it); });
      });
      if (items.length) notes.push(parts.length + ' bagian (\\section) dibaca terpisah');
    }
    if (!items.length) {
      var all = itemsOf(body);
      if (!all) return fromText(body, { tex: true });
      items = all;
    }
    var problems = items.map(function (it) {
      var hints = [];
      var st = it.statement;
      HINT_CMDS.forEach(function (c) {
        var re = new RegExp('\\\\' + c + '\\s*\\{', 'g'), mm;
        while ((mm = re.exec(st))) {
          var g = readGroup(st, re.lastIndex - 1);
          if (!g) break;
          hints.push(houseStyleTex(g[0]));
          st = st.slice(0, mm.index) + st.slice(g[1]);
          re.lastIndex = mm.index;
        }
      });
      var fin = finish({ nomor: it.nomor, statement: houseStyleTex(st), solution: houseStyleTex(it.solution), hints: hints, original: it.statement.trim() + (it.solution ? '\n\n--- solusi ---\n' + it.solution.trim() : ''), tex: true });
      if (it.section) fin.section = it.section;
      return fin;
    });
    return { problems: problems, notes: notes.filter(function (n, i) { return notes.indexOf(n) === i; }) };
  }
  // \section headings that name a round (not "Problem 3"), with the text under each
  function sectionsOf(body) {
    var re = /\\section\*?\s*\{/g, m, out = [];
    while ((m = re.exec(body))) {
      var g = readGroup(body, re.lastIndex - 1);
      if (!g) break;
      var title = g[0].replace(/\\[a-zA-Z]+\s*/g, ' ').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
      if (/^(?:Problem|Soal|Question|Masalah)\s*(?:No\.?\s*)?[A-Z]?\d+\b/i.test(title)) return [];
      out.push({ title: title, at: m.index, start: g[1] });
      re.lastIndex = g[1];
    }
    return out.map(function (x, i) { return { title: x.title, body: body.slice(x.start, i + 1 < out.length ? out[i + 1].at : body.length) }; });
  }
  function sectionInfo(title) {
    var so = sectionOf(title) || {};
    var y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(title);
    var b = so.babak;
    if (!b) { var bk = /\b(penyisihan|semi ?final|final|hari (?:1|2)|day [12])\b/i.exec(title); if (bk) b = /semi/i.test(bk[1]) ? 'Semifinal' : /day/i.test(bk[1]) ? 'Hari ' + bk[1].slice(-1) : bk[1].charAt(0).toUpperCase() + bk[1].slice(1).toLowerCase(); }
    return { tahun: so.tahun || (y ? Number(y[1]) : null), babak: b || null, bagian: so.bagian || null, peserta: pesertaOf(title), judul: title };
  }
  // a picture left in comments ("% \\begin{tikzpicture}" ... "% \\end{tikzpicture}", as some
  // exporters write them) is still the problem's picture: take it out of the comments
  function uncommentPictures(src) {
    return src.replace(/^[ \t]*%[ \t]?\\begin\{tikzpicture\}[\s\S]*?^[ \t]*%[ \t]?\\end\{tikzpicture\}[^\n]*$/gm, function (block) {
      var code = block.split('\n').map(function (l) { return l.replace(/^[ \t]*%[ \t]?/, ''); }).filter(function (l) { return l.trim(); }).join('\n');
      return '\\begin{center}\n' + code + '\n\\end{center}';
    });
  }
  function topLevelItems(list) {
    var out = [], depth = 0, cur = null, re = /\\begin\{(?:enumerate|itemize)\}|\\end\{(?:enumerate|itemize)\}|\\item\b(\[[^\]]*\])?/g, m, last = 0;
    while ((m = re.exec(list))) {
      if (m[0].indexOf('\\begin') === 0) depth++;
      else if (m[0].indexOf('\\end') === 0) depth--;
      else if (depth === 0) {
        if (cur !== null) out.push(list.slice(cur, m.index));
        cur = re.lastIndex;
      }
      last = re.lastIndex;
    }
    if (cur !== null) out.push(list.slice(cur));
    return out.map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function splitSolution(chunk) {
    var m = /\n\s*(?:\\(?:textbf|textit|emph|paragraph)\*?\{\s*)?(Solution|Solusi|Penyelesaian|Jawab(?:an)?|Proof|Bukti)(?![A-Za-z])\s*[.:]?\s*\}?\s*[.:]?/i.exec('\n' + chunk);
    if (!m) return { statement: chunk.trim(), solution: '' };
    var at = m.index - 1 < 0 ? 0 : m.index - 1;
    return { statement: chunk.slice(0, at).trim(), solution: chunk.slice(at + m[0].length - 1).trim() };
  }

  // ------------------------------------------------------------------ plain text (PDF, pasted)
  var UNI = {
    '≤': '\\le ', '⩽': '\\le ', '≥': '\\ge ', '⩾': '\\ge ', '≠': '\\ne ', '×': '\\times ', '·': '\\cdot ', '⋅': '\\cdot ', '÷': '\\div ',
    '∠': '\\angle ', '△': '\\triangle ', '∆': '\\triangle ', 'π': '\\pi ', '∞': '\\infty ', '∈': '\\in ', '∉': '\\notin ', '∑': '\\sum ', '∏': '\\prod ',
    '≡': '\\equiv ', '⌊': '\\lfloor ', '⌋': '\\rfloor ', '⌈': '\\lceil ', '⌉': '\\rceil ', '∩': '\\cap ', '∪': '\\cup ', '⊂': '\\subset ', '⊆': '\\subseteq ',
    '→': '\\to ', '∀': '\\forall ', '∃': '\\exists ', '±': '\\pm ', '∓': '\\mp ', '…': '\\dots ', '⋯': '\\cdots ', '∥': '\\parallel ', '⊥': '\\perp ',
    '∼': '\\sim ', '≅': '\\cong ', '≈': '\\approx ', '∣': '\\mid ', '∘': '\\circ ', '−': '-', '–': '-', '′': "'", 'ℝ': '\\mathbb{R}', 'ℕ': '\\mathbb{N}',
    'ℤ': '\\mathbb{Z}', 'ℚ': '\\mathbb{Q}', 'ℂ': '\\mathbb{C}', '∅': '\\emptyset ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ', '√': '\\sqrt ',
    'α': '\\alpha ', 'β': '\\beta ', 'γ': '\\gamma ', 'δ': '\\delta ', 'ε': '\\varepsilon ', 'θ': '\\theta ', 'λ': '\\lambda ', 'μ': '\\mu ',
    'σ': '\\sigma ', 'τ': '\\tau ', 'φ': '\\varphi ', 'ϕ': '\\varphi ', 'ω': '\\omega ', 'Γ': '\\Gamma ', 'Δ': '\\Delta ', 'Ω': '\\Omega ', 'ρ': '\\rho ', 'ψ': '\\psi ', 'χ': '\\chi ', 'ξ': '\\xi ', 'η': '\\eta ', 'ζ': '\\zeta ', 'κ': '\\kappa ', 'ν': '\\nu ',
  };
  var SUP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n', '⁺': '+', '⁻': '-', 'ᵏ': 'k', 'ˣ': 'x' };
  var SUB = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n', 'ᵢ': 'i', 'ₖ': 'k' };

  function unicodeToTex(s) {
    s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹ⁿ⁺⁻ᵏˣ]+/g, function (m) { var t = m.split('').map(function (c) { return SUP[c]; }).join(''); return t.length > 1 ? '^{' + t + '}' : '^' + t; });
    s = s.replace(/[₀₁₂₃₄₅₆₇₈₉ₙᵢₖ]+/g, function (m) { var t = m.split('').map(function (c) { return SUB[c]; }).join(''); return t.length > 1 ? '_{' + t + '}' : '_' + t; });
    s = s.replace(/°/g, '^\\circ ');
    s = s.replace(/√\s*\(([^()]*)\)/g, '\\sqrt{$1}').replace(/√\s*([A-Za-z0-9]+)/g, '\\sqrt{$1}');
    return s.replace(/[\s\S]/g, function (c) { return UNI[c] !== undefined ? UNI[c] : c; });
  }

  // Words that are never math, so "a" in "a triangle" stays text.
  var STOP = { a: 1, i: 1, an: 1, di: 1, ke: 1, of: 1, is: 1, in: 1, on: 1, at: 1, to: 1, be: 1, by: 1, or: 1, if: 1, it: 1, as: 1, no: 1 };
  // is this token (no spaces) math?
  function mathy(tok, english) {
    if (/^\([A-E]\)$/.test(tok)) return false; // multiple-choice labels stay text
    var core = tok.replace(/^[(\[{"“]+|[)\]}"”.,;:!?]+$/g, '');
    if (!core) return false;
    if (/\\[A-Za-z]+|[=<>^_+*\/|]|\d/.test(core)) return true;
    if (/[()]/.test(tok) && /^[A-Za-z0-9]{1,4}$/.test(tok.replace(/[()\[\],.;:]/g, ''))) return true; // f(x, y), (a,
    if (/^[A-Z]{2,4}$/.test(core)) return !/^(OSN|OSK|OSP|IMO|AMC|AIME|ISL|USA|USAMO|MO|TST|SMA|SMP|II|III|IV|VI|VII|OK|IF|IT|IS|ON|OF|THE|AND|NOT)$/.test(core);
    if (/^[A-Z]$/.test(core)) return !(english && core === 'I');
    if (/^[a-z]$/.test(core)) return !STOP[core] || (core === 'a' && !english);
    if (/^[a-zA-Z]'+$/.test(core)) return true;
    if (/^[a-z]\([a-z0-9,\s]*\)$/.test(core)) return true; // f(x)
    if (/^[(\[][^ ]*[)\]]$/.test(core) && /[a-z0-9]/i.test(core) && core.length <= 12) return true; // (x,y)
    return false;
  }
  // wrap runs of math tokens of a line in $...$
  function wrapMath(line, english) {
    // formulas already marked (TeX input, or the PDF reader): only look at the text between them
    if (/\$|\\\[/.test(line)) {
      var segs = line.split(/(\\\[[\s\S]*?\\\]|\$[^$]*\$)/), any = false;
      var text = segs.map(function (sg) {
        // a formula, blank, or a lone unmatched $ (left as is: wrapping it again never ends)
        if (/^\$[^$]*\$$|^\\\[[\s\S]*\\\]$/.test(sg) || !sg.trim() || sg.indexOf('$') >= 0) return sg;
        var w = wrapMath(sg, english); any = any || w.wrapped; return w.text;
      }).join('');
      return { text: text, wrapped: any };
    }
    var toks = line.split(/(\s+)/), out = [], run = [], wrapped = false;
    function flush() {
      if (!run.length) return;
      // keep trailing spaces and punctuation outside the math
      while (run.length && /^\s+$/.test(run[run.length - 1])) run.pop();
      var text = run.join('');
      var tail = /[.,;:!?]+$/.exec(text);
      var lead = /^[("“]+/.exec(text);
      var core = text.slice(lead && !/^\(/.test(text.replace(/^["“]+/, '')) ? lead[0].length : 0, tail ? text.length - tail[0].length : text.length);
      var pre = text.slice(0, text.indexOf(core));
      out.push(pre + '$' + core.trim() + '$' + (tail ? tail[0] : ''));
      wrapped = true;
      run = [];
    }
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (/^\s+$/.test(t)) { if (run.length) run.push(t); else out.push(t); continue; }
      var next = toks[i + 2] || '';
      var article = english && t === 'A' && /^[a-z]{2,}/.test(next) && !/^(and|or|is|be|to|lies|and)$/.test(next);
      if (!article && mathy(t, english)) run.push(t);
      else {
        var hadSpace = run.length && /^\s+$/.test(run[run.length - 1]);
        flush();
        if (hadSpace) out.push(' ');
        out.push(t);
      }
    }
    flush();
    return { text: out.join('').replace(/\s+\$/g, ' $').replace(/\$\s+([.,;:])/g, '$$$1'), wrapped: wrapped };
  }
  function looksEnglish(s) {
    var t = ' ' + s.toLowerCase() + ' ';
    var en = (t.match(/ (the|of|and|that|is|let|find|prove|such|with|are) /g) || []).length;
    var id = (t.match(/ (yang|dan|adalah|dari|tentukan|misalkan|bilangan|buktikan|sehingga|dengan|untuk) /g) || []).length;
    return en > id;
  }

  // lines from a PDF: drop page furniture, re-join wrapped lines and hyphenation
  function cleanLines(text) {
    var lines = text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\u0000page\n').split('\n');
    var counts = {};
    lines.forEach(function (l) { var k = l.trim(); if (k) counts[k] = (counts[k] || 0) + 1; });
    var pages = (text.match(/\f/g) || []).length + 1;
    return lines.filter(function (l) {
      var k = l.trim();
      if (k === '\u0000page' || /^\[\[(OCR|GEMINI|HALAMAN:.*)\]\]$/.test(k)) return true;
      if (/^(page|halaman)?\s*\d{1,3}(\s*(of|dari)\s*\d+)?$/i.test(k)) return false;      // page numbers
      if (pages > 2 && counts[k] >= Math.max(3, pages * 0.6) && k.length < 80) return false; // running heads
      return true;
    });
  }
  // "A. 6.144   D. 2.048" / "a) 5" lines at the end of a problem -> { lines, choices } or null
  function extractChoices(lines) {
    var OPT = /^\s*\(?([A-Ea-e])\s?[.)]\s*/;
    var first = -1, letters = 'ABCDE';
    for (var i = 0; i < lines.length; i++) {
      var m = OPT.exec(lines[i]);
      if (m && m[1].toUpperCase() === 'A') { first = i; break; }
    }
    if (first < 0) return null;
    var opts = {}, order = [], cur = null, rest = [];
    for (var j = first; j < lines.length; j++) {
      // split "A. x  D. y" into pieces that each start with a letter
      var pieces = lines[j].split(/\s+(?=\(?[A-Ea-e]\s?[.)]\s)/);
      var used = false;
      pieces.forEach(function (pc) {
        var m = OPT.exec(pc);
        var L = m && m[1].toUpperCase();
        if (m && letters.indexOf(L) >= 0 && !(L in opts) && (order.length || L === 'A')) {
          cur = L; order.push(L); opts[L] = pc.slice(m[0].length).trim(); used = true;
        } else if (cur && pc.trim()) { opts[cur] += ' ' + pc.trim(); used = true; }
        else if (pc.trim()) rest.push(pc);
      });
      if (!used && !lines[j].trim()) continue;
    }
    if (order.length < 4) return null;
    // a figure set beside the choices in the PDF lands inside one of them: it belongs to the statement
    order.forEach(function (L) {
      opts[L] = opts[L].replace(/\s*(\[\[GAMBAR(?::[^\]]+)?\]\]|\[\[TIKZ:[A-Za-z0-9+\/=]+\]\])\s*/g, function (_, fig) { rest.push(fig); return ' '; }).trim();
    });
    var list = letters.split('').filter(function (L) { return L in opts; }).map(function (L) { return opts[L]; });
    return { lines: lines.slice(0, first).concat(rest), choices: list };
  }
  // separator headings such as "REVISI SOAL" or "BAGIAN B" are not problem text
  var HEADING = /^\s*[A-Z][A-Z ]{3,40}(?:\s+[IVX\d]+)?\s*$/;
  var NUM_HEAD = /^\s*(?:(?:Problem|Soal|Question|Masalah|Nomor)\s*(?:No\.?\s*)?([A-Z]?\d{1,2})\s*[.:)]?|([1-9]\d?)\s*[.)])(?:\s+|$)/i;

  // Section headings inside one upload: "Soal Babak Penyisihan OMITS 2008", "Soal Tes 2 Pelatnas 1
  // untuk IMO 2022", "First Stage TST Test 2 for Indonesia's IMO 2022 Team" (the English copy),
  // "Solusi Babak Penyisihan ... 2011" (solutions of the problems above), "Soal Isian Singkat" (a part).
  // Each problem takes its year, round and part from the heading above it, so one PDF with
  // several years or rounds becomes several sets instead of one set with -b, -c, -d copies.
  var SEC_START = /^\s*(?:Soal|Naskah|Problems?|Babak|Solusi|Pembahasan|Solutions?|Kunci|Jawaban|(?:First|Second|Third|Final)\s+Stage|Day|Hari|Tes|Test|Olimpiade|Olympiad)\b/i;
  var BABAK = /\b(Penyisihan|Semi\s?-?\s?final|Final|(?:Tes|Test|Day|Hari|Round|Babak|Tahap)\s+([IVX]+|\d{1,2})\b)/i;
  var BAGIAN = /\b(Pilihan\s+Ganda|Isian(?:\s+Singkat)?|Uraian|Essay|Esai|Short\s+Answer|Multiple\s+Choice)\b/i;
  function sectionOf(line) {
    var l = line.replace(/\$|\^\{?th\}?/g, '').replace(/\s+/g, ' ').trim();
    if (l.length > 100 || NUM_HEAD.test(l) && !/^\s*(?:Soal|Problem)\s+(?:Tes|Test|Babak)/i.test(l)) return null;
    if (!SEC_START.test(l) && !(/^[A-Z\s\d'’]+$/.test(l) && /[A-Z]{3}/.test(l))) return null;
    var y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(l) || /['’](\d{2})\b/.exec(l);
    var b = BABAK.exec(l), g = BAGIAN.exec(l);
    var solusi = /\b(Solusi|Pembahasan|Solutions?|Kunci|Jawaban)\b/i.test(l);
    if (!y && !b && !g && !solusi) return null;
    if (!y && !b && !solusi && !/^\s*Soal\b/i.test(l) && !/^[A-Z\s]+$/.test(l)) return null;
    var babak = null;
    if (b) {
      if (b[2]) babak = (/^(Test|Tes)$/i.test(b[1].split(/\s+/)[0]) ? 'Tes' : /^(Day|Hari)$/i.test(b[1].split(/\s+/)[0]) ? 'Hari' : b[1].split(/\s+/)[0].replace(/^\w/, function (c) { return c.toUpperCase(); })) + ' ' + b[2];
      else babak = /semi/i.test(b[1]) ? 'Semifinal' : b[1].charAt(0).toUpperCase() + b[1].slice(1).toLowerCase();
      if (/^Babak \d+$/.test(babak)) babak = babak.slice(6);
    }
    var bagian = g ? (/pilihan|multiple/i.test(g[1]) ? 'Pilihan Ganda' : /isian|short/i.test(g[1]) ? 'Isian' : 'Uraian') : null;
    var tahun = y ? (y[1].length === 2 ? 2000 + Number(y[1]) : Number(y[1])) : null;
    var en = /\b(Test|Problems?|Day|Round|Solutions?|Stage|for|Team)\b/.test(l) && !/\b(Soal|untuk|Babak|Hari|Tes)\b/i.test(l);
    return { tahun: tahun, babak: babak, bagian: bagian, solusi: solusi, en: en, judul: l, partOnly: !y && !b && !solusi };
  }
  // TikZ of a redrawn PDF picture travels as base64 on one line (scripts/pdf2tex.py)
  function fromBase64(b) {
    if (typeof Buffer !== 'undefined') return Buffer.from(b, 'base64').toString('utf8');
    var bin = atob(b), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  // paragraphs: blank line = break; join wrapped lines; fix hyphenation
  function paragraphs(lines) {
    return lines.join('\n').replace(/-\n(?=[a-z])/g, '').replace(/\n[ \t]*\n/g, '\u0000').replace(/\s*\n\s*/g, ' ').split('\u0000').map(function (p) { return p.trim(); }).filter(Boolean).join('\n\n');
  }
  function fromText(text, opts) {
    opts = opts || {};
    var notes = [];
    var lines = opts.tex ? text.split('\n') : cleanLines(text);
    var blocks = [], cur = null, sec = null, nsec = 0, scan = null, gem = false;
    var HEAD_LINE = /^.{0,40}\b(?:Problem|Soal|Question|Nomor)\s+(?:No\.?\s*)?(\d+(?:\.\d+)?)\s*$/i;
    lines.forEach(function (l) {
      // pages read by OCR (scripts/pdf2tex.py): [[OCR]] then [[HALAMAN:<scan of the page>]]
      if (/^\[\[OCR\]\]$/.test(l.trim())) { scan = { page: null }; return; }
      // pages read by Gemini (scripts/lib/gemini.js): every problem touching them is flagged
      if (/^\[\[GEMINI\]\]$/.test(l.trim())) { gem = true; if (cur) cur.gemini = true; return; }
      var hm = /^\[\[HALAMAN:([^\]]+)\]\]$/.exec(l.trim());
      if (hm) { scan = { page: hm[1] }; if (cur) cur.scans = (cur.scans || []).concat(hm[1]); return; }
      if (l === '\u0000page') { scan = null; gem = false; return; }
      var sc = opts.tex ? null : sectionOf(l);
      if (sc) {
        // "Soal Isian Singkat" inside a round: a new part of the same round
        if (sc.partOnly && sec) sc = Object.assign({}, sec, { bagian: sc.bagian, judul: sec.judul.split(' · ')[0] + ' · ' + sc.judul, partOnly: false, induk: sec.induk || sec });
        else if (sc.partOnly) sc.partOnly = false;
        sc.n = nsec++;
        sec = sc;
        cur = null;
        return;
      }
      if (!opts.tex && HEADING.test(l) && l.trim().split(/\s+/).length >= 2 && !/^[A-E]\s/.test(l.trim())) { if (cur) cur.lines.push(''); return; }
      var h = HEAD_LINE.exec(l);
      if (h) { cur = { nomor: h[1].split('.').pop(), lines: [], sec: sec, scans: scan ? [scan.page] : null, gemini: gem }; blocks.push(cur); return; }
      var m = NUM_HEAD.exec(l);
      if (m && (!cur || /[.?!:$)\]]\s*$/.test(cur.lines.join(' ').trim()) || cur.lines.join('').length > 40)) {
        cur = { nomor: (m[1] || m[2]).toUpperCase(), lines: [l.slice(m[0].length)], sec: sec, scans: scan ? [scan.page] : null, gemini: gem };
        blocks.push(cur);
      } else if (cur) cur.lines.push(l);
      else if (l.trim()) (blocks.pre = blocks.pre || []).push(l);
    });
    // solutions and English copies join the problem they belong to
    var secKey = function (x) { return x ? [x.tahun, x.babak, x.bagian].join('|') : ''; };
    var kept = [];
    blocks.forEach(function (b) {
      var sc = b.sec;
      if (sc && (sc.solusi || sc.en)) {
        // the problem with this number in the latest matching section before this one
        var target = null;
        for (var i = kept.length - 1; i >= 0; i--) {
          var k = kept[i];
          if (k.nomor !== b.nomor || !k.sec || k.sec.solusi || k.sec.en) continue;
          if (secKey(k.sec) === secKey(sc) || (sc.solusi && (!sc.tahun || sc.tahun === k.sec.tahun) && (!sc.babak || sc.babak === k.sec.babak))) { target = k; break; }
          if (sc.en && (!sc.tahun || sc.tahun === k.sec.tahun) && sc.babak === k.sec.babak && sc.bagian === k.sec.bagian) { target = k; break; }
        }
        if (target) {
          if (sc.solusi) target.solLines = (target.solLines || []).concat(b.lines);
          else target.enLines = b.lines;
          return;
        }
      }
      kept.push(b);
    });
    // a section heading without a year ("Soal Babak Penyisihan 7th OMITS"): contests often use their
    // year in the problems ("suku ke-2013"), so the year written most often there is a good guess
    // (still flagged "tahun" for the reviewer)
    var lastYear = 0, lastGuess = null;
    kept.forEach(function (b) {
      var sc = b.sec;
      if (!sc) return;
      if (!sc.tahun && sc.induk && sc.induk.tahun) { sc.tahun = sc.induk.tahun; sc.tahunTebakan = sc.induk.tahunTebakan; }
      if (sc.tahun) { lastYear = Math.max(lastYear, sc.tahun); if (!sc.tahunTebakan) lastGuess = null; return; }
      if (sc.tebakan !== undefined) return;
      var count = {};
      kept.filter(function (x) { return x.sec === sc; }).forEach(function (x) {
        var seen = {};
        (x.lines.join(' ').match(/\b20[0-4]\d\b/g) || []).forEach(function (y) { if (!seen[y]) { seen[y] = 1; count[y] = (count[y] || 0) + 1; } });
      });
      var best = Object.keys(count).sort(function (a, c) { return count[c] - count[a]; })[0];
      sc.tebakan = best && count[best] >= 2 && Number(best) > lastYear ? Number(best) : null;
      if (sc.tebakan) { sc.tahun = sc.tebakan; sc.tahunTebakan = true; lastYear = sc.tahun; lastGuess = sc.tahun; }
      else if (lastGuess) { sc.tahun = lastGuess; sc.tahunTebakan = true; }  // the next round of the same edition
    });
    var nsplit = blocks.length - kept.length;
    var pre = blocks.pre;
    blocks = kept;
    blocks.pre = pre;
    if (nsplit) notes.push(nsplit + ' blok digabung ke soalnya (versi Inggris atau solusi)');
    var secs = {};
    blocks.forEach(function (b) { if (b.sec) secs[b.sec.n] = b.sec; });
    if (Object.keys(secs).length > 1) notes.push('dibagi menurut judul bagian: ' + Object.keys(secs).map(function (k) { return secs[k].judul; }).join(' · '));
    if (!blocks.length) {
      notes.push('tidak ada nomor soal yang dikenali: seluruh teks dijadikan satu draf');
      blocks.push({ nomor: null, lines: lines });
    } else notes.push('dipisah menurut nomor soal di awal baris (' + blocks.length + ' soal)');
    var english = looksEnglish(text);
    var problems = blocks.map(function (b) {
      // multiple choice: lines "A. ..." to "E. ..." (several may share a line) become \choices
      var ch = opts.tex ? null : extractChoices(b.lines);
      if (ch) b = { nomor: b.nomor, lines: ch.lines, choices: ch.choices, original: b.lines, sec: b.sec, solLines: b.solLines, enLines: b.enLines, scans: b.scans, gemini: b.gemini };
      // paragraphs: blank line = break; join wrapped lines; fix hyphenation
      var raw = paragraphs(b.lines);
      var hints = [];
      // a discussion link (e.g. an AoPS thread) inside the problem goes to sumber.diskusi
      var diskusi = '';
      raw = raw.replace(/(?:(?:AoPS|Diskusi|Discussion)\s*:\s*)?(https?:\/\/(?:www\.)?artofproblemsolving\.com\/\S+)/gi, function (_, u) { if (!diskusi) diskusi = u.replace(/[).,;]+$/, ''); return ' '; }).trim();
      raw = raw.replace(/(?:^|\s)(?:Hint|Petunjuk)\s*\d*\s*[:.]\s*([\s\S]*?)(?=\s(?:Hint|Petunjuk)\s*\d*\s*[:.]|\n\n|$)/gi, function (_, h) { hints.push(h.trim()); return ' '; }).trim();
      var am = /\s(?:Answer|Jawaban|Jawab)\s*:\s*([^\n]+)$/i.exec(raw);
      var answer = '';
      if (am) { answer = am[1].trim(); raw = raw.slice(0, am.index).trim(); }
      var sp = splitSolution(raw);
      var conv = function (s) {
        if (opts.tex) return { text: houseStyleTex(s), wrapped: false };
        var any = false;
        // display formulas ($$...$$ from Gemini or TeX) stay whole, on their own line
        s = s.replace(/\$\$([\s\S]+?)\$\$/g, function (_, f) { return '\\[' + f.trim() + '\\]'; });
        var t = s.split('\n').map(function (para) { var w = wrapMath(unicodeToTex(para), english); any = any || w.wrapped; return w.text; }).join('\n');
        return { text: tidy(t.replace(/\$\s*\$/g, ' ')), wrapped: any };
      };
      // pictures cut out of a PDF by scripts/pdf2tex.py: [[GAMBAR:path]] -> \includegraphics
      var pics = [];
      var conv0 = conv;
      conv = function (x) {
        var parts = String(x).split(/(\[\[GAMBAR(?::[^\]]+)?\]\]|\[\[TIKZ:[A-Za-z0-9+\/=]+\]\])/);
        var res = { text: '', wrapped: false };
        parts.forEach(function (pt) {
          var tk = /^\[\[TIKZ:([A-Za-z0-9+\/=]+)\]\]$/.exec(pt);
          if (tk) { pics.push('tikz'); res.text += '\n\n\\begin{center}\n' + fromBase64(tk[1]) + '\n\\end{center}\n\n'; return; }
          var g = /^\[\[GAMBAR(?::([^\]]+))?\]\]$/.exec(pt);
          if (g) { pics.push(g[1] || ''); // an SVG copied from the PDF keeps its printed size; a PNG fills 60% of the line
          res.text += g[1] ? '\n\n\\includegraphics' + (/\.svg$/i.test(g[1]) ? '' : '[width=0.6\\linewidth]') + '{' + g[1] + '}\n\n' : ''; return; }
          if (!pt.trim()) { res.text += pt; return; }
          var c = conv0(pt); res.text += c.text; res.wrapped = res.wrapped || c.wrapped;
        });
        res.text = res.text.replace(/\n{3,}/g, '\n\n').trim();
        return res;
      };
      if (b.solLines) sp.solution = (sp.solution ? sp.solution + '\n\n' : '') + paragraphs(b.solLines);
      var st = conv(sp.statement), so = conv(sp.solution);
      var fin = finish({ nomor: b.nomor, statement: st.text, solution: so.text, hints: hints.map(function (h) { return conv(h).text; }), original: b.lines.join('\n').trim(), rumus: st.wrapped || so.wrapped, tex: !!opts.tex });
      fin.original = fin.original.replace(/\[\[TIKZ:[^\]]+\]\]/g, '[gambar vektor: digambar ulang sebagai TikZ]');
      if (b.sec) fin.section = { tahun: b.sec.tahun, babak: b.sec.babak, bagian: b.sec.bagian, judul: b.sec.judul };
      if (b.sec && (!b.sec.tahun || b.sec.tahunTebakan)) fin.flags.push('tahun');
      if (b.gemini) fin.flags.push('gemini');
      if (b.scans) {
        if (!b.gemini) fin.flags.push('ocr');
        var pages = b.scans.filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; });
        if (pages.length) fin.original = pages.map(function (x) { return '[[HALAMAN:' + x + ']]'; }).join('\n') + '\n' + fin.original;
      }
      if (b.enLines) {
        var ech = extractChoices(b.enLines);
        var et = conv(paragraphs(ech ? ech.lines : b.enLines)).text;
        if (ech) et = et.replace(/\s+$/, '') + '\n\n\\choices' + ech.choices.map(function (c) { return '{' + (c.trim() ? conv(c).text : '') + '}'; }).join('');
        fin.english = et;
        fin.original += '\n\n--- English ---\n' + b.enLines.join('\n').trim();
      }
      if (pics.length && fin.flags.indexOf('gambar') < 0) fin.flags.push('gambar');
      if (diskusi) fin.diskusi = diskusi;
      if (b.choices) {
        var cs = b.choices.map(function (c) { return c.trim() ? conv(c).text : ''; });
        fin.statement = fin.statement.replace(/\s+$/, '') + '\n\n\\choices' + cs.map(function (c) { return '{' + c + '}'; }).join('');
        fin.original = (b.original || b.lines).join('\n').trim();
        if (cs.some(function (c) { return !c.trim(); })) fin.flags.push('pilihan');
        fin.flags = fin.flags.filter(function (f, i, a) { return a.indexOf(f) === i; });
      }
      if (answer) fin.answer = opts.tex ? answer : wrapMath(unicodeToTex(answer), english).text.replace(/^\$(.*)\$\.?$/, '$1');
      return fin;
    });
    return { problems: problems, notes: notes };
  }

  // flags and choices for one draft
  function finish(p) {
    var flags = [];
    if (p.rumus) flags.push('rumus');
    var plain = p.statement.replace(/\$[^$]*\$/g, ' x ');
    // a picture is mentioned but none came along (a TikZ picture needs no check: it was compiled)
    if (/(gambar|figure|diagram|pictured|shown below|di bawah ini|berikut ini)/i.test(plain) && !/\\begin\{tikzpicture\}|\\includegraphics/.test(p.statement)) flags.push('gambar');
    if (p.statement.replace(/\s/g, '').length < 25) flags.push('pendek');
    if (!balanced(p.statement) || !balanced(p.solution)) flags.push('kurung');
    if (/\\(?!(?:frac|dfrac|tfrac|sqrt|le|ge|ne|cdot|times|div|angle|triangle|pi|infty|in|notin|sum|prod|equiv|pmod|bmod|mod|lfloor|rfloor|lceil|rceil|cap|cup|subset|subseteq|to|forall|exists|pm|mp|dots|ldots|cdots|parallel|perp|sim|cong|approx|mid|nmid|circ|mathbb|mathrm|text|textbf|textit|emph|left|right|big|Big|alpha|beta|gamma|delta|varepsilon|epsilon|theta|lambda|mu|sigma|tau|varphi|phi|omega|Gamma|Delta|Omega|rho|psi|chi|xi|eta|zeta|kappa|nu|emptyset|Rightarrow|Leftrightarrow|implies|iff|overline|underline|binom|gcd|lcm|log|ln|sin|cos|tan|max|min|operatorname|quad|qquad|item|begin|end|label|ref|cdotp|vdots|ddots|hat|bar|vec|dot|ell|prime|neq|leq|geq|over|choose|displaystyle|tfrac|boxed|square|blacksquare|qed|not|setminus|times|oplus|otimes|Box|lvert|rvert|lVert|rVert|langle|rangle|backslash|mathcal|mathfrak|mathbf|textrm|hline|hfill|qquad|par|choices|hint|phantom|vphantom|hphantom|dfrac|widehat|overrightarrow|overleftrightarrow|cdotp|lt|gt|leqslant|geqslant|nleq|ngeq|varnothing|triangleq|measuredangle|square|aligned|\\|,|;|!|\{|\}|\[|\]|\(|\)|\s))[A-Za-z]+/.test((p.statement + p.solution).replace(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g, ''))) flags.push('makro');
    if (/\(A\)[\s\S]*\(B\)[\s\S]*\(C\)[\s\S]*\(D\)/.test(p.statement)) flags.push('pilihan');
    var answer = '';
    var am = /(?:^|\n)\s*(?:Answer|Jawaban)\s*[:.]\s*(.+)$/i.exec(p.solution);
    if (am) answer = am[1].trim();
    return { nomor: p.nomor, statement: p.statement, hints: p.hints || [], solution: p.solution, answer: answer, flags: flags, original: p.original };
  }

  function convert(input) {
    // text copied from a chat answer: drop the ```latex fences around each code block
    input = Object.assign({}, input, { text: String(input.text || '').replace(/^[ \t]*```[a-zA-Z]*[ \t]*$/gm, '') });
    var kind = input.kind || (/\.tex$/i.test(input.name || '') || /\\begin\{|\\documentclass|\\item\b/.test(input.text) ? 'tex' : 'text');
    var res = kind === 'tex' ? fromTex(input.text) : fromText(input.text);
    res.kind = kind;
    // "... Individual Contest" / "... Team Contest" in the title: used when the source sheet says neither
    var ps = pesertaOf(guessSheet('', input.text).judul || '');
    if (ps) res.peserta = ps;
    return res;
  }

  // id for a draft: "<kompetisi>-<tahun>-<babak>-<nomor>"
  // individual and team contests of one competition are told apart by "peserta"
  var PESERTA = { individu: 'Individu', beregu: 'Beregu' };
  function pesertaOf(text) {
    var l = String(text || '');
    if (/\b(team|beregu|kelompok|group|relay)\b/i.test(l) || /\btim\b/i.test(l)) return 'beregu';
    if (/\b(individual|individu|perorangan|perseorangan)\b/i.test(l)) return 'individu';
    return null;
  }
  function draftId(sheet, nomor, k, slug) {
    var parts = [sheet.kompetisi || sheet.label || 'soal', sheet.tahun, sheet.babak, sheet.peserta, nomor || String(k + 1)].filter(function (x) { return x !== undefined && x !== null && x !== ''; });
    return slug(parts.join('-'));
  }
  // label shown on the site: "IMO 2019/1", "AIME 2020 I/7"
  function draftLabel(sheet, nomor, k) {
    var head = [sheet.kompetisi, sheet.tahun, sheet.babak, PESERTA[sheet.peserta] || sheet.peserta].filter(Boolean).join(' ');
    return (head || 'Soal') + (head ? '/' : ' ') + (nomor || k + 1);
  }

  // words of a statement, for duplicate checks
  function words(s) {
    return String(s || '').toLowerCase().replace(/\\[a-z]+/g, ' ').replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ').trim().split(' ').filter(function (w) { return w.length > 1; });
  }
  function similarity(a, b) {
    var A = {}, B = {}, inter = 0, n = 0;
    words(a).forEach(function (w) { A[w] = 1; });
    words(b).forEach(function (w) { B[w] = 1; });
    Object.keys(A).forEach(function (w) { n++; if (B[w]) inter++; });
    Object.keys(B).forEach(function (w) { if (!A[w]) n++; });
    return n ? inter / n : 0;
  }

  // Conversion results + the batch's source sheet -> bank problems with status "tinjau".
  //   opts: { batch, today, existing: [{ id, statement }], slug }
  function makeDrafts(results, sheet, opts) {
    var ids = {};
    (opts.existing || []).forEach(function (e) { ids[e.id] = 1; });
    var drafts = [], k = 0;
    results.forEach(function (res) {
      res.problems.forEach(function (p) {
        var sheet0 = sheet;
        var sec = p.section || {};
        var sh = Object.assign({}, sheet0, !sheet0.peserta && res.peserta ? { peserta: res.peserta } : {}, sec.tahun ? { tahun: sec.tahun } : {}, sec.babak ? { babak: sec.babak } : {}, sec.peserta ? { peserta: sec.peserta } : {});
        var nomor = p.nomor ? (sec.bagian ? sec.bagian.split(' ')[0] + ' ' + p.nomor : p.nomor) : p.nomor;
        var id = draftId(sh, nomor, k, opts.slug), base = id, n = 1;
        while (ids[id]) id = base + '-' + String.fromCharCode(97 + n++);
        ids[id] = 1;
        var flags = p.flags.slice();
        (opts.existing || []).forEach(function (e) { if (e.statement && similarity(e.statement, p.statement) >= 0.8) flags.push('duplikat:' + e.id); });
        var sumber = {
          label: draftLabel(sh, nomor, k), kompetisi: sh.kompetisi, tahun: sh.tahun ? Number(sh.tahun) : undefined,
          babak: sh.babak, peserta: sh.peserta || undefined, nomor: nomor || undefined, negara: sheet.negara, url: sheet.url, diskusi: p.diskusi || undefined, penulis: sheet.penulis,
          atribusi: sec.tahun && sheet.tahun && sec.tahun !== Number(sheet.tahun) ? String(sheet.atribusi || '').replace(String(sheet.tahun), String(sec.tahun)) : sheet.atribusi, lisensi: sheet.lisensi, asal: 'masuk/' + opts.batch + (res.file ? '/' + res.file : ''), ditambahkan: opts.today,
        };
        drafts.push({
          meta: { id: id, status: 'tinjau', sumber: sumber, klasifikasi: sheet.bahasa ? { bahasa: sheet.bahasa } : undefined, jawaban: p.answer || undefined, periksa: flags.length ? flags : undefined },
          statement: p.statement, english: p.english, hints: p.hints, solution: p.solution, original: p.original,
        });
        k++;
      });
    });
    return drafts;
  }

  // ------------------------------------------------------------------ source of one file
  // Reads competition, year and round from the file's title (\section*, \title, the first
  // heading line) or its name, so a batch of several years needs no typing per file.
  // "Soal OSN tingkat Provinsi Matematika SMA 2004" -> OSN-P SMA, 2004, Provinsi
  // "2024 AMC 8" -> AMC 8, 2024;  "AIME 2019 I" -> AIME, 2019, I
  function guessSheet(name, text) {
    var src = String(text || '');
    var title = '';
    var m = /\\(?:section|title|chapter)\*?\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/.exec(src) || /\\textbf\{([^{}]{8,})\}/.exec(src) || /\{\\(?:Large|LARGE|large|huge)\s*\\textbf\{([^{}]+)\}/.exec(src);
    if (m) title = m[1];
    if (!title) {
      var first = src.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l && !/^[%\\]/.test(l); })[0] || '';
      if (/(19|20)\d\d/.test(first) && first.length < 120) title = first;
    }
    var fname = String(name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
    var hay = (title + ' | ' + fname).replace(/\\[a-zA-Z]+/g, ' ');
    var out = {};
    var y = /\b(19[5-9]\d|20[0-4]\d)\b/.exec(title) || /\b(19[5-9]\d|20[0-4]\d)\b/.exec(fname);
    if (y) out.tahun = Number(y[1]);
    var jenjang = (/\b(SMA|SMP|SD|MA|SMK)\b/i.exec(hay) || [])[1];
    jenjang = jenjang ? jenjang.toUpperCase().replace(/^MA$|^SMK$/, 'SMA') : '';
    var low = hay.toLowerCase();
    if (/\b(osn|ksn|osp|osk|olimpiade sains)\b/.test(low)) {
      if (/provinsi|\bosp\b|osn-p|ksn-p/.test(low)) { out.kompetisi = 'OSN-P'; out.babak = 'Provinsi'; }
      else if (/kabupaten|kota|\bosk\b|osn-k|ksn-k/.test(low)) { out.kompetisi = 'OSN-K'; out.babak = 'Kabupaten/Kota'; }
      else { out.kompetisi = 'OSN'; out.babak = 'Nasional'; }
      out.kompetisi += jenjang ? ' ' + jenjang : '';
      out.negara = 'Indonesia';
      out.bahasa = 'id';
    } else if (/\btst\b|pelatnas/.test(low) && /indonesia/.test(low)) {
      out.kompetisi = 'Indonesian TST'; out.negara = 'Indonesia';
    } else {
      var c = /\b(AMC\s*(?:8|10|12)\s*[AB]?|AIME\s*(?:I{1,2})?|USAJMO|USAMO|IMO Shortlist|IMO|APMO|EGMO|JBMO|OMITS|Logika UI|KTOM|CMIMC|HMMT|PUMaC|IWYMIC|TIMC|SEAMO|SASMO|HKIMO)\b/i.exec(hay);
      if (c) {
        var k = c[1].replace(/\s+/g, ' ').trim();
        var r = /^(AMC (?:8|10|12)) ?([AB])$/i.exec(k) || /^(AIME) (I{1,2})$/i.exec(k);
        var NAMES = { 'logika ui': 'Logika UI', omits: 'OMITS ITS', 'imo shortlist': 'ISL', pumac: 'PUMaC', timc: 'IWYMIC' };
        if (r) { out.kompetisi = r[1].toUpperCase(); out.babak = r[2].toUpperCase(); } else out.kompetisi = NAMES[k.toLowerCase()] || k.toUpperCase();
        if (/^(Logika UI|OMITS ITS|KTOM)$/.test(out.kompetisi)) { out.negara = 'Indonesia'; out.bahasa = 'id'; }
        if (/^(AMC|AIME|USA)/i.test(out.kompetisi)) { out.negara = 'Amerika Serikat'; out.bahasa = 'en'; }
      }
    }
    if (!out.babak) {
      var bk = /\b(penyisihan|semi ?final|final|hari (?:1|2|pertama|kedua)|day [12])\b/i.exec(hay);
      if (bk) out.babak = bk[1].charAt(0).toUpperCase() + bk[1].slice(1).toLowerCase();
    }
    var ps = pesertaOf(hay);
    if (ps) out.peserta = ps;
    if (out.kompetisi) out.atribusi = out.kompetisi + (out.tahun ? ' ' + out.tahun : '') + (out.babak && !/^(Provinsi|Nasional|Kabupaten\/Kota)$/.test(out.babak) ? ' ' + out.babak : '');
    out.judul = title.trim() || fname.trim();
    return out;
  }

  return { guessSheet: guessSheet, makeDrafts: makeDrafts, similarity: similarity, convert: convert, fromTex: fromTex, fromText: fromText, unicodeToTex: unicodeToTex, wrapMath: wrapMath, houseStyleTex: houseStyleTex, draftId: draftId, draftLabel: draftLabel, pesertaOf: pesertaOf, PESERTA: PESERTA, FLAG_TEXT: FLAG_TEXT };
});

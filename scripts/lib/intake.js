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
      .replace(/\\mathbb\s*([A-Za-z])(?![A-Za-z{])/g, '\\mathbb{$1}')
      .replace(/\\(leq|leqslant)(?![A-Za-z])/g, '\\le').replace(/\\(geq|geqslant)(?![A-Za-z])/g, '\\ge')
      .replace(/\\neq(?![A-Za-z])/g, '\\ne')
      .replace(/\\textup\{\(([a-z])\)\}/g, '($1)')
      .replace(/\(\s*\d+\s*(?:points?|poin|marks?)\s*\)/gi, '');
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
    body = stripComments(body);
    Object.keys(KNOWN).forEach(function (k) { if (!macros[k]) macros[k] = { n: 0, body: KNOWN[k] }; });
    body = expandMacros(body, macros);
    body = body.replace(/\\(?:maketitle|tableofcontents)\b/g, '').replace(/\\(?:title|author|date)\{[^}]*\}/g, '');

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
        var big = lists.sort(function (a, b) { return b.body.length - a.body.length; })[0];
        topLevelItems(big.body).forEach(function (it, i) { var sp = splitSolution(it); items.push({ statement: sp.statement, solution: sp.solution, nomor: String(i + 1) }); });
        notes.push('dipisah menurut \\item di daftar bernomor');
      } else {
        // no structure: fall back to the plain-text splitter on the TeX body
        return fromText(body, { tex: true });
      }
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
      return finish({ nomor: it.nomor, statement: houseStyleTex(st), solution: houseStyleTex(it.solution), hints: hints, original: it.statement.trim() + (it.solution ? '\n\n--- solusi ---\n' + it.solution.trim() : ''), tex: true });
    });
    return { problems: problems, notes: notes };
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
    if (/\$/.test(line)) {
      var segs = line.split(/(\$[^$]*\$)/), any = false;
      var text = segs.map(function (sg) {
        // a formula, blank, or a lone unmatched $ (left as is: wrapping it again never ends)
        if (/^\$[^$]*\$$/.test(sg) || !sg.trim() || sg.indexOf('$') >= 0) return sg;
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
    var lines = text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n').split('\n');
    var counts = {};
    lines.forEach(function (l) { var k = l.trim(); if (k) counts[k] = (counts[k] || 0) + 1; });
    var pages = (text.match(/\f/g) || []).length + 1;
    return lines.filter(function (l) {
      var k = l.trim();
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
    var list = letters.split('').filter(function (L) { return L in opts; }).map(function (L) { return opts[L]; });
    return { lines: lines.slice(0, first).concat(rest), choices: list };
  }
  // separator headings such as "REVISI SOAL" or "BAGIAN B" are not problem text
  var HEADING = /^\s*[A-Z][A-Z ]{3,40}(?:\s+[IVX\d]+)?\s*$/;
  var NUM_HEAD = /^\s*(?:(?:Problem|Soal|Question|Masalah)\s*(?:No\.?\s*)?([A-Z]?\d{1,2})\s*[.:)]?|([1-9]\d?)\s*[.)])\s+/i;
  function fromText(text, opts) {
    opts = opts || {};
    var notes = [];
    var lines = opts.tex ? text.split('\n') : cleanLines(text);
    var blocks = [], cur = null;
    var HEAD_LINE = /^.{0,40}\b(?:Problem|Soal|Question)\s+(?:No\.?\s*)?(\d+(?:\.\d+)?)\s*$/i;
    lines.forEach(function (l) {
      if (!opts.tex && HEADING.test(l) && l.trim().split(/\s+/).length >= 2 && !/^[A-E]\s/.test(l.trim())) { if (cur) cur.lines.push(''); return; }
      var h = HEAD_LINE.exec(l);
      if (h) { cur = { nomor: h[1].split('.').pop(), lines: [] }; blocks.push(cur); return; }
      var m = NUM_HEAD.exec(l);
      if (m && (!cur || /[.?!:$)\]]\s*$/.test(cur.lines.join(' ').trim()) || cur.lines.join('').length > 40)) {
        cur = { nomor: (m[1] || m[2]).toUpperCase(), lines: [l.slice(m[0].length)] };
        blocks.push(cur);
      } else if (cur) cur.lines.push(l);
      else if (l.trim()) (blocks.pre = blocks.pre || []).push(l);
    });
    if (!blocks.length) {
      notes.push('tidak ada nomor soal yang dikenali: seluruh teks dijadikan satu draf');
      blocks.push({ nomor: null, lines: lines });
    } else notes.push('dipisah menurut nomor soal di awal baris (' + blocks.length + ' soal)');
    var english = looksEnglish(text);
    var problems = blocks.map(function (b) {
      // multiple choice: lines "A. ..." to "E. ..." (several may share a line) become \choices
      var ch = opts.tex ? null : extractChoices(b.lines);
      if (ch) b = { nomor: b.nomor, lines: ch.lines, choices: ch.choices, original: b.lines };
      // paragraphs: blank line = break; join wrapped lines; fix hyphenation
      var raw = b.lines.join('\n').replace(/-\n(?=[a-z])/g, '').replace(/\n[ \t]*\n/g, '\u0000').replace(/\s*\n\s*/g, ' ').split('\u0000').map(function (p) { return p.trim(); }).filter(Boolean).join('\n\n');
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
        var t = s.split('\n').map(function (para) { var w = wrapMath(unicodeToTex(para), english); any = any || w.wrapped; return w.text; }).join('\n');
        return { text: tidy(t.replace(/\$\s*\$/g, ' ')), wrapped: any };
      };
      // pictures cut out of a PDF by scripts/pdf2tex.py: [[GAMBAR:path]] -> \includegraphics
      var pics = [];
      var conv0 = conv;
      conv = function (x) {
        var parts = String(x).split(/(\[\[GAMBAR(?::[^\]]+)?\]\])/);
        var res = { text: '', wrapped: false };
        parts.forEach(function (pt) {
          var g = /^\[\[GAMBAR(?::([^\]]+))?\]\]$/.exec(pt);
          if (g) { pics.push(g[1] || ''); res.text += g[1] ? '\n\n\\includegraphics[width=0.6\\linewidth]{' + g[1] + '}\n\n' : ''; return; }
          if (!pt.trim()) { res.text += pt; return; }
          var c = conv0(pt); res.text += c.text; res.wrapped = res.wrapped || c.wrapped;
        });
        res.text = res.text.replace(/\n{3,}/g, '\n\n').trim();
        return res;
      };
      var st = conv(sp.statement), so = conv(sp.solution);
      var fin = finish({ nomor: b.nomor, statement: st.text, solution: so.text, hints: hints.map(function (h) { return conv(h).text; }), original: b.lines.join('\n').trim(), rumus: st.wrapped || so.wrapped, tex: !!opts.tex });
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
    if (/(gambar|figure|diagram|pictured|shown below|di bawah ini|berikut ini)/i.test(plain)) flags.push('gambar');
    if (p.statement.replace(/\s/g, '').length < 25) flags.push('pendek');
    if (!balanced(p.statement) || !balanced(p.solution)) flags.push('kurung');
    if (/\\(?!(?:frac|dfrac|tfrac|sqrt|le|ge|ne|cdot|times|div|angle|triangle|pi|infty|in|notin|sum|prod|equiv|pmod|bmod|mod|lfloor|rfloor|lceil|rceil|cap|cup|subset|subseteq|to|forall|exists|pm|mp|dots|ldots|cdots|parallel|perp|sim|cong|approx|mid|nmid|circ|mathbb|mathrm|text|textbf|textit|emph|left|right|big|Big|alpha|beta|gamma|delta|varepsilon|epsilon|theta|lambda|mu|sigma|tau|varphi|phi|omega|Gamma|Delta|Omega|rho|psi|chi|xi|eta|zeta|kappa|nu|emptyset|Rightarrow|Leftrightarrow|implies|iff|overline|underline|binom|gcd|lcm|log|ln|sin|cos|tan|max|min|operatorname|quad|qquad|item|begin|end|label|ref|cdotp|vdots|ddots|hat|bar|vec|dot|ell|prime|neq|leq|geq|over|choose|displaystyle|tfrac|boxed|square|blacksquare|qed|not|setminus|times|oplus|otimes|Box|lvert|rvert|lVert|rVert|langle|rangle|backslash|mathcal|mathfrak|mathbf|textrm|hline|hfill|qquad|par|\\|,|;|!|\{|\}|\[|\]|\(|\)|\s))[A-Za-z]+/.test(p.statement + p.solution)) flags.push('makro');
    if (/\(A\)[\s\S]*\(B\)[\s\S]*\(C\)[\s\S]*\(D\)/.test(p.statement)) flags.push('pilihan');
    var answer = '';
    var am = /(?:^|\n)\s*(?:Answer|Jawaban)\s*[:.]\s*(.+)$/i.exec(p.solution);
    if (am) answer = am[1].trim();
    return { nomor: p.nomor, statement: p.statement, hints: p.hints || [], solution: p.solution, answer: answer, flags: flags, original: p.original };
  }

  function convert(input) {
    var kind = input.kind || (/\.tex$/i.test(input.name || '') || /\\begin\{|\\documentclass|\\item\b/.test(input.text) ? 'tex' : 'text');
    var res = kind === 'tex' ? fromTex(input.text) : fromText(input.text);
    res.kind = kind;
    return res;
  }

  // id for a draft: "<kompetisi>-<tahun>-<babak>-<nomor>"
  function draftId(sheet, nomor, k, slug) {
    var parts = [sheet.kompetisi || sheet.label || 'soal', sheet.tahun, sheet.babak, nomor || String(k + 1)].filter(function (x) { return x !== undefined && x !== null && x !== ''; });
    return slug(parts.join('-'));
  }
  // label shown on the site: "IMO 2019/1", "AIME 2020 I/7"
  function draftLabel(sheet, nomor, k) {
    var head = [sheet.kompetisi, sheet.tahun, sheet.babak].filter(Boolean).join(' ');
    return (head || 'Soal') + (head && !sheet.babak ? '/' : sheet.babak ? '/' : ' ') + (nomor || k + 1);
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
        var id = draftId(sheet, p.nomor, k, opts.slug), base = id, n = 1;
        while (ids[id]) id = base + '-' + String.fromCharCode(97 + n++);
        ids[id] = 1;
        var flags = p.flags.slice();
        (opts.existing || []).forEach(function (e) { if (e.statement && similarity(e.statement, p.statement) >= 0.8) flags.push('duplikat:' + e.id); });
        var sumber = {
          label: draftLabel(sheet, p.nomor, k), kompetisi: sheet.kompetisi, tahun: sheet.tahun ? Number(sheet.tahun) : undefined,
          babak: sheet.babak, nomor: p.nomor || undefined, negara: sheet.negara, url: sheet.url, diskusi: p.diskusi || undefined, penulis: sheet.penulis,
          atribusi: sheet.atribusi, lisensi: sheet.lisensi, asal: 'masuk/' + opts.batch + (res.file ? '/' + res.file : ''), ditambahkan: opts.today,
        };
        drafts.push({
          meta: { id: id, status: 'tinjau', sumber: sumber, klasifikasi: sheet.bahasa ? { bahasa: sheet.bahasa } : undefined, jawaban: p.answer || undefined, periksa: flags.length ? flags : undefined },
          statement: p.statement, hints: p.hints, solution: p.solution, original: p.original,
        });
        k++;
      });
    });
    return drafts;
  }

  return { makeDrafts: makeDrafts, similarity: similarity, convert: convert, fromTex: fromTex, fromText: fromText, unicodeToTex: unicodeToTex, wrapMath: wrapMath, houseStyleTex: houseStyleTex, draftId: draftId, draftLabel: draftLabel, FLAG_TEXT: FLAG_TEXT };
});

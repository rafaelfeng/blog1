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
  function knownMacros() {
    var out = {};
    Object.keys(KNOWN).forEach(function (k) { out[k] = { n: 0, body: KNOWN[k] }; });
    return out;
  }
  // the tikzpicture around position i, or ''
  function pictureAt(s, i) {
    var a = s.lastIndexOf('\\begin{tikzpicture}', i);
    if (a < 0) return '';
    var b = s.indexOf('\\end{tikzpicture}', a);
    return b < 0 || b < i ? '' : s.slice(a, b);
  }
  function expandMacros(s, macros) {
    var names = Object.keys(macros).sort(function (a, b) { return b.length - a.length; });
    for (var pass = 0; pass < 3; pass++) {
      var changed = false;
      names.forEach(function (name) {
        var mac = macros[name], re = new RegExp('\\\\' + name + '(?![A-Za-z])', 'g'), out = '', last = 0, m;
        while ((m = re.exec(s))) {
          // "\def\R{8}" inside a picture names a length of that picture: leave it, and every \R after it, alone
          if (new RegExp('\\\\(?:def|newcommand\\{?|pgfmathsetmacro\\{?|pgfmathtruncatemacro\\{?)\\\\' + name + '(?![A-Za-z])').test(pictureAt(s, m.index))) continue;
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
      // "\$$105$" is a dollar sign and a formula, not the start of a display formula
      .replace(/\\\$|\$\$((?:\\\$|(?!\$\$)[\s\S])+?)\$\$/g, function (w, m) { return m === undefined ? w : '\n\\[' + m.trim() + '\\]\n'; })
      .replace(/\\\(([\s\S]+?)\\\)/g, function (_, m) { return '$' + m.trim() + '$'; })
      .replace(/\\begin\{(equation\*|displaymath)\}([\s\S]*?)\\end\{\1\}/g, function (_, e, m) { return '\n\\[' + m.trim() + '\\]\n'; })
      .replace(/\\begin\{equation\}([\s\S]*?)\\end\{equation\}/g, function (_, m) { return '\n\\[' + m.replace(/\\label\{[^}]*\}/g, '').trim() + '\\]\n'; })
      .replace(/\\(?:noindent(?=[A-Z])|(?:noindent|medskip|bigskip|smallskip|newpage|clearpage|pagebreak|hfill|vfill|centering|par)\b)\s*/g, ' ')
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

  // ------------------------------------------------------------------ bundle files ("% === Soal 7 | ... ===")
  // One paper per file, everything about a problem in comment lines:
  //   % Judul  : AHSME 1983                                 header of the file (also Bundle, Item, ...)
  //   % === Soal 4 | Topik: geometri | Sumber: AHSME 1983 | Tipe: mcq ===
  //   statement, then "% \\begin{tikzpicture}" ... "% \\end{tikzpicture}" for its picture
  //   (A) ... to (E) ...
  //   % images: /uploads/...png                             the original picture; the TikZ replaces it
  //   % Kunci: D
  //   % --- solution ---
  //   Pembahasan lengkap: [AoPS Problem 4](https://...)     a link only: goes to sumber.diskusi
  var BUNDLE_HEAD = /^[ \t]*%[ \t]*={2,}[ \t]*Soal[ \t]+([A-Z]?\d+)\b[ \t]*(.*?)[ \t]*={2,}[ \t]*$/i;
  var BUNDLE_META = /^[ \t]*%[ \t]*(Judul|Bundle|Set ID|Desk|Sumber|Item)[ \t]*:[ \t]*(.*?)[ \t]*$/i;
  // topic names of these files -> bidang in taksonomi.yml
  var BUNDLE_TOPIK = { aljabar: 'al', algebra: 'al', kombinatorika: 'ko', combinatorics: 'ko', geometri: 'ge', geometry: 'ge', 'teori-bilangan': 'tb', 'number-theory': 'tb' };
  // -> [{ nomor, topik, sumber, tipe, judul, item, head, lines }], or null when the text is no bundle
  function bundleBlocks(text) {
    var blocks = [], cur = null, file = {};
    String(text || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n').forEach(function (l) {
      var m = BUNDLE_HEAD.exec(l);
      if (m) {
        var f = {};
        m[2].split('|').forEach(function (x) { var i = x.indexOf(':'); if (i > 0) f[x.slice(0, i).trim().toLowerCase()] = x.slice(i + 1).trim(); });
        cur = { nomor: m[1].toUpperCase(), topik: f.topik || '', sumber: f.sumber || file.judul || '', tipe: f.tipe || '', judul: file.judul || '', item: Number(file.item) || 0, head: l, lines: [] };
        blocks.push(cur);
        return;
      }
      var h = BUNDLE_META.exec(l);
      if (h) {
        // "% Judul" starts the next file of a paste with several files
        if (/^judul$/i.test(h[1])) { file = {}; cur = null; }
        file[h[1].toLowerCase()] = h[2];
      } else if (cur) cur.lines.push(l);
    });
    return blocks.length ? blocks : null;
  }
  // "AHSME 1983" -> { kompetisi, tahun, babak, ... }; a name the bank does not know yet is
  // the text before the year
  function bundleSource(sumber, opts) {
    var i = headingInfo(sumber, opts);
    if (!i.kompetisi) {
      var m = /^\s*(.*?\S)\s+(?:19|20)\d\d\b/.exec(sumber || '');
      if (m) i.kompetisi = m[1];
    }
    return i;
  }
  // the options at the end of a statement: lines "(A) ...", one or several on a line
  function bundleChoices(lines) {
    var first = -1;
    lines.forEach(function (l, i) { if (/^\s*\(A\)/.test(l)) first = i; });
    if (first < 0) return null;
    var out = [], want = 'A';
    lines.slice(first).forEach(function (l) {
      for (var at; ; l = l.slice(at + 3)) {
        at = l.search(new RegExp('(?:^|\\s)\\(' + want + '\\)'));
        if (at >= 0 && l[at] !== '(') at++;
        if (out.length) out[out.length - 1] += '\n' + (at < 0 ? l : l.slice(0, at));
        if (at < 0) return;
        out.push('');
        want = String.fromCharCode(want.charCodeAt(0) + 1);
      }
    });
    return out.length >= 2 ? { lines: lines.slice(0, first), choices: out.map(function (c) { return c.trim(); }) } : null;
  }
  // \textdollar, \mbox and a table are LaTeX that KaTeX does not draw inside $...$: \$, \text and array are
  function bundleTex(s) {
    return houseStyleTex(expandMacros(String(s).replace(/\\textdollar(?![A-Za-z])[ \t]*/g, '\\$$').replace(/\\mbox(?=\s*\{)/g, '\\text')
      // a tabular inside $...$: with | it is a table of text, without it a written-out sum
      .replace(/\$\s*\\begin\{tabular\}(?:\[[tcb]\])?(\{[^{}]*\})((?:(?!\\(?:begin|end)\{tabular\})[^$])*)\\end\{tabular\}\s*\$/g, function (_, k, t) { return /\|/.test(k) ? '\n\n\\begin{tabular}' + k + t + '\\end{tabular}\n\n' : '\\[\\begin{array}' + k + t + '\\end{array}\\]'; }), knownMacros()));
  }
  function fromBundle(text) {
    var blocks = bundleBlocks(text), notes = ['dipisah menurut baris "% === Soal N ===" (' + blocks.length + ' soal)'];
    // the header says how many problems the file has: tell when some did not come along
    var files = {};
    blocks.forEach(function (b) { var f = files[b.judul] = files[b.judul] || { item: b.item, n: 0 }; f.n++; });
    Object.keys(files).forEach(function (k) { if (files[k].item && files[k].item !== files[k].n) notes.push((k ? k + ': ' : '') + 'berkas menyebut ' + files[k].item + ' soal, terbaca ' + files[k].n); });
    var problems = blocks.map(function (b) {
      var body = uncommentPictures(b.lines.join('\n')).split('\n');
      var st = [], so = [], inSol = false, kunci = '', images = false;
      body.forEach(function (l) {
        var m;
        if (/^\s*%\s*-{2,}\s*(?:solution|solusi|pembahasan)\s*-{2,}\s*$/i.test(l)) inSol = true;
        else if ((m = /^\s*%\s*(?:Kunci|Jawaban)\s*:\s*(.*?)\s*$/i.exec(l))) kunci = m[1];
        else if (/^\s*%\s*images\s*:\s*\S/i.test(l)) images = true;
        else (inSol ? so : st).push(l);
      });
      st = stripCommentLines(st); so = stripCommentLines(so);
      var ch = bundleChoices(st), statement = (ch ? ch.lines : st).join('\n');
      var choices = ch && ch.choices.map(function (c) {
        // a picture written between or after the options belongs to the statement, unless it is the option
        var rest = c.replace(PICTURE, '').trim();
        if (!rest || rest === c) return c;
        (c.match(PICTURE) || []).forEach(function (g) { statement += '\n\n' + g; });
        return rest;
      });
      // a solution that is only a link is no solution text: the link goes under the problem
      var diskusi = '';
      var solution = so.join('\n').replace(/^[ \t]*Pembahasan lengkap[ \t]*:[ \t]*\[[^\]\n]*\]\((https?:\/\/\S+)\)[ \t]*$/gim, function (_, u) { if (!diskusi) diskusi = u; return ''; });
      var stTex = bundleTex(statement);
      var fin = finish({ nomor: b.nomor, statement: stTex, solution: bundleTex(solution), original: [b.head].concat(b.lines).join('\n').trim(), tex: true });
      var flag = function (f) { if (fin.flags.indexOf(f) < 0) fin.flags.push(f); };
      if (choices) fin.statement += '\n\n\\choices' + choices.map(function (c) { return '{' + bundleTex(c) + '}'; }).join('');
      // finish() looks for "(A) ... (D)" in the text, which here can only be points of a picture
      if (choices) fin.flags = fin.flags.filter(function (f) { return f !== 'pendek' && f !== 'pilihan'; });
      // "the diagram above" is the table in the text
      if (!images && /\\begin\{array\}/.test(fin.statement)) fin.flags = fin.flags.filter(function (f) { return f !== 'gambar'; });
      if (choices && !balanced(fin.statement)) flag('kurung');
      if (images && !/\\begin\{tikzpicture\}/.test(fin.statement)) flag('gambar');
      kunci = kunci.replace(/^\$([^$]*)\$\.?$/, '$1').replace(/^\(?([A-E])\)?\.?$/i, function (_, c) { return c.toUpperCase(); });
      if (/^[-?]*$/.test(kunci)) kunci = '';
      // multiple choice needs its five options and a key among them
      if (/^(?:mcq|pilihan)/i.test(b.tipe) || choices) {
        if (!choices || choices.length < 4 || choices.some(function (c) { return !c; }) || !/^[A-E]$/.test(kunci) || kunci.charCodeAt(0) - 65 >= choices.length) flag('pilihan');
      }
      if (kunci) fin.answer = kunci;
      if (diskusi) fin.diskusi = diskusi;
      fin.bidang = BUNDLE_TOPIK[b.topik.toLowerCase().replace(/[\s_]+/g, '-')] || undefined;
      var src = bundleSource(b.sumber);
      fin.section = { tahun: src.tahun || null, babak: src.babak || null, bagian: null, peserta: src.peserta || null, judul: b.sumber };
      return fin;
    });
    // one language for the file: a short problem ("Simplify $...$") says too little by itself
    var en = looksEnglish(problems.map(function (p) { return p.statement; }).join(' '));
    return { problems: problems, notes: notes, bahasa: en ? 'en' : undefined };
  }
  var PICTURE = /\\begin\{center\}\s*\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}\s*\\end\{center\}/g;
  // whole comment lines go, and what follows a % on a line of text
  function stripCommentLines(lines) {
    return stripComments(lines.filter(function (l) { return !/^\s*%/.test(l); }).join('\n')).split('\n');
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
    if (/\\(?!(?:frac|dfrac|tfrac|sqrt|le|ge|ne|cdot|times|div|angle|triangle|pi|infty|in|notin|sum|prod|equiv|pmod|bmod|mod|lfloor|rfloor|lceil|rceil|cap|cup|subset|subseteq|to|forall|exists|pm|mp|dots|ldots|cdots|parallel|perp|sim|cong|approx|mid|nmid|circ|mathbb|mathrm|text|textbf|textit|emph|left|right|big|Big|alpha|beta|gamma|delta|varepsilon|epsilon|theta|lambda|mu|sigma|tau|varphi|phi|omega|Gamma|Delta|Omega|rho|psi|chi|xi|eta|zeta|kappa|nu|emptyset|Rightarrow|Leftrightarrow|implies|iff|overline|underline|binom|gcd|lcm|log|ln|sin|cos|tan|cot|sec|csc|stackrel|frown|ast|textstyle|hbox|textsuperscript|max|min|operatorname|quad|qquad|item|begin|end|label|ref|cdotp|vdots|ddots|hat|bar|vec|dot|ell|prime|neq|leq|geq|over|choose|displaystyle|tfrac|boxed|square|blacksquare|qed|not|setminus|times|oplus|otimes|Box|lvert|rvert|lVert|rVert|langle|rangle|backslash|mathcal|mathfrak|mathbf|textrm|hline|hfill|qquad|par|choices|hint|phantom|vphantom|hphantom|dfrac|widehat|overrightarrow|overleftrightarrow|cdotp|lt|gt|leqslant|geqslant|nleq|ngeq|varnothing|triangleq|measuredangle|square|aligned|\\|,|;|!|\{|\}|\[|\]|\(|\)|\s))[A-Za-z]+/.test((p.statement + p.solution).replace(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g, ''))) flags.push('makro');
    if (/\(A\)[\s\S]*\(B\)[\s\S]*\(C\)[\s\S]*\(D\)/.test(p.statement)) flags.push('pilihan');
    var answer = '';
    var am = /(?:^|\n)\s*(?:Answer|Jawaban)\s*[:.]\s*(.+)$/i.exec(p.solution);
    if (am) answer = am[1].trim();
    return { nomor: p.nomor, statement: p.statement, hints: p.hints || [], solution: p.solution, answer: answer, flags: flags, original: p.original };
  }

  function convert(input) {
    // text copied from a chat answer: drop the ```latex fences around each code block
    input = Object.assign({}, input, { text: String(input.text || '').replace(/^[ \t]*```[a-zA-Z]*[ \t]*$/gm, '') });
    if (bundleBlocks(input.text)) return Object.assign(fromBundle(input.text), { kind: 'tex' });
    var kind = input.kind || (/\.tex$/i.test(input.name || '') || /\\begin\{|\\documentclass|\\item\b/.test(input.text) ? 'tex' : 'text');
    var res = kind === 'tex' ? fromTex(input.text) : fromText(input.text);
    res.kind = kind;
    // "... Individual Contest" / "... Team Contest" in the title: used when the source sheet says neither
    var ps = pesertaOf(guessSheet('', input.text).judul || '');
    if (ps) res.peserta = ps;
    return res;
  }

  // id for a draft: "<kompetisi>-<tahun>-<jenjang, SD and SMP only>-<babak>-<peserta>-<nomor>"
  // individual and team contests of one competition are told apart by "peserta"
  var PESERTA = { individu: 'Individu', beregu: 'Beregu' };
  function pesertaOf(text) {
    var l = String(text || '');
    if (/\b(team|beregu|kelompok|group|relay)\b/i.test(l) || /\btim\b/i.test(l)) return 'beregu';
    if (/\b(individual|individu|perorangan|perseorangan)\b/i.test(l)) return 'individu';
    return null;
  }
  function draftId(sheet, nomor, k, slug) {
    var parts = [sheet.kompetisi || sheet.label || 'soal', sheet.tahun, jenjangName(sheet), sheet.babak, sheet.peserta, nomor || String(k + 1)].filter(function (x) { return x !== undefined && x !== null && x !== ''; });
    return slug(parts.join('-'));
  }
  // label shown on the site: "IMO 2019/1", "AIME 2020 I/7"
  function draftHead(sheet) {
    return [sheet.kompetisi, sheet.tahun, jenjangName(sheet), sheet.babak, PESERTA[sheet.peserta] || sheet.peserta].filter(Boolean).join(' ');
  }
  function draftLabel(sheet, nomor, k) {
    var head = draftHead(sheet);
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
      var seen = {};
      res.problems.forEach(function (p) {
        var sheet0 = sheet;
        var sec = p.section || {};
        // the same problem twice in one upload (a file pasted again): one draft
        var twin = p.nomor && (seen[p.nomor] || []).some(function (o) { return o.statement.replace(/\s+/g, '') === p.statement.replace(/\s+/g, ''); });
        if (twin) return;
        if (p.nomor) (seen[p.nomor] = seen[p.nomor] || []).push(p);
        // sheet.tetap: the sheet was split or corrected by the editor, so what it says wins over
        // the headings inside the text
        if (sheet0.tetap) sec = { tahun: sheet0.tahun ? null : sec.tahun, babak: sheet0.babak ? null : sec.babak, peserta: sheet0.peserta ? null : sec.peserta, bagian: sec.bagian };
        var sh = Object.assign({}, sheet0, !sheet0.peserta && res.peserta ? { peserta: res.peserta } : {}, sec.tahun ? { tahun: sec.tahun } : {}, sec.babak ? { babak: sec.babak } : {}, sec.peserta ? { peserta: sec.peserta } : {});
        var nomor = p.nomor ? (sec.bagian ? sec.bagian.split(' ')[0] + ' ' + p.nomor : p.nomor) : p.nomor;
        var id = draftId(sh, nomor, k, opts.slug), base = id, n = 1;
        while (ids[id]) id = base + '-' + String.fromCharCode(97 + n++);
        ids[id] = 1;
        // the year came from the editor's sheet, not from a guess
        var flags = p.flags.filter(function (f) { return !(f === 'tahun' && sheet0.tetap && sheet0.tahun); });
        (opts.existing || []).forEach(function (e) { if (e.statement && similarity(e.statement, p.statement) >= 0.8) flags.push('duplikat:' + e.id); });
        var sumber = {
          label: draftLabel(sh, nomor, k), kompetisi: sh.kompetisi, tahun: sh.tahun ? Number(sh.tahun) : undefined,
          jenjang: sh.jenjang || undefined, babak: sh.babak, peserta: sh.peserta || undefined, nomor: nomor || undefined, negara: sheet.negara, url: sheet.url, bidang: p.bidang, diskusi: p.diskusi || undefined, penulis: sheet.penulis,
          atribusi: sec.tahun && sheet.tahun && sec.tahun !== Number(sheet.tahun) ? String(sheet.atribusi || '').replace(String(sheet.tahun), String(sec.tahun)) : sheet.atribusi, lisensi: sheet.lisensi, asal: 'masuk/' + opts.batch + (res.file ? '/' + res.file : ''), ditambahkan: opts.today,
        };
        drafts.push({
          meta: { id: id, status: 'tinjau', sumber: sumber, klasifikasi: sheet.bahasa || res.bahasa ? { bahasa: sheet.bahasa || res.bahasa } : undefined, jawaban: p.answer || undefined, periksa: flags.length ? flags : undefined },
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
  function guessSheet(name, text, opts) {
    var src = String(text || '');
    var bundle = bundleBlocks(src);
    if (bundle) {
      var b = bundleSource(bundle[0].sumber, opts), sh = {};
      FIELDS.concat('negara').forEach(function (f) { if (b[f]) sh[f] = b[f]; });
      if (sh.kompetisi) sh.atribusi = atribusiOf(sh);
      sh.judul = bundle[0].sumber;
      return sh;
    }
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
    // LMNas, PHI, PEMNAS, ... , names from kompetisi.yml, editions ("LMNas 33"), rounds, jenjang
    var hi = headingInfo(title || (/^tempel$/i.test(fname) ? '' : fname), opts);
    ['kompetisi', 'negara', 'tahun', 'babak'].forEach(function (k) { if (!out[k] && hi[k]) out[k] = hi[k]; });
    var jj = hi.jenjang || jenjangIn(out.kompetisi);
    if (jj) out.jenjang = jj;
    if (!out.babak) {
      var bk = /\b(penyisihan|semi ?final|final|hari (?:1|2|pertama|kedua)|day [12])\b/i.exec(hay);
      if (bk) out.babak = bk[1].charAt(0).toUpperCase() + bk[1].slice(1).toLowerCase();
    }
    var ps = pesertaOf(hay);
    if (ps) out.peserta = ps;
    if (out.kompetisi) out.atribusi = out.kompetisi + (out.tahun ? ' ' + out.tahun : '') + (jenjangName(out) ? ' ' + jenjangName(out) : '') + (out.babak && !/^(Provinsi|Nasional|Kabupaten\/Kota)$/.test(out.babak) ? ' ' + out.babak : '');
    out.judul = title.trim() || fname.trim();
    return out;
  }

  // ------------------------------------------------------------------ several contests in one text
  // splitContests(name, text, { reg, known }) cuts one pasted text or file at the headings that
  // name another contest ("OMITS 2021 Penyisihan SMP", "LMNas 33 UGM (Tingkat SMA)", "Babak Final")
  // and returns one part per competition, year, jenjang, round and individual/team:
  //   [{ name, text, sheet: { kompetisi, tahun, babak, jenjang, peserta, negara, atribusi }, judul, edisi }]
  // A heading says only what changes: "Babak Final" under "OMITS 2021 SMP" is OMITS 2021 SMP Final.
  // Text with fewer than two contests comes back whole.
  //   reg    kompetisi.yml (names and aliases);  known  names already used in the bank
  //
  // Contests whose headings give an edition instead of a year: year = edisi + edition.
  // `babak` lists rounds the bank files under another name.
  var CONTESTS = [
    { nama: 'LMNas UGM', re: /\bLMNas(?:\s+UGM)?\b/i, negara: 'Indonesia', edisi: 1989, babak: { '75 besar': 'Semifinal' } },
    { nama: 'OMITS ITS', re: /\bOMITS(?:\s+ITS)?\b/i, negara: 'Indonesia', edisi: 2006 },
    { nama: 'PHI UNISMA', re: /\bPHI(?:\s+(?:UNISMA|(?=Olimpiade)))|\bPHI\b(?=.*\b(?:19|20)\d\d\b)/, negara: 'Indonesia', babak: { 'Perebutan Juara': 'Final' } },
    { nama: 'PEMNAS UB', re: /\bPEMNAS(?:\s+UB)?\b/i, negara: 'Indonesia' },
    { nama: 'Logika UI', re: /\bLogika\s+UI\b/i, negara: 'Indonesia' },
    { nama: 'IWYMIC', re: /\b(?:IWYMIC|TIMC|InIMC|BIMC|SAIMC)\b(?:\s*\((?:TIMC|InIMC|BIMC|SAIMC)\))?/i, negara: 'Internasional' },
    { nama: 'Indonesian TST', re: /\bIndonesian?\s+TST\b|\bTST\s+Indonesia\b|\bPelatnas(?:\s+IMO)?\b/i, negara: 'Indonesia' },
    { nama: 'AHSME', re: /\bAHSME\b/, negara: 'Amerika Serikat' },
  ];
  var ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XX: 20 };
  function num(x) { return /^\d+$/.test(x) ? Number(x) : ROMAN[String(x).toUpperCase()] || null; }
  function escRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); }
  function titleCase(s) { return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); }

  // SD, SMP or SMA from a heading ("Tingkat SMA", "SMP/MTs", "Senior")
  function jenjangIn(text) {
    var t = String(text || '');
    var m = /\b(SMA|SMK|SMP|MTs|SD)\b/.exec(t) || /\b(?:tingkat|jenjang)\s+(sma|smk|smp|mts|sd)\b/i.exec(t);
    if (m) { var j = m[1].toUpperCase(); return j === 'SMK' ? 'SMA' : j === 'MTS' ? 'SMP' : j; }
    if (/\bSenior\b/i.test(t)) return 'SMA';
    if (/\bJunior\b/i.test(t) && !/Junior\s+(?:Balkan|Mathematical)/i.test(t)) return 'SMP';
    return null;
  }
  // jenjang of a problem in the bank: its own field, or the one in its competition's name
  // (OSN SMA) or in its id (omits-its-2021-smp-penyisihan-3)
  function jenjangOf(row) {
    if (row.jenjang) return row.jenjang;
    var m = /\b(SD|SMP|SMA)\b/.exec(row.kompetisi || '') || /-(sd|smp|sma)-/.exec(row.id || '');
    return m ? m[1].toUpperCase() : '';
  }
  // the jenjang to write in ids and labels: only SD and SMP, and not when the competition's name has it
  function jenjangName(sheet) {
    var j = sheet.jenjang;
    return j && j !== 'SMA' && !new RegExp('\\b' + j + '\\b').test(sheet.kompetisi || '') ? j : '';
  }

  // what a heading says: { kompetisi, tahun, edisi, babak, jenjang, peserta, negara, sisa }
  // sisa = the words that are none of these (a sentence that mentions a contest has many)
  function headingInfo(title, opts) {
    opts = opts || {};
    var s = ' ' + String(title || '').replace(/\\[a-zA-Z]+\*?/g, ' ').replace(/[{}~*#=_|"“”]+/g, ' ').replace(/[–—]|--+/g, ' - ').replace(/\s+/g, ' ').trim() + ' ';
    var out = {}, m;
    var spec = null;
    function take(re) { var r = re.exec(s); if (r) s = s.slice(0, r.index) + ' ' + s.slice(r.index + r[0].length); return r; }

    out.jenjang = jenjangIn(s) || undefined;
    out.peserta = pesertaOf(s) || undefined;
    // --- year first, so that "2021" is never read as an edition
    m = take(/\b(19[5-9]\d|20[0-4]\d)(?:\s*\/\s*(?:20)?\d\d)?\b/);
    if (m) out.tahun = Number(m[1]);
    // --- competition: OSN and its levels, the list above, kompetisi.yml, names used in the bank
    if ((m = take(/\b(?:(OSN|KSN)(?:\s*-\s*([PKN]))?|(OSP|OSK)|Olimpiade\s+Sains(?:\s+Nasional)?)\b(?!\s*-?\s*[a-z]+\.)/))) {
      var lvl = (m[2] || (m[3] ? m[3].slice(-1) : '')).toUpperCase();
      if (!lvl && /provinsi/i.test(s)) lvl = 'P';
      if (!lvl && /kabupaten|kota/i.test(s)) lvl = 'K';
      take(/\b(?:tingkat\s+)?(?:provinsi|kabupaten(?:\s*\/\s*kota)?|kota|nasional)\b/i);
      out.kompetisi = 'OSN' + (lvl === 'P' || lvl === 'K' ? '-' + lvl : '') + (out.jenjang ? ' ' + out.jenjang : '');
      out.babak = lvl === 'P' ? 'Provinsi' : lvl === 'K' ? 'Kabupaten/Kota' : 'Nasional';
      out.negara = 'Indonesia';
    }
    CONTESTS.forEach(function (c) {
      if (out.kompetisi || !(m = c.re.exec(out.tahun ? s + ' 2000' : s))) return;
      out.kompetisi = c.nama; out.negara = c.negara; spec = c;
      s = s.replace(m[0].trim(), ' ');
      take(/\b(?:UGM|ITS|UNISMA|UB)\b/);
    });
    if (!out.kompetisi) {
      var names = [];
      (opts.reg || []).forEach(function (c) { [c.kode].concat(c.alias || []).forEach(function (a) { names.push({ a: String(a), k: c.kode, n: c.negara }); }); });
      (opts.known || []).forEach(function (k) { names.push({ a: k, k: k }); });
      names.sort(function (x, y) { return y.a.length - x.a.length; });
      for (var i = 0; i < names.length && !out.kompetisi; i++) {
        // short names must be written as they are: "bmo" or "contoh" in a sentence is no contest
        var re = new RegExp('(^|[^A-Za-z0-9])' + escRe(names[i].a) + '(?![A-Za-z0-9])', names[i].a.length > 6 && names[i].a !== 'Contoh' ? 'i' : '');
        if (/^AMC\s?(10|12)[AB]$/i.test(names[i].a)) continue;
        // "AMC 10A", "AMC 12 B": the letter is the round
        var ab = /^AMC (?:10|12)$/.test(names[i].a) && new RegExp('\\b' + escRe(names[i].a) + '\\s?([AB])\\b').exec(s);
        if (ab) out.babak = ab[1];
        if (!(m = ab || re.exec(s))) continue;
        out.kompetisi = names[i].k; out.negara = names[i].n;
        s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
      }
    }
    // --- edition ("LMNas 33", "7th OMITS", "ke-7") -> year, for contests whose first year is known
    m = take(/\b(?:ke|edisi)\s*-?\s*(\d{1,2}|[IVX]+)\b(?!\s*besar)/i) || take(/\b(\d{1,2})(?:st|nd|rd|th)\b/i) ||
      (spec && spec.edisi && take(/(?:^|\s)(\d{1,2}|[IVX]{2,})(?=\s)(?!\s*besar)(?=[^A-Za-z0-9]*(?:$|[-(]|babak|soal|tingkat|jenjang|S[DM]))/i));
    if (m && num(m[1])) {
      out.edisi = num(m[1]);
      if (!out.tahun && spec && spec.edisi) { out.tahun = spec.edisi + out.edisi; out.dariEdisi = true; }
    }
    // --- round
    if (!out.babak || out.babak === 'Nasional') {
      var ro = '([IVX]+|\\d{1,2}|pertama|kedua|ketiga)\\b';
      var ORD = { pertama: 1, kedua: 2, ketiga: 3 };
      var rnd = function (x) { x = x.toLowerCase(); return ORD[x] ? String(ORD[x]) : x.toUpperCase(); };
      if ((m = take(/\bSimulasi(?:\s+IMO)?(?:\s+([IVX]+|\d))?\b/i))) { out.babak = m[0].trim().replace(/\s+/g, ' '); take(/\bTahap\s+[IVX\d]+\b/i); take(/\bTes\b/i); }
      else if ((m = take(new RegExp('\\b(?:Tahap|Pelatnas)\\s+([IVX]+|\\d)\\s*[,-]?\\s*(?:Tes|Test)\\s+([IVX]+|\\d+)\\b', 'i')))) out.babak = m[1].toUpperCase() + '-' + num(m[2]);
      else if ((m = take(/\b(\d{2,3})\s*besar\b/i))) out.babak = m[1] + ' besar';
      else if ((m = take(/\bperebutan\s+juara\b/i))) out.babak = 'Perebutan Juara';
      else if ((m = take(/\bpenyisihan(?:\s+([IVX]+|\d)\b)?/i))) out.babak = 'Penyisihan' + (m[1] ? ' ' + m[1].toUpperCase() : '');
      else if (take(/\bperempat\s*-?\s*final\b/i)) out.babak = 'Perempat final';
      else if (take(/\bsemi\s*-?\s*final\b/i)) out.babak = 'Semifinal';
      else if (take(/\b(?:grand\s+)?final\b/i)) out.babak = 'Final';
      else if ((m = take(new RegExp('\\b(?:hari|day)\\s+(?:ke\\s*-?\\s*)?' + ro, 'i')))) { out.hari = 'Hari ' + (num(rnd(m[1])) || m[1]); if (!out.babak) out.babak = out.hari; }
      else if ((m = take(new RegExp('\\b(?:tes|test)\\s+' + ro, 'i')))) out.babak = 'Tes ' + rnd(m[1]);
      else if ((m = take(new RegExp('\\b(round|tahap|babak)\\s+' + ro, 'i')))) out.babak = /babak/i.test(m[1]) ? rnd(m[2]) : titleCase(m[1]) + ' ' + rnd(m[2]);
      else if (/^AIME$/.test(out.kompetisi || '') && (m = take(/\b(II|I)\b/))) out.babak = m[1];
    }
    if (spec && spec.babak && spec.babak[out.babak]) out.babak = spec.babak[out.babak];
    // --- what is left
    var FILL = /\b(?:soal|naskah|babak|tingkat|jenjang|kategori|level|tahun|kompetisi|lomba|olimpiade|olympiad|matematika|mathematics?|math|nasional|contest|competition|round|problems?|test|tes|seleksi|untuk|for|the|of|dan|and|se?derajat|SMA|SMK|MA|SMP|MTs|SD|MI|senior|junior|individual|individu|perorangan|perseorangan|beregu|kelompok|team|tim|group|pilihan|ganda|isian|singkat|uraian|essai|esai|essay|bagian|section|part|pertama|kedua|solusi|pembahasan|kunci|jawaban|solutions?|answers?|I|II|III|IV|V|[AB])\b/gi;
    out.solusi = /\b(?:solusi|pembahasan|kunci|solutions?|answer\s+key)\b/i.test(title) || undefined;
    out.sisa = s.replace(FILL, ' ').replace(/[^A-Za-z0-9\u00c0-\u024f]+/g, ' ').trim().split(' ').filter(Boolean);
    Object.keys(out).forEach(function (k) { if (out[k] === undefined || out[k] === null) delete out[k]; });
    return out;
  }
  // is this line (outside \section) a contest heading? Only when it says little else
  function headingLine(line, opts) {
    var l = line.trim();
    if (!l || l.length > 130 || /\$|\\item\b|\\begin\{(?!center)|[?!;]\s*(?:\}|$)/.test(l)) return null;
    // a numbered problem or a choice is never a heading ("7th OMITS" and "2021 AMC 8" may be)
    if (/^\s*(?:\d{1,2}\s*[.)]|\(?[A-Ea-e]\s?[.)]\s)/.test(l)) return null;
    if (/^\s*(?:Problem|Soal|Question|Nomor|Masalah)\s*(?:No\.?\s*)?\d{1,2}\b/i.test(l)) return null;
    var i = headingInfo(l, opts);
    if (i.kompetisi) return i.sisa.length <= 2 && (i.tahun || i.edisi || i.jenjang || i.peserta || (i.babak && !/[.,]$/.test(l))) ? i : null;
    if (i.sisa.length || /[.,:]$/.test(l) && /\s/.test(l) === false) return null;
    // a wrapped line of a problem may end in "tim" or "final"; a heading starts with a capital
    var w = l.replace(/\\[a-zA-Z]+\*?|[^A-Za-z0-9 ]/g, ' ').trim();
    if (!/^[A-Z]/.test(w)) return null;
    if (i.babak || i.jenjang || i.peserta) return i;
    // "Kunci Jawaban", "Pembahasan Soal"; a lone "Solusi" belongs to the problem above it
    if (i.solusi && /\s/.test(w) && !/:\s*\S/.test(l)) return i;
    return i.tahun && /\b(?:tahun|soal)\b/i.test(l) ? i : null;
  }

  var FIELDS = ['kompetisi', 'tahun', 'jenjang', 'babak', 'peserta'];
  // the context after a heading: what it says, and what it leaves unsaid from the headings above
  function inherit(ctx, i) {
    var next = {};
    var newComp = i.kompetisi && i.kompetisi !== ctx.kompetisi;
    var newYear = i.tahun && i.tahun !== ctx.tahun;
    next.kompetisi = i.kompetisi || ctx.kompetisi;
    next.negara = i.kompetisi ? i.negara : ctx.negara;
    next.tahun = i.tahun || (newComp ? undefined : ctx.tahun);
    next.dariEdisi = i.tahun ? i.dariEdisi : newComp ? undefined : ctx.dariEdisi;
    var fresh = newComp || newYear;
    next.jenjang = i.jenjang || (fresh ? undefined : ctx.jenjang);
    next.babak = i.babak || (fresh || (i.kompetisi && i.tahun) ? undefined : ctx.babak);
    next.peserta = i.peserta || (fresh || i.babak || (i.kompetisi && i.tahun) ? undefined : ctx.peserta);
    // "OSN 2006" then "Tingkat SMP": the competition's name carries the jenjang
    if (/^OSN(-[PK])?( (SD|SMP|SMA))?$/.test(next.kompetisi || '') && next.jenjang) next.kompetisi = next.kompetisi.replace(/ (SD|SMP|SMA)$/, '') + ' ' + next.jenjang;
    return next;
  }
  function keyOf(c) { return FIELDS.map(function (f) { return String(c[f] || '').toLowerCase(); }).join('|'); }
  function firstNumber(t) {
    var m = /\\begin\{(?:problem|soal|prob|exercise|question|pr|masalah)\}\[\s*[A-Z]?(\d+)/.exec(t);
    if (m) return Number(m[1]);
    m = /(?:^|\n)\s*(?:(?:Problem|Soal|Question|Nomor)\s*(?:No\.?\s*)?)?(\d{1,2})\s*[.):]/i.exec(t);
    if (m) return Number(m[1]);
    m = /start\s*=\s*(\d+)/.exec(t);
    return m ? Number(m[1]) : null;
  }
  function hasProblems(t) {
    return /\\begin\{(?:problem|soal|prob|exercise|question|pr|masalah)\}|\\item\b|\\(?:sub)*section\*?\{\s*(?:Problem|Soal)\s*\d/.test(t) || /(?:^|\n)\s*(?:(?:Problem|Soal|Question|Nomor)\s*(?:No\.?\s*)?\d{1,2}\b|[1-9]\d?\s*[.)]\s+\S)/i.test(t);
  }
  // the document's own macros, kept in front of each part cut from it
  function macroSource(pre) {
    var out = [], re = /\\(?:(?:re)?newcommand\*?|def|DeclareMathOperator\*?)\s*\{?\\[A-Za-z]+\}?\s*(?:\[\d\])?\s*(?:#\d)*\s*\{/g, m;
    while ((m = re.exec(pre))) {
      var g = readGroup(pre, re.lastIndex - 1);
      if (!g) break;
      out.push(pre.slice(m.index, g[1])); re.lastIndex = g[1];
    }
    return out.join('\n');
  }

  function splitContests(name, text, opts) {
    var src = String(text || '').replace(/\r\n?/g, '\n').replace(/^[ \t]*```[a-zA-Z]*[ \t]*$/gm, '');
    var bundle = bundleBlocks(src);
    if (bundle) return splitBundle(name, text, bundle, opts);
    var fname = String(name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ');
    var base = /^tempel$/i.test(fname) ? {} : headingInfo(fname, opts);
    var ctx = base.kompetisi ? inherit({}, base) : {};
    var segs = [];     // { ctx, judul, macros, lines }
    var macros = '', cur = { ctx: ctx, judul: '', macros: '', lines: [] };
    segs.push(cur);
    function open(info, title) {
      var parent = ctx;
      ctx = inherit(ctx, info);
      cur = { ctx: ctx, parent: parent, judul: title, macros: macros, lines: [], info: info };
      segs.push(cur);
    }
    var lines = src.split('\n'), depth = 0, pre = null;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      // a preamble: its macros and its title count, the rest does not
      if (/^\s*\\documentclass\b/.test(l)) { pre = []; }
      if (pre) {
        var at = l.indexOf('\\begin{document}');
        pre.push(at >= 0 ? l.slice(0, at) : l);
        if (at < 0) continue;
        var ps = pre.join('\n'), tm = /\\title\s*\{/.exec(ps);
        macros = macroSource(ps);
        pre = null; depth = 0;
        var tg = tm && readGroup(ps, tm.index + tm[0].length - 1);
        var ti = tg && headingInfo(tg[0], opts);
        if (ti && ti.kompetisi) open(ti, tg[0].trim());
        else if (cur.lines.length) { cur = { ctx: ctx, judul: cur.judul, macros: macros, lines: [] }; segs.push(cur); }
        else cur.macros = macros;
        l = l.slice(at + 16);
        if (!l.trim()) continue;
      }
      if (/\\end\{document\}/.test(l)) { l = l.replace(/\\end\{document\}.*$/, ''); depth = 0; }
      var inside = depth > 0;
      (l.replace(/(^|[^\\])%.*$/, '$1').match(/\\(?:begin|end)\{[^}]*\}/g) || []).forEach(function (t) {
        if (/\{(?:document|center)\}/.test(t)) return;
        depth = Math.max(0, depth + (/^\\begin/.test(t) ? 1 : -1));
      });
      var info = null, title = '';
      var sm = /^\s*(?:\\begin\{center\}\s*)?\\(section|chapter|part|title|subsection|subsubsection|paragraph)\*?\s*\{/.exec(l);
      if (sm) {
        var g = readGroup(l, sm[0].length - 1);
        title = g ? g[0].trim() : l;
        if (!/^(?:Problem|Soal|Question|Masalah)\s*(?:No\.?\s*)?[A-Z]?\d+\s*$/i.test(title)) {
          info = headingInfo(title, opts);
          // a heading that names no competition counts only when it says nothing else
          if (!info.kompetisi) info = /\\?sub|paragraph/.test(sm[1]) || info.sisa.length ? headingLine(title, opts) : info;
          // "Hari Kedua" inside an open list is a line of that paper, not a new one
          if (info && ((inside && !info.kompetisi) || !(info.solusi || FIELDS.some(function (f) { return info[f]; })))) info = null;
        }
      } else if (!inside) { info = headingLine(l, opts); title = l.replace(/\\[a-zA-Z]+\*?|[{}*#=]/g, ' ').replace(/\s+/g, ' ').trim(); }
      if (info) { open(info, title); cur.head = l; continue; }
      cur.lines.push(l);
    }
    var groups = [], byKey = {};
    segs.forEach(function (sg) {
      sg.text = sg.lines.join('\n');
      if (!hasProblems(sg.text)) return;
      var info = sg.info || {}, prev = groups[groups.length - 1], g = byKey[keyOf(sg.ctx)];
      var goesOn = prev && firstNumber(sg.text) > 1;
      if (info.solusi) {
        // solutions and answer keys join the problems of their contest
        g = g || prev;
        if (g) { g.sol.push(sg.text); return; }
      }
      if (info.hari && goesOn && (!info.kompetisi || g)) {
        // "Hari Kedua" whose numbers go on from day one is the same paper, not a round
        g = prev;
        if (g.hari && !g.hari.kompetisi) { delete byKey[keyOf(g.ctx)]; g.ctx = Object.assign({}, g.ctx, { babak: g.parent.babak }); byKey[keyOf(g.ctx)] = g; }
      } else if (info.hari && g && g.hari && g.hari.hari !== info.hari) {
        // "OSN 2005 Hari 1", "OSN 2005 Hari 2", each numbered from 1: two rounds
        [[g, g.hari.hari], [null, info.hari]].forEach(function (x) {
          if (x[0]) { x[0].ctx = Object.assign({}, x[0].ctx, { babak: x[1] }); byKey[keyOf(x[0].ctx)] = x[0]; } else sg.ctx = Object.assign({}, sg.ctx, { babak: x[1] });
        });
        g = byKey[keyOf(sg.ctx)];
      }
      if (!g) { g = byKey[keyOf(sg.ctx)] = { ctx: sg.ctx, parent: sg.parent || {}, hari: info.hari ? info : null, judul: sg.judul, segs: [], sol: [] }; groups.push(g); }
      g.segs.push(sg);
    });
    var pasted = /^tempel\./i.test(name || '');
    var parts = groups.map(function (g) {
      var c = g.ctx, sheet = {};
      FIELDS.concat('negara').forEach(function (f) { if (c[f]) sheet[f] = c[f]; });
      if (sheet.kompetisi) sheet.atribusi = atribusiOf(sheet);
      // one heading per part: the source of its problems is the sheet, not the headings inside
      var body = g.segs.map(function (sg, k) {
        return [sg.macros, k ? '' : sg.head, sg.text].filter(function (x) { return x && x.trim(); }).join('\n');
      }).join('\n\n').trim() + '\n';
      return {
        name: pasted ? 'tempel.' + (/\\begin\{|\\item\b/.test(body) ? 'tex' : 'txt') : name, key: name + '#' + keyOf(c), text: body,
        solusi: g.sol.join('\n\n') || undefined, sheet: sheet, judul: g.judul, edisi: c.dariEdisi || undefined,
      };
    });
    if (parts.length > 1 || (parts[0] && parts[0].solusi)) return parts;
    var one = parts[0] || { sheet: {}, judul: '' };
    return [{ name: name, key: name, text: text, sheet: one.sheet, judul: one.judul, edisi: one.edisi, whole: true }];
  }
  // bundle files pasted together: each problem names its paper ("Sumber: AHSME 1983")
  function splitBundle(name, text, blocks, opts) {
    var parts = [], byKey = {};
    blocks.forEach(function (b) {
      var c = bundleSource(b.sumber, opts), k = keyOf(c), p = byKey[k];
      if (!p) {
        var sheet = {};
        FIELDS.concat('negara').forEach(function (f) { if (c[f]) sheet[f] = c[f]; });
        if (sheet.kompetisi) sheet.atribusi = atribusiOf(sheet);
        p = byKey[k] = { name: /^tempel\./i.test(name || '') ? 'tempel.txt' : name, key: name + '#' + k, sheet: sheet, judul: b.sumber, edisi: c.dariEdisi || undefined, lines: b.item ? ['% Judul  : ' + b.judul, '% Item   : ' + b.item, ''] : [] };
        parts.push(p);
      }
      p.lines.push(b.head);
      p.lines = p.lines.concat(b.lines);
    });
    if (parts.length === 1) return [{ name: name, key: name, text: text, sheet: parts[0].sheet, judul: parts[0].judul, edisi: parts[0].edisi, whole: true }];
    parts.forEach(function (p) { p.text = p.lines.join('\n').trim() + '\n'; delete p.lines; });
    return parts;
  }
  // an answer key: every line is "3. C" or "1. C  2. A  3. 15" -> [{ nomor, statement }], else null
  function keyLines(t) {
    var out = [];
    var ok = t.split('\n').filter(function (l) { return l.trim(); }).every(function (l) {
      return l.trim().split(/\s+(?=\d{1,2}\s*[.)]\s*\S)/).every(function (x) {
        var m = /^(\d{1,2})\s*[.)]\s*(\S.{0,38})$/.exec(x);
        if (m) out.push({ nomor: m[1], statement: m[2].trim(), solution: '' });
        return m;
      });
    });
    return ok && out.length ? out : null;
  }
  // one part -> the result of convert(), with the solutions of a separate section put under their problems
  function convertPart(part) {
    var res = convert({ name: part.name, text: part.text });
    if (part.solusi) {
      var n = 0;
      (keyLines(part.solusi) || convert({ name: part.name, text: part.solusi }).problems).forEach(function (s) {
        var p = res.problems.filter(function (x) { return x.nomor && String(x.nomor) === String(s.nomor); })[0];
        if (!p) return;
        var body = [s.statement, s.solution].filter(Boolean).join('\n\n');
        n++;
        // an answer key gives only the answer ("3. C")
        if (body.length <= 40 && !/\n/.test(body)) { if (!p.answer) p.answer = (s.answer || body).replace(/^\$([^$]*)\$\.?$/, '$1').replace(/\.$/, ''); }
        else { p.solution = p.solution ? p.solution + '\n\n' + body : body; if (!p.answer && s.answer) p.answer = s.answer; }
      });
      if (n) res.notes.push(n + ' solusi atau kunci dipasang ke soalnya');
    }
    return res;
  }
  function atribusiOf(sheet) {
    return [sheet.kompetisi, sheet.tahun, jenjangName(sheet), /^(Provinsi|Nasional|Kabupaten\/Kota)$/.test(sheet.babak || '') ? '' : sheet.babak].filter(Boolean).join(' ');
  }

  return { splitContests: splitContests, convertPart: convertPart, headingInfo: headingInfo, jenjangOf: jenjangOf, jenjangName: jenjangName, atribusiOf: atribusiOf, draftHead: draftHead, guessSheet: guessSheet, makeDrafts: makeDrafts, similarity: similarity, convert: convert, fromTex: fromTex, fromText: fromText, unicodeToTex: unicodeToTex, wrapMath: wrapMath, houseStyleTex: houseStyleTex, collectMacros: collectMacros, expandMacros: expandMacros, KNOWN: KNOWN, uncommentPictures: uncommentPictures, keyLines: keyLines, draftId: draftId, draftLabel: draftLabel, pesertaOf: pesertaOf, PESERTA: PESERTA, FLAG_TEXT: FLAG_TEXT };
});

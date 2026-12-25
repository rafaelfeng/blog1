// Converts the LaTeX dialect used by the book (gaya.tex) into HTML.
//
// Math is rendered on the server with KaTeX (HTML output only, no MathML
// annotation), and TikZ pictures are compiled to SVG, so the generated pages
// never contain the original LaTeX source.

// Works in Node (build) and in the browser (editor preview, where katex is a global).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('katex'));
  else root.OSNTex = factory(root.katex);
})(typeof self !== 'undefined' ? self : this, function (katex) {
'use strict';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Remove % comments (but keep \%).
// A line that is only a comment disappears completely, as in TeX (it must not
// become a blank line, which would be a paragraph break, e.g. inside a TikZ path).
function stripComments(src) {
  const out = [];
  for (const line of src.split('\n')) {
    let cut = -1;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '%' && (i === 0 || line[i - 1] !== '\\')) { cut = i; break; }
    }
    if (cut < 0) out.push(line);
    else if (line.slice(0, cut).trim()) out.push(line.slice(0, cut));
    // else: the whole line is a comment, drop it
  }
  return out.join('\n');
}

// The editor finds the compiled picture of a tikzpicture by this key (sha256 of it),
// computed the same way from the raw source in the browser.
function figureKeySource(code) {
  return stripComments(code).replace(/\s+/g, ' ').trim();
}

// Read a balanced {...} group starting at src[i] === '{'. Returns [content, endIndex].
function readGroup(src, i, open = '{', close = '}') {
  if (src[i] !== open) return null;
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') { j++; continue; }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return [src.slice(i + 1, j), j + 1];
    }
  }
  throw new Error(`Unbalanced ${open}${close} near: ${src.slice(i, i + 60)}`);
}

function skipSpaces(src, i) {
  while (i < src.length && /[ \t]/.test(src[i])) i++;
  return i;
}

// Read up to n brace arguments (and an optional [..] first) after a command.
function readArgs(src, i, n, allowOptional = true) {
  let opt = null;
  let j = skipSpaces(src, i);
  if (allowOptional && src[j] === '[') {
    const g = readGroup(src, j, '[', ']');
    opt = g[0];
    j = g[1];
  }
  const args = [];
  for (let k = 0; k < n; k++) {
    j = src.slice(j).search(/\S/) + j; // skip whitespace incl. newlines
    if (src[j] !== '{') break;
    const g = readGroup(src, j);
    args.push(g[0]);
    j = g[1];
  }
  return { opt, args, end: j };
}

// Find the matching \end{name} for an environment that starts at bodyStart.
function findEnvEnd(src, name, bodyStart) {
  const re = new RegExp(`\\\\(begin|end)\\{${name.replace(/\*/g, '\\*')}\\}`, 'g');
  re.lastIndex = bodyStart;
  let depth = 1;
  let m;
  while ((m = re.exec(src))) {
    if (m[1] === 'begin') depth++;
    else if (--depth === 0) return { bodyEnd: m.index, end: m.index + m[0].length };
  }
  throw new Error(`Missing \\end{${name}}`);
}

// ---------------------------------------------------------------------------
// Math
// ---------------------------------------------------------------------------

const KATEX_MACROS = {
  // Arial has a real ≠ glyph; KaTeX's overlaid slash looks broken in Arial.
  '\\neq': '\\mathrel{\\char"2260}',
  '\\ne': '\\mathrel{\\char"2260}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\Q': '\\mathbb{Q}',
  '\\R': '\\mathbb{R}',
  '\\C': '\\mathbb{C}',
  // macros from the book's gaya.tex
  '\\FPB': '\\operatorname{FPB}',
  '\\KPK': '\\operatorname{KPK}',
  '\\pbox': '\\boxed{\\phantom{#1}}',
  '\\qed': '',
  '\\qedhere': '',
  '\\allowbreak': '',
  '\\nobreak': '',
};

// Clean up LaTeX that KaTeX does not understand.
function prepareMath(tex) {
  return tex
    .replace(/\\arraycolsep\s*=\s*[\d.]+\s*(pt|em|ex|mm|cm)/g, '')
    .replace(/\\(label|index)\{[^}]*\}/g, '')
    .replace(/\\nonumber|\\notag/g, '')
    .replace(/\\(scriptsize|footnotesize|small|normalsize|tiny)\b/g, '')
    // KaTeX has array but no tabular, takes only letters and | as columns, and no gray!30 colors
    .replace(/\\(begin|end)group(?![A-Za-z])|\\setlength\{[^{}]*\}\{[^{}]*\}|\\renewcommand\{\\arraystretch\}\{[^{}]*\}/g, '')
    .replace(/\\\\|\\-/g, (w) => (w === '\\-' ? '-' : w)) // "\\\\-3" is a new row, not \\-
    .replace(/\\textsc\{([^{}]*)\}/g, (_, x) => `\\text{ ${x.toUpperCase()}}`)
    .replace(/\\(begin|end)\{tabular\}/g, '\\$1{array}')
    .replace(/\*\{(\d+)\}\{([^{}]*)\}/g, (_, n, c) => c.repeat(Math.min(40, Number(n))))
    .replace(/(\\begin\{array\})(?:\[[tcb]\])?\{((?:[^{}]|\{[^{}]*\})*)\}/g, (_, b, k) => `${b}{${k.replace(/[@!<>]\{[^{}]*\}|\s/g, '').replace(/[pmb]\{[^{}]*\}/g, 'l')}}`)
    .replace(/\\fcolorbox\{[^{}]*\}\{[^{}]*\}/g, '\\boxed')
    .replace(/\\hdots(?![A-Za-z])/g, '\\ldots')
    .replace(/\\textcircled\{\s*([^{}]*?)\s*\}/g, (_, x) => `\\text{${circled(x)}}`);
}

// \textcircled{3} -> the one character that has the circle
function circled(x) {
  const t = String(x).replace(/\\[a-zA-Z]+\s*|[{}]/g, '').trim();
  const n = /^\d+$/.test(t) ? Number(t) : -1;
  if (n === 0) return '\u24EA';
  if (n > 0 && n <= 20) return String.fromCharCode(0x2460 + n - 1);
  if (/^[A-Z]$/.test(t)) return String.fromCharCode(0x24B6 + t.charCodeAt(0) - 65);
  if (/^[a-z]$/.test(t)) return String.fromCharCode(0x24D0 + t.charCodeAt(0) - 97);
  return `(${t})`;
}

function renderMath(tex, display, ctx) {
  try {
    return katex.renderToString(prepareMath(tex), {
      displayMode: display,
      output: 'html', // no MathML <annotation> => the TeX source is not shipped
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      macros: { ...KATEX_MACROS },
    });
  } catch (e) {
    ctx.warn(`KaTeX: ${e.message}`);
    return `<span class="tex-error">[math error]</span>`;
  }
}

const DISPLAY_ENVS = {
  'align*': 'aligned',
  align: 'aligned',
  'equation*': null,
  equation: null,
  'gather*': 'gathered',
  gather: 'gathered',
  'multline*': null,
  'eqnarray*': 'aligned',
  eqnarray: 'aligned',
};

// ---------------------------------------------------------------------------
// Text-level rendering
// ---------------------------------------------------------------------------

const SIMPLE_SYMBOLS = {
  '\\ldots': '…',
  '\\dots': '…',
  '\\textbullet': '•',
  '\\quad': ' ',
  '\\qquad': '  ',
  '\\,': ' ',
  '\\;': ' ',
  '\\ ': ' ',
  '\\%': '%',
  '\\&': '&amp;',
  '\\$': '$',
  '\\#': '#',
  '\\_': '_',
  '\\{': '{',
  '\\}': '}',
  '\\LaTeX': 'LaTeX',
  '\\TeX': 'TeX',
  '\\bigstar': '★',
  '\\textbackslash': '\\',
  '\\textcent': '¢',
  '\\cent': '¢',
  '\\textdegree': '°',
  '\\vdots': '⋮',
  '\\cdots': '⋯',
};

// Commands whose arguments we drop completely (layout-only in the PDF book).
const DROP_WITH_ARGS = {
  vspace: 1, 'vspace*': 1, hspace: 1, 'hspace*': 1, setlength: 2, label: 1,
  pagetop: 3, color: 1, usetikzlibrary: 1, usepackage: 1, documentclass: 1,
  index: 1, labelsoal: 1, koment: 1, perludicek: 1, pageref: 1, 'pageref*': 1,
  cline: 1, cmidrule: 1, phantom: 1, hphantom: 1, vphantom: 1, arrayrulecolor: 1, rowcolor: 1, captionsetup: 1, pgfplotsset: 1, arraycolsep: 0,
};
const DROP_NO_ARGS = new Set([
  'gap', 'noindent', 'centering', 'medskip', 'smallskip', 'bigskip', 'newpage',
  'clearpage', 'solvebanner', 'solutiontag', 'par', 'hfill', 'small', 'large',
  'Large', 'normalsize', 'footnotesize', 'bfseries', 'itshape', 'relax',
  'maketitle', 'item', 'scriptsize', 'tiny', 'it', 'bf', 'rm', 'sf', 'allowbreak',
  'nobreak', 'raggedright', 'raggedleft', 'linebreak', 'pagebreak', 'protect', 'qed',
  'qedhere', 'isibab', 'susah', 'mdseries', 'upshape', 'em', 'hline', 'toprule',
  'midrule', 'bottomrule', 'phantomsection', 'smallbreak', 'medbreak', 'bigbreak',
]);

const STEP_ENVS = { stepone: 1, steptwo: 2, stepthree: 3, stepfour: 4, stepfive: 5 };

const BOX_ENVS = {
  hintbox: ['hint', 'Hint'],
  coachbox: ['coach', 'Tips from Coach'],
  keypointbox: ['keypoint', 'Key Point'],
};

function renderInline(src, ctx) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];

    // Display math \[ ... \] and $$ ... $$
    if (src.startsWith('\\[', i)) {
      const end = src.indexOf('\\]', i + 2);
      if (end < 0) throw new Error('Unclosed \\[');
      out += `<div class="math-display">${renderMath(src.slice(i + 2, end), true, ctx)}</div>`;
      i = end + 2;
      continue;
    }
    if (src.startsWith('$$', i)) {
      const end = src.indexOf('$$', i + 2);
      if (end < 0) throw new Error('Unclosed $$');
      out += `<div class="math-display">${renderMath(src.slice(i + 2, end), true, ctx)}</div>`;
      i = end + 2;
      continue;
    }
    // Inline math $...$ and \( ... \)
    if (c === '$') {
      let j = i + 1;
      while (j < src.length && !(src[j] === '$' && src[j - 1] !== '\\')) j++;
      if (j >= src.length) throw new Error('Unclosed $');
      out += renderMath(src.slice(i + 1, j), false, ctx);
      i = j + 1;
      continue;
    }
    if (src.startsWith('\\(', i)) {
      const end = src.indexOf('\\)', i + 2);
      out += renderMath(src.slice(i + 2, end), false, ctx);
      i = end + 2;
      continue;
    }

    if (c === '\\') {
      // \\ line break (optionally \\[4pt])
      if (src[i + 1] === '\\') {
        i += 2;
        if (src[i] === '[') i = readGroup(src, i, '[', ']')[1];
        out += '<br>';
        continue;
      }
      // Two-char symbols such as \, \% \&
      const two = src.slice(i, i + 2);
      if (SIMPLE_SYMBOLS[two] !== undefined && !/[a-zA-Z]/.test(src[i + 1])) {
        out += SIMPLE_SYMBOLS[two];
        i += 2;
        continue;
      }
      const m = /^\\([a-zA-Z]+\*?)/.exec(src.slice(i));
      if (!m) { out += escapeHtml(src[i + 1] || ''); i += 2; continue; }
      const name = m[1];
      let j = i + m[0].length;

      if (name === 'begin') {
        const g = readGroup(src, j);
        const env = g[0];
        const { bodyEnd, end } = findEnvEnd(src, env, g[1]);
        out += renderEnv(env, src.slice(g[1], bodyEnd), ctx);
        i = end;
        continue;
      }
      if (SIMPLE_SYMBOLS['\\' + name] !== undefined) {
        out += SIMPLE_SYMBOLS['\\' + name];
        i = j;
        if (src[i] === '{' && src[i + 1] === '}') i += 2; // \ldots{}
        else if (/[a-zA-Z]/.test(name) && src[i] === ' ') i++;
        continue;
      }
      if (DROP_NO_ARGS.has(name)) { i = j; continue; }
      if (/^fa[A-Z]/.test(name)) { i = readArgs(src, j, 0).end; continue; }
      if (DROP_WITH_ARGS[name] !== undefined) {
        i = readArgs(src, j, DROP_WITH_ARGS[name]).end;
        continue;
      }

      switch (name) {
        case 'textbf': case 'emph': case 'textit': case 'underline': case 'texttt':
        case 'textsc': case 'textsf': case 'textrm': case 'mbox': case 'text': {
          const a = readArgs(src, j, 1, false);
          const tag = { textbf: 'strong', emph: 'em', textit: 'em', underline: 'u', texttt: 'code' }[name] || 'span';
          out += `<${tag}>${renderInline(a.args[0], ctx)}</${tag}>`;
          i = a.end;
          continue;
        }
        case 'section': case 'subsection': case 'subsubsection': case 'chapter': {
          const star = src[j] === '*';
          const a = readArgs(src, star ? j + 1 : j, 1, true);
          const c = ctx.counters;
          let num = '';
          if (c && !star && name === 'section') { c.sec++; c.sub = 0; num = `${c.chap}.${c.sec}`; }
          if (c && !star && name === 'subsection') { c.sub++; num = `${c.chap}.${c.sec}.${c.sub}`; }
          const tag = { chapter: 'h1', section: 'h2', subsection: 'h3', subsubsection: 'h4' }[name];
          const id = num ? ` id="s${num.replace(/\./g, '-')}"` : '';
          out += `\n\n<${tag} class="mat-${name}"${id}>${num ? `<span class="mat-num">${num}</span> ` : ''}${renderInline(a.args[0], ctx)}</${tag}>\n\n`;
          i = a.end;
          continue;
        }
        case 'pbox': {
          const a = readArgs(src, j, 1, false);
          out += `<span class="pbox">${escapeHtml(a.args[0] || '')}</span>`;
          i = a.end;
          continue;
        }
        case 'thetheorem': case 'theakibat': case 'thesifat': case 'thelemma': case 'thedefinition': {
          out += ctx.counters ? `${ctx.counters.chap}.${ctx.counters.thm}` : '';
          i = j;
          continue;
        }
        case 'contohS': case 'altsol': {
          const a = readArgs(src, j, 1, false);
          const label = name === 'altsol' ? 'Penyelesaian alternatif.' : 'Penyelesaian.';
          out += `\n\n<div class="contoh-sol"><span class="pen-label">${label}</span> ${renderBlocks(a.args[0], ctx)}</div>\n\n`;
          i = a.end;
          continue;
        }
        case 'textcolor': {
          const a = readArgs(src, j, 2, false);
          out += `<span style="color:${cssColor(a.args[0])}">${renderInline(a.args[1], ctx)}</span>`;
          i = a.end;
          continue;
        }
        case 'url': case 'href': {
          const a = readArgs(src, j, name === 'href' ? 2 : 1, false);
          const url = a.args[0];
          const label = name === 'href' ? renderInline(a.args[1], ctx) : escapeHtml(url);
          if (/^https?:\/\//.test(url)) out += `<a href="${escapeHtml(url)}" rel="noopener">${label}</a>`;
          else out += label;
          i = a.end;
          continue;
        }
        case 'sumberurl': {
          // \sumberurl{url}{attribution}: where an imported problem comes from (scripts/import-soal.js)
          const a = readArgs(src, j, 2, false);
          const url = a.args[0], label = renderInline(a.args[1], ctx);
          out += `<span class="sumber-url">Sumber: ${/^https?:\/\//.test(url) ? `<a href="${escapeHtml(url)}" rel="noopener nofollow" target="_blank">${label}</a>` : label}</span>`;
          i = a.end;
          continue;
        }
        case 'rule': { // a line to write on; a strut (no width or no visible height) shows nothing
          const a = readArgs(src, j, 2);
          const w = /^\s*([\d.]+)\s*(cm|mm|em|ex|pt|in)\s*$/.exec(a.args[0] || '');
          const px = w ? Number(w[1]) * { cm: 38, mm: 3.8, em: 16, ex: 8, pt: 1.34, in: 96 }[w[2]] : 0;
          if (px >= 9) out += `<span class="tex-blank" style="width:${(Math.min(px, 320) / 16).toFixed(2)}em"></span>`;
          i = a.end;
          continue;
        }
        case 'textcircled': {
          const a = readArgs(src, j, 1, false);
          out += escapeHtml(circled(a.args[0] || ''));
          i = a.end;
          continue;
        }
        case 'textsuperscript': case 'textsubscript': {
          const a = readArgs(src, j, 1, false);
          const tag = name === 'textsuperscript' ? 'sup' : 'sub';
          out += `<${tag}>${renderInline(a.args[0] || '', ctx)}</${tag}>`;
          i = a.end;
          continue;
        }
        case 'fcolorbox': case 'colorbox': case 'fbox': case 'framebox': {
          const a = readArgs(src, j, name === 'fcolorbox' ? 3 : name === 'colorbox' ? 2 : 1);
          out += `<span class="tex-box">${renderInline(a.args[a.args.length - 1] || '', ctx)}</span>`;
          i = a.end;
          continue;
        }
        case 'parbox': {
          const a = readArgs(src, j, 2);
          out += renderBlocks(a.args[1] || '', ctx);
          i = a.end;
          continue;
        }
        case 'centerline': {
          const a = readArgs(src, j, 1, false);
          out += `<div class="center">${renderBlocks(a.args[0] || '', ctx)}</div>`;
          i = a.end;
          continue;
        }
        case 'multicolumn': case 'multirow': { // inside a table renderTable reads them; here only the content is left
          const a = readArgs(src, j, 3, false);
          out += renderInline(a.args[2] || '', ctx);
          i = a.end;
          continue;
        }
        case 'H': case 'v': case 'u': case 'c': case 'r': {
          // accents such as Erd\H{o}s
          const a = readArgs(src, j, 1, false);
          const mark = { H: '\u030B', v: '\u030C', u: '\u0306', c: '\u0327', r: '\u030A' }[name];
          out += escapeHtml(((a.args[0] || '') + mark).normalize('NFC'));
          i = a.end;
          continue;
        }
        case 'q': {
          const a = readArgs(src, j, 1, false);
          out += `“${renderInline(a.args[0], ctx)}”`;
          i = a.end;
          continue;
        }
        case 'sumber': {
          const a = readArgs(src, j, 1, false);
          out += ` <span class="sumber">(Sumber: ${renderInline(a.args[0], ctx)})</span>`;
          i = a.end;
          continue;
        }
        case 'ref': case 'eqref': {
          const a = readArgs(src, j, 1, false);
          const r = ctx.ref ? ctx.ref(a.args[0].trim()) : null;
          out += r || '??';
          if (!r) ctx.warn(`\\ref{${a.args[0]}}: label not found`);
          i = a.end;
          continue;
        }
        case 'label': {
          i = readArgs(src, j, 1, false).end;
          continue;
        }
        case 'caption': case 'subcaption': {
          const a = readArgs(src, j, 1);
          out += `<figcaption>${renderInline(a.args[0], ctx)}</figcaption>`;
          i = a.end;
          continue;
        }
        case 'def': case 'gdef': case 'xdef': case 'edef': {
          // \def\name#1{...}: keep it for TikZ pictures that come later, show nothing
          const mm = /^\\[a-zA-Z]+(#\d)*/.exec(src.slice(j).trimStart());
          let k = j + (src.slice(j).length - src.slice(j).trimStart().length) + (mm ? mm[0].length : 0);
          k = skipSpaces(src, k);
          if (src[k] === '{') {
            const g = readGroup(src, k);
            if (ctx.addTikzPrefix) ctx.addTikzPrefix(src.slice(i, g[1]));
            k = g[1];
          }
          i = k;
          continue;
        }
        case 'colorlet': case 'definecolor': case 'tikzset': case 'pgfmathsetmacro': {
          const n = { colorlet: 2, definecolor: 3, tikzset: 1, pgfmathsetmacro: 2 }[name];
          const a = readArgs(src, j, n, false);
          if (ctx.addTikzPrefix) ctx.addTikzPrefix(src.slice(i, a.end));
          i = a.end;
          continue;
        }
        case 'renewcommand': case 'newcommand': {
          // e.g. \renewcommand{\arraystretch}{1.4}: layout only
          const a = readArgs(src, j, 2);
          i = a.end;
          continue;
        }
        case 'hint': case 'coach': case 'keypoint': {
          const a = readArgs(src, j, 1, false);
          out += guidanceBox(name, renderBlocks(a.args[0], ctx));
          i = a.end;
          continue;
        }
        case 'answer': {
          const a = readArgs(src, j, 2, false);
          const choice = a.args[0].trim();
          const value = a.args[1].trim();
          out += `<div class="answer-box"><span class="star">★</span> Jadi, jawabannya …
            <span class="answer-value">${choice ? `(${escapeHtml(choice)}) ` : ''}${value ? renderMath(value, false, ctx) : ''}</span>
            <span class="star">★</span></div>`;
          i = a.end;
          continue;
        }
        case 'steptitle': {
          const a = readArgs(src, j, 2, false);
          out += stepTitle(a.args[0], renderInline(a.args[1], ctx));
          i = a.end;
          continue;
        }
        case 'qnum': {
          i = readArgs(src, j, 1, false).end; // number is shown by the page itself
          continue;
        }
        case 'choices': {
          // \choices{A}{B}{C}{D}{E}  (any number of arguments)
          const items = [];
          let k = j;
          for (;;) {
            const t = src.slice(k).search(/\S/);
            if (t < 0 || src[k + t] !== '{') break;
            const g = readGroup(src, k + t);
            items.push(g[0]);
            k = g[1];
          }
          out += renderChoices(items, ctx);
          i = k;
          continue;
        }
        case 'includegraphics': {
          const a = readArgs(src, j, 1);
          out += ctx.image(a.args[0].trim(), a.opt);
          i = a.end;
          continue;
        }
        case 'tikz': {
          // inline \tikz ... ; is not supported: ask authors to use the environment
          ctx.warn('\\tikz shorthand is not supported, use \\begin{tikzpicture}');
          i = j;
          continue;
        }
        default: {
          ctx.warn(`Unknown command \\${name} (rendered as its argument text)`);
          const a = readArgs(src, j, 1, false);
          if (a.args.length) out += renderInline(a.args[0], ctx);
          i = a.end;
          continue;
        }
      }
    }

    // Typographic niceties
    if (src.startsWith('---', i)) { out += '—'; i += 3; continue; }
    if (src.startsWith('--', i)) { out += '–'; i += 2; continue; }
    if (src.startsWith('``', i)) { out += '“'; i += 2; continue; }
    if (src.startsWith("''", i)) { out += '”'; i += 2; continue; }
    if (c === '`') { out += '‘'; i++; continue; }
    if (c === '~') { out += '&nbsp;'; i++; continue; }
    if (c === '{' || c === '}') { i++; continue; }

    out += escapeHtml(c);
    i++;
  }
  return out;
}

function cssColor(name) {
  const n = name.trim().replace(/!.*/, '');
  if (/^(navy|slate|manila|oxblood|zaitun|oker|grafit|gbA|gbB|gbSorot|gbAksen|gbIsi|aksen|tinta|cor1|cor2|peringatan)$/.test(n)) return `var(--c-${n})`;
  if (/^[a-zA-Z]+$/.test(n)) return n;
  return 'inherit';
}

function stepTitle(n, titleHtml) {
  return `<span class="step-num">${escapeHtml(String(n).trim())}</span><span class="step-title-text">${titleHtml}</span>`;
}

function guidanceBox(kind, innerHtml) {
  const label = { hint: 'Petunjuk', coach: 'Tips dari Pelatih', keypoint: 'Poin Penting' }[kind];
  return `<div class="gbox gbox-${kind}"><span class="gbox-label">${label}:</span> ${innerHtml}</div>`;
}

function renderChoices(items, ctx) {
  const letters = 'ABCDEFGH';
  const lis = items
    .map((it, k) => `<li><button type="button" class="choice" data-choice="${letters[k]}"><span class="choice-letter">(${letters[k]})</span> <span class="choice-text">${renderInline(it.trim(), ctx)}</span></button></li>`)
    .join('');
  return `<ol class="choices">${lis}</ol>`;
}

// ---------------------------------------------------------------------------
// Environments
// ---------------------------------------------------------------------------

const THM_ENVS = { theorem: 'Teorema', lemma: 'Lemma', definition: 'Definisi', sifat: 'Sifat', properti: 'Sifat', akibat: 'Akibat', soal: 'Contoh' };

function renderEnv(env, body, ctx) {
  if (env in DISPLAY_ENVS) {
    const wrap = DISPLAY_ENVS[env];
    const tex = wrap ? `\\begin{${wrap}}${body}\\end{${wrap}}` : body;
    return `<div class="math-display">${renderMath(tex, true, ctx)}</div>`;
  }
  if (env === 'tikzpicture' || env === 'tikzcd') {
    const code = `\\begin{${env}}${body}\\end{${env}}`;
    return ctx.tikz(`${ctx.tikzPrefix ? ctx.tikzPrefix() : ''}${code}`, ctx.noIndex ? null : figureKeySource(code));
  }
  if (env === 'itemize' || env === 'enumerate') {
    const tag = env === 'itemize' ? 'ul' : 'ol';
    // optional [label=(\alph*)] right after \begin{enumerate}
    let b = body;
    let cls = '';
    if (/^\s*\[/.test(b)) {
      const g = readGroup(b, b.indexOf('['), '[', ']');
      const opt = g[0];
      if (/\\alph/.test(opt)) cls = 'list-alpha';
      else if (/\\Alph/.test(opt)) cls = 'list-Alpha';
      else if (/\\roman/.test(opt)) cls = 'list-roman';
      if (cls && /\(\\/.test(opt)) cls += ' list-paren';
      b = b.slice(g[1]);
    }
    const items = splitItems(b);
    return `<${tag}${cls ? ` class="${cls}"` : ''}>${items.map((it) => (it.label !== null ? `<li class="has-label"><span class="li-label">${renderInline(it.label, ctx)}</span> ${renderBlocks(it.text, ctx)}</li>` : `<li>${renderBlocks(it.text, ctx)}</li>`)).join('')}</${tag}>`;
  }
  if (THM_ENVS[env]) {
    // \begin{theorem}[Rumus ABC] ... : numbered per chapter like the book (shared counter)
    let b = body;
    let note = '';
    if (/^\s*\[/.test(b)) { const g = readGroup(b, b.indexOf('['), '[', ']'); note = g[0]; b = b.slice(g[1]); }
    const c = ctx.counters;
    let num = '';
    if (c) num = env === 'soal' ? `${c.chap}.${++c.contoh}` : `${c.chap}.${++c.thm}`;
    const label = `${THM_ENVS[env]}${num ? ' ' + num : ''}`;
    return `<div class="thm thm-${env}"><span class="thm-label">${label}</span>${note ? ` <span class="thm-note">(${renderInline(note, ctx)})</span>` : ''}<span class="thm-dot">.</span> ${renderBlocks(b, ctx)}</div>`;
  }
  if (env === 'proof') {
    let b = body;
    let title = 'Bukti';
    if (/^\s*\[/.test(b)) { const g = readGroup(b, b.indexOf('['), '[', ']'); title = renderInline(g[0], ctx); b = b.slice(g[1]); }
    return `<div class="proof"><span class="proof-label">${title}.</span> ${renderBlocks(b, ctx)}<span class="qed">∎</span></div>`;
  }
  if (env === 'figure' || env === 'subfigure' || env === 'wrapfigure') {
    let b = body;
    if (/^\s*\[/.test(b)) b = b.slice(readGroup(b, b.indexOf('['), '[', ']')[1]);
    if (env !== 'figure') b = b.slice(readArgs(b, 0, env === 'wrapfigure' ? 2 : 1, false).end);
    return `<figure class="tex-figure">${renderBlocks(b, ctx)}</figure>`;
  }
  if (env === 'catatan' || env === 'strategi') {
    const label = env === 'catatan' ? 'Catatan' : 'Strategi';
    return `<div class="gbox gbox-${env}"><span class="gbox-label">${label}.</span> ${renderBlocks(body, ctx)}</div>`;
  }
  if (env === 'center') return `<div class="center">${renderBlocks(body, ctx)}</div>`;
  if (env === 'minipage') {
    // \begin{minipage}[t]{0.9\textwidth}  -> drop the width argument
    const a = readArgs(body, 0, 1);
    return renderBlocks(body.slice(a.end), ctx);
  }
  if (env === 'questionbox' || env === 'multicols' || env === 'flushleft' || env === 'quote' || env === 'flushright' || env === 'small' || env === 'varwidth') {
    let b = body;
    if (env === 'multicols' || env === 'varwidth') b = b.slice(readArgs(b, 0, 1).end);
    return renderBlocks(b, ctx);
  }
  if (STEP_ENVS[env]) {
    const a = readArgs(body, 0, 1, false);
    let title = a.args[0] || '';
    const titleHtml = /\\steptitle/.test(title)
      ? renderInline(title, ctx)
      : stepTitle(STEP_ENVS[env], renderInline(title, ctx));
    return `<section class="step step-${STEP_ENVS[env]}"><h3 class="step-title">${titleHtml}</h3><div class="step-body">${renderBlocks(body.slice(a.end), ctx)}</div></section>`;
  }
  if (BOX_ENVS[env]) {
    const [kind] = BOX_ENVS[env];
    return guidanceBox(kind, renderBlocks(body, ctx));
  }
  if (env === 'answerbox') return `<div class="answer-box">${renderBlocks(body, ctx)}</div>`;
  if (env === 'tabular' || env === 'tabular*' || env === 'tabularx') {
    const a = readArgs(body, 0, env === 'tabular' ? 1 : 2);
    return renderTable(body.slice(a.end), ctx, a.args[a.args.length - 1] || '');
  }
  if (env === 'table' || env === 'quotation' || env === 'minipage' || env === 'description') return renderBlocks(body.replace(env === 'minipage' ? /^(?:\[[^\]]*\])*\{[^{}]*\}/ : /^\[[^\]]*\]/, ''), ctx);
  ctx.warn(`Unknown environment ${env} (rendered as plain content)`);
  return renderBlocks(body, ctx);
}

// splits at a separator (& or \\\\) that is not inside {...}, $...$ or an environment (a picture in a cell)
function splitTop(src, sep) {
  const out = [];
  let depth = 0, math = false, last = 0;
  for (let i = 0; i < src.length; i++) {
    if (!depth && !math && src.startsWith(sep, i)) {
      out.push(src.slice(last, i));
      i += sep.length - 1;
      last = i + 1;
      continue;
    }
    if (src[i] === '\\') {
      const m = /^\\(begin|end)\{/.exec(src.slice(i, i + 8));
      if (m) { depth += m[1] === 'begin' ? 1 : -1; i = src.indexOf('}', i); if (i < 0) break; } else i++;
    } else if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    else if (src[i] === '$') math = !math;
  }
  out.push(src.slice(last));
  return out;
}
const CELL_COLORS = { gray: '#808080', black: '#000000', red: '#E5484D', blue: '#3E63DD', green: '#30A46C', yellow: '#F5D90A', orange: '#F76B15', cyan: '#00A2C7', pink: '#D6409F', purple: '#8E4EC6', violet: '#8E4EC6', brown: '#AD7F58', teal: '#12A594' };
function cellColor(name) {
  const m = /^\s*([a-z]+)(?:!(\d+))?/.exec(name || '');
  if (!m || !CELL_COLORS[m[1]]) return '';
  return CELL_COLORS[m[1]] + Math.round((m[2] === undefined ? 100 : Math.min(100, Number(m[2]))) * 2.55).toString(16).padStart(2, '0');
}
function renderTable(body, ctx, spec) {
  // no | in the columns: a layout such as a written-out sum, with a line only where the source has one
  const plain = !/\|/.test(spec);
  const lines = [];
  const rows = splitTop(body, '\\\\').map((r) => r.replace(/^\s*\[[\d.]+\s*(?:pt|em|ex|mm|cm)\]/, '')
    .replace(/\\(?:hline|toprule|midrule|bottomrule)(?![A-Za-z])(?:\[[^\]]*\])?|\\(?:cline|cmidrule)(?:\([lr]*\))?\{[^{}]*\}/g, (w) => (/cline|cmidrule/.test(w) ? '' : '\u0001')).trim()).filter((r) => {
    if (r.replace(/\u0001|\s/g, '')) { lines.push(r.includes('\u0001')); return true; }
    return false;
  }).map((r) => r.replace(/\u0001/g, '').trim());
  const busy = []; // rows still covered by a \multirow, per column
  return `<table class="tex-table${plain ? ' tex-plain' : ''}">${rows.map((r, k) => {
    let col = 0;
    return `<tr${plain && lines[k] ? ' class="line"' : ''}>${splitTop(r, '&').map((cell) => {
      let c = cell.trim(), attr = '', span = 1, m;
      if ((m = /^\\multicolumn\s*\{\s*(\d+)\s*\}/.exec(c))) {
        const a = readArgs(c, '\\multicolumn'.length, 3, false);
        span = Number(m[1]); attr += ` colspan="${span}"`;
        c = (a.args[2] + c.slice(a.end)).trim();
      }
      const at = col;
      col += span;
      if (busy[at] > 0) { busy[at]--; if (!c) return ''; }
      if ((m = /^\\multirow\s*(?:\[[^\]]*\])?\{\s*(\d+)\s*\}/.exec(c))) {
        const a = readArgs(c, '\\multirow'.length, 3);
        for (let k = at; k < at + span; k++) busy[k] = Number(m[1]) - 1;
        attr += ` rowspan="${m[1]}"`;
        c = (a.args[2] || '').trim();
      }
      c = c.replace(/\\cellcolor(?:\[[^\]]*\])?\{([^{}]*)\}/, (_, n) => { const w = cellColor(n); if (w) attr += ` style="background:${w}"`; return ''; });
      return `<td${attr}>${renderInline(c.trim(), ctx)}</td>`;
    }).join('')}</tr>`;
  }).join('')}</table>`;
}

function splitItems(body) {
  // split on top-level \item (not inside nested lists)
  const items = [];
  let depth = 0;
  let cur = null;
  const re = /\\begin\{(itemize|enumerate)\}|\\end\{(itemize|enumerate)\}|\\item\b(\s*\[[^\]]*\])?/g;
  let label = null;
  let last = 0;
  let m;
  while ((m = re.exec(body))) {
    if (m[1]) depth++;
    else if (m[2]) depth--;
    else if (depth === 0) {
      if (cur !== null) items.push({ text: cur + body.slice(last, m.index), label });
      cur = '';
      label = m[3] ? m[3].trim().slice(1, -1) : null;
      last = m.index + m[0].length;
    }
  }
  if (cur !== null) items.push({ text: cur + body.slice(last), label });
  return items;
}

// ---------------------------------------------------------------------------
// Blocks (paragraphs)
// ---------------------------------------------------------------------------

const BLOCK_START = /^\s*(<div|<section|<ol|<ul|<table|<figure|<h\d)/;

// A formula that holds nothing but a tabular is a table: its cells are text, not math.
const TABLE_AS_MATH = /(\$\$?|\\\[)\s*(?:\\begingroup\s*|\\(?:setlength|renewcommand)\{[^{}]*\}\{[^{}]*\}\s*|\\(?:small|footnotesize|normalsize|centering|displaystyle)\s*)*(\\begin\{tabular\}(?:\[[tcb]\])?\{[^{}]*\|[^{}]*\}(?:(?!\\(?:begin|end)\{tabular\})[\s\S])*\\end\{tabular\})\s*(?:\\endgroup)?\s*(\$\$?|\\\])/g;

function renderBlocks(src, ctx) {
  const html = renderInline(src.trim().replace(TABLE_AS_MATH, (_, a, t) => `\n\n${t}\n\n`), ctx);
  // Split into paragraphs on blank lines, but keep block elements unwrapped.
  return html
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && p !== '<br>')
    .map((p) => (BLOCK_START.test(p) && !/<\/(div|section|ol|ul|table|figure)>\s*[^<\s]/.test(p) ? p : `<p>${p}</p>`))
    .join('\n');
}

return {
  stripComments,
  figureKeySource,
  readGroup,
  findEnvEnd,
  renderBlocks,
  renderInline,
  renderMath,
  escapeHtml,
};
});

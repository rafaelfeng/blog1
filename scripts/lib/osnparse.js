// Parsing and writing the OSN book's LaTeX (inti.tex and bab/*.tex).
//
// Shared by the site builder (Node) and the web editor (browser), so both
// read the book the same way. Every parse result keeps the character range it
// came from: the editor rewrites only that range and leaves the rest of the
// file (comments, spacing, theory text) exactly as it was.
//
// To support a new kind of block (e.g. \begin{theorem}), add a parseX /
// serializeX pair here and a panel in src/editor/panels/.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OSNParse = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ helpers

  // true when position idx sits after an unescaped % on its line
  function isCommented(text, idx) {
    const lineStart = text.lastIndexOf('\n', idx - 1) + 1;
    for (let i = lineStart; i < idx; i++) {
      if (text[i] === '%' && (i === 0 || text[i - 1] !== '\\')) return true;
    }
    return false;
  }

  // balanced {...} starting at text[i] === '{' -> [inner, indexAfter]
  function readGroup(text, i, open = '{', close = '}') {
    let depth = 0;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (c === '\\') { j++; continue; }
      if (c === '%') { const nl = text.indexOf('\n', j); j = nl < 0 ? text.length : nl; continue; }
      if (c === open) depth++;
      else if (c === close && --depth === 0) return [text.slice(i + 1, j), j + 1];
    }
    throw new Error(`Kurung kurawal tidak seimbang di dekat: ${text.slice(i, i + 50)}`);
  }

  function findAll(text, re) {
    const out = [];
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) if (!isCommented(text, m.index)) out.push(m);
    return out;
  }

  function replaceRange(text, start, end, insert) {
    return text.slice(0, start) + insert + text.slice(end);
  }

  // ------------------------------------------------------------------ inti.tex outline

  // { parts: [{ title, babs: [slug] }], start, end } where start..end is the
  // region holding the \part / \bab lines (between \mainmatter and \backmatter)
  function parseOutline(inti) {
    const mm = findAll(inti, /\\mainmatter/g)[0];
    const bm = findAll(inti, /\\backmatter/g)[0];
    const from = mm ? mm.index + mm[0].length : 0;
    const to = bm ? bm.index : inti.length;
    const region = inti.slice(from, to);
    const parts = [];
    for (const m of findAll(region, /\\part\{([^}]*)\}|\\bab\{([^}]*)\}/g)) {
      if (m[1] !== undefined) parts.push({ title: m[1].trim(), babs: [] });
      else {
        if (!parts.length) parts.push({ title: '', babs: [] });
        parts[parts.length - 1].babs.push(m[2].trim());
      }
    }
    return { parts, start: from, end: to };
  }

  function serializeOutline(inti, parts) {
    const o = parseOutline(inti);
    const body = '\n' + parts
      .map((p) => `${p.title ? `\\part{${p.title}}\n` : ''}${p.babs.map((b) => `    \\bab{${b}}\n`).join('')}`)
      .join('\n') + '\n';
    return replaceRange(inti, o.start, o.end, body);
  }

  // ------------------------------------------------------------------ chapter title

  function chapterTitle(src) {
    const m = findAll(src, /\\chapter\*?(?:\[[^\]]*\])?\{/g)[0];
    if (!m) return null;
    const g = readGroup(src, m.index + m[0].length - 1);
    return { title: g[0], start: m.index + m[0].length, end: g[1] - 1 };
  }

  function setChapterTitle(src, title) {
    const t = chapterTitle(src);
    return t ? replaceRange(src, t.start, t.end, title) : `\\chapter{${title}}\n` + src;
  }

  function newChapter(title, label) {
    return `% !TEX root = ../buku-guru.tex
\\chapter{${title}}\\label{${label}}
\\isibab
\\section{Pengantar}
Tulis pengantar bab di sini.

\\section{Latihan Soal}
\\begin{latihan}
\\item[1] Tulis soal pertama di sini.
    \\petunjuk{Petunjuk pertama.}
    \\kunci{Jawaban.}
    \\sol{Penyelesaian.}
\\end{latihan}
`;
  }

  // ------------------------------------------------------------------ latihan items

  const ITEM_CMDS = ['petunjuk', 'sol', 'solusi', 'altsol', 'kunci', 'labelsoal'];

  // pull \name{...} out of an item: [ [{name, body}], restText ]
  function takeCommands(text, names) {
    const found = [];
    let rest = '';
    let pos = 0;
    const re = new RegExp(`\\\\(${names.join('|')})\\s*\\{`, 'g');
    let m;
    while ((m = re.exec(text))) {
      if (isCommented(text, m.index)) continue;
      const g = readGroup(text, m.index + m[0].length - 1);
      found.push({ name: m[1], body: g[0] });
      rest += text.slice(pos, m.index);
      pos = g[1];
      re.lastIndex = g[1];
    }
    rest += text.slice(pos);
    return [found, rest];
  }

  function parseItem(text, head) {
    const [cmds, rest] = takeCommands(text, ITEM_CMDS);
    let statement = rest.trim();
    let source = '';
    const sm = /^\\textbf\s*\{\s*\(([^{}]*(?:\{[^{}]*\}[^{}]*)*)\)\s*\}\s*/.exec(statement);
    if (sm) { source = sm[1].trim(); statement = statement.slice(sm[0].length); }
    const all = (n) => cmds.filter((c) => n.includes(c.name)).map((c) => c.body.trim());
    return {
      level: head.level,
      uraian: head.uraian,
      source,
      statement,
      label: all(['labelsoal'])[0] || '',
      hints: all(['petunjuk']),
      kunci: all(['kunci']),
      sols: all(['sol', 'solusi']),
      alts: all(['altsol']),
      // order of the field groups as written, so a rewrite keeps it
      order: cmds.map((c) => GROUP[c.name]).filter((g, k, a) => a.indexOf(g) === k),
    };
  }
  const GROUP = { labelsoal: 'label', petunjuk: 'hints', kunci: 'kunci', sol: 'sols', solusi: 'sols', altsol: 'alts' };

  // { start, end, items: [ {start, end, ...fields} ] } ; start..end = latihan body
  function parseLatihan(src) {
    const b = findAll(src, /\\begin\{latihan\}/g)[0];
    if (!b) return null;
    const e = findAll(src, /\\end\{latihan\}/g).find((m) => m.index > b.index);
    const start = b.index + b[0].length;
    const end = e ? e.index : src.length;
    const body = src.slice(start, end);
    const heads = findAll(body, /\\item\[(\d)(u?)\]/g);
    const items = heads.map((m, k) => {
      const s = m.index;
      const t = k + 1 < heads.length ? heads[k + 1].index : body.length;
      const fields = parseItem(body.slice(s + m[0].length, t), { level: Number(m[1]), uraian: m[2] === 'u' });
      return { ...fields, start: start + s, end: start + t, raw: body.slice(s, t) };
    });
    return { start, end, items };
  }

  function serializeItem(it) {
    const lines = [];
    const src = it.source ? `\\textbf{(${it.source})} ` : '';
    lines.push(`\\item[${it.level}${it.uraian ? 'u' : ''}] ${src}${(it.statement || '').trim()}`);
    const emit = {
      label: () => { if (it.label) lines.push(`    \\labelsoal{${it.label}}`); },
      hints: () => { for (const h of it.hints || []) if (h.trim()) lines.push(`    \\petunjuk{${h.trim()}}`); },
      kunci: () => { for (const k of it.kunci || []) if (k.trim()) lines.push(`    \\kunci{${k.trim()}}`); },
      sols: () => { for (const s of it.sols || []) if (s.trim()) lines.push(`    \\sol{${s.trim()}}`); },
      alts: () => { for (const a of it.alts || []) if (a.trim()) lines.push(`    \\altsol{${a.trim()}}`); },
    };
    const order = (it.order || []).concat(['label', 'hints', 'kunci', 'sols', 'alts']).filter((g, k, a) => a.indexOf(g) === k);
    order.forEach((g) => emit[g]());
    return lines.join('\n') + '\n\n';
  }

  // Write a whole list of items back into the latihan block (used after add/move/delete).
  function writeLatihan(src, items) {
    const lat = parseLatihan(src);
    if (!lat) throw new Error('Bab ini belum punya \\begin{latihan}');
    const firstStart = lat.items.length ? lat.items[0].start : lat.start;
    const lastEnd = lat.items.length ? lat.items[lat.items.length - 1].end : lat.start;
    const prefix = lat.items.length ? '' : '\n';
    // Untouched items keep their original text (raw), so a save only changes what was edited.
    const text = items.map((it) => (typeof it.raw === 'string' ? (/\n\s*$/.test(it.raw) ? it.raw : it.raw + '\n\n') : serializeItem(it))).join('');
    return replaceRange(src, firstStart, lastEnd, prefix + text);
  }

  // ------------------------------------------------------------------ contoh (examples)

  // \begin{soal}[note] statement \end{soal}  followed by  \contohS{penyelesaian}
  function parseContoh(src) {
    const out = [];
    for (const m of findAll(src, /\\begin\{soal\}/g)) {
      let i = m.index + m[0].length;
      let note = '';
      const ws = /^\s*/.exec(src.slice(i))[0].length;
      if (src[i + ws] === '[') { const g = readGroup(src, i + ws, '[', ']'); note = g[0]; i = g[1]; }
      const e = src.indexOf('\\end{soal}', i);
      if (e < 0) break;
      const statement = src.slice(i, e).trim();
      let end = e + '\\end{soal}'.length;
      let penyelesaian = '';
      const after = /^\s*\\contohS\s*\{/.exec(src.slice(end));
      if (after) {
        const g = readGroup(src, end + after[0].length - 1);
        penyelesaian = g[0].trim();
        end = g[1];
      }
      out.push({ start: m.index, end, note, statement, penyelesaian });
    }
    return out;
  }

  function serializeContoh(c) {
    return `\\begin{soal}${c.note ? `[${c.note}]` : ''}\n    ${(c.statement || '').trim()}\n\\end{soal}\n\\contohS{${(c.penyelesaian || '').trim()}}`;
  }

  // ------------------------------------------------------------------ materi (chapter materials)
  //
  // The region between \chapter{...} and the "Latihan" section is split into blocks:
  //   heading  \section / \subsection / \subsubsection  {title, level, label}
  //   thm      theorem, lemma, definition, sifat, properti, akibat, catatan, strategi  {env, note, body}
  //   contoh   \begin{soal}[note]...\end{soal} \contohS{...} \altsol{...}  {note, statement, sol, alts}
  //   proof    \begin{proof}[title] ... \end{proof}  {note, body}
  //   figure   center / figure environments with a picture  {body = full code}
  //   text     a paragraph  {body}
  //   raw      anything else  {body = full code}
  // Every block keeps `raw` (its exact text, including the comments and spacing in front of it).
  // writeMateri() writes untouched blocks back byte for byte and serializes only the edited ones.

  const THM_ENVS = ['theorem', 'lemma', 'definition', 'sifat', 'properti', 'akibat'];
  const BLOCK_ENVS = THM_ENVS.concat(['soal', 'proof', 'center', 'figure', 'catatan', 'strategi', 'enumerate', 'itemize', 'align*', 'align', 'equation', 'equation*', 'tikzpicture', 'tabular', 'minipage', 'multicols']);

  function materiRange(src) {
    const ch = findAll(src, /\\chapter\*?(?:\[[^\]]*\])?\{/g)[0];
    let from = 0;
    if (ch) {
      from = readGroup(src, ch.index + ch[0].length - 1)[1];
      const lab = /^[ \t]*\\label\{[^}]*\}/.exec(src.slice(from));
      if (lab) from += lab[0].length;
    }
    const lat = findAll(src, /\\begin\{latihan\}/g)[0];
    let to = lat ? lat.index : src.length;
    const secs = findAll(src.slice(0, to), /\\section\*?\{[^}]*Latihan[^}]*\}/g);
    if (secs.length && secs[secs.length - 1].index >= from) to = secs[secs.length - 1].index;
    // leave the line break before the Latihan heading outside the region
    while (to > from && /[ \t]/.test(src[to - 1])) to--;
    return { from, to };
  }

  // index just after \end{env} matching the \begin{env} at i
  function envEnd(text, i, env) {
    const re = new RegExp('\\\\(begin|end)\\{' + env.replace(/\*/g, '\\*') + '\\}', 'g');
    re.lastIndex = i;
    let depth = 0;
    let m;
    while ((m = re.exec(text))) {
      if (isCommented(text, m.index)) continue;
      depth += m[1] === 'begin' ? 1 : -1;
      if (depth === 0) return m.index + m[0].length;
    }
    throw new Error(`\\begin{${env}} tanpa \\end{${env}}`);
  }

  function optArg(text, i) {
    const ws = /^\s*/.exec(text.slice(i))[0].length;
    if (text[i + ws] !== '[') return ['', i];
    const g = readGroup(text, i + ws, '[', ']');
    return [g[0], g[1]];
  }

  // end of a paragraph starting at i: a blank line or a block start at depth 0
  function paragraphEnd(text, i) {
    let depth = 0;
    let envDepth = 0;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (c === '%') { const nl = text.indexOf('\n', j); if (nl < 0) return text.length; j = nl - 1; continue; }
      if (c === '\\') {
        const m = /^\\(begin|end)\{([^}]*)\}/.exec(text.slice(j, j + 40));
        if (m) {
          if (depth === 0 && envDepth === 0 && m[1] === 'begin' && j > i && BLOCK_ENVS.indexOf(m[2]) >= 0 && /\n[ \t]*$/.test(text.slice(i, j))) return trimEnd(text, i, j);
          envDepth += m[1] === 'begin' ? 1 : -1;
          j += m[0].length - 1;
          continue;
        }
        if (depth === 0 && envDepth === 0 && j > i && /^\\(sub)*section\b/.test(text.slice(j, j + 20)) && /\n[ \t]*$/.test(text.slice(i, j))) return trimEnd(text, i, j);
        j++;
        continue;
      }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '\n' && depth <= 0 && envDepth <= 0 && /^\n[ \t]*\n/.test(text.slice(j, j + 40))) return j;
    }
    return text.length;
  }
  function trimEnd(text, i, j) {
    while (j > i && /\s/.test(text[j - 1])) j--;
    return j;
  }

  function parseMateri(src) {
    const { from, to } = materiRange(src);
    const text = src.slice(0, to);
    const blocks = [];
    let i = from;
    while (i < to) {
      // leading whitespace and whole-line comments belong to the next block
      let p = i;
      for (;;) {
        const ws = /^\s*/.exec(text.slice(p))[0].length;
        p += ws;
        if (text[p] === '%') { const nl = text.indexOf('\n', p); p = nl < 0 ? to : nl; continue; }
        break;
      }
      if (p >= to) break;
      const lead = text.slice(i, p);
      let b;
      let m;
      if ((m = /^\\(section|subsection|subsubsection)(\*?)/.exec(text.slice(p, p + 20)))) {
        let k = p + m[0].length;
        const [short, k2] = optArg(text, k);
        k = k2 + /^\s*/.exec(text.slice(k2))[0].length;
        const g = readGroup(text, k);
        let end = g[1];
        let label = '';
        const lab = /^[ \t]*\n?[ \t]*\\label\{([^}]*)\}/.exec(text.slice(end));
        if (lab) { label = lab[1]; end += lab[0].length; }
        b = { kind: 'heading', level: m[1], star: !!m[2], short, title: g[0], label, end };
      } else if ((m = /^\\begin\{([^}]+)\}/.exec(text.slice(p, p + 60)))) {
        const env = m[1];
        const end = envEnd(text, p, env);
        const inner = text.slice(p + m[0].length, end - ('\\end{' + env + '}').length);
        if (THM_ENVS.indexOf(env) >= 0 || env === 'proof' || env === 'catatan' || env === 'strategi') {
          const [note, k] = optArg(inner, 0);
          b = { kind: env === 'proof' ? 'proof' : 'thm', env, note, body: inner.slice(k).trim(), end };
        } else if (env === 'soal') {
          const [note, k] = optArg(inner, 0);
          b = { kind: 'contoh', note, statement: inner.slice(k).trim(), sol: '', alts: [], end };
          let e = end;
          for (;;) {
            const a = /^\s*\\(contohS|altsol)\s*\{/.exec(text.slice(e));
            if (!a) break;
            const g = readGroup(text, e + a[0].length - 1);
            if (a[1] === 'contohS' && !b.sol) b.sol = g[0].trim(); else b.alts.push(g[0].trim());
            e = g[1];
          }
          b.end = e;
        } else {
          const code = text.slice(p, end);
          b = { kind: /tikzpicture|includegraphics/.test(code) && /^(center|figure|tikzpicture)$/.test(env) ? 'figure' : 'raw', env, body: code, end };
        }
      } else {
        const end = paragraphEnd(text, p);
        const body = text.slice(p, end);
        b = { kind: /^\\[a-zA-Z]+\s*$/.test(body.trim()) ? 'raw' : 'text', body, end: end };
      }
      b.lead = lead;
      b.start = i;
      b.raw = text.slice(i, b.end);
      delete b.end;
      blocks.push(b);
      i = b.start + b.raw.length;
    }
    return { from, to, blocks, tail: src.slice(i, to) };
  }

  function serializeBlock(b) {
    const t = (x) => (x || '').trim();
    switch (b.kind) {
      case 'heading':
        return `\\${b.level || 'section'}${b.star ? '*' : ''}${b.short ? `[${b.short}]` : ''}{${t(b.title)}}${b.label ? `\\label{${b.label}}` : ''}`;
      case 'thm':
        return `\\begin{${b.env || 'theorem'}}${b.note ? `[${t(b.note)}]` : ''}\n${t(b.body)}\n\\end{${b.env || 'theorem'}}`;
      case 'proof':
        return `\\begin{proof}${b.note ? `[${t(b.note)}]` : ''}\n${t(b.body)}\n\\end{proof}`;
      case 'contoh':
        return `\\begin{soal}${b.note ? `[${t(b.note)}]` : ''}\n${t(b.statement)}\n\\end{soal}\n\\contohS{${t(b.sol)}}` +
          (b.alts || []).filter((a) => t(a)).map((a) => `\n\\altsol{${t(a)}}`).join('');
      default:
        return t(b.body);
    }
  }

  function writeMateri(src, blocks) {
    const cur = parseMateri(src);
    const text = blocks.map((b) => (typeof b.raw === 'string' ? b.raw : (b.lead != null && b.lead !== '' ? b.lead : '\n\n') + serializeBlock(b))).join('');
    return replaceRange(src, cur.from, cur.to, text + (cur.tail || '\n\n'));
  }

  return {
    isCommented, readGroup, findAll, replaceRange,
    parseOutline, serializeOutline,
    chapterTitle, setChapterTitle, newChapter,
    takeCommands, parseItem, parseLatihan, serializeItem, writeLatihan,
    parseContoh, serializeContoh,
    THM_ENVS, parseMateri, serializeBlock, writeMateri,
  };
});

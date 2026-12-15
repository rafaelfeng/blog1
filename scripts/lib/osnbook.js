// Reads the OSN book source (inti.tex + bab/*.tex, the format of gaya.tex /
// osn-soal.lua) and turns every Latihan Soal item into a website problem.
//
//   \part{Aljabar}            -> part
//   \bab{al-manipulasi}       -> chapter (number = order in the book, like the PDF)
//   \item[2u] ...             -> problem 1.7, level 2, type uraian
//     \petunjuk{...}          -> hints (public, opened one at a time)
//     \kunci{...}             -> Jawaban            (teachers only)
//     \sol{...} / \solusi{}   -> Penyelesaian       (teachers only)
//     \altsol{...}            -> Penyelesaian alternatif (teachers only)
//     \labelsoal{x}           -> \ref{x} elsewhere prints the problem number
//
// \ref to theorems, sections, chapters, examples and equations is resolved with
// the same numbering as the printed book.

'use strict';

const fs = require('fs');
const path = require('path');
const tex = require('./tex');
const osnparse = require('./osnparse');

const THEOREM_ENVS = ['theorem', 'lemma', 'definition', 'sifat', 'properti', 'akibat'];

function readFileSafe(f) {
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
}

// Order of parts and chapters, from inti.tex
function readOutline(srcDir) {
  const inti = tex.stripComments(readFileSafe(path.join(srcDir, 'inti.tex')) || '');
  const main = inti.split('\\mainmatter')[1] || inti;
  const body = main.split('\\backmatter')[0];
  const parts = [];
  const re = /\\part\{([^}]*)\}|\\bab\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(body))) {
    if (m[1] !== undefined) parts.push({ title: m[1].trim(), babs: [] });
    else {
      if (!parts.length) parts.push({ title: '', babs: [] });
      parts[parts.length - 1].babs.push(m[2].trim());
    }
  }
  return parts;
}

// Walk a chapter in source order and give every \label the number the book prints.
function collectLabels(src, chapNum, babSlug, labels) {
  let sec = 0, sub = 0, thm = 0, contoh = 0, eq = 0, fig = 0, soal = 0;
  let current = String(chapNum);
  let currentKind = 'bab';
  let inLatihan = false;
  const re = /\\chapter\*?\{|\\section(\*?)\{|\\subsection(\*?)\{|\\begin\{(\w+\*?)\}|\\end\{latihan\}|\\item\[(\d)u?\]|\\(?:label|labelsoal)\{([^}]*)\}|\\caption\b|\\tag\{([^}]*)\}|\\\\/g;
  let m;
  while ((m = re.exec(src))) {
    const t = m[0];
    if (t.startsWith('\\chapter')) { current = String(chapNum); currentKind = 'bab'; }
    else if (t.startsWith('\\section')) { if (!m[1]) { sec++; sub = 0; current = `${chapNum}.${sec}`; currentKind = 'subbab'; } }
    else if (t.startsWith('\\subsection')) { if (!m[2]) { sub++; current = `${chapNum}.${sec}.${sub}`; currentKind = 'subbab'; } }
    else if (m[3]) {
      const env = m[3];
      if (THEOREM_ENVS.includes(env)) { thm++; current = `${chapNum}.${thm}`; currentKind = 'teorema'; }
      else if (env === 'soal') { contoh++; current = `${chapNum}.${contoh}`; currentKind = 'contoh'; }
      else if (env === 'equation' || env === 'align' || env === 'gather' || env === 'eqnarray') { eq++; current = `(${chapNum}.${eq})`; currentKind = 'persamaan'; }
      else if (env === 'latihan') { inLatihan = true; }
    }
    else if (t === '\\end{latihan}') inLatihan = false;
    else if (m[4] && inLatihan) { soal++; current = `${chapNum}.${soal}`; currentKind = 'soal'; }
    else if (t === '\\caption') { fig++; current = `${chapNum}.${fig}`; currentKind = 'gambar'; }
    else if (m[6] !== undefined) { current = `(${m[6]})`; currentKind = 'persamaan'; }
    else if (m[5] !== undefined) {
      labels[m[5].trim()] = { text: current, kind: currentKind, bab: babSlug, soal: currentKind === 'soal' ? soal : null };
    }
  }
  return soal;
}

module.exports = function loadOsnBook({ bookDir, meta, makeCtx, render, log }) {
  const srcDir = path.join(bookDir, meta.source || 'buku');
  const outline = readOutline(srcDir);
  if (!outline.length) {
    log('error', path.relative(process.cwd(), srcDir), 'no \\part / \\bab found in inti.tex');
    return [];
  }

  // pass 1: numbers and labels for the whole book
  const labels = {};
  const chapters = [];
  let num = 0;
  for (const part of outline) {
    for (const bab of part.babs) {
      num++;
      const file = path.join(srcDir, 'bab', `${bab}.tex`);
      const raw = readFileSafe(file);
      if (raw === null) {
        log('warn', `bab/${bab}.tex`, 'listed in inti.tex but the file is missing');
        continue;
      }
      const src = tex.stripComments(raw);
      const title = (/\\chapter\*?(?:\[[^\]]*\])?\{([^}]*)\}/.exec(src) || [])[1] || bab;
      collectLabels(src, num, bab, labels);
      chapters.push({ part: part.title, bab, number: num, title: title.trim(), src, file });
    }
  }

  // pass 2: problems
  const problemsInput = [];
  const parts = outline.map((p) => ({ title: p.title, chapters: [] }));
  for (const ch of chapters) {
    const where = path.relative(process.cwd(), ch.file);
    const lat = osnparse.parseLatihan(ch.src);
    const chapter = { slug: ch.bab, title: ch.title, number: ch.number, description: '', problems: [], materiSrc: materiOf(ch.src, lat), where };
    if (lat) {
      lat.items.forEach((it, k) => {
        const n = k + 1;
        const number = `${ch.number}.${n}`;
        problemsInput.push({
          chapter, n, number, level: Math.min(3, Math.max(1, it.level)), uraian: it.uraian, source: it.source,
          statement: it.statement, hints: it.hints, kunci: it.kunci, sols: it.sols, alts: it.alts,
          label: it.label, where: `${where} soal ${number}`,
        });
      });
    } else {
      log('warn', where, 'no \\begin{latihan} in this chapter');
    }
    const part = parts.find((p) => p.title === ch.part);
    part.chapters.push(chapter);
  }

  // Resolve \ref: a label of a latihan item links to that problem's page.
  const refFor = (key) => {
    const l = labels[key];
    if (!l) return null;
    if (l.kind === 'soal') return `<a class="ref" href="{{ROOT}}{{BOOK}}/${l.bab}/soal-${l.text.replace('.', '-')}/index.html">${l.text}</a>`;
    return l.text;
  };

  const problems = [];
  for (const p of problemsInput) {
    const ctx = makeCtx(p.where, path.join(srcDir, 'gambar'));
    ctx.ref = refFor;
    let prefix = '';
    ctx.addTikzPrefix = (code) => { prefix += code + '\n'; };
    ctx.tikzPrefix = () => prefix;
    try {
      const statementHtml = tex.renderBlocks(p.statement, ctx);
      const hintsHtml = p.hints.map((h) => tex.renderBlocks(h, ctx));
      ctx.noIndex = true; // pictures in solutions stay out of the public editor preview index
      let solutionHtml = '';
      for (const k of p.kunci) solutionHtml += `<div class="kunci"><span class="kunci-label">Jawaban:</span> ${tex.renderInline(k.trim(), ctx)}</div>`;
      for (const s of p.sols) solutionHtml += `<div class="penyelesaian"><span class="pen-label">Penyelesaian.</span> ${tex.renderBlocks(s, ctx)}</div>`;
      for (const a of p.alts) solutionHtml += `<div class="penyelesaian alt"><span class="pen-label">Penyelesaian alternatif.</span> ${tex.renderBlocks(a, ctx)}</div>`;
      if (!p.sols.length && !p.kunci.length) log('warn', p.where, 'no \\sol or \\kunci yet');
      problems.push({ ...p, statementHtml, hintsHtml, solutionHtml });
    } catch (e) {
      log('error', p.where, e.message);
    }
  }
  // Chapter materials: everything between \chapter{...} and the "Latihan" section.
  for (const part of parts) for (const c of part.chapters) {
    const ctx = makeCtx(`${c.where} (materi)`, path.join(srcDir, 'gambar'));
    ctx.ref = refFor;
    ctx.counters = { chap: c.number, sec: 0, sub: 0, thm: 0, contoh: 0 };
    let prefix = '';
    ctx.addTikzPrefix = (code) => { prefix += code + '\n'; };
    ctx.tikzPrefix = () => prefix;
    try {
      c.materiHtml = c.materiSrc.trim() ? tex.renderBlocks(c.materiSrc, ctx) : '';
      c.sections = [...c.materiHtml.matchAll(/<h2 class="mat-section" id="([^"]+)"><span class="mat-num">([^<]+)<\/span> (.*?)<\/h2>/g)].map((m) => ({ id: m[1], num: m[2], titleHtml: m[3] }));
    } catch (e) {
      log('error', `${c.where} (materi)`, e.message);
      c.materiHtml = '';
      c.sections = [];
    }
    delete c.materiSrc;
  }
  return { parts, problems };
};

function materiOf(src, lat) {
  const ch = /\\chapter\*?(?:\[[^\]]*\])?\{[^}]*\}(\\label\{[^}]*\})?/.exec(src);
  const from = ch ? ch.index + ch[0].length : 0;
  let to = lat ? src.lastIndexOf('\\begin{latihan}', lat.start) : src.length;
  const before = src.slice(from, to);
  const sec = [...before.matchAll(/\\section\*?\{[^}]*Latihan[^}]*\}/g)].pop();
  if (sec) to = from + sec.index;
  return src.slice(from, to);
}


// Gemini vision reading of PDF pages, for the intake (scripts/intake.js).
//
// scripts/pdf2tex.py reads the text layer of a PDF. That works well for TeX PDFs but makes
// mistakes on Word equations and cannot read scans well (tesseract). When the Actions secret
// GEMINI_API_KEY is set, every page is also rendered to an image and sent to Gemini, which
// writes the page back as text with the math in LaTeX ($...$). The two readings are merged
// page by page:
//   - Gemini's text is used, unless KaTeX finds more broken formulas in it than in the
//     pdf2tex text of that page (then the page stays as pdf2tex read it);
//   - pictures always come from pdf2tex (exact SVG copies out of the PDF): Gemini only
//     marks where they are ([[GAMBAR]]); on a scanned page Gemini also gives the picture's
//     box, and that part of the scan is cut out as PNG;
//   - a page Gemini could not read (network, quota, refusal) stays as pdf2tex read it.
// Pages read by Gemini start with [[GEMINI]], so their drafts are flagged for review.
//
// Without the key nothing changes: the intake uses pdf2tex alone.
//
//   GEMINI_API_KEY   the API key (Google AI Studio -> Get API key), as an Actions secret
//   GEMINI_MODEL     optional model name (default below), as an Actions variable
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const DEFAULT_MODEL = 'gemini-flash-latest';
const DEFAULT_FIGURE_MODEL = 'gemini-flash-latest'; // Pro has no free quota
const API = 'https://generativelanguage.googleapis.com/v1beta/models/';

const PROMPT = `You are transcribing one page of an Indonesian or English mathematics olympiad problem set into plain text with LaTeX math, for a problem bank.

Rules:
- Write the page in reading order. Do not translate, correct, solve or shorten anything. Keep the original wording and language, and keep a space between words exactly as printed.
- Each problem starts on its own line with its number as printed, e.g. "12. ...".
- Each multiple-choice option goes on its own line starting with a capital letter and a period: "A. ...", "B. ...", ... (also when the page writes a., (a) or A)).
- Keep section headings (e.g. "Soal Babak Penyisihan OMITS 2008", "Bagian Isian Singkat", "Solusi", "Answer") on their own line, exactly as printed.
- ALL mathematics, including single variables and numbers inside formulas, goes between $...$; a displayed formula goes between $$...$$. Use only LaTeX that KaTeX can render: \\frac, \\sqrt, ^{...}, _{...}, \\cdot, \\times, \\le, \\ge, \\ne, \\pm, \\angle, \\triangle, \\pi, \\theta, \\binom, \\lfloor x \\rfloor, \\overline{AB}, matrices with \\begin{pmatrix}...\\end{pmatrix}, \\begin{cases}...\\end{cases}, \\text{...}. No \\usepackage, no custom macros.
- Every picture, diagram, graph, or table drawn with lines is written as one line [[GAMBAR y0 x0 y1 x1]] at its place, where y0 x0 y1 x1 is its bounding box on this page image in 0-1000 coordinates (top, left, bottom, right). Do not describe the picture and do not copy the labels inside it.
- Leave out page headers, footers, page numbers and watermarks.
- Output only the transcription: no code fences, no comments.`;

// one picture -> TikZ in the house style of the book and site (latex/tikz-preamble.tex)
const FIGURE_PROMPT = `Redraw this figure from a mathematics olympiad problem as a TikZ picture for our problem bank.

Output only the code, from \\begin{tikzpicture} to \\end{tikzpicture}: no code fences, no \\usepackage, no \\usetikzlibrary, no \\documentclass, no comments.

Content:
- Keep every point, line, circle, arc, shading, tick mark, arrow, and every label, number and length shown, at the same place relative to the drawing. Leave out nothing and add nothing (no solution hints).
- Make the geometry exact: compute coordinates so that stated or visible properties hold (right angles, equal lengths, tangency, points on circles, midpoints, parallel lines). Use calc ($(A)!0.5!(B)$), intersections, polar coordinates (30:2) and \\coordinate names.
- A table or grid is drawn with \\draw grid or rectangles and nodes; a function graph with axes uses \\draw[->] axes and plot[domain=..,samples=60].

House style (follow it exactly):
- Width about 4 to 7 cm; use scale=... on the tikzpicture if needed. Default line style: thick. Default colour is set by the site (dark grey); do not set colours on ordinary lines.
- Highlighted lines or the main shape: gbB. Secondary or auxiliary lines: gbA. Shaded regions: fill=gbB!20 (or gbA!25 for a second region). Dashed hidden or auxiliary lines: dashed, gbA.
- Points: \\fill (P) circle (1.6pt); point labels as math: node[above left]{$A$}. Other text: font=\\small; lengths and numbers on segments: node[midway, font=\\small, fill=white, inner sep=1pt]{$5$} or with above/below.
- Angles: pic[draw, angle radius=0.45cm, "$\\theta$"] {angle=B--A--C}; right angles: pic[draw, angle radius=0.25cm] {right angle=B--A--C}.
- Only these TikZ libraries exist: calc, angles, quotes, positioning, intersections, through, arrows.meta, patterns, decorations.pathreplacing, decorations.markings, shapes.geometric. Do not use tkz-euclide or pgfplots.

Example of the style:
\\begin{tikzpicture}[scale=0.9]
  \\coordinate (A) at (0,0); \\coordinate (B) at (5,0); \\coordinate (C) at (1.6,3);
  \\fill[gbB!20] (A) -- (B) -- (C) -- cycle;
  \\draw[thick] (A) -- (B) -- (C) -- cycle;
  \\draw[thick, gbA, dashed] (C) -- (1.6,0) coordinate (H);
  \\pic[draw, angle radius=0.25cm] {right angle=C--H--B};
  \\foreach \\p/\\a in {A/below left, B/below right, C/above, H/below} \\fill (\\p) circle (1.6pt) node[\\a] {$\\p$};
  \\path (A) -- (B) node[midway, below=4pt, font=\\small] {$5$};
\\end{tikzpicture}`;

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// one page image -> text. fetchImpl is injectable for tests.
async function readPage(png, { key, model = DEFAULT_MODEL, fetchImpl, tries = 6, wait = 2000 } = {}) {
  return clean(await ask([{ text: PROMPT }, { inline_data: { mime_type: 'image/png', data: png.toString('base64') } }], { key, model, fetchImpl, tries, wait }));
}

// Other models to try when one is used up for the day. The free tier allows about 20 requests
// a day per model (a 65-page PDF with 37 pictures needs over 100), and every model has its own
// allowance. GEMINI_MODELS (comma separated) replaces this list; with a paid key one model is plenty.
const FALLBACK_MODELS = ['gemini-3-flash-preview', 'gemini-3.7-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const spent = new Set(); // models out of quota (or gone) in this run

function modelChain(model) {
  const extra = process.env.GEMINI_MODELS ? process.env.GEMINI_MODELS.split(',').map((m) => m.trim()).filter(Boolean) : FALLBACK_MODELS;
  return [model].concat(extra).filter((m, i, a) => a.indexOf(m) === i && !spent.has(m));
}

// one request with retries on 429 / 5xx / network errors, and the next model when one is used up
async function ask(parts, { key, model = DEFAULT_MODEL, fetchImpl = globalThis.fetch, tries = 6, wait = 2000, fallback = true } = {}) {
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: { temperature: 0 },
  };
  // GEMINI_CACHE=<dir>: keep answers, so a re-run after a converter fix costs no quota (local use)
  const cacheDir = process.env.GEMINI_CACHE;
  const cacheFile = cacheDir && require('path').join(cacheDir, require('crypto').createHash('sha256').update(JSON.stringify(body)).digest('hex').slice(0, 32) + '.txt');
  if (cacheFile && fs.existsSync(cacheFile)) return fs.readFileSync(cacheFile, 'utf8');
  let last = '';
  // GEMINI_API_KEY may hold several keys (comma separated): each Google project has its own free allowance
  const keys = String(key || '').split(/[\s,]+/).filter(Boolean);
  const models = fallback ? modelChain(model) : [model];
  const chain = [];
  for (const m of models) for (const k of keys) if (!spent.has(m) && !spent.has(`${m}|${k}`)) chain.push([m, k]);
  if (!chain.length) throw new Error('Gemini: semua model sudah habis kuotanya hari ini');
  for (const [m, k] of chain) {
    if (spent.has(m) || spent.has(`${m}|${k}`)) continue;
    let busy = 0;
    let offline = 0;
    for (let t = 0; t < tries; t++) {
      let res;
      try {
        res = await fetchImpl(`${API}${encodeURIComponent(m)}:generateContent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': k },
          body: JSON.stringify(body),
        });
      } catch (e) {
        last = e.message;
        // no connection is not the model's fault: another model will not help
        if (++offline >= 3) throw new Error(`Gemini: ${last}`);
        await sleep(wait * (t + 1));
        continue;
      }
      if (res.status === 404) { spent.add(m); last = `${m}: HTTP 404`; break; }
      if (res.status === 429 || res.status >= 500) {
        // the free tier allows only a few requests a minute: wait as long as Google asks (RetryInfo)
        const err = await res.json().catch(() => ({}));
        const msg = (err.error || {}).message || '';
        const info = ((err.error || {}).details || []).find((d) => d.retryDelay);
        const asked = info ? parseFloat(info.retryDelay) * 1000 : 0;
        last = `${m}: HTTP ${res.status}${msg ? ' ' + msg.split('\n')[0].slice(0, 120) : ''}`;
        // used up for the day (or a model the plan does not include): waiting does not help
        if (res.status === 429 && (/limit: 0\b|per day|PerDay/i.test(msg + JSON.stringify(err.error || {})) || asked > 5 * 60000)) {
          spent.add(`${m}|${k}`);
          if (process.env.GEMINI_LOG) console.error(`  gemini ${m}: kuota harian habis untuk kunci ${keys.indexOf(k) + 1}`);
          break;
        }
        // overloaded for a while: another model
        if (res.status >= 500 && ++busy >= 3) break;
        const ms = Math.min(Math.max(asked, wait * 2 ** t), 90000);
        if (process.env.GEMINI_LOG) console.error(`  gemini ${m}: HTTP ${res.status}, tunggu ${Math.round(ms / 1000)} dtk`);
        await sleep(ms);
        continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Gemini: HTTP ${res.status} ${((data.error || {}).message || '').slice(0, 200)}`);
      const cand = (data.candidates || [])[0];
      const text = cand && cand.content && (cand.content.parts || []).map((p) => p.text || '').join('');
      if (!text) throw new Error(`Gemini: no text (${(cand && cand.finishReason) || (data.promptFeedback || {}).blockReason || 'empty'})`);
      if (cacheFile) { fs.mkdirSync(cacheDir, { recursive: true }); fs.writeFileSync(cacheFile, text); }
      return text;
    }
  }
  throw new Error(`Gemini: ${last}`);
}

// a picture (PNG of its area) -> TikZ code that compiles; null when it does not
// compile: (code) -> error text or '' (scripts/lib/tikz.js through compileCheck below)
async function drawFigure(png, { key, model = DEFAULT_FIGURE_MODEL, fetchImpl, compile, context = '', tries = 2 } = {}) {
  let prompt = FIGURE_PROMPT + (context ? `\n\nThe problem this figure belongs to (for meaning only, do not copy it into the figure):\n${context.slice(0, 1500)}` : '');
  for (let t = 0; t < tries; t++) {
    const raw = await ask([{ text: prompt }, { inline_data: { mime_type: 'image/png', data: png.toString('base64') } }], { key, model, fetchImpl });
    const m = /\\begin\{tikzpicture\}[\s\S]*\\end\{tikzpicture\}/.exec(raw);
    if (!m) { prompt += '\n\nYour last answer had no tikzpicture. Answer with the code only.'; continue; }
    const code = tidyTikz(m[0]);
    const err = compile ? compile(code) : '';
    if (!err) return code;
    prompt = FIGURE_PROMPT + `\n\nYour previous code:\n${code}\n\nfailed to compile with: ${err.slice(0, 600)}\nFix it and answer with the corrected code only.`;
  }
  return null;
}

// what the preamble already provides, and blank lines (a blank line inside a picture breaks a paragraph)
function tidyTikz(code) {
  return code.replace(/^\s*\\(?:usetikzlibrary|usepackage)\{[^}]*\}\s*$/gm, '').replace(/\n\s*\n/g, '\n').replace(/[ \t]+$/gm, '').trim();
}

// code fences and stray markup that models sometimes add
function clean(t) {
  return t.replace(/^\s*```[a-z]*\s*\n?/i, '').replace(/\n?```\s*$/, '')
    .replace(/\\\[/g, '$$$$').replace(/\\\]/g, '$$$$')
    .replace(/\\\(/g, '$').replace(/\\\)/g, '$')
    .replace(/\r/g, '').trim();
}

// formulas KaTeX cannot render in a page of text ($$..$$ and $..$)
function brokenMath(text, katex) {
  if (!katex) return 0;
  let bad = 0;
  const spans = [];
  String(text).replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_, d, i) => { spans.push(d || i); return ''; });
  for (const m of spans) {
    try { katex.renderToString(m, { throwOnError: true, strict: 'ignore' }); } catch { bad++; }
  }
  // an odd number of $ left over is a broken formula too
  const rest = String(text).replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g, '');
  if ((rest.match(/(?<!\\)\$/g) || []).length) bad++;
  return bad;
}

const FIG = /^\s*\[\[(?:GAMBAR(?::[^\]]*)?|TIKZ:[^\]]*)\]\]\s*$/;
const SCAN = /^\s*\[\[(?:OCR|HALAMAN:[^\]]*)\]\]\s*$/;
const PLACE = /\[\[GAMBAR(?:\s+(\d+(?:\.\d+)?)\s*,?\s*(\d+(?:\.\d+)?)\s*,?\s*(\d+(?:\.\d+)?)\s*,?\s*(\d+(?:\.\d+)?))?\s*\]\]/g;

// merge Gemini's page with pdf2tex's page: Gemini text, pdf2tex pictures
function mergePage(gem, base, { katex, cut } = {}) {
  const baseLines = String(base || '').split('\n');
  const figs = baseLines.filter((l) => FIG.test(l)).map((l) => l.trim());
  const scanLines = baseLines.filter((l) => SCAN.test(l) && !/^\s*\[\[OCR\]\]/.test(l)).map((l) => l.trim());
  const isScan = baseLines.some((l) => /^\s*\[\[OCR\]\]/.test(l));
  const note = [];
  let k = 0;
  let text = String(gem).replace(PLACE, (m, y0, x0, y1, x1) => {
    if (k < figs.length) return `\n${figs[k++]}\n`;
    // no picture from pdf2tex for this place (a scanned page): cut it out of the page image
    if (y0 && cut) {
      const got = cut([+y0, +x0, +y1, +x1]);
      if (got) return `\n[[GAMBAR:${got}]]\n`;
    }
    note.push('gambar tanpa pasangan');
    return '\n[[GAMBAR]]\n';
  });
  // pictures Gemini did not mark: keep them, at the end of the page
  if (k < figs.length) text += '\n' + figs.slice(k).join('\n');
  text = text.replace(/\n{3,}/g, '\n\n').trim();
  const gBad = brokenMath(text, katex);
  const bBad = isScan ? Infinity : brokenMath(base, katex);
  if (gBad > bBad) return { text: base, used: false, gBad, bBad, note };
  return { text: ['[[GEMINI]]'].concat(scanLines, [text]).join('\n'), used: true, gBad, bBad, note };
}

// run fn over items, at most n at a time, results in order
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// whole PDF: pdf2tex text (pages split by \f) + Gemini -> merged text, and notes for the report.
// boxes: { "<rel path of a picture>": { halaman, kotak: [x0,y0,x1,y1] in PDF points, lebar, tinggi } }
// (scripts/pdf2tex.py --kotak). With figures on, every picture is redrawn by Gemini as TikZ in
// the house style; one that does not compile (after one retry with the error) stays the copy.
async function readPdf(file, baseText, opts = {}) {
  const {
    key, model = process.env.GEMINI_MODEL || DEFAULT_MODEL, figureModel = process.env.GEMINI_MODEL_GAMBAR || process.env.GEMINI_MODEL || DEFAULT_FIGURE_MODEL,
    fetchImpl, katex = safeKatex(), gambarDir, relDir, prefix = 'gemini', dpi = 150, render = renderPage, log = () => {},
    boxes = {}, figures = true, compile = null, crop = cropBox, parallel = Number(process.env.GEMINI_PARALEL) || 2,
  } = opts;
  const basePages = String(baseText).split('\f');
  let used = 0, failed = 0, kept = 0, cuts = 0;
  const pngBoxes = {};
  const out = await pool(basePages, parallel, async (base, i) => {
    let png;
    try { png = render(file, i, dpi); } catch (e) { failed++; log(`halaman ${i + 1}: ${e.message}`); return base; }
    let gem;
    try { gem = await readPage(png, { key, model, fetchImpl }); } catch (e) { failed++; log(`halaman ${i + 1}: ${e.message}`); return base; }
    const cut = gambarDir ? (box) => {
      const name = `${prefix}-h${i + 1}-${++cuts}.png`;
      try {
        cropPage(file, i, box, path.join(gambarDir, name));
        const rel = `${relDir ? relDir + '/' : ''}${name}`;
        pngBoxes[rel] = path.join(gambarDir, name);
        return rel;
      } catch { return null; }
    } : null;
    const m = mergePage(gem, base, { katex, cut });
    if (m.used) used++; else kept++;
    return m.text;
  });
  let text = out.join('\f');
  const notes = [`Gemini (${model}): ${used} halaman dibaca Gemini` + (kept ? `, ${kept} tetap dari pembaca PDF karena rumusnya lebih rapi di sana` : '') + (failed ? `, ${failed} gagal (memakai pembaca PDF)` : '')];

  // pictures: redrawn as TikZ from their image
  if (figures && compile) {
    const marks = [];
    text.replace(/\[\[GAMBAR:([^\]]+)\]\]/g, (m, rel, at) => { if (boxes[rel] || pngBoxes[rel]) marks.push({ m, rel, at }); return m; });
    let ok = 0, bad = 0;
    const codes = await pool(marks, parallel, async (mk) => {
      let png;
      try { png = boxes[mk.rel] ? crop(file, boxes[mk.rel]) : fs.readFileSync(pngBoxes[mk.rel]); } catch (e) { bad++; log(`${mk.rel}: ${e.message}`); return null; }
      // the problem text before the picture tells Gemini what the picture shows
      const context = text.slice(Math.max(0, mk.at - 1200), mk.at).split(/\n(?=\d{1,2}\.\s)/).pop().replace(/\[\[[^\]]*\]\]/g, '');
      try {
        const code = await drawFigure(png, { key, model: figureModel, fetchImpl, compile, context });
        if (code) { ok++; return `% digambar ulang dengan TikZ oleh Gemini dari gambar PDF (asli: ${mk.rel})\n${code}`; }
        bad++; log(`${mk.rel}: TikZ tidak bisa dikompilasi, memakai salinan gambar`);
      } catch (e) { bad++; log(`${mk.rel}: ${e.message}`); }
      return null;
    });
    // replace from the end so earlier positions stay valid
    for (let k = marks.length - 1; k >= 0; k--) {
      if (!codes[k]) continue;
      const mk = marks[k];
      text = text.slice(0, mk.at) + '[[TIKZ:' + Buffer.from(codes[k]).toString('base64') + ']]' + text.slice(mk.at + mk.m.length);
    }
    if (marks.length) notes.push(`Gemini (${figureModel}): ${ok} dari ${marks.length} gambar digambar ulang dengan TikZ` + (bad ? `, ${bad} tetap salinan gambar dari PDF` : ''));
  }
  return { text, notes, used, kept, failed };
}

// a picture's area of the PDF page -> PNG (250 dpi)
function cropBox(file, { halaman, kotak, tinggi }) {
  const s = 250 / 72, pad = 6;
  const X = Math.max(0, Math.floor((kotak[0] - pad) * s)), Y = Math.max(0, Math.floor((tinggi - kotak[3] - pad) * s));
  const W = Math.ceil((kotak[2] - kotak[0] + 2 * pad) * s), H = Math.ceil((kotak[3] - kotak[1] + 2 * pad) * s);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gemf-'));
  try {
    execFileSync('pdftoppm', ['-png', '-r', '250', '-f', String(halaman), '-l', String(halaman), '-x', String(X), '-y', String(Y), '-W', String(W), '-H', String(H), '-singlefile', file, path.join(tmp, 'c')], { stdio: 'pipe' });
    return fs.readFileSync(path.join(tmp, 'c.png'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// TikZ code -> '' when it compiles with the site's preamble (the SVG lands in tikz-cache/), else the error
function compileTikz(code) {
  const T = require('./tikz');
  if (!T.latexAvailable()) return '';
  let err = '';
  const r = T.compile(code.replace(/^%.*\n/gm, '').trim(), (w) => { err = w; });
  return r.svg ? '' : (err || 'TikZ compile failed');
}

function safeKatex() { try { return require('katex'); } catch { return null; } }

function renderPage(file, i, dpi) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gem-'));
  try {
    execFileSync('pdftoppm', ['-png', '-r', String(dpi), '-f', String(i + 1), '-l', String(i + 1), '-singlefile', file, path.join(tmp, 'p')], { stdio: 'pipe' });
    return fs.readFileSync(path.join(tmp, 'p.png'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// [top, left, bottom, right] in 0-1000 of the page -> PNG at 200 dpi
function cropPage(file, i, [y0, x0, y1, x1], out) {
  const info = execFileSync('pdfinfo', ['-f', String(i + 1), '-l', String(i + 1), file], { encoding: 'utf8' });
  const m = new RegExp(`Page\\s+${i + 1} size:\\s+([\\d.]+) x ([\\d.]+)`).exec(info) || /Page size:\s+([\d.]+) x ([\d.]+)/.exec(info);
  if (!m) throw new Error('page size unknown');
  const s = 200 / 72, W = +m[1] * s, H = +m[2] * s, pad = 8;
  const X = Math.max(0, Math.floor(x0 / 1000 * W) - pad), Y = Math.max(0, Math.floor(y0 / 1000 * H) - pad);
  const w = Math.ceil((x1 - x0) / 1000 * W) + 2 * pad, h = Math.ceil((y1 - y0) / 1000 * H) + 2 * pad;
  if (w < 20 || h < 20) throw new Error('box too small');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  execFileSync('pdftoppm', ['-png', '-gray', '-r', '200', '-f', String(i + 1), '-l', String(i + 1), '-x', String(X), '-y', String(Y), '-W', String(w), '-H', String(h), '-singlefile', file, out.replace(/\.png$/, '')], { stdio: 'pipe' });
}

module.exports = { ask, spent, FALLBACK_MODELS, readPdf, compileTikz, pool, readPage, drawFigure, tidyTikz, mergePage, brokenMath, clean, PROMPT, FIGURE_PROMPT, DEFAULT_MODEL, DEFAULT_FIGURE_MODEL };

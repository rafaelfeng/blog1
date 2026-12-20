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

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// one page image -> text. fetchImpl is injectable for tests.
async function readPage(png, { key, model = DEFAULT_MODEL, fetchImpl = globalThis.fetch, tries = 4, wait = 2000 } = {}) {
  const body = {
    contents: [{ role: 'user', parts: [{ text: PROMPT }, { inline_data: { mime_type: 'image/png', data: png.toString('base64') } }] }],
    generationConfig: { temperature: 0 },
  };
  let last = '';
  for (let t = 0; t < tries; t++) {
    let res;
    try {
      res = await fetchImpl(`${API}${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
      });
    } catch (e) {
      last = e.message;
      await sleep(wait * (t + 1));
      continue;
    }
    if (res.status === 429 || res.status >= 500) { last = `HTTP ${res.status}`; await sleep(wait * 2 ** t); continue; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Gemini: HTTP ${res.status} ${((data.error || {}).message || '').slice(0, 200)}`);
    const cand = (data.candidates || [])[0];
    const text = cand && cand.content && (cand.content.parts || []).map((p) => p.text || '').join('');
    if (!text) throw new Error(`Gemini: no text (${(cand && cand.finishReason) || (data.promptFeedback || {}).blockReason || 'empty'})`);
    return clean(text);
  }
  throw new Error(`Gemini: ${last}`);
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

// whole PDF: pdf2tex text (pages split by \f) + Gemini -> merged text, and notes for the report
async function readPdf(file, baseText, opts = {}) {
  const { key, model = process.env.GEMINI_MODEL || DEFAULT_MODEL, fetchImpl, katex = safeKatex(), gambarDir, relDir, prefix = 'gemini', dpi = 150, render = renderPage, log = () => {} } = opts;
  const basePages = String(baseText).split('\f');
  const out = [];
  let used = 0, failed = 0, kept = 0, cuts = 0;
  for (let i = 0; i < basePages.length; i++) {
    let png;
    try { png = render(file, i, dpi); } catch (e) { out.push(basePages[i]); failed++; log(`halaman ${i + 1}: ${e.message}`); continue; }
    let gem;
    try { gem = await readPage(png, { key, model, fetchImpl }); } catch (e) { out.push(basePages[i]); failed++; log(`halaman ${i + 1}: ${e.message}`); continue; }
    const cut = gambarDir ? (box) => {
      const name = `${prefix}-h${i + 1}-${++cuts}.png`;
      try { cropPage(file, i, box, path.join(gambarDir, name)); return `${relDir ? relDir + '/' : ''}${name}`; } catch { return null; }
    } : null;
    const m = mergePage(gem, basePages[i], { katex, cut });
    if (m.used) used++; else kept++;
    out.push(m.text);
  }
  const notes = [`Gemini (${model}): ${used} halaman dibaca Gemini` + (kept ? `, ${kept} tetap dari pembaca PDF karena rumusnya lebih rapi di sana` : '') + (failed ? `, ${failed} gagal (memakai pembaca PDF)` : '')];
  return { text: out.join('\f'), notes, used, kept, failed };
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

module.exports = { readPdf, readPage, mergePage, brokenMath, clean, PROMPT, DEFAULT_MODEL };

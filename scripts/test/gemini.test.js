// node --test scripts/test   (no network: Gemini is mocked)
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const Gemini = require('../lib/gemini');
const Intake = require('../lib/intake');
const katex = require('katex');

const reply = (text, status = 200) => ({ ok: status < 300, status, json: async () => (status < 300 ? { candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] } : { error: { message: 'nope' } }) });

test('clean removes code fences and \\( \\) delimiters', () => {
  assert.strictEqual(Gemini.clean('```latex\n1. Jika \\(x=1\\) maka\n```'), '1. Jika $x=1$ maka');
  assert.strictEqual(Gemini.clean('\\[ x^2 \\]'), '$$ x^2 $$');
});

test('readPage sends the image with the key in a header and retries on 429', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return calls.length === 1 ? reply('', 429) : reply('1. Soal $a+b$');
  };
  const t = await Gemini.readPage(Buffer.from('png'), { key: 'K', model: 'm-1', fetchImpl, wait: 1 });
  assert.strictEqual(t, '1. Soal $a+b$');
  assert.strictEqual(calls.length, 2);
  assert.match(calls[1].url, /models\/m-1:generateContent$/);
  assert.strictEqual(calls[1].init.headers['x-goog-api-key'], 'K');
  assert.doesNotMatch(calls[1].url, /key=/); // the key never goes into a URL (logs)
  const body = JSON.parse(calls[1].init.body);
  assert.strictEqual(body.contents[0].parts[1].inline_data.data, Buffer.from('png').toString('base64'));
});

test('readPage gives up on a refusal with a readable error', async () => {
  const fetchImpl = async () => reply('', 400);
  await assert.rejects(Gemini.readPage(Buffer.from('x'), { key: 'K', fetchImpl, wait: 1 }), /HTTP 400 nope/);
});

test('brokenMath counts formulas KaTeX cannot render', () => {
  assert.strictEqual(Gemini.brokenMath('ok $x^2$ and $$\\frac{1}{2}$$', katex), 0);
  assert.strictEqual(Gemini.brokenMath('bad $x^2^3$ and $\\frac{1}$', katex), 2);
  assert.strictEqual(Gemini.brokenMath('unclosed $x+1', katex), 1);
});

test('mergePage puts the PDF pictures at Gemini\'s places, in order', () => {
  const base = 'teks lama\n[[GAMBAR:masuk/b/p-1.svg]]\nlagi\n[[GAMBAR:masuk/b/p-2.svg]]\n[[GAMBAR:masuk/b/p-3.svg]]';
  const gem = '1. Lihat gambar\n[[GAMBAR 100 100 300 400]]\n2. Lagi\n[[GAMBAR]]';
  const m = Gemini.mergePage(gem, base, { katex });
  assert.ok(m.used);
  const lines = m.text.split('\n').filter(Boolean);
  assert.deepStrictEqual(lines, ['[[GEMINI]]', '1. Lihat gambar', '[[GAMBAR:masuk/b/p-1.svg]]', '2. Lagi', '[[GAMBAR:masuk/b/p-2.svg]]', '[[GAMBAR:masuk/b/p-3.svg]]']);
});

test('mergePage keeps the PDF reading when Gemini\'s formulas are worse', () => {
  const m = Gemini.mergePage('1. $x^2^2$ dan $\\frac{1}$', '1. $x^{2}$ dan $\\frac{1}{2}$', { katex });
  assert.strictEqual(m.used, false);
  assert.strictEqual(m.text, '1. $x^{2}$ dan $\\frac{1}{2}$');
});

test('mergePage on a scanned page: cuts the picture out of the page, keeps the page image', () => {
  const base = '[[OCR]]\n[[HALAMAN:masuk/b/p-halaman-1.png]]\n1 Jlka x2 =4';
  const boxes = [];
  const m = Gemini.mergePage('1. Jika $x^2=4$\n[[GAMBAR 10 20 30 40]]', base, { katex, cut: (b) => { boxes.push(b); return 'masuk/b/cut-1.png'; } });
  assert.ok(m.used);
  assert.deepStrictEqual(boxes, [[10, 20, 30, 40]]);
  assert.deepStrictEqual(m.text.split('\n').filter(Boolean), ['[[GEMINI]]', '[[HALAMAN:masuk/b/p-halaman-1.png]]', '1. Jika $x^2=4$', '[[GAMBAR:masuk/b/cut-1.png]]']);
});

test('readPdf + intake: real PDF pages, mocked Gemini, drafts flagged "gemini"', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gemt-'));
  // a two-page PDF made with LaTeX-free tools: pdftoppm only needs a valid PDF
  const pdf = path.join(tmp, 'a.pdf');
  fs.writeFileSync(pdf, tinyPdf(2));
  const pages = ['1. Jika $x+1=2$, maka $x$ adalah ...\n[[GAMBAR 100 100 400 600]]\nA. $0$\nB. $1$\nC. $2$\nD. $3$\nE. $4$', '2. Tentukan $\\sqrt{16}$.'];
  let n = 0;
  const fetchImpl = async () => reply(pages[n++]);
  const base = '1. Jika x+1=2, maka x adalah ...\n[[GAMBAR:masuk/t/a-1.svg]]\na. 0\nb. 1\nc. 2\nd. 3\ne. 4\f2. Tentukan √16.';
  const r = await Gemini.readPdf(pdf, base, { key: 'K', fetchImpl, katex, gambarDir: tmp, relDir: 'masuk/t' });
  assert.strictEqual(r.used, 2);
  const res = Intake.convert({ name: 'a.pdf', text: r.text, kind: 'text' });
  assert.strictEqual(res.problems.length, 2);
  const [p1, p2] = res.problems;
  assert.match(p1.statement, /\\includegraphics\{masuk\/t\/a-1\.svg\}/);
  assert.match(p1.statement, /\\choices\{\$0\$\}\{\$1\$\}\{\$2\$\}\{\$3\$\}\{\$4\$\}/);
  assert.ok(p1.flags.includes('gemini'));
  assert.match(p2.statement, /\\sqrt\{16\}/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('readPdf falls back to the PDF reading when Gemini fails', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gemt-'));
  const pdf = path.join(tmp, 'a.pdf');
  fs.writeFileSync(pdf, tinyPdf(1));
  const fetchImpl = async () => { throw new Error('offline'); };
  const r = await Gemini.readPdf(pdf, '1. teks', { key: 'K', fetchImpl, katex, log: () => {} });
  assert.strictEqual(r.text, '1. teks');
  assert.strictEqual(r.failed, 1);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('intake flags formulas KaTeX cannot draw', () => {
  const { katexErrors } = require('../intake');
  assert.strictEqual(katexErrors({ statement: 'Jika $x^2$' }).length, 0);
  assert.ok(katexErrors({ statement: 'Jika $x^2^2$' }).length > 0);
});

// a minimal valid PDF with n blank pages
function tinyPdf(n) {
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${Array.from({ length: n }, (_, i) => `${3 + i} 0 R`).join(' ')}] /Count ${n} >>`];
  for (let i = 0; i < n; i++) objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>');
  let out = '%PDF-1.4\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return out;
}

test('drawFigure retries once with the compile error, then gives up', async () => {
  const answers = ['```latex\n\\begin{tikzpicture}\n\\draw (0,0) -- (1,1)\n\n\\end{tikzpicture}\n```', '\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}'];
  const prompts = [];
  const fetchImpl = async (u, init) => { prompts.push(JSON.parse(init.body).contents[0].parts[0].text); return reply(answers[prompts.length - 1]); };
  const compile = (code) => (/1\);/.test(code) ? '' : '! Package tikz Error: Giving up on this path.');
  const code = await Gemini.drawFigure(Buffer.from('png'), { key: 'K', fetchImpl, compile, context: '5. Soal' });
  assert.strictEqual(code, '\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}');
  assert.match(prompts[0], /House style/);
  assert.match(prompts[0], /5\. Soal/);
  assert.match(prompts[1], /Giving up on this path/);
  const never = await Gemini.drawFigure(Buffer.from('png'), { key: 'K', fetchImpl: async () => reply('\\begin{tikzpicture}\\bad\\end{tikzpicture}'), compile: () => '! Undefined control sequence' });
  assert.strictEqual(never, null);
});

test('readPdf redraws PDF pictures as TikZ and keeps the copy when that fails', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gemt-'));
  const pdf = path.join(tmp, 'a.pdf');
  fs.writeFileSync(pdf, tinyPdf(1));
  const base = '1. Lihat\n[[GAMBAR:m/a-1.svg]]\n2. Lagi\n[[GAMBAR:m/a-2.svg]]';
  const boxes = { 'm/a-1.svg': { halaman: 1, kotak: [10, 10, 90, 90], lebar: 200, tinggi: 200 }, 'm/a-2.svg': { halaman: 1, kotak: [100, 10, 190, 90], lebar: 200, tinggi: 200 } };
  const fetchImpl = async (u, init) => {
    const t = JSON.parse(init.body).contents[0].parts[0].text;
    if (/Redraw this figure/.test(t)) return reply(/2\. Lagi/.test(t) ? 'no code here' : '\\begin{tikzpicture}\\draw (0,0) circle (1);\\end{tikzpicture}');
    return reply('1. Lihat $x$\n[[GAMBAR]]\n2. Lagi\n[[GAMBAR]]');
  };
  const r = await Gemini.readPdf(pdf, base, { key: 'K', fetchImpl, katex, boxes, compile: () => '', crop: () => Buffer.from('png'), parallel: 1 });
  const res = Intake.convert({ name: 'a.pdf', text: r.text, kind: 'text' });
  assert.match(res.problems[0].statement, /\\begin\{center\}\n% digambar ulang dengan TikZ oleh Gemini dari gambar PDF \(asli: m\/a-1\.svg\)\n\\begin\{tikzpicture\}\\draw \(0,0\) circle \(1\);\\end\{tikzpicture\}\n\\end\{center\}/);
  assert.match(res.problems[1].statement, /\\includegraphics\{m\/a-2\.svg\}/);
  assert.match(r.notes.join(' '), /1 dari 2 gambar digambar ulang/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('TeX uploads: pictures in comments come back, headings between problems go', () => {
  const tex = '\\begin{document}\\begin{enumerate}\n\\item Soal satu $x$.\n% \\begin{tikzpicture}\n%   \\draw (0,0) grid (3,5);\n%\n% \\end{tikzpicture}\n\\subsubsection*{Hari Kedua}\n\\item Soal dua.\n\\end{enumerate}\\end{document}';
  const r = Intake.convert({ name: 'a.tex', text: tex });
  assert.strictEqual(r.problems.length, 2);
  assert.match(r.problems[0].statement, /\\begin\{center\}\n\\begin\{tikzpicture\}\n\s*\\draw \(0,0\) grid \(3,5\);\n\\end\{tikzpicture\}\n\\end\{center\}/);
  assert.doesNotMatch(r.problems[0].statement, /Hari Kedua/);
  assert.deepStrictEqual(r.problems[0].flags, []);
});

test('a key or model used up for the day moves to the next key, then the next model', async () => {
  Gemini.spent.clear();
  const seen = [];
  const fetchImpl = async (url, opt) => {
    const m = /models\/([^:]+):/.exec(url)[1];
    const k = opt.headers['x-goog-api-key'];
    seen.push(`${m}/${k}`);
    if (m === 'm-a') return { ok: false, status: 429, json: async () => ({ error: { message: 'Quota exceeded for metric: generate_content_free_tier_requests, limit: 20, model: m-a (per day)' } }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }) };
  };
  process.env.GEMINI_MODELS = 'm-b';
  try {
    const t = await Gemini.readPage(Buffer.from('png'), { key: 'K1, K2', model: 'm-a', fetchImpl, wait: 1 });
    assert.equal(t, 'ok');
    assert.deepEqual(seen, ['m-a/K1', 'm-a/K2', 'm-b/K1']);
    assert.ok(Gemini.spent.has('m-a|K1') && Gemini.spent.has('m-a|K2'));
  } finally {
    delete process.env.GEMINI_MODELS;
    Gemini.spent.clear();
  }
});

test('display formulas ($$...$$) stay whole', () => {
  const I = require('../lib/intake');
  const r = I.convert({ name: 'a.txt', text: '1. Berlaku ketaksamaan\n$$ax^3 + by^2 \\ge xy - 1$$\nuntuk setiap $x \\ge 1$.' });
  assert.match(r.problems[0].statement, /\\\[ax\^3 \+ by\^2 \\ge xy - 1\\\] untuk setiap \$x \\ge 1\$/);
});

#!/usr/bin/env node
// Intake: converts the uploads in content/bank/masuk/<batch>/ into bank problems with
// status "tinjau" (to be reviewed in the editor before they are published).
//
//   node scripts/intake.js                 every batch that has no hasil.json yet
//   node scripts/intake.js <batch>         one batch (folder name or path)
//   node scripts/intake.js <batch> --ulang convert again (replaces its drafts that are still "tinjau")
//   node scripts/intake.js <batch> --ulang --terbit
//                                          also replaces published drafts of the batch with the new
//                                          conversion. Each new draft takes the status, classification,
//                                          answer, hints and solution of the old draft it matches; old
//                                          drafts that someone edited in the editor ("Bank soal: ubah"
//                                          commits) are kept as they are. content/bank/harian.yml follows
//                                          the new ids.
//
// A batch is a folder with the uploaded files (.tex, .txt, .md, .pdf) and sumber.yml, the
// source sheet that applies to all of them (kompetisi, tahun, babak, negara, url, penulis,
// atribusi, bahasa). PDFs are read by scripts/pdf2tex.py (formulas, pictures, and
// OCR of scanned pages with tesseract); without Python, pdftotext (poppler-utils) is used and a
// scanned PDF is reported, not guessed. With the Actions secret GEMINI_API_KEY, Gemini also
// reads every PDF page from its image (scripts/lib/gemini.js) and its text and formulas are used
// where KaTeX finds them sound; without the key nothing changes. --gemini=off skips it. One PDF may hold several years or rounds ("Soal Babak
// Penyisihan OMITS 2008"), an English copy ("Test 1" after "Tes 1") or solutions ("Solusi ...");
// lib/intake.js splits and pairs them. Nothing is downloaded from anywhere.
//
// Results: content/bank/soal/... (one file per draft), <batch>/asli/<id>.txt (the text
// before conversion, for the reviewer) and <batch>/hasil.json (the report the editor shows).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const yaml = require('js-yaml');
const Bank = require('./lib/bank');
const Intake = require('./lib/intake');
const Gemini = require('./lib/gemini');
const Tex = require('./lib/tex');
const Tikz = require('./lib/tikz');
const { loadAll, loadRules } = require('./bank');

const ROOT = path.join(__dirname, '..');
const MASUK = path.join(ROOT, 'content', 'bank', 'masuk');
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');

// PDF -> text. scripts/pdf2tex.py (pdfminer.six + fonttools) recovers the formulas of Word
// PDFs and cuts out the pictures into content/bank/gambar/masuk/<batch>/; when Python or
// those packages are missing, pdftotext (poppler-utils) is used and formulas may be lost.
function pdfText(file, batch, notes, boxes = {}) {
  const prefix = Bank.slug(path.basename(file, path.extname(file))) || 'pdf';
  const relDir = `masuk/${batch}`;
  const kotak = path.join(require('os').tmpdir(), `kotak-${process.pid}-${Date.now()}.json`);
  try {
    const text = execFileSync('python3', [path.join(__dirname, 'pdf2tex.py'), file, '--gambar', path.join(ROOT, 'content', 'bank', 'gambar', relDir), '--prefix', prefix, '--rel', relDir, '--kotak', kotak],
      { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'inherit'] });
    try { Object.assign(boxes, JSON.parse(fs.readFileSync(kotak, 'utf8'))); fs.rmSync(kotak); } catch { /* no pictures */ }
    return text;
  } catch (e) {
    notes.push(`${path.basename(file)}: pembaca rumus tidak jalan (${String(e.stderr || e.message).trim().split('\n').pop()}), memakai pdftotext; rumus bisa hilang`);
  }
  try {
    return execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'pdftotext tidak terpasang (paket poppler-utils)' : `pdftotext gagal: ${e.message.split('\n')[0]}`);
  }
}

// files changed by hand in the editor (commit "Bank soal: ubah <id>") or translated: never replaced
function editedFiles(files) {
  const out = new Set();
  for (const f of files) {
    try {
      const log = execFileSync('git', ['log', '--format=%s', '--', f], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      if (/^Bank soal: (ubah|terjemahkan) /m.test(log)) out.add(f);
    } catch { /* not a git checkout: nothing known */ }
  }
  return out;
}

// Gemini reads the pages too, when GEMINI_API_KEY is set (scripts/lib/gemini.js)
async function withGemini(file, text, batch, notes, gemini, boxes) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || gemini === 'off') return text;
  const prefix = (Bank.slug(path.basename(file, path.extname(file))) || 'pdf') + '-gemini';
  const relDir = `masuk/${batch}`;
  try {
    const latex = Tikz.latexAvailable();
    if (!latex) notes.push(`${path.basename(file)}: LaTeX tidak terpasang, gambar tidak digambar ulang dengan TikZ`);
    const r = await Gemini.readPdf(file, text, {
      key, gambarDir: path.join(ROOT, 'content', 'bank', 'gambar', relDir), relDir, prefix, boxes,
      compile: latex ? Gemini.compileTikz : null, log: (m) => console.error('  gemini ' + m),
    });
    notes.push(`${path.basename(file)}: ${r.notes.join('; ')}`);
    return r.text;
  } catch (e) {
    notes.push(`${path.basename(file)}: Gemini tidak jalan (${e.message}), memakai pembaca PDF saja`);
    return text;
  }
}

// formulas KaTeX cannot draw: the draft is flagged "katex" (it is "tinjau" anyway)
function katexErrors(d) {
  const errs = [];
  const ctx = { warn: (m) => { if (/KaTeX/.test(m)) errs.push(m); }, tikz: () => '', image: () => '', ref: () => '' };
  for (const src of [d.statement, d.english, d.solution].concat(d.hints || [])) {
    if (!String(src || '').trim()) continue;
    try { Tex.renderBlocks(Tex.stripComments(src), ctx); } catch (e) { errs.push(String(e.message || e)); }
  }
  return errs;
}

// TikZ pictures LaTeX cannot compile (their SVGs land in tikz-cache/ when they do)
function tikzErrors(d) {
  if (!Tikz.latexAvailable()) return [];
  const errs = [];
  for (const src of [d.statement, d.english, d.solution].concat(d.hints || [])) {
    for (const m of String(src || '').match(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g) || []) {
      const r = Tikz.compile(m.trim(), (w) => errs.push(w));
      if (!r.svg && !errs.length) errs.push('TikZ compile failed');
    }
  }
  return errs;
}

// a draft that cannot be drawn (formula or picture) goes back to review with its flag
function checkDraft(d) {
  const flags = [];
  if (katexErrors(d).length) flags.push('katex');
  if (tikzErrors(d).length) flags.push('tikz');
  const before = (d.meta.periksa || []).filter((f) => f !== 'katex' && f !== 'tikz');
  const after = before.concat(flags);
  const changed = after.join() !== (d.meta.periksa || []).join() || (flags.length && d.meta.status !== 'tinjau');
  d.meta.periksa = after.length ? after : undefined;
  if (flags.length) d.meta.status = 'tinjau';
  return { flags, changed };
}

// drafts converted in the browser (TeX, text): checked here once, since a browser cannot run LaTeX
function checkBatch(dir) {
  const batch = path.basename(dir);
  const all = loadAll(loadRules(), () => {});
  const mine = all.filter((p) => String((p.meta.sumber || {}).asal || '').startsWith(`masuk/${batch}`) && p.status === 'tinjau');
  const out = [];
  for (const p of mine) {
    const { file, status, klas, ...d } = p;
    const r = checkDraft(d);
    if (r.changed) fs.writeFileSync(path.join(ROOT, file), Bank.serializeFile(d));
    if (r.flags.length) out.push(`${d.meta.id}: ${r.flags.join(', ')}`);
  }
  return { dicek: mine.length, gagal: out };
}

// similarity() compares words only: "Jika $x = ...$, maka $1/x$ sama dengan" of two papers is not
// one problem, unless the formulas are the same too
function samePaper(e, d) {
  const a = e.sumber, b = d.meta.sumber;
  const differs = (k) => a[k] && b[k] && String(a[k]) !== String(b[k]);
  if (!differs('kompetisi') && !differs('tahun')) return true;
  const flat = (s) => String(s).replace(/\s+/g, '');
  return flat(e.statement) === flat(d.statement);
}

async function processBatch(dir, { again, terbit, gemini }) {
  const batch = path.basename(dir);
  const sheetFile = path.join(dir, 'sumber.yml');
  const report = { batch, diproses: new Date().toISOString(), catatan: [], draf: [] };
  if (!fs.existsSync(sheetFile)) { report.catatan.push('sumber.yml tidak ada: isi sumber dan atribusi dulu'); return report; }
  const sheet = yaml.load(fs.readFileSync(sheetFile, 'utf8')) || {};
  for (const f of ['atribusi']) if (!String(sheet[f] || '').trim()) report.catatan.push(`sumber.yml: ${f} wajib diisi`);
  if (report.catatan.length) return report;

  const rules = loadRules();
  const all = loadAll(rules, () => {});
  // drafts of this batch from an earlier run are replaced, as long as nobody published them
  const mine = all.filter((p) => String((p.meta.sumber || {}).asal || '').startsWith(`masuk/${batch}`));
  const edited = again && terbit ? editedFiles(mine.map((p) => p.file)) : new Set();
  const replaced = again ? mine.filter((p) => (p.status === 'tinjau' || terbit) && !edited.has(p.file)) : [];
  const kept = mine.filter((p) => edited.has(p.file));
  const existing = all.filter((p) => !replaced.includes(p) && !kept.includes(p)).map((p) => ({ id: p.meta.id, statement: p.statement, sumber: p.meta.sumber || {} }));
  report.ganti = {};
  const results = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name);
    if (!fs.statSync(file).isFile() || name === 'sumber.yml' || name === 'hasil.json') continue;
    let text, kind;
    try {
      if (/\.pdf$/i.test(name)) { const boxes = {}; text = await withGemini(file, pdfText(file, batch, report.catatan, boxes), batch, report.catatan, gemini, boxes); kind = 'text'; }
      else if (/\.(tex|txt|md)$/i.test(name)) { text = fs.readFileSync(file, 'utf8'); kind = /\.tex$/i.test(name) ? 'tex' : undefined; }
      else { report.catatan.push(`${name}: jenis berkas tidak didukung (pakai .tex, .txt, .md, atau .pdf)`); continue; }
    } catch (e) { report.catatan.push(`${name}: ${e.message}`); continue; }
    if (/\.pdf$/i.test(name) && text.replace(/\s/g, '').length < 20) { report.catatan.push(`${name}: PDF tanpa teks (hasil pindai). Perlu OCR; ketik ulang atau unggah versi teks.`); continue; }
    const res = Intake.convert({ name, text, kind });
    res.file = name;
    report.catatan.push(`${name}: ${res.problems.length} soal, ${res.notes.join('; ')}`);
    results.push(res);
  }

  const today = new Date().toISOString().slice(0, 10);
  const drafts = Intake.makeDrafts(results, sheet, { batch, today, existing: existing.concat(kept.map((p) => ({ id: p.meta.id }))), slug: Bank.slug });
  // an old draft carries over to the new draft that matches it best (same number first)
  const olds = replaced.concat(kept);
  const used = new Set();
  const match = (d) => {
    let best = null, score = 0;
    // the same label (kompetisi, tahun, babak, nomor) and some overlap: that is the one
    const lab = olds.find((o) => !used.has(o) && (o.meta.sumber || {}).label === d.meta.sumber.label && Intake.similarity(o.statement, d.statement) >= 0.3);
    if (lab) { used.add(lab); return lab; }
    for (const o of olds) {
      if (used.has(o)) continue;
      // another round of the same contest is another problem, unless the text is nearly the same
      const r0 = Bank.roundName(o.meta.sumber), r1 = Bank.roundName(d.meta.sumber);
      const otherRound = r0 && r1 && r0 !== r1;
      if (otherRound && Intake.similarity(o.statement, d.statement) < 0.8) continue;
      const same = String((o.meta.sumber || {}).nomor || '') === String(d.meta.sumber.nomor || '').replace(/^\D+\s/, '');
      // an old conversion could be badly garbled: with the same number, less overlap is enough
      const sc = Intake.similarity(o.statement, d.statement) + (same ? 0.2 : 0);
      if (sc >= 0.45 && sc > score) { best = o; score = sc; }
    }
    if (best) used.add(best);
    return best;
  };
  const final = [];
  report.lewati = [];
  for (const d of drafts) {
    // the same problem uploaded again (same PDF in two batches): not a new draft
    const twin = existing.find((e) => e.statement && Intake.similarity(e.statement, d.statement) >= 0.95 && samePaper(e, d));
    if (twin) { report.lewati.push(`${d.meta.sumber.label}: sama dengan ${twin.id}`); continue; }
    const o = match(d);
    if (o && kept.includes(o)) {
      // edited by hand: keep that file; add the English text when the new conversion found one
      report.ganti[o.meta.id] = o.meta.id;
      if (d.english && !o.english) {
        o.english = d.english;
        const { file, status, klas, ...rest } = o;
        fs.writeFileSync(path.join(ROOT, file), Bank.serializeFile(rest));
      }
      continue;
    }
    if (o) {
      // the problem keeps its id (and its web address) when it is read again
      d.meta.id = o.meta.id;
      d.keepsId = true;
      report.ganti[o.meta.id] = d.meta.id;
      d.meta.status = o.meta.status || d.meta.status;
      for (const k of ['klasifikasi', 'jawaban', 'catatan']) if (o.meta[k] !== undefined && d.meta[k] === undefined) d.meta[k] = o.meta[k];
      if (o.meta.sumber && o.meta.sumber.diskusi) d.meta.sumber.diskusi = o.meta.sumber.diskusi;
      if (o.meta.sumber && o.meta.sumber.ditambahkan) d.meta.sumber.ditambahkan = o.meta.sumber.ditambahkan;
      if ((o.hints || []).length && !(d.hints || []).length) d.hints = o.hints;
      if (String(o.solution || '').trim() && !String(d.solution || '').trim()) d.solution = o.solution;
      // a published problem stays published; what still needs a look stays listed in "periksa"
    }
    final.push(d);
  }
  // a new draft whose id an old problem kept: next free suffix
  const taken = new Set(existing.map((e) => e.id).concat(kept.map((p) => p.meta.id)));
  for (const d of final) if (d.keepsId) taken.add(d.meta.id);
  for (const d of final) {
    if (d.keepsId) { delete d.keepsId; continue; }
    if (!taken.has(d.meta.id)) { taken.add(d.meta.id); continue; }
    const base = d.meta.id.replace(/-[b-z]$/, '');
    let n = 1, id;
    do id = `${base}-${'bcdefghijklmnopqrstuvwxyz'[n++ - 1]}`; while (taken.has(id) && n < 26);
    d.meta.id = id;
    taken.add(id);
  }
  // the old drafts go only now, after the new conversion worked (a run that stops halfway loses nothing)
  for (const p of replaced) fs.rmSync(path.join(ROOT, p.file), { force: true });
  if (again) {
    // pictures and source texts of the old conversion that no draft uses any more
    const used = new Set(kept.map((p) => fs.readFileSync(path.join(ROOT, p.file), 'utf8'))
      .concat(final.map((d) => [d.statement, d.english, d.solution].concat(d.hints || []).join('\n')))
      .map((t) => t.match(/masuk\/[^}\s)]+\.(?:png|svg|jpe?g)/g) || []).flat());
    const gdir = path.join(ROOT, 'content', 'bank', 'gambar', 'masuk', batch);
    if (fs.existsSync(gdir)) for (const f of fs.readdirSync(gdir)) if (!used.has(`masuk/${batch}/${f}`)) fs.rmSync(path.join(gdir, f));
    for (const f of fs.existsSync(path.join(dir, 'asli')) ? fs.readdirSync(path.join(dir, 'asli')) : []) {
      if (!kept.some((p) => `${p.meta.id}.txt` === f)) fs.rmSync(path.join(dir, 'asli', f));
    }
  }
  fs.mkdirSync(path.join(dir, 'asli'), { recursive: true });
  for (const d of final) {
    const asli = path.join(dir, 'asli', `${d.meta.id}.txt`);
    fs.writeFileSync(asli, d.original + '\n');
    d.meta.asli = rel(asli);
    // a formula or picture that cannot be drawn is never published: back to review
    checkDraft(d);
    const errs = Bank.validate(d, rules.tax);
    const out = path.join(ROOT, Bank.pathFor(d.meta));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Bank.serializeFile(d));
    report.draf.push({ id: d.meta.id, file: rel(out), label: d.meta.sumber.label, periksa: (d.meta.periksa || []).concat(errs.length ? ['format: ' + errs.join('; ')] : []) });
  }
  return report;
}

// the daily problem list follows renamed drafts
function renameInHarian(map) {
  const f = path.join(ROOT, 'content', 'bank', 'harian.yml');
  if (!fs.existsSync(f) || !Object.keys(map).length) return;
  const txt = fs.readFileSync(f, 'utf8');
  const out = txt.replace(/^(\s*(?:-\s*)?id:\s*)(\S+)\s*$/gm, (m, a, id) => (map[id] && map[id] !== id ? a + map[id] : m));
  if (out !== txt) fs.writeFileSync(f, out);
}

// what the Masukan Action has to install for the batches waiting: "pdf" (a batch not converted
// yet: PDF tools, OCR and LaTeX), "latex" (drafts from the editor with TikZ to compile),
// "node" (drafts from the editor to check, formulas only) or "tidak" (nothing to do)
function plan() {
  if (!fs.existsSync(MASUK)) return 'tidak';
  let need = 'tidak';
  for (const d of fs.readdirSync(MASUK).map((x) => path.join(MASUK, x))) {
    if (!fs.statSync(d).isDirectory() || !fs.existsSync(path.join(d, 'sumber.yml'))) continue;
    const h = path.join(d, 'hasil.json');
    if (!fs.existsSync(h)) return 'pdf';
    const r = JSON.parse(fs.readFileSync(h, 'utf8'));
    if (r.dicek) continue;
    const tikz = (r.draf || []).some((x) => x.file && fs.existsSync(path.join(ROOT, x.file)) && /\\begin\{tikzpicture\}/.test(fs.readFileSync(path.join(ROOT, x.file), 'utf8')));
    need = tikz ? 'latex' : need === 'latex' ? 'latex' : 'node';
  }
  return need;
}

async function main() {
  const args = process.argv.slice(2);
  const again = args.includes('--ulang');
  const terbit = args.includes('--terbit');
  const gemini = args.includes('--gemini=off') ? 'off' : 'auto';
  const name = args.find((a) => !a.startsWith('--'));
  if (args.includes('--rencana')) { console.log(plan()); return; }
  if (!fs.existsSync(MASUK)) { console.log('Belum ada content/bank/masuk/.'); return; }
  const dirs = name
    ? [fs.existsSync(name) ? path.resolve(name) : path.join(MASUK, name)]
    : fs.readdirSync(MASUK).map((d) => path.join(MASUK, d)).filter((d) => fs.statSync(d).isDirectory() && fs.existsSync(path.join(d, 'sumber.yml')) && !fs.existsSync(path.join(d, 'hasil.json')));
  // batches the editor converted in the browser: their formulas and TikZ pictures are checked once here
  if (!name) {
    for (const d of fs.readdirSync(MASUK).map((x) => path.join(MASUK, x))) {
      const h = path.join(d, 'hasil.json');
      if (!fs.existsSync(h)) continue;
      const r = JSON.parse(fs.readFileSync(h, 'utf8'));
      if (r.dicek) continue;
      const c = checkBatch(d);
      r.dicek = new Date().toISOString();
      if (c.gagal.length) r.catatan = (r.catatan || []).concat(c.gagal.map((g) => 'tidak bisa ditampilkan: ' + g));
      fs.writeFileSync(h, JSON.stringify(r, null, 2) + '\n');
      console.log(`${rel(d)}: ${c.dicek} draf diperiksa` + (c.gagal.length ? `, ${c.gagal.length} perlu diperbaiki` : ''));
    }
  }
  if (!dirs.length) { console.log('Tidak ada kiriman baru.'); return; }
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) { console.error(`✗ ${dir} tidak ada`); process.exitCode = 1; continue; }
    const r = await processBatch(dir, { again, terbit, gemini });
    r.dicek = new Date().toISOString();
    renameInHarian(r.ganti || {});
    fs.writeFileSync(path.join(dir, 'hasil.json'), JSON.stringify(r, null, 2) + '\n');
    console.log(`${rel(dir)}: ${r.draf.length} draf`);
    r.catatan.forEach((c) => console.log('  · ' + c));
    if ((r.lewati || []).length) console.log(`  · ${r.lewati.length} soal sudah ada di bank, dilewati`);
    r.draf.forEach((d) => console.log(`  ${d.periksa.length ? '!' : '✓'} ${d.file}${d.periksa.length ? '  periksa: ' + d.periksa.join(', ') : ''}`));
  }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exitCode = 1; });
module.exports = { processBatch, katexErrors, tikzErrors, checkDraft };

#!/usr/bin/env node
// Intake: converts the uploads in content/bank/masuk/<batch>/ into bank problems with
// status "tinjau" (to be reviewed in the editor before they are published).
//
//   node scripts/intake.js                 every batch that has no hasil.json yet
//   node scripts/intake.js <batch>         one batch (folder name or path)
//   node scripts/intake.js <batch> --ulang convert again (replaces its drafts that are still "tinjau")
//
// A batch is a folder with the uploaded files (.tex, .txt, .md, .pdf) and sumber.yml, the
// source sheet that applies to all of them (kompetisi, tahun, babak, negara, url, penulis,
// atribusi, lisensi, bahasa). PDFs are read with pdftotext (poppler-utils); a scanned PDF
// without a text layer is reported, not guessed. Nothing is downloaded from anywhere.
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
const { loadAll, loadRules } = require('./bank');

const ROOT = path.join(__dirname, '..');
const MASUK = path.join(ROOT, 'content', 'bank', 'masuk');
const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');

// PDF -> text. scripts/pdf2tex.py (pdfminer.six + fonttools) recovers the formulas of Word
// PDFs and cuts out the pictures into content/bank/gambar/masuk/<batch>/; when Python or
// those packages are missing, pdftotext (poppler-utils) is used and formulas may be lost.
function pdfText(file, batch, notes) {
  const prefix = Bank.slug(path.basename(file, path.extname(file))) || 'pdf';
  const relDir = `masuk/${batch}`;
  try {
    return execFileSync('python3', [path.join(__dirname, 'pdf2tex.py'), file, '--gambar', path.join(ROOT, 'content', 'bank', 'gambar', relDir), '--prefix', prefix, '--rel', relDir],
      { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    notes.push(`${path.basename(file)}: pembaca rumus tidak jalan (${String(e.stderr || e.message).trim().split('\n').pop()}), memakai pdftotext; rumus bisa hilang`);
  }
  try {
    return execFileSync('pdftotext', ['-enc', 'UTF-8', file, '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  } catch (e) {
    throw new Error(e.code === 'ENOENT' ? 'pdftotext tidak terpasang (paket poppler-utils)' : `pdftotext gagal: ${e.message.split('\n')[0]}`);
  }
}

function processBatch(dir, { again }) {
  const batch = path.basename(dir);
  const sheetFile = path.join(dir, 'sumber.yml');
  const report = { batch, diproses: new Date().toISOString(), catatan: [], draf: [] };
  if (!fs.existsSync(sheetFile)) { report.catatan.push('sumber.yml tidak ada: isi sumber, atribusi, dan lisensi dulu'); return report; }
  const sheet = yaml.load(fs.readFileSync(sheetFile, 'utf8')) || {};
  for (const f of ['atribusi', 'lisensi']) if (!String(sheet[f] || '').trim()) report.catatan.push(`sumber.yml: ${f} wajib diisi`);
  if (report.catatan.length) return report;

  const rules = loadRules();
  const all = loadAll(rules, () => {});
  // drafts of this batch from an earlier run are replaced, as long as nobody published them
  const mine = all.filter((p) => String((p.meta.sumber || {}).asal || '').startsWith(`masuk/${batch}`));
  if (again) for (const p of mine) if (p.status === 'tinjau') fs.rmSync(path.join(ROOT, p.file));
  const existing = all.filter((p) => !(again && mine.includes(p) && p.status === 'tinjau')).map((p) => ({ id: p.meta.id, statement: p.statement }));

  const results = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const file = path.join(dir, name);
    if (!fs.statSync(file).isFile() || name === 'sumber.yml' || name === 'hasil.json') continue;
    let text, kind;
    try {
      if (/\.pdf$/i.test(name)) { text = pdfText(file, batch, report.catatan); kind = 'text'; }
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
  const drafts = Intake.makeDrafts(results, sheet, { batch, today, existing, slug: Bank.slug });
  fs.mkdirSync(path.join(dir, 'asli'), { recursive: true });
  for (const d of drafts) {
    const asli = path.join(dir, 'asli', `${d.meta.id}.txt`);
    fs.writeFileSync(asli, d.original + '\n');
    d.meta.asli = rel(asli);
    const errs = Bank.validate(d, rules.tax);
    const out = path.join(ROOT, Bank.pathFor(d.meta));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Bank.serializeFile(d));
    report.draf.push({ id: d.meta.id, file: rel(out), label: d.meta.sumber.label, periksa: (d.meta.periksa || []).concat(errs.length ? ['format: ' + errs.join('; ')] : []) });
  }
  return report;
}

function main() {
  const args = process.argv.slice(2);
  const again = args.includes('--ulang');
  const name = args.find((a) => !a.startsWith('--'));
  if (!fs.existsSync(MASUK)) { console.log('Belum ada content/bank/masuk/.'); return; }
  const dirs = name
    ? [fs.existsSync(name) ? path.resolve(name) : path.join(MASUK, name)]
    : fs.readdirSync(MASUK).map((d) => path.join(MASUK, d)).filter((d) => fs.statSync(d).isDirectory() && fs.existsSync(path.join(d, 'sumber.yml')) && !fs.existsSync(path.join(d, 'hasil.json')));
  if (!dirs.length) { console.log('Tidak ada kiriman baru.'); return; }
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) { console.error(`✗ ${dir} tidak ada`); process.exitCode = 1; continue; }
    const r = processBatch(dir, { again });
    fs.writeFileSync(path.join(dir, 'hasil.json'), JSON.stringify(r, null, 2) + '\n');
    console.log(`${rel(dir)}: ${r.draf.length} draf`);
    r.catatan.forEach((c) => console.log('  · ' + c));
    r.draf.forEach((d) => console.log(`  ${d.periksa.length ? '!' : '✓'} ${d.file}${d.periksa.length ? '  periksa: ' + d.periksa.join(', ') : ''}`));
  }
}

if (require.main === module) main();
module.exports = { processBatch };

#!/usr/bin/env node
// Translates English problems of the bank into Indonesian (rules: scripts/lib/terjemah.js).
//
//   node scripts/terjemah.js status                        what is translated, by whom, and how many references
//   node scripts/terjemah.js jalan --jumlah 80             translate up to 80 published problems
//   node scripts/terjemah.js jalan --kompetisi "AMC 8"     only one competition
//   node scripts/terjemah.js jalan --id amc-8-2020-1,...   only these problems
//   node scripts/terjemah.js jalan --coba                  print the first request, send nothing
//
// Needs GEMINI_API_KEY (environment or Actions secret). The Indonesian text goes into
// \begin{problem}, the English original into \begin{problem-en}, and the header gets
// `terjemahan: { oleh: mesin, jejak: ... }`. Files are written after every request, so a
// run that stops halfway (daily quota) keeps what it has.
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Bank = require('./lib/bank');
const T = require('./lib/terjemah');
const TopikModel = require('./lib/topik-model');
const { loadAll, loadRules } = require('./bank');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'content', 'bank', 'terjemahan');

function option(args, name, fallback = '') {
  const k = args.indexOf(`--${name}`);
  return k >= 0 && args[k + 1] && !args[k + 1].startsWith('--') ? args[k + 1] : fallback;
}

function load() {
  const rules = loadRules();
  const all = loadAll(rules, (f, msg) => console.error(`✗ ${f}: ${msg}`));
  const glos = yaml.load(fs.readFileSync(path.join(DIR, 'glosarium.yml'), 'utf8')) || {};
  const ganda = yaml.load(fs.readFileSync(path.join(DIR, 'makna-ganda.yml'), 'utf8')) || {};
  const memory = T.pairs(all, path.join(DIR, 'referensi'));
  // the house style is that of the book; bank problems read from PDFs can contain reading errors
  const style = TopikModel.bookExamples(rules.tax).map((x) => ({ text: x.text }));
  const waiting = all.filter((p) => p.status === 'terbit' && p.klas.bahasa === 'en' && !String(p.english || '').trim());
  return { all, glos, ganda, memory, style, waiting };
}

function pick(waiting, { kompetisi, id, jumlah }) {
  const ids = id ? id.split(',').map((x) => x.trim()) : null;
  return waiting.filter((p) => (!ids || ids.includes(p.meta.id)) && (!kompetisi || String(p.klas.kompetisi).toLowerCase() === kompetisi.toLowerCase()))
    .sort((a, b) => Number(b.klas.tahun || 0) - Number(a.klas.tahun || 0) || a.meta.id.localeCompare(b.meta.id, 'id', { numeric: true })).slice(0, jumlah);
}

function save(p, text, root = ROOT) {
  const { file, status, klas, ...rest } = p;
  rest.english = p.statement;
  rest.statement = text;
  rest.meta = { ...p.meta, terjemahan: { oleh: 'mesin', jejak: T.mark(text) } };
  // the main text is Indonesian now: a language set for the English text no longer holds
  if ((rest.meta.klasifikasi || {}).bahasa === 'en') { rest.meta.klasifikasi = { ...rest.meta.klasifikasi }; delete rest.meta.klasifikasi.bahasa; }
  fs.writeFileSync(path.join(root, file), Bank.serializeFile(rest));
}

async function main(args) {
  const { all, glos, ganda, memory, style, waiting } = load();
  if (args[0] !== 'jalan') {
    const by = {};
    all.forEach((p) => { const s = T.status(p); if (s !== 'tidak ada') by[s] = (by[s] || 0) + 1; });
    console.log(`Dua bahasa: ${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(', ') || '-'}`);
    console.log(`Acuan: ${memory.length} pasangan, ${style.length} soal dari buku, ${Object.keys(glos).length} istilah`);
    console.log(`Belum diterjemahkan: ${waiting.length} soal terbit`);
    const k = {};
    waiting.forEach((p) => { k[p.klas.kompetisi || '-'] = (k[p.klas.kompetisi || '-'] || 0) + 1; });
    Object.entries(k).sort((a, b) => b[1] - a[1]).forEach(([n, c]) => console.log(`  ${n}: ${c}`));
    return;
  }
  const jobs = pick(waiting, { kompetisi: option(args, 'kompetisi'), id: option(args, 'id'), jumlah: Math.max(1, Number(option(args, 'jumlah', '80')) || 80) });
  if (!jobs.length) { console.log('Tidak ada soal Inggris yang cocok dan belum diterjemahkan.'); return; }
  const byId = new Map(jobs.map((p) => [p.meta.id, p]));
  const list = jobs.map((p) => ({ id: p.meta.id, en: p.statement }));
  let ask;
  if (args.includes('--coba')) {
    ask = async (text) => { console.log(text); process.exit(0); };
  } else {
    const key = process.env.GEMINI_API_KEY;
    if (!key) throw new Error('GEMINI_API_KEY belum diisi (Settings > Secrets and variables > Actions).');
    const gemini = require('./lib/gemini');
    ask = (text) => gemini.ask([{ text }], { key, model: process.env.GEMINI_MODEL || gemini.DEFAULT_MODEL });
  }
  const { hasil, gagal, habis } = await T.translate(list, {
    ask, memory, style, glos, ganda,
    onBatch: (got) => { got.forEach((text, id) => save(byId.get(id), text)); console.log(`✓ ${[...got.keys()].join(', ')}`); },
  });
  gagal.forEach((why, id) => console.log(`✗ ${id}: ${why}`));
  console.log(`${hasil.size} dari ${jobs.length} soal diterjemahkan${gagal.size ? `, ${gagal.size} tetap berbahasa Inggris` : ''}.${habis ? ' Berhenti karena kuota, kunci, atau koneksi; jalankan lagi nanti.' : ''}`);
  if (!hasil.size) process.exitCode = 1;
}

module.exports = { pick, save };
if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });

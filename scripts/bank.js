#!/usr/bin/env node
// Problem database tools (content/bank/). See content/bank/README.md.
//
//   node scripts/bank.js cek                         check every problem, show its classification
//   node scripts/bank.js cek --semua                 also list each problem's topics and level
//   node scripts/bank.js impor batch.json            dry run: what would be added
//   node scripts/bank.js impor batch.csv --write     write one file per problem (status: tinjau)
//
// The importer does not care where problems come from: every row must carry its
// source label, attribution and license, or it is refused. Nothing is downloaded.
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Bank = require('./lib/bank');
const TopikModel = require('./lib/topik-model');
const { parseCsv } = require('./import-soal');

const ROOT = path.join(__dirname, '..');
const BANK = path.join(ROOT, 'content', 'bank');

function loadRules() {
  return {
    tax: yaml.load(fs.readFileSync(path.join(BANK, 'taksonomi.yml'), 'utf8')),
    reg: yaml.load(fs.readFileSync(path.join(BANK, 'kompetisi.yml'), 'utf8')),
  };
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const f = path.join(dir, d.name);
    return d.isDirectory() ? walk(f) : d.name.endsWith('.tex') ? [f] : [];
  });
}

// Every problem file, parsed, with its effective classification.
function loadAll({ tax, reg }, onError) {
  const out = [];
  const ids = new Map();
  for (const file of walk(path.join(BANK, 'soal')).sort()) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    let p;
    try { p = Bank.parseFile(fs.readFileSync(file, 'utf8')); } catch (e) { onError(rel, e.message); continue; }
    const errs = Bank.validate(p, tax);
    if (errs.length) { onError(rel, errs.join('; ')); continue; }
    if (ids.has(p.meta.id)) { onError(rel, `id "${p.meta.id}" juga dipakai di ${ids.get(p.meta.id)}`); continue; }
    ids.set(p.meta.id, rel);
    p.file = rel;
    p.status = p.meta.status || 'draf';
    out.push(p);
  }
  // the topic model also learns from the topics editors chose, so it is trained after reading
  if (!tax.model) tax.model = TopikModel.load(tax, out);
  for (const p of out) p.klas = Bank.effective(p, tax, reg);
  return out;
}

// ------------------------------------------------------------------ cek
function cmdCheck(args) {
  const rules = loadRules();
  let bad = 0;
  const all = loadAll(rules, (f, msg) => { bad++; console.error(`✗ ${f}: ${msg}`); });
  const by = (k) => all.reduce((m, p) => ((m[p[k]] = (m[p[k]] || 0) + 1), m), {});
  if (args.includes('--semua')) {
    for (const p of all) {
      const k = p.klas;
      const mark = (f) => (k.edited.includes(f) ? '*' : '');
      console.log(`${p.meta.id.padEnd(28)} ${p.status.padEnd(7)} T${k.tingkat}${mark('tingkat')} ${(k.topik.join(',') || '-') + mark('topik')}  ${k.kompetisi || '-'} ${k.tahun || ''} ${k.negara || ''}`);
    }
    console.log('(* = dipilih editor, lainnya otomatis)\n');
  }
  console.log(`${all.length} soal: ${Object.entries(by('status')).map(([s, n]) => `${n} ${s}`).join(', ') || '-'}; ${bad} bermasalah.`);
  if (bad) process.exitCode = 1;
}

// ------------------------------------------------------------------ impor
const KEYS = {
  id: ['id'], label: ['label', 'source', 'sumber'], kompetisi: ['kompetisi', 'competition'], tahun: ['tahun', 'year'],
  nomor: ['nomor', 'number'], babak: ['babak', 'round'], peserta: ['peserta', 'contest_type'], negara: ['negara', 'country'], url: ['url', 'source_url'],
  penulis: ['penulis', 'author', 'proposer'], atribusi: ['atribusi', 'attribution'], lisensi: ['lisensi', 'license'],
  statement: ['soal', 'statement'], hints: ['petunjuk', 'hints'], solution: ['solusi', 'solution'], jawaban: ['jawaban', 'answer'],
  topik: ['topik', 'topics'], tingkat: ['tingkat', 'difficulty', 'level'], jenis: ['jenis', 'type'], status: ['status'],
};
function pick(row, key) {
  for (const k of KEYS[key]) if (row[k] !== undefined && row[k] !== '') return row[k];
  return undefined;
}
function rowToProblem(row, today) {
  const list = (v) => (v === undefined ? [] : Array.isArray(v) ? v : String(v).split(/\s*\|\|\s*/)).map((x) => String(x).trim()).filter(Boolean);
  const label = pick(row, 'label');
  const meta = {
    id: String(pick(row, 'id') || '').trim(),
    status: pick(row, 'status') || 'tinjau',
    sumber: {
      label, kompetisi: pick(row, 'kompetisi'), tahun: pick(row, 'tahun') ? Number(pick(row, 'tahun')) : undefined,
      nomor: pick(row, 'nomor'), babak: pick(row, 'babak'),
      peserta: (() => { const v = String(pick(row, 'peserta') || '').toLowerCase(); return /team|beregu/.test(v) ? 'beregu' : /indiv/.test(v) ? 'individu' : undefined; })(), negara: pick(row, 'negara'), url: pick(row, 'url'),
      penulis: pick(row, 'penulis'), atribusi: pick(row, 'atribusi'), lisensi: pick(row, 'lisensi'),
      asal: 'impor', ditambahkan: today,
    },
    klasifikasi: {
      topik: list(pick(row, 'topik')),
      tingkat: pick(row, 'tingkat') ? Number(pick(row, 'tingkat')) : undefined,
      jenis: pick(row, 'jenis'),
    },
    jawaban: pick(row, 'jawaban'),
  };
  return { meta, statement: String(pick(row, 'statement') || ''), hints: list(pick(row, 'hints')), solution: String(pick(row, 'solution') || '') };
}
function readRows(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  if (/\.json$/i.test(file)) { const d = JSON.parse(text); return Array.isArray(d) ? d : d.problems || d.soal || []; }
  if (/\.csv$/i.test(file)) return parseCsv(text);
  throw new Error('Gunakan berkas .json atau .csv');
}
function cmdImport(args) {
  const file = args.find((a) => !a.startsWith('--'));
  const write = args.includes('--write');
  if (!file) { console.error('pakai: node scripts/bank.js impor <berkas.json|berkas.csv> [--write]'); process.exit(2); }
  const rules = loadRules();
  const existing = new Set(loadAll(rules, () => {}).map((p) => p.meta.id));
  const today = new Date().toISOString().slice(0, 10);
  let added = 0, bad = 0, dup = 0;
  readRows(file).forEach((row, k) => {
    const p = rowToProblem(row, today);
    if (!p.meta.id && p.meta.sumber.label) p.meta.id = Bank.slug(p.meta.sumber.label);
    const where = `baris ${k + 1}${p.meta.id ? ` (${p.meta.id})` : ''}`;
    const errs = Bank.validate(p, rules.tax);
    if (errs.length) { bad++; console.error(`✗ ${where}: ${errs.join('; ')}`); return; }
    if (existing.has(p.meta.id)) { dup++; console.log(`• ${where}: sudah ada, dilewati`); return; }
    existing.add(p.meta.id);
    const klas = Bank.effective(p, rules.tax, rules.reg);
    if (!p.meta.sumber.kompetisi && klas.kompetisi) p.meta.sumber.kompetisi = klas.kompetisi;
    if (!p.meta.sumber.tahun && klas.tahun) p.meta.sumber.tahun = klas.tahun;
    const rel = Bank.pathFor(p.meta);
    added++;
    console.log(`${write ? '✓' : '→'} ${rel}  T${klas.tingkat} ${klas.topik.join(',') || '(topik?)'}`);
    if (write) {
      fs.mkdirSync(path.dirname(path.join(ROOT, rel)), { recursive: true });
      fs.writeFileSync(path.join(ROOT, rel), Bank.serializeFile(p));
    }
  });
  console.log(`\n${added} ${write ? 'ditulis' : 'akan ditulis'} (status bawaan: tinjau), ${dup} sudah ada, ${bad} ditolak.`);
  if (!write && added) console.log('Uji coba. Tambahkan --write untuk menulis berkas.');
  if (bad) process.exitCode = 1;
}

if (require.main === module) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'cek') cmdCheck(args);
  else if (cmd === 'impor') cmdImport(args);
  else { console.error('pakai: node scripts/bank.js cek [--semua] | impor <berkas> [--write]'); process.exit(2); }
}
module.exports = { loadAll, loadRules, rowToProblem };

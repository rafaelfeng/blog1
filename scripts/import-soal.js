#!/usr/bin/env node
// Imports problems in bulk from a JSON or CSV file into the book's chapters.
// The format does not depend on where the problems come from: every row names
// its source, a link and who the problem belongs to, and the importer refuses a
// row without them. See content/impor/README.md for the fields.
//
//   node scripts/import-soal.js content/impor/batch.json            (dry run: report only)
//   node scripts/import-soal.js content/impor/batch.json --write    (append to bab/*.tex)
//
// Each problem is appended at the end of its chapter's latihan list as
//   % impor: <id> | <license>
//   \item[2u] \textbf{(<source>)} <statement>\sumberurl{<url>}{<attribution>}
//       \petunjuk{...} \sol{...} \kunci{...}
// The "% impor:" line makes a second run skip problems already imported.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BOOK = path.join(ROOT, 'content', 'osn-sma', 'buku');

const FIELDS = ['id', 'chapter', 'level', 'type', 'source', 'source_url', 'attribution', 'license', 'statement', 'hints', 'solution', 'answer', 'tags'];
const REQUIRED = ['id', 'chapter', 'source', 'source_url', 'attribution', 'license', 'statement'];

// ------------------------------------------------------------------ reading
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c !== '')) rows.push(row);
  const head = rows.shift().map((h) => h.trim());
  return rows.map((r) => Object.fromEntries(head.map((h, k) => [h, r[k] === undefined ? '' : r[k]])));
}
function read(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  if (/\.json$/i.test(file)) {
    const data = JSON.parse(text);
    return Array.isArray(data) ? data : data.problems || [];
  }
  if (/\.csv$/i.test(file)) {
    // in CSV, several hints are separated by a line with only "||"
    return parseCsv(text).map((r) => ({ ...r, hints: r.hints ? r.hints.split(/\s*\|\|\s*/) : [] }));
  }
  throw new Error('Use a .json or .csv file');
}

// ------------------------------------------------------------------ checking
function balanced(s) {
  let d = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '{') d++;
    else if (s[i] === '}' && --d < 0) return false;
  }
  return d === 0;
}
function check(p, chapters) {
  const errs = [];
  for (const f of REQUIRED) if (!String(p[f] || '').trim()) errs.push(`missing ${f}`);
  if (p.chapter && !chapters.has(p.chapter)) errs.push(`unknown chapter "${p.chapter}"`);
  if (p.source_url && !/^https?:\/\/\S+$/.test(p.source_url)) errs.push('source_url must be an http(s) link');
  if (p.level !== undefined && p.level !== '' && ![1, 2, 3].includes(Number(p.level))) errs.push('level must be 1, 2 or 3');
  if (p.type && !['isian', 'uraian'].includes(p.type)) errs.push('type must be isian or uraian');
  if (/[|\n]/.test(String(p.id || ''))) errs.push('id must be one line without "|"');
  for (const f of ['statement', 'solution', 'answer']) if (p[f] && !balanced(p[f])) errs.push(`unbalanced braces in ${f}`);
  [].concat(p.hints || []).forEach((h, k) => { if (!balanced(h)) errs.push(`unbalanced braces in hint ${k + 1}`); });
  return errs;
}

// ------------------------------------------------------------------ writing
const one = (s) => String(s).replace(/\s*\n\s*/g, ' ').trim();
function texOf(p) {
  const level = Number(p.level) || 2;
  const mark = `${level}${p.type === 'uraian' ? 'u' : ''}`;
  const lines = [
    `% impor: ${one(p.id)} | ${one(p.license)}`,
    `\\item[${mark}] \\textbf{(${one(p.source)})} ${p.statement.trim()}\\sumberurl{${one(p.source_url)}}{${one(p.attribution)}}`,
  ];
  [].concat(p.hints || []).filter((h) => String(h).trim()).forEach((h) => lines.push(`    \\petunjuk{${h.trim()}}`));
  if (p.solution && p.solution.trim()) lines.push(`    \\sol{${p.solution.trim()}}`);
  if (p.answer && String(p.answer).trim()) lines.push(`    \\kunci{${String(p.answer).trim()}}`);
  return lines.join('\n');
}

function main() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const write = args.includes('--write');
  if (!file) { console.error('usage: node scripts/import-soal.js <file.json|file.csv> [--write]'); process.exit(2); }

  const chapters = new Set(fs.readdirSync(path.join(BOOK, 'bab')).filter((f) => f.endsWith('.tex')).map((f) => f.slice(0, -4)));
  const rows = read(file);
  const seen = new Set();
  const texts = {};
  const byChapter = {};
  let bad = 0, dup = 0;

  rows.forEach((p, k) => {
    const where = `row ${k + 1}${p.id ? ` (${p.id})` : ''}`;
    for (const f of Object.keys(p)) if (!FIELDS.includes(f)) console.warn(`${where}: field "${f}" is ignored`);
    const errs = check(p, chapters);
    if (errs.length) { bad++; console.error(`✗ ${where}: ${errs.join('; ')}`); return; }
    const id = one(p.id);
    if (seen.has(id)) { dup++; console.warn(`• ${where}: id repeated in this file, skipped`); return; }
    seen.add(id);
    const rel = path.join('bab', p.chapter + '.tex');
    if (!(p.chapter in texts)) texts[p.chapter] = fs.readFileSync(path.join(BOOK, rel), 'utf8');
    if (texts[p.chapter].includes(`% impor: ${id} |`)) { dup++; console.log(`• ${where}: already in ${rel}, skipped`); return; }
    (byChapter[p.chapter] = byChapter[p.chapter] || []).push(texOf(p));
  });

  let added = 0;
  for (const [ch, items] of Object.entries(byChapter)) {
    const t = texts[ch];
    const end = t.lastIndexOf('\\end{latihan}');
    if (end < 0) { console.error(`✗ bab/${ch}.tex has no latihan list; ${items.length} problems not added`); bad += items.length; continue; }
    const block = items.join('\n') + '\n';
    const next = t.slice(0, end).replace(/\s*$/, '\n') + block + t.slice(end);
    added += items.length;
    console.log(`${write ? '✓' : '→'} bab/${ch}.tex: ${items.length} problem${items.length === 1 ? '' : 's'}`);
    if (write) fs.writeFileSync(path.join(BOOK, 'bab', ch + '.tex'), next);
  }
  console.log(`\n${rows.length} rows: ${added} ${write ? 'added' : 'to add'}, ${dup} skipped as duplicates, ${bad} rejected.`);
  if (!write && added) console.log('Dry run. Add --write to change the chapter files.');
  if (bad) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { parseCsv, check, texOf };

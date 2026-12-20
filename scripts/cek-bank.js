#!/usr/bin/env node
// Checks that every bank problem can be drawn: each formula renders with KaTeX and each TikZ
// picture compiles with LaTeX (the SVGs land in tikz-cache/, as the build would make them).
//
//   node scripts/cek-bank.js            report problems that fail
//   node scripts/cek-bank.js --tandai   also flag them (periksa: katex / tikz) and set them to "tinjau"
'use strict';
const fs = require('fs');
const path = require('path');
const Bank = require('./lib/bank');
const Tikz = require('./lib/tikz');
const { loadAll, loadRules } = require('./bank');
const { checkDraft, katexErrors, tikzErrors } = require('./intake');

const mark = process.argv.includes('--tandai');
if (!Tikz.latexAvailable()) console.log('! LaTeX/dvisvgm tidak terpasang: hanya rumus (KaTeX) yang diperiksa');
const all = loadAll(loadRules(), () => {});
let bad = 0;
for (const p of all) {
  const { file, status, klas, ...d } = p;
  const k = katexErrors(d), t = tikzErrors(d);
  if (!k.length && !t.length) continue;
  bad++;
  console.log(`✗ ${d.meta.id} (${p.status})`);
  for (const e of k.concat(t)) console.log('    ' + String(e).split('\n')[0].slice(0, 160));
  if (mark && checkDraft(d).changed) fs.writeFileSync(path.join(__dirname, '..', file), Bank.serializeFile(d));
}
console.log(`${all.length} soal diperiksa, ${bad} bermasalah`);
process.exitCode = bad ? 1 : 0;

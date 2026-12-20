'use strict';
// individual and team contests of one competition (sumber.peserta), and TeX from Gemini Pro
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Intake = require('../lib/intake');
const Bank = require('../lib/bank');

const TWO = `\`\`\`latex
\\documentclass{article}
\\begin{document}
\\section*{IWYMIC 2017 Individual Contest}
\\begin{problem}[1]
Compute $1+1$ and write the answer in the box.
\\end{problem}
\\begin{solution}
Easy.
Jawaban: 2
\\end{solution}
\\begin{problem}[2]
Which is largest?
\\choices{$1$}{$2$}{$3$}{$4$}{$5$}
\\end{problem}
\\section*{IWYMIC 2017 Team Contest}
\\begin{problem}[1]
Find all $n$ with $n \\mid 12$ such that $n$ is odd.
\\end{problem}
\\end{document}
\`\`\``;

test('one file with an individual and a team section becomes two paket', () => {
  const g = Intake.guessSheet('iwymic.tex', TWO);
  assert.deepStrictEqual([g.kompetisi, g.tahun, g.peserta], ['IWYMIC', 2017, 'individu']);
  const r = Intake.convert({ name: 'iwymic.tex', text: TWO });
  r.file = 'iwymic.tex';
  const d = Intake.makeDrafts([r], Object.assign({ lisensi: 'x' }, g), { batch: 'b', today: 't', existing: [], slug: Bank.slug });
  assert.deepStrictEqual(d.map((x) => x.meta.id), ['iwymic-2017-individu-1', 'iwymic-2017-individu-2', 'iwymic-2017-beregu-1']);
  assert.deepStrictEqual(d.map((x) => x.meta.sumber.label), ['IWYMIC 2017 Individu/1', 'IWYMIC 2017 Individu/2', 'IWYMIC 2017 Beregu/1']);
  assert.strictEqual(d[0].meta.jawaban, '2');
  // \choices and \mid are fine: no "unknown command" note
  assert.ok(!(d[1].meta.periksa || []).includes('makro'));
  assert.ok(!(d[2].meta.periksa || []).includes('makro'));
});

test('team and individual problems get their own difficulty and round name', () => {
  const reg = yaml.load(fs.readFileSync(path.join(__dirname, '../../content/bank/kompetisi.yml'), 'utf8'));
  const tax = yaml.load(fs.readFileSync(path.join(__dirname, '../../content/bank/taksonomi.yml'), 'utf8'));
  const p = (peserta, nomor) => ({ meta: { sumber: { label: 'x', kompetisi: 'IWYMIC', tahun: 2016, nomor, peserta } }, statement: 'Find $x$.' });
  assert.strictEqual(Bank.classify(p('individu', '1'), tax, reg).tingkat, 2);
  assert.strictEqual(Bank.classify(p('beregu', '1'), tax, reg).tingkat, 3);
  assert.strictEqual(Bank.classify(p('beregu', '9'), tax, reg).tingkat, 4);
  assert.strictEqual(Bank.roundName({ babak: 'Final', peserta: 'beregu' }), 'Final Beregu');
  assert.strictEqual(Bank.roundName({ peserta: 'individu' }), 'Individu');
  assert.strictEqual(Bank.roundName({ babak: 'Penyisihan' }), 'Penyisihan');
});

test('every numbered list of a section is read, numbering going on (Section A 1-2, Section B 3)', () => {
  const t = '\\section*{2017 IWYMIC Individual Contest}\n\\subsubsection*{Section A}\n\\begin{enumerate}\n\\item First problem about $x$ here.\n\\item Second problem about $y$ here.\n\\end{enumerate}\n\\subsubsection*{Section B}\n\\begin{enumerate}\n\\item Third problem, prove that $z>0$.\n\\end{enumerate}';
  const r = Intake.convert({ name: 'a.tex', text: t });
  assert.deepStrictEqual(r.problems.map((p) => p.nomor), ['1', '2', '3']);
  assert.strictEqual(r.peserta, 'individu');
});

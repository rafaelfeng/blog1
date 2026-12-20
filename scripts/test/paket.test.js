'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Intake = require('../lib/intake');
const Bank = require('../lib/bank');

test('guessSheet reads competition, year and round from a title or file name', () => {
  const g = Intake.guessSheet('x.tex', '\\section*{Soal OSN tingkat Provinsi Matematika SMA 2004}\n\\begin{enumerate}\\item a\\end{enumerate}');
  assert.deepStrictEqual([g.kompetisi, g.tahun, g.babak, g.atribusi], ['OSN-P SMA', 2004, 'Provinsi', 'OSN-P SMA 2004']);
  const n = Intake.guessSheet('soal-osn-tingkat-nasional-matematika-sma-2005.tex', '');
  assert.deepStrictEqual([n.kompetisi, n.tahun, n.babak], ['OSN SMA', 2005, 'Nasional']);
  const a = Intake.guessSheet('amc-12b-2021.tex', '');
  assert.deepStrictEqual([a.kompetisi, a.tahun, a.babak], ['AMC 12', 2021, 'B']);
  assert.strictEqual(Intake.guessSheet('LOGIKA UI 2017.pdf', '').kompetisi, 'Logika UI');
  assert.strictEqual(Intake.guessSheet('Indonesian First Stage TST for IMO 2022.pdf', '').kompetisi, 'Indonesian TST');
});

test('boxes to fill in and unicode fractions become KaTeX', () => {
  const r = Intake.convert({ name: 'a.tex', text: '\\begin{enumerate}\\item Isi \\framebox[0.7cm]{\\phantom{8}} dan $\\dfrac{\\framebox[0.7cm]{\\phantom{8}}}{2}$ dengan 1½ km.\\end{enumerate}' });
  assert.strictEqual(r.problems[0].statement, 'Isi $\\boxed{\\phantom{8}}$ dan $\\dfrac{\\boxed{\\phantom{8}}}{2}$ dengan $1\\frac12$ km.');
});

test('difficulty by competition, round and number', () => {
  const comp = { tingkat: { Penyisihan: { '1-20': 2, '*': 3 }, Semifinal: 3, '*': 4 } };
  assert.strictEqual(Bank.difficultyFor(comp, '5', 'Penyisihan'), 2);
  assert.strictEqual(Bank.difficultyFor(comp, '25', 'Penyisihan'), 3);
  assert.strictEqual(Bank.difficultyFor(comp, '2', 'Semifinal'), 3);
  assert.strictEqual(Bank.difficultyFor(comp, '2', 'Final'), 4);
  assert.strictEqual(Bank.difficultyFor({ tingkat: { '1-7': 2, '21-23': 4 } }, '22'), 4);
});

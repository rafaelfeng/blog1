'use strict';
// one pasted text with several contests: split by competition, year, jenjang and round
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Intake = require('../lib/intake');
const Bank = require('../lib/bank');
const reg = yaml.load(fs.readFileSync(path.join(__dirname, '../../content/bank/kompetisi.yml'), 'utf8'));

const split = (text, known) => Intake.splitContests('tempel.txt', text, { reg, known });
const names = (parts) => parts.map((p) => Intake.draftHead(p.sheet) + (p.sheet.jenjang ? ` [${p.sheet.jenjang}]` : ''));
const prob = (n, t) => `\\begin{problem}[${n}]\n${t || `Tentukan nilai $x_${n}$ yang memenuhi persamaan.`}\n\\end{problem}\n`;
const doc = (title, body, pre = '') => `\\documentclass{article}\n${pre}\\begin{document}\n\\section*{${title}}\n${body}\\end{document}\n`;
const info = (t) => { const i = Intake.headingInfo(t, { reg }); return [i.kompetisi, i.tahun, i.jenjang, i.babak, i.peserta].map((x) => x || '').join('|'); };

test('headings as they appear in the uploads', () => {
  const T = {
    'Soal Babak Penyisihan LMNas 28 UGM (Tingkat SMA)': 'LMNas UGM|2017|SMA|Penyisihan|',
    'LMNas XX (2009) SMA --- Babak 20 Besar': 'LMNas UGM|2009|SMA|20 besar|',
    'Soal Babak 75 Besar LMNas 30 UGM (Tingkat SMA)': 'LMNas UGM|2019|SMA|Semifinal|',
    'Soal Babak Penyisihan OMITS 2021 (Jenjang SMP/Sederajat)': 'OMITS ITS|2021|SMP|Penyisihan|',
    'OMITS 2021 SD Final Beregu': 'OMITS ITS|2021|SD|Final|beregu',
    'PHI Olimpiade Matematika 2017 Babak Penyisihan Tingkat SMA': 'PHI UNISMA|2017|SMA|Penyisihan|',
    'PEMNAS 2024 Semifinal Senior': 'PEMNAS UB|2024|SMA|Semifinal|',
    'Soal OSN tingkat Provinsi Matematika SMA 2004': 'OSN-P SMA|2004|SMA|Provinsi|',
    'Soal OSN tingkat Nasional Matematika SMP 2015': 'OSN SMP|2015|SMP|Nasional|',
    'Pelatnas IMO 2013 Tahap II Tes III': 'Indonesian TST|2013||II-3|',
    'LOGIKA UI 2018 --- Penyisihan II': 'Logika UI|2018||Penyisihan II|',
    '2018 IWYMIC (BIMC) Individual Contest': 'IWYMIC|2018|||individu',
    'AIME I 2026': 'AIME|2026||I|',
    'AMC 10A 2019': 'AMC 10|2019||A|',
    '2024 AMC 8': 'AMC 8|2024|||',
  };
  for (const [t, want] of Object.entries(T)) assert.strictEqual(info(t), want, t);
});

test('several documents in one paste, two editions and two jenjang', () => {
  const parts = split(doc('Soal Babak Penyisihan LMNas 33 UGM (Tingkat SMA)', prob(1) + prob(2)) +
    doc('Soal Babak Penyisihan LMNas 31 UGM (Tingkat SMA)', prob(1)) +
    '```latex\n' + doc('OMITS 2021 Penyisihan SMP', prob(1) + prob(2) + prob(3)) + '```\n');
  assert.deepStrictEqual(names(parts), ['LMNas UGM 2022 Penyisihan [SMA]', 'LMNas UGM 2020 Penyisihan [SMA]', 'OMITS ITS 2021 SMP Penyisihan [SMP]']);
  assert.deepStrictEqual(parts.map((p) => Intake.convertPart(p).problems.length), [2, 1, 3]);
  assert.ok(parts[0].edisi && !parts[2].edisi);
});

test('a heading says only what changes', () => {
  const t = `OMITS 2021 SMP
Babak Penyisihan
1. Tentukan nilai dari 2 + 3 pada bilangan bulat.
2. Tentukan nilai dari 5 + 3 pada bilangan bulat.
Babak Final
1. Tentukan banyaknya faktor dari 2021 yang ganjil.
Tingkat SMA
1. Buktikan bahwa ada tak hingga banyak bilangan prima.
PHI UNISMA 2019 SD Penyisihan
1. Berapakah hasil dari 12 x 12 dikurangi 44?
`;
  const parts = split(t);
  assert.deepStrictEqual(names(parts), ['OMITS ITS 2021 SMP Penyisihan [SMP]', 'OMITS ITS 2021 SMP Final [SMP]', 'OMITS ITS 2021 Final [SMA]', 'PHI UNISMA 2019 SD Penyisihan [SD]']);
  assert.deepStrictEqual(parts.map((p) => Intake.convertPart(p).problems.length), [2, 1, 1, 1]);
});

test('problem text that mentions a contest, a year or a round is not a heading', () => {
  const t = `OMITS 2021 SMA Penyisihan
1. Pada OMITS 2021 terdapat 50 peserta dari SMA yang berjabat tangan satu sama lain.
Final diikuti oleh 10 peserta beregu. Banyaknya jabat tangan adalah
A. 2021
B. 2022
C. 2023
D. 2024
2. Sebuah tim terdiri atas siswa SMP dan
SMA. Tentukan banyaknya susunan tim.
`;
  const parts = split(t);
  assert.strictEqual(parts.length, 1);
  assert.strictEqual(parts[0].whole, true);
  assert.strictEqual(parts[0].text, t);
  // nothing inside \begin{problem} ends a contest
  assert.strictEqual(split(doc('IMO 2019', prob(1, 'Final\nOMITS 2021 SMP\nTentukan $x$.') + prob(2))).length, 1);
});

test('day two of the same paper stays, a day numbered from 1 is its own round', () => {
  const on = `OSN 2006 SMA\nHari Pertama\n1. Tentukan semua bilangan bulat x dengan x = 1.\nHari Kedua\n2. Tentukan semua bilangan bulat y dengan y = 1.\n`;
  assert.deepStrictEqual(names(split(on)), ['OSN SMA 2006 Nasional [SMA]']);
  const two = '\\section*{OSN SMA 2005 Hari 1}\n' + prob(1) + '\\section*{OSN SMA 2005 Hari 2}\n' + prob(1);
  assert.deepStrictEqual(names(split(two)), ['OSN SMA 2005 Hari 1 [SMA]', 'OSN SMA 2005 Hari 2 [SMA]']);
});

test('each document keeps its own macros', () => {
  const m = (b) => `\\newcommand{\\foo}{${b}}\n`;
  const parts = split(doc('IMO 2019', prob(1, 'Hitung $\\foo$ dengan benar sekali.'), m('11')) + doc('IMO 2020', prob(1, 'Hitung $\\foo$ dengan benar sekali.'), m('22')));
  assert.deepStrictEqual(parts.map((p) => Intake.convertPart(p).problems[0].statement), ['Hitung $11$ dengan benar sekali.', 'Hitung $22$ dengan benar sekali.']);
});

test('solutions and answer keys join the problems of their contest', () => {
  const t = `OMITS 2021 SMP Penyisihan
1. Tentukan nilai dari 2 + 3 pada bilangan bulat.
2. Tentukan nilai dari 5 + 3 pada bilangan bulat.
OMITS 2021 SMA Penyisihan
1. Tentukan nilai dari 7 + 3 pada bilangan bulat.
Kunci Jawaban OMITS 2021 SMP Penyisihan
1. 5   2. 8
Kunci Jawaban OMITS 2021 SMA Penyisihan
1. 10
`;
  const parts = split(t);
  assert.strictEqual(parts.length, 2);
  assert.deepStrictEqual(parts.map((p) => Intake.convertPart(p).problems.map((x) => x.answer)), [['5', '8'], ['10']]);
});

test('names used in the bank are recognised without a kompetisi.yml entry', () => {
  assert.deepStrictEqual(names(split('HMMT November 2020\n1. Compute the sum of 1 and 2 please.\nPUMaC 2021\n1. Compute the sum of 1 and 3 please.\n', ['HMMT November', 'PUMaC'])), ['HMMT November 2020', 'PUMaC 2021']);
});

test('drafts: jenjang in ids only for SD and SMP, the sheet wins over headings, no copies', () => {
  const opt = { batch: 'b', today: 't', existing: [], slug: Bank.slug };
  const t = 'OMITS 2021 Penyisihan\n' + '1. Tentukan nilai dari 2 + 3 pada bilangan bulat.\n';
  const r = Intake.convert({ name: 'a.txt', text: t });
  const mk = (s, res = r) => Intake.makeDrafts([res], Object.assign({ kompetisi: 'OMITS ITS', atribusi: 'x', lisensi: 'x' }, s), opt).map((d) => d.meta);
  assert.strictEqual(mk({ tahun: 2020, babak: 'Final', jenjang: 'SMP', tetap: true })[0].id, 'omits-its-2020-smp-final-1');
  const sma = mk({ tahun: 2021, babak: 'Penyisihan', jenjang: 'SMA', tetap: true })[0];
  assert.deepStrictEqual([sma.id, sma.sumber.label, sma.sumber.jenjang], ['omits-its-2021-penyisihan-1', 'OMITS ITS 2021 Penyisihan/1', 'SMA']);
  assert.strictEqual(mk({ kompetisi: 'OSN SMP', tahun: 2021, jenjang: 'SMP', tetap: true, babak: 'Nasional' })[0].id, 'osn-smp-2021-nasional-1');
  const twice = Intake.convert({ name: 'a.tex', text: prob(1) + prob(2) + prob(1) });
  assert.strictEqual(mk({ tahun: 2021 }, twice).length, 2);
});

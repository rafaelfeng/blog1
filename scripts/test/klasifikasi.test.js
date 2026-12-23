// Automatic classification: topic model, difficulty from the text, school level.
const test = require('node:test');
const assert = require('node:assert');
const { loadRules } = require('../bank');
const Bank = require('../lib/bank');
const TopikModel = require('../lib/topik-model');

const rules = loadRules();
rules.tax.model = TopikModel.load(rules.tax);
const classify = (statement, sumber = {}) => Bank.classify({ meta: { sumber: { label: 'x', ...sumber } }, statement }, rules.tax, rules.reg);

test('the same input gives the same model', () => {
  assert.deepStrictEqual(TopikModel.load(rules.tax), JSON.parse(JSON.stringify(rules.tax.model)));
});

test('topics in Indonesian and English', () => {
  const cases = [
    ['Tentukan semua fungsi $f:\\mathbb{R}\\to\\mathbb{R}$ sehingga $f(x+y)=f(x)+f(y)$.', 'al.fungsi'],
    ['Three fair dice are rolled. What is the probability that the sum is even?', 'ko.peluang'],
    ['What is the remainder when $2^{100}$ is divided by $7$?', 'tb.modular'],
    ['The volume of a cone with radius $3$ and height $4$ is', 'ge.ruang'],
    ['A car travels $120$ miles at $30$ miles per hour. How many hours does the trip take?', 'al.aritmetika'],
    ['Nilai dari $\\int_0^1 x^2 dx$ adalah', 'al.kalkulus'],
  ];
  for (const [s, topik] of cases) assert.strictEqual(classify(s).topik[0], topik, s);
});

test('answer choices do not decide the topic', () => {
  const a = classify('Berapa peluang muncul angka genap pada sebuah dadu? \\choices{$\\sin x$}{$\\cos x$}{$\\tan x$}{$\\sin y$}{$\\cos y$}');
  assert.strictEqual(a.topik[0], 'ko.peluang');
});

test('difficulty: place in the paper, moved one step at most by the text', () => {
  const base = classify('Tentukan $x$ jika $x+1=2$ dan $x$ adalah bilangan bulat positif yang ganjil.', { kompetisi: 'LMNas UGM', babak: 'Semifinal', nomor: '15' }).tingkat;
  assert.strictEqual(base, 4);
  const hard = classify('Buktikan bahwa untuk setiap graf dengan $n$ simpul terdapat dua simpul berderajat sama. Tentukan semua $n$.', { kompetisi: 'LMNas UGM', babak: 'Semifinal', nomor: '15' });
  assert.strictEqual(hard.tingkat, 5);
  assert.match(hard.alasan.tingkat, /naik 1/);
});

test('school level: source, then label, then competition', () => {
  assert.strictEqual(classify('x', { kompetisi: 'OMITS ITS', jenjang: 'SMP' }).jenjang, 'SMP');
  assert.strictEqual(classify('x', { kompetisi: 'OMITS ITS', label: 'OMITS ITS 2021 SD Penyisihan/3' }).jenjang, 'SD');
  assert.strictEqual(classify('x', { kompetisi: 'OMITS ITS' }).jenjang, 'SMA');
  assert.strictEqual(classify('x', { kompetisi: 'AMC 8' }).jenjang, 'SMP');
  assert.ok(Bank.validate({ meta: { id: 'a', sumber: { label: 'a', atribusi: 'a', lisensi: 'a', jenjang: 'TK' } }, statement: 'x', hints: [] }).length);
});

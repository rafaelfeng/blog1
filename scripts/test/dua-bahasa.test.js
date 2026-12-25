// Problems in two languages, tables and special commands of older papers, and the shared page frame.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const vm = require('vm');
const Tex = require('../lib/tex');
const Intake = require('../lib/intake');
const Bank = require('../lib/bank');
const Kerangka = require('../lib/kerangka');

const isi = (t) => { const salah = []; const html = Tex.renderBlocks(t, { warn: (m) => salah.push(m) }); return { html, salah }; };

test('both languages survive reading and writing a problem file', () => {
  const p = Bank.parseFile('% ---\n% id: x-1\n% status: tinjau\n% ---\n\\begin{problem}\nBerapa $1+1$?\n\\end{problem}\n\n\\begin{problem-en}\nWhat is $1+1$?\n\\end{problem-en}\n');
  assert.match(p.statement, /Berapa/);
  assert.match(p.english, /What is/);
  const q = Bank.parseFile(Bank.serializeFile(p));
  assert.equal(q.statement.trim(), p.statement.trim());
  assert.equal(q.english.trim(), p.english.trim());
});

test('a table keeps joined cells, and a table without lines gets no borders', () => {
  const a = isi('\\begin{tabular}{|c|c|}\\hline \\multicolumn{2}{|c|}{Skor} \\\\ \\hline $1$ & $2$ \\\\ \\hline\\end{tabular}');
  assert.match(a.html, /colspan="2"/);
  assert.doesNotMatch(a.html, /tex-plain/);
  assert.match(isi('\\begin{tabular}{cc} a & b \\\\ c & d \\end{tabular}').html, /tex-plain/);
  assert.deepEqual(a.salah, []);
});

test('a table inside a formula and circled numbers are drawn', () => {
  const { html, salah } = isi('$\\begin{tabular}{c c} 1 & 2 \\\\ 3 & 4 \\end{tabular}$ dan \\textcircled{3}');
  assert.deepEqual(salah, []);
  assert.doesNotMatch(html, /tabular|textcircled|katex-error/);
});

test('the shared frame writes the header and the footer with the address of the page', () => {
  const site = { title: 'Situs', hasBank: true, koleksi: [] };
  const ditulis = [];
  const akar = new Proxy({}, { get: (_, k) => (k === 'getAttribute' ? () => '' : () => {}) });
  const document = { documentElement: akar, body: { getAttribute: () => '../../' }, write: (t) => ditulis.push(t), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const ruang = { document, localStorage: { getItem: () => null }, addEventListener() {} };
  ruang.window = ruang;
  vm.runInNewContext(Kerangka.skripSoal(site), ruang);
  ruang.PBKerangka(0); ruang.PBKerangka(1);
  assert.match(ditulis[0], /class="topbar"[\s\S]*href="\.\.\/\.\.\/index\.html"/);
  assert.match(ditulis[1], /class="footer"/);
  assert.doesNotMatch(ditulis.join(''), /\{\{ROOT\}\}/);
});

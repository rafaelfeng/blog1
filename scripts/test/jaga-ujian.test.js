'use strict';
// src/assets/js/jaga-ujian.js: rules in words and the order of problems and choices.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const jendela = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'assets', 'js', 'jaga-ujian.js'), 'utf8'), { window: jendela });
const J = jendela.PBJaga;
const urut = (x) => JSON.parse(JSON.stringify(x));

test('nothing is on by default, and every rule that is on is told', () => {
  assert.equal(J.aktif({}), false);
  assert.equal(J.aturan({}).length, 0);
  const teks = urut(J.aturan({ pindah: true, batas: 3, salin: true, penuh: true, acakSoal: true, acakOpsi: true, perangkat: true, tanda: true }));
  assert.equal(teks.length, 7);
  assert.match(teks.join(' '), /catatan ke-3/);
});

test('one person keeps an order, parts stay together, nothing gets lost', () => {
  const L = Array.from({ length: 12 }, (_, i) => ({ no: i + 1, jenis: i < 8 ? 'isian' : 'uraian' }));
  const a = urut(J.acakSoal(L, 'k|ani', (q) => q.jenis)), b = urut(J.acakSoal(L, 'k|budi', (q) => q.jenis));
  assert.deepEqual(a, urut(J.acakSoal(L, 'k|ani', (q) => q.jenis)));
  assert.notDeepEqual(a, b);
  assert.deepEqual(a.map((q) => q.no).sort((x, y) => x - y), L.map((q) => q.no));
  assert.ok(a.slice(0, 8).every((q) => q.jenis === 'isian'));
});

test('letters go to the original ones and back', () => {
  const u = J.acakOpsi(['1', '2', '3', '4', '5'], 'x');
  for (const v of ['A', 'C', 'BD', 'ABE', '']) assert.equal(J.keTampil(J.keAsli(v, u), u), v);
  assert.equal(J.keAsli('B', null), 'B');
});

test('choices that speak about each other stay', () => {
  for (const t of ['Semua benar', 'A dan C', 'tidak ada', 'none of the above', '(i) dan (ii)']) assert.equal(J.acakOpsi(['1', '2', t], 'x'), null, t);
  assert.ok(J.acakOpsi(['$x$', '$2x$', '$\\frac{A}{2}$'], 'x'));
});

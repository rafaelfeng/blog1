// Langkah demi Langkah: settings, steps and the lock on the premium weeks (docs/langkah.md).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const L = require('../lib/langkah');

const bank = (f) => yaml.load(fs.readFileSync(path.join(__dirname, '../../content/bank', f), 'utf8'));

test('site.yml: defaults, and wrong values stop the build', () => {
  assert.deepEqual(L.config({}), { nama: 'Langkah demi Langkah', gratis: 1, untuk: ['kelas', 'buku'] });
  assert.deepEqual(L.config({ langkah: { untuk: 'kelas', gratis: 2 } }).untuk, ['kelas']);
  assert.throws(() => L.config({ langkah: { untuk: ['semua'] } }), /kelas or buku/);
  assert.throws(() => L.config({ langkah: { gratis: -1 } }), /whole number/);
});

test('langkah.yml: every entry is complete and belongs to a problem of a plan', () => {
  const salah = [];
  const isi = bank('langkah.yml');
  const tulis = L.baca(isi, (w) => salah.push(w));
  assert.deepEqual(salah, []);
  const dipakai = JSON.stringify(bank('rencana.yml'));
  for (const id of tulis.keys()) assert.ok(dipakai.includes(`"${id}"`), `${id} is in no plan`);
});

test('a step without a reason is left out with a warning', () => {
  const salah = [];
  assert.equal(L.baca({ a: { langkah: [['only what']] }, b: { langkah: [] } }, (w) => salah.push(w)).size, 0);
  assert.equal(salah.length, 2);
});

test('free weeks are plain, premium weeks show nothing of their content', async () => {
  const soal = (id) => ({ pageId: id, meta: { id }, klas: {}, statementHtml: `<p>SOAL-${id}</p>`, answerHash: '' });
  const rencana = [{ id: 'sd', minggu: [{ judul: 'A', fokus: 'FOKUS-1', soal: [soal('x')] }, { judul: 'B', fokus: 'FOKUS-2', soal: [soal('y')] }] }];
  const tulis = L.baca({ x: { jawab: 3, langkah: [['LANGKAH-X', 'r']] }, y: { jawab: 4, langkah: [['LANGKAH-Y', 'r']] } });
  const files = await L.susun({ rencana, tulis, render: (t) => t, key: await L.kunci('induk'), gratis: 1 });
  assert.equal(files.length, 2);
  assert.match(files[0].data, /LANGKAH-X/);
  assert.doesNotMatch(files[1].data, /LANGKAH-Y|FOKUS-2|SOAL-y/);
  assert.deepEqual(rencana[0].minggu.map((m) => m.buka), [true, false]);
});

test('page and database derive the key from the same words', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../../supabase/langkah.sql'), 'utf8');
  assert.match(sql, /':langkah'/);
});

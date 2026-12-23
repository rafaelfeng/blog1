// The drop-down buttons under a problem and the printable sheet.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { laci } = require('../lib/laci');
const Cetak = require('../lib/cetak-templates');
const { bankProblemPage } = require('../lib/bank-templates');

const site = { title: 'Uji', server: { url: 'https://x.supabase.co', kunci: 'k' } };
const soal = (enc) => bankProblemPage({
  site, tax: {}, chapters: [], book: null,
  p: { pageId: 'bank-a-1', meta: { id: 'a-1', sumber: { label: 'A 1', atribusi: 'A', lisensi: '' } }, klas: { topik: [], tingkat: 3, bintang: 1 }, statementHtml: '<p>soal</p>', hintsHtml: [], solutionEnc: enc },
});

test('buttons start closed and name their panel', () => {
  const h = laci([{ id: 'solusi', label: 'Solusi', isi: 'x' }, false]);
  assert.match(h, /aria-expanded="false" aria-controls="solusi"/);
  assert.match(h, /<section class="laci-isi" id="solusi"[^>]* hidden>x</);
});

test('problem page: solution closed under the problem, then the discussion', () => {
  const h = soal({ iv: 'a', ct: 'b' });
  assert.ok(h.indexOf('data-laci="solusi"') > 0 && h.indexOf('data-laci="solusi"') < h.indexOf('id="diskusi"'));
  assert.ok(h.indexOf('id="diskusi"') < h.indexOf('data-mark-done'));
});

test('problem page without a solution: a line of text, no empty button', () => {
  const h = soal({});
  assert.doesNotMatch(h, /data-laci="solusi"|data-solution-payload/);
  assert.match(h, /Belum ada solusi untuk soal ini/);
});

test('printed sheet: no licence text, only solutions that exist', () => {
  const item = (no, enc) => ({ no, html: '<p>s</p>', hints: [], id: 'i' + no, enc });
  const h = Cetak.lembar({ rel: '', site, jenis: 'Naskah soal', judul: 'J', items: [item(1, { ct: 'b' }), item(2, {})] });
  assert.strictEqual(h.match(/data-solution-payload/g).length, 1);
  assert.doesNotMatch(h, /lisensi|hak cipta/i);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { terbaca } = require('../lib/kontes');

test('an answer is shown as it is understood', () => {
  assert.deepEqual(terbaca('0.75'), { teks: '3/4', jenis: 'angka' });
  assert.deepEqual(terbaca('(c)'), { teks: 'pilihan C', jenis: 'pilihan' });
  assert.equal(terbaca('2√3').jenis, 'kira');
  assert.match(terbaca('2√3').teks, /^kira-kira 3,464/);
  assert.equal(terbaca('tiga').jenis, 'teks');
  assert.deepEqual(terbaca('  '), { teks: '', jenis: '' });
});

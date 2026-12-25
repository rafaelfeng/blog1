'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { namaMerek } = require('../lib/kerangka');

const baca = (f) => fs.readFileSync(path.join(__dirname, '../../src/assets', f), 'utf8');

test('the name stays one word around the x in TeX letters; a name without x is left alone', () => {
  assert.equal(namaMerek({ title: 'NexStep' }).replace(/<[^>]+>/g, ''), 'NexStep');
  assert.match(namaMerek({ title: 'NexStep' }), /Ne<i class="merek-x">x<\/i>Step/);
  assert.equal(namaMerek({ title: 'A & B' }), '<span>A &amp; B</span>');
});

test('certificates draw the curves of logo.svg', () => {
  const kurva = [...baca('img/logo.svg').matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(kurva.length, 2);
  for (const d of kurva) assert.ok(baca('js/sertifikat.js').includes(`'${d}'`), d);
  const [, x, y, r] = baca('img/logo.svg').match(/<circle [^>]*cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/);
  assert.ok(baca('js/sertifikat.js').includes(`TITIK = { x: ${x}, y: ${y}, r: ${r} }`));
});

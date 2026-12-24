'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { kecil, jalur } = require('../lib/svg-kecil');

const bungkus = (isi) => `<?xml version='1.0' encoding='UTF-8'?>\n<!-- dvisvgm -->\n<svg version='1.1' xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' width='20.123456pt' height='10pt' viewBox='-72 -72 20.123456 10'>\n<g id='page1'>\n${isi}\n</g>\n</svg>\n`;

test('path data: relative, two decimals, same letter gives the same text anywhere', () => {
  assert.strictEqual(jalur('M1 2H3.5V4L1 2Z').d, 'M1 2h2.5v2l-2.5-2z');
  assert.strictEqual(jalur('M0 0L.5 .25L1.004 1').d, 'M0 0l.5.25.5.75');
  const huruf = (x, y) => jalur(`M${x} ${y}C${x + 1.111} ${y} ${x + 2.222} ${y + 1.333} ${x + 3.337} ${y + 2}Z`).d.replace(/^M[^c]*/, '');
  assert.strictEqual(huruf(0, 0), huruf(17.123, -5.678));
  assert.strictEqual(jalur('M0 0A1 1 0 0 1 2 2'), null); // unknown commands stay as they are
  assert.strictEqual(jalur('M1 1Z M3 3H4Z').d, 'M1 1zm2 2h1z');
});

test('prolog, comment, page group and unused ids go; neighbouring lines become one path', () => {
  const s = kecil(bungkus("<path d='M0 0H1' fill='none' stroke='#000'/><path d='M5 5H6' fill='none' stroke='#000'/>"));
  assert.strictEqual(s, "<svg xmlns='http://www.w3.org/2000/svg' width='20.12pt' height='10pt' viewBox='-72 -72 20.12 10'><path d='M0 0h1M5 5h1' fill='none' stroke='#000'/></svg>");
});

test('what could look different stays apart', () => {
  const n = (isi) => (kecil(bungkus(isi)).match(/<path/g) || []).length;
  assert.strictEqual(n("<path d='M0 0H4V4H0Z'/><path d='M1 1H3V3H1Z'/>"), 2); // shapes on top of each other
  assert.strictEqual(n("<path d='M0 0H1V1H0Z'/><path d='M3 0H4V1H3Z'/>"), 1); // two letters
  assert.strictEqual(n("<path d='M0 0H1V1H0Z' stroke='#000'/><path d='M3 0H4V1H3Z' stroke='#000'/>"), 2);
  assert.strictEqual(n("<path d='M0 0H1' fill='none' stroke='#000' stroke-opacity='.5'/><path d='M0 0H2' fill='none' stroke='#000' stroke-opacity='.5'/>"), 2);
  assert.strictEqual(n("<path d='M0 0H1' fill='none' stroke='#000'/><path d='M0 0H2' fill='none' stroke='red'/>"), 2);
});

test('used definitions keep their ids, and a small file stays the same', () => {
  const s = kecil(bungkus("<defs><clipPath id='c1'><path d='M0 0H4V4H0Z'/></clipPath></defs><g clip-path='url(#c1)'><path d='M1 1H9' stroke='#000'/></g>"));
  assert.match(s, /<clipPath id='c1'>/);
  assert.match(s, /clip-path='url\(#c1\)'/);
  assert.strictEqual(kecil(s), s);
});

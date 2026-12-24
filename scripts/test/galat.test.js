// The error screens (src/assets/js/galat.js) and the two pages made from them.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Galat = require('../lib/galat-templates');

const site = { title: 'Situs <Uji>', url: 'https://x.co/blog1/' };
const kepala = (h) => h.slice(0, h.indexOf('</head>'));

test('404.html and galat.html stand on their own: at any depth and without a connection', () => {
  for (const [n, html] of [['404', Galat.halaman404({ site })], ['galat', Galat.halamanGalat({ site })]]) {
    assert.match(html, /^<!DOCTYPE html>/i, n);
    assert.match(kepala(html), /noindex/, n);
    assert.match(html, /Situs &lt;Uji&gt;/, n);
    assert.doesNotMatch(html, /<Uji>/, n);
    assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/, `${n}: needs no other file`);
    for (const [, kode] of html.matchAll(/<script>([^]*?)<\/script>/g)) new Function(kode);
    assert.ok(html.length < 30000, n);
  }
});

test('text given to the error screen is cleaned', () => {
  const { html } = require('../../src/assets/js/galat.js');
  for (const jenis of ['hilang', 'putus', 'rusak', 'waktu', 'kunci']) {
    const h = html({ jenis, judul: '<img src=x>', isi: '<b>a</b>', aksi: [{ teks: '<i>', ke: '"><script>' }] });
    assert.doesNotMatch(h, /<img|<b>|<i>|<script/, jenis);
    assert.match(h, /<svg/, jenis);
  }
});

test('the service worker keeps one page only: the error page for when there is no connection', () => {
  const sw = fs.readFileSync(path.join(__dirname, '../../src/sw.js'), 'utf8');
  assert.match(sw, /galat\.html/);
  assert.match(sw, /\{\{GALAT\}\}/);
});

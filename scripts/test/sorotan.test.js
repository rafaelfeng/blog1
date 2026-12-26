// The sheet on the front page that turns through classes and contests (docs/merek.md).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../../src/assets/js/sorotan.js');
const X = require('../../src/assets/js/kelas-kartu.js');
const { landingPage } = require('../lib/platform-templates');

const JAM = 3600000, HARI = 24 * JAM, now = Date.parse('2026-12-26T05:00:00Z');
const kontes = (slug, a, b, x) => ({ slug, jenjang: '', mulai: now + a, selesai: now + b, ...x });
const slug = (L) => L.map((k) => k.slug).join();

test('contests: running first, then the next; never a finished one, practice or one far away', () => {
  const D = [kontes('jauh', 61 * HARI, 62 * HARI), kontes('nanti', 5 * HARI, 6 * HARI), kontes('lalu', -HARI, 0), kontes('jalan', -JAM, JAM), kontes('latihan', -HARI, HARI, { jenis: 'latihan' }), kontes('besok', HARI, 2 * HARI)];
  assert.equal(slug(S.pilihKontes(D, now)), 'jalan,besok,nanti');
  assert.equal(slug(S.pilihKontes([kontes('sd', HARI, 2 * HARI, { jenjang: 'SD' }), kontes('sma', 5 * HARI, 6 * HARI, { jenjang: 'SMA' })], now, 'SMA')), 'sma,sd');
});

test('classes: only those that take pupils, are promoted and are not the reader\'s own', () => {
  const k = (s, x) => ({ slug: s, status: 'buka', kuota: 10, terisi: 0, jenjang: '', ...x });
  assert.equal(slug(S.pilihKelas([k('penuh', { terisi: 10 }), k('mati', { promo: false }), k('ku', { saya: 'aktif' }), k('sd', { jenjang: 'SD' }), k('a'), k('b')], X, 'SMP')), 'a,b');
});

test('classes and contests take turns', () => {
  assert.deepEqual(S.selang(['k1', 'k2'], ['t1', 't2', 't3']), ['k1', 't1', 'k2', 't2', 't3']);
  assert.equal(S.kapan(kontes('x', 9 * HARI, 10 * HARI), now), 'Mulai 9 hari lagi');
  assert.equal(S.kapan(kontes('x', -JAM, 2 * JAM), now), 'Sedang berlangsung, ditutup 2 jam lagi');
});

test('the page holds a general card for each part that exists, and visitors get the classes too', () => {
  const site = { title: 'S', kontes: true, kursus: { kelas: [] }, server: { url: 'https://x.co', kunci: 'k' } };
  const h = (x) => landingPage({ site: { ...site, ...x }, books: [], data: null });
  assert.equal((h().match(/data-jenis="(kelas|kontes)"/g) || []).length, 2);
  assert.doesNotMatch(h({ kontes: false }), /data-jenis="kontes"/);
  assert.doesNotMatch(h({ kontes: false, kursus: null }), /data-sorotan/);
  assert.match(String(S.pasang), /umum\.kelas \? tanya\('kursus_daftar', \{\}, \{ tamu: true \}\)/);
  assert.match(String(S.pasang), /prefers-reduced-motion/);
});

test('packages of one camp share a card, and prices for friends are shown per person', () => {
  const k = (s, x) => ({ slug: s, nama: s, status: 'buka', kuota: 0, terisi: 0, jenjang: '', harga: 0, ...x });
  const a = k('a', { nama: 'Camp OSN-K 19,5 jam', seri: 'Camp OSN-K', harga: 400000, grup: [{ orang: 2, total: 750000 }, { orang: 3, total: 900000 }] }), b = k('b', { nama: 'Camp OSN-K 9 jam', seri: 'Camp OSN-K', harga: 225000, grup: [] }), c = k('c');
  assert.equal(slug(S.pilihKelas([a, b, c], X, '')), 'a,c');
  assert.equal(slug(X.paket([c, b, a], a)), 'a,b');
  assert.equal(X.namaPaket(b), '9 jam');
  assert.equal(X.hemat(a), 'Bertiga Rp300.000 per orang');
  assert.equal(X.hemat(b), '');
  assert.deepEqual(X.grup(a).map((g) => X.berapa(g.orang) + g.total), ['Sendiri400000', 'Berdua750000', 'Bertiga900000']);
  assert.equal(X.jadwal(a), 'Jadwal menyusul');
});

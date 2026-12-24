// The pop-up that promotes a class, and the cards of the classes (docs/kursus.md, "Promoting a class").
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const X = require('../../src/assets/js/kelas-kartu.js');
const { layout } = require('../lib/templates');
const K = require('../lib/kursus-templates');
const R = require('../lib/kursus-ruang-templates');

const baca = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const site = { title: 'Situs Uji', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] } };
const kini = Date.parse('2026-12-24T05:00:00Z');
const kelas = (slug, x) => ({ slug, nama: slug, status: 'buka', kuota: 10, terisi: 0, jenjang: '', ...x });
const pilih = (D, o) => (X.pilihPromo(D, { kini, tutup: {}, ...o }) || {}).slug;

test('the pop-up only promotes a class that takes pupils and that the manager has not switched off', () => {
  assert.equal(pilih([]), undefined);
  assert.equal(pilih([kelas('a', { status: 'jalan' }), kelas('b', { terisi: 10 }), kelas('c', { promo: false }), kelas('d', { saya: 'aktif' })]), undefined);
  assert.equal(pilih([kelas('a', { status: 'jalan' }), kelas('b', { kuota: null })]), 'b');
  assert.equal(pilih([kelas('a', { promo: undefined })]), 'a', 'a database without the new columns still promotes');
});

test('the level of the reader comes first, then the order of the server', () => {
  const D = [kelas('sma', { jenjang: 'SMA' }), kelas('semua'), kelas('sd', { jenjang: 'SD' })];
  assert.equal(pilih(D), 'sma');
  assert.equal(pilih(D, { jenjang: 'SD' }), 'sd');
  assert.equal(pilih(D, { jenjang: 'SMP' }), 'semua');
});

test('a class that was closed stays away until its time is over', () => {
  const D = [kelas('a'), kelas('b')];
  assert.equal(pilih(D, { tutup: { a: kini + 1 } }), 'b');
  assert.equal(pilih(D, { tutup: { a: kini - 1 } }), 'a');
  assert.equal(pilih(D, { tutup: { a: kini + 1, b: kini + 1 } }), undefined);
});

test('the start of a class is counted by the calendar of Jakarta', () => {
  const m = (mulai, t) => X.mulai({ mulai }, Date.parse(t || '2026-12-24T05:00:00Z'));
  assert.equal(m('2026-12-24'), 'Mulai hari ini');
  assert.equal(m('2026-12-25'), 'Mulai besok');
  assert.equal(m('2026-12-25', '2026-12-24T18:00:00Z'), 'Mulai hari ini');
  assert.equal(m('2027-01-02'), 'Mulai 9 hari lagi');
  assert.equal(m('2026-12-01'), 'Sudah berjalan');
  assert.equal(m(null), '');
});

test('every class has a drawing: the chosen one, one that fits the name, or always the same one', () => {
  assert.equal(X.GAMBAR.length, 6);
  for (let i = 1; i <= 6; i++) {
    assert.equal(X.motif({ slug: 'a', nama: 'Aljabar', sampul: i }), i);
    assert.doesNotMatch(X.svg({ slug: 'a', sampul: i }), /NaN|undefined/);
  }
  assert.equal(X.motif({ slug: 'a', nama: 'Teori Bilangan SMA', sampul: 0 }), 5);
  assert.equal(X.svg({ slug: 'coba-1', nama: 'Coba 1' }), X.svg({ slug: 'coba-1', nama: 'Coba 1' }));
});

test('the pop-up is on pages for reading around, never on a problem, a paper, a contest, a login or a room', () => {
  const ada = (bodyClass, x) => /js\/promo\.js/.test(layout({ site, rel: '', title: 'x', body: '', bodyClass, ...x }));
  for (const k of ['front', 'landing', 'koleksi-page', 'bank-page', 'belajar-page', 'kontes-daftar']) assert.ok(ada(k), k);
  for (const k of ['', 'soal-page', 'tool-page', 'kontes-page', 'koleksi-page paket-do']) assert.ok(!ada(k), k || 'no class');
  for (const h of [K.kursusPage({ site }), K.kelasPage({ site })]) assert.doesNotMatch(h, /js\/promo\.js/);
  const tanpa = layout({ site: { ...site, server: null }, rel: '', title: 'x', body: '', bodyClass: 'front' });
  assert.doesNotMatch(tanpa, /js\/promo\.js/, 'no server, no classes to promote');
});

test('the shared module is loaded before the scripts that use it', () => {
  const i = R.ALAT.findIndex((f) => /kelas-kartu/.test(f));
  assert.ok(i >= 0);
  for (const f of ['ruang-rangka', 'kursus-alat']) assert.ok(R.ALAT.findIndex((x) => x.includes(f)) > i, f);
  const h = layout({ site, rel: '', title: 'x', body: '', bodyClass: 'front' });
  assert.ok(h.indexOf('kelas-kartu.js') > 0 && h.indexOf('kelas-kartu.js') < h.indexOf('promo.js'));
});

test('the pop-up does not take over the page', () => {
  const js = baca('src/assets/js/promo.js');
  assert.doesNotMatch(js, /showModal|innerHTML/);
  assert.match(js, /Escape/);
  assert.match(js, /Jangan tampilkan lagi/);
});

test('page and database agree about the promotion fields', () => {
  const sql = baca('supabase/kursus.sql'), js = baca('src/assets/js/kelola-kursus.js');
  for (const f of ['sampul', 'unggulan', 'promo', 'promo_teks', 'promo_sampai']) {
    assert.match(sql, new RegExp(`add column if not exists ${f} |^\\s+${f} `, 'm'), f);
    assert.match(js, new RegExp(`\\b${f}\\b`), f);
  }
});

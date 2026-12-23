'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { bankSoal, forumPage } = require('../lib/forum-templates');
const Server = require('../lib/server');

const sql = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'supabase', f), 'utf8');
const tax = { bidang: [{ id: 'al', nama: 'Aljabar', topik: [{ id: 'al.eksponen', nama: 'Eksponen, akar, logaritma' }, { id: 'al.x', nama: 'Aljabar' }] }] };

test('titles and tags of the bank for the database', () => {
  const s = bankSoal([{ id: 'osk-1', l: 'OSK 2020/1', b: 'al', t: ['al.eksponen', 'al.x'], k: 'OSK', jj: 'SMA' }, { id: 'x', l: 'X', b: '', t: [], k: 'lain', jj: '' }], tax, [{ kode: 'OSK' }]);
  // small letters, no tag twice, and no comma inside a tag: it separates tags in the form
  assert.deepStrictEqual(s, { 'osk-1': ['OSK 2020/1', ['sma', 'aljabar', 'osk', 'eksponen']], x: ['X', []] });
  const data = (bank) => Server.dataSinkron({ site: { server: { kelasBaru: null }, bankSoal: bank }, kontes: [] }).pengaturan;
  assert.deepStrictEqual(data(s).bank_soal, s);
  assert.ok(!('bank_soal' in data(undefined)));
});

test('forum page: a visitor sees how to join, and the menu leads there', () => {
  const html = forumPage({ site: { title: 'Uji', server: { url: 'https://x.test', kunci: 'k' }, hasBank: true, forum: true } });
  assert.match(html, /data-forum hidden/);
  assert.match(html, /href="\.\.\/daftar\.html" data-login-return/);
  assert.match(html, /href="\.\.\/forum\/index\.html" aria-current="page"/);
  assert.doesNotMatch(forumPage({ site: { title: 'Uji' } }), /forum\/index\.html/);
});

test('new columns do not have the name of a parameter of the older functions', () => {
  // PostgreSQL would then refuse "where k.no = nomor" as ambiguous
  const kolom = [...sql('forum.sql').matchAll(/alter table situs\.komentar add column if not exists (\w+)/g)].map((m) => m[1]);
  const nama = new Set([...sql('diskusi.sql').matchAll(/create or replace function public\.\w+\(([^)]*)\)/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(' ')[0])));
  assert.ok(kolom.length >= 4 && nama.has('nomor'));
  assert.deepStrictEqual(kolom.filter((k) => nama.has(k)), []);
});

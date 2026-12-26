// Payments (docs/pembayaran.md): one window for all proofs, and the pages that lead to it
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const T = require('../lib/bayar-templates');
const Ruang = require('../lib/kursus-ruang-templates');

const baca = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
const site = { title: 'Uji', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, jual: { whatsapp: '0812', rekening: { bank: 'BCA', nomor: '1', nama: 'A</script>' } } };
const sql = baca('supabase/bayar.sql'), js = baca('src/assets/js/bayar.js'), kelola = baca('src/assets/js/kelola-bayar.js');

test('the page for members is closed for visitors and holds the account to pay to', () => {
  const html = T.bayarPage({ site });
  assert.match(html, /<body data-khusus="anggota"/);
  assert.match(html, /data-bayar>\{"wa":"0812","rekening":\{"bank":"BCA"/);
  assert.doesNotMatch(html, /A<\/script>/);
  assert.ok(html.indexOf('js/kontes-alat.js') < html.indexOf('js/bayar.js'));
});

test('pages with a button for a proof load the window', () => {
  for (const f of ['kursus/saya.html', 'kursus/keluarga.html']) assert.ok(Ruang.HALAMAN[f].skrip.includes('bayar.js'), f);
  const K = require('../lib/kursus-templates');
  for (const h of [K.kursusPage({ site }), K.kelasPage({ site })]) { assert.ok(h.indexOf('js/bayar.js') > 0 && h.indexOf('js/bayar.js') < h.indexOf('js/kursus.js')); assert.match(h, /css\/bayar\.css/); }
  const pakai = fs.readdirSync(path.join(__dirname, '../../src/assets/js')).filter((f) => /PBBayar/.test(baca(`src/assets/js/${f}`)));
  assert.deepEqual(pakai.sort(), ['bayar.js', 'kelola-bayar.js', 'kursus-papan.js', 'kursus-saya.js', 'kursus.js']);
});

test('links to one payment name a kind that both pages know', () => {
  const semua = ['anggota', 'halaman-akun', 'sewa', 'kelola-kursus', 'kelola-kursus-uang'].map((f) => baca(`src/assets/js/${f}.js`)).join('\n');
  const L = [...semua.matchAll(/bayar\.html\?(untuk|catat)=(\w+)-/g)];
  assert.ok(L.length >= 7);
  for (const [, cara, jenis] of L) assert.match(cara === 'untuk' ? js : kelola, new RegExp(`\\^\\([a-z|]*\\b${jenis}\\b[a-z|]*\\)-`), `${cara} ${jenis}`);
});

test('the functions that the pages call exist, and photos never come as HTML', () => {
  const punya = new Set([...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1]));
  for (const [, n] of (js + kelola).matchAll(/[^.]rpc\('(\w+)'/g)) assert.ok(punya.has(n), n);
  const lain = baca('src/assets/js/peran.js') + baca('src/assets/js/konsol-pantau.js'); // the counters of the menu and the console
  for (const n of punya) assert.ok((js + kelola + lain).includes(`'${n}'`), `no page uses ${n}`);
  assert.doesNotMatch(js + kelola, /innerHTML|insertAdjacentHTML/);
  assert.match(sql, /enable row level security/);
  for (const m of sql.matchAll(/create or replace function (?:public|situs)\.(\w+)\([^]*?as \$\$/g)) assert.match(m[0], /set search_path = ''/, m[1]);
});

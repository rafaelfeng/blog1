// The front page, and the header and footer that every page shares.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/templates');
const { landingPage } = require('../lib/platform-templates');

const kontes = [{ kode: 'OSN', slug: 'osn', nama: 'Olimpiade Sains Nasional', soal: 2, punya: ['SMA'], sets: [{}], tahun: [2020, 2021] }];
const tax = { bidang: [{ id: 'al', nama: 'Aljabar', topik: [{ id: 'al.fungsi', nama: 'Fungsi' }] }] };
const items = [{ jj: 'SMA', b: 'al', t: ['al.fungsi'] }, { jj: 'SMA', b: 'al', t: [] }];
const full = { title: 'S', hasBank: true, kontes: true, bukuSlug: 'buku-a', koleksi: [{ id: 'indonesia', nama: 'Kontes Indonesia' }] };

test('front page: real counts, empty school level without a link, no part that does not exist', () => {
  const html = landingPage({ site: { ...full, kontes: false }, books: [], data: { items, kontes, tax } });
  assert.match(html, /2 soal dari 1 kompetisi/);
  assert.match(html, /koleksi\/index\.html\?jenjang=SMA"><strong>SMA/);
  assert.match(html, /class="is-empty"><div><strong>SD/);
  assert.match(html, /koleksi\/osn\/index\.html/);
  assert.doesNotMatch(html, /Kontes online|Soal harian|ld-buku/);
});

test('front page works without a database and without a book', () => {
  assert.match(landingPage({ site: { title: 'S' }, books: [], data: null }), /<h1>/);
});

test('header: same links at every depth, current section marked, account hooks kept', () => {
  const page = (o) => T.layout({ site: full, title: 'x', body: '', ...o });
  const a = page({ rel: '../../', nav: 'koleksi' });
  assert.match(a, /href="\.\.\/\.\.\/kontes\/index\.html"/);
  assert.match(a, /<summary class="nav-top" aria-current="true">Koleksi soal/);
  for (const hook of ['data-login-link', 'data-akun-label', 'data-logout', 'data-nav-toggle']) assert.ok(a.includes(hook), hook);
  // pages of the online contests do not pass nav
  assert.match(page({ rel: '../', bodyClass: 'tool-page kontes-page clean' }), /kontes\/index\.html" aria-current="page"/);
  assert.doesNotMatch(page({ rel: '../', print: true }), /class="topbar"|class="footer"/);
});

// --------------------------------------------------------------- who sees which header and footer
const fs = require('fs');
const path = require('path');
function level(akun, peran) {
  const simpan = { 'pb.akun': akun, 'pb.peran': peran };
  const html = {}, el = {};
  const document = {
    documentElement: { setAttribute: (n, v) => { html[n] = v; } },
    querySelectorAll: (s) => [el[s] || (el[s] = { getAttribute: (n) => (n === 'data-hitung' ? 'korektor' : 'penyelenggara.html') })],
  };
  const window = {};
  new Function('window', 'document', 'localStorage', fs.readFileSync(path.join(__dirname, '../../src/assets/js/peran-awal.js'), 'utf8'))(window, document, { getItem: (k) => (simpan[k] ? JSON.stringify(simpan[k]) : null) });
  window.PBPeran(1);
  return { level: html['data-level'], el };
}
test('level of the reader: every kind of account', () => {
  const a = { v: 2, id: 'X', nama: 'Siti Aminah Putri' };
  assert.equal(level(null).level, 'tamu');
  assert.equal(level({ v: 1, id: 'X' }).level, 'tamu');
  assert.equal(level({ ...a, buku: {} }).level, 'masuk');
  assert.equal(level({ ...a, buku: { b: { kelas: 2 } } }).level, 'masuk buku');
  assert.equal(level({ v: 2, u: 'guru1', kelas: 1 }).level, 'masuk buku'); // an account by user name
  assert.equal(level({ ...a, buku: {} }, { u: 'X', murid: true }).level, 'masuk murid'); // a pupil gets no bar with tools
  const g = level({ ...a, buku: {} }, { u: 'X', murid: true, pengajar: true });
  assert.equal(g.level, 'masuk murid pengajar alat');
  assert.equal(g.el['[data-akun-level]'].textContent, 'Anggota'); // alat-kerja.js puts the name of the job there
  const k = level({ ...a, buku: { b: { kelas: 2 } } }, { u: 'X', korektor: 1, tunggu: { korektor: 120 } });
  assert.equal(k.level, 'masuk buku korektor alat');
  assert.equal(k.el['[data-hitung]'].textContent, '99+');
  assert.equal(k.el['[data-akun-inisial]'].textContent, 'SA');
  const o = level(a, { u: 'X', ruang: [{ slug: 'klub' }] });
  assert.equal(o.level, 'masuk penyelenggara alat');
  assert.equal(o.el['[data-peran-ruang]'].href, 'penyelenggara.html?o=klub');
  assert.equal(level({ ...a, pengelola: true }).level, 'masuk pengelola alat');
  // the saved work of somebody who used this browser before
  assert.equal(level(a, { u: 'Y', korektor: 1, ruang: [{ slug: 'klub' }] }).level, 'masuk');
});

test('header and footer hold no link to work; the level is known before the first drawing', () => {
  const html = T.layout({ site: { ...full, server: { url: 'https://x.co', kunci: 'k' }, rencana: {}, langkah: { nama: 'Langkah demi Langkah', gratis: 1, untuk: ['kelas', 'buku'] }, sewa: {} }, rel: '', title: 'x', body: '' }).replace(/\{\{ROOT\}\}/g, '');
  assert.doesNotMatch(html, /href="(kelola|koreksi|editor|penyelenggara|kursus\/mengajar)/);
  assert.ok(html.indexOf('PBPeran()') < html.indexOf('<link rel="stylesheet"'), 'the level is known before the first drawing');
});

// --------------------------------------------------------------- courses
test('courses: says openly that they are coming, shows a real course once site.yml has one, rejects a broken entry', () => {
  const K = require('../lib/kursus-templates');
  const buat = (kursus) => { const site = { title: 'S', kursus, jual: { whatsapp: '081200000000' } }; site.kursus = K.config(site); return site; };
  const kosong = K.kursusPage({ site: buat({ kelas: [] }) });
  assert.match(kosong, /Segera hadir/);
  assert.match(kosong, /wa\.me\/6281200000000/);
  assert.doesNotMatch(kosong, /Lihat kelas|Rp\d/);
  const isi = K.kursusPage({ site: buat({ kelas: [{ judul: 'Kelas <A>', jenjang: 'SMA', harga: 300000, tautan: 'https://contoh.id/a' }] }) });
  assert.match(isi, /Kelas &lt;A&gt;/);
  assert.match(isi, /Rp300\.000/);
  assert.match(isi, /href="https:\/\/contoh\.id\/a"/);
  assert.doesNotMatch(isi, /Segera hadir/);
  assert.equal(K.config({ kursus: { aktif: false } }), null);
  assert.equal(K.config({}), null);
  assert.throws(() => K.config({ kursus: { kelas: [{ jenjang: 'SMA' }] } }), /judul/);
  assert.throws(() => K.config({ kursus: { kelas: [{ judul: 'x', tautan: 'javascript:alert(1)' }] } }), /tautan/);
  // the menu shows the courses only when the page exists
  assert.match(landingPage({ site: { ...full, kursus: { kelas: [] } }, books: [], data: { items, kontes, tax } }), /ld-kelas/);
  assert.doesNotMatch(landingPage({ site: full, books: [], data: { items, kontes, tax } }), /ld-kelas|kursus\/index/);
});

// The classes, their schedule and their price are open to everybody (docs/kursus.md).
test('visitors: the front page and kelas-olimpiade.html lead to the open classes', () => {
  const K = require('../lib/kursus-templates');
  const site = { ...full, server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, rencana: [], langkah: { nama: 'Langkah demi Langkah', gratis: 1, untuk: ['kelas', 'buku'] }, jual: {} };
  const depan = landingPage({ site, books: [], data: { items, kontes, tax } }), umum = K.kelasUmumPage({ site, jumlah: { soal: 2, naskah: 1 } });
  assert.ok(depan.indexOf('ld-search') < depan.indexOf('data-sorotan') && depan.indexOf('data-sorotan') < depan.indexOf('id="ld-kelas"'), 'the archive with its search, the turning sheet, the classes');
  assert.ok(depan.indexOf('id="ld-kelas"') < depan.indexOf('id="ld-lomba"') && depan.indexOf('id="ld-lomba"') < depan.indexOf('id="bank-soal"'), 'the classes stand above the contests, both above the lists of the archive');
  for (const h of [depan, umum]) {
    // visitors reach the list of classes without an account, and nothing else of kursus/
    assert.match(h, /class="nav-top nav-utama u-tamu" href="kursus\/index\.html"/);
    for (const m of h.matchAll(/<a [^>]*href="(?:\{\{ROOT\}\})?kursus\/(?!index\.html)[^>]*>/g)) {
      const awal = h.slice(0, m.index), wadah = awal.slice(Math.max(awal.lastIndexOf('<li'), awal.lastIndexOf('<details'), awal.lastIndexOf('<section'), awal.lastIndexOf('<div class="kaki-ajak')));
      assert.match(m[0] + wadah.slice(0, wadah.indexOf('>')), /u-masuk|u-murid/, m[0]);
    }
  }
  assert.match(umum, /<a class="btn" href="kursus\/index\.html">/);
  assert.doesNotMatch(umum, /kursus\.js|kursus-alat|Rp\d|data-kursus|promo\.js/);
  assert.match(depan, /data-depan-kelas[^>]* hidden>/);
  const js = (f) => fs.readFileSync(path.join(__dirname, `../../src/assets/js/${f}.js`), 'utf8');
  for (const f of ['kelas-depan', 'promo']) assert.match(js(f), /S\.rpc\('kursus_daftar', \{\}, \{ tamu: true \}\)/, f);
  // the login leads back to the page that was open
  assert.match(js('app'), /a\.href = a\.getAttribute\('href'\) \+ Akun\.sini\(\)/);
  // without a server there is no such page
  assert.doesNotMatch(landingPage({ site: { ...site, server: null }, books: [], data: { items, kontes, tax } }), /kelas-olimpiade|data-depan-kelas/);
});

test('header and footer use no hook that a page script looks for on its own page', () => {
  const kerangka = fs.readFileSync(path.join(__dirname, '../lib/kerangka.js'), 'utf8');
  // the header is on every page: data-ruang there made each contest page think it was the contest room
  for (const milik of ['data-ruang', 'data-jawab', 'data-uraian', 'data-kumpul', 'data-titik']) assert.ok(!new RegExp(milik + '\\b(?!-)').test(kerangka), milik);
});

test('contest pages use no hook that a script loaded on every page looks for', () => {
  // data-daftar is the sign-up form: on the contest list it sent every member to the account page
  const tpl = fs.readFileSync(path.join(__dirname, '../lib/kontes-templates.js'), 'utf8');
  const umum = ['anggota', 'app', 'kelas'].map((n) => fs.readFileSync(path.join(__dirname, `../../src/assets/js/${n}.js`), 'utf8')).join('\n');
  const kait = [...new Set([...tpl.matchAll(/ (data-[a-z-]+)/g)].map((m) => m[1]))];
  assert.ok(kait.length > 20);
  assert.deepEqual(kait.filter((k) => umum.includes(`[${k}]`)), []);
});

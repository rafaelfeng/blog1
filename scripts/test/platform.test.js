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
  for (const hook of ['data-login-link', 'data-teacher-badge', 'data-akun-label', 'data-logout', 'data-nav-toggle']) assert.ok(a.includes(hook), hook);
  // pages of the online contests do not pass nav
  assert.match(page({ rel: '../', bodyClass: 'tool-page kontes-page clean' }), /kontes\/index\.html" aria-current="page"/);
  assert.doesNotMatch(page({ rel: '../', print: true }), /class="topbar"|class="footer"/);
});

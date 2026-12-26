// Where an account goes after the login (src/assets/js/tujuan.js) and which ?next= is accepted (akun.js).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Anggota = require('../lib/anggota-templates');
const T = require('../lib/templates');

const baca = (f) => fs.readFileSync(path.join(__dirname, '../../src/assets/js', f), 'utf8');
const RUMAH = { kelola: 'konsol.html', kursus: 1, anggota: 'belajar.html', baru: 'mulai.html' };
function pilih(a, p = {}, saya = null) {
  const window = { PBAkun: {}, PB_RUMAH: RUMAH };
  new Function('window', 'document', baca('tujuan.js'))(window, { body: { getAttribute: () => '' } });
  return window.PBTujuan.pilih({ server: 1, ...a }, p, saya);
}

test('every role has its own first page', () => {
  const ke = (...x) => pilih(...x).ke;
  assert.equal(ke({ pengelola: true }, { pengajar: true }), 'konsol.html');
  assert.equal(ke({}, { pengajar: true, murid: true }), 'kursus/mengajar.html');
  assert.equal(ke({}, { murid: true, korektor: 1 }), 'belajar.html', 'pupils are not sent into the course area');
  assert.equal(ke({}, { wali: true }), 'kursus/keluarga.html');
  assert.equal(ke({}, { pelamar: true }), 'jadi-pengajar.html');
  assert.equal(ke({}, {}, { kelas: [{ ikut: 'menunggu' }] }), 'belajar.html');
  assert.equal(ke({}, {}, { kelas: [], pengajar: { status: 'henti' } }), 'kursus/mengajar.html');
  assert.equal(ke({}, {}, { kelas: [], pengajar: { status: 'ditolak', diputus: Date.now() - 86400000 } }), 'jadi-pengajar.html');
  assert.equal(ke({}, {}, { kelas: [], pengajar: { status: 'ditolak', diputus: Date.now() - 30 * 86400000 } }), 'belajar.html');
  assert.equal(ke({}, { ruang: [{ slug: 'a-b' }] }), 'penyelenggara.html?o=a-b');
  assert.equal(ke({}, { ruang: [{ slug: 'a' }, { slug: 'b' }] }), 'penyelenggara.html');
  assert.equal(ke({}, { korektor: 2 }), 'koreksi.html');
  assert.equal(ke({ server: 0, kelas: 1 }), 'akun.html');
});

test('an account without a class or work: the general page, so a new member sees mulai.html first', () => {
  assert.deepEqual(pilih({ peran: 'Siswa SMP kelas 8, 2026/27' }), { ke: 'belajar.html', pasti: false });
  assert.deepEqual(pilih({ peran: 'Orang tua' }), { ke: 'kursus/keluarga.html', pasti: false });
});

test('?next= never leaves the site and never leads back to the login', () => {
  const kode = /function aman\(next\) \{[^]*?\n  \}/.exec(baca('akun.js'))[0];
  const aman = new Function('location', 'URL', `${kode} return aman;`)({ href: 'https://x.co/blog1/login.html', origin: 'https://x.co' }, URL);
  assert.equal(aman('/blog1/bayar.html?untuk=buku-1001#a'), 'https://x.co/blog1/bayar.html?untuk=buku-1001#a');
  for (const n of [null, '', '//evil.com', '/\\evil.com', '/\t/evil.com', 'https://evil.com', 'javascript:alert(1)', '/blog1/login.html', '/blog1/daftar.html?next=/x', '/blog1/konfirmasi.html']) assert.equal(aman(n), null, String(n));
  assert.ok(aman('/.//evil.com').startsWith('https://x.co/')); // a full address, so "//evil.com" is never read as another site
});

test('the pages for logging in load tujuan.js, and mulai.html is behind the gate without text for tutors', () => {
  const site = { title: 'S', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, jual: {}, kontes: true, hasBank: true, rencana: [], langkah: { nama: 'Langkah demi Langkah', gratis: 1, untuk: ['kelas', 'buku'] } };
  for (const html of [T.loginPage({ site }), Anggota.daftarPage({ site }), Anggota.sandiPage({ site }), Anggota.konfirmasiPage({ site }), Anggota.mulaiPage({ site })]) { assert.match(html, /js\/tujuan\.js/); assert.match(html, /PB_RUMAH = \{"kelola":"konsol\.html"/); }
  const mulai = Anggota.mulaiPage({ site });
  assert.match(mulai, /<body data-khusus="anggota"/);
  assert.doesNotMatch(mulai, /jadi-pengajar|mengajar\.html|konsol-/);
});

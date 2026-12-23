'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const tema = require('../lib/tema');
const anggota = require('../lib/anggota-templates');

// fokus-awal.js in a browser with this storage
function buka(simpan = {}) {
  const isi = Object.fromEntries(Object.entries(simpan).map(([k, v]) => [k, JSON.stringify(v)])), html = {};
  const document = { documentElement: { setAttribute: (n, v) => { html[n] = v; }, removeAttribute: (n) => { delete html[n]; } }, querySelector: () => null, dispatchEvent() {} };
  const window = { addEventListener() {} };
  const localStorage = { getItem: (k) => (k in isi ? isi[k] : null), setItem: (k, v) => { isi[k] = v; }, removeItem: (k) => { delete isi[k]; } };
  new Function('window', 'document', 'localStorage', 'CustomEvent', fs.readFileSync(path.join(__dirname, '../../src/assets/js/fokus-awal.js'), 'utf8'))(window, document, localStorage, class {});
  return { F: window.PBFokus, R: window.PBRupa, html, isi };
}
const akun = (peran, id = 'X') => ({ v: 2, id, peran });

test('grade: level, one step up every July, old and odd values', () => {
  const { F } = buka();
  const p = F.kePeran('Siswa SD kelas 6', new Date(2027, 5, 30));
  assert.equal(p, 'Siswa SD kelas 6, 2026/27');
  assert.ok('Siswa SMA kelas 12, 2026/27'.length <= 30); // situs.rapi in skema.sql cuts at 30
  assert.deepEqual(F.dariPeran(p, new Date(2027, 5, 30)), { siswa: true, kelas: 6, jenjang: 'SD' });
  assert.deepEqual(F.dariPeran(p, new Date(2027, 6, 1)), { siswa: true, kelas: 7, jenjang: 'SMP' });
  assert.equal(F.namaPeran(p, new Date(2030, 6, 1)), 'Siswa SMA kelas 10');
  assert.equal(F.dariPeran(p, new Date(2050, 0, 1)).kelas, 12);
  assert.deepEqual(F.dariPeran('Siswa SMP'), { siswa: true, kelas: 0, jenjang: 'SMP' });
  for (const x of ['Guru / pembina', 'guru', '', undefined]) assert.equal(F.dariPeran(x).jenjang, '');
  assert.equal(F.kePeran('Orang tua'), 'Orang tua');
  assert.equal(F.namaPeran('guru'), 'Guru');
});

test('every grade of the form is understood', () => {
  const { F } = buka();
  const html = anggota.daftarPage({ site: { title: 'x', jual: {} } });
  const nilai = [...html.matchAll(/value="(Siswa [^"]+)"/g)].map((m) => m[1]);
  assert.equal(nilai.length, 12);
  nilai.forEach((v, i) => { const d = F.dariPeran(F.kePeran(v)); assert.equal(d.kelas, i + 1); assert.equal(F.namaPeran(F.kePeran(v)), v); });
});

test('focus: follows the account, a choice by hand wins until the level changes', () => {
  const a = buka({ 'pb.akun': akun('Siswa SMP') });
  assert.equal(a.F.get().j, 'SMP');
  a.F.set('SMA');
  assert.equal(a.F.get().j, 'SMA');
  assert.equal(a.F.get().sendiri, true);
  const pilihan = JSON.parse(a.isi['pb.fokus']);
  assert.equal(buka({ 'pb.akun': akun('Siswa SMA'), 'pb.fokus': { ...pilihan, j: 'SMP' } }).F.get().j, 'SMA'); // moved up
  assert.equal(buka({ 'pb.akun': akun('Siswa SMP', 'Y'), 'pb.fokus': pilihan }).F.get().j, 'SMP'); // another account
  a.F.set('');
  assert.equal(a.F.get().j, '');
  a.F.set(null);
  assert.equal(a.F.get().j, 'SMP');
  const tamu = buka();
  assert.equal(tamu.F.get().j, '');
  tamu.F.set('SD');
  assert.equal(tamu.F.get().j, 'SD');
});

test('look: kept, unknown values ignored', () => {
  const a = buka({ 'pb.rupa': { tema: 'malam', teks: '"><x' } });
  assert.deepEqual(a.html, { 'data-tema': 'malam' });
  a.R.set('teks', 'besar');
  assert.deepEqual(a.html, { 'data-tema': 'malam', 'data-teks': 'besar' });
  a.R.set('tema', '');
  assert.deepEqual(a.html, { 'data-teks': 'besar' });
});

test('colors: the default look keeps its values, dark looks turn letters and paper around', () => {
  const css = tema('/* x */ .a { color: #121A3E; background: #fff; margin: 0; } .b { background: var(--biru); color: #fff; } .c { background: var(--kuning); color: var(--ink); } @media (x) { .d { border: 1px solid #C3CDEB; background: url("data:a;b#fff"); } } @font-face { src: url(x); }');
  assert.match(css, /\.a \{ color: var\(--w1-121a3e, #121A3E\); background: var\(--w2-fff, #fff\); margin: 0; \}/);
  assert.match(css, /color: var\(--tinta-tetap, var\(--ink\)\)/);
  assert.match(css, /url\("data:a;b#fff"\)/);
  const malam = /html\[data-tema="malam"\]\{([^}]*)\}/.exec(css)[1];
  const l = (n) => Number(new RegExp(`${n}:hsl\\(\\d+ \\d+% ([\\d.]+)%`).exec(malam)[1]);
  assert.ok(l('--w1-121a3e') > 80);
  assert.ok(l('--w2-fff') < 25);
  assert.ok(!malam.includes('--w1-fff')); // white letters stay white
});

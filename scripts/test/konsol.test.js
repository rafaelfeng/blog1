// The console of the managers (docs/konsol.md): what counts as on time, and pages, menu and database
// belong together. The access rules are tested on a real Postgres with supabase/uji-konsol.sql.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const H = require('../../src/assets/js/konsol-hitung');
const T = require('../lib/konsol-templates');
const { MENU } = require('../lib/konsol-bingkai');
const R = require('../lib/kursus-ruang-templates');

const AKAR = path.join(__dirname, '../..');
const baca = (f) => fs.readFileSync(path.join(AKAR, f), 'utf8');
const JS = Object.fromEntries([...T.SKRIP, 'konsol-rangka.js', 'kursus-masuk.js'].map((f) => [f, baca(`src/assets/js/${f}`)]));
const sql = baca('supabase/konsol.sql');
const site = { title: 'Situs Uji', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, jual: {}, sewa: { paket: [] }, kontes: true, hasBank: true };

const M = 60000, J = 60 * M, T0 = Date.UTC(2027, 0, 9, 2), A = { masuk: 5, materi: 2, jurnal: 24, rekaman: 48, wajib_materi: true, wajib_rekaman: true, sejak: 0 };
const sesi = (x) => ({ mulai: T0, menit: 90, status: 'selesai', masuk: null, materi: { jumlah: 0, pertama: null }, diisi: null, rekaman: '', direkam: null, guru: [{ id: 'a', nama: 'A' }], ...x });

test('on time: the limits of start, material, logbook and recording', () => {
  const kini = T0 + 200 * J, akhir = T0 + 90 * M;
  const p = H.periksa(sesi({ masuk: T0 + 5 * M, materi: { jumlah: 1, pertama: T0 - 2 * J }, diisi: akhir + 24 * J, rekaman: 'https://x', direkam: akhir + 48 * J }), A, kini);
  assert.deepEqual(H.HAL.map((h) => p[h].s), ['tepat', 'tepat', 'tepat', 'tepat']);
  const q = H.periksa(sesi({ masuk: T0 + 7 * M, materi: { jumlah: 1, pertama: T0 - J }, diisi: akhir + 25 * J }), A, kini);
  assert.deepEqual(H.HAL.map((h) => q[h].s), ['telat', 'telat', 'telat', 'lewat']);
  assert.equal(q.masuk.lama, 7 * M, 'late is counted from the start of the session');
  assert.deepEqual(H.kurang(q), ['rekaman']);
});

test('on time: nobody is blamed too early, for a cancelled session, or for a button that did not exist', () => {
  const s = sesi({ status: 'jadwal' });
  assert.deepEqual(H.HAL.map((h) => H.periksa(s, A, T0 - 3 * J)[h].s), ['nanti', 'nanti', 'nanti', 'nanti']);
  assert.deepEqual(H.HAL.map((h) => H.periksa(s, A, T0 + J)[h].s), ['lewat', 'lewat', 'nanti', 'nanti']);
  assert.deepEqual(H.HAL.map((h) => H.periksa(sesi({ status: 'batal' }), A, T0 + J)[h].s), ['tanpa', 'tanpa', 'tanpa', 'tanpa']);
  assert.equal(H.periksa(s, { ...A, sejak: T0 + J }, T0 + 2 * J).masuk.s, 'tanpa');
  const longgar = H.periksa(sesi({ diisi: T0 + 3 * J }), { ...A, wajib_materi: false, wajib_rekaman: false }, T0 + 900 * J);
  assert.deepEqual([longgar.materi.s, longgar.rekaman.s], ['tanpa', 'tanpa']);
  assert.equal(H.periksa(sesi({ materi: { jumlah: 0, tunggu: 1, pertama: T0 - 3 * J } }), A, T0 + J).materi.s, 'tepat', 'material that waits for a yes was handed in');
});

test('shares count only what was due, and the tutor who needs help comes first', () => {
  assert.equal(H.persen({ tepat: 0, telat: 0, lewat: 0, nanti: 4, tanpa: 1 }), null);
  assert.equal(H.persen({ tepat: 3, telat: 1, lewat: 0, nanti: 9, tanpa: 9 }), 75);
  const kini = T0 + 500 * J, baik = sesi({ masuk: T0, materi: { jumlah: 1, pertama: T0 - 9 * J }, diisi: T0 + 2 * J, rekaman: 'x', direkam: T0 + 3 * J });
  const G = H.perGuru([baik, sesi({ guru: [{ id: 'b', nama: 'B' }] }), sesi({ guru: [{ id: 'b', nama: 'B' }], mulai: kini + J })], A, kini);
  assert.deepEqual(G.map((g) => [g.nama, g.sesi, g.persen, g.kurang]), [['B', 1, 0, 3], ['A', 1, 100, 0]]);
  assert.ok(H.drive('https://drive.google.com/file/d/1/view') && H.drive('https://docs.google.com/document/d/1') && !H.drive('https://drive.google.com.example.org/x'));
});

test('every entry of the menu leads to a part that exists', () => {
  const bagian = { 'konsol.html': JS['konsol.js'], 'kelola-kursus.html': R.HALAMAN['kelola-kursus.html'].skrip.map((f) => baca(`src/assets/js/${f}`)).join('\n') };
  for (const [h] of MENU.flatMap(([, isi]) => isi)) {
    const [hal, id] = h.split('#');
    if (!id) continue;
    const js = bagian[hal], layar = js.slice(js.indexOf('K.layar(akar, {'));
    assert.match(layar, new RegExp(`[{ ]'?${id}'?: \\[`), h);
  }
  const html = T.konsolPage({ site });
  for (const s of [...T.SKRIP, 'konsol-rangka.js']) assert.ok(html.includes(`assets/js/${s}`), s);
  assert.ok(html.indexOf('ruang-kelas.css') < html.indexOf('konsol.css'), 'the looks of the console come last');
});

test('the functions that the console calls exist, and what may be missing is handled', () => {
  const ada = baca('supabase/kursus.sql') + sql, punya = new Set([...ada.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1]));
  const LUAR = ['kursus_tinjau_daftar', 'kursus_tinjau_putus', 'kursus_jurnal_pesan', 'kursus_jurnal_balas']; // supabase/alat-kursus.sql
  const semua = Object.values(JS).join('\n');
  for (const [, n] of semua.matchAll(/rpc\('(\w+)'/g)) assert.ok(punya.has(n) || LUAR.includes(n), n);
  for (const n of [...sql.matchAll(/create or replace function public\.(\w+)\(/g)].map((m) => m[1])) assert.ok(semua.includes(`'${n}'`), `no page uses ${n}`);
  assert.match(JS['konsol-jurnal.js'], /if \(X\.belum\(e\)\) return null/);
  for (const [f, js] of Object.entries(JS)) assert.doesNotMatch(js, /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/, f);
});

test('the database file closes its tables and pins the search path', () => {
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on situs\.%I from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy|grant (select|insert|update|delete)/i);
  for (const m of sql.matchAll(/create or replace function ([\w.]+)\([^]*?\bas \$\$/g)) { assert.match(m[0], /set search_path = ''/, m[1]); if (/^public/.test(m[1])) assert.match(m[0], /security definer/, m[1]); }
});

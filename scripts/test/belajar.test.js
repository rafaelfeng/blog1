'use strict';
// The learning dashboard: days in a row, weak topics, suggestions, training plans.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const H = require('../../src/assets/js/belajar-hitung');
const Tpl = require('../lib/belajar-templates');

const KINI = '2026-12-23';
const waktu = (hari) => Date.parse(hari + 'T05:00:00Z');
const items = [];
['al.polinom', 'ge.lingkaran', 'tb.modular', 'ko.pencacahan'].forEach((t, k) => {
  for (let i = 0; i < 12; i++) items.push({ id: `${'agtk'[k]}${i}`, t: [t], jj: 'SMA', g: 1 + (i % 6), a: i % 2 });
});
items.push({ id: 'sd1', t: ['al.polinom'], jj: 'SD', g: 1 });

test('days in a row: today is not lost until it is over, a gap ends the row', () => {
  assert.deepStrictEqual(H.runtut({}, KINI), { sekarang: 0, terpanjang: 0, hariIni: 0, aktif: 0 });
  assert.strictEqual(H.runtut({ '2026-12-21': 1, '2026-12-22': 2 }, KINI).sekarang, 2);
  assert.strictEqual(H.runtut({ '2026-12-21': 1, '2026-12-22': 2, [KINI]: 1 }, KINI).sekarang, 3);
  const r = H.runtut({ '2026-12-10': 1, '2026-12-11': 1, '2026-12-12': 1, '2026-12-21': 4, '2026-12-22': 0 }, KINI);
  assert.strictEqual(r.sekarang, 0);
  assert.strictEqual(r.terpanjang, 3);
  // over a new year and a leap day
  assert.strictEqual(H.runtut({ '2027-12-31': 1, '2028-01-01': 1 }, '2028-01-01').sekarang, 2);
  assert.strictEqual(H.geser('2028-02-28', 1), '2028-02-29');
  assert.strictEqual(H.selisih('2026-12-30', '2027-01-02'), 3);
});

test('results per topic: a failed problem is not solved, book chapters count, unknown ones do not', () => {
  const t = H.perTopik({ 'bank-a1': { d: 1, r: 3 }, 'bank-a2': { r: 1 }, 'bank-a3': { d: 1 }, 'bank-a4': { b: 5 }, 'bank-hilang': { d: 1 }, 'ge-lingkaran-12': { d: 1 } }, items, { 'ge-lingkaran': 'ge.lingkaran' });
  assert.deepStrictEqual(t, { 'al.polinom': { selesai: 2, sendiri: 1, dibantu: 0, belum: 1 }, 'ge.lingkaran': { selesai: 1, sendiri: 0, dibantu: 0, belum: 0 } });
});

test('a topic is weak only after three rated problems, the weakest first', () => {
  const x = (sendiri, dibantu, belum) => ({ selesai: sendiri + dibantu, sendiri, dibantu, belum });
  assert.deepStrictEqual(H.lemah({ a: x(0, 0, 2), b: x(1, 1, 2), c: x(0, 1, 3), d: x(5, 1, 0), e: { selesai: 9, sendiri: 0, dibantu: 0, belum: 0 } }).map((y) => y.t), ['c', 'b']);
});

test('suggestions: retry, plan, weak topic, then new topics; the same all day', () => {
  const soal = { 'bank-g0': { r: 1, z: waktu('2026-12-20') }, 'bank-g1': { r: 1, z: waktu('2026-12-20') }, 'bank-g2': { r: 1, z: waktu(KINI) }, 'bank-a0': { d: 1, r: 3, w: waktu('2026-12-20') } };
  const o = { soal, items, jenjang: 'SMA', kini: KINI, rencana: ['a0', 'k3', 'k4', 'k5'], n: 6 };
  const s = H.saran(o);
  assert.strictEqual(s.length, 6);
  assert.deepStrictEqual(s.slice(0, 4).map((x) => x.sebab), ['ulang', 'rencana', 'rencana', 'lemah']);
  assert.deepStrictEqual(s.slice(1, 3).map((x) => x.d.id), ['k3', 'k4']);
  assert.strictEqual(s[3].d.t[0], 'ge.lingkaran');
  assert.strictEqual(new Set(s.map((x) => x.d.id)).size, 6);
  assert.ok(!s.some((x) => ['a0', 'g2', 'sd1'].includes(x.d.id)), 'solved, failed today or another level');
  assert.deepStrictEqual(H.saran(o), s);
  assert.ok(H.saran({ soal: {}, items, jenjang: 'SMA', kini: KINI, n: 6 }).length === 4, 'a new member gets one problem per topic');
});

test('place in a plan: the first week that is not finished, next to the calendar', () => {
  const minggu = [['a0', 'a1'], ['a2', 'a3'], ['a4', 'a5']];
  const p = H.posisi(minggu, { 'bank-a0': { d: 1 }, 'bank-a1': { d: 1 }, 'bank-a4': { d: 1 }, 'bank-a2': { r: 1 } }, '2026-12-01', KINI);
  assert.deepStrictEqual(p, { per: [2, 0, 1], total: 6, selesai: 3, minggu: 1, tamat: false, jadwal: 2 });
  assert.strictEqual(H.posisi([['a0']], { 'bank-a0': { d: 1 } }, null, KINI).tamat, true);
});

test('content/bank/rencana.yml: three levels, twelve weeks, six different problems each', () => {
  const isi = yaml.load(fs.readFileSync(path.join(__dirname, '../../content/bank/rencana.yml'), 'utf8'));
  assert.deepStrictEqual(isi.rencana.map((r) => r.jenjang), ['SD', 'SMP', 'SMA']);
  for (const r of isi.rencana) {
    assert.strictEqual(r.minggu.length, 12);
    for (const m of r.minggu) assert.strictEqual(m.soal.length, 6, `${r.jenjang}: ${m.judul}`);
    const ids = r.minggu.flatMap((m) => m.soal);
    assert.strictEqual(new Set(ids).size, ids.length, r.jenjang);
  }
});

test('a plan with a problem that is gone is still built, with a warning', () => {
  const kata = [];
  const p = { meta: { id: 'ada' }, klas: { jenjang: 'SMA' } };
  const d = Tpl.rencana({ rencana: [{ id: 'x', jenjang: 'SMA', judul: 'X', minggu: [{ judul: 'M', soal: ['ada', 'hilang'] }] }] }, new Map([['ada', p]]), (m) => kata.push(m));
  assert.strictEqual(d[0].minggu[0].soal.length, 1);
  assert.ok(kata.some((m) => /hilang/.test(m)));
});

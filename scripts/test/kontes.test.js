'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Kontes = require('../lib/kontes');
const Muat = require('../lib/kontes-muat');
const { sha256Hex } = require('../lib/crypto');

const MENIT = 60000;
const dasar = (x = {}) => ({
  nama: 'Uji', mulai: '2027-01-10T09:00+07:00', selesai: '2027-01-10T12:00+07:00', hasil: '2027-01-11T09:00+07:00',
  soal: [{ isi: 'a', jawaban: '3/4', pembahasan: 'b' }, { isi: 'c', jenis: 'uraian' }], papan: [{ nama: 'A', nilai: 1 }], ...x,
});
const jam = (s) => Date.parse(`2027-01-${s}:00+07:00`);

test('status: the start is inside the contest, the end is not', () => {
  const k = { mulai: 100, selesai: 200 };
  assert.deepStrictEqual([99, 100, 199, 200].map((t) => Kontes.status(k, t)), ['nanti', 'jalan', 'jalan', 'selesai']);
});

test('personal deadline never passes the end of the contest', () => {
  const k = { selesai: 100 * MENIT, durasi: 60 };
  assert.strictEqual(Kontes.batas(k, 0), 60 * MENIT);
  assert.strictEqual(Kontes.batas(k, 70 * MENIT), 100 * MENIT);
  assert.strictEqual(Kontes.batas({ ...k, durasi: 0 }, 0), 100 * MENIT);
});

test('answers: equal values are equal, letters ignore case and brackets', () => {
  assert.strictEqual(Kontes.kanon('0,75'), Kontes.kanon('\\frac{3}{4}'));
  assert.strictEqual(Kontes.kanon('007'), Kontes.kanon('7'));
  assert.strictEqual(Kontes.kanon('(c)'), Kontes.kanon('C'));
  assert.strictEqual(Kontes.kanon('  '), '');
  assert.strictEqual(Kontes.kanon(undefined), '');
});

test('score: right, wrong and empty weights; essays are left out', () => {
  const s = (no, x = {}) => ({ no, jenis: 'isian', benar: 4, salah: -1, kosong: 0, ...x });
  assert.deepStrictEqual(Kontes.nilai([s(1), s(2), s(3), s(4, { jenis: 'uraian', benar: 7 })], { 1: true, 2: false }), { nilai: 3, maks: 12, benar: 1, salah: 1, kosong: 1 });
});

test('ranking: ties share a rank, medals by cutoff', () => {
  const r = Kontes.peringkat([{ nama: 'C', nilai: 5 }, { nama: 'A', nilai: 9 }, { nama: 'B', nilai: 5 }, { nama: 'D', nilai: 1 }], { emas: 9, perak: 5, perunggu: 2 });
  assert.deepStrictEqual(r.map((x) => [x.rank, x.nama, x.medali]), [[1, 'A', 'Emas'], [2, 'B', 'Perak'], [2, 'C', 'Perak'], [4, 'D', '']]);
});

test('clock text', () => {
  assert.deepStrictEqual([0, 1, 61000, 3725000].map(Kontes.jam), ['0:00', '0:01', '1:01', '1:02:05']);
});

test('an official contest publishes problems at the start and the key only with the results', async () => {
  const k = Muat.baca('uji', dasar({ jenis: 'resmi' }));
  const render = (x) => `<p>${x}</p>`;
  const sebelum = await Muat.terbitkan(k, jam('10T08:59'), render);
  assert.deepStrictEqual([sebelum.soal, sebelum.papan], [[], []]);
  const saat = await Muat.terbitkan(k, jam('10T09:00'), render);
  assert.strictEqual(saat.soal.length, 2);
  assert.ok(!('hash' in saat.soal[0]) && !('kunciHtml' in saat.soal[0]) && !('bahasHtml' in saat.soal[0]));
  assert.deepStrictEqual(saat.papan, []);
  const usai = await Muat.terbitkan(k, jam('11T09:00'), render);
  assert.strictEqual(usai.soal[0].hash, await sha256Hex(Kontes.bahanHash('uji', 1, '0.75')));
  assert.strictEqual(usai.papan.length, 1);
});

test('a practice contest has its key from the start, but nothing before it', async () => {
  const k = Muat.baca('uji', dasar({ jenis: 'latihan' }));
  assert.strictEqual((await Muat.terbitkan(k, jam('10T08:00'), String)).soal.length, 0);
  assert.ok((await Muat.terbitkan(k, jam('10T09:30'), String)).soal[0].hash);
});

test('mistakes in a contest file are refused with a reason', () => {
  const salah = (x, re) => assert.throws(() => Muat.baca('uji', dasar(x)), re);
  salah({ mulai: '2027-01-10 09:00' }, /zona waktu/);
  salah({ selesai: '2027-01-10T08:00+07:00' }, /setelah mulai/);
  salah({ hasil: '2027-01-10T10:00+07:00' }, /sebelum selesai/);
  salah({ soal: [{ isi: 'a' }] }, /jawaban wajib/);
  salah({ soal: [{ bank: 'tidak-ada' }] }, /tidak ada di bank/);
  salah({ jenis: 'lomba' }, /jenis harus/);
  assert.throws(() => Muat.baca('Uji Coba', dasar()), /nama berkas/);
});

test('answer key of latihan-1 agrees with a direct count', () => {
  const d = yaml.load(fs.readFileSync(path.join(__dirname, '../../content/kontes/latihan-1.yml'), 'utf8'));
  let susunan = 0;
  const susun = (sisa, kata) => { if (!sisa) { if (!/OE|EO/.test(kata)) susunan++; return; } for (const c of sisa) susun(sisa.replace(c, ''), kata + c); };
  susun('KONTES', '');
  let pangkat = 1; for (let i = 0; i < 2027; i++) pangkat = (pangkat * 7) % 100;
  let pasangan = 0; for (let a = 13; a <= 156; a++) if ((12 * a) % (a - 12) === 0) pasangan++;
  let dadu = 0; for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) for (let c = 1; c < 7; c++) if ((a * b * c) % 6 === 0) dadu++;
  let n12 = 0; for (let n = 1; n <= 2027; n++) if ((n * n + n) % 12 === 0) n12++;
  const f2 = (2 * 1.5 - 6) / 3;
  assert.deepStrictEqual(d.soal.slice(0, 8).map((s) => Kontes.kanon(s.jawaban)),
    [7 ** 3 - 3 * 5 * 7, susunan, pangkat, 12 ** 2 + 3 ** 2, f2, pasangan, `${dadu}/216`, n12].map((x) => Kontes.kanon(String(x))));
});

test('texts of a contest: kinds of problems and rules', () => {
  const K = require('../lib/kontes');
  assert.strictEqual(K.jumlahSoal({ isian: 10, uraian: 3 }), '10 isian + 3 uraian');
  assert.strictEqual(K.jumlahSoal({ isian: 0, uraian: 3 }), '3 uraian');
  assert.strictEqual(K.lama(150), '2 jam 30 menit');
  assert.strictEqual(K.waktu(Date.parse('2027-01-10T09:00+07:00')), 'Minggu, 10 Januari 2027, 09.00 WIB');
  const k = { durasi: 120, selesai: 0, isian: 1, uraian: 1, unggah: 10, aturan: ['Tambahan.'] };
  const r = K.aturan(k, true);
  assert.ok(r.some((x) => /10 menit setelah kamu mengumpulkan/.test(x)));
  assert.strictEqual(r.at(-1), 'Tambahan.');
  assert.ok(K.aturan({ ...k, uraian: 0 }, true).every((x) => !/uraian/.test(x)));
});
test('the name "ikut" is taken by the page of contests made on the site', () => {
  assert.throws(() => require('../lib/kontes-muat').baca('ikut', { nama: 'x' }), /ikut/);
});

test('statistics: every score falls in one range, also negative and full marks', () => {
  for (const [nilai, maks] of [[[-10, -1, 0, 9, 10, 54], 54], [[0, 0], 1], [[3, 7.5, 40], 40], [[2500], 2500], [[], 40]]) {
    const kel = Kontes.sebaran(nilai, maks);
    assert.ok(kel.length <= 9);
    assert.strictEqual(kel.reduce((n, k) => n + k.n, 0), nilai.length);
    assert.strictEqual(kel.at(-1).b, maks);
  }
  assert.strictEqual(Kontes.median([3, 1, 2]), 2);
  assert.strictEqual(Kontes.median([4, 1, 2, 3]), 2.5);
});

test('level of a contest: SD, SMP, SMA or none', () => {
  const dasar = { nama: 'Uji', mulai: '2027-01-01T09:00+07:00', selesai: '2027-01-01T11:00+07:00', soal: [{ isi: 'x', jawaban: '1' }] };
  assert.strictEqual(Muat.baca('uji', { ...dasar, jenjang: 'SMP' }).jenjang, 'SMP');
  assert.strictEqual(Muat.baca('uji', dasar).jenjang, '');
  assert.throws(() => Muat.baca('uji', { ...dasar, jenjang: 'TK' }), /jenjang/);
});

test('without a server the section has no pages that need one', () => {
  const T = require('../lib/kontes-templates');
  const site = yaml.load(fs.readFileSync(path.join(__dirname, '../../site.yml'), 'utf8'));
  const tanpa = T.indexPage({ site: { ...site, server: null }, daftar: [] }), dengan = T.indexPage({ site: { ...site, server: { url: 'https://x.supabase.co', kunci: 'x' } }, daftar: [] });
  assert.match(tanpa, /class="kt-menu"[\s\S]*lalu\.html/);
  assert.doesNotMatch(tanpa.match(/class="kt-menu"[\s\S]*?<\/nav>/)[0], /peringkat\.html|saya\.html/);
  assert.match(dengan.match(/class="kt-menu"[\s\S]*?<\/nav>/)[0], /peringkat\.html[\s\S]*saya\.html/);
});

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Server = require('../lib/server');
const Muat = require('../lib/kontes-muat');
const { layout } = require('../lib/templates');

const site = (x = {}) => ({ title: 'T', server: { url: 'https://abc.supabase.co/', kunci: 'sb_publishable_x' }, tamu_menit: 10, ...x });
const jwt = (role) => `a.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.c`;

test('no server in site.yml: off', () => {
  assert.strictEqual(Server.config({}), null);
  assert.strictEqual(Server.config({ server: { url: '', kunci: '' } }), null);
});
test('a secret key in site.yml stops the build', () => {
  for (const kunci of ['sb_secret_abc', jwt('service_role')]) assert.throws(() => Server.config(site({ server: { url: 'https://a.supabase.co', kunci } })), /SECRET/);
  assert.strictEqual(Server.config(site({ server: { url: 'https://a.supabase.co', kunci: jwt('anon') } })).url, 'https://a.supabase.co');
  assert.throws(() => Server.config(site({ server: { url: 'a.supabase.co', kunci: 'x' } })), /url/);
});

const kontes = (jenis) => Muat.baca('uji', {
  nama: 'Uji', jenis, mulai: '2027-01-10T09:00+07:00', selesai: '2027-01-10T12:00+07:00',
  soal: [{ isi: 'ISI', jawaban: '0,75', pembahasan: 'BAHAS' }],
});
const NANTI = Date.parse('2028-01-01T00:00:00Z');
test('official contest with a server: the page never has problems or key, the server gets them', async () => {
  const k = await Muat.terbitkan(kontes('resmi'), NANTI, (x) => x, true);
  const { untukServer, ...halaman } = k;
  assert.deepStrictEqual([halaman.soal, halaman.papan, halaman.soalTerbit, halaman.kunciTerbit, halaman.perluAkun], [[], [], false, false, true]);
  assert.strictEqual(untukServer[0].isi, 'ISI');
  assert.strictEqual(untukServer[0].kanon, require('../lib/kontes').kanon('3/4'));
  const s = { ...site(), kelas: { harga: { 1: 200000, 2: 125000 } } };
  s.server = Server.config(s);
  const d = Server.dataSinkron({ site: s, kontes: [k, await Muat.terbitkan(kontes('latihan'), NANTI, (x) => x, true)] });
  assert.deepStrictEqual(d.kontes.map((x) => x.slug), ['uji']);
  assert.deepStrictEqual(d.pengaturan, { harga: { 1: 200000, 2: 125000 }, kelas_anggota_baru: 0 });
});
test('without a server an official contest works as before', async () => {
  const k = await Muat.terbitkan(kontes('resmi'), NANTI, (x) => x);
  assert.strictEqual(k.untukServer, null);
  assert.strictEqual(k.soal.length, 1);
});

test('the time limit is only on problem pages', () => {
  const s = site(); s.server = Server.config(s);
  const ada = (bodyClass) => /data-tamu="10"/.test(layout({ site: s, rel: '', title: 'x', body: '', bodyClass }));
  assert.deepStrictEqual(['problem-page bank-problem-page clean', 'tool-page bank-page clean', 'print-view bank-print', 'print-view lt-print'].map(ada), [true, true, true, true]);
  assert.deepStrictEqual(['tool-page bank-page koleksi-page clean', 'problem-page', 'home landing clean', 'login-page'].map(ada), [false, false, false, false]);
  assert.doesNotMatch(layout({ site: { title: 'T' }, rel: '', title: 'x', body: '', bodyClass: 'bank-problem-page' }), /data-tamu|PB_SERVER|server\.js/);
});

// several books
const kelasLib = require('../lib/kelas');
const cry = require('../lib/crypto');
const { buildAccounts, deriveKekRaw } = require('../lib/akun');

test('the first book keeps the old keys, every other book has its own', async () => {
  const keys = { k1: await cry.makeContentKey(), k2: await cry.makeContentKey(), induk: 'rahasia' };
  const lama = await kelasLib.kunciBuku(kelasLib.BUKU_LAMA, keys);
  assert.equal(lama.k1, keys.k1);
  const a = await kelasLib.kunciBuku('smp', keys), b = await kelasLib.kunciBuku('smp', keys), c = await kelasLib.kunciBuku('sd', keys);
  assert.deepEqual(a.k2.raw, b.k2.raw);
  assert.notDeepEqual(a.k2.raw, c.k2.raw);
  assert.notDeepEqual(a.k1.raw, a.k2.raw);
  await assert.rejects(kelasLib.kunciBuku('smp', { ...keys, induk: undefined }), /skema\.sql/);
});

test('price and free chapters: book.yml first, then site.yml', () => {
  const site = { jual: { aktif: true, harga: { 1: 200, 2: 100 }, gratis: ['a'] } };
  assert.deepEqual(kelasLib.configBuku(site, {}), { aktif: true, gratis: new Set(['a']), harga: { 1: 200, 2: 100 } });
  assert.deepEqual(kelasLib.configBuku(site, { harga: { 2: 50 }, gratis: [] }), { aktif: true, gratis: new Set(), harga: { 1: 200, 2: 50 } });
  assert.equal(kelasLib.configBuku(site, { jual: false }).aktif, false);
});

test('an account gets the keys of its own book only', async () => {
  const raw = (n) => new Uint8Array(32).fill(n);
  const keys = { k3: raw(9), buku: { 'osn-sma': { k1: raw(1), k2: raw(2) }, smp: { k1: raw(3), k2: raw(4) } } };
  const salt = Buffer.from('0123456789abcdef');
  const kek = await deriveKekRaw('sandi', salt, 1000);
  const [x] = await buildAccounts({ buyers: [{ u: 'ani', kelas: 2, buku: 'smp', salt: salt.toString('base64'), iter: 1000, kek: Buffer.from(kek).toString('base64') }], keys, warn: assert.fail });
  const { subtle } = require('crypto').webcrypto;
  const k = await subtle.importKey('raw', kek, 'AES-GCM', false, ['decrypt']);
  const isi = JSON.parse(Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(x.iv, 'base64') }, k, Buffer.from(x.key, 'base64'))));
  assert.deepEqual(isi.buku, { smp: { kelas: 2, k2: Buffer.from(raw(4)).toString('base64') } });
  assert.equal(isi.k1, undefined);
});

// The encrypted text of the problem bank (docs/bot.md)
const test = require('node:test');
const assert = require('node:assert');
const { webcrypto: { subtle } } = require('node:crypto');
const zlib = require('node:zlib');
const S = require('../lib/soal-kunci');

const b = (t) => Buffer.from(t, 'base64');
async function buka(kunci, aad, x) {
  const k = await subtle.importKey('raw', b(kunci), 'AES-GCM', false, ['decrypt']);
  const t = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: b(x.iv), additionalData: Buffer.from(aad) }, k, b(x.ct)));
  return (x.z ? zlib.gunzipSync(t) : t).toString();
}
// supabase/uji-penjaga.sql expects the same two keys from the database
const SOAL = 'kUNcFiAi6EiGZ4m+zoGV9u3ABE3MIFDjeMTp0FqkgKQ=', SOLUSI = '+M2Wb7xx3vGTlpjaG0foa8kB0PAHB4QaBj0NPY/q0iM=';

test('the key that the database gives opens the problem, and only that part of it', async () => {
  const bank = S.indukBank('induk-uji');
  const soal = await S.kunciSoal(bank, 'imso-2010-1', { h: '<p>Tentukan x</p>' });
  const solusi = await S.kunciSolusi(bank, 'imso-2010-1', 'x = 3');
  assert.deepStrictEqual(JSON.parse(await buka(SOAL, 'soal:imso-2010-1', soal)), { h: '<p>Tentukan x</p>' });
  assert.strictEqual(await buka(SOLUSI, 'solusi:imso-2010-1', solusi), 'x = 3');
  await assert.rejects(buka(SOAL, 'solusi:imso-2010-1', solusi));
  await assert.rejects(buka(SOAL, 'soal:imso-2010-2', await S.kunciSoal(bank, 'imso-2010-2', { h: '' })));
  await assert.rejects(S.kunciSoal(bank, 'A b', {}));
});

test('the page holds the encrypted text only', async () => {
  const p = { meta: { id: 'a-1' }, statementHtml: 'RAHASIA', englishHtml: 'SECRET', soalEnc: await S.kunciSoal(S.indukBank('x'), 'a-1', { h: 'RAHASIA', en: 'SECRET' }) };
  assert.doesNotMatch(S.isi(p, 'h') + S.isi(p, 'en') + S.muatan(p), /RAHASIA|SECRET/);
  assert.strictEqual(S.isi({ meta: p.meta, statementHtml: 'RAHASIA' }, 'h'), '>RAHASIA'); // a site without a server
});

test('the search list has words, not sentences', () => {
  assert.strictEqual(S.kata('Tentukan banyak bilangan asli n sehingga n^2 + 7 habis dibagi bilangan prima 13'), 'asli banyak bilangan dibagi habis prima sehingga tentukan');
});

test('the limits of site.yml are checked', () => {
  assert.strictEqual(S.jatah({ jatah: { tamu: 5 } }).tamu, 5);
  assert.throws(() => S.jatah({ jatah: { tamuu: 5 } }));
  assert.throws(() => S.jatah({ jatah: { tamu: -1 } }));
});

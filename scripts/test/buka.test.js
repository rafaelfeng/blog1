// Encrypted content: compressed before encryption, under a name that changes only with text and key.
const test = require('node:test');
const assert = require('node:assert');
const { gunzipSync } = require('zlib');
const { subtle } = require('crypto').webcrypto;
const cry = require('../lib/crypto');
const { splitBook } = require('../lib/kelas');

const buka = async (raw, x) => {
  const k = await subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  const pt = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(x.iv, 'base64'), additionalData: Buffer.from(x.id) }, k, Buffer.from(x.ct, 'base64')));
  return (x.z ? gunzipSync(pt) : pt).toString();
};

test('paid files are small, open with the key and keep their name until text or key change', async () => {
  const materi = '<p>Pertidaksamaan é</p>'.repeat(500);
  const bagi = async (k2, isi) => {
    const p = { slug: 's1', statementHtml: 'soal', hintsHtml: ['h'] };
    const chapter = { slug: 'bab', materiHtml: isi, problems: [p] };
    const files = await splitBook({ slug: 'osn-sma', jual: { aktif: true, gratis: new Set() }, parts: [{ chapters: [chapter] }] }, {}, k2, cry.encryptText);
    return { files, chapter, p };
  };
  const a = await cry.makeContentKey(Buffer.alloc(32, 1).toString('base64')), b = await cry.makeContentKey(Buffer.alloc(32, 2).toString('base64'));
  const satu = await bagi(a, materi);
  const [m, l] = satu.files;
  assert.match(m.rel, /^kelas\/osn-sma\/bab\/materi\.[0-9a-f]{10}\.json$/);
  assert.ok(satu.chapter.materiHtml.includes(`data-src="${m.rel}"`));
  assert.strictEqual(satu.p.paidSrc, l.rel);
  assert.ok(m.data.length < materi.length / 10);
  assert.strictEqual(await buka(a.raw, JSON.parse(m.data)), materi);
  assert.strictEqual(JSON.parse(await buka(a.raw, JSON.parse(l.data))).s1.statement, 'soal');
  assert.strictEqual((await bagi(a, materi)).files[0].rel, m.rel);
  assert.notStrictEqual((await bagi(b, materi)).files[0].rel, m.rel);
  assert.notStrictEqual((await bagi(a, `${materi}x`)).files[0].rel, m.rel);
});

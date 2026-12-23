// Build-time encryption of teacher-only content.
//
// - One random 256-bit content key (CK) encrypts every solution with AES-GCM.
// - A second key (K2) encrypts the paid book content when the book is sold.
// - For each account the keys of its class are wrapped with a key derived from its
//   password (PBKDF2-SHA256, 310 000 rounds), see scripts/lib/akun.js. Only the wrapped
//   copies are published; the browser (src/assets/js/akun.js) reverses the steps at login.
//
// Without a teacher password nobody can read the solutions, even with the
// full built site in hand. Weak passwords can still be guessed offline, so
// give every teacher a long password.

'use strict';

const { webcrypto } = require('crypto');
const { gzipSync } = require('zlib');
const { subtle } = webcrypto;

const enc = new TextEncoder();
const b64 = (buf) => Buffer.from(buf).toString('base64');

async function sha256Hex(text) {
  const h = await subtle.digest('SHA-256', enc.encode(text));
  return Buffer.from(h).toString('hex');
}

async function makeContentKey(fromEnvB64) {
  const raw = fromEnvB64 ? Buffer.from(fromEnvB64, 'base64') : webcrypto.getRandomValues(new Uint8Array(32));
  if (raw.length !== 32) throw new Error('CONTENT_KEY must be 32 bytes, base64 encoded');
  const key = await subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  return { raw: new Uint8Array(raw), key };
}

// Encrypted bytes cannot be compressed on the way to the browser, and rendered formulas are 10 to 30
// times smaller with gzip, so the text is compressed first (z: 1). akun.js decryptText reverses it.
async function encryptText(ck, text, aad) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  let isi = Buffer.from(text);
  const z = isi.length > 300;
  if (z) isi = gzipSync(isi, { level: 9 });
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, ck.key, isi);
  return { iv: b64(iv), ct: b64(ct), ...(z ? { z: 1 } : {}) };
}

// Binary files (the teacher edition PDF): output is iv (12 bytes) followed by the ciphertext.
async function encryptBytes(ck, bytes, aad) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, ck.key, bytes);
  return Buffer.concat([Buffer.from(iv), Buffer.from(ct)]);
}

module.exports = { sha256Hex, makeContentKey, encryptText, encryptBytes };

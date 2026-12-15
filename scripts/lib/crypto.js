// Build-time encryption of teacher-only content.
//
// - One random 256-bit content key (CK) encrypts every solution with AES-GCM.
// - For each teacher, CK is wrapped with a key derived from their password
//   (PBKDF2-SHA256, 310 000 rounds). Only the wrapped copies are published.
// - The browser (src/assets/js/app.js) reverses the same steps after login.
//
// Without a teacher password nobody can read the solutions, even with the
// full built site in hand. Weak passwords can still be guessed offline, so
// give every teacher a long password.

'use strict';

const { webcrypto } = require('crypto');
const { subtle } = webcrypto;

const ITERATIONS = 310000;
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

async function encryptText(ck, text, aad) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, ck.key, enc.encode(text));
  return { iv: b64(iv), ct: b64(ct) };
}

// Binary files (the teacher edition PDF): output is iv (12 bytes) followed by the ciphertext.
async function encryptBytes(ck, bytes, aad) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, ck.key, bytes);
  return Buffer.concat([Buffer.from(iv), Buffer.from(ct)]);
}

async function wrapForTeacher(ck, username, password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const base = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  const kek = await subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const wrapped = await subtle.encrypt({ name: 'AES-GCM', iv }, kek, ck.raw);
  return {
    u: await sha256Hex(`teacher:${username.trim().toLowerCase()}`),
    salt: b64(salt),
    iter: ITERATIONS,
    iv: b64(iv),
    key: b64(wrapped),
  };
}

module.exports = { sha256Hex, makeContentKey, encryptText, encryptBytes, wrapForTeacher };

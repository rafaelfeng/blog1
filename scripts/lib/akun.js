// Login accounts: buyers (content/akun/pembeli.yml, made in the editor's "Pembeli" tab)
// and the teacher accounts of the TEACHERS secret (always Kelas 1).
//
// The editor never sees the content keys. When it creates a buyer it derives
// KEK = PBKDF2-SHA256(password, salt, 310 000) in the browser and stores salt + KEK in
// pembeli.yml (the password itself is not stored). The build then encrypts, with each
// KEK, a small payload with the keys of that class and the buyer's details for the PDF
// watermark, and publishes only that ciphertext (assets/akun.json). The browser repeats
// the derivation from the password at login (src/assets/js/akun.js).
//
// pembeli.yml holds personal data and the KEKs, so the repository must be private.
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { webcrypto } = require('crypto');
const { subtle } = webcrypto;
const { BUKU_LAMA } = require('./kelas');

const ITERATIONS = 310000;
const enc = new TextEncoder();
const b64 = (buf) => Buffer.from(buf).toString('base64');

async function sha256Hex(text) {
  return Buffer.from(await subtle.digest('SHA-256', enc.encode(text))).toString('hex');
}

// login names are compared in lower case, without surrounding spaces
const userHash = (u) => sha256Hex(`teacher:${String(u).trim().toLowerCase()}`);

function readBuyers(root) {
  const file = path.join(root, 'content', 'akun', 'pembeli.yml');
  if (!fs.existsSync(file)) return [];
  const data = yaml.load(fs.readFileSync(file, 'utf8')) || {};
  return (data.pembeli || []).filter((b) => b && b.u);
}

async function deriveKekRaw(password, salt, iterations = ITERATIONS) {
  const base = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, 256));
}

// One published entry: { u, salt, iter, iv, key } where key decrypts to the JSON payload.
async function wrapEntry(u, saltB64, iter, kekRaw, payload) {
  const kek = await subtle.importKey('raw', kekRaw, 'AES-GCM', false, ['encrypt']);
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, kek, enc.encode(JSON.stringify(payload)));
  return { u: await userHash(u), salt: saltB64, iter, iv: b64(iv), key: b64(ct), v: 2 };
}

// Short code printed in the watermark, the same for every download of one account.
async function watermarkId(u) {
  return (await sha256Hex(`akun:${String(u).trim().toLowerCase()}`)).slice(0, 8).toUpperCase();
}

// keys = { k3, buku: { <slug>: { k1, k2 } } }, each key a Uint8Array.
// kelasBuku = { <slug>: 1 or 2 }: the books of this account and their class
async function payloadFor(kelasBuku, keys, who) {
  const p = { v: 2, kelas: Object.keys(kelasBuku).length ? Math.min(...Object.values(kelasBuku)) : 0, ...who, id: await watermarkId(who.u), buku: {} };
  for (const [slug, kelas] of Object.entries(kelasBuku)) {
    const k = keys.buku[slug];
    p.buku[slug] = { kelas, k2: b64(k.k2), ...(kelas === 1 ? { k1: b64(k.k1) } : {}) };
  }
  if (keys.k3) p.k3 = b64(keys.k3); // solutions of the problem bank
  if (keys.kb && who.peran === 'guru') p.kb = keys.kb; // the text of the bank without a login at the server (soal-kunci.js)
  if (keys.kl) p.kl = b64(keys.kl); // premium weeks of Langkah demi Langkah (langkah.js), when books open them
  return p;
}

// Every account -> published entries. warn(msg) for problems that do not stop the build.
async function buildAccounts({ teachers, buyers, keys, warn }) {
  const out = [];
  const seen = new Set();
  for (const [u, pw] of Object.entries(teachers || {})) {
    if (String(pw).length < 10) warn(`password for teacher "${u}" is shorter than 10 characters`);
    // the same salt in every build (from the name only; never from the password, which a
    // fast hash would expose), so the key a teacher's browser keeps after login still opens
    // the account after the next build (akun.js refresh)
    const salt = new Uint8Array(Buffer.from(await sha256Hex(`salt:${String(u).trim().toLowerCase()}`), 'hex').subarray(0, 16));
    const kek = await deriveKekRaw(String(pw), salt);
    out.push(await wrapEntry(u, b64(salt), ITERATIONS, kek, await payloadFor(Object.fromEntries(Object.keys(keys.buku).map((s) => [s, 1])), keys, { u, nama: u, peran: 'guru' })));
    seen.add(String(u).trim().toLowerCase());
  }
  for (const b of buyers || []) {
    const u = String(b.u).trim().toLowerCase();
    if (b.aktif === false) continue;
    if (seen.has(u)) { warn(`account "${u}" appears twice; the second one is ignored`); continue; }
    const kelas = Number(b.kelas);
    if (kelas !== 1 && kelas !== 2) { warn(`account "${u}": kelas must be 1 or 2`); continue; }
    if (!b.salt || !b.kek) { warn(`account "${u}" has no password yet (salt/kek)`); continue; }
    const buku = b.buku || BUKU_LAMA; // `buku: slug` for a buyer of another book
    if (!keys.buku[buku]) { warn(`account "${u}": there is no book "${buku}"`); continue; }
    seen.add(u);
    const who = { u, nama: b.nama || u, sekolah: b.sekolah || '', email: b.email || '' };
    out.push(await wrapEntry(u, b.salt, Number(b.iter) || ITERATIONS, Buffer.from(b.kek, 'base64'), await payloadFor({ [buku]: kelas }, keys, who)));
  }
  // the order must not reveal anything
  out.sort((a, b) => a.u.localeCompare(b.u));
  return out;
}

module.exports = { readBuyers, buildAccounts, deriveKekRaw, watermarkId, userHash, ITERATIONS };

// The text of the problem bank is published encrypted (docs/bot.md). Every problem has keys of its own:
//   soal    the statement in every language, the hints and the hash of the answer
//   solusi  the solution, for members only
// The keys are made from `induk` in the database, so nothing new has to be stored there. The function
// soal_buka (supabase/penjaga.sql) makes the same keys and hands them out one problem at a time, up to
// a number of problems a day. A copy of the whole site therefore holds no problems, only their titles.
'use strict';

const { createHash } = require('crypto');
const cry = require('./crypto');

const hex = (t) => createHash('sha256').update(t).digest('hex');
// opens the bank and nothing else; the account of a teacher by user name carries it (akun.js)
const indukBank = (induk) => hex(`${induk}:bank`);
// hashed twice: from one key no other one can be computed
const kunci = (bank, jenis, id) => cry.makeContentKey(createHash('sha256').update(hex(`${bank}:${jenis}:${id}`)).digest('base64'));

const ID = /^[a-z0-9][a-z0-9-]{0,159}$/; // the same rule is in soal_buka

async function kunciSoal(bank, id, isi) {
  if (!ID.test(id)) throw new Error(`id "${id}": only small letters, digits and hyphens`);
  return cry.encryptText(await kunci(bank, 'soal', id), typeof isi === 'string' ? isi : JSON.stringify(isi), `soal:${id}`);
}
const kunciSolusi = async (bank, id, html) => cry.encryptText(await kunci(bank, 'solusi', id), html, `solusi:${id}`);

// What the search may know of a problem: its words, each once and in alphabetical order. Enough to
// find it, not enough to read it. Numbers and formulas are left out.
function kata(teks) {
  const w = String(teks).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[a-z]{3,}/g) || [];
  return [...new Set(w)].sort().join(' ');
}

// How many problems may be opened a day (site.yml `jatah`); sent to the database by the deploy
const JATAH = { tamu: 20, tamu_semua: 4000, anggota: 300, anggota_bulan: 3000, pengajar: 2000 };
function jatah(site) {
  const x = { ...JATAH, ...(site.jatah || {}) };
  for (const [k, v] of Object.entries(x)) {
    if (!(k in JATAH)) throw new Error(`site.yml jatah: "${k}" is not known`);
    if (!Number.isInteger(v) || v < 0) throw new Error(`site.yml jatah.${k} must be a whole number`);
  }
  return x;
}

// In a page: the end of an opening tag and what stands in it until soal.js has opened the text (bagian: h, en).
// `ubah` changes the text of a site without a server, where nothing is encrypted.
const TUNGGU = '<div class="sk sk-line"></div><div class="sk sk-line w80"></div>';
const isi = (p, bagian, ubah = (x) => x) => (p.soalEnc ? ` data-soal="${p.meta.id}" data-soal-isi="${bagian}">${TUNGGU}` : `>${ubah(bagian === 'en' ? p.englishHtml : p.statementHtml)}`);
const muatan = (p) => (p.soalEnc ? `<script type="application/json" data-soal-muatan="${p.meta.id}">${JSON.stringify(p.soalEnc)}</script>` : '');

module.exports = { isi, muatan, indukBank, kunci, kunciSoal, kunciSolusi, kata, jatah, JATAH };

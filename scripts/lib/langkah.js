// Langkah demi Langkah: the training plans (content/bank/rencana.yml) as guided sessions, the feature
// for premium members (site.yml `langkah`, docs/langkah.md).
//
// Every week of a plan becomes one file, rencana/isi/<plan>-<week>.<hash>.json, with the key idea, the
// problems and their steps (content/bank/langkah.yml). The first `gratis` weeks are plain; the others
// are encrypted with their own key, which the database gives only to those who may (langkah_akses in
// supabase/langkah.sql). The titles of the weeks and the ids of the problems are public: the dashboard
// needs them, and the problems themselves are in the open bank.
'use strict';

const { createHash } = require('crypto');
const cry = require('./crypto');
const Jawab = require('./answers');

const JALUR = ['kelas', 'buku'];

function config(site) {
  const l = site.langkah || {};
  const untuk = [].concat(l.untuk === undefined ? JALUR : l.untuk || []).map(String);
  const salah = untuk.filter((x) => !JALUR.includes(x));
  if (salah.length) throw new Error(`site.yml langkah.untuk: "${salah[0]}" must be kelas or buku`);
  const gratis = l.gratis === undefined ? 1 : Number(l.gratis);
  if (!Number.isInteger(gratis) || gratis < 0) throw new Error('site.yml langkah.gratis must be a whole number of weeks');
  return { nama: String(l.nama || 'Langkah demi Langkah'), gratis, untuk };
}

// the same derivation is in supabase/langkah.sql
const kunci = (induk) => cry.makeContentKey(createHash('sha256').update(`${induk}:langkah`).digest('base64'));

// yml -> Map id -> { jawab, langkah: [[what, why]] }
function baca(isi, warn = () => {}) {
  const out = new Map();
  for (const [id, x] of Object.entries(isi || {})) {
    const l = (x && x.langkah) || [];
    if (!Array.isArray(l) || !l.length || l.some((s) => !Array.isArray(s) || s.length !== 2 || s.some((t) => !String(t || '').trim()))) {
      warn(`${id}: every step must be ['what to do', 'why']; left out`);
      continue;
    }
    out.set(id, { jawab: x.jawab === undefined ? '' : String(x.jawab).trim(), langkah: l.map((s) => s.map(String)) });
  }
  return out;
}

// a letter stays a capital letter, as in normalize() of the pages; the rest as in answers.js
const kanon = (jawab) => (/^[A-E]$/.test(jawab) ? jawab : Jawab.canon(jawab));

// what a session needs of one problem. render: TeX of one line -> HTML
async function soal(p, tulis, render) {
  const x = tulis.get(p.meta.id);
  const pilihan = (p.statementHtml.match(/class="choice"/g) || []).length;
  return {
    id: p.meta.id, l: (p.meta.sumber || {}).label || p.meta.id, b: p.klas.bintang || 0,
    h: p.statementHtml, ...(p.englishHtml ? { en: p.englishHtml } : {}),
    a: x && x.jawab ? await cry.sha256Hex(`${p.pageId}|${kanon(x.jawab)}`) : p.answerHash || '',
    ...(x && /^[A-E]$/.test(x.jawab) && pilihan > 1 ? { p: pilihan } : {}),
    s: x ? x.langkah.map((s) => s.map(render)) : [],
    ...(p.solutionEnc && p.solutionEnc.ct ? { sol: { ...(p.soalEnc ? {} : { id: p.pageId }), ...p.solutionEnc } } : {}),
  };
}

// Files of all weeks; every week gets `berkas`, its address from rencana/, and `buka`.
// materi(week) -> [{ t, h }], links to chapters of the book
async function susun({ rencana, tulis, render, key, gratis, kunciGratis = null, materi = () => [] }) {
  const files = [];
  for (const r of rencana) for (const [i, m] of r.minggu.entries()) {
    const id = `${r.id}-${i + 1}`;
    const isi = JSON.stringify({ judul: m.judul, fokus: m.fokus, materi: materi(r, m), soal: await Promise.all(m.soal.map((p) => soal(p, tulis, render))) }).replace(/\{\{ROOT\}\}/g, '../');
    m.buka = i < gratis;
    m.tertulis = m.soal.filter((p) => tulis.has(p.meta.id)).length;
    // solutions are encrypted anew by every build, so the name changes with every build, like they do
    // a free week opens like one problem of the bank (soal_buka), so that it cannot be collected in bulk
    const data = m.buka ? (kunciGratis ? JSON.stringify(await kunciGratis(`langkah-${id}`, isi)) : isi) : JSON.stringify({ id: `langkah:${id}`, ...(await cry.encryptText(key, isi, `langkah:${id}`)) });
    m.berkas = `isi/${id}.${createHash('sha256').update(data).digest('hex').slice(0, 10)}.json`;
    files.push({ rel: `rencana/${m.berkas}`, data });
  }
  return files;
}

module.exports = { config, kunci, baca, kanon, susun };

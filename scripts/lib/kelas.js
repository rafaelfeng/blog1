// Paid book classes (site.yml -> jual), verified by hand.
//
//   Kelas 2 (siswa): materials, problems and hints of every chapter, and the student PDF.
//   Kelas 1 (guru):  everything in Kelas 2, plus answers, solutions and the teacher PDF.
//
// The site stays static. When jual.aktif is true, the paid parts of every chapter that
// is not in jual.gratis are encrypted at build time and published next to the pages:
//
//   kelas/<buku>/<bab>/materi.<hash>.json    chapter materials              key K2
//   kelas/<buku>/<bab>/latihan.<hash>.json   problem statements and hints   key K2
//   (solutions)                as before, in the problem pages key K1 (the teacher key)
//   <buku>/pdf/buku-siswa.pdf.enc                              key K2
//   <buku>/pdf/buku-guru.pdf.enc                               key K1
//
// The hash changes only with the text or the key, so browsers keep these files (src/sw.js).
//
// Each account (content/akun/pembeli.yml, made in the editor, and the TEACHERS secret)
// gets the keys of its class wrapped with its password; see scripts/lib/akun.js.
// Every book has its own keys and its own price. The first book (BUKU_LAMA) uses the keys k1 and
// k2 as they are, because accounts and orders from before there were several books belong to it;
// the keys of the other books are derived from `induk`, which no account ever gets (kunciBuku).
// A book's book.yml can set `harga: {1: .., 2: ..}`, `gratis: [chapter slugs]` and `jual: false`
// (the whole book is free); what it leaves out comes from site.yml.
// The public pages keep the structure (chapter list, section titles, problem numbers,
// levels, sources) with placeholders that src/assets/js/kelas.js fills in after login.
'use strict';

const { createHash, createHmac } = require('crypto');
const cry = require('./crypto');

// also in supabase/skema.sql and src/assets/js/akun.js
const BUKU_LAMA = 'osn-sma';

const NAMA = { 1: 'Kelas 1', 2: 'Kelas 2' };

function config(site) {
  const j = site.jual || {};
  const harga = j.harga || {};
  return {
    aktif: !!j.aktif,
    gratis: new Set([].concat(j.gratis || [])),
    harga: { 1: Number(harga[1] || harga.kelas1 || 0), 2: Number(harga[2] || harga.kelas2 || 0) },
    rekening: j.rekening || {},
    whatsapp: waNumber(j.whatsapp),
  };
}

// price and free chapters of one book
function configBuku(site, meta) {
  const s = config(site);
  const h = meta.harga || {};
  return {
    aktif: s.aktif && meta.jual !== false,
    gratis: meta.gratis ? new Set([].concat(meta.gratis)) : s.gratis,
    harga: { 1: Number(h[1] || s.harga[1]), 2: Number(h[2] || s.harga[2]) },
  };
}

// { k1, k2 } of a book. keys: the content keys of the site (crypto.js makeContentKey); the same
// derivation is in supabase/skema.sql (situs.kunci_buku)
async function kunciBuku(slug, keys) {
  if (slug === BUKU_LAMA) return { k1: keys.k1, k2: keys.k2 };
  if (!keys.induk) throw new Error(`book "${slug}": the server has no key for more than one book. Run supabase/skema.sql again (docs/server.md).`);
  const turun = (n) => cry.makeContentKey(createHash('sha256').update(`${keys.induk}:${n}:${slug}`).digest('base64'));
  return { k1: await turun('k1'), k2: await turun('k2') };
}

// "085959651193" or "6285959651193" -> "6285959651193" (for wa.me links)
function waNumber(s) {
  const d = String(s || '').replace(/\D/g, '');
  return d.startsWith('0') ? `62${d.slice(1)}` : d;
}

// placeholder shown until (and unless) the reader's class allows the content
function lock(kelas, src, opts = {}) {
  const attrs = [`data-kelas="${kelas}"`, `data-buku="${opts.buku}"`, `data-src="${src}"`];
  if (opts.key) attrs.push(`data-key="${opts.key}"`);
  if (opts.field) attrs.push(`data-field="${opts.field}"`);
  const what = opts.what || 'Isi ini';
  if (opts.server) return `<div class="kunci-kelas" ${attrs.join(' ')}><p><strong>${what} untuk anggota buku (${NAMA[kelas]}${kelas > 1 ? ' atau Kelas 1' : ''}).</strong> <span class="kunci-aksi"><a href="{{ROOT}}${opts.beli}">Lihat keanggotaan</a><span data-lock-out> · <a href="{{ROOT}}login.html" data-login-return>Masuk</a></span></span></p></div>`;
  return `<div class="kunci-kelas" ${attrs.join(' ')}><p><strong>${what} untuk pemilik buku (${NAMA[kelas]}${kelas > 1 ? ' atau Kelas 1' : ''}).</strong> <span class="kunci-aksi"><a href="{{ROOT}}${opts.beli}">Beli</a><span data-lock-out> · <a href="{{ROOT}}login.html" data-login-return>Masuk</a></span></span></p></div>`;
}

// Called per book before solutions are encrypted. Replaces paid content with placeholders
// and returns the encrypted files to publish ([{ rel, data }]), or null when selling is off.
async function splitBook(book, site, k2, encryptText) {
  const cfg = book.jual;
  if (!cfg.aktif) return null;
  const umum = { buku: book.slug, beli: urlBeli(site, book.slug), server: !!site.server };
  const files = [];
  // nama: address without the hash; returns the address of the file. The hash is made with the
  // key, so it tells nobody what the text is.
  const put = async (nama, value) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    const rel = `${nama}.${createHmac('sha256', k2.raw).update(`z1:${text}`).digest('hex').slice(0, 10)}.json`;
    files.push({ rel, data: JSON.stringify({ id: rel, ...(await encryptText(k2, text, rel)) }) });
    return rel;
  };
  for (const part of book.parts) for (const c of part.chapters) {
    c.materiFull = c.materiHtml || '';
    if (cfg.gratis.has(c.slug)) continue;
    c.paid = true;
    if (c.materiHtml) {
      const rel = await put(`kelas/${book.slug}/${c.slug}/materi`, c.materiHtml);
      c.materiHtml = lock(2, rel, { ...umum, what: 'Materi bab ini' });
    }
    if (!c.problems.length) continue;
    const rel = await put(`kelas/${book.slug}/${c.slug}/latihan`, Object.fromEntries(c.problems.map((p) => [p.slug, { statement: p.statementHtml, hints: p.hintsHtml }])));
    for (const p of c.problems) {
      p.paid = true;
      p.hintCount = p.hintsHtml.length;
      p.paidSrc = rel;
      p.statementHtml = lock(2, rel, { key: p.slug, field: 'statement', what: 'Soal ini', ...umum });
      p.hintsHtml = [];
      p.answers = []; // the answer check would leak short answers (Kelas 1 content)
    }
  }
  return files;
}

// Addresses of the pages about a book. With one book they are buku.html and beli.html; with more,
// those two list every book and each book has its own pages.
const urlBuku = (site, slug) => (site.banyakBuku ? `buku-${slug}.html` : 'buku.html');
const urlBeli = (site, slug) => (site.banyakBuku ? `beli-${slug}.html` : 'beli.html');

// PDF editions and the key that opens them
const PDF_KELAS = { 'buku-guru.pdf': 1, 'buku-siswa.pdf': 2 };

module.exports = { BUKU_LAMA, config, configBuku, kunciBuku, urlBuku, urlBeli, lock, splitBook, waNumber, PDF_KELAS, NAMA };

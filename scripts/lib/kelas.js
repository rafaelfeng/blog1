// Paid book classes (site.yml -> jual), verified by hand.
//
//   Kelas 2 (siswa): materials, problems and hints of every chapter, and the student PDF.
//   Kelas 1 (guru):  everything in Kelas 2, plus answers, solutions and the teacher PDF.
//
// The site stays static. When jual.aktif is true, the paid parts of every chapter that
// is not in jual.gratis are encrypted at build time and published next to the pages:
//
//   kelas/<bab>/materi.json    chapter materials              key K2
//   kelas/<bab>/latihan.json   problem statements and hints   key K2
//   (solutions)                as before, in the problem pages key K1 (the teacher key)
//   <buku>/pdf/buku-siswa.pdf.enc                              key K2
//   <buku>/pdf/buku-guru.pdf.enc                               key K1
//
// Each account (content/akun/pembeli.yml, made in the editor, and the TEACHERS secret)
// gets the keys of its class wrapped with its password; see scripts/lib/akun.js.
// The public pages keep the structure (chapter list, section titles, problem numbers,
// levels, sources) with placeholders that src/assets/js/kelas.js fills in after login.
'use strict';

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

// "085959651193" or "6285959651193" -> "6285959651193" (for wa.me links)
function waNumber(s) {
  const d = String(s || '').replace(/\D/g, '');
  return d.startsWith('0') ? `62${d.slice(1)}` : d;
}

// placeholder shown until (and unless) the reader's class allows the content
function lock(kelas, src, opts = {}) {
  const attrs = [`data-kelas="${kelas}"`, `data-src="${src}"`];
  if (opts.key) attrs.push(`data-key="${opts.key}"`);
  if (opts.field) attrs.push(`data-field="${opts.field}"`);
  const what = opts.what || 'Isi ini';
  if (opts.server) return `<div class="kunci-kelas" ${attrs.join(' ')}><p><strong>${what} untuk anggota buku (${NAMA[kelas]}${kelas > 1 ? ' atau Kelas 1' : ''}).</strong> <a href="{{ROOT}}beli.html">Lihat keanggotaan</a> · <a href="{{ROOT}}login.html" data-login-return>Masuk</a></p></div>`;
  return `<div class="kunci-kelas" ${attrs.join(' ')}><p><strong>${what} untuk pemilik buku (${NAMA[kelas]}${kelas > 1 ? ' atau Kelas 1' : ''}).</strong> <a href="{{ROOT}}beli.html">Beli</a> · <a href="{{ROOT}}login.html" data-login-return>Masuk</a></p></div>`;
}

// Called per book before solutions are encrypted. Replaces paid content with placeholders
// and returns the encrypted files to publish ([{ rel, data }]), or null when selling is off.
async function splitBook(book, site, k2, encryptText) {
  const cfg = config(site);
  if (!cfg.aktif) return null;
  const files = [];
  const put = async (rel, value) => {
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    files.push({ rel, data: JSON.stringify({ id: rel, ...(await encryptText(k2, text, rel)) }) });
  };
  for (const part of book.parts) for (const c of part.chapters) {
    c.materiFull = c.materiHtml || '';
    if (cfg.gratis.has(c.slug)) continue;
    c.paid = true;
    if (c.materiHtml) {
      const rel = `kelas/${book.slug}/${c.slug}/materi.json`;
      await put(rel, c.materiHtml);
      c.materiHtml = lock(2, rel, { what: 'Materi bab ini', server: !!site.server });
    }
    const rel = `kelas/${book.slug}/${c.slug}/latihan.json`;
    const latihan = {};
    for (const p of c.problems) {
      latihan[p.slug] = { statement: p.statementHtml, hints: p.hintsHtml };
      p.paid = true;
      p.hintCount = p.hintsHtml.length;
      p.paidSrc = rel;
      p.statementHtml = lock(2, rel, { key: p.slug, field: 'statement', what: 'Soal ini', server: !!site.server });
      p.hintsHtml = [];
      p.answers = []; // the answer check would leak short answers (Kelas 1 content)
    }
    if (c.problems.length) await put(rel, latihan);
  }
  return files;
}

// PDF editions and the key that opens them
const PDF_KELAS = { 'buku-guru.pdf': 1, 'buku-siswa.pdf': 2 };

module.exports = { config, lock, splitBook, waNumber, PDF_KELAS, NAMA };

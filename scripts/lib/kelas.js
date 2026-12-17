// Paid book classes (site.yml -> jual). When jual.aktif is true, the build moves the
// paid parts of every chapter that is not in jual.gratis out of the public site into
// dist-kelas/, which CI uploads to the private Supabase bucket "buku":
//
//   kelas-3/<bab>/materi.html      chapter materials                      (Kelas 3, 2, 1)
//   kelas-2/<bab>/latihan.json     problem statements and hints           (Kelas 2, 1)
//   kelas-1/<bab>/solusi.json      answers and solutions                  (Kelas 1)
//   kelas-N/pdf/buku-*.pdf         the PDF edition of each class
//
// The public pages keep the structure (chapter list, section titles, problem numbers,
// levels, sources) with placeholders that src/assets/js/kelas.js fills in for a buyer
// whose class allows it (Supabase checks that with the storage policy, see
// supabase/migrations/). With jual.aktif false nothing changes.
'use strict';

const fs = require('fs');
const path = require('path');

const NAMA = { 1: 'Kelas 1', 2: 'Kelas 2', 3: 'Kelas 3' };

function config(site) {
  const j = site.jual || {};
  return {
    aktif: !!j.aktif,
    url: String(j.supabase_url || '').replace(/\/$/, ''),
    anon: String(j.supabase_anon_key || ''),
    gratis: new Set([].concat(j.gratis || [])),
  };
}

// placeholder shown until (and unless) the buyer's class allows the content
function lock(kelas, src, opts = {}) {
  const attrs = [`data-kelas="${kelas}"`, `data-src="${src}"`];
  if (opts.key) attrs.push(`data-key="${opts.key}"`);
  if (opts.field) attrs.push(`data-field="${opts.field}"`);
  const what = opts.what || 'Isi ini';
  return `<div class="kunci-kelas" ${attrs.join(' ')}><p><strong>${what} untuk pemilik ${NAMA[kelas]}${kelas > 1 ? ' ke atas' : ''}.</strong> <a href="{{ROOT}}akun.html" data-akun-link>Masuk atau beli</a></p></div>`;
}

// Called per book before solutions are encrypted. Moves paid content to outDir.
function splitBook(book, site, outDir) {
  const cfg = config(site);
  if (!cfg.aktif) return false;
  const writeOut = (rel, data) => {
    const f = path.join(outDir, rel);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof data === 'string' ? data : JSON.stringify(data));
  };
  for (const part of book.parts) for (const c of part.chapters) {
    c.materiFull = c.materiHtml || '';
    if (cfg.gratis.has(c.slug)) continue;
    c.paid = true;
    if (c.materiHtml) {
      writeOut(`kelas-3/${c.slug}/materi.html`, c.materiHtml);
      c.materiHtml = lock(3, `kelas-3/${c.slug}/materi.html`, { what: 'Materi bab ini' });
    }
    const latihan = {}, solusi = {};
    for (const p of c.problems) {
      latihan[p.slug] = { statement: p.statementHtml, hints: p.hintsHtml };
      if (p.solutionHtml) solusi[p.slug] = p.solutionHtml;
      p.paid = true;
      p.hintCount = p.hintsHtml.length;
      p.statementHtml = lock(2, `kelas-2/${c.slug}/latihan.json`, { key: p.slug, field: 'statement', what: 'Soal ini' });
      p.hintsHtml = [];
      p.solutionPaid = `kelas-1/${c.slug}/solusi.json`;
      p.solutionHtml = '';
      p.answers = []; // the answer check would leak short answers (Kelas 1 content)
    }
    writeOut(`kelas-2/${c.slug}/latihan.json`, latihan);
    writeOut(`kelas-1/${c.slug}/solusi.json`, solusi);
  }
  return true;
}

// PDF editions: siswa -> Kelas 2, guru -> Kelas 1, materi -> Kelas 3
const PDF_KELAS = { 'buku-guru.pdf': 1, 'buku-siswa.pdf': 2, 'buku-materi.pdf': 3 };

module.exports = { config, lock, splitBook, PDF_KELAS, NAMA };

// The forum page, a shell that src/assets/js/forum.js fills in, and what the database has to know
// about the bank for it (docs/diskusi.md).
'use strict';

const { layout } = require('./templates');

const forumPage = ({ site, rel = '../' }) => layout({
  site, rel, title: 'Diskusi', nav: 'diskusi', wide: true, bodyClass: 'forum-page', skrip: ['tulisan.js', 'utas.js', 'forum.js'],
  body: `<link rel="stylesheet" href="${rel}assets/css/diskusi.css">
<link rel="stylesheet" href="${rel}assets/css/forum.css">
<div class="fr" data-forum hidden></div>
<section class="fr-tamu" data-fr-tamu>
  <h1>Diskusi</h1>
  <p>Bahas soal, bagikan cara lain, dan bertanya kepada sesama peserta. Diskusi terbuka untuk anggota, dan akunnya gratis.</p>
  <p class="akun-actions"><a class="btn" href="${rel}daftar.html" data-login-return>Daftar gratis</a> <a class="btn btn-ghost" href="${rel}login.html" data-login-return>Masuk</a></p>
</section>
<script>try { if (JSON.parse(localStorage.getItem('pb.akun') || 'null')) document.querySelector('[data-fr-tamu]').hidden = true; } catch (e) {}</script>
<noscript><p class="fr-tamu">Diskusi memerlukan JavaScript.</p></noscript>`,
});

// { id: [title, [tag]] } of every published problem, for situs.bank_soal. Tags: level, field, contest, topics.
function bankSoal(items, tax, reg) {
  const bidang = new Map(tax.bidang.map((b) => [b.id, b.nama]));
  const topik = new Map(tax.bidang.flatMap((b) => b.topik.map((t) => [t.id, t.nama])));
  const kontes = new Set(reg.map((k) => k.kode));
  return Object.fromEntries(items.map((d) => [d.id, [d.l, [...new Set(
    [d.jj, bidang.get(d.b), kontes.has(d.k) ? d.k : '', ...(d.t || []).slice(0, 2).map((t) => topik.get(t))].filter(Boolean).map((t) => t.split(',')[0].toLowerCase()), // a comma separates tags
  )]]]));
}

module.exports = { forumPage, bankSoal };

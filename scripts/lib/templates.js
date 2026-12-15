// HTML templates for every page type. Interface text is in Indonesian, like the book.
'use strict';

const { escapeHtml: e } = require('./tex');

const LEVEL_NAME = { 1: 'Dasar', 2: 'Menengah', 3: 'Lanjut' };
const LEVEL_HINT = { 1: 'setara OSK', 2: 'setara OSP', 3: 'setara OSN' };

function stars(level) {
  const n = Math.max(1, Math.min(3, Number(level) || 1));
  return `<span class="stars" title="Tingkat ${LEVEL_NAME[n]} (${LEVEL_HINT[n]})" aria-label="Tingkat ${LEVEL_NAME[n]}">${'★'.repeat(n)}<span class="off">${'☆'.repeat(3 - n)}</span></span>`;
}
function typeMark(p) {
  if (p.uraian === true) return '<span class="jenis uraian" title="Soal uraian: jawaban harus dibuktikan lengkap">✒ uraian</span>';
  if (p.uraian === false) return '<span class="jenis isian" title="Soal isian: cukup jawaban akhir">isian</span>';
  return '';
}

function layout({ site, rel, title, body, bodyClass = '', print = false, book = null, wide = false }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}${title === site.title ? '' : ` · ${e(site.title)}`}</title>
<meta name="robots" content="noai, noimageai">
<link rel="stylesheet" href="${rel}assets/katex/katex.min.css">
<link rel="stylesheet" href="${rel}assets/css/site.css">
${print ? `<link rel="stylesheet" href="${rel}assets/css/print-page.css">` : ''}
<link rel="icon" href="${rel}assets/favicon.svg">
</head>
<body class="${bodyClass}${site.protect_content ? ' protect' : ''}" data-root="${rel}" data-site-name="${e(site.organization || site.title)}"${book ? ` data-book="${e(book.slug)}"` : ''}>
${print ? '' : header(site, rel, book)}
${print ? '' : '<div class="print-blocked">Halaman ini tidak dicetak langsung. Gunakan tombol “Cetak / PDF” di situs: halamannya dibuat sebagai gambar dengan tanda air.</div>'}
<main class="${print ? 'print-main' : wide ? 'wide' : 'container'}">
${body}
</main>
${print ? '' : footer(site)}
${print ? `<script src="${rel}assets/vendor/html-to-image.js"></script>
<script src="${rel}assets/js/print-image.js"></script>` : ''}
<script src="${rel}assets/js/app.js"></script>
</body>
</html>
`;
}

function header(site, rel, book) {
  return `<header class="topbar">
  <div class="container topbar-inner">
    <a class="brand" href="${rel}index.html"><span class="brand-mark">∑</span> ${e(site.title)}</a>
    <nav class="topnav">
      ${book ? `<a href="${rel}${book.slug}/index.html">Daftar Bab</a>` : ''}
      <a href="${rel}index.html">Buku</a>
      <a class="teacher-link" href="${rel}login.html" data-login-link>Masuk Guru</a>
      <span class="teacher-badge" hidden data-teacher-badge>Edisi Guru <button type="button" class="linklike" data-logout>Keluar</button></span>
    </nav>
  </div>
</header>`;
}

function footer(site) {
  return `<footer class="footer"><div class="container footer-inner">
    <div><strong>${e(site.title)}</strong><br>© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}. Soal, petunjuk, dan solusi hanya untuk keperluan pelatihan.</div>
    <nav class="footer-links"><a href="{{ROOT}}index.html">Beranda</a><a href="{{ROOT}}login.html">Masuk guru</a></nav>
  </div></footer>`;
}

function levelCounts(problems) {
  const c = { 1: 0, 2: 0, 3: 0 };
  for (const p of problems) c[p.level]++;
  return [1, 2, 3].filter((l) => c[l]).map((l) => `<span class="lvl-count">${stars(l)} ${c[l]}</span>`).join('');
}

// ---------------------------------------------------------------------------

function homePage({ site, books }) {
  const book = books[0];
  if (!book) return layout({ site, rel: '', title: site.title, bodyClass: 'home', body: '<p>Belum ada buku.</p>' });
  const chapters = book.parts.flatMap((p) => p.chapters);
  const totalSoal = chapters.reduce((s, c) => s + c.problems.length, 0);
  const count = (re) => chapters.reduce((s, c) => s + ((c.materiHtml || '').match(re) || []).length, 0);
  const totalContoh = count(/class="thm thm-soal"/g);
  const totalTeorema = count(/class="thm thm-(theorem|lemma|definition|sifat|properti|akibat)"/g);
  const levels = [1, 2, 3].map((l) => chapters.reduce((s, c) => s + c.problems.filter((p) => p.level === l).length, 0));
  const first = chapters[0];
  const pdf = book.pdf || {};
  // a sample problem with a picture, medium level, for the showcase
  const sample = chapters.flatMap((c) => c.problems.map((p) => ({ c, p })))
    .find(({ p }) => p.level === 2 && /<svg/.test(p.statementHtml) && p.source) ||
    { c: first, p: first.problems[0] };
  const fmt = (n) => n.toLocaleString('id-ID');
  const author = site.author || site.organization || '';

  const parts = book.parts.map((part, pi) => `<div class="fp-part">
      <div class="fp-part-head"><span class="fp-part-no">Bagian ${pi + 1}</span><h3>${e(part.title)}</h3></div>
      <ol class="fp-chapters">${part.chapters.map((c) => `<li><a href="${book.slug}/${c.slug}/${c.materiHtml ? 'materi' : 'index'}.html"><span class="fp-ch-no">${c.number}</span><span class="fp-ch-title">${e(c.title)}</span><span class="fp-ch-n">${c.problems.length}</span></a></li>`).join('')}</ol>
    </div>`).join('');

  const features = [
    ['§', 'Materi lengkap', `Teori, ${fmt(totalTeorema)} teorema dan definisi, serta ${fmt(totalContoh)} contoh soal dengan penyelesaian, langsung dari buku.`],
    ['★', 'Latihan bertingkat', `${fmt(totalSoal)} soal dari OSK, OSP, OSN dan kompetisi internasional, ditandai Dasar, Menengah, dan Lanjut.`],
    ['?', 'Petunjuk bertahap', 'Petunjuk dibuka satu per satu, dari dorongan kecil sampai langkah kunci, sehingga siswa tetap berpikir sendiri.'],
    ['✓', 'Solusi untuk guru', 'Jawaban dan penyelesaian lengkap hanya terbuka bagi akun guru, terenkripsi di situs.'],
    ['↧', 'Cetak dan PDF', 'Lembar latihan per bab dicetak dengan tata letak buku, bertanda air dan bernomor unik.'],
    ['↻', 'Terus diperbarui', 'Situs dan PDF dibangun ulang dari sumber LaTeX setiap kali buku diperbarui.'],
  ].map(([icon, t, d]) => `<div class="fp-feature"><span class="fp-icon" aria-hidden="true">${icon}</span><h3>${t}</h3><p>${d}</p></div>`).join('');

  const body = `
  <section class="fp-hero">
    <div class="container fp-hero-inner">
      <div class="fp-hero-text">
        <span class="fp-eyebrow">${e(book.level || '')}</span>
        <h1>${e(book.title)}</h1>
        <p class="fp-lead">Buku modul pelatihan olimpiade matematika yang lengkap dan bisa dipakai langsung: materi per bab, contoh soal, ${fmt(totalSoal)} latihan bertingkat dengan petunjuk, dan solusi untuk guru.</p>
        <div class="fp-cta">
          <a class="btn fp-btn-primary" href="${book.slug}/index.html">Mulai latihan</a>
          ${first.materiHtml ? `<a class="btn fp-btn-light" href="${book.slug}/${first.slug}/materi.html">Baca Bab 1</a>` : ''}
          ${pdf.siswa ? `<a class="fp-link" href="${book.slug}/${pdf.siswa}" download>Unduh PDF edisi siswa ›</a>` : ''}
        </div>
      </div>
      <div class="fp-cover" aria-hidden="true">
        <div class="fp-cover-band"></div>
        <span class="fp-cover-kicker">Modul Pelatihan</span>
        <span class="fp-cover-title">OSN<br>Matematika<br>SMA</span>
        <span class="fp-cover-rule"></span>
        <span class="fp-cover-sub">${e(book.parts.map((p) => p.title).join(' · '))}</span>
        <span class="fp-cover-author">${e(author)}${book.version ? ` · versi ${e(book.version)}` : ''}</span>
      </div>
    </div>
  </section>

  <section class="fp-stats">
    <div class="container fp-stats-inner">
      <div><strong>${book.parts.length}</strong><span>bagian</span></div>
      <div><strong>${chapters.length}</strong><span>bab</span></div>
      <div><strong>${fmt(totalContoh)}</strong><span>contoh soal</span></div>
      <div><strong>${fmt(totalSoal)}</strong><span>soal latihan</span></div>
      <div class="fp-levels"><span>${stars(1)} ${fmt(levels[0])}</span><span>${stars(2)} ${fmt(levels[1])}</span><span>${stars(3)} ${fmt(levels[2])}</span></div>
    </div>
  </section>

  <section class="container fp-section">
    <div class="fp-section-head"><h2>Isi buku</h2><p>Empat bidang olimpiade, ${chapters.length} bab. Angka di kanan adalah banyak soal latihan.</p></div>
    <div class="fp-parts">${parts}</div>
  </section>

  <section class="fp-band">
    <div class="container fp-section">
      <div class="fp-section-head"><h2>Dirancang untuk berlatih</h2><p>Satu sumber untuk siswa yang belajar mandiri dan guru yang membina tim.</p></div>
      <div class="fp-features">${features}</div>
    </div>
  </section>

  <section class="container fp-section fp-showcase">
    <div class="fp-section-head"><h2>Contoh soal</h2><p>Setiap soal punya halaman sendiri dengan petunjuk dan, untuk guru, penyelesaian.</p></div>
    <article class="fp-sample">
      <div class="fp-sample-head"><span class="soal-num"><span class="num">${e(sample.p.number)}</span></span>${stars(sample.p.level)}<span class="fp-sample-ch">Bab ${sample.c.number} · ${e(sample.c.title)}</span></div>
      <div class="fp-sample-body">${withSource(sample.p).replace(/\{\{ROOT\}\}/g, '')}</div>
      <a class="btn btn-ghost" href="${book.slug}/${sample.c.slug}/${sample.p.slug}/index.html">Coba soal ini ›</a>
    </article>
    <ol class="fp-steps">
      <li><span>1</span><div><h3>Baca materinya</h3><p>Pelajari teori dan contoh di tab Materi setiap bab.</p></div></li>
      <li><span>2</span><div><h3>Kerjakan latihannya</h3><p>Mulai dari ${stars(1)} lalu naik ke ${stars(3)}. Tandai soal yang sudah selesai.</p></div></li>
      <li><span>3</span><div><h3>Buka petunjuk bila buntu</h3><p>Satu petunjuk dulu, coba lagi, baru buka berikutnya.</p></div></li>
    </ol>
  </section>

  <section class="fp-closing">
    <div class="container fp-closing-inner">
      <div><h2>Untuk guru dan pembina</h2><p>Masuk sebagai guru untuk membuka semua penyelesaian, mencetak lembar soal dengan solusi, dan mengunduh edisi guru.</p></div>
      <div class="fp-cta"><a class="btn fp-btn-light" href="login.html">Masuk guru</a><a class="fp-link fp-link-light" href="${book.slug}/index.html">Lihat daftar bab ›</a></div>
    </div>
  </section>`;
  return layout({ site, rel: '', title: site.title, bodyClass: 'home front', body, wide: true, book });
}

function bookPage({ site, book }) {
  const rel = '../';
  const parts = book.parts
    .map(
      (part, pi) => `<section class="part">
        ${part.title ? `<h2 class="part-title"><span class="part-label">Bagian ${pi + 1}</span>${e(part.title)}</h2>` : ''}
        <div class="chapter-grid">
          ${part.chapters
            .map(
              (c) => `<a class="chapter-card" href="${c.slug}/index.html">
                <span class="chapter-card-num">${c.number}</span>
                <span class="chapter-card-title">${e(c.title)}</span>
                <span class="chapter-card-meta">${c.problems.length} soal ${levelCounts(c.problems)}</span>
              </a>`,
            )
            .join('')}
        </div>
      </section>`,
    )
    .join('\n');
  const total = book.parts.reduce((s, p) => s + p.chapters.reduce((t, c) => t + c.problems.length, 0), 0);
  return layout({
    site,
    rel,
    book,
    title: book.title,
    bodyClass: 'book',
    body: `<div class="book-banner">
      <div><span class="book-level">${e(book.level || '')}</span><h1>${e(book.title)}</h1><p>${e(book.description || '')}</p></div>
      <div class="book-stats"><strong>${total.toLocaleString('id-ID')}</strong> soal latihan</div>
    </div>
    ${pdfBlock(book)}
    <div class="search-panel">
      <input type="search" class="filter-search" placeholder="Cari soal di seluruh buku (misalnya: OSP 2019, segitiga, modulo)" data-global-search>
      <ol class="search-results" data-search-results hidden></ol>
    </div>
    <div class="legend">${[1, 2, 3].map((l) => `<span>${stars(l)} ${LEVEL_NAME[l]} (${LEVEL_HINT[l]})</span>`).join('')}<span><span class="jenis uraian">✒ uraian</span> jawaban harus dibuktikan</span></div>
    ${parts}`,
  });
}

function pdfBlock(book) {
  const p = book.pdf || {};
  if (!p.siswa && !p.guru) return '';
  return `<div class="pdf-downloads">
      <span class="pdf-label">Buku lengkap (PDF${book.version ? `, versi ${e(book.version)}` : ''})</span>
      ${p.siswa ? `<a class="btn" href="${p.siswa}" download>Unduh Edisi Siswa</a>` : ''}
      ${p.guru ? `<button class="btn btn-teacher teacher-only" hidden data-guru-pdf="${p.guru}" data-aad="pdf:${e(book.slug)}" data-filename="${e(book.slug)}-buku-guru.pdf">Unduh Edisi Guru</button>` : ''}
    </div>`;
}

// "(OSP 2019) Statement..." with the source inside the first paragraph, like the book
function withSource(p) {
  if (!p.source) return p.statementHtml;
  const src = `<strong class="soal-source">(${e(p.source)})</strong> `;
  return p.statementHtml.startsWith('<p>') ? `<p>${src}${p.statementHtml.slice(3)}` : src + p.statementHtml;
}

function problemBlock(p, { link = true, rel = '' } = {}) {
  return `<li class="soal-item prob-row" id="${e(p.slug)}" data-id="${e(p.id)}" data-level="${p.level}" data-jenis="${p.uraian === true ? 'uraian' : p.uraian === false ? 'isian' : ''}">
    <div class="soal-num">
      <span class="num">${e(p.number)}</span>
      ${stars(p.level)}
      ${p.uraian ? '<span class="pen" title="uraian">✒</span>' : ''}
      <span class="solved-mark" title="Sudah dikerjakan">✓</span>
    </div>
    <div class="soal-body protectable">
      ${withSource(p)}
      ${link ? `<div class="soal-links"><a href="${rel}${p.slug}/index.html">${p.hintsHtml.length ? `Petunjuk (${p.hintsHtml.length})` : 'Buka soal'} › </a><a class="teacher-only" hidden href="${rel}${p.slug}/index.html#solusi">Solusi ›</a></div>` : ''}
    </div>
  </li>`;
}

function chapterPage({ site, book, chapter, prev, next }) {
  const rel = '../../';
  return layout({
    site,
    rel,
    book,
    title: `Bab ${chapter.number} ${chapter.title}`,
    bodyClass: 'chapter-page',
    body: `<nav class="crumbs"><a href="${rel}index.html">Buku</a> › <a href="../index.html">${e(book.title)}</a>${chapter.part ? ` › ${e(chapter.part)}` : ''}</nav>
    <header class="bab-head">
      <div class="bab-head-text"><span class="bab-label">BAB</span><h1>${e(chapter.title)}</h1></div>
      <span class="bab-num">${chapter.number}</span>
    </header>
    ${babTabs(chapter, 'latihan')}
    <div class="chapter-tools">
      <h2 class="section-title"><span class="section-num">${chapter.number}</span>Latihan Soal</h2>
      <div class="filters">
        <label>Tingkat <select data-filter-level><option value="">Semua</option><option value="1">★ Dasar</option><option value="2">★★ Menengah</option><option value="3">★★★ Lanjut</option></select></label>
        <label>Jenis <select data-filter-jenis><option value="">Semua</option><option value="isian">Isian</option><option value="uraian">Uraian</option></select></label>
        <a class="btn btn-ghost" href="../print/${chapter.slug}.html">Cetak / PDF</a>
      </div>
    </div>
    <p class="progress-note" data-progress></p>
    <ol class="soal-list">${chapter.problems.map((p) => problemBlock(p, { rel: '' })).join('\n') || '<li class="empty">Belum ada soal.</li>'}</ol>
    <nav class="prevnext">
      ${prev ? `<a href="../${prev.slug}/index.html">‹ Bab ${prev.number} ${e(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="../${next.slug}/index.html">Bab ${next.number} ${e(next.title)} ›</a>` : '<span></span>'}
    </nav>`,
  });
}

function babTabs(chapter, active) {
  if (!chapter.materiHtml) return '';
  return `<nav class="bab-tabs">
      <a href="materi.html"${active === 'materi' ? ' class="active" aria-current="page"' : ''}>Materi</a>
      <a href="index.html"${active === 'latihan' ? ' class="active" aria-current="page"' : ''}>Latihan Soal <span class="count">${chapter.problems.length}</span></a>
    </nav>`;
}

// Chapter materials: theory, theorems, worked examples, figures (everything before the latihan).
function materiPage({ site, book, chapter, prev, next }) {
  const rel = '../../';
  const toc = (chapter.sections || []).map((s) => `<li><a href="#${s.id}"><span class="mat-num">${e(s.num)}</span> ${s.titleHtml}</a></li>`).join('');
  return layout({
    site,
    rel,
    book,
    title: `Materi Bab ${chapter.number} ${chapter.title}`,
    bodyClass: 'chapter-page materi-page',
    body: `<nav class="crumbs"><a href="${rel}index.html">Buku</a> › <a href="../index.html">${e(book.title)}</a>${chapter.part ? ` › ${e(chapter.part)}` : ''}</nav>
    <header class="bab-head">
      <div class="bab-head-text"><span class="bab-label">BAB</span><h1>${e(chapter.title)}</h1></div>
      <span class="bab-num">${chapter.number}</span>
    </header>
    ${babTabs(chapter, 'materi')}
    ${toc ? `<nav class="materi-toc"><span class="materi-toc-label">Isi bab</span><ol>${toc}</ol></nav>` : ''}
    <article class="materi">${chapter.materiHtml}</article>
    <p class="materi-next"><a class="btn" href="index.html">Lanjut ke Latihan Soal (${chapter.problems.length}) ›</a></p>
    <nav class="prevnext">
      ${prev ? `<a href="../${prev.slug}/materi.html">‹ Bab ${prev.number} ${e(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a href="../${next.slug}/materi.html">Bab ${next.number} ${e(next.title)} ›</a>` : '<span></span>'}
    </nav>`,
  });
}

function problemPage({ site, book, chapter, problem, prev, next }) {
  const rel = '../../../';
  const p = problem;
  const hints = p.hintsHtml
    .map((h, k) => `<div class="hint-item" data-hint="${k}" hidden><div class="petunjuk"><span class="petunjuk-label">Petunjuk ${k + 1}.</span> ${h}</div></div>`)
    .join('');
  const answerUi = p.answerHash
    ? `<div class="check" data-answer-hash="${p.answerHash}" data-problem-id="${e(p.id)}" data-mode="${p.hasChoices ? 'choice' : 'input'}">
        ${p.hasChoices ? '' : `<form class="check-form" data-check-form><label>Jawabanmu <input type="text" name="answer" autocomplete="off"></label><button class="btn" type="submit">Periksa</button></form>`}
        <p class="check-result" data-check-result aria-live="polite"></p>
      </div>`
    : '';

  return layout({
    site,
    rel,
    book,
    title: `Soal ${p.number}`,
    bodyClass: 'problem-page',
    body: `<nav class="crumbs"><a href="${rel}index.html">Buku</a> › <a href="../../index.html">${e(book.title)}</a> › <a href="../index.html#${e(p.slug)}">Bab ${chapter.number} ${e(chapter.title)}</a></nav>
    <article class="problem" data-problem="${e(p.id)}">
      <div class="running-head"><span>${e(chapter.number + '. ' + chapter.title)}</span><span>Latihan Soal</span></div>
      <div class="problem-head">
        <h1><span class="num">Soal ${e(p.number)}</span> ${stars(p.level)} ${typeMark(p)}</h1>
        ${p.source ? `<div class="problem-source">${e(p.source)}</div>` : ''}
      </div>
      <div class="soal-statement protectable">${p.statementHtml}</div>
      ${answerUi}
      ${p.hintsHtml.length ? `<section class="hints">
        <div class="hints-head"><h2>Petunjuk</h2><button type="button" class="btn btn-hint" data-next-hint>Buka petunjuk 1 dari ${p.hintsHtml.length}</button></div>
        <p class="hints-note">Coba dulu sendiri. Jika buntu, buka petunjuk pertama; petunjuk berikutnya biasanya lebih kuat.</p>
        <div class="protectable">${hints}</div>
      </section>` : ''}
      <section class="solution-area" id="solusi">
        <h2 class="solusi-title">Solusi</h2>
        <div class="solution-locked" data-solution-locked>
          <p><strong>Solusi hanya untuk guru.</strong> Masuk dengan akun guru untuk melihat jawaban dan penyelesaian lengkap.</p>
          <a class="btn" href="${rel}login.html" data-login-return>Masuk Guru</a>
        </div>
        <div class="solution-content protectable" data-solution hidden></div>
        <script type="application/json" data-solution-payload>${JSON.stringify({ id: p.id, ...p.solutionEnc })}</script>
      </section>
      <div class="problem-actions">
        <button type="button" class="btn btn-ghost" data-mark-done>Tandai sudah dikerjakan</button>
        <a class="btn btn-ghost" href="print.html">Cetak / Simpan PDF</a>
      </div>
      <nav class="prevnext">
        ${prev ? `<a href="${prev.href}">‹ Soal ${e(prev.label)}</a>` : '<span></span>'}
        ${next ? `<a href="${next.href}">Soal ${e(next.label)} ›</a>` : '<span></span>'}
      </nav>
    </article>`,
  });
}

// Printable A4 pages in the book's layout: problems first, then hints, then (teachers) solutions.
function printPage({ site, book, rel, heading, chapterNumber, items, backHref }) {
  const soal = items.map((p) => `<li class="pp-soal">
      <div class="soal-num"><span class="num">${e(p.number)}</span>${stars(p.level)}${p.uraian ? '<span class="pen">✒</span>' : ''}</div>
      <div class="soal-body">${withSource(p)}</div>
    </li>`).join('\n');
  const petunjuk = items.filter((p) => p.hintsHtml.length).map((p) => `<div class="pp-pet">
      <span class="pp-pet-num">${e(p.number)}</span>
      <div>${p.hintsHtml.map((h, k) => `<p>${p.hintsHtml.length > 1 ? `<strong>(${k + 1})</strong> ` : ''}${h}</p>`).join('')}</div>
    </div>`).join('\n');
  const solusi = items.map((p) => `<div class="pp-sol">
      <div class="pp-sol-head"><strong>Soal ${e(p.number)}</strong> ${stars(p.level)}${p.uraian ? ' <span class="pen">✒</span>' : ''}</div>
      <div data-solution></div>
      <script type="application/json" data-solution-payload>${JSON.stringify({ id: p.id, ...p.solutionEnc })}</script>
    </div>`).join('\n');

  return layout({
    site,
    rel,
    book,
    print: true,
    title: `Cetak: ${heading}`,
    bodyClass: 'print-view',
    body: `<div class="print-toolbar no-print">
      <a href="${backHref}">‹ Kembali</a>
      <label><input type="checkbox" data-opt-hints checked> Sertakan petunjuk</label>
      <label data-opt-solutions-wrap hidden><input type="checkbox" data-opt-solutions checked> Sertakan solusi (edisi guru)</label>
      <label>Nama pada tanda air <input type="text" data-print-name maxlength="40" placeholder="misalnya nama sekolah"></label>
      <button type="button" class="btn" data-print>Cetak / Simpan PDF</button>
      <span class="print-tip">Setiap halaman dicetak sebagai gambar dengan tanda air dan nomor cetak (ID) yang unik.</span>
      <span class="print-status" data-print-status hidden></span>
    </div>
    <div class="sheet">
      <div class="pp-running"><span>${e(book.title)}</span><span data-edition>EDISI SISWA</span></div>
      <header class="bab-head">
        <div class="bab-head-text">${chapterNumber ? '<span class="bab-label">BAB</span>' : ''}<h1>${e(heading)}</h1></div>
        ${chapterNumber ? `<span class="bab-num">${chapterNumber}</span>` : ''}
      </header>
      <h2 class="section-title"><span class="section-num">${chapterNumber || '★'}</span>Latihan Soal</h2>
      <ol class="soal-list pp-list">${soal}</ol>
      ${petunjuk ? `<section class="pp-petunjuk" data-print-hints>
        <h2 class="section-title"><span class="section-num">?</span>Petunjuk</h2>
        ${petunjuk}
      </section>` : ''}
      <section class="pp-solusi" data-print-solution hidden>
        <h2 class="section-title"><span class="section-num">✓</span>Solusi Latihan Soal</h2>
        ${solusi}
      </section>
      <footer class="pp-footer">${e(site.organization || site.title)} · <span data-edition>EDISI SISWA</span>${book.version ? ` · VERSI ${e(book.version)}` : ''}</footer>
    </div>`,
  });
}

function loginPage({ site }) {
  return layout({
    site,
    rel: '',
    title: 'Masuk Guru',
    bodyClass: 'login-page',
    body: `<section class="login-card">
      <h1>Masuk Guru</h1>
      <p>Jawaban dan penyelesaian terbuka setelah Anda masuk. Siswa dapat membuka semua soal dan petunjuk tanpa akun.</p>
      <form data-login-form>
        <label>Nama pengguna <input name="username" autocomplete="username" required></label>
        <label>Kata sandi <input name="password" type="password" autocomplete="current-password" required></label>
        <button class="btn" type="submit">Masuk</button>
        <p class="login-msg" data-login-msg aria-live="polite"></p>
      </form>
      <p class="login-note">Akun dibuat oleh admin situs. Anda tetap masuk di tab ini sampai tab ditutup atau Anda keluar.</p>
    </section>`,
  });
}

module.exports = {
  materiPage, homePage, bookPage, chapterPage, problemPage, printPage, loginPage };

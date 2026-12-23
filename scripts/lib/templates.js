// HTML templates for every page type. Interface text is in Indonesian, like the book.
'use strict';

const { escapeHtml: e } = require('./tex');
const { urlBuku, urlBeli } = require('./kelas');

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

// Runs while the page is still being read, before anything is drawn: shows the saved login in
// the header at once, instead of "Masuk" that jumps to the account when the scripts have
// loaded. Must agree with get() and label() in src/assets/js/akun.js.
const SESI_AWAL = `
<script>(function () {
  var a = null;
  try { a = JSON.parse(localStorage.getItem('pb.akun')); } catch (e) {}
  if (!a || a.v !== 2) return;
  function all(s, f) { Array.prototype.forEach.call(document.querySelectorAll(s), f); }
  all('[data-login-link]', function (x) { x.hidden = true; });
  all('[data-teacher-badge]', function (x) { x.hidden = false; });
  all('[data-akun-label]', function (x) { x.textContent = String(a.nama || a.u || 'Akun').trim().split(/\\s+/)[0].slice(0, 14); });
})();</script>`;

// Pages that a visitor without an account may use only for a while (site.yml tamu_menit): the
// problems of the bank and their print pages. Lists of contests and the daily problem stay open.
const terbatas = (bodyClass) => /\b(bank-problem-page|bank-print|lt-print)\b/.test(bodyClass) || (/\bbank-page\b/.test(bodyClass) && !/\bkoleksi-page\b/.test(bodyClass));

// Address and public key of the server, for src/assets/js/server.js
const serverTag = (site) => (site.server ? `<script>window.PB_SERVER = ${JSON.stringify({ url: site.server.url, kunci: site.server.kunci }).replace(/</g, '\\u003c')};</script>` : '');

function layout({ site, rel, title, body, bodyClass = '', print = false, book = null, wide = false, nav = '', skrip = [] }) {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}${title === site.title ? '' : ` · ${e(site.title)}`}</title>
<meta name="robots" content="noai, noimageai">
<link rel="stylesheet" href="${rel}assets/katex/katex.min.css">
<link rel="stylesheet" href="${rel}assets/css/site.css">
<link rel="stylesheet" href="${rel}assets/css/akun.css">
${print ? `<link rel="stylesheet" href="${rel}assets/css/print-page.css">` : ''}
<link rel="icon" href="${rel}assets/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${rel}assets/img/logo-180.png">
<meta name="theme-color" content="#1B1B1B">${site.server && /\b(kontes-page|akun-page|kelola-page)\b/.test(bodyClass) ? `
<link rel="preconnect" href="${e(new URL(site.server.url).origin)}" crossorigin>` : ''}
</head>
<body class="${print ? '' : 'situs '}${bodyClass}${site.protect_content ? ' protect' : ''}" data-root="${rel}" data-site-name="${e(site.organization || site.title)}"${book ? ` data-book="${e(book.slug)}"` : ''}${site.server && site.server.tamu && terbatas(bodyClass) ? ` data-tamu="${site.server.tamu}"` : ''}>
${print ? '' : header(site, rel, book, nav || sectionOf(bodyClass, book)) + SESI_AWAL}
${print ? '' : '<div class="print-blocked">Halaman ini tidak dicetak langsung. Gunakan tombol “Cetak / PDF” di situs: halamannya dibuat sebagai gambar dengan tanda air.</div>'}
<main id="isi" class="${print ? 'print-main' : wide ? 'wide' : 'container'}">
${body}
</main>
${print ? '' : footer(site)}
${print ? `<script src="${rel}assets/vendor/html-to-image.js"></script>
<script src="${rel}assets/js/print-image.js"></script>` : ''}
<script src="${rel}assets/js/tikzjax-loader.js"></script>
<script src="${rel}assets/js/answers.js"></script>
${site.server ? `${serverTag(site)}
<script src="${rel}assets/js/server.js"></script>
` : ''}<script src="${rel}assets/js/akun.js"></script>
<script src="${rel}assets/js/kelas.js"></script>
<script src="${rel}assets/js/app.js"></script>
${site.server ? `<script src="${rel}assets/js/anggota.js"></script>
<script src="${rel}assets/js/belajar-hitung.js"></script>
<script src="${rel}assets/js/belajar.js"></script>` : ''}
${skrip.map((s) => `<script src="${rel}assets/js/${s}"></script>`).join('\n')}
</body>
</html>
`;
}

// the logo: a circle with an inscribed triangle, one vertex marked (also assets/favicon.svg)
const LOGO = `<svg class="brand-logo" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#1B1B1B"/><circle cx="32" cy="33" r="17" fill="none" stroke="#8E8C87" stroke-width="2.4"/><path class="lg-tri" d="M29.05 16.26 L16.59 40.18 L47.01 40.98 Z" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linejoin="round"/><circle class="lg-dot" cx="29.05" cy="16.26" r="4.6" fill="#FFFFFF"/><circle cx="29.05" cy="16.26" r="2" fill="#1B1B1B"/></svg>`;

// Main navigation, the same on every page. nav = the section that the page belongs to
// (koleksi, latihan, harian, kontes, buku); pages without one get it from their body class.
const SECTION_OF = [[/\bkontes-page\b/, 'kontes'], [/\bbank-page\b/, 'koleksi'], [/\b(book|chapter-page|materi-page|beli-page)\b/, 'buku']];
const sectionOf = (bodyClass, book) => (SECTION_OF.find(([re]) => re.test(bodyClass)) || [])[1] || (book ? 'buku' : '');

function header(site, rel, book, nav = '') {
  const jual = site.kelas && site.kelas.aktif;
  const link = (href, text, note = '', attrs = '') => `<a href="${rel}${href}"${attrs}>${e(text)}${note ? `<small>${e(note)}</small>` : ''}</a>`;
  const top = (href, id, text) => `<a class="nav-top" href="${rel}${href}"${nav === id ? ' aria-current="page"' : ''}>${text}</a>`;
  // <details> opens and closes without a script; app.js adds "close on Escape or a click elsewhere"
  const menu = (id, text, inner) => `<details class="nav-menu" name="nav"><summary class="nav-top"${nav === id ? ' aria-current="true"' : ''}>${text}<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></summary><div class="nav-panel">${inner}</div></details>`;
  const koleksi = site.hasBank ? menu('koleksi', 'Koleksi soal', `
        <div>${link('koleksi/index.html', 'Semua kontes', 'Menurut kompetisi, jenjang, dan tahun')}${(site.koleksi || []).map((g) => link(`koleksi/index.html#${encodeURIComponent(g.id)}`, g.nama)).join('')}</div>
        <div>${link('bank/index.html', 'Cari soal', 'Menurut topik dan tingkat kesulitan')}${['SD', 'SMP', 'SMA'].map((j) => link(`koleksi/index.html?jenjang=${j}`, `Jenjang ${j}`)).join('')}</div>`) : '';
  // with accounts: everything to train with in one menu; without: only the practice sets
  const latihan = !site.hasBank ? '' : !site.rencana ? top('bank/latihan/index.html', 'latihan', 'Buat latihan') : menu('latihan', 'Latihan', `
        <div>${link('belajar.html', 'Dasbor belajar', 'Kemajuan dan soal berikutnya untukmu')}${link('rencana/index.html', 'Rencana latihan', '12 minggu untuk SD, SMP, dan SMA')}${link('bank/latihan/index.html', 'Buat latihan', 'Paket soal menurut topik dan tingkat')}${link('simpanan.html', 'Soal tersimpan', 'Soal dan catatan pribadimu')}</div>`);
  // one book: its parts; more books: the list of books, and the parts of the book of this page
  const satu = book ? book.slug : site.banyakBuku ? '' : site.bukuSlug;
  const buku = site.bukuSlug || book ? menu('buku', 'Buku', `
        <div>${site.banyakBuku ? link('buku.html', 'Semua buku') + (site.buku || []).map((b) => link(urlBuku(site, b.slug), b.title)).join('') : link('buku.html', 'Tentang buku', 'Isi, contoh soal, dan edisinya')}${satu ? link(`${satu}/index.html`, 'Daftar bab') + link(`${satu}/latihan.html`, 'Latihan acak dari buku') : ''}${jual ? link('beli.html', site.server ? 'Keanggotaan buku' : 'Beli buku', '', ` data-beli-nav="${site.banyakBuku ? '' : e(site.bukuSlug)}"`) : ''}</div>`) : '';
  return `<header class="topbar">
  <a class="skip-link" href="#isi">Langsung ke isi</a>
  <div class="container topbar-inner">
    <a class="brand" href="${rel}index.html">${LOGO}<span class="brand-text">${e(site.title)}<small>Matematika</small></span></a>
    <button type="button" class="nav-toggle" data-nav-toggle aria-expanded="false" aria-controls="menu-utama">Menu</button>
    <nav class="topnav" id="menu-utama" aria-label="Menu utama">
      ${koleksi}
      ${site.kontes ? top('kontes/index.html', 'kontes', 'Kontes') : ''}
      ${latihan}
      ${site.harian ? top('soal-harian/index.html', 'harian', 'Soal harian') : ''}
      ${site.forum ? top('forum/index.html', 'diskusi', 'Diskusi') : ''}
      ${buku}
      <a class="teacher-link" href="${rel}login.html" data-login-link>Masuk</a>
      ${site.server ? `<a class="teacher-link ag-daftar" href="${rel}daftar.html" data-login-link>Daftar</a>` : ''}
      <span class="teacher-badge" hidden data-teacher-badge><a href="${rel}akun.html" data-akun-label>Akun</a> <button type="button" class="linklike" data-logout>Keluar</button></span>
    </nav>
  </div>
</header>`;
}

function footer(site) {
  const link = (href, text) => `<li><a href="{{ROOT}}${href}">${text}</a></li>`;
  const col = (title, links) => (links.some(Boolean) ? `<div><h2>${title}</h2><ul>${links.filter(Boolean).join('')}</ul></div>` : '');
  const jual = site.kelas && site.kelas.aktif;
  return `<footer class="footer"><div class="container">
    <nav class="footer-cols" aria-label="Peta situs">
      ${col('Koleksi soal', site.hasBank ? [link('koleksi/index.html', 'Semua kontes'), ...(site.koleksi || []).map((g) => link(`koleksi/index.html#${encodeURIComponent(g.id)}`, e(g.nama)))] : [])}
      ${col('Latihan', [site.hasBank && link('bank/index.html', 'Cari soal'), site.rencana && link('rencana/index.html', 'Rencana latihan'), site.hasBank && link('bank/latihan/index.html', 'Buat latihan'), site.harian && link('soal-harian/index.html', 'Soal harian'), site.kontes && link('kontes/index.html', 'Kontes online'), site.forum && link('forum/index.html', 'Diskusi'), site.sewa && link('sewa.html', 'Adakan kontesmu sendiri')])}
      ${col('Buku', site.bukuSlug ? [...(site.banyakBuku ? [link('buku.html', 'Semua buku'), ...(site.buku || []).map((b) => link(urlBuku(site, b.slug), e(b.title)))] : [link('buku.html', 'Tentang buku'), link(`${site.bukuSlug}/index.html`, 'Daftar bab')]), jual && link('beli.html', site.server ? 'Keanggotaan buku' : 'Beli buku')] : [])}
      ${col('Akun', [site.server && link('daftar.html', 'Daftar gratis'), link('login.html', 'Masuk'), link('akun.html', 'Akun saya'), site.rencana && link('belajar.html', 'Dasbor belajar'), site.rencana && link('simpanan.html', 'Soal tersimpan')])}
    </nav>
    <p class="footer-note"><strong>${e(site.title)}</strong><span>© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}. Soal kontes tetap milik penyelenggaranya; sumbernya tercantum di setiap soal.</span></p>
  </div></footer>`;
}

function levelCounts(problems) {
  const c = { 1: 0, 2: 0, 3: 0 };
  for (const p of problems) c[p.level]++;
  return [1, 2, 3].filter((l) => c[l]).map((l) => `<span class="lvl-count">${stars(l)} ${c[l]}</span>`).join('');
}

// ---------------------------------------------------------------------------

// buku.html (or beli.html, with beli) of a site with several books: one card per book
function bookListPage({ site, books, beli = false }) {
  const kartu = books.map((b) => {
    const bab = b.parts.flatMap((p) => p.chapters);
    const soal = bab.reduce((n, c) => n + c.problems.length, 0);
    const href = beli ? urlBeli(site, b.slug) : urlBuku(site, b.slug);
    return `<li><a href="${href}"><img src="${b.sampul}" alt="" width="594" height="844" loading="lazy"><span class="rb-isi"><strong>${e(b.cover.title)}</strong>${b.cover.subtitle ? `<span>${e(b.cover.subtitle)}</span>` : ''}<span class="muted">${bab.length} bab, ${soal.toLocaleString('id-ID')} soal</span><span class="rb-harga">${b.jual.aktif ? `Mulai Rp${Math.min(b.jual.harga[1], b.jual.harga[2]).toLocaleString('id-ID')}` : 'Gratis'}</span></span></a></li>`;
  }).join('');
  const judul = beli ? (site.server ? 'Keanggotaan buku' : 'Beli buku') : 'Buku';
  return layout({
    site, rel: '', title: judul, nav: 'buku', bodyClass: 'tool-page',
    body: `<nav class="crumbs"><a href="index.html">Beranda</a> › ${beli ? '<a href="buku.html">Buku</a> › ' : ''}${judul}</nav>
    <h1>${judul}</h1>
    ${books.length ? `<p class="tool-lead">${beli ? 'Pilih buku yang ingin kamu miliki. Setiap buku dibayar sekali dan terbuka seumur hidup di akunmu.' : 'Setiap buku punya materi, contoh soal, dan latihan yang bisa dikerjakan di situs ini.'}</p>
    <ul class="rb-daftar">${kartu}</ul>` : '<p>Belum ada buku.</p>'}`,
  });
}

// buku.html (or buku-<slug>.html): one book as a part of the site
function bookFeaturePage({ site, book }) {
  const beli = urlBeli(site, book.slug);
  const chapters = book.parts.flatMap((p) => p.chapters);
  const totalSoal = chapters.reduce((s, c) => s + c.problems.length, 0);
  const count = (re) => chapters.reduce((s, c) => s + ((c.materiFull || c.materiHtml || '').match(re) || []).length, 0);
  const totalContoh = count(/class="thm thm-soal"/g);
  const totalTeorema = count(/class="thm thm-(theorem|lemma|definition|sifat|properti|akibat)"/g);
  const levels = [1, 2, 3].map((l) => chapters.reduce((s, c) => s + c.problems.filter((p) => p.level === l).length, 0));
  const first = chapters[0];
  const pdf = book.pdf || {};
  // a sample problem with a picture, medium level, for the showcase
  const sample = chapters.flatMap((c) => c.problems.map((p) => ({ c, p })))
    .find(({ p }) => p.level === 2 && /<svg/.test(p.statementHtml) && p.source) ||
    chapters.filter((c) => !c.paid && c.problems.length).map((c) => ({ c, p: c.problems[0] }))[0] ||
    { c: first, p: first.problems[0] };
  const fmt = (n) => n.toLocaleString('id-ID');
  const author = site.author || site.organization || '';
  const cover = Object.fromEntries(Object.entries(book.cover).map(([k, v]) => [k, String(v)]));

  const parts = book.parts.map((part, pi) => `<div class="fp-part">
      <div class="fp-part-head"><span class="fp-part-no">Bagian ${pi + 1}</span><h3>${e(part.title)}</h3></div>
      <ol class="fp-chapters">${part.chapters.map((c) => `<li><a href="${book.slug}/${c.slug}/${c.materiHtml ? 'materi' : 'index'}.html"><span class="fp-ch-no">${c.number}</span><span class="fp-ch-title">${e(c.title)}</span><span class="fp-ch-n">${c.problems.length}</span></a></li>`).join('')}</ol>
    </div>`).join('');

  const features = [
    ['§', 'Materi lengkap', `Teori, ${fmt(totalTeorema)} teorema dan definisi, serta ${fmt(totalContoh)} contoh soal dengan penyelesaian, langsung dari buku.`],
    ['★', 'Latihan bertingkat', `${fmt(totalSoal)} soal dari OSK, OSP, OSN dan kompetisi internasional, ditandai Dasar, Menengah, dan Lanjut.`],
    ['?', 'Petunjuk bertahap', 'Petunjuk dibuka satu per satu, dari dorongan kecil sampai langkah kunci, sehingga siswa tetap berpikir sendiri.'],
    ['✓', 'Solusi untuk guru', 'Jawaban dan penyelesaian lengkap hanya terbuka bagi akun Kelas 1 (guru), terenkripsi di situs.'],
    ['↧', 'Cetak dan PDF', 'Lembar latihan per bab dicetak dengan tata letak buku, bertanda air dan bernomor unik.'],
    ['⏱', 'Simulasi dan cek jawaban', `Paket soal acak dan simulasi berwaktu. ${fmt(chapters.reduce((s, c) => s + c.problems.filter((p) => p.answerHash).length, 0))} soal isian bisa diperiksa jawabannya langsung.`],
  ].map(([icon, t, d]) => `<div class="fp-feature"><span class="fp-icon" aria-hidden="true">${icon}</span><h3>${t}</h3><p>${d}</p></div>`).join('');

  const body = `
  <section class="fp-hero">
    <div class="latar-hero" aria-hidden="true"><img src="assets/img/latar.svg" alt="" decoding="async"></div>
    <div class="fp-hero-band">
      <div class="container fp-hero-inner">
        <div class="fp-hero-text">
          <h1>${e(cover.title)}</h1>
          <p class="fp-subtitle">${e(cover.subtitle)}</p>
          <p class="fp-byline"><strong>${e(author)}</strong><span>${e(cover.series || '')}</span><span>${e(cover.year || '')}</span></p>
          <p class="fp-lead">Materi per bab, contoh soal, ${fmt(totalSoal)} latihan bertingkat dengan petunjuk, dan solusi untuk guru. Semua dalam satu tempat.</p>
          <div class="fp-cta">
            <a class="btn fp-btn-primary" href="${book.slug}/index.html">Mulai latihan</a>
            ${first.materiHtml ? `<a class="btn fp-btn-light" href="${book.slug}/${first.slug}/materi.html">Baca Bab 1</a>` : ''}
            ${pdf.siswa ? `<a class="fp-link" href="${book.slug}/${pdf.siswa}" download>Unduh PDF edisi siswa ›</a>` : ''}
          </div>
          <form class="fp-search" action="${book.slug}/index.html" method="get" role="search">
            <input type="search" name="q" placeholder="Cari topik, teorema, atau soal: power of a point, OSP 2019, modulo…" aria-label="Cari di buku">
            <button class="btn" type="submit">Cari</button>
          </form>
        </div>
        <img class="fp-cover" src="${book.sampul}" alt="Sampul buku ${e(cover.title)}, ${e(cover.subtitle)}" width="594" height="844">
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
      ${book.jual.aktif
    ? `<div><h2>Miliki bukunya</h2><p>Kelas 2 (siswa, Rp${Number(book.jual.harga[2]).toLocaleString('id-ID')}): semua materi, soal, dan petunjuk. Kelas 1 (guru, Rp${Number(book.jual.harga[1]).toLocaleString('id-ID')}): ditambah jawaban dan penyelesaian lengkap. Sekali bayar, seumur hidup.</p></div>
      <div class="fp-cta"><a class="btn fp-btn-light" href="${beli}">Beli buku</a><a class="fp-link fp-link-light" href="login.html">Sudah punya akun? Masuk ›</a></div>`
    : `<div><h2>Untuk guru dan pembina</h2><p>Masuk sebagai guru untuk membuka semua penyelesaian, mencetak lembar soal dengan solusi, dan mengunduh edisi guru.</p></div>
      <div class="fp-cta"><a class="btn fp-btn-light" href="login.html">Masuk guru</a><a class="fp-link fp-link-light" href="${book.slug}/index.html">Lihat daftar bab ›</a></div>`}
    </div>
  </section>`;
  return layout({ site, rel: '', title: book.cover.title, bodyClass: 'home front', body, wide: true, book });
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
    ${pdfBlock(book, { beli: urlBeli(site, book.slug) })}
    ${toolLinks('../', book, '')}
    <div class="search-panel" id="cari">
      <input type="search" class="filter-search" placeholder="Cari topik, teorema, atau soal (misalnya: power of a point, OSP 2019, modulo, 12.4)" data-global-search aria-label="Cari di seluruh buku">
      <div class="search-filters">
        <select data-search-kind aria-label="Jenis hasil"><option value="">Soal dan materi</option><option value="soal">Hanya soal</option><option value="materi">Hanya materi</option></select>
        <select data-search-level aria-label="Tingkat"><option value="">Semua tingkat</option>${[1, 2, 3].map((l) => `<option value="${l}">${LEVEL_NAME[l]}</option>`).join('')}</select>
        <select data-search-jenis aria-label="Bentuk soal"><option value="">Isian dan uraian</option><option value="isian">Isian</option><option value="auto">Isian dengan cek jawaban</option><option value="uraian">Uraian</option></select>
        <span class="search-count" data-search-count aria-live="polite"></span>
      </div>
      <ol class="search-results" data-search-results hidden></ol>
    </div>
    <div class="legend">${[1, 2, 3].map((l) => `<span>${stars(l)} ${LEVEL_NAME[l]} (${LEVEL_HINT[l]})</span>`).join('')}<span><span class="jenis uraian">✒ uraian</span> jawaban harus dibuktikan</span></div>
    ${parts}`,
  });
}

// Book PDFs. Encrypted editions are opened in the browser after login and stamped with
// the reader's name (src/assets/js/kelas.js).
function pdfButton(src, kelas, aad, file, label, extra = '') {
  return `<button class="btn${kelas === 1 ? ' btn-teacher' : ''}" type="button" data-pdf-src="${e(src)}" data-kelas="${kelas}" data-aad="${e(aad)}" data-filename="${e(file)}"${extra}>${label}</button>`;
}
function pdfBlock(book, { rel = '', beli = '' } = {}) {
  const ver = book.version ? `, versi ${e(book.version)}` : '';
  if (book.pdfPaid && Object.keys(book.pdfPaid).length) {
    const names = { 1: 'Edisi guru (Kelas 1)', 2: 'Edisi siswa (Kelas 2)' };
    return `<div class="pdf-downloads">
      <span class="pdf-label">Buku (PDF${ver})</span>
      ${[2, 1].filter((k) => book.pdfPaid[k]).map((k) => { const x = book.pdfPaid[k]; return pdfButton(`${rel}${x.src}`, k, x.aad, x.file, names[k], ` data-buku="${e(book.slug)}" data-beli="${beli}"`); }).join('')}
      <span class="pdf-label">Diberi nama pemilik saat diunduh.</span>
    </div>`;
  }
  const p = book.pdf || {};
  if (!p.siswa && !p.guru) return '';
  return `<div class="pdf-downloads">
      <span class="pdf-label">Buku lengkap (PDF${ver})</span>
      ${p.siswa ? `<a class="btn" href="${rel}${p.siswa}" download>Unduh Edisi Siswa</a>` : ''}
      ${p.guru ? pdfButton(`${rel}${p.guru}`, 1, `pdf:${book.slug}`, `${book.slug}-buku-guru.pdf`, 'Unduh Edisi Guru', ' data-only-allowed hidden') : ''}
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
    body: `<nav class="crumbs"><a href="${rel}buku.html">Buku</a> › <a href="../index.html">${e(book.title)}</a>${chapter.part ? ` › ${e(chapter.part)}` : ''}</nav>
    <header class="bab-head">
      <div class="bab-head-text"><span class="bab-label">BAB</span><h1>${e(chapter.title)}</h1></div>
      <span class="bab-num">${chapter.number}</span>
    </header>
    ${babTabs(chapter, 'latihan')}
    ${kunciBab(site, book, chapter, rel)}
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

// one invitation on top of a chapter that belongs to the paid book; kelas.js hides it for owners
function kunciBab(site, book, chapter, rel) {
  if (!chapter.paid) return '';
  const contoh = book.parts.flatMap((p) => p.chapters).find((c) => !c.paid);
  return `<aside class="kunci-bab" data-kunci-bab data-buku="${e(book.slug)}">
      <p><strong>Soal bab ini terbuka dengan keanggotaan buku.</strong> Nomor, tingkat, dan sumbernya bisa dilihat semua orang.${contoh ? ` Coba dulu <a href="../${contoh.slug}/index.html">Bab ${contoh.number} ${e(contoh.title)}</a>, gratis.` : ''}</p>
      <p class="akun-actions"><a class="btn" href="${rel}${urlBeli(site, book.slug)}">Lihat keanggotaan</a><a class="btn btn-ghost" href="${rel}login.html" data-login-return data-lock-out>Masuk</a></p>
    </aside>`;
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
    body: `<nav class="crumbs"><a href="${rel}buku.html">Buku</a> › <a href="../index.html">${e(book.title)}</a>${chapter.part ? ` › ${e(chapter.part)}` : ''}</nav>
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
        ${p.hasChoices ? '' : `<form class="check-form" data-check-form><label>Jawabanmu <input type="text" name="answer" autocomplete="off" spellcheck="false" inputmode="text"></label><button class="btn" type="submit">Periksa</button></form>
        <p class="check-help">Tulis jawaban eksak, misalnya <code>12</code>, <code>-3/4</code>, <code>2√3</code> atau <code>2sqrt(3)</code>, <code>(1+sqrt5)/2</code>, <code>2^10</code>. Sudut cukup angkanya saja.</p>`}
        <p class="check-result" data-check-result aria-live="polite"></p>
      </div>`
    : '';

  return layout({
    site,
    rel,
    book,
    title: `Soal ${p.number}`,
    bodyClass: 'problem-page',
    body: `<nav class="crumbs"><a href="${rel}buku.html">Buku</a> › <a href="../../index.html">${e(book.title)}</a> › <a href="../index.html#${e(p.slug)}">Bab ${chapter.number} ${e(chapter.title)}</a></nav>
    <article class="problem" data-problem="${e(p.id)}">
      <div class="running-head"><span>${e(chapter.number + '. ' + chapter.title)}</span><span>Latihan Soal</span></div>
      <div class="problem-head">
        <h1><span class="num">Soal ${e(p.number)}</span> ${stars(p.level)} ${typeMark(p)}</h1>
        ${p.source ? `<div class="problem-source">${e(p.source)}</div>` : ''}
      </div>
      <div class="soal-statement protectable">${p.statementHtml}</div>
      ${answerUi}
      ${p.hintCount && !p.hintsHtml.length ? `<section class="hints" data-paid-hints="${p.hintCount}" hidden>
        <div class="hints-head"><h2>Petunjuk</h2><button type="button" class="btn btn-hint" data-paid-next-hint>Buka petunjuk 1 dari ${p.hintCount}</button></div>
        <div class="protectable" data-paid-hint-list></div>
      </section>` : ''}
      ${p.hintsHtml.length ? `<section class="hints">
        <div class="hints-head"><h2>Petunjuk</h2><button type="button" class="btn btn-hint" data-next-hint>Buka petunjuk 1 dari ${p.hintsHtml.length}</button></div>
        <p class="hints-note">Coba dulu sendiri. Jika buntu, buka petunjuk pertama; petunjuk berikutnya biasanya lebih kuat.</p>
        <div class="protectable">${hints}</div>
      </section>` : ''}
      <section class="solution-area" id="solusi">
        <h2 class="solusi-title">Solusi</h2>
        <div class="solution-locked" data-solution-locked>
          <p><strong>Jawaban dan penyelesaian untuk guru (Kelas 1).</strong> <span data-lock-out>Masuk dengan akun Kelas 1 untuk melihatnya.</span><span data-lock-in="0" hidden>Akunmu belum memiliki buku ini.</span><span data-lock-in="2" hidden>Akunmu Kelas 2: materi, soal, dan petunjuk terbuka; penyelesaian ada di Kelas 1.</span></p>
          <a class="btn" href="${rel}login.html" data-login-return data-lock-out>Masuk</a>${book.jual.aktif ? ` <a class="btn btn-ghost" href="${rel}${urlBeli(site, book.slug)}?kelas=1">Beli Kelas 1</a>` : ''}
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
  const coverInfo = Object.fromEntries(Object.entries(book.cover).map(([k, v]) => [k, String(v)]));
  const soal = items.map((p) => `<li class="pp-soal">
      <div class="soal-num"><span class="num">${e(p.number)}</span>${stars(p.level)}${p.uraian ? '<span class="pen">✒</span>' : ''}</div>
      <div class="soal-body">${withSource(p)}</div>
    </li>`).join('\n');
  const petunjuk = items.filter((p) => p.hintsHtml.length || p.hintCount).map((p) => (p.hintsHtml.length ? `<div class="pp-pet">
      <span class="pp-pet-num">${e(p.number)}</span>
      <div>${p.hintsHtml.map((h, k) => `<p>${p.hintsHtml.length > 1 ? `<strong>(${k + 1})</strong> ` : ''}${h}</p>`).join('')}</div>
    </div>` : `<div class="pp-pet" data-paid-hint-of="${e(p.slug)}" data-src="${e(p.paidSrc)}" hidden>
      <span class="pp-pet-num">${e(p.number)}</span>
      <div data-hint-body></div>
    </div>`)).join('\n');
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
      ${petunjuk ? '<label data-opt-hints-wrap><input type="checkbox" data-opt-hints checked> Sertakan petunjuk</label>' : '<input type="checkbox" data-opt-hints hidden>'}
      <label data-opt-solutions-wrap data-has="${items.some((p) => p.solutionEnc && Object.keys(p.solutionEnc).length) ? 1 : 0}" hidden><input type="checkbox" data-opt-solutions checked> Sertakan solusi</label>
      <label>Nama pada tanda air <input type="text" data-print-name maxlength="40" placeholder="misalnya nama sekolah"></label>
      <button type="button" class="btn" data-print>Cetak / Simpan PDF</button>
      <span class="print-tip">Setiap halaman dicetak sebagai gambar dengan tanda air dan nomor cetak (ID) yang unik.</span>
      <span class="print-status" data-print-status hidden></span>
    </div>
    <template data-print-cover>
      <div class="pp-cover-art" aria-hidden="true"><img src="${rel}assets/img/latar.svg" alt=""></div>
      <div class="pp-cover-band">
        <p class="pp-cover-kicker">${chapterNumber ? `Bab ${chapterNumber} · ` : ''}Latihan Soal</p>
        <h1 class="pp-cover-title">${e(heading)}</h1>
        <p class="pp-cover-sub">${e(coverInfo.title)}${coverInfo.subtitle ? ` · ${e(coverInfo.subtitle)}` : ''}</p>
        <p class="pp-cover-author">${e(site.author || site.organization || '')}</p>
        <p class="pp-cover-meta"><span>${e(coverInfo.series || '')}</span><span>${e(coverInfo.year || '')}</span></p>
        <p class="pp-cover-for" data-cover-name hidden></p>
      </div>
    </template>
    <div class="sheet">
      <div class="pp-running"><span>${e(book.title)}</span><span>${e(heading)}</span></div>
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
      <footer class="pp-footer">${e(site.organization || site.title)}${book.version ? ` · VERSI ${e(book.version)}` : ''}</footer>
    </div>`,
  });
}

function loginPage({ site }) {
  const jual = site.kelas && site.kelas.aktif;
  return layout({
    site,
    rel: '',
    title: 'Masuk',
    bodyClass: 'login-page',
    body: `<section class="login-card">
      <h1>Masuk</h1>
      <p>${site.server ? 'Dengan akun gratis kamu bisa membuka seluruh bank soal, melihat solusinya, dan ikut kontes.' : jual ? 'Untuk pemilik buku (Kelas 1 dan Kelas 2) dan guru. Setelah masuk, isi buku sesuai kelas Anda terbuka di situs ini.' : 'Jawaban dan penyelesaian terbuka setelah Anda masuk dengan akun guru.'}</p>
      <div class="login-sudah" data-login-sudah hidden>
        <p>Anda sudah masuk sebagai <strong data-login-siapa></strong>.</p>
        <p class="akun-actions"><a class="btn" href="akun.html">Buka akun</a><button type="button" class="btn btn-ghost" data-logout>Keluar</button></p>
        <p class="muted">Atau masuk dengan akun lain di bawah.</p>
      </div>
      <script>(function () {
        // already logged in and sent here by another page: go straight back to it
        var a = null, next = new URLSearchParams(location.search).get('next');
        try { a = JSON.parse(localStorage.getItem('pb.akun')); } catch (e) {}
        if (!a || a.v !== 2) return;
        if (next && /^\\/(?![\\/\\\\])/.test(next)) { location.replace(next); return; }
        document.querySelector('[data-login-siapa]').textContent = a.nama || a.u || '';
        document.querySelector('[data-login-sudah]').hidden = false;
      })();</script>
      <form data-login-form method="post" onsubmit="return false">
        <label>${site.server ? 'Email' : 'Nama pengguna'} <input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required></label>
        <label>Kata sandi <span class="pw-wrap"><input name="password" type="password" autocomplete="current-password" required><button type="button" class="pw-toggle" data-pw-toggle aria-label="Tampilkan kata sandi">Lihat</button></span></label>
        <button class="btn" type="submit">Masuk</button>
        <p class="login-msg" data-login-msg aria-live="polite"></p>
      </form>
      ${site.server ? `<p class="akun-actions"><a class="btn btn-ghost" href="daftar.html" data-bawa-next>Daftar gratis</a> <a href="sandi.html">Lupa kata sandi?</a></p>
      <p class="login-note">Guru dan pembeli buku lama bisa tetap masuk dengan nama penggunanya. Kamu tetap masuk di perangkat ini sampai menekan Keluar; di komputer bersama, jangan lupa keluar.</p>` : `<p class="login-note">Akun dibuat oleh admin setelah pembayaran diperiksa${jual ? '. Belum punya? <a href="beli.html">Beli buku</a>' : ''}. Anda tetap masuk di perangkat ini sampai Anda keluar; di komputer bersama, jangan lupa keluar.</p>`}
    </section>`,
  });
}

// ---------------------------------------------------------------------------
// Tools: index of sources, random practice sets and timed mock exams
// ---------------------------------------------------------------------------

// Promotion and order page (site.yml jual). The order goes by WhatsApp with the transfer proof;
// the account is made by hand in the editor (tab Pembeli).
function buyPage({ site, book }) {
  const k = { ...site.kelas, harga: book.jual.harga };
  const chapters = book.parts.flatMap((p) => p.chapters);
  const fmt = (n) => Number(n).toLocaleString('id-ID');
  const totalSoal = chapters.reduce((s, c) => s + c.problems.length, 0);
  const count = (re) => chapters.reduce((s, c) => s + ((c.materiFull || c.materiHtml || '').match(re) || []).length, 0);
  const totalContoh = count(/class="thm thm-soal"/g);
  const withHints = chapters.reduce((s, c) => s + c.problems.filter((p) => p.hintsHtml.length || p.hintCount).length, 0);
  const free = chapters.filter((c) => !c.paid);
  const cover = book.cover;
  const bookName = [cover.title, cover.subtitle].filter(Boolean).join(': ');
  const rek = k.rekening || {};
  const wa = k.whatsapp;
  const waShown = String((site.jual || {}).whatsapp || wa);
  const rp = (n) => `Rp${fmt(n)}`;
  const fitur = {
    2: ['Materi semua bab, teorema, dan contoh soal', `${fmt(totalSoal)} soal latihan bertingkat`, 'Petunjuk bertahap', 'PDF edisi siswa, diberi nama pemilik', 'Cetak lembar latihan per bab'],
    1: ['Semua isi Kelas 2', 'Jawaban dan penyelesaian lengkap', 'PDF edisi guru (dengan penyelesaian)', 'Lembar cetak dengan solusi', 'Cocok untuk pembina dan sekolah'],
  };
  const card = (n, sub, desc, main) => `<label class="beli-card${main ? ' beli-utama' : ''}" data-kartu="${n}">
      <input type="radio" name="kelas" value="${n}" form="beli-form" required>
      ${main ? '<span class="beli-badge">Paling lengkap</span>' : ''}
      <span class="beli-cek" aria-hidden="true">✓</span>
      <span class="beli-nama">Kelas ${n} <small>${sub}</small></span>
      <span class="beli-harga">${rp(k.harga[n])}</span>
      <span class="beli-sekali">sekali bayar · seumur hidup</span>
      <span class="beli-desc">${desc}</span>
      <ul class="beli-fitur">${fitur[n].map((f) => `<li>${f}</li>`).join('')}</ul>
      <span class="btn beli-pilih-btn">Pilih Kelas ${n}</span>
    </label>`;
  const sv = !!site.server; // members order from their own account, so there is no form to fill in
  const steps = sv ? ['Masuk atau daftar', 'Pilih kelas', 'Transfer', 'Buku terbuka'] : ['Pilih kelas', 'Isi data', 'Transfer', 'Terima akun'];
  const config = { slug: book.slug, buku: bookName, harga: k.harga, rekening: rek, whatsapp: wa };
  const body = `<nav class="crumbs"><a href="index.html">Beranda</a> › <a href="${urlBuku(site, book.slug)}">Buku</a> › ${sv ? 'Keanggotaan buku' : 'Beli buku'}</nav>
  <section class="beli-hero">
    <img class="beli-cover" src="${book.sampul}" alt="Sampul buku" width="297" height="422">
    <div>
      <p class="beli-kicker">Buku digital · akses seumur hidup</p>
      <h1>${e(cover.title)}</h1>
      <p class="fp-subtitle">${e(cover.subtitle || '')}</p>
      <ul class="beli-stat">
        <li><strong>${chapters.length}</strong> bab materi</li>
        <li><strong>${fmt(totalContoh)}</strong> contoh soal</li>
        <li><strong>${fmt(totalSoal)}</strong> soal latihan</li>
        <li><strong>${fmt(withHints)}</strong> dengan petunjuk</li>
      </ul>
      <p class="tool-lead">Karya ${e(site.author || '')}. Soal dari OSK, OSP, OSN, dan kompetisi internasional, dibaca langsung di situs ini dengan fitur latihannya, dan diunduh sebagai PDF bernama Anda. Termasuk semua pembaruan buku.</p>
      <p class="beli-hero-cta"><a class="btn" href="#pilih">Pilih kelas</a>${free.length ? ` <span>Coba dulu gratis: ${free.map((c) => `<a href="${book.slug}/${c.slug}/${c.materiHtml ? 'materi' : 'index'}.html">Bab ${c.number} ${e(c.title)}</a>`).join(', ')}</span>` : ''}</p>
    </div>
  </section>

  <div class="beli-sudah" data-beli-sudah data-akun-segar hidden></div>

  <ol class="beli-langkah" data-langkah>${steps.map((t, i) => `<li${i === 0 ? ' class="aktif"' : ''}><span>${i + 1}</span>${t}</li>`).join('')}</ol>

  <section class="beli-kelas" id="pilih" aria-label="Pilih kelas">
    ${card(2, 'siswa', 'Untuk belajar mandiri: semua materi, soal, dan petunjuk.', false)}
    ${card(1, 'guru dan pembina', 'Semua isi Kelas 2, ditambah jawaban dan penyelesaian lengkap.', true)}
  </section>

  <div class="beli-grid" id="data">
    ${sv ? `<form class="beli-form" id="beli-form" data-pesan-form novalidate>
      <h2>Akunmu</h2>
      <div data-pesan-akun><p>Memeriksa akun…</p></div>
      <p class="beli-err" data-pesan-err role="alert" hidden></p>
      <button class="btn beli-lanjut" type="submit" data-pesan-kirim hidden>Lanjut ke pembayaran</button>
    </form>` : `<form class="beli-form" id="beli-form" data-beli-form novalidate>
      <h2>Data pembeli</h2>
      <p class="muted">Nama, sekolah, dan email dicetak pada setiap halaman PDF Anda. Data hanya dipakai untuk akun ini dan tersimpan di perangkat ini sampai pesanan dikirim.</p>
      <p class="beli-err" data-err-kelas hidden>Pilih Kelas 1 atau Kelas 2 di atas.</p>
      <div class="beli-dua">
        <label>Nama lengkap <input name="nama" required autocomplete="name" placeholder="sesuai yang ingin dicetak"><small class="beli-err" hidden>Isi nama lengkap.</small></label>
        <label>Saya <select name="peran"><option>Siswa</option><option>Guru / pembina</option><option>Orang tua</option><option>Lainnya</option></select></label>
      </div>
      <div class="beli-dua">
        <label>Email <input name="email" type="email" required autocomplete="email" placeholder="nama@contoh.com"><small class="beli-err" hidden>Email belum benar.</small></label>
        <label>No. WhatsApp <input name="wa" type="tel" required autocomplete="tel" inputmode="tel" placeholder="08…"><small class="beli-err" hidden>Nomor WhatsApp belum benar (contoh 0812xxxxxxx).</small></label>
      </div>
      <div class="beli-dua">
        <label>Sekolah / lembaga <input name="sekolah" required autocomplete="organization"><small class="beli-err" hidden>Isi sekolah atau lembaga.</small></label>
        <label>Kota / provinsi <input name="kota" required autocomplete="address-level2"><small class="beli-err" hidden>Isi kota atau provinsi.</small></label>
      </div>
      <label>Catatan (tidak wajib) <textarea name="catatan" rows="2" placeholder="misalnya: nama pengguna yang diinginkan"></textarea></label>
      <button class="btn beli-lanjut" type="submit">Lanjut ke pembayaran</button>
    </form>`}

    <aside class="beli-ringkas" data-ringkas>
      <h2>Ringkasan</h2>
      <p class="beli-r-kelas" data-r-kelas>Belum memilih kelas</p>
      <p class="beli-r-harga" data-r-harga>–</p>
      <dl>
        <dt>Bank</dt><dd>${e(rek.bank || '')}</dd>
        <dt>No. rekening</dt><dd><strong>${e(rek.nomor || '')}</strong> <button type="button" class="beli-salin" data-salin="${e(rek.nomor || '')}">Salin</button></dd>
        <dt>Atas nama</dt><dd>${e(rek.nama || '')}</dd>
      </dl>
      <p class="muted">${sv ? 'Buku terbuka di akunmu setelah pembayaran diperiksa' : `Akun dikirim lewat WhatsApp ${e(waShown)} setelah pembayaran diperiksa`}, biasanya dalam 1×24 jam.</p>
    </aside>
  </div>

  <section class="beli-hasil" id="bayar" data-beli-hasil hidden>
    <h2>Transfer, lalu kirim bukti</h2>
    <div class="beli-bayar">
      <div class="beli-bayar-kotak">
        <span class="muted">Jumlah transfer</span>
        <strong class="beli-besar" data-beli-harga></strong>
        <button type="button" class="beli-salin" data-salin-harga>Salin jumlah</button>
      </div>
      <div class="beli-bayar-kotak">
        <span class="muted">${e(rek.bank || '')} a.n. ${e(rek.nama || '')}</span>
        <strong class="beli-besar">${e(rek.nomor || '')}</strong>
        <button type="button" class="beli-salin" data-salin="${e(rek.nomor || '')}">Salin nomor rekening</button>
      </div>
    </div>
    <ol class="beli-lalu">
      <li>Transfer sesuai jumlah di atas.</li>
      <li>Tekan <strong>Kirim lewat WhatsApp</strong>. Pesan berisi data Anda sudah terisi; lampirkan foto bukti transfer lalu kirim.</li>
      ${sv ? '<li>Setelah diperiksa, buku terbuka di akunmu. Tidak perlu akun baru; cukup buka lagi situs ini.</li>' : `<li>Setelah diperiksa, nama pengguna dan kata sandi dikirim ke WhatsApp Anda. Masuk di halaman <a href="login.html">Masuk</a>.</li>`}
    </ol>
    <p class="beli-aksi"><a class="btn beli-wa" data-beli-wa href="https://wa.me/${e(wa)}" target="_blank" rel="noopener">Kirim lewat WhatsApp</a>
      <button type="button" class="btn btn-ghost" data-salin-pesan>Salin pesan</button>
      <button type="button" class="linklike" data-ubah>Ubah data</button></p>
    <p class="muted">WhatsApp tidak terbuka? Salin pesannya dan kirim ke ${e(waShown)}.</p>
  </section>

  <section class="beli-faq">
    <h2>Pertanyaan umum</h2>
    ${sv ? '<details><summary>Berapa lama sampai buku terbuka?</summary><p>Setelah pembayaran diperiksa, biasanya dalam 1×24 jam. Bank soal, solusinya, dan kontes sudah terbuka gratis sejak kamu mendaftar.</p></details>' : '<details><summary>Berapa lama sampai akun saya aktif?</summary><p>Akun dibuat setelah pembayaran diperiksa, biasanya dalam 1×24 jam. Nama pengguna dan kata sandi dikirim lewat WhatsApp.</p></details>'}
    <details><summary>Bisa dipakai di HP dan laptop?</summary><p>Bisa. Masuk dengan akun yang sama di perangkat mana pun; Anda tetap masuk sampai menekan Keluar.</p></details>
    <details><summary>Apakah pembaruan buku ikut?</summary><p>Ya. Pembelian sekali berlaku seumur hidup, termasuk bab dan soal baru. PDF terbaru selalu bisa diunduh ulang dari halaman Akun.</p></details>
    <details><summary>Lupa kata sandi?</summary><p>Kirim pesan WhatsApp ke ${e(waShown)}; kami buatkan kata sandi baru.</p></details>
    <details><summary>Sudah Kelas 2, ingin naik ke Kelas 1?</summary><p>Hubungi kami lewat WhatsApp ${e(waShown)} dengan ${sv ? 'email akun Anda' : 'nama pengguna Anda'}.</p></details>
  </section>
  <script type="application/json" data-beli-config>${JSON.stringify(config).replace(/</g, '\\u003c')}</script>`;
  return layout({ site, rel: '', title: sv ? 'Keanggotaan buku' : 'Beli buku', bodyClass: 'tool-page beli-page', body });
}

function toolLinks(rel, book, active) {
  const items = [
    ['latihan.html', 'Latihan acak dan simulasi', 'latihan'],
    ['sumber.html', 'Indeks sumber soal', 'sumber'],
  ];
  return `<nav class="tool-links">${items.map(([h, t, k]) => `<a href="${rel}${book.slug}/${h}"${k === active ? ' class="active"' : ''}>${t}</a>`).join('')}</nav>`;
}

// "KTOM Oktober 2020" -> { name: 'KTOM', year: '2020' }
function splitSource(src) {
  const m = /^(.*?)\s*\b((?:19|20)\d\d)(?:\s*\/\s*(?:19|20)?\d\d)?\b(.*)$/.exec(src);
  let name = m ? (m[1] + ' ' + m[3]).trim() : src.trim();
  const year = m ? m[2] : '';
  name = name.replace(/\s+/g, ' ').replace(/[,;:\-–]+$/, '').trim();
  if (/^KTOM\b/.test(name)) name = 'KTOM';
  if (/^AIME\b/.test(name)) name = 'AIME';
  if (/^AMC\s*1[02]/.test(name)) name = name.replace(/^(AMC\s*1[02]).*/, '$1');
  if (/^OSN-?K$|^KSN-?K$/.test(name)) name = 'OSK';
  if (/^Modifikasi\s+/.test(name)) name = name.replace(/^Modifikasi\s+/, '');
  return { name: name || src, year };
}

function sourcePage({ site, book }) {
  const rel = '../';
  const groups = new Map();
  let without = 0;
  for (const part of book.parts) for (const c of part.chapters) for (const p of c.problems) {
    if (!p.source) { without++; continue; }
    const { name, year } = splitSource(p.source);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ p, c, year });
  }
  const list = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const anchor = (n) => 'src-' + n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const toc = list.map(([n, xs]) => `<a href="#${anchor(n)}">${e(n)} <span>${xs.length}</span></a>`).join('');
  const body = list.map(([n, xs]) => {
    xs.sort((a, b) => (b.year || '0').localeCompare(a.year || '0') || a.c.number - b.c.number || a.p.number.localeCompare(b.p.number, undefined, { numeric: true }));
    const rows = xs.map(({ p, c }) => `<li><a href="${c.slug}/${p.slug}/index.html"><span class="src-num">${e(p.number)}</span><span class="src-name">${e(p.source)}</span><span class="src-ch">${e(c.title)}</span><span class="src-lv">${stars(p.level)}${p.uraian ? ' <span class="jenis uraian">uraian</span>' : ''}</span></a></li>`).join('');
    return `<section class="src-group" id="${anchor(n)}"><h2>${e(n)} <span class="src-count">${xs.length} soal</span></h2><ol class="src-list">${rows}</ol></section>`;
  }).join('');
  return layout({
    site, rel, book, title: 'Indeks sumber soal', bodyClass: 'tool-page',
    body: `<nav class="crumbs"><a href="${rel}buku.html">Buku</a> › <a href="index.html">${e(book.title)}</a> › Indeks sumber</nav>
    <h1>Indeks sumber soal</h1>
    <p class="tool-lead">Soal latihan dikelompokkan menurut kompetisi asalnya, tahun terbaru lebih dulu. ${without} soal tanpa keterangan sumber tidak tercantum di sini.</p>
    ${toolLinks(rel, book, 'sumber')}
    <div class="src-toc">${toc}</div>
    ${body}`,
  });
}

function practicePage({ site, book }) {
  const rel = '../';
  const parts = book.parts.map((part, pi) => `<fieldset class="pk-part"><legend><label><input type="checkbox" data-pk-part="${pi}" checked> ${e(part.title)}</label></legend>
    ${part.chapters.map((c) => `<label class="pk-ch"><input type="checkbox" name="ch" value="${e(c.slug)}" data-part="${pi}" checked> ${c.number}. ${e(c.title)}</label>`).join('')}
  </fieldset>`).join('');
  return layout({
    site, rel, book, title: 'Latihan acak dan simulasi', bodyClass: 'tool-page',
    body: `<nav class="crumbs"><a href="${rel}buku.html">Buku</a> › <a href="index.html">${e(book.title)}</a> › Latihan acak</nav>
    <h1>Latihan acak dan simulasi</h1>
    <p class="tool-lead">Buat paket soal acak dari bab yang dipilih. <strong>Paket latihan</strong> berisi soal isian dan uraian dengan tautan ke petunjuknya. <strong>Simulasi</strong> hanya memakai soal isian yang jawabannya bisa diperiksa otomatis, dengan batas waktu dan nilai di akhir.</p>
    ${toolLinks(rel, book, 'latihan')}
    <form class="pk-form" data-pk-form>
      <div class="pk-row">
        <label>Mode <select name="mode"><option value="paket">Paket latihan</option><option value="simulasi">Simulasi (berwaktu, dinilai)</option></select></label>
        <label>Jumlah soal <select name="n"><option>5</option><option selected>10</option><option>15</option><option>20</option><option>30</option></select></label>
        <label data-pk-time>Waktu (menit) <select name="t"><option>30</option><option selected>60</option><option>90</option><option>120</option><option>150</option></select></label>
        <span class="pk-levels">Tingkat ${[1, 2, 3].map((l) => `<label><input type="checkbox" name="l" value="${l}"${l < 3 ? ' checked' : ''}> ${stars(l)} ${LEVEL_NAME[l]}</label>`).join('')}</span>
      </div>
      <details class="pk-chapters"><summary>Bab yang dipakai <span data-pk-chcount></span></summary><div class="pk-parts">${parts}</div></details>
      <div class="pk-row"><button class="btn" type="submit">Buat paket</button><span class="pk-note" data-pk-note></span></div>
    </form>
    <section class="pk-out" data-pk-out hidden></section>
    <script src="${rel}assets/js/latihan.js"></script>`,
  });
}

module.exports = {
  pdfBlock,
  buyPage,
  pdfButton, bookListPage,
  layout, stars, typeMark, LEVEL_NAME, LEVEL_HINT,
  sourcePage, practicePage, toolLinks, materiPage, bookFeaturePage, bookPage, chapterPage, problemPage, printPage, loginPage };

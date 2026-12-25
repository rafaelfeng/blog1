// The frame of every page: header, bar with tools, footer. Each level of reader has its own:
//   visitor, member, book owner, corrector, organizer, manager.
// All parts are in the page; src/assets/js/peran-awal.js marks <html> with the level before the
// first drawing and src/assets/css/kerangka.css shows the parts for it. That way nothing jumps
// while the login is checked, and one page file serves everyone. docs/merek.md lists who sees what.
//   u-tamu, u-masuk, u-buku, u-tanpa-buku, u-murid, u-bukan-murid; in alat-kerja.js: u-pelamar, u-pengajar, u-korektor, u-penyelenggara, u-pengelola
'use strict';
const fs = require('fs');
const path = require('path');
const { transformSync } = require('esbuild');
const { escapeHtml: e } = require('./tex');
const { urlBuku } = require('./kelas');

const SRC = path.join(__dirname, '..', '..', 'src', 'assets');
const awal = (file) => transformSync(fs.readFileSync(path.join(SRC, 'js', file), 'utf8'), { minify: true, charset: 'utf8' }).code.trim();
const PERAN_AWAL = `<script>${awal('peran-awal.js')}</script><script>${awal('fokus-awal.js')}</script>`;
const PERAN_ISI = '<script>PBPeran(1)</script>';

// the logo: src/assets/img/logo.svg, drawn inside the page so that it can move (docs/merek.md)
const LOGO = fs.readFileSync(path.join(SRC, 'img', 'logo.svg'), 'utf8').trim()
  .replace(/<svg [^>]*viewBox="([^"]+)"[^>]*>/, '<svg class="brand-logo" viewBox="$1" width="40" height="40" aria-hidden="true">');
// the name with the x of the logo in color; one element, so screen readers and search read one word
const namaMerek = (site) => `<span>${e(site.title).replace(/x/i, '<i class="merek-x">$&</i>')}</span>`;
// klaim in site.yml: what the site says it is. The words between *stars* are marked on the front page.
const klaim = (site, tanda = false) => (tanda ? e(site.klaim).replace(/\*([^*]+)\*/, '<mark>$1</mark>') : String(site.klaim || '').replace(/\*/g, ''));
const brand = (site, rel) => `<a class="brand" href="${rel}index.html">${LOGO}<span class="brand-text">${namaMerek(site)}${site.subtitle ? `<small>${e(site.subtitle)}</small>` : ''}</span></a>`;

const PANAH = '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const hitung = (id) => ` <b class="k-hitung" data-hitung="${id}" hidden></b>`;

// Main navigation. nav = the section that the page belongs to (koleksi, latihan, dasbor, kontes,
// kursus, diskusi, buku); pages without one get it from their body class.
const SECTION_OF = [[/\bkontes-page\b/, 'kontes'], [/\bbank-page\b/, 'koleksi'], [/\b(book|chapter-page|materi-page|beli-page)\b/, 'buku']];
const sectionOf = (bodyClass, book) => (SECTION_OF.find(([re]) => re.test(bodyClass)) || [])[1] || (book ? 'buku' : '');

// the panel "Tampilan": level focus and look (src/assets/js/tampilan.js, src/assets/css/tema.css)
const RUPA = [['', 'Kotak', '#F7F9FF', '#D3DCF8', '#121A3E', '#2340D6', 1], ['polos', 'Polos', '#FFFFFF', '', '#1B1D22', '#2340D6'], ['krem', 'Krem', '#FBF5E6', '#EADFC2', '#2E2618', '#2340D6', 1], ['malam', 'Malam', '#0E1330', '#232B58', '#EEF1FF', '#A9B8FF', 1], ['papan', 'Papan', '#12241C', '#26443A', '#F3F7EE', '#FFE08A', 1]];
const contohRupa = ([, , kertas, petak, tinta, aksen]) => `<svg viewBox="0 0 48 40" aria-hidden="true"><path fill="${kertas}" d="M0 0h48v40H0z"/>${petak ? `<path stroke="${petak}" d="M0 10.5h48M0 20.5h48M0 30.5h48M10.5 0v40M20.5 0v40M30.5 0v40M40.5 0v40"/>` : ''}<path stroke="${tinta}" stroke-width="3" stroke-linecap="round" d="M10 14h20M10 21h27"/><path stroke="${aksen}" stroke-width="4" stroke-linecap="round" d="M11 29h11"/></svg>`;
function tampilan(site) {
  const pilih = (nama, isi) => `<div class="tp-pilih" role="group" aria-label="${nama}">${isi}</div>`;
  const rupa = (k, nama, opsi) => `<section><h2>${nama}</h2>${pilih(nama, opsi.map(([v, t, gaya]) => `<button type="button" data-rupa="${k}" data-nilai="${v}" aria-pressed="${!v}"${gaya ? ` style="${gaya}"` : ''}>${t}</button>`).join(''))}</section>`;
  return `<details class="nav-menu tampilan" name="nav" data-tampilan><summary aria-label="Tampilan dan fokus jenjang" title="Tampilan dan fokus jenjang"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.8"/><circle cx="8" cy="17" r="2.8"/></svg></summary><div class="nav-panel"><div>
        ${site.hasBank ? `<section><h2>Fokus jenjang</h2>${pilih('Fokus jenjang', [['', 'Semua'], ['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']].map(([v, t]) => `<button type="button" data-fokus="${v}" aria-pressed="${!v}">${t}</button>`).join(''))}<p data-fokus-ket></p><button type="button" class="tp-oto" data-fokus-oto hidden></button></section>` : ''}
        <section><h2>Latar</h2><div class="tp-tema" role="group" aria-label="Latar">${RUPA.map((r) => `<button type="button" data-rupa="tema" data-nilai="${r[0]}" aria-pressed="${!r[0]}">${contohRupa(r)}${r[1]}</button>`).join('')}</div></section>
        ${rupa('teks', 'Ukuran teks soal', [['', 'Biasa'], ['besar', 'Besar'], ['ekstra', 'Terbesar']])}
        ${rupa('huruf', 'Huruf soal', [['', 'Modern'], ['buku', 'Klasik', 'font-family:KaTeX_Main,serif']])}
        ${site.hasBank ? rupa('baris', 'Daftar soal', [['', 'Longgar'], ['ringkas', 'Ringkas']]) : ''}
      </div></div></details>`;
}

// The page that tells visitors about the classes. The classes themselves (kursus/) open after login, so
// links of visitors (u-tamu) go to the first and links of members (u-masuk) to the second.
const urlKelas = (site) => (site.server ? 'kelas-olimpiade.html' : 'kursus/index.html');

// A strip on pages for practice that leads to the classes; not for pupils and people who work here.
function ajakKelas(site, rel, judul, isi) {
  if (!site.kursus) return '';
  const a = (href, teks, kelas) => `<a class="btn${kelas ? ` ${kelas}` : ''}" href="${rel}${href}">${teks}</a>`;
  return `<aside class="kelas-ajak u-bukan-murid u-tanpa-alat" aria-label="Kelas olimpiade"><p><strong>${judul}</strong>${isi}</p><p>${site.server ? a(urlKelas(site), 'Lihat isi kelasnya', 'u-tamu') + a('kursus/index.html', 'Lihat kelas', 'u-masuk') : a(urlKelas(site), 'Lihat kelas')}</p></aside>`;
}

// On the pages about the classes: the premium feature that comes with every class (docs/langkah.md).
function termasukLangkah(site, rel) {
  if (!site.rencana || !site.langkah.untuk.includes('kelas')) return '';
  return `<aside class="kelas-ajak" aria-label="${e(site.langkah.nama)}"><p><strong>Termasuk ${e(site.langkah.nama)}</strong>Selama kelasmu berjalan, kamu bisa membuka semua 12 minggu latihan terpandu. Soal lombanya dipecah jadi langkah kecil, jadi kamu paham kenapa, bukan cuma bagaimana.</p><p><a class="btn btn-ghost" href="${rel}rencana/index.html">${site.langkah.gratis ? 'Coba minggu pertama' : 'Lihat isinya'}</a></p></aside>`;
}

function header(site, rel, book, nav = '') {
  const jual = site.kelas && site.kelas.aktif;
  const link = (href, text, note = '', kelas = '', attrs = '') => `<a href="${rel}${href}"${kelas ? ` class="${kelas}"` : ''}${attrs}>${e(text)}${note ? `<small>${e(note)}</small>` : ''}</a>`;
  const top = (href, id, text, kelas = '') => `<a class="nav-top${kelas ? ` ${kelas}` : ''}" href="${rel}${href}"${nav === id ? ' aria-current="page"' : ''}>${text}</a>`;
  // <details> opens and closes without a script; app.js adds "close on Escape or a click elsewhere"
  const menu = (id, text, inner, kelas = '') => `<details class="nav-menu${kelas ? ` ${kelas}` : ''}" name="nav"><summary class="nav-top"${nav === id ? ' aria-current="true"' : ''}>${text}${PANAH}</summary><div class="nav-panel">${inner}</div></details>`;

  const koleksi = site.hasBank ? menu('koleksi', 'Koleksi soal', `
        <div>${link('koleksi/index.html', 'Semua kontes', 'Pilih kompetisi, jenjang, atau tahunnya')}${(site.koleksi || []).map((g) => link(`koleksi/index.html#${encodeURIComponent(g.id)}`, g.nama)).join('')}</div>
        <div>${link('bank/index.html', 'Cari soal', 'Pilih topik dan tingkat kesulitannya')}${['SD', 'SMP', 'SMA'].map((j) => link(`koleksi/index.html?jenjang=${j}`, `Jenjang ${j}`)).join('')}</div>`) : '';
  const isiLatihan = [
    site.harian && link('soal-harian/index.html', 'Soal harian', 'Satu soal baru setiap pukul 09.00 WIB'),
    site.rencana && link('rencana/index.html', site.langkah.nama, 'Soal lomba, dipecah jadi langkah kecil'),
    site.hasBank && link('simulasi/index.html', 'Simulasi ujian', 'Naskah asli, waktu sungguhan'),
    site.hasBank && link('bank/latihan/index.html', 'Buat latihan', 'Racik paket soalmu sendiri'),
    site.rencana && link('simpanan.html', 'Soal tersimpan', 'Soal dan catatan pribadimu', 'u-masuk'),
  ].filter(Boolean);
  const latihan = isiLatihan.length ? menu('latihan', 'Latihan', `<div>${isiLatihan.join('')}</div>`) : '';
  // one book: its parts; more books: the list of books, and the parts of the book of this page
  const satu = book ? book.slug : site.banyakBuku ? '' : site.bukuSlug;
  const buku = site.bukuSlug || book ? menu('buku', '<span class="u-tanpa-buku">Buku</span><span class="u-buku">Buku saya</span>', `
        <div>${satu ? link(`${satu}/index.html`, 'Lanjut membaca', 'Daftar bab, materi, dan latihannya', 'u-buku') : ''}${site.banyakBuku ? link('buku.html', 'Semua buku') + (site.buku || []).map((b) => link(urlBuku(site, b.slug), b.title)).join('') : link('buku.html', 'Tentang buku', 'Isi, contoh soal, dan edisinya', 'u-tanpa-buku')}${satu ? link(`${satu}/index.html`, 'Daftar bab', '', 'u-tanpa-buku') + link(`${satu}/latihan.html`, 'Latihan acak dari buku') : ''}${link('akun.html#ak-buku', 'Unduh PDF', 'Edisi bertanda namamu', 'u-buku')}${jual ? link('beli.html', site.server ? 'Keanggotaan buku' : 'Beli buku', '', '', ` data-beli-nav="${site.banyakBuku ? '' : e(site.bukuSlug)}"`) : ''}</div>`) : '';

  // the classes come first: one link for visitors, a menu for members
  const kursus = !site.kursus ? '' : !site.server ? top(urlKelas(site), 'kursus', 'Kelas', 'nav-utama') : top(urlKelas(site), 'kursus', 'Kelas', 'nav-utama u-tamu') + menu('kursus', 'Kelas', `
        <div>${link('kursus/index.html', 'Daftar kelas', 'Lihat yang sedang dibuka dan biayanya')}${link('kursus/saya.html', 'Kelasku', 'Jadwal, tugas, dan materi kelasmu')}${link('kursus/keluarga.html', 'Untuk orang tua', 'Jadwal, nilai, dan tagihan anakmu')}${link('kursus/bantuan.html', 'Bantuan kelas', 'Bertanya, melapor, atau minta kelas privat')}</div>`, 'nav-utama u-masuk');

  const akun = `<details class="nav-menu akun-menu u-masuk" name="nav"><summary class="akun-tombol" aria-label="Menu akun"><span class="akun-bulat" data-akun-inisial aria-hidden="true"></span><span class="akun-siapa"><span data-akun-label>Akun</span><small data-akun-level></small></span>${PANAH}</summary><div class="nav-panel"><div>
        <p class="akun-kartu"><strong data-akun-nama></strong><span data-akun-email></span></p>
        ${link('akun.html', 'Akun saya')}${site.rencana ? link('belajar.html', 'Dasbor belajar') + link('simpanan.html', 'Soal tersimpan') : ''}${site.server && site.kursus ? link('kursus/saya.html', 'Kelasku', '', 'u-murid') : ''}${site.server && site.kontes ? link('kontes/saya.html', 'Kontes dan sertifikatku') : ''}
        <button type="button" class="akun-keluar" data-logout>Keluar</button></div></div></details>`;

  return `<header class="topbar">
  <a class="skip-link" href="#isi">Langsung ke isi</a>
  <div class="container topbar-inner">
    ${brand(site, rel)}
    <nav class="topnav" id="menu-utama" aria-label="Menu utama">
      ${site.rencana ? top('belajar.html', 'dasbor', 'Dasbor', 'u-masuk') : ''}
      ${kursus}
      ${koleksi}
      ${latihan}
      ${site.kontes ? top('kontes/index.html', 'kontes', 'Kontes') : ''}
      ${site.forum ? top('forum/index.html', 'diskusi', 'Diskusi') : ''}
      ${buku}
      <p class="nav-tamu u-tamu"><a class="btn btn-ghost" href="${rel}login.html" data-login-link>Masuk</a>${site.server ? `<a class="btn" href="${rel}daftar.html" data-login-link>Daftar gratis</a>` : ''}</p>
    </nav>
    <div class="topbar-akun">
      ${tampilan(site)}
      <a class="btn btn-ghost u-tamu k-masuk" href="${rel}login.html" data-login-link>Masuk</a>
      ${site.server ? `<a class="btn u-tamu k-daftar" href="${rel}daftar.html" data-login-link>Daftar<span> gratis</span></a>` : ''}
      ${akun}
      <button type="button" class="nav-toggle" data-nav-toggle aria-expanded="false" aria-controls="menu-utama" aria-label="Menu"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4 6.5h16"/><path d="M4 12h16"/><path d="M4 17.5h16"/></svg></button>
    </div>
  </div>
</header>`;
}

// The parts for people who work on the site (tutor, corrector, organizer, manager) are not in the
// pages. alat-kerja.js holds them, and a page asks for it only when this browser has such an account.
// It is asked for while the page is being read, so the bar is there before the first drawing.
const muatAlat = (site, rel) => (site.server ? `<script>/ alat/.test(document.documentElement.getAttribute('data-level'))&&document.write('<script src="${rel}assets/js/alat-kerja.js"><\\/script>')</script>` : '');
const PASANG_LAGI = '<script>window.PBAlat&&PBAlat.pasang()</script>'; // the parts below the contents

// depan: the front page, the only one that tells visitors about working here
function footer(site, { depan = false } = {}) {
  const link = (href, text, kelas = '', attrs = '') => `<li${kelas ? ` class="${kelas}"` : ''}><a href="{{ROOT}}${href}"${attrs}>${text}</a></li>`;
  const col = (title, links, kelas = '') => (links.some(Boolean) ? `<div${kelas ? ` class="${kelas}"` : ''}><h2>${title}</h2><ul>${links.filter(Boolean).join('')}</ul></div>` : '');
  const jual = site.kelas && site.kelas.aktif;
  const ajak = (kelas, judul, isi, tombol) => `<div class="kaki-ajak ${kelas}"><p><strong>${judul}</strong>${isi}</p><p>${tombol}</p></div>`;
  const b = (href, text, kelas = 'btn') => `<a class="${kelas}" href="{{ROOT}}${href}">${text}</a>`;
  return `<footer class="footer"><div class="container">
    ${site.server && site.kursus ? ajak('u-tamu', 'Belajar bersama pengajar', 'Buat akun gratis, lalu lihat kelas mana yang pas untukmu. Seluruh arsip soal dan solusinya ikut terbuka.', b('daftar.html', 'Daftar gratis') + b(urlKelas(site), 'Lihat isi kelasnya', 'btn btn-ghost')) : site.server && site.hasBank ? ajak('u-tamu', 'Buka semua soal, gratis', 'Dengan akun, kamu bisa melihat soal sepuasnya, membuka solusinya, dan menyimpan kemajuanmu.', b('daftar.html', 'Daftar gratis') + b('login.html', 'Sudah punya akun', 'btn btn-ghost')) : ''}
    ${site.rencana ? ajak('u-masuk u-tanpa-alat', '<span data-akun-label></span>, lanjutkan latihanmu', 'Bingung mulai dari mana? Dasbormu sudah menyiapkan soal berikutnya.', b('belajar.html', 'Buka dasbor') + (site.server && site.kursus ? b('kursus/index.html', 'Lihat kelas', 'btn btn-ghost u-bukan-murid') + b('kursus/saya.html', 'Buka kelasku', 'btn btn-ghost u-murid') : b('simpanan.html', 'Soal tersimpan', 'btn btn-ghost'))) : ''}
    <div class="footer-atas"><div>${brand(site, '{{ROOT}}')}${site.klaim ? `<p class="footer-klaim">${e(klaim(site))}</p>` : ''}${site.tagline ? `<p class="footer-slogan">${e(site.tagline)}</p>` : ''}</div>
    <nav class="footer-cols" aria-label="Peta situs">
      ${col('Kelas', !site.kursus ? [] : !site.server ? [link(urlKelas(site), 'Daftar kelas')] : [link(urlKelas(site), 'Kelas olimpiade', 'u-tamu'), link(`${urlKelas(site)}#cara`, 'Cara ikut', 'u-tamu'), link(`${urlKelas(site)}#tanya`, 'Tanya jawab', 'u-tamu'), link('kursus/index.html', 'Daftar kelas', 'u-masuk'), link('kursus/saya.html', 'Kelasku', 'u-masuk'), link('kursus/keluarga.html', 'Untuk orang tua', 'u-masuk'), link('kursus/bantuan.html', 'Bantuan kelas', 'u-masuk'), depan && link('jadi-pengajar.html', 'Jadi pengajar', 'u-tamu')])}
      ${col('Koleksi soal', site.hasBank ? [link('koleksi/index.html', 'Semua kontes'), ...(site.koleksi || []).map((g) => link(`koleksi/index.html#${encodeURIComponent(g.id)}`, e(g.nama)))] : [])}
      ${col('Belajar', [site.rencana && link('belajar.html', 'Dasbor belajar', 'u-masuk'), site.rencana && link('simpanan.html', 'Soal tersimpan', 'u-masuk'), site.hasBank && link('bank/index.html', 'Cari soal'), site.rencana && link('rencana/index.html', e(site.langkah.nama)), site.hasBank && link('bank/latihan/index.html', 'Buat latihan'), site.harian && link('soal-harian/index.html', 'Soal harian'), site.kontes && link('kontes/index.html', 'Kontes online'), site.forum && link('forum/index.html', 'Diskusi')])}
      ${col('Buku', site.bukuSlug ? [...(site.banyakBuku ? [link('buku.html', 'Semua buku'), ...(site.buku || []).map((x) => link(urlBuku(site, x.slug), e(x.title)))] : [link('buku.html', 'Tentang buku'), link(`${site.bukuSlug}/index.html`, 'Daftar bab')]), link('akun.html#ak-buku', 'Unduh PDF', 'u-buku'), jual && link('beli.html', site.server ? 'Keanggotaan buku' : 'Beli buku', 'u-tanpa-buku')] : [])}
      ${col('Akun', [site.server && link('daftar.html', 'Daftar gratis', 'u-tamu'), link('login.html', 'Masuk', 'u-tamu'), site.server && link('sandi.html', 'Lupa kata sandi', 'u-tamu'), link('akun.html', 'Akun saya', 'u-masuk'), site.server && link('kontes/saya.html', 'Kontesku', 'u-masuk'), site.server && link('sertifikat.html', 'Periksa sertifikat'), site.sewa && link('sewa.html', 'Adakan kontesmu sendiri', 'u-bukan-penyelenggara')])}
    </nav></div>
    <p class="footer-note">© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}</p>
  </div></footer>`;
}

// The bank has thousands of pages with the same header and footer (17 KB in each). They ask for them
// from one script that the browser keeps, so the site stays below the size limit of GitHub Pages (1 GB).
// The script stands in <head>; bagian() writes a part while the page is read, so nothing jumps.
const BERKAS_SOAL = 'kerangka-soal.js';
const skripSoal = (site) => `${awal('peran-awal.js')}
${awal('fokus-awal.js')}
window.PBKerangka=function(n){var r=document.body.getAttribute('data-root')||'';document.write(${JSON.stringify([header(site, '{{ROOT}}', null, 'koleksi'), footer(site)])}[n].split('{{ROOT}}').join(r))};
`;
const kepalaSoal = (rel) => `<script src="${rel}assets/js/${BERKAS_SOAL}"></script>`;
const bagian = (n, rel) => `<script>window.PBKerangka&&PBKerangka(${n})</script>${n ? '' : `<noscript><a href="${rel}index.html">Beranda</a></noscript>`}`;

module.exports = { BERKAS_SOAL, skripSoal, kepalaSoal, bagian, LOGO, namaMerek, klaim, urlKelas, ajakKelas, termasukLangkah, muatAlat, PASANG_LAGI, tampilan, header, footer, sectionOf, PERAN_AWAL, PERAN_ISI };

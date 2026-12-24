// The frame of every page: header, bar with tools, footer. Each level of reader has its own:
//   visitor, member, book owner, corrector, organizer, manager.
// All parts are in the page; src/assets/js/peran-awal.js marks <html> with the level before the
// first drawing and src/assets/css/kerangka.css shows the parts for it. That way nothing jumps
// while the login is checked, and one page file serves everyone. docs/merek.md lists who sees what.
//   u-tamu, u-masuk, u-buku, u-tanpa-buku, u-murid, u-pengajar, u-korektor, u-penyelenggara, u-pengelola, u-alat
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
const brand = (site, rel) => `<a class="brand" href="${rel}index.html">${LOGO}<span class="brand-text">${e(site.title)}${site.subtitle ? `<small>${e(site.subtitle)}</small>` : ''}</span></a>`;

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

function header(site, rel, book, nav = '') {
  const jual = site.kelas && site.kelas.aktif;
  const link = (href, text, note = '', kelas = '', attrs = '') => `<a href="${rel}${href}"${kelas ? ` class="${kelas}"` : ''}${attrs}>${e(text)}${note ? `<small>${e(note)}</small>` : ''}</a>`;
  const top = (href, id, text, kelas = '') => `<a class="nav-top${kelas ? ` ${kelas}` : ''}" href="${rel}${href}"${nav === id ? ' aria-current="page"' : ''}>${text}</a>`;
  // <details> opens and closes without a script; app.js adds "close on Escape or a click elsewhere"
  const menu = (id, text, inner) => `<details class="nav-menu" name="nav"><summary class="nav-top"${nav === id ? ' aria-current="true"' : ''}>${text}${PANAH}</summary><div class="nav-panel">${inner}</div></details>`;

  const koleksi = site.hasBank ? menu('koleksi', 'Koleksi soal', `
        <div>${link('koleksi/index.html', 'Semua kontes', 'Menurut kompetisi, jenjang, dan tahun')}${(site.koleksi || []).map((g) => link(`koleksi/index.html#${encodeURIComponent(g.id)}`, g.nama)).join('')}</div>
        <div>${link('bank/index.html', 'Cari soal', 'Menurut topik dan tingkat kesulitan')}${['SD', 'SMP', 'SMA'].map((j) => link(`koleksi/index.html?jenjang=${j}`, `Jenjang ${j}`)).join('')}</div>`) : '';
  const isiLatihan = [
    site.harian && link('soal-harian/index.html', 'Soal harian', 'Satu soal baru setiap pukul 09.00 WIB'),
    site.rencana && link('rencana/index.html', 'Rencana latihan', '12 minggu untuk SD, SMP, dan SMA'),
    site.hasBank && link('bank/latihan/index.html', 'Buat latihan', 'Paket soal menurut topik dan tingkat'),
    site.rencana && link('simpanan.html', 'Soal tersimpan', 'Soal dan catatan pribadimu', 'u-masuk'),
  ].filter(Boolean);
  const latihan = isiLatihan.length ? menu('latihan', 'Latihan', `<div>${isiLatihan.join('')}</div>`) : '';
  // one book: its parts; more books: the list of books, and the parts of the book of this page
  const satu = book ? book.slug : site.banyakBuku ? '' : site.bukuSlug;
  const buku = site.bukuSlug || book ? menu('buku', '<span class="u-tanpa-buku">Buku</span><span class="u-buku">Buku saya</span>', `
        <div>${satu ? link(`${satu}/index.html`, 'Lanjut membaca', 'Daftar bab, materi, dan latihannya', 'u-buku') : ''}${site.banyakBuku ? link('buku.html', 'Semua buku') + (site.buku || []).map((b) => link(urlBuku(site, b.slug), b.title)).join('') : link('buku.html', 'Tentang buku', 'Isi, contoh soal, dan edisinya', 'u-tanpa-buku')}${satu ? link(`${satu}/index.html`, 'Daftar bab', '', 'u-tanpa-buku') + link(`${satu}/latihan.html`, 'Latihan acak dari buku') : ''}${link('akun.html#ak-buku', 'Unduh PDF', 'Edisi bertanda namamu', 'u-buku')}${jual ? link('beli.html', site.server ? 'Keanggotaan buku' : 'Beli buku', '', '', ` data-beli-nav="${site.banyakBuku ? '' : e(site.bukuSlug)}"`) : ''}</div>`) : '';

  // courses: one link; with the server also the own classes
  const kursus = !site.kursus ? '' : !site.server ? top('kursus/index.html', 'kursus', 'Kursus') : menu('kursus', 'Kursus', `
        <div>${link('kursus/index.html', 'Daftar kelas', 'Kelas yang dibuka dan biayanya')}${link('kursus/saya.html', 'Kelasku', 'Jadwal, tugas, dan materi kelasmu', 'u-masuk')}${link('kursus/keluarga.html', 'Untuk orang tua', 'Jadwal, nilai, dan tagihan anakmu', 'u-masuk')}${link('kursus/mengajar.html', 'Mengajar', 'Kelas yang kamu ajar', 'u-pengajar')}${link('kursus/bantuan.html', 'Bantuan kelas', 'Tanya, lapor, atau minta kelas privat', 'u-masuk')}</div>`);

  const akun = `<details class="nav-menu akun-menu u-masuk" name="nav"><summary class="akun-tombol" aria-label="Menu akun"><span class="akun-bulat" data-akun-inisial aria-hidden="true"></span><span class="akun-siapa"><span data-akun-label>Akun</span><small data-akun-level></small></span>${PANAH}</summary><div class="nav-panel"><div>
        <p class="akun-kartu"><strong data-akun-nama></strong><span data-akun-email></span></p>
        ${link('akun.html', 'Akun saya')}${site.rencana ? link('belajar.html', 'Dasbor belajar') + link('simpanan.html', 'Soal tersimpan') : ''}${site.server && site.kursus ? link('kursus/saya.html', 'Kelasku', '', 'u-murid') : ''}${site.server && site.kontes ? link('kontes/saya.html', 'Kontes dan sertifikatku') : ''}
        ${site.server ? `<div class="akun-kerja u-alat"><p>Tugasmu</p>
          ${site.kursus ? `<a class="u-pengajar" href="${rel}kursus/mengajar.html">Mengajar${hitung('mengajar')}</a>` : ''}
          <a class="u-korektor" href="${rel}koreksi.html">Koreksi uraian${hitung('korektor')}</a>
          ${site.sewa ? `<a class="u-penyelenggara" href="${rel}penyelenggara.html" data-peran-ruang="${rel}penyelenggara.html">Ruang penyelenggara</a>` : ''}
          <a class="u-pengelola" href="${rel}kelola.html">Kelola situs${hitung('pesanan')}</a></div>` : ''}
        <button type="button" class="akun-keluar" data-logout>Keluar</button></div></div></details>`;

  return `<header class="topbar">
  <a class="skip-link" href="#isi">Langsung ke isi</a>
  <div class="container topbar-inner">
    ${brand(site, rel)}
    <nav class="topnav" id="menu-utama" aria-label="Menu utama">
      ${site.rencana ? top('belajar.html', 'dasbor', 'Dasbor', 'u-masuk') : ''}
      ${koleksi}
      ${latihan}
      ${site.kontes ? top('kontes/index.html', 'kontes', 'Kontes') : ''}
      ${kursus}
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
</header>${site.server ? alat(site, rel) : ''}`;
}

// the second bar, for people who work on the site. Someone with several jobs sees the highest one's
// name and the links of all.
function alat(site, rel) {
  const a = (href, text, kelas, n = '', attrs = '') => `<a class="${kelas}" href="${rel}${href}"${attrs}>${text}${n && hitung(n)}</a>`;
  return `
<nav class="alat u-alat no-print" aria-label="Alat kerja"><div class="container alat-isi">
  <strong data-akun-level></strong>
  ${site.kursus ? a('kursus/mengajar.html', 'Mengajar', 'u-pengajar', 'mengajar') : ''}${a('kelola.html', 'Pesanan dan anggota', 'u-pengelola', 'pesanan')}${site.kursus ? a('kelola-kursus.html', 'Kursus', 'u-pengelola', 'kursus') : ''}${site.kontes ? a('kelola-kontes.html', 'Kelola kontes', 'u-pengelola') : ''}${site.hasBank ? a('kelola-diskusi.html', 'Diskusi dan laporan', 'u-pengelola') : ''}${site.sewa ? a('kelola-sewa.html', 'Penyewa', 'u-pengelola', 'sewa') : ''}${a('editor/index.html', 'Editor soal', 'u-pengelola')}${site.sewa ? a('penyelenggara.html', 'Ruangku', 'u-penyelenggara', '', ` data-peran-ruang="${rel}penyelenggara.html"`) + a('penyelenggara.html', 'Kontes di ruangku', 'u-penyelenggara', '', ` data-peran-ruang="${rel}sewa-kontes.html"`) + a('sewa.html', 'Paket sewa', 'u-penyelenggara') : ''}${a('koreksi.html', 'Koreksi uraian', 'u-korektor', 'korektor')}
</div></nav>`;
}

function footer(site) {
  const link = (href, text, kelas = '', attrs = '') => `<li${kelas ? ` class="${kelas}"` : ''}><a href="{{ROOT}}${href}"${attrs}>${text}</a></li>`;
  const col = (title, links, kelas = '') => (links.some(Boolean) ? `<div${kelas ? ` class="${kelas}"` : ''}><h2>${title}</h2><ul>${links.filter(Boolean).join('')}</ul></div>` : '');
  const jual = site.kelas && site.kelas.aktif;
  const ajak = (kelas, judul, isi, tombol) => `<div class="kaki-ajak ${kelas}"><p><strong>${judul}</strong>${isi}</p><p>${tombol}</p></div>`;
  const b = (href, text, kelas = 'btn') => `<a class="${kelas}" href="{{ROOT}}${href}">${text}</a>`;
  return `<footer class="footer"><div class="container">
    ${site.server && site.hasBank ? ajak('u-tamu', 'Buka semua soal, gratis', 'Dengan akun, waktu melihat soal tidak dibatasi, solusinya terbuka, dan kemajuanmu tersimpan.', b('daftar.html', 'Daftar gratis') + b('login.html', 'Sudah punya akun', 'btn btn-ghost')) : ''}
    ${site.rencana ? ajak('u-masuk u-tanpa-alat', '<span data-akun-label></span>, lanjutkan latihanmu', 'Dasbor menunjukkan topik yang perlu diulang dan soal berikutnya untukmu.', b('belajar.html', 'Buka dasbor') + b('simpanan.html', 'Soal tersimpan', 'btn btn-ghost')) : ''}
    <div class="footer-atas"><div>${brand(site, '{{ROOT}}')}${site.tagline ? `<p class="footer-slogan">${e(site.tagline)}</p>` : ''}</div>
    <nav class="footer-cols" aria-label="Peta situs">
      ${col('Koleksi soal', site.hasBank ? [link('koleksi/index.html', 'Semua kontes'), ...(site.koleksi || []).map((g) => link(`koleksi/index.html#${encodeURIComponent(g.id)}`, e(g.nama)))] : [])}
      ${col('Belajar', [site.rencana && link('belajar.html', 'Dasbor belajar', 'u-masuk'), site.rencana && link('simpanan.html', 'Soal tersimpan', 'u-masuk'), site.hasBank && link('bank/index.html', 'Cari soal'), site.rencana && link('rencana/index.html', 'Rencana latihan'), site.hasBank && link('bank/latihan/index.html', 'Buat latihan'), site.harian && link('soal-harian/index.html', 'Soal harian'), site.kontes && link('kontes/index.html', 'Kontes online'), site.kursus && link('kursus/index.html', 'Kursus'), site.kursus && site.server && link('kursus/saya.html', 'Kelasku', 'u-masuk'), site.forum && link('forum/index.html', 'Diskusi')])}
      ${col('Buku', site.bukuSlug ? [...(site.banyakBuku ? [link('buku.html', 'Semua buku'), ...(site.buku || []).map((x) => link(urlBuku(site, x.slug), e(x.title)))] : [link('buku.html', 'Tentang buku'), link(`${site.bukuSlug}/index.html`, 'Daftar bab')]), link('akun.html#ak-buku', 'Unduh PDF', 'u-buku'), jual && link('beli.html', site.server ? 'Keanggotaan buku' : 'Beli buku', 'u-tanpa-buku')] : [])}
      ${col('Akun', [site.server && link('daftar.html', 'Daftar gratis', 'u-tamu'), link('login.html', 'Masuk', 'u-tamu'), site.server && link('sandi.html', 'Lupa kata sandi', 'u-tamu'), link('akun.html', 'Akun saya', 'u-masuk'), site.server && link('kontes/saya.html', 'Kontesku', 'u-masuk'), site.server && link('sertifikat.html', 'Periksa sertifikat'), site.server && site.kursus && link('kursus/mengajar.html', 'Jadi pengajar', 'u-bukan-pengajar'), site.sewa && link('sewa.html', 'Adakan kontesmu sendiri', 'u-bukan-penyelenggara')])}
      ${site.server ? col('Alat kerja', [site.kursus && link('kursus/mengajar.html', 'Mengajar', 'u-pengajar'), link('kelola.html', 'Kelola situs', 'u-pengelola'), site.kursus && link('kelola-kursus.html', 'Kelola kursus', 'u-pengelola'), link('kelola-kontes.html', 'Kelola kontes', 'u-pengelola'), link('kelola-diskusi.html', 'Diskusi dan laporan', 'u-pengelola'), site.sewa && link('kelola-sewa.html', 'Penyewa', 'u-pengelola'), link('editor/index.html', 'Editor soal', 'u-pengelola'), site.sewa && link('penyelenggara.html', 'Ruang penyelenggara', 'u-penyelenggara', ' data-peran-ruang="{{ROOT}}penyelenggara.html"'), link('koreksi.html', 'Koreksi uraian', 'u-korektor')], 'u-alat') : ''}
    </nav></div>
    <p class="footer-note">© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}</p>
  </div></footer>`;
}

module.exports = { LOGO, tampilan, header, footer, sectionOf, PERAN_AWAL, PERAN_ISI };

// The frame of the course area: not the header and footer of the site, but a room of its own with a
// menu for one role at a time (docs/kursus.md). A page holds the menus of pupils and parents, or, behind
// the gate, the one of tutors; alat-kerja.js adds the others for those who have them.
// src/assets/js/ruang-awal.js marks <html data-mode> before the first drawing and
// src/assets/css/ruang-kelas.css shows the right one. src/assets/js/ruang-rangka.js does the rest.
'use strict';
const fs = require('fs');
const path = require('path');
const { transformSync } = require('esbuild');
const { escapeHtml: e } = require('./tex');
const { LOGO, tampilan, PERAN_ISI, muatAlat } = require('./kerangka');

const AWAL = transformSync(fs.readFileSync(path.join(__dirname, '../../src/assets/js/ruang-awal.js'), 'utf8'), { minify: true, charset: 'utf8' }).code.trim();
const CSS = ['kontes', 'kelola-kontes', 'kursus', 'kelas-kartu', 'ruang-kelas'];

const G = {
  hari: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
  jadwal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  tugas: '<path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/>',
  maju: '<path d="M4 20V4M4 20h16"/><path d="M8 15l4-5 3 3 5-7"/>',
  uang: '<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>',
  orang: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.8 3-5.5 6.5-5.5s5.9 1.7 6.5 5.5"/><path d="M16 5.3a3.5 3.5 0 010 6.4M18 14.9c2 .7 3.2 2.4 3.5 5.1"/>',
  kelas: '<path d="M3 6.5c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0zM21 6.5c-3-1.5-6-1.5-9 0v13c3-1.5 6-1.5 9 0z"/>',
  tanya: '<path d="M4 5h16v11H12l-5 4v-4H4z"/>',
  masuk: '<path d="M4 13v6h16v-6"/><path d="M12 4v10M8 10.5l4 4 4-4"/>',
  kabar: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5h4"/>',
  siar: '<path d="M4 10v4h4l7 5V5L8 10zM18.5 9a4 4 0 010 6"/>',
  jam: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  keluar: '<path d="M10 6l-6 6 6 6M4 12h16"/>',
};
const ikon = (n) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[n]}</svg>`;

// role: [name of the room, its page, [[part after #, text, icon, number that waits]]]; the first four stand in the bar of a phone
const MENU = {
  murid: ['Belajar', 'kursus/saya.html', [['hari-ini', 'Hari ini', 'hari'], ['jadwal', 'Jadwal', 'jadwal'], ['tugas', 'Tugas', 'tugas'], ['kemajuan', 'Kemajuan', 'maju'], ['tagihan', 'Tagihan', 'uang'], ['keluarga', 'Orang tua', 'orang']]],
  pengajar: ['Mengajar', 'kursus/mengajar.html', [['hari-ini', 'Hari ini', 'hari', 'mengajar'], ['jadwal', 'Jadwal', 'jadwal'], ['kelas', 'Kelas', 'kelas'], ['honor', 'Honor', 'uang'], ['profil', 'Waktu luang', 'jam']]],
  wali: ['Orang tua', 'kursus/keluarga.html', [['ringkasan', 'Ringkasan', 'hari'], ['jadwal', 'Jadwal', 'jadwal'], ['nilai', 'Nilai', 'maju'], ['tagihan', 'Tagihan', 'uang']]],
  pengelola: ['Kelola', 'kelola-kursus.html', [['ringkasan', 'Ringkasan', 'hari', 'kursus'], ['permintaan', 'Permintaan', 'masuk'], ['kelas', 'Kelas', 'kelas'], ['jadwal', 'Jadwal', 'jadwal'], ['murid', 'Murid', 'orang'], ['pengajar', 'Pengajar', 'tugas'], ['tagihan', 'Tagihan', 'uang'], ['honor', 'Honor', 'jam'], ['tiket', 'Pesan masuk', 'tanya'], ['kabar', 'Pengumuman', 'siar']]],
};
const PERAN = Object.keys(MENU);

function kepala(rel, site) {
  const jual = site.jual || {}, r = jual.rekening;
  const isi = { nama: site.title, wa: String(jual.whatsapp || ''), rekening: r && r.nomor ? { bank: r.bank, nomor: String(r.nomor), nama: r.nama } : null };
  return `<link rel="preload" href="${rel}assets/font/gabarito-1.woff2" as="font" type="font/woff2" crossorigin>
${CSS.map((f) => `<link rel="stylesheet" href="${rel}assets/css/${f}.css">`).join('\n')}
${site.server ? `<script type="application/json" data-kursus>${JSON.stringify(isi).replace(/</g, '\\u003c')}</script>` : ''}
`;
}
const merek = (rel, site) => `<a class="rk-merek" href="${rel}kursus/index.html">${LOGO}<span>Kelas<small>${e(site.title)}</small></span></a>`;
const keSitus = (rel, site) => `<a class="rk-situs" href="${rel}index.html">${ikon('keluar')}<span>Ke ${e(site.title)}</span></a>`;
const akunMenu = (rel) => `<details class="nav-menu akun-menu u-masuk" name="nav"><summary class="akun-tombol" aria-label="Menu akun"><span class="akun-bulat" data-akun-inisial aria-hidden="true"></span></summary><div class="nav-panel"><div>
      <p class="akun-kartu"><strong data-akun-nama></strong><span data-akun-email></span></p>
      <a href="${rel}akun.html">Akun saya</a><a href="${rel}index.html">Halaman depan situs</a><button type="button" class="akun-keluar" data-logout>Keluar</button></div></div></details>`;

const isiMenu = (m, rel, maks) => { const [, hal, isi] = MENU[m]; return `<ul data-untuk="${m}">${isi.slice(0, maks).map(([id, t, g, n]) => `<li><a href="${rel}${hal}#${id}" data-bagian="${id}">${ikon(g)}<span>${t}</span>${n ? `<b class="k-hitung" data-hitung="${n}" hidden></b>` : ''}</a></li>`).join('')}</ul>`; };
const KELAS_PERAN = { murid: '', wali: 'u-wali', pengajar: 'u-pengajar', pengelola: 'u-pengelola' };
const pilihPeran = (m, rel) => `<a class="${KELAS_PERAN[m]}" href="${rel}${MENU[m][1]}" data-peran="${m}">${MENU[m][0]}</a>`;

// a page behind the login. mode: the roles it is for
function ruang({ site, rel, judul, mode }) {
  // the roles whose menu may stand in the file itself
  const ada = mode.some((m) => m === 'murid' || m === 'wali') ? mode.filter((m) => m === 'murid' || m === 'wali') : [mode[0]];
  return {
    kepala: `<script>${AWAL}PBMode(${JSON.stringify(mode)})</script>
${kepala(rel, site)}`,
    atas: `<a class="skip-link" href="#isi">Langsung ke isi</a>
<aside class="rk-rel" id="rk-rel" data-rel>
  <div class="rk-rel-isi">
    ${merek(rel, site)}
    <nav class="rk-peran" aria-label="Pilih ruang">${PERAN.filter((m) => m === 'murid' || m === 'wali' || ada.includes(m)).map((m) => pilihPeran(m, rel)).join('')}</nav>
    <nav class="rk-menu" aria-label="Menu kelas">${ada.map((m) => isiMenu(m, rel)).join('')}</nav>
    <nav class="rk-kelasku" data-rel-kelas aria-label="Kelas" hidden></nav>
    <nav class="rk-bawah" aria-label="Lainnya"><a class="rk-bukan-kelola" href="${rel}kursus/bantuan.html">${ikon('tanya')}<span>Bantuan</span></a><a href="${rel}kursus/index.html">${ikon('kelas')}<span>Semua kelas</span></a>${keSitus(rel, site)}</nav>
  </div>
</aside>
<header class="rk-atas">
  <p class="rk-remah" data-remah>${e(judul)}</p>
  <div class="rk-atas-kanan">
    <details class="nav-menu rk-kabar" name="nav" data-kabar><summary aria-label="Kabar" title="Kabar">${ikon('kabar')}<b class="k-hitung" data-hitung="kabar" hidden></b></summary><div class="nav-panel"><div data-kabar-isi><p class="muted">Memuat…</p></div></div></details>
    ${tampilan(site)}
    ${akunMenu(rel)}
  </div>
</header>${PERAN_ISI}${muatAlat(site, rel)}`,
    bawah: `<nav class="rk-jari" aria-label="Menu cepat">
  ${ada.map((m) => isiMenu(m, rel, 4)).join('')}
  <button type="button" data-rel-buka aria-expanded="false" aria-controls="rk-rel">${ikon('menu')}<span>Menu</span></button>
</nav>`,
  };
}

// the list of classes and the page of one class: open to everyone
function umum({ site, rel }) {
  const sv = !!site.server;
  return {
    kepala: `<script>document.documentElement.setAttribute('data-mode','umum')</script>
${kepala(rel, site)}`,
    atas: `<header class="rk-umum"><a class="skip-link" href="#isi">Langsung ke isi</a><div>
  ${merek(rel, site)}
  <nav aria-label="Menu kelas"><a href="${rel}kursus/index.html#kelas">Kelas</a><a href="${rel}kursus/index.html#cara">Cara ikut</a>${sv ? `<a href="${rel}kursus/index.html#tanya">Tanya jawab</a><a href="${rel}kursus/index.html#peran">Orang tua</a>` : ''}</nav>
  <div class="rk-atas-kanan">${tampilan(site)}${sv ? `<a class="btn btn-ghost u-tamu" href="${rel}login.html" data-login-link>Masuk</a><a class="btn u-masuk" href="${rel}kursus/saya.html" data-ruangku>Ruang belajar</a>` : ''}${akunMenu(rel)}</div>
</div></header>${PERAN_ISI}${muatAlat(site, rel)}`,
    bawah: `<footer class="rk-kaki"><p>${keSitus(rel, site)}</p><nav aria-label="Bagian lain situs">${[site.hasBank && ['bank/index.html', 'Bank soal'], site.rencana && ['rencana/index.html', 'Rencana latihan'], site.kontes && ['kontes/index.html', 'Kontes'], site.bukuSlug && ['buku.html', 'Buku']].filter(Boolean).map(([h, t]) => `<a href="${rel}${h}">${t}</a>`).join('')}</nav><p>© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}</p></footer>`,
  };
}

module.exports = { ruang, umum, ikon, isiMenu, pilihPeran, MENU, PERAN };

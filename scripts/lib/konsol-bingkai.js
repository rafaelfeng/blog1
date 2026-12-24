// The frame of the console: all pages for managers (konsol.html and kelola*.html) stand in it instead
// of the header and footer of the site. Behaviour: src/assets/js/konsol-rangka.js. Looks:
// src/assets/css/konsol.css (classes kn-). What it is for: docs/konsol.md.
'use strict';
const { escapeHtml: e } = require('./tex');
const { LOGO, tampilan, PERAN_ISI } = require('./kerangka');

const G = {
  ringkas: '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5" rx="2"/><rect x="13.5" y="11.5" width="7" height="9" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/>',
  tepat: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
  jurnal: '<path d="M6 3.5h11a2 2 0 012 2v15H7a2 2 0 01-2-2v-14a1 1 0 011-1z"/><path d="M9 8h6M9 12h6"/>',
  setuju: '<path d="M12 3.5l7 2.5v5.5c0 4.5-2.8 7.4-7 9-4.2-1.6-7-4.5-7-9V6z"/><path d="M8.8 12l2.3 2.3 4.2-4.6"/>',
  materi: '<path d="M3.5 6.5a2 2 0 012-2h4l2 2.5h7a2 2 0 012 2v8.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/>',
  angka: '<path d="M4 20V11M10 20V4M16 20v-7M21 20H3"/>',
  kelas: '<path d="M3 6.5c3-1.5 6-1.5 9 0v13c-3-1.5-6-1.5-9 0zM21 6.5c-3-1.5-6-1.5-9 0v13c3-1.5 6-1.5 9 0z"/>',
  masuk: '<path d="M4 13v6h16v-6"/><path d="M12 4v10M8 10.5l4 4 4-4"/>',
  jadwal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
  orang: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.8 3-5.5 6.5-5.5s5.9 1.7 6.5 5.5"/><path d="M16 5.3a3.5 3.5 0 010 6.4M18 14.9c2 .7 3.2 2.4 3.5 5.1"/>',
  guru: '<path d="M2.5 9L12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v5c3 2.5 8 2.5 11 0v-5M21.5 9v5"/>',
  siar: '<path d="M4 10v4h4l7 5V5L8 10zM18.5 9a4 4 0 010 6"/>',
  uang: '<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>',
  honor: '<path d="M4 7.5a2 2 0 012-2h11v3M4 7.5v10a2 2 0 002 2h13.5v-11H6a2 2 0 01-2-1z"/><circle cx="16" cy="14" r="1.2"/>',
  tanya: '<path d="M4 5h16v11H12l-5 4v-4H4z"/>',
  piala: '<path d="M8 4h8v5a4 4 0 01-8 0zM8 5.5H4.5c0 3 1.2 4.5 3.7 4.8M16 5.5h3.5c0 3-1.2 4.5-3.7 4.8M12 13v4M8.5 20h7M10 17h4"/>',
  gedung: '<path d="M5 20V5.5L13 3v17M13 9h6v11M3 20h18M8 8.5h2M8 12h2M8 15.5h2M16 12.5h.01M16 16h.01"/>',
  anggota: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.4-1.7 1.4-2.3 3-2.3s2.6.6 3 2.3M15 10h3M15 13.5h3"/>',
  bendera: '<path d="M5 21V4h12l-2 4 2 4H5"/>',
  editor: '<path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12.5 6.5l5 5"/>',
  jejak: '<path d="M4 12a8 8 0 108-8 8 8 0 00-6.5 3.3L4 9M4 4.5V9h4.5"/><path d="M12 8v4.5l3 1.5"/>',
  atur: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.8"/><circle cx="8" cy="17" r="2.8"/>',
  cari: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  lipat: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15M16 9.5L13.5 12l2.5 2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  situs: '<path d="M10 6l-6 6 6 6M4 12h16"/>',
};
const ikon = (n) => `<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[n]}</svg>`;

// [group, [[page#part, text, icon, number that waits (pb.peran), only when the site has]]]
const MENU = [
  ['Pantau', [['konsol.html#ringkasan', 'Ringkasan', 'ringkas'], ['konsol.html#ketepatan', 'Ketepatan pengajar', 'tepat'], ['konsol.html#jurnal', 'Jurnal sesi', 'jurnal'], ['konsol.html#persetujuan', 'Persetujuan materi', 'setuju'], ['konsol.html#materi', 'Materi dan rekaman', 'materi'], ['konsol.html#statistik', 'Statistik', 'angka']], 'kursus'],
  ['Kelas', [['kelola-kursus.html#ringkasan', 'Ringkasan kelas', 'kelas'], ['kelola-kursus.html#permintaan', 'Permintaan', 'masuk', 'kursus'], ['kelola-kursus.html#kelas', 'Atur kelas', 'editor'], ['kelola-kursus.html#jadwal', 'Jadwal', 'jadwal'], ['kelola-kursus.html#murid', 'Murid', 'orang'], ['kelola-kursus.html#pengajar', 'Pengajar', 'guru'], ['kelola-kursus.html#tiket', 'Pesan masuk', 'tanya'], ['kelola-kursus.html#kabar', 'Pengumuman', 'siar']], 'kursus'],
  ['Uang', [['kelola-bayar.html', 'Pembayaran', 'masuk', 'bayar'], ['kelola-kursus.html#tagihan', 'Tagihan', 'uang'], ['kelola-kursus.html#honor', 'Honor pengajar', 'honor']], 'kursus'],
  ['Situs', [['kelola.html', 'Pesanan dan anggota', 'anggota', 'pesanan'], ['kelola-kontes.html', 'Kontes', 'piala', '', 'kontes'], ['kelola-sewa.html', 'Penyewa', 'gedung', 'sewa', 'sewa'], ['kelola-diskusi.html', 'Diskusi dan laporan', 'bendera', '', 'hasBank'], ['editor/index.html', 'Editor soal', 'editor', '', 'hasBank'], ['konsol.html#jejak', 'Catatan perubahan', 'jejak', '', 'kursus'], ['konsol.html#aturan', 'Aturan ketepatan', 'atur', '', 'kursus']]],
];

const menu = (site, rel) => MENU.filter(([, , ada]) => !ada || site[ada]).map(([nama, isi], i) => `<div role="group" aria-labelledby="kn-g${i}"><p id="kn-g${i}">${nama}</p><ul>${isi.filter((x) => !x[4] || site[x[4]]).map(([h, t, g, n]) =>
  `<li><a href="${rel}${h}" data-kn title="${t}">${ikon(g)}<span>${t}</span>${n ? `<b data-kn-hitung="${n}" hidden></b>` : ''}</a></li>`).join('')}</ul></div>`).join('\n      ');

// judul: what stands in the bar on top. kepala: more for the <head>, put before the looks of the console
function bingkai({ site, rel = '', judul, kepala = '' }) {
  const tombolSisi = `<button type="button" class="kn-ikon" data-kn-lipat aria-expanded="true" aria-controls="kn-sisi" aria-label="Tampilkan atau sembunyikan menu">${ikon('lipat')}</button>`;
  return {
    kepala: `${kepala}<link rel="stylesheet" href="${rel}assets/css/konsol.css">
<script>try{if(localStorage.getItem('pb.konsol.lipat'))document.documentElement.setAttribute('data-kn-lipat','')}catch(e){}</script>
`,
    atas: `<a class="skip-link" href="#isi">Langsung ke isi</a>
<aside class="kn-sisi" id="kn-sisi" data-kn-sisi><div>
  <a class="kn-merek" href="${rel}${site.kursus ? 'konsol.html' : 'kelola.html'}">${LOGO}<span>Konsol<small>${e(site.title)}</small></span></a>
  <nav aria-label="Menu konsol">
      ${menu(site, rel)}
  </nav>
  <a class="kn-situs" href="${rel}index.html" title="Buka situs">${ikon('situs')}<span>Buka situs</span></a>
</div></aside>
<header class="kn-atas">
  ${tombolSisi}
  <p class="kn-judul" data-remah>${e(judul)}</p>
  <button type="button" class="kn-cari" data-kn-cari aria-label="Cari kelas, orang, kontes">${ikon('cari')}<span>Cari kelas, orang, kontes</span><kbd>Ctrl K</kbd></button>
  <p class="kn-jam" data-kn-jam aria-label="Waktu Indonesia Barat"></p>
  ${tampilan(site)}
  <details class="nav-menu akun-menu" name="nav"><summary class="akun-tombol" aria-label="Menu akun"><span class="akun-bulat" data-akun-inisial aria-hidden="true"></span></summary><div class="nav-panel"><div>
      <p class="akun-kartu"><strong data-akun-nama></strong><span data-akun-email></span></p>
      <a href="${rel}akun.html">Akun saya</a>${site.kursus ? `<a class="u-pengajar" href="${rel}kursus/mengajar.html">Ruang mengajar</a>` : ''}<a href="${rel}index.html">Buka situs</a><button type="button" class="akun-keluar" data-logout>Keluar</button></div></div></details>
</header>${PERAN_ISI}`,
    bawah: `<script src="${rel}assets/js/konsol-rangka.js"></script>`,
  };
}

module.exports = { bingkai, ikon, MENU };

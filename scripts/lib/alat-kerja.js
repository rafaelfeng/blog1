// assets/js/alat-kerja.js: the bar, menus and footer links of people who work on the site. They are
// not in the pages, so a visitor or a pupil never receives them (kerangka.js, muatAlat). This file
// makes the texts; src/assets/js/alat-kerja.js puts them in their place.
// It decides only what is shown. What someone may do is checked by the server on every call.
'use strict';
const fs = require('fs');
const path = require('path');
const { isiMenu, pilihPeran, MENU } = require('./kursus-bingkai');

const R = '{{ROOT}}';
const hitung = (n) => (n ? ` <b class="k-hitung" data-hitung="${n}" hidden></b>` : '');

// [role, address, text in the bar, text in the footer, number that waits, extra: also in the account menu, own space]
function tautan(site) {
  const ruang = (hal) => ` data-peran-ruang="${R}${hal}"`;
  return [
    site.kursus && { u: 'pelamar', ke: 'jadi-pengajar.html', bar: 'Lamaranku', akun: 'Lamaran pengajar' },
    site.kursus && { u: 'pengajar', ke: 'kursus/mengajar.html', bar: 'Mengajar', n: 'mengajar', akun: 'Mengajar' },
    // everything for managers stands in the console (konsol-bingkai.js), so the site only has the door to it
    { u: 'pengelola', ke: site.kursus ? 'konsol.html' : 'kelola.html', bar: 'Konsol pengelola', n: 'pesanan', akun: 'Konsol pengelola' },
    { u: 'pengelola', ke: 'editor/index.html', bar: 'Editor soal' },
    site.sewa && { u: 'penyelenggara', ke: 'penyelenggara.html', bar: 'Ruangku', kaki: 'Ruang penyelenggara', akun: 'Ruang penyelenggara', attr: ruang('penyelenggara.html') },
    site.sewa && { u: 'penyelenggara', ke: 'penyelenggara.html', bar: 'Kontes di ruangku', kaki: '', attr: ruang('sewa-kontes.html') },
    site.sewa && { u: 'penyelenggara', ke: 'sewa.html', bar: 'Paket sewa', kaki: '' },
    { u: 'korektor', ke: 'koreksi.html', bar: 'Koreksi uraian', n: 'korektor', akun: 'Koreksi uraian' },
  ].filter(Boolean);
}

function data(site) {
  const L = tautan(site), a = (x, teks, n) => `<a class="u-${x.u}" href="${R}${x.ke}"${x.attr || ''}>${teks}${hitung(n)}</a>`;
  return {
    bar: `<nav class="alat u-alat no-print" aria-label="Alat kerja"><div class="container alat-isi"><strong data-akun-level></strong>${L.map((x) => a(x, x.bar, x.n)).join('')}</div></nav>`,
    akun: `<div class="akun-kerja u-alat"><p>Tugasmu</p>${L.filter((x) => x.akun).map((x) => a(x, x.akun, x.n)).join('')}</div>`,
    kaki: `<div class="u-alat"><h2>Alat kerja</h2><ul>${L.filter((x) => x.kaki !== '').map((x) => `<li class="u-${x.u}"><a href="${R}${x.ke}"${x.attr || ''}>${x.kaki || x.bar}</a></li>`).join('')}</ul></div>`,
    // somebody who waits for an answer, in the course area
    lamaran: site.kursus ? `<a class="u-pelamar" href="${R}jadi-pengajar.html" data-peran="pelamar">Lamaranku</a>` : '',
    // the course area: menus and the switch between roles
    menu: site.kursus ? Object.fromEntries(['pengajar', 'pengelola'].map((m) => [m, { pilih: pilihPeran(m, R), rel: isiMenu(m, R), jari: isiMenu(m, R, 4), hal: MENU[m][1] }])) : {},
  };
}

const isi = (site) => `window.PBAlatIsi=${JSON.stringify(data(site)).replace(/</g, '\\u003c')};\n${fs.readFileSync(path.join(__dirname, '../../src/assets/js/alat-kerja.js'), 'utf8')}`;

module.exports = { isi, data };

// The pages of the courses behind a login (docs/kursus.md). Only shells: the scripts fill them with what
// the server gives to this account. The frame is kursus-bingkai.js, not the header of the site.
// Looks: src/assets/css/kursus.css (contents) and ruang-kelas.css (frame, ruler, rooms).
'use strict';
const { layout } = require('./templates');
const B = require('./kursus-bingkai');
const Konsol = require('./konsol-bingkai');

const ALAT = ['aman.js', 'konteslib.js', 'kontes-alat.js', 'kelas-kartu.js', 'ruang-rangka.js', 'kursus-alat.js', 'kursus-papan.js'];
const TEX = (rel) => `<script src="${rel}assets/katex/katex.min.js"></script><script src="${rel}assets/js/tex.js"></script>`;
const IMPOR = (rel) => `<script src="${rel}assets/js/intake.js"></script><script src="${rel}assets/js/impor-tex.js"></script><link rel="stylesheet" href="${rel}assets/css/impor-soal.css">`;

// kelas 'kn': stands in the console of the managers (konsol-bingkai.js)
// file: { judul, kait: hook of the script, mode: the roles it is for, skrip, bagian: entry of the menu, tex, impor: the window "Impor dari TeX",
// guru: scripts for tutors only. A template is not run by the browser; kursus-ruang.js loads them after the server has named the role }
const HALAMAN = {
  'kursus/saya.html': { judul: 'Ruang belajar', kait: 'data-kelasku', mode: ['murid'], skrip: ['bayar.js', 'kursus-saya.js'], gaya: ['bayar.css'] },
  'kursus/mengajar.html': { judul: 'Ruang pengajar', kait: 'data-mengajar', mode: ['pengajar'], skrip: ['kursus-pengajar.js', 'kursus-mengajar.js', 'konsol-hitung.js', 'kursus-diminta.js'] },
  'kursus/keluarga.html': { judul: 'Ruang orang tua', kait: 'data-keluarga', mode: ['wali'], skrip: ['bayar.js', 'kursus-keluarga.js'], gaya: ['bayar.css'] },
  'kursus/ruang.html': { judul: 'Kelas', kait: 'data-kelas-ruang', mode: ['murid', 'pengajar', 'pengelola'], skrip: ['kursus-tugas.js', 'kursus-rapor.js', 'kursus-silabus.js', 'kursus-tanya.js', 'kursus-ruang.js'], guru: ['kursus-nilai.js', 'kursus-guru-sesi.js', 'kursus-guru-tab.js'], tex: true },
  'kursus/susun.html': { judul: 'Susun tugas', kait: 'data-susun', mode: ['pengajar', 'pengelola'], skrip: ['daftar.js', 'impor-soal.js', 'jaga-atur.js', 'kursus-susun.js'], tex: true, impor: true, gaya: ['jaga-ujian.css'] },
  'kursus/tugas.html': { judul: 'Tugas', kait: 'data-kerja', mode: ['murid'], skrip: ['alat-ujian.js', 'jaga-ujian.js', 'kursus-kerja.js'], tex: true, gaya: ['alat-ujian.css', 'ruang-ujian.css', 'jaga-ujian.css'] },
  'kursus/periksa.html': { judul: 'Nilai tugas', kait: 'data-periksa', mode: ['pengajar', 'pengelola'], skrip: ['jaga-atur.js', 'kursus-periksa.js'], tex: true, gaya: ['jaga-ujian.css'] },
  'kursus/rapor.html': { judul: 'Rapor', kait: 'data-rapor', mode: ['murid', 'wali', 'pengajar', 'pengelola'], skrip: ['kursus-rapor.js'], kelas: 'boleh-cetak' },
  'kursus/bantuan.html': { judul: 'Bantuan', kait: 'data-bantuan', mode: ['murid', 'wali', 'pengajar'], skrip: ['kursus-bantuan.js'] },
  'kelola-kursus.html': { judul: 'Ruang pengelola', kait: 'data-kelola-kursus', mode: ['pengelola'], kelas: 'kn', skrip: ['lamaran-isi.js', 'kursus-pengajar.js', 'kelola-kursus-lain.js', 'kelola-kursus-uang.js', 'kelola-kursus.js'] },
};

function halaman({ site }) {
  return Object.entries(HALAMAN).map(([file, h]) => {
    const rel = '../'.repeat(file.split('/').length - 1), ruang = B.ruang({ site, rel, judul: h.judul, mode: h.mode });
    return [file, layout({
      site, rel, title: h.judul, nav: 'kursus', khusus: h.mode.every((m) => /^peng/.test(m)) ? h.mode.join(' ') : 'anggota', bodyClass: `tool-page kelola-page kursus-kerja rk${h.kelas ? ` ${h.kelas}` : ''}`, skrip: [...ALAT, ...(h.tex ? ['kempis.js', 'gambar-tex.js'] : []), ...h.skrip],
      bingkai: h.kelas === 'kn' ? Konsol.bingkai({ site, rel, judul: h.judul, kepala: ruang.kepala }) : ruang,
      body: `<link rel="stylesheet" href="${rel}assets/css/ruang-alat.css">${(h.gaya || []).map((f) => `<link rel="stylesheet" href="${rel}assets/css/${f}">`).join('')}<div ${h.kait}><p class="ka-muat" role="status">Memuat…</p></div>
    ${h.tex ? TEX(rel) : ''}${h.impor ? IMPOR(rel) : ''}${h.guru ? `<template data-skrip-guru>${h.guru.map((f) => `<script src="${rel}assets/js/${f}"></script>`).join('')}</template>` : ''}`,
    })];
  });
}

module.exports = { ALAT, halaman, HALAMAN };

// konsol.html, the first page of the managers (docs/konsol.md). Only a shell behind the gate
// (gerbang.js): src/assets/js/konsol*.js fill it with what the server gives to a manager.
'use strict';
const { layout } = require('./templates');
const Ruang = require('./kursus-ruang-templates');
const Kursus = require('./kursus-bingkai');
const { bingkai } = require('./konsol-bingkai');

const SKRIP = ['konsol-hitung.js', 'konsol-grafik.js', 'konsol-pantau.js', 'konsol-jurnal.js', 'konsol-statistik.js', 'konsol.js'];
function konsolPage({ site }) {
  return layout({
    site, rel: '', title: 'Konsol', pengelola: true, bodyClass: 'tool-page kelola-page kursus-kerja rk kn', skrip: [...Ruang.ALAT, ...SKRIP],
    bingkai: bingkai({ site, judul: 'Ringkasan', kepala: Kursus.ruang({ site, rel: '', judul: '', mode: ['pengelola'] }).kepala }),
    body: '<div data-konsol><p class="ka-muat" role="status">Memuat…</p></div>',
  });
}
module.exports = { konsolPage, SKRIP };

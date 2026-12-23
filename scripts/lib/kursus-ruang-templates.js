// The pages of the courses behind a login (docs/kursus.md). Only shells: the scripts fill them with what
// the server gives to this account. Looks: src/assets/css/kursus.css.
'use strict';
const { escapeHtml: e } = require('./tex');
const { layout } = require('./templates');

const ALAT = ['aman.js', 'konteslib.js', 'kontes-alat.js', 'kursus-alat.js'];
const TEX = (rel) => `<script src="${rel}assets/katex/katex.min.js"></script><script src="${rel}assets/js/tex.js"></script>`;
// stylesheets and what the scripts need from site.yml
function kepala(rel, site) {
  const jual = site.jual || {}, r = jual.rekening;
  const isi = { nama: site.title, wa: String(jual.whatsapp || ''), rekening: r && r.nomor ? { bank: r.bank, nomor: String(r.nomor), nama: r.nama } : null };
  return ['kontes', 'kelola-kontes', 'kursus'].map((f) => `<link rel="stylesheet" href="${rel}assets/css/${f}.css">`).join('')
    + `<script type="application/json" data-kursus>${JSON.stringify(isi).replace(/</g, '\\u003c')}</script>`;
}

// file: { judul, kait: hook of the script, skrip, remah: crumbs before the title, h1: false when the script makes it, tex }
const HALAMAN = {
  'kursus/saya.html': { judul: 'Kelasku', kait: 'data-kelasku', skrip: ['kursus-saya.js'] },
  'kursus/mengajar.html': { judul: 'Mengajar', kait: 'data-mengajar', skrip: ['kursus-pengajar.js', 'kursus-saya.js'] },
  'kursus/ruang.html': { judul: 'Kelas', kait: 'data-kelas-ruang', skrip: ['kursus-tugas.js', 'kursus-rapor.js', 'kursus-ruang.js'], remah: [['saya.html', 'Kelasku']], h1: false },
  'kursus/susun.html': { judul: 'Susun tugas', kait: 'data-susun', skrip: ['daftar.js', 'kursus-susun.js'], remah: [['mengajar.html', 'Mengajar']], tex: true },
  'kursus/tugas.html': { judul: 'Tugas', kait: 'data-kerja', skrip: ['kursus-kerja.js'], remah: [['saya.html', 'Kelasku']], h1: false, tex: true },
  'kursus/periksa.html': { judul: 'Nilai tugas', kait: 'data-periksa', skrip: ['kursus-periksa.js'], remah: [['mengajar.html', 'Mengajar']], h1: false, tex: true },
  'kursus/rapor.html': { judul: 'Rapor', kait: 'data-rapor', skrip: ['kursus-rapor.js'], remah: [['saya.html', 'Kelasku']], h1: false, kelas: 'boleh-cetak' },
  'kursus/bantuan.html': { judul: 'Bantuan kelas', kait: 'data-bantuan', skrip: ['kursus-bantuan.js'] },
  'kelola-kursus.html': { judul: 'Kelola kursus', kait: 'data-kelola-kursus', skrip: ['kursus-pengajar.js', 'kelola-kursus-lain.js', 'kelola-kursus.js'], remah: [['kelola.html', 'Kelola']] },
};

function halaman({ site }) {
  return Object.entries(HALAMAN).map(([file, h]) => {
    const rel = '../'.repeat(file.split('/').length - 1);
    const remah = [[`${rel}index.html`, 'Beranda'], ...(rel ? [['index.html', 'Kursus']] : []), ...(h.remah || [])].map(([href, t]) => `<a href="${href}">${e(t)}</a> › `).join('');
    return [file, layout({
      site, rel, title: h.judul, nav: 'kursus', bodyClass: `tool-page kelola-page kursus-kerja${h.kelas ? ` ${h.kelas}` : ''}`, skrip: [...ALAT, ...h.skrip],
      body: `${kepala(rel, site)}
    <nav class="crumbs">${remah}<span data-remah>${e(h.judul)}</span></nav>
    ${h.h1 === false ? '' : `<h1>${e(h.judul)}</h1>`}
    <div ${h.kait}><p class="ka-muat" role="status">Memuat…</p></div>
    ${h.tex ? TEX(rel) : ''}`,
    })];
  });
}

module.exports = { ALAT, kepala, halaman, HALAMAN };

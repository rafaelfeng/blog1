// The pages of the payments (docs/pembayaran.md). Only shells: bayar.js and kelola-bayar.js fill them
// with what the server gives to this account (supabase/bayar.sql).
'use strict';
const { layout } = require('./templates');
const Ruang = require('./kursus-ruang-templates');
const Kursus = require('./kursus-bingkai');
const { bingkai } = require('./konsol-bingkai');

const CSS = (rel, L) => L.map((f) => `<link rel="stylesheet" href="${rel}assets/css/${f}.css">`).join('');

function bayarPage({ site }) {
  const jual = site.jual || {}, r = jual.rekening;
  const isi = { wa: String(jual.whatsapp || ''), rekening: r && r.nomor ? { bank: r.bank, nomor: String(r.nomor), nama: r.nama } : null };
  return layout({
    site, rel: '', title: 'Pembayaran', khusus: 'anggota', bodyClass: 'tool-page kelola-page bayar-page', skrip: ['konteslib.js', 'kontes-alat.js', 'bayar.js'],
    body: `${CSS('', ['kontes', 'kelola-kontes', 'kursus', 'bayar'])}
    <nav class="crumbs"><a href="index.html">Beranda</a> › <a href="akun.html">Akun</a> › Pembayaran</nav>
    <h1>Pembayaran</h1>
    <p class="muted">Transfer, lalu unggah buktinya di sini. Pengelola mencocokkannya dengan rekening, biasanya dalam 1×24 jam.</p>
    <div data-bayar-halaman><p class="ka-muat" role="status">Memuat…</p></div>
    <script type="application/json" data-bayar>${JSON.stringify(isi).replace(/</g, '\\u003c')}</script>`,
  });
}
function kelolaBayarPage({ site }) {
  return layout({
    site, rel: '', title: 'Pembayaran', pengelola: true, bodyClass: 'tool-page kelola-page kursus-kerja rk kn', skrip: [...Ruang.ALAT, 'bayar.js', 'kelola-bayar.js'],
    bingkai: bingkai({ site, judul: 'Pembayaran', kepala: Kursus.ruang({ site, rel: '', judul: '', mode: ['pengelola'] }).kepala + CSS('', ['bayar']) }),
    body: '<div data-kelola-bayar><p class="ka-muat" role="status">Memuat…</p></div>',
  });
}
module.exports = { bayarPage, kelolaBayarPage };

// simulasi/index.html: mock exams made of the problems of the bank. The page is a shell with an
// introduction; src/assets/js/simulasi.js does everything else. Looks: src/assets/css/simulasi.css.
'use strict';
const { layout } = require('./templates');

const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');

function simulasiPage({ site, tax, reg, items, papan }) {
  const rel = '../', bidang = tax.bidang || [];
  const isi = {
    bidang: Object.fromEntries(bidang.map((b) => [b.id, b.nama])),
    topik: Object.fromEntries(bidang.flatMap((b) => (b.topik || []).map((t) => [t.id, t.nama]))),
    lomba: Object.fromEntries(reg.map((c) => [c.kode, c.singkat || c.kode])),
  };
  // an answer sheet, half filled in: drawn here, so that no picture has to load
  const lembar = [2, 0, 3, 1, 2, 4, 0].map((isian, b) => [0, 1, 2, 3, 4].map((k) => `<circle cx="${70 + k * 34}" cy="${40 + b * 30}" r="10"${k === isian && b < 5 ? ' class="p"' : ''}/>`).join('') + `<path d="M30 ${40 + b * 30}h14"/>`).join('');
  const body = `<header class="sm-hero">
      <div><h1>Simulasi ujian</h1>
        <p>Rasakan suasana lomba sebelum harinya tiba. Pilih naskah asli atau racik sendiri, kerjakan dengan waktu berjalan, lalu lihat topik mana yang sudah kuat dan soal mana yang makan waktu.</p>
        <p class="sm-angka"><span><strong>${papan.toLocaleString('id-ID')}</strong> naskah asli</span><span><strong>${items.length.toLocaleString('id-ID')}</strong> soal untuk diracik</span></p></div>
      <svg viewBox="0 0 240 260" aria-hidden="true"><rect x="8" y="8" width="224" height="244" rx="18"/>${lembar}</svg>
    </header>
    <div data-simulasi><p class="muted" role="status">Memuat bank soal…</p></div>
    <noscript><p class="muted">Simulasi memerlukan JavaScript.</p></noscript>
    <script type="application/json" data-simulasi-isi>${json(isi)}</script>
    ${['kontes', 'kelola-kontes', 'alat-ujian', 'ruang-ujian', 'jaga-ujian', 'simulasi'].map((f) => `<link rel="stylesheet" href="${rel}assets/css/${f}.css">`).join('')}
    ${['daftar', 'aman', 'answers', 'konteslib', 'kontes-alat', 'alat-ujian', 'jaga-ujian', 'jaga-atur', 'simulasi'].map((f) => `<script src="${rel}assets/js/${f}.js"></script>`).join('')}`;
  return layout({ site, rel, title: 'Simulasi ujian', nav: 'latihan', bodyClass: 'tool-page bank-page paket-do sm clean', body });
}

module.exports = { simulasiPage };

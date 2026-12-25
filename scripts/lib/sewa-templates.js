// Pages for organizers who rent the site (docs/rental.md). Behaviour: src/assets/js/sewa.js,
// looks: src/assets/css/sewa.css.
//   sewa.html               plans and the request form
//   penyelenggara.html      the organizer's own space: use, look, team
//   sewa-kontes.html        the contest manager (kelola-kontes.html) for one space
//   kontes/oleh/index.html  the public page of an organizer, ?o=<address>
//   kelola-sewa.html        the site manager: requests, limits, use
'use strict';

const { escapeHtml: e } = require('./tex');
const { layout } = require('./templates');
const { bingkai } = require('./konsol-bingkai');

const angka = (n) => Number(n).toLocaleString('id-ID');
const rupiah = (n) => `Rp${angka(n)}`;
const kabar = '<p class="login-msg" data-kabar role="status"></p>';

// site.yml `sewa` (docs/rental.md): null when off. Stops the build for a plan that the database could not use.
function config(site) {
  const s = site.sewa;
  if (!site.server || !s || s.aktif === false) return null;
  const paket = Object.entries(s.paket || {}).map(([kode, p]) => {
    if (!/^[a-z0-9-]{1,30}$/.test(kode)) throw new Error(`site.yml sewa.paket: "${kode}" must be small letters, digits and hyphens`);
    const x = { kode, nama: String(p.nama || kode), harga: Number(p.harga || 0), kontes: Number(p.kontes), peserta: Number(p.peserta), hari: Number(p.hari), foto: Number(p.foto) };
    for (const n of ['kontes', 'peserta', 'hari', 'foto']) if (!Number.isInteger(x[n]) || x[n] < 1) throw new Error(`site.yml sewa.paket.${kode}.${n} must be a whole number of 1 or more`);
    if (!Number.isInteger(x.harga) || x.harga < 0) throw new Error(`site.yml sewa.paket.${kode}.harga must be a whole number of rupiah`);
    return x;
  });
  if (!paket.length) throw new Error('site.yml sewa.paket: write at least one plan, or sewa: { aktif: false }');
  return { paket };
}

const lama = (hari) => (hari % 365 === 0 ? `${hari / 365} tahun` : hari % 30 === 0 ? `${hari / 30} bulan` : `${hari} hari`);

function halaman({ site, rel = '', title, cls = '', body, nav = '', pengelola = false, bingkai = null }) {
  return layout({
    site, rel, title, nav, pengelola, bingkai, bodyClass: `tool-page sewa-page ${cls}`, skrip: ['merek.js', 'sewa.js'],
    body: `<link rel="stylesheet" href="${rel}assets/css/sewa.css">
    ${body}
    <script type="application/json" data-sewa>${JSON.stringify({ paket: site.sewa.paket, wa: String((site.kelas || {}).whatsapp || (site.jual || {}).whatsapp || '').replace(/\D/g, '').replace(/^0/, '62') }).replace(/</g, '\\u003c')}</script>`,
  });
}

function sewaPage({ site }) {
  const { paket } = site.sewa;
  const kartu = paket.map((p, i) => `<label class="sw-paket"><input type="radio" name="paket" value="${e(p.kode)}"${i === 0 ? ' checked' : ''}>
            <span class="sw-paket-nama">${e(p.nama)}</span>
            <strong>${p.harga ? rupiah(p.harga) : 'Tanya harga'}</strong>
            <span>${angka(p.kontes)} kontes, masing-masing sampai ${angka(p.peserta)} peserta</span>
            <span>Berlaku ${lama(p.hari)}</span>
            <span>Foto jawaban uraian sampai ${angka(p.foto)} MB, kira-kira ${angka(Math.round(p.foto * 2.5))} foto</span></label>`).join('');
  return halaman({
    site, title: 'Adakan kontesmu di sini', cls: 'sewa-minta',
    body: `<nav class="crumbs"><a href="index.html">Beranda</a> › Untuk penyelenggara</nav>
    <h1>Adakan kontes matematikamu di sini</h1>
    <p class="tool-lead">Punya soal dan peserta, tapi belum punya tempatnya? Pakai ruang kontes kami dengan nama, logo, dan warnamu sendiri. Pesertamu cukup membuat akun gratis.</p>
    <ul class="sw-isi">
      <li><strong>Ruang kerja sendiri</strong><span>Soal, peserta, dan nilaimu hanya bisa dilihat timmu, bukan penyelenggara lain.</span></li>
      <li><strong>Isian dan uraian</strong><span>Isian dinilai otomatis. Uraian difoto peserta, lalu dinilai panitia dan pemeriksa pilihanmu.</span></li>
      <li><strong>Waktu diatur server</strong><span>Setiap peserta punya waktu kerja sendiri, dan soal tertutup sampai ia mulai.</span></li>
      <li><strong>Hasil lengkap</strong><span>Papan skor, medali, pembahasan, dan unduhan nilai.</span></li>
    </ul>
    <div data-minta-punya></div>
    <form class="login-card sw-form" data-minta method="post">
      <h2>Ajukan ruang</h2>
      <fieldset class="sw-pilihan"><legend>Paket</legend>${kartu}</fieldset>
      <div class="ag-dua">
        <label>Nama penyelenggara <small>tampil di halaman kontes dan sertifikat</small> <input name="nama" minlength="3" maxlength="80" autocomplete="organization" required></label>
        <label>Alamat halaman <small data-alamat>huruf kecil, angka, dan tanda hubung</small> <input name="slug" minlength="3" maxlength="40" pattern="[a-z0-9][a-z0-9\\-]*[a-z0-9]" title="Huruf kecil, angka, dan tanda hubung, misalnya klub-olimpiade" autocapitalize="none" spellcheck="false" required></label>
        <label>No. WhatsApp <small>untuk konfirmasi dan pembayaran</small> <input name="wa" type="tel" autocomplete="tel" maxlength="20" pattern="[0-9+ ().\\-]{8,20}" title="Nomor telepon, misalnya 081234567890" required></label>
        <label>Keterangan singkat <small>tidak wajib, tampil di halamanmu</small> <input name="tentang" maxlength="400"></label>
      </div>
      <label>Kontes apa yang ingin kamu adakan? <small>jenis kontes, perkiraan tanggal, dan jumlah peserta</small> <textarea name="keperluan" rows="3" maxlength="1000"></textarea></label>
      <button class="btn" type="submit">Kirim permintaan</button>
      ${kabar}
      <p class="login-note">Ruangmu dibuka setelah permintaan ini disetujui pengelola situs. Email dan nomor WhatsApp peserta tidak dibagikan kepada penyelenggara.</p>
    </form>
    <section class="login-card sw-form" data-minta-masuk hidden>
      <h2>Masuk untuk mengajukan ruang</h2>
      <p>Ruangnya menempel pada akunmu. Jadi daftar dulu, gratis, nanti kamu kembali ke halaman ini.</p>
      <p class="akun-actions"><a class="btn" href="daftar.html" data-login-return>Daftar gratis</a><a class="btn btn-ghost" href="login.html" data-login-return>Masuk</a></p>
    </section>`,
  });
}

// everything inside is made by sewa.js
const kosong = (atribut) => `<div ${atribut}></div>`;
function ruangPage({ site }) {
  return halaman({
    site, title: 'Ruang penyelenggara', cls: 'sewa-ruang',
    body: `<nav class="crumbs"><a href="index.html">Beranda</a> › <a href="akun.html">Akun</a> › Ruang penyelenggara</nav>
    <h1 data-judul>Ruang penyelenggara</h1>
    <p class="login-msg" data-kabar role="status">Memuat…</p>
    ${kosong('data-ruang-sewa')}`,
  });
}
function kelolaSewaPage({ site }) {
  return halaman({
    site, title: 'Penyewa', pengelola: true, bingkai: bingkai({ site, judul: 'Penyewa' }), cls: 'kelola-page sewa-kelola kn',
    body: `<h1>Penyewa</h1>
    <p class="login-msg" data-kabar role="status">Memuat…</p>
    ${kosong('data-kelola-sewa')}`,
  });
}
function olehPage({ site }) {
  return halaman({
    site, rel: '../../', title: 'Penyelenggara', cls: 'sewa-oleh', nav: 'kontes',
    body: `<link rel="stylesheet" href="../../assets/css/kontes.css">
    <nav class="crumbs"><a href="../../index.html">Beranda</a> › <a href="../index.html">Kontes</a> › <span data-oleh-nama>Penyelenggara</span></nav>
    <div data-oleh><h1>Memuat…</h1></div>
    <script src="../../assets/js/konteslib.js"></script>`,
  });
}

// The contest manager as it is, with its calls sent to one space (src/assets/js/sewa-rpc.js).
function kontesPage(html) {
  const tanda = /<script src="assets\/js\/kelola-kontes\.js/, remah = /<nav class="crumbs">.*<\/nav>/;
  if (!tanda.test(html) || !remah.test(html)) throw new Error('sewa-templates.js: kelola-kontes.html changed (script kelola-kontes.js or the crumbs); sewa-kontes.html is made from it');
  return html.replace(tanda, '<script src="assets/js/sewa-rpc.js"></script>\n$&')
    .replace(remah, '<nav class="crumbs"><a href="index.html">Beranda</a> › <a href="penyelenggara.html" data-ruang-tautan>Ruang penyelenggara</a> › Kelola kontes</nav>');
}

// name, logo and color of the organizer on the pages of one contest (src/assets/js/merek.js)
function denganMerek(html) {
  const rel = /<body[^>]*data-root="([^"]*)"/.exec(html);
  if (!rel) throw new Error('sewa-templates.js: data-root not found on the contest page');
  return html.replace('</body>', () => `<link rel="stylesheet" href="${rel[1]}assets/css/sewa.css">\n<script src="${rel[1]}assets/js/merek.js"></script>\n</body>`);
}

module.exports = { config, denganMerek, sewaPage, ruangPage, kelolaSewaPage, olehPage, kontesPage };

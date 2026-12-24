// Discussion under the problems of the bank, error reports, email reminders (docs/diskusi.md).
// Only shells: src/assets/js/utas.js, diskusi.js, kelola-diskusi.js and pengingat.js fill them in.
'use strict';

const { escapeHtml: e } = require('./tex');
const { layout } = require('./templates');

const css = (rel) => `<link rel="stylesheet" href="${rel}assets/css/diskusi.css">`;

// A row of its own: the member's dashboard hides the row with "Tandai sudah dikerjakan". diskusi.js opens the form, or the login page for a visitor.
const tombolLapor = (site) => (site.server ? '<p class="dk-lapor no-print"><button type="button" class="dk-aksi" data-lapor-soal>Ada yang salah? Laporkan kesalahan</button></p>' : '');

// There are more than ten thousand problem pages, so this stays short.
const diskusi = ({ site, rel, id }) => (site.server ? `${css(rel)}
    <section class="dk" id="diskusi" data-diskusi="${e(id)}" aria-labelledby="dk-judul">
      <h2 id="dk-judul">Diskusi</h2>
      <div data-dk-isi><div class="dk-tamu"><p>Masuk untuk membaca diskusi soal ini, bertanya, dan membagikan cara lain.</p>
      <p class="akun-actions"><a class="btn" href="${rel}daftar.html" data-login-return>Daftar gratis</a> <a class="btn btn-ghost" href="${rel}login.html" data-login-return>Masuk</a></p></div></div>
    </section>` : '');

// one more block in the settings of the account page, once emails can be sent (site.yml server.pengingat)
const pengaturanSurel = (site) => (site.server && site.server.pengingat ? `<details class="ak-atur" id="pengingat"><summary>Pengingat lewat email</summary><form class="login-card ag-lebar" data-pengingat method="post">
          <p>Dikirim ke <strong data-pg-email>email akunmu</strong>. Tidak ada email lain selain yang kamu pilih.</p>
          <label class="ag-setuju"><input type="checkbox" name="harian"> <span><strong>Soal harian.</strong> Satu email setiap pagi berisi tautan ke soal hari itu.</span></label>
          <label class="ag-setuju"><input type="checkbox" name="kontes"> <span><strong>Kontes.</strong> Sehari sebelum kontes dimulai, dan sekali lagi menjelang mulai.</span></label>
          <button class="btn" type="submit" disabled>Simpan</button><p class="login-msg" data-kabar role="status"></p></form></details>` : '');

// one more part of kelola.html
const kelolaBagian = () => `<h2>Diskusi dan laporan</h2>
        <p class="muted" data-kd-ringkas>Laporan kesalahan soal, komentar yang dilaporkan, dan anggota yang diblokir.</p>
        <p><a class="btn" href="kelola-diskusi.html">Kelola diskusi</a></p>`;

function kelolaDiskusiPage({ site }) {
  return layout({
    site, rel: '', title: 'Kelola diskusi', pengelola: true, bodyClass: 'tool-page kelola-page', skrip: ['tulisan.js', 'kelola-diskusi.js'],
    body: `${css('')}
    <nav class="crumbs"><a href="index.html">Beranda</a> › <a href="kelola.html">Kelola</a> › Diskusi</nav>
    <h1>Kelola diskusi</h1>
    <p class="login-msg" data-kabar role="status">Memuat…</p>
    <div data-kd hidden></div>`,
  });
}

// opened from the link in an email, without login
function berhentiPage({ site }) {
  return layout({
    site, rel: '', title: 'Berhenti menerima email', bodyClass: 'login-page', skrip: ['pengingat.js'],
    body: `<section class="login-card" data-berhenti>
      <h1>Pengingat lewat email</h1>
      <p class="login-msg" data-kabar role="status">Memuat…</p>
      <p class="akun-actions" data-pilihan></p>
      <p class="login-note">Pilihan ini bisa diubah kapan saja di halaman <a href="akun.html#pengingat">Akun</a>.</p>
    </section>`,
  });
}

module.exports = { tombolLapor, diskusi, pengaturanSurel, kelolaBagian, kelolaDiskusiPage, berhentiPage };

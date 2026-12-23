// Pages of members, built only when site.yml has a server: sign-up, password, account and the
// manager's page. Behaviour: src/assets/js/anggota.js. Looks: src/assets/css/akun.css.
'use strict';

const { escapeHtml: e } = require('./tex');
const { layout, pdfBlock } = require('./templates');

const PROVINSI = ['Aceh', 'Bali', 'Banten', 'Bengkulu', 'DI Yogyakarta', 'DKI Jakarta', 'Gorontalo', 'Jambi', 'Jawa Barat', 'Jawa Tengah', 'Jawa Timur', 'Kalimantan Barat', 'Kalimantan Selatan', 'Kalimantan Tengah', 'Kalimantan Timur', 'Kalimantan Utara', 'Kepulauan Bangka Belitung', 'Kepulauan Riau', 'Lampung', 'Maluku', 'Maluku Utara', 'Nusa Tenggara Barat', 'Nusa Tenggara Timur', 'Papua', 'Papua Barat', 'Papua Barat Daya', 'Papua Pegunungan', 'Papua Selatan', 'Papua Tengah', 'Riau', 'Sulawesi Barat', 'Sulawesi Selatan', 'Sulawesi Tengah', 'Sulawesi Tenggara', 'Sulawesi Utara', 'Sumatera Barat', 'Sumatera Selatan', 'Sumatera Utara', 'Luar negeri'];
const PERAN = ['Siswa SD', 'Siswa SMP', 'Siswa SMA', 'Mahasiswa', 'Guru / pembina', 'Orang tua', 'Lainnya'];

const waSitus = (site) => String((site.jual || {}).whatsapp || '');
const pilih = (nama, daftar, kosong) => `<select name="${nama}" required><option value="">${kosong}</option>${daftar.map((x) => `<option>${e(x)}</option>`).join('')}</select>`;
const isianData = `<label>Nama lengkap <input name="nama" autocomplete="name" minlength="3" maxlength="80" required></label>
        <div class="ag-dua">
          <label>Saya ${pilih('peran', PERAN, 'Pilih')}</label>
          <label>Provinsi ${pilih('provinsi', PROVINSI, 'Pilih')}</label>
        </div>
        <div class="ag-dua">
          <label>Sekolah / lembaga <input name="sekolah" autocomplete="organization" maxlength="100" required></label>
          <label>No. WhatsApp <small>tidak wajib</small> <input name="wa" type="tel" autocomplete="tel" maxlength="20" pattern="[0-9+ ().\\-]{8,20}" title="Nomor telepon, misalnya 081234567890"></label>
        </div>`;
const sandiBaru = (label) => `<label>${label} <small>minimal 8 karakter</small> <input name="sandi" type="password" autocomplete="new-password" minlength="8" maxlength="72" required></label>`;
const kabar = '<p class="login-msg" data-kabar role="status"></p>';

function daftarPage({ site }) {
  const wa = waSitus(site);
  return layout({
    site, rel: '', title: 'Daftar', bodyClass: 'login-page',
    body: `<section class="login-card ag-lebar">
      <h1>Daftar gratis</h1>
      <p>Akunmu langsung aktif setelah data ini dikirim: seluruh bank soal, solusinya, dan kontes. Sudah punya akun? <a href="login.html" data-bawa-next>Masuk</a></p>
      <form data-daftar method="post">
        ${isianData}
        <div class="ag-dua">
          <label>Email <input name="email" type="email" autocomplete="email" maxlength="120" required></label>
          ${sandiBaru('Kata sandi')}
        </div>
        <label class="ag-setuju"><input type="checkbox" required> <span>Saya setuju data ini disimpan untuk akun, kontes, dan keanggotaan di situs ini. Nama dan sekolah tampil di papan skor kontes yang saya ikuti. Jika saya belum 18 tahun, orang tua atau wali mengizinkan.</span></label>
        <button class="btn" type="submit">Buat akun</button>
        ${kabar}
      </form>
      ${wa ? `<p class="login-note">Datamu tidak dijual dan tidak dibagikan ke pihak lain. Untuk menghapus akun, hubungi WhatsApp ${e(wa)}.</p>` : ''}
    </section>`,
  });
}

function sandiPage({ site }) {
  const wa = waSitus(site);
  return layout({
    site, rel: '', title: 'Kata sandi', bodyClass: 'login-page',
    body: `<section class="login-card" data-sandi>
      <div data-sandi-minta>
        <h1>Lupa kata sandi</h1>
        <p class="login-msg no" data-sandi-galat hidden>Tautan itu sudah dipakai atau kedaluwarsa. Minta tautan baru.</p>
        ${site.server.email ? `<p>Tulis email akunmu. Kami kirim tautan untuk membuat kata sandi baru.</p>
        <form data-lupa method="post"><label>Email <input name="email" type="email" autocomplete="email" required></label><button class="btn" type="submit">Kirim tautan</button>${kabar}</form>`
    : `<p>Kirim pesan WhatsApp ke <a href="https://wa.me/${e((site.kelas || {}).whatsapp || '')}">${e(wa)}</a> dengan email akunmu. Kami buatkan kata sandi baru, lalu kamu bisa menggantinya di halaman Akun.</p>`}
      </div>
      <div data-sandi-baru hidden>
        <h1>Buat kata sandi baru</h1>
        <form data-ganti method="post">${sandiBaru('Kata sandi baru')}<button class="btn" type="submit">Simpan</button>${kabar}</form>
      </div>
      <p class="login-note"><a href="login.html">Kembali ke halaman masuk</a></p>
    </section>`,
  });
}

// For members and for the older accounts (teachers, buyers); kelas.js fills in the summary
function akunPage({ site, books }) {
  const jual = site.kelas && site.kelas.aktif;
  const pdfs = books.map((b) => pdfBlock(b, { rel: `${b.slug}/` }).replace(/data-pdf-src/g, 'data-only-allowed data-pdf-src')).join('');
  return layout({
    site, rel: '', title: 'Akun', bodyClass: 'tool-page akun-page',
    body: `<nav class="crumbs"><a href="index.html">Beranda</a> › Akun</nav>
    <h1 data-akun-segar>Akun</h1>
    <section data-akun-in hidden>
      <p class="akun-actions" data-pengelola hidden><a class="btn" href="kelola.html">Kelola anggota dan pesanan</a></p>
      <div class="akun-status" data-akun-status></div>
      <p class="beli-sudah" data-pesanan hidden></p>
      ${jual ? `<div data-tanpa-buku hidden><h2>Buku</h2><p>Materi, latihan, petunjuk, dan PDF buku terbuka dengan keanggotaan buku.</p><p><a class="btn" href="beli.html">Lihat keanggotaan buku</a></p></div>` : ''}
      ${pdfs ? `<h2>Unduh buku</h2><p class="muted">Untuk pemilik keanggotaan buku. Setiap halaman PDF diberi nama, sekolah, email, dan ID akun Anda. Mohon tidak menyebarkannya.</p>${pdfs}` : ''}
      <div data-anggota hidden>
        <h2>Data diri</h2>
        <form class="login-card ag-lebar" data-profil method="post">${isianData}<button class="btn" type="submit">Simpan</button>${kabar}</form>
        <h2>Ganti kata sandi</h2>
        <form class="login-card ag-lebar" data-ganti method="post">${sandiBaru('Kata sandi baru')}<button class="btn" type="submit">Ganti</button>${kabar}</form>
      </div>
      <p><button type="button" class="btn btn-ghost" data-logout>Keluar</button></p>
    </section>
    <section data-akun-out>
      <p>Kamu belum masuk.</p>
      <p class="akun-actions"><a class="btn" href="login.html">Masuk</a><a class="btn btn-ghost" href="daftar.html">Daftar gratis</a></p>
    </section>`,
  });
}

// Only a shell: the server gives the data to managers and to nobody else
function kelolaPage({ site }) {
  return layout({
    site, rel: '', title: 'Kelola', bodyClass: 'tool-page kelola-page',
    body: `<nav class="crumbs"><a href="index.html">Beranda</a> › <a href="akun.html">Akun</a> › Kelola</nav>
    <h1>Kelola situs</h1>
    <div data-kelola>
      <p class="login-msg" data-kabar role="status">Memuat…</p>
      <div data-isi hidden>
        <h2>Pesanan buku</h2>
        <p class="muted">Periksa transfernya, lalu tekan Aktifkan. Buku langsung terbuka di akun anggota.</p>
        <div data-daftar-pesanan></div>
        <h2>Anggota</h2>
        <p class="muted" data-jumlah></p>
        <input class="ag-cari" type="search" data-cari placeholder="Cari nama, sekolah, email, atau nomor" aria-label="Cari anggota">
        <div data-daftar-anggota></div>
        <p class="akun-actions"><button type="button" class="btn btn-ghost" data-sebelum hidden>Lebih baru</button><button type="button" class="btn btn-ghost" data-sesudah hidden>Lebih lama</button></p>
        <h2>Kontes resmi</h2>
        <div data-daftar-kontes></div>
      </div>
    </div>`,
  });
}

// Without this file Cloudflare Pages answers every wrong address with the front page. It is
// shown at any depth, so it uses no other file.
function halaman404({ site }) {
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Halaman tidak ditemukan · ${e(site.title)}</title>
<style>body{font:17px/1.6 Arial,sans-serif;background:#F6F5F2;color:#1B1B1B;display:grid;place-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box}a{color:inherit}</style></head>
<body><main><h1>Halaman tidak ditemukan</h1><p>Alamatnya mungkin berubah atau salah ketik.</p><p><a href="/" id="awal">Ke beranda ${e(site.title)}</a></p></main>
<script>if (/\\.github\\.io$/.test(location.hostname)) document.getElementById('awal').href = '/' + location.pathname.split('/')[1] + '/';</script></body></html>
`;
}

module.exports = { daftarPage, sandiPage, akunPage, kelolaPage, halaman404 };

// Pages of members: account (always), and with a server in site.yml sign-up, password and the
// manager's page. Behaviour: src/assets/js/anggota.js. Looks: src/assets/css/akun.css.
'use strict';

const { escapeHtml: e } = require('./tex');
const { layout, pdfButton, denganSisi, tujuanTag } = require('./templates');
const { bingkai } = require('./konsol-bingkai');
const { urlBeli } = require('./kelas');
const Diskusi = require('./diskusi-templates');

const PROVINSI = ['Aceh', 'Bali', 'Banten', 'Bengkulu', 'DI Yogyakarta', 'DKI Jakarta', 'Gorontalo', 'Jambi', 'Jawa Barat', 'Jawa Tengah', 'Jawa Timur', 'Kalimantan Barat', 'Kalimantan Selatan', 'Kalimantan Tengah', 'Kalimantan Timur', 'Kalimantan Utara', 'Kepulauan Bangka Belitung', 'Kepulauan Riau', 'Lampung', 'Maluku', 'Maluku Utara', 'Nusa Tenggara Barat', 'Nusa Tenggara Timur', 'Papua', 'Papua Barat', 'Papua Barat Daya', 'Papua Pegunungan', 'Papua Selatan', 'Papua Tengah', 'Riau', 'Sulawesi Barat', 'Sulawesi Selatan', 'Sulawesi Tengah', 'Sulawesi Tenggara', 'Sulawesi Utara', 'Sumatera Barat', 'Sumatera Selatan', 'Sumatera Utara', 'Luar negeri'];
// the grade sets the level focus of the site (src/assets/js/fokus-awal.js); the school year is added there
const KELAS = [['SD', 1, 6], ['SMP', 7, 9], ['SMA', 10, 12]];
const PERAN = ['Mahasiswa', 'Guru / pembina', 'Orang tua', 'Lainnya'];
const pilihPeran = `<select name="peran" required><option value="">Pilih</option>${KELAS.map(([j, a, b]) => `<optgroup label="Siswa ${j}">${Array.from({ length: b - a + 1 }, (_, i) => `<option value="Siswa ${j} kelas ${a + i}">Kelas ${a + i} ${j}</option>`).join('')}</optgroup>`).join('')}<optgroup label="Bukan siswa">${PERAN.map((x) => `<option>${e(x)}</option>`).join('')}</optgroup></select>`;

const waSitus = (site) => String((site.jual || {}).whatsapp || '');
const pilih = (nama, daftar, kosong) => `<select name="${nama}" required><option value="">${kosong}</option>${daftar.map((x) => `<option>${e(x)}</option>`).join('')}</select>`;
const isianData = `<label>Nama lengkap <input name="nama" autocomplete="name" minlength="3" maxlength="80" required></label>
        <div class="ag-dua">
          <label>Kelas atau pekerjaan ${pilihPeran}</label>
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
    site, rel: '', title: 'Daftar', bodyClass: 'login-page', skrip: ['tujuan.js'],
    body: tujuanTag(site) + denganSisi(site, `<section class="login-card ag-lebar">
      <h1>Daftar gratis</h1>
      <p>Dengan akun gratis, seluruh arsip soal, solusinya, dan kontesnya terbuka untukmu. <span data-pakai-email hidden>Setelah ini kami kirim email untuk mengaktifkan akunmu.</span> Sudah punya akun? <a href="login.html" data-bawa-next>Masuk</a></p>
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
    </section>`),
  });
}

function sandiPage({ site }) {
  const wa = waSitus(site);
  return layout({
    site, rel: '', title: 'Kata sandi', bodyClass: 'login-page', skrip: ['tujuan.js'],
    body: `${tujuanTag(site)}<section class="login-card" data-sandi>
      <div data-sandi-minta>
        <h1>Lupa kata sandi</h1>
        <p class="login-msg no" data-sandi-galat hidden>Tautan itu sudah dipakai atau kedaluwarsa. Minta tautan baru.</p>
        <div data-pakai-email hidden><p>Tulis email akunmu. Kami kirim tautan untuk membuat kata sandi baru.</p>
        <form data-lupa method="post"><label>Email <input name="email" type="email" autocomplete="email" required></label><button class="btn" type="submit">Kirim tautan</button>${kabar}</form></div>
        <div data-tanpa-email><p>Kirim pesan WhatsApp ke <a href="https://wa.me/${e((site.kelas || {}).whatsapp || '')}">${e(wa)}</a> dengan email akunmu. Kami buatkan kata sandi baru, lalu kamu bisa menggantinya di halaman Akun.</p></div>
      </div>
      <div data-sandi-baru hidden>
        <h1>Buat kata sandi baru</h1>
        <form data-ganti method="post">${sandiBaru('Kata sandi baru')}<button class="btn" type="submit">Simpan</button>${kabar}</form>
      </div>
      <p class="login-note"><a href="login.html" data-bawa-next>Kembali ke halaman masuk</a></p>
    </section>`,
  });
}

// After signing up, when Supabase confirms addresses by email. One section is shown at a time.
function konfirmasiPage({ site }) {
  const wa = waSitus(site);
  const ulang = (label) => `<form data-ulang method="post"><label>Email <input name="email" type="email" autocomplete="email" maxlength="120" required></label><button class="btn btn-ghost" type="submit">${label}</button>${kabar}</form>`;
  return layout({
    site, rel: '', title: 'Aktifkan akun', bodyClass: 'login-page', skrip: ['tujuan.js'],
    body: `${tujuanTag(site)}<section class="login-card" data-konfirmasi>
      <div data-layar="tunggu"><h1>Sebentar…</h1><p>Kami sedang memeriksa tautanmu.</p></div>
      <div data-layar="periksa" hidden>
        <h1>Periksa emailmu</h1>
        <p class="login-msg no" data-belum hidden>Akun ini belum aktif karena emailnya belum dikonfirmasi.</p>
        <p>Kami mengirim email ke <strong data-email></strong>. Buka tautan di dalamnya untuk mengaktifkan akunmu.</p>
        <form data-kode method="post"><label>Atau tulis kode dari email itu <input name="kode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,12}" title="Kode angka dari email" required></label><button class="btn" type="submit">Aktifkan akun</button>${kabar}</form>
        <details class="ak-atur"><summary>Belum menerima email?</summary>
          <p>Tunggu satu atau dua menit, lalu periksa folder spam dan promosi. Pastikan alamatnya benar. Kamu bisa meminta email baru di sini.</p>
          ${ulang('Kirim ulang email')}
          <p class="login-note">Alamatnya salah? <a href="daftar.html">Daftar lagi dengan email yang benar</a>.${wa ? ` Masih terkendala? Hubungi WhatsApp ${e(wa)}.` : ''}</p></details>
      </div>
      <div data-layar="aktifkan" hidden>
        <h1>Aktifkan akunmu</h1>
        <p>Tinggal satu langkah. Tekan tombol ini untuk mengonfirmasi emailmu.</p>
        <p class="akun-actions"><button type="button" class="btn" data-aktifkan>Aktifkan akun</button></p>
        ${kabar}
      </div>
      <div data-layar="habis" hidden>
        <h1>Tautan ini tidak berlaku lagi</h1>
        <p>Tautan hanya bisa dipakai sekali dan ada batas waktunya. Jika kamu sudah mengaktifkan akun, langsung <a href="login.html">masuk</a> saja. Jika belum, minta email baru.</p>
        ${ulang('Kirim email baru')}
      </div>
      <div data-layar="siap" hidden>
        <h1>Akunmu aktif</h1>
        <p>Bank soal, solusinya, dan kontes sudah terbuka untukmu.</p>
        <p class="akun-actions"><a class="btn" href="mulai.html">Lanjutkan</a></p>
      </div>
    </section>`,
  });
}

// The first page of a new member: what they can do here, in the order that fits who they are (the
// choice "Kelas atau pekerjaan" of the form). src/assets/js/mulai.js sends everyone who has a class
// or work here on to that page.
function mulaiPage({ site }) {
  const pilihan = [
    site.kursus && ['siswa guru', 'kursus/index.html', 'Ikut kelas', 'Lihat jadwal dan biayanya'],
    site.rencana && ['siswa guru', 'belajar.html', 'Berlatih sendiri', 'Dasbor dan soal untuk jenjangmu'],
    site.kontes && ['siswa guru', 'kontes/index.html', 'Ikut kontes', 'Jadwal kontes berikutnya'],
    site.hasBank && ['guru', 'koleksi/index.html', 'Cari bahan mengajar', 'Naskah lomba menurut jenjang'],
    site.kursus && ['ortu', 'kursus/index.html', 'Lihat kelas', 'Kelas untuk anakmu dan biayanya'],
    site.kursus && ['ortu', 'kursus/bantuan.html', 'Tanya pengelola', 'Soal kelas, jadwal, atau pembayaran'],
    site.hasBank && ['ortu', 'koleksi/index.html', 'Lihat bank soal', 'Soal yang dipakai anakmu berlatih'],
  ].filter(Boolean);
  return layout({
    site, rel: '', title: 'Mulai', khusus: 'anggota', bodyClass: 'tool-page mulai-page clean', skrip: ['tujuan.js', 'mulai.js', ...(site.kursus ? ['kelas-kartu.js', 'kelas-depan.js'] : [])],
    body: `${tujuanTag(site)}<link rel="stylesheet" href="assets/css/kelas-kartu.css"><link rel="stylesheet" href="assets/css/depan.css">
    <div data-mulai>
      <p class="muted" data-mulai-muat role="status">Menyiapkan halamanmu…</p>
      <div data-mulai-isi hidden>
        <h1>Selamat datang, <span data-mulai-nama></span></h1>
        <p class="bk-lead">Senang kamu di sini. Mau mulai dari mana?</p>
        ${site.kursus ? `<section class="ml-ortu" data-untuk="ortu" hidden><div><h2>Hubungkan akun anakmu</h2>
          <p>Jadwal, kehadiran, nilai, dan tagihan kelasnya muncul di akunmu. Kamu perlu kode dari akun anakmu.</p></div><p><a class="btn" href="kursus/keluarga.html">Masukkan kode</a></p></section>` : ''}
        <ul class="ak-jalan">${pilihan.map(([u, h, j, k]) => `<li data-untuk="${u}" hidden><a href="${h}"><strong>${j}</strong>${k}</a></li>`).join('')}</ul>
        ${site.kursus ? `<section class="ld-kelasmu" data-depan-kelas aria-labelledby="ml-kelas">
          <header class="ld-head"><h2 id="ml-kelas" data-dk-judul>Kelas yang sedang dibuka</h2><a href="kursus/index.html">Semua kelas</a></header>
          <div data-dk-isi><p class="ld-dk-muat" role="status">Memuat kelas…</p></div></section>` : ''}
      </div>
    </div>`,
  });
}

// The account page, for members and for accounts with a user name. src/assets/js/halaman-akun.js
// fills it in: what the account has (books, contests) and what this browser remembers (progress).
function akunPage({ site, books }) {
  const sv = !!site.server;
  const rak = books.map((b) => {
    const bab = b.parts.flatMap((p) => p.chapters);
    const contoh = bab.find((c) => !c.paid);
    const beli = urlBeli(site, b.slug);
    const pdf = [2, 1].filter((k) => (b.pdfPaid || {})[k]).map((k) => {
      const x = b.pdfPaid[k];
      return pdfButton(`${b.slug}/${x.src}`, k, x.aad, x.file, k === 1 ? 'PDF edisi guru' : 'PDF edisi siswa', ` data-buku="${e(b.slug)}" data-beli="${beli}" data-only-allowed hidden`);
    }).join('');
    return `<li class="ak-buku" data-rak="${e(b.slug)}" data-dijual="${b.jual.aktif ? 1 : 0}" data-soal="${bab.reduce((n, c) => n + c.problems.length, 0)}">
          <img src="${b.sampul}" alt="" width="594" height="844" loading="lazy">
          <div>
            <h3>${e(b.cover.title)}</h3>
            ${b.cover.subtitle ? `<p class="muted">${e(b.cover.subtitle)}</p>` : ''}
            <p class="ak-status" data-rak-status></p>
            <div class="ak-maju" data-rak-maju hidden><span class="kl-bar" aria-hidden="true"><span></span></span><span class="muted"></span></div>
            <p class="akun-actions"><a class="btn" href="${b.slug}/index.html" data-rak-buka>Buka buku</a>${pdf}<a class="btn btn-ghost" href="${beli}" data-rak-beli hidden>Lihat keanggotaan</a>${contoh && b.jual.aktif ? `<a href="${b.slug}/${contoh.slug}/${contoh.materiHtml ? 'materi' : 'index'}.html" data-rak-contoh hidden>Baca Bab ${contoh.number} gratis</a>` : ''}</p>
          </div>
        </li>`;
  }).join('');
  const jalan = [
    site.rencana && ['belajar.html', 'Dasbor belajar', 'Kemajuan dan soal berikutnya'],
    site.rencana && ['rencana/index.html', e(site.langkah.nama), 'Soal lomba dengan langkahnya'],
    site.rencana && ['simpanan.html', 'Soal tersimpan', 'Soal dan catatan pribadimu'],
    site.hasBank && ['bank/index.html', 'Cari soal', 'Menurut topik dan tingkat'],
    site.hasBank && ['bank/latihan/index.html', 'Buat latihan', 'Paket soal sesuai pilihanmu'],
    site.harian && ['soal-harian/index.html', 'Soal harian', 'Satu soal baru setiap hari'],
    site.kontes && ['kontes/index.html', 'Kontes online', 'Berlatih dengan waktu terbatas'],
    sv && site.kursus && ['bayar.html', 'Pembayaran', 'Kirim bukti transfer dan lihat riwayatnya'],
  ].filter(Boolean).map(([href, t, d]) => `<li><a href="${href}"><strong>${t}</strong><span>${d}</span></a></li>`).join('');
  return layout({
    site, rel: '', title: 'Akun', bodyClass: 'tool-page akun-page', skrip: ['jejak.js', 'halaman-akun.js', ...(sv && site.server.pengingat ? ['pengingat.js'] : [])],
    body: `<nav class="crumbs"><a href="index.html">Beranda</a> › Akun</nav>
    <div data-akun-in hidden>
      <header class="ak-kepala" data-akun-segar>
        <span class="ak-inisial" data-ak-inisial aria-hidden="true"></span>
        <div class="ak-siapa"><h1 data-ak-nama></h1><p data-ak-ket></p></div>
        <p class="akun-actions"><button type="button" class="btn btn-ghost" data-logout>Keluar</button></p>
      </header>
      <div data-ak-pesanan></div>
      <dl class="ak-angka">
        ${site.hasBank ? '<div><dt>Soal bank selesai</dt><dd data-ak-bank>0</dd></div>' : ''}
        ${books.length ? '<div><dt>Soal buku selesai</dt><dd data-ak-buku>0</dd></div>' : ''}
        ${sv ? '<div data-ak-kontes-kotak hidden><dt>Kontes diikuti</dt><dd data-ak-kontes>0</dd></div>' : ''}
      </dl>
      <div class="ld-lanjut" data-lanjut hidden><div><span class="ld-n">Terakhir kamu buka</span><strong data-lanjut-judul></strong><span class="ld-n" data-lanjut-n></span></div><span class="kl-bar" aria-hidden="true"><span data-lanjut-bar></span></span><a class="btn" href="koleksi/index.html">Lanjutkan</a></div>
      ${rak ? `<section aria-labelledby="ak-buku"><h2 id="ak-buku">Buku</h2>
        <ul class="ak-rak">${rak}</ul>
        ${books.some((b) => b.pdfPaid && Object.keys(b.pdfPaid).length) ? '<p class="muted" data-ak-tanda hidden>Setiap halaman PDF diberi nama, sekolah, email, dan ID akunmu (<span data-ak-id></span>). Mohon tidak menyebarkannya.</p>' : ''}</section>` : ''}
      ${sv ? '<section data-ak-riwayat hidden aria-labelledby="ak-kontes"><h2 id="ak-kontes">Kontes yang kamu ikuti</h2><ul class="ak-kontes"></ul></section>' : ''}
      ${jalan ? `<section aria-labelledby="ak-latihan"><h2 id="ak-latihan">Berlatih</h2><ul class="ak-jalan">${jalan}</ul></section>` : ''}
      ${sv ? `<section data-anggota hidden aria-labelledby="ak-atur"><h2 id="ak-atur">Pengaturan</h2>
        <details class="ak-atur"><summary>Data diri</summary><form class="login-card ag-lebar" data-profil method="post">${isianData}<button class="btn" type="submit">Simpan</button>${kabar}</form></details>
        <details class="ak-atur"><summary>Ganti kata sandi</summary><form class="login-card ag-lebar" data-ganti method="post">${sandiBaru('Kata sandi baru')}<button class="btn" type="submit">Ganti</button>${kabar}</form></details>
        ${Diskusi.pengaturanSurel(site)}
      </section>` : ''}
      ${sv ? '' : '<p class="muted">Tanda soal selesai tersimpan di perangkat ini saja.</p>'}
    </div>
    <section class="login-card" data-akun-out>
      <h1>Akun</h1>
      <p>Kamu belum masuk.</p>
      <p class="akun-actions"><a class="btn" href="login.html" data-login-return>Masuk</a>${sv ? '<a class="btn btn-ghost" href="daftar.html" data-login-return>Daftar gratis</a>' : books.some((b) => b.jual.aktif) ? '<a class="btn btn-ghost" href="beli.html">Beli buku</a>' : ''}</p>
    </section>`,
  });
}

// Only a shell: the server gives the data to managers and to nobody else
function kelolaPage({ site }) {
  return layout({
    site, rel: '', title: 'Pesanan dan anggota', pengelola: true, bingkai: bingkai({ site, judul: 'Pesanan dan anggota' }), bodyClass: 'tool-page kelola-page kn',
    body: `<h1>Pesanan dan anggota</h1>
    <div data-kelola>
      <p class="login-msg" data-kabar role="status">Memuat…</p>
      <div data-isi hidden>
        <h2>Pesanan buku</h2>
        <p class="muted">Tekan Periksa pembayaran untuk melihat bukti transfer atau mencatat konfirmasi WhatsApp. Setelah diterima, buku langsung terbuka di akun anggota.</p>
        <div data-daftar-pesanan></div>
        <section data-kembar hidden><h2>Satu email, lebih dari satu akun</h2>
          <p class="muted">Akun ini dibuat sebelum satu email dibatasi untuk satu akun. Semuanya tetap berfungsi. Tanyakan pemiliknya akun mana yang dipakai, lalu hapus yang lain di Supabase (Authentication, Users).</p>
          <div data-daftar-kembar></div></section>
        <h2>Anggota</h2>
        <p class="muted" data-jumlah></p>
        <input class="ag-cari" type="search" data-cari placeholder="Cari nama, sekolah, email, atau nomor" aria-label="Cari anggota">
        <div data-daftar-anggota></div>
        <p class="akun-actions"><button type="button" class="btn btn-ghost" data-sebelum hidden>Lebih baru</button><button type="button" class="btn btn-ghost" data-sesudah hidden>Lebih lama</button></p>
      </div>
    </div>`,
  });
}

// The pages behind a contest. Everything on them is made by the scripts; aman.js comes first and
// cleans the text of problems.
const ALAT = ['aman.js', 'konteslib.js', 'kontes-alat.js'];
// pengelola: false for the same page in the space of an organizer (sewa-templates.js)
function kelolaKontesPage({ site, pengelola = true }) {
  return layout({
    site, rel: '', title: 'Kelola kontes', pengelola, bingkai: pengelola ? bingkai({ site, judul: 'Kontes' }) : null, bodyClass: `tool-page kelola-page kelola-kontes-page${pengelola ? ' kn' : ''}`, skrip: [...ALAT, 'kempis.js', 'gambar-tex.js', 'impor-soal.js', 'jaga-atur.js', 'kelola-kontes.js'],
    body: `<link rel="stylesheet" href="assets/css/kontes.css"><link rel="stylesheet" href="assets/css/kelola-kontes.css"><link rel="stylesheet" href="assets/css/impor-soal.css"><link rel="stylesheet" href="assets/css/jaga-ujian.css">
    ${pengelola ? '' : '<nav class="crumbs"><a href="index.html">Beranda</a> › <a href="akun.html">Akun</a> › Kelola kontes</nav>'}
    <h1 class="kk-judul">Kelola kontes</h1>
    <div data-kk><p class="ka-muat" role="status">Memuat…</p></div>
    <script src="assets/katex/katex.min.js"></script>
    <script src="assets/js/tex.js"></script><script src="assets/js/intake.js"></script><script src="assets/js/impor-tex.js"></script>`,
  });
}
function koreksiPage({ site }) {
  return layout({
    site, rel: '', title: 'Koreksi uraian', bodyClass: 'tool-page kelola-page koreksi-page', skrip: [...ALAT, 'koreksi.js'],
    body: `<link rel="stylesheet" href="assets/css/kontes.css"><link rel="stylesheet" href="assets/css/kelola-kontes.css">
    <nav class="crumbs"><a href="index.html">Beranda</a> › <a href="akun.html">Akun</a> › Koreksi uraian</nav>
    <h1>Koreksi uraian</h1>
    <div data-koreksi><p class="ka-muat" role="status">Memuat…</p></div>`,
  });
}
// sertifikat.html?kode=...: shows and checks a certificate, for everyone who has its number
function sertifikatPage({ site }) {
  return layout({
    site, rel: '', title: 'Periksa sertifikat', bodyClass: 'tool-page sertifikat-page', skrip: [...ALAT, 'sertifikat.js'],
    body: `<link rel="stylesheet" href="assets/css/kontes.css"><link rel="stylesheet" href="assets/css/kelola-kontes.css">
    <nav class="crumbs"><a href="index.html">Beranda</a> › <a href="kontes/index.html">Kontes</a> › Sertifikat</nav>
    <h1>Periksa sertifikat</h1>
    <p class="muted">Ragu sebuah sertifikat itu asli? Tulis kodenya di sini, nanti kami cocokkan.</p>
    <form class="ka-kode" data-kode-sertifikat><label class="kk-isian"><span>Kode sertifikat</span><input name="kode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="20" required></label><button class="btn" type="submit">Periksa</button></form>
    <div data-sertifikat data-situs="${e(site.title)}" aria-live="polite"></div>`,
  });
}

module.exports = { mulaiPage, konfirmasiPage, daftarPage, sandiPage, akunPage, kelolaPage, kelolaKontesPage, koreksiPage, sertifikatPage };

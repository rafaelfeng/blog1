// jadi-pengajar.html: apply to be a tutor. A page of its own, outside the rooms of pupils and tutors:
// only the front page links to it, and only for visitors. Behaviour: src/assets/js/lamaran.js, look:
// src/assets/css/lamaran.css. The application is the same row that managers read (kursus_lamar).
'use strict';
const { escapeHtml: e } = require('./tex');
const { layout } = require('./templates');
const { LOGO, tampilan, PERAN_ISI } = require('./kerangka');

const DAPAT = [
  ['Jadwal dan jurnal', 'Rencanakan pertemuan mingguan sekaligus, lalu catat materi, pekerjaan rumah, dan kehadiran setelah mengajar.'],
  ['Kuis dan penilaian', 'Susun kuis dari bank soal atau berkas TeX. Isian dinilai otomatis, uraian kamu koreksi dari foto.'],
  ['Buku nilai dan rapor', 'Nilai dan kehadiran terkumpul sendiri. Kamu tinggal menulis catatan untuk setiap murid.'],
  ['Rekap honor', 'Setiap sesi yang jurnalnya terisi langsung masuk rekap bulananmu.'],
];
const ALUR = [
  ['Kirim lamaran', 'Isi formulir di halaman ini. Drafnya tersimpan selama kamu menulis.'],
  ['Dibaca pengelola', 'Statusnya bisa kamu lihat di halaman ini, dan lamaran masih bisa diubah.'],
  ['Isi waktu luang', 'Setelah diterima, tandai jam kamu bisa mengajar.'],
  ['Mulai mengajar', 'Pengelola memasangkanmu dengan kelas yang cocok.'],
];
const TANYA = [
  ['Apakah harus punya akun?', 'Ya. Lamaran menempel pada akunmu, jadi statusnya bisa kamu ikuti. Akunnya gratis, dan drafmu tidak hilang saat mendaftar.'],
  ['Berapa honornya?', 'Pengelola menetapkan honor per sesi untuk setiap kelas. Jumlahnya terlihat di rekap honor.'],
  ['Bolehkah mengajar satu jenjang saja?', 'Boleh. Pilih hanya jenjang yang kamu kuasai.'],
  ['Kalau berhalangan mengajar?', 'Kamu bisa meminta pengganti dari ruang pengajar. Pengelola yang mencarikan orangnya.'],
];
const BIDANG = ['Aljabar', 'Kombinatorika', 'Geometri', 'Teori bilangan'];

function bingkai(site) {
  return {
    kepala: '<link rel="stylesheet" href="assets/css/lamaran.css">\n',
    atas: `<header class="lm-atas"><a class="skip-link" href="#isi">Langsung ke isi</a><div class="container">
  <a class="brand" href="index.html">${LOGO}<span class="brand-text">${e(site.title)}<small>Lamaran pengajar</small></span></a>
  <div class="lm-atas-kanan">${tampilan(site)}<a class="btn btn-ghost u-tamu" href="login.html" data-login-return>Masuk</a><span class="lm-akun u-masuk"><span class="akun-bulat" data-akun-inisial aria-hidden="true"></span><span data-akun-label></span></span></div>
</div></header>${PERAN_ISI}`,
    bawah: `<footer class="lm-kaki"><div class="container"><p>© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}</p><a href="index.html">Ke ${e(site.title)}</a></div></footer>`,
  };
}

function lamaranPage({ site }) {
  const centang = (nama, isi) => `<div class="lm-pilih">${isi.map((x) => `<label><input type="checkbox" name="${nama}" value="${x}"><span>${x}</span></label>`).join('')}</div>`;
  return layout({
    site, rel: '', title: 'Jadi pengajar', bodyClass: 'lamaran-page', wide: true, bingkai: bingkai(site), skrip: ['lamaran.js'],
    body: `<section class="lm-buka"><div class="container">
      <div><h1>Ajari calon juara olimpiade berikutnya</h1>
        <p class="lm-lead">Bawa caramu memecahkan soal ke kelas kecil yang serius belajar. Jadwal, kuis, nilai, dan rekap honor sudah kami siapkan di satu ruang kerja.</p>
        <p class="akun-actions"><a class="btn" href="#lamaran">Isi lamaran</a><a class="btn btn-ghost" href="#alur">Lihat alurnya</a></p></div>
      <svg class="lm-busur" viewBox="0 0 420 250" aria-hidden="true"><defs><linearGradient id="lm-k" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FFE48A"/><stop offset="1" stop-color="#F5B400"/></linearGradient></defs>
        <path class="b" d="M20 230A190 190 0 0 1 400 230"/><path class="g" d="${Array.from({ length: 37 }, (_, i) => { const t = i * 5 * Math.PI / 180, r = i % 6 ? 178 : 166; return `M${(210 + 190 * Math.cos(t)).toFixed(1)} ${(230 - 190 * Math.sin(t)).toFixed(1)}L${(210 + r * Math.cos(t)).toFixed(1)} ${(230 - r * Math.sin(t)).toFixed(1)}`; }).join('')}"/>
        <path fill="url(#lm-k)" d="M210 230H340A130 130 0 0 0 275 117.4Z"/><path class="k" d="M285 100.1L210 230H376"/><circle class="p" cx="210" cy="230" r="9"/></svg>
    </div></section>
    <div class="container">
      <section class="lm-dapat" aria-labelledby="lm-dapat"><h2 id="lm-dapat">Yang kamu dapat</h2><ul>${DAPAT.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ul></section>
      <section class="lm-alur" id="alur" aria-labelledby="lm-alur"><h2 id="lm-alur">Alurnya</h2><ol data-lm-alur>${ALUR.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol></section>
      <section class="lm-lamaran" id="lamaran" aria-labelledby="lm-judul">
        <div class="lm-status" data-lm-status role="status" hidden></div>
        <div class="lm-dua" data-lm-tulis>
          <form class="lm-form" data-lamaran novalidate>
            <h2 id="lm-judul">Lamaranmu</h2>
            <fieldset><legend>Jenjang yang bisa kamu ajar</legend>${centang('jenjang', ['SD', 'SMP', 'SMA'])}</fieldset>
            <fieldset><legend>Bidang</legend>${centang('bidang', BIDANG)}<label class="lm-isian"><span>Bidang lain</span><input name="lain" maxlength="110" autocomplete="off"><small>Boleh kosong.</small></label></fieldset>
            <label class="lm-isian"><span>Pendidikan</span><input name="pendidikan" maxlength="160" placeholder="Matematika, semester 5"></label>
            <label class="lm-isian"><span>Prestasi dan pengalaman mengajar</span><textarea name="pengalaman" rows="6" maxlength="2300" required></textarea><small><span data-lm-hitung>Minimal 20 huruf.</span> Hanya dibaca pengelola.</small></label>
            <label class="lm-isian"><span>Tautan pendukung</span><input name="tautan" type="url" maxlength="400" placeholder="https://"><small>CV, video mengajar, atau portofolio. Boleh kosong.</small></label>
            <label class="lm-isian"><span>Perkenalan singkat</span><textarea name="bio" rows="3" maxlength="500"></textarea><small>Dibaca murid di halaman kelas. Boleh diisi nanti.</small></label>
            <p class="login-msg" data-lm-kabar role="alert"></p>
            <p class="akun-actions"><button type="submit" class="btn" data-lm-kirim>Kirim lamaran</button><span class="muted" data-lm-draf></span></p>
          </form>
          <aside class="lm-samping"><div class="lm-kartu"><p>Begini murid melihatmu</p><div class="lm-foto" data-lm-inisial aria-hidden="true">?</div><strong data-lm-nama>Namamu</strong><span data-lm-bidang>Bidang yang kamu pilih</span><blockquote data-lm-bio>Perkenalanmu muncul di sini.</blockquote></div></aside>
        </div>
      </section>
      <section class="lm-tanya" aria-labelledby="lm-tanya"><h2 id="lm-tanya">Yang sering ditanyakan</h2><div>${TANYA.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}</div></section>
    </div>`,
  });
}

module.exports = { lamaranPage, BIDANG };

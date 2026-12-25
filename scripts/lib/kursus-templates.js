// kelas-olimpiade.html: what a class is, for visitors (kelasUmumPage at the end; no names, dates or prices).
// kursus/index.html: the courses, behind the gate like everything in kursus/ (gerbang.js). site.yml `kursus` holds the list; while it is empty the page says
// openly that the courses are being prepared, and what can be used until then.
// With the server, classes made on kelola-kursus.html take the place of this list in the browser
// (src/assets/js/kursus.js). The pages behind a login are in kursus-ruang-templates.js; docs/kursus.md.
//   kursus: { aktif: true, kelas: [{ judul, jenjang, ket, jadwal, harga, tautan }] }
'use strict';
const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout } = require('./templates');
const { termasukLangkah } = require('./kerangka');
const Bank = require('./bank');
const Kartu = require('../../src/assets/js/kelas-kartu.js');

const SUDUT = { SD: 30, SMP: 60, SMA: 90 };
// the angle of a school level, in the way of the logo
function derajat(jenjang) {
  const t = (SUDUT[jenjang] || 45) * Math.PI / 180, x = (r) => (14 + r * Math.cos(t)).toFixed(1), y = (r) => (92 - r * Math.sin(t)).toFixed(1);
  return `<svg class="ld-derajat" viewBox="0 0 124 104" width="124" height="104" aria-hidden="true"><path class="j" d="M14 92L74 92A60 60 0 0 0 ${x(60)} ${y(60)}Z"/><path pathLength="1" d="M${x(82)} ${y(82)}L14 92H110"/></svg>`;
}

function config(site) {
  const k = site.kursus;
  if (!k || k.aktif === false) return null;
  const kelas = k.kelas || [];
  for (const x of kelas) {
    if (!x || !x.judul) throw new Error('site.yml kursus.kelas: every course needs a judul');
    if (x.jenjang && !Bank.JENJANG.includes(x.jenjang)) throw new Error(`site.yml kursus.kelas "${x.judul}": jenjang must be SD, SMP or SMA`);
    if (x.tautan && !/^(https:\/\/|[a-z0-9-]+(\/|\.html))/.test(x.tautan)) throw new Error(`site.yml kursus.kelas "${x.judul}": tautan must start with https:// or be a page of this site`);
  }
  return { kelas };
}

const CARA = [
  ['Pilih kelas', 'Baca silabus, jadwal, dan pengajarnya, lalu kirim pendaftaran.'],
  ['Bayar', 'Transfer biayanya dan kirim buktinya. Kelas gratis langsung ke langkah berikutnya.'],
  ['Masuk kelas', 'Setelah diperiksa, jadwal dan tautan kelas muncul di ruang belajarmu.'],
  ['Belajar dan ukur', 'Setiap pertemuan punya catatan, materi, dan tugas. Rapor merangkum kemajuanmu.'],
];

// What every class has, shown with small pieces of the real rooms (made up, so hidden from screen readers).
const ISI = [
  ['Kuis dengan soal olimpiade', 'Dikerjakan di browser dengan pengatur waktu. Jawaban uraian cukup difoto, lalu dikoreksi pengajarmu.',
    '<div class="ku-kuis"><p><b>Soal 3</b><span>24.10</span></p><p>Berapa sisa pembagian 7<sup>100</sup> oleh 5?</p><ul><li data-ya>1</li><li>2</li><li>3</li><li>4</li></ul></div>'],
  ['Tanya di luar jam kelas', 'Tulis pertanyaan dengan rumus atau foto. Bisa dibaca sekelas, bisa juga hanya pengajarmu.',
    '<div class="ku-tanya"><p>Kenapa titik beratnya membagi garis berat 2 : 1?</p><p>Bandingkan luas keenam segitiga kecilnya. Semuanya sama besar.</p></div>'],
  ['Catatan setiap pertemuan', 'Ringkasan, pekerjaan rumah, dan materi tersimpan, juga kalau kamu berhalangan hadir.',
    '<div class="ku-catatan"><p><b>Pertemuan 4</b>Prinsip sarang merpati</p><ul><li data-ya>Baca ringkasan</li><li data-ya>Soal 1 sampai 3</li><li>Soal 4, tulis buktinya</li></ul></div>'],
  ['Simulasi dengan waktu', 'Kerjakan paket ujian seperti hari aslinya. Setelah dinilai, kamu melihat soal mana yang perlu diulang.',
    '<div class="ku-simulasi"><p><b>58.12</b><span>14 dari 20 terisi</span></p><ol>' + Array.from({ length: 20 }, (_, i) => `<li${i === 6 ? ' data-r' : i < 15 ? ' data-ya' : ''}>${i + 1}</li>`).join('') + '</ol></div>'],
  ['Materi dan rekaman di satu folder', 'Rekaman, catatan, dan lembar soal kelas dikumpulkan di Google Drive dan bisa dibuka lagi kapan saja.',
    '<ul class="ku-berkas"><li><b>Rekaman</b>Pertemuan 1 sampai 4</li><li><b>Catatan</b>Prinsip sarang merpati</li><li><b>Lembar soal</b>Pekan ke-4</li></ul>'],
  ['Rapor yang terukur', 'Kehadiran dan nilai dihitung dari kelas. Pengajarmu menambahkan catatan tentang langkah berikutnya.',
    '<dl class="ku-rapor"><div><dt>Hadir</dt><dd style="--isi:92%"></dd></div><div><dt>Tugas</dt><dd style="--isi:78%"></dd></div><div><dt>Kuis</dt><dd style="--isi:64%"></dd></div></dl>'],
];
const TANYA = [
  ['Bagaimana cara membayarnya?', 'Lewat transfer. Setelah mendaftar, nomor rekening dan nomor pendaftaranmu muncul di ruang belajar. Unggah bukti transfernya di sana atau kirim lewat WhatsApp, dan kelasnya terbuka setelah diperiksa pengelola.'],
  ['Bagaimana kalau aku tidak bisa hadir?', 'Tekan "Tidak bisa hadir" di jadwalmu supaya pengajar tahu. Catatan, materi, dan pekerjaan rumahnya tetap ada di ruang kelas.'],
  ['Apakah orang tua bisa memantau?', 'Bisa. Kamu membuat kode, orang tuamu memasukkannya di akun sendiri, lalu melihat jadwal, kehadiran, nilai, rapor, dan tagihan.'],
  ['Apakah ada kelas privat?', 'Kamu bisa memintanya dari halaman Bantuan. Ceritakan materi dan waktu yang kamu inginkan.'],
];

const contoh = (daftar) => daftar.map(([t, d, g]) => `<li><div class="ku-contoh" aria-hidden="true">${g}</div><h3>${t}</h3><p>${d}</p></li>`).join('');
const caraIkut = (langkah = CARA) => `<ol>${langkah.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>`;

// numbers of the site itself: { soal, naskah }
function kursusPage({ site, jumlah = {} }) {
  const rel = '../', { kelas } = site.kursus, sv = !!site.server, B = require('./kursus-bingkai');
  const wa = String((site.jual && site.jual.whatsapp) || '').replace(/\D/g, '').replace(/^0/, '62');
  const kabari = (j) => (wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin dikabari kalau kelas olimpiade matematika${j ? ` ${j}` : ''} di ${site.title} dibuka.`)}` : '');
  const ada = kelas.map((x) => `<li>${derajat(x.jenjang)}<div><h3>${e(x.judul)}</h3>${x.ket ? `<p>${e(x.ket)}</p>` : ''}${x.jenjang || x.jadwal ? `<p class="rk-fakta">${[x.jenjang, x.jadwal].filter(Boolean).map(e).join(', ')}</p>` : ''}</div><div class="rk-harga">${x.harga ? `<strong>Rp${Number(x.harga).toLocaleString('id-ID')}</strong>` : ''}${x.tautan ? `<a class="btn" href="${/^https:/.test(x.tautan) ? '' : rel}${e(x.tautan)}">Lihat kelas</a>` : ''}</div></li>`).join('');
  const nanti = Bank.JENJANG.map((j) => `<li>${derajat(j)}<div><h3>Kelas ${j}</h3><p>Segera hadir</p></div><div class="rk-harga">${kabari(j) ? `<a class="btn btn-ghost" href="${e(kabari(j))}" rel="noopener" target="_blank">Kabari saya</a>` : ''}</div></li>`).join('');
  // the drawing at the top; with the server the class that is promoted takes its place (kursus.js)
  const gambar = `<div class="kl-sampul" data-w="0">${Kartu.svg({ slug: 'kursus', sampul: 2 })}</div>`;
  return layout({
    site, rel, title: 'Kelas', skrip: sv ? [...require('./kursus-ruang-templates').ALAT, 'kursus.js'] : [], nav: 'kursus', khusus: 'anggota', bodyClass: 'tool-page kursus-page rk rk-buka', bingkai: B.umum({ site, rel }),
    body: `<link rel="stylesheet" href="${rel}assets/css/ruang-alat.css"><header class="rk-pembuka ku-atas"><div>
      <h1>Kelas olimpiade matematika online</h1>
      <p class="lead">Belajar bersama pengajar, dengan soal dari bank soal yang sama. Jadwal, catatan, tugas, dan rapor ada di satu tempat.</p>
      <p class="akun-actions">${sv || kelas.length ? '<a class="btn" href="#kelas">Lihat semua kelas</a>' : kabari('') ? `<a class="btn" href="${e(kabari(''))}" rel="noopener" target="_blank">Kabari saya</a>` : ''}${sv ? '<a class="btn btn-ghost u-masuk" href="saya.html" data-ruangku>Buka ruang belajar</a>' : ''}</p>
      ${jumlah.soal ? `<dl class="ku-angka"><div><dd>${jumlah.soal.toLocaleString('id-ID')}</dd><dt>soal di bank soal</dt></div><div><dd>${jumlah.naskah.toLocaleString('id-ID')}</dd><dt>naskah untuk simulasi</dt></div><div data-kursus-angka hidden><dd></dd><dt>kelas sedang dibuka</dt></div></dl>` : ''}
    </div><div class="ku-unggulan"${sv ? ' data-kursus-unggulan' : ''}>${gambar}</div></header>
    <section id="kelas" aria-labelledby="j-kelas"><h2 id="j-kelas">Pilihan kelas</h2>
      ${sv ? '<p class="ka-muat" role="status" data-kursus-muat>Memuat kelas…</p><div data-kursus-ada hidden><div class="ku-saring" data-kursus-saring></div><ul class="ku-daftar" data-kursus-daftar></ul></div>' : ''}
      <div${sv ? ' data-kursus-kosong hidden' : ''}>${kelas.length ? '' : '<p class="lead">Segera hadir. Jadwal, pengajar, dan biayanya diumumkan di halaman ini.</p>'}<ul class="rk-daftar">${ada || nanti}</ul></div>
    </section>
    ${sv ? `<section class="ku-isi" aria-labelledby="j-isi"><h2 id="j-isi">Yang kamu dapat di setiap kelas</h2>
      <ul>${contoh(ISI)}</ul>${termasukLangkah(site, rel)}</section>` : ''}
    <section class="ku-coba" aria-labelledby="j-coba"><div><h2 id="j-coba">Coba dulu, gratis</h2><p>Belum yakin mulai dari mana? Ukur kemampuanmu, lalu pilih kelas yang cocok.</p></div>
      <ul><li><a href="${rel}simulasi/index.html"><strong>Simulasi ujian</strong><span>Naskah asli dengan batas waktu</span></a></li><li><a href="${rel}bank/latihan/index.html"><strong>Buat latihan</strong><span>Susun paket soal sendiri</span></a></li><li><a href="${rel}kontes/index.html"><strong>Kontes online</strong><span>Bandingkan dengan peserta lain</span></a></li></ul></section>
    <section class="rk-cara" id="cara" aria-labelledby="j-cara"><h2 id="j-cara">Cara ikut</h2>${caraIkut()}</section>
    ${sv ? `<section class="ku-faq" id="tanya" aria-labelledby="j-faq"><h2 id="j-faq">Yang sering ditanyakan</h2><div>${TANYA.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}
      ${wa ? `<p>Ada pertanyaan lain? <a href="https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin bertanya tentang kelas di ${site.title}.`)}" rel="noopener" target="_blank">Tanya lewat WhatsApp</a></p>` : ''}</div></section>
    <div class="rk-untuk" id="peran"><section><h2>Untuk orang tua</h2><p>Ikuti jadwal, kehadiran, nilai, rapor, dan tagihan anakmu dari akunmu sendiri. Minta kode dari anakmu, lalu masukkan di sini.</p><a class="btn" href="keluarga.html">Buka ruang orang tua</a></section></div>` : ''}`,
  });
}
// kursus/kelas.html?k=<class>: everything about one class, for every member. Filled by src/assets/js/kursus.js.
function kelasPage({ site }) {
  const rel = '../', B = require('./kursus-bingkai');
  return layout({
    site, rel, title: 'Kelas', skrip: [...require('./kursus-ruang-templates').ALAT, 'kursus.js'], nav: 'kursus', khusus: 'anggota', bodyClass: 'tool-page kursus-page rk rk-buka', bingkai: B.umum({ site, rel }),
    body: `<link rel="stylesheet" href="${rel}assets/css/ruang-alat.css">` + '<div data-kursus-info><p class="ka-muat" role="status">Memuat…</p></div><section class="ku-lain" data-kursus-lain hidden><h2>Kelas lain</h2><ul class="ku-daftar"></ul></section>'
      + `<template data-kursus-isi><section class="ku-ringkas"><h2>Yang kamu dapat di kelas ini</h2><ul>${ISI.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ul></section></template>`,
  });
}


// ---------------------------------------------------------------- for visitors
const CARA_TAMU = [['Buat akun', 'Gratis. Setelah masuk, kamu melihat kelas yang dibuka, jadwal, dan biayanya.'], ...CARA.slice(0, 1), ['Bayar', 'Transfer biayanya dan kirim buktinya. Kelas gratis tidak perlu langkah ini.'], ...CARA.slice(2, 3)];
const TANYA_TAMU = [
  ['Di mana aku melihat jadwal dan biayanya?', 'Di daftar kelas, setelah kamu masuk dengan akunmu. Akunnya gratis, dan melihat daftar kelas tidak mengikat apa pun.'],
  ...TANYA,
];
const PERTEMUAN = [
  ['Sebelum', 'Jadwal dan tautan kelas ada di ruang belajarmu, bersama hal yang perlu disiapkan. Kalau berhalangan, cukup tekan satu tombol.'],
  ['Saat kelas', 'Pengajar membahas teori dan soalnya bersamamu. Kamu boleh bertanya di langkah mana pun.'],
  ['Sesudah', 'Ringkasan, materi, dan pekerjaan rumahnya tersimpan di ruang kelas. Yang belum jelas bisa ditanyakan di sana juga.'],
  ['Secara berkala', 'Kuis dan simulasi mengukur hasilnya. Rapor menunjukkan apa yang sudah kuat dan apa yang perlu diulang.'],
];
const daftarKelas = (rel, teks = 'Daftar gratis') => `<a class="btn u-tamu" href="${rel}daftar.html" data-lalu-ke="kursus/index.html">${teks}</a>`;

// kelas-olimpiade.html. The classes themselves open after login, so this page holds nothing about a real
// class: what is said here is true for every class. Looks: depan.css (ko-) and kelas-kartu.css.
function kelasUmumPage({ site, jumlah = {} }) {
  const wa = String((site.jual && site.jual.whatsapp) || '').replace(/\D/g, '').replace(/^0/, '62');
  const aksi = `${daftarKelas('')}<a class="btn u-masuk" href="kursus/index.html">Lihat kelas</a>`;
  const coba = [site.hasBank && ['simulasi/index.html', 'Simulasi ujian', 'Naskah asli dengan batas waktu'], site.rencana && ['rencana/index.html', e(site.langkah.nama), site.langkah.untuk.includes('kelas') ? 'Minggu berikutnya terbuka untuk murid kelas' : 'Soal lomba dengan langkah dan alasannya'], site.kontes && ['kontes/index.html', 'Kontes online', 'Bandingkan dengan peserta lain']].filter(Boolean);
  return layout({
    site, rel: '', title: 'Kelas olimpiade matematika online', nav: 'kursus', bodyClass: 'kelas-umum clean', wide: true,
    body: `<link rel="stylesheet" href="assets/css/kelas-kartu.css"><link rel="stylesheet" href="assets/css/depan.css">
    <section class="ld-hero is-malam ko-hero"><div class="container ld-hero-inner">
      <div class="ld-intro"><h1>Kelas olimpiade matematika online</h1>
        <p class="ld-lead">Belajar bersama pengajar dari rumah. Kamu tahu apa yang dipelajari minggu ini, soal mana yang perlu diulang, dan kepada siapa bertanya.</p>
        <p class="ld-cta">${aksi}<a href="#isi-kelas">Lihat isi kelasnya</a></p>
        <p class="ld-catatan u-tamu">Kelas yang dibuka, jadwal, dan biayanya terlihat setelah kamu masuk.</p></div>
      <div class="ko-gambar">${Kartu.svg({ slug: 'kursus', sampul: 1 })}</div>
    </div></section>
    <section class="container ld-section" id="isi-kelas" aria-labelledby="ko-isi"><header class="ld-head"><h2 id="ko-isi">Yang kamu dapat di setiap kelas</h2></header>
      <ul class="ko-isi">${contoh(ISI)}</ul>${termasukLangkah(site, '')}</section>
    <section class="container ld-section ko-temu" aria-labelledby="ko-temu"><h2 id="ko-temu">Belajarnya tidak berhenti saat kelas selesai</h2>
      <dl>${PERTEMUAN.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></section>
    <section class="container ld-section rk-cara" id="cara" aria-labelledby="ko-cara"><header class="ld-head"><h2 id="ko-cara">Cara ikut</h2></header>${caraIkut(CARA_TAMU)}</section>
    ${coba.length ? `<section class="container ld-section" aria-labelledby="ko-coba"><header class="ld-head"><h2 id="ko-coba">Coba dulu, gratis</h2><p>${jumlah.soal ? `Kelas memakai bank soal yang sama: ${jumlah.soal.toLocaleString('id-ID')} soal dan ${jumlah.naskah.toLocaleString('id-ID')} naskah lomba.` : 'Ukur kemampuanmu sebelum memilih kelas.'}</p></header>
      <div class="ld-kegiatan">${coba.map(([h, t, d]) => `<section><h3>${t}</h3><p>${d}</p><a href="${h}">Buka</a></section>`).join('')}</div></section>` : ''}
    <section class="container ld-section ko-tanya" id="tanya" aria-labelledby="ko-tanya"><h2 id="ko-tanya">Yang sering ditanyakan</h2><div>${TANYA_TAMU.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}
      ${wa ? `<p>Ada pertanyaan lain? <a href="https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin bertanya tentang kelas di ${site.title}.`)}" rel="noopener" target="_blank">Tanya lewat WhatsApp</a></p>` : ''}</div></section>`,
  });
}

module.exports = { config, kursusPage, kelasPage, kelasUmumPage, daftarKelas, contoh, caraIkut, ISI, CARA_TAMU, derajat };

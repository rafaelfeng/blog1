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
  ['Pilih kelas', 'Baca dulu silabus, jadwal, dan siapa pengajarnya. Kalau cocok, daftar.'],
  ['Bayar', 'Transfer, lalu kirim fotonya. Kalau kelasnya gratis, lewati saja langkah ini.'],
  ['Masuk kelas', 'Begitu pendaftaranmu kami periksa, jadwal dan tautan kelasnya muncul di ruang belajarmu.'],
  ['Mulai belajar', 'Ikuti pertemuannya, kerjakan tugasnya, dan lihat kemajuanmu di rapor.'],
];

// What every class has, shown with small pieces of the real rooms (made up, so hidden from screen readers).
const ISI = [
  ['Kuis dari soal olimpiade', 'Kerjakan langsung di browser. Untuk soal uraian, foto saja kertasmu, nanti pengajarmu yang mengoreksi.',
    '<div class="ku-kuis"><p><b>Soal 3</b><span>24.10</span></p><p>Berapa sisa pembagian 7<sup>100</sup> oleh 5?</p><ul><li data-ya>1</li><li>2</li><li>3</li><li>4</li></ul></div>'],
  ['Boleh tanya kapan saja', 'Baru kepikiran malam-malam? Tulis saja, lengkap dengan rumus atau foto. Kalau malu dibaca sekelas, kirim ke pengajarmu saja.',
    '<div class="ku-tanya"><p>Kenapa titik beratnya membagi garis berat 2 : 1?</p><p>Bandingkan luas keenam segitiga kecilnya. Semuanya sama besar.</p></div>'],
  ['Catatan setiap pertemuan', 'Ringkasan, materi, dan PR-nya tersimpan. Jadi kalau kamu terpaksa absen, kamu tidak ketinggalan.',
    '<div class="ku-catatan"><p><b>Pertemuan 4</b>Prinsip sarang merpati</p><ul><li data-ya>Baca ringkasan</li><li data-ya>Soal 1 sampai 3</li><li>Soal 4, tulis buktinya</li></ul></div>'],
  ['Simulasi seperti hari lomba', 'Naskah lengkap, waktu berjalan. Setelah dinilai, kamu tahu soal mana yang harus diulang.',
    '<div class="ku-simulasi"><p><b>58.12</b><span>14 dari 20 terisi</span></p><ol>' + Array.from({ length: 20 }, (_, i) => `<li${i === 6 ? ' data-r' : i < 15 ? ' data-ya' : ''}>${i + 1}</li>`).join('') + '</ol></div>'],
  ['Materi di satu folder', 'Rekaman, catatan, dan lembar soal dari pengajarmu terkumpul di Google Drive. Buka lagi kapan pun perlu.',
    '<ul class="ku-berkas"><li><b>Rekaman</b>Pertemuan 1 sampai 4</li><li><b>Catatan</b>Prinsip sarang merpati</li><li><b>Lembar soal</b>Pekan ke-4</li></ul>'],
  ['Rapor yang jujur', 'Kehadiran dan nilaimu dihitung apa adanya, ditambah catatan pengajar tentang apa yang sebaiknya kamu pelajari berikutnya.',
    '<dl class="ku-rapor"><div><dt>Hadir</dt><dd style="--isi:92%"></dd></div><div><dt>Tugas</dt><dd style="--isi:78%"></dd></div><div><dt>Kuis</dt><dd style="--isi:64%"></dd></div></dl>'],
];
const TANYA = [
  ['Bagaimana cara membayarnya?', 'Lewat transfer bank. Setelah kamu mendaftar, nomor rekeningnya muncul di ruang belajarmu. Unggah bukti transfernya di sana, atau kirim lewat WhatsApp kalau lebih gampang. Kelasmu terbuka setelah kami periksa.'],
  ['Kalau aku tidak bisa hadir, bagaimana?', 'Tidak apa-apa. Tekan "Tidak bisa hadir" di jadwalmu supaya pengajarmu tahu. Catatan, materi, dan PR-nya tetap bisa kamu buka.'],
  ['Apakah orang tua bisa memantau?', 'Bisa, asal kamu izinkan. Buat kode di akunmu, lalu orang tuamu memasukkannya di akun mereka. Setelah itu mereka bisa melihat jadwal, kehadiran, nilai, rapor, dan tagihan.'],
  ['Ada kelas privat?', 'Bisa diminta dari halaman Bantuan. Ceritakan materi yang kamu mau dan kapan kamu punya waktu.'],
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
      <p class="lead">Pilih kelasmu, kenalan dengan pengajarnya, lalu kita bedah soal-soal olimpiade bersama.</p>
      <p class="akun-actions">${sv || kelas.length ? '<a class="btn" href="#kelas">Lihat semua kelas</a>' : kabari('') ? `<a class="btn" href="${e(kabari(''))}" rel="noopener" target="_blank">Kabari saya</a>` : ''}${sv ? '<a class="btn btn-ghost u-masuk" href="saya.html" data-ruangku>Buka ruang belajar</a>' : ''}</p>
      ${jumlah.soal ? `<dl class="ku-angka"><div><dd>${jumlah.soal.toLocaleString('id-ID')}</dd><dt>soal di bank soal</dt></div><div><dd>${jumlah.naskah.toLocaleString('id-ID')}</dd><dt>naskah untuk simulasi</dt></div><div data-kursus-angka hidden><dd></dd><dt>kelas sedang dibuka</dt></div></dl>` : ''}
    </div><div class="ku-unggulan"${sv ? ' data-kursus-unggulan' : ''}>${gambar}</div></header>
    <section id="kelas" aria-labelledby="j-kelas"><h2 id="j-kelas">Pilihan kelas</h2>
      ${sv ? '<p class="ka-muat" role="status" data-kursus-muat>Memuat kelas…</p><div data-kursus-ada hidden><div class="ku-saring" data-kursus-saring></div><ul class="ku-daftar" data-kursus-daftar></ul></div>' : ''}
      <div${sv ? ' data-kursus-kosong hidden' : ''}>${kelas.length ? '' : '<p class="lead">Segera hadir. Jadwal, pengajar, dan biayanya kami umumkan di halaman ini.</p>'}<ul class="rk-daftar">${ada || nanti}</ul></div>
    </section>
    ${sv ? `<section class="ku-isi" aria-labelledby="j-isi"><h2 id="j-isi">Yang kamu dapat di setiap kelas</h2>
      <ul>${contoh(ISI)}</ul>${termasukLangkah(site, rel)}</section>` : ''}
    <section class="ku-coba" aria-labelledby="j-coba"><div><h2 id="j-coba">Coba dulu, gratis</h2><p>Belum yakin kelas mana yang pas? Ukur dirimu sebentar, baru pilih.</p></div>
      <ul><li><a href="${rel}simulasi/index.html"><strong>Simulasi ujian</strong><span>Naskah asli, waktu sungguhan</span></a></li><li><a href="${rel}bank/latihan/index.html"><strong>Buat latihan</strong><span>Pilih sendiri topiknya</span></a></li><li><a href="${rel}kontes/index.html"><strong>Kontes online</strong><span>Lihat posisimu di antara peserta lain</span></a></li></ul></section>
    ${cocok(rel, site)}
    <section class="rk-cara" id="cara" aria-labelledby="j-cara"><h2 id="j-cara">Cara ikut</h2>${caraIkut()}</section>
    ${sv ? `<section class="ku-faq" id="tanya" aria-labelledby="j-faq"><h2 id="j-faq">Yang sering ditanyakan</h2><div>${TANYA.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}
      ${wa ? `<p>Ada pertanyaan lain? <a href="https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin bertanya tentang kelas di ${site.title}.`)}" rel="noopener" target="_blank">Tanya lewat WhatsApp</a></p>` : ''}</div></section>
    <div class="rk-untuk" id="peran"><section><h2>Untuk orang tua</h2><p>Ingin tahu perkembangan anakmu tanpa harus bertanya terus? Minta kode dari akunnya, lalu lihat jadwal, kehadiran, nilai, dan tagihannya dari akunmu sendiri.</p><a class="btn" href="keluarga.html">Buka ruang orang tua</a></section></div>` : ''}`,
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
const CARA_TAMU = [['Buat akun', 'Gratis, cuma sebentar. Setelah masuk, kamu bisa melihat kelas yang dibuka, jadwalnya, dan biayanya.'], ...CARA.slice(0, 1), CARA[1], ...CARA.slice(2, 3)];
const TANYA_TAMU = [
  ['Di mana aku melihat jadwal dan biayanya?', 'Di daftar kelas, setelah kamu masuk. Akunnya gratis, dan melihat-lihat dulu tidak apa-apa.'],
  ...TANYA,
];
const PERTEMUAN = [
  ['Sebelum', 'Buka ruang belajarmu. Jadwal, tautan kelas, dan hal yang perlu disiapkan sudah ada di sana.'],
  ['Saat kelas', 'Kamu dan pengajar membedah soalnya bersama. Tidak paham satu langkah? Tanya saat itu juga.'],
  ['Sesudah', 'Ringkasan dan PR-nya menyusul di ruang kelas. Kalau masih ada yang mengganjal, tanyakan di sana.'],
  ['Sesekali', 'Ada kuis dan simulasi, supaya kamu tahu mana yang sudah kuat dan mana yang perlu diulang.'],
];
// Who a class is for, and who does not need one yet: true for every class, and said openly.
const COCOK = [
  ['Kelas cocok untukmu kalau', ['Kamu sering tahu jawabannya, tapi bingung menulis alasannya.', 'Kamu sudah banyak berlatih, tapi nilaimu begitu-begitu saja.', 'Kamu lebih rajin kalau ada jadwal dan ada yang menunggu tugasmu.']],
  ['Belajar sendiri dulu tidak apa-apa kalau', ['Kamu baru mau kenalan dengan soal olimpiade.', 'Jadwalmu sedang padat dan belum bisa hadir rutin.', 'Kamu masih maju sendiri dari pembahasan yang ada.']],
];
const cocok = (rel, site) => `<div class="ko-cocok">${COCOK.map(([t, x], i) => `<section><h2>${t}</h2><ul>${x.map((y) => `<li>${y}</li>`).join('')}</ul>${i && site.hasBank ? `<p>Arsip soalnya gratis. <a href="${rel}koleksi/index.html">Mulai dari sana</a>, kelasnya bisa menyusul.</p>` : ''}</section>`).join('')}</div>`;
const daftarKelas = (rel, teks = 'Daftar gratis') => `<a class="btn u-tamu" href="${rel}daftar.html" data-lalu-ke="kursus/index.html">${teks}</a>`;

// kelas-olimpiade.html. The classes themselves open after login, so this page holds nothing about a real
// class: what is said here is true for every class. Looks: depan.css (ko-) and kelas-kartu.css.
function kelasUmumPage({ site, jumlah = {} }) {
  const wa = String((site.jual && site.jual.whatsapp) || '').replace(/\D/g, '').replace(/^0/, '62');
  const aksi = `${daftarKelas('')}<a class="btn u-masuk" href="kursus/index.html">Lihat kelas</a>`;
  const coba = [site.hasBank && ['simulasi/index.html', 'Simulasi ujian', 'Naskah asli, waktu sungguhan'], site.rencana && ['rencana/index.html', e(site.langkah.nama), site.langkah.untuk.includes('kelas') ? 'Minggu berikutnya terbuka untuk murid kelas' : 'Soal lomba, dipecah jadi langkah kecil'], site.kontes && ['kontes/index.html', 'Kontes online', 'Lihat posisimu di antara peserta lain']].filter(Boolean);
  return layout({
    site, rel: '', title: 'Kelas olimpiade matematika online', nav: 'kursus', bodyClass: 'kelas-umum clean', wide: true,
    body: `<link rel="stylesheet" href="assets/css/kelas-kartu.css"><link rel="stylesheet" href="assets/css/depan.css">
    <section class="ld-hero is-malam ko-hero"><div class="container ld-hero-inner">
      <div class="ld-intro"><h1>Kelas olimpiade matematika online</h1>
        <p class="ld-lead">Belajar dari rumah, ditemani pengajar. Kamu tidak perlu menebak-nebak harus belajar apa, dan selalu ada yang bisa ditanya waktu buntu.</p>
        <p class="ld-cta">${aksi}<a href="#isi-kelas">Lihat isi kelasnya</a></p>
        <p class="ld-catatan u-tamu">Akunnya gratis. Setelah masuk, kamu bisa melihat kelas yang dibuka, jadwal, dan biayanya.</p></div>
      <div class="ko-gambar">${Kartu.svg({ slug: 'kursus', sampul: 1 })}</div>
    </div></section>
    <section class="container ld-section" aria-label="Apakah kelas cocok untukmu">${cocok('', site)}</section>
    <section class="container ld-section" id="isi-kelas" aria-labelledby="ko-isi"><header class="ld-head"><h2 id="ko-isi">Yang kamu dapat di setiap kelas</h2></header>
      <ul class="ko-isi ko-tiga">${contoh(ISI)}</ul>${termasukLangkah(site, '')}</section>
    <section class="container ld-section ko-temu" aria-labelledby="ko-temu"><h2 id="ko-temu">Begini satu minggu di kelas</h2>
      <dl>${PERTEMUAN.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl></section>
    <section class="container ld-section rk-cara" id="cara" aria-labelledby="ko-cara"><header class="ld-head"><h2 id="ko-cara">Cara ikut</h2></header>${caraIkut(CARA_TAMU)}</section>
    ${coba.length ? `<section class="container ld-section" aria-labelledby="ko-coba"><header class="ld-head"><h2 id="ko-coba">Coba dulu, gratis</h2><p>${jumlah.soal ? `Soal di kelas diambil dari arsip ini juga: ${jumlah.soal.toLocaleString('id-ID')} soal dari ${jumlah.naskah.toLocaleString('id-ID')} naskah lomba.` : 'Ukur dirimu sebentar, baru pilih kelas.'}</p></header>
      <div class="ld-kegiatan">${coba.map(([h, t, d]) => `<section><h3>${t}</h3><p>${d}</p><a href="${h}">Buka</a></section>`).join('')}</div></section>` : ''}
    <section class="container ld-section ko-tanya" id="tanya" aria-labelledby="ko-tanya"><h2 id="ko-tanya">Yang sering ditanyakan</h2><div>${TANYA_TAMU.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}
      ${wa ? `<p>Ada pertanyaan lain? <a href="https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin bertanya tentang kelas di ${site.title}.`)}" rel="noopener" target="_blank">Tanya lewat WhatsApp</a></p>` : ''}</div></section>
    <section class="container ld-section ko-ortu" aria-labelledby="ko-ortu"><h2 id="ko-ortu">Untuk ayah dan ibu</h2><p>Anak yang belajar, tapi wajar kalau orang tua ingin tahu perkembangannya. Dengan kode dari akun anak, jadwal, kehadiran, nilai, dan tagihannya bisa dilihat dari akun sendiri.</p>${wa ? `<p><a class="btn btn-ghost" href="https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya orang tua dan ingin bertanya tentang kelas di ${site.title}.`)}" rel="noopener" target="_blank">Ngobrol dulu lewat WhatsApp</a></p>` : ''}</section>
    <div class="ko-pita u-tamu" data-ko-pita hidden><span>Akunnya gratis</span>${daftarKelas('', 'Lihat kelas yang dibuka')}</div>
    <script>(function(){var p=document.querySelector('[data-ko-pita]'),h=document.querySelector('.ko-hero'),f=document.querySelector('footer.footer');if(!p||!window.IntersectionObserver)return;var a=true,b=false,o=new IntersectionObserver(function(E){E.forEach(function(e){if(e.target===h)a=e.isIntersecting;else b=e.isIntersecting});p.hidden=a||b});o.observe(h);addEventListener('DOMContentLoaded',function(){f=document.querySelector('footer.footer');f&&o.observe(f)})})()</script>`,
  });
}

module.exports = { config, kursusPage, kelasPage, kelasUmumPage, daftarKelas, contoh, caraIkut, ISI, CARA_TAMU, derajat };

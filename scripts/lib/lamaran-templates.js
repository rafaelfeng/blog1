// jadi-pengajar.html: apply to be a tutor, and wait for the answer. A page of its own, outside the rooms
// of pupils and tutors: only the front page links to it (for visitors), and the bar of applicants
// (alat-kerja.js). Behaviour: src/assets/js/lamaran.js, look: src/assets/css/lamaran.css.
// <body data-tahap> says which face the page has:
//   (none), tamu  the work explained, and an account first      tulis  the same with the form
//   tunggu        sent: the waiting room, nothing of the advertising    ubah  the form alone, to change it
//   selesai       a tutor already, or stopped                          muat  the server is asked
// The choices below are checked again by situs.rapi_lamaran (supabase/kursus.sql).
'use strict';
const { escapeHtml: e } = require('./tex');
const { layout } = require('./templates');
const { LOGO, namaMerek, tampilan, PERAN_ISI } = require('./kerangka');

const DAPAT = [
  ['Jadwal dan jurnal', 'Rencanakan pertemuan mingguan sekaligus, lalu catat materi, pekerjaan rumah, dan kehadiran setelah mengajar.'],
  ['Kuis dan penilaian', 'Susun kuis dari bank soal atau berkas TeX. Isian dinilai otomatis, uraian kamu koreksi dari foto.'],
  ['Buku nilai dan rapor', 'Nilai dan kehadiran terkumpul sendiri. Kamu tinggal menulis catatan untuk setiap murid.'],
  ['Rekap honor', 'Setiap sesi yang jurnalnya terisi langsung masuk rekap bulananmu.'],
];
const ALUR = [
  ['Buat akun', 'Gratis, dengan emailmu. Lamaran dan jawabannya menempel di akun itu.'],
  ['Isi lamaran', 'Lima bagian pendek, sekitar sepuluh menit. Drafnya tersimpan selama kamu menulis.'],
  ['Dibaca pengelola', 'Ruang tunggumu menunjukkan sampai di mana lamaranmu.'],
  ['Mulai mengajar', 'Tandai waktu luangmu, lalu pengelola memasangkanmu dengan kelas yang cocok.'],
];
const TANYA = [
  ['Apakah harus punya akun?', 'Ya, dan gratis. Lamaran menempel pada akunmu, jadi statusnya bisa kamu ikuti.'],
  ['Berapa honornya?', 'Pengelola menetapkan honor per sesi untuk setiap kelas. Jumlahnya terlihat di rekap honor.'],
  ['Bolehkah mengajar satu jenjang saja?', 'Boleh. Pilih hanya jenjang yang kamu kuasai.'],
  ['Kalau berhalangan mengajar?', 'Kamu bisa meminta pengganti dari ruang pengajar. Pengelola yang mencarikan orangnya.'],
];
const BIDANG = ['Aljabar', 'Kombinatorika', 'Geometri', 'Teori bilangan'];
const PILIHAN = {
  status: ['Mahasiswa', 'Guru sekolah', 'Pengajar les atau lepas', 'Lulusan, bekerja di bidang lain', 'Lainnya'],
  lama: ['Belum pernah', 'Kurang dari 1 tahun', '1 sampai 3 tahun', 'Lebih dari 3 tahun'],
  alat: ['Modul sendiri', 'Kumpulan soal', 'Rekaman mengajar', 'Tablet atau papan tulis digital', 'Kamera dan mikrofon'],
  jam: ['1 sampai 3 jam', '4 sampai 6 jam', '7 sampai 10 jam', 'Lebih dari 10 jam'],
};
// the groups of the form: [id, title, what it is for]. lamaran-isi.js shows the answers in the same groups
const BAGIAN = [
  ['tujuan', 'Kelas dan alasanmu', 'Apa yang ingin kamu ajarkan, dan mengapa di sini.'],
  ['latar', 'Latar dan pengalaman', 'Belum pernah mengajar? Tidak masalah, ceritakan apa adanya.'],
  ['bekal', 'Yang kamu bawa', 'Materi, cara mengajar, dan alat yang sudah kamu punya.'],
  ['waktu', 'Waktu dan kontak', 'Supaya kami bisa mencocokkan jadwal dan menghubungimu.'],
  ['kenalan', 'Perkenalan untuk murid', 'Satu-satunya bagian yang dibaca murid, di halaman kelas.'],
];

function bingkai(site) {
  return {
    kepala: '<link rel="stylesheet" href="assets/css/lamaran.css">\n',
    // before the first drawing: somebody with a session does not see the advertising flash by
    atas: `<script>try{if(localStorage.getItem('pb.sesi'))document.body.dataset.tahap='muat'}catch(e){}</script><header class="lm-atas"><a class="skip-link" href="#isi">Langsung ke isi</a><div class="container">
  <a class="brand" href="index.html">${LOGO}<span class="brand-text">${namaMerek(site)}<small>Lamaran pengajar</small></span></a>
  <div class="lm-atas-kanan">${tampilan(site)}<a class="btn btn-ghost u-tamu" href="login.html" data-login-return>Masuk</a><span class="lm-akun u-masuk"><span class="akun-bulat" data-akun-inisial aria-hidden="true"></span><span data-akun-label></span></span></div>
</div></header>${PERAN_ISI}`,
    bawah: `<footer class="lm-kaki"><div class="container"><p>© ${new Date().getFullYear()} ${e(site.author || site.organization || site.title)}</p><a href="index.html">Ke ${e(site.title)}</a></div></footer>`,
  };
}

function lamaranPage({ site }) {
  const wa = String((site.jual && site.jual.whatsapp) || '').replace(/\D/g, '').replace(/^0/, '62');
  const centang = (nama, isi, jenis = 'checkbox') => `<div class="lm-pilih">${isi.map((x) => `<label><input type="${jenis}" name="${nama}" value="${x}"><span>${x}</span></label>`).join('')}</div>`;
  const grup = (nama, judul, isi, jenis) => `<fieldset data-isian="${nama}"><legend>${judul}</legend>${centang(nama, isi, jenis)}</fieldset>`;
  const isian = (nama, judul, kotak, ket = '') => `<label class="lm-isian" data-isian="${nama}"><span>${judul}</span>${kotak}${ket ? `<small>${ket}</small>` : ''}</label>`;
  const teks = (nama, baris, maks, contoh = '') => `<textarea name="${nama}" rows="${baris}" maxlength="${maks}"${contoh ? ` placeholder="${contoh}"` : ''}></textarea>`;
  const ISI = {
    tujuan: grup('jenjang', 'Jenjang yang bisa kamu ajar', ['SD', 'SMP', 'SMA']) + grup('bidang', 'Bidang', BIDANG)
      + isian('lain', 'Bidang lain (boleh kosong)', '<input name="lain" maxlength="110" autocomplete="off">')
      + isian('kelas', 'Kelas yang kamu lamar', '<select name="kelas"><option value="">Kelas mana saja yang cocok</option></select>')
      + isian('alasan', 'Kenapa kamu ingin mengajar di sini?', teks('alasan', 4, 1000), '<span data-lm-hitung="alasan"></span>'),
    latar: grup('status', 'Kesibukanmu sekarang', PILIHAN.status, 'radio')
      + `<div class="lm-duaan">${isian('pendidikan', 'Pendidikan (boleh kosong)', '<input name="pendidikan" maxlength="160" placeholder="Matematika, semester 5">')}${isian('kota', 'Kota (boleh kosong)', '<input name="kota" maxlength="60" autocomplete="address-level2">')}</div>`
      + grup('lama', 'Lama mengajar', PILIHAN.lama, 'radio')
      + isian('pengalaman', 'Ceritakan pengalamanmu', teks('pengalaman', 5, 2300, 'Siapa yang pernah kamu ajar, materinya, dan hasilnya. Kalau belum pernah, ceritakan saat kamu membantu orang lain belajar.'), '<span data-lm-hitung="pengalaman"></span>')
      + isian('prestasi', 'Prestasi olimpiade (boleh kosong)', teks('prestasi', 2, 1000, 'Medali perak OSN 2022')),
    bekal: isian('bawaan', 'Apa yang akan kamu bawa ke kelas?', teks('bawaan', 5, 1200, 'Cara mengajarmu, materi yang sudah siap, atau topik yang paling kamu kuasai'), '<span data-lm-hitung="bawaan"></span>')
      + grup('alat', 'Yang sudah kamu punya (boleh kosong)', PILIHAN.alat)
      + isian('tautan', 'Tautan pendukung (boleh kosong)', '<input name="tautan" type="url" maxlength="400" placeholder="https://">', 'CV, contoh materi, atau video mengajar.'),
    waktu: grup('jam', 'Waktu untuk mengajar setiap minggu', PILIHAN.jam, 'radio')
      + `<div class="lm-duaan">${isian('mulai', 'Bisa mulai (boleh kosong)', '<input name="mulai" type="date">')}${isian('wa', 'Nomor WhatsApp', '<input name="wa" type="tel" maxlength="20" autocomplete="tel" placeholder="0812…">')}</div>`,
    kenalan: isian('bio', 'Perkenalan singkat (boleh diisi nanti)', teks('bio', 3, 500))
      + '<div class="lm-kartu"><p>Begini murid melihatmu</p><div class="lm-foto" data-lm-inisial aria-hidden="true">?</div><strong data-lm-nama>Namamu</strong><span data-lm-bidang></span><blockquote data-lm-bio></blockquote></div>',
  };
  const kontak = (teks, isi) => (wa ? `<a class="btn btn-ghost" href="https://wa.me/${wa}?text=${encodeURIComponent(isi)}" target="_blank" rel="noopener">${teks}</a>` : '');
  return layout({
    site, rel: '', title: 'Jadi pengajar', bodyClass: 'lamaran-page', wide: true, bingkai: bingkai(site), skrip: ['lamaran-isi.js', 'lamaran.js'],
    body: `<p class="lm-muat container" role="status">Memuat lamaranmu…</p>
    <section class="lm-buka lm-umum"><div class="container">
      <div><h1>Ajari calon juara olimpiade berikutnya</h1>
        <p class="lm-lead">Kamu pernah dibuat jatuh cinta oleh satu soal. Sekarang giliranmu menularkannya. Urusan jadwal, kuis, nilai, dan rekap honor sudah kami siapkan.</p>
        <p class="akun-actions"><a class="btn" href="#lamaran">Mulai melamar</a><a class="btn btn-ghost" href="#alur">Lihat alurnya</a></p></div>
      <svg class="lm-busur" viewBox="0 0 420 250" aria-hidden="true"><defs><linearGradient id="lm-k" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FFE48A"/><stop offset="1" stop-color="#F5B400"/></linearGradient></defs>
        <path class="b" d="M20 230A190 190 0 0 1 400 230"/><path class="g" d="${Array.from({ length: 37 }, (_, i) => { const t = i * 5 * Math.PI / 180, r = i % 6 ? 178 : 166; return `M${(210 + 190 * Math.cos(t)).toFixed(1)} ${(230 - 190 * Math.sin(t)).toFixed(1)}L${(210 + r * Math.cos(t)).toFixed(1)} ${(230 - r * Math.sin(t)).toFixed(1)}`; }).join('')}"/>
        <path fill="url(#lm-k)" d="M210 230H340A130 130 0 0 0 275 117.4Z"/><path class="k" d="M285 100.1L210 230H376"/><circle class="p" cx="210" cy="230" r="9"/></svg>
    </div></section>
    <section class="lm-tunggu" data-lm-tunggu aria-labelledby="lm-tunggu-j" hidden>
      <div class="lm-tunggu-atas"><div class="container"><p>Ruang tunggu calon pengajar</p><h1 id="lm-tunggu-j" tabindex="-1" data-lm-tunggu-judul></h1><p class="lm-lead" data-lm-tunggu-ket></p>
        <ol data-lm-jejak></ol></div></div>
      <div class="container lm-tunggu-isi">
        <div><h2>Jawabanmu</h2><div class="lm-jawaban" data-lm-jawaban></div></div>
        <aside>
          <section><h2>Ada yang berubah?</h2><p>Lamaran masih bisa kamu ubah selama belum diputuskan.</p><p class="akun-actions"><button type="button" class="btn" data-lm-ubah>Ubah jawaban</button>${kontak('Tanya lewat WhatsApp', `Halo, saya sudah mengirim lamaran pengajar di ${site.title} dan ingin bertanya.`)}</p></section>
          <section><h2>Sambil menunggu</h2><ul>
            ${site.hasBank ? '<li><a href="bank/index.html">Pilih soal untuk pertemuan pertamamu</a><span>Cari menurut topik dan tingkat kesulitan.</span></li><li><a href="simulasi/index.html">Coba simulasi ujian</a><span>Muridmu nanti mengerjakan kuis dengan tampilan yang sama.</span></li>' : ''}
            <li><strong>Siapkan satu contoh materi</strong><span>Rencana untuk satu pertemuan 90 menit sudah cukup.</span></li></ul></section>
        </aside>
      </div>
    </section>
    <div class="container">
      <section class="lm-dapat lm-umum" aria-labelledby="lm-dapat"><h2 id="lm-dapat">Yang kamu dapat</h2><ul>${DAPAT.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ul></section>
      <section class="lm-alur lm-umum" id="alur" aria-labelledby="lm-alur"><h2 id="lm-alur">Alurnya</h2><ol data-lm-alur>${ALUR.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol></section>
      <section class="lm-lamaran" id="lamaran" aria-label="Lamaran">
        <div class="lm-status" data-lm-status role="status" hidden></div>
        <div class="lm-akundulu"><div><h2>Buat akun untuk mulai melamar</h2><p>Akunnya gratis. Setelah masuk, kamu kembali ke halaman ini dan mengisi lima bagian:</p>
          <p class="akun-actions"><a class="btn" href="daftar.html" data-lm-akun>Daftar gratis</a><a class="btn btn-ghost" href="login.html" data-lm-akun>Sudah punya akun</a></p></div>
          <ol>${BAGIAN.map(([, t, d]) => `<li><strong>${t}</strong><span>${d}</span></li>`).join('')}</ol></div>
        <div class="lm-dua" data-lm-tulis>
          <nav class="lm-daftar" aria-label="Bagian lamaran"><ol>${BAGIAN.map(([id, t]) => `<li><a href="#lm-${id}" data-lm-ke="${id}">${t}</a></li>`).join('')}</ol><p class="muted" data-lm-draf></p></nav>
          <form class="lm-form" data-lamaran novalidate>
            ${BAGIAN.map(([id, t, d], i) => `<section id="lm-${id}" data-lm-bagian="${id}" aria-labelledby="lm-j-${id}"><header><b aria-hidden="true">${i + 1}</b><div><h2 id="lm-j-${id}">${t}</h2><p>${d}</p></div></header>${ISI[id]}</section>`).join('\n            ')}
            <footer><p class="login-msg" data-lm-kabar role="alert"></p>
            <p class="akun-actions"><button type="submit" class="btn" data-lm-kirim>Kirim lamaran</button><button type="button" class="btn btn-ghost" data-lm-batal hidden>Batal</button><span class="muted">Dibaca pengelola saja, kecuali perkenalanmu.</span></p></footer>
          </form>
        </div>
      </section>
      <section class="lm-tanya lm-umum" aria-labelledby="lm-tanya"><h2 id="lm-tanya">Yang sering ditanyakan</h2><div>${TANYA.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}</div></section>
    </div>`,
  });
}

module.exports = { lamaranPage, BIDANG, PILIHAN, BAGIAN };

// Contest pages. Behaviour is in src/assets/js/kontes.js, looks in src/assets/css/kontes.css.
//   kontes/index.html          running and upcoming contests
//   kontes/lalu.html           finished contests
//   kontes/peringkat.html      season table; kontes/saya.html: own contests (both need the server)
//   kontes/<slug>/index.html   schedule, rules, start button; afterwards own result, solutions, scoreboard
//   kontes/<slug>/ruang.html   the contest room: problems, answers, clock
// The text is written for the moment of the build; the script updates whatever depends on
// the clock or on the participant.
'use strict';

const { escapeHtml } = require('./tex');
const { layout } = require('./templates');
const Kontes = require('./kontes');
const { ajakKelas } = require('./kerangka');

const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');

const waktu = Kontes.waktu;

const STATUS = { nanti: 'Akan datang', jalan: 'Berlangsung', selesai: 'Selesai' };
const JENIS = { latihan: 'Latihan', resmi: 'Kontes resmi' };

const lama = (k) => Kontes.lama(k.durasi);
const jumlahSoal = (k) => Kontes.jumlahSoal(k.jumlah);
function pil(k, now) {
  const s = Kontes.status(k, now);
  return `<span class="kt-status" data-status="${s}">${STATUS[s]}</span>`;
}
const skrip = (rel, nama) => `<script src="${rel}assets/js/${nama}.js" defer></script>`;
function halaman({ site, rel, title, cls = '', body, data = null, enc = null }) {
  const ruang = /^kontes-ruang/.test(cls);
  return layout({
    site, rel, title, bodyClass: `tool-page kontes-page ${cls} clean`,
    body: `<link rel="stylesheet" href="${rel}assets/css/kontes.css">
    ${body}
    ${data ? `<script type="application/json" ${enc ? 'data-kontes-nanti' : 'data-kontes'}>${json(enc ? { id: `kontes-${data.slug}`, enc } : data)}</script>` : ''}
    <script src="${rel}assets/js/aman.js" defer></script>
    <script src="${rel}assets/js/konteslib.js" defer></script>
    ${(ruang ? ['alat-ujian', 'ruang-ujian', 'jaga-ujian'] : ['jaga-ujian']).map((f) => `<link rel="stylesheet" href="${rel}assets/css/${f}.css">`).join('')}
    ${(ruang ? ['alat-ujian', 'jaga-ujian'] : ['jaga-ujian', 'kontes-siap']).map((f) => skrip(rel, f)).join('')}
    <script src="${rel}assets/js/kontes-hasil.js" defer></script>
    ${enc ? `<script type="text/plain" data-kontes-skrip src="${rel}assets/js/kontes.js"></script><script src="${rel}assets/js/latihan-kunci.js" defer></script>` : `<script src="${rel}assets/js/kontes.js" defer></script>`}`,
  });
}
// what the browser needs to know about one contest; hashes only once the key is published
function dataKontes(k) {
  const { slug, nama, jenis, mulai, selesai, hasil, durasi, perluAkun, soalTerbit, kunciTerbit, medali, server } = k;
  return {
    server: server || undefined, slug, nama, jenis, mulai, selesai, hasil, durasi, perluAkun, soalTerbit, kunciTerbit, medali,
    soal: k.soal.map((s) => ({ no: s.no, jenis: s.jenis, benar: s.benar, salah: s.salah, kosong: s.kosong, hash: s.hash })),
  };
}

// The parts of the section, on every page of it. Without a server there are no accounts to rank.
const BAGIAN = [['index.html', 'Jadwal'], ['lalu.html', 'Sebelumnya'], ['peringkat.html', 'Peringkat', true], ['saya.html', 'Kontesku', true]];
function menu(site, rel, kini = '') {
  return `<nav class="kt-menu" aria-label="Bagian kontes">${BAGIAN.filter((b) => site.server || !b[2]).map(([href, teks]) => `<a href="${rel}kontes/${href}"${href === kini ? ' aria-current="page"' : ''}>${teks}</a>`).join('')}</nav>`;
}
const remah = (rel, isi) => `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span>${isi}</nav>`;

// ------------------------------------------------------------------ lists
// Contests of the repository are in the page as data, those made on the site come from the server;
// kontes-daftar.js draws both.
function halamanDaftar({ site, daftar, kini, judul, lead, isi, cls = '', dalam = '' }) {
  const data = daftar.map((k) => ({ slug: k.slug, nama: k.nama, deskripsi: k.deskripsi, jenis: k.jenis, jenjang: k.jenjang, mulai: k.mulai, selesai: k.selesai, hasil: k.hasil, durasi: k.durasi, isian: k.jumlah.isian, uraian: k.jumlah.uraian, repo: true }));
  return layout({
    site, rel: '../', title: judul, bodyClass: `tool-page kontes-page kontes-daftar ${cls} clean`,
    body: `<link rel="stylesheet" href="../assets/css/kontes.css">
    ${remah('../', kini === 'index.html' ? '<span class="here">Kontes</span>' : `<a href="index.html">Kontes</a><span>/</span><span class="here">${judul}</span>`)}
    <header class="kt-hero"><div><h1 class="bk-title">${judul}</h1>
    <p class="bk-lead">${lead}</p></div>${JAM}${dalam}</header>
    ${menu(site, '../', kini)}
    ${isi}
    <noscript><ul>${data.map((k) => `<li><a href="${e(k.slug)}/index.html">${e(k.nama)}</a>, ${waktu(k.mulai)}</li>`).join('')}</ul></noscript>
    <script type="application/json" data-kontes-daftar>${json(data)}</script>
    <script src="../assets/js/konteslib.js" defer></script>
    <script src="../assets/js/kontes-daftar.js" defer></script>`,
  });
}
// a clock whose hand opens the angle of the logo
const JAM = '<svg class="kt-hero-jam" viewBox="0 0 220 220" aria-hidden="true"><circle class="l" cx="110" cy="110" r="96"/><path class="k" d="M110 110V26A84 84 0 0 1 182.7 68Z"/><path class="g" d="M110 26v-8M110 202v-8M26 110h-8M202 110h-8M68 37.3l-4-7M152 37.3l4-7M37.3 68l-7-4M182.7 68l7-4M37.3 152l-7 4M182.7 152l7 4M68 182.7l-4 7M152 182.7l4 7"/><path class="j" d="M110 26V110L182.7 68"/><circle class="p" cx="110" cy="110" r="7"/></svg>';
const saring = (cari) => `<div class="kt-saring" data-saring hidden>
      <div class="kt-chips" data-jenjang role="group" aria-label="Saring menurut jenjang"></div>
      ${cari ? '<label class="kt-pilihan"><span>Tahun</span><select data-tahun></select></label><label class="kt-cari"><span class="kt-sr">Cari nama kontes</span><input type="search" placeholder="Cari nama kontes" data-kt-cari></label>' : ''}
    </div>`;
const muat = (site) => `<p class="kt-muat" data-muat role="status"${site.server ? '' : ' hidden'}>Memuat kontes…</p>`;
function indexPage({ site, daftar }) {
  const langkah = [
    ['Daftar', site.server ? 'Buat akun gratis, lalu tekan Daftar di halaman kontesnya.' : 'Pilih kontes yang ingin kamu ikuti.'],
    ['Kerjakan', 'Masuk ke ruang kontes selama jadwalnya buka. Waktumu baru berjalan setelah kamu menekan mulai.'],
    ['Bedah hasilnya', 'Lihat nilaimu, baca pembahasannya, lalu coba lagi soal yang tadi lolos.'],
  ];
  // what stays with you after a contest, in small made-up pieces of the result page
  const dapat = [
    site.server && ['Tahu posisimu', 'Papan skor menunjukkan peringkatmu di kontes itu, dan poinnya ikut dihitung di peringkat musim.', '<ol class="kt-c-papan"><li><b>1</b>Peserta A<span>34</span></li><li data-aku><b>2</b>Kamu<span>31</span></li><li><b>3</b>Peserta B<span>29</span></li></ol>'],
    ['Tahu kenapa salah', 'Setelah hasilnya keluar, buka lagi soalnya bersama kunci dan pembahasannya. Dari situ biasanya kamu paling banyak belajar.', '<div class="kt-c-bahas"><p><b>Soal 4</b><span>Belum tepat</span></p><p>Jawabanmu 24, seharusnya 12. Setiap pasangan terhitung dua kali.</p></div>'],
    site.server && ['Bawa pulang sertifikat', 'Untuk kontes yang memberi sertifikat, unduh PDF-nya. Ada kode yang bisa dicek keasliannya.', '<div class="kt-c-sertifikat"><p>Sertifikat</p><b>Namamu di sini</b><span>Kode ABCD-1234</span></div>'],
  ].filter(Boolean);
  const tanya = [
    ['Apakah kontesnya gratis?', 'Umumnya iya, kamu cuma perlu akun. Kalau ada yang berbayar, biayanya ditulis di keterangan kontesnya.'],
    ['Harus daftar sebelum hari kontes?', 'Tidak harus. Selama kontesnya masih buka, kamu bisa langsung ikut. Mendaftar lebih awal membuat kontesnya muncul di Kontesku.'],
    ['Kalau aku telat mulai?', 'Masih boleh, asal kontesnya belum ditutup. Tapi kontes berakhir pada jam yang tertulis, jadi waktumu bisa lebih pendek.'],
    ['Internetku tiba-tiba putus. Jawabanku hilang?', 'Tidak. Jawabanmu tersimpan di perangkat dan dikirim lagi begitu tersambung. Waktunya tetap berjalan, jadi segera buka lagi ruang kontesnya.'],
  ];
  return halamanDaftar({
    site, daftar, kini: 'index.html', judul: 'Kontes online', cls: 'kontes-jadwal',
    lead: 'Uji dirimu, lihat posisimu, lalu bedah soal yang belum kena. Umumnya gratis.',
    dalam: '<div class="kt-hero-utama" data-utama></div>',
    isi: `${muat(site)}
    ${saring(false)}
    <div data-kt-daftar="jadwal"></div>
    <section class="kt-dapat" aria-labelledby="kt-dapat"><h2 id="kt-dapat">Yang kamu bawa pulang</h2><ul>${dapat.map(([t, d, g]) => `<li><div aria-hidden="true">${g}</div><h3>${t}</h3><p>${d}</p></li>`).join('')}</ul></section>
    <section class="kt-cara" aria-labelledby="kt-cara"><h2 id="kt-cara">Cara ikut</h2><ol>${langkah.map(([a, b]) => `<li><strong>${a}</strong><p>${b}</p></li>`).join('')}</ol></section>
    <section class="kt-bekal" aria-labelledby="kt-bekal"><h2 id="kt-bekal">Pemanasan dulu</h2><ul>
      <li><a href="../simulasi/index.html"><strong>Simulasi ujian</strong><span>Naskah lomba asli dengan waktu berjalan, biar tidak kaget di hari kontes.</span></a></li>
      <li><a href="../simulasi/index.html#racik"><strong>Racik naskahmu</strong><span>Pilih sendiri jenjang, bidang, tingkat kesulitan, dan waktunya.</span></a></li>
      <li><a href="lalu.html"><strong>Ulangi kontes lama</strong><span>Lihat apakah kamu bisa mengalahkan peserta yang dulu.</span></a></li></ul></section>
    ${site.server ? `<section class="kt-tanya" aria-labelledby="kt-tanya"><h2 id="kt-tanya">Yang sering ditanyakan</h2><div>${tanya.map(([t, d]) => `<details><summary>${t}</summary><p>${d}</p></details>`).join('')}</div></section>` : ''}
    ${ajakKelas(site, '../', 'Nilaimu belum sesuai harapan?', 'Di kelas, pengajar membantumu menemukan apa yang kurang dan melatihnya sampai bisa.')}
    ${site.server ? `<p class="muted">Punya sertifikat kontes? <a href="../sertifikat.html">Cek keasliannya</a>.${site.sewa ? ' Mau mengadakan kontes sendiri? <a href="../sewa.html">Pakai ruang kontes kami</a>.' : ''}</p>` : ''}`,
  });
}
function laluPage({ site, daftar }) {
  return halamanDaftar({
    site, daftar, kini: 'lalu.html', judul: 'Kontes sebelumnya',
    lead: 'Lewat kontesnya? Soalnya masih ada. Kerjakan sebagai latihan, atau langsung baca pembahasannya.',
    isi: `${muat(site)}\n    ${saring(true)}\n    <div data-kt-daftar="lalu"></div>`,
  });
}

// ------------------------------------------------------------------ season table, own contests (kontes-saya.js)
function halamanAkun({ site, kini, judul, lead, bagian }) {
  return layout({
    site, rel: '../', title: judul, bodyClass: 'tool-page kontes-page clean',
    body: `<link rel="stylesheet" href="../assets/css/kontes.css">
    ${remah('../', `<a href="index.html">Kontes</a><span>/</span><span class="here">${judul}</span>`)}
    <h1 class="bk-title">${judul}</h1>
    <p class="bk-lead">${lead}</p>
    ${menu(site, '../', kini)}
    <div data-kontes-akun="${bagian}"><p class="kt-muat" role="status">Memuat…</p></div>
    <script src="../assets/js/konteslib.js" defer></script>
    <script src="../assets/js/kontes-saya.js" defer></script>`,
  });
}
const peringkatPage = ({ site }) => halamanAkun({ site, kini: 'peringkat.html', judul: 'Peringkat musim', bagian: 'musim', lead: 'Setiap kontes resmi menyumbang paling banyak 100 poin. Rajin ikut setahun penuh, dan namamu naik ke atas.' });
const sayaPage = ({ site }) => halamanAkun({ site, kini: 'saya.html', judul: 'Kontesku', bagian: 'saya', lead: 'Semua kontes yang pernah kamu ikuti, lengkap dengan nilai dan sertifikatnya.' });

// ------------------------------------------------------------------ one contest
const PENGUMUMAN = '<section class="kt-bagian kt-pengumuman" data-pengumuman hidden><h2>Pengumuman</h2><ul class="kt-kabar"></ul></section>';
// `server`: filled in by kontes.js once the server gives the results
function papanSkor(k) {
  const medali = k.medali ? '<th scope="col">Penghargaan</th>' : '';
  return `<section class="kt-bagian" id="papan" data-papan${k.papan.length ? '' : ' hidden'}>
      <h2>Papan skor</h2>
      <div class="kt-tabel kt-tabel-papan"><table>
        <thead><tr><th scope="col">Peringkat</th><th scope="col">Nama</th><th scope="col">Sekolah</th><th scope="col">Nilai</th>${medali}</tr></thead>
        <tbody>${k.papan.map((p) => `<tr><td>${p.rank}</td><td>${e(p.nama)}</td><td>${e(p.sekolah)}</td><td>${p.nilai}</td>${k.medali ? `<td>${p.medali}</td>` : ''}</tr>`).join('')}</tbody>
      </table></div>
    </section>`;
}
function pembahasan(k) {
  if (k.server) return '<section class="kt-bagian" id="pembahasan" data-pembahasan hidden><h2>Soal dan pembahasan</h2><ol class="kt-soal-list"></ol></section>';
  if (!k.kunciTerbit) return '';
  return `<section class="kt-bagian" id="pembahasan" data-pembahasan hidden>
      <h2>Soal dan pembahasan</h2>
      <ol class="kt-soal-list" data-bahas>${k.detailEnc ? '' : bahasSoal(k)}</ol>
    </section>`;
}
function bahasSoal(k) {
  return k.soal.map((s) => `<li class="kt-soal" data-hasil-no="${s.no}">
        <p class="kt-soal-head"><span class="ps-n">${s.no}</span><span class="mono-dim">${s.jenis === 'uraian' ? 'Uraian' : 'Isian'}</span><span class="kt-tanda" data-tanda></span></p>
        <div class="kt-isi protectable">${s.isiHtml}</div>
        <p class="kt-jawabmu" data-jawabmu hidden></p>
        ${s.kunciHtml ? `<div class="kt-kunci"><strong>Jawaban:</strong> ${s.kunciHtml}</div>` : ''}
        ${s.bahasHtml ? `<details><summary>Pembahasan</summary>${s.bahasHtml}</details>` : ''}
      </li>`).join('\n');
}
// where the contest is now: kontes.js marks the step (data-tahap)
const jalur = (k) => `<ol class="kt-jalur" data-jalur>${[['mulai', 'Mulai', k.mulai], ['selesai', 'Ditutup', k.selesai], ...(k.jenis === 'resmi' ? [['hasil', 'Hasil', k.hasil]] : [])].map(([id, teks, t]) => `<li data-tahap="${id}"><strong>${teks}</strong><span>${t ? waktu(t) : ''}</span></li>`).join('')}</ol>`;
// after the results the page has parts: kontes-hasil.js turns the sections into tabs
const kepala = ({ status, jenis, jenjang, judul, isi }) => `<header class="kt-head">
      <p class="kt-card-top">${status}<span class="kt-label">${jenis}</span><span class="kt-label" data-k-jenjang${jenjang ? '' : ' hidden'}>${e(jenjang)}</span></p>
      ${judul}
      ${isi}
    </header>`;
const badan = ({ k, aturan, fakta }) => `<div data-k-tab></div>
    <p class="kt-pesan" data-jaga-henti hidden>Jawabanmu dikumpulkan otomatis karena kamu tercatat keluar dari ruang kontes terlalu sering. Kalau menurutmu ini keliru, hubungi panitia.</p>
    <section class="kt-bagian kt-nilai" id="hasil" data-hasil hidden></section>
    ${pembahasan(k)}
    ${papanSkor(k)}
    <section class="kt-bagian" id="statistik" data-statistik hidden><h2>Statistik</h2><div></div></section>
    <div class="kt-dua" id="info" data-info>
      <section class="kt-bagian kt-aturan"><h2>Peraturan</h2><ol data-k-aturan>${aturan}</ol>
        <div class="pj-aturan" data-jaga hidden><h3>Pengawasan</h3><ul></ul></div></section>
      <aside class="kt-aksi">
        <div class="kt-tombol" data-aksi><noscript>Kontes memerlukan JavaScript.</noscript></div>
        ${jalur(k)}
        <dl class="kt-facts" data-k-fakta>${fakta}</dl>
        <details class="kt-siap-cek" data-siap><summary>Periksa perangkatmu</summary><p>Cek sekarang apakah jawabanmu bisa tersimpan, supaya tidak panik nanti.</p><button type="button" class="btn btn-ghost">Periksa sekarang</button><ul role="status"></ul></details>
      </aside>
    </div>`;
function detailPage({ site, k, now }) {
  const aturan = Kontes.aturan({ ...k, ...k.jumlah, unggah: 10 }, k.server);
  return halaman({
    site, rel: '../../', title: k.nama, cls: 'kontes-detail', data: dataKontes(k), enc: k.detailEnc,
    body: `${remah('../../', `<a href="../index.html">Kontes</a><span>/</span><span class="here">${e(k.nama)}</span>`)}
    ${kepala({ status: pil(k, now), jenis: JENIS[k.jenis], jenjang: k.jenjang, judul: `<h1 class="bk-title">${e(k.nama)}</h1>`, isi: k.deskripsi ? `<p class="bk-lead">${e(k.deskripsi)}</p>` : '' })}
    ${k.server ? PENGUMUMAN : ''}
    ${badan({ k, aturan: aturan.map((a) => `<li>${e(a)}</li>`).join(''), fakta: `<div><dt>Waktu pengerjaan</dt><dd>${lama(k)}</dd></div><div><dt>Soal</dt><dd>${jumlahSoal(k)}</dd></div>` })}`,
  });
}

// ------------------------------------------------------------------ contest room
// With the server on, a practice contest of the repository is encrypted like the bank (docs/bot.md):
// its problems, answer hashes and solutions reach the page through latihan-kunci.js.
async function kunciLatihan(daftar, kunci) {
  for (const k of daftar) {
    if (k.server || !k.soalTerbit) continue;
    const id = `kontes-${k.slug}`, data = dataKontes(k);
    k.ruangEnc = await kunci(id, { data, soal: daftarSoal(k) });
    k.detailEnc = await kunci(id, { data, bahas: bahasSoal(k) });
  }
}
function daftarSoal(k) {
  return k.soal.map((s) => `<li class="kt-soal" id="soal-${s.no}">
      <p class="kt-soal-head ru-kepala"><span class="ps-n">${s.no}</span><span class="mono-dim">${s.jenis === 'uraian' ? 'Uraian' : `Benar ${s.benar}, salah ${s.salah}, kosong ${s.kosong}`}</span></p>
      <div class="kt-isi protectable">${s.isiHtml}</div>
      ${s.sumber ? `<p class="mono-dim">${e(s.sumber)}</p>` : ''}
      ${s.jenis === 'uraian'
    ? `<label class="kt-uraian"><input type="checkbox" data-jawab="${s.no}"> Sudah saya kerjakan di kertas</label>`
    : `<label class="kt-jawab"><span>Jawaban</span><input type="text" data-jawab="${s.no}" aria-label="Jawaban nomor ${s.no}" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80"></label>`}
    </li>`).join('\n');
}
function ruangPage({ site, k }) {
  const soal = k.ruangEnc ? '' : daftarSoal(k);
  return halaman({
    site, rel: '../../', title: k.dinamis ? 'Ruang kontes' : `Ruang ${k.nama}`, cls: 'kontes-ruang ru-ujian', data: k.dinamis ? DINAMIS : dataKontes(k), enc: k.ruangEnc,
    body: `<p class="kt-tunggu" data-tunggu>Menyiapkan ruang kontes…</p>
    <div data-ruang hidden>
      <div class="ru-bar" data-ru-bar>
        <div class="ru-judul"><a class="kt-bar-nama" href="index.html" data-k-nama>${e(k.nama)}</a><p class="ru-ket"><span data-terisi></span><span data-simpan role="status"></span></p></div>
        <span class="ru-awas" data-jaga-tanda hidden></span>
        <span data-alat></span>
        <span class="kt-jam" role="timer" aria-label="Sisa waktu" data-jam></span>
        <button type="button" class="btn" data-kumpul>Kumpulkan</button>
        <span class="ru-garis" aria-hidden="true"><span data-garis></span></span>
      </div>
      <div class="ru-meja">
      <aside class="ru-sisi"><h2>Nomor soal</h2>
        <ol class="ru-petak" aria-label="Lompat ke soal" data-indeks>${k.soal.map((s) => `<li><a href="#soal-${s.no}" data-titik="${s.no}">${s.no}</a></li>`).join('')}</ol>
        <p class="ru-kunci"><span><i></i>Terisi</span><span><i data-kunci-ragu></i>Ragu-ragu</span></p></aside>
      <div class="ru-isi">
      <p class="kt-sr" data-umumkan aria-live="assertive"></p>
      <p class="kt-pesan" data-r-pesan hidden></p>
      ${k.server ? `<details class="kt-panitia" data-r-kabar hidden>
        <summary>Kabar dan tanya panitia <span class="kt-n" data-r-kabar-n hidden></span></summary>
        <div class="kt-panitia-isi">
          <div><h2>Pengumuman</h2><p class="mono-dim" data-r-tanpa>Belum ada pengumuman.</p><ul class="kt-kabar" data-r-pengumuman></ul></div>
          <div><h2>Tanya panitia</h2>
            <form data-r-tanya><label class="kk-isian"><span>Tentang</span><select name="soal"><option value="">Hal umum</option></select></label><label class="kk-isian"><span>Pertanyaan</span><textarea name="isi" rows="2" maxlength="600"></textarea><small>Untuk soal yang kurang jelas, ya. Panitia tidak bisa memberi petunjuk.</small></label><button class="btn" type="submit">Kirim</button><p class="mono-dim" data-r-tanya-kabar role="status"></p></form>
            <ul class="kt-kabar" data-r-tanya-daftar></ul></div>
        </div>
      </details>` : ''}
      <ol class="ru-lembar" data-soal>${soal}</ol>
      <p class="ru-akhir"><button type="button" class="btn" data-kumpul>Kumpulkan jawaban</button></p>
      </div>
      </div>
    </div>
    <dialog class="kt-dialog" data-dialog aria-labelledby="kt-dialog-judul">
      <h2 id="kt-dialog-judul">Kumpulkan sekarang?</h2>
      <div data-dialog-isi></div>
      <form method="dialog"><button class="btn btn-ghost" value="batal">Kembali mengerjakan</button><button class="btn" value="ya">Ya, kumpulkan</button></form>
    </dialog>`,
  });
}

// ------------------------------------------------------------------ contests made on the site
// kontes/ikut/index.html?k=<slug> and kontes/ikut/ruang.html?k=<slug>: one page for all of them.
// kontes.js fills in the name, times and rules from the server (kontes_saya).
const DINAMIS = { dinamis: true, server: true, jenis: 'resmi', soalTerbit: false, kunciTerbit: false, perluAkun: true, soal: [], papan: [], medali: null, slug: '', nama: '' };
function ikutPage({ site }) {
  return halaman({
    site, rel: '../../', title: 'Kontes', cls: 'kontes-detail', data: DINAMIS,
    body: `${remah('../../', '<a href="../index.html">Kontes</a><span>/</span><span class="here" data-k-nama>Kontes</span>')}
    ${kepala({ status: '<span class="kt-status" data-status="">Memuat</span>', jenis: JENIS.resmi, jenjang: '', judul: '<h1 class="bk-title" data-k-nama>Memuat kontes…</h1>', isi: `<p class="mono-dim" data-k-oleh hidden></p>
      <p class="bk-lead" data-k-deskripsi hidden></p>
      <p class="kt-galat" data-k-draf hidden>Ini draf. Hanya pengelola yang bisa melihat halaman ini.</p>` })}
    ${PENGUMUMAN}
    ${badan({ k: DINAMIS, aturan: '', fakta: '' })}`,
  });
}

module.exports = { kunciLatihan, indexPage, laluPage, peringkatPage, sayaPage, detailPage, ruangPage, ikutPage, DINAMIS };

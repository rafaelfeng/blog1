// Contest pages. Behaviour is in src/assets/js/kontes.js, looks in src/assets/css/kontes.css.
//   kontes/index.html          every contest: running, upcoming, finished
//   kontes/<slug>/index.html   schedule, rules, start button; afterwards own result, solutions, scoreboard
//   kontes/<slug>/ruang.html   the contest room: problems, answers, clock
// The text is written for the moment of the build; the script updates whatever depends on
// the clock or on the participant.
'use strict';

const { escapeHtml } = require('./tex');
const { layout } = require('./templates');
const Kontes = require('./kontes');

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
function halaman({ site, rel, title, cls = '', body, data = null }) {
  return layout({
    site, rel, title, bodyClass: `tool-page kontes-page ${cls} clean`,
    body: `<link rel="stylesheet" href="${rel}assets/css/kontes.css">
    ${body}
    ${data ? `<script type="application/json" data-kontes>${json(data)}</script>` : ''}
    <script src="${rel}assets/js/aman.js" defer></script>
    <script src="${rel}assets/js/konteslib.js" defer></script>
    <script src="${rel}assets/js/kontes.js" defer></script>`,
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

// ------------------------------------------------------------------ list
function indexPage({ site, daftar, now }) {
  const kartu = (k) => `<li class="kt-card" data-kartu data-mulai="${k.mulai}" data-selesai="${k.selesai}">
      <div>
        <p class="kt-card-top">${pil(k, now)}<span class="mono-dim">${JENIS[k.jenis]}</span></p>
        <h3><a href="${e(k.slug)}/index.html">${e(k.nama)}</a></h3>
        <p class="kt-card-desc">${e(k.deskripsi)}</p>
      </div>
      <dl class="kt-facts">
        <div><dt>Mulai</dt><dd>${waktu(k.mulai)}</dd></div>
        <div><dt>Ditutup</dt><dd>${waktu(k.selesai)}</dd></div>
        <div><dt>Waktu kerja</dt><dd>${lama(k)}</dd></div>
        <div><dt>Soal</dt><dd>${jumlahSoal(k)}</dd></div>
      </dl>
    </li>`;
  const grup = [['jalan', 'Sedang berlangsung'], ['nanti', 'Akan datang'], ['selesai', 'Sudah selesai']].map(([s, judul]) => {
    const isi = daftar.filter((k) => Kontes.status(k, now) === s);
    return `<section class="kt-grup" data-grup="${s}"${isi.length ? '' : ' hidden'}><h2>${judul}</h2><ol class="kt-list">${isi.map(kartu).join('\n')}</ol></section>`;
  }).join('\n');
  return halaman({
    site, rel: '../', title: 'Kontes', cls: 'kontes-daftar',
    body: `<nav class="mono-crumbs"><a href="../index.html">Beranda</a><span>/</span><span class="here">Kontes</span></nav>
    <h1 class="bk-title">Kontes online</h1>
    <p class="bk-lead">Kerjakan soal dengan waktu terbatas, kirim jawabanmu, lalu pelajari pembahasannya.</p>
    <p class="kt-muat" data-muat role="status"${site.server ? '' : ' hidden'}>Memuat kontes terbaru…</p>
    <p class="muted" data-kosong${daftar.length || site.server ? ' hidden' : ''}>Belum ada kontes. Kontes berikutnya akan muncul di sini.</p>
    ${grup}
    ${site.server ? '<p class="muted">Punya sertifikat kontes? <a href="../sertifikat.html">Periksa keasliannya</a>.</p>' : ''}`,
  });
}

// ------------------------------------------------------------------ one contest
const PENGUMUMAN = '<section class="kt-bagian kt-pengumuman" data-pengumuman hidden><h2>Pengumuman</h2><ul class="kt-kabar"></ul></section>';
// `server`: filled in by kontes.js once the server gives the results
function papanSkor(k) {
  const medali = k.medali ? '<th scope="col">Penghargaan</th>' : '';
  return `<section class="kt-bagian" id="papan" data-papan${k.papan.length ? '' : ' hidden'}>
      <h2>Papan skor</h2>
      <div class="kt-tabel"><table>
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
      <ol class="kt-soal-list">${k.soal.map((s) => `<li class="kt-soal" data-hasil-no="${s.no}">
        <p class="kt-soal-head"><span class="ps-n">${s.no}</span><span class="mono-dim">${s.jenis === 'uraian' ? 'Uraian' : 'Isian'}</span><span class="kt-tanda" data-tanda></span></p>
        <div class="kt-isi protectable">${s.isiHtml}</div>
        <p class="kt-jawabmu" data-jawabmu hidden></p>
        ${s.kunciHtml ? `<div class="kt-kunci"><strong>Jawaban:</strong> ${s.kunciHtml}</div>` : ''}
        ${s.bahasHtml ? `<details><summary>Pembahasan</summary>${s.bahasHtml}</details>` : ''}
      </li>`).join('\n')}</ol>
    </section>`;
}
function detailPage({ site, k, now }) {
  const aturan = Kontes.aturan({ ...k, ...k.jumlah, unggah: 10 }, k.server);
  return halaman({
    site, rel: '../../', title: k.nama, cls: 'kontes-detail', data: dataKontes(k),
    body: `<nav class="mono-crumbs"><a href="../../index.html">Beranda</a><span>/</span><a href="../index.html">Kontes</a><span>/</span><span class="here">${e(k.nama)}</span></nav>
    <header class="kt-head">
      <p class="kt-card-top">${pil(k, now)}<span class="mono-dim">${JENIS[k.jenis]}</span></p>
      <h1 class="bk-title">${e(k.nama)}</h1>
      ${k.deskripsi ? `<p class="bk-lead">${e(k.deskripsi)}</p>` : ''}
    </header>
    ${k.server ? PENGUMUMAN : ''}
    <div class="kt-dua">
      <section class="kt-bagian kt-aturan"><h2>Peraturan</h2><ol>${aturan.map((a) => `<li>${e(a)}</li>`).join('')}</ol></section>
      <aside class="kt-aksi">
        <dl class="kt-facts">
          <div><dt>Mulai</dt><dd>${waktu(k.mulai)}</dd></div>
          <div><dt>Ditutup</dt><dd>${waktu(k.selesai)}</dd></div>
          ${k.jenis === 'resmi' ? `<div><dt>Hasil</dt><dd>${waktu(k.hasil)}</dd></div>` : ''}
          <div><dt>Waktu kerja</dt><dd>${lama(k)}</dd></div>
          <div><dt>Soal</dt><dd>${jumlahSoal(k)}</dd></div>
        </dl>
        <div class="kt-tombol" data-aksi><noscript>Kontes memerlukan JavaScript.</noscript></div>
      </aside>
    </div>
    <section class="kt-bagian kt-nilai" id="hasil" data-hasil hidden></section>
    ${papanSkor(k)}
    ${pembahasan(k)}`,
  });
}

// ------------------------------------------------------------------ contest room
function ruangPage({ site, k }) {
  const soal = k.soal.map((s) => `<li class="kt-soal" id="soal-${s.no}">
      <p class="kt-soal-head"><span class="ps-n">${s.no}</span><span class="mono-dim">${s.jenis === 'uraian' ? 'Uraian' : `Isian · benar ${s.benar}, salah ${s.salah}, kosong ${s.kosong}`}</span></p>
      <div class="kt-isi protectable">${s.isiHtml}</div>
      ${s.sumber ? `<p class="mono-dim">${e(s.sumber)}</p>` : ''}
      ${s.jenis === 'uraian'
    ? `<label class="kt-uraian"><input type="checkbox" data-jawab="${s.no}"> Sudah saya kerjakan di kertas</label>`
    : `<label class="kt-jawab"><span>Jawaban nomor ${s.no}</span><input type="text" data-jawab="${s.no}" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80"></label>`}
    </li>`).join('\n');
  return halaman({
    site, rel: '../../', title: k.dinamis ? 'Ruang kontes' : `Ruang ${k.nama}`, cls: 'kontes-ruang', data: k.dinamis ? DINAMIS : dataKontes(k),
    body: `<p class="kt-tunggu" data-tunggu>Menyiapkan ruang kontes…</p>
    <div data-ruang hidden>
      <div class="kt-bar">
        <a class="kt-bar-nama" href="index.html" data-k-nama>${e(k.nama)}</a>
        <span class="kt-simpan mono-dim" data-simpan role="status"></span>
        <span class="kt-jam" role="timer" aria-label="Sisa waktu" data-jam></span>
        <button type="button" class="btn" data-kumpul>Kumpulkan</button>
      </div>
      <p class="kt-sr" data-umumkan aria-live="assertive"></p>
      <p class="kt-pesan" data-r-pesan hidden></p>
      ${k.server ? `<details class="kt-panitia" data-r-kabar hidden>
        <summary>Panitia: pengumuman dan pertanyaan <span class="kt-n" data-r-kabar-n hidden></span></summary>
        <div class="kt-panitia-isi">
          <div><h2>Pengumuman</h2><p class="mono-dim" data-r-tanpa>Belum ada pengumuman.</p><ul class="kt-kabar" data-r-pengumuman></ul></div>
          <div><h2>Tanya panitia</h2>
            <form data-r-tanya><label class="kk-isian"><span>Tentang</span><select name="soal"><option value="">Hal umum</option></select></label><label class="kk-isian"><span>Pertanyaan</span><textarea name="isi" rows="2" maxlength="600"></textarea><small>Untuk soal yang kurang jelas. Panitia tidak membantu mengerjakan.</small></label><button class="btn" type="submit">Kirim</button><p class="mono-dim" data-r-tanya-kabar role="status"></p></form>
            <ul class="kt-kabar" data-r-tanya-daftar></ul></div>
        </div>
      </details>` : ''}
      <ol class="ps-index" aria-label="Lompat ke soal" data-indeks>${k.soal.map((s) => `<li><a href="#soal-${s.no}" data-titik="${s.no}">${s.no}</a></li>`).join('')}</ol>
      <ol class="kt-soal-list" data-soal>${soal}</ol>
      <p class="kt-akhir"><button type="button" class="btn" data-kumpul>Kumpulkan jawaban</button></p>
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
    body: `<nav class="mono-crumbs"><a href="../../index.html">Beranda</a><span>/</span><a href="../index.html">Kontes</a><span>/</span><span class="here" data-k-nama>Kontes</span></nav>
    <header class="kt-head">
      <p class="kt-card-top"><span class="kt-status" data-status="">Memuat</span><span class="mono-dim">Kontes resmi</span></p>
      <h1 class="bk-title" data-k-nama>Memuat kontes…</h1>
      <p class="mono-dim" data-k-oleh hidden></p>
      <p class="bk-lead" data-k-deskripsi hidden></p>
      <p class="kt-galat" data-k-draf hidden>Ini draf. Hanya pengelola yang bisa melihat halaman ini.</p>
    </header>
    ${PENGUMUMAN}
    <div class="kt-dua">
      <section class="kt-bagian kt-aturan"><h2>Peraturan</h2><ol data-k-aturan></ol></section>
      <aside class="kt-aksi">
        <dl class="kt-facts" data-k-fakta></dl>
        <div class="kt-tombol" data-aksi><noscript>Kontes memerlukan JavaScript.</noscript></div>
      </aside>
    </div>
    <section class="kt-bagian kt-nilai" id="hasil" data-hasil hidden></section>
    ${papanSkor(DINAMIS)}
    ${pembahasan(DINAMIS)}`,
  });
}

module.exports = { indexPage, detailPage, ruangPage, ikutPage, DINAMIS };

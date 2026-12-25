// index.html: the front page of the whole site, in the order of what matters to the owner (docs/merek.md,
// "The order of the front page"): the archive with its search, beside it the sheet that turns through classes
// and contests (src/assets/js/sorotan.js); then the classes, the contests, and the archive itself. Members see the
// open classes here (src/assets/js/kelas-depan.js); visitors never get data of a class.
//   data = { items, kontes, tax, byId }  from writeBank in scripts/build.js, or null without a database
'use strict';
const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout, stars } = require('./templates');
const { tanggalPanjang } = require('./bank-templates');
const Logos = require('./logos');
const Bank = require('./bank');
const Sudut = require('../../src/assets/js/sudut-keliling');
const { grafikTahun } = require('./koleksi-templates');
const { urlKelas, klaim } = require('./kerangka');
const Kartu = require('../../src/assets/js/kelas-kartu.js');
const { derajat, daftarKelas } = require('./kursus-templates');

// The logo as a figure of a paper, in the manner of TikZ: y = f(x) = (12x - x^3)/8 and y = g(x) = -f(x).
const GRAFIK = `<svg class="ld-grafik" viewBox="0 0 280 240" width="280" height="240" role="img" aria-label="Grafik dua fungsi f dan g yang berpotongan, seperti logo">
      <path class="p" d="M52 223.4V16.6M96 223.4V16.6M184 223.4V16.6M228 223.4V16.6M21.2 208H258.8M21.2 164H258.8M21.2 76H258.8M21.2 32H258.8"/><path class="s" d="M14.6 120H263.2M140 230.0V12.2"/><path class="u" d="M271.1 120l-13 -5 3.5 5 -3.5 5zM140 4.3l-5 13 5 -3.5 5 3.5z"/>
      <path class="g" d="M52 32C110.7 32 169.3 208 228 208"/><path class="f" d="M52 208C110.7 208 169.3 32 228 32"/><circle class="u" cx="140" cy="120" r="4.5"/>
      <g class="h"><text x="262" y="140">x</text><text x="120" y="16">y</text><text x="234" y="38">f</text><text x="234" y="214">g</text></g></svg>`;

const fmt = (n) => Number(n).toLocaleString('id-ID');
const BIDANG_KET = {
  al: 'Persamaan, pertidaksamaan, fungsi, dan barisan', ko: 'Pencacahan, peluang, dan strategi',
  ge: 'Segitiga, lingkaran, dan bangun ruang', tb: 'Keterbagian, modulo, dan persamaan bulat',
};
const years = (c) => (c.tahun ? (c.tahun[0] === c.tahun[1] ? `${c.tahun[0]}` : `${c.tahun[0]}–${c.tahun[1]}`) : '');

// today's problem and this week's, one sheet each
function sheets(site) {
  if (!site.harian) return '';
  const { now, byId } = site.harian;
  return [['Soal hari ini', now.hari, ''], ['Soal pekan ini', now.pekan, 'Pekan ']].filter(([, x]) => x && byId.get(x.id)).map(([judul, x, awal]) => {
    const p = byId.get(x.id);
    return `<article class="ld-sheet">
        <header><h2>${judul}</h2><span>${awal}${e(tanggalPanjang(x.tanggal, !awal))}</span></header>
        <div class="ld-sheet-body protectable">${p.statementHtml.replace(/\{\{ROOT\}\}/g, '')}</div>
        <footer><span>${e(p.meta.sumber.label)} ${stars(p.klas.bintang)}</span><a class="btn" href="bank/${e(p.meta.id)}/index.html">Kerjakan</a></footer>
      </article>`;
  }).join('\n');
}

// one drawing per field, in the line style of the book
const BIDANG_GAMBAR = {
  al: '<path d="M4 40h40M10 44V6"/><path class="t" d="M6 14c8 34 22 34 32-6"/>',
  ko: '<path d="M24 8 9 22M24 8l15 14M9 22l-4 17M9 22l9 17M39 22l-9 17M39 22l4 17"/><g class="i"><circle cx="24" cy="8" r="4"/><circle cx="9" cy="22" r="4"/><circle cx="39" cy="22" r="4"/><circle cx="5" cy="40" r="3"/><circle cx="18" cy="40" r="3"/><circle cx="30" cy="40" r="3"/><circle cx="43" cy="40" r="3"/></g>',
  ge: '<circle cx="24" cy="24" r="19"/><path class="t" d="M17 6.4 7 33h35z"/>',
  tb: `<g class="g">${Array.from({ length: 25 }, (_, i) => `<circle cx="${6 + (i % 5) * 9}" cy="${6 + Math.floor(i / 5) * 9}" r="${[2, 3, 5, 7, 11, 13, 17, 19, 23].includes(i + 1) ? 3.6 : 1.5}"/>`).join('')}</g>`,
};
const gambarBidang = (id) => (BIDANG_GAMBAR[id] ? `<svg class="ld-gambar" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">${BIDANG_GAMBAR[id]}</svg>` : '');

// The sheet that turns: one general card for the classes and one for the contests, true at any time.
// sorotan.js puts the real ones in their place. A site without contests keeps one card and no buttons.
const JAM = '<svg viewBox="0 0 400 240" aria-hidden="true"><circle class="g" cx="290" cy="120" r="84"/><path class="k" d="M290 120V48A72 72 0 0 1 352.4 84Z"/><path class="t" d="M290 36v12M290 192v12M206 120h12M362 120h12M248 47.3l6 10.400M332 192.7l-6 -10.400M217.300 78l10.400 6M362.700 162l-10.400 -6M217.300 162l10.400 -6M248 192.700l6 -10.400"/><path class="g" d="M290 48V120L352.400 84"/><circle class="p" cx="290" cy="120" r="6"/></svg>';
function sorotan(site) {
  const sv = !!site.server;
  const satu = (jenis, w, gambar, label, judul, teks, fakta, tombol) => `<li data-jenis="${jenis}"><div class="kl-sampul" data-w="${w}">${gambar}</div><div class="sr-isi"><p class="sr-label">${label}</p><h2>${judul}</h2><p class="sr-teks">${teks}</p><p class="sr-fakta">${fakta}</p>${tombol}</div></li>`;
  const kartu = [
    site.kursus && satu('kelas', 0, Kartu.svg({ slug: 'kursus', sampul: 2 }), 'Kelas', 'Belajar olimpiade bersama pengajar', 'Tugasmu dikoreksi, pertanyaanmu dijawab, dan kamu tahu harus belajar apa minggu ini.', 'Online, untuk SD sampai SMA',
      sv ? `<a class="btn u-tamu" href="${urlKelas(site)}">Lihat isi kelasnya</a><a class="btn u-masuk" href="kursus/index.html">Lihat kelas</a>` : `<a class="btn" href="${urlKelas(site)}">Lihat kelas</a>`),
    site.kontes && satu('kontes', 0, JAM, 'Kontes', 'Uji dirimu di kontes online', 'Kerjakan dengan waktu terbatas, lihat peringkatmu, lalu bedah soal yang belum kena.', 'Umumnya gratis', '<a class="btn" href="kontes/index.html">Lihat jadwal kontes</a>'),
  ].filter(Boolean);
  if (!kartu.length) return '';
  return `<section class="sr" data-sorotan aria-roledescription="carousel" aria-label="Kelas dan kontes"><ul>${kartu.join('')}</ul>
      <div class="sr-kendali" data-sr-kendali hidden><div class="sr-titik" data-sr-titik></div><button type="button" data-sr-jeda aria-label="Hentikan putaran"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="j" d="M9 7v10M15 7v10"/><path class="m" d="M9 6.500v11l9 -5.500z"/></svg></button><button type="button" data-sr-mundur aria-label="Sebelumnya"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 7l-5 5 5 5"/></svg></button><button type="button" data-sr-maju aria-label="Berikutnya"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7l5 5 -5 5"/></svg></button></div>
    </section>`;
}

function landingPage({ site, books, data }) {
  const book = books[0] || null;
  const items = (data && data.items) || [];
  const kontes = ((data && data.kontes) || []).slice().sort((a, b) => b.soal - a.soal);
  const papers = kontes.reduce((n, c) => n + c.sets.length, 0);
  const count = (f) => items.filter(f).length;
  const kertas = sheets(site);

  const jenjang = Bank.JENJANG.map((j) => {
    const n = count((i) => i.jj === j);
    const names = kontes.filter((c) => c.punya.includes(j)).map((c) => c.kode);
    const list = names.length > 5 ? `${names.slice(0, 5).join(', ')}, dan lainnya` : names.join(', ');
    return n
      ? `<li data-ld-jenjang="${j}"><a href="koleksi/index.html?jenjang=${j}"><strong>${j}</strong><span class="ld-n">${fmt(n)} soal</span><span class="ld-names">${e(list)}</span>${derajat(j)}</a></li>`
      : `<li class="is-empty"><div><strong>${j}</strong><span class="ld-n">Belum ada soal</span>${derajat(j)}</div></li>`;
  }).join('');

  // the eight largest, or with a level focus the eight largest of that level (jejak.js); the rest
  // is one click away in the collection
  const kartu = kontes.map((c, i) => `<li data-slug="${e(c.slug)}" data-jenjang="${c.punya.join(' ')}"${i < 8 ? '' : ' hidden'}><a href="koleksi/${c.slug}/index.html">${Logos.html(c.kode, '', 'ld-logo')}<span class="ld-kode">${e(c.kode)}</span>${c.nama !== c.kode ? `<span class="ld-ket">${e(c.nama)}</span>` : ''}${grafikTahun(c)}<span class="ld-n">${fmt(c.soal)} soal${years(c) ? `, ${years(c)}` : ''}<span class="kl-selesai" data-selesai hidden></span></span></a></li>`).join('');

  const bidang = ((data && data.tax && data.tax.bidang) || []).map((b) => {
    const topik = b.topik.map((t) => ({ ...t, n: count((i) => (i.t || []).includes(t.id)) })).filter((t) => t.n).sort((x, y) => y.n - x.n).slice(0, 5);
    const max = Math.max(1, ...topik.map((t) => t.n));
    return `<section class="ld-bidang">${gambarBidang(b.id)}<h3><a href="bank/index.html?b=${e(b.id)}">${e(b.nama)}</a><span class="ld-n">${fmt(count((i) => i.b === b.id))}</span></h3>
        <p>${e(BIDANG_KET[b.id] || '')}</p>
        <ul>${topik.map((t) => `<li><a href="bank/index.html?t=${encodeURIComponent(t.id)}" style="--n:${(t.n / max).toFixed(3)}">${e(t.nama)}<span class="ld-n">${fmt(t.n)}</span></a></li>`).join('')}</ul></section>`;
  }).join('');

  const kegiatan = [
    items.length && ['Buat latihan', 'Pilih topik dan tingkat kesulitannya, dan lembar latihanmu langsung jadi. Bisa dicetak juga.', 'bank/latihan/index.html', 'Buat latihan'],
    site.rencana && [e(site.langkah.nama), 'Soal lomba yang rumit, dipecah jadi langkah-langkah kecil. Ada program 12 minggu untuk SD, SMP, dan SMA.', 'rencana/index.html', site.langkah.gratis ? 'Coba gratis' : 'Lihat isinya'],
    site.harian && ['Soal harian', 'Satu soal baru setiap pagi pukul 09.00 WIB, dan yang lebih menantang setiap Senin.', 'soal-harian/index.html', 'Kerjakan soal hari ini'],
  ].filter(Boolean).map(([t, d, href, cta]) => `<section><h3>${t}</h3><p>${d}</p><a href="${href}">${cta}</a></section>`).join('');

  const chapters = book ? book.parts.flatMap((p) => p.chapters) : [];
  const latihan = chapters.reduce((n, c) => n + c.problems.length, 0);
  const cover = book ? book.cover : {};
  const jual = book && book.jual.aktif;

  // all four numbers are counted from the bank; data-naik lets them run up (gerak.js)
  const tahun = kontes.filter((c) => c.tahun).flatMap((c) => c.tahun);
  const angka = (n, teks) => `<li><strong data-naik>${fmt(n)}</strong> ${teks}</li>`;

  const cari = `<form class="ld-search" action="bank/index.html" method="get" role="search">
          <input type="search" name="q" placeholder="Cari soal, topik, atau kompetisi" aria-label="Cari soal">
          <button class="btn" type="submit">Cari</button>
        </form>`;
  // the claim of the brand (klaim in site.yml) heads the page only while there are problems behind it
  const arsip = !!(site.klaim && items.length);
  const isiArsip = `${fmt(items.length)} soal dan ${fmt(papers)} naskah dari ${kontes.length} kompetisi${tahun.length ? `, tahun ${Math.min(...tahun)} sampai ${Math.max(...tahun)}` : ''}.`;
  const kursus = site.kursus, sv = !!site.server;
  // the figure as a moment in a class: a pupil asks, the figure answers (made up, and it says so)
  const papan = `<div class="ld-papan"><p class="ld-papan-atas"><strong>Sudut keliling</strong><span>Contoh tanya jawab di kelas</span></p>${Sudut.html('<p class="ld-murid">Kak, kenapa sudut di C tidak berubah waktu titiknya digeser?</p>')}</div>`;
  const putar = sorotan(site);
  const rentang = tahun.length ? `, dari tahun ${Math.min(...tahun)} sampai ${Math.max(...tahun)}` : '';
  const pembuka = `<div class="ld-intro">
        <h1${arsip ? ' class="ld-klaim"' : ''}>${arsip ? klaim(site, true) : kursus ? 'Belajar olimpiade matematika <mark>bersama pengajar</mark>' : items.length ? 'Semua soal olimpiade, selangkah demi selangkah' : e(site.title)}</h1>
        <p class="ld-lead">${items.length ? `${fmt(items.length)} soal dari ${kontes.length} kompetisi${rentang}. Cari soal yang kamu mau${kursus ? ', kerjakan sendiri, atau bahas bersama pengajar di kelas.' : ', lalu langsung kerjakan.'}` : e(site.tagline || '')}</p>
        ${items.length ? `${cari}<p class="ld-cta"><a href="koleksi/index.html">Buka arsip soal</a><a href="bank/index.html?acak=1">Beri aku soal acak</a></p>` : ''}
      </div>
      ${putar || Sudut.html()}`;
  const masukKelas = sv ? `${daftarKelas('')}<a class="btn btn-ghost u-tamu" href="${urlKelas(site)}">Lihat isi kelasnya</a><a class="btn u-masuk u-murid" href="kursus/saya.html">Buka kelasku</a><a class="btn u-masuk u-bukan-murid" href="kursus/index.html">Lihat kelas</a>` : `<a class="btn" href="${urlKelas(site)}">Lihat kelas</a>`;

  const body = `<link rel="stylesheet" href="assets/css/kelas-kartu.css"><link rel="stylesheet" href="assets/css/depan.css">
  <section class="ld-hero${putar ? ' is-malam' : ''}">
    <div class="container ld-hero-inner">
      ${pembuka}
    </div>
  </section>
  ${kursus && sv ? `<section class="container ld-kelasmu u-masuk" data-depan-kelas aria-labelledby="ld-kelasmu" hidden>
    <header class="ld-head"><h2 id="ld-kelasmu" data-dk-judul>Kelas yang sedang dibuka</h2><a href="kursus/index.html">Semua kelas</a></header>
    <div data-dk-isi><p class="ld-dk-muat" role="status">Memuat kelas…</p></div>
  </section><script>try{localStorage.getItem('pb.sesi')&&(document.querySelector('[data-depan-kelas]').hidden=false)}catch(e){}</script>` : ''}
  ${kursus ? `<section class="container ld-section ld-kelas" aria-labelledby="ld-kelas"><div>
      <h2 id="ld-kelas">Buntu itu biasa. Di kelas, ada yang menemani.</h2>
      <p>Kadang kamu cuma perlu satu orang yang bilang, "coba lihat sudut yang ini". Itulah gunanya pengajar.</p>
      <ul><li><strong>Belajar langsung dengan pengajar</strong>Online dan terjadwal, dan kamu boleh bertanya di tengah pembahasan.</li>
        <li><strong>Tugasmu dibaca, bukan cuma dinilai</strong>Foto jawabanmu, lalu pengajar menunjukkan di mana langkahnya meleset.</li>
        <li><strong>Kemajuanmu kelihatan</strong>Kehadiran, tugas, dan kuis terkumpul di rapor yang juga bisa dilihat orang tuamu.</li></ul>
      <p class="ld-cta">${masukKelas}</p>
      ${sv ? '<p class="ld-catatan u-tamu">Akunnya gratis. Jadwal dan biaya setiap kelas terlihat setelah kamu masuk.</p>' : ''}
    </div>
    ${papan}</section>` : ''}
  ${site.kontes ? `<section class="container ld-section" aria-labelledby="ld-lomba"><div class="ld-lomba">
    <div><h2 id="ld-lomba">Seberapa jauh kamu sekarang?</h2><p>Ikut kontes online kami dan cari tahu. Umumnya gratis, dikerjakan dari rumah, dan pembahasannya bisa kamu baca setelah hasilnya keluar.</p></div>
    <p class="ld-cta"><a class="btn" href="kontes/index.html">Lihat jadwal kontes</a>${items.length ? '<a href="simulasi/index.html">Pemanasan dulu dengan simulasi</a>' : ''}</p>
  </div></section>` : ''}
  ${kertas || items.length ? `<section class="container ld-hari" aria-label="Soal hari ini">
    <div class="ld-lanjut" data-lanjut hidden><div><span class="ld-n">Terakhir kamu buka</span><strong data-lanjut-judul></strong><span class="ld-n" data-lanjut-n></span></div><span class="kl-bar" aria-hidden="true"><span data-lanjut-bar></span></span><a class="btn" href="koleksi/index.html">Lanjutkan</a></div>
    ${kertas ? `<div class="ld-sheets">${kertas}</div>` : ''}
  </section>` : ''}
  ${items.length ? `
  <section class="container ld-section" id="bank-soal" aria-labelledby="ld-jenjang">
    <header class="ld-head"><h2 id="ld-jenjang">Jelajahi arsipnya</h2><p>Mulai dari jenjangmu, atau langsung pilih kompetisinya.</p></header>
    <ul class="ld-isi">${angka(items.length, 'soal')}${angka(papers, 'naskah')}${angka(kontes.length, 'kompetisi')}${tahun.length ? `<li><strong>${Math.min(...tahun)}–${Math.max(...tahun)}</strong> tahun lomba</li>` : ''}</ul>
    <ul class="ld-jenjang">${jenjang}</ul>
  </section>

  <section class="container ld-section" aria-labelledby="ld-koleksi">
    <header class="ld-head"><h2 id="ld-koleksi">Pilih kompetisinya</h2><p>Dari seleksi kabupaten sampai kontes internasional.</p><a href="koleksi/index.html">${kontes.length > 8 ? `Semua ${kontes.length} kompetisi` : 'Semua koleksi'}</a></header>
    <ul class="ld-kontes">${kartu}</ul>
  </section>

  <section class="container ld-section" aria-labelledby="ld-bidang">
    <header class="ld-head"><h2 id="ld-bidang">Atau pilih topiknya</h2><p>Cocok kalau kamu tahu persis bagian mana yang masih lemah.</p></header>
    <div class="ld-bidangs">${bidang}</div>
  </section>` : ''}
  ${kegiatan ? `
  <section class="container ld-section" aria-labelledby="ld-latihan">
    <header class="ld-head"><h2 id="ld-latihan">Sedikit setiap hari</h2></header>
    <div class="ld-kegiatan">${kegiatan}</div>
  </section>` : ''}
  ${site.filosofi ? `
  <section class="container ld-section ld-filosofi" aria-labelledby="ld-filosofi">
    ${GRAFIK}<div><h2 id="ld-filosofi">${e(site.filosofi.judul)}</h2><p>${e(site.filosofi.isi)}</p></div>
  </section>` : ''}
  ${book ? `
  <section class="ld-buku" aria-labelledby="ld-buku">
    <div class="container ld-buku-inner">
      <img src="${book.sampul}" alt="Sampul buku ${e(cover.title || book.title)}" width="594" height="844" loading="lazy">
      <div>
        <h2 id="ld-buku">${e(cover.title || book.title)}</h2>
        <p class="ld-buku-sub">${e([cover.subtitle, site.author].filter(Boolean).join(', '))}</p>
        <p>Dari dasar sampai tingkat OSN dalam ${chapters.length} bab, dengan contoh soal dan ${fmt(latihan)} soal latihan berpetunjuk. Baca di sini, atau unduh PDF-nya.</p>
        <p class="ld-cta"><a class="btn" href="buku.html">${site.banyakBuku ? 'Lihat semua buku' : 'Lihat isi buku'}</a>${jual ? `<a href="beli.html" data-beli-nav="${site.banyakBuku ? '' : e(book.slug)}">Beli mulai Rp${fmt(Math.min(...Object.values(book.jual.harga).map(Number)))}</a>` : ''}</p>
      </div>
    </div>
  </section>` : ''}
  <script src="assets/js/sudut-keliling.js"></script>
  <script src="assets/js/jejak.js"></script>`;
  return layout({ site, rel: '', title: site.title, ket: arsip ? `${klaim(site)}. ${isiArsip}` : site.tagline, bodyClass: 'home landing clean', body, wide: true, skrip: [...(site.server && putar ? ['konteslib.js', 'kelas-kartu.js'] : []), ...(putar ? ['sorotan.js'] : []), ...(site.kursus && site.server ? ['kelas-depan.js'] : [])] });
}

module.exports = { landingPage };

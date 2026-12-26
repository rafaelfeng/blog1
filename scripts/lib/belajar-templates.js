// Pages of the learning record: belajar.html (dashboard), simpanan.html (bookmarks and notes) and
// rencana/ (Langkah demi Langkah: the plans of content/bank/rencana.yml as guided sessions, premium after
// the first weeks, see langkah.js and docs/langkah.md), and the parts of a problem page that
// belong to it. Behaviour: src/assets/js/belajar.js (record and sync), belajar-hitung.js,
// soal-saya.js, dasbor.js, rencana.js, sesi.js, simpanan.js. Looks: src/assets/css/belajar.css, langkah.css.
'use strict';

const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout } = require('./templates');
const { urlKelas } = require('./kerangka');

const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const gaya = (rel) => `<link rel="stylesheet" href="${rel}assets/css/belajar.css">\n`;

// ------------------------------------------------------------------ on a problem page
const ICON_SIMPAN = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 2.75h10v14.5l-5-3.6-5 3.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';
const tombolSimpan = (id) => `<button type="button" class="bj-simpan" data-simpan="${e(id)}" aria-pressed="false" hidden>${ICON_SIMPAN}<span>Simpan soal</span></button>`;
// how it went, bookmark and private note; hidden until soal-saya.js knows who is reading
function panelSoal(id, rel) {
  return `${gaya(rel)}<section class="bj-panel" data-soal-saya="${e(id)}" hidden aria-labelledby="bj-panel">
        <h2 id="bj-panel">Bagaimana hasilmu?</h2>
        <div class="bj-rasa" role="group" aria-labelledby="bj-panel">
          <button type="button" data-rasa="3" aria-pressed="false">Bisa sendiri</button>
          <button type="button" data-rasa="2" aria-pressed="false">Dengan bantuan</button>
          <button type="button" data-rasa="1" aria-pressed="false">Belum bisa</button>
        </div>
        <p class="bj-ket" data-rasa-ket aria-live="polite"></p>
        <label class="bj-catatan"><span>Catatan pribadi</span><textarea data-catatan rows="3" maxlength="4000" placeholder="Ide kunci, langkah yang terlewat, atau hal yang ingin diingat"></textarea></label>
        <p class="bj-ket" data-catatan-ket aria-live="polite">Hanya kamu yang bisa melihatnya.</p>
      </section>`;
}

// ------------------------------------------------------------------ training plans
// yml -> [{ id, jenjang, nama, ket, minggu: [{ judul, topik, fokus, soal: [problems] }] }]
function rencana(isi, terbit, warn = () => {}) {
  const ids = new Set();
  return ((isi || {}).rencana || []).map((r) => {
    if (!/^[a-z0-9-]{1,40}$/.test(String(r.id || '')) || ids.has(r.id)) { warn(`the id "${r.id}" is missing, double, or has other signs than a-z, 0-9 and -`); return null; }
    ids.add(r.id);
    const minggu = (r.minggu || []).map((m) => ({
      judul: String(m.judul || ''), topik: [].concat(m.topik || []), fokus: String(m.fokus || ''),
      soal: [...new Set([].concat(m.soal || []))].map((id) => { const p = terbit.get(String(id)); if (!p) warn(`${r.id}, ${m.judul}: ${id} is not a published problem, left out`); return p; }).filter(Boolean),
    })).filter((m) => m.soal.length);
    return minggu.length ? { id: r.id, jenjang: String(r.jenjang || ''), nama: String(r.nama || r.id), ket: String(r.ket || ''), minggu } : null;
  }).filter(Boolean);
}
const semuaSoal = (r) => r.minggu.flatMap((m) => m.soal);
const setHash = (ids, judul) => `#ids=${ids.join(',')}&amp;judul=${encodeURIComponent(judul)}`;
const gayaLangkah = (rel) => `${gaya(rel)}<link rel="stylesheet" href="${rel}assets/css/langkah.css">\n`;
const tertulis = (r) => r.minggu.reduce((n, m) => n + (m.tertulis || 0), 0);
const ketTertulis = (r) => `${tertulis(r)} dari ${semuaSoal(r).length} soal sudah punya langkah tertulis`;
const gratisKata = (n) => (n === 1 ? 'Minggu pertama' : `${n} minggu pertama`);

// The stairs: one bar per week. rencana.js fills them; a locked week has a hatched bar.
const tangga = (r, href = '') => `<ol class="lk-tangga" data-tangga="${e(r.id)}" style="--n:${r.minggu.length}">${r.minggu.map((m, i) => `<li style="--i:${i + 1}"${m.buka ? '' : ' class="is-kunci"'}><a href="${href}sesi.html#${e(r.id)}-${i + 1}" title="Minggu ${i + 1}: ${e(m.judul)}"><span class="sr-only">Minggu ${i + 1}: ${e(m.judul)}</span><i></i></a></li>`).join('')}</ol>`;

// What opens the premium weeks, with the button for each way. Only the ways of site.yml `langkah.untuk`.
const adaBuku = (site) => site.langkah.untuk.includes('buku') && site.kelas && site.kelas.aktif;
function caraBuka(site, rel) {
  const kelas = site.langkah.untuk.includes('kelas') && site.kursus, buku = adaBuku(site);
  const kata = [kelas && 'murid kelas', buku && 'pemilik buku'].filter(Boolean).join(' dan ');
  const tombol = [
    kelas && `<a class="btn u-tamu" href="${rel}${urlKelas(site)}">Lihat isi kelasnya</a><a class="btn u-masuk" href="${rel}kursus/index.html">Lihat kelas</a>`,
    buku && `<a class="btn${kelas ? ' btn-ghost' : ''}" href="${rel}beli.html">Lihat keanggotaan buku</a>`,
  ].filter(Boolean).join('');
  return { kata, tombol, kelas, buku };
}
// The offer; langkah.js hides it for who has access ([data-lk-belum]) and shows [data-lk-punya] instead.
function penawaran(site, rel) {
  const { kata, tombol, kelas, buku } = caraBuka(site, rel), n = site.langkah.gratis;
  if (!kata) return '';
  return `<section class="lk-tawar" data-lk-belum aria-labelledby="lk-tawar">
      <div><p class="lk-premium">Premium</p><h2 id="lk-tawar">Terbuka penuh untuk ${kata}</h2>
        <p>Tidak ada biaya tambahan. Begitu ${[kelas && 'kelas', buku && 'buku'].filter(Boolean).join(' atau ')}mu aktif, semua minggunya langsung terbuka di akunmu.</p>
        <p class="akun-actions">${tombol}</p></div>
      <dl><div><dt>Semua orang</dt><dd>${n ? `${gratisKata(n)} di setiap jenjang, lengkap dengan langkah dan alasannya` : 'Daftar tema setiap minggu'}</dd></div>
        <div><dt>Premium</dt><dd>Semua 12 minggu di jenjang SD, SMP, dan SMA</dd></div></dl>
    </section>
    <p class="lk-punya" data-lk-punya hidden role="status"></p>`;
}

function rencanaIndexPage({ site }) {
  const rel = '../', L = site.langkah;
  const kartu = site.rencana.map((r) => `<li class="rc-kartu" data-rencana="${e(r.id)}">
        <h2><a href="${e(r.id)}.html">${e(r.jenjang)}</a></h2>
        ${tangga(r)}
        <p>${e(r.ket)}</p>
        <p class="rc-angka">${r.minggu.length} minggu, ${semuaSoal(r).length} soal. ${ketTertulis(r)}.</p>
        <div class="rc-maju" data-rc-maju hidden><span class="kl-bar" aria-hidden="true"><span></span></span><span></span></div>
        <a class="btn" href="${e(r.id)}.html" data-rc-buka>Lihat ${r.minggu.length} minggunya</a>
      </li>`).join('\n');
  const c = site.langkahContoh;
  const contoh = c ? `<div class="lk-contoh" aria-label="Contoh"><p class="lk-contoh-atas"><strong>Coba satu soal</strong><span>${e(c.label)}</span></p>
        <div class="lk-contoh-soal">${c.html}</div>
        ${c.langkah.map(([a, b], i) => `<details><summary><span class="lk-no">${i + 1}</span><span class="lk-buka">Buka langkah ${i + 1}</span><span class="lk-apa">${a}</span></summary><p><b>Alasannya.</b> ${b}</p></details>`).join('')}</div>` : '';
  return layout({
    site, rel, title: L.nama, nav: 'latihan', bodyClass: 'tool-page belajar-page langkah-page clean', skrip: ['langkah.js', 'rencana.js'],
    body: `${gayaLangkah(rel)}<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><span class="here">${e(L.nama)}</span></nav>
    <header class="lk-atas"><div><h1 class="bk-title">${e(L.nama)}</h1>
      <p class="bk-lead">Soal olimpiade terasa sulit karena langkahnya sering dilompati. Di sini tidak. Coba sendiri dulu, dan kalau buntu, buka satu langkah saja, lengkap dengan alasannya.</p>
      <p class="akun-actions"><a class="btn" href="#jenjang">Pilih jenjang</a>${L.gratis ? `<span class="muted">${gratisKata(L.gratis)} gratis.</span>` : ''}</p></div>
      ${contoh}</header>
    <ol class="lk-alur"><li><h2>Pegang ide kuncinya</h2><p>Satu minggu, satu tema. Baca idenya dulu sebelum melihat soal pertama.</p></li>
      <li><h2>Kerjakan enam soal</h2><p>Mulai dari yang mudah, makin lama makin sulit. Jawabanmu langsung diperiksa.</p></li>
      <li><h2>Ulangi yang belum bisa</h2><p>Di akhir minggu, kembali ke soal yang tadi masih perlu bantuan.</p></li></ol>
    <section id="jenjang" aria-label="Jenjang"><ul class="rc-daftar">${kartu}</ul></section>
    ${penawaran(site, rel)}
    <script type="application/json" data-rencana-isi>${json(ringkas(site.rencana))}</script>`,
  });
}
// ids only, for the browser
const ringkas = (daftar) => daftar.map((r) => ({ id: r.id, jenjang: r.jenjang, nama: r.nama, minggu: r.minggu.map((m) => ({ judul: m.judul, soal: m.soal.map((p) => p.meta.id), ...(m.buka ? { buka: 1 } : {}) })) }));

function rencanaPage({ site, r }) {
  const rel = '../', L = site.langkah;
  const minggu = r.minggu.map((m, i) => `<li class="lk-minggu${m.buka ? '' : ' is-kunci'}" id="minggu-${i + 1}" data-minggu="${i}"><a href="sesi.html#${e(r.id)}-${i + 1}">
        <span class="lk-ke">${i + 1}</span><span class="lk-judul"><strong>${e(m.judul)}</strong><span>${m.soal.length} soal${m.tertulis ? `, ${m.tertulis === m.soal.length ? 'semua' : m.tertulis} dengan langkah tertulis` : ''}</span></span>
        <span class="lk-tanda" data-rc-tanda>${m.buka ? 'Gratis' : 'Premium'}</span></a></li>`).join('');
  return layout({
    site, rel, title: `${L.nama} ${r.jenjang}`, nav: 'latihan', bodyClass: 'tool-page belajar-page langkah-page clean', skrip: ['langkah.js', 'rencana.js'],
    body: `${gayaLangkah(rel)}<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="index.html">${e(L.nama)}</a><span>/</span><span class="here">${e(r.jenjang)}</span></nav>
    <h1 class="bk-title">${e(L.nama)} ${e(r.jenjang)}</h1>
    <p class="bk-lead">${e(r.ket)}</p>
    <div class="rc-atas" data-rencana="${e(r.id)}">
      ${tangga(r)}
      <div class="rc-maju" data-rc-maju hidden><span class="kl-bar" aria-hidden="true"><span></span></span><span></span></div>
      <p data-rc-ket>${r.minggu.length} minggu, ${semuaSoal(r).length} soal. ${ketTertulis(r)}.</p>
      <p class="akun-actions" data-rc-tamu>${L.gratis ? `<a class="btn" href="sesi.html#${e(r.id)}-1">Mulai minggu 1</a>` : ''}<a class="btn btn-ghost" href="${rel}daftar.html" data-login-return>Daftar gratis supaya kemajuanmu tersimpan</a></p>
      <p class="akun-actions" data-rc-anggota hidden><a class="btn" href="sesi.html#${e(r.id)}-1" data-rc-lanjut>Mulai minggu 1</a><button type="button" class="btn btn-ghost" data-rc-ikut>Ikuti jadwal mingguan</button><button type="button" class="btn btn-ghost" data-rc-ulang hidden>Atur ulang tanggal mulai</button><button type="button" class="btn btn-ghost" data-rc-henti hidden>Berhenti mengikuti</button></p>
    </div>
    <ol class="lk-daftar">${minggu}</ol>
    ${penawaran(site, rel)}
    <nav class="rc-lain" aria-label="Jenjang lain">${site.rencana.filter((x) => x !== r).map((x) => `<a href="${e(x.id)}.html">Jenjang ${e(x.jenjang)}</a>`).join('')}</nav>
    <script type="application/json" data-rencana-isi>${json(ringkas([r]))}</script>`,
  });
}

// One week as a session, #sd-3 or #sd-3-2 (its second problem). sesi.js draws it.
function sesiPage({ site }) {
  const rel = '../', L = site.langkah, { kata, tombol } = caraBuka(site, rel);
  return layout({
    site, rel, title: L.nama, nav: 'latihan', bodyClass: 'tool-page belajar-page langkah-page sesi-page clean', skrip: ['langkah.js', 'sesi.js'],
    body: `${gayaLangkah(rel)}<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="index.html">${e(L.nama)}</a><span>/</span><a href="index.html" data-ss-jenjang></a></nav>
    <div data-sesi><p class="muted" role="status">Menyiapkan soal…</p></div>
    <template data-ss-kunci><section class="lk-kunci"><p class="lk-premium">Premium</p><h1 data-ss-judul></h1>
      <p data-ss-alasan>${kata ? `Minggu ini terbuka untuk ${kata}.` : 'Minggu ini belum dibuka.'}</p>
      <ul><li data-ss-isi></li><li>Jawaban diperiksa di tempat, dan langkahnya terbuka satu per satu</li><li>Semua minggu di jenjang SD, SMP, dan SMA</li></ul>
      <p class="akun-actions">${tombol}</p>
      <p class="u-tamu">Sudah punya kelas${adaBuku(site) ? ' atau buku' : ''}? <a href="${rel}login.html" data-ss-masuk>Masuk</a></p>
      ${L.gratis ? '<p><a data-ss-gratis>Coba minggu 1, gratis</a></p>' : ''}</section></template>
    <script type="application/json" data-rencana-isi>${json(site.rencana.map((r) => ({ id: r.id, jenjang: r.jenjang, nama: r.nama, minggu: r.minggu.map((m) => ({ judul: m.judul, soal: m.soal.map((p) => p.meta.id), buka: m.buka ? 1 : 0, berkas: m.berkas, n: m.tertulis })) })))}</script>`,
  });
}

// links to the chapters of the book that belong to a week
function materiMinggu({ tax, books }) {
  const topik = new Map((tax.bidang || []).flatMap((b) => (b.topik || []).map((t) => [t.id, t])));
  const book = books.find((b) => b.source) || null;
  const bab = new Map(book ? book.parts.flatMap((x) => x.chapters).map((c) => [c.slug, c]) : []);
  return (r, m) => (r.jenjang !== 'SMA' ? [] : [...new Set(m.topik.flatMap((t) => (topik.get(t) || {}).bab || []))].map((x) => bab.get(x)).filter(Boolean)
    .map((c) => ({ t: `Bab ${c.number}, ${c.title}`, h: `../${book.slug}/${c.slug}/${c.materiHtml ? 'materi' : 'index'}.html` })));
}

// ------------------------------------------------------------------ dashboard and bookmarks
const perluMasuk = (untuk) => `<section class="login-card" data-bj-tamu hidden>
      <h1>${untuk}</h1>
      <p>Masuk dulu, atau daftar gratis. Setelah itu kemajuan, soal tersimpan, dan catatanmu ikut ke mana pun kamu belajar.</p>
      <p class="akun-actions"><a class="btn" href="daftar.html" data-login-return>Daftar gratis</a><a class="btn btn-ghost" href="login.html" data-login-return>Masuk</a></p>
    </section>`;
// names for the browser: topics with their field, and the topic of every chapter of the book
function nama(tax, tambahan = {}) {
  const t = {}, tb = {}, b = {}, bab = {};
  for (const x of tax.bidang || []) { b[x.id] = x.nama; for (const y of x.topik || []) { t[y.id] = y.nama; tb[y.id] = x.id; for (const c of y.bab || []) bab[c] = y.id; } }
  return `<script type="application/json" data-bj-nama>${json({ t, tb, b, bab, ...tambahan })}</script>`;
}
const tautan = (href, t) => `<a href="${href}">${t}</a>`;

function dasborPage({ site, tax }) {
  return layout({
    site, rel: '', title: 'Dasbor belajar', nav: 'dasbor', bodyClass: 'tool-page belajar-page clean', skrip: ['daftar.js', 'langkah.js', 'dasbor.js'],
    body: `${gaya('')}<nav class="mono-crumbs"><a href="index.html">Beranda</a><span>/</span><span class="here">Dasbor belajar</span></nav>
    ${perluMasuk('Dasbor belajar')}
    <div data-bj-isi data-belajar-segar hidden>
      <header class="bj-kepala"><div><h1 class="bk-title" data-bj-halo>Dasbor belajar</h1><p data-bj-kalimat></p></div><p class="bj-status" data-bj-status role="status"></p></header>
      <div class="bj-atas">
        <section class="bj-kotak bj-runtut" aria-labelledby="bj-runtut"><h2 id="bj-runtut">Hari berturut-turut</h2><p class="bj-besar" data-bj-runtut>0</p><p class="muted" data-bj-terpanjang></p></section>
        <section class="bj-kotak" aria-labelledby="bj-target"><h2 id="bj-target">Target hari ini</h2><p class="bj-besar"><span data-bj-hari>0</span><small data-bj-dari></small></p><span class="kl-bar" aria-hidden="true"><span data-bj-hari-bar></span></span>
          <label class="bj-target">Ubah target <select data-bj-target>${[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].map((n) => `<option value="${n}">${n} soal</option>`).join('')}</select></label></section>
        <section class="bj-kotak" aria-labelledby="bj-rencana"><h2 id="bj-rencana">${e(site.langkah.nama)}</h2><div data-bj-rencana></div></section>
      </div>
      <section class="bj-kotak bj-kalender" aria-labelledby="bj-kal"><header><h2 id="bj-kal">Hari latihan</h2><p class="muted" data-bj-kal-ket aria-live="polite"></p></header>
        <div class="bj-kal" data-bj-kal></div>
        <p class="bj-skala muted" aria-hidden="true">Sedikit <i data-n="0"></i><i data-n="1"></i><i data-n="2"></i><i data-n="3"></i><i data-n="4"></i> Banyak</p></section>
      <section aria-labelledby="bj-saran"><header class="bj-judul"><h2 id="bj-saran">Soal berikutnya untukmu</h2>
        <div class="kl-jenjang" role="group" aria-label="Jenjang">${['SD', 'SMP', 'SMA'].map((j) => `<button type="button" data-bj-jenjang="${j}" aria-pressed="false">${j}</button>`).join('')}</div></header>
        <ol class="bj-saran" data-bj-saran><li class="bj-muat"><span class="sk sk-line w40"></span><span class="sk sk-line"></span></li></ol></section>
      <section aria-labelledby="bj-lemah" data-bj-lemah-kotak><h2 id="bj-lemah">Topik yang perlu diperkuat</h2><div data-bj-lemah></div></section>
      <section aria-labelledby="bj-topik"><header class="bj-judul"><h2 id="bj-topik">Kemajuan per topik</h2><p class="bj-legenda"><span class="r3">Bisa sendiri</span><span class="r2">Dengan bantuan</span><span class="r1">Belum bisa</span></p></header>
        <div class="bj-bidang" data-bj-topik></div></section>
      <p class="bj-kaki">${tautan('simpanan.html', 'Soal tersimpan dan catatan')}${tautan('rencana/index.html', e(site.langkah.nama))}${tautan('bank/latihan/index.html', 'Buat latihan sendiri')}</p>
    </div>
    ${nama(tax, { rencana: ringkas(site.rencana) })}`,
  });
}

function simpananPage({ site, tax }) {
  return layout({
    site, rel: '', title: 'Soal tersimpan', nav: 'latihan', bodyClass: 'tool-page belajar-page clean', skrip: ['daftar.js', 'simpanan.js'],
    body: `${gaya('')}<nav class="mono-crumbs"><a href="index.html">Beranda</a><span>/</span><a href="belajar.html">Dasbor belajar</a><span>/</span><span class="here">Soal tersimpan</span></nav>
    ${perluMasuk('Soal tersimpan')}
    <div data-bj-isi data-belajar-segar hidden>
      <header class="bj-kepala"><div><h1 class="bk-title">Soal tersimpan</h1><p>Soal yang kamu tandai berkumpul di sini. Cetak jadi lembar latihan, atau kerjakan langsung di layar.</p></div><p class="bj-status" data-bj-status role="status"></p></header>
      <div class="sp-alat">
        <div class="kl-jenjang" role="group" aria-label="Tampilkan"><button type="button" data-sp-saring="b" aria-pressed="true">Tersimpan <span class="n"></span></button><button type="button" data-sp-saring="c" aria-pressed="false">Bercatatan <span class="n"></span></button><button type="button" data-sp-saring="r" aria-pressed="false">Belum bisa <span class="n"></span></button></div>
        <label>Urutkan <select data-sp-urut><option value="baru">Terbaru disimpan</option><option value="mudah">Mudah ke sulit</option><option value="topik">Menurut topik</option></select></label>
      </div>
      <form class="sp-set" data-sp-set>
        <label class="sp-semua"><input type="checkbox" data-sp-semua> <span data-sp-jumlah>Pilih semua</span></label>
        <label class="sp-nama">Judul lembar <input name="judul" maxlength="80" placeholder="Latihan pilihanku" autocomplete="off"></label>
        <button class="btn" type="submit" data-sp-cetak disabled>Cetak PDF</button>
        <button class="btn btn-ghost" type="button" data-sp-kerjakan disabled>Kerjakan</button>
        <p class="sp-pesan" data-sp-pesan role="status"></p>
      </form>
      <ol class="sp-daftar" data-sp-daftar></ol>
      <p class="bk-more"><button type="button" class="btn btn-ghost" data-sp-lagi hidden>Tampilkan lebih banyak</button></p>
    </div>
    ${nama(tax)}`,
  });
}

function halaman({ site, tax }) {
  return [
    ['belajar.html', dasborPage({ site, tax })],
    ['simpanan.html', simpananPage({ site, tax })],
    ['rencana/index.html', rencanaIndexPage({ site })],
    ...site.rencana.map((r) => [`rencana/${r.id}.html`, rencanaPage({ site, r })]),
    ['rencana/sesi.html', sesiPage({ site })],
  ];
}

module.exports = { gaya, tombolSimpan, panelSoal, rencana, ringkas, materiMinggu, halaman };

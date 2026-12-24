// Pages of the learning record: belajar.html (dashboard), simpanan.html (bookmarks and notes) and
// rencana/ (training plans from content/bank/rencana.yml), and the parts of a problem page that
// belong to it. Behaviour: src/assets/js/belajar.js (record and sync), belajar-hitung.js,
// soal-saya.js, dasbor.js, rencana.js, simpanan.js. Looks: src/assets/css/belajar.css.
'use strict';

const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout, stars } = require('./templates');
const { ajakKelas } = require('./kerangka');

const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const gaya = (rel) => `<link rel="stylesheet" href="${rel}assets/css/belajar.css">\n`;
const punyaJawaban = (p) => !!(p.solutionEnc && Object.keys(p.solutionEnc).length);
const ringan = (p) => (p.klas.bahasa || '') !== 'en' || (!!p.englishHtml);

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
// "Kunci atau solusi untuk 47 dari 72 soal"
const ketJawaban = (r) => { const s = semuaSoal(r), n = s.filter(punyaJawaban).length; return n ? `${n} dari ${s.length} soal sudah punya kunci atau solusi` : 'Kunci dan solusinya belum tersedia'; };

function rencanaIndexPage({ site }) {
  const rel = '../';
  const kartu = site.rencana.map((r) => `<li class="rc-kartu" data-rencana="${e(r.id)}">
        <h2><a href="${e(r.id)}.html">${e(r.jenjang)}</a></h2>
        <p>${e(r.ket)}</p>
        <ol>${r.minggu.map((m) => `<li>${e(m.judul)}</li>`).join('')}</ol>
        <p class="rc-angka">${r.minggu.length} minggu, ${semuaSoal(r).length} soal. ${ketJawaban(r)}.</p>
        <div class="rc-maju" data-rc-maju hidden><span class="kl-bar" aria-hidden="true"><span></span></span><span></span></div>
        <a class="btn" href="${e(r.id)}.html" data-rc-buka>Lihat rencana ${e(r.jenjang)}</a>
      </li>`).join('\n');
  return layout({
    site, rel, title: 'Rencana latihan', nav: 'latihan', bodyClass: 'tool-page belajar-page clean', skrip: ['rencana.js'],
    body: `${gaya(rel)}<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><span class="here">Rencana latihan</span></nav>
    <h1 class="bk-title">Rencana latihan</h1>
    <p class="bk-lead">Satu tema setiap minggu, enam soal dari yang mudah ke yang sulit. Kerjakan satu soal sehari, lalu pakai hari ketujuh untuk mengulang yang belum bisa.</p>
    <ul class="rc-daftar">${kartu}</ul>
    ${ajakKelas(site, rel, 'Ingin didampingi?', 'Di kelas, pengajar membahas soalnya bersamamu dan mengoreksi jawabanmu.')}
    <script type="application/json" data-rencana-isi>${json(ringkas(site.rencana))}</script>`,
  });
}
// ids only, for the browser
const ringkas = (daftar) => daftar.map((r) => ({ id: r.id, jenjang: r.jenjang, nama: r.nama, minggu: r.minggu.map((m) => ({ judul: m.judul, soal: m.soal.map((p) => p.meta.id) })) }));

function rencanaPage({ site, r, tax, books }) {
  const rel = '../';
  const topik = new Map((tax.bidang || []).flatMap((b) => (b.topik || []).map((t) => [t.id, t])));
  const book = books.find((b) => b.source) || null;
  const bab = new Map(book && r.jenjang === 'SMA' ? book.parts.flatMap((x) => x.chapters).map((c) => [c.slug, c]) : []);
  const soal = (p, i) => {
    const s = p.meta.sumber || {};
    const t = topik.get(p.klas.topik[0]);
    return `<li data-pid="${e(p.pageId)}"><a href="${rel}bank/${e(p.meta.id)}/index.html"><span class="rc-no">${i + 1}</span><span class="rc-isi"><strong>${e(s.label)}</strong><span>${[t && e(t.nama), !ringan(p) && 'bahasa Inggris'].filter(Boolean).join(', ')}</span></span></a><span class="rc-sisi">${stars(p.klas.bintang)}${punyaJawaban(p) ? `<a href="${rel}bank/${e(p.meta.id)}/index.html#solusi">Solusi</a>` : '<span class="muted">Belum ada solusi</span>'}</span></li>`;
  };
  const minggu = r.minggu.map((m, i) => {
    const ids = m.soal.map((p) => p.meta.id);
    const hash = setHash(ids, `${r.jenjang} minggu ${i + 1}: ${m.judul}`);
    const materi = [...new Set(m.topik.flatMap((t) => (topik.get(t) || {}).bab || []))].map((x) => bab.get(x)).filter(Boolean);
    return `<details class="rc-minggu" id="minggu-${i + 1}" data-minggu="${i}"${i ? '' : ' open'}>
      <summary><span class="rc-ke">Minggu ${i + 1}</span><span class="rc-judul">${e(m.judul)}</span><span class="rc-tanda" data-rc-tanda>${m.soal.length} soal</span></summary>
      <div class="rc-badan">
        <p>${e(m.fokus)}</p>
        ${materi.length ? `<p class="rc-materi">Baca dulu di buku: ${materi.map((c) => `<a href="${rel}${book.slug}/${c.slug}/${c.materiHtml ? 'materi' : 'index'}.html">Bab ${c.number}, ${e(c.title)}</a>`).join('; ')}</p>` : ''}
        <ol class="rc-soal">${m.soal.map(soal).join('')}</ol>
        <p class="akun-actions"><a class="btn" href="${rel}bank/latihan/index.html${hash}">Kerjakan minggu ini</a><a class="btn btn-ghost" href="${rel}bank/latihan/cetak.html${hash}">Cetak PDF</a></p>
      </div>
    </details>`;
  }).join('\n');
  return layout({
    site, rel, title: r.nama, nav: 'latihan', bodyClass: 'tool-page belajar-page clean', skrip: ['rencana.js'],
    body: `${gaya(rel)}<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="index.html">Rencana latihan</a><span>/</span><span class="here">${e(r.jenjang)}</span></nav>
    <h1 class="bk-title">${e(r.nama)}</h1>
    <p class="bk-lead">${e(r.ket)}</p>
    <div class="rc-atas" data-rencana="${e(r.id)}">
      <div class="rc-maju" data-rc-maju hidden><span class="kl-bar" aria-hidden="true"><span></span></span><span></span></div>
      <p data-rc-ket>${r.minggu.length} minggu, ${semuaSoal(r).length} soal. ${ketJawaban(r)}.</p>
      <p class="akun-actions" data-rc-tamu><a class="btn" href="${rel}daftar.html" data-login-return>Daftar gratis untuk mengikuti</a><a class="btn btn-ghost" href="${rel}login.html" data-login-return>Masuk</a></p>
      <p class="akun-actions" data-rc-anggota hidden><button type="button" class="btn" data-rc-ikut>Ikuti rencana ini</button><a class="btn" href="#minggu-1" data-rc-lanjut hidden>Lanjutkan</a><button type="button" class="btn btn-ghost" data-rc-ulang hidden>Atur ulang tanggal mulai</button><button type="button" class="btn btn-ghost" data-rc-henti hidden>Berhenti mengikuti</button></p>
    </div>
    ${minggu}
    ${ajakKelas(site, rel, 'Ada soal yang belum terpecahkan?', 'Di kelas, kamu bisa menanyakannya ke pengajar, juga di luar jam pertemuan.')}
    <nav class="rc-lain" aria-label="Rencana lain">${site.rencana.filter((x) => x !== r).map((x) => `<a href="${e(x.id)}.html">Rencana ${e(x.jenjang)}</a>`).join('')}</nav>
    <script type="application/json" data-rencana-isi>${json(ringkas([r]))}</script>`,
  });
}

// ------------------------------------------------------------------ dashboard and bookmarks
const perluMasuk = (untuk) => `<section class="login-card" data-bj-tamu hidden>
      <h1>${untuk}</h1>
      <p>Daftar gratis atau masuk dulu. Kemajuan, soal tersimpan, dan catatanmu ikut ke setiap perangkat.</p>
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
    site, rel: '', title: 'Dasbor belajar', nav: 'dasbor', bodyClass: 'tool-page belajar-page clean', skrip: ['daftar.js', 'dasbor.js'],
    body: `${gaya('')}<nav class="mono-crumbs"><a href="index.html">Beranda</a><span>/</span><span class="here">Dasbor belajar</span></nav>
    ${perluMasuk('Dasbor belajar')}
    <div data-bj-isi data-belajar-segar hidden>
      <header class="bj-kepala"><div><h1 class="bk-title" data-bj-halo>Dasbor belajar</h1><p data-bj-kalimat></p></div><p class="bj-status" data-bj-status role="status"></p></header>
      <div class="bj-atas">
        <section class="bj-kotak bj-runtut" aria-labelledby="bj-runtut"><h2 id="bj-runtut">Hari berturut-turut</h2><p class="bj-besar" data-bj-runtut>0</p><p class="muted" data-bj-terpanjang></p></section>
        <section class="bj-kotak" aria-labelledby="bj-target"><h2 id="bj-target">Target hari ini</h2><p class="bj-besar"><span data-bj-hari>0</span><small data-bj-dari></small></p><span class="kl-bar" aria-hidden="true"><span data-bj-hari-bar></span></span>
          <label class="bj-target">Ubah target <select data-bj-target>${[1, 2, 3, 4, 5, 6, 8, 10, 15, 20].map((n) => `<option value="${n}">${n} soal</option>`).join('')}</select></label></section>
        <section class="bj-kotak" aria-labelledby="bj-rencana"><h2 id="bj-rencana">Rencana latihan</h2><div data-bj-rencana></div></section>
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
      <p class="bj-kaki">${tautan('simpanan.html', 'Soal tersimpan dan catatan')}${tautan('rencana/index.html', 'Semua rencana latihan')}${tautan('bank/latihan/index.html', 'Buat latihan sendiri')}</p>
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
      <header class="bj-kepala"><div><h1 class="bk-title">Soal tersimpan</h1><p>Pilih soalnya, lalu cetak sebagai lembar latihan atau kerjakan di layar.</p></div><p class="bj-status" data-bj-status role="status"></p></header>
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

function halaman({ site, tax, books }) {
  return [
    ['belajar.html', dasborPage({ site, tax })],
    ['simpanan.html', simpananPage({ site, tax })],
    ['rencana/index.html', rencanaIndexPage({ site })],
    ...site.rencana.map((r) => [`rencana/${r.id}.html`, rencanaPage({ site, r, tax, books })]),
  ];
}

module.exports = { gaya, tombolSimpan, panelSoal, rencana, ringkas, halaman };

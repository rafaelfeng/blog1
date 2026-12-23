// Pages of the problem database (bank soal): the list with filters and one page per problem.
'use strict';

const { escapeHtml: e } = require('./tex');
const { layout, stars } = require('./templates');
const Logos = require('./logos');
const Bank = require('./bank');
const Terjemah = require('./terjemah');
const Diskusi = require('./diskusi-templates');
const Daftar = require('../../src/assets/js/daftar');
const Belajar = require('./belajar-templates');
const Laci = require('./laci');

const JENIS_NAMA = { isian: 'Isian', uraian: 'Uraian', 'pilihan-ganda': 'Pilihan ganda' };
const BAHASA_NAMA = { id: 'Bahasa Indonesia', en: 'Bahasa Inggris' };

function tingkatBadge(k, tax) {
  const row = (tax.tingkat || {})[k.tingkat] || {};
  return `<span class="bank-tingkat" title="${e(row.nama || '')}${row.setara ? ` (setara ${e(row.setara)})` : ''}">${stars(k.bintang)} <span>Tingkat ${k.tingkat}/10</span></span>`;
}

// options with counts, for the filter selects
function facet(items, key, label, names = {}, sort) {
  const counts = new Map();
  for (const it of items) for (const v of [].concat(it[key] ?? [])) if (v !== null && v !== '') counts.set(String(v), (counts.get(String(v)) || 0) + 1);
  let keys = [...counts.keys()];
  keys.sort(sort || ((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b)));
  return `<select data-f="${key}" aria-label="${e(label)}"><option value="">${e(label)}: semua</option>${keys.map((k) => `<option value="${e(k)}">${e(names[k] || k)} (${counts.get(k)})</option>`).join('')}</select>`;
}

// key of a problem set ("paket"): competition, year and round
function paketKey(k, y, r) {
  const slug = (x) => String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return [slug(k) || 'lain', y || 'tanpa-tahun', slug(r)].filter(Boolean).join('-');
}

const ICON_SEARCH = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_LIST = '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const ICON_GRID = '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><rect x="3" y="3" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11.5" y="3" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="3" y="11.5" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const ICON_SET = '<svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><rect x="5" y="2.5" width="12" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 6v10.5a1 1 0 0 0 1 1H14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

// The list of the problem database: a sidebar of filters with live counts, a search box,
// three views (problems as a list or a grid, or problem sets by competition / year / round).
// assets/js/bank-list.js draws it from bank/daftar.json. The first problems (awal, with their
// statements) are part of the page, so there is something to read before the list arrives.
function bankIndexPage({ site, tax, items, awal = [] }) {
  const rel = '../';
  const topicNames = {};
  const bidangNames = {};
  const topicBidang = {};
  for (const b of tax.bidang || []) { bidangNames[b.id] = b.nama; for (const t of b.topik || []) { topicNames[t.id] = t.nama; topicBidang[t.id] = b.id; } }
  const kompetisi = new Set(items.map((i) => i.k).filter(Boolean)).size;
  const paket = new Set(items.map((i) => i.p)).size;
  const skeleton = Array.from({ length: 4 }, () => '<li class="bk-card bk-skel" aria-hidden="true"><div class="bk-num sk"></div><div class="bk-body"><div class="sk sk-line w40"></div><div class="sk sk-line"></div><div class="sk sk-line w80"></div></div></li>').join('');
  const TINGKAT = { 1: 'Dasar', 2: 'Menengah', 3: 'Lanjut' };
  const rows = awal.map((d, i) => `<li class="ps-row" data-id="${e(d.id)}">${Daftar.baris(d, i, { t: topicNames, s: TINGKAT }, d.isi)}</li>`).join('\n');
  const body = `<div class="bk" data-bank data-mode="list">
    <aside class="bk-side" aria-label="Filter">
      <div class="bk-side-inner">
        <p class="mono-label">Telusuri</p>
        <p class="bk-side-title">Bank Soal</p>
        <div class="bk-group" data-facet="jj"><p class="mono-label">Jenjang</p><div class="bk-opts"></div></div>
        <div class="bk-group" data-facet="b"><p class="mono-label">Bidang</p><div class="bk-opts"></div></div>
        <div class="bk-group" data-facet="s"><p class="mono-label">Tingkat</p><div class="bk-opts"></div></div>
        <div class="bk-group" data-facet="k"><p class="mono-label">Kompetisi</p><div class="bk-opts"></div></div>
        <div class="bk-group" data-facet="y"><p class="mono-label">Tahun</p><div class="bk-opts bk-opts-chips"></div></div>
        <div class="bk-group" data-facet="j"><p class="mono-label">Jenis</p><div class="bk-opts"></div></div>
        <div class="bk-group" data-facet="bh"><p class="mono-label">Bahasa</p><div class="bk-opts"></div></div>
      </div>
    </aside>
    <section class="bk-main">
      <nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><span class="here">Bank soal</span></nav>
      ${require('./bank-paket').tabs(rel, 'semua')}
      <h1 class="bk-title">Cari soal</h1>
      <p class="bk-lead">${items.length.toLocaleString('id-ID')} soal dari ${kompetisi} kompetisi dalam ${paket} paket. Saring menurut jenjang, bidang, tingkat, dan tahun.</p>
      <div class="bk-search">${ICON_SEARCH}<input type="search" data-f="q" placeholder="Cari kata dalam soal, kompetisi, atau tahun (misalnya: lingkaran, OMITS 2012)" aria-label="Cari soal" autocomplete="off"><kbd title="Tekan / untuk mencari">/</kbd></div>
      <div class="bk-toolbar">
        <label class="bk-sort"><span class="mono-label">Urutkan</span>
          <select data-f="o" aria-label="Urutan"><option value="">Terbaru</option><option value="nomor">Kompetisi, nomor</option><option value="mudah">Termudah dulu</option><option value="sulit">Tersulit dulu</option></select>
        </label>
        <div class="bk-views" role="group" aria-label="Tampilan">
          <button type="button" data-view="list" aria-pressed="true">${ICON_LIST}<span>List</span></button>
          <button type="button" data-view="grid" aria-pressed="false">${ICON_GRID}<span>Grid</span></button>
          <button type="button" data-view="paket" aria-pressed="false">${ICON_SET}<span>Paket</span></button>
        </div>
        <button type="button" class="btn bk-acak" data-bank-acak>Soal acak</button>
      </div>
      <div class="bk-topics" data-bank-topics aria-label="Topik"></div>
      <div class="bk-active" data-bank-active></div>
      <p class="bk-count mono-label" data-bank-count aria-live="polite">${awal.length ? `Menampilkan 1–${awal.length} dari ${items.length} soal` : 'Memuat…'}</p>
      <script>if (location.search.length > 1) { document.querySelector('[data-bank]').classList.add('bk-tunggu'); document.querySelector('[data-bank-count]').textContent = 'Memuat daftar soal…'; }</script>
      <ol class="bk-list" data-bank-list>${skeleton}${rows}</ol>
      <div class="bk-more"><button type="button" class="btn btn-ghost" data-bank-more hidden>Tampilkan lebih banyak</button></div>
      <noscript><p>Daftar soal memerlukan JavaScript.</p></noscript>
    </section>
    <button type="button" class="bk-filter-toggle btn" data-bank-filter-toggle aria-expanded="false">Filter</button>
  </div>
    <script type="application/json" data-bank-names>${JSON.stringify({ t: topicNames, b: bidangNames, tb: topicBidang, j: JENIS_NAMA, bh: BAHASA_NAMA, s: TINGKAT })}</script>
    <script src="${rel}assets/js/daftar.js"></script>
    <script src="${rel}assets/js/bank-list.js"></script>`;
  return layout({ site, rel, title: 'Cari soal', nav: 'koleksi', bodyClass: 'tool-page bank-page clean', body: (site.rencana ? Belajar.gaya(rel) : '') + body, wide: true, skrip: site.rencana ? ['soal-saya.js'] : [] });
}

function attributionBox(s) {
  const rows = [
    ['Sumber', s.url ? `<a href="${e(s.url)}" rel="noopener" target="_blank">${e(s.label)}</a>` : e(s.label)],
    s.penulis && ['Penulis / pengusul', e(s.penulis)],
    s.diskusi && ['Diskusi', `<a href="${e(s.diskusi)}" rel="noopener" target="_blank">${e(s.diskusi.replace(/^https?:\/\//, '').slice(0, 60))}</a>`],
    ['Atribusi', e(s.atribusi)],
    ['Lisensi / izin', e(s.lisensi)],
  ].filter(Boolean);
  return `<aside class="bank-attrib"><h2>Sumber soal</h2><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></aside>`;
}

function bankProblemPage({ site, tax, p, book, chapters }) {
  const rel = '../../';
  const k = p.klas;
  const s = p.meta.sumber || {};
  const topicChips = k.topik.map((id) => {
    let t = null;
    for (const b of tax.bidang || []) for (const x of b.topik || []) if (x.id === id) t = x;
    return `<a class="bank-chip" href="../index.html?t=${encodeURIComponent(id)}">${e(t ? t.nama : id)}</a>`;
  }).join('');
  const facts = [
    k.kompetisi && `<a class="bank-chip plain komp" href="../index.html?k=${encodeURIComponent(k.kompetisi)}">${Logos.html(k.kompetisi, rel, 'komp-logo-xs')}${e(k.kompetisi)}</a>`,
    k.tahun && `<a class="bank-chip plain" href="../index.html?y=${k.tahun}">${k.tahun}</a>`,
    k.negara && `<a class="bank-chip plain" href="../index.html?n=${encodeURIComponent(k.negara)}">${e(k.negara)}</a>`,
    k.jenis && `<span class="jenis ${k.jenis === 'uraian' ? 'uraian' : 'isian'}">${e(JENIS_NAMA[k.jenis] || k.jenis)}</span>`,
  ].filter(Boolean).join('');
  // links to the chapters of the book that teach these topics
  const babLinks = [];
  if (book) for (const id of k.topik) {
    let t = null;
    for (const b of tax.bidang || []) for (const x of b.topik || []) if (x.id === id) t = x;
    for (const slug of (t && t.bab) || []) {
      const c = chapters.find((x) => x.slug === slug);
      if (c && !babLinks.some((l) => l.includes(`/${slug}/`))) babLinks.push(`<a href="${rel}${book.slug}/${c.slug}/${c.materiHtml ? 'materi' : 'index'}.html">Bab ${c.number}: ${e(c.title)}</a>`);
    }
  }
  const adaSolusi = !!(p.solutionEnc && p.solutionEnc.ct);
  const hints = p.hintsHtml.map((h, i) => `<div class="hint-item" data-hint="${i}" hidden><div class="petunjuk"><span class="petunjuk-label">Petunjuk ${i + 1}.</span> ${h}</div></div>`).join('');
  // the problem set it belongs to: previous / next problem in number order
  const set = p.paket && p.paket.set;
  const i = p.paket ? p.paket.index : 0;
  const setName = set ? [set.k, set.y, set.jenjangNama, set.r].filter(Boolean).join(' ') : '';
  const link = (q, dir) => q ? `<a class="pk-${dir}" href="../${e(q.meta.id)}/index.html" rel="${dir === 'prev' ? 'prev' : 'next'}">${dir === 'prev' ? '← ' : ''}<span>${e((q.meta.sumber || {}).nomor ? 'Soal ' + q.meta.sumber.nomor : q.meta.sumber.label)}</span>${dir === 'next' ? ' →' : ''}</a>` : `<span class="pk-${dir} off"></span>`;
  const paketNav = set && set.list.length > 1 ? `<nav class="paket-nav" aria-label="Paket soal">
      ${link(set.list[i - 1], 'prev')}
      <a class="pk-set" href="../paket/${encodeURIComponent(set.key)}/index.html"><span class="mono-label">Paket</span> ${e(setName)} <span class="pk-pos">${i + 1} / ${set.list.length}</span></a>
      ${link(set.list[i + 1], 'next')}
    </nav>` : '';
  const langSwitch = p.englishHtml ? `<div class="lang-switch" role="group" aria-label="Bahasa soal">
      <button type="button" data-lang="id" aria-pressed="true">ID</button><button type="button" data-lang="en" aria-pressed="false">EN · asli</button><button type="button" data-lang="both" aria-pressed="false">Dua-duanya</button>
    </div>` : '';
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="${rel}koleksi/index.html">Koleksi kontes</a>${set ? `<span>/</span><a href="${rel}koleksi/${Bank.slug(set.k) || 'lain'}/index.html">${e(set.k || 'Lain')}</a><span>/</span><a href="../paket/${encodeURIComponent(set.key)}/index.html">${e([set.y, set.jenjangNama, set.r].filter(Boolean).join(' ') || 'Soal')}</a>` : ''}</nav>
    <article class="problem bank-problem" data-problem="${e(p.pageId)}">
      <div class="problem-head">
        <h1 class="bk-problem-title">${e(s.label)}</h1>
        <div class="bank-meta">${tingkatBadge(k, tax)}${facts}</div>
        ${topicChips ? `<div class="bank-topics">${topicChips}</div>` : ''}
        ${site.rencana ? Belajar.tombolSimpan(p.pageId) : ''}
      </div>
      ${langSwitch}
      <div class="soal-statement protectable" data-lang-pane="id">${p.statementHtml}</div>
      ${p.englishHtml ? `<div class="soal-statement soal-en protectable" data-lang-pane="en" lang="en" hidden>${p.englishHtml}</div>` : ''}
      ${p.englishHtml && Terjemah.status(p) === 'mesin' ? '<p class="bank-credit">Diterjemahkan otomatis dan belum diperiksa. Bila ragu, baca teks aslinya lewat tombol EN.</p>' : ''}
      <p class="bank-credit">Sumber: ${s.url ? `<a href="${e(s.url)}" rel="noopener" target="_blank">${e(s.label)}</a>` : e(s.label)}. ${e(s.atribusi)}.</p>
      ${Laci.laci([
        p.hintsHtml.length && { id: 'petunjuk', label: `Petunjuk (${p.hintsHtml.length})`, isi: `<div class="protectable">${hints}</div>
        <button type="button" class="btn btn-ghost" data-next-hint>Buka petunjuk 1 dari ${p.hintsHtml.length}</button>` },
        adaSolusi && { id: 'solusi', label: 'Solusi', isi: `<div class="solution-locked" data-solution-locked>
          ${site.server ? `<p><strong>Solusi terbuka untuk anggota.</strong> Daftar gratis atau masuk untuk melihat jawaban dan penyelesaiannya.</p>
          <p class="akun-actions"><a class="btn" href="${rel}daftar.html" data-login-return>Daftar gratis</a> <a class="btn btn-ghost" href="${rel}login.html" data-login-return>Masuk</a></p>` : `<p><strong>Solusi hanya untuk guru (Kelas 1).</strong> <span data-lock-out>Masuk dengan akun guru untuk melihat jawaban dan penyelesaian.</span><span data-lock-in hidden>Akun Anda belum Kelas 1, jadi penyelesaian belum terbuka.</span></p>
          <a class="btn" href="${rel}login.html" data-login-return data-lock-out>Masuk Guru</a>`}
        </div>
        <div class="solution-content protectable" data-solution hidden></div>
        <script type="application/json" data-solution-payload${site.server ? ' data-kunci="k3"' : ''}>${JSON.stringify({ id: p.pageId, ...p.solutionEnc })}</script>` },
        site.rencana && { id: 'hasil', label: 'Catat hasil', isi: Belajar.panelSoal(p.pageId, rel), anggota: true },
      ], adaSolusi ? '' : `Belum ada solusi untuk soal ini.${site.server ? ' Punya cara? Bagikan di diskusi.' : ''}`)}
    </article>
    ${Diskusi.diskusi({ site, rel, id: p.meta.id })}
    <div class="problem bank-bawah" data-problem="${e(p.pageId)}">
      ${babLinks.length ? `<p class="bank-babs">Materi terkait di buku: ${babLinks.join(' · ')}</p>` : ''}
      ${s.diskusi ? `<p class="bank-diskusi"><a class="btn btn-ghost" href="${e(s.diskusi)}" rel="noopener" target="_blank">${/artofproblemsolving\.com/.test(s.diskusi) ? 'Diskusi soal ini di AoPS' : 'Diskusi soal ini'} ›</a></p>` : ''}
      ${attributionBox(s)}
      <div class="problem-actions"><button type="button" class="btn btn-ghost" data-mark-done>Tandai sudah dikerjakan</button></div>
      ${Diskusi.tombolLapor(site)}
      ${paketNav}
    </div>`;
  return layout({ site, rel, title: s.label, nav: 'koleksi', bodyClass: 'problem-page bank-problem-page clean', body, skrip: [...(site.rencana ? ['soal-saya.js'] : []), ...(site.server ? ['tulisan.js', 'utas.js', 'diskusi.js'] : [])] });
}

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
function tanggalPanjang(iso, withDay = true) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${withDay ? `${HARI[d.getUTCDay()]}, ` : ''}${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// one featured problem (daily or weekly), statement shown in full
function harianCard({ kind, entry, p, tax, rel }) {
  const s = p.meta.sumber || {};
  const when = kind === 'pekan' ? `Pekan ${tanggalPanjang(entry.tanggal, false)}` : tanggalPanjang(entry.tanggal);
  return `<article class="harian-card harian-${kind}">
      <header class="harian-head">
        <span class="harian-kind">${kind === 'pekan' ? 'Soal pekan ini' : 'Soal hari ini'}</span>
        <span class="harian-date">${e(when)}</span>
      </header>
      <div class="bank-meta">${tingkatBadge(p.klas, tax)}<span class="harian-label">${e(s.label)}</span></div>
      <div class="soal-statement protectable">${p.statementHtml.replace(/\{\{ROOT\}\}/g, rel)}</div>
      <p class="harian-actions"><a class="btn" href="${rel}bank/${e(p.meta.id)}/index.html">Buka soal${p.hintsHtml.length ? ' dan petunjuk' : ''} ›</a></p>
    </article>`;
}

function harianPage({ site, tax, now, byId }) {
  const rel = '../';
  const card = (kind, entry) => (entry && byId.get(entry.id) ? harianCard({ kind, entry, p: byId.get(entry.id), tax, rel }) : '');
  const row = (x) => {
    const p = byId.get(x.id);
    return `<li><span class="harian-arsip-date">${e(tanggalPanjang(x.tanggal))}</span> <a href="${rel}bank/${e(x.id)}/index.html">${e(p.meta.sumber.label)}</a> ${stars(p.klas.bintang)}</li>`;
  };
  const olderDays = now.harian.slice(now.hari ? 1 : 0, 61);
  const olderWeeks = now.mingguan.slice(now.pekan ? 1 : 0, 27);
  const body = `<nav class="crumbs"><a href="${rel}index.html">Beranda</a> › Soal harian</nav>
    <h1>Soal harian</h1>
    <p class="tool-lead">Setiap hari pukul 09.00 WIB sistem memilih satu soal secara acak dari bank soal, dan setiap Senin satu soal yang lebih menantang untuk sepekan. Bebas untuk siapa saja.</p>
    ${now.hari || now.pekan ? `<div class="harian-grid">${card('hari', now.hari)}${card('pekan', now.pekan)}</div>` : '<p>Soal pertama akan muncul besok pukul 09.00 WIB.</p>'}
    ${olderDays.length ? `<section class="harian-arsip"><h2>Soal hari-hari sebelumnya</h2><ol>${olderDays.map(row).join('')}</ol></section>` : ''}
    ${olderWeeks.length ? `<section class="harian-arsip"><h2>Soal pekan-pekan sebelumnya</h2><ol>${olderWeeks.map(row).join('')}</ol></section>` : ''}
    <p class="harian-more"><a href="${rel}bank/index.html">Jelajahi seluruh bank soal ›</a></p>`;
  return layout({ site, rel, title: 'Soal harian', nav: 'latihan', bodyClass: 'tool-page harian-page', body });
}

module.exports = { paketKey, bankIndexPage, bankProblemPage, harianPage, tanggalPanjang, JENIS_NAMA };

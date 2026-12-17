// Pages of the problem database (bank soal): the list with filters and one page per problem.
'use strict';

const { escapeHtml: e } = require('./tex');
const { layout, stars } = require('./templates');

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

function bankIndexPage({ site, tax, items }) {
  const rel = '../';
  const topicNames = {};
  const bidangNames = {};
  for (const b of tax.bidang || []) { bidangNames[b.id] = b.nama; for (const t of b.topik || []) topicNames[t.id] = t.nama; }
  const topikSelect = `<select data-f="t" aria-label="Topik"><option value="">Topik: semua</option>${(tax.bidang || []).map((b) => {
    const opts = (b.topik || []).map((t) => [t, items.filter((it) => it.t.includes(t.id)).length]).filter(([, n]) => n);
    return opts.length ? `<optgroup label="${e(b.nama)}">${opts.map(([t, n]) => `<option value="${e(t.id)}">${e(t.nama)} (${n})</option>`).join('')}</optgroup>` : '';
  }).join('')}</select>`;
  const tingkatOpts = (sel) => Array.from({ length: 10 }, (_, k) => `<option value="${k + 1}"${k + 1 === sel ? ' selected' : ''}>${k + 1}</option>`).join('');
  const body = `<nav class="crumbs"><a href="${rel}index.html">Beranda</a> › Bank soal</nav>
    <h1>Bank soal</h1>
    <p class="tool-lead">Soal olimpiade dari berbagai kompetisi dan negara, dikelompokkan menurut topik dan tingkat kesulitan. Setiap soal mencantumkan sumber dan pemiliknya. Klasifikasi dibuat otomatis lalu diperiksa editor.</p>
    <div class="bank-filters" data-bank-filters>
      <input type="search" class="filter-search" data-f="q" placeholder="Cari kata dalam soal, kompetisi, atau tahun (misalnya: lingkaran, IMO 2019)" aria-label="Cari soal">
      <div class="search-filters">
        ${facet(items, 'b', 'Bidang', bidangNames, (a, b) => Object.keys(bidangNames).indexOf(a) - Object.keys(bidangNames).indexOf(b))}
        ${topikSelect}
        <label class="bank-range">Tingkat <select data-f="g1" aria-label="Tingkat terendah">${tingkatOpts(1)}</select> – <select data-f="g2" aria-label="Tingkat tertinggi">${tingkatOpts(10)}</select></label>
        ${facet(items, 'k', 'Kompetisi')}
        ${facet(items, 'n', 'Negara')}
        ${facet(items, 'y', 'Tahun', {}, (a, b) => b.localeCompare(a))}
        ${facet(items, 'j', 'Jenis', JENIS_NAMA)}
        ${facet(items, 'bh', 'Bahasa', BAHASA_NAMA)}
        <select data-f="o" aria-label="Urutan"><option value="">Urutkan: terbaru</option><option value="mudah">Termudah dulu</option><option value="sulit">Tersulit dulu</option><option value="kompetisi">Kompetisi, nomor</option></select>
        <button type="button" class="linklike" data-bank-reset>Hapus filter</button>
        <span class="search-count" data-bank-count aria-live="polite"></span>
      </div>
    </div>
    <ol class="bank-list" data-bank-list></ol>
    <div class="bank-more"><button type="button" class="btn btn-ghost" data-bank-more hidden>Tampilkan lebih banyak</button></div>
    <noscript><p>Daftar soal memerlukan JavaScript.</p></noscript>
    <script type="application/json" data-bank-names>${JSON.stringify({ t: topicNames, b: bidangNames, j: JENIS_NAMA })}</script>
    <script src="${rel}assets/js/bank-list.js"></script>`;
  return layout({ site, rel, title: 'Bank soal', bodyClass: 'tool-page bank-page', body });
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
    k.kompetisi && `<a class="bank-chip plain" href="../index.html?k=${encodeURIComponent(k.kompetisi)}">${e(k.kompetisi)}</a>`,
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
  const hints = p.hintsHtml.map((h, i) => `<div class="hint-item" data-hint="${i}" hidden><div class="petunjuk"><span class="petunjuk-label">Petunjuk ${i + 1}.</span> ${h}</div></div>`).join('');
  const answerUi = p.answerHash
    ? `<div class="check" data-answer-hash="${p.answerHash}" data-problem-id="${e(p.pageId)}" data-mode="input">
        <form class="check-form" data-check-form><label>Jawabanmu <input type="text" name="answer" autocomplete="off" spellcheck="false"></label><button class="btn" type="submit">Periksa</button></form>
        <p class="check-help">Tulis jawaban eksak, misalnya <code>12</code>, <code>-3/4</code>, <code>2√3</code> atau <code>2sqrt(3)</code>.</p>
        <p class="check-result" data-check-result aria-live="polite"></p>
      </div>`
    : '';
  const body = `<nav class="crumbs"><a href="${rel}index.html">Beranda</a> › <a href="../index.html">Bank soal</a> › ${e(s.label)}</nav>
    <article class="problem bank-problem" data-problem="${e(p.pageId)}">
      <div class="problem-head">
        <h1><span class="num">${e(s.label)}</span></h1>
        <div class="bank-meta">${tingkatBadge(k, tax)}${facts}</div>
        ${topicChips ? `<div class="bank-topics">${topicChips}</div>` : ''}
      </div>
      <div class="soal-statement protectable">${p.statementHtml}</div>
      <p class="bank-credit">Sumber: ${s.url ? `<a href="${e(s.url)}" rel="noopener" target="_blank">${e(s.label)}</a>` : e(s.label)}. ${e(s.atribusi)}.</p>
      ${answerUi}
      ${p.hintsHtml.length ? `<section class="hints">
        <div class="hints-head"><h2>Petunjuk</h2><button type="button" class="btn btn-hint" data-next-hint>Buka petunjuk 1 dari ${p.hintsHtml.length}</button></div>
        <div class="protectable">${hints}</div>
      </section>` : ''}
      <section class="solution-area" id="solusi">
        <h2 class="solusi-title">Solusi</h2>
        <div class="solution-locked" data-solution-locked>
          <p><strong>Solusi hanya untuk guru (Kelas 1).</strong> <span data-lock-out>Masuk dengan akun guru untuk melihat jawaban dan penyelesaian.</span><span data-lock-in hidden>Akun Anda belum Kelas 1, jadi penyelesaian belum terbuka.</span></p>
          <a class="btn" href="${rel}login.html" data-login-return data-lock-out>Masuk Guru</a>
        </div>
        <div class="solution-content protectable" data-solution hidden></div>
        <script type="application/json" data-solution-payload>${JSON.stringify({ id: p.pageId, ...p.solutionEnc })}</script>
      </section>
      ${babLinks.length ? `<p class="bank-babs">Materi terkait di buku: ${babLinks.join(' · ')}</p>` : ''}
      ${s.diskusi ? `<p class="bank-diskusi"><a class="btn btn-ghost" href="${e(s.diskusi)}" rel="noopener" target="_blank">${/artofproblemsolving\.com/.test(s.diskusi) ? 'Diskusi soal ini di AoPS' : 'Diskusi soal ini'} ›</a></p>` : ''}
      ${attributionBox(s)}
      <div class="problem-actions"><button type="button" class="btn btn-ghost" data-mark-done>Tandai sudah dikerjakan</button></div>
    </article>`;
  return layout({ site, rel, title: s.label, bodyClass: 'problem-page', body });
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
      <p class="harian-actions"><a class="btn" href="${rel}bank/${e(p.meta.id)}/index.html">Kerjakan${p.answerHash ? ' dan periksa jawaban' : ''}${p.hintsHtml.length ? ', lihat petunjuk' : ''} ›</a></p>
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
  return layout({ site, rel, title: 'Soal harian', bodyClass: 'tool-page harian-page', body });
}

// short block for the front page
function harianTeaser({ now, byId, tax }) {
  const it = (kind, entry) => {
    const p = entry && byId.get(entry.id);
    if (!p) return '';
    return `<a class="harian-teaser-item" href="bank/${e(p.meta.id)}/index.html"><span class="harian-kind">${kind}</span><strong>${e(p.meta.sumber.label)}</strong>${stars(p.klas.bintang)}</a>`;
  };
  const items = it('Soal hari ini', now.hari) + it('Soal pekan ini', now.pekan);
  if (!items) return '';
  return `<section class="container fp-section fp-harian">
    <div class="fp-section-head"><h2>Soal harian</h2><p>Soal baru setiap hari pukul 09.00 WIB dan soal pilihan setiap pekan, terbuka untuk semua.</p></div>
    <div class="harian-teaser">${items}<a class="fp-link" href="soal-harian/index.html">Lihat soal dan arsipnya ›</a></div>
  </section>`;
}

module.exports = { bankIndexPage, bankProblemPage, harianPage, harianTeaser, tanggalPanjang, JENIS_NAMA };

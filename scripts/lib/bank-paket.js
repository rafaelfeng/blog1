// Problem sets ("paket") of the problem database and practice sets made on request:
//   bank/paket/index.html          old address of the list of papers: goes to koleksi/
//   bank/paket/<key>/index.html    one paper: all problems in order, hints, links to each problem
//   bank/paket/<key>/cetak.html    the same paket as printable A4 pages (cetak-templates.js)
//   bank/latihan/index.html        make a practice set by topic, difficulty, competition…
//   bank/latihan/cetak.html        print such a set (filled in the browser)
// Answers, progress and printing run in assets/js/paket.js, app.js and print-image.js.
'use strict';

const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout, stars } = require('./templates');
const Logos = require('./logos');
const Bank = require('./bank');
const Belajar = require('./belajar-templates');
const Cetak = require('./cetak-templates');
const SK = require('./soal-kunci');

const JENIS_NAMA = { isian: 'Isian', uraian: 'Uraian', 'pilihan-ganda': 'Pilihan ganda' };

// "Soal OSN tingkat Provinsi SMA 2004", "AMC 8 2024", "OMITS ITS 2010 Semifinal"
function paketTitle(set, comp) {
  const jj = set.jenjangNama || '';
  if (comp && comp.judul && !jj) return String(comp.judul).replace('{tahun}', set.y || '').replace('{babak}', set.r || '').replace(/\s+/g, ' ').trim();
  const nama = comp && comp.nama && comp.nama !== set.k ? comp.nama : set.k;
  const r = set.r && !new RegExp(`\\b${set.r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(nama) ? ` ${set.r}` : '';
  return `${nama || 'Soal'} ${set.y || ''} ${jj}${r}`.replace(/\s+/g, ' ').trim();
}
function siteBaseUrl(site) {
  if (site.url) return String(site.url).replace(/\/+$/, '') + '/';
  const repo = site.github && site.github.repo ? String(site.github.repo).trim() : '';
  const m = /^([^/\s]+)\/([^/\s]+)$/.exec(repo);
  return m ? `https://${m[1].toLowerCase()}.github.io/${m[2]}/` : '';
}
function levelRange(list) {
  const ts = list.map((p) => p.klas.tingkat).filter(Boolean);
  if (!ts.length) return '';
  const lo = Math.min(...ts), hi = Math.max(...ts);
  return lo === hi ? `tingkat ${lo}` : `tingkat ${lo}–${hi}`;
}
// the sources of a list of problems, each once: who owns them and under what terms
function sourcesOf(list) {
  const seen = new Map();
  for (const p of list) {
    const s = p.meta.sumber || {};
    const key = `${s.atribusi}|${s.url || ''}`;
    if (!seen.has(key)) seen.set(key, { atribusi: s.atribusi || s.label, url: s.url || '', penulis: s.penulis || '', n: 0 });
    seen.get(key).n++;
  }
  return [...seen.values()];
}
// one quiet line under a paper: who made the problems
function creditLine(sources) {
  const nama = (s) => (s.url ? `<a href="${e(s.url)}" rel="noopener" target="_blank">${e(s.atribusi)}</a>` : e(s.atribusi)) + (s.penulis ? `, ${e(s.penulis)}` : '');
  return `<p class="ps-copy">Sumber: ${sources.map(nama).join('; ')}</p>`;
}

const ICON_PRINT = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 8V3h10v5M5 14H3.5A1.5 1.5 0 0 1 2 12.5v-3A1.5 1.5 0 0 1 3.5 8h13A1.5 1.5 0 0 1 18 9.5v3a1.5 1.5 0 0 1-1.5 1.5H15M5 11.5h10V17H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';

function tabs(rel, here) {
  const t = (href, label, id) => `<a href="${rel}${href}"${here === id ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<nav class="ps-tabs" aria-label="Bank soal">${t('koleksi/index.html', 'Koleksi kontes', 'koleksi')}${t('bank/index.html', 'Cari soal', 'semua')}${t('bank/latihan/index.html', 'Buat latihan', 'latihan')}</nav>`;
}

// the list of papers moved to koleksi/ (scripts/lib/koleksi-templates.js); old links go there
function paketIndexPage({ site }) {
  const to = '../../koleksi/index.html';
  return layout({
    site, rel: '../../', title: 'Koleksi kontes', bodyClass: 'tool-page clean',
    body: `<meta http-equiv="refresh" content="0; url=${to}"><p>Daftar paket sekarang ada di <a href="${to}">Koleksi kontes</a>.</p>`,
  });
}

// one row of a paper: number, statement, and what is known about the problem. Nothing to submit:
// answers are for contests and practice sets.
function problemItem(p, n, { rel, toPage, topicName }) {
  const k = p.klas;
  const s = p.meta.sumber || {};
  const href = `${toPage}${e(p.meta.id)}/index.html`;
  const html = (x) => x.replace(/\{\{ROOT\}\}/g, rel);
  const hints = p.hintsHtml.length ? `<details class="ps-hints"><summary>Petunjuk (${p.hintsHtml.length})</summary>${p.hintsHtml.map((h, i) => `<div class="petunjuk"><span class="petunjuk-label">${p.hintsHtml.length > 1 ? `Petunjuk ${i + 1}.` : 'Petunjuk.'}</span> ${p.soalEnc ? `<span data-soal="${e(p.meta.id)}" data-soal-ptk="${i}"></span>` : html(h)}</div>`).join('')}</details>` : '';
  const nomor = /\d+/.test(String(s.nomor || '')) ? s.nomor : n;
  return `<li class="ps-row" id="soal-${n}" data-pid="${e(p.pageId)}">
    <a class="ps-row-n" href="${href}">${e(nomor)}</a>
    <div class="ps-row-body">
      <div class="soal-statement protectable" data-lang-pane="id"${p.englishHtml ? '' : ' data-only'}${SK.isi(p, 'h', html)}</div>
      ${p.englishHtml ? `<div class="soal-statement protectable" data-lang-pane="en" lang="en" hidden${SK.isi(p, 'en', html)}</div>` : ''}
      ${hints}${SK.muatan(p)}
    </div>
    <div class="ps-row-side">
      <a class="ps-row-open" href="${href}">Lihat soal</a>
      <span title="Tingkat ${k.tingkat} dari 10">${stars(k.bintang)}</span>
      <button type="button" class="ps-row-done" data-ps-done-toggle hidden>Tandai selesai</button>
      ${k.topik.slice(0, 2).map((t) => `<a class="ps-row-topic" href="${toPage}index.html?t=${encodeURIComponent(t)}">${e(topicName(t))}</a>`).join('')}
    </div>
  </li>`;
}

// ------------------------------------------------------------------ one paper
// near = { lalu, nanti }: the papers of the same round one step older and newer
function paketPage({ site, set, comp, tax, near = {} }) {
  const rel = '../../../';
  const title = paketTitle(set, comp);
  const names = Object.fromEntries((tax.bidang || []).flatMap((b) => (b.topik || []).map((t) => [t.id, t.nama])));
  const kontes = Bank.slug(set.k) || 'lain';
  const multi = comp && [].concat(comp.jenjang || []).length > 1;
  const langs = set.list.some((p) => p.englishHtml);
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="${rel}koleksi/index.html">Koleksi kontes</a><span>/</span><a href="${rel}koleksi/${kontes}/index.html">${e(set.k || 'Lain')}</a><span>/</span><span class="here">${e([set.y, set.r].filter(Boolean).join(' ') || 'Soal')}</span></nav>
    <div class="ps-head">
      <div class="ps-head-title">${Logos.html(set.k, rel, 'komp-logo-md')}<h1 class="bk-title">${e(title)}</h1></div>
      <p class="kk-facts">${[multi && set.jenjang, `${set.list.length} soal`, levelRange(set.list), comp && comp.negara].filter(Boolean).map(e).join(', ')}</p>
      <div class="ps-actions">
        <a class="btn" href="${rel}simulasi/index.html#p=${e(set.key)}">Kerjakan sebagai simulasi</a>
        <a class="btn btn-ghost" href="cetak.html">${ICON_PRINT} PDF</a>
        ${langs ? `<div class="lang-switch" role="group" aria-label="Bahasa soal"><button type="button" data-lang="id" aria-pressed="true">ID</button><button type="button" data-lang="en" aria-pressed="false">EN</button><button type="button" data-lang="both" aria-pressed="false">Dua-duanya</button></div>` : ''}
      </div>
    </div>
    <nav class="ps-nav" aria-label="Lompat ke soal" data-ps-paper="${e(set.key)}" data-ps-title="${e(title)}">
      <ol>${set.list.map((p, i) => `<li><a href="#soal-${i + 1}" data-ps-dot="${e(p.pageId)}">${e(/\d+/.test(String((p.meta.sumber || {}).nomor || '')) ? p.meta.sumber.nomor : i + 1)}</a></li>`).join('')}</ol>
      <p data-ps-progress aria-live="polite">${set.list.length} soal</p>
    </nav>
    <ol class="ps-rows">${set.list.map((p, i) => problemItem(p, i + 1, { rel, toPage: '../../', topicName: (t) => names[t] || t })).join('\n')}</ol>
    ${near.lalu || near.nanti ? `<nav class="ps-near" aria-label="Naskah lain">${[['lalu', 'Sebelumnya'], ['nanti', 'Berikutnya']].filter(([k]) => near[k]).map(([k, t]) => `<a class="ps-near-${k}" href="../${e(near[k].key)}/index.html"><span>${t}</span><strong>${e([near[k].k, near[k].y, near[k].jenjangNama, near[k].r].filter(Boolean).join(' '))}</strong></a>`).join('')}</nav>` : ''}
    ${creditLine(sourcesOf(set.list))}
    <script src="${rel}assets/js/paket.js"></script>`;
  return layout({ site, rel, title, nav: 'koleksi', bersama: true, bodyClass: 'tool-page bank-page paket-do clean', body: (site.rencana ? Belajar.gaya(rel) : '') + body, skrip: site.rencana ? ['soal-saya.js'] : [] });
}

// ------------------------------------------------------------------ printable pages
// The sheet itself is in cetak-templates.js. A QR code on every page leads back to the paper.
const TIP = 'Pindai kode QR di tiap halaman untuk membuka soalnya di situs.';

function paketPrintPage({ site, set, comp }) {
  const rel = '../../../';
  const judul = paketTitle(set, comp);
  const base = siteBaseUrl(site);
  const nomor = (p, i) => (/\d+/.test(String((p.meta.sumber || {}).nomor || '')) ? p.meta.sumber.nomor : i + 1);
  const items = set.list.map((p, i) => ({
    no: nomor(p, i), uraian: p.klas.jenis === 'uraian', html: p.soalEnc ? `<div${SK.isi(p, 'h')}</div>${SK.muatan(p)}` : p.statementHtml.replace(/\{\{ROOT\}\}/g, rel),
    hints: p.hintsHtml.map((h, k) => (p.soalEnc ? `<div data-soal="${e(p.meta.id)}" data-soal-ptk="${k}"></div>` : h.replace(/\{\{ROOT\}\}/g, rel))), id: p.soalEnc ? p.meta.id : p.pageId, enc: p.solutionEnc,
  }));
  const jumlah = `${items.length} soal`;
  const sumber = [...new Set(sourcesOf(set.list).map((s) => s.atribusi).filter(Boolean))].join('; ');
  const logo = set.k ? Logos.html(set.k, rel, 'komp-logo-lg').replace(' loading="lazy"', '') : '';
  return layout({
    site, rel, print: true, title: `Cetak: ${judul}`, bodyClass: 'print-view bank-print',
    body: Cetak.bilah({ rel, kembali: 'index.html', judul, nama: 'Nama penerima', tip: TIP, opsi: { petunjuk: items.some((p) => p.hints.length), solusi: items.some((p) => p.enc && p.enc.ct) } })
      + Cetak.sampul({ rel, site, jenis: 'Naskah soal', judul, sub: jumlah, logo })
      + Cetak.lembar({
        rel, site, jenis: 'Naskah soal', judul, fakta: `${jumlah}. Sumber: ${sumber}`, logo, items, kunci: site.server ? 'soal' : '',
        qrHref: 'index.html', qrUrl: base ? `${base}bank/paket/${encodeURIComponent(set.key)}/index.html` : '',
      }),
  });
}

// ------------------------------------------------------------------ practice sets on request
function latihanPage({ site, tax, reg, items }) {
  const rel = '../../';
  const opt = (v, t, sel) => `<option value="${e(v)}"${sel ? ' selected' : ''}>${e(t)}</option>`;
  const komps = [...new Set(items.map((i) => i.k).filter(Boolean))].sort();
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="../index.html">Bank soal</a><span>/</span><span class="here">Buat latihan</span></nav>
    ${tabs(rel, 'latihan')}
    <h1 class="bk-title">Buat paket latihan</h1>
    <p class="bk-lead">Tentukan jenjang, topik, dan seberapa sulit. Kami ambilkan soalnya dari ${items.length.toLocaleString('id-ID')} soal di bank, lalu kamu bisa langsung mengerjakannya atau mencetaknya sebagai PDF.</p>
    <form class="lt-form" data-lt-form>
      <label><span class="mono-label">Jenjang</span><select name="jj">${opt('', 'Semua jenjang')}${Bank.JENJANG.map((j) => opt(j, j)).join('')}</select></label>
      <label><span class="mono-label">Bidang</span><select name="b">${opt('', 'Semua bidang')}${(tax.bidang || []).map((b) => opt(b.id, b.nama)).join('')}</select></label>
      <label><span class="mono-label">Topik</span><select name="t">${opt('', 'Semua topik')}${(tax.bidang || []).map((b) => `<optgroup label="${e(b.nama)}" data-b="${e(b.id)}">${(b.topik || []).map((t) => opt(t.id, t.nama)).join('')}</optgroup>`).join('')}</select></label>
      <label><span class="mono-label">Tingkat dari</span><select name="g1">${Array.from({ length: 10 }, (_, i) => opt(i + 1, `${i + 1} · ${((tax.tingkat || {})[i + 1] || {}).nama || ''}`, i === 0)).join('')}</select></label>
      <label><span class="mono-label">sampai</span><select name="g2">${Array.from({ length: 10 }, (_, i) => opt(i + 1, `${i + 1} · ${((tax.tingkat || {})[i + 1] || {}).nama || ''}`, i === 9)).join('')}</select></label>
      <label><span class="mono-label">Kompetisi</span><select name="k">${opt('', 'Semua kompetisi')}${komps.map((k) => opt(k, k)).join('')}</select></label>
      <label><span class="mono-label">Jenis</span><select name="j">${opt('', 'Semua jenis')}${Object.entries(JENIS_NAMA).map(([k, v]) => opt(k, v)).join('')}</select></label>
      <label><span class="mono-label">Jumlah soal</span><select name="n">${[5, 10, 15, 20, 25, 30].map((n) => opt(n, `${n} soal`, n === 10)).join('')}</select></label>
      <label><span class="mono-label">Urutan</span><select name="o">${opt('mudah', 'Mudah ke sulit', true)}${opt('acak', 'Acak')}</select></label>
      <label class="lt-check"><input type="checkbox" name="x" value="1"> Lewati soal yang sudah kukerjakan</label>
      <div class="lt-go"><button class="btn" type="submit">Buat latihan</button><span class="mono-dim" data-lt-count></span></div>
    </form>
    <section class="lt-result" data-lt-result hidden>
      <div class="ps-head">
        <h2 class="lt-title" data-lt-title></h2>
        <div class="ps-actions">
          <a class="btn" href="cetak.html" data-lt-print>${ICON_PRINT} Cetak / PDF</a>
          <button class="btn btn-ghost" type="button" data-lt-again>Acak lagi</button>
          <a class="btn btn-ghost" href="#" data-lt-share>Salin tautan paket ini</a>
          <span class="ps-progress mono-dim" data-ps-progress></span>
        </div>
      </div>
      <ol class="ps-items" data-lt-items></ol>
      <p class="ps-copy" data-lt-sources></p>
    </section>
    <script type="application/json" data-lt-names>${JSON.stringify({ j: JENIS_NAMA, org: site.organization || site.title })}</script>
    <script src="${rel}assets/js/daftar.js"></script><script src="${rel}assets/js/paket.js"></script>`;
  return layout({ site, rel, title: 'Buat latihan', nav: 'latihan', bodyClass: 'tool-page bank-page paket-do clean', body: (site.rencana ? Belajar.gaya(rel) : '') + body, skrip: site.rencana ? ['soal-saya.js'] : [] });
}
// filled in the browser from the ids in the address (paket.js)
function latihanPrintPage({ site }) {
  const rel = '../../';
  return layout({
    site, rel, print: true, title: 'Cetak latihan', bodyClass: 'print-view lt-print',
    body: Cetak.bilah({ rel, kembali: 'index.html', judul: 'Paket latihan', nama: 'Nama penerima', tip: Cetak.TIP_TANDA, opsi: { petunjuk: false, solusi: false } })
      + Cetak.sampul({ rel, site, jenis: 'Lembar latihan', judul: 'Paket latihan', sub: '' })
      + Cetak.lembar({ rel, site, jenis: 'Lembar latihan', judul: 'Paket latihan', items: [] })
      + `<script src="${rel}assets/js/daftar.js"></script><script src="${rel}assets/js/paket.js"></script>`,
  });
}

module.exports = { paketIndexPage, paketPage, paketPrintPage, latihanPage, latihanPrintPage, paketTitle, sourcesOf, tabs, siteBaseUrl };

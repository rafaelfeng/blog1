// Problem sets ("paket") of the problem database and practice sets made on request:
//   bank/paket/index.html          every paket, grouped by competition (like a list of past papers)
//   bank/paket/<key>/index.html    one paket to work through: all problems, answer check, hints
//   bank/paket/<key>/cetak.html    the same paket as printable A4 pages with its copyright lines
//   bank/latihan/index.html        make a practice set by topic, difficulty, competition…
//   bank/latihan/cetak.html        print such a set (filled in the browser)
// Answers, progress and printing run in assets/js/paket.js, app.js and print-image.js.
'use strict';

const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout, stars } = require('./templates');
const Logos = require('./logos');

const JENIS_NAMA = { isian: 'Isian', uraian: 'Uraian', 'pilihan-ganda': 'Pilihan ganda' };

// "Soal OSN tingkat Provinsi SMA 2004", "AMC 8 2024", "OMITS ITS 2010 Semifinal"
function paketTitle(set, comp) {
  if (comp && comp.judul) return String(comp.judul).replace('{tahun}', set.y || '').replace('{babak}', set.r || '').replace(/\s+/g, ' ').trim();
  const nama = comp && comp.nama && comp.nama !== set.k ? comp.nama : set.k;
  const r = set.r && !new RegExp(`\\b${set.r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(nama) ? ` ${set.r}` : '';
  return `${nama || 'Soal'} ${set.y || ''}${r}`.replace(/\s+/g, ' ').trim();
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
    const key = `${s.atribusi}|${s.lisensi}|${s.url || ''}`;
    if (!seen.has(key)) seen.set(key, { atribusi: s.atribusi || s.label, lisensi: s.lisensi || '', url: s.url || '', penulis: s.penulis || '', n: 0 });
    seen.get(key).n++;
  }
  return [...seen.values()];
}
function copyrightBox(sources, site) {
  return `<aside class="ps-copy">
    <h2>Sumber dan hak cipta</h2>
    <ul>${sources.map((s) => `<li><strong>${s.url ? `<a href="${e(s.url)}" rel="noopener" target="_blank">${e(s.atribusi)}</a>` : e(s.atribusi)}</strong>${s.penulis ? ` · ${e(s.penulis)}` : ''}${s.lisensi ? ` · ${e(s.lisensi)}` : ''}</li>`).join('')}</ul>
    <p>Soal tetap milik penyelenggara atau penulisnya. Disusun ulang dan dikelompokkan oleh ${e(site.organization || site.title)} untuk latihan.</p>
  </aside>`;
}

const ICON_PRINT = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 8V3h10v5M5 14H3.5A1.5 1.5 0 0 1 2 12.5v-3A1.5 1.5 0 0 1 3.5 8h13A1.5 1.5 0 0 1 18 9.5v3a1.5 1.5 0 0 1-1.5 1.5H15M5 11.5h10V17H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';

function tabs(rel, here) {
  const t = (href, label, id) => `<a href="${rel}bank/${href}"${here === id ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<nav class="ps-tabs" aria-label="Bank soal">${t('index.html', 'Semua soal', 'semua')}${t('paket/index.html', 'Paket soal', 'paket')}${t('latihan/index.html', 'Buat latihan', 'latihan')}</nav>`;
}

// ------------------------------------------------------------------ list of all paket
function paketIndexPage({ site, sets, reg }) {
  const rel = '../../';
  const compOf = (k) => reg.find((c) => c.kode === k) || null;
  // competitions in the order of kompetisi.yml, unknown ones after
  const order = (k) => { const i = reg.findIndex((c) => c.kode === k); return i < 0 ? 999 : i; };
  const byComp = new Map();
  for (const set of sets) {
    if (!byComp.has(set.k)) byComp.set(set.k, []);
    byComp.get(set.k).push(set);
  }
  const groups = [...byComp.entries()].sort((a, b) => order(a[0]) - order(b[0]) || a[0].localeCompare(b[0]));
  const total = sets.length;
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="../index.html">Bank soal</a><span>/</span><span class="here">Paket soal</span></nav>
    ${tabs(rel, 'paket')}
    <h1 class="bk-title reveal">Paket soal per tahun</h1>
    <p class="bk-lead reveal">${total} paket dari ${groups.length} kompetisi. Buka satu paket untuk mengerjakan semua soalnya berurutan, memeriksa jawaban, dan mencetaknya sebagai PDF.</p>
    <div class="ps-toolbar"><label class="bk-sort"><span class="mono-label">Diurutkan</span>
      <select data-ps-sort aria-label="Urutan"><option value="">Urutan bawaan</option><option value="baru">Tahun terbaru</option><option value="lama">Tahun terlama</option></select></label>
      <div class="ps-jump">${groups.map(([k]) => `<a href="#k-${e(slug(k))}">${e(k)}</a>`).join('')}</div>
    </div>
    ${groups.map(([k, list]) => {
      const comp = compOf(k);
      list.sort((a, b) => Number(a.y || 0) - Number(b.y || 0) || String(a.r).localeCompare(String(b.r)));
      return `<section class="ps-group" id="k-${e(slug(k))}">
        <p class="ps-group-desc">${e(comp ? comp.nama : k)}${comp && comp.negara ? ` · ${e(comp.negara)}` : ''}</p>
        <p class="ps-group-meta">${Logos.html(k, rel, 'komp-logo-md')}<span class="ps-tag">${e(k)}</span><span class="mono-dim">${list.length} paket</span></p>
        <ol class="ps-list" data-ps-list>
        ${list.map((set, i) => `<li class="ps-card reveal" data-year="${e(set.y)}" data-order="${i}" data-ids="${e(set.list.map((p) => p.meta.id).join(','))}">
          <span class="ps-num">${String(i + 1).padStart(2, '0')}</span>
          <div class="ps-body">
            <p class="ps-title"><a href="${e(set.key)}/index.html">${e(paketTitle(set, comp))}</a> <span class="pill">Latihan soal</span> <span class="ps-open">Terbuka</span></p>
            <p class="ps-desc">${e(comp ? comp.nama : k)}${set.r ? ` · ${e(set.r)}` : ''}</p>
            <p class="ps-facts mono-dim">${set.list.length} soal · ${e(levelRange(set.list))} · ${stars(Math.max(...set.list.map((p) => p.klas.bintang || 1)))}</p>
          </div>
          <div class="ps-side">
            <span class="ps-bar" aria-hidden="true"><span data-ps-bar></span></span>
            <span class="ps-done mono-dim" data-ps-done></span>
            <a class="btn ps-go" href="${e(set.key)}/index.html">Buka →</a>
          </div>
        </li>`).join('\n')}
        </ol>
      </section>`;
    }).join('\n')}
    <script src="${rel}assets/js/paket.js"></script>`;
  return layout({ site, rel, title: 'Paket soal', bodyClass: 'tool-page bank-page paket-page clean', body });
}
function slug(x) { return String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

// one problem to work on: statement, answer box, hints, link to its own page
function problemItem(p, n, { rel, toPage }) {
  const k = p.klas;
  const s = p.meta.sumber || {};
  const hints = p.hintsHtml.length ? `<details class="ps-hints"><summary>Petunjuk (${p.hintsHtml.length})</summary>${p.hintsHtml.map((h, i) => `<div class="petunjuk"><span class="petunjuk-label">${p.hintsHtml.length > 1 ? `Petunjuk ${i + 1}.` : 'Petunjuk.'}</span> ${h}</div>`).join('')}</details>` : '';
  const answer = p.answerHash ? `<form class="ps-answer" data-ps-check data-hash="${p.answerHash}" data-pid="${e(p.pageId)}">
      <label><span class="mono-label">Jawaban</span> <input name="a" autocomplete="off" spellcheck="false" placeholder="${k.jenis === 'pilihan-ganda' ? 'A, B, C, D, atau E' : 'misalnya 12, -3/4, 2√3'}"></label>
      <button class="btn btn-ghost" type="submit">Periksa</button><span class="ps-result" aria-live="polite"></span>
    </form>` : `<p class="ps-noanswer"><button type="button" class="btn btn-ghost" data-ps-done-toggle>Tandai selesai</button> <span class="mono-dim">${k.jenis === 'uraian' ? 'Soal uraian: tulis buktinya, lalu bandingkan dengan solusi.' : 'Kunci jawaban belum tersedia untuk diperiksa otomatis.'}</span></p>`;
  return `<li class="ps-item" id="soal-${n}" data-id="${e(p.meta.id)}" data-pid="${e(p.pageId)}">
    <div class="ps-item-head">
      <span class="ps-n">${n}</span>
      <span class="stars" title="Tingkat ${k.tingkat}/10">${stars(k.bintang)}</span>
      <span class="mono-dim">${e(JENIS_NAMA[k.jenis] || k.jenis || '')} · tingkat ${k.tingkat}</span>
      <span class="ps-solved mono-dim">✓ selesai</span>
      <a class="ps-link mono-dim" href="${toPage}${e(p.meta.id)}/index.html#solusi">Solusi dan diskusi ›</a>
    </div>
    <div class="soal-statement protectable">${p.statementHtml.replace(/\{\{ROOT\}\}/g, rel)}</div>
    <p class="ps-src mono-dim">${e(s.label)} · ${e(s.atribusi || '')}</p>
    ${answer}
    ${hints}
  </li>`;
}

// ------------------------------------------------------------------ one paket to work through
function paketPage({ site, set, comp }) {
  const rel = '../../../';
  const title = paketTitle(set, comp);
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="../../index.html">Bank soal</a><span>/</span><a href="../index.html">Paket soal</a><span>/</span><span class="here">${e(title)}</span></nav>
    <div class="ps-head">
      <p class="ps-group-meta">${Logos.html(set.k, rel, 'komp-logo-md')}<span class="ps-tag">${e(set.k)}</span><span class="pill">Latihan soal</span></p>
      <h1 class="bk-title">${e(title)}</h1>
      <p class="bk-lead">${set.list.length} soal · ${e(levelRange(set.list))}${comp && comp.negara ? ` · ${e(comp.negara)}` : ''}. Kerjakan berurutan; jawaban isian dan pilihan ganda bisa diperiksa langsung. Kemajuanmu tersimpan di peramban ini.</p>
      <div class="ps-actions">
        <a class="btn" href="cetak.html">${ICON_PRINT} Cetak / PDF</a>
        <a class="btn btn-ghost" href="../../index.html?p=${encodeURIComponent(set.key)}&o=nomor">Lihat di daftar soal</a>
        <span class="ps-progress mono-dim" data-ps-progress></span>
      </div>
      <ol class="ps-index" aria-label="Lompat ke soal">${set.list.map((p, i) => `<li><a href="#soal-${i + 1}" data-ps-dot="${e(p.pageId)}">${i + 1}</a></li>`).join('')}</ol>
    </div>
    <ol class="ps-items">${set.list.map((p, i) => problemItem(p, i + 1, { rel, toPage: '../../' })).join('\n')}</ol>
    ${copyrightBox(sourcesOf(set.list), site)}
    <script src="${rel}assets/js/paket.js"></script>`;
  return layout({ site, rel, title, bodyClass: 'tool-page bank-page paket-do clean', body });
}

// ------------------------------------------------------------------ printable pages
// Same A4 layout and watermark as the book's print pages (print-image.js); the last
// section names every source and its licence, and each problem carries its source.
function printSheet({ site, heading, kicker, items, sources, rel, komp = null, qrHref = '', qrUrl = '' }) {
  const soal = items.map((p, i) => `<li class="pp-soal">
      <div class="soal-num"><span class="num">${i + 1}</span>${stars(p.klas.bintang)}${p.klas.jenis === 'uraian' ? '<span class="pen">✒</span>' : ''}</div>
      <div class="soal-body">${p.statementHtml.replace(/\{\{ROOT\}\}/g, rel)}<p class="pp-src">${e((p.meta.sumber || {}).label || '')}</p></div>
    </li>`).join('\n');
  const petunjuk = items.filter((p) => p.hintsHtml.length).map((p) => `<div class="pp-pet">
      <span class="pp-pet-num">${items.indexOf(p) + 1}</span>
      <div>${p.hintsHtml.map((h, k) => `<p>${p.hintsHtml.length > 1 ? `<strong>(${k + 1})</strong> ` : ''}${h}</p>`).join('')}</div>
    </div>`).join('\n');
  const solusi = items.map((p, i) => `<div class="pp-sol">
      <div class="pp-sol-head"><strong>Soal ${i + 1}</strong> ${stars(p.klas.bintang)}</div>
      <div data-solution></div>
      <script type="application/json" data-solution-payload>${JSON.stringify({ id: p.pageId, ...p.solutionEnc })}</script>
    </div>`).join('\n');
  return `<template data-print-cover>
      <div class="pp-cover-art" aria-hidden="true"><img src="${rel}assets/img/latar.svg" alt=""></div>
      ${komp ? `<div class="pp-cover-logo">${Logos.html(komp, rel, 'komp-logo-xl')}</div>` : ''}
      <div class="pp-cover-band">
        <p class="pp-cover-kicker">${e(kicker)}</p>
        <h1 class="pp-cover-title" data-ps-cover-heading>${e(heading)}</h1>
        <p class="pp-cover-sub">${e(site.title)}</p>
        <p class="pp-cover-author">${e(site.author || site.organization || '')}</p>
        <p class="pp-cover-meta"><span data-ps-cover-count>${items.length ? `${items.length} soal` : ''}</span><span>${new Date().getFullYear()}</span></p>
        <p class="pp-cover-for" data-cover-name hidden></p>
      </div>
    </template>
    <div class="sheet" data-ps-sheet${qrHref ? ` data-qr-href="${e(qrHref)}"` : ''}${qrUrl ? ` data-qr-url="${e(qrUrl)}"` : ''}>
      <div class="pp-running"><span>${e(site.title)}</span><span class="pp-running-komp">${komp ? Logos.html(komp, rel, 'komp-logo-xs') : ''}${e(kicker)}</span></div>
      <header class="bab-head"><div class="bab-head-text"><span class="bab-label">${e(kicker)}</span><h1 data-ps-heading>${e(heading)}</h1></div></header>
      <h2 class="section-title"><span class="section-num">★</span>Soal</h2>
      <ol class="soal-list pp-list" data-ps-print-list>${soal}</ol>
      <section class="pp-petunjuk" data-print-hints${petunjuk ? '' : ' hidden'}>
        <h2 class="section-title"><span class="section-num">?</span>Petunjuk</h2>
        ${petunjuk}
      </section>
      <section class="pp-solusi" data-print-solution hidden>
        <h2 class="section-title"><span class="section-num">✓</span>Solusi</h2>
        ${solusi}
      </section>
      <section class="pp-hakcipta" data-ps-sources>
        <h2 class="section-title"><span class="section-num">©</span>Sumber dan hak cipta</h2>
        ${sourcesList(sources, site)}
      </section>
      <footer class="pp-footer">${e(site.organization || site.title)} · ${e(sources.map((s) => `© ${s.atribusi}`).join(' · ')).slice(0, 160)}</footer>
    </div>`;
}
function sourcesList(sources, site) {
  return `<ul class="pp-sources">${sources.map((s) => `<li><strong>${e(s.atribusi)}</strong>${s.penulis ? `, ${e(s.penulis)}` : ''}. ${s.lisensi ? `Lisensi/izin: ${e(s.lisensi)}.` : ''}${s.url ? ` ${e(s.url)}` : ''}</li>`).join('')}</ul>
        <p>Hak cipta setiap soal tetap pada penyelenggara atau penulisnya. Disusun ulang oleh ${e(site.organization || site.title)} untuk latihan, tidak untuk dijual.</p>`;
}
// the hint and solution options are left out when the problems have none
function printToolbar(backHref, items = []) {
  const hasHints = items.some((p) => p.hintsHtml && p.hintsHtml.length);
  const hasSol = items.some((p) => p.solutionEnc && Object.keys(p.solutionEnc).length);
  return `<div class="print-toolbar no-print">
      <a href="${backHref}">‹ Kembali</a>
      <label data-opt-hints-wrap${hasHints ? '' : ' hidden'}><input type="checkbox" data-opt-hints checked> Sertakan petunjuk</label>
      <label data-opt-solutions-wrap data-has="${hasSol ? 1 : 0}" hidden><input type="checkbox" data-opt-solutions checked> Sertakan solusi</label>
      <label>Untuk <input type="text" data-print-name maxlength="40" placeholder="opsional, tampil di sampul"></label>
      <button type="button" class="btn" data-print>Cetak / Simpan PDF</button>
      <span class="print-tip">Setiap halaman dicetak sebagai gambar dengan kode QR menuju halaman kompetisi dan sumber soalnya.</span>
      <span class="print-status" data-print-status hidden></span>
    </div>`;
}
function paketPrintPage({ site, set, comp }) {
  const rel = '../../../';
  const heading = paketTitle(set, comp);
  const base = siteBaseUrl(site);
  const qrUrl = base ? `${base}bank/paket/${encodeURIComponent(set.key)}/index.html` : '';
  return layout({
    site, rel, print: true, title: `Cetak: ${heading}`, bodyClass: 'print-view bank-print',
    body: printToolbar('index.html', set.list) + printSheet({
      site, heading, kicker: set.k || 'Paket soal', items: set.list,
      sources: sourcesOf(set.list), rel, komp: set.k || null,
      qrHref: 'index.html', qrUrl,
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
    <h1 class="bk-title reveal">Buat paket latihan</h1>
    <p class="bk-lead reveal">Pilih topik, tingkat, dan kompetisi. Sistem memilih soal dari ${items.length} soal di bank, lalu kamu bisa mengerjakannya di sini atau mencetaknya sebagai PDF lengkap dengan sumber setiap soal.</p>
    <form class="lt-form" data-lt-form>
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
      <aside class="ps-copy" data-lt-sources></aside>
    </section>
    <script type="application/json" data-lt-names>${JSON.stringify({ j: JENIS_NAMA, org: site.organization || site.title })}</script>
    <script src="${rel}assets/js/paket.js"></script>`;
  return layout({ site, rel, title: 'Buat latihan', bodyClass: 'tool-page bank-page paket-do clean', body });
}
// filled in the browser from the ids in the address (paket.js)
function latihanPrintPage({ site }) {
  const rel = '../../';
  return layout({
    site, rel, print: true, title: 'Cetak latihan', bodyClass: 'print-view lt-print',
    body: printToolbar('index.html') + printSheet({ site, heading: 'Paket latihan', kicker: 'Latihan', items: [], sources: [], rel }) + `<script src="${rel}assets/js/paket.js"></script>`,
  });
}

module.exports = { paketIndexPage, paketPage, paketPrintPage, latihanPage, latihanPrintPage, paketTitle, sourcesOf };

// Contest collections: the way into the problem database, by competition.
//   koleksi/index.html          every competition in groups (international, Indonesia, ...)
//   koleksi/<kode>/index.html   one competition: school level (SD/SMP/SMA) -> year -> rounds
// Groups, notes and planned competitions come from content/bank/koleksi.yml; the papers from
// the published problems. A round opens its paket page (scripts/lib/bank-paket.js).
'use strict';
const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout } = require('./templates');
const Logos = require('./logos');
const Bank = require('./bank');
const { tabs } = require('./bank-paket');

const JENJANG_NAMA = { SD: 'SD', SMP: 'SMP', SMA: 'SMA' };
const fmt = (n) => Number(n).toLocaleString('id-ID');
const FOLDER = '<svg class="kl-folder" viewBox="0 0 24 20" width="22" height="18" aria-hidden="true"><path d="M1.5 3.2A1.7 1.7 0 0 1 3.2 1.5h5l2.2 2.6h8.4a1.7 1.7 0 0 1 1.7 1.7v1.4H6.6L3 17.2a1.6 1.6 0 0 1-1.5-1.6z" fill="currentColor"/><path d="M7.4 8.6h15.1l-3 9a1.2 1.2 0 0 1-1.1.9H4.2z" fill="currentColor" opacity=".72"/></svg>';

// Published competitions with their papers.
// -> [{ kode, slug, nama, negara, jenjang: [all levels], sets, soal, tahun: [min, max] }]
function contests(sets, reg) {
  const by = new Map();
  for (const set of sets) {
    const kode = set.k || 'Lain';
    if (!by.has(kode)) by.set(kode, []);
    by.get(kode).push(set);
  }
  return [...by.entries()].map(([kode, list]) => {
    const comp = reg.find((c) => c.kode === kode) || null;
    const years = list.map((s) => Number(s.y)).filter(Boolean);
    const held = [...new Set([].concat((comp && comp.jenjang) || [], list.map((s) => s.jenjang).filter(Boolean)))];
    return {
      kode, slug: Bank.slug(kode) || 'lain', nama: (comp && comp.nama) || kode,
      negara: (comp && comp.negara) || list[0].list[0].klas.negara || '',
      jenjang: Bank.JENJANG.filter((j) => held.includes(j)), punya: Bank.JENJANG.filter((j) => list.some((s) => s.jenjang === j)),
      sets: list, soal: list.reduce((n, s) => n + s.list.length, 0),
      tahun: years.length ? [Math.min(...years), Math.max(...years)] : null,
    };
  });
}

// koleksi.yml + published competitions -> groups with their entries, problems first
function groups(kol, list) {
  const left = new Map(list.map((c) => [c.kode, c]));
  const out = (kol.kelompok || []).map((g) => ({
    ...g,
    isi: (g.kontes || []).map((k) => { const c = left.get(k.kode); left.delete(k.kode); return { ...k, c }; }),
  }));
  // competitions that koleksi.yml does not mention go to the group of their country
  for (const c of left.values()) {
    const g = out.find((x) => (x.negara || []).includes(c.negara)) || out.find((x) => (x.negara || []).includes('*')) || out[0];
    if (g) g.isi.push({ kode: c.kode, ket: c.negara, c });
  }
  out.forEach((g) => { g.isi = [...g.isi.filter((x) => x.c), ...g.isi.filter((x) => !x.c)]; });
  return out;
}

const years = (c) => (c.tahun ? (c.tahun[0] === c.tahun[1] ? String(c.tahun[0]) : `${c.tahun[0]}–${c.tahun[1]}`) : '');

function collectionPage({ site, kol, list, reg, items }) {
  const rel = '../';
  const gs = groups(kol, list);
  const namaOf = (x) => (x.c && x.c.nama) || x.nama || (reg.find((r) => r.kode === x.kode) || {}).nama || x.kode;
  const entry = (x) => {
    const note = [x.ket, x.c && years(x.c)].filter(Boolean).join(' · ');
    const text = `${FOLDER}<span class="kl-name">${e(x.kode)}</span><span class="kl-note">${e(note)}</span>`;
    const find = e([x.kode, namaOf(x), x.ket].join(' ').toLowerCase());
    return x.c
      ? `<li data-kl="${find}" data-jenjang="${x.c.punya.join(' ')}"><a href="${x.c.slug}/index.html" title="${e(namaOf(x))}">${text}<span class="kl-n">${fmt(x.c.soal)}</span></a></li>`
      : `<li class="kl-soon" data-kl="${find}" data-jenjang=""><span title="${e(namaOf(x))}">${text}</span></li>`;
  };
  const jenjangCount = (j) => items.filter((i) => i.jj === j).length;
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><span class="here">Koleksi kontes</span></nav>
    ${tabs(rel, 'koleksi')}
    <h1 class="bk-title">Koleksi kontes</h1>
    <p class="bk-lead">${fmt(items.length)} soal dari ${list.length} kompetisi. Pilih kompetisi, lalu jenjang, tahun, dan babaknya.</p>
    <div class="kl-tools">
      <label class="bk-search"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="search" data-kl-search placeholder="Cari kompetisi" aria-label="Cari kompetisi" autocomplete="off"></label>
      <div class="kl-jenjang" role="group" aria-label="Jenjang">
        <button type="button" data-kl-jenjang="" aria-pressed="true">Semua</button>
        ${Bank.JENJANG.map((j) => `<button type="button" data-kl-jenjang="${j}" aria-pressed="false">${JENJANG_NAMA[j]} <span class="n">${fmt(jenjangCount(j))}</span></button>`).join('')}
      </div>
    </div>
    <div class="kl-groups">
    ${gs.map((g) => `<section class="kl-group" id="${e(g.id)}">
        <header><h2>${e(g.nama)}</h2><p>${e(g.ket)}</p></header>
        <ul class="kl-list">${g.isi.map(entry).join('')}</ul>
      </section>`).join('\n')}
    </div>
    <p class="kl-empty" data-kl-empty hidden>Tidak ada kompetisi yang cocok.</p>
    <p class="kl-legend">Nama berwarna abu-abu belum punya soal di arsip ini.</p>
    <script src="${rel}assets/js/koleksi.js"></script>`;
  return layout({ site, rel, title: 'Koleksi kontes', nav: 'koleksi', bodyClass: 'tool-page bank-page koleksi-page clean', body });
}

function contestPage({ site, contest: c, info }) {
  const rel = '../../';
  const multi = c.jenjang.length > 1;
  const row = (y, sets) => `<li class="kt-year"><span class="kt-y">${e(y || 'Tanpa tahun')}</span>
      <ul class="kt-rounds">${sets.sort((a, b) => String(a.r).localeCompare(String(b.r), 'id', { numeric: true })).map((s) => `<li data-ids="${e(s.list.map((p) => p.meta.id).join(','))}">
        <a class="kt-round" href="../../bank/paket/${e(s.key)}/index.html">${FOLDER}<span class="kl-name">${e(s.r || `${c.kode} ${y}`)}</span><span class="kl-note">${s.list.length} soal</span></a>
        <a class="kt-print" href="../../bank/paket/${e(s.key)}/cetak.html" title="Cetak atau simpan PDF" aria-label="PDF ${e([c.kode, y, s.r].filter(Boolean).join(' '))}">PDF</a>
      </li>`).join('')}</ul></li>`;
  const level = (sets) => {
    const byYear = new Map();
    sets.forEach((s) => { const y = s.y || ''; if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(s); });
    return `<ol class="kt-years">${[...byYear.entries()].sort((a, b) => Number(b[0] || 0) - Number(a[0] || 0)).map(([y, l]) => row(y, l)).join('')}</ol>`;
  };
  // levels with problems first; the ones still empty in one line at the end
  const empty = c.jenjang.filter((j) => !c.punya.includes(j));
  const panes = multi
    ? c.punya.map((j) => {
      const sets = c.sets.filter((s) => s.jenjang === j);
      return `<section class="kt-level" id="${j.toLowerCase()}"><h2>${j} <span class="kt-facts">${fmt(sets.reduce((n, s) => n + s.list.length, 0))} soal</span></h2>${level(sets)}</section>`;
    }).join('\n') + (empty.length ? `<p class="kt-none">${e(c.kode)} juga diadakan untuk jenjang ${empty.join(' dan ')}. Soalnya belum ada di arsip ini.</p>` : '')
    : `<section class="kt-level">${level(c.sets)}</section>`;
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="../index.html">Koleksi kontes</a><span>/</span><span class="here">${e(c.kode)}</span></nav>
    <header class="kt-head">
      ${Logos.html(c.kode, rel, 'komp-logo-lg')}
      <div><h1 class="bk-title">${e(c.kode)}</h1>
      <p class="bk-lead">${e(c.nama)}${info && info.ket ? `. ${e(info.ket)}` : ''}.</p>
      <p class="kt-facts">${[c.negara, `${fmt(c.soal)} soal`, years(c)].filter(Boolean).map(e).join(' · ')}</p></div>
    </header>
    <div class="ps-actions">
      ${c.punya.length > 1 ? `<nav class="kl-jenjang" aria-label="Jenjang">${c.punya.map((j) => `<a href="#${j.toLowerCase()}">${j}</a>`).join('')}</nav>` : ''}
      <a class="btn btn-ghost" href="../../bank/index.html?k=${encodeURIComponent(c.kode)}&amp;o=nomor">Cari di dalam ${e(c.kode)}</a>
      ${info && info.situs ? `<a class="btn btn-ghost" href="${e(info.situs)}" rel="noopener" target="_blank">Situs resmi ↗</a>` : ''}
    </div>
    ${panes}
    <script src="${rel}assets/js/koleksi.js"></script>`;
  return layout({ site, rel, title: c.kode, nav: 'koleksi', bodyClass: 'tool-page bank-page koleksi-page clean', body });
}

module.exports = { contests, groups, collectionPage, contestPage };

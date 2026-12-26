// Contest collections: the way into the problem database, by competition.
//   koleksi/index.html          every competition in groups (international, Indonesia, ...)
//   koleksi/<kode>/index.html   one competition: school level (SD/SMP/SMA) -> year -> rounds
// Groups, notes and planned competitions come from content/bank/koleksi.yml; the papers from
// the published problems. A round opens its paket page (scripts/lib/bank-paket.js).
'use strict';
const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout } = require('./templates');
const { ajakKelas, klaim } = require('./kerangka');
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

// problems per year as a small bar chart, one bar for every year from the first to the last
// paper; a year without a paper leaves a gap
function grafikTahun(c, cls = '') {
  if (!c.tahun) return '';
  const n = new Map();
  c.sets.forEach((s) => n.set(Number(s.y), (n.get(Number(s.y)) || 0) + (s.list || []).length));
  const max = Math.max(...n.values());
  const bars = [];
  for (let y = c.tahun[0]; y <= c.tahun[1]; y++) bars.push(n.get(y) ? `<i style="--h:${(n.get(y) / max).toFixed(2)}" title="${y}: ${n.get(y)} soal"></i>` : '<i class="k"></i>');
  return `<span class="kl-tahun ${cls}" aria-hidden="true">${bars.join('')}</span>`;
}

function collectionPage({ site, kol, list, reg, items }) {
  const rel = '../';
  const gs = groups(kol, list);
  const namaOf = (x) => (x.c && x.c.nama) || x.nama || (reg.find((r) => r.kode === x.kode) || {}).nama || x.kode;
  const entry = (x) => {
    const note = [x.ket, x.c && years(x.c)].filter(Boolean).join(', ');
    const find = e([x.kode, namaOf(x), x.ket].join(' ').toLowerCase());
    return x.c
      ? `<li data-kl="${find}" data-slug="${e(x.c.slug)}" data-jenjang="${x.c.punya.join(' ')}"><a href="${x.c.slug}/index.html" title="${e(namaOf(x))}">${Logos.html(x.kode, rel, 'kl-logo')}<span class="kl-name">${e(x.kode)}</span><span class="kl-note">${e(note)}</span>${grafikTahun(x.c)}<span class="kl-n">${fmt(x.c.soal)} soal<span class="kl-selesai" data-selesai hidden></span></span></a></li>`
      : `<li class="kl-soon" data-kl="${find}" data-jenjang=""><span title="${e([namaOf(x) !== x.kode && namaOf(x), x.ket].filter(Boolean).join('. '))}">${e(x.kode)}</span></li>`;
  };
  const jenjangCount = (j) => items.filter((i) => i.jj === j).length;
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><span class="here">Koleksi kontes</span></nav>
    ${tabs(rel, 'koleksi')}
    <h1 class="bk-title">Koleksi kontes</h1>
    <p class="bk-lead">${fmt(items.length)} soal dari ${list.length} kompetisi. Pilih kompetisinya dulu, nanti tinggal pilih jenjang, tahun, dan babaknya.</p>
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
        ${g.isi.some((x) => x.c) ? `<ul class="kl-list">${g.isi.filter((x) => x.c).map(entry).join('')}</ul>` : ''}
        ${g.isi.some((x) => !x.c) ? `<div class="kl-nanti"><p>Belum ada soalnya:</p><ul>${g.isi.filter((x) => !x.c).map(entry).join('')}</ul></div>` : ''}
      </section>`).join('\n')}
    </div>
    <p class="kl-empty" data-kl-empty hidden>Belum ada kompetisi yang cocok. Coba kata lain.</p>
    ${ajakKelas(site, rel, 'Ada soal yang bikin penasaran?', 'Di kelas, soal-soal dari arsip ini dibedah bersama pengajar, langkah demi langkah.')}
    <script src="${rel}assets/js/koleksi.js"></script>
    <script src="${rel}assets/js/jejak.js"></script>`;
  return layout({ site, rel, title: 'Koleksi kontes', ket: `${site.klaim ? `${klaim(site)}. ` : ''}${fmt(items.length)} soal dari ${list.length} kompetisi, menurut jenjang, tahun, dan babak.`, nav: 'koleksi', bodyClass: 'tool-page bank-page koleksi-page clean', body });
}

// what a competition asks: share of every field, each a link to those problems
function isiSoal(c, tax) {
  const bidang = (tax && tax.bidang) || [];
  const klas = c.sets.flatMap((s) => s.list.map((p) => p.klas));
  const baris = bidang.map((b) => ({ ...b, n: klas.filter((k) => k.bidang === b.id).length })).filter((b) => b.n).sort((a, b) => b.n - a.n);
  if (!baris.length) return '';
  const total = baris.reduce((n, b) => n + b.n, 0);
  return `<section class="kk-isi" aria-labelledby="kk-isi"><h2 id="kk-isi">Yang sering keluar</h2>
      <ul>${baris.map((b) => `<li><a href="../../bank/index.html?k=${encodeURIComponent(c.kode)}&amp;b=${e(b.id)}" style="--n:${(b.n / baris[0].n).toFixed(3)}"><span>${e(b.nama)}</span><span class="kl-bar" aria-hidden="true"><span></span></span><span class="kk-persen">${Math.round(100 * b.n / total)}%</span></a></li>`).join('')}</ul></section>`;
}

function contestPage({ site, contest: c, info, tax }) {
  const rel = '../../';
  const multi = c.jenjang.length > 1;
  const row = (y, sets) => `<li class="kk-year"><span class="kk-y">${e(y || 'Tanpa tahun')}</span>
      <ul class="kk-rounds">${sets.sort((a, b) => String(a.r).localeCompare(String(b.r), 'id', { numeric: true })).map((s) => `<li data-ids="${e(s.list.map((p) => p.meta.id).join(','))}">
        <a class="kk-round" href="../../bank/paket/${e(s.key)}/index.html">${FOLDER}<span class="kl-name">${e(s.r || `${c.kode} ${y}`)}</span><span class="kl-note">${s.list.length} soal</span></a>
        <a class="kk-print" href="../../bank/paket/${e(s.key)}/cetak.html" title="Cetak atau simpan PDF" aria-label="PDF ${e([c.kode, y, s.r].filter(Boolean).join(' '))}">PDF</a>
      </li>`).join('')}</ul></li>`;
  // one paper a year: a grid of years; the name of the round only when it is not always the same
  const tiles = (sets) => {
    const satu = new Set(sets.map((s) => s.r || '')).size === 1;
    return `<ol class="kk-tiles">${sets.slice().sort((a, b) => Number(b.y || 0) - Number(a.y || 0)).map((s) => {
      const nama = [c.kode, s.y, s.r].filter(Boolean).join(' ');
      return `<li data-ids="${e(s.list.map((p) => p.meta.id).join(','))}"><a class="kk-tile" href="../../bank/paket/${e(s.key)}/index.html" aria-label="${e(nama)}, ${s.list.length} soal"><span class="kk-tile-y">${e(s.y || c.kode)}</span>${!satu && s.r ? `<span class="kk-tile-r">${e(s.r)}</span>` : ''}<span class="kl-note">${s.list.length} soal</span><span class="kl-bar" aria-hidden="true" hidden><span></span></span></a><a class="kk-print" href="../../bank/paket/${e(s.key)}/cetak.html" title="Cetak atau simpan PDF" aria-label="PDF ${e(nama)}">PDF</a></li>`;
    }).join('')}</ol>`;
  };
  const level = (sets) => {
    if (sets.length > 1 && new Set(sets.map((s) => s.y || '')).size === sets.length) return tiles(sets);
    const byYear = new Map();
    sets.forEach((s) => { const y = s.y || ''; if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(s); });
    return `<ol class="kk-years">${[...byYear.entries()].sort((a, b) => Number(b[0] || 0) - Number(a[0] || 0)).map(([y, l]) => row(y, l)).join('')}</ol>`;
  };
  // levels with problems first; the ones still empty in one line at the end
  const empty = c.jenjang.filter((j) => !c.punya.includes(j));
  const panes = multi
    ? c.punya.map((j) => {
      const sets = c.sets.filter((s) => s.jenjang === j);
      return `<section class="kk-level" id="${j.toLowerCase()}"><h2>${j} <span class="kk-facts">${fmt(sets.reduce((n, s) => n + s.list.length, 0))} soal</span></h2>${level(sets)}</section>`;
    }).join('\n') + (empty.length ? `<p class="kk-none">${e(c.kode)} juga diadakan untuk jenjang ${empty.join(' dan ')}. Soalnya belum ada di arsip ini.</p>` : '')
    : `<section class="kk-level">${level(c.sets)}</section>`;
  const body = `<nav class="mono-crumbs"><a href="${rel}index.html">Beranda</a><span>/</span><a href="../index.html">Koleksi kontes</a><span>/</span><span class="here">${e(c.kode)}</span></nav>
    <header class="kk-head">
      ${Logos.html(c.kode, rel, 'komp-logo-lg')}
      <div><h1 class="bk-title">${e(c.kode)}</h1>
      <p class="bk-lead">${e(c.nama)}${info && info.ket ? `. ${e(info.ket)}` : ''}.</p>
      <p class="kk-facts">${[c.negara, `${fmt(c.soal)} soal`, `${fmt(c.sets.length)} naskah`, years(c)].filter(Boolean).map(e).join(', ')}</p></div>
    </header>
    <div class="ps-actions">
      ${c.punya.length > 1 ? `<nav class="kl-jenjang" aria-label="Jenjang">${c.punya.map((j) => `<a href="#${j.toLowerCase()}">${j}</a>`).join('')}</nav>` : ''}
      <a class="btn btn-ghost" href="../../bank/index.html?k=${encodeURIComponent(c.kode)}&amp;o=nomor">Cari di dalam ${e(c.kode)}</a>
      ${info && info.situs ? `<a class="btn btn-ghost" href="${e(info.situs)}" rel="noopener" target="_blank">Situs resmi</a>` : ''}
    </div>
    <div class="kk-dua"><div class="kk-utama">${panes}</div>${isiSoal(c, tax)}</div>
    <script src="${rel}assets/js/koleksi.js"></script>`;
  return layout({ site, rel, title: c.kode, nav: 'koleksi', bodyClass: 'tool-page bank-page koleksi-page clean', body });
}

module.exports = { contests, groups, grafikTahun, collectionPage, contestPage };

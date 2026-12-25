// The printable sheet, shared by the book (templates.js) and the problem bank (bank-paket.js):
// the bar with options, the cover, the head of the first page, the problems, the hints, and the
// solutions. src/assets/js/print-image.js lays it out on A4 pages; print-page.css has the look.
'use strict';

const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));

// printed papers keep the first drawing of the logo, the one of the cover below
const LOGO = (rel) => `<img src="${rel}assets/img/logo-cetak.svg" alt="">`;

// opsi: { petunjuk, solusi }: whether these problems have any
function bilah({ rel, kembali, judul, opsi, nama, tip }) {
  const pilih = (hook, teks, on = false) => `<label><input type="checkbox" ${hook}${on ? ' checked' : ''}><span>${teks}</span></label>`;
  return `<div class="print-toolbar no-print">
      <div class="ct-atas">
        <a class="ct-kembali" href="${e(kembali)}">‹ Kembali</a>
        <strong class="ct-judul" data-ps-bar-title>${e(judul)}</strong>
        <button type="button" class="btn" data-print>Cetak / Simpan PDF</button>
      </div>
      <div class="ct-opsi" role="group" aria-label="Isi lembar cetak">
        <span data-opt-hints-wrap${opsi.petunjuk ? '' : ' hidden'}>${pilih('data-opt-hints', 'Petunjuk', true)}</span>
        <span data-opt-solutions-wrap data-has="${opsi.solusi ? 1 : 0}" hidden>${pilih('data-opt-solutions', 'Solusi', true)}</span>
        ${pilih('data-opt-ruang', 'Ruang jawaban')}
        ${pilih('data-opt-sampul', 'Halaman sampul')}
        <label class="ct-nama"><span>${e(nama)}</span><input type="text" data-print-name maxlength="40" placeholder="opsional"></label>
      </div>
      <p class="print-tip">${e(tip)} <span class="print-status" data-print-status role="status" hidden></span></p>
    </div>`;
}

// The two curves of the logo, drawn large; the title stands above them.
function sampul({ rel, site, jenis, judul, sub, logo }) {
  return `<template data-print-cover>
      <svg class="pp-cover-lambang" viewBox="0 0 794 640" width="794" height="640" aria-hidden="true">
        <path d="M0 130 H40 C450 130 450 540 860 540" fill="none" stroke="#2340D6" stroke-width="100"/>
        <path d="M0 540 H40 C450 540 450 130 860 130" fill="none" stroke="#FFCF33" stroke-width="100"/>
      </svg>
      <div class="pp-cover-merek">${LOGO(rel)}<span>${e(site.title)}</span></div>
      <div class="pp-cover-isi">
        ${logo ? `<div class="pp-cover-logo">${logo}</div>` : ''}
        <p class="pp-cover-kicker">${e(jenis)}</p>
        <h1 class="pp-cover-title" data-ps-cover-heading>${e(judul)}</h1>
        <p class="pp-cover-sub" data-ps-cover-count>${e(sub)}</p>
        <p class="pp-cover-for" data-cover-name hidden></p>
      </div>
    </template>`;
}

// one problem of the sheet; paket.js writes the same markup for a practice set
function soal({ no, bintang = '', html, sumber = '', uraian = false }) {
  return `<li class="pp-soal"${uraian ? ' data-uraian' : ''}><div class="pp-no">${e(no)}${bintang}</div><div class="pp-isi">${html}${sumber ? `<p class="pp-src">${e(sumber)}</p>` : ''}</div></li>`;
}
// kelas.js writes the same markup for the hints of paid problems
const petunjuk = (hints) => hints.map((h, k) => `<div class="pp-ptk">${hints.length > 1 ? `<span class="pp-ptk-no">${k + 1}</span>` : ''}<div>${h}</div></div>`).join('');

// items: { no, bintang, uraian, html, sumber, hints, bayar: { slug, src }, id, enc }
function lembar({ rel, site, jenis, judul, fakta = '', logo = '', items, kunci = '', qrHref = '', qrUrl = '' }) {
  const ptk = items.filter((p) => p.hints.length || p.bayar).map((p) => `<div class="pp-pet"${p.bayar ? ` data-paid-hint-of="${e(p.bayar.slug)}" data-src="${e(p.bayar.src)}" hidden` : ''}><div class="pp-no">${e(p.no)}</div><div data-hint-body>${petunjuk(p.hints)}</div></div>`).join('\n');
  const sol = items.filter((p) => p.enc && p.enc.ct).map((p) => `<div class="pp-sol"><div class="pp-no">${e(p.no)}</div><div class="pp-isi" data-solution></div>
      <script type="application/json" data-solution-payload${kunci ? ` data-kunci="${kunci}"` : ''}>${JSON.stringify({ id: p.id, ...p.enc })}</script></div>`).join('\n');
  return `<div class="sheet" data-ps-sheet${qrHref ? ` data-qr-href="${e(qrHref)}"` : ''}${qrUrl ? ` data-qr-url="${e(qrUrl)}"` : ''}>
      <div class="pp-running">${LOGO(rel)}<strong data-ps-running>${e(judul)}</strong><span>${e(site.title)}</span></div>
      <header class="pp-kepala">
        <div class="pp-kepala-atas">${logo}<div><p class="pp-jenis">${e(jenis)}</p><h1 data-ps-heading>${e(judul)}</h1><p class="pp-fakta" data-ps-facts>${e(fakta)}</p></div></div>
        <div class="pp-identitas"><span>Nama</span><span>Kelas</span><span>Tanggal</span></div>
      </header>
      <ol class="pp-list" data-ps-print-list>${items.map(soal).join('\n')}</ol>
      ${ptk ? `<section class="pp-petunjuk" data-print-hints><h2 class="pp-bagian">Petunjuk</h2>${ptk}</section>` : ''}
      ${sol ? `<section class="pp-solusi" data-print-solution hidden>${sol}</section>` : ''}
    </div>`;
}

const TIP_TANDA = 'Tiap halaman diberi tanda air dan nomor cetak unik.';

module.exports = { TIP_TANDA, bilah, sampul, lembar, soal, petunjuk };

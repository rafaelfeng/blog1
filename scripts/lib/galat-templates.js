// 404.html and galat.html, drawn with src/assets/js/galat.js. Both are shown at any address, so they
// load no other file: 404.html for a wrong address (without it Cloudflare Pages answers with the
// front page), galat.html by src/sw.js when there is no connection, or by hand for a general error.
'use strict';
const fs = require('fs');
const path = require('path');
const { transformSync } = require('esbuild');
const { escapeHtml: e } = require('./tex');
const { html, GAYA } = require('../../src/assets/js/galat.js');

const LOGO = fs.readFileSync(path.join(__dirname, '../../src/assets/img/logo.svg'), 'utf8').trim();

// Runs on the page. The folder of the site is known only here: "/" or, on github.io, "/name/".
const SKRIP = `(function () {
  var akar = /\\.github\\.io$/.test(location.hostname) ? '/' + location.pathname.split('/')[1] + '/' : '/', x = document.querySelector('.galat'), t = '';
  [].forEach.call(document.querySelectorAll('[href^="./"]'), function (a) { a.href = akar + a.getAttribute('href').slice(2); });
  var f = document.querySelector('.galat form');
  if (f) f.action = akar + f.getAttribute('action').slice(2);
  try { t = (JSON.parse(localStorage.getItem('pb.rupa')) || {}).tema; } catch (e) {}
  if (t === 'malam' || t === 'papan') x.setAttribute('data-gelap', t);
  try { var h = new FontFace('Plus Jakarta Sans', 'url(' + akar + 'assets/font/jakarta-1.woff2)', { weight: '200 800' }); h.load().then(function (y) { document.fonts.add(y); }, function () {}); } catch (e) {}
  // what the wrong address was about: bank/osn-2019-sma-3/ -> "osn 2019 sma 3"
  if (f) {
    var k = '';
    try { k = decodeURIComponent(location.pathname.slice(akar.length)).split('/').filter(function (s) { return s && !/^(index|cetak|soal|print|404)(\\.html)?$/.test(s); }).pop() || ''; } catch (e) {}
    k = k.replace(/\\.html?$/, '').replace(/[-_+]+/g, ' ').trim();
    if (/^[\\w .]{3,60}$/.test(k)) f.elements.q.value = k;
  }
  var lagi = document.getElementById('g-lagi'), kembali = document.getElementById('g-kembali');
  if (lagi) { lagi.addEventListener('click', function (e) { e.preventDefault(); location.reload(); }); window.addEventListener('online', function () { location.reload(); }); }
  if (kembali) { if (history.length > 1 && document.referrer.indexOf(location.origin) === 0) kembali.addEventListener('click', function (e) { e.preventDefault(); history.back(); }); else kembali.remove(); }
})();`;
const kecil = transformSync(SKRIP, { minify: true, charset: 'utf8' }).code.trim();

function halaman({ site, judul, isi }) {
  return `<!DOCTYPE html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${judul} · ${e(site.title)}</title>
<meta name="robots" content="noindex"><style>${GAYA}</style></head>
<body class="galat-halaman"><a class="galat-merek" href="./index.html">${LOGO}<span>${e(site.title)}</span></a><main style="margin:auto 0;width:100%">${isi}</main>
<script>${kecil}</script></body></html>
`;
}

const halaman404 = ({ site }) => halaman({
  site, judul: 'Halaman tidak ditemukan',
  isi: html({ jenis: 'hilang', cari: site.hasBank ? './bank/index.html' : '', aksi: [
    { teks: 'Ke halaman depan', ke: './index.html' }, site.hasBank && { teks: 'Koleksi kontes', ke: './koleksi/index.html' }, { teks: 'Kembali', ke: './index.html', id: 'g-kembali' }].filter(Boolean) }),
});
const halamanGalat = ({ site }) => halaman({
  site, judul: 'Tidak terhubung',
  isi: html({ jenis: 'putus', aksi: [{ teks: 'Coba lagi', ke: './index.html', id: 'g-lagi' }, { teks: 'Ke halaman depan', ke: './index.html' }] }),
});

module.exports = { halaman404, halamanGalat };

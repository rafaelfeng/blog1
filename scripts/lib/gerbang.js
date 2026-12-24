// The gate of the pages that are not for everyone (layout({ khusus: 'pengelola' }), also 'pengajar',
// 'pengajar pengelola', or 'anggota' for the whole course area: any account of the server): closed until
// the server has said that this account is one. Halves: src/assets/js/gerbang-awal.js in the head,
// src/assets/js/gerbang.js after the scripts of the account.
'use strict';
const fs = require('fs');
const path = require('path');
const { transformSync } = require('esbuild');

const AWAL = transformSync(fs.readFileSync(path.join(__dirname, '../../src/assets/js/gerbang-awal.js'), 'utf8'), { minify: true, charset: 'utf8' }).code.trim();
// hidden, not removed: the scripts of the page measure their parts while they wait
const GAYA = 'html:not([data-gerbang=buka]){overflow:hidden}html:not([data-gerbang=buka]) body *{visibility:hidden!important}html:not([data-gerbang=buka]) body .gerbang,html:not([data-gerbang=buka]) body .gerbang *{visibility:visible!important}.gerbang{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;overflow:auto;padding:24px;background:var(--bg);color:var(--ink)}html[data-gerbang=buka] .gerbang{display:none}';

const kepala = (rel) => `<meta name="robots" content="noindex, nofollow">
<style>${GAYA}</style><script>${AWAL}PBGerbang(${JSON.stringify(rel)})</script>
`;
const skrip = (rel) => `<script src="${rel}assets/js/gerbang.js"></script>
`;

module.exports = { kepala, skrip };

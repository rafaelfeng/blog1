// Gives every local stylesheet and script a name that belongs to its content
// (site.css -> site.1a2b3c4d5e.css) and uses that name in the pages. Browsers keep pages and files
// for 10 minutes or longer. With these names a page always gets the files it was made with: a new
// page never uses an old stylesheet, and an old page never uses a new one, because
// scripts/aset-lama.js keeps the files of earlier deploys in the site for a while.
// (A version after "?" is not enough for that: the server ignores it and sends the new file.)
// The copies lie next to the originals, so addresses inside a stylesheet stay right.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { transformSync } = require('esbuild');
const tema = require('./tema');

const TAG = /(<(?:script|link)\b[^>]*?\s(?:src|href)=")([^"?#:]+)(\.(?:css|js))(")/g;
const DAFTAR = 'assets/versi.json'; // the named files of the site: { "assets/css/site.1a2b3c4d5e.css": "2026-12-23" }

// without comments and spaces: about half the bytes. Names of functions and variables that a script
// gives to the page stay, because every file is still a separate script.
const ringkas = (isi, akhir) => transformSync(isi, { loader: akhir.slice(1), minify: true, charset: 'utf8', legalComments: 'inline' }).code;

const hash = (isi) => crypto.createHash('sha256').update(isi).digest('hex').slice(0, 10);

// dist: the folder of the built site; missing(file): called for an address without a file
function versi(dist, missing = () => {}) {
  const known = new Map();
  const beri = (file, akhir) => {
    if (!known.has(file)) {
      let v = '';
      if (fs.existsSync(file)) {
        const asli = fs.readFileSync(file, 'utf8');
        const isi = /\.min\.|[\\/]vendor[\\/]/.test(file) ? asli : ringkas(akhir === '.css' && !/print-page/.test(file) ? tema(asli) : asli, akhir);
        v = hash(isi);
        fs.writeFileSync(`${file.slice(0, -akhir.length)}.${v}${akhir}`, isi);
      }
      known.set(file, v);
    }
    return known.get(file);
  };
  // rel: address of the page inside the site, e.g. bank/index.html
  const ganti = (html, rel) => html.replace(TAG, (all, a, url, akhir, z) => {
    const v = beri(path.resolve(dist, path.dirname(rel), url + akhir), akhir);
    if (!v) { missing(`${rel}: ${url}${akhir}`); return all; }
    return `${a}${url}.${v}${akhir}${z}`;
  });
  // writes the list of named files, for the next deploy
  ganti.simpan = (hari = new Date().toISOString().slice(0, 10)) => {
    const isi = {};
    for (const [file, v] of known) if (v) isi[path.relative(dist, file).split(path.sep).join('/').replace(/(\.(?:css|js))$/, `.${v}$1`)] = hari;
    const ke = path.join(dist, DAFTAR);
    fs.mkdirSync(path.dirname(ke), { recursive: true });
    fs.writeFileSync(ke, JSON.stringify(isi));
  };
  return ganti;
}

module.exports = versi;
module.exports.DAFTAR = DAFTAR;
module.exports.hash = hash;

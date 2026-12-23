#!/usr/bin/env node
// Runs in a deploy, after the build: copies the stylesheets and scripts of earlier deploys from the
// live site into dist/, so pages that a browser still has keep working (scripts/lib/versi.js).
//   node scripts/aset-lama.js https://name.github.io/repo/
// A file is kept for HARI days after the last deploy that used it. Problems are only warnings:
// the new site is complete without the old files.
'use strict';
const fs = require('fs');
const path = require('path');
const { DAFTAR, hash } = require('./lib/versi');

const HARI = 14;
const NAMA = /^(?!.*\.\.)[\w@/.-]+\.([0-9a-f]{10})\.(?:css|js)$/;

async function ambil(url, f = fetch) {
  for (let i = 0; ; i++) {
    try {
      const r = await f(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`status ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((ok) => setTimeout(ok, 1000 * (i + 1)));
    }
  }
}

async function simpanLama({ dist, alamat, kini = new Date(), f = fetch, warn = () => {} }) {
  const file = path.join(dist, DAFTAR);
  const daftar = JSON.parse(fs.readFileSync(file, 'utf8'));
  const isi = await ambil(new URL(`${DAFTAR}?t=${kini.getTime()}`, alamat), f);
  if (!isi) return 0; // the live site has no list yet
  const batas = new Date(kini - HARI * 864e5).toISOString().slice(0, 10);
  const lama = Object.entries(JSON.parse(isi)).filter(([n, t]) => !daftar[n] && NAMA.test(n) && t >= batas);
  let n = 0;
  await Promise.all(lama.map(async ([nama, hari]) => {
    try {
      const b = await ambil(new URL(nama, alamat), f);
      if (!b || hash(b) !== NAMA.exec(nama)[1]) throw new Error(b ? 'other content than its name says' : 'not on the site');
      fs.mkdirSync(path.dirname(path.join(dist, nama)), { recursive: true });
      fs.writeFileSync(path.join(dist, nama), b);
      daftar[nama] = hari;
      n++;
    } catch (e) { warn(`${nama}: ${e.message}`); }
  }));
  fs.writeFileSync(file, JSON.stringify(daftar));
  return n;
}

module.exports = { simpanLama, HARI };

if (require.main === module) {
  const warn = (m) => console.log(`::warning::Old file not kept: ${m}`);
  const alamat = String(process.argv[2] || '').replace(/\/*$/, '/');
  simpanLama({ dist: path.join(__dirname, '..', 'dist'), alamat, warn })
    .then((n) => console.log(`Kept ${n} files of earlier deploys.`), (e) => warn(e.message));
}

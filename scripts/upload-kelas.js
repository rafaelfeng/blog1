#!/usr/bin/env node
// Uploads dist-kelas/ (the paid content written by the build when site.yml has
// jual.aktif: true) to the private Supabase Storage bucket "buku", replacing older
// copies, and removes files that the build no longer produces.
//
//   SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=... node scripts/upload-kelas.js
//
// The service role key bypasses all access rules: keep it only in GitHub secrets.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'dist-kelas');
const BUCKET = 'buku';
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.pdf': 'application/pdf' };

function walk(d) {
  return fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]));
}

async function main() {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) { console.log('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set: nothing uploaded.'); return; }
  if (!fs.existsSync(DIR)) { console.log('No dist-kelas/ (jual.aktif is false): nothing uploaded.'); return; }
  const headers = { Authorization: `Bearer ${key}`, apikey: key };
  const files = walk(DIR).map((f) => path.relative(DIR, f).split(path.sep).join('/'));
  let n = 0;
  for (const rel of files) {
    const res = await fetch(`${url}/storage/v1/object/${BUCKET}/${rel}`, {
      method: 'POST',
      headers: { ...headers, 'x-upsert': 'true', 'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream', 'Cache-Control': 'max-age=60' },
      body: fs.readFileSync(path.join(DIR, rel)),
    });
    if (!res.ok) throw new Error(`${rel}: ${res.status} ${await res.text()}`);
    n++;
  }
  // remove what the build no longer writes (a chapter made free, a renamed chapter)
  const keep = new Set(files);
  const stale = [];
  async function list(prefix) {
    const res = await fetch(`${url}/storage/v1/object/list/${BUCKET}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix, limit: 1000 }) });
    if (!res.ok) throw new Error(`list ${prefix}: ${res.status}`);
    for (const it of await res.json()) {
      const p = prefix ? `${prefix}/${it.name}` : it.name;
      if (it.id === null) await list(p); else if (!keep.has(p)) stale.push(p);
    }
  }
  await list('');
  if (stale.length) {
    const res = await fetch(`${url}/storage/v1/object/${BUCKET}`, { method: 'DELETE', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: stale }) });
    if (!res.ok) throw new Error(`delete: ${res.status}`);
  }
  console.log(`Uploaded ${n} files to bucket "${BUCKET}", removed ${stale.length} old ones.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });

// The build's side of the server (Supabase, site.yml `server`, docs/server.md). Only this file
// and scripts/sinkron.js use the secret key; it comes from the environment and is never written.
'use strict';

const fs = require('fs');
const path = require('path');

const BERKAS = '.sinkron.json';

// null = no server: the site works with hand-made accounts and practice contests only
function config(site) {
  const s = site.server || {};
  const url = String(s.url || '').trim().replace(/\/+$/, '');
  const kunci = String(s.kunci || '').trim();
  if (!url && !kunci) return null;
  if (!/^https:\/\/[^/\s]+$/.test(url) && !/^http:\/\/localhost(:\d+)?$/.test(url)) throw new Error('site.yml server.url: write it like https://xxxx.supabase.co');
  if (!kunci) throw new Error('site.yml server.kunci: the publishable key is missing');
  if (/^sb_secret_/.test(kunci) || jwtRole(kunci) === 'service_role') throw new Error('site.yml server.kunci is a SECRET key. Use the publishable key, and replace the secret one in Supabase: it must never be in the repository.');
  const kelas = Number(site.kelas_anggota_baru || 0);
  if (![0, 1, 2].includes(kelas)) throw new Error('site.yml kelas_anggota_baru must be 0, 1 or 2');
  const tamu = Number(site.tamu_menit || 0);
  if (!(tamu >= 0)) throw new Error('site.yml tamu_menit must be a number of minutes');
  return { url, kunci, pengingat: s.pengingat === true, tamu, kelasBaru: kelas };
}
// the older kind of key is a JWT that names its role
function jwtRole(k) {
  try { return JSON.parse(Buffer.from(k.split('.')[1], 'base64url').toString()).role; } catch { return ''; }
}

async function panggil(url, nama, args = {}) {
  const rahasia = process.env.SUPABASE_SECRET_KEY;
  const headers = { apikey: rahasia, 'Content-Type': 'application/json' };
  if (jwtRole(rahasia)) headers.Authorization = `Bearer ${rahasia}`;
  let r;
  try {
    r = await fetch(`${url}/rest/v1/rpc/${nama}`, { method: 'POST', headers, body: JSON.stringify(args), signal: AbortSignal.timeout(60000) });
  } catch (e) {
    throw new Error(`The server at ${url} does not answer (${e.message}). A free Supabase project pauses after a week without use: open it in the dashboard and press Resume.`);
  }
  const teks = await r.text();
  if (!r.ok) throw new Error(`Server function ${nama} failed (${r.status}): ${teks.slice(0, 300)}. Did you run supabase/skema.sql, and is SUPABASE_SECRET_KEY right?`);
  return teks ? JSON.parse(teks) : null;
}

// content keys k1, k2, k3 (base64). A local build without the secret uses throw-away keys.
async function ambilKunci(server, warn) {
  if (!process.env.SUPABASE_SECRET_KEY) {
    if (process.env.CI) throw new Error('site.yml has a server, but the repository secret SUPABASE_SECRET_KEY is missing (docs/server.md).');
    warn('no SUPABASE_SECRET_KEY: members cannot open encrypted content of this local build');
    return null;
  }
  const k = await panggil(server.url, 'situs_kunci');
  if (!k || !k.k1 || !k.k2 || !k.k3 || !k.induk) throw new Error('The database is older than this site (a content key is missing): run supabase/skema.sql again.');
  // the pages of this build need soal_buka: stop before they replace pages that work
  await panggil(server.url, 'soal_buka', { ids: ['uji'] }).catch((e) => {
    if (/PGRST202/.test(e.message)) throw new Error('The database has no soal_buka: run supabase/penjaga.sql in the SQL Editor first (docs/bot.md). The site stays as it was.');
  });
  return k;
}

// today's problem, for the reminders by email (scripts/pengingat.js)
function soalHarian({ hari, pekan }, byId) {
  const satu = (x) => { const p = byId.get(x.id); return { id: x.id, judul: p.meta.sumber.label, tingkat: p.klas.tingkat }; };
  return { tanggal: String(hari.tanggal), ...satu(hari), pekan: pekan && String(pekan.tanggal) === String(hari.tanggal) ? satu(pekan) : null };
}

function dataSinkron({ site, kontes, books = [] }) {
  const harga = (site.kelas || {}).harga || {};
  return {
    pengaturan: { harga: { 1: harga[1] || 0, 2: harga[2] || 0 }, kelas_anggota_baru: site.server.kelasBaru, ...(site.harian && site.harian.now.hari ? { soal_harian: soalHarian(site.harian.now, site.harian.byId) } : {}), ...(site.sewa ? { sewa: site.sewa.paket } : {}),
      ...(site.jatah ? { jatah: site.jatah } : {}), // problems a day (supabase/penjaga.sql)
      ...(site.langkah ? { langkah: { untuk: site.langkah.untuk } } : {}), // who may open the premium weeks (supabase/langkah.sql)
      ...(site.bankSoal ? { bank_soal: site.bankSoal } : {}) }, // titles and tags for the forum (supabase/forum.sql)
    buku: books.filter((b) => b.jual && b.jual.aktif).map((b) => ({ slug: b.slug, judul: b.cover.title, harga: b.jual.harga })),
    kontes: kontes.filter((k) => k.untukServer).map((k) => ({
      slug: k.slug, nama: k.nama, mulai: k.mulai, selesai: k.selesai, hasil: k.hasil, durasi: k.durasi, medali: k.medali, jenjang: k.jenjang, soal: k.untukServer,
    })),
  };
}
function tulisSinkron(root, isi) {
  fs.writeFileSync(path.join(root, BERKAS), JSON.stringify({ url: isi.site.server.url, data: dataSinkron(isi) }));
}

module.exports = { config, ambilKunci, panggil, dataSinkron, tulisSinkron, BERKAS };

#!/usr/bin/env node
// Sends the email reminders that are due: the daily problem and contests that start soon.
// .github/workflows/pengingat.yml runs it every hour. Who gets what is decided by surel_antrian in
// supabase/diskusi.sql; docs/diskusi.md has the setup.
//
//   BREVO_API_KEY=... SUREL_PENGIRIM=... SUPABASE_SECRET_KEY=... node scripts/pengingat.js
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Server = require('./lib/server');
const { isiSurel, kirimBrevo } = require('./lib/surel');
const { siteBaseUrl } = require('./lib/bank-paket');

// Brevo's free plan sends 300 a day; the rest is for the emails that confirm a new account.
const MAKS_SEHARI = Number(process.env.SUREL_MAKS || 180);

async function jalankan({ site, kunci, pengirim, alamat, maks = MAKS_SEHARI, panggil = Server.panggil, log = console.log }) {
  const server = Server.config(site);
  if (!server) { log('No server in site.yml: nothing to send.'); return 0; }
  const antre = await panggil(server.url, 'surel_antrian', { maks });
  if (!antre.length) { log('No reminders are due.'); return 0; }
  const dasar = siteBaseUrl(site), hasil = [];
  let berhenti = '';
  // never prints addresses or names: the log of a public repository is public
  while (antre.length) {
    const lima = antre.splice(0, 5);
    const jawab = await Promise.all(lima.map((x) => (berhenti ? { hasil: 'lepas' } : kirimBrevo(x, isiSurel(x, { dasar, situs: site.title }), { kunci, pengirim, situs: site.title, alamat }))));
    const catat = lima.map((x, i) => ({ id: x.id, jenis: x.jenis, kunci: x.kunci, hasil: jawab[i].hasil }));
    await panggil(server.url, 'surel_hasil', { data: catat }); // after every five, so a crash cannot send many twice
    hasil.push(...catat);
    const macet = jawab.find((j) => j.hasil === 'lepas' && j.sebab);
    if (macet) berhenti = macet.sebab;
    for (const j of jawab) if (j.hasil === 'gagal') log(`One email failed: ${j.sebab.replace(/[^\s"<>]+@[^\s"<>]+/g, '(address)')}`);
  }
  const n = (h) => hasil.filter((x) => x.hasil === h).length;
  log(`Reminders: ${n('terkirim')} sent, ${n('gagal')} failed, ${n('lepas')} left for the next run.`);
  if (berhenti) throw new Error(`Brevo refused (${berhenti.replace(/[^\s"<>]+@[^\s"<>]+/g, '(address)')}). Check the key, the sender and the quota, and that Brevo does not block unknown IP addresses (docs/diskusi.md).`);
  return n('terkirim');
}

if (require.main === module) {
  const { BREVO_API_KEY: kunci, SUREL_PENGIRIM: pengirim, SUPABASE_SECRET_KEY: rahasia } = process.env;
  const kurang = Object.entries({ BREVO_API_KEY: kunci, SUREL_PENGIRIM: pengirim, SUPABASE_SECRET_KEY: rahasia }).filter(([, v]) => !v).map(([k]) => k);
  if (kurang.length) { console.error(`Missing: ${kurang.join(', ')} (docs/diskusi.md).`); process.exit(1); }
  const site = yaml.load(fs.readFileSync(path.join(__dirname, '..', 'site.yml'), 'utf8'));
  jalankan({ site, kunci, pengirim }).catch((e) => { console.error(e.message); process.exit(1); });
}
module.exports = { jalankan };

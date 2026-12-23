#!/usr/bin/env node
// Sends the settings and the official contests of the last build to the server (Supabase).
// The deploy runs it after `npm run build` and before publishing the pages.
'use strict';

const fs = require('fs');
const path = require('path');
const Server = require('./lib/server');

async function main() {
  const file = path.resolve(__dirname, '..', Server.BERKAS);
  if (!fs.existsSync(file)) return console.log('No server in site.yml: nothing to send.');
  if (!process.env.SUPABASE_SECRET_KEY) throw new Error('SUPABASE_SECRET_KEY is missing (docs/server.md).');
  const { url, data } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const n = await Server.panggil(url, 'situs_sinkron', { data });
  console.log(`Server updated: ${n} official contests.`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });

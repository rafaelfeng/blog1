#!/usr/bin/env node
// Daily and weekly problem (soal harian / soal pekan ini).
//
//   node scripts/harian.js                  pick today's problem (and this week's on Mondays)
//   node scripts/harian.js --tanggal 2026-12-21   pick for another date (WIB)
//   node scripts/harian.js --cek            show what would be picked, write nothing
//
// Runs every day at 9:00 WIB (02:00 UTC) from .github/workflows/harian.yml. The choice is
// random among published problems of the database (content/bank/, status terbit) and is
// stored in content/bank/harian.yml, so the site shows the same problem all day and keeps
// an archive. A problem is not picked again until every other suitable one has been used.
// The editor can also write harian.yml by hand to choose a problem for a date.
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { loadAll, loadRules } = require('./bank');

const FILE = path.join(__dirname, '..', 'content', 'bank', 'harian.yml');

// today's date in WIB (UTC+7), as YYYY-MM-DD
function todayWib(now = new Date()) {
  return new Date(now.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
}

// Monday of the week that holds this date
function mondayOf(date) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function load() {
  if (!fs.existsSync(FILE)) return { harian: [], mingguan: [] };
  const data = yaml.load(fs.readFileSync(FILE, 'utf8')) || {};
  return { harian: data.harian || [], mingguan: data.mingguan || [] };
}

function save(data) {
  const sort = (xs) => [...xs].sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
  const head = '# Soal harian dan soal pekan ini, dipilih otomatis setiap hari pukul 09.00 WIB\n' +
    '# (scripts/harian.js). Editor boleh menambah atau mengganti baris untuk memilih soal sendiri.\n';
  fs.writeFileSync(FILE, head + yaml.dump({ harian: sort(data.harian), mingguan: sort(data.mingguan) }, { lineWidth: -1 }));
}

// random pick from `pool`, preferring problems never used (or used longest ago) in `used`
function pick(pool, used, rand = Math.random) {
  if (!pool.length) return null;
  const last = new Map();
  for (const u of used) if (!last.has(u.id) || String(u.tanggal) > last.get(u.id)) last.set(u.id, String(u.tanggal));
  const fresh = pool.filter((p) => !last.has(p.meta.id));
  let from = fresh;
  if (!from.length) {
    // all used: take the half used longest ago
    const byAge = [...pool].sort((a, b) => last.get(a.meta.id).localeCompare(last.get(b.meta.id)));
    from = byAge.slice(0, Math.max(1, Math.ceil(byAge.length / 2)));
  }
  return from[Math.floor(rand() * from.length)];
}

// Daily: levels 1-6 (fallback: any). Weekly: levels 5-10 (fallback: any), not today's daily.
function choose(problems, data, date, rand) {
  const out = {};
  const used = [...data.harian, ...data.mingguan];
  if (!data.harian.some((x) => String(x.tanggal) === date)) {
    const easy = problems.filter((p) => p.klas.tingkat <= 6);
    const p = pick(easy.length ? easy : problems, used, rand);
    if (p) out.harian = { tanggal: date, id: p.meta.id };
  }
  const week = mondayOf(date);
  if (!data.mingguan.some((x) => String(x.tanggal) === week)) {
    const todays = out.harian ? out.harian.id : null;
    const hard = problems.filter((p) => p.klas.tingkat >= 5 && p.meta.id !== todays);
    const rest = problems.filter((p) => p.meta.id !== todays);
    const p = pick(hard.length ? hard : rest.length ? rest : problems, used, rand);
    if (p) out.mingguan = { tanggal: week, id: p.meta.id };
  }
  return out;
}

// The entries to show on a given date: today's daily, this week's weekly, and the archive.
function current(data, ids, date) {
  const ok = (x) => ids.has(x.id) && String(x.tanggal) <= date;
  const harian = data.harian.filter(ok).sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
  const mingguan = data.mingguan.filter(ok).sort((a, b) => String(b.tanggal).localeCompare(String(a.tanggal)));
  return { hari: harian[0] || null, pekan: mingguan[0] || null, harian, mingguan };
}

function main(args) {
  const i = args.indexOf('--tanggal');
  const date = i >= 0 ? args[i + 1] : todayWib();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { console.error('Tanggal harus YYYY-MM-DD.'); process.exit(2); }
  const rules = loadRules();
  const problems = loadAll(rules, () => {}).filter((p) => p.status === 'terbit');
  if (!problems.length) { console.log('Belum ada soal terbit di content/bank/.'); return; }
  const data = load();
  const got = choose(problems, data, date);
  if (!got.harian && !got.mingguan) { console.log(`Soal untuk ${date} sudah dipilih.`); return; }
  if (got.harian) console.log(`Soal harian ${got.harian.tanggal}: ${got.harian.id}`);
  if (got.mingguan) console.log(`Soal pekan ${got.mingguan.tanggal}: ${got.mingguan.id}`);
  if (args.includes('--cek')) return;
  if (got.harian) data.harian.push(got.harian);
  if (got.mingguan) data.mingguan.push(got.mingguan);
  save(data);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { load, choose, current, pick, todayWib, mondayOf };

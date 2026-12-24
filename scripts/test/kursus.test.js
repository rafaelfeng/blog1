// Courses (docs/kursus.md): the pages and the database file belong together. The access rules
// themselves are tested on a real Postgres with supabase/uji-kursus.sql.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const R = require('../lib/kursus-ruang-templates');
const K = require('../lib/kursus-templates');

const AKAR = path.join(__dirname, '../..'), JS = path.join(AKAR, 'src/assets/js');
const baca = (f) => fs.readFileSync(path.join(AKAR, f), 'utf8');
const berkas = fs.readdirSync(JS).filter((f) => /kursus/.test(f)), skrip = Object.fromEntries(berkas.map((f) => [f, fs.readFileSync(path.join(JS, f), 'utf8')]));
const semua = Object.values(skrip).join('\n') + baca('src/assets/js/peran.js') + baca('src/assets/js/ruang-rangka.js') + ['lamaran', 'simulasi', 'konsol-jurnal'].map((f) => baca(`src/assets/js/${f}.js`)).join('\n');
const sql = baca('supabase/kursus.sql') + baca('supabase/alat-kursus.sql'), konsol = baca('supabase/konsol.sql');
const site = { title: 'Situs Uji', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, jual: { whatsapp: '628</script>', rekening: { bank: 'B', nomor: 1, nama: 'N' } } };

test('every function that a page calls exists in the SQL files with these parameters', () => {
  const punya = {};
  for (const m of (sql + konsol).matchAll(/create or replace function public\.((?:kelola_)?kursus\w*|(?!kelola_konsol)\w+)\(([^)]*)\)/g)) punya[m[1]] = m[2].split(',').map((p) => p.trim()).filter(Boolean).map((p) => ({ nama: p.split(/\s+/)[0], wajib: !/ default /.test(p) }));
  const dipanggil = new Set([...semua.matchAll(/'((?:(?:kelola_)?kursus|simulasi)(?:_[a-z]+)*)'/g)].map((m) => m[1]).filter((n) => /_/.test(n)));
  assert.ok(dipanggil.size > 55);
  for (const n of dipanggil) assert.ok(punya[n], `${n} is not in the SQL files`);
  for (const n of Object.keys(punya)) assert.ok(dipanggil.has(n), `no page uses ${n}`);
  for (const [, n, isi] of semua.matchAll(/(?:rpc|simpan|lakukan)\('((?:(?:kelola_)?kursus|simulasi)_\w+)', \{ (\w[^\n]*)/g)) {
    // the names before a colon on the first level of the object
    const nama = []; let dalam = 0, awal = true;
    for (let i = 0; i < isi.length && dalam >= 0; i++) {
      const c = isi[i];
      if (awal && !dalam) { const m = /^\s*(\w+):/.exec(isi.slice(i)); if (m) nama.push(m[1]); awal = false; }
      if ('{(['.includes(c)) dalam++; else if ('})]'.includes(c)) dalam--; else if (c === ',' && !dalam) awal = true;
    }
    for (const p of nama) assert.ok(punya[n].some((q) => q.nama === p), `${n}: unknown parameter ${p}`);
    for (const q of punya[n]) assert.ok(!q.wajib || nama.includes(q.nama), `${n}: ${q.nama} is missing`);
  }
});

test('the database file closes every table and pins the search path of every function', () => {
  const tabel = [...sql.matchAll(/create table if not exists situs\.(\w+)/g)].map((m) => m[1]);
  assert.ok(tabel.length >= 25);
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /create policy|grant (select|insert|update|delete)/i);
  for (const m of sql.matchAll(/create or replace function ([\w.]+)\([^]*?\bas \$\$/g)) assert.match(m[0], /set search_path = ''/, m[1]);
  for (const m of sql.matchAll(/create or replace function (public\.\w+)\([^]*?\bas \$\$/g)) assert.match(m[0], /security definer/, m[1]);
});

test('text of others never goes into a page uncleaned', () => {
  for (const [f, js] of Object.entries(skrip)) assert.doesNotMatch(js, /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/, `${f}: use KontesAlat.html or PBAman.isi`);
});

test('pages: each has its hook, its scripts exist, and settings cannot leave their script element', () => {
  const kerangka = baca('scripts/lib/kerangka.js'), umum = ['anggota', 'app', 'kelas'].map((n) => baca(`src/assets/js/${n}.js`)).join('\n');
  const daftar = R.halaman({ site });
  assert.equal(daftar.length, Object.keys(R.HALAMAN).length);
  for (const [file, html] of daftar) {
    const h = R.HALAMAN[file];
    assert.match(html, new RegExp(`<div ${h.kait}>`), file);
    for (const s of [...R.ALAT, ...h.skrip, ...(h.guru || [])]) { assert.ok(html.includes(`assets/js/${s}`), `${file}: ${s}`); if (s !== 'konteslib.js') assert.ok(fs.existsSync(path.join(JS, s)), s); }
    assert.ok(h.skrip.some((s) => skrip[s] && skrip[s].includes(`[${h.kait}]`)), `${file}: no script looks for ${h.kait}`);
    assert.ok(!kerangka.includes(h.kait) && !umum.includes(`[${h.kait}]`), h.kait);
    assert.ok(!html.includes('628</script>'), file);
  }
});

test('the list says "Segera hadir" until there is a class, and never invents one', () => {
  const html = K.kursusPage({ site });
  assert.match(html, /data-kursus-kosong hidden>[^]*Segera hadir/);
  assert.match(html, /data-kursus-ada hidden/);
  assert.match(html, /data-kursus-daftar/);
  assert.match(skrip['kursus.js'], /if \(!d\.length\) return buka\(false\);/);
  // without the server the page has no scripts and no links to pages that are not built
  const diam = K.kursusPage({ site: { ...site, server: null } });
  assert.doesNotMatch(diam, /data-kursus|saya\.html|kursus-alat/);
});

test('the frame: every entry of a menu has its part in the script of that page, and no role sees the header of the site', () => {
  const { MENU, PERAN } = require('../lib/kursus-bingkai'), html = Object.fromEntries(R.halaman({ site }));
  for (const p of PERAN) {
    const [, hal, isi] = MENU[p], js = R.HALAMAN[hal].skrip.map((s) => skrip[s]).join('\n'), layar = js.slice(js.indexOf('K.layar(akar, {'));
    for (const [id] of isi) assert.match(layar, new RegExp(`[{ ]'?${id}'?: \\[`), `${hal}#${id}`);
    if (p !== 'pengelola') assert.ok(html[hal].includes(`data-untuk="${p}"`), `${hal}: its own menu`); // the managers have the console (konsol.test.js)
    assert.ok(R.HALAMAN[hal].mode.includes(p));
  }
  for (const [f, h] of Object.entries(html)) { assert.doesNotMatch(h, /class="site-header|class="site-footer/, f); assert.match(h, /href="[./]*index\.html"/, `${f}: a way back to the site`); }
});

test('jadi-pengajar.html: a page of its own whose fields the script finds', () => {
  const { lamaranPage } = require('../lib/lamaran-templates'), html = lamaranPage({ site }), js = baca('src/assets/js/lamaran.js');
  assert.doesNotMatch(html, /class="topbar"|rk-rel|rk-umum/);
  for (const [, k] of js.matchAll(/\$\('\[(data-lm-[a-z]+)\]'\)/g)) assert.ok(html.includes(` ${k}`), k);
  const { PILIHAN, BAGIAN } = require('../lib/lamaran-templates'), rapi = /function situs\.rapi_lamaran[^]*?\$\$([^]*?)\$\$/.exec(sql)[1];
  for (const n of ['jenjang', 'bidang', 'lain', 'pengalaman', 'bio', ...['TEKS', 'BANYAK', 'SATU'].flatMap((v) => eval(new RegExp(`\\b${v} = (\\[[^\\]]*\\])`).exec(js)[1]))]) { assert.ok(html.includes(`name="${n}"`), n); assert.ok(html.includes(`data-isian="${n}"`), n); }
  // each question of the page is kept by the server, with the same choices and at least the same length
  for (const [, n] of rapi.matchAll(/'(\w+)', /g)) if (n !== 'kelas_nama' && !Object.values(PILIHAN).flat().includes(n)) assert.ok(html.includes(`name="${n}"`), `${n} is not in the form`);
  for (const x of Object.values(PILIHAN).flat()) assert.ok(rapi.includes(`'${x}'`), x);
  for (const [, n, m] of rapi.matchAll(/situs\.(?:teks|rapi)\(p ->> '(\w+)', (\d+)\)/g)) assert.equal(+new RegExp(`name="${n}"[^>]*maxlength="(\\d+)"`).exec(html)[1], +m, n);
  for (const [id] of BAGIAN) assert.ok(html.includes(`data-lm-bagian="${id}"`), id);
  // a visitor makes an account first: the form is hidden until the script has seen a session
  assert.match(baca('src/assets/css/lamaran.css'), /body:not\(\[data-tahap="tulis"\], \[data-tahap="ubah"\]\) \.lm-dua/);
  assert.doesNotMatch(js + baca('src/assets/js/lamaran-isi.js'), /innerHTML|insertAdjacentHTML/);
  // the longest answer still fits what the server keeps
  const panjang = (n) => +new RegExp(`name="${n}"[^>]*maxlength="(\\d+)"`).exec(html)[1];
  assert.ok(panjang('pengalaman') <= 3000);
  assert.ok(html.includes('assets/js/lamaran.js'));
});

test('the pages keep working while the database still has the first version of kursus.sql', () => {
  // the newer answers carry versi: 2; the parts that need them ask for it
  assert.match(sql, /'versi', 2/);
  for (const f of ['kursus-saya.js', 'kursus-ruang.js', 'kelola-kursus.js']) assert.match(skrip[f], /d\.versi/, f);
  assert.match(skrip['kursus.js'], /PGRST202/);
});

test('the font of the course area is there with its licence', () => {
  assert.ok(fs.statSync(path.join(AKAR, 'src/assets/font/gabarito-1.woff2')).size > 5000);
  assert.match(baca('src/assets/font/LICENSE-gabarito.txt'), /SIL OPEN FONT LICENSE/i);
});

test('ruang.html: the tools of the tutor are named only in the template, and pupils load none of them', () => {
  const html = Object.fromEntries(R.halaman({ site }))['kursus/ruang.html'], T = /<template data-skrip-guru>([^]*?)<\/template>/.exec(html);
  assert.ok(T, 'the template');
  for (const s of R.HALAMAN['kursus/ruang.html'].guru) assert.ok(T[1].includes(`assets/js/${s}`), s);
  assert.doesNotMatch(html.replace(T[0], ''), /kursus-guru/);
  assert.match(skrip['kursus-ruang.js'], /return murid\(\) \? null : skripGuru\(\)/);
  assert.doesNotMatch(skrip['kursus-ruang.js'], /kursus_(jurnal_simpan|materi_usul|drive_simpan|simulasi_usul)/);
});

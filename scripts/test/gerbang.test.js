// The manager's pages (scripts/lib/gerbang.js): closed for visitors and other accounts, in the page
// and on the server.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Anggota = require('../lib/anggota-templates');
const Diskusi = require('../lib/diskusi-templates');
const Sewa = require('../lib/sewa-templates');
const Kursus = require('../lib/kursus-ruang-templates');
const Konsol = require('../lib/konsol-templates');
const Bayar = require('../lib/bayar-templates');

const AKAR = path.join(__dirname, '../..');
const site = { title: 'Situs Uji', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, jual: {}, sewa: { paket: [] } };
const TUTUP = /<style>html:not\(\[data-gerbang=buka\]\)/;

test('every page for managers is closed until the server has answered', () => {
  const kursus = Object.fromEntries(Kursus.halaman({ site }));
  const halaman = { kelola: Anggota.kelolaPage({ site }), kontes: Anggota.kelolaKontesPage({ site }), diskusi: Diskusi.kelolaDiskusiPage({ site }), sewa: Sewa.kelolaSewaPage({ site }), kursus: kursus['kelola-kursus.html'], konsol: Konsol.konsolPage({ site }), bayar: Bayar.kelolaBayarPage({ site }) };
  for (const [n, html] of Object.entries(halaman)) {
    const kepala = html.slice(0, html.indexOf('</head>'));
    assert.match(kepala, TUTUP, n);
    assert.match(kepala, /PBGerbang\(""\)/, n);
    const [akun, gerbang, lain] = ['js/akun.js', 'js/gerbang.js', 'js/app.js'].map((s) => html.indexOf(s));
    assert.ok(akun > 0 && akun < gerbang && gerbang < lain, `${n}: gerbang.js comes right after akun.js`);
    // they stand in the console, not in the site
    assert.match(html, /<body data-khusus="pengelola" class="[^"]*\bkn\b/, n);
    assert.match(html, /data-kn-sisi/, n);
    assert.doesNotMatch(html, /class="(topbar|site-footer|crumbs)/, n);
  }
});

test('a new page whose address begins with kelola gets the gate too', () => {
  const build = ['build.js', 'lib/anggota-templates.js', 'lib/diskusi-templates.js', 'lib/sewa-templates.js', 'lib/kursus-ruang-templates.js'].map((f) => fs.readFileSync(path.join(AKAR, 'scripts', f), 'utf8')).join('\n');
  const nama = new Set([...build.matchAll(/(?:write\(|^\s*)'(kelola[\w-]*\.html)'/gm)].map((m) => m[1]));
  assert.deepEqual([...nama].sort(), ['kelola-bayar.html', 'kelola-diskusi.html', 'kelola-kontes.html', 'kelola-kursus.html', 'kelola-sewa.html', 'kelola.html'], 'add the page to the test above');
});

test('the course area: every room is for accounts only, those of tutors for tutors only', () => {
  for (const [file, html] of Kursus.halaman({ site })) {
    const mode = Kursus.HALAMAN[file].mode;
    assert.match(html, TUTUP, file);
    assert.match(html, new RegExp(`<body data-khusus="${mode.some((m) => m === 'murid' || m === 'wali') ? 'anggota' : mode.join(' ')}"`), file);
  }
  // only the list of classes and the page of one class are open to visitors
  const T = require('../lib/kursus-templates');
  for (const html of [T.kursusPage({ site }), T.kelasPage({ site })]) { assert.doesNotMatch(html, TUTUP); assert.doesNotMatch(html, /data-khusus|PBGerbang/); assert.match(html, /class="btn btn-ghost u-tamu" href="\.\.\/login\.html" data-login-return/); }
  // and the server gives a visitor nothing else (the grants themselves: supabase/uji-kursus.sql)
  const sql = fs.readFileSync(path.join(AKAR, 'supabase/kursus.sql'), 'utf8');
  assert.match(sql, /grant execute on function %s to %s', f\.fn, 'authenticated'\)/);
  assert.deepEqual(sql.match(/^.*to anon'.*$/gm).map((x) => /in \(([^)]*)\)/.exec(x)[1]), ["'kursus_daftar', 'kursus_info'"]);
  assert.doesNotMatch(Sewa.kontesPage(Anggota.kelolaKontesPage({ site, pengelola: false })), TUTUP);
  assert.doesNotMatch(Sewa.kontesPage(Anggota.kelolaKontesPage({ site, pengelola: false })), /konsol/, 'an organizer never sees the menu of the managers');
  assert.doesNotMatch(Anggota.koreksiPage({ site }), TUTUP);
});

// Pupils and visitors get no text about the work of tutors and managers, not even hidden in the file.
test('pages of pupils and visitors hold nothing of the rooms of tutors and managers', () => {
  const T = require('../lib/templates');
  const penuh = { ...site, kontes: true, hasBank: true, rencana: {}, langkah: { nama: 'Langkah demi Langkah', gratis: 1, untuk: ['kelas', 'buku'] }, author: 'A' };
  const DILARANG = /kelola[\w-]*\.html|mengajar\.html|koreksi\.html|editor\/index|Jadi pengajar|jadi-pengajar|kursus_lamar|Honor|Waktu luang|u-pengajar|u-pengelola|class="alat/;
  const halaman = [...Kursus.halaman({ site: penuh }).filter(([f]) => Kursus.HALAMAN[f].mode.some((m) => m === 'murid' || m === 'wali')), ['akun', Anggota.akunPage({ site: penuh, books: [] })], ['kursus', require('../lib/kursus-templates').kursusPage({ site: penuh })], ['biasa', T.layout({ site: penuh, rel: '', title: 'x', body: '' })]];
  assert.ok(halaman.length > 6);
  for (const [f, html] of halaman) assert.doesNotMatch(html, DILARANG, f);
  // the front page tells visitors, and only them, where to apply
  assert.match(T.layout({ site: penuh, rel: '', title: 'x', body: '', bodyClass: 'landing' }), /<li class="u-tamu"><a href="[^"]*jadi-pengajar\.html">/);
  // scripts that these pages always load
  for (const f of ['peran-awal', 'peran', 'ruang-rangka', 'app', 'anggota', 'kursus-saya']) assert.doesNotMatch(fs.readFileSync(path.join(AKAR, `src/assets/js/${f}.js`), 'utf8'), /jadi-pengajar|kursus_lamar|'Mengajar'|Lamar/, f);
});

test('alat-kerja.js: each link only for the role it belongs to, asked for only by accounts with such a job', () => {
  const Alat = require('../lib/alat-kerja'), penuh = { ...site, kontes: true, hasBank: true };
  const d = Alat.data(penuh);
  for (const [bagian, wadah] of [['bar', 'a'], ['akun', 'a'], ['kaki', 'li']]) for (const m of d[bagian].matchAll(/<a [^>]*href="([^"]+)"/g)) {
    const awal = d[bagian].slice(0, m.index + m[0].length), tanda = wadah === 'a' ? m[0] : awal.slice(awal.lastIndexOf('<li'));
    const u = (/class="u-(\w+)"/.exec(tanda) || [])[1];
    assert.ok(/kelola|konsol|editor/.test(m[1]) ? u === 'pengelola' : ['pelamar', 'pengajar', 'korektor', 'penyelenggara'].includes(u), `${bagian}: ${m[1]}`);
  }
  assert.deepEqual(Object.keys(d.menu), ['pengajar', 'pengelola']);
  new Function(Alat.isi(penuh)); // valid script
  assert.deepEqual(Alat.data({ ...penuh, kursus: null }).menu, {});
  const muat = require('../lib/kerangka').muatAlat(penuh, '../'), kode = /<script>([^]*)<\/script>$/.exec(muat)[1];
  for (const [level, n] of [['tamu', 0], ['masuk murid', 0], ['masuk pengajar alat', 1]]) {
    const tulis = [];
    new Function('document', kode)({ documentElement: { getAttribute: () => level }, write: (t) => tulis.push(t) });
    assert.equal(tulis.length, n, level);
    if (n) assert.equal(tulis[0], '<script src="../assets/js/alat-kerja.js"></script>');
  }
});

test('every kelola_ function on the server asks who is calling', () => {
  let n = 0;
  for (const f of ['skema.sql', 'diskusi.sql', 'forum.sql', 'kursus.sql', 'konsol.sql', 'bayar.sql']) {
    const sql = fs.readFileSync(path.join(AKAR, 'supabase', f), 'utf8');
    for (const m of sql.matchAll(/create or replace function public\.(kelola\w*)\([^]*?\$\$([^]*?)\$\$/g)) { n++; assert.match(m[2], /situs\.wajib_(pengelola|kelola|buat_kontes|periksa)\(/, `${f}: ${m[1]}`); }
    assert.match(sql, /revoke all on function %s from public, anon, authenticated/, f);
  }
  assert.ok(n >= 45, String(n));
});

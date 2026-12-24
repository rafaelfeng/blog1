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

const AKAR = path.join(__dirname, '../..');
const site = { title: 'Situs Uji', url: 'https://x.co', server: { url: 'https://x.co', kunci: 'k' }, kursus: { kelas: [] }, jual: {}, sewa: { paket: [] } };
const TUTUP = /<style>html:not\(\[data-gerbang=buka\]\)/;

test('every page for managers is closed until the server has answered', () => {
  const kursus = Object.fromEntries(Kursus.halaman({ site }));
  const halaman = { kelola: Anggota.kelolaPage({ site }), kontes: Anggota.kelolaKontesPage({ site }), diskusi: Diskusi.kelolaDiskusiPage({ site }), sewa: Sewa.kelolaSewaPage({ site }), kursus: kursus['kelola-kursus.html'], konsol: Konsol.konsolPage({ site }) };
  for (const [n, html] of Object.entries(halaman)) {
    const kepala = html.slice(0, html.indexOf('</head>'));
    assert.match(kepala, TUTUP, n);
    assert.match(kepala, /PBGerbang\(""\)/, n);
    const [akun, gerbang, lain] = ['js/akun.js', 'js/gerbang.js', 'js/app.js'].map((s) => html.indexOf(s));
    assert.ok(akun > 0 && akun < gerbang && gerbang < lain, `${n}: gerbang.js comes right after akun.js`);
    // they stand in the console, not in the site
    assert.match(html, /<body class="[^"]*\bkn\b/, n);
    assert.match(html, /data-kn-sisi/, n);
    assert.doesNotMatch(html, /class="(topbar|site-footer|crumbs)/, n);
  }
});

test('a new page whose address begins with kelola gets the gate too', () => {
  const build = ['build.js', 'lib/anggota-templates.js', 'lib/diskusi-templates.js', 'lib/sewa-templates.js', 'lib/kursus-ruang-templates.js'].map((f) => fs.readFileSync(path.join(AKAR, 'scripts', f), 'utf8')).join('\n');
  const nama = new Set([...build.matchAll(/(?:write\(|^\s*)'(kelola[\w-]*\.html)'/gm)].map((m) => m[1]));
  assert.deepEqual([...nama].sort(), ['kelola-diskusi.html', 'kelola-kontes.html', 'kelola-kursus.html', 'kelola-sewa.html', 'kelola.html'], 'add the page to the test above');
});

test('pages of pupils, tutors, parents and organizers stay open to them', () => {
  for (const [file, html] of Kursus.halaman({ site })) if (file !== 'kelola-kursus.html') assert.doesNotMatch(html, TUTUP, file);
  assert.doesNotMatch(Sewa.kontesPage(Anggota.kelolaKontesPage({ site, pengelola: false })), TUTUP);
  assert.doesNotMatch(Sewa.kontesPage(Anggota.kelolaKontesPage({ site, pengelola: false })), /konsol/, 'an organizer never sees the menu of the managers');
  assert.doesNotMatch(Anggota.koreksiPage({ site }), TUTUP);
});

test('every kelola_ function on the server asks who is calling', () => {
  let n = 0;
  for (const f of ['skema.sql', 'diskusi.sql', 'forum.sql', 'kursus.sql', 'konsol.sql']) {
    const sql = fs.readFileSync(path.join(AKAR, 'supabase', f), 'utf8');
    for (const m of sql.matchAll(/create or replace function public\.(kelola\w*)\([^]*?\$\$([^]*?)\$\$/g)) { n++; assert.match(m[2], /situs\.wajib_(pengelola|kelola|buat_kontes|periksa)\(/, `${f}: ${m[1]}`); }
    assert.match(sql, /revoke all on function %s from public, anon, authenticated/, f);
  }
  assert.ok(n >= 45, String(n));
});

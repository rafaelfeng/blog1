// Versions in the addresses of stylesheets and scripts: a new deploy never meets old files.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const versi = require('../lib/versi');

test('the address changes with the content, and only then', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'versi-'));
  fs.mkdirSync(path.join(dir, 'assets'));
  const css = path.join(dir, 'assets', 'a.css');
  const page = '<link rel="stylesheet" href="../assets/a.css"><a href="../assets/a.css">x</a><script src="https://x.test/b.js"></script>';
  const build = () => versi(dir)(page, 'bank/index.html');
  fs.writeFileSync(css, 'a{color:red}');
  const one = build();
  assert.match(one, /<link rel="stylesheet" href="\.\.\/assets\/a\.[0-9a-f]{10}\.css"><a href="\.\.\/assets\/a\.css">x<\/a><script src="https:\/\/x\.test\/b\.js">/);
  assert.strictEqual(build(), one);
  fs.writeFileSync(css, 'b{color:red}');
  assert.notStrictEqual(build(), one);
  fs.rmSync(css);
  const missing = [];
  assert.strictEqual(versi(dir, (m) => missing.push(m))(page, 'bank/index.html'), page);
  assert.deepStrictEqual(missing, ['bank/index.html: ../assets/a.css']);
  fs.rmSync(dir, { recursive: true });
});

test('an old page keeps its files after the next deploy, for a limited time', async () => {
  const { simpanLama } = require('../aset-lama');
  const page = '<link rel="stylesheet" href="assets/a.css">';
  const situs = (isi, hari) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'versi-'));
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'assets', 'a.css'), isi);
    const v = versi(dir);
    const nama = /href="([^"]+)"/.exec(v(page, 'index.html'))[1];
    v.simpan(hari);
    return { dir, nama };
  };
  const live = (dir) => async (url) => {
    const file = path.join(dir, url.pathname.replace('/blog/', ''));
    return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('', { status: 404 });
  };
  const alamat = 'https://x.test/blog/';
  const satu = situs('a{color:red}', '2027-01-01');
  const dua = situs('b{color:red}', '2027-01-05');
  const tiga = situs('c{color:red}', '2027-01-16');
  assert.strictEqual(await simpanLama({ dist: dua.dir, alamat, f: live(satu.dir), kini: new Date('2027-01-05') }), 1);
  assert.strictEqual(fs.readFileSync(path.join(dua.dir, satu.nama), 'utf8').trim(), 'a{color:red}');
  // two deploys later: the file of 1 January is gone, the one of 5 January stays
  assert.strictEqual(await simpanLama({ dist: tiga.dir, alamat, f: live(dua.dir), kini: new Date('2027-01-16') }), 1);
  assert.deepStrictEqual([satu, dua, tiga].map((x) => fs.existsSync(path.join(tiga.dir, x.nama))), [false, true, true]);
  // a file with other content than its name says is not taken
  fs.writeFileSync(path.join(dua.dir, dua.nama), 'x');
  const empat = situs('d{}', '2027-01-16'), pesan = [];
  assert.strictEqual(await simpanLama({ dist: empat.dir, alamat, f: live(dua.dir), kini: new Date('2027-01-16'), warn: (m) => pesan.push(m) }), 0);
  assert.strictEqual(pesan.length, 1);
  for (const x of [satu, dua, tiga, empat]) fs.rmSync(x.dir, { recursive: true });
});

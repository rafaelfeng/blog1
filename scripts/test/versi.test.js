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
  fs.writeFileSync(css, 'a{}');
  const one = build();
  assert.match(one, /<link rel="stylesheet" href="\.\.\/assets\/a\.css\?v=[0-9a-f]{10}"><a href="\.\.\/assets\/a\.css">x<\/a><script src="https:\/\/x\.test\/b\.js">/);
  assert.strictEqual(build(), one);
  fs.writeFileSync(css, 'b{}');
  assert.notStrictEqual(build(), one);
  fs.rmSync(css);
  const missing = [];
  assert.strictEqual(versi(dir, (m) => missing.push(m))(page, 'bank/index.html'), page);
  assert.deepStrictEqual(missing, ['bank/index.html: ../assets/a.css']);
  fs.rmSync(dir, { recursive: true });
});

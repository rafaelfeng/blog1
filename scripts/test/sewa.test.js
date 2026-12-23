'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const Sewa = require('../lib/sewa-templates');
const Server = require('../lib/server');

const paket = { kecil: { nama: 'Kecil', harga: 0, kontes: 1, peserta: 50, hari: 30, foto: 40 } };
const site = (sewa) => ({ title: 'T', server: { url: 'https://a.supabase.co', kunci: 'x', kelasBaru: 0 }, sewa });

test('plans: off without a server, wrong numbers stop the build', () => {
  assert.strictEqual(Sewa.config({ sewa: { paket } }), null);
  assert.strictEqual(Sewa.config(site(undefined)), null);
  assert.strictEqual(Sewa.config(site({ aktif: false, paket })), null);
  assert.deepStrictEqual(Sewa.config(site({ paket })).paket, [{ kode: 'kecil', ...paket.kecil }]);
  assert.throws(() => Sewa.config(site({ paket: { kecil: { ...paket.kecil, peserta: 'banyak' } } })), /peserta/);
  assert.throws(() => Sewa.config(site({ paket: {} })), /plan/);
});
test('the deploy sends the plans to the database', () => {
  const s = site({ paket }); s.sewa = Sewa.config(s);
  assert.strictEqual(Server.dataSinkron({ site: s, kontes: [] }).pengaturan.sewa[0].peserta, 50);
});
test('HTML of a contest never goes into a page uncleaned', () => {
  const dir = path.join(__dirname, '..', '..', 'src', 'assets', 'js');
  for (const f of fs.readdirSync(dir).filter((x) => /kontes|periksa|koreksi/.test(x))) {
    const js = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.doesNotMatch(js, /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/, `${f}: use PBAman.isi(element, html), see docs/rental.md`);
  }
});

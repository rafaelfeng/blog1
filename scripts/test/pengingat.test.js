'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { isiSurel } = require('../lib/surel');
const { jalankan } = require('../pengingat');
const Server = require('../lib/server');
const { diskusi, tombolLapor, pengaturanSurel } = require('../lib/diskusi-templates');

const o = { dasar: 'https://situs.test/', situs: 'Bank Soal', sekarang: Date.parse('2027-01-10T01:00:00Z') };
const harian = { id: 'u1', jenis: 'harian', kunci: '2027-01-10', nama: 'Budi <b> Santoso', email: 'budi@contoh.id', token: 'abc', isi: { tanggal: '2027-01-10', id: 'osk-2020-1', judul: 'OSK "2020" <1>', tingkat: 3, pekan: null } };
const kontes = { ...harian, id: 'u2', jenis: 'kontes', kunci: 'uji:segera', isi: { slug: 'uji', nama: 'Kontes Uji', asal: 'kelola', mulai: Date.parse('2027-01-10T02:00:00Z'), selesai: Date.parse('2027-01-10T05:00:00Z'), durasi: 90 } };

test('daily problem: link, unsubscribe link, nothing of the data becomes HTML', () => {
  const s = isiSurel(harian, o);
  for (const isi of [s.html.replace(/&amp;/g, '&'), s.text]) {
    assert.ok(isi.includes('https://situs.test/bank/osk-2020-1/index.html'));
    assert.ok(isi.includes('https://situs.test/berhenti.html?j=harian&t=abc'));
  }
  assert.doesNotMatch(s.html, /<1>|Budi <b>/);
  assert.doesNotMatch(s.text, /pekan/);
  assert.match(isiSurel({ ...harian, isi: { ...harian.isi, pekan: { id: 'x', judul: 'IMO 1', tingkat: 9 } } }, o).text, /pekan ini.*IMO 1/);
});
test('contest: time in WIB and the right page for both kinds of contest', () => {
  const s = isiSurel(kontes, o);
  assert.match(s.text, /Minggu, 10 Januari 2027 pukul 09.00 WIB, sekitar 1 jam lagi/);
  assert.match(s.text, /kontes\/ikut\/index\.html\?k=uji/);
  assert.match(isiSurel({ ...kontes, isi: { ...kontes.isi, asal: 'repo' } }, o).text, /situs\.test\/kontes\/uji\/index\.html/);
});

async function uji(antre, jawab) {
  const masuk = [], hasil = [], log = [];
  const s = http.createServer((q, r) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { const j = JSON.parse(b); masuk.push(j); const [kode, isi] = jawab(j); r.writeHead(kode); r.end(isi); }); });
  await new Promise((ya) => { s.listen(0, ya); });
  const site = { title: 'Bank Soal', url: 'https://situs.test', server: { url: 'https://abc.supabase.co', kunci: 'sb_publishable_x' } };
  let galat = null;
  await jalankan({ site, kunci: 'k', pengirim: 'dari@contoh.id', alamat: `http://localhost:${s.address().port}`, log: (t) => log.push(t),
    panggil: async (url, nama, isi) => { if (nama === 'surel_antrian') return structuredClone(antre); hasil.push(...isi.data); return null; } }).catch((e) => { galat = e; });
  s.close();
  return { masuk, hasil: hasil.map((x) => x.hasil), log: log.join('\n'), galat };
}
test('sender: one bad address does not stop the others, and the log has no address', async () => {
  const r = await uji([harian, { ...kontes, email: 'rusak@contoh.id' }], (j) => (j.to[0].email === 'rusak@contoh.id' ? [400, '{"message":"rusak@contoh.id is not valid"}'] : [201, '{}']));
  assert.deepStrictEqual(r.hasil, ['terkirim', 'gagal']);
  assert.strictEqual(r.galat, null);
  assert.doesNotMatch(r.log, /contoh\.id/);
  assert.match(r.masuk[0].headers['List-Unsubscribe'], /^<https:\/\/situs\.test\/berhenti\.html/);
});
test('sender: a refused key stops the run and everything stays for the next one', async () => {
  const r = await uji(Array.from({ length: 12 }, (_, i) => ({ ...harian, id: `u${i}` })), () => [401, '{"message":"Key not found"}']);
  assert.deepStrictEqual(r.hasil, Array(12).fill('lepas'));
  assert.strictEqual(r.masuk.length, 5);
  assert.match(r.galat.message, /Key not found/);
});

test('pages: nothing without a server, reminders only once emails can be sent', () => {
  const site = (server) => ({ title: 'T', server: Server.config({ server }) });
  assert.strictEqual(diskusi({ site: site({}), rel: '', id: 'x' }) + tombolLapor(site({})) + pengaturanSurel(site({})), '');
  const ada = { url: 'https://abc.supabase.co', kunci: 'sb_publishable_x' };
  assert.match(diskusi({ site: site(ada), rel: '', id: 'x' }), /data-diskusi="x"/);
  assert.strictEqual(pengaturanSurel(site(ada)), '');
  assert.match(pengaturanSurel(site({ ...ada, pengingat: true })), /data-pengingat/);
});
test('the deploy sends the daily problem along', () => {
  const p = (label, tingkat) => ({ meta: { sumber: { label } }, klas: { tingkat } });
  const byId = new Map([['a', p('OSK 1', 3)], ['b', p('IMO 1', 9)]]);
  const s = (pekan) => ({ server: { kelasBaru: 0 }, harian: { byId, now: { hari: { tanggal: '2027-01-11', id: 'a' }, pekan } } });
  const d = (pekan) => Server.dataSinkron({ site: s(pekan), kontes: [] }).pengaturan.soal_harian;
  assert.deepStrictEqual(d({ tanggal: '2027-01-11', id: 'b' }), { tanggal: '2027-01-11', id: 'a', judul: 'OSK 1', tingkat: 3, pekan: { id: 'b', judul: 'IMO 1', tingkat: 9 } });
  assert.strictEqual(d({ tanggal: '2027-01-04', id: 'b' }).pekan, null);
});

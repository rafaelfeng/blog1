// Bots: robots.txt and the pages that search engines may list
const test = require('node:test');
const assert = require('node:assert');
const Bot = require('../lib/bot');

const books = [{ slug: 'osn-sma', parts: [{ chapters: [{ slug: 'gratis', paid: false }, { slug: 'bayar', paid: true }] }] }];
const umum = (rel) => Bot.halamanUmum(rel, books);

test('public pages can be found, all others stay out of search engines', () => {
  for (const p of ['index.html', 'buku.html', 'beli.html', 'beli-osn-sma.html', 'koleksi/index.html', 'koleksi/imso/index.html', 'bank/index.html',
    'bank/imso-2010/index.html', 'soal-harian/index.html', 'kontes/index.html', 'kelas-olimpiade.html', 'osn-sma/index.html',
    'osn-sma/gratis/index.html', 'osn-sma/gratis/materi.html', 'osn-sma/gratis/1/index.html']) assert.ok(umum(p), p);
  for (const p of ['kelola.html', 'kelola-kontes.html', 'akun.html', 'belajar.html', 'login.html', 'forum/index.html', 'editor/index.html',
    'kontes/peringkat.html', 'kontes/saya.html', 'kontes/uji/index.html', 'kontes/uji/ruang.html', 'kursus/index.html', 'kursus/kelas.html', 'kursus/saya.html', 'kursus/ruang.html',
    'bank/imso-2010/cetak.html', 'bank/imso-2010-1/soal.html', 'osn-sma/latihan.html', 'osn-sma/print/gratis.html', 'osn-sma/gratis/1/print.html',
    'osn-sma/bayar/index.html', 'osn-sma/bayar/materi.html', 'osn-sma/bayar/1/index.html', 'halaman-baru.html']) assert.ok(!umum(p), p);
});

test('the robots tag follows the page and the setting', () => {
  const html = '<head><meta name="robots" content="noai, noimageai"></head>';
  assert.strictEqual(Bot.tandai(html, 'index.html', { cari: true, books }), html);
  assert.match(Bot.tandai(html, 'akun.html', { cari: true, books }), /content="noindex, /);
  assert.match(Bot.tandai(html, 'index.html', { cari: false, books }), /content="noindex, /);
  assert.ok(Bot.config({}).cari);
  assert.ok(!Bot.config({ bot: { mesin_pencari: false } }).cari);
});

test('robots.txt refuses every bot except the search engines and link previews', () => {
  const groups = Bot.robotsTxt().split('\n\n').slice(1);
  const of = (bot) => groups.find((g) => g.split('\n').includes(`User-agent: ${bot}`));
  for (const b of ['*', 'GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'AhrefsBot']) assert.match(of(b), /^Disallow: \/$/m, b);
  for (const b of ['Googlebot', 'Bingbot', 'WhatsApp']) assert.doesNotMatch(of(b), /^Disallow: \/$/m, b);
});

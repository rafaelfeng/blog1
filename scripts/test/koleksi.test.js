// Contest collections: grouping by country, school levels, and no answer form in the bank.
const test = require('node:test');
const assert = require('node:assert');
const K = require('../lib/koleksi-templates');
const P = require('../lib/bank-paket');

const reg = [
  { kode: 'OMITS ITS', nama: 'OMITS', negara: 'Indonesia', jenjang: ['SD', 'SMP', 'SMA'] },
  { kode: 'XMO', nama: 'X Olympiad', negara: 'Atlantis', jenjang: 'SMA' },
];
const problem = (id, extra = {}) => ({
  meta: { id, sumber: { label: id, nomor: '1', atribusi: 'a', lisensi: 'l' } }, pageId: `bank-${id}`, answerHash: 'abc', hintsHtml: [], statementHtml: '<p>soal</p>', englishHtml: '',
  klas: { tingkat: 3, bintang: 2, topik: ['al.fungsi'], jenis: 'isian', negara: 'Indonesia' }, ...extra,
});
const set = (k, y, jenjang, extra = {}) => ({ key: `${k}-${y}-${jenjang}`, k, y, r: 'Final', jenjang, jenjangNama: jenjang === 'SMA' ? '' : jenjang, list: [problem(`${k}${y}${jenjang}`.replace(/\W/g, ''))], ...extra });
const kol = { kelompok: [{ id: 'id', nama: 'Indonesia', negara: ['Indonesia'], kontes: [{ kode: 'KTOM', ket: 'x' }, { kode: 'OMITS ITS', ket: 'y' }] }, { id: 'lain', nama: 'Lain', negara: ['*'], kontes: [] }] };
const site = { title: 'S' };

test('competitions with problems come first; unlisted ones go to the group of their country', () => {
  const list = K.contests([set('OMITS ITS', 2021, 'SMP'), set('OMITS ITS', 2021, 'SMA'), set('XMO', 2020, 'SMA')], reg);
  assert.deepStrictEqual(list.map((c) => [c.kode, c.soal, c.punya.join()]), [['OMITS ITS', 2, 'SMP,SMA'], ['XMO', 1, 'SMA']]);
  const g = K.groups(kol, list);
  assert.deepStrictEqual(g.map((x) => x.isi.map((i) => i.kode)), [['OMITS ITS', 'KTOM'], ['XMO']]);
});

test('a competition page shows SMP before SMA and names the empty level', () => {
  const [c] = K.contests([set('OMITS ITS', 2021, 'SMA'), set('OMITS ITS', 2021, 'SMP')], reg);
  const html = K.contestPage({ site, contest: c });
  assert.ok(html.indexOf('id="smp"') > 0 && html.indexOf('id="smp"') < html.indexOf('id="sma"'));
  assert.match(html, /juga diadakan untuk jenjang SD\./);
});

test('a paper has no answer form, and its title names a level that is not the usual one', () => {
  const s = set('OMITS ITS', 2021, 'SMP');
  const html = P.paketPage({ site, set: s, comp: reg[0], tax: { bidang: [] } });
  assert.doesNotMatch(html, /<form|type="submit"|Periksa/);
  assert.match(html, /OMITS 2021 SMP Final/);
});

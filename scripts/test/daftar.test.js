// The packed list of problems (bank/daftar.json) says the same as the list it was made from.
const test = require('node:test');
const assert = require('node:assert');
const D = require('../../src/assets/js/daftar');

const d = (o) => ({ id: `${o.p}-1`, l: 'OSN 2020/1', b: 'al', t: ['al.fungsi'], g: 3, s: 1, n: 'Indonesia', k: 'OSN', y: 2020, j: 'isian', bh: 'id', r: '', jj: 'SMA', o: 0, en: 0, a: 0, h: 0, p: 'osn-2020', ...o });
const items = [
  d({ p: 'osn-2020', at: 'Panitia', li: 'izin', u: 'https://x.test' }),
  d({ p: 'osn-2020', id: 'osn-2020-2', l: 'OSN 2020/2', o: 1, a: 1, ah: 'abc', t: [] }),
  d({ p: 'tanpa-tahun', id: 'lain', l: 'Tanpa garis miring', y: '', k: '' }),
];

test('pack and unpack', () => {
  const back = D.buka(JSON.parse(JSON.stringify(D.kemas(items))));
  assert.deepStrictEqual(back, items);
});

test('default order: newest first, then competition, round and number', () => {
  const x = [d({ p: 'b', k: 'B', y: 2021, o: 1 }), d({ p: 'a', k: 'A', y: 2019 }), d({ p: 'b', k: 'B', y: 2021, o: 0 }), d({ p: 'n', y: '' }), d({ p: 'c', k: 'A', y: 2021 })];
  assert.deepStrictEqual(D.urut(x).map((i) => [i.p, i.o]), [['c', 0], ['b', 0], ['b', 1], ['a', 0], ['n', 0]]);
});

// Translation: what counts as a reference, the safety check, and a whole run with a mock model.
const test = require('node:test');
const assert = require('node:assert');
const T = require('../lib/terjemah');

const en = 'Find the area of the square with side length $5$ and vertices $A, B$ in the $3$ by $4$ grid.\n\\choices{$25$}{None of these}';
const id = 'Tentukan luas persegi dengan panjang sisi $5$ dan titik sudut $A, B$ pada petak $3$ kali $4$.\n\\choices{$25$}{Tidak ada yang benar}';

test('check accepts a faithful translation, also with formulas in another order', () => {
  assert.equal(T.check(en, id), '');
  assert.equal(T.check('If $x > 0$, find all $y$ with $y = x$.', 'Tentukan semua $y$ dengan $y=x$ jika $x > 0$.'), '');
  assert.equal(T.check('$f(x) = 1 \\text{ if } x > 0$ is given.', '$f(x) = 1 \\text{ jika } x > 0$ diberikan.'), '');
});

test('check refuses changed formulas, numbers, figures and commands, and untranslated text', () => {
  assert.match(T.check(en, id.replace('$5$', '$6$')), /rumus berubah/);
  assert.match(T.check('There are 12 red balls and 3 blue balls.', 'Ada 12 bola merah dan 4 bola biru.'), /angka berubah/);
  assert.match(T.check(en, id.replace(/\\choices.*/, '')), /berubah/);
  assert.match(T.check('See the figure. \\begin{tikzpicture}\\draw (0,0);\\end{tikzpicture}', 'Lihat gambar.'), /gambar berubah/);
  assert.match(T.check(en, en), /tidak diterjemahkan/);
  assert.match(T.check(en, id + '}'), /kurung/);
  assert.match(T.check(en, ''), /kosong/);
});

test('only human or corrected translations are references', () => {
  const p = (meta, statement = id) => ({ meta, statement, english: en });
  const mesin = { oleh: 'mesin', jejak: T.mark(id) };
  assert.equal(T.status(p({})), 'orang');
  assert.equal(T.status(p({ terjemahan: mesin })), 'mesin');
  assert.equal(T.status(p({ terjemahan: mesin }, id.replace('petak', 'kisi'))), 'diperbaiki');
  assert.equal(T.status(p({ terjemahan: { ...mesin, diperiksa: true } })), 'diperiksa');
  assert.deepEqual(T.pairs([p({ id: 'a', terjemahan: mesin }), p({ id: 'b' })], '/tidak/ada').map((x) => x.dari), ['b']);
});

test('a run: known text is copied, references are sent, a wrong answer is asked again, quota stops it', async () => {
  const memory = [{ en, id }, { en: 'A bag has red marbles.', id: 'Sebuah kantong berisi kelereng merah.' }];
  const seen = [];
  const answers = [
    '```\n=== p1\nTentukan luas persegi dengan panjang sisi $8$.\n=== p2\nHitung peluangnya jika $n=3$.\n```',
    '=== p1\nTentukan luas persegi dengan panjang sisi $7$.',
  ];
  const ask = async (text) => { seen.push(text); return answers.shift(); };
  const saved = [];
  const list = [{ id: 'p0', en }, { id: 'p1', en: 'Find the area of the square with side length $7$.' }, { id: 'p2', en: 'Find the probability if $n = 3$.' }];
  const r = await T.translate(list, { ask, memory, glos: { probability: 'peluang' }, ganda: { square: 'persegi atau kuadrat' }, onBatch: (m) => saved.push(...m.keys()) });
  assert.deepEqual([...r.hasil.keys()].sort(), ['p0', 'p1', 'p2']);
  assert.deepEqual(saved, ['p0', 'p2', 'p1']);
  assert.equal(r.gagal.size, 0);
  assert.match(seen[0], /Tentukan luas persegi dengan panjang sisi \$5\$/);
  assert.match(seen[0], /probability = peluang/);
  assert.match(seen[0], /square = persegi atau kuadrat/);
  assert.match(seen[1], /ditolak: rumus berubah/);

  let n = 0;
  const stop = await T.translate(list.slice(1), { size: 1, memory: [], ask: async () => { n++; throw new Error('Gemini: semua model sudah habis kuotanya hari ini'); } });
  assert.ok(stop.habis && n === 1 && stop.hasil.size === 0);
});

test('pictures leave the request and come back in the answer', () => {
  const fig = '\\begin{tikzpicture}\\draw (0,0) -- (1,1);\\end{tikzpicture}';
  const batch = [{ id: 'g1', en: `Look at this. ${fig}` }];
  assert.ok(!T.prompt(batch).includes('tikzpicture'));
  assert.equal(T.readAnswer('=== g1\nPerhatikan ini. [[GAMBAR 1]]', batch).get('g1'), `Perhatikan ini. ${fig}`);
});

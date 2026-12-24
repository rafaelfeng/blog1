'use strict';
// Bundle files ("% === Soal N | Topik | Sumber | Tipe ==="): scripts/lib/intake.js fromBundle
const test = require('node:test');
const assert = require('node:assert');
const Intake = require('../lib/intake');
const Bank = require('../lib/bank');
const { loadRules } = require('../bank');
const { katexErrors } = require('../intake');

const kepala = (judul, item) => `% Judul  : ${judul}\n% Bundle : Contoh\n% Set ID : contoh-1\n% Sumber : Soal & pembahasan — https://example.org/${judul.replace(/ /g, '_')}\n% Item   : ${item}\n%=====================\n\n`;
const soal = (n, sumber, o = {}) => `% === Soal ${n} | Topik: ${o.topik || 'aljabar'} | Sumber: ${sumber} | Tipe: mcq ===
${o.isi || `Jika $x + ${n} \\leq 10$, nilai terbesar $x$ adalah`}
${o.opsi || '(A) $1$\n(B) $2$\n(C) $3$\n(D) $4$\n(E) $5$'}
${o.images ? '% images: /uploads/diagrams/a.png\n' : ''}% Kunci: ${o.kunci === undefined ? 'C' : o.kunci}
% --- solution ---
${o.solusi || `Pembahasan lengkap: [AoPS Problem ${n}](https://example.org/index.php?title=X/Problem_${n})`}

`;
const GAMBAR = 'Titik $A$ dan $B$ pada gambar. Panjang $AB$ adalah\n\n% \\begin{tikzpicture}[scale=2]\n% \\draw (A)--(B)--(C)--(D);\n% \\end{tikzpicture}';
const baca = (t) => Intake.convert({ name: 'a.txt', text: t });

test('each block is one problem with options, key, link and field', () => {
  const r = baca(kepala('AHSME 1983', 2) + soal(1, 'AHSME 1983') + soal(2, 'AHSME 1983', { topik: 'teori-bilangan', kunci: 'E' }));
  assert.deepStrictEqual(r.problems.map((p) => [p.nomor, p.answer, p.bidang]), [['1', 'C', 'al'], ['2', 'E', 'tb']]);
  const p = r.problems[0];
  assert.match(p.statement, /^Jika \$x \+ 1 \\le 10\$, nilai terbesar \$x\$ adalah\n\n\\choices\{\$1\$\}\{\$2\$\}\{\$3\$\}\{\$4\$\}\{\$5\$\}$/);
  assert.strictEqual(p.diskusi, 'https://example.org/index.php?title=X/Problem_1');
  assert.strictEqual(p.solution, '');
  assert.deepStrictEqual(p.flags, []);
});

test('a commented picture becomes the picture; one that is missing is flagged', () => {
  const [a, b] = baca(soal(1, 'AHSME 1983', { isi: GAMBAR, images: true }) + soal(2, 'AHSME 1983', { images: true })).problems;
  assert.match(a.statement, /\\begin\{center\}\n\\begin\{tikzpicture\}\[scale=2\]\n\\draw \(A\)--\(B\)--\(C\)--\(D\);\n\\end\{tikzpicture\}\n\\end\{center\}\n\n\\choices/);
  assert.deepStrictEqual(a.flags, []);
  assert.deepStrictEqual(b.flags, ['gambar']);
});

test('options on one line, a missing key, a real solution, KaTeX', () => {
  const [a, b, c] = baca(soal(1, 'X 1983', { opsi: '(A) $f(A)$ (B) $2$ (C) $3$\n(D) $4$ (E) $\\mbox{tak ada}$' }) + soal(2, 'X 1983', { kunci: '' }) +
    soal(3, 'X 1983', { isi: 'Harga $\\textdollar 4.00$ adalah', solusi: 'Karena $1+2=3$.\nPembahasan lengkap: [P](https://example.org/a_(b))' })).problems;
  assert.match(a.statement, /\\choices\{\$f\(A\)\$\}\{\$2\$\}\{\$3\$\}\{\$4\$\}\{\$\\text\{tak ada\}\$\}$/);
  assert.deepStrictEqual(b.flags, ['pilihan']);
  assert.strictEqual(c.solution, 'Karena $1+2=3$.');
  assert.strictEqual(c.diskusi, 'https://example.org/a_(b)');
  for (const p of [a, b, c]) assert.deepStrictEqual(katexErrors(p), []);
});

test('the source gives competition, year and round; several files in one paste', () => {
  const reg = loadRules().reg;
  const t = kepala('AHSME 1983', 3) + soal(1, 'AHSME 1983') + soal(2, 'AHSME 1983') + kepala('AIME 1990 II', 1) + soal(1, 'AIME 1990 II') + kepala('AJHSME 1985', 1) + soal(1, 'AJHSME 1985');
  const parts = Intake.splitContests('tempel.txt', t, { reg });
  assert.deepStrictEqual(parts.map((p) => [p.sheet.kompetisi, p.sheet.tahun, p.sheet.babak]), [['AHSME', 1983, undefined], ['AIME', 1990, 'II'], ['AJHSME', 1985, undefined]]);
  assert.deepStrictEqual(parts.map((p) => Intake.convertPart(p).problems.length), [2, 1, 1]);
  assert.ok(Intake.convertPart(parts[0]).notes.some((n) => /menyebut 3 soal, terbaca 2/.test(n)));
  // a problem that starts with a year is no title
  const g = Intake.guessSheet('AHSME_1983.txt', kepala('AHSME 1983', 1) + soal(1, 'AHSME 1983', { isi: 'Digit ke-2013 dari $N$ adalah' }), { reg });
  assert.strictEqual(g.tahun, 1983);
  assert.strictEqual(g.atribusi, 'AHSME 1983');
});

test('the field of the file limits the topic; drafts keep it', () => {
  const { tax, reg } = loadRules();
  const res = baca(soal(1, 'AHSME 1983', { topik: 'geometri' }) + soal(2, 'AHSME 1983', { isi: 'Simplify $\\sin x \\cos y$ and find the value of the sum that is' }));
  const d = Intake.makeDrafts([res], { kompetisi: 'AHSME', tahun: 1983, atribusi: 'AHSME 1983' }, { batch: 'b', today: '2026-01-01', existing: [], slug: Bank.slug });
  assert.deepStrictEqual(d.map((x) => x.meta.id), ['ahsme-1983-1', 'ahsme-1983-2']);
  assert.strictEqual(Bank.parseFile(Bank.serializeFile(d[0])).meta.sumber.bidang, 'ge');
  assert.strictEqual(Bank.effective(d[0], tax, reg).bidang, 'ge');
  assert.deepStrictEqual(Bank.effective(d[1], tax, reg).topik, ['ge.trigonometri']);
});

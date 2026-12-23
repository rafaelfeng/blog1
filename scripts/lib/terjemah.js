// English -> Indonesian translation of problems that learns from the translations we already have.
// The command is scripts/terjemah.js; the only network call is Gemini (scripts/lib/gemini.js).
//
// What a request carries, besides the problems themselves:
//   - reference pairs: English/Indonesian problems most alike the new ones, taken from
//       content/bank/terjemahan/referensi/*.tex   pairs added by hand or uploaded
//       bank problems that have both languages    (machine translations only after a person
//                                                  corrected or approved them)
//   - style examples: Indonesian problems on the same subject from the book
//   - glossary terms that occur in the text (content/bank/terjemahan/glosarium.yml)
// Every correction made in the editor therefore becomes a reference for the next run.
//
// An answer is used only when its formulas, numbers, pictures and layout commands are exactly
// those of the original (check()); otherwise it is asked once more, and then left in English.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Bank = require('./bank');

const FIG = /\\begin\{(tikzpicture|asy)\}[\s\S]*?\\end\{\1\}/g;
const MATH = /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\\begin\{(align\*?|equation\*?|gather\*?)\}[\s\S]+?\\end\{\1\}|(?<!\\)\$(?:\\.|[^$\\])+\$/g;

const mark = (text) => crypto.createHash('sha256').update(String(text || '').replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 12);

// ------------------------------------------------------------------ what counts as a reference
// meta.terjemahan = { oleh: 'mesin', jejak: <mark of the machine's text>, diperiksa: true? }
function status(p) {
  const t = p.meta && p.meta.terjemahan;
  if (!String(p.english || '').trim()) return 'tidak ada';
  if (!t || t.oleh !== 'mesin') return 'orang';
  if (t.diperiksa) return 'diperiksa';
  return t.jejak === mark(p.statement) ? 'mesin' : 'diperbaiki';
}
const isReference = (p) => ['orang', 'diperiksa', 'diperbaiki'].includes(status(p));

// referensi/*.tex: any number of \begin{problem} (Indonesian) + \begin{problem-en} after each other
function readPairs(text, nama = '') {
  const out = [];
  const re = /\\begin\{problem\}([\s\S]*?)\\end\{problem\}\s*\\begin\{problem-en\}([\s\S]*?)\\end\{problem-en\}/g;
  for (let m; (m = re.exec(text));) out.push({ id: m[1].trim(), en: m[2].trim(), dari: nama });
  return out;
}
function pairs(problems, dir) {
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.tex')).sort() : [];
  return files.flatMap((f) => readPairs(fs.readFileSync(path.join(dir, f), 'utf8'), f))
    .concat(problems.filter(isReference).map((p) => ({ id: p.statement, en: p.english, dari: p.meta.id })));
}

// ------------------------------------------------------------------ finding similar text
// words weighted by rarity; English and Indonesian meet through the glossary
function finder(docs, glos) {
  const g = Bank.glossaryIndex(glos);
  const df = new Map();
  const sets = docs.map((d) => Bank.features(d.text, g));
  sets.forEach((s) => s.forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = (w) => Math.log(1 + docs.length / (df.get(w) || docs.length));
  const post = new Map();
  const norm = sets.map((s, i) => {
    s.forEach((w) => { if (!post.has(w)) post.set(w, []); post.get(w).push(i); });
    return Math.sqrt(s.reduce((n, w) => n + idf(w) ** 2, 0)) || 1;
  });
  return (text, n) => {
    const score = new Map();
    Bank.features(text, g).forEach((w) => (post.get(w) || []).forEach((i) => score.set(i, (score.get(i) || 0) + idf(w) ** 2)));
    return [...score].map(([i, s]) => [s / norm[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, n).map(([, i]) => docs[i]);
  };
}

// ganda = words with more than one meaning (makna-ganda.yml): all choices, not the glossary's one
function glossaryFor(text, glos, ganda = {}) {
  const t = ` ${String(text).replace(MATH, ' ').replace(FIG, ' ').toLowerCase()} `;
  return Object.entries({ ...glos, ...ganda }).filter(([en]) => new RegExp(`(^|[^a-z])${en.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(e?s)?(?![a-z])`).test(t));
}

// ------------------------------------------------------------------ is the answer the same problem?
const count = (list) => { const m = new Map(); list.forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return m; };
function difference(a, b) {
  const A = count(a), B = count(b);
  return [...new Set([...a, ...b])].filter((k) => (A.get(k) || 0) !== (B.get(k) || 0));
}
// formulas without spaces; words inside \text{} may be translated
const formula = (m) => m.replace(/\\(text|textup|textit|textbf|mbox|mathrm)\s*\{[^{}]*\}/g, (x) => (/\\mathrm/.test(x) ? x : '\\text{}')).replace(/^\$\$?|\$\$?$/g, '').replace(/^\\[[(]|\\[\])]$/g, '').replace(/\s+/g, '');
function parts(src) {
  const math = [];
  const figures = [];
  let t = String(src).replace(FIG, (m) => { figures.push(m.replace(/\s+/g, '')); return ' '; });
  t = t.replace(MATH, (m) => { math.push(formula(m)); return ' '; });
  return {
    math, figures, words: t,
    perintah: (t.match(/\\(?:begin|end)\{[^}]*\}|\\includegraphics(?:\[[^\]]*\])?\{[^}]*\}|\\[a-zA-Z]+|\\./g) || []).filter((c) => !/^\\[,;:! ]$/.test(c)),
    angka: t.replace(/\\includegraphics(\[[^\]]*\])?\{[^}]*\}/g, ' ').match(/\d+(?:[.,:/]\d+)*/g) || [],
  };
}
// '' = fine, otherwise the reason (also sent back to the model)
function check(en, id) {
  if (!String(id || '').trim()) return 'terjemahan kosong';
  if (!Bank.balanced(id)) return 'kurung kurawal tidak seimbang';
  const a = parts(en), b = parts(id);
  if (/(?<!\\)\$/.test(b.words) && !/(?<!\\)\$/.test(a.words)) return 'tanda $ tidak berpasangan';
  for (const [k, nama] of [['math', 'rumus'], ['figures', 'gambar'], ['perintah', 'perintah LaTeX'], ['angka', 'angka']]) {
    const d = difference(a[k], b[k]);
    if (d.length) return `${nama} berubah: ${d.slice(0, 4).join('  ')}`.slice(0, 300);
  }
  const plain = (s) => s.words.toLowerCase().replace(/\\[a-z]+/g, ' ').match(/[a-z]{2,}/g) || [];
  const wa = plain(a), wb = plain(b);
  if (wa.length > 5 && wa.join(' ') === wb.join(' ')) return 'teks tidak diterjemahkan';
  if (wa.length > 11 && (wb.length < wa.length * 0.4 || wb.length > wa.length * 2.5)) return `panjang teks tidak wajar (${wa.length} kata menjadi ${wb.length})`;
  const left = wb.filter((w) => /^(the|of|and|is|are|which|what|that|find|with|each|how|many|if)$/.test(w)).length;
  if (left > 2 && left > wb.length * 0.1) return 'masih ada kalimat bahasa Inggris';
  return '';
}

// ------------------------------------------------------------------ request and answer
const RULES = `Terjemahkan soal olimpiade matematika berikut dari bahasa Inggris ke bahasa Indonesia untuk siswa Indonesia.

Aturan:
- Tiru gaya bahasa, istilah, dan susunan kalimat pada contoh acuan. Bila acuan dan kebiasaanmu berbeda, ikuti acuan.
- Istilah pada daftar istilah wajib diterjemahkan seperti di daftar itu (boleh diberi imbuhan). Bila daftar memberi beberapa pilihan, pilih yang cocok dengan konteks soal.
- Kalimatnya baku, wajar, dan ringkas, bukan terjemahan kata demi kata. Makna matematikanya harus persis sama: jangan menambah, mengurangi, menyederhanakan, atau menjawab soal.
- Salin semua rumus ($...$, $$...$$ dan sejenisnya) apa adanya, termasuk titik desimalnya. Hanya kata di dalam \\text{...} yang diterjemahkan. Jangan memindahkan angka biasa ke dalam rumus atau sebaliknya, dan jangan mengubah kata bilangan menjadi angka.
- Salin semua perintah LaTeX (\\choices, \\item, \\begin, \\includegraphics, ...) dan tanda [[GAMBAR 1]] apa adanya. Isi pilihan jawaban yang berupa kata diterjemahkan.
- Nama orang tetap. Satuan tetap.
- Jawab hanya dengan terjemahannya. Setiap soal diawali baris "=== <id>" yang sama seperti di bawah, tanpa penjelasan dan tanpa pagar kode.`;

function hideFigures(src) {
  const figures = [];
  const text = String(src).replace(FIG, (m) => { figures.push(m); return `[[GAMBAR ${figures.length}]]`; });
  return { text, show: (t) => String(t).replace(/\[\[GAMBAR (\d+)\]\]/g, (m, k) => figures[k - 1] || m) };
}

// batch = [{ id, en, alasan? }]; refs, gaya = references for these problems
function prompt(batch, { refs = [], gaya = [], istilah = [] } = {}) {
  const out = [RULES];
  if (istilah.length) out.push(`Daftar istilah:\n${istilah.map(([a, b]) => `${a} = ${b}`).join('\n')}`);
  if (refs.length) out.push(`Contoh acuan terjemahan:\n\n${refs.map((r) => `Inggris: ${hideFigures(r.en).text}\nIndonesia: ${hideFigures(r.id).text}`).join('\n\n')}`);
  if (gaya.length) out.push(`Contoh gaya bahasa soal kami:\n\n${gaya.map((x) => hideFigures(x.text).text).join('\n\n')}`);
  out.push(`Soal yang diterjemahkan:\n\n${batch.map((b) => `=== ${b.id}\n${hideFigures(b.en).text}${b.alasan ? `\n(Terjemahan sebelumnya ditolak: ${b.alasan}. Perbaiki.)` : ''}`).join('\n\n')}`);
  return out.join('\n\n---\n\n');
}
function readAnswer(text, batch) {
  const got = new Map();
  const body = String(text).replace(/\r/g, '').replace(/^\s*```[a-z]*\s*$/gm, '');
  const bits = body.split(/^===[ \t]*([a-z0-9-]+)[ \t=]*$/m);
  for (let k = 1; k + 1 < bits.length; k += 2) got.set(bits[k], bits[k + 1].trim());
  return new Map(batch.map((b) => [b.id, got.has(b.id) ? hideFigures(b.en).show(got.get(b.id)) : '']));
}

// problems = [{ id, en }] -> { hasil: Map id -> text, gagal: Map id -> reason, habis: bool }
// ask(prompt) -> answer text; onBatch(Map) is called as soon as a request gave something
async function translate(problems, { ask, memory, style = [], glos = {}, ganda = {}, size = 8, onBatch = () => {} }) {
  const hasil = new Map();
  const gagal = new Map();
  const same = new Map(memory.map((r) => [mark(r.en), r.id]));
  const todo = [];
  const copied = new Map();
  for (const p of problems) {
    const known = same.get(mark(p.en));
    if (known && !check(p.en, known)) copied.set(p.id, known); else todo.push(p);
  }
  if (copied.size) { copied.forEach((v, k) => hasil.set(k, v)); await onBatch(copied); }
  const likeRef = finder(memory.map((r) => ({ ...r, text: r.en })), glos);
  const likeStyle = finder(style, glos);
  const uniq = (l) => [...new Set(l)];
  let habis = false;
  const run = async (batch) => {
    const text = batch.map((b) => b.en).join('\n');
    const refs = uniq(batch.flatMap((b) => likeRef(b.en, 2))).slice(0, 8);
    const gaya = uniq(batch.flatMap((b) => likeStyle(b.en, 1))).filter((x) => x.text.length < 900).slice(0, 5);
    const ans = readAnswer(await ask(prompt(batch, { refs, gaya, istilah: glossaryFor(text, glos, ganda) })), batch);
    const ok = new Map();
    const again = [];
    for (const b of batch) {
      const why = check(b.en, ans.get(b.id));
      if (why) again.push({ ...b, alasan: why }); else ok.set(b.id, ans.get(b.id));
    }
    ok.forEach((v, k) => { hasil.set(k, v); gagal.delete(k); });
    if (ok.size) await onBatch(ok);
    return again;
  };
  const queue = [];
  for (let k = 0; k < todo.length; k += size) queue.push(todo.slice(k, k + size));
  const second = [];
  const work = async (batches, keep) => {
    for (const batch of batches) {
      try {
        (await run(batch)).forEach((b) => { gagal.set(b.id, b.alasan); keep.push(b); });
      } catch (e) {
        batch.forEach((b) => gagal.set(b.id, e.message));
        // no quota, a refused key or no connection: the rest waits for the next run
        if (/kuota|HTTP 4(00|01|03|29)|fetch|network/i.test(e.message)) { habis = true; return; }
      }
    }
  };
  await work(queue, second);
  const retry = [];
  for (let k = 0; k < second.length; k += size) retry.push(second.slice(k, k + size));
  if (!habis) await work(retry, []);
  return { hasil, gagal, habis };
}

module.exports = { mark, status, isReference, readPairs, pairs, finder, glossaryFor, check, prompt, readAnswer, translate };

// The topic model of the problem database: learns which words belong to which topic.
//
// Training text, all from this repository:
//   - the exercises of the book, while its folder is here: every chapter teaches one topic (bab: in
//     taksonomi.yml). Without the folder, the words of those exercises, without their text
//     (content/bank/contoh-buku.json), so the topics of the bank stay the same;
//   - problems whose topics an editor chose (klasifikasi.topik): every correction teaches it;
//   - a few checked problems (content/bank/contoh-topik.yml), mostly English word problems;
//   - the keywords of taksonomi.yml, so new topics and English words work from the start.
// English words are first translated with the glossary (content/bank/terjemahan/glosarium.yml),
// so what the model learned from the Indonesian book also holds for English problems.
//
// The model is a table of word weights (multinomial logistic regression). It is trained while
// the site is built (about a second, no network, same input = same result) and is used by
// scripts/lib/bank.js, in Node and in the editor, as tax.model.
'use strict';
const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Bank = require('./bank');
const tex = require('./tex');
const osnparse = require('./osnparse');

const ROOT = path.join(__dirname, '..', '..');
const BUKU = path.join(ROOT, 'content', 'osn-sma', 'buku', 'bab');
const BANK = path.join(ROOT, 'content', 'bank');
const EPOCHS = 40, RATE = 0.5, L2 = 2e-4, MIN_DOCS = 2, KEEP = 0.35;

function glossary() {
  const f = path.join(BANK, 'terjemahan', 'glosarium.yml');
  return fs.existsSync(f) ? yaml.load(fs.readFileSync(f, 'utf8')) || {} : {};
}

// [{ text, topik: [ids], w }]
function bookExamples(tax) {
  const topicOf = {};
  Bank.topics(tax).forEach((t) => (t.bab || []).forEach((b) => { topicOf[b] = t.id; }));
  if (!fs.existsSync(BUKU)) return [];
  return fs.readdirSync(BUKU).filter((f) => f.endsWith('.tex') && topicOf[f.slice(0, -4)]).sort().flatMap((f) => {
    const lat = osnparse.parseLatihan(tex.stripComments(fs.readFileSync(path.join(BUKU, f), 'utf8')));
    return (lat ? lat.items : []).map((it) => ({ text: it.statement, topik: [topicOf[f.slice(0, -4)]], w: 1 }));
  });
}
// the same exercises as lists of words, for when the book is not in this repository
function savedBookExamples() {
  const f = path.join(BANK, 'contoh-buku.json');
  if (fs.existsSync(BUKU) || !fs.existsSync(f)) return [];
  return JSON.parse(fs.readFileSync(f, 'utf8')).map((x) => ({ f: x.kata, topik: [x.topik], w: 1 }));
}
function editorExamples(problems) {
  return (problems || []).filter((p) => p.meta.klasifikasi && [].concat(p.meta.klasifikasi.topik || []).length)
    .map((p) => ({ text: p.statement, topik: [].concat(p.meta.klasifikasi.topik), w: 2 }));
}
// problems = parsed bank problems; ids that no longer exist are skipped
function checkedExamples(problems) {
  const f = path.join(BANK, 'contoh-topik.yml');
  if (!problems || !fs.existsSync(f)) return [];
  const byId = new Map(problems.map((p) => [String(p.meta.id), p]));
  return Object.entries(yaml.load(fs.readFileSync(f, 'utf8')) || {}).filter(([id]) => byId.has(id))
    .map(([id, topik]) => ({ text: byId.get(id).statement, topik: [].concat(topik), w: 1 }));
}
function keywordExamples(tax) {
  return Bank.topics(tax).flatMap((t) => [
    { text: (t.kuat || []).join(' , '), topik: [t.id], w: 3 },
    { text: (t.kata || []).join(' , '), topik: [t.id], w: 1.5 },
  ].filter((x) => x.text));
}

function train(examples, tax, glos) {
  const classes = Bank.topics(tax).map((t) => t.id);
  const g = Bank.glossaryIndex(glos);
  const docs = examples.map((x) => ({ f: x.f || Bank.features(x.text, g), y: x.topik.map((t) => classes.indexOf(t)).filter((i) => i >= 0), w: x.w }))
    .filter((d) => d.f.length && d.y.length);
  const df = new Map();
  docs.forEach((d) => d.f.forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  const vocab = [...df.keys()].filter((t) => df.get(t) >= MIN_DOCS).sort();
  const at = new Map(vocab.map((t, i) => [t, i]));
  const idf = vocab.map((t) => Math.log(1 + docs.length / df.get(t)));
  const K = classes.length;
  const W = new Float64Array(vocab.length * K);
  const bias = new Float64Array(K);
  const X = docs.map((d) => {
    const ix = d.f.map((t) => at.get(t)).filter((i) => i !== undefined);
    const norm = Math.sqrt(ix.reduce((s, i) => s + idf[i] * idf[i], 0)) || 1;
    return { ix, v: ix.map((i) => idf[i] / norm), y: d.y, w: d.w };
  });
  // a fixed shuffle (linear congruential generator), so every build gives the same model
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const order = X.map((_, i) => i);
  for (let ep = 0; ep < EPOCHS; ep++) {
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const lr = RATE / (1 + ep * 0.1);
    for (const n of order) {
      const x = X[n];
      const z = new Float64Array(bias);
      x.ix.forEach((i, a) => { for (let k = 0; k < K; k++) z[k] += W[i * K + k] * x.v[a]; });
      const max = Math.max(...z);
      let sum = 0;
      for (let k = 0; k < K; k++) { z[k] = Math.exp(z[k] - max); sum += z[k]; }
      for (let k = 0; k < K; k++) {
        const err = (z[k] / sum - (x.y.includes(k) ? 1 / x.y.length : 0)) * Math.min(x.w, 3);
        bias[k] -= lr * 0.05 * err;
        x.ix.forEach((i, a) => { W[i * K + k] -= lr * (err * x.v[a] + L2 * W[i * K + k]); });
      }
    }
  }
  // word -> { topic index: weight }, small weights left out
  const kata = {};
  vocab.forEach((t, i) => {
    const row = {};
    for (let k = 0; k < K; k++) { const v = W[i * K + k] * idf[i]; if (Math.abs(v) >= KEEP) row[k] = Math.round(v * 100) / 100; }
    if (Object.keys(row).length) kata[t] = [Math.round(idf[i] * 100) / 100, row];
  });
  return { topik: classes, bias: [...bias].map((b) => Math.round(b * 1000) / 1000), kata, glos, contoh: docs.length };
}

// the model for the site build; problems = parsed bank problems (for the editor's choices)
function load(tax, problems) {
  const t = tax || yaml.load(fs.readFileSync(path.join(BANK, 'taksonomi.yml'), 'utf8'));
  return train([...bookExamples(t), ...savedBookExamples(), ...editorExamples(problems), ...checkedExamples(problems), ...keywordExamples(t)], t, glossary());
}

module.exports = { load, train, bookExamples, editorExamples, checkedExamples, keywordExamples, glossary };

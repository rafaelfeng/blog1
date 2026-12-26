#!/usr/bin/env node
// Builds the static site from content/ into dist/.
//
//   node scripts/build.js            build
//   node scripts/build.js --check    only parse every problem and report errors
//
// Teacher accounts come from the TEACHERS environment variable (JSON object of
// username -> password) or from teachers.local.json (git-ignored).

'use strict';

const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const yaml = require('js-yaml');

const tex = require('./lib/tex');
const tikz = require('./lib/tikz');
const tpl = require('./lib/templates');
const cry = require('./lib/crypto');
const loadOsnBook = require('./lib/osnbook');
const answersLib = require('./lib/answers');
const paketTpl = require('./lib/bank-paket');
const simulasiTpl = require('./lib/simulasi-templates');
const Langkah = require('./lib/langkah');
const koleksiTpl = require('./lib/koleksi-templates');
const kursusTpl = require('./lib/kursus-templates');
const bayarTpl = require('./lib/bayar-templates');
const platformTpl = require('./lib/platform-templates');
const bankTpl = require('./lib/bank-templates');
const bankTools = require('./bank');
const BankLib = require('./lib/bank');
const Logos = require('./lib/logos');
const harian = require('./harian');
const kelasLib = require('./lib/kelas');
const akunLib = require('./lib/akun');
const kontesMuat = require('./lib/kontes-muat');
const kontesTpl = require('./lib/kontes-templates');
const anggotaTpl = require('./lib/anggota-templates');
const diskusiTpl = require('./lib/diskusi-templates');
const forumTpl = require('./lib/forum-templates');
const sewaTpl = require('./lib/sewa-templates');
const Server = require('./lib/server');
const belajarTpl = require('./lib/belajar-templates');
const versi = require('./lib/versi');
const SoalKunci = require('./lib/soal-kunci');
const Bot = require('./lib/bot');
const Galat = require('./lib/galat-templates');
const AlatKerja = require('./lib/alat-kerja');
const Kerangka = require('./lib/kerangka');
const lamaranTpl = require('./lib/lamaran-templates');
const Daftar = require('../src/assets/js/daftar');

const ROOT = path.resolve(__dirname, '..');
const CONTENT = path.join(ROOT, 'content');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const CHECK_ONLY = process.argv.includes('--check');

let warnings = 0;
let errors = 0;

function log(level, where, msg) {
  if (level === 'error') errors++;
  else warnings++;
  console.log(`${level === 'error' ? '✖' : '⚠'} ${where}: ${msg}`);
}

// ---------------------------------------------------------------------------
// Reading content
// ---------------------------------------------------------------------------

function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');
}

// Front matter lives in the first comment lines:
// % ---
// % title: ...
// % ---
function readFrontMatter(raw, where) {
  const lines = raw.split('\n');
  if (!/^%\s*---\s*$/.test(lines[0] || '')) return { meta: {}, body: raw };
  const end = lines.findIndex((l, k) => k > 0 && /^%\s*---\s*$/.test(l));
  if (end < 0) {
    log('error', where, 'front matter starts with "% ---" but never ends');
    return { meta: {}, body: raw };
  }
  const yml = lines.slice(1, end).map((l) => l.replace(/^%\s?/, '')).join('\n');
  let meta = {};
  try {
    meta = yaml.load(yml) || {};
  } catch (e) {
    log('error', where, `front matter: ${e.message}`);
  }
  return { meta, body: lines.slice(end + 1).join('\n') };
}

function extractEnv(src, name) {
  const re = new RegExp(`\\\\begin\\{${name}\\}`);
  const m = re.exec(src);
  if (!m) return null;
  const { bodyEnd } = tex.findEnvEnd(src, name, m.index + m[0].length);
  return src.slice(m.index + m[0].length, bodyEnd);
}

function extractCommands(src, name) {
  const out = [];
  const re = new RegExp(`\\\\${name}\\s*\\{`, 'g');
  let m;
  while ((m = re.exec(src))) {
    const g = tex.readGroup(src, m.index + m[0].length - 1);
    out.push(g[0]);
    re.lastIndex = g[1];
  }
  return out;
}

// rahasia: for official contests. The picture goes into the HTML itself; a separate file or an
// entry in the editor's figure list would publish it before the contest starts.
function makeCtx(where, assetDir, { rahasia = false } = {}) {
  return {
    warn: (msg) => log('warn', where, msg),
    tikz: (code, keySource) => tikz.render(code, (msg) => log('warn', where, msg), rahasia ? undefined : keySource),
    image: (file, opt) => {
      const src = path.join(assetDir, file);
      const candidates = [src, `${src}.svg`, `${src}.png`, `${src}.jpg`];
      const found = candidates.find((f) => fs.existsSync(f));
      if (!found) {
        log('warn', where, `image not found: ${file} (prefer TikZ for figures)`);
        return '<figure class="img-missing">[image missing]</figure>';
      }
      const rel = path.relative(CONTENT, found).split(path.sep).join('/');
      const width = /width\s*=\s*([\d.]+)\s*\\(line|text)width/.exec(opt || '');
      let style = width ? ` style="width:${Math.round(parseFloat(width[1]) * 100)}%"` : '';
      // a picture copied out of a PDF as SVG: its printed size (pt) is small on screen, show it larger
      if (!width && /\.svg$/i.test(found)) {
        const w = /<svg[^>]*\swidth="([\d.]+)(pt)?"/.exec(fs.readFileSync(found, 'utf8').slice(0, 600));
        if (w) style = ` style="width:${Math.round(parseFloat(w[1]) * 1.33 * 1.6)}px"`;
      }
      if (rahasia) {
        const mime = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' }[path.extname(found).toLowerCase()] || 'application/octet-stream';
        return `<figure class="img-figure"><img src="data:${mime};base64,${fs.readFileSync(found).toString('base64')}" alt=""${style}></figure>`;
      }
      imagesToCopy.add(rel);
      return `<figure class="img-figure"><img src="{{ROOT}}content-assets/${rel}" alt=""${style}></figure>`;
    },
  };
}
const imagesToCopy = new Set();

// Short answers are compared in canonical form (scripts/lib/answers.js); letters
// for multiple choice stay upper case.
function normalizeAnswer(a) {
  const t = String(a).trim();
  if (/^\(?[A-Ea-e]\)?$/.test(t)) return t.replace(/[()]/g, '').toUpperCase();
  return answersLib.canon(t);
}

async function loadProblem(file, chapterDir) {
  const where = path.relative(ROOT, file);
  const raw = fs.readFileSync(file, 'utf8');
  const { meta, body } = readFrontMatter(raw, where);
  const src = tex.stripComments(body);
  const ctx = makeCtx(where, chapterDir);

  const statement = extractEnv(src, 'problem');
  if (statement === null) {
    log('error', where, 'missing \\begin{problem} ... \\end{problem}');
    return null;
  }
  const hintsSrc = extractEnv(src, 'hints');
  const solutionSrc = extractEnv(src, 'solution');

  const base = path.basename(file, '.tex');
  const id = String(meta.id || base);
  let statementHtml;
  let hintsHtml = [];
  let solutionHtml = '';
  try {
    statementHtml = tex.renderBlocks(statement, ctx);
    if (hintsSrc) hintsHtml = extractCommands(hintsSrc, 'hint').map((h) => tex.renderBlocks(h, ctx));
    if (solutionSrc) solutionHtml = tex.renderBlocks(solutionSrc, ctx);
    else log('warn', where, 'no \\begin{solution} yet');
  } catch (e) {
    log('error', where, e.message);
    return null;
  }

  // answer: C   or   answer: [99/100, 0.99]  (several accepted forms)
  const answers = meta.answer === undefined || meta.answer === null ? [] : [].concat(meta.answer).map(normalizeAnswer);

  return {
    id,
    slug: slugify(meta.slug || base),
    file: where,
    order: meta.order ?? null,
    source: meta.source ? String(meta.source) : (meta.title ? String(meta.title) : ''),
    level: Math.min(3, Math.max(1, Number(meta.level || meta.difficulty) || 1)),
    uraian: meta.type === 'uraian' ? true : meta.type === 'isian' ? false : null,
    statementHtml,
    hintsHtml,
    solutionHtml,
    hasChoices: /class="choices"/.test(statementHtml),
    answers: answers.map((a) => `${id}|${a}`),
  };
}

// Native format: content/<book>/book.yml lists chapters, one .tex file per problem.
async function loadNativeBook(bookDir, meta) {
  const part = { title: '', chapters: [] };
  let num = 0;
  for (const ch of meta.chapters || []) {
    num++;
    const chSlug = slugify(ch.slug || ch.title);
    const chDir = path.join(bookDir, ch.slug || chSlug);
    const chapter = { slug: chSlug, title: ch.title || chSlug, number: num, description: ch.description || '', problems: [] };
    if (fs.existsSync(chDir)) {
      for (const f of fs.readdirSync(chDir).filter((x) => x.endsWith('.tex')).sort()) {
        const p = await loadProblem(path.join(chDir, f), chDir);
        if (p) chapter.problems.push(p);
      }
    } else {
      log('warn', path.relative(ROOT, bookDir), `chapter folder ${ch.slug || chSlug}/ does not exist yet`);
    }
    chapter.problems.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.file.localeCompare(b.file));
    chapter.problems.forEach((p, k) => { p.number = `${num}.${k + 1}`; });
    part.chapters.push(chapter);
  }
  return [part];
}

// Book format: the LaTeX source of the OSN book (inti.tex + bab/*.tex).
function loadOsnFormat(bookDir, meta, bookSlug) {
  // a problem id is also the reader's progress mark, so ids of different books must differ
  const awalan = bookSlug === kelasLib.BUKU_LAMA ? '' : `${bookSlug}:`;
  const { parts, problems } = loadOsnBook({ bookDir, meta, makeCtx, log });
  const byChapter = new Map();
  for (const p of problems) {
    if (!byChapter.has(p.chapter)) byChapter.set(p.chapter, []);
    const id = `${awalan}${p.chapter.slug}-${p.n}`;
    byChapter.get(p.chapter).push({
      id,
      slug: `soal-${p.number.replace('.', '-')}`,
      number: p.number,
      source: p.source,
      level: p.level,
      uraian: p.uraian,
      statementHtml: p.statementHtml.replace(/\{\{BOOK\}\}/g, bookSlug),
      hintsHtml: p.hintsHtml.map((h) => h.replace(/\{\{BOOK\}\}/g, bookSlug)),
      solutionHtml: p.solutionHtml.replace(/\{\{BOOK\}\}/g, bookSlug),
      hasChoices: false,
      // short-answer problems with one numeric \kunci get an answer box
      answers: (() => {
        if (p.uraian || p.kunci.length !== 1) return [];
        const c = answersLib.fromKunci(p.kunci[0]);
        return c ? [`${id}|${c}`] : [];
      })(),
    });
  }
  for (const part of parts) for (const c of part.chapters) {
    c.problems = byChapter.get(c) || [];
    if (c.materiHtml) c.materiHtml = c.materiHtml.replace(/\{\{BOOK\}\}/g, bookSlug);
  }
  return parts;
}

async function loadBooks(keys, site) {
  const books = [];
  const dirs = fs.readdirSync(CONTENT).sort().filter((d) => fs.existsSync(path.join(CONTENT, d, 'book.yml')));
  site.banyakBuku = dirs.length > 1;
  for (const dir of dirs) {
    const bookDir = path.join(CONTENT, dir);
    const bookYml = path.join(bookDir, 'book.yml');
    const meta = yaml.load(fs.readFileSync(bookYml, 'utf8')) || {};
    const slug = slugify(dir);
    const parts = meta.format === 'osn-buku' ? loadOsnFormat(bookDir, meta, slug) : await loadNativeBook(bookDir, meta);
    let version = meta.version ? String(meta.version) : '';
    if (!version && meta.format === 'osn-buku') {
      const gaya = path.join(bookDir, meta.source || 'buku', 'gaya.tex');
      const m = fs.existsSync(gaya) && /\\newcommand\{\\versibuku\}\{([^}]*)\}/.exec(fs.readFileSync(gaya, 'utf8'));
      if (m) version = m[1];
    }
    const book = { dir, source: meta.source || '', slug, title: meta.title || dir, level: meta.level || '', description: meta.description || '', order: meta.order ?? 999, version, parts };
    book.jual = kelasLib.configBuku(site, meta);
    // cover text and picture: `cover` and `sampul` (a file next to book.yml); the first book has them in site.yml
    book.cover = { title: book.title, subtitle: '', ...(meta.cover || (slug === kelasLib.BUKU_LAMA ? site.cover : {})) };
    if (meta.sampul) {
      const f = path.join(bookDir, meta.sampul);
      if (fs.existsSync(f)) book.sampulFile = f; else log('error', dir, `sampul: ${meta.sampul} does not exist`);
    }
    book.sampul = book.sampulFile ? `assets/sampul/${slug}${path.extname(meta.sampul)}` : 'assets/img/sampul.jpg';
    const { k1: ck, k2 } = await kelasLib.kunciBuku(slug, keys);
    book.keys = { k1: ck, k2 };

    // paid classes: materials, problems and hints of paid chapters are encrypted with K2
    book.kelasFiles = await kelasLib.splitBook(book, site, k2, cry.encryptText);
    book.paid = !!book.kelasFiles;

    // encrypt solutions, hash answers; ids must be unique inside a book
    const seen = new Map();
    for (const part of parts) for (const c of part.chapters) {
      c.part = part.title;
      for (const p of c.problems) {
        p.chapter = c;
        if (seen.has(p.id)) log('error', p.file || p.id, `duplicate id "${p.id}"`);
        seen.set(p.id, true);
        p.solutionEnc = p.solutionHtml ? await cry.encryptText(ck, p.solutionHtml, p.id) : {};
        delete p.solutionHtml;
        p.answerHash = p.answers.length ? (await Promise.all(p.answers.map((a) => cry.sha256Hex(a)))).join(',') : null;
      }
    }
    books.push(book);
  }
  books.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  return books;
}

// ---------------------------------------------------------------------------
// Problem database (content/bank/, see scripts/lib/bank.js)
// ---------------------------------------------------------------------------

// The short answer is a formula ("2\\sqrt3") unless it has its own $...$ or is made of words ("40 menit").
function answerTex(jawaban) {
  const t = String(jawaban).trim();
  return /\$/.test(t) || (/[A-Za-z]{3,}/.test(t) && !/[\\^_]/.test(t)) ? t : `$${t}$`;
}

// Every problem of the database with rendered HTML. Only status "terbit" is published;
// the editor's list (editor/bank/index.json) has all of them, without any text.
async function loadBank(ck, induk) {
  if (!fs.existsSync(path.join(CONTENT, 'bank', 'taksonomi.yml'))) return null;
  const rules = bankTools.loadRules();
  const all = bankTools.loadAll(rules, (f, msg) => log('error', f, msg));
  const published = [];
  for (const p of all) {
    if (p.status !== 'terbit') continue;
    const ctx = makeCtx(p.file, path.join(CONTENT, 'bank', 'gambar'));
    let prefix = '';
    ctx.addTikzPrefix = (code) => { prefix += code + '\n'; };
    ctx.tikzPrefix = () => prefix;
    try {
      // nothing is submitted in the problem database: answer choices are text there, not buttons
      const render = (t) => tex.renderBlocks(tex.stripComments(t), ctx).replace(/<button type="button" class="choice" data-choice="\w*">([\s\S]*?)<\/button>/g, '<span class="choice">$1</span>');
      p.statementHtml = render(p.statement);
      p.englishHtml = p.english && p.english.trim() ? render(p.english) : '';
      p.hintsHtml = p.hints.map((h) => tex.renderBlocks(tex.stripComments(h), ctx));
      ctx.noIndex = true;
      let sol = '';
      if (p.meta.jawaban !== undefined && p.meta.jawaban !== null && String(p.meta.jawaban).trim()) sol += `<div class="kunci"><span class="kunci-label">Jawaban:</span> ${tex.renderInline(answerTex(p.meta.jawaban), ctx)}</div>`;
      if (p.solution.trim()) sol += `<div class="penyelesaian"><span class="pen-label">Penyelesaian.</span> ${tex.renderBlocks(tex.stripComments(p.solution), ctx)}</div>`;
      p.pageId = `bank-${p.meta.id}`;
      p.solutionEnc = !sol ? {} : induk ? await SoalKunci.kunciSolusi(induk, p.meta.id, sol) : await cry.encryptText(ck, sol, p.pageId);
      const c = p.meta.jawaban !== undefined && p.klas.jenis !== 'uraian' ? answersLib.fromKunci(/\$/.test(String(p.meta.jawaban)) ? String(p.meta.jawaban) : `$${p.meta.jawaban}$`) : null;
      p.answerHash = c ? await cry.sha256Hex(`${p.pageId}|${c}`) : null;
      // with the server on, pages carry the text only like this (soal-kunci.js)
      if (induk) p.soalEnc = await SoalKunci.kunciSoal(induk, p.meta.id, { h: p.statementHtml, en: p.englishHtml || undefined, p: p.hintsHtml.length ? p.hintsHtml : undefined, a: p.answerHash || undefined });
      published.push(p);
    } catch (e) {
      log('error', p.file, e.message);
    }
  }
  return { rules, all, published };
}

// how the competitions are grouped (content/bank/koleksi.yml)
function loadKoleksi() {
  const file = path.join(CONTENT, 'bank', 'koleksi.yml');
  return (fs.existsSync(file) && yaml.load(fs.readFileSync(file, 'utf8'))) || { kelompok: [{ id: 'semua', nama: 'Semua kontes', ket: '', negara: ['*'] }] };
}
// training plans (content/bank/rencana.yml); a problem that is not published any more is left out
function loadRencana(bank) {
  const file = path.join(CONTENT, 'bank', 'rencana.yml');
  const isi = fs.existsSync(file) ? yaml.load(fs.readFileSync(file, 'utf8')) : null;
  const daftar = belajarTpl.rencana(isi, new Map(bank.published.map((p) => [p.meta.id, p])), (m) => log('warn', 'content/bank/rencana.yml', m));
  return daftar.length ? daftar : null;
}
// the steps of these problems (content/bank/langkah.yml) and the file of every week, encrypted after the free ones
async function siapkanLangkah(site, bank, books, induk) {
  const file = path.join(CONTENT, 'bank', 'langkah.yml');
  const tulis = Langkah.baca(fs.existsSync(file) ? yaml.load(fs.readFileSync(file, 'utf8')) : {}, (m) => log('warn', 'content/bank/langkah.yml', m));
  const ada = new Set(bank.all.map((p) => p.meta.id));
  for (const id of tulis.keys()) if (!ada.has(id)) log('warn', 'content/bank/langkah.yml', `${id} is not a problem of the bank`);
  const ctx = makeCtx('content/bank/langkah.yml', path.join(CONTENT, 'bank', 'gambar'));
  const render = (t) => tex.renderInline(t, ctx);
  site.langkahFiles = await Langkah.susun({ rencana: site.rencana, tulis, render, key: await Langkah.kunci(induk), gratis: site.langkah.gratis, kunciGratis: (id, isi) => SoalKunci.kunciSoal(SoalKunci.indukBank(induk), id, isi), materi: belajarTpl.materiMinggu({ tax: bank.rules.tax, books }) });
  // the example on the first page: a problem of a free week with steps
  const p = site.rencana.flatMap((r) => r.minggu.filter((m) => m.buka).flatMap((m) => m.soal)).find((x) => tulis.has(x.meta.id));
  site.langkahContoh = p ? { label: p.meta.sumber.label, html: p.statementHtml, langkah: tulis.get(p.meta.id).langkah.map((s) => s.map(render)) } : null;
}
// writes every page of the problem database; returns what the front page shows of it
function writeBank(site, bank, books) {
  const { rules, all, published } = bank;
  // competition logos (content/bank/logo/, uploaded from the editor)
  const logoDir = path.join(CONTENT, 'bank', 'logo');
  Logos.init(logoDir, rules.reg);
  Logos.copy(logoDir, path.join(DIST, 'assets', 'logo'));
  const book = books.find((b) => b.source) || null;
  const chapters = book ? book.parts.flatMap((x) => x.chapters) : [];
  // problem sets ("paket"): one competition, year and round, in problem-number order
  const nomorKey = (p) => {
    const n = String((p.meta.sumber || {}).nomor || '');
    const m = /(\d+)\s*$/.exec(n);
    return [n.replace(/\s*\d+\s*$/, ''), m ? Number(m[1]) : 0];
  };
  const sets = new Map();
  for (const p of published) {
    const s = p.meta.sumber || {};
    // one paket per competition, school level, year and round; individual and team contests are
    // separate paket. The level is in the key and the name only when it is not the competition's
    // usual one, so the addresses of SMA papers stay as they are.
    const round = BankLib.roundName(s);
    const k = p.klas.kompetisi || s.kompetisi || '';
    const jenjang = p.klas.jenjang || '';
    const usual = BankLib.jenjangOf({}, rules.reg.find((c) => c.kode === k) || null).v;
    const jenjangNama = jenjang && usual && jenjang !== usual ? jenjang : '';
    const key = bankTpl.paketKey(k, p.klas.tahun || s.tahun, [jenjangNama, round].filter(Boolean).join(' '));
    if (!sets.has(key)) sets.set(key, { key, k, y: p.klas.tahun || s.tahun || '', r: round, jenjang, jenjangNama, list: [] });
    sets.get(key).list.push(p);
  }
  for (const set of sets.values()) {
    set.list.sort((a, b) => { const [pa, na] = nomorKey(a), [pb, nb] = nomorKey(b); return pa.localeCompare(pb) || na - nb || a.meta.id.localeCompare(b.meta.id); });
    set.list.forEach((p, i) => { p.paket = { set, index: i }; });
  }
  const items = Daftar.urut(published.map((p) => {
    const k = p.klas;
    const s = p.meta.sumber || {};
    return {
      id: p.meta.id, l: s.label, b: k.bidang || '', t: k.topik, g: k.tingkat, s: k.bintang,
      n: k.negara || '', k: k.kompetisi || '', y: k.tahun || '', j: k.jenis || '', bh: k.bahasa || '',
      r: BankLib.roundName(s), jj: k.jenjang || '', p: p.paket.set.key, o: p.paket.index, en: p.englishHtml ? 1 : 0,
      a: p.answerHash ? 1 : 0, h: p.hintsHtml.length, x: p.soalEnc ? SoalKunci.kata(plainText(p.statementHtml)) : plainText(p.statementHtml).slice(0, 400),
      // for practice sets made in the browser (bank/latihan/): answer check and credit line
      ah: (!p.soalEnc && p.answerHash) || undefined, at: s.atribusi || undefined, u: s.url || undefined,
    };
  }));
  const isi = new Map(published.map((p) => [p.meta.id, p.statementHtml]));
  write('bank/index.html', bankTpl.bankIndexPage({ site, tax: rules.tax, items, awal: items.slice(0, 20).map((d) => ({ ...d, isi: site.server ? '' : isi.get(d.id) })) }));
  // paket pages (work through one competition-year-round, print it) and practice sets
  const compOf = (k) => rules.reg.find((c) => c.kode === k) || null;
  const setList = [...sets.values()];
  write('bank/paket/index.html', paketTpl.paketIndexPage({ site }));
  // contest collections: every competition, then its levels, years and rounds
  const { kol } = bank;
  const kontes = koleksiTpl.contests(setList, rules.reg);
  const info = new Map((kol.kelompok || []).flatMap((g) => g.kontes || []).map((k) => [k.kode, k]));
  write('koleksi/index.html', koleksiTpl.collectionPage({ site, kol, list: kontes, reg: rules.reg, items }));
  for (const c of kontes) write(`koleksi/${c.slug}/index.html`, koleksiTpl.contestPage({ site, contest: c, info: info.get(c.kode), tax: rules.tax }));
  for (const set of setList) {
    // the same round of the year before and the year after
    const seri = setList.filter((x) => x.k === set.k && x.jenjang === set.jenjang && x.r === set.r).sort((a, b) => a.y - b.y);
    const near = { lalu: seri[seri.indexOf(set) - 1], nanti: seri[seri.indexOf(set) + 1] };
    write(`bank/paket/${set.key}/index.html`, paketTpl.paketPage({ site, set, comp: compOf(set.k), tax: rules.tax, near }));
    write(`bank/paket/${set.key}/cetak.html`, paketTpl.paketPrintPage({ site, set, comp: compOf(set.k) }));
  }
  write('bank/latihan/index.html', paketTpl.latihanPage({ site, tax: rules.tax, reg: rules.reg, items }));
  write('simulasi/index.html', simulasiTpl.simulasiPage({ site, tax: rules.tax, reg: rules.reg, items, papan: setList.length }));
  write('bank/latihan/cetak.html', paketTpl.latihanPrintPage({ site }));
  const daftar = Daftar.kemas(items);
  if (site.forum) {
    write('forum/index.html', forumTpl.forumPage({ site }));
    site.bankSoal = forumTpl.bankSoal(items, rules.tax, rules.reg);
  }
  fs.writeFileSync(path.join(DIST, 'bank', 'daftar.json'), JSON.stringify(daftar));
  fs.writeFileSync(path.join(DIST, 'bank', 'teks.json'), JSON.stringify(items.map((d) => d.x)));
  for (const p of published) {
    write(`bank/${p.meta.id}/index.html`, bankTpl.bankProblemPage({ site, tax: rules.tax, p }));
    // statement alone, loaded by the list page (one folder up)
    if (p.soalEnc) fs.writeFileSync(path.join(DIST, 'bank', p.meta.id, 'soal.json'), JSON.stringify(p.soalEnc));
    else fs.writeFileSync(path.join(DIST, 'bank', p.meta.id, 'soal.html'), p.statementHtml.replace(/\{\{ROOT\}\}/g, '../'));
  }
  // for the editor: every problem's place and classification, no text
  const dir = path.join(DIST, 'editor', 'bank');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(all.map((p) => ({
    id: p.meta.id, file: p.file, status: p.status, label: p.meta.sumber.label, topik: p.klas.topik, bidang: p.klas.bidang,
    tingkat: p.klas.tingkat, kompetisi: p.klas.kompetisi, tahun: p.klas.tahun, negara: p.klas.negara, edited: p.klas.edited,
    babak: (p.meta.sumber || {}).babak || '', peserta: (p.meta.sumber || {}).peserta || '', nomor: (p.meta.sumber || {}).nomor || '', jenjang: p.klas.jenjang || '', dua: (p.english || '').trim() ? true : undefined,
  }))));
  fs.writeFileSync(path.join(dir, 'aturan.json'), JSON.stringify({ tax: rules.tax, reg: rules.reg, logo: Logos.all() }));
  // daily and weekly problem (content/bank/harian.yml, picked by scripts/harian.js)
  if (site.harian) write('soal-harian/index.html', bankTpl.harianPage({ site, tax: rules.tax, now: site.harian.now, byId: site.harian.byId }));
  return { items, kontes, tax: rules.tax, papan: setList.length };
}

// today's (WIB) daily and weekly problem, for the front page and soal-harian/
function loadHarian(bank) {
  if (!bank || !bank.published.length) return null;
  const byId = new Map(bank.published.map((p) => [p.meta.id, p]));
  const now = harian.current(harian.load(), new Set(byId.keys()), harian.todayWib());
  return { now, byId, tax: bank.rules.tax };
}

// ---------------------------------------------------------------------------
// Online contests (content/kontes/*.yml, see docs/contest-system.md)
// ---------------------------------------------------------------------------

function loadKontes(site, bank, now) {
  const dir = path.join(CONTENT, 'kontes');
  return kontesMuat.muat({
    dir, now, bank: new Map((bank ? bank.published : []).map((p) => [p.meta.id, p])),
    onError: (file, msg) => log('error', file, msg),
    server: !!site.server,
    render: (latex, file, rahasia) => tex.renderBlocks(tex.stripComments(latex), makeCtx(`content/kontes/${file}`, path.join(dir, 'gambar'), { rahasia })),
  });
}
function writeKontes(site, daftar, now) {
  if (site.server) {
    const merek = (html) => (site.sewa ? sewaTpl.denganMerek(html) : html);
    write('kontes/ikut/index.html', merek(kontesTpl.ikutPage({ site })));
    write('kontes/ikut/ruang.html', merek(kontesTpl.ruangPage({ site, k: kontesTpl.DINAMIS })));
    write('kelola-kontes.html', anggotaTpl.kelolaKontesPage({ site }));
    if (site.kursus) write('konsol.html', require('./lib/konsol-templates').konsolPage({ site }));
    write('koreksi.html', anggotaTpl.koreksiPage({ site }));
    write('sertifikat.html', anggotaTpl.sertifikatPage({ site }));
    if (site.sewa) {
      write('sewa.html', sewaTpl.sewaPage({ site }));
      write('penyelenggara.html', sewaTpl.ruangPage({ site }));
      write('sewa-kontes.html', sewaTpl.kontesPage(anggotaTpl.kelolaKontesPage({ site, pengelola: false })));
      write('kelola-sewa.html', sewaTpl.kelolaSewaPage({ site }));
      write('kontes/oleh/index.html', sewaTpl.olehPage({ site }));
    }
  }
  write('kontes/index.html', kontesTpl.indexPage({ site, daftar }));
  write('kontes/lalu.html', kontesTpl.laluPage({ site, daftar }));
  if (site.server) {
    write('kontes/peringkat.html', kontesTpl.peringkatPage({ site }));
    write('kontes/saya.html', kontesTpl.sayaPage({ site }));
  }
  for (const k of daftar) {
    write(`kontes/${k.slug}/index.html`, kontesTpl.detailPage({ site, k, now }));
    write(`kontes/${k.slug}/ruang.html`, kontesTpl.ruangPage({ site, k }));
  }
}

// ---------------------------------------------------------------------------
// Book PDFs (built by LuaLaTeX in CI, see .github/workflows/book.yml)
// ---------------------------------------------------------------------------

// Looks for buku-siswa.pdf / buku-guru.pdf in $BOOK_PDF_DIR, else in the book source folder
// (where `sh build.sh` leaves them). The student edition is published as is (or, when the
// book is sold, encrypted with K2); the teacher edition is encrypted with the solution key.
async function publishPdfs(book) {
  const { k1: ck, k2 } = book.keys;
  book.pdf = {};
  if (!book.source) return;
  const dirs = [process.env.BOOK_PDF_DIR && path.join(process.env.BOOK_PDF_DIR, book.dir), process.env.BOOK_PDF_DIR, path.join(CONTENT, book.dir, book.source)].filter(Boolean);
  const find = (name) => dirs.map((d) => path.join(d, name)).find((f) => fs.existsSync(f));
  const out = path.join(DIST, book.slug, 'pdf');
  if (book.paid) {
    // every edition is encrypted with the key of its class; the browser adds the buyer's watermark
    book.pdfPaid = {};
    for (const [name, k] of Object.entries(kelasLib.PDF_KELAS)) {
      const f = find(name);
      if (!f) continue;
      fs.mkdirSync(out, { recursive: true });
      const aad = `pdf${k}:${book.slug}`;
      fs.writeFileSync(path.join(out, `${name}.enc`), await cry.encryptBytes(k === 1 ? ck : k2, fs.readFileSync(f), aad));
      book.pdfPaid[k] = { src: `pdf/${name}.enc`, aad, file: `${book.slug}-${name}` };
    }
    if (!Object.keys(book.pdfPaid).length) log('warn', book.slug, 'no book PDFs found for the paid classes');
    return;
  }
  const siswa = find('buku-siswa.pdf');
  const guru = find('buku-guru.pdf');
  if (siswa || guru) fs.mkdirSync(out, { recursive: true });
  if (siswa) { fs.copyFileSync(siswa, path.join(out, 'buku-siswa.pdf')); book.pdf.siswa = 'pdf/buku-siswa.pdf'; }
  if (guru) {
    fs.writeFileSync(path.join(out, 'buku-guru.pdf.enc'), await cry.encryptBytes(ck, fs.readFileSync(guru), `pdf:${book.slug}`));
    book.pdf.guru = 'pdf/buku-guru.pdf.enc';
  }
  if (!siswa && !guru) log('warn', book.slug, 'no book PDFs found (run sh build.sh in the book folder, or let CI build them)');
}

// ---------------------------------------------------------------------------
// Teachers
// ---------------------------------------------------------------------------

function readTeachers() {
  if (process.env.TEACHERS) {
    try {
      return JSON.parse(process.env.TEACHERS);
    } catch (e) {
      throw new Error(`TEACHERS is not valid JSON: ${e.message}`);
    }
  }
  const local = path.join(ROOT, 'teachers.local.json');
  if (fs.existsSync(local)) return JSON.parse(fs.readFileSync(local, 'utf8'));
  return null;
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const berversi = versi(DIST, (m) => log('error', m, 'this file is not in the site'));
let bot = { cari: true, books: [] }; // set in main()
function write(rel, html) {
  html = Bot.tandai(html, rel, bot);
  const file = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const depth = rel.split('/').length - 1;
  fs.writeFileSync(file, berversi(html.replace(/\{\{ROOT\}\}/g, '../'.repeat(depth)), rel));
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, f.name);
    const b = path.join(to, f.name);
    if (f.isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

async function main() {
  const site = yaml.load(fs.readFileSync(path.join(ROOT, 'site.yml'), 'utf8'));
  site.kelas = kelasLib.config(site);
  site.server = Server.config(site);
  site.sewa = sewaTpl.config(site);
  site.kursus = kursusTpl.config(site);
  // with the server on, the database holds the content keys and hands them to members
  const kunci = site.server && !CHECK_ONLY ? await Server.ambilKunci(site.server, (m) => log('warn', 'server', m)) : null;
  const ck = await cry.makeContentKey(kunci ? kunci.k1 : process.env.CONTENT_KEY);      // K1: solutions, teacher PDF
  const k2 = await cry.makeContentKey(kunci ? kunci.k2 : process.env.CONTENT_KEY_2);    // K2: paid book content (Kelas 2)
  const k3 = site.server ? await cry.makeContentKey(kunci && kunci.k3) : ck;             // K3: solutions of the problem bank, for every member
  // the other books' keys are made from this one; without a server a new one per build is enough
  const induk = site.server && kunci ? kunci.induk : randomUUID();
  const books = await loadBooks({ k1: ck, k2, induk }, site);
  bot = { ...Bot.config(site), books };
  if (!books.length) site.kelas.aktif = false; // nothing to sell: no links to beli.html
  site.jatah = SoalKunci.jatah(site);
  const bank = await loadBank(k3, site.server ? SoalKunci.indukBank(induk) : '');
  site.hasBank = !!(bank && bank.published.length);
  if (bank) {
    bank.kol = loadKoleksi();
    site.koleksi = (bank.kol.kelompok || []).map(({ id, nama }) => ({ id, nama }));
  }
  // training plans, dashboard and bookmarks belong to accounts, so they need the server
  site.forum = !!(site.server && site.hasBank);
  site.rencana = site.server && site.hasBank ? loadRencana(bank) : null;
  site.langkah = Langkah.config(site);
  if (site.rencana) await siapkanLangkah(site, bank, books, induk);
  site.bukuSlug = books.length ? books[0].slug : '';
  site.buku = books.map((b) => ({ slug: b.slug, title: b.cover.title }));
  site.harian = loadHarian(bank);
  const now = Date.now();
  const kontes = await loadKontes(site, bank, now);
  if (site.server) await kontesTpl.kunciLatihan(kontes, (id, isi) => SoalKunci.kunciSoal(SoalKunci.indukBank(induk), id, isi));
  site.kontes = kontes.length > 0 || !!site.server;
  const chaptersOf = (b) => b.parts.flatMap((p) => p.chapters);
  const count = books.reduce((s, b) => s + chaptersOf(b).reduce((t, c) => t + c.problems.length, 0), 0);

  if (CHECK_ONLY) {
    console.log(`Checked ${count} problems${bank ? ` and ${bank.all.length} database problems` : ''}: ${errors} errors, ${warnings} warnings.`);
    process.exit(errors ? 1 : 0);
  }

  const teachers = readTeachers();
  if (!teachers || !Object.keys(teachers).length) {
    if (process.env.CI) throw new Error('No teacher accounts: set the TEACHERS secret (see README).');
    log('warn', 'teachers', 'no TEACHERS env or teachers.local.json: nobody will be able to open solutions');
  }

  fs.rmSync(DIST, { recursive: true, force: true });
  copyDir(path.join(SRC, 'assets'), path.join(DIST, 'assets'));
  // the menus of people who work here, before the first page is written: its name carries its hash
  if (site.server) fs.writeFileSync(path.join(DIST, 'assets', 'js', 'alat-kerja.js'), AlatKerja.isi(site));
  else fs.rmSync(path.join(DIST, 'assets', 'js', 'alat-kerja.js'));
  fs.writeFileSync(path.join(DIST, 'assets', 'js', Kerangka.BERKAS_SOAL), Kerangka.skripSoal(site)); // header and footer of the bank pages
  const katexDist = path.join(path.dirname(require.resolve('katex/package.json')), 'dist');
  fs.mkdirSync(path.join(DIST, 'assets', 'katex'), { recursive: true });
  fs.copyFileSync(path.join(katexDist, 'katex.min.css'), path.join(DIST, 'assets', 'katex', 'katex.min.css'));
  copyDir(path.join(katexDist, 'fonts'), path.join(DIST, 'assets', 'katex', 'fonts'));
  fs.copyFileSync(path.join(katexDist, 'katex.min.js'), path.join(DIST, 'assets', 'katex', 'katex.min.js'));
  // Web editor (static; talks to GitHub from the browser). Shares the converter and parser with the build.
  copyDir(path.join(SRC, 'editor'), path.join(DIST, 'editor'));
  fs.copyFileSync(path.join(ROOT, 'latex', 'tikz-preamble.tex'), path.join(DIST, 'editor', 'tikz-preamble.tex'));
  for (const f of ['tex.js', 'osnparse.js', 'answers.js']) fs.copyFileSync(path.join(__dirname, 'lib', f), path.join(DIST, 'assets', 'js', f));
  fs.copyFileSync(path.join(__dirname, 'lib', 'kontes.js'), path.join(DIST, 'assets', 'js', 'konteslib.js'));
  // problem database: the same classifier in the editor, with js-yaml (MIT) for the file header
  fs.copyFileSync(path.join(__dirname, 'lib', 'bank.js'), path.join(DIST, 'assets', 'js', 'banklib.js'));
  fs.copyFileSync(path.join(__dirname, 'lib', 'intake.js'), path.join(DIST, 'assets', 'js', 'intake.js'));
  // the version in the name of the folder: the service worker keeps these big files for good (src/sw.js)
  const versiPaket = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'node_modules', n, 'package.json'), 'utf8')).version;
  // the part of fflate (MIT) that packs finished pictures (src/assets/js/gambar-tex.js)
  require('esbuild').buildSync({
    stdin: { contents: "export { strToU8 as teks, strFromU8 as baca } from 'fflate'; import { deflateSync, inflateSync } from 'fflate'; export const kecil = (b, dictionary) => deflateSync(b, { level: 9, mem: 9, dictionary }); export const besar = (b, dictionary) => inflateSync(b, { dictionary });", resolveDir: ROOT },
    bundle: true, minify: true, format: 'iife', globalName: 'PBKempis', platform: 'browser', outfile: path.join(DIST, 'assets', 'js', 'kempis.js'),
  });
  // TikZ in the browser (editor preview; pages built without LaTeX): loader + TikZJax itself
  fs.copyFileSync(path.join(__dirname, 'lib', 'tikzjax.js'), path.join(DIST, 'assets', 'js', 'tikzjax-loader.js'));
  const IntiTikz = require('./lib/inti-tikz');
  IntiTikz.buat(path.join(ROOT, 'node_modules', '@drgrice1', 'tikzjax', 'dist'), path.join(DIST, 'assets', 'vendor', `tikzjax-${versiPaket('@drgrice1/tikzjax')}.${IntiTikz.REVISI}`));
  fs.mkdirSync(path.join(DIST, 'assets', 'vendor'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'lib', 'impor-tex.js'), path.join(DIST, 'assets', 'js', 'impor-tex.js'));
  // Asymptote as WebAssembly (LGPL-3.0) for pictures in contests and quizzes, without its notes for a
  // debugger (33 MB become 4 MB), compressed and in parts. src/assets/asymptote/pekerja.js unpacks it.
  {
    const dari = path.join(ROOT, 'node_modules', 'asymptote-web', 'dist'), ke = path.join(DIST, 'assets', 'vendor', `asymptote-${versiPaket('asymptote-web')}.${IntiTikz.REVISI}`);
    fs.mkdirSync(ke, { recursive: true });
    for (const f of ['asymptote.js', 'asymptote-web.js', 'utils.js']) fs.copyFileSync(path.join(dari, f), path.join(ke, f));
    const wasm = IntiTikz.tanpaCatatan(fs.readFileSync(path.join(dari, 'asymptote.wasm'))), data = fs.readFileSync(path.join(dari, 'asy.data'));
    const peta = Object.assign(IntiTikz.potong(ke, 'inti', require('zlib').gzipSync(Buffer.concat([wasm, data]), { level: 9, memLevel: 9 })), { wasm: wasm.length });
    fs.writeFileSync(path.join(ke, 'peta.js'), `export default ${JSON.stringify(peta)};\n`);
  }
  fs.copyFileSync(path.join(ROOT, 'node_modules', 'js-yaml', 'dist', 'browser', 'js-yaml.umd.min.js'), path.join(DIST, 'assets', 'vendor', 'js-yaml.min.js'));
  // html-to-image (MIT): print pages are drawn as images
  fs.copyFileSync(path.join(ROOT, 'node_modules', 'html-to-image', 'dist', 'html-to-image.js'), path.join(DIST, 'assets', 'vendor', 'html-to-image.js'));
  // MathLive: visual formula input in the editor (MIT license)
  const mlDir = path.join(ROOT, 'node_modules', 'mathlive');
  fs.mkdirSync(path.join(DIST, 'assets', 'mathlive'), { recursive: true });
  fs.copyFileSync(path.join(mlDir, 'mathlive.min.js'), path.join(DIST, 'assets', 'mathlive', 'mathlive.min.js'));
  copyDir(path.join(mlDir, 'fonts'), path.join(DIST, 'assets', 'mathlive', 'fonts'));
  {
    const gh = site.github || {};
    const bk = books.find((b) => b.dir === gh.book) || books.find((b) => b.source) || {};
    const cfg = { repo: gh.repo || '', branch: gh.branch || 'main', contentDir: 'content', book: bk.dir || '', source: bk.source || 'buku', site: '../' };
    fs.writeFileSync(path.join(DIST, 'editor', 'config.json'), JSON.stringify(cfg, null, 2));
  }
  write('editor/index.html', fs.readFileSync(path.join(SRC, 'editor', 'index.html'), 'utf8'));
  for (const rel of imagesToCopy) {
    const to = path.join(DIST, 'content-assets', rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(CONTENT, rel), to);
  }

  // accounts: teachers (TEACHERS secret, Kelas 1) and buyers (content/akun/pembeli.yml)
  const buyers = akunLib.readBuyers(ROOT);
  const wrapped = await akunLib.buildAccounts({ teachers, buyers, keys: { k3: k3.raw, ...(site.server ? { kb: SoalKunci.indukBank(induk) } : {}), ...(site.rencana && site.langkah.untuk.includes('buku') ? { kl: (await Langkah.kunci(induk)).raw } : {}), buku: Object.fromEntries(books.map((b) => [b.slug, { k1: b.keys.k1.raw, k2: b.keys.k2.raw }])) }, warn: (m) => log('warn', 'akun', m) });
  fs.writeFileSync(path.join(DIST, 'assets', 'akun.json'), JSON.stringify(wrapped));
  fs.writeFileSync(path.join(DIST, '.nojekyll'), '');

  write('login.html', tpl.loginPage({ site }));
  fs.copyFileSync(path.join(SRC, '_headers'), path.join(DIST, '_headers')); // Cloudflare Pages
  for (const [f, isi] of [['404.html', Galat.halaman404({ site })], ['galat.html', Galat.halamanGalat({ site })]]) fs.writeFileSync(path.join(DIST, f), isi);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), Bot.robotsTxt());
  fs.rmSync(path.join(ROOT, Server.BERKAS), { force: true });
  if (site.server) {
    write('daftar.html', anggotaTpl.daftarPage({ site }));
    write('sandi.html', anggotaTpl.sandiPage({ site }));
    write('konfirmasi.html', anggotaTpl.konfirmasiPage({ site }));
    write('mulai.html', anggotaTpl.mulaiPage({ site }));
    write('kelola.html', anggotaTpl.kelolaPage({ site }));
    write('kelola-diskusi.html', diskusiTpl.kelolaDiskusiPage({ site }));
    write('berhenti.html', diskusiTpl.berhentiPage({ site }));
  }
  // pdf-lib (MIT): stamps the reader's name on downloaded book PDFs
  fs.copyFileSync(path.join(ROOT, 'node_modules', 'pdf-lib', 'dist', 'pdf-lib.min.js'), path.join(DIST, 'assets', 'vendor', 'pdf-lib.min.js'));
  fs.copyFileSync(path.join(ROOT, 'node_modules', 'fflate', 'umd', 'index.js'), path.join(DIST, 'assets', 'vendor', 'fflate.js')); // akun.js, old browsers
  // the name of the kept error page follows its content, so a new one reaches every browser
  fs.writeFileSync(path.join(DIST, 'sw.js'), fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8').replace('{{GALAT}}', versi.hash(fs.readFileSync(path.join(DIST, 'galat.html'), 'utf8'))));
  for (const book of books) for (const f of book.kelasFiles || []) {
    fs.mkdirSync(path.dirname(path.join(DIST, f.rel)), { recursive: true });
    fs.writeFileSync(path.join(DIST, f.rel), f.data);
  }

  for (const book of books) await publishPdfs(book);
  for (const b of books) if (b.sampulFile) {
    fs.mkdirSync(path.join(DIST, 'assets', 'sampul'), { recursive: true });
    fs.copyFileSync(b.sampulFile, path.join(DIST, b.sampul));
  }
  write('akun.html', anggotaTpl.akunPage({ site, books }));
  const dijual = books.filter((b) => b.jual.aktif);
  for (const book of dijual) write(kelasLib.urlBeli(site, book.slug), tpl.buyPage({ site, book }));
  if (site.banyakBuku && dijual.length) write('beli.html', tpl.bookListPage({ site, books: dijual, beli: true }));
  const data = bank ? writeBank(site, bank, books) : null;
  // what the deploy sends to the database (scripts/sinkron.js); never published. After the bank: it lists its problems
  if (site.server) Server.tulisSinkron(ROOT, { site, kontes, books });
  if (site.kontes) writeKontes(site, kontes, now);
  if (site.rencana) for (const [rel, html] of belajarTpl.halaman({ site, tax: bank.rules.tax })) write(rel, html);
  for (const f of site.langkahFiles || []) { fs.mkdirSync(path.dirname(path.join(DIST, f.rel)), { recursive: true }); fs.writeFileSync(path.join(DIST, f.rel), f.data); }
  write('index.html', platformTpl.landingPage({ site, books, data }));
  if (site.kursus) write('kursus/index.html', kursusTpl.kursusPage({ site, jumlah: data ? { soal: data.items.length, naskah: data.papan } : {} }));
  if (site.kursus && site.server) for (const [rel, html] of [['kursus/kelas.html', kursusTpl.kelasPage({ site })], ...require('./lib/kursus-ruang-templates').halaman({ site })]) write(rel, html);
  if (site.kursus && site.server) write('kelas-olimpiade.html', kursusTpl.kelasUmumPage({ site, jumlah: data ? { soal: data.items.length, naskah: data.papan } : {} }));
  if (site.kursus && site.server) { write('bayar.html', bayarTpl.bayarPage({ site })); write('kelola-bayar.html', bayarTpl.kelolaBayarPage({ site })); }
  if (site.kursus && site.server) write('jadi-pengajar.html', lamaranTpl.lamaranPage({ site }));
  for (const book of books) write(kelasLib.urlBuku(site, book.slug), tpl.bookFeaturePage({ site, book }));
  if (books.length > 1) write('buku.html', tpl.bookListPage({ site, books }));
  for (const book of books) {
    write(`${book.slug}/index.html`, tpl.bookPage({ site, book }));
    write(`${book.slug}/sumber.html`, tpl.sourcePage({ site, book }));
    write(`${book.slug}/latihan.html`, tpl.practicePage({ site, book }));
    const chapters = chaptersOf(book);

    // search index: plain text of each statement (no LaTeX source)
    const index = [];
    chapters.forEach((c, ci) => {
      // materials: one search entry per section, plus named theorems; their titles are
      // also the topic keywords of the chapter's problems
      const topics = [];
      // paid chapters: titles stay searchable, their text does not
      const txt = (t) => (c.paid ? '' : t.slice(0, 300));
      for (const sec of materiSections(c.materiFull || c.materiHtml || '')) {
        topics.push(sec.title, ...sec.thms.map((t) => t.note));
        index.push({ m: 1, n: sec.num, c: c.title, s: '', k: c.part, title: sec.title, h: `${c.slug}/materi.html#${sec.id}`, t: txt(sec.text) });
        for (const t of sec.thms) index.push({ m: 2, n: t.label, c: c.title, s: '', k: c.part + ' ' + sec.title, title: t.note, h: `${c.slug}/materi.html#${sec.id}`, t: txt(t.text) });
      }
      write(`${book.slug}/${c.slug}/index.html`, tpl.chapterPage({ site, book, chapter: c, prev: chapters[ci - 1], next: chapters[ci + 1] }));
      if (c.materiHtml) write(`${book.slug}/${c.slug}/materi.html`, tpl.materiPage({ site, book, chapter: c, prev: chapters[ci - 1], next: chapters[ci + 1] }));
      write(
        `${book.slug}/print/${c.slug}.html`,
        tpl.printPage({ site, book, rel: '../../', heading: c.title, chapterNumber: c.number, items: c.problems, backHref: `../${c.slug}/index.html` }),
      );
      c.problems.forEach((p, k) => {
        const link = (x) => x && { href: `../${x.slug}/index.html`, label: x.number };
        write(`${book.slug}/${c.slug}/${p.slug}/index.html`, tpl.problemPage({ site, book, chapter: c, problem: p, prev: link(c.problems[k - 1]), next: link(c.problems[k + 1]) }));
        write(
          `${book.slug}/${c.slug}/${p.slug}/print.html`,
          tpl.printPage({ site, book, rel: '../../../', heading: `Soal ${p.number}`, chapterNumber: null, items: [p], backHref: 'index.html' }),
        );
        index.push({
          n: p.number, l: p.level, u: p.uraian ? 1 : 0, a: p.answerHash ? 1 : 0, c: c.title, s: p.source,
          k: c.part + ' ' + topics.join(' '),
          h: `${c.slug}/${p.slug}/index.html`,
          t: p.paid ? '' : plainText(p.statementHtml).slice(0, 700),
        });
      });
    });
    fs.writeFileSync(path.join(DIST, book.slug, 'search.json'), JSON.stringify(index));
    // problem list for random sets and mock exams (statements are read from the problem pages)
    fs.writeFileSync(path.join(DIST, book.slug, 'paket.json'), JSON.stringify(chapters.flatMap((c) => c.problems.map((p) => ({
      id: p.id, n: p.number, l: p.level, u: p.uraian ? 1 : 0, a: p.answerHash || '', c: c.slug, ct: c.title, s: p.source || '', h: `${c.slug}/${p.slug}/index.html`,
    })))));
  }

  // Editor previews of existing figures (statements, hints and materials only, never solutions)
  {
    const figDir = path.join(DIST, 'editor', 'fig');
    fs.mkdirSync(figDir, { recursive: true });
    const idx = {};
    for (const [key, hash] of tikz.figureIndex()) {
      idx[key] = hash;
      const f = path.join(tikz.CACHE_DIR, `${hash}.svg`);
      if (fs.existsSync(f)) fs.copyFileSync(f, path.join(figDir, `${hash}.svg`));
    }
    fs.writeFileSync(path.join(figDir, 'index.json'), JSON.stringify(idx));
  }

  berversi.simpan();

  // tikz-cache/ is never cleaned here: a picture that was drawn stays, also while its problem is a draft

  if (site.kelas.aktif) console.log(`Paid classes on: ${books.reduce((n, b) => n + (b.kelasFiles || []).length, 0)} encrypted files, ${buyers.length} buyer accounts.`);
  console.log(`Built ${books.length} books, ${count} problems, ${wrapped.length} accounts → dist/  (${errors} errors, ${warnings} warnings)`);
  if (errors) process.exit(1);
}

// Visible text of rendered HTML (KaTeX's visual glyphs, never the TeX source)
// Sections of a chapter's materials (h2/h3 with ids), with their text and named theorems.
function materiSections(html) {
  const out = [];
  const re = /<h([23]) class="mat-(?:sub)?section" id="([^"]+)"><span class="mat-num">([^<]*)<\/span>\s*([\s\S]*?)<\/h\1>/g;
  const heads = [];
  let m;
  while ((m = re.exec(html))) heads.push({ id: m[2], num: m[3], title: plainText(m[4]), start: m.index, end: re.lastIndex });
  heads.forEach((h, i) => {
    const body = html.slice(h.end, heads[i + 1] ? heads[i + 1].start : html.length);
    const thms = [];
    const tre = /<span class="thm-label">([^<]*)<\/span>\s*<span class="thm-note">\(([\s\S]*?)\)<\/span>/g;
    let t;
    while ((t = tre.exec(body))) thms.push({ label: t[1], note: plainText(t[2]), text: plainText(body.slice(tre.lastIndex, tre.lastIndex + 3000)).replace(/^\.\s*/, '') });
    out.push({ id: h.id, num: h.num, title: h.title, text: plainText(body.slice(0, 4000)), thms });
  });
  return out;
}

function plainText(html) {
  return html
    .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<span class="katex-html" aria-hidden="true">/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/<[^>]*$/, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/[​⁡]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

main().catch((e) => {
  console.error(e.stack || e.message);
  process.exit(1);
});

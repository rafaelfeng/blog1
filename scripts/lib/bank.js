// Problem database (content/bank/): file format, default classification, and
// the effective classification (editor's choice, else the automatic one).
//
// Shared by the site builder (Node), scripts/bank.js and the web editor (browser),
// so the site, the command line and the editor classify a problem the same way.
//
// A problem file (content/bank/soal/<kompetisi>/<tahun>/<id>.tex) is valid LaTeX:
//
//   % ---
//   % id: imo-2019-1
//   % status: terbit                 draf | tinjau | terbit (only terbit is published)
//   % sumber:                        where the problem comes from (required)
//   %   label: IMO 2019/1
//   %   kompetisi: IMO
//   %   tahun: 2019
//   %   jenjang: SMA              SD | SMP | SMA, for competitions held at several school levels
//   %   nomor: 1
//   %   bidang: ge                  al | ko | ge | tb, when the source names the field
//   %   url: https://...
//   %   diskusi: https://...         discussion thread (e.g. AoPS), linked under the problem
//   %   penulis: ...                 author or proposer, when known
//   %   atribusi: ...                line shown under the problem (required)
//   %   lisensi: ...                 license or permission (internal note, never shown)
//   %   asal: ...                    how it got here (upload, typed, import batch)
//   %   ditambahkan: 2026-12-17
//   % klasifikasi:                   the editor's choices; an empty field = automatic
//   %   tingkat: 7
//   %   topik: [al.fungsi]
//   % jawaban: 12                    short answer (enables the answer check)
//   % ---
//   \begin{problem} ... \end{problem}
//   \begin{problem-en} ... \end{problem-en}   optional: the same problem in English
//   \begin{hints} \hint{...} \hint{...} \end{hints}
//   \begin{solution} ... \end{solution}
//
// The automatic classification is computed, never stored, so improving the rules in
// taksonomi.yml / kompetisi.yml improves every problem the editor has not decided on.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('js-yaml'));
  else root.BankLib = factory(root.jsyaml);
})(typeof self !== 'undefined' ? self : this, function (yaml) {
  'use strict';

  var STATUS = ['draf', 'tinjau', 'terbit'];
  var JENIS = ['isian', 'uraian', 'pilihan-ganda'];
  var BAHASA = ['id', 'en'];
  var JENJANG = ['SD', 'SMP', 'SMA'];
  var KLAS_FIELDS = ['topik', 'tingkat', 'negara', 'kompetisi', 'tahun', 'jenis', 'bahasa'];
  var REQUIRED_SUMBER = ['label', 'atribusi'];

  // ------------------------------------------------------------------ file format
  function readGroup(s, i) {
    // s[i] === '{' ; returns [content, indexAfter]
    var d = 0;
    for (var k = i; k < s.length; k++) {
      var c = s[k];
      if (c === '\\') { k++; continue; }
      if (c === '{') d++;
      else if (c === '}' && --d === 0) return [s.slice(i + 1, k), k + 1];
    }
    throw new Error('kurung kurawal tidak seimbang');
  }
  function env(src, name) {
    var b = src.indexOf('\\begin{' + name + '}');
    if (b < 0) return null;
    var e = src.lastIndexOf('\\end{' + name + '}');
    if (e < b) throw new Error('\\begin{' + name + '} tanpa \\end{' + name + '}');
    return src.slice(b + name.length + 8, e).trim();
  }
  function commands(src, name) {
    var out = [], re = new RegExp('\\\\' + name + '\\s*\\{', 'g'), m;
    while ((m = re.exec(src))) {
      var g = readGroup(src, m.index + m[0].length - 1);
      out.push(g[0].trim());
      re.lastIndex = g[1];
    }
    return out;
  }

  // text -> { meta, statement, hints[], solution }
  function parseFile(text) {
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var meta = {}, start = 0;
    if (/^%\s*---\s*$/.test(lines[0] || '')) {
      var end = -1;
      for (var k = 1; k < lines.length; k++) if (/^%\s*---\s*$/.test(lines[k])) { end = k; break; }
      if (end < 0) throw new Error('header dimulai dengan "% ---" tapi tidak ditutup');
      meta = yaml.load(lines.slice(1, end).map(function (l) { return l.replace(/^%\s?/, ''); }).join('\n')) || {};
      start = end + 1;
    }
    var body = lines.slice(start).join('\n');
    var hintsSrc = env(body, 'hints');
    return {
      meta: meta,
      statement: env(body, 'problem'),
      english: env(body, 'problem-en') || '',
      hints: hintsSrc ? commands(hintsSrc, 'hint') : [],
      solution: env(body, 'solution') || '',
    };
  }

  // drop empty values so files stay short
  function clean(o) {
    if (Array.isArray(o)) return o.map(clean).filter(function (v) { return v !== undefined; });
    if (o && typeof o === 'object') {
      var r = {};
      Object.keys(o).forEach(function (k) {
        var v = clean(o[k]);
        if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)) return;
        r[k] = v;
      });
      return r;
    }
    return o;
  }
  var META_ORDER = ['id', 'status', 'sumber', 'klasifikasi', 'jawaban', 'periksa', 'asli', 'catatan'];
  function serializeFile(p) {
    var m = clean(p.meta || {});
    var ordered = {};
    META_ORDER.concat(Object.keys(m)).forEach(function (k) { if (k in m && !(k in ordered)) ordered[k] = m[k]; });
    var head = yaml.dump(ordered, { lineWidth: -1, flowLevel: 3 }).trimEnd().split('\n').map(function (l) { return '% ' + l; }).join('\n');
    var out = '% ---\n' + head + '\n% ---\n';
    out += '\\begin{problem}\n' + String(p.statement || '').trim() + '\n\\end{problem}\n';
    // the problem in English, when the source gives both (shown with a language switch)
    if (String(p.english || '').trim()) out += '\n\\begin{problem-en}\n' + String(p.english).trim() + '\n\\end{problem-en}\n';
    var hints = (p.hints || []).filter(function (h) { return String(h).trim(); });
    if (hints.length) out += '\n\\begin{hints}\n' + hints.map(function (h) { return '  \\hint{' + String(h).trim() + '}'; }).join('\n') + '\n\\end{hints}\n';
    if (String(p.solution || '').trim()) out += '\n\\begin{solution}\n' + String(p.solution).trim() + '\n\\end{solution}\n';
    return out;
  }

  // where a problem file lives
  function slug(s) {
    return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  function pathFor(meta) {
    var s = meta.sumber || {};
    return 'content/bank/soal/' + (slug(s.kompetisi) || 'lain') + '/' + (s.tahun ? String(s.tahun) : 'tanpa-tahun') + '/' + slug(meta.id) + '.tex';
  }

  // ------------------------------------------------------------------ checks
  function balanced(s) {
    var d = 0;
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '{') d++;
      else if (s[i] === '}' && --d < 0) return false;
    }
    return d === 0;
  }
  function validate(p, tax) {
    var errs = [], m = p.meta || {}, s = m.sumber || {};
    if (!m.id || !/^[a-z0-9][a-z0-9-]*$/.test(String(m.id))) errs.push('id harus huruf kecil, angka, dan tanda "-"');
    if (m.status && STATUS.indexOf(m.status) < 0) errs.push('status harus ' + STATUS.join(', '));
    REQUIRED_SUMBER.forEach(function (f) { if (!String(s[f] || '').trim()) errs.push('sumber.' + f + ' wajib diisi'); });
    if (s.url && !/^https?:\/\/\S+$/.test(s.url)) errs.push('sumber.url harus tautan http(s)');
    if (s.diskusi && !/^https?:\/\/\S+$/.test(s.diskusi)) errs.push('sumber.diskusi harus tautan http(s)');
    if (s.jenjang && JENJANG.indexOf(s.jenjang) < 0) errs.push('sumber.jenjang harus ' + JENJANG.join(', '));
    if (p.statement === null || !String(p.statement).trim()) errs.push('soal kosong (\\begin{problem} ... \\end{problem})');
    ['statement', 'solution'].forEach(function (f) { if (p[f] && !balanced(p[f])) errs.push('kurung kurawal tidak seimbang di ' + f); });
    (p.hints || []).forEach(function (h, k) { if (!balanced(h)) errs.push('kurung kurawal tidak seimbang di petunjuk ' + (k + 1)); });
    var k = m.klasifikasi || {};
    if (k.tingkat !== undefined && !(Number(k.tingkat) >= 1 && Number(k.tingkat) <= 10)) errs.push('klasifikasi.tingkat harus 1 sampai 10');
    if (k.jenis && JENIS.indexOf(k.jenis) < 0) errs.push('klasifikasi.jenis harus ' + JENIS.join(', '));
    if (tax && k.topik) [].concat(k.topik).forEach(function (t) { if (!topicById(tax, t)) errs.push('topik "' + t + '" tidak ada di taksonomi.yml'); });
    return errs;
  }

  // ------------------------------------------------------------------ taxonomy helpers
  function topics(tax) {
    var out = [];
    (tax.bidang || []).forEach(function (b) { (b.topik || []).forEach(function (t) { out.push(Object.assign({ bidang: b.id, bidangNama: b.nama }, t)); }); });
    return out;
  }
  function topicById(tax, id) { return topics(tax).filter(function (t) { return t.id === id; })[0] || null; }
  function bidangById(tax, id) { return (tax.bidang || []).filter(function (b) { return b.id === id; })[0] || null; }
  function starsFor(tingkat, tax) {
    var row = tax && tax.tingkat && tax.tingkat[tingkat];
    if (row && row.bintang) return row.bintang;
    return tingkat <= 2 ? 1 : tingkat <= 4 ? 2 : 3;
  }

  // ------------------------------------------------------------------ source label
  function competition(reg, name) {
    var n = String(name || '').trim().toLowerCase();
    if (!n) return null;
    for (var i = 0; i < reg.length; i++) {
      var c = reg[i];
      if (String(c.kode).toLowerCase() === n) return c;
      var al = [c.kode].concat(c.alias || []);
      for (var j = 0; j < al.length; j++) if (String(al[j]).toLowerCase() === n) return c;
    }
    return null;
  }
  // "AIME 2019 I/5", "IMO 2019 P1", "ISL 2018 G3", "OSN 2017 Soal 4", "OSP 2019 no. 12"
  function parseLabel(label, reg) {
    var s = String(label || '').trim();
    var out = { kompetisi: null, tahun: null, babak: null, nomor: null };
    var low = s.toLowerCase();
    for (var i = 0; i < reg.length && !out.kompetisi; i++) {
      var al = (reg[i].alias || []).concat([reg[i].kode]);
      for (var j = 0; j < al.length; j++) {
        var a = String(al[j]).toLowerCase();
        if (low.indexOf(a) === 0 && !/[a-z0-9]/.test(low.charAt(a.length))) { out.kompetisi = reg[i].kode; s = s.slice(a.length); break; }
      }
    }
    var y = /\b((?:19|20)\d\d)\b/.exec(s);
    if (y) { out.tahun = Number(y[1]); s = s.slice(y.index + 4); }
    var n = /(?:^|[\s\/#.]|p|soal|problem|no\.?)\s*([ACGN]?\d{1,2})\s*$/i.exec(s.trim());
    if (n) {
      out.nomor = n[1].toUpperCase();
      var before = s.trim().slice(0, s.trim().length - n[0].length).replace(/[\/#\s]+$/, '').trim();
      if (before && !/^(p|soal|problem|no\.?)$/i.test(before)) out.babak = before.replace(/^[-–,]\s*/, '');
    }
    return out;
  }
  function numberOf(nomor) { var m = /(\d+)/.exec(String(nomor || '')); return m ? Number(m[1]) : null; }
  // tingkat: a number, a table by problem number, or a table by round whose values are
  // again a number or a table by problem number ({ Penyisihan: 2, Final: { "1-5": 4, "*": 5 } })
  // individual and team contests of one competition (sumber.peserta)
  var PESERTA = { individu: 'Individu', beregu: 'Beregu' };
  // the round a problem belongs to, as one name: "Final Beregu", "Individu", "Penyisihan"
  function roundName(s) {
    s = s || {};
    var b = s.babak ? String(s.babak) : '';
    var p = PESERTA[s.peserta] || '';
    return [b, p && b.toLowerCase().indexOf(p.toLowerCase()) < 0 ? p : ''].filter(Boolean).join(' ');
  }
  function difficultyFor(comp, nomor, babak) {
    if (!comp || comp.tingkat === undefined) return null;
    return levelIn(comp.tingkat, nomor, babak);
  }
  function levelIn(t, nomor, babak) {
    if (typeof t === 'number') return t;
    if (!t || typeof t !== 'object') return null;
    var keys = Object.keys(t);
    var rounds = keys.filter(function (k) { return !/^(\d+(\s*-\s*\d+)?|\*)$/.test(k.trim()); });
    if (rounds.length) {
      var b = String(babak || '').toLowerCase();
      var hit = rounds.filter(function (k) { return b && b.indexOf(k.toLowerCase()) >= 0; })[0];
      if (hit) return levelIn(t[hit], nomor, null);
      return t['*'] !== undefined ? levelIn(t['*'], nomor, null) : null;
    }
    var n = numberOf(nomor);
    if (n !== null) {
      if (t[n] !== undefined) return Number(t[n]);
      for (var i = 0; i < keys.length; i++) {
        var r = /^(\d+)\s*-\s*(\d+)$/.exec(keys[i]);
        if (r && n >= Number(r[1]) && n <= Number(r[2])) return Number(t[keys[i]]);
      }
    }
    return t['*'] !== undefined ? Number(t['*']) : null;
  }

  // ------------------------------------------------------------------ automatic classification
  // LaTeX -> lower-case text that keeps command names ("\angle") and plain words
  function normalize(src) {
    return ' ' + String(src || '').toLowerCase()
      .replace(/\\%/g, ' persen ').replace(/%[^\n]*/g, ' ')
      .replace(/\\(?:left|right|big|bigg|displaystyle|mathrm|text|textbf|emph)\b/g, ' ')
      .replace(/\$/g, ' ')
      .replace(/\s+/g, ' ') + ' ';
  }
  function hasKey(text, key) {
    key = String(key).toLowerCase();
    if (key.charAt(0) === '\\' || /[^a-z\u00c0-\u024f\s-]/.test(key)) return text.indexOf(key) >= 0;
    // words: match at a word start (so "prime" matches "primes", not "comprime")
    var re = new RegExp('(^|[^a-z\u00c0-\u024f])' + key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return re.test(text);
  }
  var ISL_LETTER = { A: 'al', C: 'ko', G: 'ge', N: 'tb' };

  // ---- words of a problem, for the topic model (scripts/lib/topik-model.js)
  // English terms become Indonesian ones, longest phrase first ("right triangle" before "triangle")
  function glossaryIndex(glos) {
    var map = {}, keys = Object.keys(glos || {}).sort(function (a, b) { return b.length - a.length; });
    keys.forEach(function (k) { map[k.toLowerCase()] = String(glos[k]).toLowerCase(); });
    var esc = keys.map(function (k) { return k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    return { map: map, re: esc.length ? new RegExp('(^|[^a-z\\\\])(' + esc.join('|') + ')(e?s)?(?![a-z])', 'g') : null };
  }
  // answer choices, pictures and layout say little about the topic
  function withoutChoices(src) {
    return String(src || '')
      .replace(/\\begin\{(tikzpicture|asy)\}[\s\S]*?\\end\{\1\}/g, ' ')
      .replace(/\\includegraphics(\[[^\]]*\])?\{[^}]*\}/g, ' ')
      .replace(/\\choices[\s\S]*$/, ' ')
      .replace(/\\begin\{enumerate\}\s*\[label=\\alph\*?[\s\S]*?\\end\{enumerate\}/g, ' ');
  }
  var STOP = {};
  'yang dan dari pada untuk dengan adalah ini itu di ke dalam oleh sebagai juga maka jika atau tersebut tentukan misalkan diketahui diberikan nilai the of and a an is are in to that be with for on by as if it from at this which when let its has have two'.split(' ').forEach(function (w) { STOP[w] = 1; });
  function features(src, g) {
    var t = normalize(withoutChoices(src));
    if (g && g.re) t = t.replace(g.re, function (m, pre, w) { return pre + g.map[w]; }).replace(g.re, function (m, pre, w) { return pre + g.map[w]; });
    var out = {};
    (t.match(/\\[a-z]+/g) || []).forEach(function (c) { if (!/^\\(begin|end|item|frac|dfrac|tfrac|cdot|times|dots|ldots|cdots|quad|qquad|overline|label|left|right|center|small|bf|it)$/.test(c)) out[c] = 1; });
    var words = t.replace(/\\[a-z]+/g, ' ').match(/[a-z\u00c0-\u024f]{3,}(?:-[a-z]{3,})?/g) || [];
    words.forEach(function (w, i) {
      if (STOP[w]) return;
      out[w] = 1;
      var n = words[i + 1];
      if (n && !STOP[n]) out[w + ' ' + n] = 1;
    });
    if (/[a-z]\([a-z0-9+\-]+\)/.test(t)) out['#f(x)'] = 1;
    if (/[a-z]\^\{?[2-9n]/.test(t)) out['#pangkat'] = 1;
    if (/[a-z0-9]\^\{?[a-z]/.test(t)) out['#eksponen'] = 1;
    if (/_\{?(n|i|k|1)\b/.test(t)) out['#indeks'] = 1;
    if (/[^<>]=/.test(t)) out['#sama'] = 1;
    return Object.keys(out);
  }
  // the model's probability for every topic
  function modelScores(statement, tax) {
    var m = tax.model;
    if (!m) return null;
    if (!m._g) Object.defineProperty(m, '_g', { value: glossaryIndex(m.glos), enumerable: false });
    var known = features(statement, m._g).filter(function (f) { return Object.prototype.hasOwnProperty.call(m.kata, f); });
    if (!known.length) return null;
    var norm = Math.sqrt(known.reduce(function (s, f) { return s + m.kata[f][0] * m.kata[f][0]; }, 0));
    var z = m.bias.slice(), why = {};
    known.forEach(function (f) {
      var row = m.kata[f][1];
      Object.keys(row).forEach(function (k) { z[k] += row[k] / norm; (why[k] = why[k] || []).push([row[k], f]); });
    });
    var max = Math.max.apply(null, z), sum = 0;
    z = z.map(function (x) { var v = Math.exp(x - max); sum += v; return v; });
    var out = {};
    m.topik.forEach(function (id, k) {
      out[id] = { p: z[k] / sum, why: (why[k] || []).sort(function (a, b) { return b[0] - a[0]; }).filter(function (x) { return x[0] > 0 && x[1].charAt(0) !== '#'; }).slice(0, 3).map(function (x) { return x[1]; }) };
    });
    return out;
  }

  // Topics from two readings: the keywords of taksonomi.yml and the model trained on the book
  // and on the editor's own choices. Each topic weighs (0.1 + probability) x (1 + keyword score)^1.5;
  // the field (bidang) is the one with the largest total. The two constants were chosen by
  // cross-validation on checked problems.
  // hintBidang: the field is known, from the problem's code (ISL "A3") or from the source file
  // (dariBerkas). Those files count trigonometry as algebra, here it is a topic of geometry.
  function guessTopics(statement, tax, hintBidang, dariBerkas) {
    var fits = function (t) { return t.bidang === hintBidang || (dariBerkas && hintBidang === 'al' && t.id === 'ge.trigonometri'); };
    var text = normalize(withoutChoices(statement));
    var model = modelScores(statement, tax);
    var scored = topics(tax).map(function (t) {
      var hits = [], score = 0;
      (t.kuat || []).forEach(function (k) { if (hasKey(text, k)) { score += 3; hits.push(k); } });
      (t.kata || []).forEach(function (k) { if (hasKey(text, k)) { score += 1; hits.push(k); } });
      var m = model && model[t.id];
      if (m) m.why.forEach(function (w) { if (hits.length < 4 && hits.indexOf(w) < 0) hits.push(w); });
      return { t: t, key: score, hits: hits, w: (m ? 0.1 + m.p : 1) * Math.pow(1 + score, 1.5) * (hintBidang && !fits(t) ? 0 : 1) };
    });
    var total = scored.reduce(function (s, x) { return s + x.w; }, 0) || 1;
    var byBidang = {};
    scored.forEach(function (x) { x.w /= total; byBidang[x.t.bidang] = (byBidang[x.t.bidang] || 0) + x.w; });
    if (!hintBidang && !model && !scored.some(function (x) { return x.key; })) return { bidang: null, topik: [], yakin: 0, alasan: 'tidak ada kata kunci yang cocok' };
    var best = Object.keys(byBidang).sort(function (a, b) { return byBidang[b] - byBidang[a]; })[0];
    if (hintBidang && !(dariBerkas && byBidang[best])) best = hintBidang;
    var inField = scored.filter(function (x) { return x.t.bidang === best && x.w > 0; }).sort(function (a, b) { return b.w - a.w; });
    var top = inField.length ? inField[0].w : 0;
    var chosen = inField.filter(function (x, i) { return i === 0 || (i === 1 && x.w >= top * 0.5); });
    var b = bidangById(tax, best);
    // how sure: the share of the chosen topics, 0-100
    var yakin = Math.round(100 * chosen.reduce(function (s, x) { return s + x.w; }, 0));
    return {
      bidang: best,
      topik: chosen.map(function (x) { return x.t.id; }),
      yakin: yakin,
      alasan: (b ? b.nama : best) + (hintBidang ? (dariBerkas ? ' (dari berkas)' : ' (kode soal)') : '') + (chosen.length ? ': ' + chosen.map(function (x) { return x.t.nama + ' [' + x.hits.slice(0, 4).join(', ') + ']'; }).join('; ') : '') + '; yakin ' + yakin + '%',
    };
  }
  function guessJenis(statement) {
    var t = normalize(statement);
    if (/\(a\)[\s\S]*\(b\)[\s\S]*\(c\)[\s\S]*\(d\)/.test(t) || /\\choices|\\pilihan/.test(t)) return 'pilihan-ganda';
    if (/(^|\W)(prove|show that|buktikan|tunjukkan)(\W|$)/.test(t)) return 'uraian';
    if (/(^|\W)(find all|determine all|tentukan semua|carilah semua)(\W|$)/.test(t)) return 'uraian';
    return 'isian';
  }
  function guessBahasa(statement) {
    var t = normalize(withoutChoices(statement)).replace(/\\[a-z]+/g, ' ');
    var count = function (words) { return words.reduce(function (s, w) { return s + (t.match(new RegExp('(^|\\W)' + w + '(?=\\W)', 'g')) || []).length; }, 0); };
    var en = count(['the', 'of', 'and', 'that', 'is', 'let', 'find', 'prove', 'such', 'all', 'with', 'are']);
    var id = count(['yang', 'dan', 'adalah', 'dari', 'tentukan', 'misalkan', 'bilangan', 'buktikan', 'sehingga', 'semua', 'dengan', 'untuk']);
    return id >= en ? 'id' : 'en';
  }

  // school level: written in the source, else read from its label, round or attribution, else
  // the competition's own level (jenjang: in kompetisi.yml; a list = held at several levels,
  // the first one is assumed)
  function jenjangOf(s, comp) {
    if (s.jenjang) return { v: s.jenjang, alasan: 'ditulis di sumber' };
    var text = [s.label, s.babak, s.atribusi, s.kompetisi].join(' ');
    var m = /(^|[^A-Za-z])(SD|SMP|SMA)(?![A-Za-z])/.exec(text);
    if (m) return { v: m[2], alasan: 'dari label atau atribusi (' + m[2] + ')' };
    var j = comp ? [].concat(comp.jenjang || []) : [];
    if (j.length > 1) return { v: comp.jenjang_bawaan || j[j.length - 1], alasan: comp.kode + ' punya jenjang ' + j.join(', ') + '; dianggap ' + (comp.jenjang_bawaan || j[j.length - 1]) + ' karena sumber tidak menyebutkannya' };
    return j.length ? { v: j[0], alasan: 'jenjang ' + comp.kode } : { v: null, alasan: 'belum diketahui' };
  }

  // ---- difficulty from the text itself
  // Signals that make a problem harder or easier than its place in the paper suggests.
  // Returns { nilai, tanda[] }: about -1.5 (one direct step) to +1.5 (proof, several ideas).
  var TOPIK_BERAT = { 'al.fungsi': 0.3, 'al.ketaksamaan': 0.3, 'ko.graf': 0.3, 'ko.invarian': 0.4, 'ko.sarang-merpati': 0.3, 'ge.ceva-menelaus': 0.4, 'ge.titik-istimewa': 0.4, 'tb.diophantine': 0.3, 'al.aritmetika': -0.4, 'ge.sudut': -0.1 };
  function contentLevel(statement, topik, comp) {
    var src = withoutChoices(statement), t = normalize(src);
    var words = (t.replace(/\\[a-z]+/g, ' ').match(/[a-z\u00c0-\u024f]{2,}/g) || []).length;
    var v = 0, tanda = [];
    function add(x, name) { v += x; tanda.push((x > 0 ? '+ ' : '− ') + name); }
    // a proof is nothing special in a proof contest
    if (!(comp && comp.jenis === 'uraian') && /(^|\W)(prove|show that|buktikan|tunjukkan)(\W|$)/.test(t)) add(0.7, 'perlu bukti');
    if (/(^|\W)(find all|determine all|tentukan semua|carilah semua|semua fungsi|all functions)(\W|$)/.test(t)) add(0.4, 'mencari semua solusi');
    if (/for (all|every|each|any)|untuk (semua|setiap|sebarang)|there (exists?|is a)|terdapat/.test(t)) add(0.2, 'kuantor');
    if (words > 70) add(0.4, 'soal panjang'); else if (words < 14) add(-0.4, 'soal pendek');
    if (/^\s*(nilai dari|hasil dari|hitung|sederhanakan|what is|evaluate|simplify|compute|the value of|bentuk sederhana)/.test(t)) add(-0.4, 'hitung langsung');
    if (/\\(sum|prod|binom|lfloor|equiv|pmod|varphi)/.test(t)) add(0.2, 'notasi lanjut');
    var b = (topik || []).reduce(function (m, id) { var x = TOPIK_BERAT[id] || 0; return Math.abs(x) > Math.abs(m) ? x : m; }, 0);
    if (Math.abs(b) >= 0.3) add(b, b > 0 ? 'topik lanjut' : 'soal cerita');
    return { nilai: Math.round(v * 10) / 10, tanda: tanda };
  }

  // p = { meta, statement } -> automatic classification (with reasons)
  function classify(p, tax, reg) {
    var m = p.meta || {}, s = m.sumber || {};
    var parsed = parseLabel(s.label, reg);
    var kode = s.kompetisi || parsed.kompetisi;
    var comp = competition(reg, kode);
    var tahun = s.tahun || parsed.tahun || null;
    var nomor = s.nomor !== undefined && s.nomor !== null && s.nomor !== '' ? String(s.nomor) : parsed.nomor;
    var letter = comp && comp.kode_bidang && /^[ACGN]/.test(String(nomor || '')) ? ISL_LETTER[String(nomor).charAt(0)] : null;
    var tg = guessTopics(p.statement, tax, letter || (bidangById(tax, s.bidang) ? s.bidang : null), !letter);
    var babak = s.babak || parsed.babak || '';
    var peserta = s.peserta || (/\b(beregu|team|tim)\b/i.test(babak) ? 'beregu' : /\b(individu|individual)\b/i.test(babak) ? 'individu' : null);
    var tingkat = difficultyFor(comp, nomor, [babak, PESERTA[peserta] || ''].join(' ').trim());
    var alasan = { topik: tg.alasan };
    var jj = jenjangOf(s, comp);
    alasan.jenjang = jj.alasan;
    var dasar = tingkat, isi = contentLevel(p.statement, tg.topik, comp);
    if (dasar === null) {
      dasar = { SD: 1, SMP: 2, SMA: 3 }[jj.v] || 4;
      alasan.tingkat = (comp ? 'tingkat ' + comp.kode + ' belum diatur di kompetisi.yml' : 'kompetisi tidak dikenal') + ': nilai awal ' + dasar;
    } else alasan.tingkat = comp.kode + (babak ? ' ' + babak : '') + (nomor ? ' nomor ' + nomor : '') + ': ' + dasar + ' (kompetisi.yml)';
    // the text moves the level by one step at most, and only when several signals agree
    var geser = isi.nilai >= 0.8 ? 1 : isi.nilai <= -0.8 ? -1 : 0;
    tingkat = Math.max(1, Math.min(10, dasar + geser));
    if (tingkat !== dasar) alasan.tingkat += ', ' + (geser > 0 ? 'naik' : 'turun') + ' 1 karena isi soal';
    if (isi.tanda.length) alasan.tingkat += ' [' + isi.tanda.join(', ') + ']';
    var jenis = guessJenis(p.statement);
    if (comp && comp.jenis && jenis !== 'pilihan-ganda' && !(comp.jenis === 'isian' && jenis === 'uraian' && /prove|buktikan/i.test(p.statement || ''))) jenis = comp.jenis;
    return {
      bidang: tg.bidang,
      yakinTopik: tg.yakin,
      topik: tg.topik,
      tingkat: tingkat,
      negara: s.negara || (comp ? comp.negara : null),
      kompetisi: comp ? comp.kode : (kode || null),
      tahun: tahun ? Number(tahun) : null,
      nomor: nomor || null,
      babak: s.babak || parsed.babak || null,
      peserta: peserta,
      jenjang: jj.v,
      jenis: jenis,
      bahasa: guessBahasa(p.statement),
      alasan: alasan,
    };
  }

  // editor's choice wins, field by field
  function effective(p, tax, reg) {
    var auto = classify(p, tax, reg);
    var ed = (p.meta && p.meta.klasifikasi) || {};
    var out = { auto: auto, edited: [] };
    KLAS_FIELDS.forEach(function (f) {
      var v = ed[f];
      var set = !(v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length));
      out[f] = set ? (f === 'topik' ? [].concat(v) : f === 'tingkat' || f === 'tahun' ? Number(v) : v) : auto[f];
      if (set) out.edited.push(f);
    });
    var first = out.topik && out.topik[0] && topicById(tax, out.topik[0]);
    out.bidang = first ? first.bidang : auto.bidang;
    out.nomor = auto.nomor;
    out.babak = auto.babak;
    out.peserta = auto.peserta;
    out.jenjang = auto.jenjang;
    out.bintang = starsFor(out.tingkat, tax);
    return out;
  }

  return {
    STATUS: STATUS, JENJANG: JENJANG, jenjangOf: jenjangOf, contentLevel: contentLevel, JENIS: JENIS, BAHASA: BAHASA, KLAS_FIELDS: KLAS_FIELDS, REQUIRED_SUMBER: REQUIRED_SUMBER,
    parseFile: parseFile, serializeFile: serializeFile, pathFor: pathFor, slug: slug, validate: validate, balanced: balanced,
    topics: topics, topicById: topicById, bidangById: bidangById, starsFor: starsFor,
    competition: competition, parseLabel: parseLabel, difficultyFor: difficultyFor, PESERTA: PESERTA, roundName: roundName,
    classify: classify, effective: effective, features: features, glossaryIndex: glossaryIndex,
  };
});

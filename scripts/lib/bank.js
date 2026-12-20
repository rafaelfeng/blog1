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
//   %   nomor: 1
//   %   url: https://...
//   %   diskusi: https://...         discussion thread (e.g. AoPS), linked under the problem
//   %   penulis: ...                 author or proposer, when known
//   %   atribusi: ...                line shown under the problem (required)
//   %   lisensi: ...                 license or permission (required)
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
  var KLAS_FIELDS = ['topik', 'tingkat', 'negara', 'kompetisi', 'tahun', 'jenis', 'bahasa'];
  var REQUIRED_SUMBER = ['label', 'atribusi', 'lisensi'];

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
      .replace(/%[^\n]*/g, ' ')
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

  function guessTopics(statement, tax, hintBidang) {
    var text = normalize(statement);
    var scored = topics(tax).map(function (t) {
      var hits = [], score = 0;
      (t.kuat || []).forEach(function (k) { if (hasKey(text, k)) { score += 3; hits.push(k); } });
      (t.kata || []).forEach(function (k) { if (hasKey(text, k)) { score += 1; hits.push(k); } });
      if (hintBidang && t.bidang === hintBidang) score += 2;
      return { t: t, score: score, hits: hits };
    });
    var byBidang = {};
    scored.forEach(function (x) { byBidang[x.t.bidang] = (byBidang[x.t.bidang] || 0) + x.score; });
    var best = hintBidang || Object.keys(byBidang).sort(function (a, b) { return byBidang[b] - byBidang[a]; })[0];
    if (!best || !byBidang[best]) return { bidang: null, topik: [], alasan: 'tidak ada kata kunci yang cocok' };
    var inField = scored.filter(function (x) { return x.t.bidang === best && x.score > 0; }).sort(function (a, b) { return b.score - a.score; });
    var top = inField.length ? inField[0].score : 0;
    var chosen = inField.filter(function (x, i) { return i < 2 && x.score >= Math.max(2, top * 0.6); });
    if (!chosen.length && inField.length) chosen = [inField[0]];
    var b = bidangById(tax, best);
    return {
      bidang: best,
      topik: chosen.map(function (x) { return x.t.id; }),
      alasan: (b ? b.nama : best) + (hintBidang ? ' (kode soal)' : '') + (chosen.length ? ': ' + chosen.map(function (x) { return x.t.nama + ' [' + x.hits.slice(0, 4).join(', ') + ']'; }).join('; ') : ''),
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
    var t = normalize(statement).replace(/\\[a-z]+/g, ' ');
    var count = function (words) { return words.reduce(function (s, w) { return s + (t.match(new RegExp('(^|\\W)' + w + '(?=\\W)', 'g')) || []).length; }, 0); };
    var en = count(['the', 'of', 'and', 'that', 'is', 'let', 'find', 'prove', 'such', 'all', 'with', 'are']);
    var id = count(['yang', 'dan', 'adalah', 'dari', 'tentukan', 'misalkan', 'bilangan', 'buktikan', 'sehingga', 'semua', 'dengan', 'untuk']);
    return id >= en ? 'id' : 'en';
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
    var tg = guessTopics(p.statement, tax, letter);
    var babak = s.babak || parsed.babak || '';
    var peserta = s.peserta || (/\b(beregu|team|tim)\b/i.test(babak) ? 'beregu' : /\b(individu|individual)\b/i.test(babak) ? 'individu' : null);
    var tingkat = difficultyFor(comp, nomor, [babak, PESERTA[peserta] || ''].join(' ').trim());
    var alasan = { topik: tg.alasan };
    if (tingkat === null) { tingkat = 4; alasan.tingkat = comp ? 'tingkat ' + comp.kode + ' belum diatur di kompetisi.yml' : 'kompetisi tidak dikenal: nilai tengah'; }
    else alasan.tingkat = comp.kode + (babak ? ' ' + babak : '') + (nomor ? ' nomor ' + nomor : '') + ' (kompetisi.yml)';
    var jenis = guessJenis(p.statement);
    if (comp && comp.jenis && jenis !== 'pilihan-ganda' && !(comp.jenis === 'isian' && jenis === 'uraian' && /prove|buktikan/i.test(p.statement || ''))) jenis = comp.jenis;
    return {
      bidang: tg.bidang,
      topik: tg.topik,
      tingkat: tingkat,
      negara: s.negara || (comp ? comp.negara : null),
      kompetisi: comp ? comp.kode : (kode || null),
      tahun: tahun ? Number(tahun) : null,
      nomor: nomor || null,
      babak: s.babak || parsed.babak || null,
      peserta: peserta,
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
    out.bintang = starsFor(out.tingkat, tax);
    return out;
  }

  return {
    STATUS: STATUS, JENIS: JENIS, BAHASA: BAHASA, KLAS_FIELDS: KLAS_FIELDS, REQUIRED_SUMBER: REQUIRED_SUMBER,
    parseFile: parseFile, serializeFile: serializeFile, pathFor: pathFor, slug: slug, validate: validate, balanced: balanced,
    topics: topics, topicById: topicById, bidangById: bidangById, starsFor: starsFor,
    competition: competition, parseLabel: parseLabel, difficultyFor: difficultyFor, PESERTA: PESERTA, roundName: roundName,
    classify: classify, effective: effective,
  };
});

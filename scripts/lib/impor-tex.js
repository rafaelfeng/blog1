// Reads the .tex file of an exam into questions for a contest or a quiz (kelola-kontes.html and
// kursus/susun.html, "Impor dari TeX"). No DOM; also runs in Node for the tests.
//
//   ImporTex.baca(text) -> { soal: [{ no, bagian, isi, opsi: [], jawaban, bahas }], catatan: [] }
//
// isi, opsi and bahas stay LaTeX. jawaban is a letter ("B", or "AC" for several right options), a
// value, or ''. Questions are \begin{problem|soal|question|...}, \question (class exam) or the \item
// of the numbered lists. Options are \choices{..}{..}, the environments choices/oneparchoices,
// a lettered list, or lines "(A) ... (B) ...". Pictures (tikzpicture, asy) are put aside first:
// their code has \item-like words, % and // that mean something else there.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./intake'), require('./tex'));
  else root.ImporTex = factory(root.Intake, root.OSNTex);
})(typeof self !== 'undefined' ? self : this, function (Intake, Tex) {
  'use strict';
  var SOAL = 'problem|soal|prob|exercise|question|masalah', BAHAS = 'solution|sol|solusi|penyelesaian|pembahasan|jawab|proof';
  var KATA_BAHAS = 'Pembahasan|Solusi|Solution|Penyelesaian|Bukti|Proof', KATA_KUNCI = 'Kunci Jawaban|Jawaban|Kunci|Answer Key|Answer|Ans';

  function grup(s, i) { return s[i] === '{' ? Tex.readGroup(s, i) : null; }
  function lewati(s, i) { while (i < s.length && /\s/.test(s[i])) i++; return i; }
  // \nama{...} -> { isi, awal, akhir } or null
  function perintah(s, nama, dari) {
    var re = new RegExp('\\\\' + nama + '\\s*\\{', 'g'); re.lastIndex = dari || 0;
    var m = re.exec(s), g = m && grup(s, re.lastIndex - 1);
    return g ? { isi: g[0], awal: m.index, akhir: g[1] } : null;
  }
  function potong(s, a, b) { return s.slice(0, a) + s.slice(b); }

  // ---- pictures: \gambarimpor{n} stands for the n-th one until the end
  function sisihkan(t) {
    var gambar = [];
    function simpan(k) { gambar.push(k); return '\\gambarimpor{' + (gambar.length - 1) + '}'; }
    t = t.replace(/\[asy\]([\s\S]*?)\[\/asy\]/g, function (_, k) { return '\\begin{asy}' + k + '\\end{asy}'; });
    // a whole picture in comments, as some converters leave it, is still a picture of the question
    t = t.replace(/^[ \t]*%[ \t]?\\begin\{(tikzpicture|asy)\}[\s\S]*?^[ \t]*%[ \t]?\\end\{\1\}[^\n]*$/gm, function (b) { return b.replace(/^[ \t]*%[ \t]?/gm, ''); });
    // code in other comments is not
    var luar = '', re = /\\begin\{(tikzpicture|tikzcd|asy)\}/g, m, dari = 0;
    while ((m = re.exec(t))) {
      var baris = t.slice(t.lastIndexOf('\n', m.index) + 1, m.index);
      if (/(^|[^\\])%/.test(baris)) continue;
      var tutup = '\\end{' + m[1] + '}', j = t.indexOf(tutup, m.index);
      if (j < 0) break;
      luar += t.slice(dari, m.index) + simpan(t.slice(m.index, j + tutup.length));
      dari = re.lastIndex = j + tutup.length;
    }
    t = luar + t.slice(dari);
    // \tikz[..]{..} and \tikz[..] ... ;
    t = t.replace(/\\tikz(?![a-zA-Z])\s*(\[[^\]]*\])?\s*/g, '\\tikz$1\u0001');
    for (var i; (i = t.indexOf('\u0001')) >= 0;) {
      var a = t.lastIndexOf('\\tikz', i), opt = t.slice(a + 5, i), g = grup(t, i + 1), z = g ? g[1] : t.indexOf(';', i) + 1;
      if (!z) { t = potong(t, i, i + 1); continue; }
      t = t.slice(0, a) + simpan('\\begin{tikzpicture}' + opt + '\n' + (g ? g[0] : t.slice(i + 1, z)) + '\n\\end{tikzpicture}') + t.slice(z);
    }
    return { teks: t, gambar: gambar };
  }
  // settings of the file that its pictures need; tex.js hands them to the pictures after them
  function hiasan(t) {
    var isi = [], re = /\\(tikzset|definecolor|colorlet|pgfmathsetmacro)(?![a-zA-Z])/g, m;
    var n = { tikzset: 1, definecolor: 3, colorlet: 2, pgfmathsetmacro: 2 };
    while ((m = re.exec(t))) {
      var i = re.lastIndex, k = n[m[1]], g;
      while (k-- && (g = grup(t, lewati(t, i)))) i = g[1];
      if (k < 0) isi.push({ nama: m[1], kode: t.slice(m.index, i) });
      re.lastIndex = Math.max(i, re.lastIndex);
    }
    t.replace(/\\tikzstyle\s*\{?([\w -]+?)\}?\s*=\s*\[([^\]]*)\]/g, function (_, a, b) { isi.push({ nama: 'tikzset', kode: '\\tikzset{' + a + '/.style={' + b + '}}' }); });
    return isi;
  }

  // ---- options
  function daftarHuruf(s) {
    // the last lettered list of a question. Four or more short items are options; "(a) Prove ..." are parts
    var re = /\\begin\{(enumerate|itemize|choices|oneparchoices|checkboxes|tasks|multicols)\}/g, m, kena = null;
    while ((m = re.exec(s))) {
      var e; try { e = Tex.findEnvEnd(s, m[1], re.lastIndex); } catch (x) { break; }
      if (m[1] === 'multicols') continue;
      kena = { nama: m[1], awal: m.index, isi: s.slice(re.lastIndex, e.bodyEnd), akhir: e.end };
      re.lastIndex = e.end;
    }
    if (!kena) return null;
    var pilih = /choices|checkboxes/.test(kena.nama), opt = /^\s*\[((?:[^\[\]]|\[[^\]]*\])*)\]/.exec(kena.isi), isi = opt ? kena.isi.slice(opt[0].length) : kena.isi, benar = '', butir = [];
    if (kena.nama === 'tasks') isi = isi.replace(/^\s*\(\d+\)/, '').replace(/\\task(?![a-zA-Z])/g, '\\item');
    var bagian = isi.split(/\\(item|CorrectChoice|correctchoice|choice)(?![a-zA-Z])\s*(\*|\[[^\]]*\])?/);
    for (var i = 1; i < bagian.length; i += 3) {
      butir.push({ isi: bagian[i + 2].trim(), tanda: bagian[i + 1] || '' });
      if (/^correct/i.test(bagian[i]) || bagian[i + 1] === '*') benar += String.fromCharCode(64 + butir.length);
    }
    if (butir.length < 2 || butir.length > 8 || butir.some(function (b) { return !b.isi || /\\begin\{(enumerate|itemize)\}/.test(b.isi); })) return null;
    if (!pilih) {
      var o = opt ? opt[1] : '', besar = /\\Alph|^\(?A[.)]/.test(o) || /^\[\s*\(?A[.)]?/.test(butir[0].tanda), kecil = /\\alph|^\(?a[.)]/.test(o) || /^\[\s*\(?a[.)]?/.test(butir[0].tanda) || kena.nama === 'tasks';
      var pasti = /^\s*(?:label\s*=\s*)?\(?(?:A|\\Alph\*?)[.)]/.test(o); // two options only with labels like (A)
      var perintah_ = butir.some(function (b) { return /^(?:Buktikan|Tentukan|Hitung|Carilah|Cari|Tunjukkan|Jelaskan|Apakah|Berapa|Prove|Show|Find|Determine|Compute|Explain|Is |Are |Does )/i.test(b.isi); });
      if (!besar && !(kecil && butir.length >= 4)) return null;
      if (perintah_ || (besar && butir.length < 3 && !pasti)) return null;
      // conditions of the question, not options: text goes on after them, or they are long sentences
      if (s.slice(kena.akhir).replace(/\\gambarimpor\{\d+\}|\\\\|\\end\{\w+\}/g, '').trim() || butir.some(function (b) { return /;\s*$/.test(b.isi); })) return null;
    }
    return { isi: potong(s, kena.awal, kena.akhir), opsi: butir.map(function (b, k) { return b.isi.replace(new RegExp('^(?:\\(' + String.fromCharCode(65 + k) + '\\)|' + String.fromCharCode(65 + k) + '[.)])\\s+', 'i'), ''); }), benar: benar };
  }
  function pilihanBaris(s) {
    // "(A) 1  (B) 2 ...", "A. 1", "\textbf{(A)} 1": four or more letters in order, the last such row
    var t = s.replace(/\\textbf\{\s*(\(?[A-Ha-h][.)])\s*\}|\\text(?:rm|sf)?\{\s*(\([A-Ha-h]\))\s*\}/g, '$1$2').replace(/\\(q?quad)(?![a-zA-Z])/g, '\\$1 '), tanda = [], re = /(^|[\s~$}&])(\(([A-Ha-h])\)|([A-Ha-h])[.)])(?=[\s~$\\{\d-])/g, m;
    while ((m = re.exec(t))) { tanda.push({ h: (m[3] || m[4]).toUpperCase(), awal: m.index + m[1].length, akhir: re.lastIndex, bentuk: (m[3] ? '(' : '.') + /[a-z]/.test(m[3] || m[4]) }); re.lastIndex--; }
    for (var i = tanda.length - 1; i >= 0; i--) {
      if (tanda[i].h !== 'A') continue;
      var urut = [tanda[i]];
      for (var j = i + 1; j < tanda.length && urut.length < 8; j++) if (tanda[j].bentuk === tanda[i].bentuk && tanda[j].h.charCodeAt(0) === 65 + urut.length) urut.push(tanda[j]);
      if (urut.length < 4) continue;
      var opsi = urut.map(function (x, k) { return t.slice(x.akhir, k + 1 < urut.length ? urut[k + 1].awal : t.length).replace(/\\(?:qquad|quad|hfill|\\)(?![a-zA-Z])|&/g, ' ').replace(/^[\s~]+|[\s~]+$/g, ''); });
      // "$(A) 1 (B) 2$": the options lie inside one formula
      if (/\$\s*$/.test(t.slice(0, urut[0].awal)) && (t.slice(0, urut[0].awal).match(/(^|[^\\])\$/g) || []).length % 2) return { isi: t.slice(0, urut[0].awal).replace(/\$\s*$/, '').trim(), opsi: opsi.map(function (o) { return '$' + o.replace(/\$\s*$/, '').replace(/^(?:\\[ ,;:]|~|\s)+|(?:\\[ ,;:]|~|\s)+$/g, '') + '$'; }), benar: '' };
      // what follows after a blank line behind the last option is not part of it
      var akhir = opsi[opsi.length - 1].split(/\n\s*\n/); opsi[opsi.length - 1] = akhir.shift().trim();
      if (opsi.some(function (o) { return !o; })) return null;
      return { isi: (t.slice(0, urut[0].awal).trim() + '\n\n' + akhir.join('\n\n')).trim(), opsi: opsi, benar: '' };
    }
    return null;
  }
  function choices(s) {
    var m = /\\choices\s*(?=\{)/.exec(s), opsi = [], i, g;
    if (!m) return null;
    i = m.index + m[0].length;
    while ((g = grup(s, lewati(s, i)))) { opsi.push(g[0].trim()); i = g[1]; }
    return { isi: potong(s, m.index, i), opsi: opsi, benar: '', rumus: true };
  }
  // an option must be whole: no formula, brace or environment that starts in it and ends elsewhere
  function utuh(x) { return (x.match(/(^|[^\\])\$/g) || []).length % 2 === 0 && (x.match(/\\begin\{/g) || []).length === (x.match(/\\end\{/g) || []).length && !!Tex.readGroup('{' + x + '}', 0) && Tex.readGroup('{' + x + '}', 0)[1] === x.length + 2; }

  // ---- one question
  function jawabanRapi(t) {
    if (/^[\s$.-]*$/.test(String(t || ''))) return '';
    t = String(t).replace(/\\(?:textbf|mathbf|boxed|text|textrm|mathrm)\{([^{}]*)\}/g, '$1').trim().replace(/\.$/, '').trim();
    t = t.replace(/^\$\s*([^$]*?)\s*\$$/, '$1').replace(/^\\\(([\s\S]*)\\\)$/, '$1').trim();
    var h = /^\(?([A-H])\)?(?:[.):]\s*\S.*|\s+\S.*)?$/.exec(t);
    if (h && (t.length <= 3 || /^\(?[A-H][.):]/.test(t) || /^\([A-H]\)/.test(t))) return h[1];
    var b = t.replace(/\s*(?:,|dan|and|&)\s*/g, '');
    return /^[A-H]{2,8}$/.test(b) && /[,&]|dan|and/.test(t) ? b.split('').sort().join('') : t;
  }
  function satu(s, sesudah) {
    var q = { isi: '', opsi: [], jawaban: '', bahas: '' }, p, m, bahas = [];
    s = s.replace(/^\s*(?:\[[^\]]{0,40}\]|\((?:\d+)\s*(?:poin|points?|marks?)\))\s*/i, '');
    s += sesudah ? '\n' + sesudah : '';
    ['petunjuk', 'hint'].forEach(function (n) { while ((p = perintah(s, n))) s = potong(s, p.awal, p.akhir); });
    if ((m = /\\answer\s*\{([^{}]*)\}\s*\{/.exec(s))) { p = grup(s, s.indexOf('{', m.index + m[0].length - 1)); if (p) { q.jawaban = m[1].trim() || p[0]; s = potong(s, m.index, p[1]); } }
    ['kunci', 'jawaban', 'answer', 'ans'].forEach(function (n) { if ((p = perintah(s, n))) { q.jawaban = q.jawaban || p.isi; s = potong(s, p.awal, p.akhir); } });
    ['sol', 'solusi', 'pembahasan'].forEach(function (n) { while ((p = perintah(s, n))) { bahas.push(p.isi.trim()); s = potong(s, p.awal, p.akhir); } });
    var re = new RegExp('\\\\begin\\{(' + BAHAS + ')\\}(?:\\[[^\\]]*\\])?');
    while ((m = re.exec(s))) { var e; try { e = Tex.findEnvEnd(s, m[1], m.index + m[0].length); } catch (x) { break; } bahas.push(s.slice(m.index + m[0].length, e.bodyEnd).trim()); s = potong(s, m.index, e.end); }
    // "Jawaban: ..." on a line of its own, bold or not, then "Pembahasan: ..." to the end
    var kunci = new RegExp('(^|\\n)[ \\t]*(?:\\\\(?:textbf|textit|emph)\\{\\s*)?(?:' + KATA_KUNCI + ')\\s*(?::\\s*\\}|\\}\\s*:|:|=)[ \\t]*([^\\n]+)', 'i');
    m = new RegExp('(^|\\n)[ \\t]*(?:\\\\(?:textbf|textit|emph|paragraph)\\{\\s*)?(?:' + KATA_BAHAS + ')\\s*(?:[.:]\\s*\\}|\\}\\s*[.:]?|[.:])', 'i').exec(s);
    if (m) { var ekor = s.slice(m.index + m[0].length); s = s.slice(0, m.index); var k2 = kunci.exec(ekor); if (k2 && !kunci.test(s)) { q.jawaban = q.jawaban || k2[2]; ekor = potong(ekor, k2.index, k2.index + k2[0].length); } bahas.push(ekor.trim()); }
    if ((m = kunci.exec(s))) { q.jawaban = q.jawaban || m[2]; s = potong(s, m.index, m.index + m[0].length); }
    var o = choices(s) || daftarHuruf(s) || pilihanBaris(s);
    if (o && o.opsi.every(utuh)) { s = o.isi; q.opsi = o.opsi; if (o.benar) q.jawaban = o.benar; q.rumus = !!o.rumus; }
    q.isi = s; q.bahas = bahas.filter(Boolean).join('\n\n');
    q.jawaban = jawabanRapi(q.jawaban);
    // the key repeats the text of an option instead of its letter
    if (q.opsi.length && q.jawaban && !/^[A-H]+$/.test(q.jawaban)) {
      var polos = function (x) { return x.replace(/\\[dt]frac/g, '\\frac').replace(/[\s$]|\\[,;: ]|\\displaystyle/g, ''); }, i = q.opsi.map(polos).indexOf(polos(q.jawaban));
      if (i >= 0) q.jawaban = String.fromCharCode(65 + i);
    }
    return q;
  }
  function rapi(s) {
    return Intake.houseStyleTex(s.replace(/\\begin\{(multicols)\}\{\d+\}|\\end\{multicols\}/g, '').replace(/\\(?:vspace|hspace)\*?\s*\{[^}]*\}|\\(?:vfill|newpage|clearpage|filbreak)(?![a-zA-Z])/g, ' ')).replace(/^(?:\\\\\s*)+|(?:\s*\\\\)+$/g, '').trim();
  }

  // ---- the questions of one part
  function pisah(t) {
    var m, re = new RegExp('\\\\begin\\{(' + SOAL + ')\\}(\\[[^\\]]*\\]|\\{\\d*\\})?', 'g'), hasil = [];
    while ((m = re.exec(t))) { var e; try { e = Tex.findEnvEnd(t, m[1], re.lastIndex); } catch (x) { break; } hasil.push({ isi: t.slice(re.lastIndex, e.bodyEnd), awal: m.index, akhir: e.end }); re.lastIndex = e.end; }
    if (hasil.length) return hasil.map(function (h, i) { return satu(h.isi, t.slice(h.akhir, i + 1 < hasil.length ? hasil[i + 1].awal : t.length)); });
    // class exam
    if (/\\question(?![a-zA-Z])/.test(t)) {
      t = t.replace(/\\(?:begin|end)\{questions\}/g, '').replace(/\\begin\{(?:sub)*parts\}/g, '\\begin{enumerate}[label=(\\alph*)]').replace(/\\end\{(?:sub)*parts\}/g, '\\end{enumerate}').replace(/\\(?:sub)*part(?![a-zA-Z])/g, '\\item');
      return t.split(/\\question(?![a-zA-Z])/).slice(1).map(function (x) { return satu(x); });
    }
    // "Soal 3" headings
    var judul = /\\(?:sub)*(?:section|paragraph|textbf)\*?\{\s*(?:Problem|Soal|Question|Masalah)\s*(?:No\.?\s*|Nomor\s*)?\d+\s*[.:]?\s*\}[.:]?/gi;
    if ((t.match(judul) || []).length > 1) return t.split(judul).slice(1).map(function (x) { return satu(x); });
    // numbered lists: every \item of a list that is not inside another one
    var dalam = 0, kini = null, asal = [], lompat = false, semua = [];
    if (!/\\begin\{enumerate\}/.test(t) && /\\item(?![a-zA-Z])/.test(t)) t = '\\begin{enumerate}' + t + '\\end{enumerate}';
    t.split(/(\\begin\{(?:enumerate|itemize)\}(?:\[(?:[^\[\]]|\[[^\]]*\])*\])*|\\end\{(?:enumerate|itemize)\}|\\item(?![a-zA-Z])[ \t]*(?:\[[^\]]*\])?)/).forEach(function (x) {
      if (/^\\begin/.test(x)) { if (!dalam) { lompat = /itemize/.test(x); asal = []; } else if (kini !== null) kini += x; dalam++; return; }
      if (/^\\end/.test(x)) { dalam--; if (!dalam) { if (kini !== null) asal.push(kini); kini = null; if (!lompat && asal.length) semua.push(asal); } else if (kini !== null) kini += x; return; }
      if (/^\\item/.test(x) && dalam === 1) { if (kini !== null) asal.push(kini); kini = ''; return; }
      // text between two lists: an answer or a solution of the question before it
      if (!dalam) { if (semua.length && new RegExp('^\\s*(?:\\\\textbf\\{\\s*)?(?:' + KATA_KUNCI + '|' + KATA_BAHAS + ')\\b', 'i').test(x)) { var a = semua[semua.length - 1]; a[a.length - 1] += '\n\n' + x.trim(); } return; }
      if (kini !== null) kini += x;
    });
    // a short list in front of the real one holds the rules of the paper
    var panjang = function (a) { return a.join('').length; }, puncak = Math.max.apply(null, semua.map(panjang).concat(0)), utama = semua.map(panjang).indexOf(puncak);
    semua = semua.filter(function (a, i) { return i >= utama || panjang(a) >= puncak * 0.2 && !/waktu|kalkulator|peserta|calculator/i.test(a.join(' ')); });
    return [].concat.apply([], semua).map(function (x) { return satu(x); });
  }
  // "Kunci Jawaban": a list of answers, "1. B", "1. B 2. C" or a table, by number
  function kunciSaja(t) {
    var isi = {}, no = 0, m;
    if (/\\item(?![a-zA-Z])/.test(t)) t.split(/\\item(?![a-zA-Z])[ \t]*(?:\[[^\]]*\])?/).slice(1).forEach(function (x) { isi[++no] = x.replace(/\\end\{\w+\}[\s\S]*$/, '').trim(); });
    else { var re = /(?:^|[\s&\\])(\d{1,3})\s*[.):&]\s*(\$[^$]+\$|[^\s&\\]+)/g; while ((m = re.exec(t))) isi[m[1]] = m[2]; }
    return isi;
  }

  function baca(teks) {
    var catatan = [], t = String(teks || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/^[ \t]*```[a-zA-Z]*[ \t]*$/gm, '');
    var s = sisihkan(t), polos = Tex.stripComments(s.teks), atas = hiasan(polos);
    // \choices is a word of this site; its definition in the file would spread a table over the page
    polos = polos.replace(/\\(?:re)?newcommand\*?\s*\{?\\choices\}?\s*(?:\[\d\])?\s*(?=\{)/g, '\u0002');
    var rumus = false; // that definition sets every option as a formula: \choices{\frac12}{2}
    for (var i; (i = polos.indexOf('\u0002')) >= 0;) { var g = grup(polos, i + 1); if (g && /\$[^$]*#1[^$]*\$/.test(g[0])) rumus = true; polos = potong(polos, i, g ? g[1] : i + 1); }
    var makro = Intake.collectMacros(polos), re = /\\DeclareMathOperator(\*?)\s*\{\\([A-Za-z]+)\}\s*\{([^{}]*)\}/g, m;
    var milik = Object.assign({}, makro); // of the file itself: pictures use these, not the well-known names
    while ((m = re.exec(polos))) makro[m[2]] = { n: 0, body: '\\operatorname' + m[1] + '{' + m[3] + '}' };
    Object.keys(Intake.KNOWN).forEach(function (k) { if (!makro[k]) makro[k] = { n: 0, body: Intake.KNOWN[k] }; });
    ['kunci', 'sol', 'answer', 'hint', 'petunjuk', 'solusi', 'pembahasan', 'jawaban', 'arraystretch', 'item', 'question', 'theenumi', 'labelenumi'].forEach(function (k) { delete makro[k]; });
    // a macro that calls itself (\let-like tricks) would grow without end
    Object.keys(makro).concat(Object.keys(milik)).forEach(function (k) { var x = makro[k] || milik[k]; if (new RegExp('\\\\' + k + '(?![A-Za-z])').test(x.body)) { delete makro[k]; delete milik[k]; } });

    var a = polos.indexOf('\\begin{document}');
    if (a >= 0) { var z = polos.indexOf('\\end{document}', a); polos = polos.slice(a + 16, z > 0 ? z : undefined); }
    polos = polos.replace(/\\(?:(?:re)?newcommand\*?|providecommand\*?)\s*\{?\\[A-Za-z]+\}?\s*(?:\[\d\])?\s*(?:\[[^\]]*\])?\s*(?=\{)/g, '\u0002');
    for (; (i = polos.indexOf('\u0002')) >= 0;) { g = grup(polos, i + 1); polos = potong(polos, i, g ? g[1] : i + 1); }
    polos = Intake.expandMacros(polos, makro).replace(/\\(?:maketitle|tableofcontents)(?![a-zA-Z])/g, '');

    // parts of the paper; a part called "Kunci Jawaban" holds the answers of the ones before it
    var potongan = [{ judul: '', isi: '' }];
    polos.split(/(\\(?:section|subsection|chapter|part)\*?\s*\{(?:[^{}]|\{[^{}]*\})*\})/).forEach(function (x) {
      var j = /^\\(?:section|subsection|chapter|part)\*?\s*\{([\s\S]*)\}$/.exec(x);
      if (j && !/^\s*(?:Problem|Soal|Question|Masalah)\s*(?:No\.?\s*|Nomor\s*)?\d+\s*[.:]?\s*$/i.test(j[1])) potongan.push({ judul: j[1].replace(/\\[a-zA-Z]+\s*|[{}$]/g, ' ').replace(/\s+/g, ' ').trim(), isi: '' });
      else potongan[potongan.length - 1].isi += x;
    });
    var soal = [];
    potongan.forEach(function (p) {
      if (/kunci|answer key|^answers?$|^jawaban$/i.test(p.judul)) {
        var k = kunciSaja(p.isi), n = 0;
        soal.forEach(function (q, i) { if (!q.jawaban && k[i + 1]) { q.jawaban = jawabanRapi(k[i + 1]); n++; } });
        if (n) catatan.push(n + ' jawaban diambil dari bagian "' + p.judul + '".');
        return;
      }
      pisah(p.isi).forEach(function (q) { q.bagian = p.judul; soal.push(q); });
    });

    function kembali(x) {
      return x.replace(/\\begin\{center\}\s*((?:\\gambarimpor\{\d+\}\s*)+)\\end\{center\}/g, '$1').replace(/\s*\\gambarimpor\{(\d+)\}\s*/g, function (_, n) {
        var k = s.gambar[n];
        if (/^\\begin\{asy\}/.test(k)) return '\n\n' + k + '\n\n';
        // a name that the picture sets itself (\def\r{..}, \foreach \x, \pgfmathsetmacro{\R}) is not the
        // command of the file with that name
        k = Tex.stripComments(k);
        var punya = Object.assign({}, milik); (k.match(/(?:\\(?:def|let|edef|gdef|xdef|foreach|newcommand\*?|renewcommand\*?|pgfmathsetmacro|pgfmathtruncatemacro|pgfmathsetlengthmacro)\s*\{?|[\/,]\s*|evaluate\s*=\s*|as\s*|count\s*=\s*)\\[A-Za-z]+/g) || []).forEach(function (y) { delete punya[/\\([A-Za-z]+)$/.exec(y)[1]]; });
        k = Intake.expandMacros(k, punya);
        // the settings it uses: named styles and colors, "every ..." and arrow tips for all
        var perlu = atas.filter(function (h) {
          if (h.nama === 'tikzset') return /every |>=|\/\.default/.test(h.kode) || (h.kode.match(/([\w -]+?)\/\.style/g) || []).some(function (y) { return k.indexOf(y.replace(/\/\.style$/, '').trim()) >= 0; });
          return k.indexOf(/\{\\?([^}]*)\}/.exec(h.kode)[1]) >= 0;
        }).map(function (h) { return h.kode; });
        return '\n\n' + (perlu.length ? perlu.join('\n') + '\n' : '') + k + '\n\n';
      }).replace(/\n{3,}/g, '\n\n').trim();
    }
    soal = soal.map(function (q, i) { return { no: i + 1, bagian: q.bagian, isi: kembali(rapi(q.isi)), opsi: q.opsi.map(function (o) { return kembali(rapi(rumus && q.rumus && o.indexOf('$') < 0 && !/gambarimpor/.test(o) ? '$' + o + '$' : o)); }), jawaban: q.jawaban, bahas: kembali(rapi(q.bahas)) }; }).filter(function (q) { return q.isi || q.opsi.length; });
    var berkas = soal.filter(function (q) { return /\\includegraphics/.test(q.isi + q.opsi.join('') + q.bahas); });
    if (berkas.length) catatan.push('Soal ' + berkas.map(function (q) { return q.no; }).join(', ') + ' memakai berkas gambar (\\includegraphics). Gambar seperti itu tidak ikut terbawa. Gambar ulang dengan TikZ atau Asymptote.');
    if (s.gambar.length) catatan.push(s.gambar.length + ' gambar TikZ atau Asymptote ditemukan.');
    return { soal: soal, catatan: catatan };
  }
  return { baca: baca, jawabanRapi: jawabanRapi };
});

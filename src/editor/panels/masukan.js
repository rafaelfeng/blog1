// Panel: Masukan (intake). Upload or paste TeX, PDF or plain text; a text with several contests
// is split into one paket per competition, year, jenjang and round (Intake.splitContests). The
// problems become drafts with status "tinjau", reviewed and published from here or from
// the Bank soal tab.
//
// .tex / .txt / .md files and pasted text are converted right here in the browser
// (Intake.convert, the same code as scripts/intake.js) and committed together with the
// originals in one commit. A batch with a PDF is committed as is and converted by the
// GitHub Action "Masukan" (pdftotext), usually within a few minutes.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;
  var DIR = 'content/bank/masuk';
  var SHEET_KEY = 'masukan-sumber';   // the last source sheet, so it is not typed again
  var FIRST = 6;                      // batches whose report is loaded right away

  function readFile(file) {
    return new Promise(function (ok, fail) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { fail(r.error); };
      if (/\.pdf$/i.test(file.name)) r.readAsDataURL(file); else r.readAsText(file, 'utf-8');
    });
  }
  // formulas KaTeX cannot draw (same check as scripts/intake.js, same renderer as the site)
  function katexErrors(d) {
    var errs = [];
    var ctx = { warn: function (m) { if (/KaTeX/.test(m)) errs.push(m); }, tikz: function () { return ''; }, image: function () { return ''; }, ref: function () { return ''; } };
    [d.statement, d.english, d.solution].concat(d.hints || []).forEach(function (src) {
      if (!String(src || '').trim()) return;
      try { OSNTex.renderBlocks(OSNTex.stripComments(src), ctx); } catch (e) { errs.push(String(e.message || e)); }
    });
    return errs;
  }

  E.registerPanel({
    id: 'masukan', label: 'Masukan', scope: 'book', order: 45,
    render: function (el) {
      return E.Bank.load().then(function () {
        var sheet = {};
        try { sheet = JSON.parse(localStorage.getItem(SHEET_KEY) || '{}') || {}; } catch (e) { sheet = {}; }
        function keepSheet() { try { localStorage.setItem(SHEET_KEY, JSON.stringify(sheet)); } catch (e) {} }
        function field(key, label, opts) {
          opts = opts || {};
          var i = h('input', { type: opts.type || 'text', placeholder: opts.placeholder || '', value: sheet[key] == null ? '' : String(sheet[key]) });
          i.addEventListener('input', function () { sheet[key] = i.value.trim(); keepSheet(); });
          return h('label.field', null, h('span.field-label', null, label + (opts.req ? ' *' : '')), i);
        }
        var files = h('input', { type: 'file', multiple: true, accept: '.tex,.txt,.md,.pdf' });
        var paste = h('textarea.tex', { rows: 9, placeholder: 'Atau tempel teks soal di sini (TeX atau teks biasa). Boleh berisi banyak kompetisi sekaligus: beri judul di atas tiap bagian, misalnya "OMITS 2021 SMP Penyisihan" atau \\section*{LMNas 33 UGM Semifinal (SMA)}. Soal dipisah menurut nomornya: "1.", "Problem 2", "Soal 3", \\begin{problem}, \\item…, atau "% === Soal 4 | Topik: … | Sumber: AHSME 1983 ===".' });
        var bahasa = h('select', null, h('option', { value: '' }, 'Bahasa: otomatis'), h('option', { value: 'id' }, 'Indonesia'), h('option', { value: 'en' }, 'Inggris'));
        bahasa.value = sheet.bahasa || '';
        bahasa.addEventListener('change', function () { sheet.bahasa = bahasa.value; keepSheet(); });
        // drop zone: drag files onto it or click to choose; the preview follows by itself
        var dropLabel = h('span', null, 'Tarik berkas ke sini atau klik untuk memilih (TeX, PDF, teks)');
        var drop = h('label.intake-drop', null, files, h('strong', null, '⇪'), dropLabel);
        ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
        ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
        drop.addEventListener('drop', function (e) { e.preventDefault(); files.files = e.dataTransfer.files; onFiles(); });
        function onFiles() {
          var n = (files.files || []).length;
          dropLabel.textContent = n ? Array.prototype.map.call(files.files, function (f) { return f.name; }).join(', ') : 'Tarik berkas ke sini atau klik untuk memilih (TeX, PDF, teks)';
          preview();
        }
        files.addEventListener('change', onFiles);
        paste.addEventListener('input', E.debounce(function () { preview(); }, 600));
        var out = h('div.intake-out');
        var review = h('div.item-form.intake-review');

        el.appendChild(h('div.panel-head', null, h('h2', null, 'Masukan soal')));
        el.appendChild(h('p.muted', null, 'Unggah atau tempel soal dari kompetisi mana pun (TeX, PDF, atau teks), juga beberapa kompetisi dalam satu teks. Sistem memisahkannya menurut kompetisi, tahun, jenjang, dan babak, menulis ulang ke gaya kita, mengisi klasifikasi otomatis, dan menyimpannya sebagai draf "Perlu ditinjau". Tidak ada yang tampil di situs sebelum Anda menekan Terbitkan.'));
        el.appendChild(h('fieldset.bank-fs', null, h('legend', null, 'Berkas atau teks'), drop, paste));
        // one row per file: competition, year, round and attribution, read from the file's
        // title or name and editable; every file becomes its own batch (one paket each)
        var rowsEl = h('div.intake-files');
        el.appendChild(h('fieldset.bank-fs', null, h('legend', null, 'Paket yang ditemukan (kompetisi, tahun, jenjang, babak dibaca dari judul; ubah bila keliru)'), rowsEl));
        el.appendChild(h('fieldset.bank-fs', null, h('legend', null, 'Berlaku untuk semua paket (diingat untuk kiriman berikutnya)'),
          h('div.bank-row', null, field('negara', 'Negara (bila tidak terbaca)'), h('label.field', null, h('span.field-label', null, 'Bahasa soal'), bahasa)),
          field('url', 'Tautan ke sumber asli'),
          field('penulis', 'Penulis / pengusul (bila sama untuk semua)'),
          h('div.actions', null,
            h('button.btn', { onclick: send }, 'Kirim sebagai draf'),
            h('span.muted', null, 'Pratinjau muncul otomatis di atas, sebelum apa pun disimpan.'))));
        el.appendChild(out);
        var batchList = h('div.intake-batches');
        // every draft of the bank, not only those of one batch
        var pubAll = E.Bank.publishButton(function () { seen = {}; review.innerHTML = ''; loadBatches(); });
        el.appendChild(h('div.panel-head', null, h('h3', null, 'Kiriman'), h('div.actions', null, pubAll)));
        el.appendChild(batchList);
        el.appendChild(review);

        // read the chosen files and the pasted text, then cut each text into its contests:
        // one entry per competition, year, jenjang, round and individual/team
        //   { id, name, content, pdf, solusi, part, many }
        function gather() {
          var list = Array.prototype.slice.call(files.files || []);
          return Promise.all(list.map(function (f) { return readFile(f).then(function (c) { return { name: f.name, content: c, pdf: /\.pdf$/i.test(f.name) }; }); }))
            .then(function (fs) {
              if (paste.value.trim()) fs.push({ name: 'tempel.' + (/\\begin\{|\\item\b/.test(paste.value) ? 'tex' : 'txt'), content: paste.value, pdf: false });
              var o = guessOpts(), entries = [], ids = {};
              fs.forEach(function (f) {
                var parts = f.pdf ? [null] : Intake.splitContests(f.name, f.content, o);
                parts.forEach(function (p) {
                  var id = p ? p.key : f.name;
                  ids[id] = (ids[id] || 0) + 1;
                  if (ids[id] > 1) id += '#' + ids[id];   // two files with the same name
                  entries.push({ id: id, name: p ? p.name : f.name, asal: f.name, content: p ? p.text : f.content, solusi: p && p.solusi, pdf: f.pdf, part: p, many: parts.length > 1 });
                });
              });
              return entries;
            });
        }
        // names the splitter may recognise: kompetisi.yml and every competition already in the bank
        function guessOpts() {
          var seen = {};
          E.Bank.index().forEach(function (x) { if (x.kompetisi) seen[x.kompetisi] = 1; });
          return { reg: E.Bank.rules().reg, known: Object.keys(seen) };
        }
        var converted = {};      // entry id -> { content, res }: editing a row does not convert again
        function convertOne(f) {
          var c = converted[f.id];
          if (c && c.content === f.content && c.solusi === f.solusi) return c.res;
          var r = Intake.convertPart({ name: f.name, text: f.content, solusi: f.solusi });
          r.file = f.name;
          converted[f.id] = { content: f.content, solusi: f.solusi, res: r };
          return r;
        }
        // ---- source of each entry: read from its heading or name, then the editor's changes
        var edits = {};          // entry id -> fields typed in its row
        var chosen = {};         // entry id -> true/false when the editor ticked its box
        var opened = {};         // entry id -> its problem list is open
        var COMMON = ['negara', 'url', 'penulis', 'bahasa'];
        var OWN = ['kompetisi', 'tahun', 'jenjang', 'babak', 'peserta'];
        function sheetFor(f) {
          var g = f.many ? f.part.sheet : Intake.guessSheet(f.name, f.pdf ? '' : f.content, guessOpts());
          var out = {};
          COMMON.forEach(function (k) { if (sheet[k]) out[k] = sheet[k]; });
          ['negara', 'bahasa'].forEach(function (k) { if (g[k] && !(k === 'bahasa' && sheet.bahasa)) out[k] = g[k]; });
          OWN.concat('atribusi').forEach(function (k) { if (g[k] !== undefined) out[k] = g[k]; });
          var e = edits[f.id] || {};
          Object.keys(e).forEach(function (k) { if (e[k] === '') delete out[k]; else out[k] = e[k]; });
          if (out.tahun) out.tahun = Number(out.tahun);
          // the attribution follows the source unless it was typed
          if (!e.atribusi && OWN.some(function (k) { return e[k] !== undefined; })) out.atribusi = Intake.atribusiOf(out);
          // split or corrected here: the sheet wins over what the headings inside the text say
          if (f.many || OWN.some(function (k) { return e[k] !== undefined; })) out.tetap = true;
          return out;
        }
        function keyOf(x) {
          return [BankLib.slug(x.kompetisi), x.tahun || '', BankLib.slug(x.babak), x.peserta || '', Intake.jenjangName({ kompetisi: x.kompetisi, jenjang: Intake.jenjangOf(x) })].join('|');
        }
        // problems already in the bank for this competition, year, jenjang and round
        function already(sh) {
          if (!sh.kompetisi) return [];
          var k = keyOf(sh);
          return E.Bank.index().filter(function (x) { return keyOf(x) === k; });
        }
        // in a paste with several contests, those the bank already has are left out unless ticked
        function included(f, sh, fs) { return chosen[f.id] !== undefined ? chosen[f.id] : fs.length < 2 || !already(sh).length; }
        function setEdit(f, key, v) { edits[f.id] = edits[f.id] || {}; edits[f.id][key] = v; }
        var LEVELS = ['SD', 'SMP', 'SMA'];
        var TIGA = /^(LMNas|OMITS|PHI|PEMNAS)\b/i;   // contests held for more than one jenjang

        function drawRows(fs) {
          rowsEl.innerHTML = '';
          if (!fs.length) { rowsEl.appendChild(h('p.muted', null, 'Pilih berkas atau tempel teks dulu.')); return; }
          var sheets = fs.map(sheetFor), byKey = {}, total = 0, n = 0;
          sheets.forEach(function (sh, i) {
            (byKey[keyOf(sh)] = byKey[keyOf(sh)] || []).push(fs[i].id);
            if (included(fs[i], sh, fs)) { n++; if (!fs[i].pdf) total += convertOne(fs[i]).problems.length; }
          });
          if (fs.length > 1) {
            var blank = fs.filter(function (f, i) { return !sheets[i].jenjang; });
            var fill = h('select', { 'aria-label': 'Isi jenjang yang kosong' }, h('option', { value: '' }, 'Isi jenjang yang kosong (' + blank.length + ')…'), LEVELS.map(function (j) { return h('option', { value: j }, j); }));
            fill.addEventListener('change', function () { blank.forEach(function (f) { setEdit(f, 'jenjang', fill.value); }); preview(); });
            rowsEl.appendChild(h('div.intake-sum', null, h('strong', null, fs.length + ' paket ditemukan'),
              h('span', null, n + ' akan dikirim' + (total ? ', ' + total + ' soal' : '')), h('span.review-gap'), blank.length ? fill : null));
          }
          // grouped by competition, then year, jenjang and round
          var order = fs.map(function (f, i) { return i; });
          if (fs.length > 1) order.sort(function (a, b) {
            var x = sheets[a], y = sheets[b];
            return String(x.kompetisi || '~').localeCompare(String(y.kompetisi || '~')) || (y.tahun || 0) - (x.tahun || 0) || LEVELS.indexOf(x.jenjang) - LEVELS.indexOf(y.jenjang) || a - b;
          });
          var last = null;
          order.forEach(function (i) {
            var f = fs[i], sh = sheets[i];
            if (fs.length > 1 && (sh.kompetisi || '') !== last) { last = sh.kompetisi || ''; rowsEl.appendChild(h('h4.intake-komp', null, last || 'Kompetisi belum terbaca')); }
            rowsEl.appendChild(drawRow(f, sh, fs, byKey[keyOf(sh)].length > 1));
          });
        }
        function drawRow(f, sh, fs, twice) {
          var have = already(sh), inc = included(f, sh, fs);
          function inp(key, label, w) {
            var i = h('input', { type: key === 'tahun' ? 'number' : 'text', value: sh[key] == null ? '' : String(sh[key]), style: 'width:' + w, 'aria-label': label, placeholder: label });
            i.addEventListener('change', function () { setEdit(f, key, i.value.trim()); preview(); });
            return h('label.field', null, h('span.field-label', null, label), i);
          }
          function pick(key, label, options) {
            var s = h('select', { 'aria-label': label }, h('option', { value: '' }, '–'), options.map(function (o) { return h('option', { value: o[0] }, o[1]); }));
            s.value = sh[key] || '';
            s.addEventListener('change', function () { setEdit(f, key, s.value); preview(); });
            return h('label.field', null, h('span.field-label', null, label), s);
          }
          var box = h('input', { type: 'checkbox', checked: inc, 'aria-label': 'Kirim paket ini' });
          box.addEventListener('change', function () { chosen[f.id] = box.checked; preview(); });
          var res = f.pdf ? null : convertOne(f);
          var pub = have.filter(function (x) { return x.status === 'terbit'; }).length;
          var notes = [];
          if (have.length) notes.push('Sudah ada ' + have.length + ' soal ' + Intake.draftHead(sh) + ' di bank (' + pub + ' terbit). ' + (inc ? 'Mengirim lagi menambah draf baru.' : 'Dilewati; centang untuk mengirimnya lagi.'));
          if (twice) notes.push('Ada paket lain di kiriman ini dengan sumber yang sama.');
          if (!sh.kompetisi) notes.push('Kompetisi belum terbaca dari judul: isi dulu.');
          if (!sh.tahun) notes.push('Tahun belum terbaca.');
          else if (f.part && f.part.edisi && !(edits[f.id] || {}).tahun) notes.push('Tahun dihitung dari nomor edisi di judul: periksa.');
          if (!sh.jenjang && TIGA.test(sh.kompetisi || '')) notes.push('Jenjang belum terbaca: pilih SD, SMP, atau SMA.');
          var row = h('div.intake-file' + (notes.length ? '.warn' : '') + (inc ? '' : '.off'), null,
            h('div.intake-file-name', null, fs.length > 1 ? box : null, h('strong', null, f.many ? f.part.judul || f.asal : f.asal),
              h('span.muted', null, f.pdf ? ' · PDF, dikonversi di server' : ' · ' + res.problems.length + ' soal' + (f.many && !/^tempel\./.test(f.asal) ? ' · ' + f.asal : ''))),
            h('div.bank-row', null, inp('kompetisi', 'Kompetisi *', '11em'), inp('tahun', 'Tahun', '6em'),
              pick('jenjang', 'Jenjang', LEVELS.map(function (j) { return [j, j]; })), inp('babak', 'Babak', '9em'),
              pick('peserta', 'Individu / beregu', [['individu', 'Individu'], ['beregu', 'Beregu']]), inp('atribusi', 'Atribusi *', '14em')),
            notes.map(function (t) { return h('p.intake-file-warn', null, t); }));
          if (res) {
            var body = h('div.intake-out');
            var det = h('details', { open: opened[f.id] === undefined ? fs.length === 1 : opened[f.id] }, h('summary', null, 'Lihat ' + res.problems.length + ' soal'), body);
            var fillBody = function () { if (det.open && !body.firstChild) drawProblems(body, res, sh); };
            det.addEventListener('toggle', function () { opened[f.id] = det.open; fillBody(); });
            fillBody();
            row.appendChild(det);
          }
          return row;
        }
        // the drafts exactly as they will be made: same labels, choices and notes
        function drawProblems(body, res, sh) {
          body.appendChild(h('p.muted', null, res.notes.join('; ')));
          Intake.makeDrafts([res], sh, { batch: 'pratinjau', today: today(), existing: [], slug: BankLib.slug }).forEach(function (d) {
            var box = h('div.intake-card');
            box.innerHTML = E.Preview.html(d.statement);
            var flags = d.meta.periksa || [];
            body.appendChild(h('div.intake-item', null,
              h('div.intake-head', null, h('strong', null, d.meta.sumber.label),
                flags.length ? h('span.intake-flags', null, flags.map(function (x) { return Intake.FLAG_TEXT[x] || x; }).join(' · ')) : h('span.muted', null, 'tanpa catatan')),
              box,
              d.hints.length || d.solution || d.meta.jawaban ? h('div.muted', null, [d.hints.length ? d.hints.length + ' petunjuk' : '', d.solution ? 'ada solusi' : '', d.meta.jawaban ? 'jawaban: ' + d.meta.jawaban : ''].filter(Boolean).join(', ')) : null));
          });
        }
        function onFilesReset() { dropLabel.textContent = 'Tarik berkas ke sini atau klik untuk memilih (TeX, PDF, teks)'; }
        function today() { return new Date().toISOString().slice(0, 10); }
        function batchName(sh) {
          return today() + '-' + (BankLib.slug(Intake.draftHead(sh)) || 'kiriman') + '-' + Math.random().toString(36).slice(2, 6);
        }

        function preview() {
          return gather().then(function (fs) {
            out.innerHTML = '';
            drawRows(fs);
            if (fs.some(function (f) { return f.pdf; })) out.appendChild(h('p.muted', null, 'PDF dikonversi di server setelah dikirim; pratinjau hanya untuk TeX dan teks.'));
          });
        }

        function send() {
          return gather().then(function (fs) {
            if (!fs.length) { E.toast('Pilih berkas atau tempel teks dulu.', 'error'); return; }
            var all = fs;
            fs = fs.filter(function (f) { return included(f, sheetFor(f), all); });
            if (!fs.length) { E.toast('Tidak ada paket yang dicentang.', 'error'); return; }
            var sheets = fs.map(sheetFor);
            var nameOf = function (f) { return Intake.draftHead(sheetFor(f)) || (f.part && f.part.judul) || f.asal; };
            var missing = fs.filter(function (f, i) { return !sheets[i].kompetisi || !sheets[i].atribusi; });
            if (missing.length) { E.toast('Isi kompetisi dan atribusi untuk: ' + missing.map(nameOf).join(', '), 'error'); return; }
            var again = fs.filter(function (f, i) { return already(sheets[i]).length; });
            if (again.length && !confirm('Paket ini sudah ada di bank: ' + again.map(nameOf).join(', ') + '.\nKirim lagi sebagai draf baru?')) return;
            return (fs.some(function (f) { return !f.pdf; }) ? fetch('bank/index.json', { cache: 'no-store' }).then(function (r) { return r.json(); }) : Promise.resolve([])).then(function (idx) {
              var existing = idx.map(function (x) { return { id: x.id }; }); // ids only: the full-text duplicate check runs in scripts/bank.js cek
              var commit = [], n = 0, reviewList = [], pdfBatch = null, names = [], fresh = [];
              // every file is its own batch: one paket per competition, year and round
              fs.forEach(function (f, i) {
                var sh = sheets[i];
                var batch = batchName(sh), base = DIR + '/' + batch + '/';
                names.push(batch);
                commit.push(f.pdf ? { path: base + f.name, base64: f.content.split(',')[1] } : { path: base + f.name, text: f.content });
                commit.push({ path: base + 'sumber.yml', text: Object.keys(sh).filter(function (k) { return sh[k] !== undefined && sh[k] !== ''; }).map(function (k) { return k + ': ' + JSON.stringify(sh[k]); }).join('\n') + '\n' });
                // the separate solutions or answer key this contest was joined with
                if (f.solusi) commit.push({ path: base + 'asli/kunci.txt', text: f.solusi });
                if (f.pdf) { pdfBatch = batch; return; }
                // convert now; the Action skips batches that already have hasil.json
                var results = [convertOne(f)];
                var drafts = Intake.makeDrafts(results, sh, { batch: batch, today: today(), existing: existing, slug: BankLib.slug });
                var report = { batch: batch, diproses: new Date().toISOString(), catatan: results.map(function (r) { return r.file + ': ' + r.problems.length + ' soal, ' + r.notes.join('; '); }), draf: [] };
                // formulas are checked here with the site's own renderer, so a batch without TikZ
                // needs nothing from the server: no wait for the Masukan Action, no second commit
                var tikz = false;
                drafts.forEach(function (d) {
                  if (katexErrors(d).length) { d.meta.periksa = (d.meta.periksa || []).concat(['katex']); }
                  if (/\\begin\{tikzpicture\}/.test([d.statement, d.english, d.solution].concat(d.hints || []).join('\n'))) tikz = true;
                });
                if (!tikz) report.dicek = new Date().toISOString();
                drafts.forEach(function (d) {
                  var asli = base + 'asli/' + d.meta.id + '.txt';
                  d.meta.asli = asli;
                  var file = BankLib.pathFor(d.meta);
                  commit.push({ path: asli, text: d.original + '\n' });
                  commit.push({ path: file, text: BankLib.serializeFile(d) });
                  report.draf.push({ id: d.meta.id, file: file, label: d.meta.sumber.label, periksa: d.meta.periksa || [] });
                  fresh.push({ d: d, file: file });
                  existing.push({ id: d.meta.id });
                });
                n += drafts.length;
                reviewList = reviewList.concat(report.draf);
                commit.push({ path: base + 'hasil.json', text: JSON.stringify(report, null, 2) + '\n' });
              });
              E.setBusy('Mengirim ' + commit.length + ' berkas…');
              return E.Store.commitFiles(commit, 'Masukan: ' + (names.length === 1 ? names[0] : names.length + ' paket') + (n ? ' (' + n + ' draf)' : '')).then(function () {
                E.setBusy(null);
                // the Bank soal tab lists them now, not only after the next site build
                E.Bank.addDrafts(fresh);
                E.toast((n ? n + ' draf dari ' + (fs.length - (pdfBatch ? fs.filter(function (f) { return f.pdf; }).length : 0)) + ' paket siap ditinjau. ' : '') + (pdfBatch ? 'PDF dikonversi otomatis dalam beberapa menit.' : ''), 'ok');
                files.value = ''; paste.value = ''; out.innerHTML = ''; edits = {}; chosen = {}; opened = {}; converted = {}; onFilesReset(); drawRows([]);
                loadBatches(pdfBatch);
                if (reviewList.length) startReview(reviewList, 0);
              }, function (e) { E.setBusy(null); E.toast('Gagal mengirim: ' + e.message, 'error'); });
            });
          });
        }

        // ---- review one draft after another
        function startReview(list, k) {
          if (k < 0 || k >= list.length) {
            review.innerHTML = '';
            review.appendChild(h('p.ok-note', null, 'Selesai: semua draf kiriman ini sudah dilihat.'));
            loadBatches();
            return;
          }
          var x = list[k];
          E.Bank.open(review, { id: x.id, file: x.file }, function (row) { seen[x.id] = row.status; }, {
            review: {
              pos: k + 1, total: list.length,
              next: function () { startReview(list, k + 1); },
              prev: k > 0 ? function () { startReview(list, k - 1); } : null,
            },
          }).then(function () { review.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
        }

        // ---- publish many drafts in ONE commit (one site build instead of one per draft)
        function publishMany(list) {
          var rules = E.Bank.rules();
          E.setBusy('Menerbitkan ' + list.length + ' soal…');
          var bad = [];
          return E.Store.readMany(list.map(function (x) { return x.file; })).then(function (texts) {
            var files = list.map(function (x) {
              var p = BankLib.parseFile(texts[x.file]);
              p.meta.status = 'terbit';
              delete p.meta.periksa;
              var errs = BankLib.validate(p, rules.tax);
              if (errs.length) { bad.push(x.label + ': ' + errs.join('; ')); return null; }
              return { path: x.file, text: BankLib.serializeFile(p) };
            }).filter(Boolean);
            if (!files.length) throw new Error(bad.join(' · ') || 'tidak ada yang bisa diterbitkan');
            return E.Store.commitFiles(files, 'Bank soal: terbitkan ' + files.length + ' soal').then(function () {
              E.setBusy(null);
              list.forEach(function (x) { if (!bad.some(function (b) { return b.indexOf(x.label + ':') === 0; })) { seen[x.id] = 'terbit'; E.Bank.noteStatus(x.id, 'terbit'); } });
              E.toast(files.length + ' soal terbit' + (bad.length ? '; dilewati: ' + bad.join(' · ') : '') + '. Situs diperbarui dalam 1–2 menit.', bad.length ? 'error' : 'ok');
              loadBatches();
            });
          }).catch(function (e) { E.setBusy(null); E.toast('Gagal menerbitkan: ' + e.message, 'error'); });
        }

        // status seen in this editor session (published here) wins over the last site build
        var seen = {};
        function statusOf(x) { return E.Bank.hasFile(x.file) === false ? 'dihapus' : seen[x.id] || E.Bank.status(x.id) || 'tinjau'; }
        function closed(st) { return st === 'terbit' || st === 'dihapus'; }

        function drawBatch(box, d, r) {
          box.innerHTML = '';
          var open = r.draf.filter(function (x) { return !closed(statusOf(x)); });
          var gone = r.draf.filter(function (x) { return statusOf(x) === 'dihapus'; }).length;
          var live = r.draf.length - gone - open.length;
          var checks = [];
          // a finished batch: one line, opened on demand
          if (r.draf.length && !open.length && !box._full) {
            box.appendChild(h('div.intake-batch-head.done', null,
              h('span.ok-note', null, '✓'), ' ', h('strong', null, d.name), h('span.muted', null, ' · ' + (live ? live + ' soal terbit' : 'tidak ada soal') + (gone ? ', ' + gone + ' dihapus' : '')),
              h('span.review-gap'), h('button.btn.btn-ghost', { onclick: function () { box._full = true; drawBatch(box, d, r); } }, 'Lihat')));
            return;
          }
          var head = h('div.intake-batch-head', null,
            h('strong', null, d.name),
            h('span.muted', null, ' · ' + r.draf.length + ' draf, ' + live + ' terbit' + (gone ? ', ' + gone + ' dihapus' : '')),
            h('span.review-gap'),
            open.length ? h('button.btn', { onclick: function () { startReview(open, 0); } }, 'Tinjau berurutan (' + open.length + ')') : h('span.ok-note', null, 'selesai'));
          box.appendChild(head);
          if (r.catatan.length) box.appendChild(h('div.muted', null, r.catatan.join(' · ')));
          if (!r.draf.length) return;
          var all = h('input', { type: 'checkbox' });
          var pubBtn = h('button.btn.btn-ghost', { disabled: true, onclick: function () {
            var sel = checks.filter(function (c) { return c.box.checked; }).map(function (c) { return c.x; });
            if (sel.length && confirm('Terbitkan ' + sel.length + ' soal sekaligus? Pastikan sudah Anda periksa.')) publishMany(sel);
          } }, 'Terbitkan yang dipilih');
          var delBtn = h('button.btn.btn-ghost', { disabled: true, onclick: function () {
            var sel = checks.filter(function (c) { return c.box.checked; }).map(function (c) { return { id: c.x.id, file: c.x.file, label: c.x.label, status: statusOf(c.x) }; });
            E.Bank.remove(sel).then(function (ok) { if (ok) drawBatch(box, d, r); });
          } }, 'Hapus yang dipilih');
          function count() { var n = checks.filter(function (c) { return c.box.checked; }).length; delBtn.disabled = !n; delBtn.textContent = n ? 'Hapus ' + n + ' yang dipilih' : 'Hapus yang dipilih'; pubBtn.disabled = !n; pubBtn.textContent = n ? 'Terbitkan ' + n + ' yang dipilih' : 'Terbitkan yang dipilih'; }
          all.addEventListener('change', function () { checks.forEach(function (c) { if (!c.box.disabled) c.box.checked = all.checked; }); count(); });
          var ready = h('button.btn.btn-ghost', { onclick: function () { checks.forEach(function (c) { if (!c.box.disabled) c.box.checked = !c.x.periksa.length; }); count(); } }, 'Pilih yang tanpa catatan');
          box.appendChild(h('div.intake-bulk', null, h('label', null, all, ' semua'), ready, pubBtn, delBtn));
          box.appendChild(h('ul.intake-drafts', null, r.draf.map(function (x, k) {
            var st = statusOf(x);
            var c = h('input', { type: 'checkbox', disabled: closed(st) });
            c.addEventListener('change', count);
            checks.push({ box: c, x: x });
            return h('li', null, c,
              st === 'dihapus' ? null : h('button.btn.btn-ghost', { onclick: function () { var here = r.draf.filter(function (y) { return statusOf(y) !== 'dihapus'; }); startReview(here, here.indexOf(x)); } }, 'Tinjau'),
              ' ' + x.label + ' ',
              st === 'terbit' ? h('span.ok-note', null, 'terbit') : st === 'dihapus' ? h('span.muted', null, 'dihapus') : null,
              x.periksa.length ? h('span.intake-flags', null, x.periksa.map(function (f) { return /^duplikat:/.test(f) ? 'mungkin duplikat' : f; }).join(', ')) : null);
          })));
        }

        function loadReport(box, d, wait) {
          box.innerHTML = '';
          box.appendChild(h('div', null, h('strong', null, d.name), h('span.muted', null, ' memuat…')));
          return E.Store.read(d.path + '/hasil.json').then(function (f) {
            var rep = JSON.parse(f.text);
            // drafts the Action wrote after this page was opened are not in the file list yet
            var unknown = rep.draf.some(function (x) { return E.Bank.hasFile(x.file) === false; });
            return (unknown ? E.Bank.refreshFiles() : Promise.resolve()).then(function () { drawBatch(box, d, rep); });
          }, function (e) {
            box.querySelector('.muted').textContent = e.status === 404 ? ' sedang dikonversi (PDF, biasanya kurang dari 1 menit); daftar ini menyegarkan sendiri' : ' ' + e.message;
            // a PDF batch: ask again until the Action has written hasil.json (up to ~6 minutes)
            if (e.status === 404 && wait > 0) setTimeout(function () { if (box.isConnected) loadReport(box, d, wait - 1); }, 15000);
          });
        }

        function loadBatches(waitFor) {
          pubAll.refresh();
          batchList.innerHTML = '';
          batchList.appendChild(h('p.muted', null, 'Memuat…'));
          E.Store.list(DIR).then(function (items) {
            batchList.innerHTML = '';
            var dirs = items.filter(function (x) { return x.type === 'dir'; }).sort(function (a, b) { return b.name.localeCompare(a.name); });
            if (!dirs.length) { batchList.appendChild(h('p.muted', null, 'Belum ada kiriman.')); return; }
            var older = h('div');
            dirs.forEach(function (d, k) {
              var box = h('div.intake-batch');
              if (k < FIRST) { batchList.appendChild(box); loadReport(box, d, d.name === waitFor || k === 0 ? 24 : 0); return; }
              // older batches: their report is read only when opened
              box.appendChild(h('button.btn.btn-ghost', { onclick: function () { loadReport(box, d, 0); } }, d.name));
              older.appendChild(box);
            });
            if (older.children.length) batchList.appendChild(h('details', null, h('summary', null, 'Kiriman lebih lama (' + older.children.length + ')'), older));
            if (waitFor && !dirs.some(function (d) { return d.name === waitFor; })) setTimeout(function () { loadBatches(waitFor); }, 5000);
          }, function (e) {
            batchList.innerHTML = '';
            batchList.appendChild(h('p.muted', null, e.status === 404 ? 'Belum ada kiriman.' : 'Gagal memuat: ' + e.message));
          });
        }
        loadBatches();
        drawRows([]);
      });
    },
  });
})();

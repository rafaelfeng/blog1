// Panel: Masukan (intake). Upload TeX, PDF or plain text with one source sheet; the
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
        var paste = h('textarea.tex', { rows: 6, placeholder: 'Atau tempel teks soal di sini (TeX atau teks biasa). Soal dipisah menurut nomornya: "1.", "Problem 2", "Soal 3", \\begin{problem}, \\item…' });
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
        el.appendChild(h('p.muted', null, 'Unggah soal dari kompetisi mana pun (TeX, PDF, atau teks). Sistem memisahkan soalnya, menulis ulang ke gaya kita, mengisi klasifikasi otomatis, dan menyimpannya sebagai draf "Perlu ditinjau". Tidak ada yang tampil di situs sebelum Anda menekan Terbitkan.'));
        el.appendChild(h('fieldset.bank-fs', null, h('legend', null, 'Berkas atau teks'), drop, paste));
        // one row per file: competition, year, round and attribution, read from the file's
        // title or name and editable; every file becomes its own batch (one paket each)
        var rowsEl = h('div.intake-files');
        el.appendChild(h('fieldset.bank-fs', null, h('legend', null, 'Sumber setiap berkas (dibaca otomatis dari judul atau nama berkas; ubah bila keliru)'), rowsEl));
        el.appendChild(h('fieldset.bank-fs', null, h('legend', null, 'Berlaku untuk semua berkas (diingat untuk kiriman berikutnya)'),
          h('div.bank-row', null, field('negara', 'Negara (bila tidak terbaca)'), h('label.field', null, h('span.field-label', null, 'Bahasa soal'), bahasa)),
          field('lisensi', 'Lisensi atau izin', { req: true, placeholder: 'misalnya: izin tertulis panitia 2026-12-20, CC BY 4.0' }),
          field('url', 'Tautan ke sumber asli'),
          field('penulis', 'Penulis / pengusul (bila sama untuk semua)'),
          h('div.actions', null,
            h('button.btn', { onclick: send }, 'Kirim sebagai draf'),
            h('span.muted', null, 'Pratinjau muncul otomatis di bawah.'))));
        el.appendChild(out);
        var batchList = h('div.intake-batches');
        el.appendChild(h('h3', null, 'Kiriman'));
        el.appendChild(batchList);
        el.appendChild(review);

        // read the chosen files and the pasted text
        function gather() {
          var list = Array.prototype.slice.call(files.files || []);
          return Promise.all(list.map(function (f) { return readFile(f).then(function (c) { return { name: f.name, content: c, pdf: /\.pdf$/i.test(f.name) }; }); }))
            .then(function (fs) {
              if (paste.value.trim()) fs.push({ name: 'tempel.' + (/\\begin\{|\\item\b/.test(paste.value) ? 'tex' : 'txt'), content: paste.value, pdf: false });
              return fs;
            });
        }
        function convertAll(fs) {
          return fs.filter(function (f) { return !f.pdf; }).map(function (f) {
            var r = Intake.convert({ name: f.name, text: f.content });
            r.file = f.name;
            return r;
          });
        }
        // ---- source of each file: read from its title or name, then the editor's changes
        var edits = {};          // file name -> fields typed in its row
        var COMMON = ['negara', 'lisensi', 'url', 'penulis', 'bahasa'];
        function sheetFor(f) {
          var g = Intake.guessSheet(f.name, f.pdf ? '' : f.content);
          var out = {};
          COMMON.forEach(function (k) { if (sheet[k]) out[k] = sheet[k]; });
          ['negara', 'bahasa'].forEach(function (k) { if (g[k] && !(k === 'bahasa' && sheet.bahasa)) out[k] = g[k]; });
          ['kompetisi', 'tahun', 'babak', 'peserta', 'atribusi'].forEach(function (k) { if (g[k] !== undefined) out[k] = g[k]; });
          var e = edits[f.name] || {};
          Object.keys(e).forEach(function (k) { if (e[k] === '') delete out[k]; else out[k] = e[k]; });
          if (out.tahun) out.tahun = Number(out.tahun);
          return out;
        }
        // drafts already in the bank for this competition, year and round
        function already(sh) {
          if (!sh.kompetisi) return [];
          var pre = BankLib.slug([sh.kompetisi, sh.tahun, sh.babak, sh.peserta].filter(Boolean).join(' ')) + '-';
          return E.Bank.index().filter(function (x) { return x.id.indexOf(pre) === 0; });
        }
        function drawRows(fs) {
          rowsEl.innerHTML = '';
          if (!fs.length) { rowsEl.appendChild(h('p.muted', null, 'Pilih berkas dulu.')); return; }
          fs.forEach(function (f) {
            var sh = sheetFor(f);
            var have = already(sh);
            function inp(key, label, w) {
              var i = h('input', { type: key === 'tahun' ? 'number' : 'text', value: sh[key] == null ? '' : String(sh[key]), style: 'width:' + w, 'aria-label': label, placeholder: label });
              i.addEventListener('change', function () {
                edits[f.name] = edits[f.name] || {};
                edits[f.name][key] = i.value.trim();
                // the attribution follows the competition and year unless it was typed
                if (key !== 'atribusi' && !(edits[f.name].atribusi)) { var s2 = sheetFor(f); edits[f.name].atribusi = [s2.kompetisi, s2.tahun].filter(Boolean).join(' '); }
                preview();
              });
              return h('label.field', null, h('span.field-label', null, label), i);
            }
            // individual or team contest: separate paket and ids (iwymic-2016-individu-3, iwymic-2016-beregu-3)
            var pes = h('select', { 'aria-label': 'Peserta' },
              h('option', { value: '' }, '–'), h('option', { value: 'individu' }, 'Individu'), h('option', { value: 'beregu' }, 'Beregu'));
            pes.value = sh.peserta || '';
            pes.addEventListener('change', function () { edits[f.name] = edits[f.name] || {}; edits[f.name].peserta = pes.value; preview(); });
            var multi = !f.pdf && (String(f.content).match(/\\section\*?\s*\{[^}]*\b(Individual|Team|Individu|Beregu)\b/gi) || []).length >= 2;
            var pub = have.filter(function (x) { return x.status === 'terbit'; }).length;
            rowsEl.appendChild(h('div.intake-file' + (have.length ? '.warn' : ''), null,
              h('div.intake-file-name', null, h('strong', null, f.name), f.pdf ? h('span.muted', null, ' · PDF, dikonversi di server') : null),
              h('div.bank-row', null, inp('kompetisi', 'Kompetisi *', '11em'), inp('tahun', 'Tahun', '6em'), inp('babak', 'Babak', '9em'),
                h('label.field', null, h('span.field-label', null, 'Individu / beregu'), pes), inp('atribusi', 'Atribusi *', '14em')),
              multi ? h('p.muted', null, 'Berkas ini memuat kontes individu dan beregu: setiap bagian (\\section) menjadi paketnya sendiri.') : null,
              have.length ? h('p.intake-file-warn', null, 'Sudah ada ' + have.length + ' soal ' + [sh.kompetisi, sh.tahun, sh.babak, BankLib.PESERTA[sh.peserta]].filter(Boolean).join(' ') + ' (' + pub + ' terbit). Mengirim lagi menambah draf baru; untuk memperbaiki, buka paketnya di tab Bank soal.') : null));
          });
        }
        function onFilesReset() { dropLabel.textContent = 'Tarik berkas ke sini atau klik untuk memilih (TeX, PDF, teks)'; }
        function today() { return new Date().toISOString().slice(0, 10); }
        function batchName(sh) {
          return today() + '-' + (BankLib.slug([sh.kompetisi, sh.tahun, sh.babak, sh.peserta].filter(Boolean).join(' ')) || 'kiriman') + '-' + Math.random().toString(36).slice(2, 6);
        }

        function preview() {
          return gather().then(function (fs) {
            out.innerHTML = '';
            drawRows(fs);
            if (!fs.length) return;
            if (fs.some(function (f) { return f.pdf; })) out.appendChild(h('p.muted', null, 'PDF dikonversi di server setelah dikirim; pratinjau hanya untuk TeX dan teks.'));
            convertAll(fs).forEach(function (r) {
              var fsheet = sheetFor(fs.filter(function (f) { return f.name === r.file; })[0]);
              out.appendChild(h('h4', null, r.file + ': ' + r.problems.length + ' soal (' + r.notes.join('; ') + ')'));
              r.problems.forEach(function (p, k) {
                var box = h('div.intake-card');
                box.innerHTML = E.Preview.html(p.statement);
                out.appendChild(h('div.intake-item', null,
                  h('div.intake-head', null, h('strong', null, Intake.draftLabel(fsheet, p.nomor, k)),
                    p.flags.length ? h('span.intake-flags', null, p.flags.map(function (f) { return Intake.FLAG_TEXT[f] || f; }).join(' · ')) : h('span.muted', null, 'tanpa catatan')),
                  box,
                  p.hints.length || p.solution ? h('div.muted', null, (p.hints.length ? p.hints.length + ' petunjuk' : '') + (p.solution ? (p.hints.length ? ', ' : '') + 'ada solusi' : '')) : null));
              });
            });
          });
        }

        function send() {
          if (!sheet.lisensi) { E.toast('Isi lisensi atau izin dulu: wajib untuk setiap soal.', 'error'); return; }
          return gather().then(function (fs) {
            if (!fs.length) { E.toast('Pilih berkas atau tempel teks dulu.', 'error'); return; }
            var sheets = fs.map(sheetFor);
            var missing = fs.filter(function (f, i) { return !sheets[i].kompetisi || !sheets[i].atribusi; });
            if (missing.length) { E.toast('Isi kompetisi dan atribusi untuk: ' + missing.map(function (f) { return f.name; }).join(', '), 'error'); return; }
            var again = fs.filter(function (f, i) { return already(sheets[i]).length; });
            if (again.length && !confirm('Paket ini sudah ada di bank: ' + again.map(function (f) { return f.name; }).join(', ') + '.\nKirim lagi sebagai draf baru?')) return;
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
                if (f.pdf) { pdfBatch = batch; return; }
                // convert now; the Action skips batches that already have hasil.json
                var results = convertAll([f]);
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
                E.toast((n ? n + ' draf dari ' + (fs.length - (pdfBatch ? fs.filter(function (f) { return f.pdf; }).length : 0)) + ' berkas siap ditinjau. ' : '') + (pdfBatch ? 'PDF dikonversi otomatis dalam beberapa menit.' : ''), 'ok');
                files.value = ''; paste.value = ''; out.innerHTML = ''; edits = {}; onFilesReset(); drawRows([]);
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
          return Promise.all(list.map(function (x) {
            return E.Store.read(x.file).then(function (f) {
              var p = BankLib.parseFile(f.text);
              p.meta.status = 'terbit';
              delete p.meta.periksa;
              var errs = BankLib.validate(p, rules.tax);
              if (errs.length) { bad.push(x.label + ': ' + errs.join('; ')); return null; }
              return { path: x.file, text: BankLib.serializeFile(p) };
            });
          })).then(function (files) {
            files = files.filter(Boolean);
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
        function statusOf(x) { return seen[x.id] || E.Bank.status(x.id) || 'tinjau'; }

        function drawBatch(box, d, r) {
          box.innerHTML = '';
          var open = r.draf.filter(function (x) { return statusOf(x) !== 'terbit'; });
          var checks = [];
          // a finished batch: one line, opened on demand
          if (r.draf.length && !open.length && !box._full) {
            box.appendChild(h('div.intake-batch-head.done', null,
              h('span.ok-note', null, '✓'), ' ', h('strong', null, d.name), h('span.muted', null, ' · ' + r.draf.length + ' soal, semua terbit'),
              h('span.review-gap'), h('button.btn.btn-ghost', { onclick: function () { box._full = true; drawBatch(box, d, r); } }, 'Lihat')));
            return;
          }
          var head = h('div.intake-batch-head', null,
            h('strong', null, d.name),
            h('span.muted', null, ' · ' + r.draf.length + ' draf, ' + (r.draf.length - open.length) + ' terbit'),
            h('span.review-gap'),
            open.length ? h('button.btn', { onclick: function () { startReview(open, 0); } }, 'Tinjau berurutan (' + open.length + ')') : h('span.ok-note', null, 'semua terbit'));
          box.appendChild(head);
          if (r.catatan.length) box.appendChild(h('div.muted', null, r.catatan.join(' · ')));
          if (!r.draf.length) return;
          var all = h('input', { type: 'checkbox' });
          var pubBtn = h('button.btn.btn-ghost', { disabled: true, onclick: function () {
            var sel = checks.filter(function (c) { return c.box.checked; }).map(function (c) { return c.x; });
            if (sel.length && confirm('Terbitkan ' + sel.length + ' soal sekaligus? Pastikan sudah Anda periksa.')) publishMany(sel);
          } }, 'Terbitkan yang dipilih');
          function count() { var n = checks.filter(function (c) { return c.box.checked; }).length; pubBtn.disabled = !n; pubBtn.textContent = n ? 'Terbitkan ' + n + ' yang dipilih' : 'Terbitkan yang dipilih'; }
          all.addEventListener('change', function () { checks.forEach(function (c) { if (!c.box.disabled) c.box.checked = all.checked; }); count(); });
          var ready = h('button.btn.btn-ghost', { onclick: function () { checks.forEach(function (c) { if (!c.box.disabled) c.box.checked = !c.x.periksa.length; }); count(); } }, 'Pilih yang tanpa catatan');
          box.appendChild(h('div.intake-bulk', null, h('label', null, all, ' semua'), ready, pubBtn));
          box.appendChild(h('ul.intake-drafts', null, r.draf.map(function (x, k) {
            var st = statusOf(x);
            var c = h('input', { type: 'checkbox', disabled: st === 'terbit' });
            c.addEventListener('change', count);
            checks.push({ box: c, x: x });
            return h('li', null, c,
              h('button.btn.btn-ghost', { onclick: function () { startReview(r.draf, k); } }, 'Tinjau'),
              ' ' + x.label + ' ',
              st === 'terbit' ? h('span.ok-note', null, 'terbit') : null,
              x.periksa.length ? h('span.intake-flags', null, x.periksa.map(function (f) { return /^duplikat:/.test(f) ? 'mungkin duplikat' : f; }).join(', ')) : null);
          })));
        }

        function loadReport(box, d, wait) {
          box.innerHTML = '';
          box.appendChild(h('div', null, h('strong', null, d.name), h('span.muted', null, ' memuat…')));
          return E.Store.read(d.path + '/hasil.json').then(function (f) { drawBatch(box, d, JSON.parse(f.text)); }, function (e) {
            box.querySelector('.muted').textContent = e.status === 404 ? ' sedang dikonversi (PDF, biasanya kurang dari 1 menit); daftar ini menyegarkan sendiri' : ' ' + e.message;
            // a PDF batch: ask again until the Action has written hasil.json (up to ~6 minutes)
            if (e.status === 404 && wait > 0) setTimeout(function () { if (box.isConnected) loadReport(box, d, wait - 1); }, 15000);
          });
        }

        function loadBatches(waitFor) {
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

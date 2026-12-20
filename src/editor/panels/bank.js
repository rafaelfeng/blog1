// Panel: Bank soal (problem database, content/bank/).
//
// The list comes from the last site build (editor/bank/index.json); each problem is
// read from GitHub when opened, so the form always edits the newest version.
// Classification: every field shows the automatic value (BankLib.classify, the same
// rules as the site build). Leaving a field on "otomatis" keeps it automatic; choosing a
// value stores it under klasifikasi: in the file and the site uses that instead.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;
  var RULES = null, INDEX = null;

  function load() {
    if (RULES) return Promise.resolve();
    return Promise.all([
      fetch('bank/aturan.json', { cache: 'no-store' }).then(function (r) { return r.json(); }),
      fetch('bank/index.json', { cache: 'no-store' }).then(function (r) { return r.json(); }),
    ]).then(function (x) { RULES = x[0]; INDEX = x[1]; });
  }
  function topicName(id) { var t = BankLib.topicById(RULES.tax, id); return t ? t.nama : id; }
  var STATUS_NAMA = { draf: 'Draf', tinjau: 'Perlu ditinjau', terbit: 'Terbit' };
  var JENIS_NAMA = { isian: 'Isian', uraian: 'Uraian', 'pilihan-ganda': 'Pilihan ganda' };
  var BAHASA_NAMA = { id: 'Indonesia', en: 'Inggris' };

  E.registerPanel({
    id: 'bank', label: 'Bank soal', scope: 'book', order: 40,
    render: function (el) {
      return load().then(function () {
        var q = h('input', { type: 'search', placeholder: 'Cari label atau id…' });
        var fStatus = h('select', null, h('option', { value: '' }, 'Semua status'), BankLib.STATUS.map(function (s) { return h('option', { value: s }, STATUS_NAMA[s]); }));
        var fBidang = h('select', null, h('option', { value: '' }, 'Semua bidang'), RULES.tax.bidang.map(function (b) { return h('option', { value: b.id }, b.nama); }));
        var listEl = h('ol.item-list');
        var formEl = h('div.item-form');
        el.appendChild(h('div.panel-head', null,
          h('h2', null, 'Bank soal'),
          h('div.actions', null, h('button.btn', { onclick: function () { openForm(null); } }, '+ Soal baru'))));
        el.appendChild(h('p.muted', null, 'Daftar dari build situs terakhir (' + INDEX.length + ' soal). Klasifikasi abu-abu = otomatis; pilih nilai lain untuk menimpanya. Hanya soal berstatus Terbit yang tampil di situs.'));
        // two ways to look at the bank: grouped by paket (competition, year, round) with
        // actions for the whole paket, or one flat list of problems
        var fView = h('select', { 'aria-label': 'Tampilan' }, h('option', { value: 'paket' }, 'Per paket'), h('option', { value: 'list' }, 'Daftar soal'));
        var fKomp = h('select', { 'aria-label': 'Kompetisi' }, h('option', { value: '' }, 'Semua kompetisi'),
          uniq(INDEX.map(function (p) { return p.kompetisi || ''; })).filter(Boolean).sort().map(function (k) { return h('option', { value: k }, k); }));
        var paketFilter = null;   // the paket opened from the paket view
        var crumb = h('div.bank-crumb');
        el.appendChild(h('div.bank-tools', null, fView, q, fKomp, fStatus, fBidang));
        el.appendChild(crumb);
        el.appendChild(h('div.split', null, listEl, formEl));
        formEl.appendChild(h('p.muted', null, 'Pilih paket atau soal di kiri, atau klik "+ Soal baru".'));

        function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
        // one paket = competition, year, round and individual/team (iwymic|2016||beregu)
        function paketOf(p) { return [p.kompetisi || 'Tanpa kompetisi', p.tahun || '', p.babak || '', p.peserta || ''].join('|'); }
        function paketName(key) { var k = key.split('|'); k[3] = BankLib.PESERTA[k[3]] || k[3]; return k.filter(Boolean).join(' '); }
        function nomorNum(p) { var m = /(\d+)/.exec(String(p.nomor || p.id.split('-').pop())); return m ? Number(m[1]) : 0; }
        function rows() {
          var s = q.value.trim().toLowerCase();
          return INDEX.filter(function (p) {
            return (!fStatus.value || p.status === fStatus.value) && (!fBidang.value || p.bidang === fBidang.value) &&
              (!fKomp.value || p.kompetisi === fKomp.value) && (!paketFilter || paketOf(p) === paketFilter) &&
              (!s || (p.label + ' ' + p.id).toLowerCase().indexOf(s) >= 0);
          });
        }
        function draw(activeId) { if (fView.value === 'paket' && !paketFilter) drawPakets(); else drawList(activeId); }

        function drawPakets() {
          listEl.innerHTML = '';
          crumb.innerHTML = '';
          var groups = {};
          rows().forEach(function (p) { (groups[paketOf(p)] = groups[paketOf(p)] || []).push(p); });
          var byKomp = {};
          Object.keys(groups).forEach(function (key) { var k = key.split('|')[0]; (byKomp[k] = byKomp[k] || []).push(key); });
          Object.keys(byKomp).sort().forEach(function (k) {
            var keys = byKomp[k].sort(function (a, b) { return String(b).localeCompare(String(a)); });
            var total = keys.reduce(function (n, key) { return n + groups[key].length; }, 0);
            listEl.appendChild(h('li.bank-komp', null, h('strong', null, k), h('span.muted', null, ' · ' + keys.length + ' paket, ' + total + ' soal')));
            keys.forEach(function (key) {
              var list = groups[key];
              var pub = list.filter(function (p) { return p.status === 'terbit'; }).length;
              var open = list.length - pub;
              var avg = Math.round(list.reduce(function (n, p) { return n + (p.tingkat || 0); }, 0) / list.length * 10) / 10;
              listEl.appendChild(h('li.bank-paket', { onclick: function () { openPaket(key); } },
                h('span.tx', null, paketName(key)),
                h('span.st', null, list.length + ' soal'),
                h('span.' + (open ? 'flags' : 'ok-note'), null, open ? pub + ' terbit, ' + open + ' belum' : 'semua terbit'),
                h('span.n', null, 'T' + avg)));
            });
          });
          if (!listEl.children.length) listEl.appendChild(h('li.muted', null, 'Tidak ada yang cocok.'));
        }

        // one paket: its problems in number order, with actions for all of them
        function openPaket(key) {
          paketFilter = key;
          drawList();
          var list = INDEX.filter(function (p) { return paketOf(p) === key; });
          var open = list.filter(function (p) { return p.status !== 'terbit'; });
          formEl.innerHTML = '';
          formEl.appendChild(h('div.bank-paket-form', null,
            h('h3', null, paketName(key)),
            h('p.muted', null, list.length + ' soal · ' + (list.length - open.length) + ' terbit · tingkat ' + uniq(list.map(function (p) { return p.tingkat; })).sort(function (a, b) { return a - b; }).join(', ')),
            h('div.actions', null,
              open.length ? h('button.btn', { onclick: function () { publishAll(open); } }, 'Terbitkan semua (' + open.length + ')') : null,
              h('button.btn.btn-ghost', { onclick: function () { editSource(key, list); } }, 'Ubah kompetisi / tahun / babak / peserta'),
              open.length ? h('button.btn.btn-ghost.danger', { onclick: function () { removeDrafts(open); } }, 'Hapus ' + open.length + ' draf') : null),
            h('p.muted', null, 'Pilih soal di kiri untuk mengubahnya satu per satu.')));
        }
        function backToPakets() { paketFilter = null; formEl.innerHTML = ''; draw(); }

        function rewrite(list, change, message) {
          E.setBusy('Menyimpan ' + list.length + ' soal…');
          return Promise.all(list.map(function (x) {
            return E.Store.read(x.file).then(function (f) { var p = BankLib.parseFile(f.text); return change(p, x) === false ? null : { path: x.file, text: BankLib.serializeFile(p) }; });
          })).then(function (files) {
            files = files.filter(Boolean);
            return E.Store.commitFiles(files, message);
          }).then(function () { E.setBusy(null); }, function (e) { E.setBusy(null); E.toast('Gagal: ' + e.message, 'error'); throw e; });
        }
        function publishAll(list) {
          if (!confirm('Terbitkan ' + list.length + ' soal sekaligus? Pastikan sudah Anda periksa.')) return;
          var bad = [];
          rewrite(list, function (p, x) {
            p.meta.status = 'terbit'; delete p.meta.periksa;
            var errs = BankLib.validate(p, RULES.tax);
            if (errs.length) { bad.push(x.label + ': ' + errs.join('; ')); return false; }
          }, 'Bank soal: terbitkan ' + list.length + ' soal').then(function () {
            list.forEach(function (x) { if (!bad.some(function (b) { return b.indexOf(x.label + ':') === 0; })) x.status = 'terbit'; });
            E.toast((list.length - bad.length) + ' soal terbit' + (bad.length ? '; dilewati: ' + bad.join(' · ') : '') + '. Situs diperbarui dalam 1–2 menit.', bad.length ? 'error' : 'ok');
            openPaket(paketFilter);
          });
        }
        function editSource(key, list) {
          var parts = key.split('|');
          var k = prompt('Kompetisi untuk ' + list.length + ' soal ini:', parts[0]); if (k === null) return;
          var y = prompt('Tahun:', parts[1]); if (y === null) return;
          var b = prompt('Babak (kosongkan bila tidak ada):', parts[2]); if (b === null) return;
          var ps = prompt('Kontes individu atau beregu? Ketik "individu", "beregu", atau kosongkan:', parts[3] || ''); if (ps === null) return;
          k = k.trim(); y = y.trim(); b = b.trim();
          ps = /^b|team|tim/i.test(ps.trim()) ? 'beregu' : /^i/i.test(ps.trim()) ? 'individu' : '';
          rewrite(list, function (p) {
            var s = p.meta.sumber = p.meta.sumber || {};
            var oldHead = [s.kompetisi, s.tahun, s.babak, BankLib.PESERTA[s.peserta]].filter(Boolean).join(' ');
            s.kompetisi = k || undefined; s.tahun = y ? Number(y) : undefined; s.babak = b || undefined; s.peserta = ps || undefined;
            var head = [s.kompetisi, s.tahun, s.babak, BankLib.PESERTA[s.peserta]].filter(Boolean).join(' ');
            if (s.label && oldHead && s.label.indexOf(oldHead) === 0) s.label = head + s.label.slice(oldHead.length);
            if (s.atribusi && parts[1] && y && s.atribusi.indexOf(parts[1]) >= 0) s.atribusi = s.atribusi.replace(parts[1], y);
          }, 'Bank soal: sumber ' + paketName(key) + ' → ' + [k, y, b, BankLib.PESERTA[ps]].filter(Boolean).join(' ')).then(function () {
            list.forEach(function (x) { x.kompetisi = k; x.tahun = y ? Number(y) : ''; x.babak = b; x.peserta = ps; });
            E.toast('Sumber ' + list.length + ' soal diubah. Situs diperbarui dalam 1–2 menit.', 'ok');
            openPaket([k, y, b, ps].join('|'));
          });
        }
        function removeDrafts(list) {
          if (!confirm('Hapus ' + list.length + ' draf yang belum terbit dari paket ini? Soal yang sudah terbit tidak disentuh.')) return;
          E.setBusy('Menghapus ' + list.length + ' draf…');
          E.Store.commitFiles(list.map(function (x) { return { path: x.file, delete: true }; }), 'Bank soal: hapus ' + list.length + ' draf').then(function () {
            E.setBusy(null);
            INDEX = INDEX.filter(function (x) { return list.indexOf(x) < 0; });
            E.toast(list.length + ' draf dihapus.', 'ok');
            backToPakets();
          }, function (e) { E.setBusy(null); E.toast('Gagal menghapus: ' + e.message, 'error'); });
        }

        function drawList(activeId) {
          listEl.innerHTML = '';
          crumb.innerHTML = '';
          if (paketFilter) crumb.appendChild(h('span', null, h('button.btn.btn-ghost', { onclick: backToPakets }, '← Semua paket'), ' ', h('strong', null, paketName(paketFilter))));
          var list = rows();
          if (paketFilter) list.sort(function (a, b) { return nomorNum(a) - nomorNum(b); });
          list.slice(0, 300).forEach(function (p) {
            listEl.appendChild(h('li' + (p.id === activeId ? '.active' : ''), { onclick: function () { openForm(p); } },
              h('span.n', null, 'T' + p.tingkat),
              h('span.st', null, STATUS_NAMA[p.status] || p.status),
              h('span.tx', null, p.label + ' · ' + (p.topik || []).map(topicName).join(', ')),
              h('span.flags', null, p.edited && p.edited.length ? 'diubah editor: ' + p.edited.join(', ') : 'otomatis')));
          });
        }
        [q, fStatus, fBidang, fKomp].forEach(function (x) { x.addEventListener('input', function () { draw(); }); });
        fView.addEventListener('change', function () { paketFilter = null; draw(); });
        draw();

        function openForm(entry) {
          drawList(entry && entry.id);
          openBankForm(formEl, entry, function (row) { drawList(row.id); });
        }
      });
    },
  });

  // Opens one problem (entry = { id, file } or null for a new one) in container formEl.
  // Used by this tab and by the Masukan tab (review of new drafts).
  // opts.review = { pos, total, next(), prev() }: review mode for Masukan. The source and
  // classification (already filled from the batch) start folded, and the buttons
  // "Terbitkan & lanjut" / "Simpan & lanjut" (Ctrl+Enter) save and open the next draft.
  function openBankForm(formEl, entry, onSaved, opts) {
    opts = opts || {};
    var rv = opts.review;
    if (formEl._keys) { document.removeEventListener('keydown', formEl._keys); formEl._keys = null; }
    formEl.innerHTML = '';
    if (!entry) return showForm(null, { meta: { status: 'draf', sumber: { ditambahkan: new Date().toISOString().slice(0, 10), asal: 'editor' } }, statement: '', hints: [], solution: '' }, null);
    formEl.appendChild(h('p.muted', null, 'Memuat ' + entry.file + '…'));
    return E.Store.read(entry.file).then(function (f) {
      formEl.innerHTML = '';
      showForm(entry, BankLib.parseFile(f.text), f.sha, f.text);
    }, function (e) { formEl.innerHTML = ''; formEl.appendChild(h('p.preview-error', null, 'Gagal membaca: ' + e.message)); });

        function showForm(entry, p, sha, origText) {
          var m = p.meta, s = m.sumber = m.sumber || {}, k = m.klasifikasi = m.klasifikasi || {};
          var inputs = {};
          function text(obj, key, label, opts) {
            opts = opts || {};
            var i = h('input', { type: opts.type || 'text', value: obj[key] == null ? '' : String(obj[key]), placeholder: opts.placeholder || '' });
            i.addEventListener('input', function () { obj[key] = opts.type === 'number' ? (i.value ? Number(i.value) : undefined) : i.value; recalc(); });
            inputs[key] = i;
            return h('label.field', null, h('span.field-label', null, label + (opts.req ? ' *' : '')), i);
          }
          function pesertaField(obj) {
            var sel = h('select', null, h('option', { value: '' }, '–'), h('option', { value: 'individu' }, 'Individu'), h('option', { value: 'beregu' }, 'Beregu'));
            sel.value = obj.peserta || '';
            sel.addEventListener('change', function () { obj.peserta = sel.value || undefined; recalc(); });
            return h('label.field', null, h('span.field-label', null, 'Individu / beregu'), sel);
          }
          var idInput = text(m, 'id', 'Id (huruf kecil, angka, tanda -; misalnya imo-2019-1)', { req: true });
          if (entry) idInput.querySelector('input').disabled = true;

          // classification controls: each shows the automatic value
          var autoNote = h('div.bank-auto');
          var tingkatSel = h('select');
          var jenisSel = h('select');
          var bahasaSel = h('select');
          var negaraIn = h('input', { type: 'text', value: k.negara || '' });
          var kompIn = h('input', { type: 'text', value: k.kompetisi || '' });
          var tahunIn = h('input', { type: 'number', value: k.tahun || '' });
          var topicAuto = h('input', { type: 'checkbox', checked: !(k.topik && k.topik.length) });
          var topicBoxes = h('div.bank-topic-boxes');
          RULES.tax.bidang.forEach(function (b) {
            topicBoxes.appendChild(h('div.bank-topic-group', null, h('strong', null, b.nama),
              b.topik.map(function (t) {
                var c = h('input', { type: 'checkbox', value: t.id, checked: (k.topik || []).indexOf(t.id) >= 0 });
                c.addEventListener('change', function () { topicAuto.checked = false; readTopics(); });
                return h('label', null, c, ' ' + t.nama);
              })));
          });
          function readTopics() {
            k.topik = topicAuto.checked ? [] : Array.prototype.map.call(topicBoxes.querySelectorAll('input:checked'), function (c) { return c.value; });
            recalc();
          }
          topicAuto.addEventListener('change', readTopics);
          function bindSelect(sel, key, options, num) {
            sel.addEventListener('change', function () { k[key] = sel.value ? (num ? Number(sel.value) : sel.value) : undefined; recalc(); });
            sel._options = options;
          }
          bindSelect(tingkatSel, 'tingkat', null, true);
          bindSelect(jenisSel, 'jenis');
          bindSelect(bahasaSel, 'bahasa');
          [[negaraIn, 'negara'], [kompIn, 'kompetisi'], [tahunIn, 'tahun']].forEach(function (x) {
            x[0].addEventListener('input', function () { k[x[1]] = x[0].value ? (x[1] === 'tahun' ? Number(x[0].value) : x[0].value) : undefined; recalc(); });
          });
          function fillSelect(sel, values, names, autoVal, cur) {
            sel.innerHTML = '';
            sel.appendChild(h('option', { value: '' }, 'Otomatis: ' + (autoVal == null ? '–' : (names ? names[autoVal] || autoVal : autoVal))));
            values.forEach(function (v) { sel.appendChild(h('option', { value: String(v) }, names ? names[v] || v : String(v))); });
            sel.value = cur == null ? '' : String(cur);
          }

          var stmt = E.Preview.field('Soal', p.statement || '', { rows: 6 });
          var hintBox = h('div');
          var hintFields = [];
          function addHint(v) { var f = E.Preview.field('Petunjuk ' + (hintFields.length + 1), v || '', { rows: 2 }); hintFields.push(f); hintBox.appendChild(f); }
          (p.hints || []).forEach(addHint);
          var sol = E.Preview.field('Penyelesaian (hanya guru)', p.solution || '', { rows: 8 });
          var jawab = text(m, 'jawaban', 'Jawaban singkat (satu angka atau bentuk eksak; membuat jawaban bisa diperiksa)');
          stmt.addEventListener('input', E.debounce(recalc, 400));
          stmt.addEventListener('focusout', recalc);

          function current() {
            return { meta: m, statement: stmt.getValue(), hints: hintFields.map(function (f) { return f.getValue(); }), solution: sol.getValue() };
          }
          function recalc() {
            var a = BankLib.classify(current(), RULES.tax, RULES.reg);
            fillSelect(tingkatSel, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], null, a.tingkat, k.tingkat);
            fillSelect(jenisSel, BankLib.JENIS, JENIS_NAMA, a.jenis, k.jenis);
            fillSelect(bahasaSel, BankLib.BAHASA, BAHASA_NAMA, a.bahasa, k.bahasa);
            negaraIn.placeholder = 'Otomatis: ' + (a.negara || '–');
            kompIn.placeholder = 'Otomatis: ' + (a.kompetisi || '–');
            tahunIn.placeholder = 'Otomatis: ' + (a.tahun || '–');
            if (topicAuto.checked) Array.prototype.forEach.call(topicBoxes.querySelectorAll('input'), function (c) { c.checked = a.topik.indexOf(c.value) >= 0; });
            topicBoxes.classList.toggle('is-auto', topicAuto.checked);
            autoNote.innerHTML = '';
            autoNote.appendChild(h('div', null, h('strong', null, 'Topik otomatis: '), a.topik.map(topicName).join(', ') || '–', h('span.muted', null, ' (' + a.alasan.topik + ')')));
            autoNote.appendChild(h('div', null, h('strong', null, 'Tingkat otomatis: '), String(a.tingkat), h('span.muted', null, ' (' + a.alasan.tingkat + ')')));
          }

          function save(then) {
            var cur = current();
            var errs = BankLib.validate(cur, RULES.tax);
            if (errs.length) { E.toast('Belum bisa disimpan: ' + errs.join('; '), 'error'); return; }
            var a = BankLib.classify(cur, RULES.tax, RULES.reg);
            if (!s.kompetisi && a.kompetisi) s.kompetisi = a.kompetisi;
            if (!s.tahun && a.tahun) s.tahun = a.tahun;
            var path = entry ? entry.file : BankLib.pathFor(m);
            var isNew = !entry;
            if (isNew && INDEX.some(function (x) { return x.id === m.id; })) { E.toast('Id "' + m.id + '" sudah dipakai soal lain.', 'error'); return; }
            E.setBusy('Menyimpan ' + path + '…');
            var body = BankLib.serializeFile(cur), msg = 'Bank soal: ' + (isNew ? 'tambah ' : 'ubah ') + m.id;
            // GitHub refuses the save when the file changed since it was opened. When the only
            // change is the intake's check notes (periksa), save again on top of it: nothing is lost.
            function sameButNotes(a, b) {
              function norm(t) { var q = BankLib.parseFile(t); delete q.meta.periksa; return BankLib.serializeFile(q); }
              try { return norm(a) === norm(b); } catch (e) { return false; }
            }
            E.Store.write(path, body, sha, msg).catch(function (e) {
              if (!(e.status === 409 || /does not match/.test(e.message)) || isNew || !origText) throw e;
              return E.Store.read(path).then(function (f) {
                if (!sameButNotes(f.text, origText)) throw e;
                origText = f.text;
                return E.Store.write(path, body, f.sha, msg);
              });
            }).then(function (res) {
              E.setBusy(null);
              sha = res.sha;
              origText = body;
              var eff = BankLib.effective(cur, RULES.tax, RULES.reg);
              var row = { id: m.id, file: path, status: m.status || 'draf', label: s.label, topik: eff.topik, bidang: eff.bidang, tingkat: eff.tingkat, kompetisi: eff.kompetisi, tahun: eff.tahun, negara: eff.negara, edited: eff.edited, babak: s.babak || '', peserta: s.peserta || '', nomor: s.nomor || '' };
              var at = INDEX.findIndex(function (x) { return x.id === m.id; });
              if (at >= 0) INDEX[at] = row; else INDEX.unshift(row);
              entry = row;
              idInput.querySelector('input').disabled = true;
              if (onSaved) onSaved(row);
              drawFlags();
              E.toast('Tersimpan' + (m.status === 'terbit' ? ' dan terbit' : '') + '. Situs diperbarui dalam 1–2 menit.', 'ok');
              if (typeof then === 'function') then(row);
            }, function (e) {
              E.setBusy(null);
              E.toast(e.status === 409 || /does not match/.test(e.message) ? 'Berkas ini baru saja diubah orang lain. Buka lagi soalnya, lalu ulangi perubahan.' : 'Gagal menyimpan: ' + e.message, 'error');
            });
          }

          // what the reviewer should check (from the intake), and likely duplicates
          var flagBox = h('div.bank-flags');
          function drawFlags() {
            flagBox.innerHTML = '';
            var list = (m.periksa || []).map(function (f) {
              var d = /^duplikat:(.+)$/.exec(f);
              return d ? 'Mungkin sama dengan soal ' + d[1] : (window.Intake && Intake.FLAG_TEXT[f]) || f;
            });
            var a = BankLib.classify(current(), RULES.tax, RULES.reg);
            INDEX.forEach(function (x) {
              if (x.id !== m.id && a.kompetisi && x.kompetisi === a.kompetisi && x.tahun === a.tahun && a.nomor && x.label && BankLib.parseLabel(x.label, RULES.reg).nomor === a.nomor && (BankLib.parseLabel(x.label, RULES.reg).babak || null) === (a.babak || null)) list.push('Nomor yang sama sudah ada: ' + x.label + ' (' + x.id + ')');
            });
            if (!list.length) return;
            flagBox.appendChild(h('strong', null, 'Perlu diperiksa sebelum terbit:'));
            flagBox.appendChild(h('ul', null, list.map(function (t) { return h('li', null, t); })));
          }
          var original = null;
          if (m.asli) {
            var pre = h('pre.bank-asli', null, 'Memuat…');
            original = h('details.bank-asli-box', { open: true }, h('summary', null, 'Teks asli (sebelum diubah ke gaya kita)'), pre);
            E.Store.read(m.asli).then(function (f) { pre.textContent = f.text; }, function () { pre.textContent = '(tidak bisa dibaca: ' + m.asli + ')'; });
          }
          function publish(then) {
            m.status = 'terbit';
            statusSel.value = 'terbit';
            delete m.periksa;
            save(then);
          }
          function andNext() { if (rv && rv.next) rv.next(); }
          var reviewBar = null;
          if (rv) {
            reviewBar = h('div.review-bar', null,
              h('button.btn.btn-ghost', { type: 'button', onclick: function () { if (rv.prev) rv.prev(); }, disabled: !rv.prev }, '◀'),
              h('span.review-pos', null, 'Draf ' + rv.pos + ' dari ' + rv.total),
              h('button.btn.btn-ghost', { type: 'button', onclick: andNext, disabled: !rv.next }, 'Lewati ▶'),
              h('span.review-gap'),
              h('button.btn.btn-ghost', { type: 'button', onclick: function () { save(andNext); } }, 'Simpan & lanjut'),
              h('button.btn', { type: 'button', onclick: function () { publish(andNext); }, title: 'Ctrl+Enter' }, 'Terbitkan & lanjut'));
            formEl._keys = function (ev) {
              if (!formEl.isConnected) { document.removeEventListener('keydown', formEl._keys); return; }
              if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); publish(andNext); }
            };
            document.addEventListener('keydown', formEl._keys);
          }
          // in review mode the batch already filled these: fold them away
          function fold(title, fs) { return rv ? h('details.bank-fold', null, h('summary', null, title), fs) : fs; }

          var statusSel = h('select', null, BankLib.STATUS.map(function (x) { return h('option', { value: x }, STATUS_NAMA[x]); }));
          statusSel.value = m.status || 'draf';
          statusSel.addEventListener('change', function () { m.status = statusSel.value; });

          E.append(formEl,
            reviewBar,
            h('div.panel-head', null, h('h3', null, entry ? (s.label || m.id) : 'Soal baru'),
              h('div.actions', null, h('label', null, 'Status ', statusSel), h('button.btn', { onclick: function () { save(); } }, 'Simpan'),
                m.status !== 'terbit' ? h('button.btn.btn-ghost', { onclick: function () { publish(); }, title: 'Status jadi Terbit, catatan periksa dihapus, lalu simpan' }, 'Terbitkan') : null)),
            entry ? h('p.muted', null, entry.file) : null,
            flagBox,
            original,
            idInput,
            fold('Sumber: ' + (s.label || '–') + ' · ' + (s.atribusi || 'atribusi belum diisi'), h('fieldset.bank-fs', null, h('legend', null, 'Sumber (wajib: label, atribusi, lisensi)'),
              text(s, 'label', 'Label yang tampil (misalnya IMO 2019/1, AIME 2020 I/7)', { req: true }),
              h('div.bank-row', null,
                text(s, 'kompetisi', 'Kompetisi'), text(s, 'tahun', 'Tahun', { type: 'number' }), text(s, 'babak', 'Babak'), pesertaField(s), text(s, 'nomor', 'Nomor')),
              text(s, 'url', 'Tautan ke sumber asli'),
              text(s, 'diskusi', 'Tautan diskusi (misalnya utas AoPS), tampil di bawah soal'),
              text(s, 'penulis', 'Penulis / pengusul soal'),
              text(s, 'atribusi', 'Atribusi (tampil di bawah soal)', { req: true }),
              text(s, 'lisensi', 'Lisensi atau izin (misalnya: izin tertulis 2026-12-20, CC BY 4.0)', { req: true }),
              text(s, 'asal', 'Asal (impor, unggahan, diketik)'))),
            fold('Klasifikasi (otomatis; buka untuk mengubah)', h('fieldset.bank-fs', null, h('legend', null, 'Klasifikasi'),
              autoNote,
              h('div.bank-row', null,
                h('label.field', null, h('span.field-label', null, 'Tingkat (1-10)'), tingkatSel),
                h('label.field', null, h('span.field-label', null, 'Jenis'), jenisSel),
                h('label.field', null, h('span.field-label', null, 'Bahasa'), bahasaSel)),
              h('div.bank-row', null,
                h('label.field', null, h('span.field-label', null, 'Kompetisi'), kompIn),
                h('label.field', null, h('span.field-label', null, 'Tahun'), tahunIn),
                h('label.field', null, h('span.field-label', null, 'Negara'), negaraIn)),
              h('label.bank-auto-toggle', null, topicAuto, ' Topik otomatis'),
              topicBoxes)),
            stmt,
            h('div.field', null, h('span.field-label', null, 'Petunjuk (yang pertama paling ringan)'), hintBox,
              h('button.btn.btn-ghost', { type: 'button', onclick: function () { addHint(''); } }, '+ Petunjuk')),
            jawab,
            sol,
            rv ? h('div.actions', null,
              h('button.btn.btn-ghost', { onclick: function () { save(andNext); } }, 'Simpan & lanjut'),
              h('button.btn', { onclick: function () { publish(andNext); } }, 'Terbitkan & lanjut')) :
              h('div.actions', null, h('button.btn', { onclick: function () { save(); } }, 'Simpan')));
          recalc();
          drawFlags();
        }
  }

  E.Bank = {
    load: load,
    open: function (formEl, entry, onSaved, opts) { return load().then(function () { return openBankForm(formEl, entry, onSaved, opts); }); },
    // remember a row changed outside this tab (bulk publish in Masukan)
    rules: function () { return RULES; },
    index: function () { return INDEX || []; },
    status: function (id) { var r = (INDEX || []).find(function (x) { return x.id === id; }); return r ? r.status : null; },
    // drafts just sent from Masukan: [{ d: { meta, statement, ... }, file }]
    addDrafts: function (list) {
      if (!INDEX || !RULES) return;
      list.forEach(function (x) {
        var m = x.d.meta, s = m.sumber || {};
        var eff = BankLib.effective(x.d, RULES.tax, RULES.reg);
        var row = { id: m.id, file: x.file, status: m.status || 'tinjau', label: s.label, topik: eff.topik, bidang: eff.bidang, tingkat: eff.tingkat, kompetisi: eff.kompetisi, tahun: eff.tahun, negara: eff.negara, edited: eff.edited, babak: s.babak || '', peserta: s.peserta || '', nomor: s.nomor || '' };
        var at = INDEX.findIndex(function (r) { return r.id === m.id; });
        if (at >= 0) INDEX[at] = row; else INDEX.unshift(row);
      });
    },
    noteStatus: function (id, status) { (INDEX || []).forEach(function (x) { if (x.id === id) x.status = status; }); },
  };
})();

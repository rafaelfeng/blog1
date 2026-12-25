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
  var SOAL = 'content/bank/soal';
  var FILES = null, filesAt = 0;       // { path: blob sha } of the problems in the repository now (null = unknown)
  var HAPUS_KEY = 'bank-hapus';        // the last deletions, so they can be undone after a reload too

  function refreshFiles() {
    return E.Store.tree(SOAL).then(function (t) { FILES = t; filesAt = Date.now(); return t; }, function () { return FILES; });
  }

  function load() {
    if (RULES) return Promise.resolve();
    return Promise.all([
      fetch('bank/aturan.json', { cache: 'no-store' }).then(function (r) { return r.json(); }),
      fetch('bank/index.json', { cache: 'no-store' }).then(function (r) { return r.json(); }),
      refreshFiles(),
    ]).then(function (x) {
      RULES = x[0];
      // the index is from the last build: leave out what was deleted since
      INDEX = x[1].filter(function (p) { return !FILES || FILES[p.file]; });
    });
  }

  // ---- delete many problems in ONE commit, and put them back
  // The text stays in the repository's history; the undo list keeps each file's blob sha, so
  // putting them back needs no copy of the text and gives exactly the same files.
  var hapusMem = null;
  function hapusList() {
    if (!hapusMem) { try { hapusMem = JSON.parse(localStorage.getItem(HAPUS_KEY) || '[]'); } catch (e) { hapusMem = []; } }
    return hapusMem;
  }
  function saveHapus(list) {
    hapusMem = list.slice(0, 10);
    try { localStorage.setItem(HAPUS_KEY, JSON.stringify(hapusMem)); } catch (e) { /* full: kept for this visit only */ }
  }
  // resolves to true when deleted, false when the editor said no or it failed
  function removeProblems(list) {
    if (!list.length) return Promise.resolve(false);
    var pub = list.filter(function (x) { return x.status === 'terbit'; }).length;
    var names = list.slice(0, 5).map(function (x) { return x.label || x.id; }).join(', ') + (list.length > 5 ? ', dan ' + (list.length - 5) + ' lainnya' : '');
    if (!confirm('Hapus ' + list.length + ' soal?\n' + names + (pub ? '\n\n' + pub + ' di antaranya sudah terbit dan akan hilang dari situs.' : '') + '\n\nPenghapusan bisa diurungkan di tab Bank soal.')) return Promise.resolve(false);
    E.setBusy('Menghapus ' + list.length + ' soal…');
    return E.Store.tree(SOAL).then(function (now) {
      if (!now) throw new Error('daftar berkas tidak bisa dibaca');
      FILES = now; filesAt = Date.now();
      // already gone (deleted or moved elsewhere meanwhile): GitHub would refuse the whole commit
      var here = list.filter(function (x) { return now[x.file]; });
      var entry = { t: Date.now(), rows: here, files: here.map(function (x) { return { path: x.file, sha: now[x.file] }; }) };
      return (here.length ? E.Store.commitFiles(here.map(function (x) { return { path: x.file, delete: true }; }), 'Bank soal: hapus ' + (here.length === 1 ? here[0].id : here.length + ' soal')) : Promise.resolve()).then(function () {
        E.setBusy(null);
        if (here.length) saveHapus([entry].concat(hapusList()));
        here.forEach(function (x) { delete FILES[x.file]; });
        var gone = {};
        list.forEach(function (x) { gone[x.id] = 1; });
        INDEX = INDEX.filter(function (x) { return !gone[x.id]; });
        E.toast(here.length + ' soal dihapus.' + (here.length < list.length ? ' ' + (list.length - here.length) + ' sudah tidak ada sebelumnya.' : '') + ' Situs diperbarui dalam 1–2 menit.', 'ok');
        return true;
      });
    }).catch(function (e) { E.setBusy(null); E.toast('Gagal menghapus: ' + e.message, 'error'); return false; });
  }
  function undoRemove(entry) {
    E.setBusy('Mengembalikan ' + entry.files.length + ' soal…');
    return E.Store.tree(SOAL).then(function (now) {
      if (!now) throw new Error('daftar berkas tidak bisa dibaca');
      // a file made again since then is newer: leave it
      var back = entry.files.filter(function (f) { return !now[f.path]; });
      return (back.length ? E.Store.commitFiles(back, 'Bank soal: kembalikan ' + back.length + ' soal yang dihapus') : Promise.resolve()).then(function () {
        E.setBusy(null);
        FILES = now; filesAt = Date.now();
        back.forEach(function (f) { FILES[f.path] = f.sha; });
        entry.rows.forEach(function (x) { if (!INDEX.some(function (y) { return y.id === x.id; })) INDEX.unshift(x); });
        saveHapus(hapusList().filter(function (x) { return x !== entry; }));
        E.toast(back.length + ' soal dikembalikan.' + (back.length < entry.files.length ? ' ' + (entry.files.length - back.length) + ' sudah ada lagi, tidak ditimpa.' : ''), 'ok');
      });
    }).catch(function (e) { E.setBusy(null); E.toast('Gagal mengembalikan: ' + e.message, 'error'); });
  }

  // ---- publish every draft of the bank in ONE commit, and take that back
  // The drafts are read from GitHub first: notes to check (periksa, catatan) are not in the index,
  // and a draft sent after the last build may not be there either.
  var TERBIT_KEY = 'bank-terbit';      // the last "publish all" sends: { t, files: [{ path, sha: draft, baru: published }] }
  var terbitMem = null;
  function terbitList() {
    if (!terbitMem) { try { terbitMem = JSON.parse(localStorage.getItem(TERBIT_KEY) || '[]'); } catch (e) { terbitMem = []; } }
    return terbitMem;
  }
  function saveTerbit(list) {
    terbitMem = list.slice(0, 3);
    try { localStorage.setItem(TERBIT_KEY, JSON.stringify(terbitMem)); } catch (e) { /* full: kept for this visit only */ }
  }
  function treeNow() {
    return E.Store.tree(SOAL).then(function (now) {
      if (!now) throw new Error('daftar berkas tidak bisa dibaca');
      FILES = now; filesAt = Date.now();
      return now;
    });
  }
  var BANYAK = 3000;   // more drafts than this in one send: advise to publish by paket
  function draftCount() { return (INDEX || []).filter(function (x) { return x.status !== 'terbit'; }).length; }
  function notesOf(m) {
    return (m.periksa || []).map(function (f) {
      var d = /^duplikat:(.+)$/.exec(f);
      return d ? 'Mungkin sama dengan soal ' + d[1] : Intake.FLAG_TEXT[f] || f;
    }).concat(m.catatan ? [String(m.catatan)] : []);
  }
  // every draft in the repository now (or only the given rows): { siap: [], catatan: [], gagal: [] } of { path, sha, text, d, label, notes }
  function readDrafts(only) {
    return treeNow().then(function (now) {
      var known = {};
      INDEX.forEach(function (x) { known[x.file] = x.status; });
      var paths = only ? only.map(function (x) { return x.file; }).filter(function (f) { return now[f]; })
        : Object.keys(now).filter(function (f) { return /\.tex$/.test(f) && known[f] !== 'terbit'; });
      return E.Store.readMany(paths).then(function (texts) {
        var out = { siap: [], catatan: [], gagal: [] }, fresh = [];
        paths.forEach(function (f) {
          var x = { path: f, sha: now[f], label: f };
          try {
            var d = x.d = BankLib.parseFile(texts[f]), m = d.meta;
            x.label = (m.sumber && m.sumber.label) || m.id;
            if (!known[f]) fresh.push({ d: d, file: f });
            if (m.status === 'terbit') { E.Bank.noteStatus(m.id, 'terbit'); return; }
            x.notes = notesOf(m);
            var pub = BankLib.parseFile(texts[f]);
            pub.meta.status = 'terbit'; delete pub.meta.periksa;
            var errs = BankLib.validate(pub, RULES.tax);
            if (errs.length) { x.notes = errs; out.gagal.push(x); return; }
            x.text = BankLib.serializeFile(pub);
            out[x.notes.length ? 'catatan' : 'siap'].push(x);
          } catch (e) { x.notes = [e.message]; out.gagal.push(x); }
        });
        E.Bank.addDrafts(fresh);
        return out;
      });
    });
  }
  // asks how many to publish; resolves to the chosen drafts, or null when closed
  function askPublish(r, only) {
    return new Promise(function (resolve) {
      function names(list) { return h('ul.terbit-daftar', null, list.map(function (x) { return h('li', null, h('strong', null, x.label), ': ' + x.notes.join('; ')); })); }
      var also = h('input', { type: 'checkbox' });
      var ok = h('button.btn', { type: 'button', onclick: function () { close(chosen()); } });
      function chosen() { return r.siap.concat(also.checked ? r.catatan : []); }
      function count() { var n = chosen().length; ok.disabled = !n; ok.textContent = 'Terbitkan ' + n + ' soal'; }
      also.addEventListener('change', count);
      var box = h('dialog.token-dialog.terbit-dialog', { 'aria-label': only ? 'Terbitkan soal pilihan' : 'Terbitkan semua draf' },
        h('h2', null, only ? 'Terbitkan soal pilihan' : 'Terbitkan semua draf'),
        h('p', null, h('strong', null, r.siap.length + ' draf'), ' tanpa catatan siap terbit.'),
        r.catatan.length ? h('div', null,
          h('label', null, also, ' Sertakan juga ' + r.catatan.length + ' draf yang masih punya catatan'),
          h('details', null, h('summary', null, 'Lihat catatannya'), names(r.catatan))) : null,
        r.gagal.length ? h('details', null, h('summary', null, r.gagal.length + ' draf tidak bisa terbit karena datanya belum lengkap'), names(r.gagal)) : null,
        !only && r.siap.length > BANYAK ? h('p', null, 'Ini sangat banyak untuk satu kali kirim, dan situs punya batas ukuran 1 GB. Lebih aman: centang paket yang diinginkan di tab Bank soal, lalu terbitkan yang dipilih.') : null,
        h('p.muted', null, 'Semua dikirim sekaligus. Bisa diurungkan di tab Bank soal.'),
        h('div.actions', null, ok, h('button.btn.btn-ghost', { type: 'button', onclick: function () { close(null); } }, 'Batal')));
      function close(v) { box.remove(); resolve(v); }
      box.addEventListener('cancel', function (e) { e.preventDefault(); close(null); });
      count();
      document.body.appendChild(box);
      if (box.showModal) box.showModal(); else box.setAttribute('open', '');
    });
  }
  // all drafts, or only the given rows of INDEX; resolves to true when something was published
  function publishDrafts(only) {
    E.setBusy(only ? 'Membaca ' + only.length + ' draf…' : 'Membaca semua draf…');
    return readDrafts(only).then(function (r) {
      E.setBusy(null);
      if (!r.siap.length && !r.catatan.length && !r.gagal.length) { E.toast(only ? 'Soal pilihan ini sudah terbit.' : 'Tidak ada draf: semua soal sudah terbit.'); return false; }
      return askPublish(r, only).then(function (list) {
        if (!list) return false;
        E.setBusy('Menerbitkan ' + list.length + ' soal…');
        return treeNow().then(function (now) {
          // changed or deleted while the question was open: leave that one alone
          var same = list.filter(function (x) { return now[x.path] === x.sha; });
          if (!same.length) throw new Error('semua draf ini baru saja berubah, coba lagi');
          return E.Store.commitFiles(same.map(function (x) { return { path: x.path, text: x.text }; }), 'Bank soal: terbitkan ' + same.length + ' soal').then(function () {
            same.forEach(function (x) { E.Bank.noteStatus(x.d.meta.id, 'terbit'); });
            var left = list.length - same.length;
            var done = same.length + ' soal terbit.' + (left ? ' ' + left + ' dilewati karena baru saja berubah.' : '') + ' Situs diperbarui dalam beberapa menit.';
            // the published versions, so that undoing never overwrites a later edit
            return treeNow().then(function (after) {
              saveTerbit([{ t: Date.now(), files: same.map(function (x) { return { path: x.path, sha: x.sha, baru: after[x.path] }; }) }].concat(terbitList()));
            }).catch(function () { done += ' Daftar untuk mengurungkan tidak bisa disimpan.'; }).then(function () {
              E.setBusy(null);
              E.toast(done, 'ok');
              return true;
            });
          });
        });
      });
    }).catch(function (e) { E.setBusy(null); E.toast('Gagal menerbitkan: ' + e.message, 'error'); return false; });
  }
  function undoPublish(entry) {
    E.setBusy('Mengembalikan ' + entry.files.length + ' soal menjadi draf…');
    return treeNow().then(function (now) {
      // edited or deleted since then: keep it as it is
      var back = entry.files.filter(function (f) { return f.baru && now[f.path] === f.baru; });
      return (back.length ? E.Store.commitFiles(back.map(function (f) { return { path: f.path, sha: f.sha }; }), 'Bank soal: kembalikan ' + back.length + ' soal menjadi draf') : Promise.resolve()).then(function () {
        E.setBusy(null);
        var gone = {};
        back.forEach(function (f) { gone[f.path] = 1; FILES[f.path] = f.sha; });
        INDEX.forEach(function (x) { if (gone[x.file]) x.status = 'tinjau'; });
        saveTerbit(terbitList().filter(function (x) { return x !== entry; }));
        var left = entry.files.length - back.length;
        E.toast(back.length + ' soal kembali menjadi draf.' + (left ? ' ' + left + ' sudah diubah atau dihapus sejak itu, tidak disentuh.' : ''), 'ok');
      });
    }).catch(function (e) { E.setBusy(null); E.toast('Gagal mengembalikan: ' + e.message, 'error'); });
  }
  // the one button, for this tab and for Masukan; done() runs after something was published
  function publishButton(done) {
    var b = h('button.btn.terbit-semua', { type: 'button', onclick: function () {
      b.disabled = true;
      publishDrafts().then(function (ok) { b.disabled = false; b.refresh(); if (ok) done(); });
    } });
    b.refresh = function () { var n = draftCount(); b.hidden = !n; b.textContent = 'Terbitkan semua draf (' + n + ')'; };
    b.refresh();
    return b;
  }
  var JENJANG = ['SD', 'SMP', 'SMA'];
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
        var fDua = h('select', { 'aria-label': 'Bahasa' }, h('option', { value: '' }, 'Semua bahasa'), h('option', { value: 'dua' }, 'Indonesia + Inggris'), h('option', { value: 'satu' }, 'Satu bahasa'));
        var listEl = h('ol.item-list');
        var formEl = h('div.item-form');
        var pubAll = publishButton(function () { if (paketFilter) openPaket(paketFilter); else { formEl.innerHTML = ''; draw(); } });
        el.appendChild(h('div.panel-head', null,
          h('h2', null, 'Bank soal'),
          h('div.actions', null, pubAll, h('button.btn', { onclick: function () { openForm(null); } }, '+ Soal baru'))));
        el.appendChild(h('p.muted', null, 'Daftar dari build situs terakhir (' + INDEX.length + ' soal). Klasifikasi abu-abu = otomatis; pilih nilai lain untuk menimpanya. Hanya soal berstatus Terbit yang tampil di situs.'));
        // two ways to look at the bank: grouped by paket (competition, year, round) with
        // actions for the whole paket, or one flat list of problems
        var fView = h('select', { 'aria-label': 'Tampilan' }, h('option', { value: 'paket' }, 'Per paket'), h('option', { value: 'list' }, 'Daftar soal'));
        var fKomp = h('select', { 'aria-label': 'Kompetisi' }, h('option', { value: '' }, 'Semua kompetisi'),
          uniq(INDEX.map(function (p) { return p.kompetisi || ''; })).filter(Boolean).sort().map(function (k) { return h('option', { value: k }, k); }));
        var paketFilter = null;   // the paket opened from the paket view
        var crumb = h('div.bank-crumb');
        // problems ticked for deletion; kept while filtering, so a selection can span pakets
        var picked = {}, lastPick = null;
        var selBar = h('div.bank-sel'), undoBar = h('div.bank-undo');
        el.appendChild(h('div.bank-tools', null, fView, q, fKomp, fStatus, fBidang, fDua));
        el.appendChild(undoBar);
        el.appendChild(selBar);
        el.appendChild(crumb);
        el.appendChild(h('div.split', null, listEl, formEl));
        formEl.appendChild(h('p.muted', null, 'Pilih paket atau soal di kiri, atau klik "+ Soal baru".'));

        function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
        // one paket = competition, year, round, individual/team and jenjang (omits its|2021|Final||SMP)
        function paketOf(p) { return [p.kompetisi || 'Tanpa kompetisi', p.tahun || '', p.babak || '', p.peserta || '', Intake.jenjangName({ kompetisi: p.kompetisi, jenjang: Intake.jenjangOf(p) })].join('|'); }
        function paketName(key) { var k = key.split('|'); return Intake.draftHead({ kompetisi: k[0], tahun: k[1], babak: k[2], peserta: k[3], jenjang: k[4] }); }

        // ---- selection
        function pickedRows() { return INDEX.filter(function (p) { return picked[p.id]; }); }
        function pickBox(list, label) {
          var n = list.filter(function (p) { return picked[p.id]; }).length;
          var c = h('input', { type: 'checkbox', checked: n && n === list.length, 'aria-label': 'Pilih ' + label });
          c.indeterminate = n > 0 && n < list.length;
          return c;
        }
        function setPicked(list, on) { list.forEach(function (p) { if (on) picked[p.id] = 1; else delete picked[p.id]; }); }
        function drawSel() {
          var sel = pickedRows(), shown = rows();
          selBar.innerHTML = '';
          if (!shown.length && !sel.length) return;
          var all = pickBox(shown, 'semua yang tampil');
          all.addEventListener('change', function () { setPicked(shown, all.checked); draw(); });
          E.append(selBar, h('label', null, all, ' Pilih semua yang tampil (' + shown.length + ')'));
          if (!sel.length) { selBar.classList.remove('on'); return; }
          selBar.classList.add('on');
          var drafts = sel.filter(function (p) { return p.status !== 'terbit'; }), pub = sel.filter(function (p) { return p.status === 'terbit'; });
          function redraw() { picked = {}; if (paketFilter) openPaket(paketFilter); else draw(); }
          E.append(selBar, h('strong', null, sel.length + ' soal dipilih'),
            drafts.length ? h('button.btn', { onclick: function () {
              publishDrafts(drafts).then(function (ok) { if (ok) redraw(); });
            } }, 'Terbitkan ' + drafts.length + ' soal') : null,
            pub.length ? h('button.btn.btn-ghost', { onclick: function () {
              if (!confirm('Tarik ' + pub.length + ' soal dari situs dan jadikan draf lagi?')) return;
              rewrite(pub, function (p) { p.meta.status = 'tinjau'; }, 'Bank soal: jadikan draf ' + pub.length + ' soal').then(function () {
                pub.forEach(function (x) { x.status = 'tinjau'; });
                E.toast(pub.length + ' soal menjadi draf. Situs diperbarui dalam beberapa menit.', 'ok');
                redraw();
              }, function () {});
            } }, 'Jadikan draf (' + pub.length + ')') : null,
            h('button.btn.btn-danger', { onclick: function () {
              removeProblems(sel).then(function (ok) { if (!ok) return; picked = {}; afterRemove(); });
            } }, 'Hapus ' + sel.length + ' soal'),
            h('button.btn.btn-ghost', { onclick: function () { picked = {}; draw(); } }, 'Batal pilih'));
        }
        function drawUndo() {
          undoBar.innerHTML = '';
          pubAll.refresh();
          terbitList().forEach(function (x) {
            undoBar.appendChild(h('div', null, x.files.length + ' soal diterbitkan sekaligus ' + new Date(x.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' ',
              h('button.btn.btn-ghost', { onclick: function () { undoPublish(x).then(function () { if (paketFilter) openPaket(paketFilter); else draw(); }); } }, 'Kembalikan jadi draf')));
          });
          var list = hapusList();
          if (!list.length) return;
          function line(x) {
            var d = new Date(x.t);
            return h('div', null, x.files.length + ' soal dihapus ' + d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' (' + x.rows.slice(0, 2).map(function (y) { return y.label || y.id; }).join(', ') + (x.rows.length > 2 ? ', …' : '') + ') ',
              h('button.btn.btn-ghost', { onclick: function () { undoRemove(x).then(function () { draw(); }); } }, 'Urungkan'));
          }
          // the deletion just made is in sight; older ones are folded
          var fresh = Date.now() - list[0].t < 30 * 60000;
          if (fresh) undoBar.appendChild(line(list[0]));
          var old = fresh ? list.slice(1) : list;
          if (old.length) undoBar.appendChild(h('details', null, h('summary', null, 'Penghapusan sebelumnya (' + old.length + ')'), old.map(line)));
        }
        // the open paket may be empty now, and the open form may show a deleted problem
        function afterRemove() {
          formEl.innerHTML = '';
          drawUndo();
          if (paketFilter && !INDEX.some(function (p) { return paketOf(p) === paketFilter; })) paketFilter = null;
          if (paketFilter) openPaket(paketFilter); else draw();
        }
        function nomorNum(p) { var m = /(\d+)/.exec(String(p.nomor || p.id.split('-').pop())); return m ? Number(m[1]) : 0; }
        function rows() {
          var s = q.value.trim().toLowerCase();
          return INDEX.filter(function (p) {
            return (!fStatus.value || p.status === fStatus.value) && (!fBidang.value || p.bidang === fBidang.value) &&
              (!fKomp.value || p.kompetisi === fKomp.value) && (!fDua.value || (fDua.value === 'dua') === !!p.dua) && (!paketFilter || paketOf(p) === paketFilter) &&
              (!s || (p.label + ' ' + p.id).toLowerCase().indexOf(s) >= 0);
          });
        }
        function draw(activeId) { drawUndo(); if (fView.value === 'paket' && !paketFilter) drawPakets(); else drawList(activeId); }

        function drawPakets() {
          listEl.innerHTML = '';
          crumb.innerHTML = '';
          drawSel();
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
              var box = pickBox(list, paketName(key));
              box.addEventListener('click', function (e) { e.stopPropagation(); });
              box.addEventListener('change', function () { setPicked(list, box.checked); drawSel(); });
              listEl.appendChild(h('li.bank-paket', { onclick: function () { openPaket(key); } }, box,
                h('span.tx', null, paketName(key)),
                h('span.st', null, list.length + ' soal' + (list.every(function (p) { return p.dua; }) ? ' · ID+EN' : '')),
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
              open.length ? h('button.btn', { onclick: function () { publishDrafts(open).then(function (ok) { if (ok) openPaket(paketFilter); }); } }, 'Terbitkan semua (' + open.length + ')') : null,
              h('button.btn.btn-ghost', { onclick: function () { editSource(key, list); } }, 'Ubah kompetisi / tahun / jenjang / babak / peserta'),
              open.length && open.length < list.length ? h('button.btn.btn-ghost', { onclick: function () { removeProblems(open).then(function (ok) { if (ok) afterRemove(); }); } }, 'Hapus ' + open.length + ' draf') : null,
              h('button.btn.btn-ghost', { onclick: function () { removeProblems(list).then(function (ok) { if (ok) afterRemove(); }); } }, 'Hapus paket (' + list.length + ' soal)')),
            h('p.muted', null, 'Klik soal di kiri untuk mengubahnya. Centang beberapa soal (Shift+klik untuk satu rentang) untuk menghapusnya sekaligus.')));
        }
        function backToPakets() { paketFilter = null; formEl.innerHTML = ''; draw(); }

        function rewrite(list, change, message) {
          E.setBusy('Menyimpan ' + list.length + ' soal…');
          return E.Store.readMany(list.map(function (x) { return x.file; })).then(function (texts) {
            var files = list.map(function (x) {
              var p = BankLib.parseFile(texts[x.file]);
              return change(p, x) === false ? null : { path: x.file, text: BankLib.serializeFile(p) };
            }).filter(Boolean);
            return E.Store.commitFiles(files, message);
          }).then(function () { E.setBusy(null); }, function (e) { E.setBusy(null); E.toast('Gagal: ' + e.message, 'error'); throw e; });
        }
        function editSource(key, list) {
          var parts = key.split('|');
          var k = prompt('Kompetisi untuk ' + list.length + ' soal ini:', parts[0]); if (k === null) return;
          var y = prompt('Tahun:', parts[1]); if (y === null) return;
          var b = prompt('Babak (kosongkan bila tidak ada):', parts[2]); if (b === null) return;
          var ps = prompt('Kontes individu atau beregu? Ketik "individu", "beregu", atau kosongkan:', parts[3] || ''); if (ps === null) return;
          var j0 = Intake.jenjangOf(list[0]);
          var j = prompt('Jenjang (SD, SMP, atau SMA; kosongkan bila tidak ada):', j0); if (j === null) return;
          j = j.trim().toUpperCase();
          if (j && JENJANG.indexOf(j) < 0) { E.toast('Jenjang harus SD, SMP, atau SMA.', 'error'); return; }
          k = k.trim(); y = y.trim(); b = b.trim();
          ps = /^b|team|tim/i.test(ps.trim()) ? 'beregu' : /^i/i.test(ps.trim()) ? 'individu' : '';
          rewrite(list, function (p) {
            var s = p.meta.sumber = p.meta.sumber || {};
            var oldHead = Intake.draftHead(s);
            // labels written before jenjang existed do not have it
            if (s.label && s.label.indexOf(oldHead) !== 0) oldHead = [s.kompetisi, s.tahun, s.babak, BankLib.PESERTA[s.peserta]].filter(Boolean).join(' ');
            s.jenjang = j || undefined;
            s.kompetisi = k || undefined; s.tahun = y ? Number(y) : undefined; s.babak = b || undefined; s.peserta = ps || undefined;
            var head = Intake.draftHead(s);
            if (s.label && oldHead && s.label.indexOf(oldHead) === 0) s.label = head + s.label.slice(oldHead.length);
            if (s.atribusi && parts[1] && y && s.atribusi.indexOf(parts[1]) >= 0) s.atribusi = s.atribusi.replace(parts[1], y);
          }, 'Bank soal: sumber ' + paketName(key) + ' → ' + [k, y, b, BankLib.PESERTA[ps]].filter(Boolean).join(' ')).then(function () {
            list.forEach(function (x) { x.kompetisi = k; x.tahun = y ? Number(y) : ''; x.babak = b; x.peserta = ps; x.jenjang = j; });
            E.toast('Sumber ' + list.length + ' soal diubah. Situs diperbarui dalam 1–2 menit.', 'ok');
            openPaket(paketOf(list[0]));
          });
        }
        function drawList(activeId) {
          listEl.innerHTML = '';
          crumb.innerHTML = '';
          drawSel();
          if (paketFilter) crumb.appendChild(h('span', null, h('button.btn.btn-ghost', { onclick: backToPakets }, '← Semua paket'), ' ', h('strong', null, paketName(paketFilter))));
          var list = rows();
          if (paketFilter) list.sort(function (a, b) { return nomorNum(a) - nomorNum(b); });
          var shown = list.slice(0, 300), boxes = [];
          lastPick = null;
          shown.forEach(function (p, k) {
            var box = pickBox([p], p.label || p.id);
            boxes.push(box);
            box.addEventListener('click', function (e) {
              e.stopPropagation();
              // Shift+click: the whole range since the last tick
              var from = e.shiftKey && lastPick !== null ? Math.min(lastPick, k) : k, to = e.shiftKey && lastPick !== null ? Math.max(lastPick, k) : k;
              for (var i = from; i <= to; i++) boxes[i].checked = box.checked;
              setPicked(shown.slice(from, to + 1), box.checked);
              lastPick = k;
              drawSel();
            });
            listEl.appendChild(h('li.bank-item' + (p.id === activeId ? '.active' : ''), { onclick: function () { openForm(p); } }, box,
              h('span.n', null, 'T' + p.tingkat),
              h('span.st', null, STATUS_NAMA[p.status] || p.status),
              h('span.tx', null, p.label + ' · ' + (p.topik || []).map(topicName).join(', ')),
              p.dua ? h('span.st', { title: 'Indonesia dan Inggris' }, 'ID+EN') : null,
              h('span.flags', null, p.edited && p.edited.length ? 'diubah editor: ' + p.edited.join(', ') : 'otomatis')));
          });
        }
        [q, fStatus, fBidang, fKomp, fDua].forEach(function (x) { x.addEventListener('input', function () { draw(); }); });
        fView.addEventListener('change', function () { paketFilter = null; draw(); });
        draw();

        function openForm(entry) {
          drawList(entry && entry.id);
          openBankForm(formEl, entry, function (row) { drawList(row.id); }, { removed: afterRemove });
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
          function jenjangField(obj) {
            var sel = h('select', null, h('option', { value: '' }, '–'), JENJANG.map(function (j) { return h('option', { value: j }, j); }));
            sel.value = obj.jenjang || '';
            sel.addEventListener('change', function () { obj.jenjang = sel.value || undefined; recalc(); });
            return h('label.field', null, h('span.field-label', null, 'Jenjang'), sel);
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
          // the same problem in English; readers switch between the two on the site
          var eng = E.Preview.field('Soal dalam bahasa Inggris (opsional; tampil sebagai pilihan ID / EN)', p.english || '', { rows: 6 });
          var pindah = h('button.btn.btn-ghost', { type: 'button', onclick: function () {
            eng.setValue(stmt.getValue()); stmt.setValue(''); k.bahasa = undefined; pindah.hidden = true; recalc();
          } }, 'Teks di atas berbahasa Inggris: pindahkan ke kolom Inggris');
          pindah.hidden = !!(p.english || '').trim() || !p.statement || BankLib.effective(p, RULES.tax, RULES.reg).bahasa !== 'en';
          var hintBox = h('div');
          var hintFields = [];
          function addHint(v) { var f = E.Preview.field('Petunjuk ' + (hintFields.length + 1), v || '', { rows: 2 }); hintFields.push(f); hintBox.appendChild(f); }
          (p.hints || []).forEach(addHint);
          var sol = E.Preview.field('Penyelesaian (hanya guru)', p.solution || '', { rows: 8 });
          var jawab = text(m, 'jawaban', 'Jawaban singkat (satu angka atau bentuk eksak; membuat jawaban bisa diperiksa)');
          stmt.addEventListener('input', E.debounce(recalc, 400));
          stmt.addEventListener('focusout', recalc);

          function current() {
            return { meta: m, statement: stmt.getValue(), english: eng.getValue(), hints: hintFields.map(function (f) { return f.getValue(); }), solution: sol.getValue() };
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
              var row = { id: m.id, file: path, status: m.status || 'draf', label: s.label, topik: eff.topik, bidang: eff.bidang, tingkat: eff.tingkat, kompetisi: eff.kompetisi, tahun: eff.tahun, negara: eff.negara, edited: eff.edited, babak: s.babak || '', peserta: s.peserta || '', nomor: s.nomor || '', jenjang: eff.jenjang || s.jenjang || '', dua: !!(cur.english || '').trim() };
              if (FILES) FILES[path] = res.sha;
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
                m.status !== 'terbit' ? h('button.btn.btn-ghost', { onclick: function () { publish(); }, title: 'Status jadi Terbit, catatan periksa dihapus, lalu simpan' }, 'Terbitkan') : null,
                entry ? h('button.btn.btn-ghost', { onclick: function () {
                  removeProblems([INDEX.filter(function (x) { return x.id === m.id; })[0] || { id: m.id, file: entry.file, label: s.label, status: m.status }]).then(function (ok) {
                    if (!ok) return;
                    if (rv && rv.next) rv.next(); else if (opts.removed) opts.removed(); else formEl.innerHTML = '';
                  });
                } }, 'Hapus') : null)),
            entry ? h('p.muted', null, entry.file) : null,
            flagBox,
            original,
            idInput,
            fold('Sumber: ' + (s.label || '–') + ' · ' + (s.atribusi || 'atribusi belum diisi'), h('fieldset.bank-fs', null, h('legend', null, 'Sumber (wajib: label, atribusi)'),
              text(s, 'label', 'Label yang tampil (misalnya IMO 2019/1, AIME 2020 I/7)', { req: true }),
              h('div.bank-row', null,
                text(s, 'kompetisi', 'Kompetisi'), text(s, 'tahun', 'Tahun', { type: 'number' }), jenjangField(s), text(s, 'babak', 'Babak'), pesertaField(s), text(s, 'nomor', 'Nomor')),
              text(s, 'url', 'Tautan ke sumber asli'),
              text(s, 'diskusi', 'Tautan diskusi (misalnya utas AoPS), tampil di bawah soal'),
              text(s, 'penulis', 'Penulis / pengusul soal'),
              text(s, 'atribusi', 'Atribusi (tampil di bawah soal)', { req: true }),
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
            pindah,
            (p.english || '').trim() || !rv ? eng : fold('Soal dalam bahasa Inggris (opsional)', eng),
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
        var row = { id: m.id, file: x.file, status: m.status || 'tinjau', label: s.label, topik: eff.topik, bidang: eff.bidang, tingkat: eff.tingkat, kompetisi: eff.kompetisi, tahun: eff.tahun, negara: eff.negara, edited: eff.edited, babak: s.babak || '', peserta: s.peserta || '', nomor: s.nomor || '', jenjang: eff.jenjang || s.jenjang || '', dua: !!(x.d.english || '').trim() };
        if (FILES) FILES[x.file] = 1;
        var at = INDEX.findIndex(function (r) { return r.id === m.id; });
        if (at >= 0) INDEX[at] = row; else INDEX.unshift(row);
      });
    },
    remove: removeProblems,
    publishButton: publishButton,
    // is this file in the repository? null = not known (the list could not be read)
    hasFile: function (file) { return FILES ? !!FILES[file] : null; },
    // read the list again, unless it is only seconds old
    refreshFiles: function () { return Date.now() - filesAt < 10000 ? Promise.resolve() : refreshFiles(); },
    noteStatus: function (id, status) { (INDEX || []).forEach(function (x) { if (x.id === id) x.status = status; }); },
  };
})();

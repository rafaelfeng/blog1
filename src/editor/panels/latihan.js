// Panel: Latihan Soal of one chapter. List, edit, add, delete and reorder items.
//
// The form is driven by FIELDS: to support a new per-problem field, add an entry
// here and the matching line in OSNParse.parseItem / serializeItem.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;

  var FIELDS = [
    { key: 'level', label: 'Tingkat', type: 'select', options: [[1, '★ Dasar (OSK)'], [2, '★★ Menengah (OSP)'], [3, '★★★ Lanjut (OSN)']] },
    { key: 'uraian', label: 'Soal uraian (jawaban harus dibuktikan)', type: 'check' },
    { key: 'source', label: 'Sumber, tanpa kurung (misalnya: OSP 2019)', type: 'text' },
    { key: 'label', label: 'Label untuk \\ref (opsional)', type: 'text' },
    { key: 'statement', label: 'Soal', type: 'tex', rows: 6 },
    { key: 'hints', label: 'Petunjuk', type: 'tex-list', addLabel: '+ Petunjuk', hint: 'Petunjuk pertama paling ringan; petunjuk berikutnya lebih kuat.' },
    { key: 'kunci', label: 'Jawaban (kunci)', type: 'tex-list', addLabel: '+ Jawaban', max: 1 },
    { key: 'sols', label: 'Penyelesaian', type: 'tex-list', addLabel: '+ Penyelesaian', rows: 8, max: 1 },
    { key: 'alts', label: 'Penyelesaian alternatif', type: 'tex-list', addLabel: '+ Penyelesaian alternatif', rows: 6 },
  ];

  function stars(l) { return '★★★'.slice(0, l) + '☆☆☆'.slice(0, 3 - l); }

  E.registerPanel({
    id: 'latihan', label: 'Latihan Soal', scope: 'chapter', order: 10,
    render: function (el, ctx) {
      return E.Book.chapter(ctx.slug).then(function (file) {
        var lat = OSNParse.parseLatihan(file.text);
        var num = chapterNumber(ctx.outline, ctx.slug);
        var title = (OSNParse.chapterTitle(file.text) || {}).title || ctx.slug;
        el.appendChild(h('div.panel-head', null,
          h('h2', null, 'Bab ' + num + ' · ' + title),
          h('div.actions', null,
            h('button.btn.btn-ghost', { onclick: function () { renameChapter(ctx.slug); } }, 'Ganti judul bab'),
            lat ? h('button.btn', { onclick: function () { openForm(blankItem(), -1); } }, '+ Soal baru') : null)));
        if (!lat) {
          el.appendChild(h('p.muted', null, 'Bab ini belum punya \\begin{latihan}. Tambahkan lewat tab "Sumber bab".'));
          return;
        }
        var listEl = h('ol.item-list');
        var formEl = h('div.item-form');
        el.appendChild(h('div.split', null, listEl, formEl));

        function drawList(active) {
          listEl.innerHTML = '';
          lat.items.forEach(function (it, k) {
            listEl.appendChild(h('li' + (k === active ? '.active' : ''), { onclick: function () { openForm(it, k); } },
              h('span.n', null, num + '.' + (k + 1)),
              h('span.st', null, stars(it.level) + (it.uraian ? ' ✒' : '')),
              h('span.tx', null, (it.source ? '(' + it.source + ') ' : '') + it.statement.replace(/\s+/g, ' ').slice(0, 90)),
              h('span.flags', null, (it.hints.length ? 'P' + it.hints.length : 'P0') + (it.sols.length ? ' · S' : ' · tanpa solusi')),
              h('span.drag', { 'data-drag': '', title: 'Seret untuk memindahkan' }, '⠿')));
          });
          // drag and drop: renumbers the problems
          E.sortable(listEl, 'li', function (from, to) {
            var items = lat.items.slice();
            var it = items.splice(from, 1)[0];
            items.splice(to, 0, it);
            persist(items, 'Editor: pindahkan soal ' + num + '.' + (from + 1) + ' ke ' + num + '.' + (to + 1), to);
          });
        }
        drawList(-1);
        formEl.appendChild(h('p.muted', null, 'Pilih soal di kiri untuk mengedit, atau klik "+ Soal baru".'));

        function persist(items, message, focus) {
          return E.Book.chapter(ctx.slug).then(function (f) {
            return E.Book.save('bab/' + ctx.slug + '.tex', OSNParse.writeLatihan(f.text, items), message);
          }).then(function (f) {
            lat = OSNParse.parseLatihan(f.text);
            drawList(focus);
            if (focus >= 0 && lat.items[focus]) openForm(lat.items[focus], focus);
            else { formEl.innerHTML = ''; formEl.appendChild(h('p.muted', null, 'Tersimpan.')); }
          });
        }

        function openForm(item, k) {
          drawList(k);
          formEl.innerHTML = '';
          var isNew = k < 0;
          var getters = {};
          var body = h('div');
          FIELDS.forEach(function (f) { body.appendChild(renderField(f, item[f.key], getters)); });
          var collect = function () {
            var out = {};
            FIELDS.forEach(function (f) { out[f.key] = getters[f.key](); });
            return out;
          };
          var n = isNew ? (lat.items.length + 1) : (k + 1);
          formEl.appendChild(h('div.form-head', null,
            h('h3', null, isNew ? 'Soal baru (' + num + '.' + n + ')' : 'Soal ' + num + '.' + n),
            h('div.actions', null,
              !isNew ? h('button.icon', { title: 'Pindah ke atas', disabled: k === 0, onclick: function () { move(k, -1); } }, '↑') : null,
              !isNew ? h('button.icon', { title: 'Pindah ke bawah', disabled: k === lat.items.length - 1, onclick: function () { move(k, 1); } }, '↓') : null,
              !isNew ? h('button.btn.btn-danger', { onclick: function () {
                if (!confirm('Hapus soal ' + num + '.' + n + '? Nomor soal sesudahnya ikut bergeser.')) return;
                var items = lat.items.slice(); items.splice(k, 1);
                persist(items, 'Editor: hapus soal ' + num + '.' + n, -1);
              } }, 'Hapus') : null,
              h('button.btn', { onclick: function () {
                var data = collect();
                if (!data.statement.trim()) { E.toast('Soal masih kosong.', 'error'); return; }
                if (!isNew && FIELDS.every(function (f) { return JSON.stringify(data[f.key]) === JSON.stringify(f.type === 'tex-list' ? (item[f.key] || []).filter(function (v) { return v.trim(); }) : f.type === 'text' ? (item[f.key] || '').trim() : item[f.key]); })) {
                  E.toast('Tidak ada perubahan.'); return;
                }
                if (!isNew) data.order = item.order;
                var items = lat.items.slice();
                if (isNew) items.push(data); else items[k] = data;
                persist(items, 'Editor: ' + (isNew ? 'tambah' : 'ubah') + ' soal ' + num + '.' + n, isNew ? items.length - 1 : k);
              } }, 'Simpan soal'))));
          formEl.appendChild(body);
          formEl.addEventListener('input', function () { formEl.classList.add('dirty'); }, { once: true });
        }

        function move(k, d) {
          var items = lat.items.slice();
          var t = items[k]; items[k] = items[k + d]; items[k + d] = t;
          persist(items, 'Editor: pindahkan soal ' + num + '.' + (k + 1) + ' ke ' + num + '.' + (k + 1 + d), k + d);
        }
      });
    },
  });

  function blankItem() { return { level: 1, uraian: false, source: '', label: '', statement: '', hints: [''], kunci: [''], sols: [''], alts: [] }; }

  function chapterNumber(outline, slug) {
    var n = 0, found = 0;
    outline.parts.forEach(function (p) { p.babs.forEach(function (b) { n++; if (b === slug) found = n; }); });
    return found || '?';
  }

  function renameChapter(slug) {
    E.Book.chapter(slug).then(function (f) {
      var cur = (OSNParse.chapterTitle(f.text) || {}).title || '';
      var t = prompt('Judul bab:', cur);
      if (!t || t === cur) return;
      return E.Book.save('bab/' + slug + '.tex', OSNParse.setChapterTitle(f.text, t), 'Editor: judul bab ' + slug).then(function () { E.refresh(); });
    });
  }

  // one form field; registers a getter in getters[f.key]
  function renderField(f, value, getters) {
    if (f.type === 'select') {
      var sel = h('select', null, f.options.map(function (o) { return h('option', { value: o[0], selected: Number(value) === o[0] }, o[1]); }));
      getters[f.key] = function () { return Number(sel.value); };
      return h('label.field.inline', null, h('span.field-label', null, f.label), sel);
    }
    if (f.type === 'check') {
      var cb = h('input', { type: 'checkbox', checked: !!value });
      getters[f.key] = function () { return cb.checked; };
      return h('label.field.inline', null, cb, h('span', null, f.label));
    }
    if (f.type === 'text') {
      var inp = h('input', { value: value || '' });
      getters[f.key] = function () { return inp.value.trim(); };
      return h('label.field', null, h('span.field-label', null, f.label), inp);
    }
    if (f.type === 'tex') {
      var fld = E.Preview.field(f.label, value, { rows: f.rows });
      getters[f.key] = fld.getValue;
      return fld;
    }
    if (f.type === 'tex-list') {
      var list = (value || []).slice();
      var box = h('div.field-list');
      var rows = [];
      var draw = function () {
        box.innerHTML = '';
        box.appendChild(h('div.field-list-head', null, h('span.field-label', null, f.label), f.hint ? h('span.muted', null, ' ' + f.hint) : null));
        rows = list.map(function (v, i) {
          var fld = E.Preview.field(f.label + (list.length > 1 ? ' ' + (i + 1) : ''), v, { rows: f.rows || 3 });
          var rm = h('button.icon.rm', { title: 'Hapus', onclick: function (e) { e.preventDefault(); list = rows.map(function (r) { return r.getValue(); }); list.splice(i, 1); draw(); } }, '✕');
          box.appendChild(h('div.list-row', null, fld, rm));
          return fld;
        });
        if (!f.max || list.length < f.max) {
          box.appendChild(h('button.btn.btn-ghost.small', { onclick: function (e) { e.preventDefault(); list = rows.map(function (r) { return r.getValue(); }); list.push(''); draw(); } }, f.addLabel));
        }
      };
      draw();
      getters[f.key] = function () { return rows.map(function (r) { return r.getValue(); }).filter(function (v) { return v.trim(); }); };
      return box;
    }
    throw new Error('Unknown field type ' + f.type);
  }

  // shared with other panels
  E.renderField = renderField;
  E.chapterNumber = chapterNumber;
})();

// Panel: Contoh (worked examples): \begin{soal}...\end{soal} \contohS{...}
// Edit, delete, or add a new example after an existing one.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;

  var FIELDS = [
    { key: 'note', label: 'Keterangan (opsional, misalnya: OSP 2018)', type: 'text' },
    { key: 'statement', label: 'Soal contoh', type: 'tex', rows: 5 },
    { key: 'penyelesaian', label: 'Penyelesaian', type: 'tex', rows: 8 },
  ];

  E.registerPanel({
    id: 'contoh', label: 'Contoh', scope: 'chapter', order: 20,
    render: function (el, ctx) {
      return E.Book.chapter(ctx.slug).then(function (file) {
        var num = E.chapterNumber(ctx.outline, ctx.slug);
        var list = OSNParse.parseContoh(file.text);
        el.appendChild(h('div.panel-head', null, h('h2', null, 'Contoh di Bab ' + num),
          h('span.muted', null, 'Contoh tampil di kedua edisi buku. Untuk menambah contoh di tempat lain, pakai tab "Sumber bab".')));
        var listEl = h('ol.item-list');
        var formEl = h('div.item-form', null, h('p.muted', null, 'Pilih contoh di kiri.'));
        el.appendChild(h('div.split', null, listEl, formEl));

        function draw(active) {
          listEl.innerHTML = '';
          if (!list.length) listEl.appendChild(h('li.muted', null, 'Belum ada contoh.'));
          list.forEach(function (c, k) {
            listEl.appendChild(h('li' + (k === active ? '.active' : ''), { onclick: function () { open(c, k, false); } },
              h('span.n', null, num + '.' + (k + 1)),
              h('span.tx', null, (c.note ? '(' + c.note + ') ' : '') + c.statement.replace(/\s+/g, ' ').slice(0, 90))));
          });
        }
        draw(-1);

        function save(transform, message) {
          return E.Book.chapter(ctx.slug).then(function (f) {
            return E.Book.save('bab/' + ctx.slug + '.tex', transform(f.text), message);
          }).then(function (f) { list = OSNParse.parseContoh(f.text); draw(-1); formEl.innerHTML = ''; formEl.appendChild(h('p.muted', null, 'Tersimpan.')); });
        }

        function open(c, k, isNew) {
          draw(k);
          formEl.innerHTML = '';
          var getters = {};
          var body = h('div');
          FIELDS.forEach(function (f) { body.appendChild(E.renderField(f, isNew ? '' : c[f.key], getters)); });
          var collect = function () { var o = {}; FIELDS.forEach(function (f) { o[f.key] = getters[f.key](); }); return o; };
          formEl.appendChild(h('div.form-head', null,
            h('h3', null, isNew ? 'Contoh baru sesudah Contoh ' + num + '.' + (k + 1) : 'Contoh ' + num + '.' + (k + 1)),
            h('div.actions', null,
              !isNew ? h('button.btn.btn-ghost', { onclick: function () { open(c, k, true); } }, '+ Contoh sesudah ini') : null,
              !isNew ? h('button.btn.btn-danger', { onclick: function () {
                if (!confirm('Hapus contoh ini?')) return;
                save(function (t) { var cur = OSNParse.parseContoh(t)[k]; return OSNParse.replaceRange(t, cur.start, cur.end, ''); }, 'Editor: hapus contoh ' + num + '.' + (k + 1));
              } }, 'Hapus') : null,
              h('button.btn', { onclick: function () {
                var data = collect();
                save(function (t) {
                  var cur = OSNParse.parseContoh(t)[k];
                  return isNew
                    ? OSNParse.replaceRange(t, cur.end, cur.end, '\n\n' + OSNParse.serializeContoh(data))
                    : OSNParse.replaceRange(t, cur.start, cur.end, OSNParse.serializeContoh(data));
                }, 'Editor: ' + (isNew ? 'tambah' : 'ubah') + ' contoh di bab ' + ctx.slug);
              } }, 'Simpan contoh'))));
          formEl.appendChild(body);
        }
      });
    },
  });
})();

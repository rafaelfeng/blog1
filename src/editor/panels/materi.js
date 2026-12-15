// Panel: chapter materials (everything before the Latihan section): subchapter
// headings, paragraphs, theorems and definitions, proofs, worked examples (contoh),
// figures. Click a block to edit it visually, drag ⠿ to reorder, "+" to add.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;

  var THM_NAMES = { theorem: 'Teorema', lemma: 'Lemma', definition: 'Definisi', sifat: 'Sifat', properti: 'Sifat', akibat: 'Akibat', catatan: 'Catatan', strategi: 'Strategi' };
  var NUMBERED = { theorem: 1, lemma: 1, definition: 1, sifat: 1, properti: 1, akibat: 1 };
  var NEW_BLOCKS = [
    ['text', 'Paragraf', function () { return { kind: 'text', body: '' }; }],
    ['subsection', 'Judul subbab', function () { return { kind: 'heading', level: 'subsection', title: '' }; }],
    ['section', 'Judul bagian besar', function () { return { kind: 'heading', level: 'section', title: '' }; }],
    ['theorem', 'Teorema / Definisi / Sifat', function () { return { kind: 'thm', env: 'theorem', note: '', body: '' }; }],
    ['proof', 'Bukti', function () { return { kind: 'proof', note: '', body: '' }; }],
    ['contoh', 'Contoh soal + penyelesaian', function () { return { kind: 'contoh', note: '', statement: '', sol: '', alts: [] }; }],
    ['strategi', 'Kotak strategi / catatan', function () { return { kind: 'thm', env: 'strategi', note: '', body: '' }; }],
    ['figure', 'Gambar', function () { return { kind: 'figure', body: '' }; }],
  ];

  E.registerPanel({
    id: 'materi', label: 'Materi', scope: 'chapter', order: 5,
    render: function (el, ctx) {
      var num = E.chapterNumber(ctx.outline, ctx.slug);
      var path = 'bab/' + ctx.slug + '.tex';
      var mat, title, openIdx = -1, newBlock = null;

      return E.Book.chapter(ctx.slug).then(function (file) {
        title = (OSNParse.chapterTitle(file.text) || {}).title || ctx.slug;
        mat = OSNParse.parseMateri(file.text);
        E.append(el,
          h('div.panel-head', null, h('h2', null, 'Materi Bab ' + num + ' · ' + title)),
          h('p.muted', null, 'Klik sebuah bagian untuk mengubahnya. Seret ⠿ untuk memindahkan. Tombol + menambah bagian baru di bawahnya. Setiap simpan menjadi satu commit di GitHub.'));
        var list = h('div.mat-list');
        el.appendChild(list);

        function labels() {
          var sec = 0, sub = 0, thm = 0, con = 0;
          return mat.blocks.map(function (b) {
            if (b.kind === 'heading') {
              if (b.star) return b.level === 'section' ? 'Bagian' : 'Subbab';
              if (b.level === 'section') { sec++; sub = 0; return 'Bagian ' + num + '.' + sec; }
              if (b.level === 'subsection') { sub++; return 'Subbab ' + num + '.' + sec + '.' + sub; }
              return 'Judul kecil';
            }
            if (b.kind === 'thm') return (THM_NAMES[b.env] || b.env) + (NUMBERED[b.env] ? ' ' + num + '.' + (++thm) : '');
            if (b.kind === 'contoh') return 'Contoh ' + num + '.' + (++con);
            return { proof: 'Bukti', text: 'Paragraf', figure: 'Gambar', raw: 'LaTeX' }[b.kind] || b.kind;
          });
        }

        function draw() {
          list.innerHTML = '';
          var labs = labels();
          list.appendChild(addButton(-1, 'Tambah di awal'));
          if (newBlock && newBlock.after === -1) list.appendChild(form(newBlock.block, -1, 'Bagian baru'));
          if (!mat.blocks.length && !newBlock) list.appendChild(h('p.muted', null, 'Bab ini belum punya materi.'));
          mat.blocks.forEach(function (b, k) {
            list.appendChild(k === openIdx ? form(b, k, labs[k]) : card(b, k, labs[k]));
            if (newBlock && newBlock.after === k) list.appendChild(form(newBlock.block, -1, 'Bagian baru'));
          });
          if (openIdx < 0 && !newBlock) {
            E.sortable(list, '.mat-block', function (from, to) {
              var blocks = mat.blocks.slice();
              var b = blocks.splice(from, 1)[0];
              blocks.splice(to, 0, b);
              save(blocks, 'Editor: pindahkan ' + labs[from].toLowerCase() + ' di bab ' + ctx.slug);
            });
          }
        }

        function card(b, k, label) {
          var pv = h('div.mat-preview');
          if (b.kind === 'figure') {
            pv.innerHTML = '<div class="tikz-ph">Gambar</div>';
            E.Figures.preview(b.body).then(function (svg) { if (svg) pv.innerHTML = svg; });
          } else if (b.kind === 'heading') {
            pv.innerHTML = '<div class="mat-h mat-h-' + b.level + '">' + E.Preview.html(b.title).replace(/^<p>|<\/p>$/g, '') + '</div>';
          } else {
            pv.innerHTML = E.Preview.html(b.kind === 'text' || b.kind === 'raw' ? b.body : OSNParse.serializeBlock(b));
            if (!pv.textContent.trim()) pv.innerHTML = '<code>' + OSNTex.escapeHtml(b.body.trim().slice(0, 120)) + '</code>';
          }
          var c = h('div.mat-block.mat-' + b.kind + (b.kind === 'thm' ? '.mat-env-' + b.env : ''), null,
            h('div.mat-block-head', null,
              h('span.drag', { 'data-drag': '', title: 'Seret untuk memindahkan' }, '⠿'),
              h('span.mat-badge', null, label),
              b.note ? h('span.mat-note', null, '(' + b.note + ')') : null,
              h('span.grow'),
              h('button.icon', { title: 'Tambah bagian di bawah ini', onclick: function (e) { e.stopPropagation(); menu(k, e.currentTarget); } }, '+')),
            pv);
          c.addEventListener('click', function () { if (openIdx >= 0 || newBlock) return; openIdx = k; draw(); });
          return c;
        }

        function addButton(after, text) {
          return h('button.btn.btn-ghost.small.mat-add', { onclick: function (e) { menu(after, e.currentTarget); } }, '+ ' + text);
        }

        function menu(after, anchor) {
          if (openIdx >= 0 || newBlock) { E.toast('Selesaikan dulu bagian yang sedang diubah.'); return; }
          var m = h('div.mat-menu', null, NEW_BLOCKS.map(function (nb) {
            return h('button.vm-tb', { onclick: function (e) {
              e.stopPropagation(); m.remove();
              var block = nb[2]();
              if (block.kind === 'figure') {
                E.Figures.edit(null).then(function (res) {
                  if (!res || !res.tex) return;
                  block.body = res.tex;
                  var blocks = mat.blocks.slice(); blocks.splice(after + 1, 0, block);
                  save(blocks, 'Editor: tambah gambar di materi bab ' + ctx.slug);
                });
                return;
              }
              newBlock = { after: after, block: block }; draw();
            } }, nb[1]);
          }));
          anchor.parentNode.insertBefore(m, anchor.nextSibling);
          setTimeout(function () { document.addEventListener('click', function off() { m.remove(); document.removeEventListener('click', off); }); }, 0);
        }

        function form(b, k, label) {
          var isNew = k < 0;
          var g = {};
          var body = h('div.mat-form-body');
          var tf = function (key, lab, val) {
            var inp = h('input', { value: val || '' });
            g[key] = function () { return inp.value.trim(); };
            return h('label.field', null, h('span.field-label', null, lab), inp);
          };
          var vf = function (key, lab, val, rows) {
            var f = E.Preview.field(lab, val || '', { rows: rows || 4 });
            g[key] = f.getValue;
            return f;
          };
          if (b.kind === 'heading') {
            var lv = h('select', null, [['section', 'Bagian besar (\\section)'], ['subsection', 'Subbab (\\subsection)'], ['subsubsection', 'Judul kecil (\\subsubsection)']].map(function (o) { return h('option', { value: o[0], selected: b.level === o[0] }, o[1]); }));
            g.level = function () { return lv.value; };
            E.append(body, h('label.field.inline', null, h('span.field-label', null, 'Jenis'), lv), tf('title', 'Judul', b.title));
          } else if (b.kind === 'thm') {
            var env = h('select', null, Object.keys(THM_NAMES).filter(function (k2) { return k2 !== 'properti'; }).map(function (k2) { return h('option', { value: k2, selected: b.env === k2 }, THM_NAMES[k2]); }));
            g.env = function () { return env.value; };
            E.append(body, h('label.field.inline', null, h('span.field-label', null, 'Jenis'), env), tf('note', 'Nama (opsional, misalnya: Rumus ABC)', b.note), vf('body', 'Isi', b.body, 5));
          } else if (b.kind === 'proof') {
            E.append(body, tf('note', 'Judul (opsional, bawaan: Bukti)', b.note), vf('body', 'Isi bukti', b.body, 6));
          } else if (b.kind === 'contoh') {
            E.append(body, tf('note', 'Sumber / keterangan (opsional)', b.note), vf('statement', 'Soal contoh', b.statement, 4), vf('sol', 'Penyelesaian', b.sol, 6));
            (b.alts || []).forEach(function (a, i) { body.appendChild(vf('alt' + i, 'Penyelesaian alternatif ' + (i + 1), a, 4)); });
            g.alts = function () { return (b.alts || []).map(function (a, i) { return g['alt' + i](); }).filter(function (x) { return x.trim(); }); };
          } else if (b.kind === 'figure') {
            var pv = h('div.fig-preview');
            var cur = b.body;
            var drawPv = function () { pv.innerHTML = '<p class="muted">Memuat…</p>'; E.Figures.preview(cur).then(function (svg) { pv.innerHTML = svg || '<p class="muted">Pratinjau tampil setelah situs dibangun ulang.</p>'; }); };
            drawPv();
            g.body = function () { return cur; };
            E.append(body, pv, h('button.btn.btn-ghost', { onclick: function (e) {
              e.preventDefault();
              E.Figures.edit(cur).then(function (res) { if (!res) return; if (res.remove) { cur = ''; pv.innerHTML = '<p class="muted">Gambar akan dihapus saat disimpan.</p>'; } else { cur = res.tex; drawPv(); } });
            } }, 'Ubah gambar'));
          } else {
            body.appendChild(vf('body', b.kind === 'text' ? 'Paragraf' : 'Isi', b.body, b.kind === 'text' ? 5 : 6));
          }

          function collect() {
            var out = {};
            for (var key in b) if (key !== 'raw') out[key] = b[key];
            for (var k2 in g) if (!/^alt\d+$/.test(k2)) out[k2] = g[k2]();
            return out;
          }
          var changedFrom = function (o) {
            return Object.keys(g).some(function (k2) { return !/^alt\d+$/.test(k2) && JSON.stringify(o[k2]) !== JSON.stringify(k2 === 'alts' ? (b.alts || []) : (typeof b[k2] === 'string' ? (k2 === 'title' || k2 === 'note' ? b[k2].trim() : b[k2]) : b[k2])); });
          };
          var f = h('div.mat-block.mat-editing', null,
            h('div.mat-block-head', null, h('span.mat-badge', null, label), h('span.grow'),
              !isNew ? h('button.btn.btn-danger.small', { onclick: function () {
                if (!confirm('Hapus bagian ini dari materi?')) return;
                var blocks = mat.blocks.slice(); blocks.splice(k, 1);
                save(blocks, 'Editor: hapus ' + label.toLowerCase() + ' di bab ' + ctx.slug);
              } }, 'Hapus') : null,
              h('button.btn.btn-ghost.small', { onclick: function () { openIdx = -1; newBlock = null; draw(); } }, 'Batal'),
              h('button.btn.small', { onclick: function () {
                var o = collect();
                if (!isNew && !changedFrom(o)) { openIdx = -1; draw(); E.toast('Tidak ada perubahan.'); return; }
                if (b.kind === 'figure' && !o.body) { var bl = mat.blocks.slice(); bl.splice(k, 1); save(bl, 'Editor: hapus gambar di bab ' + ctx.slug); return; }
                var blocks = mat.blocks.slice();
                if (isNew) blocks.splice(newBlock.after + 1, 0, o); else blocks[k] = o;
                save(blocks, 'Editor: ' + (isNew ? 'tambah ' : 'ubah ') + label.toLowerCase() + ' di bab ' + ctx.slug);
              } }, 'Simpan')),
            body);
          f.classList.add('dirty-watch');
          f.addEventListener('input', function () { f.classList.add('dirty'); }, { once: true });
          return f;
        }

        function save(blocks, message) {
          return E.Book.chapter(ctx.slug).then(function (f) {
            return E.Book.save(path, OSNParse.writeMateri(f.text, blocks), message);
          }).then(function (f) {
            mat = OSNParse.parseMateri(f.text);
            openIdx = -1; newBlock = null;
            draw();
          });
        }

        draw();
      });
    },
  });
})();

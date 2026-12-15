// Panel: book structure (inti.tex). Reorder chapters, move them between parts,
// rename parts, add parts and chapters, take a chapter out of the book.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;

  E.registerPanel({
    id: 'struktur', label: 'Struktur buku', scope: 'book', order: 10,
    render: function (el, ctx) {
      // work on a copy; nothing is written until "Simpan struktur"
      var parts = JSON.parse(JSON.stringify(ctx.outline.parts));
      var dirty = false;
      var titles = {};

      function mark() { dirty = true; saveBtn.disabled = false; el.classList.add('dirty'); draw(); }

      var saveBtn = h('button.btn', { disabled: true, onclick: function () {
        E.Book.file('inti.tex').then(function (f) {
          return E.Book.save('inti.tex', OSNParse.serializeOutline(f.text, parts), 'Editor: ubah struktur buku');
        }).then(function () { el.classList.remove('dirty'); E.refresh(); });
      } }, 'Simpan struktur');

      var list = h('div.outline');
      E.append(el, h('div.panel-head', null,
        h('h2', null, 'Struktur buku'),
        h('div.actions', null,
          h('button.btn.btn-ghost', { onclick: function () {
            var t = prompt('Nama bagian baru (misalnya: Geometri Lanjut):');
            if (t) { parts.push({ title: t.trim(), babs: [] }); mark(); }
          } }, '+ Bagian'),
          h('button.btn.btn-ghost', { onclick: function () { addChapter(parts, mark); } }, '+ Bab baru'),
          saveBtn)),
        h('p.muted', null, 'Urutan di sini adalah urutan di buku dan di situs. Nomor bab dan nomor soal ikut berubah. Bab yang dikeluarkan tidak dihapus: berkasnya tetap ada di folder bab/.'),
        list);

      function draw() {
        list.innerHTML = '';
        var n = 0;
        parts.forEach(function (p, pi) {
          var box = h('section.outline-part', null,
            h('div.outline-part-head', null,
              h('span.part-tag', null, 'Bagian ' + (pi + 1)),
              h('input.part-title', { value: p.title, oninput: function (e) { p.title = e.target.value; dirty = true; saveBtn.disabled = false; el.classList.add('dirty'); } }),
              h('button.icon', { title: 'Naikkan bagian', disabled: pi === 0, onclick: function () { swap(parts, pi, pi - 1); mark(); } }, '↑'),
              h('button.icon', { title: 'Turunkan bagian', disabled: pi === parts.length - 1, onclick: function () { swap(parts, pi, pi + 1); mark(); } }, '↓'),
              h('button.icon', { title: 'Hapus bagian (hanya jika kosong)', disabled: p.babs.length > 0, onclick: function () { parts.splice(pi, 1); mark(); } }, '✕')));
          p.babs.forEach(function (slug, bi) {
            n++;
            var move = h('select', { title: 'Pindahkan ke bagian', onchange: function (e) {
              var to = Number(e.target.value);
              if (to === pi) return;
              p.babs.splice(bi, 1); parts[to].babs.push(slug); mark();
            } }, parts.map(function (q, qi) { return h('option', { value: qi, selected: qi === pi }, 'Bagian ' + (qi + 1)); }));
            box.appendChild(h('div.outline-bab', null,
              h('span.bab-n', null, String(n)),
              h('a', { href: '#/bab/' + slug }, titles[slug] || slug),
              h('span.slug', null, 'bab/' + slug + '.tex'),
              h('span.grow'),
              h('button.icon', { title: 'Naikkan', disabled: bi === 0, onclick: function () { swap(p.babs, bi, bi - 1); mark(); } }, '↑'),
              h('button.icon', { title: 'Turunkan', disabled: bi === p.babs.length - 1, onclick: function () { swap(p.babs, bi, bi + 1); mark(); } }, '↓'),
              move,
              h('button.icon', { title: 'Keluarkan dari buku (berkas tetap ada)', onclick: function () {
                if (confirm('Keluarkan bab ' + slug + ' dari buku? Berkasnya tidak dihapus.')) { p.babs.splice(bi, 1); mark(); }
              } }, '✕')));
          });
          list.appendChild(box);
        });
      }
      draw();

      // fill in chapter titles in the background
      parts.forEach(function (p) {
        p.babs.forEach(function (slug) {
          E.Book.chapter(slug).then(function (f) {
            var t = OSNParse.chapterTitle(f.text);
            if (t) { titles[slug] = t.title; draw(); }
          }, function () {});
        });
      });
    },
  });

  function swap(a, i, j) { var t = a[i]; a[i] = a[j]; a[j] = t; }

  function addChapter(parts, mark) {
    var title = prompt('Judul bab baru:');
    if (!title) return;
    var slug = prompt('Nama berkas (huruf kecil dan tanda -, misalnya ge-transformasi):',
      title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) { E.toast('Nama berkas hanya boleh huruf kecil, angka, dan tanda -.', 'error'); return; }
    var pi = parts.length > 1 ? Number(prompt('Masuk ke bagian nomor berapa? (1-' + parts.length + ')', String(parts.length))) - 1 : 0;
    if (!(pi >= 0 && pi < parts.length)) pi = parts.length - 1;
    var path = E.Book.path('bab/' + slug + '.tex');
    E.setBusy('Membuat bab/' + slug + '.tex…');
    E.Store.write(path, OSNParse.newChapter(title, 'bab' + slug.replace(/-/g, '')), null, 'Editor: bab baru ' + slug).then(function () {
      E.setBusy(null);
      parts[pi].babs.push(slug);
      mark();
      E.toast('Berkas bab dibuat. Klik "Simpan struktur" untuk memasukkannya ke buku.', 'ok');
    }, function (e) {
      E.setBusy(null);
      E.toast(e.status === 422 ? 'Berkas bab/' + slug + '.tex sudah ada.' : 'Gagal: ' + e.message, 'error');
    });
  }
})();

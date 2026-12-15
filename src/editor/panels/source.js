// Panels for raw LaTeX: the whole chapter file ("Sumber bab"), and any other
// file of the book such as gaya.tex, depan.tex or cara-pakai.tex ("Berkas lain").
// These cover everything the structured panels do not (theory, theorems, figures).
(function () {
  'use strict';
  var E = window.Editor, h = E.h;

  function rawEditor(el, rel, title, note) {
    return E.Book.file(rel, true).then(function (f) {
      var ta = h('textarea.tex.raw', { spellcheck: 'false' });
      ta.value = f.text;
      var pv = h('div.preview.raw-preview');
      var showPv = h('input', { type: 'checkbox' });
      var upd = E.debounce(function () { if (showPv.checked) pv.innerHTML = E.Preview.html(ta.value.replace(/^[\s\S]*?\\begin\{document\}|\\end\{document\}[\s\S]*$/g, '')); }, 400);
      ta.addEventListener('input', function () { el.classList.add('dirty'); upd(); });
      showPv.addEventListener('change', function () { pv.hidden = !showPv.checked; upd(); });
      pv.hidden = true;
      el.appendChild(h('div.panel-head', null, h('h2', null, title),
        h('div.actions', null,
          h('label.inline', null, showPv, ' Pratinjau'),
          h('button.btn', { onclick: function () {
            E.Book.save(rel, ta.value, 'Editor: ubah ' + rel).then(function () { el.classList.remove('dirty'); });
          } }, 'Simpan'))));
      if (note) el.appendChild(h('p.muted', null, note));
      el.appendChild(h('div.raw-wrap', null, ta, pv));
    });
  }

  E.registerPanel({
    id: 'sumber', label: 'Sumber bab', scope: 'chapter', order: 90,
    render: function (el, ctx) {
      return rawEditor(el, 'bab/' + ctx.slug + '.tex', 'bab/' + ctx.slug + '.tex',
        'Seluruh isi bab dalam LaTeX: materi, teorema, gambar TikZ, contoh, dan latihan. Pratinjau menggambar sketsa TikZ langsung; gambar akhirnya dibuat LaTeX saat situs dibangun ulang.');
    },
  });

  E.registerPanel({
    id: 'berkas', label: 'Berkas lain', scope: 'book', order: 50,
    render: function (el, ctx) {
      var pick = ctx.route && location.hash.split('?f=')[1];
      if (pick) return rawEditor(el, decodeURIComponent(pick), decodeURIComponent(pick), 'Hati-hati mengubah gaya.tex dan osn-soal.lua: keduanya dipakai untuk mencetak seluruh buku.');
      return E.Store.list(E.Book.root().replace(/\/$/, '')).then(function (files) {
        el.appendChild(h('div.panel-head', null, h('h2', null, 'Berkas lain di buku')));
        el.appendChild(h('ul.file-list', null, files.filter(function (f) { return f.type === 'file' && /\.(tex|lua|md|sty|ist|sh)$|latexmkrc$/.test(f.name); }).map(function (f) {
          return h('li', null, h('a', { href: '#/book/berkas?f=' + encodeURIComponent(f.name) }, f.name));
        })));
      });
    },
  });

  E.registerPanel({
    id: 'terbit', label: 'Situs & PDF', scope: 'book', order: 60,
    render: function (el) {
      var c = E.config();
      el.appendChild(h('div.panel-head', null, h('h2', null, 'Situs & PDF')));
      el.appendChild(h('p', null, 'Setiap kali Anda menyimpan, GitHub Actions membangun ulang situs dan kedua edisi PDF (sekitar 5 sampai 10 menit).'));
      el.appendChild(h('ul', null,
        h('li', null, h('a', { href: 'https://github.com/' + c.repo + '/actions', target: '_blank', rel: 'noopener' }, 'Status pembangunan di GitHub Actions ›')),
        h('li', null, h('a', { href: '../' + E.config().book + '/pdf/buku-siswa.pdf', target: '_blank' }, 'PDF Edisi Siswa terbaru ›')),
        h('li', null, 'PDF Edisi Guru: unduh dari halaman situs setelah masuk sebagai guru.'),
        h('li', null, h('a', { href: 'https://github.com/' + c.repo + '/commits/' + c.branch, target: '_blank', rel: 'noopener' }, 'Riwayat perubahan (setiap simpan = satu commit) ›'))));
      return E.Store.api('/actions/runs?per_page=5&branch=' + encodeURIComponent(c.branch)).then(function (j) {
        el.appendChild(h('h3', null, 'Pembangunan terakhir'));
        el.appendChild(h('ul', null, (j.workflow_runs || []).map(function (r) {
          return h('li', null, h('a', { href: r.html_url, target: '_blank', rel: 'noopener' }, r.name + ': ' + (r.conclusion || r.status)), ' · ' + new Date(r.created_at).toLocaleString('id-ID'));
        })));
      }, function () {});
    },
  });
})();

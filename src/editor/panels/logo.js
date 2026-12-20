// Panel: Logo kompetisi. Upload a logo for each competition of kompetisi.yml; it is
// committed to content/bank/logo/<kode>.<ext> and shown on the paket pages, problem
// pages and printed PDFs (scripts/lib/logos.js). Without a logo the site shows a badge.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;
  var DIR = 'content/bank/logo/';
  var TYPES = { 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
  var MAX = 400 * 1024;

  function slug(x) { return String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function readB64(file) {
    return new Promise(function (ok, bad) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1]); };
      r.onerror = function () { bad(r.error); };
      r.readAsDataURL(file);
    });
  }
  function badge(kode) { return h('span.logo-mono', null, String(kode).split(/[\s\-_/]+/)[0].slice(0, 6)); }

  E.registerPanel({
    id: 'logo', label: 'Logo kompetisi', scope: 'book', order: 46,
    render: function (el) {
      return fetch('bank/aturan.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (rules) {
        var logos = rules.logo || {};
        el.appendChild(h('div.panel-head', null, h('h2', null, 'Logo kompetisi')));
        el.appendChild(h('p.muted', null, 'Logo tampil di halaman paket soal, halaman soal, dan PDF cetak (sampul dan kepala halaman). SVG, PNG, JPG, atau WebP, paling besar 400 KB. Pastikan Anda boleh memakai logo itu. Tanpa logo, situs menampilkan lencana nama kompetisi.'));
        var list = h('ul.logo-list');
        (rules.reg || []).forEach(function (c) {
          var cur = logos[c.kode] || null;
          var pic = h('span.logo-pic', null, cur ? h('img', { src: '../assets/logo/' + cur, alt: 'Logo ' + c.kode }) : badge(c.kode));
          var input = h('input', { type: 'file', accept: Object.keys(TYPES).join(','), hidden: true });
          var status = h('span.muted.logo-status', null, cur ? cur : 'belum ada logo');
          var del = h('button.btn.btn-ghost', { type: 'button', hidden: !cur, onclick: function () {
            if (!cur) return;
            E.Store.commitFiles([{ path: DIR + cur, delete: true }], 'Logo kompetisi: hapus ' + c.kode).then(function () {
              cur = null; pic.innerHTML = ''; pic.appendChild(badge(c.kode)); status.textContent = 'dihapus; situs diperbarui dalam sekitar satu menit'; del.hidden = true;
              E.toast('Logo ' + c.kode + ' dihapus.', 'ok');
            }, function (e) { E.toast('Gagal menghapus: ' + e.message, 'error'); });
          } }, 'Hapus');
          input.addEventListener('change', function () {
            var f = input.files[0]; input.value = '';
            if (!f) return;
            var ext = TYPES[f.type];
            if (!ext) { E.toast('Pakai SVG, PNG, JPG, atau WebP.', 'error'); return; }
            if (f.size > MAX) { E.toast('Berkas terlalu besar (' + Math.round(f.size / 1024) + ' KB). Paling besar 400 KB.', 'error'); return; }
            var name = slug(c.kode) + '.' + ext;
            status.textContent = 'Mengunggah…';
            readB64(f).then(function (b64) {
              var files = [{ path: DIR + name, base64: b64 }];
              if (cur && cur !== name) files.push({ path: DIR + cur, delete: true });
              return E.Store.commitFiles(files, 'Logo kompetisi: ' + c.kode).then(function () {
                cur = name;
                pic.innerHTML = ''; pic.appendChild(h('img', { src: URL.createObjectURL(f), alt: 'Logo ' + c.kode }));
                status.textContent = name + ' · situs diperbarui dalam sekitar satu menit'; del.hidden = false;
                E.toast('Logo ' + c.kode + ' tersimpan.', 'ok');
              });
            }).catch(function (e) { status.textContent = cur || 'belum ada logo'; E.toast('Gagal mengunggah: ' + e.message, 'error'); });
          });
          list.appendChild(h('li.logo-row', null, pic,
            h('div.logo-name', null, h('strong', null, c.kode), h('span.muted', null, c.nama || ''), status),
            h('div.logo-actions', null, h('button.btn', { type: 'button', onclick: function () { input.click(); } }, cur ? 'Ganti logo' : 'Unggah logo'), del, input)));
        });
        el.appendChild(list);
      });
    },
  });
})();

// The list of all published problems, small enough for a phone on a slow connection.
//   bank/daftar.json  every problem without its text: columns, repeated values written once
//   bank/teks.json    the plain text of the problems in the same order, only needed to search
// The build packs them (kemas), the browser unpacks them (buka). baris() is one row of the
// list; the build draws the first rows with it, bank-list.js the others.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PBDaftar = factory();
})(this, function () {
  'use strict';
  // few different values: written once, then by number
  var KAMUS = ['b', 't', 'n', 'k', 'y', 'j', 'bh', 'r', 'jj', 'p', 'at', 'li', 'u', 'l1'];
  var ANGKA = ['g', 's', 'o', 'en', 'a', 'h'];

  function kemas(items) {
    var out = { kamus: {}, kolom: {}, id: [], l: [], ah: {} };
    var tulis = function (key, nilai) {
      var isi = [], no = new Map();
      out.kolom[key] = nilai.map(function (v) {
        var s = JSON.stringify(v === undefined ? null : v);
        if (!no.has(s)) { no.set(s, isi.length); isi.push(v === undefined ? null : v); }
        return no.get(s);
      });
      out.kamus[key] = isi;
    };
    KAMUS.forEach(function (key) {
      tulis(key, items.map(function (d) { return key === 'l1' ? d.l.slice(0, d.l.lastIndexOf('/') + 1) : d[key]; }));
    });
    ANGKA.forEach(function (key) { out.kolom[key] = items.map(function (d) { return d[key]; }); });
    items.forEach(function (d, i) {
      out.id.push(d.id.indexOf(d.p + '-') === 0 ? d.id.slice(d.p.length) : d.id);
      out.l.push(d.l.slice(d.l.lastIndexOf('/') + 1));
      if (d.ah) out.ah[i] = d.ah;
    });
    return out;
  }
  function buka(f) {
    return f.id.map(function (id, i) {
      var d = {};
      KAMUS.forEach(function (key) { var v = f.kamus[key][f.kolom[key][i]]; if (v !== null) d[key] = v; });
      ANGKA.forEach(function (key) { d[key] = f.kolom[key][i]; });
      d.id = id.charAt(0) === '-' ? d.p + id : id;
      d.l = d.l1 + f.l[i];
      delete d.l1;
      if (f.ah[i]) d.ah = f.ah[i];
      return d;
    });
  }
  // the order of the list when nothing else is chosen: newest first, then by paper
  function urut(items) {
    var cmp = new Intl.Collator('id').compare;
    return items.slice().sort(function (a, b) { return (b.y || 0) - (a.y || 0) || cmp(String(a.k), String(b.k)) || cmp(String(a.r), String(b.r)) || a.o - b.o; });
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stars(n, nama) { return '<span class="stars" aria-label="' + esc(nama || '') + '">' + '★★★'.slice(0, n) + '<span class="off">' + '☆☆☆'.slice(0, 3 - n) + '</span></span>'; }
  // names = { t: topic names, s: level names }; isi = the statement, or nothing while it loads
  function baris(d, i, names, isi) {
    var nom = /(\d+)\s*$/.exec(d.l), href = esc(d.id) + '/index.html';
    var topics = d.t.slice(0, 2).map(function (t) { return '<button type="button" class="ps-row-topic" data-set="t" data-val="' + esc(t) + '">' + esc(names.t[t] || t) + '</button>'; }).join('');
    return '<a class="ps-row-n" href="' + href + '">' + (nom ? Number(nom[1]) : i + 1) + '</a>' +
      '<div class="ps-row-body"><a class="ps-row-src" href="paket/' + encodeURIComponent(d.p) + '/index.html">' + esc(d.l) + '</a>' +
      '<div class="bk-stmt soal-statement protectable' + (isi ? ' loaded' : '') + '">' + (isi || '<div class="sk sk-line"></div><div class="sk sk-line w80"></div>') + '</div></div>' +
      '<div class="ps-row-side"><a class="ps-row-open" href="' + href + '">Lihat soal</a><span title="Tingkat ' + d.g + ' dari 10">' + stars(d.s, names.s[d.s]) + '</span>' + topics +
      (d.en ? '<span class="mono-dim" title="Ada versi bahasa Inggris">ID · EN</span>' : '') + '</div>';
  }

  // no-cache: the browser asks whether its copy is still the newest, and keeps it when it is.
  // One more try when the connection drops.
  function ambil(url) {
    var f = function () { return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(url + ': ' + r.status); return r.json(); }); };
    return f().catch(f);
  }
  return {
    kemas: kemas, buka: buka, urut: urut, baris: baris, stars: stars,
    // not before the page is complete: soal.js, which opens the statements, stands at its end
    muat: function (bank) {
      var siap = document.readyState !== 'loading' ? null : new Promise(function (ok) { document.addEventListener('DOMContentLoaded', ok); });
      return Promise.all([ambil(bank + 'daftar.json'), siap]).then(function (x) { return buka(x[0]); });
    },
    teks: function (bank) { return ambil(bank + 'teks.json'); },
  };
});

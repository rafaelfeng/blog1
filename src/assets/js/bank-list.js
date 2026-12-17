// Bank soal: filter, sort and page through bank/data.json; statements are loaded
// from bank/<id>/soal.html only for the problems on screen.
(function () {
  'use strict';
  var PAGE = 20;
  var list = document.querySelector('[data-bank-list]');
  if (!list) return;
  var names = JSON.parse(document.querySelector('[data-bank-names]').textContent);
  var countEl = document.querySelector('[data-bank-count]');
  var more = document.querySelector('[data-bank-more]');
  var inputs = Array.prototype.slice.call(document.querySelectorAll('[data-bank-filters] [data-f]'));
  var data = [], shown = 0, current = [];
  var solved = {};
  try { solved = JSON.parse(localStorage.getItem('pb.solved') || '{}'); } catch (e) {}

  function el(tag, cls, html) { var x = document.createElement(tag); if (cls) x.className = cls; if (html !== undefined) x.innerHTML = html; return x; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fold(s) { return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, ''); }
  function val(k) { var i = inputs.filter(function (x) { return x.getAttribute('data-f') === k; })[0]; return i ? i.value : ''; }

  function stars(n) { return '<span class="stars">' + '★★★'.slice(0, n) + '<span class="off">' + '☆☆☆'.slice(0, 3 - n) + '</span></span>'; }

  function filter() {
    var q = fold(val('q')).split(/\s+/).filter(Boolean);
    var g1 = Number(val('g1') || 1), g2 = Number(val('g2') || 10);
    var f = { b: val('b'), t: val('t'), k: val('k'), n: val('n'), y: val('y'), j: val('j'), bh: val('bh') };
    current = data.filter(function (d) {
      if (d.g < g1 || d.g > g2) return false;
      if (f.b && d.b !== f.b) return false;
      if (f.t && d.t.indexOf(f.t) < 0) return false;
      if (f.k && d.k !== f.k) return false;
      if (f.n && d.n !== f.n) return false;
      if (f.y && String(d.y) !== f.y) return false;
      if (f.j && d.j !== f.j) return false;
      if (f.bh && d.bh !== f.bh) return false;
      if (q.length) {
        var hay = d._hay || (d._hay = fold([d.l, d.k, d.y, d.n, d.x, d.t.map(function (t) { return names.t[t] || t; }).join(' ')].join(' ')));
        for (var i = 0; i < q.length; i++) if (hay.indexOf(q[i]) < 0) return false;
      }
      return true;
    });
    var o = val('o');
    var num = function (s) { var m = /(\d+)\s*$/.exec(s || ''); return m ? Number(m[1]) : 0; };
    current.sort(function (a, b) {
      if (o === 'mudah') return a.g - b.g || (b.y || 0) - (a.y || 0);
      if (o === 'sulit') return b.g - a.g || (b.y || 0) - (a.y || 0);
      if (o === 'kompetisi') return String(a.k).localeCompare(String(b.k)) || (b.y || 0) - (a.y || 0) || num(a.l) - num(b.l);
      return (b.y || 0) - (a.y || 0) || String(a.k).localeCompare(String(b.k)) || num(a.l) - num(b.l);
    });
    list.innerHTML = '';
    shown = 0;
    countEl.textContent = current.length + ' dari ' + data.length + ' soal';
    if (!current.length) list.appendChild(el('li', 'bank-empty', 'Tidak ada soal yang cocok dengan filter ini.'));
    page();
    saveQuery();
  }

  function page() {
    var slice = current.slice(shown, shown + PAGE);
    shown += slice.length;
    slice.forEach(function (d) {
      var li = el('li', 'bank-item' + (solved['bank-' + d.id] ? ' solved' : ''));
      var topics = d.t.map(function (t) { return '<a class="bank-chip" href="?t=' + encodeURIComponent(t) + '">' + esc(names.t[t] || t) + '</a>'; }).join('');
      li.innerHTML = '<div class="bank-item-head"><a class="bank-label" href="' + esc(d.id) + '/index.html">' + esc(d.l) + '</a>' +
        stars(d.s) + '<span class="bank-g">T' + d.g + '</span>' +
        (d.j ? '<span class="jenis ' + (d.j === 'uraian' ? 'uraian' : 'isian') + '">' + esc(names.j[d.j] || d.j) + '</span>' : '') +
        (d.n ? '<span class="bank-n">' + esc(d.n) + '</span>' : '') + (d.a ? '<span class="bank-a" title="Jawaban bisa diperiksa">✓ cek</span>' : '') +
        '<span class="solved-mark" title="Sudah dikerjakan">✓</span></div>' +
        '<div class="bank-stmt protectable">' + esc(d.x) + '</div>' +
        '<div class="bank-item-foot">' + topics + '<a class="bank-open" href="' + esc(d.id) + '/index.html">' + (d.h ? 'Petunjuk (' + d.h + ') ›' : 'Buka soal ›') + '</a></div>';
      list.appendChild(li);
      // the rendered statement (KaTeX, figures) replaces the plain-text preview
      fetch(d.id + '/soal.html').then(function (r) { return r.ok ? r.text() : null; }).then(function (html) {
        if (html) li.querySelector('.bank-stmt').innerHTML = html;
      }).catch(function () {});
    });
    more.hidden = shown >= current.length;
  }

  function saveQuery() {
    var p = new URLSearchParams();
    inputs.forEach(function (i) {
      var k = i.getAttribute('data-f');
      if (i.value && !(k === 'g1' && i.value === '1') && !(k === 'g2' && i.value === '10')) p.set(k, i.value);
    });
    var s = p.toString();
    history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
  }
  function loadQuery() {
    var p = new URLSearchParams(location.search);
    inputs.forEach(function (i) { var v = p.get(i.getAttribute('data-f')); if (v !== null) i.value = v; });
  }

  var t;
  inputs.forEach(function (i) {
    i.addEventListener(i.tagName === 'INPUT' ? 'input' : 'change', function () { clearTimeout(t); t = setTimeout(filter, i.tagName === 'INPUT' ? 200 : 0); });
  });
  more.addEventListener('click', page);
  document.querySelector('[data-bank-reset]').addEventListener('click', function () {
    inputs.forEach(function (i) { i.value = i.getAttribute('data-f') === 'g1' ? '1' : i.getAttribute('data-f') === 'g2' ? '10' : ''; });
    filter();
  });

  fetch('data.json').then(function (r) { return r.json(); }).then(function (d) {
    data = d;
    loadQuery();
    filter();
  });
})();

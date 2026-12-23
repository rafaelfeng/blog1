// What the reader has already done, shown on the front page and in the collections. It is
// read from this browser only: pb.solved (problems marked done, written by app.js and
// paket.js) and pb.terakhir (the last paper that was opened, written by paket.js).
(function () {
  'use strict';
  function all(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function baca(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  var solved = baca('pb.solved') || {};
  var ids = Object.keys(solved).filter(function (k) { return solved[k] && k.indexOf('bank-') === 0; }).map(function (k) { return k.slice(5); });

  // competitions: a problem id starts with the slug of its competition; the longest slug wins
  var kartu = all('[data-slug]');
  if (ids.length && kartu.length) {
    var slugs = kartu.map(function (x) { return x.getAttribute('data-slug'); }).sort(function (a, b) { return b.length - a.length; });
    var n = {};
    ids.forEach(function (id) {
      for (var i = 0; i < slugs.length; i++) if (id.indexOf(slugs[i] + '-') === 0) { n[slugs[i]] = (n[slugs[i]] || 0) + 1; return; }
    });
    kartu.forEach(function (x) {
      var done = n[x.getAttribute('data-slug')], out = x.querySelector('[data-selesai]');
      if (done && out) { out.textContent = done.toLocaleString('id-ID') + ' selesai'; out.hidden = false; }
    });
  }

  // front page: the reader's own level is marked, and its competitions are shown
  function fokus() {
    var j = window.PBFokus ? window.PBFokus.get().j : '', n = 0;
    all('.ld-kontes > li').forEach(function (li) { li.hidden = !!j && li.getAttribute('data-jenjang').split(' ').indexOf(j) < 0 || ++n > 8; });
    all('[data-ld-jenjang]').forEach(function (li) {
      var on = li.getAttribute('data-ld-jenjang') === j, t = li.querySelector('.fokus-tanda');
      li.classList.toggle('is-fokus', on);
      if (t) t.remove();
      if (on) { t = document.createElement('span'); t.className = 'fokus-tanda'; t.textContent = 'Jenjangmu'; li.firstElementChild.insertBefore(t, li.firstElementChild.firstChild); }
    });
  }
  fokus();
  document.addEventListener('pb-fokus', fokus);

  // front page: go on with the last paper
  var box = document.querySelector('[data-lanjut]'), t = baca('pb.terakhir');
  if (box && t && /^[a-z0-9-]+$/.test(t.key || '') && t.total) {
    box.querySelector('[data-lanjut-judul]').textContent = t.judul;
    box.querySelector('[data-lanjut-n]').textContent = t.done >= t.total ? 'Semua ' + t.total + ' soal selesai' : t.done ? t.done + ' dari ' + t.total + ' soal selesai' : t.total + ' soal, belum ada yang ditandai selesai';
    box.querySelector('[data-lanjut-bar]').style.width = Math.round(100 * t.done / t.total) + '%';
    box.querySelector('a').href = 'bank/paket/' + t.key + '/index.html';
    box.hidden = false;
  }
})();

// Contest collections (pages from scripts/lib/koleksi-templates.js): search and school-level
// filter on the list of competitions; on a competition's page, how much of each paper is done.
(function () {
  'use strict';
  function all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var search = document.querySelector('[data-kl-search]');
  if (search) {
    var jenjang = '';
    var buttons = all('[data-kl-jenjang]');
    var apply = function () {
      var q = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      all('.kl-group').forEach(function (g) {
        var n = 0;
        all('[data-kl]', g).forEach(function (li) {
          var text = li.getAttribute('data-kl');
          var ok = q.every(function (w) { return text.indexOf(w) >= 0; }) &&
            (!jenjang || li.getAttribute('data-jenjang').split(' ').indexOf(jenjang) >= 0);
          li.hidden = !ok;
          if (ok) n++;
        });
        all('.kl-nanti', g).forEach(function (x) { x.hidden = !x.querySelector('[data-kl]:not([hidden])'); });
        g.hidden = !n;
        shown += n;
      });
      document.querySelector('[data-kl-empty]').hidden = shown > 0;
    };
    search.addEventListener('input', apply);
    var choose = function (j) {
      jenjang = j;
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-kl-jenjang') === j)); });
      apply();
    };
    buttons.forEach(function (b) { b.addEventListener('click', function () { choose(b.getAttribute('data-kl-jenjang')); }); });
    // links such as koleksi/index.html?jenjang=SMP; without one, the level focus of the reader
    var want = new URLSearchParams(location.search).get('jenjang'), F = window.PBFokus;
    var ada = function (j) { return buttons.some(function (b) { return b.getAttribute('data-kl-jenjang') === j; }); };
    var mulai = function () { choose(ada(want) ? want : F && ada(F.get().j) ? F.get().j : ''); };
    mulai();
    document.addEventListener('pb-fokus', function () { want = null; mulai(); });
    // a link to a group that has nothing at this level (koleksi/index.html#...): show it anyway
    var keGrup = function () {
      var g = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (g && g.hidden) { choose(''); g.scrollIntoView(); }
    };
    keGrup();
    window.addEventListener('hashchange', keGrup);
  }

  // a competition with several levels: the reader's own level first
  var j = window.PBFokus && window.PBFokus.get().j, bagian = j && document.getElementById(j.toLowerCase());
  if (bagian && bagian.classList.contains('kk-level') && !location.hash) bagian.parentNode.insertBefore(bagian, bagian.parentNode.querySelector('.kk-level'));

  var solved = {};
  try { solved = JSON.parse(localStorage.getItem('pb.solved') || '{}'); } catch (e) {}
  all('.kk-level [data-ids]').forEach(function (li) {
    var ids = li.getAttribute('data-ids').split(',');
    var done = ids.filter(function (id) { return solved['bank-' + id]; }).length;
    if (!done) return;
    var bar = li.querySelector('.kl-bar');
    li.querySelector('.kl-note').textContent = bar ? done + '/' + ids.length + ' selesai' : done + ' dari ' + ids.length + ' soal selesai';
    li.classList.toggle('is-done', done === ids.length);
    if (bar) { bar.hidden = false; bar.firstChild.style.width = Math.round(100 * done / ids.length) + '%'; }
  });
})();

// A practice contest of the repository: its problems, answer hashes and solutions stand encrypted in the
// page (kontes-templates.js, kunciLatihan). They are put in their places first, then kontes.js starts.
// The HTML comes from the build, never from an organizer, so aman.js is not needed.
(function () {
  'use strict';
  var d = document.querySelector('[data-kontes-nanti]'), s = document.querySelector('[data-kontes-skrip]');
  if (!d || !s) return;
  var x = JSON.parse(d.textContent);
  function taruh(sel, html) { var k = document.querySelector(sel); if (k && html) k.innerHTML = html; }
  window.PBSoal.buka(x.id, x.enc).then(function (isi) {
    taruh('[data-ruang] [data-soal]', isi.soal);
    taruh('[data-bahas]', isi.bahas);
    d.textContent = JSON.stringify(isi.data);
    d.removeAttribute('data-kontes-nanti');
    d.setAttribute('data-kontes', '');
    var j = document.createElement('script');
    j.src = s.getAttribute('src');
    document.body.appendChild(j);
  }).catch(function (e) {
    var t = document.querySelector('[data-tunggu]'), k = document.createElement('div');
    k.innerHTML = window.PBSoal.pesan(e);
    if (t) t.replaceWith(k); else document.getElementById('isi').appendChild(k);
  });
})();

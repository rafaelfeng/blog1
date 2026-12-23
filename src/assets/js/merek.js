// Pages of one contest (?k=<slug>): when an organizer rents the site for it (docs/rental.md), their
// name, logo and color appear above it. A contest of the site itself stays as it is.
(function () {
  'use strict';
  // black or white, whichever is easier to read on this color (WCAG contrast)
  window.PBMerek = { teks: function (w) {
    var c = [1, 3, 5].map(function (i) { var x = parseInt(w.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 0.179 ? '#1B1B1B' : '#FFFFFF';
  } };
  var S = window.PBServer, k = new URLSearchParams(location.search).get('k') || '', main = document.querySelector('main');
  if (!S || !main || !/^[a-z0-9-]{1,80}$/.test(k)) return;
  var ROOT = document.body.getAttribute('data-root') || '', KUNCI = 'pb.merek:' + k;
  function tampil(m) {
    if (!m) return;
    var pita = document.createElement('p'), nama = document.createElement(m.halaman ? 'a' : 'span');
    pita.className = 'sw-pita no-print';
    if (/^#[0-9A-F]{6}$/i.test(m.warna)) { pita.style.setProperty('--merek', m.warna); pita.style.setProperty('--di-merek', window.PBMerek.teks(m.warna)); }
    if (/^data:image\/(png|jpeg|webp);base64,/.test(m.logo)) { var g = document.createElement('img'); g.src = m.logo; g.alt = ''; pita.appendChild(g); }
    nama.textContent = m.nama;
    if (m.halaman) nama.href = ROOT + 'kontes/oleh/index.html?o=' + encodeURIComponent(m.slug);
    pita.append('Diselenggarakan oleh ', nama);
    main.prepend(pita);
  }
  try { var ada = sessionStorage.getItem(KUNCI); if (ada) { tampil(JSON.parse(ada)); return; } } catch (e) {}
  S.rpc('sewa_merek', { kontes: k }, { tamu: true }).then(function (m) {
    try { sessionStorage.setItem(KUNCI, JSON.stringify(m)); } catch (e) {}
    tampil(m);
  }).catch(function () {}); // the contest does not need it
})();

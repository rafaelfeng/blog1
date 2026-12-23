// The panel "Tampilan" in the header (scripts/lib/kerangka.js): level focus and look.
// The choices themselves live in fokus-awal.js.
(function () {
  'use strict';
  var F = window.PBFokus, R = window.PBRupa, panel = document.querySelector('[data-tampilan]');
  if (!F || !R || !panel) return;
  function all(s) { return Array.prototype.slice.call(panel.querySelectorAll(s)); }
  function lukis() {
    var f = F.get(), x = R.get();
    all('[data-fokus]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-fokus') === f.j)); });
    all('[data-rupa]').forEach(function (b) { b.setAttribute('aria-pressed', String((x[b.getAttribute('data-rupa')] || '') === b.getAttribute('data-nilai'))); });
    var ket = panel.querySelector('[data-fokus-ket]'), oto = panel.querySelector('[data-fokus-oto]');
    ket.textContent = f.sendiri ? 'Kamu yang memilih jenjang ini.'
      : f.kelas ? 'Sesuai kelasmu sekarang, kelas ' + f.kelas + '. Naik otomatis setiap tahun ajaran baru.'
      : f.siswa ? 'Sesuai jenjang di akunmu. Isi kelasmu di halaman Akun supaya jenjangnya ikut naik setiap tahun ajaran.'
      : 'Soal dari jenjang yang kamu pilih akan tampil lebih dulu.';
    oto.hidden = !f.sendiri || !f.otomatis;
    oto.textContent = 'Kembali ke ' + (f.kelas ? 'kelas ' + f.kelas : f.otomatis);
  }
  panel.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-fokus')) F.set(b.getAttribute('data-fokus'));
    else if (b.hasAttribute('data-fokus-oto')) { F.set(null); panel.querySelector('[data-fokus][aria-pressed=true]').focus(); }
    else if (b.hasAttribute('data-rupa')) { R.set(b.getAttribute('data-rupa'), b.getAttribute('data-nilai')); lukis(); }
  });
  document.addEventListener('pb-fokus', lukis);
  document.addEventListener('pb-akun', lukis);
  lukis();
})();

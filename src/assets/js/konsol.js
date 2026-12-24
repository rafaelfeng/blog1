// konsol.html, the console of the managers (docs/konsol.md): its parts, each at its own address after #.
(function () {
  'use strict';
  var K = window.Kursus, X = window.Konsol, akar = document.querySelector('[data-konsol]');
  if (!K || !akar || !K.wajibMasuk()) return;
  // the days, tutor and class can be given in the address: konsol.html?guru=..&kelas=..#ketepatan
  X.pilih.guru = K.param('guru'); X.pilih.kelas = K.param('kelas');
  K.layar(akar, { ringkasan: ['Ringkasan', X.ringkasan, true], ketepatan: ['Ketepatan pengajar', X.ketepatan, true], jurnal: ['Jurnal sesi', X.jurnal, true], materi: ['Materi dan rekaman', X.materi, true], statistik: ['Statistik', X.statistik, true],
    persetujuan: ['Persetujuan materi', X.persetujuan, true], jejak: ['Catatan perubahan', X.jejak, true], aturan: ['Aturan ketepatan', X.aturan, true] });
})();

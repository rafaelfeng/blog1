// The tab "Tugas" of a class (kursus/ruang.html): the quizzes of a pupil with their marks. The table
// of a tutor is in kursus-guru-tab.js. A quiz with a time limit is called a simulation.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el;
  var STATUS = { nanti: ['Belum dibuka', ''], belum: ['Belum dikerjakan', 'tunggu'], jalan: ['Sedang dikerjakan', 'jalan'], lewat: ['Tidak dikerjakan', 'batal'], dikoreksi: ['Sedang dinilai', ''], selesai: ['Selesai', 'beres'] };
  function waktu(t) { return [t.menit ? 'Simulasi' : 'Tugas', t.soal + ' soal', t.menit ? t.menit + ' menit' : '', t.buka > Date.now() ? 'dibuka ' + A.jamPendek(t.buka) : '', t.tutup ? 'tenggat ' + A.jamPendek(t.tutup) : 'tanpa tenggat'].filter(Boolean).join(', '); }
  function murid(t) {
    var s = STATUS[t.status];
    return el('li', [el('div', [el('a', t.judul, { href: 'tugas.html?t=' + t.no }), el('span', waktu(t), { 'class': 'muted' })]),
      t.hasil ? el('strong', A.angka(t.hasil.nilai) + ' / ' + A.angka(t.hasil.maks), { 'class': 'ks-nilai' }) : K.pil(s[0], s[1])]);
  }
  (window.KursusTab = window.KursusTab || {}).tugas = function (c) {
    var L = c.d.tugas, G = c.atur && window.KursusGuru, n = G ? L.reduce(function (a, t) { return a + t.perlu; }, 0) : L.filter(function (t) { return t.status === 'belum' || t.status === 'jalan'; }).length;
    return ['tugas', G ? 'Tugas dan simulasi' : 'Tugas', n || '', function () {
      if (G) return G.tugas(c);
      if (!L.length) return K.kosong('Belum ada tugas', 'Tugas dan simulasi dari pengajar muncul di sini.');
      return el('ul', L.map(murid), { 'class': 'ks-baris' });
    }, true];
  };
})();

// The answers of an application to be a tutor, in the groups of the form (BAGIAN in
// scripts/lib/lamaran-templates.js). Shown to the applicant while it waits (lamaran.js) and to
// managers (kelola-kursus.js). Only text nodes: these are words of others.
(function () {
  'use strict';
  // [title, [[question, answer]], ..]; an answer that was left empty is not in the list
  function kelompok(g) {
    var l = g.lamaran || {}, mulai = l.mulai ? new Date(l.mulai + 'T12:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '';
    return [
      ['Kelas dan alasan', [['Jenjang', (g.jenjang || []).join(', ')], ['Bidang', g.bidang], ['Kelas yang dilamar', l.alasan ? l.kelas_nama || 'Kelas mana saja' : ''], ['Alasan', l.alasan]]],
      ['Latar dan pengalaman', [['Kesibukan', l.status], ['Pendidikan', l.pendidikan], ['Kota', l.kota], ['Lama mengajar', l.lama], ['Pengalaman', g.pengalaman], ['Prestasi', l.prestasi]]],
      ['Yang dibawa', [['Rencana', l.bawaan], ['Sudah punya', (l.alat || []).join(', ')], ['Tautan', l.tautan]]],
      ['Waktu dan kontak', [['Per minggu', l.jam], ['Bisa mulai', mulai], ['WhatsApp', l.wa]]],
      ['Perkenalan untuk murid', [['Perkenalan', g.bio]]],
    ].map(function (k) { return [k[0], k[1].filter(function (x) { return x[1]; })]; }).filter(function (k) { return k[1].length; });
  }
  function buat(tag, teks) { var x = document.createElement(tag); if (teks) x.textContent = teks; return x; }
  function lukis(g) {
    return kelompok(g).map(function (k) {
      var s = buat('section'), dl = buat('dl');
      k[1].forEach(function (x) {
        var d = buat('div'), dd = buat('dd', x[1]);
        if (x[0] === 'Tautan' && /^https:\/\//.test(x[1])) { var a = buat('a', x[1]); a.href = x[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; dd.replaceChildren(a); }
        if (String(x[1]).length > 60) d.className = 'panjang';
        d.append(buat('dt', x[0]), dd); dl.appendChild(d);
      });
      s.append(buat('h3', k[0]), dl);
      return s;
    });
  }
  window.PBLamaran = { kelompok: kelompok, lukis: lukis };
})();

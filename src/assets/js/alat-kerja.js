// The parts of header, footer and course menu for tutors, correctors, organizers and managers. A page
// asks for this file only when the account in this browser has such a job (scripts/lib/kerangka.js).
// The texts are put in front of this script while building (scripts/lib/alat-kerja.js).
(function () {
  'use strict';
  var X = window.PBAlatIsi, ROOT = document.body.getAttribute('data-root') || '';
  if (!X) return;
  function $(s) { return document.querySelector(s); }
  // our own text from the build, never something a member wrote
  function buat(t) { var x = document.createElement('template'); x.innerHTML = t.replace(/\{\{ROOT\}\}/g, ROOT); return x.content; }
  function sekali(induk, tanda, isi, sebelum) { if (induk && !induk.querySelector(tanda)) induk.insertBefore(buat(isi), sebelum || null); }

  // called twice: after the header, and after the footer for the parts that were not there yet
  function pasang() {
    var atas = $('.topbar'), akun = $('.topbar .akun-menu .akun-keluar'), kaki = $('.footer-cols'), pilih = $('.rk-rel .rk-peran'), menu = $('.rk-rel .rk-menu'), jari = $('.rk-jari');
    if (atas && !$('.alat')) atas.after(buat(X.bar));
    if (akun) sekali(akun.parentNode, '.akun-kerja', X.akun, akun);
    sekali(kaki, '.u-alat', X.kaki);
    Object.keys(X.menu).forEach(function (m) {
      var isi = X.menu[m];
      // order: pupil, tutor, parent, manager
      sekali(pilih, '[data-peran="' + m + '"]', isi.pilih, m === 'pengajar' && pilih ? pilih.querySelector('[data-peran="wali"]') : null);
      sekali(menu, '[data-untuk="' + m + '"]', isi.rel);
      sekali(jari, '[data-untuk="' + m + '"]', isi.jari, jari && jari.querySelector('[data-rel-buka]'));
    });
    sekali(pilih, '[data-peran="pelamar"]', X.lamaran);
    window.PBPeran(1);
  }
  var JABATAN = [['pengelola', 'Pengelola'], ['penyelenggara', 'Penyelenggara'], ['pengajar', 'Pengajar'], ['korektor', 'Korektor'], ['pelamar', 'Calon pengajar']];
  window.PBAlat = {
    pasang: pasang,
    jabatan: function (l) { return (JABATAN.filter(function (j) { return l.indexOf(j[0]) >= 0; })[0] || [])[1]; },
    namaKelas: function (mode) { return mode === 'pengajar' ? 'Kelas yang kamu ajar' : ''; },
    // where "Ruang belajar" leads: the room of the highest role
    ruang: function (l) { var m = ['pengelola', 'pengajar'].filter(function (p) { return X.menu[p] && (' ' + l + ' ').indexOf(' ' + p + ' ') >= 0; })[0]; return m ? X.menu[m].hal : ''; },
  };
  pasang();
})();

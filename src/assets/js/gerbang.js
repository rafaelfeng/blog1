// The gate of the pages of managers and tutors and of the course area, second half: asks the server on every visit who is
// logged in and shows the page only to them (body data-khusus names the roles). What this browser remembers about the account does not count.
// It keeps the page out of sight; the data itself is protected by the check that every kelola_
// function does on the server (scripts/test/gerbang.test.js).
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun, H = document.documentElement, ROOT = document.body.getAttribute('data-root') || '', siapa = null;
  var khusus = ' ' + (document.body.getAttribute('data-khusus') || 'pengelola') + ' ', guru = khusus.indexOf(' pengajar ') >= 0, kelola = khusus.indexOf(' pengelola ') >= 0, anggota = khusus.indexOf(' anggota ') >= 0;
  function masuk() { location.replace(ROOT + 'login.html' + Akun.sini()); }
  // the account is forgotten first: the login page sends a known account straight back here
  function ulang() { Promise.resolve(Akun.logout()).then(masuk, masuk); }
  function berakhir() { try { sessionStorage.setItem('pb.habis', '1'); } catch (e) {} ulang(); } // the login page says why
  function papan(o) {
    var lama = document.querySelector('.gerbang'), x = document.createElement('div');
    if (lama) lama.remove();
    x.className = 'gerbang'; x.setAttribute('role', 'alert');
    x.appendChild(window.PBGalat.buat(o));
    document.body.appendChild(x);
    return x;
  }
  // after the whole page is there, so that nothing is added behind the message later
  function siap(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); }
  function tolak(a) {
    var judul = guru ? 'Halaman ini khusus pengajar' : 'Halaman ini khusus pengelola';
    var x = papan({ jenis: 'kunci', judul: judul, isi: 'Kamu masuk sebagai ' + a.nama + (a.email ? ' (' + a.email + ')' : '') + '. ' + (guru ? 'Kelas, jadwal, dan tugasmu ada di ruang belajar.' : 'Akun ini bukan akun pengelola.'),
      aksi: [guru ? { teks: 'Ke ruang belajar', ke: ROOT + 'kursus/saya.html' } : { teks: 'Ke halaman depan', ke: ROOT + 'index.html' }, { teks: 'Masuk dengan akun lain', klik: ulang }] });
    document.body.replaceChildren(x); // nothing of the page stays behind the message
    document.title = judul;
  }
  // a tutor who was stopped still reads the fee on the own page
  function mengajar() {
    return window.PBServer.rpc('kursus_peran').then(function (p) {
      if (p.pengajar || kelola) return !!p.pengajar;
      return window.PBServer.rpc('kursus_saya').then(function (d) { return !!d.pengajar && d.pengajar.status === 'henti'; });
    });
  }
  // an account of the book from before the server: there is no class it could be in
  function tolakLama(a) {
    papan({ jenis: 'kunci', judul: 'Kelas memerlukan akun dengan email', isi: 'Kamu masuk dengan akun lama (' + (a.nama || a.u) + '). Buat akun gratis dengan emailmu, atau masuk dengan akun itu.',
      aksi: [{ teks: 'Daftar gratis', klik: function () { Akun.logout(); location.href = ROOT + 'daftar.html' + Akun.sini(); } }, { teks: 'Masuk dengan akun lain', klik: ulang }] });
  }
  function periksa() {
    var lama = Akun.get();
    if (anggota && !S.ada() && lama && !lama.server) { siap(function () { tolakLama(lama); }); return; }
    if (!S.ada()) { if (lama && !lama.server) masuk(); else ulang(); return; } // an account by user name never has a session
    Promise.all([Akun.ambilAnggota(), guru ? mengajar() : false]).then(function (r) {
      var a = r[0];
      if (!anggota && !(kelola && a.pengelola) && !r[1]) { siap(function () { tolak(a); }); return; }
      siapa = a.id;
      window.PBPeran(1);
      H.setAttribute('data-gerbang', 'buka');
    }, function (e) {
      if (e.kode === 'habis' || e.kode === 'masuk') { berakhir(); return; }
      papan({ jenis: 'putus', judul: 'Akunmu belum bisa diperiksa', isi: 'Periksa koneksi internetmu, lalu coba lagi.', aksi: [{ teks: 'Coba lagi', klik: function () { document.querySelector('.gerbang').remove(); periksa(); } }] });
    });
  }
  // logged out or another account, in another tab or before the back button: check again
  function samakan() { var a = Akun.get(); if (siapa && (!S.ada() || !a || a.id !== siapa)) { H.removeAttribute('data-gerbang'); location.reload(); } }
  window.addEventListener('storage', function (ev) { if (ev.key === null || ev.key === Akun.STORE || ev.key === 'pb.sesi') samakan(); });
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) samakan(); });
  periksa();
})();

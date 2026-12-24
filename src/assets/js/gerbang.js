// The gate of the manager's pages, second half: asks the server on every visit who is logged in and
// shows the page only to a manager. What this browser remembers about the account does not count.
// It keeps the page out of sight; the data itself is protected by the check that every kelola_
// function does on the server (scripts/test/gerbang.test.js).
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun, H = document.documentElement, ROOT = document.body.getAttribute('data-root') || '', siapa = null;
  function masuk() { location.replace(ROOT + 'login.html?next=' + encodeURIComponent(location.pathname + location.search + location.hash)); }
  // the account is forgotten first: the login page sends a known account straight back here
  function ulang() { Promise.resolve(Akun.logout()).then(masuk, masuk); }
  function buat(tag, teks, kelas) { var x = document.createElement(tag); if (teks) x.textContent = teks; if (kelas) x.className = kelas; return x; }
  function tombol(teks, f, kelas) { var b = buat('button', teks, kelas || 'btn'); b.type = 'button'; b.addEventListener('click', function () { b.disabled = true; f(); }); return b; }
  function papan(judul, isi, aksi) {
    var lama = document.querySelector('.gerbang'), x = buat('div', '', 'gerbang'), k = buat('div'), p = buat('p', '', 'akun-actions'), h = buat('h1', judul);
    if (lama) lama.remove();
    p.append.apply(p, aksi); k.append(h, buat('p', isi), p); x.appendChild(k); x.setAttribute('role', 'alert');
    document.body.appendChild(x);
    return x;
  }
  // after the whole page is there, so that nothing is added behind the message later
  function siap(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', f); else f(); }
  function tolak(a) {
    var depan = buat('a', 'Ke halaman depan', 'btn btn-ghost');
    depan.href = ROOT + 'index.html';
    var x = papan('Halaman ini khusus pengelola', 'Kamu masuk sebagai ' + a.nama + (a.email ? ' (' + a.email + ')' : '') + '. Akun ini bukan akun pengelola.', [tombol('Masuk dengan akun lain', ulang), depan]);
    document.body.replaceChildren(x); // nothing of the page stays behind the message
    document.title = 'Khusus pengelola';
  }
  function periksa() {
    var lama = Akun.get();
    if (!S.ada()) { if (lama && !lama.server) masuk(); else ulang(); return; } // an account by user name never has a session
    Akun.ambilAnggota().then(function (a) {
      if (!a.pengelola) { siap(function () { tolak(a); }); return; }
      siapa = a.id;
      window.PBPeran(1);
      H.setAttribute('data-gerbang', 'buka');
    }, function (e) {
      if (e.kode === 'habis' || e.kode === 'masuk') { ulang(); return; }
      papan('Akunmu belum bisa diperiksa', 'Periksa koneksi internetmu, lalu coba lagi.', [tombol('Coba lagi', function () { document.querySelector('.gerbang').remove(); periksa(); })]);
    });
  }
  // logged out or another account, in another tab or before the back button: check again
  function samakan() { var a = Akun.get(); if (siapa && (!S.ada() || !a || a.id !== siapa)) { H.removeAttribute('data-gerbang'); location.reload(); } }
  window.addEventListener('storage', function (ev) { if (ev.key === null || ev.key === Akun.STORE || ev.key === 'pb.sesi') samakan(); });
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) samakan(); });
  periksa();
})();

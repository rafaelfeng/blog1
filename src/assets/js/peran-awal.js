// Who is looking at this page? Written into every page (scripts/lib/kerangka.js) and run before
// anything is drawn, so the header and the footer of the right level are there from the start and
// nothing moves when the other scripts arrive.
//
// <html data-level="..."> gets every level that applies; kerangka.css shows the parts for it:
//   tamu           nobody is logged in
//   masuk          any account; plus, when it applies:
//   buku           owns a book
//   murid          is in a class                (from the server, kept in pb.peran by peran.js)
//   wali           follows the classes of a child   (the same)
//   pelamar        applied to be a tutor and waits    (the same)
//   pengajar       teaches a class              (the same)
//   korektor       marks essays of a contest       (the same)
//   penyelenggara  has a space for own contests    (the same)
//   pengelola      runs the site
//   alat           one of the last five, not murid or wali: gets the bar with tools
// This only decides what is shown. What someone may do is checked by the server.
window.PBPeran = function (isi) {
  var a = null, p = {}, h = document.documentElement, l = ['tamu'];
  function baca(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  a = baca('pb.akun');
  if (!a || a.v !== 2 || a.server && !baca('pb.sesi')) a = null; // without a session nobody is logged in
  if (a) {
    p = baca('pb.peran') || {};
    if (p.u !== a.id) p = {};
    l = ['masuk'];
    if (a.kelas || Object.keys(a.buku || {}).length) l.push('buku');
    if (p.murid) l.push('murid');
    if (p.wali) l.push('wali');
    if (p.pelamar) l.push('pelamar');
    if (p.pengajar) l.push('pengajar');
    if (p.korektor) l.push('korektor');
    if (p.ruang && p.ruang.length) l.push('penyelenggara');
    if (a.pengelola) l.push('pengelola');
    if (/^(pelamar|pengajar|korektor|penyelenggara|pengelola)$/.test(l[l.length - 1])) l.push('alat');
  }
  h.setAttribute('data-level', l.join(' '));
  if (!isi || !a) return;
  function semua(s, f) { Array.prototype.forEach.call(document.querySelectorAll(s), f); }
  function tulis(s, t) { semua(s, function (x) { x.textContent = t; }); }
  var nama = String(a.nama || a.u || 'Akun').trim(), kata = nama.split(/\s+/);
  tulis('[data-akun-label]', kata[0].slice(0, 14));
  tulis('[data-akun-inisial]', kata.slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase());
  tulis('[data-akun-nama]', nama);
  tulis('[data-akun-email]', a.email || '');
  tulis('[data-akun-level]', window.PBAlat && window.PBAlat.jabatan(l) || (l.indexOf('buku') > 0 ? 'Pemilik buku' : 'Anggota'));
  // work that waits: [data-hitung="korektor"] and so on
  semua('[data-hitung]', function (x) {
    var n = (p.tunggu || {})[x.getAttribute('data-hitung')] || 0;
    x.hidden = !n; x.textContent = n > 99 ? '99+' : n;
  });
  // somebody with one space goes straight to it
  if (p.ruang && p.ruang.length === 1) semua('[data-peran-ruang]', function (x) { x.href = x.getAttribute('data-peran-ruang') + '?o=' + encodeURIComponent(p.ruang[0].slug); });
};
window.PBPeran();

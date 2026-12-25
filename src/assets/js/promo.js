// The pop-up that promotes a class, on pages where people look around: collections,
// search, contests, training plans, but not the front page, which has sorotan.js (promosi() in scripts/lib/templates.js). Never on a problem, in a
// contest or quiz, on the login or in the rooms for work. Texts and switch: the class itself, on
// kelola-kursus.html. A visitor gets
// a general card without data of a class: the classes open after login. The rules, so that it stays welcome:
// - it waits: on the first page for half a minute, later for some seconds;
// - once a week at most; a class that was closed stays away for a month; "Jangan tampilkan lagi"
//   stops all of them for a year;
// - not for tutors, managers and others who work here, nor for a class that the reader is in;
// - it does not cover or lock the page and does not take the focus. Escape closes it.
// index.html?promo=<class> shows it at once (the manager's button "Lihat pop-up").
(function () {
  'use strict';
  var X = window.PBKelas, S = window.PBServer, KUNCI = 'pb.promo', HARI = 86400000, ROOT = document.body.getAttribute('data-root') || '';
  if (!X || !S) return;
  var paksa = new URLSearchParams(location.search).get('promo'), kini = Date.now(), kerja = / (pengajar|korektor|penyelenggara|pengelola) /.test(' ' + document.documentElement.getAttribute('data-level') + ' ');
  function baca() { try { return JSON.parse(localStorage.getItem(KUNCI)) || {}; } catch (e) { return {}; } }
  function simpan(f) { var x = baca(); f(x); try { localStorage.setItem(KUNCI, JSON.stringify(x)); return true; } catch (e) { return false; } }
  var ingat = baca(), halaman = (ingat.halaman || 0) + 1;
  // the front page already shows the classes in its turning sheet (sorotan.js)
  if (!paksa && document.querySelector('[data-sorotan]')) return;
  // a browser that cannot remember would see it again and again
  if (!paksa && (kerja || !simpan(function (x) { x.halaman = halaman; }) || ingat.berhenti > kini || ingat.tampil > kini - 7 * HARI)) return;

  function buat(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) { x.setAttribute(k, sifat[k]); });
    [].concat(isi || []).forEach(function (c) { x.append(c); });
    return x;
  }
  function pasang(k, lain) {
    var kotak, asal = ROOT + 'kursus/';
    function tutup() { kotak.remove(); document.removeEventListener('keydown', esc); }
    function esc(ev) { if (ev.key === 'Escape' && !document.querySelector('dialog[open]')) nanti(); }
    function nanti() { if (!paksa) simpan(function (x) { x.tutup = x.tutup || {}; x.tutup[k.slug] = Date.now() + 30 * HARI; }); tutup(); }
    function tombol(teks, kelas, f, label) { var b = buat('button', teks, { type: 'button', 'class': kelas }); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', f); return b; }
    var ya = buat('a', k.ajak || 'Lihat kelas', { 'class': 'kl-ya', href: k.ke ? ROOT + k.ke : asal + 'kelas.html?k=' + encodeURIComponent(k.slug) }), teks = k.promo_teks || X.ringkas(k.ket, 120), sisa = X.sisa(k);
    ya.addEventListener('click', nanti);
    kotak = buat('section', [X.sampul(k), tombol('×', 'kl-tutup', nanti, 'Tutup'), buat('div', [
      buat('h2', k.nama, { id: 'kl-promo-j' }), teks ? buat('p', teks) : '',
      buat('p', k.fakta || [k.jenjang, k.jadwal, X.mulai(k)].filter(Boolean).join(', ') || 'Pendaftaran dibuka', { 'class': 'kl-fakta' }),
      k.ke ? '' : buat('p', [X.harga(k), sisa <= 5 ? buat('small', 'Sisa ' + sisa + ' tempat') : ''], { 'class': 'kl-harga' }),
      buat('div', [ya, tombol('Nanti saja', 'kl-nanti', nanti)], { 'class': 'kl-promo-aksi' }),
      buat('div', [lain ? buat('a', 'Lihat ' + lain + ' kelas lain', { href: asal + 'index.html#kelas' }) : '', tombol('Jangan tampilkan lagi', '', function () { if (!paksa) simpan(function (x) { x.berhenti = Date.now() + 365 * HARI; }); tutup(); })], { 'class': 'kl-promo-kaki' }),
    ], { 'class': 'kl-promo-isi' })], { 'class': 'kl-promo', 'data-w': X.warna(k.slug), role: 'complementary', 'aria-labelledby': 'kl-promo-j' });
    document.body.append(kotak);
    document.addEventListener('keydown', esc);
    if (!paksa) simpan(function (x) { x.tampil = Date.now(); });
  }
  // for visitors: true for every class, so it needs nothing from the server
  var UMUM = { slug: '_umum', sampul: 2, nama: 'Belajar olimpiade bersama pengajar', ajak: 'Lihat isi kelasnya', ke: 'kelas-olimpiade.html', fakta: 'Akunnya gratis',
    promo_teks: 'Tugasmu dikoreksi, pertanyaanmu dijawab, dan kamu tidak buntu sendirian. Masuk untuk melihat kelas yang dibuka.' };
  function ambil() {
    if (!S.ada()) {
      if (!document.documentElement.matches('[data-level~="masuk"]') && !((ingat.tutup || {})._umum > kini) && !(baca().tampil > kini - 7 * HARI)) pasang(UMUM, 0);
      return;
    }
    S.rpc('kursus_daftar', {}).then(function (D) {
      var fokus = window.PBFokus && window.PBFokus.get().j, k = paksa ? D.filter(function (x) { return x.slug === paksa; })[0] : X.pilihPromo(D, { kini: Date.now(), tutup: ingat.tutup, jenjang: fokus });
      if (k && (paksa || !(baca().tampil > kini - 7 * HARI))) pasang(k, D.filter(function (x) { return x !== k && X.buka(x); }).length); // or shown in another tab meanwhile
    }).catch(function () {}); // no server, no pop-up
  }
  // waits until the reader looks at the page and is not writing, choosing or reading a dialog
  function tunggu() {
    var a = document.activeElement;
    if (document.hidden || document.querySelector('dialog[open], details.nav-menu[open]') || a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) setTimeout(tunggu, 4000); else ambil();
  }
  if (paksa) ambil(); else setTimeout(tunggu, halaman > 1 ? 8000 : 30000);
})();

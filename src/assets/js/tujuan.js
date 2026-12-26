// Where a member goes after signing up, logging in, confirming the email or making a new password
// (docs/server.md, "After login"). Loaded on the pages for that and on mulai.html, the first page
// of a new member.
//   1. the page they wanted (?next=), when they were sent to the login from there;
//   2. the page of their work, as the server knows it. Pupils are not sent into the course area: they come
//      to the page for practice, unless they were on the way to their class;
//   3. a new member: mulai.html; everyone else: the page for practice.
(function () {
  'use strict';
  var Akun = window.PBAkun, S = window.PBServer, X = window.PB_RUMAH || {}, ROOT = document.body.getAttribute('data-root') || '';
  if (!Akun) return;
  function peran(id) { try { var p = JSON.parse(localStorage.getItem('pb.peran')); return p && p.u === id ? p : null; } catch (e) { return null; } }

  // -> { ke: address, pasti: true for a page that belongs to this account, false for the general one }
  function pilih(a, p, saya) {
    var g = saya && saya.pengajar || {};
    if (!a.server) return { ke: 'akun.html', pasti: true }; // an old account by user name has its book there
    if (a.pengelola) return { ke: X.kelola || 'kelola.html', pasti: true };
    if (p.pengajar || g.status === 'henti') return { ke: 'kursus/mengajar.html', pasti: true };
    if (p.murid) return { ke: X.anggota || 'akun.html', pasti: true };
    if (p.wali) return { ke: 'kursus/keluarga.html', pasti: true };
    if (p.pelamar) return { ke: 'jadi-pengajar.html', pasti: true };
    // asked for a place in a class and waits
    if (saya && (saya.kelas || []).some(function (k) { return k.ikut === 'menunggu'; })) return { ke: X.anggota || 'akun.html', pasti: true };
    // the answer to an application, for two weeks
    if (g.status === 'ditolak' && Date.now() - (g.diputus || 0) < 14 * 86400000) return { ke: 'jadi-pengajar.html', pasti: true };
    if (p.ruang && p.ruang.length) return { ke: 'penyelenggara.html' + (p.ruang.length === 1 ? '?o=' + encodeURIComponent(p.ruang[0].slug) : ''), pasti: true };
    if (p.korektor) return { ke: 'koreksi.html', pasti: true };
    if (a.peran === 'Orang tua' && X.kursus) return { ke: 'kursus/keluarga.html', pasti: false };
    return { ke: X.anggota || 'akun.html', pasti: false };
  }
  function punyaKerja(p) { return p.pengajar || p.murid || p.wali || p.pelamar; }

  function rumah() {
    var a = Akun.get();
    if (!a) return Promise.resolve({ ke: 'login.html', pasti: true });
    if (!a.server || a.pengelola || !S) return Promise.resolve(pilih(a, {}));
    return (window.PBPeranAmbil ? window.PBPeranAmbil(6000) : Promise.resolve()).then(function () {
      var p = peran(a.id);
      // no answer yet: mulai.html asks once more
      if (!p || !p.t) return p && punyaKerja(p) ? pilih(a, p) : { ke: X.baru || 'akun.html', pasti: false };
      if (punyaKerja(p) || !X.kursus) return pilih(a, p);
      return S.rpc('kursus_saya').catch(function () { return null; }).then(function (d) { return pilih(a, p, d); });
    });
  }
  // baru: the account was made or confirmed just now. next: the page they came from, or null
  function pergi(next, baru) {
    // replace: the back button must not return to the form
    if (next) return (window.PBPeranAmbil ? window.PBPeranAmbil() : Promise.resolve()).then(function () { location.replace(next); });
    return rumah().then(function (r) { location.replace(ROOT + (baru && !r.pasti && X.baru || r.ke)); });
  }
  window.PBTujuan = { pilih: pilih, rumah: rumah, pergi: pergi };
})();

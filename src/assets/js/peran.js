// Asks the server which work this member has: contests to mark, spaces for own contests, and for
// managers the orders and requests that wait. Kept in pb.peran for the header (peran-awal.js).
// A new level shows on the next page, so the page that is being read never jumps.
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun, KUNCI = 'pb.peran', UMUR = 20 * 60000;
  if (!S || !Akun) return;
  function lama() { try { return JSON.parse(localStorage.getItem(KUNCI)); } catch (e) { return null; } }
  // null: no answer, keep what we know. Without a connection, and also when somebody clicks on while the
  // question is still out, the answer does not count as given: the next page asks again
  var putus = false;
  function tanya(nama, isi) { return S.rpc(nama, isi || {}).catch(function (e) { if (e.kode === 'net') putus = true; return null; }); }
  function ambil() {
    var a = Akun.get();
    if (!a || !a.server) return Promise.resolve();
    var p = lama();
    if (!p || p.u !== a.id) p = { u: a.id, tunggu: {} };
    putus = false;
    return Promise.all([tanya('kontes_periksa'), tanya('sewa_saya'), a.pengelola ? tanya('kelola_anggota', { cari: '', mulai: 0 }) : null, a.pengelola ? tanya('kelola_sewa') : null, tanya('kursus_peran'), a.pengelola ? tanya('kelola_bayar_tunggu') : null]).then(function (r) {
      var t = p.tunggu = p.tunggu || {};
      if (r[0]) {
        p.korektor = r[0].length;
        t.korektor = r[0].reduce(function (n, k) { return n + (k.status === 'menunggu' || k.diumumkan ? 0 : Math.max(0, k.jumlah - k.dinilai)); }, 0);
      }
      if (r[1]) p.ruang = r[1].filter(function (x) { return x.status === 'aktif'; }).map(function (x) { return { slug: x.slug, nama: x.nama }; });
      if (r[2]) t.pesanan = r[2].pesanan.length;
      if (r[3]) t.sewa = r[3].lembaga.filter(function (x) { return x.status === 'menunggu'; }).length;
      if (r[4]) { p.murid = r[4].murid; p.pengajar = r[4].pengajar; p.pelamar = !!r[4].pelamar; p.wali = !!r[4].wali; p.kelas = r[4].kelas || []; t.kabar = r[4].kabar || 0; t.mengajar = r[4].mengajar; t.kursus = r[4].kelola; }
      if (r[5] != null) t.bayar = r[5];
      if (!putus) p.t = Date.now();
      var kini = Akun.get();
      if (kini && kini.id === p.u) try { localStorage.setItem(KUNCI, JSON.stringify(p)); } catch (e) {}
      window.dispatchEvent(new Event('pb-peran')); // for the menu of the course area
    });
  }
  // for the login form: the first page after it already has the right header, unless the server is slow
  window.PBPeranAmbil = function (ms) { return Promise.race([ambil(), new Promise(function (ok) { setTimeout(ok, ms || 1500); })]).catch(function () {}); };

  var a = Akun.get(), p = lama();
  if (!a || !a.server || p && p.u === a.id && Date.now() - (p.t || 0) < UMUR && !document.querySelector('[data-akun-segar], .kelola-page')) return;
  Akun.segar.then(function () { (window.requestIdleCallback || setTimeout)(function () { ambil().catch(function () {}); }); });
})();

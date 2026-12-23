// The learning record of a member: solved problems, how they went, bookmarks, private notes, days
// with practice, and the training plan. It works from a copy in this browser (pb.belajar) and
// sends changes to the account when there is a connection (functions belajar_* in
// supabase/skema.sql), so nothing waits for the server and nothing is lost offline.
//
// "Solved" already had a place, pb.solved, which several pages write by themselves. This file
// does not replace it: it compares pb.solved with its own copy and records what is new.
//
// Loaded on every page when site.yml has a server. PBBelajar is null for a visitor.
// Every change sends the event "pb-belajar" on document.
(function () {
  'use strict';
  var Akun = window.PBAkun, S = window.PBServer, H = window.PBHitung;
  var STORE = 'pb.belajar', SOLVED = 'pb.solved', JEDA = 600000;
  window.PBBelajar = null;
  if (!Akun || !H) return;

  function baca(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function tulis(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function kosong(u) { return { v: 1, u: u, soal: {}, hari: {}, lokal: {}, antre: {}, atur: { rencana: '', mulai: null, target: 3 }, aturAntre: false, tarik: 0 }; }

  var akun = Akun.get(), x = baca(STORE);
  if (!akun) {
    // logged out: bookmarks and notes are private, so they do not stay on a shared computer.
    // Only what the server does not have yet waits for the same person to come back.
    if (x && x.v === 1 && Object.keys(x.soal).length && !Object.keys(x.antre).length && !x.aturAntre && x.tarik) {
      var bersih = kosong(x.u);
      bersih.keluar = 1;
      tulis(STORE, bersih);
    }
    return;
  }

  var U = akun.id || akun.uh || akun.u || 'akun', server = !!(akun.server && S);
  if (!x || x.v !== 1 || x.u !== U) {
    // Another account was here before: its marks are not this member's. Marks made without any
    // account do go to the first one that logs in.
    if (x && x.v === 1) tulis(SOLVED, {});
    x = kosong(U);
  } else if (x.keluar) {
    delete x.keluar;
    x.baru = 1; // the copy is empty: marks in pb.solved are old ones, not solved just now
  }

  function kabar() { document.dispatchEvent(new Event('pb-belajar')); }
  function simpan() { tulis(STORE, x); }
  function kini() { return H.tgl(new Date()); }
  // merges fields into a problem (null removes one)
  function gabung(s, p) {
    ['d', 'w', 'r', 'b', 'c', 'z'].forEach(function (k) { if (k in p) { if (p[k]) s[k] = p[k]; else delete s[k]; } });
    return s;
  }
  function terap(id, p) {
    var s = gabung(x.soal[id] || {}, p);
    if (Object.keys(s).length) x.soal[id] = s; else delete x.soal[id];
    var a = x.antre[id] || (x.antre[id] = {});
    Object.keys(p).forEach(function (k) { a[k] = p[k]; });
    if (p.h) {
      var l = x.lokal[p.h] || (x.lokal[p.h] = {});
      if (p.d === 0 && !p.r) delete l[id]; else l[id] = 1;
    }
  }

  // what other scripts wrote in pb.solved since the last look
  function cocokkan(lama) {
    var solved = baca(SOLVED) || {}, ubah = false;
    Object.keys(solved).forEach(function (id) {
      if (!solved[id] || (x.soal[id] || {}).d) return;
      terap(id, lama ? { d: 1, w: 0 } : { d: 1, w: Date.now(), h: kini() });
      ubah = true;
    });
    if (!lama) Object.keys(x.soal).forEach(function (id) {
      if (!x.soal[id].d || solved[id]) return;
      var w = x.soal[id].w;
      terap(id, w && H.tgl(new Date(w)) === kini() ? { d: 0, w: 0, r: null, h: kini() } : { d: 0, w: 0, r: null });
      ubah = true;
    });
    if (ubah) simpan();
    return ubah;
  }
  function tulisSolved() {
    var s = {};
    Object.keys(x.soal).forEach(function (id) { if (x.soal[id].d) s[id] = 1; });
    tulis(SOLVED, s);
  }

  // ---------------------------------------------------------------- server
  // 'ok', 'tunggu' (changes to send), 'luring' (no connection), 'lama' (the database does not
  // have these functions yet), 'lokal' (an account by user name: this browser only)
  var status = server ? 'ok' : 'lokal', jalan = null;
  function gagal(e) { status = e.kode === 'net' || e.kode === 'ramai' ? 'luring' : e.status === 404 ? 'lama' : 'tunggu'; if (status === 'tunggu' && window.console) console.warn('belajar:', e.kode); }
  // the part of a sent change that is still the newest is done; a field changed meanwhile stays
  function terkirim(kirim, hari) {
    Object.keys(kirim).forEach(function (id) {
      var a = x.antre[id], k = kirim[id];
      if (!a) return;
      Object.keys(k).forEach(function (f) { if (a[f] === k[f]) delete a[f]; });
      if (!Object.keys(a).length) delete x.antre[id];
      if (k.h && x.lokal[k.h] && !(x.antre[id] && x.antre[id].h === k.h)) delete x.lokal[k.h][id];
    });
    Object.keys(x.lokal).forEach(function (h) { if (!Object.keys(x.lokal[h]).length) delete x.lokal[h]; });
    Object.keys(hari || {}).forEach(function (h) { x.hari[h] = hari[h]; });
  }
  function dorong(akhir) {
    var ids = Object.keys(x.antre).slice(0, 150);
    if (ids.length) {
      var kirim = {};
      ids.forEach(function (id) { kirim[id] = JSON.parse(JSON.stringify(x.antre[id])); });
      return S.rpc('belajar_simpan', { perubahan: kirim }, { akhir: akhir }).then(function (r) {
        terkirim(kirim, r && r.hari);
        simpan();
        return dorong();
      });
    }
    if (x.aturAntre) {
      var a = JSON.stringify(x.atur);
      return S.rpc('belajar_atur', { p: x.atur }, { akhir: akhir }).then(function () {
        if (JSON.stringify(x.atur) === a) { x.aturAntre = false; simpan(); }
      });
    }
    return Promise.resolve();
  }
  function tarik() {
    return S.rpc('belajar_saya').then(function (r) {
      cocokkan(false);
      x.soal = r.soal || {};
      x.hari = r.hari || {};
      if (r.atur && !x.aturAntre) x.atur = r.atur;
      // changes made while the answer was on its way are newer
      Object.keys(x.antre).forEach(function (id) {
        var s = gabung(x.soal[id] || {}, x.antre[id]);
        if (Object.keys(s).length) x.soal[id] = s; else delete x.soal[id];
      });
      x.tarik = Date.now();
      delete x.baru;
      simpan(); tulisSolved();
    });
  }
  // sends what waits, then (when asked or after a while) takes the newest from the account.
  // One tab at a time: the others see the result through localStorage.
  function sinkron(ambil) {
    if (!server) return Promise.resolve();
    if (jalan) return jalan;
    var kerja = function () { return dorong().then(function () { if (ambil || Date.now() - x.tarik > JEDA) return tarik(); }); };
    jalan = (navigator.locks ? navigator.locks.request(STORE, kerja) : kerja())
      .then(function () { status = 'ok'; }, gagal)
      .then(function () { jalan = null; kabar(); if (status === 'ok' && (Object.keys(x.antre).length || x.aturAntre)) nanti(); });
    return jalan;
  }
  var timer;
  function nanti() { if (!server) return; clearTimeout(timer); timer = setTimeout(function () { sinkron(false); }, 1200); }
  function berubah() { simpan(); kabar(); nanti(); }

  // ---------------------------------------------------------------- for the pages
  window.PBBelajar = {
    soal: function (id) { return x.soal[id] || {}; },
    semua: function () { return x.soal; },
    // counts per day; what the server has not confirmed yet is added
    hari: function () {
      var h = {};
      Object.keys(x.hari).forEach(function (k) { h[k] = x.hari[k]; });
      Object.keys(x.lokal).forEach(function (k) { h[k] = (h[k] || 0) + Object.keys(x.lokal[k]).length; });
      return h;
    },
    atur: function () { return { rencana: x.atur.rencana || '', mulai: x.atur.mulai || null, target: x.atur.target || 3 }; },
    ubahAtur: function (p) { Object.keys(p).forEach(function (k) { x.atur[k] = p[k]; }); x.aturAntre = true; berubah(); },
    // rasa: 3 alone, 2 with help, 1 could not do it (that is not "solved"), 0 takes it back
    nilai: function (id, rasa) {
      cocokkan(false);
      var s = x.soal[id] || {}, p = { r: rasa || null, d: rasa > 1 ? 1 : 0 };
      p.w = p.d ? s.w || Date.now() : 0;
      p.z = rasa === 1 ? Date.now() : 0;
      if (rasa) p.h = kini();
      else if (x.lokal[kini()] && x.lokal[kini()][id] || s.w && H.tgl(new Date(s.w)) === kini()) p.h = kini();
      terap(id, p);
      tulisSolved(); berubah();
    },
    tandai: function (id, ya) { terap(id, { b: ya ? Date.now() : null }); berubah(); },
    catat: function (id, teks) {
      teks = String(teks).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, 4000);
      if (teks !== ((x.soal[id] || {}).c || '')) { terap(id, { c: teks || null }); berubah(); }
    },
    status: function () { return status === 'ok' && (Object.keys(x.antre).length || x.aturAntre) ? 'tunggu' : status; },
    siap: function () { return !server || x.tarik > 0; },
    segar: function () { return sinkron(true); },
  };

  // ---------------------------------------------------------------- keep up with the page
  cocokkan(!x.tarik && !Object.keys(x.soal).length || !!x.baru);
  simpan();
  // a click or an answer may have marked a problem; the check of an answer takes a moment
  var lihat;
  function periksa() { clearTimeout(lihat); lihat = setTimeout(function () { if (cocokkan(false)) { kabar(); nanti(); } }, 250); }
  document.addEventListener('click', periksa);
  document.addEventListener('submit', periksa);
  window.addEventListener('storage', function (ev) {
    if (ev.key === STORE) { var y = baca(STORE); if (y && y.u === U) { x = y; kabar(); } }
  });
  // a page that comes back with the back button did not hear about changes meanwhile
  window.addEventListener('pageshow', function (ev) { var y = ev.persisted && baca(STORE); if (y && y.u === U && !y.keluar) { x = y; kabar(); } });
  window.addEventListener('pagehide', function () {
    if (!Akun.get()) return; // logged out just now
    cocokkan(false);
    if (server && !jalan && (Object.keys(x.antre).length || x.aturAntre)) dorong(true).catch(function () {});
  });
  window.addEventListener('online', function () { sinkron(false); });
  // after the page has settled; the learning pages and a new device ask at once
  var segera = !!document.querySelector('[data-belajar-segar]');
  if (server) setTimeout(function () { sinkron(segera); }, segera || !x.tarik ? 0 : 1500);
})();

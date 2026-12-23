// Connection to the server (Supabase; docs/server.md): login session and function calls.
// Loaded only when site.yml has a server. The key in PB_SERVER is the public one: what a caller
// may do is decided by the functions in supabase/skema.sql.
//
// The session is kept in this browser and renewed by itself. Only a clear "no" from the server
// ends it; a bad connection or a busy server never logs anyone out.
(function () {
  'use strict';
  var C = window.PB_SERVER, STORE = 'pb.sesi';
  var ingatan = null; // used when the browser refuses localStorage

  function sesi() { try { return JSON.parse(localStorage.getItem(STORE) || 'null') || ingatan; } catch (e) { return ingatan; } }
  function simpan(s) {
    ingatan = s;
    try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch (e) {}
  }
  // from an answer of the login server; the expiry uses this device's own clock
  function pakai(j) {
    simpan({ a: j.access_token, r: j.refresh_token, s: Date.now() + (j.expires_in || 3600) * 1000 });
    return j;
  }
  function galat(kode, net) { var e = new Error(kode); e.kode = kode; if (net) e.net = true; return e; }

  // Every call has a time limit: without one, a connection that hangs would keep the page (and,
  // while the login is renewed, every other tab) waiting. The limit counts until the answer
  // begins and grows with what is sent (photos); after that the answer gets a minute.
  var BATAS = 15000;
  // functions that answer everyone the same: sent without the login, so they never wait for it
  var UMUM = { kontes_daftar: 1 };

  // kode of an error: 'net', 'habis' (not logged in any more) or the server's own short code
  function minta(jalur, isi, opsi) {
    opsi = opsi || {};
    var kepala = { apikey: C.kunci, 'Content-Type': 'application/json' };
    if (opsi.token) kepala.Authorization = 'Bearer ' + opsi.token;
    var badan = JSON.stringify(isi || {}), henti = opsi.akhir ? null : new AbortController(), jam = 0;
    function tunggu(ms) { clearTimeout(jam); if (henti) jam = setTimeout(function () { henti.abort(); }, ms); }
    function putus() { clearTimeout(jam); throw galat('net', true); }
    tunggu(BATAS + badan.length / 8); // at least 8 KB/s
    return fetch(C.url + jalur, { method: opsi.cara || 'POST', headers: kepala, body: badan, keepalive: !!opsi.akhir, cache: 'no-store', signal: henti ? henti.signal : undefined })
      .then(function (r) {
        tunggu(60000);
        return r.text().then(function (t) { return { r: r, t: t }; });
      })
      .catch(putus)
      .then(function (x) {
        var r = x.r, t = x.t;
        clearTimeout(jam);
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) {}
        if (r.ok) return j;
        if (r.status >= 500) throw galat('net', true);
        var e = galat(r.status === 429 ? 'ramai' : (j && (j.error_code || j.message)) || String(r.status));
        e.status = r.status;
        throw e;
      });
  }

  // one renewal at a time, also across tabs: a refresh token works only once
  // (a tab that never lets go of the lock is not waited for longer than a renewal can take)
  function berkunci(f) {
    if (!navigator.locks) return f();
    var henti = new AbortController(), mulai = false;
    var jam = setTimeout(function () { henti.abort(); }, BATAS + 5000);
    return navigator.locks.request(STORE, { signal: henti.signal }, function () { mulai = true; clearTimeout(jam); return f(); })
      .catch(function (e) { if (mulai || e.name !== 'AbortError') throw e; return f(); });
  }
  var jalan = null;
  function perbarui(lama) {
    if (!jalan) {
      jalan = berkunci(function () {
        var s = sesi();
        if (!s) throw galat('habis');
        if (s.a !== lama) return s.a; // another tab did it
        return minta('/auth/v1/token?grant_type=refresh_token', { refresh_token: s.r }).then(function (j) { pakai(j); return j.access_token; }, function (e) {
          if (e.net || e.kode === 'ramai') throw e;
          simpan(null);
          throw galat('habis');
        });
      });
      var selesai = function () { jalan = null; };
      jalan.then(selesai, selesai);
    }
    return jalan;
  }
  function token() {
    var s = sesi();
    if (!s) return Promise.reject(galat('habis'));
    return s.s - Date.now() > 60000 ? Promise.resolve(s.a) : perbarui(s.a);
  }

  // a function of the database. opsi.akhir: the page is closing; opsi.tamu: works without login
  function rpc(nama, isi, opsi) {
    opsi = opsi || {};
    var jalur = '/rest/v1/rpc/' + nama;
    var kirim = function (t) { return minta(jalur, isi, { token: t, akhir: opsi.akhir }); };
    if (UMUM[nama] || opsi.tamu && !sesi()) return kirim(null);
    return token().then(function (t) {
      return kirim(t).catch(function (e) {
        if (e.status !== 401) throw e;
        return perbarui(t).then(kirim);
      });
    });
  }

  function halaman(nama) { return new URL((document.body.getAttribute('data-root') || '') + nama, location.href).href.split(/[?#]/)[0]; }

  window.PBServer = {
    STORE: STORE,
    ada: function () { return !!sesi(); },
    rpc: rpc,
    masuk: function (email, sandi) { return minta('/auth/v1/token?grant_type=password', { email: email.trim(), password: sandi }).then(pakai); },
    // true: logged in at once. false: the server wants the email address confirmed first
    daftar: function (email, sandi, data) {
      return minta('/auth/v1/signup?redirect_to=' + encodeURIComponent(halaman('konfirmasi.html')), { email: email.trim(), password: sandi, data: data }).then(function (j) {
        if (j && j.access_token) { pakai(j); return true; }
        // the login server does not say openly that an address has an account already
        var u = (j && j.user) || j;
        if (u && u.identities && !u.identities.length) throw galat('user_already_exists');
        return false;
      });
    },
    // is a new address confirmed by email? A setting of the Supabase project (Confirm email)
    konfirmasi: function () {
      return fetch(C.url + '/auth/v1/settings', { headers: { apikey: C.kunci } }).then(function (r) { return r.json(); }).then(function (j) { return j.mailer_autoconfirm === false; });
    },
    // jenis: 'signup' or 'recovery'; isi: { token_hash } from the link, or { email, token } with the code
    buktikan: function (jenis, isi) { return minta('/auth/v1/verify', Object.assign({ type: jenis }, isi)).then(pakai); },
    kirimUlang: function (email) { return minta('/auth/v1/resend?redirect_to=' + encodeURIComponent(halaman('konfirmasi.html')), { type: 'signup', email: email.trim() }); },
    keluar: function () {
      var s = sesi();
      simpan(null);
      return s ? minta('/auth/v1/logout?scope=local', {}, { token: s.a, akhir: true }).catch(function () {}) : Promise.resolve();
    },
    lupa: function (email) {
      return minta('/auth/v1/recover?redirect_to=' + encodeURIComponent(halaman('sandi.html')), { email: email.trim() });
    },
    // a link of an email comes back with a session, or an error, after the #
    dariTautan: function () {
      var h = new URLSearchParams(location.hash.slice(1));
      if (!h.get('access_token') || !h.get('refresh_token')) return h.get('error_code') || '';
      pakai({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: Number(h.get('expires_in')) });
      history.replaceState(null, '', location.pathname);
      return 'ok';
    },
    gantiSandi: function (sandi) { return token().then(function (t) { return minta('/auth/v1/user', { password: sandi }, { token: t, cara: 'PUT' }); }); },
  };
})();

// Login for every account (teachers and book buyers), shared by app.js and kelas.js.
//
// assets/akun.json has one entry per account: { u: sha256("teacher:" + name), salt, iter,
// iv, key }. The password gives, through PBKDF2, the key that opens `key`: a small JSON with
// the class (1 or 2), the content keys of that class (k1 = solutions, k2 = paid book
// content) and the name, school and email printed on downloaded PDFs. It is kept in this
// browser (localStorage) until the reader logs out. See scripts/lib/akun.js.
//
// Members of the server (server.js) log in with their email. Their name, class and keys come
// from the server and are kept in the same place and form, with server: 1 (kelas is missing
// for a member without the book), so the rest of the site treats both kinds alike.
(function () {
  'use strict';
  var ROOT = document.body.getAttribute('data-root') || '';
  var STORE = 'pb.akun';
  var enc = new TextEncoder(), dec = new TextDecoder();
  function fromB64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }

  // older builds kept the teacher key per tab: forget it
  try { sessionStorage.removeItem('pb.teacherKey'); sessionStorage.removeItem('pb.teacherName'); } catch (e) {}

  function get() {
    try { var a = JSON.parse(localStorage.getItem(STORE) || 'null'); return a && a.v === 2 ? a : null; } catch (e) { return null; }
  }
  function set(a) { try { if (a) localStorage.setItem(STORE, JSON.stringify(a)); else localStorage.removeItem(STORE); } catch (e) {} }

  function toB64(u) { var s = ''; u = new Uint8Array(u); for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }

  // the published entry of a login name (by its hash), or null
  function entryOf(uHash) {
    return fetch(ROOT + 'assets/akun.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) { var e = new Error('net'); e.net = true; throw e; }
      return r.json();
    }).then(function (list) { return list.filter(function (t) { return t.u === uHash; })[0] || null; });
  }
  // open an entry with the key derived from the password (raw bytes)
  function unwrap(entry, kekRaw) {
    return crypto.subtle.importKey('raw', kekRaw, 'AES-GCM', false, ['decrypt'])
      .then(function (kek) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(entry.iv) }, kek, fromB64(entry.key)); })
      .then(function (pt) { return JSON.parse(dec.decode(pt)); });
  }

  // name, class and keys of the logged-in member, fresh from the server
  function ambilAnggota() {
    return window.PBServer.rpc('akun_saya').then(function (b) {
      b.v = 2; b.server = 1; b.diambil = Date.now();
      set(b); keyCache = {};
      return b;
    });
  }
  function login(username, password) {
    if (window.PBServer && String(username).indexOf('@') > 0) {
      return window.PBServer.masuk(username, password).then(ambilAnggota).catch(function (e) {
        e.pesan = { invalid_credentials: 'Email atau kata sandi salah. Perhatikan huruf besar-kecil kata sandi.', email_not_confirmed: 'Email ini belum dikonfirmasi. Buka tautan di email pendaftaranmu dulu.', ramai: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.' }[e.kode] || 'Belum bisa masuk (' + e.kode + '). Coba lagi.';
        throw e;
      });
    }
    var name = String(username).trim().toLowerCase();
    var uHash;
    return crypto.subtle.digest('SHA-256', enc.encode('teacher:' + name)).then(hex).then(function (hh) {
      uHash = hh;
      return entryOf(uHash);
    }).then(function (entry) {
      if (!entry) throw new Error('bad');
      return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
        .then(function (base) {
          return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: fromB64(entry.salt), iterations: entry.iter, hash: 'SHA-256' }, base, 256);
        })
        .then(function (kekRaw) {
          return unwrap(entry, kekRaw).then(function (a) {
            // kept so that a rebuilt site (new content keys) re-opens the account by itself,
            // without asking for the password again (see refresh)
            a.uh = uHash; a.kek = toB64(kekRaw); a.salt = entry.salt;
            set(a); keyCache = {};
            return a;
          }, function () { throw new Error('bad'); });
        });
    });
  }

  function logout() {
    var a = get();
    set(null); keyCache = {};
    return a && a.server && window.PBServer ? window.PBServer.keluar() : Promise.resolve();
  }

  // 'k1' (solutions) or 'k2' (paid book content) as a CryptoKey, or null
  var keyCache = {};
  function key(which) {
    var a = get();
    if (!a || !a[which]) return Promise.resolve(null);
    if (!keyCache[which]) keyCache[which] = crypto.subtle.importKey('raw', fromB64(a[which]), 'AES-GCM', false, ['decrypt']);
    return keyCache[which];
  }

  // Take the newest keys of this account from assets/akun.json. Resolves to
  //   'new'   the site was rebuilt: new keys saved
  //   'same'  keys did not change (the page itself is from an older build, or offline)
  //   'gone'  the account no longer opens (password changed, account disabled)
  function refresh() {
    var a = get();
    if (!a) return Promise.resolve('gone');
    if (a.server) {
      if (!window.PBServer) return Promise.resolve('gone');
      return ambilAnggota().then(function (b) {
        return b.k1 !== a.k1 || b.k2 !== a.k2 || b.k3 !== a.k3 ? 'new' : 'same';
      }, function (e) { return e.kode === 'habis' || e.kode === 'masuk' ? 'gone' : 'same'; });
    }
    if (!a.kek || !a.uh) return Promise.resolve('gone'); // a login from before this version
    return entryOf(a.uh).then(function (entry) {
      if (!entry || entry.salt !== a.salt) return 'gone';
      return unwrap(entry, fromB64(a.kek)).then(function (b) {
        b.uh = a.uh; b.kek = a.kek; b.salt = a.salt;
        var changed = b.k1 !== a.k1 || b.k2 !== a.k2;
        set(b); keyCache = {};
        return changed ? 'new' : 'same';
      }, function () { return 'gone'; });
    }, function () { return 'same'; });
  }

  function notice(html) {
    if (document.querySelector('.akun-stale')) return;
    var n = document.createElement('div');
    n.className = 'akun-stale';
    n.setAttribute('role', 'status');
    n.innerHTML = html;
    document.body.appendChild(n);
  }

  // Content did not open with the saved keys. Usually the site was just rebuilt (each build
  // can make new content keys) and the browser holds either old keys or old copies of
  // the files. recover() takes the newest keys of this account; the caller then fetches
  // the files fresh and tries once more. Only an account that no longer opens (password
  // changed, account disabled) is logged out. Resolves true when a retry makes sense.
  var recoverRun = null;
  function recover() {
    if (!get()) return Promise.resolve(false);
    if (!recoverRun) recoverRun = refresh().then(function (r) {
      if (r !== 'gone') return true;
      logout();
      document.querySelectorAll('[data-teacher-badge]').forEach(function (b) { b.hidden = true; });
      document.querySelectorAll('[data-login-link]').forEach(function (b) { b.hidden = false; });
      notice('Sesi Anda berakhir (kata sandi diganti atau akun dinonaktifkan). <a href="' + ROOT + 'login.html?next=' + encodeURIComponent(location.pathname) + '">Masuk lagi</a>');
      return false;
    });
    return recoverRun;
  }
  // still failing after recover() and a fresh download: the site is in the middle of a deploy
  function stale() {
    notice('Situs sedang diperbarui. <a href="#" onclick="location.reload();return false">Muat ulang</a> dalam 1–2 menit.');
  }

  // A membership that was just switched on (or ran out) shows up without logging in again:
  // members ask the server once in a while, and always on the account and order pages.
  var segar = (function () {
    var a = get();
    if (!a || !a.server) return Promise.resolve();
    if (!document.querySelector('[data-akun-segar]') && Date.now() - (a.diambil || 0) < 900000) return Promise.resolve();
    return refresh().then(function (r) {
      if (r === 'new') location.reload();
      else if (r === 'gone') recover();
    });
  })();

  // { iv, ct, id } with AAD = id  ->  text
  function decryptText(k, payload) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(payload.iv), additionalData: enc.encode(payload.id) }, k, fromB64(payload.ct))
      .then(function (pt) { return dec.decode(pt); });
  }

  window.PBAkun = {
    STORE: STORE,
    get: get, login: login, ambilAnggota: ambilAnggota, segar: segar, logout: logout, key: key, stale: stale, recover: recover, refresh: refresh, decryptText: decryptText, fromB64: fromB64,
    kelas: function () { var a = get(); return a ? a.kelas || null : null; },
    // label for the header
    label: function () { var a = get(); return a ? (a.peran === 'guru' ? 'Guru' : a.kelas ? 'Kelas ' + a.kelas : 'Akun') : ''; },
  };
})();

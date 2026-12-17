// Login for every account (teachers and book buyers), shared by app.js and kelas.js.
//
// assets/akun.json has one entry per account: { u: sha256("teacher:" + name), salt, iter,
// iv, key }. The password gives, through PBKDF2, the key that opens `key`: a small JSON with
// the class (1 or 2), the content keys of that class (k1 = solutions, k2 = paid book
// content) and the name, school and email printed on downloaded PDFs. It is kept in this
// browser (localStorage) until the reader logs out. See scripts/lib/akun.js.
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

  function login(username, password) {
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

  function logout() { set(null); keyCache = {}; }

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

  // Content did not open with the saved keys. Usually the site was just rebuilt: take the
  // new keys and reload once. Only when the account itself no longer opens, log out.
  var staleRun = null;
  function stale() {
    if (!get()) return Promise.resolve();
    if (staleRun) return staleRun;
    staleRun = refresh().then(function (r) {
      if (r === 'new') {
        var last = 0;
        try { last = Number(sessionStorage.getItem('pb.reload') || 0); } catch (e) {}
        if (Date.now() - last > 60000) {
          try { sessionStorage.setItem('pb.reload', String(Date.now())); } catch (e) {}
          location.reload();
          return;
        }
      }
      if (r === 'gone') {
        logout();
        document.querySelectorAll('[data-teacher-badge]').forEach(function (b) { b.hidden = true; });
        document.querySelectorAll('[data-login-link]').forEach(function (b) { b.hidden = false; });
        notice('Sesi Anda berakhir (kata sandi diganti atau akun dinonaktifkan). <a href="' + ROOT + 'login.html?next=' + encodeURIComponent(location.pathname) + '">Masuk lagi</a>');
        return;
      }
      // keys are current, so this page is an older copy (the browser cache, or a deploy in progress)
      notice('Situs baru saja diperbarui. <a href="#" onclick="location.reload();return false">Muat ulang halaman</a> (kalau belum terbuka, tunggu 1–2 menit).');
    });
    return staleRun;
  }

  // { iv, ct, id } with AAD = id  ->  text
  function decryptText(k, payload) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(payload.iv), additionalData: enc.encode(payload.id) }, k, fromB64(payload.ct))
      .then(function (pt) { return dec.decode(pt); });
  }

  window.PBAkun = {
    get: get, login: login, logout: logout, key: key, stale: stale, refresh: refresh, decryptText: decryptText, fromB64: fromB64,
    kelas: function () { var a = get(); return a ? a.kelas : null; },
    // label for the header
    label: function () { var a = get(); return a ? (a.peran === 'guru' ? 'Guru' : 'Kelas ' + a.kelas) : ''; },
  };
})();

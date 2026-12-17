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

  function login(username, password) {
    var name = String(username).trim().toLowerCase();
    return Promise.all([
      fetch(ROOT + 'assets/akun.json', { cache: 'no-store' }).then(function (r) { return r.json(); }),
      crypto.subtle.digest('SHA-256', enc.encode('teacher:' + name)).then(hex),
    ]).then(function (x) {
      var entry = x[0].filter(function (t) { return t.u === x[1]; })[0];
      if (!entry) throw new Error('bad');
      return crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey'])
        .then(function (base) {
          return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: fromB64(entry.salt), iterations: entry.iter, hash: 'SHA-256' },
            base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        })
        .then(function (kek) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(entry.iv) }, kek, fromB64(entry.key)); })
        .then(function (pt) { var a = JSON.parse(dec.decode(pt)); set(a); return a; });
    });
  }

  function logout() { set(null); }

  // 'k1' (solutions) or 'k2' (paid book content) as a CryptoKey, or null
  var keyCache = {};
  function key(which) {
    var a = get();
    if (!a || !a[which]) return Promise.resolve(null);
    if (!keyCache[which]) keyCache[which] = crypto.subtle.importKey('raw', fromB64(a[which]), 'AES-GCM', false, ['decrypt']);
    return keyCache[which];
  }

  // a key that no longer opens the content (the site was rebuilt with new keys): log out
  function stale() {
    if (!get()) return;
    set(null);
    keyCache = {};
    var n = document.createElement('div');
    n.className = 'akun-stale';
    n.innerHTML = 'Sesi Anda sudah kedaluwarsa. <a href="' + ROOT + 'login.html">Masuk lagi</a>';
    document.body.appendChild(n);
  }

  // { iv, ct, id } with AAD = id  ->  text
  function decryptText(k, payload) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(payload.iv), additionalData: enc.encode(payload.id) }, k, fromB64(payload.ct))
      .then(function (pt) { return dec.decode(pt); });
  }

  window.PBAkun = {
    get: get, login: login, logout: logout, key: key, stale: stale, decryptText: decryptText, fromB64: fromB64,
    kelas: function () { var a = get(); return a ? a.kelas : null; },
    // label for the header
    label: function () { var a = get(); return a ? (a.peran === 'guru' ? 'Guru' : 'Kelas ' + a.kelas) : ''; },
  };
})();

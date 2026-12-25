// Langkah demi Langkah: may this reader open the premium weeks? (docs/langkah.md)
//
// The database decides (langkah_akses in supabase/langkah.sql) and gives the key of the encrypted weeks
// with its yes. The answer is kept in this browser for a quarter of an hour, so that the pages can draw
// at once; a yes without the key opens nothing. Accounts by user name (book buyers from before the
// server) carry the key in their account instead.
(function () {
  'use strict';
  var Akun = window.PBAkun, S = window.PBServer, STORE = 'pb.langkah', SEGAR = 900000;
  function akun() { return Akun && Akun.get(); }
  function simpanan() {
    var a = akun(), x = null;
    if (!a) return null;
    if (!a.server) return a.kl ? { boleh: true, lewat: 'buku', kunci: a.kl, t: Infinity } : null;
    try { x = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch (e) {}
    return x && x.u === a.id ? x : null;
  }
  var jalan = null;
  // -> { boleh, lewat, kunci, sebab }; sebab of a no: 'tamu', 'belum' (no class or book), 'luring', 'lama'
  // (the database does not have the function yet). paksa: ask again although the answer is fresh
  function akses(paksa) {
    var a = akun(), x = simpanan();
    if (!a) return Promise.resolve({ boleh: false, sebab: 'tamu' });
    if (x && !paksa && Date.now() - x.t < SEGAR) return Promise.resolve(x);
    if (!a.server) return Akun.refresh().then(function () { return simpanan() || { boleh: false, sebab: 'belum' }; });
    if (!S || !S.ada()) return Promise.resolve({ boleh: false, sebab: 'tamu' });
    if (!jalan) jalan = S.rpc('langkah_akses').then(function (r) {
      var b = { u: a.id, boleh: !!r.boleh, lewat: r.lewat || '', kunci: r.kunci || '', sebab: r.boleh ? '' : 'belum', t: Date.now() };
      try { localStorage.setItem(STORE, JSON.stringify(b)); } catch (e) {}
      return b;
    }, function (e) {
      // a yes from before still opens what was downloaded when the connection is bad
      if (e.kode === 'habis') return { boleh: false, sebab: 'tamu' };
      if (e.status === 404) return { boleh: false, sebab: 'lama' };
      return x && x.boleh ? x : { boleh: false, sebab: 'luring' };
    }).then(function (b) { jalan = null; return b; });
    return jalan;
  }
  function buka(kunciB64, isi) {
    return crypto.subtle.importKey('raw', Akun.fromB64(kunciB64), 'AES-GCM', false, ['decrypt'])
      .then(function (k) { return Akun.decryptText(k, isi); }).then(JSON.parse);
  }
  window.PBLangkah = { akses: akses, buka: buka, simpanan: simpanan };

  // the offer on the pages of the plans
  var belum = document.querySelector('[data-lk-belum]'), punya = document.querySelector('[data-lk-punya]');
  var LEWAT = { kelas: 'Semua minggu terbuka selama kelasmu berjalan.', buku: 'Semua minggu terbuka lewat keanggotaan bukumu.', pengajar: 'Semua minggu terbuka untukmu sebagai pengajar.', pengelola: 'Semua minggu terbuka untukmu sebagai pengelola.' };
  function lukis(b) {
    document.documentElement.classList.toggle('lk-terbuka', !!b.boleh);
    if (!belum) return;
    belum.hidden = !!b.boleh;
    punya.hidden = !b.boleh;
    punya.textContent = LEWAT[b.lewat] || '';
  }
  lukis(simpanan() || {});
  akses().then(function (b) { lukis(b); document.dispatchEvent(new Event('pb-langkah')); });
})();

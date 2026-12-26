// The text of the problems (docs/bot.md). It is published encrypted; the server gives the keys of the
// problems that somebody opens, so many a day (soal_buka in supabase/penjaga.sql).
//   PBSoal.buka(id, payload?)     -> { h, en, p, a }: statement, English, hints, hash of the answer
//   PBSoal.teks(id)               -> the statement as HTML, with addresses for this page
//   PBSoal.solusi(id, payload)    -> the solution as HTML, for members
//   PBSoal.pesan(error)           -> HTML that says why a problem did not open
//   PBSoal.siap                   resolves when the problems that stand in this page are filled in
// Ids that are asked for at about the same time go to the server together. Keys stay in this tab, so
// going back to a problem asks nothing. On a site without a server the text is in bank/<id>/soal.html.
(function () {
  'use strict';
  var Akun = window.PBAkun, S = window.PBServer, ROOT = document.body.getAttribute('data-root') || '', STORE = 'pb.soal', MAKS = 600;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function siapa() { var a = Akun.get(); return a ? String(a.id || a.u) : ''; }
  function galat(kode) { var e = new Error(kode); e.kode = kode; return e; }

  // ---------------------------------------------------------------- keys: { id: [statement, solution] }
  var kunci = {}, milik = siapa();
  try { var x = JSON.parse(sessionStorage.getItem(STORE) || 'null'); if (x && x.u === milik) kunci = x.k; else sessionStorage.removeItem(STORE); } catch (e) {}
  function simpan() {
    var ids = Object.keys(kunci);
    ids.slice(0, Math.max(0, ids.length - MAKS)).forEach(function (id) { delete kunci[id]; });
    try { sessionStorage.setItem(STORE, JSON.stringify({ u: milik, k: kunci })); } catch (e) {}
  }
  // the account of a teacher by user name has no login at the server; it carries the key of the bank
  function sendiri(kb, id) {
    function sha(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); }
    function hex(b) { return Array.prototype.map.call(new Uint8Array(b), function (y) { return ('0' + y.toString(16)).slice(-2); }).join(''); }
    return Promise.all(['soal', 'solusi'].map(function (j) {
      return sha(kb + ':' + j + ':' + id).then(function (b) { return sha(hex(b)); }).then(function (b) { return btoa(String.fromCharCode.apply(null, new Uint8Array(b))); });
    }));
  }

  var segar = null, antre = {}, jam = 0; // id -> { janji, ok, no }
  function kirim() {
    var semua = antre, ids = Object.keys(semua);
    antre = {}; jam = 0;
    for (var i = 0; i < ids.length; i += 100) (function (bagian) {
      S.rpc('soal_buka', { ids: bagian }, { tamu: true }).then(function (r) {
        bagian.forEach(function (id) {
          if (r.k[id]) { kunci[id] = r.k[id]; semua[id].ok(r.k[id]); } else semua[id].no(galat('jatah'));
        });
        simpan();
      }).catch(function (e) { bagian.forEach(function (id) { semua[id].no(e); }); });
    })(ids.slice(i, i + 100));
  }
  function ambilKunci(id, paksa) {
    if (siapa() !== milik) { milik = siapa(); kunci = {}; } // logged in or out in another tab
    var a = Akun.get();
    if (a && a.kb) return sendiri(a.kb, id);
    if (a && a.peran === 'guru' && !a.server && !segar) { segar = Akun.refresh(); } // a login from before this version
    if (a && a.peran === 'guru' && !a.server) return segar.then(function () { var b = Akun.get(); return b && b.kb ? sendiri(b.kb, id) : Promise.reject(galat('habis')); });
    if (paksa) delete kunci[id];
    if (kunci[id]) return Promise.resolve(kunci[id]);
    if (!antre[id]) {
      var t = antre[id] = {};
      t.janji = new Promise(function (ok, no) { t.ok = ok; t.no = no; });
      if (!jam) jam = setTimeout(kirim, 25);
    }
    return antre[id].janji;
  }

  // ---------------------------------------------------------------- opening
  function buka1(k, aad, isi) {
    if (!k) return Promise.reject(galat('masuk'));
    return crypto.subtle.importKey('raw', Akun.fromB64(k), 'AES-GCM', false, ['decrypt'])
      .then(function (c) { return Akun.decryptText(c, { iv: isi.iv, ct: isi.ct, z: isi.z, id: aad }); });
  }
  // a key that does not fit is from before the last change of the keys: ask once more
  function bukaDengan(id, ke, aad, isi) {
    return ambilKunci(id).then(function (k) {
      return buka1(k[ke], aad, isi).catch(function (e) {
        if (e.kode) throw e;
        return ambilKunci(id, true).then(function (l) { return buka1(l[ke], aad, isi); });
      });
    });
  }
  var muatan = {}, hasil = {};
  function berkas(id) {
    return fetch(ROOT + 'bank/' + encodeURIComponent(id) + '/soal.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw galat(r.status === 404 ? 'hilang' : 'net'); return r.json(); });
  }
  function terbuka(id) { // a site without a server; the file is written for bank/index.html, where ../ is the root
    return fetch(ROOT + 'bank/' + encodeURIComponent(id) + '/soal.html').then(function (r) { if (!r.ok) throw galat('net'); return r.text(); })
      .then(function (t) { return { h: t.replace(/(src|href)="\.\.\//g, '$1="' + ROOT) }; });
  }
  function buka(id, isi) {
    if (!S) return hasil[id] || (hasil[id] = terbuka(id));
    if (hasil[id]) return hasil[id];
    isi = isi || muatan[id];
    hasil[id] = (isi ? Promise.resolve(isi) : berkas(id)).then(function (y) { return bukaDengan(id, 0, 'soal:' + id, y); })
      .then(function (t) { return JSON.parse(t.replace(/\{\{ROOT\}\}/g, ROOT)); });
    hasil[id].catch(function () { delete hasil[id]; });
    return hasil[id];
  }
  function solusi(id, isi) {
    return bukaDengan(id, 1, 'solusi:' + id, isi).then(function (t) { return t.replace(/\{\{ROOT\}\}/g, ROOT); });
  }

  function pesan(e) {
    var ke = Akun.sini(), kode = e && e.kode;
    if (kode === 'jatah' && !Akun.get()) return '<p class="soal-kunci"><strong>Soal ini terbuka untuk anggota.</strong> Tanpa akun, jumlah soal yang bisa dibuka setiap hari dibatasi. <a href="' + ROOT + 'daftar.html' + esc(ke) + '">Daftar gratis</a> atau <a href="' + ROOT + 'login.html' + esc(ke) + '">masuk</a>.</p>';
    if (kode === 'jatah') return '<p class="soal-kunci"><strong>Batas soal hari ini sudah tercapai.</strong> Kamu bisa membuka soal baru lagi besok. Soal yang sudah kamu buka hari ini tetap terbuka.</p>';
    if (kode === 'PGRST202') return '<p class="soal-kunci">Soal sedang disiapkan. Coba lagi nanti.</p>';
    if (kode === 'mesin') return '<p class="soal-kunci">Peramban ini tidak dikenali. Buka situs ini dengan Chrome, Safari, Firefox, atau Edge.</p>';
    if (kode === 'habis') return '<p class="soal-kunci">Sesimu berakhir. <a href="' + ROOT + 'login.html' + esc(ke) + '">Masuk lagi</a>.</p>';
    if (kode === 'hilang') return '<p class="soal-kunci">Soal ini tidak ditemukan.</p>';
    return '<p class="soal-kunci">Soal belum bisa dimuat. Periksa koneksimu, lalu muat ulang halaman ini.</p>';
  }

  // ---------------------------------------------------------------- the problems that stand in this page
  function isiHalaman() {
    var tempat = {};
    document.querySelectorAll('script[data-soal-muatan]').forEach(function (s) { muatan[s.getAttribute('data-soal-muatan')] = JSON.parse(s.textContent); });
    document.querySelectorAll('[data-soal-isi], [data-soal-ptk]').forEach(function (k) { var id = k.getAttribute('data-soal'); (tempat[id] = tempat[id] || []).push(k); });
    return Promise.all(Object.keys(tempat).map(function (id) {
      return buka(id).then(function (x) {
        tempat[id].forEach(function (k) {
          var n = k.getAttribute('data-soal-ptk');
          k.innerHTML = (n === null ? x[k.getAttribute('data-soal-isi')] : (x.p || [])[n]) || '';
          if (window.PBTikz && window.PBTikz.render) window.PBTikz.render(k);
        });
      }, function (e) {
        tempat[id].forEach(function (k) { k.innerHTML = k.hasAttribute('data-soal-isi') ? pesan(e) : ''; });
      });
    }));
  }

  window.PBSoal = {
    buka: buka, teks: function (id) { return buka(id).then(function (x) { return x.h; }); }, solusi: solusi, pesan: pesan,
    siap: isiHalaman(),
  };
})();

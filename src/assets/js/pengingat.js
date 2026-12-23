// Email reminders (docs/diskusi.md): the choice on the account page, and berhenti.html, which the
// link in every email opens without login.
(function () {
  'use strict';
  var S = window.PBServer;
  if (!S) return;
  function $(s, r) { return (r || document).querySelector(s); }
  function pesan(e) {
    return { net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', habis: 'Sesimu berakhir. Masuk lagi.', masuk: 'Sesimu berakhir. Masuk lagi.', PGRST202: 'Pengingat belum aktif.',
      tautan: 'Tautan ini tidak dikenal. Buka lagi dari email terbaru, atau ubah pilihanmu di halaman Akun.' }[e.kode] || 'Belum berhasil (' + (e.kode || e.message) + '). Coba lagi.';
  }

  var f = $('[data-pengingat]'), akun = window.PBAkun && window.PBAkun.get();
  if (f && akun && akun.server && S.ada()) (function () {
    var kabar = $('[data-kabar]', f), tombol = $('button[type=submit]', f);
    function bilang(t, k) { kabar.className = 'login-msg' + (k ? ' ' + k : ''); kabar.textContent = t; }
    if (location.hash === '#pengingat') { f.parentNode.open = true; f.parentNode.scrollIntoView(); }
    S.rpc('surel_saya').then(function (d) {
      $('[data-pg-email]', f).textContent = d.email;
      f.elements.harian.checked = d.harian; f.elements.kontes.checked = d.kontes;
      tombol.disabled = false;
    }).catch(function (e) { bilang(pesan(e), 'no'); });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      tombol.disabled = true; bilang('Menyimpan…');
      S.rpc('surel_atur', { harian: f.elements.harian.checked, kontes: f.elements.kontes.checked }).then(function () {
        bilang(f.elements.harian.checked || f.elements.kontes.checked ? 'Tersimpan. Email pertama datang pada soal harian atau kontes berikutnya.' : 'Tersimpan. Kamu tidak akan menerima pengingat.', 'ok');
      }).catch(function (e) { bilang(pesan(e), 'no'); }).then(function () { tombol.disabled = false; });
    });
  })();

  // Nothing is switched off by opening the page: mail programs open links by themselves to check them.
  var b = $('[data-berhenti]');
  if (b) (function () {
    var q = new URLSearchParams(location.search), kode = q.get('t') || '', jenis = q.get('j'), NAMA = { harian: 'soal harian', kontes: 'kontes' };
    var kabar = $('[data-kabar]', b), pilihan = $('[data-pilihan]', b);
    function tampil(d, sudah) {
      var ikut = ['harian', 'kontes'].filter(function (j) { return d[j]; });
      kabar.className = 'login-msg' + (sudah ? ' ok' : '');
      kabar.textContent = (sudah ? 'Tersimpan. ' : '') + (ikut.length ? d.email + ' menerima pengingat ' + ikut.map(function (j) { return NAMA[j]; }).join(' dan ') + '.' : d.email + ' tidak menerima pengingat apa pun.');
      if (ikut.indexOf(jenis) > 0) ikut.reverse(); // the kind of email that they came from goes first
      pilihan.replaceChildren.apply(pilihan, ikut.concat(ikut.length > 1 ? ['semua'] : []).map(function (j, i) {
        var t = document.createElement('button');
        t.type = 'button'; t.className = i ? 'btn btn-ghost' : 'btn';
        t.textContent = j === 'semua' ? 'Berhenti dari semuanya' : 'Berhenti dari pengingat ' + NAMA[j];
        t.addEventListener('click', function () { minta(j); });
        return t;
      }));
    }
    function minta(pilih) {
      Array.prototype.forEach.call(pilihan.children, function (x) { x.disabled = true; });
      S.rpc('surel_berhenti', { kode: kode, pilih: pilih }, { tamu: true }).then(function (d) { tampil(d, pilih !== 'lihat'); }).catch(function (e) {
        kabar.className = 'login-msg no'; kabar.textContent = pesan(e);
        Array.prototype.forEach.call(pilihan.children, function (x) { x.disabled = false; });
      });
    }
    minta('lihat');
  })();
})();

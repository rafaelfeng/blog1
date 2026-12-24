// "Periksa perangkatmu" on the page of a contest: can answers be kept, does the site answer, is the clock
// right, is this browser logged in. Nothing is sent; the clock is compared with the date of this page's
// own server. The official time always comes from the server of the contest (kontes.js).
(function () {
  'use strict';
  var kotak = document.querySelector('[data-siap]');
  if (!kotak) return;
  var tombol = kotak.querySelector('button'), daftar = kotak.querySelector('ul');
  function hasil(ok, teks) { var x = document.createElement('li'); x.setAttribute('data-ok', ok ? '1' : '0'); x.textContent = teks; daftar.appendChild(x); }
  tombol.addEventListener('click', function () {
    tombol.disabled = true; daftar.replaceChildren();
    var simpan = false, akun = window.PBAkun && window.PBAkun.get(), t = Date.now();
    try { localStorage.setItem('pb.siap', '1'); simpan = localStorage.getItem('pb.siap') === '1'; localStorage.removeItem('pb.siap'); } catch (e) {}
    hasil(simpan, simpan ? 'Jawaban bisa disimpan di perangkat ini.' : 'Penyimpanan browser dimatikan. Matikan mode privat atau pakai browser lain.');
    hasil(!!akun, akun ? 'Kamu sudah masuk.' : 'Kamu belum masuk. Kontes resmi memerlukan akun.');
    fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      var lama = Date.now() - t, d = Date.parse(r.headers.get('date')), beda = d ? Math.round((d + 500 - (t + lama / 2)) / 1000) : 0;
      hasil(lama < 3000, 'Koneksi ' + (lama < 3000 ? 'baik' : 'lambat') + ', jawaban datang dalam ' + (lama < 1000 ? 'kurang dari 1' : Math.round(lama / 1000)) + ' detik.');
      hasil(Math.abs(beda) < 60, Math.abs(beda) < 60 ? 'Jam perangkatmu tepat.' : 'Jam perangkatmu ' + (beda > 0 ? 'terlambat ' : 'terlalu cepat ') + Math.round(Math.abs(beda) / 60) + ' menit. Hitungan waktu kontes mengikuti server.');
    }, function () { hasil(false, 'Situs tidak terjangkau. Periksa koneksimu.'); }).then(function () { tombol.disabled = false; tombol.textContent = 'Periksa lagi'; });
  });
})();

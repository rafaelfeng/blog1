// koreksi.html: the marking queue of correctors. A corrector sees only the essays of the contests
// and problems given to them, without names (supabase/skema.sql checks it, not this page).
(function () {
  'use strict';
  var A = window.KontesAlat, akar = document.querySelector('[data-koreksi]'), el = A.el;
  if (!akar || !window.PBServer) return;
  if (!window.PBServer.ada()) { location.replace('login.html?next=' + encodeURIComponent(location.pathname + location.search)); return; }
  function ganti(isi) { akar.replaceChildren.apply(akar, isi.filter(Boolean)); }
  function galat(e, lagi) {
    ganti([el('div', [el('strong', A.pesan(e)), el('p', [A.tombol('Coba lagi', lagi), el('a', 'Semua kontes', { 'class': 'btn btn-ghost', href: location.pathname })], { 'class': 'akun-actions' })], { 'class': 'ka-kosong', role: 'alert' })]);
  }
  function keterangan(k) {
    if (k.status === 'menunggu') return Date.now() < k.selesai ? 'Lembar jawaban terbuka setelah kontes ditutup, ' + A.jamPendek(k.selesai) + ' WIB.' : 'Menunggu waktu unggah foto peserta habis.';
    if (k.diumumkan) return 'Hasil sudah diumumkan, jadi nilainya terkunci.';
    return k.jumlah - k.dinilai ? k.jumlah - k.dinilai + ' lembar belum dinilai. Hasil dijadwalkan ' + A.jamPendek(k.hasil) + ' WIB.' : 'Semua lembar bagianmu sudah dinilai.';
  }
  function daftar() {
    ganti([el('p', 'Memuat…', { 'class': 'ka-muat', role: 'status' })]);
    A.rpc('kontes_periksa').then(function (d) {
      if (!d.length) { ganti([el('div', [el('strong', 'Belum ada kontes yang harus kamu koreksi.'), el('p', 'Pengelola kontes menambahkanmu lewat email akunmu. Setelah itu kontesnya muncul di sini.')], { 'class': 'ka-kosong' })]); return; }
      ganti([el('p', 'Peserta ditampilkan sebagai nomor, tanpa nama. Kamu hanya melihat soal yang diberikan kepadamu.', { 'class': 'muted' }),
        el('ul', d.map(function (k) {
          var buka = k.status !== 'menunggu';
          return el('li', [el('div', [el('p', A.pilKoreksi(k.status)), el('h2', k.nama), el('p', (k.soal ? 'Soal ' + k.soal.join(', ') : 'Semua soal uraian') + (k.saya ? ' · ' + k.saya + ' lembar kamu nilai' : ''), { 'class': 'muted' }), el('p', keterangan(k))]),
            el('div', [el('strong', k.dinilai + ' / ' + k.jumlah, { 'class': 'ka-angka' }), A.maju(k.dinilai, k.jumlah, 'Lembar dinilai'),
              buka ? el('a', k.diumumkan ? 'Lihat lembar' : k.jumlah > k.dinilai ? 'Mulai mengoreksi' : 'Periksa ulang', { 'class': 'btn' + (k.jumlah > k.dinilai ? '' : ' btn-ghost'), href: '?k=' + encodeURIComponent(k.slug), onclick: function (ev) { if (ev.ctrlKey || ev.metaKey) return; ev.preventDefault(); history.pushState(null, '', '?k=' + encodeURIComponent(k.slug)); buka_(); } }) : ''], { 'class': 'ka-kor-kanan' })]);
        }), { 'class': 'ka-kor-daftar' })]);
    }, function (e) { galat(e, daftar); });
  }
  function koreksi(slug) {
    ganti([el('p', 'Memuat lembar jawaban…', { 'class': 'ka-muat', role: 'status' })]);
    A.rpc('kelola_uraian', { slug: slug }).then(function (d) {
      var tempat = el('div');
      ganti([el('p', el('a', '‹ Semua kontes', { href: location.pathname, onclick: function (ev) { ev.preventDefault(); history.pushState(null, '', location.pathname); buka_(); } })), el('h2', d.nama),
        d.menunggu ? el('p', d.menunggu + ' peserta masih punya waktu mengunggah. Lembarnya muncul setelah itu; muat ulang halaman ini nanti.', { 'class': 'ka-info' }) : '', tempat]);
      A.meja(slug, d, tempat);
    }, function (e) { galat(e, function () { koreksi(slug); }); });
  }
  function buka_() { var s = new URLSearchParams(location.search).get('k'); if (s) koreksi(s); else daftar(); window.scrollTo(0, 0); }
  window.addEventListener('popstate', buka_);
  buka_();
})();

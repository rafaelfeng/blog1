// kursus/index.html: the open classes and enrollment. Until the database has a class (or when it cannot
// be reached) the page stays as the build made it (scripts/lib/kursus-templates.js).
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kursus-daftar]');
  if (!K || !akar) return;
  var A = K.A, el = A.el, S = window.PBServer;
  function sisa(k) { return k.kuota ? Math.max(0, k.kuota - k.terisi) : Infinity; }
  function kartu(k) {
    var n = sisa(k), aksi = k.saya === 'aktif' ? el('a', 'Buka kelas', { 'class': 'btn', href: 'ruang.html?k=' + k.slug })
      : k.saya === 'menunggu' ? el('a', 'Lihat pendaftaranmu', { 'class': 'btn btn-ghost', href: 'saya.html' })
        : k.status !== 'buka' ? el('p', 'Pendaftaran ditutup', { 'class': 'ku-status' }) : n < 1 ? el('p', 'Kelas penuh', { 'class': 'ku-status' })
          : S.ada() ? A.tombol('Daftar kelas ini', function () { daftar(k); }) : el('a', 'Masuk untuk mendaftar', { 'class': 'btn', href: '../login.html?next=' + encodeURIComponent(location.pathname) });
    var fakta = [['Jadwal', k.jadwal], ['Mulai', k.mulai && K.tglIso(k.mulai) + (k.selesai ? ' sampai ' + K.tglIso(k.selesai) : '')], ['Pengajar', k.pengajar.map(function (g) { return g.nama; }).join(', ')], ['Sisa tempat', k.status === 'buka' && k.kuota ? (n ? n + ' dari ' + k.kuota : '') : '']];
    return el('li', [el('p', [K.pil(K.JENIS[k.jenis], k.jenis), k.jenjang ? K.pil(k.jenjang) : ''], { 'class': 'ks-pil-baris' }), el('h2', k.nama), k.ket ? K.paragraf(k.ket) : '',
      el('dl', fakta.filter(function (f) { return f[1]; }).map(function (f) { return el('div', [el('dt', f[0]), el('dd', f[1])]); }), { 'class': 'ks-fakta' }),
      k.pengajar.some(function (g) { return g.bio; }) ? el('details', [el('summary', 'Tentang pengajar'), k.pengajar.filter(function (g) { return g.bio; }).map(function (g) { return K.paragraf([el('strong', g.nama + ' '), g.bio]); }) ].flat()) : '',
      el('p', K.harga(k), { 'class': 'ks-harga' }), aksi]);
  }
  function daftar(k) {
    var pesan = A.isian('Ceritakan sedikit tentang dirimu', { rows: 4, maxlength: 600, placeholder: 'Pengalaman olimpiade, target, atau hal yang ingin ditanyakan' }, 'Boleh kosong. Dibaca pengelola dan pengajarmu.'), jadi;
    A.dialog('Daftar ' + k.nama, [el('p', K.harga(k) + '. ' + (k.harga ? 'Tempatmu dibuka setelah pembayaran diperiksa.' : 'Tempatmu dibuka setelah pendaftaran diperiksa.')), pesan], 'Kirim pendaftaran', function () {
      return K.rpc('kursus_ikut', { kode: k.slug, p: { pesan: pesan.masukan.value } }).then(function (d) { jadi = d; });
    }).then(function (ya) { if (ya) location.href = 'saya.html#daftar-' + jadi.no; });
  }
  K.rpc('kursus_daftar', {}, { tamu: true }).then(function (d) {
    if (!d.length) return;
    akar.replaceChildren.apply(akar, d.map(kartu));
    A.$all('[data-kursus-kosong]').forEach(function (x) { x.hidden = true; });
    A.$all('[data-kursus-ada]').forEach(function (x) { x.hidden = false; });
  }).catch(function () {}); // the built page is right for "nothing yet"
})();

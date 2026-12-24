// kursus/index.html: the open classes; kursus/kelas.html?k=: one class with its syllabus; enrollment
// from both. Until the database has a class (or when it cannot be reached) the list says what the
// build wrote (scripts/lib/kursus-templates.js).
(function () {
  'use strict';
  var K = window.Kursus, daftar = document.querySelector('[data-kursus-daftar]'), satu = document.querySelector('[data-kursus-info]');
  if (!K || !(daftar || satu)) return;
  var A = K.A, el = A.el, S = window.PBServer, SUDUT = { SD: 30, SMP: 60, SMA: 90 };
  function sisa(k) { return k.kuota ? Math.max(0, k.kuota - k.terisi) : Infinity; }
  // the angle of a school level, as in scripts/lib/kursus-templates.js
  function derajat(j) {
    var t = (SUDUT[j] || 45) * Math.PI / 180, x = function (r) { return (14 + r * Math.cos(t)).toFixed(1); }, y = function (r) { return (92 - r * Math.sin(t)).toFixed(1); }, w = el('div');
    window.PBAman.isi(w, '<svg class="ld-derajat" viewBox="0 0 124 104" width="124" height="104" aria-hidden="true"><path class="j" d="M14 92L74 92A60 60 0 0 0 ' + x(60) + ' ' + y(60) + 'Z"/><path d="M' + x(82) + ' ' + y(82) + 'L14 92H110"/></svg>');
    return w;
  }
  function ikut(k) {
    var pesan = A.isian('Ceritakan sedikit tentang dirimu', { rows: 4, maxlength: 600, placeholder: 'Pengalaman olimpiade, target, atau hal yang ingin ditanyakan' }, 'Boleh kosong. Dibaca pengelola dan pengajarmu.'), jadi;
    A.dialog('Daftar ' + k.nama, [el('p', K.harga(k) + '. ' + (k.harga ? 'Tempatmu dibuka setelah pembayaran diperiksa.' : 'Tempatmu dibuka setelah pendaftaran diperiksa.')), pesan], 'Kirim pendaftaran', function () {
      return K.rpc('kursus_ikut', { kode: k.slug, p: { pesan: pesan.masukan.value } }).then(function (d) { jadi = d; });
    }).then(function (ya) { if (ya) location.href = 'saya.html#daftar-' + jadi.no; });
  }
  function aksi(k) {
    if (k.saya === 'aktif') return el('a', 'Masuk ke kelas', { 'class': 'btn', href: 'ruang.html?k=' + k.slug });
    if (k.saya === 'menunggu') return el('a', 'Lihat pendaftaranmu', { 'class': 'btn btn-ghost', href: 'saya.html' });
    if (k.status !== 'buka') return el('small', 'Pendaftaran ditutup');
    if (sisa(k) < 1) return el('small', 'Kelas penuh');
    return S.ada() ? A.tombol('Daftar kelas ini', function () { ikut(k); }) : el('a', 'Masuk untuk mendaftar', { 'class': 'btn', href: '../login.html?next=' + encodeURIComponent(location.pathname + location.search) });
  }
  function tempat(k) { var n = sisa(k); return k.status !== 'buka' || !k.kuota ? '' : n ? 'Sisa ' + n + ' dari ' + k.kuota + ' tempat' : ''; }
  function tanggal(k) { return k.mulai ? 'Mulai ' + K.tglIso(k.mulai) + (k.selesai ? ' sampai ' + K.tglIso(k.selesai) : '') : ''; }
  function guru(k) { return k.pengajar.map(function (g) { return g.nama; }).join(', '); }

  // ---------------------------------------------------------------- the list
  function baris(k) {
    var href = 'kelas.html?k=' + k.slug;
    return el('li', [derajat(k.jenjang), el('div', [el('h3', el('a', k.nama, { href: href })), k.ket ? el('p', k.ket.length > 170 ? k.ket.slice(0, 168).replace(/\s+\S*$/, '') + '…' : k.ket) : '',
      el('p', [k.jenjang, K.JENIS[k.jenis], k.jadwal, guru(k) && 'bersama ' + guru(k)].filter(Boolean).join(', '), { 'class': 'rk-fakta' })]),
    el('div', [el('strong', K.harga(k)), tempat(k) ? el('small', tempat(k)) : tanggal(k) ? el('small', tanggal(k)) : '', el('a', 'Lihat kelas', { 'class': 'btn' + (k.saya === 'aktif' ? ' btn-ghost' : ''), href: href, 'aria-label': 'Lihat kelas ' + k.nama })], { 'class': 'rk-harga' })]);
  }
  function buka(ada) { A.$('[data-kursus-muat]').hidden = true; A.$('[data-kursus-kosong]').hidden = ada; A.$('[data-kursus-ada]').hidden = !ada; }
  if (daftar) K.rpc('kursus_daftar', {}, { tamu: true }).then(function (d) {
    if (!d.length) return buka(false);
    var ada = ['SD', 'SMP', 'SMA'].filter(function (j) { return d.some(function (k) { return k.jenjang === j; }); }), fokus = window.PBFokus && window.PBFokus.get().j;
    function lukis(j) { daftar.replaceChildren.apply(daftar, d.filter(function (k) { return !j || !k.jenjang || k.jenjang === j; }).map(baris)); }
    // the school level that the reader chose for the whole site
    var j0 = ada.length > 1 && ada.indexOf(fokus) >= 0 ? fokus : '';
    if (ada.length > 1) A.$('[data-kursus-saring]').replaceChildren.apply(A.$('[data-kursus-saring]'), Array.prototype.slice.call(K.saring([['', 'Semua']].concat(ada.map(function (j) { return [j, j]; })), j0, lukis, 'Jenjang').childNodes));
    lukis(j0); buka(true);
  }).catch(function () { buka(false); });

  // ---------------------------------------------------------------- one class
  // before the new kursus.sql is run, the list still has enough of a class to enroll
  function satuKelas() {
    var kode = K.param('k');
    return K.rpc('kursus_info', { kode: kode }, { tamu: true }).catch(function (e) {
      if (!/PGRST202|schema cache/.test(e.kode + e.message)) throw e;
      return K.rpc('kursus_daftar', {}, { tamu: true }).then(function (d) { var k = d.filter(function (x) { return x.slug === kode; })[0]; if (!k) throw e; return Object.assign({ bab: [], sesi: [], untuk: '', capaian: '' }, k); });
    });
  }
  if (satu) satuKelas().then(function (k) {
    K.judul(k.nama);
    var fakta = [['Jenjang', k.jenjang || 'Semua jenjang'], ['Bentuk', 'Kelas ' + K.JENIS[k.jenis].toLowerCase()], ['Jadwal', k.jadwal], ['Tanggal', tanggal(k).replace(/^Mulai /, '')], ['Tempat', tempat(k)]];
    function bagian(judul, isi) { return el('section', [el('h2', judul)].concat(isi)); }
    var bio = k.pengajar.filter(function (g) { return g.bio; });
    satu.replaceChildren(el('div', [el('div', [el('p', el('a', 'Semua kelas', { href: 'index.html#kelas' })), el('h1', k.nama), k.ket ? K.paragraf(k.ket, 'lead') : '',
      k.untuk ? bagian('Cocok untuk', K.paragraf(k.untuk)) : '',
      k.capaian ? bagian('Setelah kelas ini kamu bisa', el('ul', k.capaian.split('\n').filter(Boolean).map(function (x) { return el('li', x); }), { 'class': 'rk-capaian' })) : '',
      k.bab.length ? bagian('Silabus', el('ol', k.bab.map(function (b) { return el('li', [el('h3', b.judul), b.ket ? el('p', b.ket) : '', b.sesi ? el('p', b.sesi + ' pertemuan', { 'class': 'muted' }) : '']); }), { 'class': 'rk-silabus' })) : '',
      k.pengajar.length ? bagian('Pengajar', bio.length ? bio.map(function (g) { return K.paragraf([el('strong', g.nama + '. '), g.bio]); }).concat(k.pengajar.length > bio.length ? el('p', 'Juga ' + k.pengajar.filter(function (g) { return !g.bio; }).map(function (g) { return g.nama; }).join(', ') + '.') : '') : el('p', guru(k))) : '',
      k.sesi.length ? bagian('Pertemuan terdekat', el('ul', k.sesi.map(function (s) { return el('li', [el('div', [el('strong', K.tanggal(s.mulai)), s.judul ? el('span', s.judul, { 'class': 'muted' }) : '']), el('span', K.rentang(s))]); }), { 'class': 'ks-baris' })) : '']),
    el('aside', [el('strong', K.harga(k)), el('dl', fakta.filter(function (f) { return f[1]; }).map(function (f) { return el('div', [el('dt', f[0]), el('dd', f[1])]); })), aksi(k)], { 'aria-label': 'Harga dan pendaftaran' })], { 'class': 'rk-satu' }));
  }).catch(function (e) {
    satu.replaceChildren(el('div', K.kosong(/PGRST202|schema cache/.test(e.kode + e.message) ? 'Halaman kelas belum tersedia' : e.message === 'tidak ada' ? 'Kelas ini tidak ada di daftar' : 'Kelas belum bisa dimuat', e.message === 'tidak ada' ? 'Mungkin sudah selesai, atau kelas privat.' : A.pesan(e), el('a', 'Lihat semua kelas', { 'class': 'btn', href: 'index.html#kelas' })), { style: 'padding-top:40px' }));
  });
})();

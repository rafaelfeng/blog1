// kelola-bayar.html: every payment of the site in one place (docs/pembayaran.md). A manager compares the
// proof with the bank account and accepts or refuses it, or writes down one that came by WhatsApp.
(function () {
  'use strict';
  var K = window.Kursus, B = window.PBBayar, akar = document.querySelector('[data-kelola-bayar]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, d = null, saring = 'menunggu', jenis = '', kata = '';
  var JENIS = { buku: 'Buku', daftar: 'Pendaftaran kelas', tagihan: 'Tagihan kelas', kontes: 'Kontes', sewa: 'Sewa ruang', lain: 'Lainnya' }, CARA = { unggah: 'Bukti di situs', wa: 'Lewat WhatsApp', lama: 'Sebelum pencatatan' };
  var LANJUT = { buku: 'Bukunya langsung terbuka di akun pembeli.', daftar: 'Murid langsung masuk ke kelasnya.', tagihan: 'Tagihannya menjadi lunas.', sewa: 'Setelah ini, setujui atau perpanjang ruangnya di halaman Penyewa.' };
  var PESAN = { catatan: 'Tulis siapa yang mengonfirmasi dan kapan, misalnya "WA dari ibu Ani, 24 Des".', isi: 'Tulis alasannya supaya pengirim tahu apa yang harus diperbaiki.', 'sudah diputus': 'Pembayaran ini sudah diputuskan. Muat ulang halaman ini.', 'penuh kelas': 'Kelasnya sudah penuh. Tambah kuotanya dulu di Atur kelas.', 'email tidak ada': 'Belum ada akun dengan email itu.', 'pengajar sendiri': 'Akun ini pengajar kelas itu, jadi tidak bisa menjadi muridnya.' };
  function rpc(n, x) { return B.rpc(n, x).catch(function (e) { e.teks = B.belum(e) ? 'Jalankan seluruh isi supabase/bayar.sql di SQL Editor Supabase, lalu muat ulang halaman ini.' : PESAN[e.kode] || PESAN[e.message] || e.teks; throw e; }); }
  function dialog(judul, isi, ya, kirim, kabar, bahaya) { return A.dialog(judul, isi, ya, kirim, bahaya).then(function (jadi) { if (jadi) return muat().then(function () { A.bilang(kabar, 'ok'); }); }).catch(A.gagal); }
  function selisih(b) { return b.harga && b.harga !== b.jumlah; }
  function sampai(j) { return j === 'daftar' ? A.isian('Kelas terbuka sampai', { type: 'date' }, 'Kosongkan jika terbuka sampai kelas selesai. Untuk kelas bulanan, isi hari terakhir yang sudah dibayar.') : null; }

  function periksa(b) {
    var catatan = A.isian('Catatan untuk pengirim', { maxlength: 300 }, 'Wajib diisi kalau buktinya ditolak.'), jumlah = A.isian('Jumlah yang masuk (rupiah)', { type: 'number', min: 1, step: 1, required: true, nilai: b.jumlah }), akhir = sampai(b.jenis);
    function putus(s) { return rpc('kelola_bayar_putus', { nomor: b.no, p: { status: s, catatan: catatan.masukan.value, jumlah: Number(jumlah.masukan.value), sampai: akhir ? akhir.masukan.value : '' } }); }
    var tolak = A.tombol('Tolak bukti ini', function () {
      if (!catatan.masukan.value.trim()) { A.bilang(PESAN.isi, 'no'); catatan.masukan.focus(); return; }
      tolak.disabled = true;
      putus('ditolak').then(function () { tolak.closest('dialog').close(); return muat(); }).then(function () { A.bilang('Dikembalikan ke pengirim.', 'ok'); }).catch(function (e) { tolak.disabled = false; A.gagal(e); });
    }, true);
    return dialog('Periksa pembayaran ' + b.no, [el('dl', [['Untuk', b.judul], ['Dari', b.dari + (b.pengirim ? ', dikirim oleh ' + b.pengirim : '')], ['Tanggal transfer', B.tgl(b.tanggal)], ['Diminta', b.harga ? K.rupiah(b.harga) : ''], ['Pesan', b.pesan]].filter(function (x) { return x[1]; }).map(function (x) { return el('div', [el('dt', x[0]), el('dd', x[1])]); }), { 'class': 'by-rinci' }),
      selisih(b) ? el('p', 'Jumlah yang ditulis, ' + K.rupiah(b.jumlah) + ', berbeda dari yang diminta.', { 'class': 'by-beda' }) : '', b.foto ? el('div', B.foto(b.no, 'Bukti transfer ' + b.dari), { 'class': 'by-bukti' }) : el('p', 'Fotonya tidak ada.', { 'class': 'muted' }),
      jumlah, akhir || '', catatan, el('p', 'Cocokkan dengan mutasi rekeningmu. ' + (LANJUT[b.jenis] || ''), { 'class': 'muted' }), el('p', tolak, { 'class': 'akun-actions' })], 'Terima pembayaran', function () { return putus('diterima'); }, 'Pembayaran diterima.');
  }
  // confirmed by WhatsApp. t: something open, or null for any member
  function catat(t) {
    var macam = K.pilihan('Untuk', [['kontes', 'Pendaftaran kontes'], ['lain', 'Lainnya']], 'kontes'), judul = A.isian('Nama kontes atau keperluan', { maxlength: 110, required: true }), surel = A.isian('Email akun pembayar', { type: 'email', required: true, maxlength: 120 });
    var jumlah = A.isian('Jumlah yang masuk (rupiah)', { type: 'number', min: 1000, step: 1, required: true, nilai: t && t.harga || '' }), tanggal = A.isian('Tanggal transfer', { type: 'date', required: true, max: B.kini(), nilai: B.kini() }), akhir = t && sampai(t.jenis);
    var catatan = A.isian('Konfirmasi WhatsApp', { maxlength: 300, required: true, placeholder: 'WA dari ibu Ani, 24 Des, transfer dari BCA' }, 'Siapa yang mengabari, kapan, dan dari rekening mana.'), foto = B.pilihFoto(false);
    return dialog(t ? 'Konfirmasi lewat WhatsApp' : 'Catat pembayaran', [t ? el('p', [el('strong', t.judul), ', ' + t.dari + '. ' + (LANJUT[t.jenis] || '')]) : K.baris(macam, judul), t ? '' : surel, K.baris(jumlah, tanggal), catatan, akhir || '', foto], 'Terima pembayaran', function () {
      return foto.data().then(function (data) {
        return rpc('kelola_bayar_catat', { p: { jenis: t ? t.jenis : macam.masukan.value, rujuk: t ? t.rujuk : '', judul: judul.masukan.value, surel: surel.masukan.value, jumlah: Number(jumlah.masukan.value), tanggal: tanggal.masukan.value, catatan: catatan.masukan.value, data: data, sampai: akhir ? akhir.masukan.value : '' } });
      });
    }, 'Pembayaran tercatat.');
  }
  function batalkan(b) {
    var catatan = A.isian('Alasan', { maxlength: 300, required: true });
    return dialog('Batalkan penerimaan ' + b.no + '?', [el('p', b.jenis === 'tagihan' ? 'Tagihannya menjadi belum dibayar lagi.' : 'Hanya catatannya yang dibatalkan. Buku atau kelas yang sudah terbuka ditutup di halamannya sendiri.'), catatan], 'Batalkan penerimaan', function () { return rpc('kelola_bayar_putus', { nomor: b.no, p: { status: 'batal', catatan: catatan.masukan.value } }); }, 'Penerimaan dibatalkan.', true);
  }

  function siapa(x) { return el('span', [[x.dari, x.email].filter(Boolean).join(', '), x.wa ? ', ' : '', K.wa(x.wa, 'Halo ' + x.dari + ', tentang pembayaran ' + x.judul + ': ', x.wa)], { 'class': 'muted' }); }
  function baris(b) {
    var s = B.STATUS[b.status];
    return el('li', [el('div', [el('strong', b.judul), siapa(b), el('span', [JENIS[b.jenis], 'nomor ' + b.no, 'ditransfer ' + B.tgl(b.tanggal), b.status === 'menunggu' ? 'dikirim ' + A.lalu(d.sekarang - b.dibuat) : CARA[b.cara].charAt(0).toLowerCase() + CARA[b.cara].slice(1), b.oleh ? 'oleh ' + b.oleh : ''].filter(Boolean).join(', '), { 'class': 'muted' }), b.catatan ? el('span', 'Catatan: ' + b.catatan) : '']),
      el('p', [el('strong', K.rupiah(b.jumlah), { 'class': 'ks-nilai' }), selisih(b) ? K.pil('Diminta ' + K.rupiah(b.harga), 'tunggu') : '', b.status === 'menunggu' ? '' : K.pil(s[0], s[1]),
        b.status === 'menunggu' ? A.tombol('Periksa', function () { periksa(b); }) : b.foto ? A.tombol('Lihat bukti', function () { B.lihat(b); }, true) : '',
        b.status === 'diterima' && b.jenis === 'sewa' ? el('a', 'Buka penyewa', { href: 'kelola-sewa.html', 'class': 'btn btn-ghost' }) : '', b.status === 'diterima' && b.cara !== 'lama' ? A.tombol('Batalkan', function () { batalkan(b); }, true) : ''], { 'class': 'akun-actions' })]);
  }
  function buka(t) {
    return el('li', [el('div', [el('strong', t.judul), siapa(t), el('span', [JENIS[t.jenis], 'dibuat ' + K.tglPendek(t.dibuat), t.tenggat ? (t.jenis === 'sewa' ? 'masa sewa sampai ' : 'paling lambat ') + B.tgl(t.tenggat) : ''].filter(Boolean).join(', '), { 'class': 'muted' })]),
      el('p', [el('strong', t.harga ? K.rupiah(t.harga) : 'Harga belum diatur', { 'class': 'ks-nilai' }), A.tombol('Konfirmasi lewat WhatsApp', function () { catat(t); }, true),
        K.wa(t.wa, 'Halo ' + t.dari + ', pembayaran ' + t.judul + (t.harga ? ' sebesar ' + K.rupiah(t.harga) : '') + ' belum kami terima. Setelah transfer, unggah buktinya di ' + new URL('bayar.html', location.href).href + ' atau balas pesan ini.', 'Ingatkan', 'btn btn-ghost')], { 'class': 'akun-actions' })]);
  }

  function lukis() {
    var bulan = K.isoHari(d.sekarang).slice(0, 7), n = function (s) { return d.bayar.filter(function (b) { return b.status === s; }); }, jum = function (L, k) { return L.reduce(function (a, b) { return a + (b[k] || 0); }, 0); };
    var masuk = n('diterima').filter(function (b) { return b.tanggal.slice(0, 7) === bulan; }), kotak = el('div');
    function daftar() {
      var L = (saring === 'terbuka' ? d.terbuka : saring === 'semua' ? d.bayar : n(saring)).filter(function (b) { return (!jenis || b.jenis === jenis) && (!kata || [b.no, b.judul, b.dari, b.email, b.wa, b.catatan].join(' ').toLowerCase().indexOf(kata) >= 0); });
      kotak.replaceChildren(L.length ? el('ul', L.slice(0, 200).map(saring === 'terbuka' ? buka : baris), { 'class': 'ks-baris' }) : el('p', kata || jenis ? 'Tidak ada yang cocok.' : saring === 'menunggu' ? 'Semua bukti sudah diperiksa.' : saring === 'terbuka' ? 'Tidak ada yang belum dibayar.' : 'Belum ada pembayaran di sini.', { 'class': 'kn-kosong' }));
      if (L.length > 200) kotak.appendChild(el('p', '200 yang terbaru tampil. Pakai pencarian untuk yang lain, atau unduh CSV.', { 'class': 'muted' }));
    }
    var pilih = K.pilihan('Jenis', [['', 'Semua jenis']].concat(Object.keys(JENIS).map(function (k) { return [k, JENIS[k]]; })), jenis), cari = A.isian('Cari', { type: 'search', placeholder: 'Nama, email, nomor', nilai: kata });
    pilih.masukan.addEventListener('change', function () { jenis = pilih.masukan.value; daftar(); });
    cari.masukan.addEventListener('input', function () { kata = cari.masukan.value.trim().toLowerCase(); daftar(); });
    var csv = A.tombol('Unduh CSV', function () { A.unduh(A.csv([['Nomor', 'Jenis', 'Untuk', 'Nama', 'Email', 'Tanggal transfer', 'Jumlah', 'Diminta', 'Status', 'Cara', 'Catatan', 'Diperiksa oleh']].concat(d.bayar.map(function (b) { return [b.no, JENIS[b.jenis], b.judul, b.dari, b.email, b.tanggal, b.jumlah, b.harga || '', B.STATUS[b.status][0], CARA[b.cara], b.catatan, b.oleh || '']; }))), 'pembayaran-' + K.isoHari(Date.now()) + '.csv'); }, true);
    var rapikan = d.lama ? A.tombol('Hapus ' + d.lama + ' foto lama', function () { dialog('Hapus foto lama?', el('p', d.lama + ' foto dari pembayaran yang diputuskan lebih dari setahun lalu dihapus. Catatannya tetap ada.'), 'Hapus foto', function () { return rpc('kelola_bayar_rapikan'); }, 'Foto lama dihapus.', true); }, true) : '';
    daftar();
    akar.replaceChildren(el('header', [el('div', [el('h1', 'Pembayaran'), el('p', 'Semua pembayaran situs: buku, kelas, kontes, dan sewa. Cocokkan buktinya dengan mutasi rekening, lalu terima.')]), el('div', [A.tombol('Catat pembayaran', function () { catat(null); }), csv], { 'class': 'kn-aksi' })], { 'class': 'kn-kepala' }),
      el('dl', [['Perlu diperiksa', n('menunggu').length + ' bukti', K.rupiah(jum(n('menunggu'), 'jumlah'))], ['Diterima bulan ini', K.rupiah(jum(masuk, 'jumlah')), masuk.length + ' pembayaran, menurut tanggal transfer'], ['Belum ada bukti', K.rupiah(jum(d.terbuka, 'harga')), d.terbuka.length + ' pesanan dan tagihan']].map(function (x) { return el('div', [el('dt', x[0]), el('dd', x[1]), el('small', x[2])]); }), { 'class': 'by-angka' }),
      K.saring([['menunggu', 'Perlu diperiksa (' + n('menunggu').length + ')'], ['terbuka', 'Belum ada bukti (' + d.terbuka.length + ')'], ['diterima', 'Diterima'], ['ditolak', 'Ditolak'], ['semua', 'Semua']], saring, function (v) { saring = v; daftar(); }, 'Status'),
      el('div', [pilih, cari], { 'class': 'kn-saring' }), kotak, el('p', ['Foto bukti memakai ' + (d.ruang / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' dari 40 MB. ', rapikan], { 'class': 'muted by-ruang' }));
  }
  function muat() { return rpc('kelola_bayar').then(function (x) { d = x; lukis(); if (window.PBPeranAmbil) window.PBPeranAmbil(); return d; }); }

  // kelola-bayar.html?catat=buku-1001: the proof of that order, or the window to write it down
  muat().then(function () {
    var m = /^(buku|daftar|tagihan|sewa)-(.+)$/.exec(new URLSearchParams(location.search).get('catat') || '');
    if (!m) return;
    history.replaceState(null, '', location.pathname);
    function cocok(x) { return x.jenis === m[1] && x.rujuk === m[2]; }
    var b = d.bayar.filter(function (x) { return cocok(x) && x.status === 'menunggu'; })[0], t = d.terbuka.filter(cocok)[0];
    if (b) periksa(b); else if (t) catat(t); else A.bilang('Pembayaran itu sudah selesai atau dibatalkan.');
  }).catch(function (e) { akar.replaceChildren(K.kosong('Belum bisa dimuat', A.pesan(e), A.tombol('Coba lagi', function () { location.reload(); }))); });
})();

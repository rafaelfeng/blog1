// kelola-kursus.html, for managers: enrollments, classes, tutors; and from other files the tickets and
// the fees. Everything comes from kelola_kursus and is drawn again after each change.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kelola-kursus]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, d = null;
  function dialog(judul, isi, ya, kirim, kabar, bahaya) { return A.dialog(judul, isi, ya, kirim, bahaya).then(function (jadi) { if (jadi) muat().then(function () { A.bilang(kabar, 'ok'); }, A.gagal); return jadi; }); }
  function lakukan(n, x, kabar) { return function (ev) { var b = ev.currentTarget; b.disabled = true; K.rpc(n, x).then(muat).then(function () { A.bilang(kabar, 'ok'); }, function (e) { b.disabled = false; A.gagal(e); }); }; }
  function kontak(x) { return el('span', [[x.kelas.replace(/,.*/, ''), x.sekolah, x.email].filter(Boolean).join(' · '), x.wa ? ' · ' : '', K.wa(x.wa, 'Halo ' + x.nama + ', ', x.wa)], { 'class': 'muted' }); }

  // ---------------------------------------------------------------- enrollment
  function terima(k, m) {
    var sampai = A.isian('Terbuka sampai', { type: 'date', nilai: m.sampai || '' }, 'Kosongkan jika terbuka sampai kelas selesai. Untuk kelas bulanan, isi hari terakhir yang sudah dibayar.'), catatan = A.isian('Catatan untuk murid', { maxlength: 400, nilai: m.catatan || '' });
    dialog((m.status === 'aktif' ? 'Ubah masa kelas ' : 'Terima ') + m.nama, [el('p', k.nama + ', ' + K.harga(k) + '. Nomor pendaftaran ' + m.no + '.'), sampai, catatan], m.status === 'aktif' ? 'Simpan' : 'Terima di kelas', function () {
      return K.rpc('kelola_kursus_murid', { kode: k.slug, p: { id: m.id, status: 'aktif', sampai: sampai.masukan.value, catatan: catatan.masukan.value } });
    }, m.nama + ' sekarang murid ' + k.nama + '.');
  }
  function tolak(k, m, status, kata) {
    var catatan = A.isian('Alasan, dibaca murid', { maxlength: 400 });
    dialog(kata + ' ' + m.nama + '?', [el('p', status === 'berhenti' ? 'Akses ke kelas ditutup. Jurnal, nilai, dan rapornya tetap tersimpan.' : 'Pendaftarannya ditandai tidak diterima. Dia bisa mendaftar lagi.'), catatan], kata, function () { return K.rpc('kelola_kursus_murid', { kode: k.slug, p: { id: m.id, status: status, catatan: catatan.masukan.value } }); }, 'Tersimpan.', true);
  }
  function tabPermintaan() {
    var L = [];
    d.kelas.forEach(function (k) { k.murid.forEach(function (m) { if (m.status === 'menunggu') L.push([k, m]); }); });
    var lamar = d.pengajar.filter(function (g) { return g.status === 'menunggu'; });
    return [el('h2', 'Pendaftaran kelas'), el('p', 'Periksa transfernya, lalu terima. Kelas langsung terbuka di akun murid.', { 'class': 'muted' }),
      L.length ? el('ul', L.map(function (x) {
        var k = x[0], m = x[1];
        return el('li', [el('div', [el('strong', m.nama), kontak(m), el('span', 'Nomor ' + m.no + ' · ' + k.nama + ' · ' + K.harga(k) + (k.kuota ? ' · terisi ' + k.terisi + ' dari ' + k.kuota : '')), m.pesan ? K.paragraf('“' + m.pesan + '”', 'muted') : '']),
          el('p', [A.tombol('Terima', function () { terima(k, m); }), A.tombol('Tolak', function () { tolak(k, m, 'ditolak', 'Tolak'); }, true)], { 'class': 'akun-actions' })]);
      }), { 'class': 'ks-baris' }) : el('p', 'Tidak ada pendaftaran yang menunggu.', { 'class': 'ka-info' }),
      el('h2', 'Lamaran pengajar'), lamar.length ? el('ul', lamar.map(pelamar), { 'class': 'ks-baris' }) : el('p', 'Tidak ada lamaran baru.', { 'class': 'ka-info' })];
  }

  // ---------------------------------------------------------------- classes
  var STATUS = [['draf', 'Draf, hanya pengelola'], ['buka', 'Buka pendaftaran'], ['jalan', 'Berjalan, pendaftaran ditutup'], ['selesai', 'Selesai']], ARTI = { draf: ['Draf', ''], buka: ['Pendaftaran dibuka', 'beres'], jalan: ['Berjalan', 'jalan'], selesai: ['Selesai', 'batal'] };
  function kelasBaru(k) {
    var lama = !!k; k = k || { jenis: 'kelompok', jenjang: '', satuan: 'bulan', status: 'draf', tampil: true, guru: [], harga: 0, kuota: 0, honor: 0 };
    var nama = A.isian('Nama kelas', { maxlength: 120, required: true, nilai: k.nama || '' }), alamat = A.isian('Alamat halaman', { maxlength: 60, required: !lama, pattern: '[a-z0-9][a-z0-9\\-]*[a-z0-9]', nilai: k.slug || '', placeholder: 'osn-k-sma-2027', disabled: lama }, lama ? 'Tidak bisa diubah.' : 'Huruf kecil, angka, dan tanda hubung. Tidak bisa diubah nanti.');
    if (!lama) nama.masukan.addEventListener('input', function () { if (!alamat.dataset.tangan) alamat.masukan.value = nama.masukan.value.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 58).replace(/^-+|-+$/g, ''); });
    alamat.masukan.addEventListener('input', function () { alamat.dataset.tangan = '1'; });
    var jenis = K.pilihan('Jenis', [['kelompok', 'Kelompok'], ['intensif', 'Intensif (camp)'], ['privat', 'Privat']], k.jenis, 'Kelas privat tidak muncul di daftar umum; murid ditambahkan dengan email.'), jenjang = K.pilihan('Jenjang', [['', 'Semua'], ['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']], k.jenjang), status = K.pilihan('Status', STATUS, k.status);
    var ket = A.isian('Keterangan', { rows: 3, maxlength: 1500, nilai: k.ket || '' }), jadwal = A.isian('Jadwal', { maxlength: 200, nilai: k.jadwal || '', placeholder: 'Sabtu, 09.00 WIB' });
    var mulai = A.isian('Tanggal mulai', { type: 'date', nilai: k.mulai || '' }), selesai = A.isian('Tanggal selesai', { type: 'date', nilai: k.selesai || '' });
    var harga = A.isian('Harga (rupiah)', { type: 'number', min: 0, step: 1000, nilai: k.harga }, '0 berarti gratis.'), satuan = K.pilihan('Dihitung', [['paket', 'Sekali bayar'], ['bulan', 'Per bulan'], ['sesi', 'Per sesi']], k.satuan), kuota = A.isian('Kuota murid', { type: 'number', min: 0, nilai: k.kuota }, '0 berarti tanpa batas.');
    var honor = A.isian('Honor pengajar per sesi', { type: 'number', min: 0, step: 1000, nilai: k.honor }, 'Hanya terlihat olehmu dan pengajarnya. Berlaku untuk jurnal yang diisi setelah ini.'), tempat = A.isian('Tempat biasa', { maxlength: 300, nilai: k.tempat || '', placeholder: 'https://… atau alamat' });
    var tampil = K.centang('Tampilkan di daftar kelas', k.tampil), guru = d.pengajar.filter(function (g) { return g.status === 'aktif'; }).map(function (g) { var c = K.centang(g.nama + (g.bidang ? ', ' + g.bidang : ''), k.guru.indexOf(g.id) >= 0); c.dataset.id = g.id; return c; });
    dialog(lama ? 'Ubah kelas' : 'Buat kelas', [nama, alamat, K.baris(jenis, jenjang), status, ket, jadwal, K.baris(mulai, selesai), K.baris(harga, satuan), K.baris(kuota, honor), tempat, tampil,
      el('fieldset', [el('legend', 'Pengajar')].concat(guru.length ? guru : [el('p', 'Belum ada pengajar aktif. Setujui lamaran dulu, lalu pasangkan di sini.', { 'class': 'muted' })]))], lama ? 'Simpan' : 'Buat kelas', function () {
      return K.rpc('kelola_kursus_simpan', { kode: alamat.masukan.value, p: { baru: !lama, nama: nama.masukan.value, jenis: jenis.masukan.value, jenjang: jenjang.masukan.value, status: status.masukan.value, ket: ket.masukan.value, jadwal: jadwal.masukan.value, mulai: mulai.masukan.value, selesai: selesai.masukan.value,
        harga: Number(harga.masukan.value), satuan: satuan.masukan.value, kuota: Number(kuota.masukan.value), honor: Number(honor.masukan.value), tempat: tempat.masukan.value, tampil: tampil.masukan.checked, pengajar: guru.filter(function (c) { return c.masukan.checked; }).map(function (c) { return c.dataset.id; }) } });
    }, lama ? 'Kelas disimpan.' : 'Kelas dibuat.').then(function (ya) { if (ya) terbuka[alamat.masukan.value] = true; });
  }
  var terbuka = {};
  function tambahMurid(k) {
    var surel = A.isian('Email akun murid', { type: 'email', required: true, maxlength: 120 }, 'Muridnya harus sudah punya akun di situs ini.'), sampai = A.isian('Terbuka sampai', { type: 'date' }, 'Boleh kosong.');
    dialog('Tambah murid ke ' + k.nama, [surel, sampai], 'Tambahkan', function () { return K.rpc('kelola_kursus_murid', { kode: k.slug, p: { surel: surel.masukan.value, status: 'aktif', sampai: sampai.masukan.value } }); }, 'Murid ditambahkan.');
  }
  function kelas(k) {
    var a = ARTI[k.status], hariIni = K.isoHari(Date.now()), guru = d.pengajar.filter(function (g) { return k.guru.indexOf(g.id) >= 0; }), murid = k.murid.filter(function (m) { return m.status === 'aktif' || m.status === 'berhenti'; });
    var x = el('details', [el('summary', [el('span', [el('strong', k.nama), el('span', [K.JENIS[k.jenis], k.jenjang, k.jadwal, guru.map(function (g) { return g.nama; }).join(', ') || 'belum ada pengajar'].filter(Boolean).join(' · '))], { 'class': 'ks-sesi-nama' }),
      el('span', [k.telat ? K.pil(k.telat + ' jurnal terlambat', 'tunggu') : '', K.pil(k.terisi + (k.kuota ? '/' + k.kuota : '') + ' murid'), K.pil(a[0], a[1])], { 'class': 'ks-pil-baris' })]),
    el('div', [el('p', [el('a', 'Buka ruang kelas', { 'class': 'btn', href: 'kursus/ruang.html?k=' + k.slug }), A.tombol('Ubah kelas', function () { kelasBaru(k); }, true), A.tombol('Tambah murid', function () { tambahMurid(k); }, true),
      A.tombol('Hapus', function () { dialog('Hapus ' + k.nama + '?', el('p', 'Hanya kelas tanpa murid dan tanpa jurnal yang bisa dihapus. Sesi, materi, dan tugasnya ikut terhapus.'), 'Hapus kelas', function () { return K.rpc('kelola_kursus_hapus', { kode: k.slug }); }, 'Kelas dihapus.', true); }, true)], { 'class': 'akun-actions' }),
      k.berikut ? el('p', 'Sesi berikutnya ' + K.tanggal(k.berikut) + ', ' + K.jam(k.berikut) + ' WIB.') : k.status === 'jalan' ? el('p', 'Belum ada sesi berikutnya yang dijadwalkan.', { 'class': 'muted' }) : '',
      murid.length ? el('ul', murid.map(function (m) {
        var habis = m.sampai && m.sampai < hariIni;
        return el('li', [el('div', [el('strong', m.nama), kontak(m), m.sampai ? el('span', (habis ? 'Masa kelas habis ' : 'Terbuka sampai ') + K.tglIso(m.sampai)) : '']), el('p', [m.status === 'berhenti' ? K.pil('Berhenti', 'batal') : habis ? K.pil('Habis', 'tunggu') : '',
          A.tombol(m.status === 'berhenti' ? 'Terima lagi' : 'Ubah masa', function () { terima(k, m); }, true), m.status === 'aktif' ? A.tombol('Hentikan', function () { tolak(k, m, 'berhenti', 'Hentikan'); }, true) : ''], { 'class': 'akun-actions' })]);
      }), { 'class': 'ks-baris' }) : el('p', 'Belum ada murid.', { 'class': 'muted' })], { 'class': 'ks-sesi-isi' })]);
    x.open = !!terbuka[k.slug];
    x.addEventListener('toggle', function () { terbuka[k.slug] = x.open; });
    return x;
  }
  function tabKelas() {
    return d.kelas.length ? [el('p', A.tombol('Buat kelas', function () { kelasBaru(); }), { 'class': 'akun-actions' }), el('div', d.kelas.map(kelas), { 'class': 'ks-sesi' })]
      : K.kosong('Belum ada kelas', 'Buat kelas pertama sebagai draf, pasangkan pengajarnya, lalu buka pendaftarannya kalau sudah siap. Sampai saat itu halaman Kursus tetap bertuliskan "Segera hadir".', A.tombol('Buat kelas', function () { kelasBaru(); }));
  }

  // ---------------------------------------------------------------- tutors
  var GURU = { menunggu: ['Menunggu', 'tunggu'], aktif: ['Aktif', 'beres'], henti: ['Dihentikan', 'batal'], ditolak: ['Tidak diterima', 'batal'] };
  function aturGuru(g, status, kata) {
    var catatan = A.isian('Catatan untuk ' + g.nama, { maxlength: 400 });
    return A.tombol(kata, function () { dialog(kata + ' ' + g.nama + '?', [status === 'henti' ? el('p', 'Aksesnya ke semua kelas ditutup. Rekap mengajarnya tetap bisa dibuka.') : '', catatan], kata, function () { return K.rpc('kelola_kursus_pengajar', { siapa: g.id, p: { status: status, catatan: catatan.masukan.value } }); }, 'Tersimpan.', status !== 'aktif'); }, status !== 'aktif');
  }
  function pelamar(g) {
    var kls = d.kelas.filter(function (k) { return k.guru.indexOf(g.id) >= 0; });
    return el('li', [el('div', [el('strong', g.nama), kontak(g), el('span', g.jenjang.join(', ') + ' · ' + g.bidang), kls.length ? el('span', 'Mengajar ' + kls.map(function (k) { return k.nama; }).join(', ')) : '', g.status === 'aktif' ? el('span', (g.waktu.length ? g.waktu.length + ' jam luang per minggu' : 'Belum mengisi waktu luang') + (g.ganti ? ', bersedia menggantikan' : ''), { 'class': 'muted' }) : '',
      el('details', [el('summary', 'Pengalaman'), K.paragraf(g.pengalaman), g.bio ? K.paragraf('Perkenalan: ' + g.bio) : ''])]),
    el('p', [K.pil(GURU[g.status][0], GURU[g.status][1]), g.status !== 'aktif' ? aturGuru(g, 'aktif', g.status === 'henti' ? 'Aktifkan lagi' : 'Terima') : '', g.status === 'menunggu' ? aturGuru(g, 'ditolak', 'Tolak') : '', g.status === 'aktif' ? aturGuru(g, 'henti', 'Hentikan') : ''], { 'class': 'akun-actions' })]);
  }
  function tabPengajar() {
    return d.pengajar.length ? el('ul', d.pengajar.map(pelamar), { 'class': 'ks-baris' }) : K.kosong('Belum ada pengajar', 'Calon pengajar mendaftar akun biasa, lalu mengisi lamaran di halaman Mengajar. Bagikan tautan halaman itu kepada mereka.', A.tombol('Salin tautan lamaran', function () { A.salin(new URL('kursus/mengajar.html', location.href).href, 'Tautan disalin.'); }));
  }

  function muat() {
    return K.rpc('kelola_kursus').then(function (x) {
      d = x;
      var n = d.pengajar.filter(function (g) { return g.status === 'menunggu'; }).length, X = window.KursusKelola || {}, ctx = { d: d, muat: muat, dialog: dialog, lakukan: lakukan, kontak: kontak };
      d.kelas.forEach(function (k) { n += k.murid.filter(function (m) { return m.status === 'menunggu'; }).length; });
      K.tab(akar, [['permintaan', 'Permintaan', n || '', tabPermintaan, true], ['kelas', 'Kelas', d.kelas.length || '', tabKelas], ['pengajar', 'Pengajar', d.pengajar.filter(function (g) { return g.status === 'aktif'; }).length || '', tabPengajar]].concat(X.tiket ? [X.tiket(ctx)] : [], X.honor ? [X.honor(ctx)] : []), 'Bagian kelola kursus');
    });
  }
  function awal() { muat().catch(K.galatHalaman(akar, awal)); }
  awal();
})();

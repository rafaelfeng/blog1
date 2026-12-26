// kelola-kursus.html, the room of the managers: overview, requests, classes, calendar and tutors; from
// kelola-kursus-lain.js the tickets and the fees, from kelola-kursus-uang.js the invoices, pupils and
// announcements. Everything comes from kelola_kursus and is drawn again after each change.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kelola-kursus]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, X = window.KursusKelola, d = null, c = null, bulanan = null, saringKelas = 'aktif';
  function dialog(judul, isi, ya, kirim, kabar, bahaya) { return A.dialog(judul, isi, ya, kirim, bahaya).then(function (jadi) { if (jadi) muat().then(function () { A.bilang(kabar, 'ok'); }, A.gagal); return jadi; }); }
  function lakukan(n, x, kabar) { return function (ev) { var b = ev.currentTarget; b.disabled = true; K.rpc(n, x).then(muat).then(function () { A.bilang(kabar, 'ok'); }, function (e) { b.disabled = false; A.gagal(e); }); }; }
  function kontak(x) { return el('span', [[x.kelas.replace(/,.*/, ''), x.sekolah, x.email].filter(Boolean).join(', '), x.wa ? ', ' : '', K.wa(x.wa, 'Halo ' + x.nama + ', ', x.wa)], { 'class': 'muted' }); }

  // ---------------------------------------------------------------- enrollment
  // what this registration costs; a group is paid by the one who made it
  function harga(k, m) { var g = m.grup; return !g ? K.harga(k) : g.ketua ? K.rupiah(g.total) + ' untuk grup ' + g.orang + ' orang (' + g.isi.length + ' sudah mendaftar)' : 'satu grup dengan ' + g.dari + ', dibayar ketuanya'; }
  function terima(k, m) {
    var baru = m.status !== 'aktif' && d.versi, bayar = A.isian('Sudah dibayar (rupiah)', { type: 'number', min: 0, step: 500, nilai: m.bayar == null ? k.harga || 0 : m.bayar }, 'Dicatat sebagai tagihan lunas dan masuk ke halaman Pembayaran. Isi 0 kalau belum ada pembayaran.'), untuk = A.isian('Untuk', { maxlength: 120, nilai: k.satuan === 'bulan' ? 'Iuran ' + K.bulan(Date.now()) : 'Pendaftaran' });
    var sampai = A.isian('Terbuka sampai', { type: 'date', nilai: m.sampai || '' }, 'Kosongkan jika terbuka sampai kelas selesai. Untuk kelas bulanan, isi hari terakhir yang sudah dibayar.'), catatan = A.isian('Catatan untuk murid', { maxlength: 400, nilai: m.catatan || '' });
    dialog((m.status === 'aktif' ? 'Ubah masa kelas ' : 'Terima ') + m.nama, [el('p', k.nama + ', ' + harga(k, m) + '. Nomor pendaftaran ' + m.no + '.' + (baru && m.grup && m.grup.ketua ? ' Seluruh grupnya ikut diterima, dan yang belum mendaftar bisa menyusul dengan kodenya.' : '')), baru ? K.baris(bayar, untuk) : '', sampai, catatan], m.status === 'aktif' ? 'Simpan' : 'Terima di kelas', function () {
      return K.rpc('kelola_kursus_murid', { kode: k.slug, p: Object.assign({ id: m.id, status: 'aktif', sampai: sampai.masukan.value, catatan: catatan.masukan.value }, baru ? { bayar: Number(bayar.masukan.value), judul: untuk.masukan.value } : {}) });
    }, m.nama + ' sekarang murid ' + k.nama + '.');
  }
  function tolak(k, m, status, kata) {
    var catatan = A.isian('Alasan, dibaca murid', { maxlength: 400 });
    dialog(kata + ' ' + m.nama + '?', [el('p', status === 'berhenti' ? 'Akses ke kelas ditutup. Jurnal, nilai, dan rapornya tetap tersimpan.' : 'Pendaftarannya ditandai tidak diterima. Dia bisa mendaftar lagi.'), catatan], kata, function () { return K.rpc('kelola_kursus_murid', { kode: k.slug, p: { id: m.id, status: status, catatan: catatan.masukan.value } }); }, 'Tersimpan.', true);
  }
  function bayar(k, m) { return m.bayar == null ? k.harga : m.bayar; }
  function tabPermintaan() {
    var L = [];
    d.kelas.forEach(function (k) { k.murid.forEach(function (m) { if (m.status === 'menunggu') L.push([k, m]); }); });
    var lamar = d.pengajar.filter(function (g) { return g.status === 'menunggu'; });
    var bukti = d.versi ? X.bukti(c) : [];
    return [bukti.length ? P.bagian('Bukti transfer', el('ul', bukti, { 'class': 'ks-baris' })) : '', el('h2', 'Pendaftaran kelas'), el('p', 'Tekan Periksa pembayaran untuk melihat bukti transfer atau mencatat konfirmasi WhatsApp; setelah diterima, murid langsung masuk kelas. Terima dipakai kalau kelasnya gratis atau dibayar nanti.', { 'class': 'muted' }),
      L.length ? el('ul', L.map(function (x) {
        var k = x[0], m = x[1];
        return el('li', [el('div', [el('strong', m.nama), kontak(m), el('span', 'Nomor ' + m.no + ', ' + k.nama + ', ' + harga(k, m) + (k.kuota ? ', terisi ' + k.terisi + ' dari ' + k.kuota : '')), m.pesan ? K.paragraf('“' + m.pesan + '”', 'muted') : '']),
          el('p', [bayar(k, m) ? el('a', 'Periksa pembayaran', { href: 'kelola-bayar.html?catat=daftar-' + m.no, 'class': 'btn' }) : '', A.tombol('Terima', function () { terima(k, m); }, !!bayar(k, m) || !!m.grup), A.tombol('Tolak', function () { tolak(k, m, 'ditolak', 'Tolak'); }, true)], { 'class': 'akun-actions' })]);
      }), { 'class': 'ks-baris' }) : el('p', 'Tidak ada pendaftaran yang menunggu.', { 'class': 'ka-info' }),
      el('h2', 'Lamaran pengajar'), lamar.length ? el('ul', lamar.map(pelamar), { 'class': 'ks-baris' }) : el('p', 'Tidak ada lamaran baru.', { 'class': 'ka-info' })];
  }

  // ---------------------------------------------------------------- classes
  var STATUS = [['draf', 'Draf, hanya pengelola'], ['buka', 'Buka pendaftaran'], ['jalan', 'Berjalan, pendaftaran ditutup'], ['selesai', 'Selesai']], ARTI = { draf: ['Draf', ''], buka: ['Pendaftaran dibuka', 'beres'], jalan: ['Berjalan', 'jalan'], selesai: ['Selesai', 'batal'] };
  // how the class looks and where it is shown: the drawing, the place at the top of kursus/, the pop-up
  function promosi(k, nama) {
    var X = window.PBKelas, pilih = el('div', null, { 'class': 'kp-sampul', role: 'radiogroup', 'aria-label': 'Gambar' }), nilai = String(k.sampul || 0), lihat = {};
    function lukis() { var x = X.sampul({ slug: k.slug || 'kelas', nama: nama.masukan.value }); if (lihat.k) lihat.k.replaceWith(x); lihat.k = x; return x; }
    ['Otomatis'].concat(X.GAMBAR).forEach(function (t, i) {
      var r = el('input', null, { type: 'radio', name: 'sampul', value: i });
      r.checked = String(i) === nilai;
      pilih.appendChild(el('label', [r, i ? X.sampul({ slug: k.slug || 'kelas', sampul: i }) : lukis(), el('span', t)]));
    });
    nama.masukan.addEventListener('change', lukis);
    var unggulan = K.centang('Tampilkan besar di bagian atas halaman Kelas', k.unggulan), promo = K.centang('Promosikan di pop-up', k.promo !== false);
    var teks = A.isian('Kalimat promosi', { maxlength: 160, nilai: k.promo_teks || '', placeholder: 'Delapan pertemuan untuk menguasai ketaksamaan sebelum OSN-K' }, 'Satu kalimat. Kalau kosong, dipakai awal keterangan kelas.'), sampai = A.isian('Pop-up sampai', { type: 'date', nilai: k.promo_sampai || '' }, 'Boleh kosong. Pop-up berhenti sendiri kalau kelas penuh atau pendaftarannya ditutup.');
    return { isi: el('fieldset', [el('legend', 'Tampilan dan promosi'), pilih, unggulan, promo, teks, sampai]),
      nilai: function () { return { sampul: Number(A.$('input:checked', pilih).value), unggulan: unggulan.masukan.checked, promo: promo.masukan.checked, promo_teks: teks.masukan.value, promo_sampai: sampai.masukan.value }; } };
  }
  function kelasBaru(k) {
    var lama = !!k; k = k || { jenis: 'kelompok', jenjang: '', satuan: 'bulan', status: 'draf', tampil: true, guru: [], harga: 0, kuota: 0, honor: 0 };
    var nama = A.isian('Nama kelas', { maxlength: 120, required: true, nilai: k.nama || '' }), alamat = A.isian('Alamat halaman', { maxlength: 60, required: !lama, pattern: '[a-z0-9][a-z0-9\\-]*[a-z0-9]', nilai: k.slug || '', placeholder: 'osn-k-sma-2027', disabled: lama }, lama ? 'Tidak bisa diubah.' : 'Huruf kecil, angka, dan tanda hubung. Tidak bisa diubah nanti.');
    if (!lama) nama.masukan.addEventListener('input', function () { if (!alamat.dataset.tangan) alamat.masukan.value = nama.masukan.value.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 58).replace(/^-+|-+$/g, ''); });
    alamat.masukan.addEventListener('input', function () { alamat.dataset.tangan = '1'; });
    var jenis = K.pilihan('Jenis', [['kelompok', 'Kelompok'], ['intensif', 'Intensif (camp)'], ['privat', 'Privat']], k.jenis, 'Kelas privat tidak muncul di daftar umum; murid ditambahkan dengan email.'), jenjang = K.pilihan('Jenjang', [['', 'Semua'], ['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']], k.jenjang), status = K.pilihan('Status', STATUS, k.status);
    var ket = A.isian('Keterangan', { rows: 3, maxlength: 1500, nilai: k.ket || '' }), untuk = A.isian('Untuk siapa', { rows: 2, maxlength: 600, nilai: k.untuk || '', placeholder: 'Murid kelas 10 yang sudah menguasai materi OSN-K' }), capaian = A.isian('Yang dikuasai setelah kelas ini', { rows: 3, maxlength: 2000, nilai: k.capaian || '' }, 'Satu baris satu butir. Tampil di halaman kelas.'), jadwal = A.isian('Jadwal', { maxlength: 200, nilai: k.jadwal || '', placeholder: 'Sabtu, 09.00 WIB' });
    var mulai = A.isian('Tanggal mulai', { type: 'date', nilai: k.mulai || '' }), selesai = A.isian('Tanggal selesai', { type: 'date', nilai: k.selesai || '' });
    var harga = A.isian('Harga (rupiah)', { type: 'number', min: 0, step: 1000, nilai: k.harga }, '0 berarti gratis.'), satuan = K.pilihan('Dihitung', [['paket', 'Sekali bayar'], ['bulan', 'Per bulan'], ['sesi', 'Per sesi']], k.satuan), kuota = A.isian('Kuota murid', { type: 'number', min: 0, nilai: k.kuota }, '0 berarti tanpa batas.');
    var honor = A.isian('Honor pengajar per sesi', { type: 'number', min: 0, step: 1000, nilai: k.honor }, 'Hanya terlihat olehmu dan pengajarnya. Berlaku untuk jurnal yang diisi setelah ini.'), tempat = A.isian('Tempat biasa', { maxlength: 300, nilai: k.tempat || '', placeholder: 'https://… atau alamat' });
    var termasuk = A.isian('Yang didapat', { rows: 3, maxlength: 1000, nilai: k.termasuk || '', placeholder: '13 sesi, total 19,5 jam' }, 'Satu baris satu butir. Tampil paling atas di halaman kelas.');
    var seri = A.isian('Nama bersama untuk pilihan paket', { maxlength: 80, nilai: k.seri || '', placeholder: 'Camp OSN-K' }, 'Boleh kosong. Kelas dengan nama bersama yang sama tampil sebagai pilihan paket.');
    var grup = [2, 3, 4, 5].map(function (n) { var g = (k.grup || []).filter(function (x) { return x.orang === n; })[0]; return A.isian(window.PBKelas.berapa(n), { type: 'number', min: 0, step: 1000, nilai: g ? g.total : '' }); });
    var kotakGrup = el('fieldset', [el('legend', 'Harga daftar bersama teman'), el('p', 'Total untuk satu grup, dalam rupiah. Kosongkan kalau tidak ada. Harga baru berlaku untuk grup yang mendaftar setelah ini.', { 'class': 'muted' }), K.baris(grup[0], grup[1]), K.baris(grup[2], grup[3])]);
    var tampil = K.centang('Tampilkan di daftar kelas', k.tampil), pro = d.versi >= 3 ? promosi(k, nama) : null, guru = d.pengajar.filter(function (g) { return g.status === 'aktif'; }).map(function (g) { var c = K.centang(g.nama + (g.bidang ? ', ' + g.bidang : ''), k.guru.indexOf(g.id) >= 0); c.dataset.id = g.id; return c; });
    dialog(lama ? 'Ubah kelas' : 'Buat kelas', [nama, alamat, K.baris(jenis, jenjang), status, ket, d.versi >= 4 ? termasuk : '', d.versi ? untuk : '', d.versi ? capaian : '', jadwal, K.baris(mulai, selesai), K.baris(harga, satuan), d.versi >= 4 ? kotakGrup : '', d.versi >= 4 ? seri : '', K.baris(kuota, honor), tempat, tampil, pro ? pro.isi : '',
      el('fieldset', [el('legend', 'Pengajar')].concat(guru.length ? guru : [el('p', 'Belum ada pengajar aktif. Setujui lamaran dulu, lalu pasangkan di sini.', { 'class': 'muted' })]))], lama ? 'Simpan' : 'Buat kelas', function () {
      return K.rpc('kelola_kursus_simpan', { kode: alamat.masukan.value, p: Object.assign({ baru: !lama, untuk: untuk.masukan.value, capaian: capaian.masukan.value, nama: nama.masukan.value, jenis: jenis.masukan.value, jenjang: jenjang.masukan.value, status: status.masukan.value, ket: ket.masukan.value, jadwal: jadwal.masukan.value, mulai: mulai.masukan.value, selesai: selesai.masukan.value,
        harga: Number(harga.masukan.value), satuan: satuan.masukan.value, kuota: Number(kuota.masukan.value), honor: Number(honor.masukan.value), tempat: tempat.masukan.value, tampil: tampil.masukan.checked, pengajar: guru.filter(function (c) { return c.masukan.checked; }).map(function (c) { return c.dataset.id; }) }, d.versi >= 4 ? { termasuk: termasuk.masukan.value, seri: seri.masukan.value, grup: grup.map(function (x, i) { return { orang: i + 2, total: Number(x.masukan.value) }; }).filter(function (g) { return g.total > 0; }) } : {}, pro ? pro.nilai() : {}) });
    }, lama ? 'Kelas disimpan.' : 'Kelas dibuat.').then(function (ya) { if (ya) terbuka[alamat.masukan.value] = true; });
  }
  var terbuka = {};
  function tambahMurid(k) {
    var surel = A.isian('Email akun murid', { type: 'email', required: true, maxlength: 120 }, 'Muridnya harus sudah punya akun di situs ini.'), sampai = A.isian('Terbuka sampai', { type: 'date' }, 'Boleh kosong.');
    dialog('Tambah murid ke ' + k.nama, [surel, sampai], 'Tambahkan', function () { return K.rpc('kelola_kursus_murid', { kode: k.slug, p: { surel: surel.masukan.value, status: 'aktif', sampai: sampai.masukan.value } }); }, 'Murid ditambahkan.');
  }
  // the same class for a new group: tutors, syllabus and quizzes, not the pupils and sessions
  function salin(k) {
    var nama = A.isian('Nama kelas baru', { maxlength: 120, required: true, nilai: k.nama + ' (baru)' }), alamat = A.isian('Alamat halaman', { maxlength: 60, required: true, pattern: '[a-z0-9][a-z0-9\\-]*[a-z0-9]', nilai: (k.slug + '-2').slice(0, 60) }, 'Huruf kecil, angka, dan tanda hubung.');
    dialog('Salin ' + k.nama, [el('p', 'Pengajar, silabus, dan semua tugas ikut disalin. Murid, sesi, dan nilainya tidak. Kelas barunya masih draf, dan tugasnya tersembunyi.'), nama, alamat], 'Salin kelas', function () { return K.rpc('kelola_kursus_salin', { kode: k.slug, p: { kode: alamat.masukan.value, nama: nama.masukan.value } }); }, 'Kelas disalin sebagai draf.').then(function (ya) { if (ya) terbuka[alamat.masukan.value] = true; });
  }
  function kelas(k) {
    var a = ARTI[k.status], hariIni = K.isoHari(Date.now()), guru = d.pengajar.filter(function (g) { return k.guru.indexOf(g.id) >= 0; }), murid = k.murid.filter(function (m) { return m.status === 'aktif' || m.status === 'berhenti'; });
    var x = el('details', [el('summary', [el('span', [el('strong', k.nama), el('span', [K.JENIS[k.jenis], k.jenjang, k.jadwal, guru.map(function (g) { return g.nama; }).join(', ') || 'belum ada pengajar'].filter(Boolean).join(', '))], { 'class': 'ks-sesi-nama' }),
      el('span', [k.telat ? K.pil(k.telat + ' jurnal terlambat', 'tunggu') : '', K.pil(k.terisi + (k.kuota ? '/' + k.kuota : '') + ' murid'), K.pil(a[0], a[1])], { 'class': 'ks-pil-baris' })]),
    el('div', [el('p', [el('a', 'Buka ruang kelas', { 'class': 'btn', href: 'kursus/ruang.html?k=' + k.slug }), A.tombol('Ubah kelas', function () { kelasBaru(k); }, true), A.tombol('Tambah murid', function () { tambahMurid(k); }, true), d.versi ? A.tombol('Salin', function () { salin(k); }, true) : '',
      A.tombol('Hapus', function () { dialog('Hapus ' + k.nama + '?', el('p', 'Hanya kelas tanpa murid dan tanpa jurnal yang bisa dihapus. Sesi, materi, dan tugasnya ikut terhapus.'), 'Hapus kelas', function () { return K.rpc('kelola_kursus_hapus', { kode: k.slug }); }, 'Kelas dihapus.', true); }, true)], { 'class': 'akun-actions' }),
      k.tampil && k.jenis !== 'privat' && (k.status === 'buka' || k.status === 'jalan') ? el('p', [el('a', 'Halaman kelas', { href: 'kursus/kelas.html?k=' + k.slug }), k.status === 'buka' ? el('a', 'Lihat pop-up', { href: 'index.html?promo=' + k.slug, target: '_blank' }) : '', el('button', 'Salin tautan', { type: 'button', onclick: function () { A.salin(new URL('kursus/kelas.html?k=' + k.slug, location.href).href, 'Tautan kelas disalin.'); } }),
        k.unggulan ? K.pil('Di bagian atas', 'beres') : '', k.promo && k.status === 'buka' && window.PBKelas.sisa(k) && !(k.promo_sampai && k.promo_sampai < hariIni) ? K.pil('Di pop-up', 'beres') : ''], { 'class': 'kp-tautan' }) : '',
      k.berikut ? el('p', 'Sesi berikutnya ' + K.tanggal(k.berikut) + ', ' + K.jam(k.berikut) + ' WIB.') : k.status === 'jalan' ? el('p', 'Belum ada sesi berikutnya yang dijadwalkan.', { 'class': 'muted' }) : '',
      d.versi && !k.bab && k.status !== 'selesai' ? el('p', 'Silabusnya belum ditulis. Pengajar atau kamu bisa mengisinya di ruang kelas.', { 'class': 'muted' }) : '',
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
    if (!d.kelas.length) return [K.kosong('Belum ada kelas', 'Buat kelas pertama sebagai draf, pasangkan pengajarnya, lalu buka pendaftarannya kalau sudah siap. Sampai saat itu halaman Kelas tetap bertuliskan "Segera hadir".', A.tombol('Buat kelas', function () { kelasBaru(); }))];
    var kotak = el('div', null, { 'class': 'ks-sesi' }), B = { aktif: d.kelas.filter(function (k) { return k.status !== 'selesai'; }), selesai: d.kelas.filter(function (k) { return k.status === 'selesai'; }) };
    function lukis(v) { saringKelas = v; kotak.replaceChildren.apply(kotak, B[v].length ? B[v].map(kelas) : [el('p', 'Tidak ada kelas di sini.', { 'class': 'ka-info' })]); }
    lukis(saringKelas);
    return [el('p', A.tombol('Buat kelas', function () { kelasBaru(); }), { 'class': 'akun-actions' }), K.saring([['aktif', 'Berjalan dan draf (' + B.aktif.length + ')'], ['selesai', 'Selesai (' + B.selesai.length + ')']], saringKelas, lukis, 'Kelas'), kotak];
  }

  // ---------------------------------------------------------------- calendar of all classes
  // the months around now, asked once and kept until something changes
  function sesiBulanan() {
    if (bulanan) return bulanan;
    var L = []; for (var i = -1; i < 4; i++) { var x = new Date(K.isoHari(Date.now()).slice(0, 7) + '-15T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + i); L.push(x.toISOString().slice(0, 7)); }
    return bulanan = Promise.all(L.map(function (b) { return K.rpc('kelola_kursus_jadwal', { bulan: b }); })).then(function (S) { return [].concat.apply([], S); });
  }
  function denganSesi(gambar) {
    var kotak = el('div', el('p', 'Memuat jadwal…', { 'class': 'muted' }));
    sesiBulanan().then(function (S) { kotak.replaceChildren(); A.tambah(kotak, gambar(S)); }, function (e) { bulanan = null; kotak.replaceChildren(el('p', A.pesan(e), { 'class': 'ka-info' })); });
    return kotak;
  }
  function ruang(s) { return 'kursus/ruang.html?k=' + s.kursus + '#sesi-' + s.no; }
  function jadwal() {
    if (!d.versi) return perlusql();
    return [denganSesi(function (S) {
      var tanpa = S.filter(function (s) { return s.status === 'jadwal' && s.mulai > Date.now() && !s.guru.length; });
      return [tanpa.length ? el('p', tanpa.length + ' sesi mendatang belum punya pengajar.', { 'class': 'ka-info' }) : '', P.penggaris({ sesi: S, ke: ruang }), P.bagian('Sebulan', K.kalender(S, P.agenda(ruang)))];
    })];
  }
  function perlusql() { return [K.kosong('Bagian ini belum menyala', 'Jalankan lagi seluruh isi supabase/kursus.sql di SQL Editor Supabase, lalu muat ulang halaman ini. Data yang sudah ada tidak berubah.')]; }

  // ---------------------------------------------------------------- overview
  function ringkasan() {
    var aktif = d.kelas.filter(function (k) { return k.status === 'buka' || k.status === 'jalan'; }), kini = K.isoHari(Date.now()), pekan = K.isoHari(Date.now() + 7 * 86400000), murid = {}, daftar = 0, L = [];
    d.kelas.forEach(function (k) { k.murid.forEach(function (m) { if (m.status === 'menunggu') daftar++; if (m.status === 'aktif' && k.status !== 'selesai' && !(m.sampai && m.sampai < kini)) murid[m.id] = 1; }); });
    var lamar = d.pengajar.filter(function (g) { return g.status === 'menunggu'; }).length, bukti = (d.tagihan || []).filter(function (t) { return t.status === 'diperiksa'; }).length, tiket = d.tiket.filter(function (t) { return t.status === 'baru'; }).length, utang = (d.tagihan || []).filter(function (t) { return t.status === 'belum'; });
    if (daftar) L.push({ judul: daftar + ' pendaftaran menunggu', ket: 'Periksa transfernya, lalu terima.', href: '#permintaan' });
    if (bukti) L.push({ judul: bukti + ' bukti transfer untuk diperiksa', ket: 'Cocokkan dengan mutasi rekening.', href: '#permintaan' });
    if (lamar) L.push({ judul: lamar + ' lamaran pengajar', ket: 'Baca pengalamannya, lalu putuskan.', href: '#permintaan' });
    if (tiket) L.push({ judul: tiket + ' pesan baru', ket: 'Pertanyaan, laporan, atau permintaan pengganti.', href: '#tiket' });
    aktif.forEach(function (k) {
      if (!k.guru.length) L.push({ judul: k.nama + ' belum punya pengajar', href: '#kelas', k: k.slug, tanda: 'kelas', dekat: true });
      if (k.telat) L.push({ judul: k.telat + ' jurnal ' + k.nama + ' belum diisi', ket: k.pengajar.map(function (g) { return g.nama; }).join(', '), href: 'kursus/ruang.html?k=' + k.slug, k: k.slug, tanda: 'terlambat', dekat: true });
      if (k.status === 'jalan' && !k.berikut) L.push({ judul: k.nama + ' tidak punya sesi berikutnya', href: 'kursus/ruang.html?k=' + k.slug, k: k.slug, tanda: 'jadwal' });
      var habis = k.murid.filter(function (m) { return m.status === 'aktif' && m.sampai && m.sampai <= pekan; }).length;
      if (habis) L.push({ judul: habis + ' murid ' + k.nama + ' hampir atau sudah habis masanya', href: '#murid', k: k.slug, tanda: 'tagihan' });
    });
    function kelasBaris(k) { return P.kelas(k, 'kursus/ruang.html?k=' + k.slug, [k.terisi + (k.kuota ? ' dari ' + k.kuota : '') + ' murid', k.pengajar.map(function (g) { return g.nama; }).join(', ') || 'belum ada pengajar'].join(', ')); }
    return [el('header', [el('h1', P.sapa(P.namaku())), el('p', L.length ? 'Ada ' + L.length + ' hal yang menunggu keputusanmu.' : 'Tidak ada yang menunggu.')], { 'class': 'rk-sapa' }), d.versi ? '' : el('p', 'Tagihan, jadwal semua kelas, pengumuman, silabus, tanya jawab, dan ruang orang tua belum menyala. Jalankan lagi seluruh isi supabase/kursus.sql di SQL Editor Supabase.', { 'class': 'ka-info' }),
      P.angka([['murid aktif', String(Object.keys(murid).length)], ['kelas berjalan', String(aktif.length)], ['pengajar aktif', String(d.pengajar.filter(function (g) { return g.status === 'aktif'; }).length)]].concat(d.versi ? [['belum dibayar', K.rupiah(utang.reduce(function (a, t) { return a + t.jumlah; }, 0))]] : [])),
      d.versi && aktif.length ? denganSesi(function (S) { return P.penggaris({ sesi: S, ke: ruang }); }) : '',
      el('div', [el('div', [P.bagian('Kelas', aktif.length ? P.daftarKelas(aktif.map(kelasBaris)) : K.kosong(d.kelas.length ? 'Belum ada kelas yang dibuka' : 'Belum ada kelas', 'Buat kelas sebagai draf, pasangkan pengajarnya, lalu buka pendaftarannya.', el('a', 'Ke daftar kelas', { 'class': 'btn', href: '#kelas' }))), d.versi ? P.bagian('Kata murid', X.umpan(c, 5)) : '']),
        el('div', P.bagian('Menunggu keputusanmu', P.perlu(L, 'Pendaftaran, pembayaran, dan pesan sudah beres.')))], { 'class': 'rk-dua' })];
  }

  // ---------------------------------------------------------------- tutors
  var GURU = { menunggu: ['Menunggu', 'tunggu'], aktif: ['Aktif', 'beres'], henti: ['Dihentikan', 'batal'], ditolak: ['Tidak diterima', 'batal'] };
  function aturGuru(g, status, kata) {
    var catatan = A.isian('Catatan untuk ' + g.nama, { maxlength: 400 });
    return A.tombol(kata, function () { dialog(kata + ' ' + g.nama + '?', [status === 'henti' ? el('p', 'Aksesnya ke semua kelas ditutup. Rekap mengajarnya tetap bisa dibuka.') : '', catatan], kata, function () { return K.rpc('kelola_kursus_pengajar', { siapa: g.id, p: { status: status, catatan: catatan.masukan.value } }); }, 'Tersimpan.', status !== 'aktif'); }, status !== 'aktif');
  }
  // the whole application in groups; opening it tells the applicant that it is being read
  function lamaran(g) {
    var x = el('details', [el('summary', g.status === 'menunggu' ? 'Baca lamaran' : 'Lamaran dan perkenalan'), el('div', window.PBLamaran.lukis(g), { 'class': 'ks-lamaran-isi' })], { 'class': 'ks-lamaran' });
    x.addEventListener('toggle', function () { if (x.open && g.status === 'menunggu' && !g.dibaca && g.lamaran) { g.dibaca = Date.now(); K.rpc('kelola_kursus_lamaran_baca', { siapa: g.id }).catch(function () { g.dibaca = null; }); } });
    return x;
  }
  function pelamar(g) {
    var l = g.lamaran || {}, tunggu = g.status === 'menunggu';
    var kls = d.kelas.filter(function (k) { return k.guru.indexOf(g.id) >= 0; });
    return el('li', [el('div', [el('strong', g.nama), kontak(g), el('span', g.jenjang.join(', ') + ': ' + g.bidang), tunggu && l.lama ? el('span', ['Mengajar: ' + l.lama.toLowerCase(), l.jam + ' per minggu', l.kelas_nama ? 'melamar ' + l.kelas_nama : ''].filter(Boolean).join(', ')) : '', tunggu ? el('span', 'Dikirim ' + K.tglPendek(g.dibuat) + (g.dibaca ? ', sudah dibaca' : g.lamaran ? ', belum dibaca' : ''), { 'class': 'muted' }) : '', kls.length ? el('span', 'Mengajar ' + kls.map(function (k) { return k.nama; }).join(', ')) : '', g.status === 'aktif' ? el('span', (g.waktu.length ? g.waktu.length + ' jam luang per minggu' : 'Belum mengisi waktu luang') + (g.ganti ? ', bersedia menggantikan' : ''), { 'class': 'muted' }) : '', X.rataPengajar(c, g.nama) ? el('span', X.rataPengajar(c, g.nama)) : '']),
    el('p', [K.pil(GURU[g.status][0], GURU[g.status][1]), g.status !== 'aktif' ? aturGuru(g, 'aktif', g.status === 'henti' ? 'Aktifkan lagi' : 'Terima') : '', g.status === 'menunggu' ? aturGuru(g, 'ditolak', 'Tolak') : '', g.status === 'aktif' ? aturGuru(g, 'henti', 'Hentikan') : ''], { 'class': 'akun-actions' }), lamaran(g)]);
  }
  function tabPengajar() {
    return [d.pengajar.length ? el('ul', d.pengajar.map(pelamar), { 'class': 'ks-baris' }) : K.kosong('Belum ada pengajar', 'Calon pengajar mendaftar akun biasa, lalu mengisi lamaran di halaman Jadi pengajar. Bagikan tautan halaman itu kepada mereka.', A.tombol('Salin tautan lamaran', function () { A.salin(new URL('jadi-pengajar.html', location.href).href, 'Tautan disalin.'); }))];
  }

  function muat() {
    return K.rpc('kelola_kursus').then(function (x) {
      d = x; bulanan = null; c = { d: d, muat: muat, dialog: dialog, lakukan: lakukan, kontak: kontak };
      function baru(isi) { return d.versi ? isi : perlusql; }
      K.layar(akar, { ringkasan: ['Ringkasan', ringkasan, true], permintaan: ['Permintaan', tabPermintaan], kelas: ['Kelas', tabKelas], jadwal: ['Jadwal', jadwal], murid: ['Murid', X.murid(c)], pengajar: ['Pengajar', tabPengajar],
        tagihan: ['Tagihan', baru(X.tagihan(c))], honor: ['Honor', X.honor(c)], tiket: ['Pesan masuk', X.tiket(c)], kabar: ['Pengumuman', baru(X.kabar(c))] });
    });
  }
  function awal() { muat().catch(K.galatHalaman(akar, awal)); }
  awal();
})();

// konsol.html: the figures of the whole site, the record of changes, and the rules of "on time".
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, G = window.KonsolGrafik, X = window.Konsol, bulan = '6', bagian = 'uang';
  function persen(a, b) { return b ? Math.round(100 * a / b) : null; }
  function kartu(judul, isi, aksi, ket) { return el('section', [el('header', [el('div', [el('h2', judul), ket ? el('p', ket) : '']), aksi || ''])].concat(isi), { 'class': 'kn-kartu' }); }
  function rp(n) { return (n < 0 ? '−' : '') + K.rupiah(Math.abs(n)); }
  function nol(L, kepala, baris, kosong) { return L.length ? G.tabel(kepala, L.map(baris)) : el('p', kosong, { 'class': 'kn-kosong' }); }

  X.statistik = function () {
    var isi = X.kotak(function () { return X.rpc('kelola_konsol_statistik', { bulan: Number(bulan) }); }, function (d) {
      function deret(k) { return d.bulan.map(function (b) { return Number((d.deret[k] || {})[b] || 0); }); }
      function total(k) { return deret(k).reduce(function (a, b) { return a + b; }, 0); }
      function grafik(o) { return G.grafik(Object.assign({ bulan: d.bulan }, o)); }
      function angka(L) { return el('dl', L.map(function (x) { return el('div', [el('dt', x[0]), el('dd', x[1]), x[2] ? el('dd', x[2], { 'class': 'kecil' }) : '']); }), { 'class': 'kn-angka' }); }
      var masuk = total('kursus') + total('buku'), honor = total('honor');
      var B = {
        uang: function () {
          return [angka([['Uang masuk', rp(masuk)], ['Honor pengajar', rp(honor)], ['Sisa setelah honor', rp(masuk - honor), 'biaya lain tidak dicatat di situs'], ['Belum dibayar murid', rp(d.kelas.reduce(function (a, k) { return a + k.piutang; }, 0))]]),
            el('div', [grafik({ judul: 'Uang masuk', ket: 'Menurut bulan pembayaran diterima', uang: true, format: K.rupiah, deret: [{ nama: 'Kelas', nilai: deret('kursus') }, { nama: 'Buku', nilai: deret('buku') }] }), grafik({ judul: 'Honor pengajar', ket: 'Menurut bulan sesinya, sudah atau belum ditransfer', uang: true, format: K.rupiah, deret: [{ nama: 'Honor', nilai: deret('honor') }] })], { 'class': 'kn-dua kn-rata' }),
            kartu('Per kelas', nol(d.kelas, ['Kelas', 'Uang masuk', 'Honor', 'Selisih', 'Belum dibayar'], function (k) { return [k.nama, rp(k.masuk), rp(k.honor), rp(k.masuk - k.honor), rp(k.piutang)]; }, 'Belum ada kelas.'), X.csv('uang', function () { return [['Bulan', 'Kelas', 'Buku', 'Honor', 'Sisa']].concat(d.bulan.map(function (b, i) { var a = deret('kursus')[i], c = deret('buku')[i], h = deret('honor')[i]; return [b, a, c, h, a + c - h]; })); }))];
        },
        kelas: function () {
          var hadir = d.bulan.map(function (b, i) { return persen(deret('hadir')[i], deret('dicek')[i]); });
          return [angka([['Sesi diajar', A.angka(total('sesi')), total('batal') ? total('batal') + ' dibatalkan' : ''], ['Jam mengajar', A.angka(Math.round(total('menit') / 6) / 10)], ['Kehadiran murid', total('dicek') ? persen(total('hadir'), total('dicek')) + '%' : '-'], ['Murid baru di kelas', A.angka(total('murid'))]]),
            el('div', [grafik({ judul: 'Sesi per bulan', deret: [{ nama: 'Diajar', nilai: deret('sesi') }, { nama: 'Dibatalkan', nilai: deret('batal') }] }), grafik({ judul: 'Kehadiran murid', ket: 'Bagian murid yang hadir, dari jurnal', garis: true, maks: 100, format: function (v) { return v + '%'; }, deret: [{ nama: 'Kehadiran', nilai: hadir }] })], { 'class': 'kn-dua kn-rata' }),
            kartu('Per kelas', nol(d.kelas, ['Kelas', 'Murid', 'Sesi', 'Kehadiran', 'Penilaian murid'], function (k) { var h = persen(k.hadir, k.dicek); return [el('a', k.nama, { href: 'kursus/ruang.html?k=' + k.slug }), k.murid + (k.kuota ? ' / ' + k.kuota : ''), A.angka(k.selesai), h == null ? '-' : h + '%', k.nilai ? A.angka(k.nilai) + ' / 5' : '-']; }, 'Belum ada kelas.'), X.csv('kelas', function () { return [['Kelas', 'Status', 'Murid', 'Kuota', 'Sesi', 'Hadir', 'Dicatat', 'Penilaian', 'Uang masuk', 'Honor']].concat(d.kelas.map(function (k) { return [k.nama, k.status, k.murid, k.kuota || '', k.selesai, k.hadir, k.dicek, k.nilai || '', k.masuk, k.honor]; })); })),
            kartu('Per pengajar', nol(d.pengajar, ['Pengajar', 'Sesi', 'Jam', 'Penilaian murid', 'Honor', 'Belum ditransfer'], function (g) { return [g.nama, A.angka(g.sesi), A.angka(Math.round(g.menit / 6) / 10), g.nilai ? A.angka(g.nilai) + ' / 5 (' + g.penilai + ')' : '-', rp(g.honor), rp(g.belum)]; }, 'Belum ada pengajar.'), X.csv('pengajar', function () { return [['Pengajar', 'Status', 'Sesi', 'Menit', 'Penilaian', 'Jumlah penilai', 'Honor', 'Belum ditransfer']].concat(d.pengajar.map(function (g) { return [g.nama, g.status, g.sesi, g.menit, g.nilai || '', g.penilai, g.honor, g.belum]; })); }), 'Ketepatan waktunya ada di halaman Ketepatan pengajar.')];
        },
        kontes: function () {
          return [angka([['Kontes', A.angka(d.kontes.length)], ['Peserta yang mulai', A.angka(total('peserta'))], ['Selesai mengumpulkan', (function () { var i = d.kontes.reduce(function (a, k) { return a + k.ikut; }, 0), n = d.kontes.reduce(function (a, k) { return a + k.kumpul; }, 0); return i ? persen(n, i) + '%' : '-'; })()]]),
            grafik({ judul: 'Peserta kontes per bulan', deret: [{ nama: 'Peserta', nilai: deret('peserta') }] }),
            kartu('Kontes', nol(d.kontes, ['Kontes', ' Waktu', 'Mendaftar', 'Mulai', 'Mengumpulkan', 'Penilaian'], function (k) { return [el('a', [k.nama, k.penyewa ? el('small', k.penyewa) : ''], { href: 'kelola-kontes.html?k=' + k.slug }), K.tglPendek(k.mulai), A.angka(k.daftar), A.angka(k.ikut), A.angka(k.kumpul), k.nilai ? A.angka(k.nilai) + ' / 5' : '-']; }, 'Belum ada kontes di rentang ini.'), X.csv('kontes', function () { return [['Kontes', 'Mulai', 'Penyewa', 'Mendaftar', 'Mulai mengerjakan', 'Mengumpulkan', 'Penilaian']].concat(d.kontes.map(function (k) { return [k.nama, K.isoHari(k.mulai), k.penyewa || '', k.daftar, k.ikut, k.kumpul, k.nilai || '']; })); }))];
        },
        situs: function () {
          return [angka([['Anggota baru', A.angka(total('anggota'))], ['Soal ditandai selesai', A.angka(total('latihan'))], ['Komentar diskusi', A.angka(total('diskusi'))]]),
            el('div', [grafik({ judul: 'Anggota baru', deret: [{ nama: 'Anggota', nilai: deret('anggota') }] }), grafik({ judul: 'Soal yang diselesaikan', ket: 'Oleh anggota yang masuk dengan akun', deret: [{ nama: 'Soal', nilai: deret('latihan') }] })], { 'class': 'kn-dua kn-rata' }),
            el('div', [G.batang('Jenjang anggota', d.jenjang, 'Semua anggota, bukan hanya yang baru'), G.batang('Provinsi terbanyak', d.provinsi, 'Delapan teratas')], { 'class': 'kn-dua kn-rata' })];
        },
      };
      var isi = el('div');
      function lukis(v) { bagian = v; isi.replaceChildren(); A.tambah(isi, B[v]()); }
      lukis(bagian);
      return [K.saring([['uang', 'Uang'], ['kelas', 'Kelas dan pengajar'], ['kontes', 'Kontes'], ['situs', 'Anggota situs']], bagian, lukis, 'Bagian statistik'), isi];
    });
    var pilih = K.pilihan('Rentang', [['3', '3 bulan'], ['6', '6 bulan'], ['12', '12 bulan'], ['24', '24 bulan']], bulan);
    pilih.masukan.addEventListener('change', function () { bulan = pilih.masukan.value; isi.segar(); });
    return [X.kepala('Statistik', 'Uang, kelas, kontes, dan anggota dalam satu tempat.', pilih), isi];
  };

  // ---------------------------------------------------------------- the record of changes
  var BENDA = { kursus: 'kelas', kursus_murid: 'murid', pengajar: 'pengajar', kursus_tagihan: 'tagihan', kursus_sesi: 'sesi', konsol_tinjau: 'tinjauan jurnal', kursus_ingat: 'pengingat', kursus_masuk: 'waktu mulai', keanggotaan: 'keanggotaan buku', pesanan: 'pesanan buku', kontes: 'kontes', lembaga: 'penyewa', blokir: 'blokir diskusi', laporan_soal: 'laporan soal', komentar: 'komentar', pengaturan: 'aturan ketepatan' };
  var AKSI = { buat: 'Menambah', ubah: 'Mengubah', hapus: 'Menghapus' }, KOLOM = { nama: 'nama', status: 'status', harga: 'harga', honor: 'honor', kuota: 'kuota', mulai: 'mulai', selesai: 'selesai', tampil: 'tampil di daftar', sampai: 'berlaku sampai', jumlah: 'jumlah', tenggat: 'tenggat', pengajar: 'pengajar', dibayar: 'honor ditransfer', catatan: 'catatan', kelas: 'kelas buku', terbit: 'terbit', rilis: 'hasil dibuka', arsip: 'arsip', paket: 'paket', alasan: 'alasan', hal: 'tentang', waktu: 'waktu' };
  function rupa(k, v) {
    if (v === null || v === '' || v === '-') return 'kosong';
    if (v === true || v === false) return v ? 'ya' : 'tidak';
    if (/^(harga|honor|jumlah)$/.test(k)) return rp(v);
    if (Array.isArray(v)) return v.join(', ');
    if (/^\d{4}-\d\d-\d\dT/.test(v)) return A.jamPendek(v);
    if (/^\d{4}-\d\d-\d\d$/.test(v)) return K.tglIso(v);
    return String(v).slice(0, 120);
  }
  function rincian(j) {
    return Object.keys(j.ubah).filter(function (k) { return KOLOM[k] && !(k === 'pengajar' && j.tabel === 'kursus_sesi'); }).map(function (k) {
      var v = j.ubah[k];
      return j.aksi === 'ubah' && Array.isArray(v) ? KOLOM[k] + ' ' + rupa(k, v[0]) + ' menjadi ' + rupa(k, v[1]) : j.aksi === 'buat' && v !== null && v !== '' && v !== '-' && v !== false && v !== 0 ? KOLOM[k] + ' ' + rupa(k, v) : '';
    }).filter(Boolean).join('; ');
  }
  X.daftarJejak = function (L) {
    return L.length ? el('ol', L.map(function (j) {
      return el('li', [el('time', K.kapan(j.waktu) + ', ' + K.jam(j.waktu)), el('div', [el('strong', [AKSI[j.aksi], BENDA[j.tabel] || j.tabel, [j.hal === '-' ? 'baru' : j.hal, j.orang].filter(Boolean).join(', ')].filter(Boolean).join(' ')), el('span', [j.kelas && j.kelas !== j.hal ? j.kelas : '', rincian(j)].filter(Boolean).join('. '))]), el('span', j.oleh)]);
    }), { 'class': 'kn-jejak' }) : el('p', 'Belum ada perubahan yang tercatat. Catatan dimulai sejak konsol dipasang.', { 'class': 'kn-kosong' });
  };
  X.jejak = function () {
    var L = [], kotak = X.kotak(function () { return X.rpc('kelola_konsol_jejak', { sebelum: L.length ? L[L.length - 1].no : null }); }, function (d) {
      L = L.concat(d);
      return [kartuJejak(), d.length === 100 ? el('p', A.tombol('Lebih lama', kotak.segar, true), { 'class': 'akun-actions' }) : ''];
    });
    function kartuJejak() { return el('section', X.daftarJejak(L), { 'class': 'kn-kartu' }); }
    return [X.kepala('Catatan perubahan', 'Apa yang diubah pengelola di kelas, uang, kontes, dan anggota. Disimpan 400 hari.', X.csv('perubahan', function () { return [['Waktu', 'Pengelola', 'Aksi', 'Jenis', 'Hal', 'Orang', 'Kelas', 'Rincian']].concat(L.map(function (j) { return [A.jamPendek(j.waktu), j.oleh, AKSI[j.aksi], BENDA[j.tabel] || j.tabel, j.hal, j.orang, j.kelas, rincian(j)]; })); })), kotak];
  };

  // ---------------------------------------------------------------- the rules
  X.aturan = function () {
    return [X.kepala('Aturan ketepatan', 'Batas waktu yang dipakai di halaman Ketepatan pengajar. Perubahan berlaku untuk semua sesi, juga yang sudah lewat.'), X.kotak(function () { return X.rpc('kelola_konsol'); }, function (d) {
      var a = d.aturan; X.simpanAturan(a);
      function angka(t, k, min, maks, ket) { var x = A.isian(t, { type: 'number', min: min, max: maks, required: true, nilai: a[k] }, ket); x.k = k; return x; }
      var F = [angka('Mulai sesi, menit setelah jadwal', 'masuk', 0, 60, 'Pengajar menekan Mulai sesi di halaman Mengajar.'), angka('Materi, jam sebelum sesi', 'materi', 0, 168, '0 berarti paling lambat saat sesi dimulai.'), angka('Jurnal, jam setelah sesi', 'jurnal', 1, 336), angka('Rekaman, jam setelah sesi', 'rekaman', 1, 336, 'Tautan Google Drive di jurnal sesi.')];
      var wm = K.centang('Setiap sesi harus punya materi', a.wajib_materi), wr = K.centang('Setiap sesi harus punya rekaman', a.wajib_rekaman), b = el('button', 'Simpan aturan', { type: 'submit', 'class': 'btn' });
      var f = el('form', [el('div', F, { 'class': 'kn-form' }), wm, wr, el('p', b, { 'class': 'akun-actions' })], { 'class': 'kn-kartu' });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault(); b.disabled = true;
        var p = { wajib_materi: wm.masukan.checked, wajib_rekaman: wr.masukan.checked }; F.forEach(function (x) { p[x.k] = Number(x.masukan.value); });
        X.rpc('kelola_konsol_aturan', { p: p }).then(function () { X.simpanAturan(Object.assign({}, a, p)); A.bilang('Aturan disimpan.', 'ok'); }, X.gagal).then(function () { b.disabled = false; });
      });
      return [f, el('section', [el('h2', 'Pengelola situs'), el('p', d.pengelola.join(', ')), el('p', 'Pengelola baru hanya bisa ditambahkan dari SQL Editor Supabase, supaya akun yang bocor tidak bisa mengangkat pengelola lain.', { 'class': 'muted' })], { 'class': 'kn-kartu' })];
    })];
  };
})();

// More tools of a tutor on kursus/ruang.html: writing the syllabus, the table of homework and
// simulations with approval and statistics, and writing reports. Loaded only for tutors and managers,
// after kursus-guru-sesi.js. A quiz with a time limit is a simulation; it needs the approval of a
// manager before pupils can see it, unless the class has that switched off (supabase/alat-kursus.sql).
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, G = window.KursusGuru;

  // ---------------------------------------------------------------- syllabus
  function sunting(c) {
    var daftar = el('div', null, { 'class': 'rk-bab-tulis' });
    function baris(b) {
      var judul = A.isian('Judul bab', { maxlength: 160, required: true, nilai: b.judul || '' }), ket = A.isian('Isi bab', { rows: 2, maxlength: 600, nilai: b.ket || '', placeholder: 'Boleh kosong' }), x;
      function geser(n) { var s = n < 0 ? x.previousElementSibling : x.nextElementSibling; if (s) { if (n < 0) daftar.insertBefore(x, s); else daftar.insertBefore(s, x); } }
      x = el('section', [judul, ket, el('p', [A.tombol('Naik', function () { geser(-1); }, true), A.tombol('Turun', function () { geser(1); }, true), A.tombol('Hapus', function () { x.remove(); }, true)], { 'class': 'akun-actions' })], { 'class': 'ks-soalan' });
      x.baca = function () { var o = { judul: judul.masukan.value, ket: ket.masukan.value }; if (b.no) o.no = b.no; return o; };
      return x;
    }
    (c.d.bab.length ? c.d.bab : [{}]).forEach(function (b) { daftar.appendChild(baris(b)); });
    c.dialog('Silabus ' + c.d.nama, [el('p', 'Silabus terbaca oleh semua orang di halaman kelas. Menghapus bab tidak menghapus sesinya.'), daftar, el('p', A.tombol('Tambah bab', function () { var x = baris({}); daftar.appendChild(x); A.$('input', x).focus(); }, true), { 'class': 'akun-actions' })], 'Simpan silabus', function () {
      return K.rpc('kursus_silabus', { kode: c.kode, p: { bab: Array.prototype.map.call(daftar.children, function (x) { return x.baca(); }) } });
    }, 'Silabus disimpan.');
  }
  G.silabus = function (c) { return A.tombol(c.d.bab.length ? 'Ubah silabus' : 'Tulis silabus', function () { sunting(c); }, !!c.d.bab.length); };
  G.babBeres = function (c, b) { return A.tombol(b.selesai ? 'Buka lagi' : 'Tandai selesai', function () { c.simpan('kursus_bab_beres', { nomor: b.no, sudah: !b.selesai }, b.selesai ? 'Bab dibuka lagi.' : 'Bab ditandai selesai.').catch(A.gagal); }, true); };

  // ---------------------------------------------------------------- homework and simulations
  function salin(c, t) {
    K.rpc('kursus_saya').then(function (s) {
      var L = [[c.kode, c.d.nama + ' (kelas ini)']].concat(s.mengajar.filter(function (k) { return k.slug !== c.kode && !k.ganti; }).map(function (k) { return [k.slug, k.nama]; }));
      var ke = K.pilihan('Salin ke kelas', L, L[L.length > 1 ? 1 : 0][0]);
      return A.dialog('Salin "' + t.judul + '"', [el('p', 'Salinannya masih tersembunyi. Atur waktunya di kelas tujuan, lalu tampilkan.'), ke], 'Salin', function () {
        return K.rpc('kursus_tugas_salin', { nomor: t.no, kode: ke.masukan.value }).then(function (n) {
          // the protection goes along; without supabase/jaga-ujian.sql there is none
          return K.rpc('ujian_info', { jenis: 'kuis', kunci: String(t.no) }).then(function (r) { return Object.keys(r.jaga).length ? K.rpc('ujian_atur', { nomor: n, p: r.jaga }) : null; }).catch(function (e) { if (e.status !== 404) A.bilang('Tugas disalin, tetapi pengawasannya tidak ikut. Atur lagi di salinannya.', 'no'); });
        });
      })
        .then(function (ya) { if (ya) c.muat().then(function () { A.bilang('Tugas disalin.', 'ok'); }); });
    }).catch(A.gagal);
  }
  // how the class did: average, spread, and each problem from the hardest
  function statistik(t) {
    K.rpc('kursus_tugas_guru', { nomor: t.no }).then(function (d) {
      var L = d.murid.filter(function (m) { return m.selesai; }), belum = d.murid.filter(function (m) { return !m.selesai; }), tutup = el('button', 'Tutup', { type: 'button', 'class': 'btn', onclick: function () { x.close(); } }), isi;
      if (!L.length) isi = [K.kosong('Belum ada lembar yang terkumpul', 'Statistik muncul setelah murid mengumpulkan.')];
      else {
        var maks = L[0].total.maks, N = L.map(function (m) { return maks ? 100 * m.total.nilai / maks : 0; }), kotak = [0, 0, 0, 0, 0], rata = N.reduce(function (a, v) { return a + v; }, 0) / N.length;
        N.forEach(function (v) { kotak[Math.max(0, Math.min(4, Math.floor(v / 20)))]++; });
        var soal = d.butir.map(function (b, i) { var J = L.map(function (m) { return m.jawab[i]; }); return { no: b.no, p: b.poin ? Math.max(0, 100 * J.reduce(function (a, j) { return a + j.nilai; }, 0) / J.length / b.poin) : 0, kosong: J.filter(function (j) { return !j.isi && !j.foto.length; }).length, tunggu: b.jenis === 'uraian' && J.some(function (j) { return !j.manual && (j.isi || j.foto.length); }) }; });
        isi = [K.papan.kartu([{ nama: 'Rata-rata', isi: A.angka(Math.round(rata)) + '%', sisi: K.papan.donat(rata, 'Rata-rata nilai') }, { nama: 'Nilai tengah', isi: A.angka(Math.round(window.KontesLib.median(N))) + '%' }, { nama: 'Tertinggi', isi: A.angka(Math.round(Math.max.apply(null, N))) + '%', ket: 'terendah ' + A.angka(Math.round(Math.min.apply(null, N))) + '%' }, { nama: 'Terkumpul', isi: L.length + ' dari ' + d.murid.length, sisi: K.papan.donat(100 * L.length / d.murid.length, 'Terkumpul') }]),
          el('h3', 'Sebaran nilai'), K.papan.kolom(kotak.map(function (n, i) { return { nama: i * 20 + '–' + (i * 20 + 20) + '%', n: n, teks: n + ' murid' }; }), 'Jumlah murid per rentang nilai'),
          el('h3', 'Tiap soal, dari yang tersulit'), el('ul', soal.slice().sort(function (a, b) { return a.p - b.p; }).map(function (s) { return el('li', [el('strong', 'Soal ' + s.no), K.ukur(s.p, 100, Math.round(s.p) + ' persen dari poin'), el('span', Math.round(s.p) + '%' + (s.tunggu ? ', belum semua dinilai' : s.kosong ? ', ' + s.kosong + ' kosong' : ''))]); }), { 'class': 'ra-soal' })];
      }
      if (belum.length) isi.push(el('h3', 'Belum mengumpulkan'), el('p', belum.map(function (m) { return m.nama + (m.mulai ? ' (sedang mengerjakan)' : ''); }).join(', ')));
      var x = el('dialog', [el('h2', 'Statistik ' + t.judul, { tabindex: '-1', autofocus: '' })].concat(isi, el('p', [el('a', 'Lembar jawaban', { 'class': 'btn btn-ghost', href: 'periksa.html?t=' + t.no }), tutup], { 'class': 'ka-dialog-kaki' })), { 'class': 'kt-dialog ra-statistik', 'aria-label': 'Statistik ' + t.judul });
      x.addEventListener('close', function () { x.remove(); }); document.body.appendChild(x); x.showModal();
    }).catch(A.gagal);
  }
  // the problems on paper, without keys; "save as PDF" is in the print window of the browser
  function cetak(c, t) {
    K.rpc('kursus_tugas_guru', { nomor: t.no }).then(function (d) {
      var x = el('div', [el('h1', d.judul), el('p', [d.nama, d.menit ? d.menit + ' menit' : '', d.butir.length + ' soal'].filter(Boolean).join(', ')), el('p', 'Nama: ______________________________'), d.petunjuk ? K.paragraf(d.petunjuk) : '', el('ol', d.butir.map(function (b) {
        return el('li', [K.isiSoal(b), /^(pilihan|ganda)$/.test(b.jenis) ? el('ol', b.opsi.map(function (o) { return el('li', A.html(K.latex(o))); }), { type: 'A' }) : b.jenis === 'bs' ? el('p', 'Benar / Salah') : '']);
      }))], { 'class': 'ra-naskah' });
      document.body.appendChild(x); document.body.classList.add('ra-cetak', 'boleh-cetak');
      window.addEventListener('afterprint', function () { document.body.classList.remove('ra-cetak', 'boleh-cetak'); x.remove(); }, { once: true });
      setTimeout(function () { window.print(); }, 900); // problems of the bank and pictures are still loading
    }).catch(A.gagal);
  }
  function izinTampil(c, t) {
    if (!t.menit || G.langsung(c)) return 'bebas';
    var u = G.usulan(c, 'simulasi').filter(function (y) { return y.tugas === t.no; })[0];
    return u ? u.status : 'belum';
  }
  var IZIN = { setuju: ['Disetujui', 'beres'], menunggu: ['Menunggu persetujuan', 'tunggu'], revisi: ['Perlu diperbaiki', 'batal'], belum: ['Belum diajukan', ''], bebas: ['Tidak perlu', ''] };
  function baris(c, t) {
    var iz = izinTampil(c, t), u = G.usulan(c, 'simulasi').filter(function (y) { return y.tugas === t.no; })[0], P = IZIN[u && iz === 'bebas' ? u.status : iz], boleh = iz === 'bebas' || iz === 'setuju', jalan = t.tampil && t.buka <= Date.now() && !(t.tutup && t.tutup <= Date.now());
    function atur(p, kabar) { return function () { c.simpan('kursus_tugas_atur', { nomor: t.no, p: p }, kabar).catch(A.gagal); }; }
    function sel(nama, isi) { return el('td', isi, { 'data-nama': nama }); }
    var menu = el('details', [el('summary', 'Lainnya'), el('div', [
      t.mulai ? A.tombol('Statistik', function () { statistik(t); }, true) : '', A.tombol('Cetak atau PDF', function () { cetak(c, t); }, true),
      jalan && c.d.versi && t.kumpul < c.d.murid.length ? A.tombol('Ingatkan', function (ev) { var b = ev.currentTarget; b.disabled = true; K.rpc('kursus_ingatkan', { nomor: t.no }).then(function (n) { A.bilang(n + ' murid yang belum mengumpulkan mendapat kabar.', 'ok'); }, function (e) { b.disabled = false; A.gagal(e); }); }, true) : '',
      A.tombol(t.nilaiTampil ? 'Tahan nilai' : 'Bagikan nilai', atur({ nilaiTampil: !t.nilaiTampil }, t.nilaiTampil ? 'Nilai disembunyikan dari murid.' : 'Murid sekarang bisa melihat nilainya.'), true),
      t.tampil ? A.tombol('Sembunyikan', atur({ tampil: false }, 'Tugas disembunyikan dari murid.'), true) : '',
      el('a', 'Ubah', { 'class': 'btn btn-ghost', href: 'susun.html?k=' + c.kode + '&t=' + t.no }), A.tombol('Salin', function () { salin(c, t); }, true),
      A.tombol('Hapus', function () { c.dialog('Hapus "' + t.judul + '"?', el('p', t.mulai ? t.mulai + ' lembar jawaban, foto, dan nilainya ikut terhapus dan tidak bisa dikembalikan. Kalau hanya ingin menutupnya, pilih Sembunyikan.' : 'Belum ada murid yang mengerjakannya.'), 'Hapus tugas', function () { return K.rpc('kursus_tugas_hapus', { nomor: t.no, yakin: true }); }, 'Tugas dihapus.', true); }, true)])], { 'class': 'ra-menu' });
    var utama = c.d.peran === 'kelola' && u && u.status === 'menunggu' ? G.putus(c, u) : t.perlu ? el('a', 'Nilai', { 'class': 'btn', href: 'periksa.html?t=' + t.no }) : t.tampil ? (t.mulai ? el('a', 'Lihat hasil', { 'class': 'btn btn-ghost', href: 'periksa.html?t=' + t.no }) : '')
      : boleh ? A.tombol('Tampilkan', atur({ tampil: true }, 'Murid sekarang bisa melihat tugas ini.')) : iz === 'menunggu' ? '' : A.tombol(iz === 'revisi' ? 'Ajukan lagi' : 'Minta persetujuan', function () { c.simpan('kursus_simulasi_usul', { nomor: t.no }, 'Terkirim. Pengelola akan memeriksanya.').catch(A.gagal); });
    return el('tr', [el('th', [el('a', t.judul, { href: 'periksa.html?t=' + t.no }), el('small', [t.menit ? 'Simulasi, ' + t.menit + ' menit' : 'Tugas', t.soal + ' soal'].join(', ')), u && u.status === 'revisi' ? el('small', 'Pengelola: ' + u.catatan) : ''], { scope: 'row' }),
      sel('Persetujuan', u || (t.menit && !t.tampil && iz !== 'bebas') ? K.pil(P[0], P[1]) : el('span', 'Tidak perlu', { 'class': 'muted' })), sel('Status', K.pil(t.tampil ? (t.buka > Date.now() ? 'Terjadwal' : t.tutup && t.tutup <= Date.now() ? 'Ditutup' : 'Tampil') : 'Tersembunyi', t.tampil && jalan ? 'beres' : '')),
      sel('Dibuka', t.buka ? A.jamPendek(t.buka) : 'Langsung'), sel('Tenggat', t.tutup ? A.jamPendek(t.tutup) : 'Tanpa tenggat'), sel('Nilai', t.nilaiTampil ? 'Dibagikan' : 'Ditahan'), sel('Terkumpul', t.kumpul + ' dari ' + c.d.murid.length + (t.mulai > t.kumpul ? ', ' + (t.mulai - t.kumpul) + ' berjalan' : '')), sel('Perlu dinilai', t.perlu ? K.pil(String(t.perlu), 'tunggu') : '0'),
      el('td', el('div', [].concat(utama, menu), { 'class': 'akun-actions' }))]);
  }
  G.tugas = function (c) {
    var L = c.d.tugas, baru = el('p', [el('a', 'Buat simulasi', { 'class': 'btn', href: 'susun.html?k=' + c.kode + '&jenis=simulasi' }), el('a', 'Buat tugas', { 'class': 'btn btn-ghost', href: 'susun.html?k=' + c.kode })], { 'class': 'akun-actions' });
    if (!L.length) return K.kosong('Belum ada tugas atau simulasi', 'Simulasi memakai batas waktu, tugas tidak. Tulis soal sendiri atau ambil dari bank soal; pilihan ganda dan isian dinilai otomatis.', baru);
    var jenis = '', badan = el('tbody'), cari = el('input', null, { type: 'search', placeholder: 'Cari judul', 'aria-label': 'Cari judul' });
    function lukis() {
      var q = cari.value.trim().toLowerCase(), S = L.filter(function (t) { return (!jenis || (jenis === 'simulasi' ? t.menit > 0 : jenis === 'tugas' ? !t.menit : t.perlu > 0)) && t.judul.toLowerCase().indexOf(q) >= 0; });
      badan.replaceChildren.apply(badan, S.length ? S.map(function (t) { return baris(c, t); }) : [el('tr', el('td', 'Tidak ada yang cocok.', { colspan: 9 }))]);
    }
    cari.addEventListener('input', lukis); lukis();
    return [el('div', [baru, el('div', [K.saring([['', 'Semua'], ['simulasi', 'Simulasi'], ['tugas', 'Tugas'], ['nilai', 'Perlu dinilai']], '', function (v) { jenis = v; lukis(); }, 'Jenis tugas'), cari], { 'class': 'ra-cari' })], { 'class': 'ks-atas' }),
      el('div', el('table', [el('thead', el('tr', ['Judul', 'Persetujuan', 'Status', 'Dibuka', 'Tenggat', 'Nilai', 'Terkumpul', 'Perlu dinilai', ''].map(function (h) { return el('th', h, { scope: 'col' }); }))), badan]), { 'class': 'ra-tabel', tabindex: '0', role: 'region', 'aria-label': 'Tugas dan simulasi' })];
  };

  // ---------------------------------------------------------------- reports
  var ASPEK = [['paham', 'Pemahaman konsep'], ['mandiri', 'Bekerja mandiri'], ['aktif', 'Keaktifan di kelas'], ['tekun', 'Ketekunan dan PR']], NILAI = ['', 'Perlu dibantu', 'Berkembang', 'Baik', 'Sangat baik'];
  function tulis(c, r) {
    var lama = !!r, d = c.d, i;
    r = r || { isi: {} }; i = r.isi;
    var murid = lama ? el('p', el('strong', r.nama)) : K.pilihan('Murid', d.murid.map(function (m) { return [m.id, m.nama]; }), d.murid[0].id);
    var kini = K.isoHari(Date.now()), periode = A.isian('Periode', { maxlength: 80, required: true, nilai: r.periode || K.bulan(Date.now()) }), dari = A.isian('Dari', { type: 'date', required: true, nilai: r.dari || kini.slice(0, 8) + '01' }), hingga = A.isian('Sampai', { type: 'date', required: true, nilai: r.hingga || kini });
    var nilai = ASPEK.map(function (a) {
      return el('fieldset', [el('legend', a[1]), el('div', [1, 2, 3, 4].map(function (n) { var x = el('input', null, { type: 'radio', name: 'r-' + a[0], value: n }); x.checked = String(i[a[0]] || '') === String(n); return el('label', [x, el('span', NILAI[n])]); }), { 'class': 'ks-pilih' })], { 'class': 'ks-aspek' });
    });
    var kuat = A.isian('Yang sudah kuat', { rows: 3, maxlength: 2000, nilai: i.kuat || '' }), tingkat = A.isian('Yang perlu ditingkatkan', { rows: 3, maxlength: 2000, nilai: i.tingkatkan || '' }), saran = A.isian('Saran untuk belajar di rumah', { rows: 3, maxlength: 2000, nilai: i.saran || '' });
    var terbit = K.centang('Terbitkan ke murid', !!r.terbit);
    c.dialog(lama ? 'Ubah rapor' : 'Tulis rapor', [murid, periode, K.baris(dari, hingga), el('p', 'Kehadiran, materi, dan nilai tugas di antara dua tanggal itu dihitung sendiri.', { 'class': 'muted' })].concat(nilai, kuat, tingkat, saran, terbit), 'Simpan', function () {
      var isi = { kuat: kuat.masukan.value, tingkatkan: tingkat.masukan.value, saran: saran.masukan.value };
      ASPEK.forEach(function (a, n) { var x = A.$('input:checked', nilai[n]); isi[a[0]] = x ? x.value : ''; });
      var p = { periode: periode.masukan.value, dari: dari.masukan.value, hingga: hingga.masukan.value, isi: isi, terbit: terbit.masukan.checked };
      if (lama) p.no = r.no; else p.id = murid.masukan.value;
      return K.rpc('kursus_rapor_simpan', { kode: c.kode, p: p });
    }, 'Rapor disimpan.');
  }
  G.rapor = tulis;
  G.raporBaris = function (c, r) {
    return [K.pil(r.terbit ? 'Terbit' : 'Draf', r.terbit ? 'beres' : ''), A.tombol('Ubah', function () { tulis(c, r); }, true),
      A.tombol('Hapus', function () { c.dialog('Hapus rapor ' + r.nama + '?', el('p', r.periode), 'Hapus', function () { return K.rpc('kursus_rapor_hapus', { nomor: r.no }); }, 'Rapor dihapus.', true); }, true)];
  };
})();

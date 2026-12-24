// The tools of a tutor on kursus/ruang.html: sessions, the logbook window, materials with approval, the
// folder in Google Drive, the board and the list of pupils. kursus-ruang.js loads this file only for
// tutors and managers. c: the class page ({ d: answer of kursus_ruang, alat: answer of kursus_alat or
// null with an older database, atur: may change the class, dialog, simpan, muat }).
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, G = window.KursusGuru = window.KursusGuru || {};
  var HADIR = [['hadir', 'Hadir'], ['izin', 'Izin'], ['sakit', 'Sakit'], ['alpa', 'Alpa']], NAMA = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' };
  function kelola(c) { return c.d.peran === 'kelola'; }
  function usulan(c, jenis) { return ((c.alat || {}).usulan || []).filter(function (u) { return u.jenis === jenis; }); }
  function langsung(c) { return !c.alat || c.alat.langsung; }
  G.usulan = usulan; G.langsung = langsung;

  // ---------------------------------------------------------------- a session
  function sesiBaru(c, s) {
    var d = c.d, lama = !!s; s = s || { menit: 90 };
    // a new session: a week after the last one, at the same time
    var akhir = d.sesi[d.sesi.length - 1], usul = lama ? s.mulai : akhir ? akhir.mulai + 7 * 86400000 : null;
    var judul = A.isian('Judul atau topik', { maxlength: 160, nilai: s.judul || '', placeholder: 'Persamaan Vieta' }, 'Boleh diisi nanti.');
    var mulai = A.isian('Mulai (WIB)', { type: 'datetime-local', required: true, nilai: K.keInput(usul) }), menit = A.isian('Durasi (menit)', { type: 'number', min: 15, max: 600, required: true, nilai: lama ? s.menit : akhir ? akhir.menit : 90 });
    var ulang = K.pilihan('Ulangi', [[1, 'Sekali saja']].concat([4, 8, 12, 16, 20, 24].map(function (n) { return [n, 'Setiap minggu, ' + n + ' kali']; })), 1, 'Judul dan persiapan di atas hanya untuk sesi pertama.');
    var tempat = A.isian('Tautan atau tempat', { maxlength: 300, nilai: lama && s.tempat !== d.tempat ? s.tempat : '', placeholder: d.tempat || 'https://…' }, d.tempat ? 'Kosongkan untuk memakai tempat biasa kelas ini.' : 'Tempat biasa bisa diatur di papan kelas.');
    var siap = A.isian('Yang perlu disiapkan murid', { rows: 3, maxlength: 2000, nilai: s.siapkan || '' });
    // a new session belongs to the chapter that is being taught
    var B = d.bab || [], jalan = B.filter(function (b) { return !b.selesai; })[0], bab = B.length ? K.pilihan('Bab', [['', 'Tanpa bab']].concat(B.map(function (b, i) { return [b.no, (i + 1) + '. ' + b.judul]; })), lama ? s.bab || '' : jalan ? jalan.no : '') : null;
    c.dialog(lama ? 'Ubah sesi' : 'Jadwalkan sesi', [judul, bab || '', K.baris(mulai, menit), lama ? '' : ulang, tempat, siap], lama ? 'Simpan' : 'Jadwalkan', function () {
      var t = K.dariInput(mulai.masukan.value), L = [];
      for (var i = 0; i < (lama ? 1 : Number(ulang.masukan.value)); i++) L.push(t + i * 7 * 86400000);
      var p = { judul: judul.masukan.value, mulai: L, menit: Number(menit.masukan.value), tempat: tempat.masukan.value, siapkan: siap.masukan.value };
      if (bab && bab.masukan.value) p.bab = Number(bab.masukan.value);
      if (lama) p.no = s.no;
      return K.rpc('kursus_sesi_simpan', { kode: c.kode, p: p });
    }, lama ? 'Sesi diperbarui.' : 'Sesi dijadwalkan.');
  }
  function batal(c, s) {
    var alasan = A.isian('Alasan', { maxlength: 300, required: true });
    c.dialog('Batalkan sesi ' + K.tanggal(s.mulai) + '?', [el('p', 'Sesi tetap terlihat di jadwal murid dengan tanda dibatalkan.'), alasan], 'Batalkan sesi', function () { return K.rpc('kursus_sesi_batal', { nomor: s.no, alasan: alasan.masukan.value }); }, 'Sesi dibatalkan.', true);
  }
  function hapus(c, s) { c.dialog('Hapus sesi ' + K.tanggal(s.mulai) + '?', el('p', 'Sesi hilang dari jadwal murid. Untuk sesi yang tidak jadi, lebih baik dibatalkan supaya alasannya terbaca.'), 'Hapus', function () { return K.rpc('kursus_sesi_hapus', { nomor: s.no }); }, 'Sesi dihapus.', true); }
  function ganti(c, s) {
    var alasan = A.isian('Alasan dan pesan untuk pengganti', { rows: 4, maxlength: 4000, required: true, placeholder: 'Ada ujian kampus. Materinya lanjutan pertidaksamaan, tautannya ada di folder Drive.' });
    c.dialog('Minta pengganti', [el('p', 'Untuk sesi ' + K.tanggal(s.mulai) + ', ' + K.rentang(s) + '. Pengelola memilih penggantinya. Sampai ada kabar, sesi ini tetap tanggung jawabmu.'), alasan], 'Kirim permintaan', function () {
      return K.rpc('kursus_tiket_buat', { p: { jenis: 'pengganti', sesi: s.no, judul: 'Pengganti ' + c.d.nama + ', ' + K.tglPendek(s.mulai), isi: alasan.masukan.value } });
    }, 'Permintaan terkirim.');
  }

  // ---------------------------------------------------------------- the logbook window
  // Parts: preparation, logbook with attendance, materials and recording, messages with the manager.
  // What is typed and not saved stays on this device ("pb.jurnal.<session>").
  function kunci(s) { return 'pb.jurnal.' + s.no; }
  function draf(s, x) { try { if (x === null) localStorage.removeItem(kunci(s)); else if (x) localStorage.setItem(kunci(s), JSON.stringify(x)); else return JSON.parse(localStorage.getItem(kunci(s))); } catch (e) {} return null; }
  function buku(c, awal, bagian) {
    var jendela = el('dialog', null, { 'class': 'kt-dialog ra-buku', 'aria-labelledby': 'ra-buku-judul' }), s, berubah = false;
    function sesiKe(n) { return c.d.sesi.filter(function (x) { return x.no === n; })[0]; }
    function lukis(no, bag) {
      s = sesiKe(no); bagian = bag || bagian; berubah = false;
      var hidup = c.d.sesi.filter(function (x) { return x.atur && x.status !== 'batal'; }), i = hidup.indexOf(s), sudah = s.mulai < Date.now(), st = K.statusSesi(s), dr = draf(s) || {}, isi = {}, tombol = {}, badan = el('div', null, { 'class': 'ra-buku-badan', tabindex: '-1' });
      if (!bagian || (bagian === 'jurnal' && !sudah)) bagian = sudah ? 'jurnal' : 'siap';
      function pindah(x) { return x ? function () { lukis(x.no); } : null; }
      var kabar = el('span', dr.ringkas !== undefined ? 'Draf dari ' + A.jamPendek(dr.waktu) + ' dilanjutkan.' : '', { 'class': 'muted', role: 'status' }), salah = el('p', '', { 'class': 'login-msg no', role: 'alert', hidden: true });

      // ---- preparation
      var sebelum = hidup.slice(0, i).reverse().filter(function (x) { return x.status === 'selesai'; })[0], bab = (c.d.bab || []).filter(function (b) { return b.no === s.bab; })[0], izin = c.d.murid.filter(function (m) { return (s.izin || {})[m.id]; });
      var siapkan = A.isian('Yang perlu disiapkan murid', { rows: 4, maxlength: 2000, nilai: s.siapkan || '' }, 'Dibaca murid di jadwalnya sebelum sesi.');
      isi.siap = [el('dl', [['Waktu', K.tanggal(s.mulai) + ', ' + K.rentang(s)], ['Tempat', s.tempat ? K.berTautan(s.tempat) : 'Belum diisi'], ['Bab', bab ? bab.judul : ''], ['Izin tidak hadir', izin.map(function (m) { return m.nama + ' (' + s.izin[m.id] + ')'; }).join(', ')]].filter(function (x) { return x[1]; }).map(function (x) { return el('div', [el('dt', x[0]), el('dd', x[1])]); }), { 'class': 'ra-fakta' }),
        sebelum ? el('section', [el('h3', 'Sesi sebelumnya: ' + (sebelum.judul || K.tglPendek(sebelum.mulai))), K.berTautan(sebelum.ringkas), sebelum.pr ? K.berTautan('Pekerjaan rumah: ' + sebelum.pr) : '', sebelum.pr && sebelum.prBeres && c.d.murid.length ? el('p', sebelum.prBeres.length + ' dari ' + c.d.murid.length + ' murid menandainya selesai.', { 'class': 'muted' }) : ''], { 'class': 'ra-lalu' }) : '',
        siapkan, el('p', A.tombol('Simpan persiapan', function (ev) {
          var b = ev.currentTarget, p = { no: s.no, judul: s.judul || '', mulai: [s.mulai], menit: s.menit, tempat: s.tempat === c.d.tempat ? '' : s.tempat || '', siapkan: siapkan.masukan.value }; if (s.bab) p.bab = s.bab;
          b.disabled = true;
          K.rpc('kursus_sesi_simpan', { kode: c.kode, p: p }).then(c.muat).then(function () { s = sesiKe(s.no); b.disabled = false; kabar.textContent = 'Persiapan tersimpan.'; }, function (e) { b.disabled = false; gagal(A.pesan(e)); });
        }, true), { 'class': 'akun-actions' })];

      // ---- the logbook
      function dari(n) { return dr[n] !== undefined ? dr[n] : s[n] || ''; }
      var judul = A.isian('Topik', { maxlength: 160, nilai: dari('judul') }), ringkas = A.isian('Yang dipelajari', { rows: 5, maxlength: 4000, nilai: dari('ringkas') }, 'Wajib diisi, dibaca semua murid kelas ini.'), pr = A.isian('Pekerjaan rumah', { rows: 3, maxlength: 2000, nilai: dari('pr') }, 'Murid bisa mencentangnya kalau sudah selesai.');
      var rekam = A.isian('Tautan rekaman', { type: 'url', maxlength: 600, nilai: dari('rekaman'), placeholder: 'https://drive.google.com/…' }, 'Unggah rekaman ke folder Drive kelas, lalu tempel tautannya. Pastikan murid boleh membukanya.');
      var hitung = el('span', '', { 'class': 'ra-hitung', role: 'status' }), baris = c.d.murid.map(function (m) {
        var minta = (s.izin || {})[m.id], h = (dr.hadir || {})[m.id] || s.hadir[m.id] || (minta ? { s: 'izin' } : {}), catatan = el('input', null, { maxlength: 1000, 'aria-label': 'Catatan untuk ' + m.nama, placeholder: 'Catatan pribadi (boleh kosong)' });
        catatan.value = h.c || '';
        var pilih = HADIR.map(function (x) { var r = el('input', null, { type: 'radio', name: 'h-' + m.id, value: x[0] }); r.checked = h.s === x[0]; return el('label', [r, el('span', x[1])]); });
        var b = { id: m.id, catatan: catatan, el: el('li', [el('span', [el('strong', m.nama), minta ? el('small', ' Izin: ' + minta) : '']), el('div', pilih, { 'class': 'ks-pilih', role: 'radiogroup', 'aria-label': 'Kehadiran ' + m.nama }), catatan]) };
        b.nilai = function () { var r = A.$('input:checked', b.el); return r ? r.value : ''; };
        return b;
      });
      function hitungHadir() { var n = baris.filter(function (b) { return b.nilai() === 'hadir'; }).length, k = baris.filter(function (b) { return !b.nilai(); }).length; hitung.textContent = n + ' dari ' + baris.length + ' hadir' + (k ? ', ' + k + ' belum diisi' : ''); }
      var daftar = el('ul', baris.map(function (b) { return b.el; }), { 'class': 'ks-absen' });
      isi.jurnal = sudah ? [judul, ringkas, pr, el('div', [el('h3', 'Kehadiran'), baris.length ? hitung : '', baris.length ? A.tombol('Semua hadir', function () { baris.forEach(function (b) { A.$('input[value="hadir"]', b.el).checked = true; }); tulis(); }, true) : ''], { 'class': 'ra-absen-atas' }), baris.length ? el('p', 'Catatan pribadi hanya dibaca murid itu dan pengajar.', { 'class': 'muted' }) : el('p', 'Kelas ini belum punya murid.', { 'class': 'muted' }), daftar]
        : [K.kosong('Jurnal belum terbuka', 'Jurnal bisa diisi begitu sesi dimulai, ' + K.tanggal(s.mulai) + ' ' + K.jam(s.mulai) + ' WIB. Isi dalam 24 jam setelah sesi supaya tercatat tepat waktu.')];
      hitungHadir();

      // ---- materials and the recording
      var materi = c.d.materi.filter(function (m) { return m.sesi === s.no; });
      isi.materi = [sudah ? rekam : '', el('h3', 'Materi sesi ini'), materi.length ? el('ul', materi.map(c.materiItem), { 'class': 'ks-baris ra-materi' }) : el('p', 'Belum ada materi untuk sesi ini.', { 'class': 'muted' }), tunggu(c, s.no),
        el('p', [A.tombol('Tambah materi', function () { materiBaru(c, s.no).then(function (ya) { if (ya) lukis(s.no, 'materi'); }); }, true), c.alat && c.alat.folder ? K.tautan(c.alat.folder, 'Buka folder Drive', 'btn btn-ghost') : ''], { 'class': 'akun-actions' }),
        el('p', langsung(c) ? 'Materi langsung terbaca oleh murid.' : 'Murid membacanya setelah pengelola menyetujui.', { 'class': 'muted' })];

      // ---- messages
      var obrol = el('div', el('p', 'Memuat…', { 'class': 'muted' })), nPesan = c.alat ? (c.alat.pesan || {})[s.no] || 0 : 0;
      function pesan() {
        var no = s.no, tulisan = A.isian('Tulis pesan', { rows: 3, maxlength: 2000 });
        return K.rpc('kursus_jurnal_pesan', { nomor: no }).then(function (L) {
          if (no !== s.no) return;
          obrol.replaceChildren(el('ul', L.map(function (p) { return el('li', [el('p', [el('strong', p.saya ? 'Kamu' : p.oleh), (p.pengelola ? ', pengelola' : '') + ', ' + A.jamPendek(p.dibuat)], { 'class': 'rk-siapa' }), K.berTautan(p.isi)], { 'data-saya': p.saya ? '1' : null }); }), { 'class': 'ra-pesan' }), L.length ? '' : el('p', kelola(c) ? 'Belum ada pesan. Tulis masukan tentang jurnal ini; pengajar mendapat kabar.' : 'Belum ada masukan dari pengelola tentang sesi ini.', { 'class': 'muted' }), tulisan, el('p', A.tombol('Kirim', function (ev) {
            var b = ev.currentTarget; b.disabled = true;
            K.rpc('kursus_jurnal_balas', { nomor: no, isi: tulisan.masukan.value }).then(pesan, function (e) { b.disabled = false; gagal(A.pesan(e)); });
          }, true), { 'class': 'akun-actions' }));
        }, function (e) { obrol.replaceChildren(el('p', A.pesan(e), { 'class': 'muted' })); });
      }
      isi.pesan = [obrol]; if (c.alat) pesan();

      // ---- saving
      function gagal(t) { salah.textContent = t; salah.hidden = !t; }
      function baca() { var h = {}; baris.forEach(function (b) { h[b.id] = { s: b.nilai(), c: b.catatan.value }; }); return { judul: judul.masukan.value, ringkas: ringkas.masukan.value, pr: pr.masukan.value, rekaman: rekam.masukan.value, hadir: h, waktu: Date.now() }; }
      function tulis() { berubah = true; hitungHadir(); draf(s, baca()); kabar.textContent = 'Draf tersimpan di perangkat ini.'; }
      [judul, ringkas, pr, rekam, daftar].forEach(function (x) { x.addEventListener('input', tulis); });
      function simpan(ev) {
        var b = ev.currentTarget, x = baca(), kurang = baris.filter(function (r) { return !r.nilai(); })[0];
        if (!x.ringkas.trim()) { buka('jurnal'); gagal('Tulis dulu apa yang dipelajari.'); ringkas.masukan.focus(); return; }
        if (kurang) { buka('jurnal'); gagal('Kehadiran ' + baris.filter(function (r) { return !r.nilai(); }).length + ' murid belum diisi.'); A.$('input', kurang.el).focus(); return; }
        b.disabled = true; gagal('');
        K.rpc('kursus_jurnal', { nomor: s.no, p: { judul: x.judul, ringkas: x.ringkas, pr: x.pr, rekaman: x.rekaman, hadir: baris.map(function (r) { return { id: r.id, s: r.nilai(), c: r.catatan.value }; }) } }).then(function () { draf(s, null); berubah = false; return c.muat(); }).then(function () {
          var lagi = c.d.sesi.filter(function (y) { return y.atur && y.status === 'jadwal' && y.mulai + y.menit * 60000 < Date.now(); });
          if (lagi.length) lukis(lagi[0].no, 'jurnal'); else jendela.close();
          A.bilang('Jurnal disimpan. Murid sudah bisa membacanya.' + (lagi.length ? ' Lanjut ke jurnal berikutnya.' : ''), 'ok');
        }).catch(function (e) { b.disabled = false; gagal(A.pesan(e)); });
      }

      // ---- the window
      var B = [['siap', 'Persiapan'], ['jurnal', 'Jurnal dan kehadiran'], ['materi', 'Materi dan rekaman', materi.length + (s.rekaman ? 1 : 0)]].concat(c.alat ? [['pesan', 'Pesan', nPesan]] : []);
      function buka(b) { bagian = b; B.forEach(function (x) { tombol[x[0]].setAttribute('aria-pressed', String(x[0] === b)); }); badan.replaceChildren(); A.tambah(badan, isi[b]); badan.scrollTop = 0; }
      jendela.replaceChildren(el('header', [el('div', [A.tombol('‹', pindah(hidup[i - 1]), true, { 'aria-label': 'Sesi sebelumnya', disabled: !hidup[i - 1] }), A.tombol('›', pindah(hidup[i + 1]), true, { 'aria-label': 'Sesi berikutnya', disabled: !hidup[i + 1] })], { 'class': 'ra-geser' }),
        el('div', [el('p', 'Sesi ' + (i + 1) + ' dari ' + hidup.length + ', ' + K.tanggal(s.mulai) + ', ' + K.rentang(s)), el('h2', s.judul || 'Sesi ' + K.tglPendek(s.mulai), { id: 'ra-buku-judul' })]), K.pil(st[0], st[1]), A.tombol('×', function () { jendela.close(); }, true, { 'aria-label': 'Tutup', 'class': 'ra-tutup' })], { 'class': 'ra-buku-atas' }),
      el('nav', B.map(function (x) { return (tombol[x[0]] = el('button', [x[1], x[2] ? el('small', String(x[2])) : ''], { type: 'button', onclick: function () { gagal(''); buka(x[0]); } })); }), { 'class': 'ra-buku-bagian', 'aria-label': 'Bagian jurnal' }), badan,
      el('footer', [salah, kabar, dr.ringkas !== undefined ? A.tombol('Buang draf', function () { draf(s, null); lukis(s.no); }, true) : '', sudah ? A.tombol(s.status === 'selesai' ? 'Simpan perubahan' : 'Simpan jurnal', simpan) : ''], { 'class': 'ra-buku-kaki' }));
      buka(bagian);
    }
    jendela.addEventListener('close', function () { jendela.remove(); if (berubah) A.bilang('Jurnal belum terkirim. Drafnya ada di perangkat ini.'); });
    lukis(awal.no); document.body.appendChild(jendela); jendela.showModal();
  }
  G.buku = buku;

  // what a tutor sees inside a session of the list
  G.sesi = function (c, s) {
    var isi = [], d = c.d;
    if (s.status === 'selesai' && d.murid.length) isi.push(el('h4', 'Kehadiran'), el('ul', d.murid.filter(function (m) { return s.hadir[m.id]; }).map(function (m) { var x = s.hadir[m.id]; return el('li', [el('div', [el('strong', m.nama), x.c ? el('span', x.c, { 'class': 'muted' }) : '']), K.pil(NAMA[x.s], x.s === 'hadir' ? 'beres' : 'tunggu')]); }), { 'class': 'ks-baris' }));
    if (s.izin && Object.keys(s.izin).length) isi.push(el('h4', 'Izin tidak hadir'), el('ul', d.murid.filter(function (m) { return s.izin[m.id]; }).map(function (m) { return el('li', el('div', [el('strong', m.nama), el('span', s.izin[m.id], { 'class': 'muted' })])); }), { 'class': 'ks-baris' }));
    if (s.pr && s.prBeres) isi.push(el('p', s.prBeres.length + ' dari ' + d.murid.length + ' murid sudah mengerjakan pekerjaan rumah' + (s.prBeres.length ? ': ' + d.murid.filter(function (m) { return s.prBeres.indexOf(m.id) >= 0; }).map(function (m) { return m.nama; }).join(', ') : '') + '.', { 'class': 'muted' }));
    if (!s.atur) return isi;
    isi.push(tunggu(c, s.no), el('p', [
      s.status !== 'batal' ? A.tombol(s.status === 'selesai' ? 'Ubah jurnal' : s.mulai < Date.now() ? 'Isi jurnal' : 'Persiapan', function () { buku(c, s); }, s.status === 'selesai') : '',
      A.tombol('Tambah materi', function () { materiBaru(c, s.no); }, true), A.tombol('Ubah sesi', function () { sesiBaru(c, s); }, true),
      s.status === 'jadwal' ? A.tombol('Batalkan', function () { batal(c, s); }, true) : s.status === 'batal' ? A.tombol('Jadwalkan lagi', function () { c.simpan('kursus_sesi_batal', { nomor: s.no, alasan: '', batal: false }, 'Sesi dijadwalkan lagi.').catch(A.gagal); }, true) : '',
      s.status === 'jadwal' && s.mulai > Date.now() && d.peran === 'guru' && !s.ganti ? A.tombol('Minta pengganti', function () { ganti(c, s); }, true) : '',
      c.atur && s.status !== 'selesai' ? A.tombol('Hapus', function () { hapus(c, s); }, true) : ''], { 'class': 'akun-actions' }));
    return isi;
  };
  G.tanda = function (c, s) {
    var n = usulan(c, 'materi').filter(function (u) { return u.sesi === s.no; }).length, p = c.alat && (c.alat.pesan || {})[s.no];
    return el('span', [n ? K.pil(n + ' materi menunggu', 'tunggu') : '', p ? K.pil(p + ' pesan', 'jalan') : ''], { 'class': 'ra-rapat' });
  };
  G.sesiAtas = function (c) {
    if (!c.atur) return '';
    var B = c.d.sesi.filter(function (s) { return s.status === 'selesai'; }), J = c.d.sesi.filter(function (s) { return s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now(); }), h = 0, n = 0;
    B.forEach(function (s) { Object.keys(s.hadir).forEach(function (id) { n++; if (s.hadir[id].s === 'hadir') h++; }); });
    return el('div', [el('p', A.tombol('Jadwalkan sesi', function () { sesiBaru(c); }), { 'class': 'akun-actions' }), B.length || J.length ? K.papan.kartu([{ nama: 'Jurnal terisi', isi: B.length + ' dari ' + (B.length + J.length), sisi: K.papan.donat(100 * B.length / (B.length + J.length), 'Jurnal terisi') }, { nama: 'Rata-rata kehadiran', isi: n ? h + ' dari ' + n : 'Belum ada', sisi: n ? K.papan.donat(100 * h / n, 'Kehadiran') : '' }, { nama: 'Rekaman', isi: B.filter(function (s) { return s.rekaman; }).length + ' dari ' + B.length, sisi: B.length ? K.papan.donat(100 * B.filter(function (s) { return s.rekaman; }).length / B.length, 'Sesi dengan rekaman') : '' }]) : ''], { 'class': 'ks-atas' });
  };

  // ---------------------------------------------------------------- materials
  // links only: files stand in Google Drive. usul: a proposal that came back
  function materiBaru(c, sesi, usul) {
    var soalLama = usul && /^soal:/.test(usul.tautan), jenis = K.pilihan('Jenis materi', [['tautan', 'Tautan Google Drive, YouTube, atau lainnya'], ['soal', 'Latihan dari bank soal']], soalLama ? 'soal' : 'tautan');
    var judul = A.isian('Judul', { maxlength: 160, required: true, nilai: usul ? usul.judul : '' }), baca = el('small', ''), taut = A.isian('Tautan', { type: 'url', maxlength: 600, placeholder: 'https://drive.google.com/…', nilai: usul && !soalLama ? usul.tautan : '' });
    taut.appendChild(baca);
    function segarTaut() { var v = taut.masukan.value.trim(); baca.replaceChildren(); A.tambah(baca, [/^https:\/\//i.test(v) ? K.kenali(v).n + '. ' : '', 'Di Drive, pilih Bagikan, lalu "Siapa saja yang memiliki link" supaya murid bisa membukanya. ', c.alat && c.alat.folder ? K.tautan(c.alat.folder, 'Buka folder kelas') : '']); }
    taut.masukan.addEventListener('input', segarTaut); segarTaut();
    var soal = A.isian('Tautan paket latihan', { rows: 2, placeholder: '…/bank/latihan/#ids=…', nilai: soalLama ? 'ids=' + usul.tautan.slice(5) : '' });
    soal.appendChild(el('small', ['Susun paket di ', el('a', 'Buat latihan', { href: K.ROOT + 'bank/latihan/index.html', target: '_blank' }), ', tekan "Salin tautan paket ini", lalu tempel di sini. Paling banyak 40 soal.']));
    function segar() { taut.hidden = jenis.masukan.value !== 'tautan'; soal.hidden = !taut.hidden; }
    jenis.masukan.addEventListener('change', segar); segar();
    var hasil = 'terbit';
    return A.dialog(usul ? 'Perbaiki materi' : 'Tambah materi', [usul && usul.catatan ? el('p', 'Catatan pengelola: ' + usul.catatan, { 'class': 'ka-info' }) : '', jenis, judul, taut, soal, langsung(c) ? '' : el('p', 'Pengelola memeriksa tautan sebelum murid bisa membacanya. Paket dari bank soal langsung tampil.', { 'class': 'muted' })], langsung(c) ? 'Tambahkan' : 'Kirim', function () {
      var p = { judul: judul.masukan.value };
      if (sesi) p.sesi = sesi;
      if (jenis.masukan.value === 'tautan') { p.tautan = taut.masukan.value.trim(); if (!/^https:\/\//i.test(p.tautan)) throw { teks: 'Tautan harus diawali https://' }; }
      else { var m = /ids=([a-z0-9,-]+)/i.exec(decodeURIComponent(soal.masukan.value)); if (!m) throw { teks: 'Tautan paket tidak dikenali. Salin lagi dari halaman Buat latihan.' }; p.tautan = 'soal:' + m[1].toLowerCase(); }
      function lama() { return K.rpc('kursus_materi_simpan', { kode: c.kode, p: p }).then(function () { return 'terbit'; }); }
      if (/^soal:/.test(p.tautan)) return lama().then(function () { hasil = 'terbit'; if (usul) return K.rpc('kursus_tinjau_batal', { nomor: usul.no }); });
      if (!c.alat) return lama();
      if (usul) p.no = usul.no;
      return K.rpc('kursus_materi_usul', { kode: c.kode, p: p }).then(function (h) { hasil = h; });
    }).then(function (ya) { if (!ya) return false; return c.muat().then(function () { A.bilang(hasil === 'terbit' ? 'Materi ditambahkan.' : 'Materi terkirim. Pengelola akan memeriksanya.', 'ok'); return true; }, A.gagal); });
  }
  // approve or send back: only for a manager
  function putus(c, u) {
    return [A.tombol('Setujui', function () { c.simpan('kursus_tinjau_putus', { nomor: u.no, setuju: true }, 'Disetujui. Pengajar mendapat kabar.').catch(A.gagal); }), A.tombol('Minta perbaikan', function () {
      var t = A.isian('Apa yang perlu diperbaiki?', { rows: 4, maxlength: 1000, required: true });
      c.dialog('Minta perbaikan: ' + u.judul, t, 'Kirim', function () { return K.rpc('kursus_tinjau_putus', { nomor: u.no, setuju: false, pesan: t.masukan.value }); }, 'Terkirim ke pengajar.');
    }, true)];
  }
  G.putus = putus;
  function tunggu(c, sesi) {
    var L = usulan(c, 'materi').filter(function (u) { return sesi === undefined || u.sesi === sesi; });
    if (!L.length) return '';
    return el('ul', L.map(function (u) {
      var x = K.kenali(u.tautan), balik = u.status === 'revisi';
      return el('li', [el('i', null, { 'class': 'ra-berkas', 'data-j': x.j, 'aria-hidden': 'true' }), el('div', [K.tautan(u.tautan, u.judul), el('span', [x.n, 'dari ' + u.oleh, u.sesi && sesi === undefined ? 'sesi ' + (u.sesiJudul || K.tglPendek(u.sesiMulai)) : '', K.tglPendek(u.dibuat)].filter(Boolean).join(', '), { 'class': 'muted' }), balik ? el('span', 'Pengelola: ' + u.catatan) : '', K.pil(balik ? 'Perlu diperbaiki' : 'Menunggu persetujuan', balik ? 'batal' : 'tunggu')]),
        el('p', (kelola(c) && !balik ? putus(c, u) : []).concat(kelola(c) ? [] : A.tombol('Perbaiki', function () { materiBaru(c, u.sesi, u); }, !balik), A.tombol('Tarik', function () { c.simpan('kursus_tinjau_batal', { nomor: u.no }, 'Usulan ditarik.').catch(A.gagal); }, true)), { 'class': 'akun-actions' })]);
    }), { 'class': 'ks-baris ra-materi ra-tunggu' });
  }
  G.materi = function (c, m) {
    if (m.tetap || !(c.atur || (m.sesi && c.d.sesi.some(function (s) { return s.no === m.sesi && s.atur; })))) return '';
    return A.tombol('Hapus', function () { c.dialog('Hapus materi ini?', el('p', m.judul + '. Berkasnya di Google Drive tidak ikut terhapus.'), 'Hapus', function () { return K.rpc('kursus_materi_hapus', { nomor: m.no }); }, 'Materi dihapus.', true); }, true);
  };
  G.materiAtas = function (c) {
    var L = usulan(c, 'materi').length;
    return el('div', [c.atur ? el('p', A.tombol('Tambah materi', function () { materiBaru(c); }), { 'class': 'akun-actions' }) : '', L ? el('h2', 'Menunggu persetujuan') : '', tunggu(c)], { 'class': 'ks-atas' });
  };

  // ---------------------------------------------------------------- the class
  G.drive = function (c) {
    var a = c.alat || {}, folder = A.isian('Tautan folder', { type: 'url', maxlength: 600, nilai: a.folder || '', placeholder: 'https://drive.google.com/drive/folders/…' }, 'Kosongkan untuk melepas folder.'), ket = A.isian('Keterangan untuk murid', { rows: 3, maxlength: 600, nilai: a.catatan || '' }, 'Misalnya isi tiap subfolder. Boleh kosong.');
    var cek = kelola(c) ? K.centang('Materi dan simulasi dari pengajar perlu disetujui dulu', a.tinjau !== false) : null;
    c.dialog('Folder Google Drive', [el('ol', [el('li', 'Buat satu folder untuk kelas ini, dengan subfolder Rekaman, Materi, dan Catatan.'), el('li', 'Bagikan sebagai "Pelihat" ke murid, atau ke siapa saja yang memiliki link.'), el('li', 'Tempel tautannya di sini.')], { 'class': 'muted' }), folder, ket, cek || ''], 'Simpan', function () {
      var p = { folder: folder.masukan.value.trim(), catatan: ket.masukan.value }; if (cek) p.tinjau = cek.masukan.checked;
      return K.rpc('kursus_drive_simpan', { kode: c.kode, p: p });
    }, 'Folder kelas disimpan.');
  };
  function papan(c) {
    var isi = A.isian('Papan kelas', { rows: 4, maxlength: 2000, nilai: c.d.papan }, 'Pengumuman yang tampil di atas halaman kelas.'), tempat = A.isian('Tempat biasa', { maxlength: 300, nilai: c.d.tempat, placeholder: 'https://… atau alamat' }, 'Tautan rapat atau tempat bertemu. Hanya terlihat oleh anggota kelas.');
    c.dialog('Papan dan tempat kelas', [isi, tempat], 'Simpan', function () { return K.rpc('kursus_papan', { kode: c.kode, p: { papan: isi.masukan.value, tempat: tempat.masukan.value } }); }, 'Papan kelas disimpan.');
  }
  G.kepala = function (c) { return c.atur ? A.tombol('Papan dan tempat', function () { papan(c); }, true) : ''; };
  G.samping = function (c) {
    var M = c.d.murid; if (!M.length) return [];
    var S = c.d.sesi.filter(function (s) { return s.status === 'selesai'; }), daftar = el('ul', null, { 'class': 'ra-murid' }), cari = el('input', null, { type: 'search', placeholder: 'Cari murid', 'aria-label': 'Cari murid' });
    function lukis() {
      var q = cari.value.trim().toLowerCase(), L = M.filter(function (m) { return (m.nama + ' ' + m.sekolah).toLowerCase().indexOf(q) >= 0; });
      daftar.replaceChildren.apply(daftar, L.length ? L.map(function (m) { var T = S.filter(function (s) { return s.hadir[m.id]; }), h = T.filter(function (s) { return s.hadir[m.id].s === 'hadir'; }).length; return el('li', [el('i', m.nama.trim().charAt(0).toUpperCase(), { 'aria-hidden': 'true' }), el('span', [el('strong', m.nama), el('small', [m.kelas.replace(/,.*/, ''), m.sekolah].filter(Boolean).join(', '))]), T.length ? el('small', Math.round(100 * h / T.length) + '% hadir') : '']); }) : [el('li', 'Tidak ada yang cocok.')]);
    }
    cari.addEventListener('input', lukis); lukis();
    return [el('section', [el('h2', 'Murid (' + M.length + ')'), M.length > 5 ? cari : '', daftar])];
  };
})();

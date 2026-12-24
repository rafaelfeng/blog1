// kursus/ruang.html?k=<class>: sessions with the logbook, materials; the other tabs are in kursus-silabus,
// kursus-tugas, kursus-tanya, kursus-nilai and kursus-rapor.
// The same page for pupils and tutors; tutors get the buttons to write. d.peran: murid, guru,
// ganti (stands in for one session) or kelola (manager of the site).
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kelas-ruang]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, kode = K.param('k'), d = null, atur = false, terbuka = {}, tuju = null;
  // #sesi-12 opens that session, also when a notice or the syllabus leads there on the open page
  function alamat() { var m = /^#sesi-(\d+)$/.exec(location.hash); if (m) { tuju = m[1]; terbuka[tuju] = true; } }
  function gulir() { var x = tuju && document.getElementById('sesi-' + tuju); tuju = null; if (x) { x.open = true; x.scrollIntoView({ block: 'center' }); } }
  alamat();
  window.addEventListener('hashchange', function () { alamat(); setTimeout(gulir); });
  var HADIR = [['hadir', 'Hadir'], ['izin', 'Izin'], ['sakit', 'Sakit'], ['alpa', 'Alpa']];
  function nama(kodeHadir) { return HADIR.filter(function (h) { return h[0] === kodeHadir; })[0][1]; }
  function simpan(n, x, kabar) { return K.rpc(n, x).then(function () { return muat(); }).then(function () { A.bilang(kabar, 'ok'); }); }
  function dialog(judul, isi, ya, kirim, kabar, bahaya) { return A.dialog(judul, isi, ya, kirim, bahaya).then(function (jadi) { if (jadi) muat().then(function () { A.bilang(kabar, 'ok'); }, A.gagal); return jadi; }); }

  // ---------------------------------------------------------------- sessions
  function sesiBaru(s) {
    var lama = !!s; s = s || { menit: 90 };
    // a new session: a week after the last one, at the same time
    var akhir = d.sesi[d.sesi.length - 1], usul = lama ? s.mulai : akhir ? akhir.mulai + 7 * 86400000 : null;
    var judul = A.isian('Judul atau topik', { maxlength: 160, nilai: s.judul || '', placeholder: 'Persamaan Vieta' }, 'Boleh diisi nanti.');
    var mulai = A.isian('Mulai (WIB)', { type: 'datetime-local', required: true, nilai: K.keInput(usul) }), menit = A.isian('Durasi (menit)', { type: 'number', min: 15, max: 600, required: true, nilai: lama ? s.menit : akhir ? akhir.menit : 90 });
    var ulang = K.pilihan('Ulangi', [[1, 'Sekali saja']].concat([4, 8, 12, 16, 20, 24].map(function (n) { return [n, 'Setiap minggu, ' + n + ' kali']; })), 1, 'Judul dan persiapan di atas hanya untuk sesi pertama.');
    var tempat = A.isian('Tautan atau tempat', { maxlength: 300, nilai: lama && s.tempat !== d.tempat ? s.tempat : '', placeholder: d.tempat || 'https://…' }, d.tempat ? 'Kosongkan untuk memakai tempat biasa kelas ini.' : 'Tempat biasa bisa diatur di papan kelas.');
    var siap = A.isian('Yang perlu disiapkan murid', { rows: 3, maxlength: 2000, nilai: s.siapkan || '' });
    // a new session belongs to the chapter that is being taught
    var B = d.bab || [], jalan = B.filter(function (b) { return !b.selesai; })[0], bab = B.length ? K.pilihan('Bab', [['', 'Tanpa bab']].concat(B.map(function (b, i) { return [b.no, (i + 1) + '. ' + b.judul]; })), lama ? s.bab || '' : jalan ? jalan.no : '') : null;
    dialog(lama ? 'Ubah sesi' : 'Jadwalkan sesi', [judul, bab || '', K.baris(mulai, menit), lama ? '' : ulang, tempat, siap], lama ? 'Simpan' : 'Jadwalkan', function () {
      var t = K.dariInput(mulai.masukan.value), L = [];
      for (var i = 0; i < (lama ? 1 : Number(ulang.masukan.value)); i++) L.push(t + i * 7 * 86400000);
      var p = { judul: judul.masukan.value, mulai: L, menit: Number(menit.masukan.value), tempat: tempat.masukan.value, siapkan: siap.masukan.value };
      if (bab && bab.masukan.value) p.bab = Number(bab.masukan.value);
      if (lama) p.no = s.no;
      return K.rpc('kursus_sesi_simpan', { kode: kode, p: p });
    }, lama ? 'Sesi diperbarui.' : 'Sesi dijadwalkan.');
  }
  function jurnal(s) {
    var judul = A.isian('Topik', { maxlength: 160, nilai: s.judul || '' }), ringkas = A.isian('Yang dipelajari', { rows: 4, maxlength: 4000, required: true, nilai: s.ringkas || '' }, 'Dibaca semua murid kelas ini.');
    var pr = A.isian('Pekerjaan rumah', { rows: 2, maxlength: 2000, nilai: s.pr || '' }), rekam = A.isian('Tautan rekaman', { type: 'url', maxlength: 600, nilai: s.rekaman || '', placeholder: 'https://…' });
    var baris = d.murid.map(function (m) {
      var minta = (s.izin || {})[m.id], h = s.hadir[m.id] || (minta ? { s: 'izin' } : {}), catatan = el('input', null, { maxlength: 1000, 'aria-label': 'Catatan untuk ' + m.nama, placeholder: 'Catatan pribadi (boleh kosong)' });
      catatan.value = h.c || '';
      var pilih = HADIR.map(function (x) { var r = el('input', null, { type: 'radio', name: 'h-' + m.id, value: x[0], required: true }); r.checked = h.s === x[0]; return el('label', [r, el('span', x[1])]); });
      return { id: m.id, catatan: catatan, el: el('li', [el('span', [el('strong', m.nama), minta ? el('small', ' Izin: ' + minta) : '']), el('div', pilih, { 'class': 'ks-pilih', role: 'radiogroup', 'aria-label': 'Kehadiran ' + m.nama }), catatan]) };
    });
    var daftar = el('ul', baris.map(function (b) { return b.el; }), { 'class': 'ks-absen' });
    dialog('Jurnal ' + K.tanggal(s.mulai), [judul, ringkas, pr, rekam, baris.length ? el('div', [el('strong', 'Kehadiran'), A.tombol('Semua hadir', function () { A.$all('input[value="hadir"]', daftar).forEach(function (r) { r.checked = true; }); }, true)], { 'class': 'ka-antara' }) : el('p', 'Kelas ini belum punya murid.', { 'class': 'muted' }), baris.length ? el('p', 'Catatan pribadi hanya dibaca murid itu dan pengajar.', { 'class': 'muted' }) : '', daftar], 'Simpan jurnal', function () {
      return K.rpc('kursus_jurnal', { nomor: s.no, p: { judul: judul.masukan.value, ringkas: ringkas.masukan.value, pr: pr.masukan.value, rekaman: rekam.masukan.value,
        hadir: baris.map(function (b) { return { id: b.id, s: A.$('input:checked', b.el).value, c: b.catatan.value }; }) } });
    }, 'Jurnal disimpan. Murid sudah bisa membacanya.');
  }
  function batal(s) {
    var alasan = A.isian('Alasan', { maxlength: 300, required: true });
    dialog('Batalkan sesi ' + K.tanggal(s.mulai) + '?', [el('p', 'Sesi tetap terlihat di jadwal murid dengan tanda dibatalkan.'), alasan], 'Batalkan sesi', function () { return K.rpc('kursus_sesi_batal', { nomor: s.no, alasan: alasan.masukan.value }); }, 'Sesi dibatalkan.', true);
  }
  function hapus(s) { dialog('Hapus sesi ' + K.tanggal(s.mulai) + '?', el('p', 'Sesi hilang dari jadwal murid. Untuk sesi yang tidak jadi, lebih baik dibatalkan supaya alasannya terbaca.'), 'Hapus', function () { return K.rpc('kursus_sesi_hapus', { nomor: s.no }); }, 'Sesi dihapus.', true); }
  function ganti(s) {
    var alasan = A.isian('Alasan dan pesan untuk pengganti', { rows: 4, maxlength: 4000, required: true, placeholder: 'Ada ujian kampus. Materinya lanjutan pertidaksamaan, sudah saya unggah.' });
    dialog('Minta pengganti', [el('p', 'Untuk sesi ' + K.tanggal(s.mulai) + ', ' + K.rentang(s) + '. Pengelola memilih penggantinya. Sampai ada kabar, sesi ini tetap tanggung jawabmu.'), alasan], 'Kirim permintaan', function () {
      return K.rpc('kursus_tiket_buat', { p: { jenis: 'pengganti', sesi: s.no, judul: 'Pengganti ' + d.nama + ', ' + K.tglPendek(s.mulai), isi: alasan.masukan.value } });
    }, 'Permintaan terkirim.');
  }

  function materiItem(m) {
    var soal = /^soal:/.test(m.tautan) ? m.tautan.slice(5) : '', buka;
    if (m.berkas) buka = el('button', m.judul, { type: 'button', 'class': 'ks-tautan', onclick: function (ev) { var b = ev.currentTarget; b.disabled = true; K.unduh(m.berkas, m.judul).catch(A.gagal).then(function () { b.disabled = false; }); } });
    else if (soal) buka = el('a', m.judul, { href: K.ROOT + 'bank/latihan/index.html#ids=' + soal + '&judul=' + encodeURIComponent(m.judul) });
    else buka = K.tautan(m.tautan, m.judul);
    var boleh = atur || (m.sesi && d.sesi.some(function (s) { return s.no === m.sesi && s.atur; }));
    return el('li', [el('div', [buka, el('span', m.berkas ? (m.tipe === 'application/pdf' ? 'PDF' : 'Gambar') + ', ' + (m.ukuran > 1048576 ? A.angka(Math.round(m.ukuran / 104857.6) / 10) + ' MB' : Math.ceil(m.ukuran / 1024) + ' KB') : soal ? soal.split(',').length + ' soal dari bank soal' : 'Tautan ' + String(m.tautan).split('/')[2], { 'class': 'muted' })]),
      boleh ? A.tombol('Hapus', function () { dialog('Hapus materi ini?', el('p', m.judul), 'Hapus', function () { return K.rpc('kursus_materi_hapus', { nomor: m.no }); }, 'Materi dihapus.', true); }, true) : '']);
  }
  function materiBaru(sesi) {
    var jenis = K.pilihan('Jenis materi', [['berkas', 'Berkas PDF atau gambar'], ['tautan', 'Tautan (Drive, YouTube, dan lainnya)'], ['soal', 'Latihan dari bank soal']], 'berkas');
    var judul = A.isian('Judul', { maxlength: 160, required: true }), berkas = A.isian('Berkas', { type: 'file', accept: 'application/pdf,image/png,image/jpeg' }, 'Paling besar 3 MB. Untuk yang lebih besar, pakai tautan.');
    var taut = A.isian('Tautan', { type: 'url', maxlength: 600, placeholder: 'https://…' }, 'Pastikan murid boleh membukanya.');
    var soal = A.isian('Tautan paket latihan', { rows: 2, placeholder: '…/bank/latihan/#ids=…' });
    soal.appendChild(el('small', ['Susun paket di ', el('a', 'Buat latihan', { href: K.ROOT + 'bank/latihan/index.html', target: '_blank' }), ', tekan "Salin tautan paket ini", lalu tempel di sini. Paling banyak 40 soal.']));
    var semua = { berkas: berkas, tautan: taut, soal: soal };
    function segar() { Object.keys(semua).forEach(function (j) { semua[j].hidden = jenis.masukan.value !== j; }); }
    jenis.masukan.addEventListener('change', segar); segar();
    berkas.masukan.addEventListener('change', function () { var f = berkas.masukan.files[0]; if (f && !judul.masukan.value) judul.masukan.value = f.name.replace(/\.\w+$/, ''); });
    dialog('Tambah materi', [jenis, judul, berkas, taut, soal], 'Tambahkan', function () {
      var p = { judul: judul.masukan.value }, j = jenis.masukan.value, f = berkas.masukan.files[0];
      if (sesi) p.sesi = sesi;
      if (j === 'tautan') p.tautan = taut.masukan.value;
      if (j === 'soal') { var m = /ids=([a-z0-9,-]+)/i.exec(decodeURIComponent(soal.masukan.value)); if (!m) throw { teks: 'Tautan paket tidak dikenali. Salin lagi dari halaman Buat latihan.' }; p.tautan = 'soal:' + m[1].toLowerCase(); }
      if (j !== 'berkas') return K.rpc('kursus_materi_simpan', { kode: kode, p: p });
      if (!f) throw { teks: 'Pilih berkasnya dulu.' };
      if (f.size > 3 * 1048576) throw { teks: 'Berkas ini ' + A.angka(f.size / 1048576) + ' MB. Batasnya 3 MB; bagikan tautannya saja.' };
      return K.bacaBerkas(f).then(function (t) { p.data = t; p.nama = f.name; return K.rpc('kursus_materi_simpan', { kode: kode, p: p }); });
    }, 'Materi ditambahkan.');
  }

  // how the session was: five numbers and a line, read by the managers only
  function umpan(s) {
    var K5 = ['Sulit diikuti', 'Kurang jelas', 'Cukup', 'Jelas', 'Sangat jelas'];
    return el('p', [s.umpan ? 'Penilaianmu: ' + K5[s.umpan - 1] + '. ' : '', A.tombol(s.umpan ? 'Ubah' : 'Beri penilaian untuk sesi ini', function () {
      var pilih = K5.map(function (t, i) { var r = el('input', null, { type: 'radio', name: 'umpan', value: i + 1, required: true }); r.checked = s.umpan === i + 1; return el('label', [r, el('span', t)]); }), kotak = el('div', pilih, { 'class': 'ks-pilih', role: 'radiogroup', 'aria-label': 'Penilaian' }), ket = A.isian('Yang bisa lebih baik', { rows: 3, maxlength: 1000 }, 'Boleh kosong.');
      dialog('Bagaimana sesi ini?', [el('p', 'Hanya dibaca pengelola situs. Pengajar tidak melihatnya.'), kotak, ket], 'Kirim', function () { return K.rpc('kursus_umpan', { nomor: s.no, p: { nilai: Number(A.$('input:checked', kotak).value), isi: ket.masukan.value } }); }, 'Terima kasih, penilaianmu terkirim.');
    }, true, { 'class': 'ks-tautan' })]);
  }
  function sesiItem(s) {
    var st = K.statusSesi(s), materi = d.materi.filter(function (m) { return m.sesi === s.no; }), t = new Date(s.mulai + 7 * 3600000), murid = d.peran === 'murid', h = murid ? s.hadir : null, isi = [];
    if (s.status === 'batal') isi.push(K.paragraf('Dibatalkan: ' + s.alasan));
    if (s.ganti) isi.push(K.paragraf(s.pengajar + ' menggantikan pengajar kelas untuk sesi ini.'));
    if (s.status === 'jadwal' && s.tempat) isi.push(el('p', K.masukSesi(s) || 'Tempat: ' + s.tempat));
    [['Siapkan', s.status === 'selesai' ? '' : s.siapkan], ['Yang dipelajari', s.ringkas], ['Pekerjaan rumah', s.pr]].forEach(function (x) { if (x[1]) isi.push(el('h4', x[0]), K.berTautan(x[1])); });
    if (s.rekaman) isi.push(el('p', K.tautan(s.rekaman, 'Tonton rekaman', 'btn btn-ghost')));
    if (h && h.c) isi.push(el('h4', 'Catatan untukmu'), K.paragraf(h.c, 'ks-catatan'));
    if (materi.length) isi.push(el('h4', 'Materi'), el('ul', materi.map(materiItem), { 'class': 'ks-baris' }));
    if (!murid && s.status === 'selesai' && d.murid.length) isi.push(el('h4', 'Kehadiran'), el('ul', d.murid.filter(function (m) { return s.hadir[m.id]; }).map(function (m) { var x = s.hadir[m.id]; return el('li', [el('div', [el('strong', m.nama), x.c ? el('span', x.c, { 'class': 'muted' }) : '']), K.pil(nama(x.s), x.s === 'hadir' ? 'beres' : 'tunggu')]); }), { 'class': 'ks-baris' }));
    if (murid && s.pr && s.prBeres !== undefined) isi.push(el('label', [P.pr(s), el('span', 'Pekerjaan rumah sudah selesai')], { 'class': 'ka-centang' }));
    if (murid && s.izin) isi.push(el('p', 'Kamu izin: ' + s.izin));
    if (murid && s.umpan !== undefined && s.status === 'selesai') isi.push(umpan(s));
    if (murid && P.tombolIzin(s, muat)) isi.push(el('p', P.tombolIzin(Object.assign({ nama: d.nama }, s), muat), { 'class': 'akun-actions' }));
    if (!murid && s.izin && Object.keys(s.izin).length) isi.push(el('h4', 'Izin tidak hadir'), el('ul', d.murid.filter(function (m) { return s.izin[m.id]; }).map(function (m) { return el('li', el('div', [el('strong', m.nama), el('span', s.izin[m.id], { 'class': 'muted' })])); }), { 'class': 'ks-baris' }));
    if (!murid && s.pr && s.prBeres) isi.push(el('p', s.prBeres.length + ' dari ' + d.murid.length + ' murid sudah mengerjakan pekerjaan rumah' + (s.prBeres.length ? ': ' + d.murid.filter(function (m) { return s.prBeres.indexOf(m.id) >= 0; }).map(function (m) { return m.nama; }).join(', ') : '') + '.', { 'class': 'muted' }));
    if (s.atur) isi.push(el('p', [
      s.status !== 'batal' && s.mulai < Date.now() ? A.tombol(s.status === 'selesai' ? 'Ubah jurnal' : 'Isi jurnal', function () { jurnal(s); }, s.status === 'selesai') : '',
      A.tombol('Tambah materi', function () { materiBaru(s.no); }, true), A.tombol('Ubah sesi', function () { sesiBaru(s); }, true),
      s.status === 'jadwal' ? A.tombol('Batalkan', function () { batal(s); }, true) : s.status === 'batal' ? A.tombol('Jadwalkan lagi', function () { simpan('kursus_sesi_batal', { nomor: s.no, alasan: '', batal: false }, 'Sesi dijadwalkan lagi.').catch(A.gagal); }, true) : '',
      s.status === 'jadwal' && s.mulai > Date.now() && d.peran === 'guru' && !s.ganti ? A.tombol('Minta pengganti', function () { ganti(s); }, true) : '',
      atur && s.status !== 'selesai' ? A.tombol('Hapus', function () { hapus(s); }, true) : ''], { 'class': 'akun-actions' }));
    if (!isi.length) isi.push(el('p', st[1] === 'tunggu' ? 'Pengajar belum mengisi jurnal sesi ini.' : 'Belum ada catatan untuk sesi ini.', { 'class': 'muted' }));
    var x = el('details', [el('summary', [el('span', [el('b', String(t.getUTCDate())), el('small', new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(t))], { 'class': 'ks-tgl' }),
      el('span', [el('strong', s.judul || 'Sesi ' + (d.sesi.indexOf(s) + 1)), el('span', new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' }).format(t) + ', ' + K.rentang(s))], { 'class': 'ks-sesi-nama' }),
      el('span', [materi.length ? K.pil(materi.length + ' materi') : '', s.rekaman ? K.pil('Rekaman') : '', h ? K.pil(nama(h.s), h.s === 'hadir' ? 'beres' : 'tunggu') : K.pil(st[0], st[1])], { 'class': 'ks-pil-baris' })]), el('div', isi, { 'class': 'ks-sesi-isi' })], { id: 'sesi-' + s.no, 'data-s': st[1] });
    x.open = !!terbuka[s.no];
    x.addEventListener('toggle', function () { terbuka[s.no] = x.open; });
    return x;
  }
  function tabSesi() {
    if (!d.sesi.length) return K.kosong('Belum ada sesi', atur ? 'Jadwalkan pertemuan pertama. Sesi mingguan bisa dibuat sekaligus.' : 'Jadwal muncul di sini setelah pengajar mengisinya.', atur ? A.tombol('Jadwalkan sesi', function () { sesiBaru(); }) : null);
    var kini = Date.now(), depan = d.sesi.filter(function (s) { return s.mulai + s.menit * 60000 > kini; }), lalu = d.sesi.filter(function (s) { return depan.indexOf(s) < 0; }).reverse();
    var tunggu = lalu.filter(function (s) { return s.status === 'jadwal'; }), beres = lalu.filter(function (s) { return s.status !== 'jadwal'; });
    if (d.peran === 'murid') { beres = lalu; tunggu = []; }
    function grup(judul, L, maks) {
      if (!L.length) return [];
      if (L.slice(maks).some(function (s) { return terbuka[s.no]; })) maks = L.length;
      var kotak = el('div', L.slice(0, maks).map(sesiItem), { 'class': 'ks-sesi' }), sisa = L.slice(maks);
      var semua = sisa.length ? A.tombol('Tampilkan ' + sisa.length + ' sesi lagi', function () { sisa.forEach(function (s) { kotak.appendChild(sesiItem(s)); }); semua.remove(); }, true) : '';
      return [el('h2', judul), kotak, semua];
    }
    return [atur ? el('p', A.tombol('Jadwalkan sesi', function () { sesiBaru(); }), { 'class': 'akun-actions' }) : ''].concat(grup('Menunggu jurnal', tunggu, 50), grup('Akan datang', depan, 4), grup('Sudah lewat', beres, 10));
  }
  function tabMateri() {
    var umum = d.materi.filter(function (m) { return !m.sesi; }), per = d.sesi.filter(function (s) { return d.materi.some(function (m) { return m.sesi === s.no; }); }).reverse();
    return [atur ? el('p', A.tombol('Tambah materi', function () { materiBaru(); }), { 'class': 'akun-actions' }) : '',
      umum.length ? el('div', [el('h2', 'Untuk seluruh kelas'), el('ul', umum.map(materiItem), { 'class': 'ks-baris' })]) : ''].concat(per.map(function (s) {
      return el('div', [el('h2', (s.judul || 'Sesi') + ', ' + K.tglPendek(s.mulai)), el('ul', d.materi.filter(function (m) { return m.sesi === s.no; }).map(materiItem), { 'class': 'ks-baris' })]);
    }), d.materi.length ? [] : [K.kosong('Belum ada materi', 'Berkas, tautan, dan paket latihan dari pengajar dikumpulkan di sini.')]);
  }

  // ---------------------------------------------------------------- the page
  function papan() {
    var isi = A.isian('Papan kelas', { rows: 4, maxlength: 2000, nilai: d.papan }, 'Pengumuman yang tampil di atas halaman kelas.'), tempat = A.isian('Tempat biasa', { maxlength: 300, nilai: d.tempat, placeholder: 'https://… atau alamat' }, 'Tautan rapat atau tempat bertemu. Hanya terlihat oleh anggota kelas.');
    dialog('Papan dan tempat kelas', [isi, tempat], 'Simpan', function () { return K.rpc('kursus_papan', { kode: kode, p: { papan: isi.masukan.value, tempat: tempat.masukan.value } }); }, 'Papan kelas disimpan.');
  }
  function lapor() {
    var isi = A.isian('Apa yang terjadi?', { rows: 5, maxlength: 4000, required: true });
    A.dialog('Laporkan masalah di kelas ini', [el('p', 'Laporan ini hanya dibaca pengelola situs. Pengajar kelas tidak bisa melihatnya.'), isi], 'Kirim laporan', function () { return K.rpc('kursus_tiket_buat', { p: { jenis: 'kelas', kursus: kode, judul: 'Masalah di ' + d.nama, isi: isi.masukan.value } }); })
      .then(function (ya) { if (ya) A.bilang('Laporan terkirim. Jawabannya ada di halaman Bantuan.', 'ok'); });
  }
  function gambar() {
    atur = d.peran === 'guru' || d.peran === 'kelola';
    var hidup = d.sesi.filter(function (s) { return s.status !== 'batal'; }), beres = hidup.filter(function (s) { return s.status === 'selesai'; }).length, isi = el('div');
    K.judul(d.nama); K.remah(d.nama);
    window.PBModeGanti(d.peran === 'murid' ? 'murid' : d.peran === 'kelola' ? 'pengelola' : 'pengajar');
    akar.replaceChildren(el('header', [el('div', [el('h1', d.nama), el('p', [d.pengajar.map(function (g) { return g.nama; }).join(', '), d.jadwal, K.JENIS[d.jenis] + (d.jenjang ? ' ' + d.jenjang : ''), d.status === 'selesai' ? 'kelas selesai' : ''].filter(Boolean).join(', ')),
      el('p', [K.tautan(d.tempat, 'Masuk kelas', 'btn'), atur ? A.tombol('Papan dan tempat', papan, true) : '', d.peran === 'murid' ? A.tombol('Laporkan masalah', lapor, true) : ''], { 'class': 'akun-actions' })]),
    hidup.length ? el('div', [el('p', ['Sesi selesai', el('span', beres + ' dari ' + hidup.length)]), K.ukur(beres, hidup.length, beres + ' dari ' + hidup.length + ' sesi selesai')], { 'class': 'rk-kepala-ukur' }) : ''], { 'class': 'rk-kepala' }),
    d.papan ? el('aside', [el('h2', 'Papan kelas'), K.berTautan(d.papan)], { 'class': 'ks-papan' }) : '', isi);
    var perlu = d.sesi.filter(function (s) { return s.atur && s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now(); }).length, X = window.KursusTab || {}, ctx = { d: d, kode: kode, atur: atur, muat: muat, dialog: dialog, simpan: simpan, buka: function (n) { terbuka[n] = true; } }, utuh = d.peran !== 'ganti';
    K.tab(isi, [['sesi', 'Sesi', perlu || '', tabSesi, true]].concat(d.bab && (atur || d.bab.length) ? [X.silabus(ctx)] : [], [['materi', 'Materi', d.materi.length || '', tabMateri]], utuh ? [X.tugas(ctx)] : [], d.versi ? [X.tanya(ctx)] : [], d.peran === 'murid' ? [] : [X.murid(ctx)], utuh ? [X.rapor(ctx)] : []), 'Bagian kelas');
    gulir();
  }
  function muat() { return K.rpc('kursus_ruang', { kode: kode }).then(function (x) { d = x; gambar(); }); }
  function awal() { muat().catch(K.galatHalaman(akar, awal)); }
  awal();
})();

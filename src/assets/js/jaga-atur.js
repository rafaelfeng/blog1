// Settings of the protection (jaga-ujian.js) for organizers and tutors, and the report of what was
// noted. Used by kelola-kontes.js, kursus-susun.js, kursus-periksa.js and simulasi.js.
(function () {
  'use strict';
  var A = window.KontesAlat, el = A.el;
  var TINGKAT = {
    ringan: { pindah: true, salin: true },
    ketat: { pindah: true, batas: 3, salin: true, penuh: true, acakSoal: true, acakOpsi: true, perangkat: true, tanda: true },
  };
  var BUTIR = [
    ['pindah', 'Catat kalau meninggalkan halaman', 'Pindah tab, membuka aplikasi lain, atau menutup ruang lebih dari 3 detik. Mengambil foto jawaban tidak dihitung.'],
    ['penuh', 'Wajib layar penuh', 'Di perangkat yang tidak mendukung, seperti iPhone, peserta tetap bisa ikut dan hal itu tercatat.'],
    ['salin', 'Matikan salin, tempel, klik kanan, dan cetak', 'Memotret layar tidak bisa dicegah.'],
    ['acakSoal', 'Acak urutan soal', 'Setiap orang mendapat urutan sendiri. Isian dan uraian tetap di bagiannya.'],
    ['acakOpsi', 'Acak pilihan jawaban', 'Pilihan yang saling merujuk, seperti "semua benar", tidak ikut diacak.'],
    ['perangkat', 'Satu perangkat untuk satu orang', 'Jawaban dari perangkat kedua ditolak server.'],
    ['tanda', 'Tampilkan nama di belakang soal', 'Foto layar yang tersebar bisa ditelusuri.'],
  ];
  var JUJUR = 'Pengawasan ini membuat curang lebih sulit dan lebih mudah terlihat, tetapi tidak bisa mencegah semuanya. HP kedua atau bantuan orang di sebelahnya tidak terdeteksi. Untuk kontes penting, tambahkan pengawas atau panggilan video.';
  var BELUM = 'Pengawasan belum aktif di server. Jalankan supabase/jaga-ujian.sql di SQL Editor Supabase dulu.';
  function tingkat(j) {
    function sama(a, b) { return Object.keys(a).filter(function (k) { return a[k]; }).sort().map(function (k) { return k + a[k]; }).join() === Object.keys(b).sort().map(function (k) { return k + b[k]; }).join(); }
    return sama(j, {}) ? '' : Object.keys(TINGKAT).filter(function (t) { return sama(j, TINGKAT[t]); })[0] || 'sendiri';
  }

  // o: { nilai: settings (changed in place), ubah(), terkunci: somebody has started, sendiri: for the pupil only,
  //      tanpa: [names] that do not apply }
  function formulir(o) {
    var j = o.nilai, butir = BUTIR.filter(function (b) { return (o.tanpa || []).indexOf(b[0]) < 0; }), kotak = el('div'), pilih = el('div', null, { 'class': 'pj-tingkat', role: 'group', 'aria-label': 'Tingkat pengawasan' });
    function kunci(n) { return o.terkunci && (n === 'acakSoal' || n === 'acakOpsi'); }
    function pakai(t) {
      Object.keys(j).forEach(function (n) { if (!kunci(n)) delete j[n]; });
      Object.keys(TINGKAT[t] || {}).forEach(function (n) { if (!kunci(n) && (n === 'batas' || butir.some(function (b) { return b[0] === n; }))) j[n] = TINGKAT[t][n]; });
    }
    var dipilih = tingkat(j);
    function gambar() {
      pilih.replaceChildren.apply(pilih, [['', 'Tanpa pengawasan'], ['ringan', 'Ringan'], ['ketat', 'Ketat'], ['sendiri', 'Atur sendiri']].map(function (t) {
        return el('button', t[1], { type: 'button', 'aria-pressed': String(dipilih === t[0]), onclick: function () { if (t[0] !== 'sendiri') { pakai(t[0]); o.ubah(); } dipilih = t[0]; gambar(); } });
      }));
      if (!dipilih) { kotak.replaceChildren(); return; }
      var bebas = dipilih === 'sendiri';
      var L = el('ul', butir.filter(function (b) { return bebas || j[b[0]]; }).map(function (b) {
        var c = el('input', null, { type: 'checkbox', disabled: !bebas || kunci(b[0]), onchange: function () { if (c.checked) j[b[0]] = true; else delete j[b[0]]; if (!j.pindah && !j.penuh) delete j.batas; o.ubah(); if (b[0] === 'pindah' || b[0] === 'penuh') gambar(); } });
        c.checked = !!j[b[0]];
        return el('li', bebas ? el('label', [c, el('strong', b[1]), el('small', b[2] + (kunci(b[0]) ? ' Tidak bisa diubah karena sudah ada yang mulai.' : ''))]) : el('label', [el('span', '✓', { 'aria-hidden': 'true' }), el('strong', b[1]), el('small', b[2])]));
      }), { 'class': 'pj-butir' });
      var batas = '';
      if (j.pindah || j.penuh) {
        var s = el('select', [[0, 'Hanya dicatat']].concat([1, 2, 3, 5, 10].map(function (n) { return [n, 'Kumpulkan otomatis pada catatan ke-' + n]; })).map(function (x) { return el('option', x[1], { value: x[0] }); }), { onchange: function () { if (Number(s.value)) j.batas = Number(s.value); else delete j.batas; o.ubah(); } });
        if (j.batas && !A.$('option[value="' + j.batas + '"]', s)) s.appendChild(el('option', 'Kumpulkan otomatis pada catatan ke-' + j.batas, { value: j.batas }));
        s.value = j.batas || 0;
        batas = el('label', ['Kalau keluar', s], { 'class': 'pj-batas' });
      }
      kotak.replaceChildren(L); A.tambah(kotak, [batas, el('p', o.sendiri ? 'Catatannya hanya untukmu dan muncul di hasil simulasi.' : JUJUR, { 'class': 'pj-jujur' })]);
    }
    gambar();
    var x = el('fieldset', [el('legend', o.judul || 'Pengawasan'), el('p', o.sendiri ? 'Biasakan diri dengan aturan kontes sungguhan. Boleh dilewati.' : 'Pilih seberapa ketat, sesuai kebutuhan. Aturannya ditampilkan ke peserta sebelum mulai.', { 'class': 'muted' }), pilih, kotak], { 'class': 'pj-atur' });
    // the settings only work with the SQL file; say so where they are made
    if (!o.sendiri) window.PBServer.rpc('ujian_info', { jenis: 'kontes', kunci: '-' }, { tamu: true }).catch(function (e) { if (e.status === 404) x.insertBefore(el('p', BELUM, { 'class': 'ka-info', role: 'status' }), pilih); });
    return x;
  }

  // ---------------------------------------------------------------- the report
  var APA = { keluar: 'Meninggalkan halaman', layar: 'Keluar dari layar penuh', tutup: 'Menutup ruang lalu kembali', foto: 'Mengambil foto jawaban', salin: 'Mencoba menyalin, menempel, atau mencetak', perangkat: 'Berganti perangkat', 'tanpa-layar': 'Perangkat tanpa layar penuh' };
  function lama(d) { return d < 60 ? d + ' detik' : Math.round(d / 60) + ' menit'; }
  // orang: what to call the participants ("peserta", "murid")
  function laporan(jenis, kunci, orang) {
    var x = el('div', el('p', 'Memuat…', { 'class': 'ka-muat', role: 'status' }), { 'class': 'pj-laporan' });
    function muat() {
      return A.rpc('ujian_awasi', { jenis: jenis, kunci: String(kunci) }).then(function (r) {
        var aktif = Object.keys(r.jaga).length;
        x.replaceChildren(); A.tambah(x, [
          el('div', [el('p', !aktif ? 'Pengawasan tidak dinyalakan di sini.' : r.orang.length ? r.orang.length + ' ' + orang + ' punya catatan. Baca catatan sebagai petunjuk, bukan bukti: notifikasi atau telepon masuk juga bisa membuat orang keluar sebentar.' : 'Belum ada catatan.', { 'class': 'muted' }), A.tombol('Perbarui', function () { muat().catch(A.gagal); }, true)], { 'class': 'ka-antara' }),
          r.orang.length ? el('ul', r.orang.map(function (o) {
            var ket = [o.keluar && 'Keluar ' + o.keluar + ' kali', o.lama && 'total ' + lama(o.lama), o.salin && o.salin + ' kali mencoba menyalin', o.perangkat && 'ganti perangkat ' + o.perangkat + ' kali', o.tanpaLayar && 'tanpa layar penuh'].filter(Boolean).join(', ');
            return el('li', [el('div', [el('strong', o.nama), o.dihentikan ? el('span', 'Dikumpulkan otomatis', { 'class': 'pj-henti' }) : '', el('span', ket || 'Hanya foto jawaban', { 'class': 'muted' })]),
              o.keluar || o.dihentikan ? A.tombol(o.dihentikan ? 'Izinkan lanjut' : 'Maafkan', function () {
                A.dialog((o.dihentikan ? 'Izinkan ' : 'Maafkan catatan ') + o.nama + (o.dihentikan ? ' melanjutkan?' : '?'), el('p', 'Hitungannya mulai lagi dari nol.' + (o.dihentikan ? ' Kalau waktunya masih ada, jawabannya terbuka lagi.' : '')), o.dihentikan ? 'Izinkan' : 'Maafkan', function () { return A.rpc('ujian_maafkan', { jenis: jenis, kunci: String(kunci), siapa: o.id }); }).then(function (ya) { if (ya) muat().catch(A.gagal); });
              }, true) : '',
              el('details', [el('summary', 'Rincian'), el('ul', o.catatan.map(function (c) { return el('li', A.jamPendek(c.waktu) + ' WIB: ' + APA[c.apa] + (c.lama ? ' (' + lama(c.lama) + ')' : ''), { 'data-maaf': c.maaf }); }))])]);
          }), { 'class': 'pj-lapor' }) : '',
          r.mirip.length ? el('section', [el('h3', 'Jawaban salah yang sama'), el('p', 'Pasangan ini memberi jawaban salah yang sama dan jarang di paling sedikit tiga soal. Bisa kebetulan, bisa juga perlu ditanyakan.', { 'class': 'muted' }), el('ul', r.mirip.map(function (m) { return el('li', el('div', [el('strong', m.a + ' dan ' + m.b), el('span', 'Soal ' + m.soal.join(', '), { 'class': 'muted' })])); }), { 'class': 'pj-lapor' })]) : '',
        ]);
      });
    }
    function awal() { muat().catch(function (e) { x.replaceChildren(el('div', [el('strong', e.status === 404 ? BELUM : A.pesan(e)), A.tombol('Coba lagi', awal, true)], { 'class': 'ka-kosong' })); }); }
    awal();
    return x;
  }
  window.PBJagaAtur = { formulir: formulir, laporan: laporan, TINGKAT: TINGKAT };
})();

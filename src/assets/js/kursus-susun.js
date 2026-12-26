// kursus/susun.html?k=<class>&t=<quiz>: writing a quiz. Without t a new one. What is not saved yet is
// kept in this browser. After the first pupil has started, the server refuses changes that would no
// longer fit the answers (supabase/kursus.sql); this page then leaves those buttons out.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-susun]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, kode = K.param('k'), nomor = Number(K.param('t')) || null, t = null, jagaAsli = '{}', terkunci = false, SIMPAN = 'pb.susun.' + kode + '.' + (nomor || 'baru');
  var G = window.PBGambar; G.penulis = true; G.panaskan();
  var JENIS = [['pilihan', 'Pilihan ganda'], ['ganda', 'Pilihan ganda, beberapa jawaban'], ['bs', 'Benar atau salah'], ['singkat', 'Isian singkat'], ['uraian', 'Uraian, dinilai pengajar']];
  function huruf(i) { return String.fromCharCode(65 + i); }
  function baru(jenis) { return { jenis: jenis || 'pilihan', isi: '', bank: '', opsi: ['', '', '', ''], poin: jenis === 'uraian' ? 7 : 1, salah: 0, kunci: '', bahas: '' }; }
  function ingat() { try { localStorage.setItem(SIMPAN, JSON.stringify(t)); } catch (e) {} kabar.textContent = 'Belum disimpan. Draf ada di perangkat ini.'; }
  function lupa() { try { localStorage.removeItem(SIMPAN); } catch (e) {} }
  var kabar = el('span', '', { 'class': 'muted', role: 'status' }), daftar = el('ol', null, { 'class': 'ks-susun' }), jumlah = el('strong');

  function area(label, nilai, rows, ubah, ket, lihat) {
    var x = A.isian(label, { rows: rows, maxlength: 8000, nilai: nilai, spellcheck: 'false' }, ket);
    x.masukan.addEventListener('input', function () { ubah(x.masukan.value); ingat(); });
    return lihat ? el('div', [x, G.alatFoto(x.masukan, lihat)]) : x;
  }
  // the text as pupils will see it, a moment after typing stops
  function pratinjau(ambil) {
    var x = el('div', null, { 'class': 'ks-pratinjau', 'aria-label': 'Pratinjau' }), jam = 0;
    function lukis() { var s = ambil(); x.hidden = !s.trim(); x.replaceChildren(A.html(K.latex(s))); }
    x.segar = function () { clearTimeout(jam); jam = setTimeout(lukis, 350); };
    lukis();
    return x;
  }
  function kartu(b, i) {
    var x = el('li', null, { 'class': 'ks-soalan' });
    function ulang() { x.replaceWith(kartu(b, i)); ingat(); hitung(); }
    function pindah(n) { var s = t.butir.splice(i, 1)[0]; t.butir.splice(i + n, 0, s); ingat(); gambar(); var c = daftar.children[i + n]; if (c) { c.scrollIntoView({ block: 'nearest' }); var f = A.$('select', c); if (f) f.focus({ preventScroll: true }); } }
    var jenis = K.pilihan('Jenis', JENIS, b.jenis);
    jenis.masukan.disabled = terkunci;
    jenis.masukan.addEventListener('change', function () { b.jenis = jenis.masukan.value; b.kunci = ''; if (b.jenis === 'uraian' && b.poin === 1) b.poin = 7; ulang(); });
    var poin = A.isian('Poin', { type: 'number', min: 0, max: 1000, step: 'any', required: true, nilai: b.poin }), salah = A.isian('Jika salah', { type: 'number', max: 0, min: -1000, step: 'any', nilai: b.salah });
    poin.masukan.addEventListener('input', function () { b.poin = Number(poin.masukan.value); ingat(); hitung(); });
    salah.masukan.addEventListener('input', function () { b.salah = Number(salah.masukan.value); ingat(); });
    A.tambah(x, [el('div', [el('strong', 'Soal ' + (i + 1)), el('span', terkunci ? '' : [
      i > 0 ? A.tombol('↑', function () { pindah(-1); }, true, { 'aria-label': 'Naikkan soal ' + (i + 1) }) : '', i < t.butir.length - 1 ? A.tombol('↓', function () { pindah(1); }, true, { 'aria-label': 'Turunkan soal ' + (i + 1) }) : '',
      A.tombol('Gandakan', function () { t.butir.splice(i + 1, 0, JSON.parse(JSON.stringify(b))); ingat(); gambar(); }, true),
      A.tombol('Hapus', function () { var s = t.butir.splice(i, 1)[0]; ingat(); gambar(); A.bilang('Soal ' + (i + 1) + ' dihapus.'); A.$('.ka-roti').appendChild(A.tombol('Urungkan', function () { t.butir.splice(i, 0, s); ingat(); gambar(); A.bilang(''); }, true)); }, true)], { 'class': 'akun-actions' })], { 'class': 'ka-antara' }),
    el('div', [jenis, poin, b.jenis === 'uraian' ? '' : salah], { 'class': 'kk-baris ks-baris-jenis' })]);
    if (b.bank) {
      x.appendChild(el('div', [K.isiSoal({ bank: b.bank }), el('p', [el('a', 'Lihat soal dan pembahasannya di bank soal', { href: K.ROOT + 'bank/' + b.bank + '/index.html', target: '_blank' })], { 'class': 'muted' })], { 'class': 'ks-pratinjau' }));
    }
    var lihat = pratinjau(function () { return b.isi; });
    A.tambah(x, [area(b.bank ? 'Tambahan sebelum soal (boleh kosong)' : 'Soal', b.isi, b.bank ? 2 : 4, function (v) { b.isi = v; lihat.segar(); }, b.bank ? '' : 'Rumus ditulis dengan LaTeX di antara tanda $, misalnya $x^2+1$. Gambar bisa memakai TikZ, Asymptote, atau berkas PNG dan JPG.', lihat), lihat]);

    if (b.jenis === 'pilihan' || b.jenis === 'ganda') {
      var satu = b.jenis === 'pilihan';
      x.appendChild(el('fieldset', [el('legend', satu ? 'Pilihan, tandai yang benar' : 'Pilihan, tandai semua yang benar')].concat(b.opsi.map(function (o, j) {
        var c = el('input', null, { type: satu ? 'radio' : 'checkbox', name: 'kunci-' + i, 'aria-label': 'Pilihan ' + huruf(j) + ' benar' }), v = el('input', null, { maxlength: 1000, 'aria-label': 'Isi pilihan ' + huruf(j) }), l = pratinjau(function () { return /[$\\]/.test(b.opsi[j] || '') ? b.opsi[j] : ''; });
        c.checked = b.kunci.indexOf(huruf(j)) >= 0; v.value = o;
        c.addEventListener('change', function () { b.kunci = satu ? huruf(j) : b.opsi.map(function (_, n) { return huruf(n); }).filter(function (h) { return h === huruf(j) ? c.checked : b.kunci.indexOf(h) >= 0; }).join(''); ingat(); });
        v.addEventListener('input', function () { b.opsi[j] = v.value; l.segar(); ingat(); });
        return el('div', [el('label', [c, el('b', huruf(j))]), v, !terkunci && b.opsi.length > 2 ? A.tombol('×', function () {
          b.opsi.splice(j, 1); b.kunci = b.kunci.split('').filter(function (h) { return h !== huruf(j); }).map(function (h) { return h > huruf(j) ? huruf(h.charCodeAt(0) - 66) : h; }).join(''); ulang();
        }, true, { 'aria-label': 'Hapus pilihan ' + huruf(j) }) : '', l], { 'class': 'ks-opsi-tulis' });
      }), !terkunci && b.opsi.length < 8 ? A.tombol('Tambah pilihan', function () { b.opsi.push(''); ulang(); }, true) : ''), { 'class': 'ks-kunci' }));
    } else if (b.jenis === 'bs') {
      x.appendChild(el('fieldset', [el('legend', 'Pernyataan ini'), el('div', [['B', 'Benar'], ['S', 'Salah']].map(function (o) { var r = el('input', null, { type: 'radio', name: 'kunci-' + i, onchange: function () { b.kunci = o[0]; ingat(); } }); r.checked = b.kunci === o[0]; return el('label', [r, el('span', o[1])]); }), { 'class': 'ks-pilih' })], { 'class': 'ks-kunci' }));
    } else if (b.jenis === 'singkat') {
      var kunci = A.isian('Jawaban benar', { maxlength: 200, nilai: b.kunci }), baca = el('small');
      var segar = function () { var r = window.KontesLib.terbaca(b.kunci); baca.textContent = r.teks ? 'Dibaca sebagai ' + r.teks + '. Bentuk lain yang nilainya sama juga diterima.' : 'Misalnya 12, -3/4, 2√3' + (b.bank ? ', atau huruf pilihannya kalau soalnya pilihan ganda.' : '.'); };
      kunci.appendChild(baca); segar();
      kunci.masukan.addEventListener('input', function () { b.kunci = kunci.masukan.value; segar(); ingat(); });
      x.appendChild(kunci);
    }
    var bahas = pratinjau(function () { return b.bahas; }), d = el('details', [el('summary', 'Pembahasan' + (b.bahas ? '' : ' (boleh kosong)')), area('Dibaca murid setelah nilainya keluar dan tugas ditutup', b.bahas, 4, function (v) { b.bahas = v; bahas.segar(); }, '', bahas), bahas]);
    x.appendChild(d);
    return x;
  }
  function hitung() { jumlah.textContent = t.butir.length + ' soal, ' + A.angka(t.butir.reduce(function (a, b) { return a + (b.poin || 0); }, 0)) + ' poin'; }
  function gambar() { daftar.replaceChildren.apply(daftar, t.butir.map(kartu)); hitung(); }

  // ---- problems of the bank
  var bank = null;
  function dariBank() {
    if (!bank) bank = Promise.all([window.PBDaftar.muat(K.ROOT + 'bank/'), window.PBDaftar.teks(K.ROOT + 'bank/')]).then(function (r) { r[0].forEach(function (d, i) { d.teks = String(r[1][i] || ''); d.cari = (d.id + ' ' + d.l + ' ' + d.teks).toLowerCase(); }); return r[0]; });
    var cari = A.isian('Cari soal', { type: 'search', placeholder: 'OSN 2023, segitiga, atau tautan soal' }), hasil = el('ul', el('li', 'Memuat bank soal…'), { 'class': 'ks-baris ks-hasil' }), pilih = [], n = el('p', 'Belum ada yang dipilih.', { role: 'status' });
    function tampil(D) {
      var q = cari.masukan.value.trim().toLowerCase(), m = /bank\/([a-z0-9-]+)\//.exec(q), kata = q.split(/\s+/);
      var L = D.filter(function (d) { return m ? d.id === m[1] : kata.every(function (k) { return d.cari.indexOf(k) >= 0; }); }), S = L.slice(0, 25);
      hasil.replaceChildren.apply(hasil, S.map(function (d) {
        var c = el('input', null, { type: 'checkbox', onchange: function () { pilih = pilih.filter(function (x) { return x !== d.id; }).concat(c.checked ? d.id : []); n.textContent = pilih.length ? pilih.length + ' soal dipilih.' : 'Belum ada yang dipilih.'; } });
        c.checked = pilih.indexOf(d.id) >= 0;
        return el('li', el('label', [c, el('span', [el('strong', d.l), el('span', d.teks.slice(0, 150) + (d.teks.length > 150 ? '…' : ''), { 'class': 'muted' })])]));
      }).concat(L.length > S.length ? el('li', 'Dan ' + (L.length - S.length) + ' soal lain. Tambahkan kata supaya lebih sempit.', { 'class': 'muted' }) : S.length ? [] : el('li', 'Tidak ada soal yang cocok.')));
    }
    bank.then(function (D) { var jam = 0; tampil(D); cari.masukan.addEventListener('input', function () { clearTimeout(jam); jam = setTimeout(function () { tampil(D); }, 200); }); }, function () { bank = null; hasil.replaceChildren(el('li', 'Bank soal belum bisa dimuat. Tutup lalu coba lagi.')); });
    var jenis = K.pilihan('Dijawab dengan', [['singkat', 'Isian singkat'], ['uraian', 'Uraian, dinilai pengajar']], 'singkat', 'Kunci diisi setelah soalnya masuk.');
    A.dialog('Ambil dari bank soal', [el('p', 'Pembahasan di bank soal bisa dibaca semua anggota. Untuk ujian, lebih aman tulis soalmu sendiri.', { 'class': 'muted' }), cari, hasil, n, jenis], 'Masukkan', function () { if (!pilih.length) throw { teks: 'Pilih soalnya dulu.' }; })
      .then(function (ya) { if (!ya) return; if (t.butir.length === 1 && !t.butir[0].isi && !t.butir[0].bank) t.butir = []; pilih.forEach(function (id) { var b = baru(jenis.masukan.value); b.bank = id; t.butir.push(b); }); ingat(); gambar(); daftar.lastChild.scrollIntoView({ block: 'center' }); });
  }

  // ---- problems of a .tex file
  function tebak(s) {
    var j = s.jawaban.trim();
    if (s.opsi.length > 1 && s.opsi.length < 9) return /^[A-H](?:\s*,?\s*[A-H])+$/.test(j) ? 'ganda' : 'pilihan';
    if (/^(?:benar|salah|true|false)$/i.test(j)) return 'bs';
    return j && window.KontesLib.kanon(j) ? 'singkat' : 'uraian';
  }
  function impor() {
    var kosong = t.butir.length === 1 && !t.butir[0].isi && !t.butir[0].bank;
    window.ImporSoal.buka({ ruang: 100 - (kosong ? 0 : t.butir.length), jenis: JENIS, tebak: tebak }).then(function (L) {
      if (!L) return;
      if (kosong) t.butir = [];
      var pertama = t.butir.length;
      L.forEach(function (s) {
        var b = baru(s.jenis), pilihan = /^(pilihan|ganda)$/.test(s.jenis), j = s.jawaban.trim();
        b.bahas = s.bahas; b.kunci = s.jenis === 'uraian' ? '' : j;
        if (pilihan && s.opsi.length > 1 && s.opsi.length < 9) {
          // options that are long pictures stand in the question; what is ticked is then only the letter
          var panjang = s.opsi.some(function (o) { return o.length > 1000; });
          b.isi = panjang ? window.ImporSoal.denganOpsi(s) : s.isi;
          b.opsi = panjang ? s.opsi.map(function (_, i) { return 'Pilihan ' + huruf(i); }) : s.opsi;
        } else b.isi = window.ImporSoal.denganOpsi(s);
        if (pilihan) b.kunci = j.toUpperCase().split('').filter(function (h, i, a) { return h >= 'A' && h < huruf(b.opsi.length) && a.indexOf(h) === i; }).sort().join('').slice(0, s.jenis === 'ganda' ? 8 : 1);
        if (s.jenis === 'bs') b.kunci = /^(?:b|benar|true)$/i.test(j) ? 'B' : /^(?:s|salah|false)$/i.test(j) ? 'S' : '';
        t.butir.push(b);
      });
      ingat(); gambar(); A.bilang(L.length + ' soal dimasukkan.', 'ok'); daftar.children[pertama].scrollIntoView({ block: 'start' });
    });
  }

  // ---- saving
  function kurang() {
    for (var i = 0; i < t.butir.length; i++) {
      var b = t.butir[i], p = 'Soal ' + (i + 1) + ': ';
      if (b.isi.length > 8000 || b.bahas.length > 8000) return [i, p + 'teksnya terlalu panjang. Soal dan pembahasan paling panjang 8.000 karakter.'];
      if (!b.isi.trim() && !b.bank) return [i, p + 'isinya masih kosong.'];
      if (/^(pilihan|ganda)$/.test(b.jenis) && b.opsi.some(function (o) { return !o.trim(); })) return [i, p + 'ada pilihan yang masih kosong.'];
      if (b.jenis !== 'uraian' && !String(b.kunci).trim()) return [i, p + 'tentukan jawaban benarnya.'];
      if (b.jenis === 'singkat' && !window.KontesLib.kanon(b.kunci)) return [i, p + 'jawaban benarnya tidak bisa dibaca.'];
      if (!(b.poin >= 0) || b.salah > 0) return [i, p + 'periksa poinnya. Nilai jika salah harus 0 atau negatif.'];
    }
    return t.butir.length ? null : [0, 'Tambahkan minimal satu soal.'];
  }
  // after the pictures are compiled
  function gambarSalah() {
    for (var i = 0; i < t.butir.length; i++) { var g = G.salah([t.butir[i].isi].concat(t.butir[i].opsi).join('\n\n')).concat(G.salah(t.butir[i].bahas)); if (g.length) return [i, 'Soal ' + (i + 1) + ': ada gambar yang tidak bisa dibuat. Pesannya ada di pratinjau soal itu.']; }
    return null;
  }
  var namaKelas = '', tersimpan = '', sedang = Promise.resolve();
  function mulai() {
    var judul = A.isian('Judul', { maxlength: 160, required: true, nilai: t.judul, placeholder: 'Kuis 1: ketaksamaan' }), petunjuk = A.isian('Petunjuk', { rows: 2, maxlength: 2000, nilai: t.petunjuk }, 'Dibaca murid sebelum mulai.');
    var buka = A.isian('Dibuka (WIB)', { type: 'datetime-local', nilai: K.keInput(t.buka) }, 'Kosong berarti sekarang.'), tutup = A.isian('Tenggat (WIB)', { type: 'datetime-local', nilai: K.keInput(t.tutup) }, 'Kosong berarti tanpa tenggat.');
    var menit = A.isian('Batas waktu (menit)', { type: 'number', min: 0, max: 600, nilai: t.menit, disabled: terkunci }, '0 berarti tugas biasa. Dengan batas waktu, ini menjadi simulasi yang waktunya dihitung sejak murid menekan mulai.');
    var tampil = K.centang('Tampilkan ke murid', t.tampil), nilai = K.centang('Bagikan nilai begitu selesai dinilai', t.nilaiTampil);
    [[judul, 'judul'], [petunjuk, 'petunjuk'], [menit, 'menit', Number], [buka, 'buka', K.dariInput], [tutup, 'tutup', K.dariInput]].forEach(function (x) { x[0].masukan.addEventListener('input', function () { t[x[1]] = x[2] ? x[2](x[0].masukan.value) : x[0].masukan.value; ingat(); }); });
    tampil.masukan.addEventListener('change', function () { t.tampil = tampil.masukan.checked; ingat(); }); nilai.masukan.addEventListener('change', function () { t.nilaiTampil = nilai.masukan.checked; ingat(); });
    var kirim = el('button', 'Simpan', { type: 'submit', 'class': 'btn' });
    var f = el('form', [el('section', [judul, petunjuk, K.baris(buka, tutup, menit), tampil, nilai], { 'class': 'ks-kotak' }), el('section', window.PBJagaAtur.formulir({ nilai: t.jaga = t.jaga || {}, ubah: ingat, terkunci: terkunci }), { 'class': 'ks-kotak' }),
      terkunci ? el('p', 'Sudah ada murid yang mengerjakan. Teks, kunci, poin, dan tenggat masih bisa diubah, dan nilai dihitung ulang sendiri. Soal tidak bisa ditambah atau dihapus.', { 'class': 'ka-info' }) : '', daftar,
      terkunci ? '' : el('p', [A.tombol('Tambah soal', function () { var a = t.butir[t.butir.length - 1]; t.butir.push(baru(a && a.jenis)); ingat(); gambar(); A.$('textarea', daftar.lastChild).focus(); }), A.tombol('Impor dari TeX', impor, true, { 'data-impor': '' }), A.tombol('Ambil dari bank soal', dariBank, true)], { 'class': 'akun-actions ks-atas' }),
      el('div', [jumlah, kabar, el('span', [el('a', 'Kembali ke kelas', { 'class': 'btn btn-ghost', href: 'ruang.html?k=' + kode + '#tugas' }), kirim], { 'class': 'akun-actions' })], { 'class': 'ks-bar' })]);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var x = kurang();
      if (x) { A.bilang(x[1], 'no'); if (daftar.children[x[0]]) daftar.children[x[0]].scrollIntoView({ block: 'center' }); return; }
      kirim.disabled = true;
      // pupils get finished pictures; a picture that could not be loaded now is drawn on their side
      var lama = false, jam = setTimeout(function () { lama = true; simpan(true); }, 6000);
      G.siapkan([].concat.apply([], t.butir.map(function (b) { return [b.isi, b.bahas].concat(b.opsi); })), function (n, dari) { if (!lama) kabar.textContent = 'Menggambar ' + n + ' dari ' + dari + ' gambar…'; }).then(function (r) {
        clearTimeout(jam);
        var g = gambarSalah();
        if (g) {
          kirim.disabled = false; if (!lama) kabar.textContent = 'Belum disimpan.';
          gambar(); A.bilang(g[1], 'no'); daftar.children[g[0]].scrollIntoView({ block: 'center' });
        } else if (!lama) simpan();
        // saved without them after 6 seconds: once more, with the pictures, if nothing changed since
        else if (r.putus) kabar.textContent = 'Tersimpan, tetapi program gambar belum bisa diunduh. Muat ulang halaman ini lalu simpan lagi.';
        else if (tersimpan === JSON.stringify(t)) simpan();
      });
    });
    // the protection has a function of its own (supabase/jaga-ujian.sql). Without that file nothing
    // can be protected, and the form says so
    function simpanJaga() {
      var isi = JSON.stringify(t.jaga);
      if (isi === jagaAsli) return;
      return K.rpc('ujian_atur', { nomor: nomor, p: t.jaga }).then(function () { jagaAsli = isi; }, function (e) { kabar.textContent = 'Tugas tersimpan, tetapi pengawasannya belum.'; A.bilang(e.status === 404 ? 'Pengawasan belum aktif di server. Jalankan supabase/jaga-ujian.sql dulu.' : kabar.textContent + ' ' + A.pesan(e), 'no'); });
    }
    // tanpa: the pictures are still being made. The quiz is safe already; they follow by themselves
    function simpan(tanpa) {
      var naskah = JSON.stringify(t);
      var p = { judul: t.judul, petunjuk: t.petunjuk, buka: t.buka, tutup: t.tutup, menit: t.menit || 0, tampil: t.tampil, nilaiTampil: t.nilaiTampil, butir: t.butir.map(function (b) {
        return { jenis: b.jenis, isi: G.kemas(b.isi, /^(pilihan|ganda)$/.test(b.jenis) ? b.opsi : []), bank: b.bank, opsi: b.opsi, poin: b.poin, salah: b.jenis === 'uraian' ? 0 : b.salah || 0, kunci: String(b.kunci).trim(), kanon: b.jenis === 'singkat' ? window.KontesLib.kanon(b.kunci) : '', bahas: G.kemas(b.bahas) };
      }) };
      sedang = sedang.then(function () {
        if (nomor) p.no = nomor;
        return K.rpc('kursus_tugas_simpan', { kode: kode, p: p }).then(function (n) {
          tersimpan = naskah; if (JSON.stringify(t) === naskah) lupa();
          if (!nomor) { nomor = n; SIMPAN = 'pb.susun.' + kode + '.' + n; history.replaceState(null, '', '?k=' + kode + '&t=' + n); }
          kabar.textContent = tanpa ? 'Tersimpan. Gambarnya menyusul sendiri, biarkan halaman ini terbuka.' : 'Tersimpan.'; A.bilang(t.tampil ? 'Tugas tersimpan dan terlihat oleh murid.' : 'Tugas tersimpan, masih tersembunyi dari murid.', 'ok');
          return Promise.all([utuh(p), simpanJaga()]);
        }).catch(function (e) {
          // a simulation waits for the manager: keep the work, hidden, and ask
          if (e.kode !== 'perlu persetujuan' || !p.tampil) return A.gagal(e);
          p.tampil = false; t.tampil = false; naskah = JSON.stringify(t); tampil.masukan.checked = false;
          return K.rpc('kursus_tugas_simpan', { kode: kode, p: p }).then(function (n) {
            tersimpan = naskah; if (JSON.stringify(t) === naskah) lupa();
            if (!nomor) { nomor = n; SIMPAN = 'pb.susun.' + kode + '.' + n; history.replaceState(null, '', '?k=' + kode + '&t=' + n); }
            return Promise.resolve(simpanJaga()).then(function () { return K.rpc('kursus_simulasi_usul', { nomor: nomor }); });
          }).then(function () { kabar.textContent = 'Tersimpan dan dikirim ke pengelola. Setelah disetujui, tekan Tampilkan di halaman kelas.'; A.bilang('Simulasi tersimpan. Pengelola memeriksanya dulu sebelum murid bisa melihatnya.', 'ok'); }, A.gagal);
        }).then(function () { kirim.disabled = false; });
      });
    }
    // An older supabase/kursus.sql cuts long texts off without a word. Drawings are then made again
    // from their code, but an uploaded picture would be lost, so look at what the server has.
    function utuh(p) {
      if (!p.butir.some(function (b) { return /"foto-/.test(b.isi + b.bahas); })) return;
      return K.rpc('kursus_tugas_guru', { nomor: nomor }).then(function (d) {
        if (d.butir.every(function (b, i) { return !p.butir[i] || (b.isi.length >= p.butir[i].isi.trim().length && b.bahas.length >= p.butir[i].bahas.trim().length); })) return;
        kabar.textContent = 'Teks tersimpan, tetapi gambar yang diunggah terpotong oleh server. Jalankan supabase/kursus.sql yang terbaru, lalu simpan lagi.'; A.bilang(kabar.textContent, 'no');
      }, function () {});
    }
    akar.replaceChildren(el('h1', nomor ? 'Ubah tugas' : 'Tugas baru'), f); K.remah([el('a', namaKelas || 'Kelas', { href: 'ruang.html?k=' + kode + '#tugas' }), ' / ' + (nomor ? 'Ubah tugas' : 'Tugas baru')]); gambar();
  }
  function awal() {
    var draf = null;
    try { draf = JSON.parse(localStorage.getItem(SIMPAN)); } catch (e) {}
    (nomor ? Promise.all([K.rpc('kursus_tugas_guru', { nomor: nomor }), K.rpc('ujian_info', { jenis: 'kuis', kunci: String(nomor) }).catch(function (e) { if (e.status === 404) return {}; throw e; })]).then(function (r) { r[0].jaga = r[1].jaga || {}; jagaAsli = JSON.stringify(r[0].jaga); return r[0]; }) : K.rpc('kursus_ruang', { kode: kode }).then(function (d) {
      if (d.peran !== 'guru' && d.peran !== 'kelola') throw { kode: 'bukan pengajar' , teks: 'Hanya pengajar kelas ini yang bisa membuat tugas.' };
      namaKelas = d.nama;
      return { judul: '', petunjuk: '', buka: null, tutup: null, menit: K.param('jenis') === 'simulasi' ? 90 : 0, tampil: false, nilaiTampil: true, butir: [baru()], murid: [] };
    })).then(function (d) {
      terkunci = d.murid.some(function (m) { return m.mulai; });
      if (nomor) { kode = d.kursus; namaKelas = d.nama || ''; }
      t = { judul: d.judul, petunjuk: d.petunjuk, buka: d.buka, tutup: d.tutup, menit: d.menit, tampil: d.tampil, nilaiTampil: d.nilaiTampil, jaga: d.jaga || {}, butir: d.butir.map(function (b) { return { jenis: b.jenis, isi: G.buka(b.isi), bank: b.bank, opsi: b.opsi.length ? b.opsi : ['', '', '', ''], poin: b.poin, salah: b.salah, kunci: b.kunci, bahas: G.buka(b.bahas) }; }) };
      if (draf && draf.butir && (!terkunci || draf.butir.length === t.butir.length)) {
        var asli = t; t = draf;
        mulai();
        akar.prepend(el('p', ['Melanjutkan draf yang belum disimpan di perangkat ini. ', A.tombol('Buang draf', function () { lupa(); t = asli; mulai(); kabar.textContent = ''; }, true)], { 'class': 'ka-info' }));
      } else mulai();
    }).catch(K.galatHalaman(akar, awal));
  }
  awal();
})();

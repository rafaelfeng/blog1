// kursus/tugas.html?t=<quiz>: a pupil works on a quiz and later reads the result. Answers go to the
// server a moment after typing; what has not arrived yet is kept in this browser and sent again.
// The deadline is the server's: its clock is compared once with the clock of this device.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kerja]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, no = Number(K.param('t')), d = null, alat = null, selisih = 0, SIMPAN = 'pb.kerja.' + no, titip = { j: {}, tanda: {} }, jam = 0, kirimJam = 0, jalan = null;
  var S = window.PBJaga.server('kuis', no), jaga = {}, info = {}, J = null; // protection: jaga-ujian.js
  function kini() { return Date.now() + selisih; }
  function ingat() { try { localStorage.setItem(SIMPAN, JSON.stringify(titip)); } catch (e) {} }
  function huruf(i) { return String.fromCharCode(65 + i); }
  var JENIS = { pilihan: 'Pilih satu jawaban', ganda: 'Pilih semua yang benar', bs: 'Benar atau salah', singkat: 'Isi jawabanmu', uraian: 'Tulis atau foto jawabanmu' };

  function kepala(ket) { K.judul(d.judul); K.remah([el('a', d.nama, { href: 'ruang.html?k=' + d.kursus + '#tugas' }), ' / ' + d.judul]); return el('header', [el('h1', d.judul), ket ? el('p', ket, { 'class': 'muted' }) : ''], { 'class': 'ks-kepala-tugas' }); }
  function kembali() { return el('a', 'Kembali ke kelas', { 'class': 'btn btn-ghost', href: 'ruang.html?k=' + d.kursus + '#tugas' }); }

  // ---------------------------------------------------------------- before the start
  function sampul() {
    var lewat = d.status === 'lewat', nanti = d.status === 'nanti';
    var fakta = [['Soal', d.soal + ', total ' + A.angka(d.poin) + ' poin'], ['Waktu', d.menit ? d.menit + ' menit sejak kamu mulai' : 'Bebas, bisa dilanjutkan kapan saja'], ['Dibuka', nanti ? A.jamPendek(d.buka) + ' WIB' : ''], ['Tenggat', d.tutup ? A.jamPendek(d.tutup) + ' WIB' : 'Tidak ada']];
    var tombol = A.tombol('Mulai mengerjakan', function () { tombol.disabled = true; K.rpc('kursus_tugas_mulai', { nomor: no }).then(muat).catch(function (e) { tombol.disabled = false; A.gagal(e); }); });
    akar.replaceChildren(kepala(), el('section', [d.petunjuk ? K.berTautan(d.petunjuk) : '', el('dl', fakta.filter(function (f) { return f[1]; }).map(function (f) { return el('div', [el('dt', f[0]), el('dd', f[1])]); }), { 'class': 'ks-fakta' }),
      lewat || !window.PBJaga.aktif(jaga) ? '' : el('div', [el('h2', 'Pengawasan'), el('ul', window.PBJaga.aturan(jaga, true).map(function (t) { return el('li', t); }))], { 'class': 'pj-aturan' }),
      lewat ? el('p', 'Tenggatnya sudah lewat. Hubungi pengajarmu kalau ada kendala.', { 'class': 'ka-info' }) : d.menit && !nanti ? el('p', ['Waktu tetap berjalan walaupun halaman ini ditutup. Belum terbiasa dengan batas waktu? ', el('a', 'Coba simulasi dulu', { href: K.ROOT + 'simulasi/index.html' }), '.'], { 'class': 'ka-info' }) : '',
      el('p', [lewat || nanti ? '' : tombol, kembali()], { 'class': 'akun-actions' })], { 'class': 'ks-kotak' }));
    if (nanti && d.buka - kini() < 86400000) setTimeout(muat, Math.max(1000, d.buka - kini() + 500));
  }

  // ---------------------------------------------------------------- while working
  function kerja() {
    var status = el('span', '', { role: 'status' }), waktu = el('strong', '', { 'class': 'kt-jam', role: 'timer' }), nomor = el('nav', null, { 'class': 'ru-petak', 'aria-label': 'Nomor soal' }), hitung = el('span'), garis = el('span'), awas = el('span', '', { 'class': 'ru-awas', hidden: true }), jawab = {};
    // everybody has an order of their own; b.no stays the real number, tampil[b.no] is the one on the screen
    var akun = window.PBAkun.get(), benih = 'kuis' + no + '|' + (akun ? akun.id : ''), urutan = jaga.acakSoal ? window.PBJaga.acakSoal(d.butir, benih) : d.butir, tampil = {};
    urutan.forEach(function (b, i) { tampil[b.no] = i + 1; });
    d.butir.forEach(function (b) { jawab[b.no] = titip.j[b.no] != null ? titip.j[b.no] : b.jawab; });
    function terisi(b) { return !!(jawab[b.no] || b.foto.length); }
    function lukisNomor() {
      var n = d.butir.filter(terisi).length; hitung.textContent = n + ' dari ' + d.butir.length + ' terisi'; garis.style.transform = 'scaleX(' + n / d.butir.length + ')';
      A.$all('a', nomor).forEach(function (a, i) { var b = urutan[i], on = terisi(b), t = titip.tanda[b.no]; a.dataset.isi = on ? '1' : ''; a.dataset.tanda = t ? '1' : ''; a.setAttribute('aria-label', 'Soal ' + tampil[b.no] + (on ? ', terisi' : ', kosong') + (t ? ', ditandai' : '')); });
    }
    function ubah(b, v) { jawab[b.no] = v; titip.j[b.no] = v; ingat(); lukisNomor(); status.textContent = 'Menyimpan…'; clearTimeout(kirimJam); kirimJam = setTimeout(kirim, 1200); }
    // one request at a time; an answer that changed meanwhile stays in titip and goes next
    function kirim(kumpul) {
      clearTimeout(kirimJam);
      if (jalan) return jalan.then(function () { return kirim(kumpul); });
      var paket = Object.assign({}, titip.j), p = {};
      Object.keys(paket).forEach(function (n) { var b = d.butir[n - 1]; p[n] = { isi: paket[n], kanon: b.jenis === 'singkat' ? window.KontesLib.kanon(paket[n]) : '' }; });
      if (!kumpul && !Object.keys(p).length) return Promise.resolve();
      jalan = K.rpc('kursus_jawab', { nomor: no, p: p, kumpul: !!kumpul }).then(function () {
        Object.keys(paket).forEach(function (n) { if (titip.j[n] === paket[n]) delete titip.j[n]; });
        ingat(); jalan = null; status.textContent = 'Tersimpan ' + K.jam(Date.now());
      }, function (e) {
        jalan = null;
        if (e.kode === 'tutup' || e.message === 'tutup') { selesai(); throw e; }
        if (e.kode === 'perangkat lain') { if (J) J.lain(); status.textContent = 'Kuis ini terbuka di perangkat lain.'; if (kumpul) throw e; return; }
        status.textContent = 'Belum tersimpan, dicoba lagi. ' + A.pesan(e);
        if (kumpul) throw e;
        kirimJam = setTimeout(kirim, 6000);
      });
      return jalan;
    }
    function selesai() { if (J) { J.lepas(); J = null; } clearInterval(jam); clearTimeout(kirimJam); titip = { j: {}, tanda: {} }; try { localStorage.removeItem(SIMPAN); } catch (e) {} return muat(); }
    function kumpulkan() {
      var kosong = urutan.filter(function (b) { return !terisi(b); }), tanda = urutan.filter(function (b) { return titip.tanda[b.no]; });
      function sebut(L) { return L.map(function (b) { return tampil[b.no]; }).join(', '); }
      A.dialog('Kumpulkan sekarang?', [el('p', kosong.length ? 'Soal yang masih kosong: ' + sebut(kosong) + '.' : 'Semua soal sudah terisi.'), tanda.length ? el('p', 'Soal yang kamu tandai: ' + sebut(tanda) + '.') : '', el('p', 'Setelah dikumpulkan, jawaban tidak bisa diubah.')], 'Kumpulkan', function () { return kirim(true); })
        .then(function (ya) { if (ya) selesai().then(function () { A.bilang('Terkumpul. Kerja bagus!', 'ok'); scrollTo(0, 0); }); });
    }
    function foto(b) {
      var L = el('ul', null, { 'class': 'ks-foto-daftar' }), x = el('input', null, { type: 'file', accept: 'image/*', multiple: true }), l = el('label', ['Tambah foto', x], { 'class': 'btn btn-ghost' });
      function lukis() {
        L.replaceChildren.apply(L, b.foto.map(function (id, i) { return el('li', [K.foto(id, 'Foto jawaban ' + (i + 1)), A.tombol('Hapus', function (ev) { var t = ev.currentTarget; t.disabled = true; K.rpc('kursus_foto_hapus', { siapa: id }).then(function () { b.foto.splice(b.foto.indexOf(id), 1); lukis(); lukisNomor(); }, function (e) { t.disabled = false; A.gagal(e); }); }, true)]); }));
        l.hidden = b.foto.length >= 4;
      }
      x.addEventListener('change', function () {
        var F = Array.prototype.slice.call(x.files, 0, 4 - b.foto.length); x.value = ''; l.classList.add('sibuk');
        F.reduce(function (p, f) { return p.then(function () { return K.kecilkan(f); }).then(function (t) { return K.rpc('kursus_foto_tambah', { nomor: no, soal: b.no, data: t }); }).then(function (id) { b.foto.push(id); lukis(); lukisNomor(); }); }, Promise.resolve()).catch(A.gagal).then(function () { l.classList.remove('sibuk'); });
      });
      lukis();
      return el('div', [L, l, el('small', ' Paling banyak 4 foto. Pastikan tulisannya terbaca.', { 'class': 'muted' })], { 'class': 'kt-foto' });
    }
    function isian(b) {
      var v = jawab[b.no] || '';
      if (b.jenis === 'singkat') {
        var x = el('input', null, { maxlength: 200, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' }), baca = el('small', '', { 'class': 'muted' });
        x.value = v;
        var segar = function () { var r = window.KontesLib.terbaca(x.value); baca.textContent = r.teks && r.teks !== x.value.trim() ? 'Dibaca sebagai ' + r.teks : ''; }; segar();
        x.addEventListener('input', function () { segar(); ubah(b, x.value); });
        return el('label', ['Jawaban', x, baca], { 'class': 'kt-jawab' });
      }
      if (b.jenis === 'uraian') {
        var a = A.isian('Jawaban', { rows: 5, maxlength: 8000, nilai: v }, 'Boleh diketik, difoto, atau keduanya.');
        a.masukan.addEventListener('input', function () { ubah(b, a.masukan.value); });
        return el('div', [a, foto(b)]);
      }
      var opsi = b.jenis === 'bs' ? [['B', 'Benar'], ['S', 'Salah']] : ((jaga.acakOpsi && window.PBJaga.acakOpsi(b.opsi, benih + '|' + b.no)) || b.opsi.map(function (_, i) { return i; })).map(function (i) { return [huruf(i), b.opsi[i]]; }), kotak = el('div', opsi.map(function (o, i) {
        var c = el('input', null, { type: b.jenis === 'ganda' ? 'checkbox' : 'radio', name: 'soal-' + b.no, value: o[0] });
        c.checked = v.indexOf(o[0]) >= 0;
        c.addEventListener('change', function () { hapus.hidden = false; ubah(b, A.$all('input:checked', kotak).map(function (y) { return y.value; }).sort().join('')); });
        return el('label', [c, el('b', b.jenis === 'bs' ? o[0] : huruf(i)), b.jenis === 'bs' ? el('span', o[1]) : A.html(K.latex(o[1]))]);
      }), { 'class': 'ks-opsi', role: b.jenis === 'ganda' ? 'group' : 'radiogroup', 'aria-label': 'Jawaban soal ' + tampil[b.no] });
      var hapus = A.tombol('Hapus pilihan', function () { A.$all('input', kotak).forEach(function (y) { y.checked = false; }); ubah(b, ''); hapus.hidden = true; }, true, { 'class': 'ks-tautan', hidden: b.jenis === 'ganda' || !v });
      return b.jenis === 'ganda' ? kotak : el('div', [kotak, hapus]);
    }
    urutan.forEach(function (b) { nomor.appendChild(el('a', tampil[b.no], { href: '#s' + b.no })); });
    var bar = el('div', [el('div', [el('a', d.judul, { href: 'ruang.html?k=' + d.kursus + '#tugas' }), el('p', [hitung, status], { 'class': 'ru-ket' })], { 'class': 'ru-judul' }), awas, el('span', null, { 'data-alat': '' }), waktu, A.tombol('Kumpulkan', kumpulkan), el('span', garis, { 'class': 'ru-garis', 'aria-hidden': 'true' })], { 'class': 'ru-bar' });
    var lembar = el('div', urutan.map(function (b) {
      var tanda = el('button', 'Ragu-ragu', { type: 'button', 'class': 'ru-tandai', 'aria-pressed': String(!!titip.tanda[b.no]), onclick: function () { titip.tanda[b.no] = !titip.tanda[b.no]; tanda.setAttribute('aria-pressed', String(titip.tanda[b.no])); ingat(); lukisNomor(); } });
      return el('section', [el('div', [el('h2', tampil[b.no], { 'aria-label': 'Soal ' + tampil[b.no] }), el('span', JENIS[b.jenis] + ', ' + A.angka(b.poin) + ' poin' + (b.salah < 0 ? ', salah ' + A.angka(b.salah) : ''), { 'class': 'muted' }), tanda], { 'class': 'ru-kepala' }), K.isiSoal(b), isian(b)], { id: 's' + b.no });
    }), { 'class': 'ru-lembar' });
    K.judul(d.judul); document.body.classList.add('ru-ujian');
    akar.replaceChildren(bar, el('div', [el('aside', [el('h2', 'Nomor soal'), nomor, el('p', [el('span', [el('i'), 'Terisi']), el('span', [el('i', null, { 'data-kunci-ragu': '' }), 'Ragu-ragu'])], { 'class': 'ru-kunci' })], { 'class': 'ru-sisi' }),
      el('div', [d.petunjuk ? el('div', K.berTautan(d.petunjuk), { 'class': 'ru-petunjuk' }) : '', lembar, el('p', A.tombol('Kumpulkan jawaban', kumpulkan), { 'class': 'ru-akhir' })], { 'class': 'ru-isi' })], { 'class': 'ru-meja' }));
    lukisNomor();
    if (alat) alat.lepas();
    alat = window.PBUjian.gulung({ coretan: false, bar: A.$('[data-alat]', bar), petak: nomor, atas: bar, jam: d.batas ? waktu : null, soal: function () { return Array.prototype.slice.call(lembar.children); }, nomor: function (x) { return tampil[x.id.slice(1)]; } });
    if (J) { J.lepas(); J = null; }
    if (window.PBJaga.aktif(jaga)) J = window.PBJaga.mulai({ aturan: jaga, keluar: info.keluar, kunci: 'kuis:' + no + ':' + (akun ? akun.id : '') + ':' + (d.mulai || ''), nama: akun ? akun.nama : '', area: lembar, tanda: awas, masuk: S.masuk,
      // what was typed last goes first: at the limit the server hands in
      catat: function (apa, l) { return kirim().catch(function () {}).then(function () { return S.catat(apa, l); }); },
      habis: function () { J = null; info.dihentikan = true; selesai(); } });
    status.textContent = 'Jawaban tersimpan otomatis.';
    if (Object.keys(titip.j).length) kirim();
    var habis = false;
    function detak() {
      if (!d.batas) { waktu.textContent = 'Tanpa batas'; waktu.dataset.bebas = ''; return; }
      var s = d.batas - kini();
      waktu.textContent = A.sisa(Math.max(0, s)); waktu.classList.toggle('mepet', s < 300000);
      // the last answers go a moment before the end, the page changes just after it
      if (s < 3000 && !habis) { habis = true; if (Object.keys(titip.j).length) kirim().catch(function () {}); }
      if (s < -1500) { clearInterval(jam); A.bilang('Waktu habis. Jawabanmu sudah terkumpul.'); selesai(); }
    }
    clearInterval(jam); detak(); if (d.batas) jam = setInterval(detak, 1000);
    window.onpagehide = function () { if (d && d.status === 'jalan' && Object.keys(titip.j).length && !jalan) { var p = {}; Object.keys(titip.j).forEach(function (n) { p[n] = { isi: titip.j[n], kanon: d.butir[n - 1].jenis === 'singkat' ? window.KontesLib.kanon(titip.j[n]) : '' }; }); K.rpc('kursus_jawab', { nomor: no, p: p }, { akhir: true }).catch(function () {}); } };
  }

  // ---------------------------------------------------------------- after handing in
  function hasil() {
    var h = d.hasil, ada = d.butir.filter(function (b) { return b.benar === true; }).length;
    akar.replaceChildren(kepala(d.kumpul ? 'Dikumpulkan ' + A.jamPendek(d.kumpul) + ' WIB' : 'Terkumpul otomatis saat waktunya habis'), el('section', [
      info.dihentikan ? el('p', 'Jawabanmu dikumpulkan otomatis karena kamu tercatat keluar terlalu sering. Kalau menurutmu ini keliru, hubungi pengajarmu.', { 'class': 'ka-info' }) : '',
      h ? el('div', [K.sudut(h.nilai, h.maks, 'Nilai ' + h.nilai + ' dari ' + h.maks), el('p', [el('strong', A.angka(h.nilai)), ' dari ' + A.angka(h.maks)], { 'class': 'ks-skor' })]) : '',
      el('div', [el('p', d.status === 'dikoreksi' ? 'Pengajar sedang menilai jawabanmu. Nilainya muncul di sini.' : !h ? 'Jawabanmu sudah masuk. Nilainya belum dibagikan pengajar.' : d.kunci ? ada + ' dari ' + d.butir.length + ' soal benar penuh.' : 'Kunci dan pembahasan terbuka setelah tenggat, ' + A.jamPendek(d.tutup) + ' WIB.'), d.komentar ? el('div', [el('strong', 'Komentar pengajar'), K.paragraf(d.komentar)], { 'class': 'ks-catatan' }) : '', el('p', kembali(), { 'class': 'akun-actions' })])], { 'class': 'ks-kotak ks-hasil-atas' }),
    el('div', d.butir.map(function (b) {
      var dijawab = b.jawab || b.foto.length, tanda = b.nilai == null ? '' : K.pil(A.angka(b.nilai) + ' / ' + A.angka(b.poin), b.nilai >= b.poin ? 'beres' : b.nilai > 0 ? 'tunggu' : dijawab ? 'batal' : '');
      return el('section', [el('div', [el('h2', 'Soal ' + b.no), dijawab ? '' : el('span', 'Tidak dijawab', { 'class': 'muted' }), tanda], { 'class': 'ks-soal-atas' }), K.isiSoal(b), K.jawaban(b, d.kunci),
        b.catatan ? el('div', [el('strong', 'Catatan pengajar'), K.paragraf(b.catatan)], { 'class': 'ks-catatan' }) : '', b.bahas ? el('details', [el('summary', 'Pembahasan'), A.html(K.latex(b.bahas))]) : '',
        d.kunci && b.bank ? el('p', el('a', 'Buka soal ini di bank soal', { href: K.ROOT + 'bank/' + b.bank + '/index.html' })) : ''], { 'class': 'ks-kotak' });
    })));
  }

  function muat() {
    return Promise.all([K.rpc('kursus_tugas_buka', { nomor: no }), S.info().catch(function (e) { if (e.net) throw e; return {}; })]).then(function (r) {
      var x = r[0]; info = r[1]; jaga = info.jaga || {};
      if (alat) { alat.lepas(); alat = null; } window.onpagehide = null; document.body.classList.remove('ru-ujian');
      d = x; selisih = d.sekarang - Date.now();
      if (d.status === 'jalan') { try { titip = JSON.parse(localStorage.getItem(SIMPAN)) || titip; } catch (e) {} kerja(); }
      else if (d.butir) hasil(); else sampul();
    });
  }
  function awal() { muat().catch(K.galatHalaman(akar, awal)); }
  awal();
})();

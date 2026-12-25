// kursus/tugas.html?t=<quiz>: a pupil works on a quiz and later reads the result. Answers go to the
// server a moment after typing; what has not arrived yet is kept in this browser and sent again.
// The deadline is the server's: its clock is compared once with the clock of this device.
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kerja]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, no = Number(K.param('t')), d = null, alat = null, selisih = 0, SIMPAN = 'pb.kerja.' + no, titip = { j: {}, tanda: {} }, jam = 0, kirimJam = 0, jalan = null;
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
      lewat ? el('p', 'Tenggatnya sudah lewat. Hubungi pengajarmu kalau ada kendala.', { 'class': 'ka-info' }) : d.menit && !nanti ? el('p', ['Waktu tetap berjalan walaupun halaman ini ditutup. Belum terbiasa dengan batas waktu? ', el('a', 'Coba simulasi dulu', { href: K.ROOT + 'simulasi/index.html' }), '.'], { 'class': 'ka-info' }) : '',
      el('p', [lewat || nanti ? '' : tombol, kembali()], { 'class': 'akun-actions' })], { 'class': 'ks-kotak' }));
    if (nanti && d.buka - kini() < 86400000) setTimeout(muat, Math.max(1000, d.buka - kini() + 500));
  }

  // ---------------------------------------------------------------- while working
  function kerja() {
    var status = el('span', '', { role: 'status', 'class': 'muted' }), waktu = el('strong', '', { 'class': 'kt-jam' }), nomor = el('nav', null, { 'class': 'ks-nomor', 'aria-label': 'Nomor soal' }), jawab = {};
    d.butir.forEach(function (b) { jawab[b.no] = titip.j[b.no] != null ? titip.j[b.no] : b.jawab; });
    function terisi(b) { return !!(jawab[b.no] || b.foto.length); }
    function lukisNomor() {
      A.$all('a', nomor).forEach(function (a, i) { var b = d.butir[i], on = terisi(b), t = titip.tanda[b.no]; a.dataset.isi = on ? '1' : ''; a.dataset.tanda = t ? '1' : ''; a.setAttribute('aria-label', 'Soal ' + b.no + (on ? ', terisi' : ', kosong') + (t ? ', ditandai' : '')); });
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
        status.textContent = 'Belum tersimpan, dicoba lagi. ' + A.pesan(e);
        if (kumpul) throw e;
        kirimJam = setTimeout(kirim, 6000);
      });
      return jalan;
    }
    function selesai() { clearInterval(jam); clearTimeout(kirimJam); titip = { j: {}, tanda: {} }; try { localStorage.removeItem(SIMPAN); } catch (e) {} return muat(); }
    function kumpulkan() {
      var kosong = d.butir.filter(function (b) { return !terisi(b); }), tanda = d.butir.filter(function (b) { return titip.tanda[b.no]; });
      function sebut(L) { return L.map(function (b) { return b.no; }).join(', '); }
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
      var opsi = b.jenis === 'bs' ? [['B', 'Benar'], ['S', 'Salah']] : b.opsi.map(function (o, i) { return [huruf(i), o]; }), kotak = el('div', opsi.map(function (o) {
        var c = el('input', null, { type: b.jenis === 'ganda' ? 'checkbox' : 'radio', name: 'soal-' + b.no, value: o[0] });
        c.checked = v.indexOf(o[0]) >= 0;
        c.addEventListener('change', function () { ubah(b, A.$all('input:checked', kotak).map(function (y) { return y.value; }).join('')); });
        return el('label', [c, b.jenis === 'bs' ? '' : el('b', o[0]), b.jenis === 'bs' ? el('span', o[1]) : A.html(K.latex(o[1]))]);
      }), { 'class': 'ks-opsi', role: b.jenis === 'ganda' ? 'group' : 'radiogroup', 'aria-label': 'Jawaban soal ' + b.no });
      return b.jenis === 'ganda' ? kotak : el('div', [kotak, A.tombol('Kosongkan', function () { A.$all('input', kotak).forEach(function (y) { y.checked = false; }); ubah(b, ''); }, true, { 'class': 'ks-tautan' })]);
    }
    d.butir.forEach(function (b) { nomor.appendChild(el('a', b.no, { href: '#s' + b.no })); });
    akar.replaceChildren(kepala(), el('div', [el('div', [waktu, status, el('div', null, { 'class': 'ks-kerja-alat' }), A.tombol('Kumpulkan', kumpulkan)], { 'class': 'ks-kerja-atas' }), nomor], { 'class': 'ks-kerja-bar' }), d.petunjuk ? K.berTautan(d.petunjuk) : '',
      el('div', d.butir.map(function (b) {
        var tanda = A.tombol(titip.tanda[b.no] ? 'Ditandai' : 'Tandai', function () { titip.tanda[b.no] = !titip.tanda[b.no]; tanda.textContent = titip.tanda[b.no] ? 'Ditandai' : 'Tandai'; tanda.setAttribute('aria-pressed', String(!!titip.tanda[b.no])); ingat(); lukisNomor(); }, true, { 'aria-pressed': String(!!titip.tanda[b.no]) });
        return el('section', [el('div', [el('h2', 'Soal ' + b.no), el('span', A.angka(b.poin) + ' poin' + (b.salah < 0 ? ', salah ' + A.angka(b.salah) : '') + ', ' + JENIS[b.jenis], { 'class': 'muted' }), tanda], { 'class': 'ks-soal-atas' }), K.isiSoal(b), isian(b)], { 'class': 'ks-kotak', id: 's' + b.no });
      })), el('p', [A.tombol('Kumpulkan', kumpulkan), kembali()], { 'class': 'akun-actions' }));
    lukisNomor();
    if (alat) alat.lepas();
    alat = window.PBUjian.gulung({ coretan: false, bar: A.$('.ks-kerja-alat', akar), jam: d.batas ? waktu : null, soal: function () { return A.$all('section.ks-kotak', akar); }, nomor: function (x) { return x.id.slice(1); } });
    status.textContent = 'Jawaban tersimpan otomatis.';
    if (Object.keys(titip.j).length) kirim();
    var habis = false;
    function detak() {
      if (!d.batas) { waktu.textContent = 'Tanpa batas waktu'; return; }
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
    window.onpagehide = null; if (alat) { alat.lepas(); alat = null; }
    akar.replaceChildren(kepala(d.kumpul ? 'Dikumpulkan ' + A.jamPendek(d.kumpul) + ' WIB' : 'Terkumpul otomatis saat waktunya habis'), el('section', [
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
    return K.rpc('kursus_tugas_buka', { nomor: no }).then(function (x) {
      d = x; selisih = d.sekarang - Date.now();
      if (d.status === 'jalan') { try { titip = JSON.parse(localStorage.getItem(SIMPAN)) || titip; } catch (e) {} kerja(); }
      else if (d.butir) hasil(); else sampul();
    });
  }
  function awal() { muat().catch(K.galatHalaman(akar, awal)); }
  awal();
})();

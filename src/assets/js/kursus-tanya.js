// The tab "Tanya jawab" of a class: pupils ask, the tutor and classmates answer. Formulas between
// dollar signs, one photo per message. Classmates see short names; the server decides what is private.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el;
  function isi(x) {
    return [x.isi ? A.html(K.latex(x.isi)) : '', x.berkas ? el('div', K.foto(x.berkas, 'Foto'), { 'class': 'ks-foto-baris' }) : ''];
  }
  function pilihFoto() { return A.isian('Foto', { type: 'file', accept: 'image/*' }, 'Boleh kosong. Satu foto per pesan.'); }
  function denganFoto(p, f) { return f.masukan.files[0] ? K.kecilkan(f.masukan.files[0]).then(function (t) { p.foto = t; return p; }) : Promise.resolve(p); }

  (window.KursusTab = window.KursusTab || {}).tanya = function (c) {
    var akar = el('div'), L = null, terbuka = {}, pilih = 'semua', guru = c.d.peran !== 'murid', tuju = /^#tanya-(\d+)$/.exec(location.hash);
    if (tuju) terbuka[tuju[1]] = true;
    function belum(q) { return !q.beres && !q.balas.some(function (b) { return b.guru; }); }
    function ambil(kabar) { return K.rpc('kursus_tanya', { kode: c.kode }).then(function (x) { L = x; lukis(); if (kabar) A.bilang(kabar, 'ok'); }); }
    function lakukan(n, x, kabar) { return function (ev) { var b = ev.currentTarget; b.disabled = true; K.rpc(n, x).then(function () { return ambil(kabar); }).catch(function (e) { b.disabled = false; A.gagal(e); }); }; }
    function baru() {
      var judul = A.isian('Pertanyaan', { maxlength: 160, required: true, placeholder: 'Kenapa n harus ganjil di contoh 3?' }), ket = A.isian('Penjelasan', { rows: 5, maxlength: 4000 }, 'Ceritakan yang sudah kamu coba. Tulis rumus di antara tanda dolar, misalnya $x^2+1$.'), f = pilihFoto(), pribadi = K.centang('Hanya untuk pengajar', false);
      A.dialog(guru ? 'Mulai diskusi' : 'Tanya di kelas ini', [judul, ket, f, guru ? '' : pribadi], 'Kirim', function () {
        return denganFoto({ judul: judul.masukan.value, isi: ket.masukan.value, pribadi: pribadi.masukan.checked }, f).then(function (p) { return K.rpc('kursus_tanya_buat', { kode: c.kode, p: p }); }).then(function (n) { terbuka[n] = true; });
      }).then(function (ya) { if (ya) ambil('Pertanyaan terkirim.').catch(A.gagal); });
    }
    function hapus(q, b) {
      A.dialog(b ? 'Hapus jawaban ini?' : 'Hapus pertanyaan ini?', el('p', b ? 'Jawabannya hilang untuk semua orang di kelas.' : 'Pertanyaan dan semua jawabannya hilang.'), 'Hapus', function () { return K.rpc('kursus_tanya_atur', { nomor: q.no, p: b ? { hapus: true, balas: b.no } : { hapus: true } }); }, true).then(function (ya) { if (ya) ambil('Dihapus.').catch(A.gagal); });
    }
    function satu(q) {
      var tulis = A.isian('Jawabanmu', { rows: 3, maxlength: 4000 }), f = pilihFoto();
      var kirim = A.tombol('Kirim jawaban', function () {
        if (!tulis.masukan.value.trim() && !f.masukan.files[0]) return A.bilang('Tulis dulu jawabannya.', 'no');
        kirim.disabled = true;
        denganFoto({ isi: tulis.masukan.value }, f).then(function (p) { return K.rpc('kursus_tanya_jawab', { nomor: q.no, p: p }); }).then(function () { terbuka[q.no] = true; return ambil('Jawaban terkirim.'); }).catch(function (e) { kirim.disabled = false; A.gagal(e); });
      });
      var x = el('details', [el('summary', [el('span', [el('strong', q.judul), q.nama + ', ' + A.lalu(Date.now() - q.waktu)]), el('span', [q.pribadi ? K.pil('Hanya pengajar') : '', q.beres ? K.pil('Selesai', 'beres') : belum(q) ? K.pil('Menunggu pengajar', 'tunggu') : K.pil(q.balas.length + ' jawaban')], { 'class': 'ks-pil-baris' })]),
        el('div', isi(q).concat(q.balas.length ? el('ul', q.balas.map(function (b) {
          return el('li', [el('p', [el('strong', b.nama), b.guru ? ' (pengajar)' : '', ', ' + A.lalu(Date.now() - b.waktu) + ' ', b.milik || c.atur ? A.tombol('Hapus', function () { hapus(q, b); }, true, { 'class': 'ks-tautan' }) : ''], { 'class': 'rk-siapa' })].concat(isi(b)), { 'data-guru': b.guru ? '1' : null });
        }), { 'class': 'rk-balas' }) : '', el('div', [tulis, f, el('p', [kirim, q.milik || c.atur ? A.tombol(q.beres ? 'Buka lagi' : 'Sudah terjawab', lakukan('kursus_tanya_atur', { nomor: q.no, p: { beres: !q.beres } }, q.beres ? 'Pertanyaan dibuka lagi.' : 'Pertanyaan ditandai selesai.'), true) : '', q.milik || c.atur ? A.tombol('Hapus', function () { hapus(q); }, true) : ''], { 'class': 'akun-actions' })], { 'class': 'rk-tulis' })))], { id: 'tanya-' + q.no });
      x.open = !!terbuka[q.no];
      x.addEventListener('toggle', function () { terbuka[q.no] = x.open; });
      return x;
    }
    function lukis() {
      var n = L.filter(belum).length, tampil = L.filter(function (q) { return pilih === 'semua' || (pilih === 'belum' ? belum(q) : q.milik); });
      akar.replaceChildren(el('p', A.tombol(guru ? 'Mulai diskusi' : 'Tanya di kelas ini', baru), { 'class': 'akun-actions ks-atas' }));
      if (!L.length) return akar.appendChild(K.kosong('Belum ada pertanyaan', guru ? 'Pertanyaan murid muncul di sini, dan kamu mendapat kabar setiap kali ada yang baru.' : 'Bingung di satu langkah? Tulis di sini. Pengajar mendapat kabar, dan teman sekelas bisa ikut menjawab.'));
      akar.appendChild(K.saring([['semua', 'Semua'], ['belum', 'Menunggu pengajar (' + n + ')']].concat(guru ? [] : [['milik', 'Pertanyaanku']]), pilih, function (v) { pilih = v; lukis(); }, 'Tampilkan'));
      akar.appendChild(tampil.length ? el('div', tampil.map(satu), { 'class': 'rk-tanya' }) : el('p', 'Tidak ada pertanyaan di sini.', { 'class': 'ka-info' }));
      if (tuju) { var x = document.getElementById('tanya-' + tuju[1]); tuju = null; if (x) x.scrollIntoView(); }
    }
    return ['tanya', 'Tanya jawab', '', function () {
      if (L) lukis(); else { akar.replaceChildren(el('p', 'Memuat…', { 'class': 'ka-muat', role: 'status' })); ambil().catch(function (e) { akar.replaceChildren(K.kosong('Tanya jawab belum bisa dibuka', A.pesan(e))); }); }
      return akar;
    }];
  };
})();

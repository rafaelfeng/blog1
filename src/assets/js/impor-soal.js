// The window "Impor dari TeX", shared by the contest form (kelola-kontes.js) and the quiz form
// (kursus-susun.js). A .tex file is read by impor-tex.js; every problem is shown as participants
// will see it, with its pictures drawn (gambar-tex.js), and can be left out or corrected first.
//
//   ImporSoal.buka({ jenis: [[value, name]], tebak: fn(problem) -> value, ruang: places left })
//     -> Promise of [{ jenis, isi, opsi, jawaban, bahas }], or null when the window is closed
//   ImporSoal.denganOpsi(problem)   the text with the options behind it as \choices
(function () {
  'use strict';
  var A = window.KontesAlat, G = window.PBGambar;
  if (!A || !G || !window.ImporTex) return;
  var el = A.el;
  G.penulis = true;
  function aman(src) { try { return G.render(src); } catch (e) { return '<p class="kt-galat">' + window.OSNTex.escapeHtml(e.message) + '</p>'; } }
  function denganOpsi(s) { return s.opsi.length ? s.isi + '\n\n\\choices' + s.opsi.map(function (o) { return '{' + o + '}'; }).join('') : s.isi; }
  // "1-10, 12" -> { 1: true, ... }
  function nomor(t, n) {
    var x = {};
    String(t).split(/[,;\s]+/).forEach(function (b) { var m = /^(\d+)(?:-(\d+))?$/.exec(b.replace(/[–—]/g, '-')); if (m) for (var i = Number(m[1]); i <= Math.min(n, Number(m[2] || m[1])); i++) x[i] = true; });
    return x;
  }

  function buka(o) {
    var soal = [], kartu = [], jam = 0, awas = null;
    var berkas = el('input', null, { type: 'file', accept: '.tex,.ltx,.txt,.asy,.md,text/plain,text/x-tex,application/x-tex' }), pilihBerkas = el('label', [el('span', 'Pilih berkas .tex'), berkas], { 'class': 'btn btn-ghost is-berkas' });
    var teks = A.isian('Atau tempel kode LaTeX', { rows: 6, spellcheck: 'false' });
    var catatan = el('ul', null, { 'class': 'is-catatan', role: 'status' }), daftar = el('ol', null, { 'class': 'is-daftar' });
    var rentang = A.isian('Nomor yang dimasukkan', { type: 'text', autocomplete: 'off', placeholder: '1-25, 30' }), hitung = el('p', '', { 'class': 'is-hitung', role: 'status' }), pilih = el('div', [rentang, hitung], { 'class': 'is-pilih', hidden: true });

    function segarHitung() {
      var p = soal.filter(function (s) { return s.pakai; }), tanpa = p.filter(function (s) { return s.jenis !== 'uraian' && !s.jawaban.trim(); }).length;
      hitung.textContent = p.length + ' dari ' + soal.length + ' soal dipilih.' + (tanpa ? ' ' + tanpa + ' belum punya kunci. Kuncinya bisa diisi di sini atau nanti.' : '') + (p.length > o.ruang ? ' Paling banyak ' + o.ruang + ' soal bisa ditambahkan.' : '');
      hitung.classList.toggle('no', p.length > o.ruang);
    }
    function satu(s) {
      var cek = el('input', null, { type: 'checkbox', 'aria-label': 'Masukkan soal ' + s.no }), jenis = el('select', o.jenis.map(function (j) { return el('option', j[1], { value: j[0] }); }), { 'aria-label': 'Jenis soal ' + s.no });
      var kunci = el('input', null, { type: 'text', maxlength: 200, autocomplete: 'off', placeholder: 'Kunci', 'aria-label': 'Kunci soal ' + s.no }), isi = el('div', null, { 'class': 'is-isi' });
      function tata() { cek.checked = s.pakai; x.classList.toggle('lewat', !s.pakai); kunci.hidden = s.jenis === 'uraian'; }
      jenis.value = s.jenis; kunci.value = s.jawaban;
      cek.addEventListener('change', function () { s.pakai = cek.checked; tata(); segarHitung(); });
      jenis.addEventListener('change', function () { s.jenis = jenis.value; tata(); segarHitung(); });
      kunci.addEventListener('input', function () { s.jawaban = kunci.value; segarHitung(); });
      var x = el('li', [el('div', [el('label', [cek, el('strong', 'Soal ' + s.no)]), jenis, kunci], { 'class': 'is-atas' }), isi]);
      x.tata = tata;
      // drawn when it comes into view: a problem book can hold hundreds
      // \includegraphics{a.png}: the file is chosen in the preview (gambar-tex.js)
      isi.addEventListener('gambar-foto', function (ev) {
        function g(t) { return G.ganti(t, ev.detail.nama, ev.detail.k); }
        s.isi = g(s.isi); s.bahas = g(s.bahas); s.opsi = s.opsi.map(g); isi.replaceChildren(); lukisIsi();
      });
      x.lukis = lukisIsi;
      function lukisIsi() {
        x.lukis = null;
        isi.appendChild(A.html(aman(denganOpsi(s))));
        if (s.bahas) isi.appendChild(el('details', [el('summary', 'Pembahasan')], { ontoggle: function () { if (this.childNodes.length === 1) this.appendChild(A.html(aman(s.bahas))); } }));
      };
      tata();
      return x;
    }
    function baca() {
      var t = teks.masukan.value, r;
      try { r = t.trim() ? window.ImporTex.baca(t) : { soal: [], catatan: [] }; } catch (e) { r = { soal: [], catatan: ['Berkas ini tidak bisa dibaca: ' + e.message] }; }
      soal = r.soal.map(function (s) { var x = { no: s.no, isi: s.isi, opsi: s.opsi, jawaban: s.jawaban || '', bahas: s.bahas || '', pakai: r.soal.length <= o.ruang }; x.jenis = o.tebak(x); return x; });
      if (t.trim() && !soal.length && !r.catatan.length) r.catatan.push('Tidak ada soal yang ditemukan. Yang terbaca: \\begin{problem}, \\item dalam enumerate, \\question, atau judul seperti "Soal 1".');
      if (soal.length > o.ruang) r.catatan.push('Ada ' + soal.length + ' soal. Tulis nomor yang ingin dimasukkan, paling banyak ' + o.ruang + '.');
      catatan.replaceChildren.apply(catatan, r.catatan.map(function (c) { return el('li', c); }));
      if (awas) awas.disconnect();
      awas = new IntersectionObserver(function (L) { L.forEach(function (e) { if (e.isIntersecting && e.target.lukis) { awas.unobserve(e.target); e.target.lukis(); } }); }, { rootMargin: '300px' });
      kartu = soal.map(satu); daftar.replaceChildren.apply(daftar, kartu); kartu.forEach(function (k) { awas.observe(k); });
      pilih.hidden = !soal.length; rentang.masukan.value = soal.length && soal.length <= o.ruang ? '1-' + soal.length : ''; segarHitung();
    }
    berkas.addEventListener('change', function () {
      var f = berkas.files[0]; if (!f) return;
      if (f.size > 4e6) { catatan.replaceChildren(el('li', 'Berkasnya terlalu besar. Paling besar 4 MB.')); return; }
      f.arrayBuffer().then(function (b) {
        var t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('windows-1252').decode(b); }
        teks.masukan.value = t; pilihBerkas.firstChild.textContent = f.name; baca();
      });
      berkas.value = '';
    });
    teks.masukan.addEventListener('input', function () { clearTimeout(jam); jam = setTimeout(baca, 500); });
    rentang.masukan.addEventListener('input', function () { var x = nomor(rentang.masukan.value, soal.length); soal.forEach(function (s, i) { s.pakai = !!x[i + 1]; kartu[i].tata(); }); segarHitung(); });

    var hasil = null, janji = A.dialog('Impor dari TeX', [el('p', 'Soal, pilihan, kunci, dan pembahasan dibaca dari kodenya. Gambar TikZ dan Asymptote digambar otomatis.', { 'class': 'muted' }), pilihBerkas, teks, catatan, pilih, daftar], 'Masukkan soal', function () {
      clearTimeout(jam);
      var p = soal.filter(function (s) { return s.pakai; });
      if (!p.length) throw { teks: soal.length ? 'Pilih paling sedikit satu soal.' : 'Pilih berkas atau tempel kodenya dulu.' };
      if (p.length > o.ruang) throw { teks: 'Paling banyak ' + o.ruang + ' soal bisa ditambahkan.' };
      hasil = p;
    });
    pilihBerkas.closest('dialog').classList.add('is-dialog');
    return janji.then(function () { if (awas) awas.disconnect(); return hasil; });
  }
  window.ImporSoal = { buka: buka, denganOpsi: denganOpsi };
})();

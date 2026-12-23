// kelola-kontes.html: make a contest, mark the essays, announce the results. Managers only; every
// call goes to a function in supabase/skema.sql that checks it. Problems are typed in LaTeX and
// rendered here (tex.js), so nothing about a contest passes through the public repository.
(function () {
  'use strict';
  var S = window.PBServer, Lib = window.KontesLib, akar = document.querySelector('[data-kk]');
  if (!akar || !S) return;
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) {
      var v = sifat[k];
      if (/^on/.test(k)) x.addEventListener(k.slice(2), v); else if (v === true) x.setAttribute(k, ''); else if (v !== false && v != null) x.setAttribute(k, v);
    });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '' && c !== false) x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  function tombol(t, f, ghost) { return el('button', t, { type: 'button', 'class': 'btn' + (ghost ? ' btn-ghost' : ''), onclick: f }); }
  function yakin(t, f) {
    var b = tombol(t, function () {
      if (b.dataset.yakin) { b.disabled = true; f().catch(gagal).then(function () { b.disabled = false; delete b.dataset.yakin; b.textContent = t; }); return; }
      b.dataset.yakin = 1; b.textContent = 'Yakin? ' + t;
      setTimeout(function () { if (!b.disabled) { delete b.dataset.yakin; b.textContent = t; } }, 5000);
    }, true);
    return b;
  }
  var PESAN = {
    net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', habis: 'Sesimu berakhir. Masuk lagi di tab lain, lalu coba lagi di sini.', masuk: 'Sesimu berakhir. Masuk lagi di tab lain, lalu coba lagi di sini.',
    'bukan pengelola': 'Akun ini bukan pengelola situs.', 'sudah ada peserta': 'Sudah ada peserta yang mulai. Teks soal, kunci, dan waktu masih bisa diperbaiki, tetapi soal tidak bisa ditambah, dihapus, atau ditarik.',
    'soal belum lengkap': 'Masih ada soal tanpa isi atau tanpa jawaban.', 'nama kontes': 'Isi nama kontes.', nilai: 'Nilai di luar batas soal ini.', belum: 'Tunggu sampai hasil diumumkan.', PGRST202: 'Basis data situs belum diperbarui. Jalankan lagi supabase/skema.sql di Supabase.',
  };
  var kabar = $('[data-kabar]');
  function bilang(t, jenis) { kabar.className = 'login-msg' + (jenis ? ' ' + jenis : ''); kabar.textContent = t; }
  function gagal(e) { bilang(PESAN[e.kode] || (/kontes_kelola|schema cache/.test(e.message) ? PESAN.PGRST202 : 'Belum berhasil (' + (e.kode || e.message) + ').'), 'no'); }
  function ganti(isi) { akar.replaceChildren.apply(akar, isi); window.scrollTo(0, 0); }

  // ---------------------------------------------------------------- LaTeX
  var tikzPre = '';
  if (window.PBTikz) window.PBTikz.preamble().then(function (t) { tikzPre = t; }, function () {});
  function render(src) {
    if (!String(src || '').trim()) return '';
    return OSNTex.renderBlocks(OSNTex.stripComments(src), {
      warn: function () {},
      tikz: function (kode) { return window.PBTikz && window.PBTikz.supported(kode) ? '<div class="tikz-browser">' + window.PBTikz.tag(kode, tikzPre) + '</div>' : '<p>[gambar ini tidak didukung]</p>'; },
      image: function (f) { return '<p>[gambar ' + OSNTex.escapeHtml(f) + ' tidak didukung, pakai TikZ]</p>'; },
      ref: function (k) { return OSNTex.escapeHtml(k); },
    });
  }
  function renderAman(src) { try { return render(src); } catch (e) { return '<p class="kt-galat">' + OSNTex.escapeHtml(e.message) + '</p>'; } }
  function jawabanHtml(j) { return j ? render(/\$/.test(j) || /^[A-Ea-e]$/.test(j) ? j : '$' + j + '$') : ''; }
  function gambarTikz(x) { if (window.PBTikz && $('script[type="text/tikz"]', x)) window.PBTikz.load().catch(function () {}); }

  // Several problems at once: \begin{problem}...\end{problem}, or the \item of a list. An answer is
  // read from \kunci{..} or a line "Jawaban: ..", a solution from \sol{..} or "Pembahasan: ..".
  function pecah(t) {
    var bagian = [], m, re = /\\begin\{problem\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{problem\}([\s\S]*?)(?=\\begin\{problem\}|$)/g;
    while ((m = re.exec(t))) bagian.push(m[1] + '\n' + m[2]);
    if (!bagian.length) {
      var dalam = 0, kini = null, luar = /^\s*\\begin\{(enumerate|itemize)\}/.test(t) ? 1 : 0;
      t.split(/(\\begin\{(?:enumerate|itemize)\}(?:\[[^\]]*\])?|\\end\{(?:enumerate|itemize)\}|\\item\b(?:\[[^\]]*\])*)/).forEach(function (x) {
        if (/^\\begin/.test(x)) { dalam++; if (dalam > luar && kini !== null) kini += x; return; }
        if (/^\\end/.test(x)) { if (dalam > luar && kini !== null) kini += x; dalam--; return; }
        if (/^\\item/.test(x) && dalam === luar) { if (kini !== null) bagian.push(kini); kini = ''; return; }
        if (kini !== null) kini += x;
      });
      if (kini !== null) bagian.push(kini);
    }
    function perintah(s, nama) {
      var i = s.indexOf('\\' + nama + '{');
      if (i < 0) return null;
      var d = 0;
      for (var j = i + nama.length + 1; j < s.length; j++) {
        if (s[j] === '\\') { j++; continue; }
        if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return { isi: s.slice(i + nama.length + 2, j), sisa: s.slice(0, i) + s.slice(j + 1) };
      }
      return null;
    }
    return bagian.map(function (s) {
      var q = { isi: '', jawaban: '', bahas: '' }, p;
      if ((p = perintah(s, 'petunjuk'))) s = p.sisa;
      if ((p = perintah(s, 'sol'))) { q.bahas = p.isi.trim(); s = p.sisa; }
      if ((p = perintah(s, 'kunci'))) { q.jawaban = p.isi.trim(); s = p.sisa; }
      var b = /^\s*(?:Pembahasan|Solusi)\s*:\s*([\s\S]*)$/im.exec(s);
      if (b) { q.bahas = b[1].trim(); s = s.slice(0, b.index); }
      var j = /^\s*(?:Jawaban|Kunci)\s*:\s*(.+)$/im.exec(s);
      if (j) { q.jawaban = j[1].trim(); s = s.slice(0, j.index) + s.slice(j.index + j[0].length); }
      q.jawaban = q.jawaban.replace(/^\$([^$]*)\$\.?$/, '$1');
      q.isi = s.trim();
      return q;
    }).filter(function (q) { return q.isi; });
  }

  // ---------------------------------------------------------------- list
  function statusTeks(k) {
    var kini = Date.now();
    if (!k.terbit) return 'Draf';
    var s = Lib.status(k, kini);
    if (s !== 'selesai') return s === 'nanti' ? 'Akan datang' : 'Berlangsung';
    return k.rilis ? (kini >= k.hasil ? 'Hasil sudah keluar' : 'Menunggu waktu hasil') : 'Hasil belum diumumkan';
  }
  function daftar() {
    bilang('Memuat…');
    return S.rpc('kelola_kontes').then(function (d) {
      if (d.length && d[0].asal === undefined) throw { kode: 'PGRST202' };
      bilang('');
      var foto = d.reduce(function (n, k) { return n + k.foto; }, 0);
      ganti([
        el('p', [tombol('Buat kontes', function () { formulir(null); })], { 'class': 'akun-actions' }),
        d.length ? el('ul', d.map(function (k) {
          var alamat = k.asal === 'kelola' ? 'kontes/ikut/index.html?k=' + k.slug : 'kontes/' + k.slug + '/index.html';
          return el('li', [
            el('p', [el('span', statusTeks(k), { 'class': 'kt-status', 'data-status': k.terbit ? Lib.status(k, Date.now()) : '' }), el('span', k.peserta + ' peserta', { 'class': 'mono-dim' })], { 'class': 'kt-card-top' }),
            el('h2', k.nama),
            el('p', [Lib.jumlahSoal(k), Lib.waktu(k.mulai) + ' sampai ' + Lib.waktu(k.selesai), 'Hasil: ' + Lib.waktu(k.hasil)].map(function (t) { return el('span', t); }), { 'class': 'kk-ket' }),
            k.asal === 'kelola' ? '' : el('p', 'Kontes ini berasal dari berkas content/kontes di GitHub, jadi soalnya diubah di sana.', { 'class': 'mono-dim' }),
            el('div', [
              k.asal === 'kelola' && tombol('Ubah', function () { S.rpc('kelola_kontes_isi', { slug: k.slug }).then(formulir).catch(gagal); }),
              k.uraian > 0 && k.peserta > 0 && tombol('Nilai uraian' + (k.belum ? ' (' + k.belum + ' belum)' : ''), function () { menilai(k.slug); }, !k.belum),
              k.uraian > 0 && k.terbit && Date.now() >= k.selesai && (k.rilis ? tombol('Tahan hasil', function () { umumkan(k, false); }, true)
                : (k.belum ? yakin('Umumkan hasil (' + k.belum + ' belum dinilai)', function () { return umumkan(k, true); }) : tombol('Umumkan hasil', function () { umumkan(k, true); }, k.peserta === 0))),
              k.peserta > 0 && tombol('Unduh nilai (CSV)', function () { unduh(k).catch(gagal); }, true),
              el('a', 'Lihat halaman', { href: alamat, target: '_blank', 'class': 'btn btn-ghost' }),
              k.asal === 'kelola' && !k.peserta && yakin('Hapus', function () { return S.rpc('kelola_kontes_hapus', { slug: k.slug }).then(daftar); }),
              k.foto > 0 && k.rilis && Date.now() >= k.hasil && yakin('Hapus foto (' + mb(k.foto) + ')', function () { return S.rpc('kelola_foto_hapus', { slug: k.slug }).then(daftar); }),
            ], { 'class': 'akun-actions' }),
          ]);
        }), { 'class': 'kk-daftar' }) : el('p', 'Belum ada kontes.', { 'class': 'muted' }),
        foto ? el('p', 'Foto jawaban memakai ' + mb(foto) + ' dari 350 MB. Hapus foto kontes lama jika hampir penuh; nilainya tetap tersimpan.', { 'class': 'muted' }) : '',
      ].filter(Boolean));
    });
  }
  function mb(n) { return (n / 1048576).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' MB'; }
  function umumkan(k, ya) {
    return S.rpc('kelola_kontes_umumkan', { slug: k.slug, ya: ya }).then(daftar).then(function () {
      bilang(!ya ? 'Hasil ' + k.nama + ' ditahan.' : Date.now() >= k.hasil ? 'Hasil ' + k.nama + ' sudah bisa dilihat peserta.' : 'Hasil ' + k.nama + ' akan keluar ' + Lib.waktu(k.hasil) + '.', 'ok');
    }).catch(gagal);
  }
  // spreadsheet programs run a cell that starts with = + - @, so such text gets an apostrophe
  function csv(baris) { return '\ufeff' + baris.map(function (b) { return b.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@\t]/.test(c) && isNaN(Number(c))) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'); }
  function unduh(k) {
    return S.rpc('kelola_kontes', { slug: k.slug }).then(function (p) {
      var no = p.length ? Object.keys(p[0].uraian).sort(function (a, b) { return a - b; }) : [];
      var jam = function (t) { return t ? new Date(t).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : ''; };
      var isi = csv([['Nama', 'Sekolah', 'Provinsi', 'Email', 'WhatsApp', 'Mulai', 'Kumpul', 'Bagian A'].concat(no.map(function (n) { return 'Soal ' + n; }), ['Nilai', 'Benar', 'Salah', 'Kosong'])].concat(p.map(function (r) {
        return [r.nama, r.sekolah, r.provinsi, r.email, r.wa, jam(r.mulai), jam(r.kumpul), r.isian].concat(no.map(function (n) { return r.uraian[n]; }), [r.nilai, r.benar, r.salah, r.kosong]);
      })));
      var a = el('a', null, { href: URL.createObjectURL(new Blob([isi], { type: 'text/csv' })), download: k.slug + '.csv' });
      a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    });
  }

  // ---------------------------------------------------------------- form
  // times are typed and shown in WIB, whatever the zone of this device
  function keWib(ms) { return new Date(ms + 7 * 3600000).toISOString().slice(0, 16); }
  function dariWib(t) { return t ? Date.parse(t.slice(0, 16) + ':00+07:00') : NaN; }
  function hariJam(hari, jam) { return keWib(Date.now() + hari * 86400000).slice(0, 11) + jam; }
  function kosong(n) { return Array.apply(null, Array(n)).map(function () { return { isi: '', jawaban: '', bahas: '' }; }); }
  var kotor = false;
  window.addEventListener('beforeunload', function (ev) { if (kotor) ev.preventDefault(); });

  function formulir(ada) {
    bilang('');
    kotor = false;
    var terkunci = !!ada && ada.peserta > 0, slug = ada ? ada.slug : null, terbit = !!ada && ada.terbit;
    var d = ada ? ada.naskah : {
      nama: '', deskripsi: '', mulai: hariJam(7, '09:00'), selesai: hariJam(7, '21:00'), hasil: hariJam(14, '19:00'), durasi: 120, unggah: 10,
      medali: { emas: '', perak: '', perunggu: '' }, aturan: '', isian: { benar: 1, salah: 0, kosong: 0 }, maks: 7, a: kosong(10), b: kosong(3),
    };
    function ubah() { kotor = true; hitung(); }
    function masukan(label, obj, kunci, sifat, ket) {
      var x = el(sifat && sifat.rows ? 'textarea' : 'input', null, Object.assign({ oninput: function () { obj[kunci] = x.type === 'number' ? (x.value === '' ? '' : Number(x.value)) : x.value; ubah(); } }, sifat));
      x.value = obj[kunci] == null ? '' : obj[kunci];
      return el('label', [el('span', label), x, ket ? el('small', ket) : ''], { 'class': 'kk-isian' });
    }
    var maksimum = el('strong');
    function hitung() { maksimum.textContent = (d.a.length * (d.isian.benar || 0) + d.b.length * (d.maks || 0)).toLocaleString('id-ID'); }

    function bagian(huruf, judul, daftarSoal, atur, ket) {
      var ol = el('ol', null, { 'class': 'kk-soal' });
      function gambar() {
        var awal = huruf === 'B' ? d.a.length : 0;
        ol.replaceChildren.apply(ol, daftarSoal.map(function (q, i) {
          var lihat = el('div', null, { 'class': 'kk-lihat kt-isi' }), tunda;
          function segar() { lihat.innerHTML = renderAman(q.isi) || '<p class="mono-dim">Pratinjau soal muncul di sini.</p>'; gambarTikz(lihat); }
          var isi = masukan('Soal (LaTeX)', q, 'isi', { rows: 4, spellcheck: 'false', 'data-isi': huruf + (i + 1) });
          isi.addEventListener('input', function () { clearTimeout(tunda); tunda = setTimeout(segar, 300); });
          segar();
          function geser(n) { return function () { daftarSoal.splice(i + n, 0, daftarSoal.splice(i, 1)[0]); ubah(); gambarSemua(); }; }
          return el('li', [
            el('p', [el('strong', 'Soal ' + (awal + i + 1)),
              i > 0 && tombol('Naik', geser(-1), true), i < daftarSoal.length - 1 && tombol('Turun', geser(1), true),
              !terkunci && tombol('Hapus', function () { if (q.isi && !confirmHapus(this)) return; daftarSoal.splice(i, 1); ubah(); gambarSemua(); }, true)], { 'class': 'kk-kepala' }),
            el('div', [isi, lihat], { 'class': 'kk-dua' }),
            huruf === 'A' ? masukan('Jawaban', q, 'jawaban', { type: 'text', maxlength: 80, autocomplete: 'off', 'data-jawaban': i + 1 }, 'Angka eksak, misalnya 12, -3/4, 2\\sqrt{3}, atau huruf pilihan A sampai E.') : '',
            el('details', [el('summary', 'Pembahasan' + (q.bahas ? '' : ' (belum ada)')), masukan('Pembahasan (LaTeX), tampil setelah hasil diumumkan', q, 'bahas', { rows: 4, spellcheck: 'false' })]),
          ]);
        }));
      }
      var tempel = el('textarea', null, { rows: 6, spellcheck: 'false', 'aria-label': 'Beberapa soal dalam LaTeX', 'data-tempel': huruf });
      var kotakTempel = el('details', [el('summary', 'Tempel banyak soal sekaligus'),
        el('p', 'Tempel daftar \\item atau \\begin{problem}. Baris "Jawaban: ..." dan "Pembahasan: ..." setelah soal ikut terbaca.', { 'class': 'muted' }), tempel,
        tombol('Masukkan soal', function () {
          var s = pecah(tempel.value);
          if (!s.length) { bilang('Tidak ada soal yang terbaca. Setiap soal harus diawali \\item atau \\begin{problem}.', 'no'); return; }
          // empty problems of the skeleton make room for the new ones
          var isi = daftarSoal.filter(function (q) { return q.isi.trim(); });
          daftarSoal.splice.apply(daftarSoal, [0, daftarSoal.length].concat(isi, s));
          tempel.value = ''; kotakTempel.open = false; ubah(); gambarSemua(); bilang(s.length + ' soal dimasukkan ke Bagian ' + huruf + '.', 'ok');
        })], { 'class': 'kk-tempel' });
      gambar();
      return { gambar: gambar, el: el('section', [el('h2', 'Bagian ' + huruf + ': ' + judul), el('p', ket, { 'class': 'muted' }), el('div', atur, { 'class': 'kk-baris' }), terkunci ? '' : kotakTempel, ol,
        terkunci ? '' : el('p', tombol('Tambah soal Bagian ' + huruf, function () { daftarSoal.push(kosong(1)[0]); ubah(); gambarSemua(); $('[data-isi="' + huruf + daftarSoal.length + '"]').focus(); }, true))], { 'class': 'kk-kotak' }) };
    }
    function confirmHapus(b) { if (b.dataset.yakin) return true; b.dataset.yakin = 1; b.textContent = 'Yakin hapus?'; setTimeout(function () { delete b.dataset.yakin; b.textContent = 'Hapus'; }, 4000); return false; }
    var angka = function (min, step) { return { type: 'number', min: min, step: step || 'any', inputmode: 'decimal' }; };
    var A = bagian('A', 'Isian singkat', d.a, [masukan('Nilai benar', d.isian, 'benar', angka(0)), masukan('Nilai salah', d.isian, 'salah', angka(null)), masukan('Nilai kosong', d.isian, 'kosong', angka(null))], 'Diperiksa otomatis dari jawaban.');
    var B = bagian('B', 'Uraian', d.b, [masukan('Nilai tertinggi tiap soal', d, 'maks', angka(1, 1))], 'Peserta mengunggah foto kertasnya, lalu kamu menilainya di halaman ini.');
    function gambarSemua() { A.gambar(); B.gambar(); }

    // the contest in the form that the server stores, or a list of what is still wrong
    function susun(untukTerbit) {
      var salah = [], m = dariWib(d.mulai), s = dariWib(d.selesai), h = dariWib(d.hasil);
      if (String(d.nama).trim().length < 3) salah.push('Isi nama kontes.');
      if (isNaN(m) || isNaN(s) || isNaN(h)) salah.push('Isi ketiga waktu: mulai, ditutup, dan hasil.');
      else {
        if (s <= m) salah.push('Waktu ditutup harus setelah waktu mulai.');
        if (h < s + (d.b.length ? (Number(d.unggah) || 0) * 60000 : 0)) salah.push('Waktu hasil harus setelah kontes ditutup' + (d.b.length ? ' dan waktu unggah foto habis.' : '.'));
      }
      if (!(Number(d.durasi) >= 0) || Number(d.durasi) % 1) salah.push('Waktu kerja harus bilangan bulat menit (0 = tanpa batas per peserta).');
      var soal = [];
      d.a.forEach(function (q, i) { soal.push({ no: i + 1, jenis: 'isian', benar: Number(d.isian.benar) || 0, salah: Number(d.isian.salah) || 0, kosong: Number(d.isian.kosong) || 0, q: q }); });
      d.b.forEach(function (q, i) { soal.push({ no: d.a.length + i + 1, jenis: 'uraian', benar: Number(d.maks) || 0, salah: 0, kosong: 0, q: q }); });
      if (untukTerbit && !soal.length) salah.push('Tambahkan paling sedikit satu soal.');
      soal = soal.map(function (x) {
        var q = x.q, j = String(q.jawaban || '').trim();
        delete x.q;
        try { x.isi = render(q.isi); x.bahas = render(q.bahas); x.jawaban = x.jenis === 'isian' ? jawabanHtml(j) : ''; } catch (e) { salah.push('Soal ' + x.no + ': LaTeX belum benar (' + e.message + ').'); x.isi = ''; }
        x.kanon = x.jenis === 'isian' ? Lib.kanon(j) : '';
        if (untukTerbit && !String(q.isi).trim()) salah.push('Soal ' + x.no + ' masih kosong. Isi atau hapus.');
        else if (untukTerbit && x.jenis === 'isian' && !x.kanon) salah.push('Soal ' + x.no + ': jawaban ' + (j ? '"' + j + '" tidak bisa dibaca sebagai nilai eksak.' : 'belum diisi.'));
        return x;
      });
      var md = {};
      ['emas', 'perak', 'perunggu'].forEach(function (n) { if (d.medali[n] !== '' && d.medali[n] != null) md[n] = Number(d.medali[n]); });
      if ((md.emas != null && md.perak != null && md.emas < md.perak) || (md.perak != null && md.perunggu != null && md.perak < md.perunggu)) salah.push('Batas nilai emas harus paling tinggi, lalu perak, lalu perunggu.');
      return { salah: salah, p: { slug: slug, terbit: untukTerbit, nama: d.nama, deskripsi: d.deskripsi, mulai: m, selesai: s, hasil: h, durasi: Number(d.durasi) || 0, unggah: Number(d.unggah) || 0,
        medali: Object.keys(md).length ? md : null, aturan: String(d.aturan).split('\n').map(function (t) { return t.trim(); }).filter(Boolean), naskah: d, soal: soal } };
    }
    var galat = el('ul', null, { 'class': 'kk-salah', role: 'alert', hidden: true, tabindex: '-1' });
    function simpan(untukTerbit) {
      return function (ev) {
        var b = ev.currentTarget, x = susun(untukTerbit);
        galat.replaceChildren.apply(galat, x.salah.map(function (t) { return el('li', t); }));
        galat.hidden = !x.salah.length;
        if (x.salah.length) { bilang(''); galat.focus(); return; }
        b.disabled = true; bilang('Menyimpan…');
        S.rpc('kelola_kontes_simpan', { p: x.p }).then(function (s) {
          kotor = false;
          if (untukTerbit && !terbit) return daftar().then(function () { bilang('Kontes terbit. Halamannya sudah ada di daftar kontes.', 'ok'); });
          slug = s; bilang(untukTerbit ? 'Perubahan tersimpan.' : 'Draf tersimpan. Peserta belum bisa melihatnya.', 'ok');
        }).catch(gagal).then(function () { b.disabled = false; });
      };
    }
    hitung();
    ganti([
      el('p', el('button', '‹ Semua kontes', { type: 'button', 'class': 'linklike', onclick: function () { if (kotor && !confirmKeluar(this)) return; kotor = false; daftar().catch(gagal); } })),
      terkunci ? el('p', 'Sudah ada ' + ada.peserta + ' peserta yang mulai. Kamu masih bisa memperbaiki teks, kunci, nilai, dan waktu. Jumlah soal tidak bisa diubah lagi.', { 'class': 'kk-info' }) : '',
      el('section', [el('h2', ada ? 'Ubah kontes' : 'Kontes baru'),
        masukan('Nama kontes', d, 'nama', { type: 'text', maxlength: 100, placeholder: 'Kontes Bulanan Januari 2027', 'data-nama': true }),
        masukan('Keterangan singkat', d, 'deskripsi', { type: 'text', maxlength: 400 }),
        el('div', [masukan('Mulai (WIB)', d, 'mulai', { type: 'datetime-local' }), masukan('Ditutup (WIB)', d, 'selesai', { type: 'datetime-local' }), masukan('Hasil (WIB)', d, 'hasil', { type: 'datetime-local' })], { 'class': 'kk-baris' }),
        el('div', [masukan('Waktu kerja (menit)', d, 'durasi', angka(0, 1), 'Dihitung sejak peserta menekan mulai. 0 = sampai ditutup.'), masukan('Tambahan waktu unggah foto (menit)', d, 'unggah', { type: 'number', min: 0, max: 180, step: 1 }, 'Untuk memotret kertas setelah mengumpulkan.')], { 'class': 'kk-baris' }),
        el('div', ['emas', 'perak', 'perunggu'].map(function (n) { return masukan('Nilai minimal ' + n, d.medali, n, angka(0)); }), { 'class': 'kk-baris' }),
        el('p', ['Nilai tertinggi kontes ini: ', maksimum, '. Batas medali boleh kosong dan bisa diisi setelah semua uraian dinilai.'], { 'class': 'muted' }),
        masukan('Peraturan tambahan (satu baris, satu peraturan)', d, 'aturan', { rows: 3 }, 'Peraturan waktu, isian, dan unggah foto sudah ditulis otomatis.')], { 'class': 'kk-kotak' }),
      A.el, B.el,
      el('div', [galat, el('p', [terbit ? '' : tombol('Simpan draf', simpan(false), true), tombol(terbit ? 'Simpan perubahan' : 'Terbitkan', simpan(true))], { 'class': 'akun-actions' }),
        terbit ? '' : el('p', 'Setelah terbit, nama dan jadwal kontes terlihat semua orang. Soal tetap tertutup sampai peserta mulai mengerjakan.', { 'class': 'muted' })], { 'class': 'kk-simpan' }),
    ].filter(Boolean));
    function confirmKeluar(b) { if (b.dataset.yakin) return true; b.dataset.yakin = 1; b.textContent = 'Perubahan belum disimpan. Tekan lagi untuk keluar.'; return false; }
  }

  // ---------------------------------------------------------------- marking
  function menilai(slug) {
    bilang('Memuat…');
    S.rpc('kelola_uraian', { slug: slug }).then(function (d) {
      bilang('');
      var no = (d.lembar.filter(function (x) { return x.nilai == null; })[0] || d.lembar[0] || d.soal[0] || {}).no, tempat = el('div');
      ganti([el('p', el('button', '‹ Semua kontes', { type: 'button', 'class': 'linklike', onclick: function () { daftar().catch(gagal); } })), el('h2', 'Nilai uraian: ' + d.nama),
        d.menunggu ? el('p', d.menunggu + ' peserta masih mengerjakan atau mengunggah. Lembarnya muncul di sini setelah waktunya habis.', { 'class': 'kk-info' }) : '', tempat].filter(Boolean));
      function lembarSoal() { return d.lembar.filter(function (x) { return x.no === no; }); }
      function tampil(i) {
        var L = lembarSoal(), q = d.soal.filter(function (s) { return s.no === no; })[0];
        if (i == null) { i = L.findIndex(function (x) { return x.nilai == null; }); if (i < 0) i = 0; }
        var x = L[i];
        var pilihSoal = el('p', d.soal.map(function (s) {
          var semua = d.lembar.filter(function (y) { return y.no === s.no; }), sudah = semua.filter(function (y) { return y.nilai != null; }).length;
          return el('button', 'Soal ' + s.no + ' (' + sudah + '/' + semua.length + ')', { type: 'button', 'class': 'btn' + (s.no === no ? '' : ' btn-ghost'), 'aria-pressed': String(s.no === no), onclick: function () { no = s.no; tampil(); } });
        }), { 'class': 'kt-pilih' });
        var soal = el('details', [el('summary', 'Soal dan pembahasan'), isiHtml(q.isi), q.bahas ? isiHtml(q.bahas) : el('p', 'Belum ada pembahasan.', { 'class': 'muted' })], { 'class': 'kk-kotak' });
        if (!x) { tempat.replaceChildren(pilihSoal, soal, el('p', 'Belum ada foto jawaban untuk soal ini.', { 'class': 'muted' })); return; }
        var pilihan = x.nilai, catatan = el('textarea', null, { rows: 3, maxlength: 1000 });
        catatan.value = x.catatan || '';
        var kirim = tombol('Simpan dan lanjut', function () {
          if (pilihan == null || isNaN(pilihan)) { bilang('Pilih nilainya dulu.', 'no'); return; }
          kirim.disabled = true;
          S.rpc('kelola_nilai', { slug: slug, peserta: x.id, no: no, nilai: pilihan, catatan: catatan.value }).then(function () {
            x.nilai = pilihan; x.catatan = catatan.value; bilang('Tersimpan: peserta ' + x.peserta + ', soal ' + no + ', nilai ' + pilihan + '.', 'ok');
            var lanjut = L.findIndex(function (y) { return y.nilai == null; });
            if (lanjut >= 0) tampil(lanjut); else {
              var lain = d.lembar.filter(function (y) { return y.nilai == null; })[0];
              if (lain) { no = lain.no; tampil(); } else { tampil(i); bilang('Semua lembar sudah dinilai. Kembali ke daftar kontes untuk mengumumkan hasil.', 'ok'); }
            }
          }, function (e) { kirim.disabled = false; gagal(e); });
        });
        var skor;
        if (q.benar % 1 === 0 && q.benar <= 10) {
          skor = el('div', Array.apply(null, Array(q.benar + 1)).map(function (_, n) {
            var r = el('input', null, { type: 'radio', name: 'skor', value: n, onchange: function () { pilihan = n; } });
            r.checked = x.nilai === n;
            return el('label', [r, el('span', n)]);
          }), { 'class': 'kk-skor', role: 'radiogroup', 'aria-label': 'Nilai' });
        } else {
          skor = el('input', null, { type: 'number', min: 0, max: q.benar, step: 'any', 'aria-label': 'Nilai, paling tinggi ' + q.benar, oninput: function () { pilihan = skor.value === '' ? null : Number(skor.value); } });
          if (x.nilai != null) skor.value = x.nilai;
        }
        tempat.replaceChildren(pilihSoal, soal, el('div', [
          el('div', x.foto.map(function (id, n) {
            var g = el('img', null, { alt: 'Halaman ' + (n + 1) + ' jawaban peserta ' + x.peserta });
            S.rpc('kontes_foto', { foto: id }).then(function (t) { g.src = 'data:image/jpeg;base64,' + t; }, gagal);
            return g;
          }), { 'class': 'kk-foto' }),
          el('div', [el('h3', 'Peserta ' + x.peserta), el('p', 'Lembar ' + (i + 1) + ' dari ' + L.length + (x.nilai != null ? ', sudah dinilai ' + x.nilai : ''), { 'class': 'muted' }),
            el('p', 'Nilai (0 sampai ' + q.benar + ')'), skor, el('label', [el('span', 'Catatan untuk peserta (boleh kosong)'), catatan], { 'class': 'kk-isian' }), kirim,
            el('p', [i > 0 && tombol('Sebelumnya', function () { tampil(i - 1); }, true), i < L.length - 1 && tombol('Berikutnya', function () { tampil(i + 1); }, true)], { 'class': 'akun-actions' })], { 'class': 'kk-kotak kk-panel' }),
        ], { 'class': 'kk-periksa' }));
      }
      if (d.soal.length) tampil();
    }).catch(gagal);
  }
  function isiHtml(h) { var x = el('div', null, { 'class': 'kt-isi' }); x.innerHTML = h; gambarTikz(x); return x; }

  if (!S.ada()) { location.replace('login.html?next=' + encodeURIComponent(location.pathname)); return; }
  daftar().catch(gagal);
})();

// Shared by the pages behind a contest: kelola-kontes.js (manager), koreksi.js (correctors) and
// sertifikat.js. Building elements, messages, LaTeX, and the marking desk for essays.
(function () {
  'use strict';
  var Lib = window.KontesLib;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  // el('p', 'text' | element | [..], { class: .., onclick: .. })
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) {
      var v = sifat[k];
      if (/^on/.test(k)) x.addEventListener(k.slice(2), v); else if (v === true) x.setAttribute(k, ''); else if (v !== false && v != null) x.setAttribute(k, v);
    });
    tambah(x, isi);
    return x;
  }
  function tambah(x, isi) {
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '' && c !== false) x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  function tombol(t, f, ghost, sifat) { return el('button', t, Object.assign({ type: 'button', 'class': 'btn' + (ghost ? ' btn-ghost' : ''), onclick: f }, sifat)); }
  // every call looks the server up again: another script may stand in for it
  function rpc(n, x, o) { return window.PBServer.rpc(n, x, o); }

  var LAGI = 'Sesimu berakhir. Masuk lagi di tab lain, lalu coba lagi di sini.';
  var PESAN = {
    net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', habis: LAGI, masuk: LAGI, ramai: 'Terlalu banyak permintaan. Tunggu sebentar.',
    'bukan pengelola': 'Akun ini bukan pengelola kontes ini.', 'bukan pemeriksa': 'Akun ini bukan korektor kontes atau soal ini.', 'belum selesai': 'Kontesnya belum ditutup. Lembar jawaban bisa dibuka setelah kontes berakhir untuk semua peserta.',
    'sudah ada peserta': 'Sudah ada peserta yang mulai. Teks soal, kunci, dan waktu masih bisa diperbaiki, tetapi soal tidak bisa ditambah, dihapus, atau ditarik.',
    'soal belum lengkap': 'Masih ada soal tanpa isi atau tanpa jawaban.', 'nama kontes': 'Isi nama kontes.', nilai: 'Nilai di luar batas soal ini.', belum: 'Tunggu sampai hasil diumumkan.',
    'sudah diumumkan': 'Hasil kontes ini sudah diumumkan, jadi nilainya terkunci. Hubungi pengelola jika ada yang perlu diubah.', 'email tidak ada': 'Belum ada akun dengan email itu. Minta dia mendaftar dulu di situs ini.',
    peserta: 'Orang ini ikut kontes ini sebagai peserta, jadi tidak bisa menjadi korektor.', isi: 'Tulis dulu isinya.', menit: 'Isi antara 1 dan 600 menit.', 'milik sendiri': 'Kamu tidak bisa menilai jawabanmu sendiri.',
    'peserta penuh': 'Jumlah peserta sudah penuh.', 'batas kontes': 'Jumlah kontes dalam paket sewa ini sudah habis.', 'masa sewa habis': 'Masa sewa sudah habis.', 'melewati masa sewa': 'Jadwal kontes melewati masa sewa.',
    PGRST202: 'Basis data situs belum diperbarui. Jalankan lagi supabase/skema.sql di Supabase.',
  };
  function pesan(e) { return (e && e.teks) || PESAN[e && e.kode] || PESAN[e && e.message] || 'Belum berhasil (' + ((e && (e.kode || e.message)) || '?') + ').'; }

  // short message at the bottom of the window; errors stay longer and are read out at once
  var roti = null, jamRoti = 0;
  function bilang(t, jenis) {
    if (!roti) { roti = el('div', null, { 'class': 'ka-roti', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(roti); }
    clearTimeout(jamRoti);
    roti.className = 'ka-roti' + (jenis ? ' ' + jenis : ''); roti.textContent = t || ''; roti.hidden = !t;
    // above an open dialog, which covers everything else
    var d = $all('dialog[open]').pop();
    (d || document.body).appendChild(roti);
    if (t) jamRoti = setTimeout(function () { roti.hidden = true; }, jenis === 'no' ? 9000 : 4500);
  }
  function gagal(e) { bilang(pesan(e), 'no'); }

  // A dialog with a form. kirim() may return a promise; the dialog closes when it has succeeded.
  // Pressing Esc or Batal gives false.
  function dialog(judul, isi, ya, kirim, bahaya) {
    return new Promise(function (ok) {
      var salah = el('p', null, { 'class': 'login-msg no', role: 'alert', hidden: true }), jadi = false, id = 'ka-' + Date.now();
      var k = el('button', ya, { type: 'submit', 'class': 'btn' + (bahaya ? ' ka-bahaya' : '') });
      var f = el('form', [el('h2', judul, { id: id })].concat(isi, [salah, el('p', [tombol('Batal', function () { d.close(); }, true), k], { 'class': 'ka-dialog-kaki' })]), { method: 'dialog' });
      var d = el('dialog', f, { 'class': 'kt-dialog ka-dialog', 'aria-labelledby': id });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        k.disabled = true; salah.hidden = true;
        Promise.resolve().then(kirim).then(function () { jadi = true; d.close(); }, function (e) { k.disabled = false; salah.textContent = pesan(e); salah.hidden = false; });
      });
      d.addEventListener('close', function () { d.remove(); ok(jadi); });
      document.body.appendChild(d); d.showModal();
    });
  }
  function isian(label, sifat, ket) {
    var x = el(sifat && sifat.rows ? 'textarea' : 'input', null, sifat);
    if (sifat && sifat.nilai != null) { x.value = sifat.nilai; x.removeAttribute('nilai'); }
    var l = el('label', [el('span', label), x, ket ? el('small', ket) : ''], { 'class': 'kk-isian' });
    l.masukan = x;
    return l;
  }

  // ---- times and files
  var ZONA = { timeZone: 'Asia/Jakarta' };
  function jamPendek(t) { return t ? new Date(t).toLocaleString('id-ID', Object.assign({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, ZONA)) : ''; }
  function lalu(ms) { var m = Math.round(ms / 60000); return ms < 60000 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.floor(m / 60) + ' jam lalu' : Math.floor(m / 1440) + ' hari lalu'; }
  // 2 days 03:10:00; for a countdown in words
  function sisa(ms) { var h = Math.floor(ms / 86400000); return h > 0 ? h + ' hari ' + Lib.jam(ms % 86400000) : Lib.jam(ms); }
  function angka(n) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: 2 }); }
  // spreadsheet programs run a cell that starts with = + - @, so such text gets an apostrophe
  function csv(baris) { return '\ufeff' + baris.map(function (b) { return b.map(function (c) { c = String(c == null ? '' : c); if (/^[=+\-@\t]/.test(c) && isNaN(Number(c))) c = "'" + c; return '"' + c.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'); }
  function unduh(isi, nama, jenis) {
    var a = el('a', null, { href: URL.createObjectURL(isi instanceof Blob ? isi : new Blob([isi], { type: jenis || 'text/csv' })), download: nama });
    a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
  }
  function salin(t, kabar) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { bilang(kabar || 'Disalin.', 'ok'); }, function () { window.prompt('Salin teks ini:', t); }); }

  // ---- text of problems: always cleaned (aman.js), whoever wrote it
  function gambarTikz(x) { if (window.PBGambar) window.PBGambar.lukis(x); else if (window.PBTikz && $('script[type="text/tikz"]', x)) window.PBTikz.load().catch(function () {}); }
  function html(h, kelas) { var x = el('div', null, { 'class': kelas || 'kt-isi' }); window.PBAman.isi(x, h); gambarTikz(x); return x; }
  function pil(status, teks) { return el('span', teks, { 'class': 'kt-status', 'data-status': status }); }
  function maju(n, dari, label) {
    var p = dari ? Math.round(100 * n / dari) : 0;
    return el('div', el('span', null, { style: 'width:' + p + '%' }), { 'class': 'ka-maju', role: 'img', 'aria-label': (label ? label + ': ' : '') + n + ' dari ' + dari });
  }
  var STATUS_KOREKSI = { menunggu: 'Menunggu', belum: 'Belum mulai', berjalan: 'Sedang dikoreksi', selesai: 'Selesai' };
  function pilKoreksi(s) { return el('span', STATUS_KOREKSI[s] || s, { 'class': 'ka-kor', 'data-kor': s }); }

  // ---------------------------------------------------------------- marking desk
  // d: the answer of kelola_uraian. Keys: 0-9 choose a mark, Enter saves, arrows go to another sheet.
  function meja(slug, d, tempat, opsi) {
    opsi = opsi || {};
    var foto = {}, no = null, saring = 'belum', kini = null, jam = 0;
    function belum(x) { return x.nilai == null; }
    function soalNo(n) { return d.soal.filter(function (s) { return s.no === n; })[0]; }
    function antre(n) { return d.lembar.filter(function (x) { return x.no === n; }); }
    function ambilFoto(id) { return foto[id] || (foto[id] = rpc('kontes_foto', { foto: id }).then(function (t) { return 'data:image/jpeg;base64,' + t; }, function (e) { delete foto[id]; throw e; })); }
    function sudah() { return d.lembar.filter(function (x) { return !belum(x); }).length; }
    no = (d.lembar.filter(belum)[0] || d.lembar[0] || d.soal[0] || {}).no;
    if (!d.lembar.some(belum)) saring = 'semua';

    function tampil(x) {
      clearInterval(jam);
      var q = soalNo(no), L = antre(no).filter(function (y) { return saring === 'semua' || belum(y) || y === x; });
      if (!x) x = L.filter(function (y) { return belum(y) && !y.dipegang; })[0] || L[0];
      kini = x;
      var i = L.indexOf(x), kepala = el('div', [
        el('div', [el('strong', sudah() + ' dari ' + d.lembar.length + ' lembar dinilai'), maju(sudah(), d.lembar.length, 'Lembar dinilai')], { 'class': 'ka-meja-maju' }),
        el('div', d.soal.map(function (s) {
          var semua = antre(s.no), n = semua.filter(function (y) { return !belum(y); }).length;
          return el('button', [el('span', 'Soal ' + s.no), el('small', n + '/' + semua.length)], { type: 'button', 'class': 'ka-tab' + (semua.length && n === semua.length ? ' beres' : ''), 'aria-pressed': String(s.no === no), onclick: function () { no = s.no; tampil(); } });
        }), { 'class': 'ka-tabs', role: 'group', 'aria-label': 'Soal' }),
        el('div', [['belum', 'Belum dinilai'], ['semua', 'Semua lembar']].map(function (s) {
          return el('button', s[1], { type: 'button', 'class': 'ka-chip', 'aria-pressed': String(saring === s[0]), onclick: function () { saring = s[0]; tampil(); } });
        }), { 'class': 'ka-chips', role: 'group', 'aria-label': 'Tampilkan' }),
      ], { 'class': 'ka-meja-kepala' });
      var soal = q ? el('details', [el('summary', 'Soal ' + q.no + ' dan pembahasan'), html(q.isi), q.bahas ? el('div', [el('h4', 'Pembahasan'), html(q.bahas)]) : el('p', 'Belum ada pembahasan.', { 'class': 'muted' })], { 'class': 'kk-kotak ka-soal' }) : '';
      if (!x) {
        tempat.replaceChildren(kepala, soal || '', el('div', [el('strong', antre(no).length ? 'Semua lembar soal ini sudah dinilai.' : 'Belum ada lembar jawaban untuk soal ini.'), el('p', antre(no).length ? 'Pilih soal lain, atau tekan "Semua lembar" untuk memeriksa ulang.' : 'Lembar muncul setelah waktu unggah foto peserta habis.')], { 'class': 'ka-kosong' }));
        return;
      }
      // take the sheet, and keep it while it is on the screen
      function pegang() {
        if (d.terkunci) return;
        rpc('kelola_pegang', { slug: slug, peserta: x.id, no: x.no }).then(function (ya) { if (kini === x) orang.hidden = ya; }, function () {});
      }
      var orang = el('p', 'Korektor lain sedang membuka lembar ini. Pilih lembar berikutnya supaya tidak dinilai dua kali.', { 'class': 'ka-info', hidden: true });
      pegang(); jam = setInterval(function () { if (document.contains(tempat) && kini === x) pegang(); else clearInterval(jam); }, 240000);

      var pilihan = x.nilai, catatan = el('textarea', null, { rows: 4, maxlength: 1000, placeholder: 'Misalnya: kasus n = 1 belum diperiksa.' });
      catatan.value = x.catatan || '';
      var kirim = tombol(belum(x) ? 'Simpan dan lanjut' : 'Simpan perubahan', simpan), skor;
      function simpan() {
        if (kirim.disabled) return;
        if (pilihan == null || isNaN(pilihan)) { bilang('Pilih nilainya dulu.', 'no'); return; }
        kirim.disabled = true;
        rpc('kelola_nilai', { slug: slug, peserta: x.id, no: x.no, nilai: pilihan, catatan: catatan.value }).then(function () {
          x.nilai = pilihan; x.catatan = catatan.value; x.oleh = opsi.nama || 'kamu'; x.saya = true;
          bilang('Tersimpan: peserta ' + x.peserta + ', soal ' + x.no + ', nilai ' + angka(pilihan) + '.', 'ok');
          if (opsi.berubah) opsi.berubah(d);
          var y = antre(no).filter(function (y) { return belum(y) && !y.dipegang; })[0] || d.lembar.filter(function (y) { return belum(y) && !y.dipegang; })[0];
          if (y) { no = y.no; tampil(y); } else { if (!d.lembar.some(belum)) { saring = 'semua'; bilang('Semua lembar sudah dinilai. Terima kasih!', 'ok'); } tampil(x); }
        }, function (e) { kirim.disabled = false; gagal(e); });
      }
      if (q.benar % 1 === 0 && q.benar <= 10) {
        skor = el('div', Array.apply(null, Array(q.benar + 1)).map(function (_, n) {
          var r = el('input', null, { type: 'radio', name: 'skor', value: n, onchange: function () { pilihan = n; } });
          r.checked = x.nilai === n; r.disabled = d.terkunci;
          return el('label', [r, el('span', n)]);
        }), { 'class': 'kk-skor', role: 'radiogroup', 'aria-label': 'Nilai' });
      } else {
        skor = el('input', null, { type: 'number', min: 0, max: q.benar, step: 'any', 'aria-label': 'Nilai, paling tinggi ' + q.benar, oninput: function () { pilihan = skor.value === '' ? null : Number(skor.value); } });
        if (x.nilai != null) skor.value = x.nilai;
      }
      catatan.disabled = d.terkunci;
      var halaman = el('div', null, { 'class': 'kk-foto' });
      x.foto.forEach(function (id, n) {
        var g = el('img', null, { alt: 'Halaman ' + (n + 1) + ' jawaban peserta ' + x.peserta }), putar = 0, bingkai = el('div', g, { 'class': 'ka-kertas' });
        var ket = el('figcaption', [el('span', 'Halaman ' + (n + 1) + ' dari ' + x.foto.length),
          tombol('Putar', function () { putar = (putar + 90) % 360; g.style.rotate = putar + 'deg'; pas(); }, true), tombol('Perbesar', function () { bingkai.classList.toggle('besar'); pas(); }, true)]);
        // a page on its side needs a frame of the other shape
        function pas() { var miring = putar % 180 && g.naturalWidth; bingkai.style.aspectRatio = miring ? g.naturalHeight + '/' + g.naturalWidth : ''; g.style.width = miring ? 100 * g.naturalWidth / g.naturalHeight + '%' : ''; bingkai.classList.toggle('miring', !!miring); }
        (function muat() {
          ambilFoto(id).then(function (s) { g.src = s; }, function (e) { ket.appendChild(tombol('Muat lagi', function (ev) { ev.currentTarget.remove(); muat(); }, true)); gagal(e); });
        })();
        halaman.appendChild(el('figure', [ket, bingkai]));
      });
      // the next sheet is there at once
      var depan = L[i + 1];
      if (depan) depan.foto.forEach(function (id) { ambilFoto(id).catch(function () {}); });
      var panel = el('div', [
        el('h3', 'Peserta ' + x.peserta), el('p', [saring === 'semua' ? 'Lembar ' + (i + 1) + ' dari ' + L.length : antre(no).filter(belum).length + ' lembar soal ini belum dinilai'], { 'class': 'muted' }),
        belum(x) ? '' : el('p', 'Nilai ' + angka(x.nilai) + (x.oleh ? ' dari ' + x.oleh : '') + (x.waktu ? ', ' + jamPendek(x.waktu) : ''), { 'class': 'ka-info' }), orang,
        d.terkunci ? el('p', PESAN['sudah diumumkan'], { 'class': 'ka-info' }) : '',
        el('p', 'Nilai, 0 sampai ' + angka(q.benar), { 'class': 'ka-label' }), skor,
        el('label', [el('span', 'Catatan untuk peserta (boleh kosong)'), catatan], { 'class': 'kk-isian' }), d.terkunci ? '' : kirim,
        el('p', [i > 0 && tombol('Sebelumnya', function () { tampil(L[i - 1]); }, true), depan && tombol(belum(x) ? 'Lewati' : 'Berikutnya', function () { tampil(depan); }, true)], { 'class': 'akun-actions' }),
        el('p', 'Papan ketik: angka untuk nilai, Enter untuk menyimpan, panah untuk pindah lembar.', { 'class': 'muted ka-tik' }),
      ], { 'class': 'kk-kotak kk-panel' });
      tempat.replaceChildren(kepala, soal, el('div', [halaman, panel], { 'class': 'kk-periksa' }));
      tempat.tombolKeyboard = function (ev) {
        if (!document.contains(tempat)) { document.removeEventListener('keydown', dengar); return; }
        if (ev.ctrlKey || ev.metaKey || ev.altKey || $('dialog[open]') || /^(TEXTAREA|SUMMARY|A)$/.test(ev.target.tagName) || (ev.target.tagName === 'INPUT' && ev.target.type !== 'radio')) return;
        if (/^[0-9]$/.test(ev.key) && skor.tagName === 'DIV' && !d.terkunci) { var r = $all('input', skor)[Number(ev.key)]; if (r) { r.checked = true; pilihan = Number(ev.key); r.focus({ preventScroll: true }); } }
        else if (ev.key === 'Enter' && ev.target.tagName !== 'BUTTON' && !d.terkunci) { ev.preventDefault(); simpan(); }
        else if (ev.key === 'ArrowRight' && depan) { ev.preventDefault(); tampil(depan); }
        else if (ev.key === 'ArrowLeft' && i > 0) { ev.preventDefault(); tampil(L[i - 1]); }
      };
    }
    function dengar(ev) { if (tempat.tombolKeyboard) tempat.tombolKeyboard(ev); }
    document.addEventListener('keydown', dengar);
    if (d.soal.length) tampil(); else tempat.replaceChildren(el('div', el('strong', 'Kontes ini tidak punya soal uraian.'), { 'class': 'ka-kosong' }));
  }

  window.KontesAlat = { $: $, $all: $all, el: el, tambah: tambah, tombol: tombol, rpc: rpc, pesan: pesan, bilang: bilang, gagal: gagal, dialog: dialog, isian: isian, jamPendek: jamPendek, lalu: lalu, sisa: sisa, angka: angka,
    csv: csv, unduh: unduh, salin: salin, html: html, gambarTikz: gambarTikz, pil: pil, maju: maju, pilKoreksi: pilKoreksi, meja: meja };
})();

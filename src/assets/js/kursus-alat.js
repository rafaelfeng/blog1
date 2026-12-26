// Shared by all pages of the courses (docs/kursus.md): calls with readable errors, times in WIB, LaTeX,
// problems of the bank, files, tabs and the month calendar. Builds on KontesAlat (kontes-alat.js).
// What someone may do is decided by supabase/kursus.sql; these scripts only show it.
(function () {
  'use strict';
  var A = window.KontesAlat, S = window.PBServer, ROOT = document.body.getAttribute('data-root') || '', el = A.el;
  var cfg = document.querySelector('[data-kursus]');
  cfg = cfg ? JSON.parse(cfg.textContent) : {};

  var PESAN = {
    wa: 'Isi nomor WhatsApp yang aktif, misalnya 0812 3456 7890.', PGRST202: / pengelola( |$)/.test(document.documentElement.getAttribute('data-level')) ? 'Basis data situs belum diperbarui. Jalankan supabase/kursus.sql di Supabase.' : 'Bagian ini belum menyala di situs ini. Coba lagi nanti.',
    'bukan anggota kelas': 'Kelas ini hanya bisa dibuka oleh murid dan pengajarnya.', 'bukan pengajar': 'Hanya pengajar kelas ini yang bisa melakukannya.', 'bukan pengelola': 'Halaman ini hanya untuk pengelola situs.',
    'tidak ada': 'Tidak ditemukan. Mungkin sudah dihapus, atau akunmu tidak punya akses.', 'penuh kelas': 'Tempat di kelas ini tidak cukup lagi.', 'kode grup': 'Kode grup itu tidak cocok dengan kelas ini. Periksa lagi, atau minta tautannya ke temanmu.', 'grup penuh': 'Grup itu sudah lengkap.', 'pilihan grup': 'Harga grup itu tidak tersedia lagi. Muat ulang halaman ini.', 'sudah daftar': 'Pendaftaranmu di kelas ini masih menunggu. Batalkan dulu di ruang belajarmu kalau ingin mengubahnya.', 'sudah ikut': 'Kamu sudah terdaftar di kelas ini.', 'pengajar sendiri': 'Pengajar kelas tidak bisa sekaligus menjadi muridnya.',
    'perlu persetujuan': 'Pengelola perlu menyetujuinya dulu. Kirim lewat tombol Minta persetujuan.', drive: 'Folder harus berupa tautan Google Drive.', alasan: 'Tulis dulu apa yang perlu diperbaiki.', 'sudah disetujui': 'Ini sudah disetujui.', maksimal: 'Jumlahnya sudah mencapai batas.', menit: 'Durasi harus antara 15 dan 600 menit.', waktu: 'Periksa lagi waktunya. Akhir harus setelah awal.', 'sudah diisi': 'Jurnal sesi ini sudah diisi.', 'belum mulai': 'Belum waktunya.', batal: 'Sesi ini dibatalkan.',
    ringkas: 'Tulis dulu apa yang dipelajari.', tautan: 'Tautan harus diawali https://', judul: 'Isi judulnya.', 'soal bank': 'Alamat soal tidak dikenali.', materi: 'Isi tautannya.', berkas: 'Berkas tidak bisa dibaca. Pakai PDF, JPG, atau PNG.',
    'terlalu besar': 'Berkas terlalu besar. Batasnya 3 MB; untuk yang lebih besar, bagikan tautannya.', penuh: 'Ruang berkas situs sudah penuh. Pakai tautan, atau hubungi pengelola.', 'soal belum lengkap': 'Masih ada soal tanpa isi, pilihan, atau kunci.',
    'sudah dikerjakan': 'Sudah ada murid yang mengerjakan. Teks, kunci, dan poin masih bisa diubah, tetapi soal tidak bisa ditambah, dihapus, atau diganti jenisnya.', nilai: 'Nilai di luar batas soal ini.', 'belum selesai': 'Murid ini masih mengerjakan.',
    'uraian belum dinilai': 'Masih ada jawaban uraian yang belum dinilai.', tutup: 'Waktunya sudah habis atau sudah ditutup.', periode: 'Isi nama periode dan tanggalnya.', penilaian: 'Isi keempat penilaian sebelum menerbitkan.', 'rapor ada': 'Murid ini sudah punya rapor dengan nama periode itu.',
    'baru diingatkan': 'Murid sudah diingatkan kurang dari 12 jam yang lalu.', 'sudah mulai': 'Sesi ini sudah mulai, sudah lewat, atau dibatalkan.', umpan: 'Pilih angka 1 sampai 5.', 'kode wali': 'Kode tidak cocok atau sudah kedaluwarsa. Minta kode baru dari anakmu.', 'sudah lunas': 'Tagihan ini sudah lunas.', jumlah: 'Isi jumlah tagihan.', 'pilih murid': 'Pilih paling tidak satu murid.',
    lamaran: 'Pilih jenjang, isi bidang, dan ceritakan pengalamanmu (minimal 20 huruf).', 'sudah pengajar': 'Akun ini sudah terdaftar sebagai pengajar.', tiket: 'Isi judul dan ceritanya.', 'alamat kelas': 'Alamat kelas: huruf kecil, angka, dan tanda hubung, minimal 3 huruf.', 'alamat dipakai': 'Alamat itu sudah dipakai kelas lain.',
    'nama kelas': 'Isi nama kelas.', 'kelas terpakai': 'Kelas ini sudah punya murid atau jurnal, jadi tidak bisa dihapus. Ubah statusnya menjadi Selesai.', isi: 'Tulis dulu pesannya.',
  };
  function rpc(n, x, o) {
    return S.rpc(n, x, o).catch(function (e) {
      e.teks = PESAN[e.kode] || PESAN[e.message] || (/schema cache/.test(e.message) ? PESAN.PGRST202 : e.teks);
      throw e;
    });
  }

  // ---- what stands behind a link, and the address that may be shown inside a page (Google Drive, YouTube)
  function kenali(t) {
    var u; try { u = new URL(t); } catch (e) { return { n: 'Tautan', j: 'lain' }; }
    var h = u.hostname.replace(/^www\./, ''), m;
    if (h === 'docs.google.com' && (m = /^\/(document|spreadsheets|presentation|forms)\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(u.pathname))) return { n: { document: 'Google Docs', spreadsheets: 'Google Sheets', presentation: 'Google Slides', forms: 'Google Forms' }[m[1]], j: 'dokumen', lihat: m[1] === 'forms' || m[2] === 'e' ? '' : 'https://docs.google.com/' + m[1] + '/d/' + m[2] + '/preview' };
    if (h === 'drive.google.com' && (m = /^\/file\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(u.pathname) || /^\/open$/.test(u.pathname) && [0, u.searchParams.get('id')])) return { n: 'Berkas Google Drive', j: 'drive', lihat: /^[\w-]+$/.test(m[1] || '') ? 'https://drive.google.com/file/d/' + m[1] + '/preview' : '' };
    if (h === 'drive.google.com' && (m = /^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/.exec(u.pathname))) return { n: 'Folder Google Drive', j: 'folder', lihat: 'https://drive.google.com/embeddedfolderview?id=' + m[1] + '#list' };
    if ((h === 'youtube.com' || h === 'm.youtube.com' || h === 'youtu.be') && (m = /(?:^\/|[?&]v=|\/live\/|\/shorts\/)([\w-]{11})(?=$|[?&/])/.exec(h === 'youtu.be' ? u.pathname : u.pathname + u.search))) return { n: 'Video YouTube', j: 'video', lihat: 'https://www.youtube-nocookie.com/embed/' + m[1] };
    return { n: 'Tautan ' + h, j: 'lain' };
  }
  // the file in a window over the page; whoever may not open it in Drive sees that from Google
  function lihatTautan(t, judul) {
    var x = kenali(t), d = el('dialog', [el('div', [el('h2', judul), el('a', 'Buka di tab baru', { 'class': 'btn btn-ghost', href: t, target: '_blank', rel: 'noopener noreferrer' }), A.tombol('Tutup', function () { d.close(); })], { 'class': 'ra-lihat-atas' }),
      el('iframe', null, { src: x.lihat, title: judul, allow: 'fullscreen', referrerpolicy: 'no-referrer', sandbox: 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms' }), el('p', 'Kosong atau diminta izin? Buka di tab baru dengan akun Google yang diberi akses.', { 'class': 'muted' })], { 'class': 'kt-dialog ra-lihat', 'aria-label': judul });
    d.addEventListener('close', function () { d.remove(); }); document.body.appendChild(d); d.showModal();
  }

  // ---- times: always WIB, whatever the clock of the device says
  var Z = { timeZone: 'Asia/Jakarta' }, HARI = 86400000, WIB = 7 * 3600000;
  function fmt(o) { var f = new Intl.DateTimeFormat('id-ID', Object.assign({}, o, Z)); return function (t) { return f.format(new Date(t)); }; }
  var tanggal = fmt({ weekday: 'long', day: 'numeric', month: 'long' }), tglPendek = fmt({ day: 'numeric', month: 'short', year: 'numeric' }), bulan = fmt({ month: 'long', year: 'numeric' }), jam0 = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function jam(t) { return jam0(t).replace(':', '.'); }
  function rentang(s) { return jam(s.mulai) + '–' + jam(s.mulai + s.menit * 60000) + ' WIB'; }
  function hariKe(t) { return Math.floor((t + WIB) / HARI); }              // number of a day in WIB
  function isoHari(t) { return new Date(t + WIB).toISOString().slice(0, 10); }
  function keInput(t) { return t ? new Date(t + WIB).toISOString().slice(0, 16) : ''; } // for datetime-local
  function dariInput(v) { return v ? Date.parse(v.slice(0, 16) + ':00+07:00') : null; }
  function tglIso(v) { return v ? tglPendek(Date.parse(v + 'T12:00:00+07:00')) : ''; }
  function kapan(t) { var d = hariKe(t) - hariKe(Date.now()); return d === 0 ? 'Hari ini' : d === 1 ? 'Besok' : d === -1 ? 'Kemarin' : tanggal(t); }
  function rupiah(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  var JENIS = window.PBKelas.JENIS, SATUAN = window.PBKelas.SATUAN, harga = window.PBKelas.harga;

  // ---- form parts next to A.isian
  function pilihan(label, opsi, nilai, ket) {
    var x = el('select', opsi.map(function (o) { return el('option', o[1], { value: o[0] }); }));
    if (nilai != null) x.value = nilai;
    var l = el('label', [el('span', label), x, ket ? el('small', ket) : ''], { 'class': 'kk-isian' });
    l.masukan = x;
    return l;
  }
  function centang(label, nyala) { var x = el('input', null, { type: 'checkbox' }); x.checked = !!nyala; var l = el('label', [x, el('span', label)], { 'class': 'ka-centang' }); l.masukan = x; return l; }
  function baris() { return el('div', Array.prototype.slice.call(arguments), { 'class': 'kk-baris' }); }
  function kosong(judul, ket, aksi) { return el('div', [el('strong', judul), ket ? el('p', ket) : '', aksi ? el('p', aksi, { 'class': 'akun-actions' }) : ''], { 'class': 'ka-kosong' }); }
  // the same in place of a whole page, where its title is the heading
  function kosongHalaman(judul, ket, aksi) { var x = kosong(judul, ket, aksi); x.replaceChild(el('h1', judul), x.firstChild); return x; }
  function pil(teks, s) { return el('span', teks, { 'class': 'ks-pil', 'data-s': s || '' }); }
  function paragraf(t, kelas) { return el('p', t, { 'class': 'ks-teks' + (kelas ? ' ' + kelas : '') }); }
  function tautan(t, label, kelas) { return /^https:\/\//i.test(t || '') ? el('a', label || t, { href: t, target: '_blank', rel: 'noopener noreferrer', 'class': kelas }) : ''; }
  // text of a tutor with its addresses as links
  function berTautan(t, kelas) {
    return paragraf(String(t || '').split(/(https:\/\/[^\s<>"]+)/).map(function (b, i) { return i % 2 ? tautan(b) : b; }), kelas);
  }
  function wa(nomor, teks, label, kelas) {
    var d = String(nomor || '').replace(/\D/g, '');
    if (d.charAt(0) === '0') d = '62' + d.slice(1);
    return d ? el('a', label, { href: 'https://wa.me/' + d + '?text=' + encodeURIComponent(teks), target: '_blank', rel: 'noopener', 'class': kelas }) : '';
  }

  // The angle of the logo as a measure: it opens to 180 degrees when everything is done.
  function sudut(n, dari, label) {
    var p = dari ? Math.min(1, n / dari) : 0, a = Math.PI * p, x = function (r) { return (60 + r * Math.cos(a)).toFixed(1); }, y = function (r) { return (62 - r * Math.sin(a)).toFixed(1); };
    var w = document.createElement('div');
    w.className = 'ks-sudut'; w.setAttribute('role', 'img'); w.setAttribute('aria-label', label);
    window.PBAman.isi(w, '<svg viewBox="0 0 120 70" width="120" height="70"><path class="l" d="M12 62A48 48 0 0 1 108 62"/>' + (p ? '<path class="j" d="M60 62L108 62A48 48 0 0 0 ' + x(48) + ' ' + y(48) + 'Z"/>' : '') + '<path class="k" d="M' + x(54) + ' ' + y(54) + 'L60 62H116"/></svg>');
    return w;
  }

  // ---- pages behind a login
  function wajibMasuk() {
    if (S && S.ada()) return true;
    location.replace(ROOT + 'login.html' + window.PBAkun.sini());
    return false;
  }
  function galatHalaman(akar, lagi) {
    return function (e) {
      if (e.kode === 'habis' || e.kode === 'masuk') { wajibMasuk(); if (S.ada()) akar.replaceChildren(kosongHalaman('Sesimu berakhir', 'Masuk lagi untuk melanjutkan.', el('a', 'Masuk', { 'class': 'btn', href: ROOT + 'login.html' + window.PBAkun.sini() }))); return; }
      akar.replaceChildren(kosongHalaman('Halaman ini belum bisa dibuka', A.pesan(e), [lagi ? A.tombol('Coba lagi', lagi) : '', el('a', 'Ke kelasku', { 'class': 'btn btn-ghost', href: ROOT + 'kursus/saya.html' })]));
    };
  }
  function param(n) { return new URLSearchParams(location.search).get(n) || ''; }

  function remah(isi) { var x = A.$('[data-remah]'); if (x) x.replaceChildren.apply(x, [].concat(isi)); }
  function judul(t) { document.title = t + document.title.replace(/^[^·]*/, ' '); }
  // A room: one page with parts, each at its own address after #. The menu of the frame leads to them.
  // daftar: { id: [title, drawing function, own heading?] }; lain(id): the part that holds another address
  function layar(akar, daftar, lain) {
    function buka(awal) {
      var id = location.hash.slice(1), t = daftar[id] || daftar[id = (lain && lain(id)) || Object.keys(daftar)[0]];
      judul(t[0]); remah(t[0]); akar.dataset.layar = id;
      akar.replaceChildren(); A.tambah(akar, [t[2] ? '' : el('h1', t[0])].concat(t[1]()));
      if (awal !== true) scrollTo(0, 0);
    }
    window.onhashchange = buka;
    buka(true);
  }

  // tabs: [[id, name, number, drawing function]]; the choice stands in the address after #
  function tab(akar, daftar, nama) {
    var bar = el('div', null, { 'class': 'ka-tabs ka-tabs-utama', role: 'tablist', 'aria-label': nama }), isi = el('div', null, { role: 'tabpanel', tabindex: '-1', 'class': 'ks-panel' });
    function buka(id, simpan) {
      var t = daftar.filter(function (x) { return x[0] === id; })[0] || daftar[0];
      akar.dataset.bagian = t[0];
      A.$all('button', bar).forEach(function (b) { var on = b.dataset.id === t[0]; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on) bar.scrollLeft = b.offsetLeft - bar.offsetLeft - 40; });
      isi.setAttribute('aria-label', t[1]);
      if (simpan) history.replaceState(null, '', '#' + t[0]);
      isi.replaceChildren(); A.tambah(isi, t[3]());
    }
    daftar.forEach(function (t) { bar.appendChild(el('button', [t[1], t[2] ? el('small', t[2], { 'class': t[4] ? 'perlu' : '' }) : ''], { type: 'button', role: 'tab', 'class': 'ka-tab', 'data-id': t[0], onclick: function () { buka(t[0], true); } })); });
    bar.addEventListener('keydown', function (ev) {
      var B = A.$all('button', bar), i = B.indexOf(document.activeElement), n = ev.key === 'ArrowRight' ? i + 1 : ev.key === 'ArrowLeft' ? i - 1 : null;
      if (n == null) return;
      ev.preventDefault(); n = B[(n + B.length) % B.length]; n.focus(); n.click();
    });
    akar.replaceChildren(bar, isi);
    buka(location.hash.slice(1).replace(/-\d+$/, ''));
    window.onhashchange = function () { var id = location.hash.slice(1).replace(/-\d+$/, ''); if (daftar.some(function (t) { return t[0] === id; })) buka(id); };
    return { buka: buka };
  }

  // ---- text of problems: LaTeX with pictures (gambar-tex.js), always cleaned by aman.js
  function latex(src) { try { return window.PBGambar.render(src); } catch (e) { return '<p class="kt-galat">' + window.OSNTex.escapeHtml(e.message) + '</p>'; } }
  // a problem of the bank by its id; its pictures stand one folder up from bank/<id>/
  function dariBank(id) {
    return window.PBSoal.teks(id).then(function (t) { return ROOT ? t.split('="' + ROOT).join('="' + new URL(ROOT, location.href).href) : t; });
  }
  function isiSoal(b) {
    var x = el('div', null, { 'class': 'ks-soal' });
    if (b.isi) x.appendChild(A.html(latex(b.isi)));
    if (b.bank) {
      var w = el('div', el('p', 'Memuat soal…', { 'class': 'muted' })); x.appendChild(w);
      dariBank(b.bank).then(function (t) { window.PBAman.isi(w, t); A.gambarTikz(w); }, function () { w.replaceChildren(el('p', 'Soal ' + b.bank + ' tidak bisa dimuat. Muat ulang halaman ini.', { 'class': 'login-msg no' })); });
    }
    return x;
  }

  // an answer next to its key. b: { jenis, opsi, jawab, foto, kunci }
  function jawaban(b, kunci) {
    if (b.jenis === 'uraian') return el('div', [b.jawab ? paragraf(b.jawab, 'ks-tulisan') : '', (b.foto || []).length ? el('div', b.foto.map(function (id, i) { return foto(id, 'Foto jawaban ' + (i + 1)); }), { 'class': 'ks-foto-baris' }) : '']);
    if (b.jenis === 'singkat') return el('p', ['Jawaban: ', el('strong', b.jawab || 'kosong'), kunci ? [', Kunci: '] : '', kunci ? el('strong', b.kunci) : ''].flat());
    var opsi = b.jenis === 'bs' ? [['B', 'Benar'], ['S', 'Salah']] : b.opsi.map(function (o, i) { return [String.fromCharCode(65 + i), o]; });
    return el('ul', opsi.map(function (o) {
      var pilih = (b.jawab || '').indexOf(o[0]) >= 0, benar = kunci && b.kunci.indexOf(o[0]) >= 0;
      return el('li', [b.jenis === 'bs' ? '' : el('b', o[0]), b.jenis === 'bs' ? el('span', o[1]) : A.html(latex(o[1])), pilih || benar ? el('small', [pilih ? 'dijawab' : '', benar ? 'kunci' : ''].filter(Boolean).join(', ')) : ''], { 'data-s': benar ? 'benar' : pilih ? kunci ? 'salah' : 'pilih' : '' });
    }), { 'class': 'ks-opsi' });
  }

  // the messages of a ticket
  function percakapan(t, aku) {
    return el('ol', t.pesan.map(function (m) { return el('li', [el('span', (m.pengelola ? 'Pengelola' : aku) + ', ' + A.jamPendek(m.waktu), { 'class': 'muted' }), berTautan(m.isi)], { 'data-dari': m.pengelola ? 'kelola' : 'anggota' }); }), { 'class': 'ks-obrolan' });
  }

  // ---- files
  function bacaBerkas(f) { return new Promise(function (ok, no) { var r = new FileReader(); r.onload = function () { ok(String(r.result).split(',')[1] || ''); }; r.onerror = function () { no({ teks: PESAN.berkas }); }; r.readAsDataURL(f); }); }
  // a photo as JPEG of at most 1600 px and about 400 KB
  function kecilkan(f) {
    return new Promise(function (ok, no) {
      var g = new Image(), u = URL.createObjectURL(f);
      g.onload = function () {
        URL.revokeObjectURL(u);
        var c = document.createElement('canvas'), sisi = 1600, mutu = 0.7, t = '';
        for (var i = 0; i < 7; i++) {
          var z = Math.min(1, sisi / Math.max(g.naturalWidth, g.naturalHeight)), x;
          c.width = Math.max(1, Math.round(g.naturalWidth * z)); c.height = Math.max(1, Math.round(g.naturalHeight * z));
          x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
          t = c.toDataURL('image/jpeg', mutu).split(',')[1];
          if (t.length < 550000) break;
          if (mutu > 0.5) mutu -= 0.1; else sisi -= 250;
        }
        ok(t);
      };
      g.onerror = function () { URL.revokeObjectURL(u); no({ teks: 'Berkas ini bukan foto yang bisa dibaca. Pakai JPG atau PNG.' }); };
      g.src = u;
    });
  }
  function blob(d) { var b = atob(d.data), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: d.tipe }); }
  function unduh(id, nama) { return rpc('kursus_berkas', { siapa: id }).then(function (d) { A.unduh(blob(d), d.nama || nama || 'berkas'); }); }
  function foto(id, alt) {
    var g = el('img', null, { alt: alt }), a = el('a', g, { target: '_blank', 'class': 'ks-foto', title: 'Buka ukuran penuh' });
    rpc('kursus_berkas', { siapa: id }).then(function (d) { a.href = g.src = URL.createObjectURL(blob(d)); }, function () { g.alt = 'Foto tidak bisa dimuat'; });
    return a;
  }

  // ---- calendar of a month with the sessions of the chosen day (or of the coming days)
  function kalender(sesi, gambar) {
    var kini = Date.now(), hariIni = hariKe(kini), b = isoHari(kini).slice(0, 7), pilih = null, akar = el('div', null, { 'class': 'ks-kal' });
    var per = {};
    sesi.forEach(function (s) { var h = hariKe(s.mulai); (per[h] = per[h] || []).push(s); });
    function geser(n) { var d = new Date(b + '-15T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); b = d.toISOString().slice(0, 7); pilih = null; tampil(); }
    function tampil() {
      var awal = Date.parse(b + '-01T00:00:00Z') / HARI, d = new Date(awal * HARI), panjang = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(), kolom = (d.getUTCDay() + 6) % 7, sel = [];
      for (var i = 0; i < kolom; i++) sel.push(el('span'));
      for (i = 0; i < panjang; i++) (function (h) {
        var L = per[h] || [], hidup = L.filter(function (s) { return s.status !== 'batal'; });
        sel.push(el('button', [String(h - awal + 1), L.length ? el('i', null, { 'data-s': hidup.length ? hidup.some(function (s) { return s.ajar; }) ? 'ajar' : 'ada' : 'batal' }) : ''], { type: 'button', 'aria-pressed': String(pilih === h), 'aria-current': h === hariIni ? 'date' : null,
          'aria-label': tanggal(h * HARI) + (L.length ? ', ' + L.length + ' sesi' : ''), onclick: function () { pilih = pilih === h ? null : h; tampil(); } }));
      })(awal + i);
      var L = pilih != null ? per[pilih] || [] : sesi.filter(function (s) { return isoHari(s.mulai).slice(0, 7) === b && (hariKe(s.mulai) >= hariIni || b < isoHari(kini).slice(0, 7)); });
      akar.replaceChildren(
        el('div', [A.tombol('‹', function () { geser(-1); }, true, { 'aria-label': 'Bulan sebelumnya' }), el('strong', bulan(awal * HARI), { 'aria-live': 'polite' }), A.tombol('›', function () { geser(1); }, true, { 'aria-label': 'Bulan berikutnya' })], { 'class': 'ks-kal-atas' }),
        el('div', ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(function (h) { return el('b', h); }).concat(sel), { 'class': 'ks-kal-bulan' }),
        el('div', L.length ? L.map(gambar) : el('p', pilih != null ? 'Tidak ada sesi pada ' + tanggal(pilih * HARI) + '.' : 'Tidak ada sesi lagi di bulan ini.', { 'class': 'muted' }), { 'class': 'ks-agenda' }));
    }
    tampil();
    return akar;
  }
  // an .ics file for the calendar of a phone
  function ics(sesi) {
    function w(t) { return new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''); }
    function t(x) { return String(x || '').replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'); }
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kelas//ID'];
    sesi.filter(function (s) { return s.status === 'jadwal' && s.mulai > Date.now(); }).forEach(function (s) {
      L.push('BEGIN:VEVENT', 'UID:sesi-' + s.no + '@' + location.hostname, 'DTSTAMP:' + w(Date.now()), 'DTSTART:' + w(s.mulai), 'DTEND:' + w(s.mulai + s.menit * 60000), 'SUMMARY:' + t(s.nama + (s.judul ? ': ' + s.judul : '')), 'LOCATION:' + t(s.tempat), 'END:VEVENT');
    });
    A.unduh(L.concat('END:VCALENDAR').join('\r\n'), 'jadwal-kelas.ics', 'text/calendar');
  }
  function statusSesi(s) {
    var akhir = s.mulai + s.menit * 60000, t = Date.now();
    return s.status === 'batal' ? ['Dibatalkan', 'batal'] : s.status === 'selesai' ? ['Jurnal terisi', 'beres'] : t < s.mulai ? ['Akan datang', ''] : t < akhir ? ['Sedang berlangsung', 'jalan'] : /^(murid|wali)$/.test(document.documentElement.getAttribute('data-mode')) ? ['Belum ada catatan', ''] : ['Menunggu jurnal', 'tunggu'];
  }
  // "join" from a quarter of an hour before a session until its end
  function masukSesi(s) { return s.status === 'jadwal' && Date.now() < s.mulai + s.menit * 60000 ? tautan(s.tempat, 'Masuk kelas', 'btn') : ''; }

  // how far something is, on a small ruler; dari also sets the marks
  function ukur(n, dari, label) {
    var x = el('div', el('span'), { 'class': 'rk-ukur', role: 'img', 'aria-label': label });
    x.style.setProperty('--n', Math.min(40, Math.max(1, dari))); x.firstChild.style.width = (dari ? Math.min(100, 100 * n / dari) : 0) + '%';
    if (!n) x.firstChild.style.border = 0;
    return x;
  }
  function saring(opsi, kini, pilih, nama) {
    var x = el('div', null, { 'class': 'rk-saring', role: 'group', 'aria-label': nama });
    opsi.forEach(function (o) { x.appendChild(el('button', o[1], { type: 'button', 'aria-pressed': String(o[0] === kini), onclick: function (ev) { A.$all('button', x).forEach(function (b) { b.setAttribute('aria-pressed', String(b === ev.currentTarget)); }); pilih(o[0]); } })); });
    return x;
  }

  window.Kursus = { kenali: kenali, lihatTautan: lihatTautan, A: A, ROOT: ROOT, cfg: cfg, rpc: rpc, tanggal: tanggal, tglPendek: tglPendek, tglIso: tglIso, bulan: bulan, jam: jam, rentang: rentang, hariKe: hariKe, isoHari: isoHari, keInput: keInput, dariInput: dariInput, kapan: kapan, rupiah: rupiah, JENIS: JENIS, SATUAN: SATUAN, harga: harga,
    pilihan: pilihan, centang: centang, baris: baris, kosong: kosong, kosongHalaman: kosongHalaman, pil: pil, paragraf: paragraf, tautan: tautan, berTautan: berTautan, wa: wa, sudut: sudut, wajibMasuk: wajibMasuk, galatHalaman: galatHalaman, param: param, tab: tab, layar: layar, remah: remah, judul: judul, ukur: ukur, saring: saring, warna: window.PBWarna, latex: latex, isiSoal: isiSoal, jawaban: jawaban, percakapan: percakapan,
    bacaBerkas: bacaBerkas, kecilkan: kecilkan, unduh: unduh, foto: foto, kalender: kalender, ics: ics, statusSesi: statusSesi, masukSesi: masukSesi };
})();

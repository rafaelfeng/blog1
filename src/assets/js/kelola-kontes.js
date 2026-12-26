// kelola-kontes.html: make contests, follow them live, mark essays, announce results. Every call
// goes to a function in supabase/skema.sql that checks who is asking. Problems are typed in LaTeX
// and rendered here (tex.js), so nothing about a contest passes through the public repository.
// Addresses: ?k=<slug>&t=<tab>, ?ubah=<slug>, ?baru; other parts of the address (?o=) stay.
(function () {
  'use strict';
  var S = window.PBServer, Lib = window.KontesLib, A = window.KontesAlat, akar = document.querySelector('[data-kk]');
  if (!akar || !S) return;
  var $ = A.$, $all = A.$all, el = A.el, tombol = A.tombol, rpc = A.rpc, bilang = A.bilang, gagal = A.gagal;
  function ganti(isi) { akar.replaceChildren.apply(akar, [].concat(isi).filter(Boolean)); }
  function muat(t) { ganti(el('p', t || 'Memuat…', { 'class': 'ka-muat', role: 'status' })); }
  function galat(e, lagi) { ganti(el('div', [el('strong', A.pesan(e)), el('p', [tombol('Coba lagi', lagi), tombol('Semua kontes', function () { buka({}); }, true)], { 'class': 'akun-actions' })], { 'class': 'ka-kosong', role: 'alert' })); }
  function kosong(judul, ket, aksi) { return el('div', [el('strong', judul), ket ? el('p', ket) : '', aksi], { 'class': 'ka-kosong' }); }
  function kini() { return Date.now() + geser; }
  var geser = 0; // clock of the server minus the clock of this device

  // ---- addresses
  var jaga = null; // asks before leaving a form with changes
  function alamat(x) {
    var q = new URLSearchParams(location.search);
    ['k', 't', 'ubah', 'baru', 'salin'].forEach(function (n) { q.delete(n); });
    Object.keys(x).forEach(function (n) { if (x[n] != null) q.set(n, x[n]); });
    var t = q.toString().replace(/=(?=&|$)/g, '');
    return location.pathname + (t ? '?' + t : '');
  }
  function buka(x, diam) {
    if (jaga && !jaga()) return;
    jaga = null;
    history[diam ? 'replaceState' : 'pushState'](null, '', alamat(x)); rute();
  }
  function tautan(teks, x, kelas) {
    return el('a', teks, { href: alamat(x), 'class': kelas, onclick: function (ev) { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); buka(x); } });
  }
  function halaman(k) { return k.asal === 'kelola' ? 'kontes/ikut/index.html?k=' + k.slug : 'kontes/' + k.slug + '/index.html'; }
  function mb(n) { return A.angka(Math.round(n / 104857.6) / 10) + ' MB'; }

  // ---------------------------------------------------------------- LaTeX
  // pictures (TikZ, Asymptote) are finished SVG in what is saved; gambar-tex.js compiles them
  var G = window.PBGambar;
  G.penulis = true;
  function renderAman(src) { try { return G.render(src); } catch (e) { return '<p class="kt-galat">' + OSNTex.escapeHtml(e.message) + '</p>'; } }
  function jawabanHtml(j) { return j ? G.render(/\$/.test(j) || /^[A-Ea-e]$/.test(j) ? j : '$' + j + '$') : ''; }

  // ---------------------------------------------------------------- list
  function keadaan(k) {
    if (!k.terbit) return ['draf', 'Draf'];
    var s = Lib.status(k, kini());
    if (s !== 'selesai') return [s, s === 'nanti' ? 'Akan datang' : 'Berlangsung'];
    return ['selesai', !k.rilis ? 'Perlu diumumkan' : kini() >= k.hasil ? 'Hasil sudah keluar' : 'Menunggu waktu hasil'];
  }
  function ubin(isi) { // [[label, value, note, warn]]
    return el('dl', isi.filter(Boolean).map(function (x) { return el('div', [el('dt', x[0]), el('dd', [String(x[1]), x[2] ? el('small', x[2]) : ''])], { 'class': x[3] ? 'perlu' : '' }); }), { 'class': 'ka-ubin' });
  }
  var pilihan = { cari: '', saring: 'semua' };
  function daftar() {
    muat();
    return rpc('kelola_kontes').then(function (d) {
      if (d.length && d[0].arsip === undefined) throw { kode: 'PGRST202' };
      var foto = d.reduce(function (n, k) { return n + k.foto; }, 0), hidup = d.filter(function (k) { return !k.arsip; });
      function jumlah(n) { return hidup.reduce(function (s, k) { return s + (k[n] || 0); }, 0); }
      var tempat = el('ul', null, { 'class': 'ka-kontes' }), hampa = el('div');
      function cocok(k) {
        var s = keadaan(k)[0], p = pilihan.saring;
        return (p === 'arsip' ? k.arsip : !k.arsip && (p === 'semua' || p === s)) && k.nama.toLowerCase().indexOf(pilihan.cari.toLowerCase()) >= 0;
      }
      function gambar() {
        var x = d.filter(cocok);
        tempat.replaceChildren.apply(tempat, x.map(baris));
        hampa.replaceChildren.apply(hampa, x.length || !d.length ? [] : [kosong('Tidak ada kontes yang cocok.', 'Ubah pencarian atau saringannya.')]);
        $all('.ka-chip', chips).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === pilihan.saring)); });
      }
      var chips = el('div', [['semua', 'Semua'], ['jalan', 'Berlangsung'], ['nanti', 'Akan datang'], ['selesai', 'Selesai'], ['draf', 'Draf'], ['arsip', 'Arsip']].map(function (s) {
        var n = d.filter(function (k) { return s[0] === 'arsip' ? k.arsip : !k.arsip && (s[0] === 'semua' || keadaan(k)[0] === s[0]); }).length;
        return n || s[0] === 'semua' ? el('button', s[1] + ' ' + n, { type: 'button', 'class': 'ka-chip', 'data-s': s[0], onclick: function () { pilihan.saring = s[0]; gambar(); } }) : '';
      }), { 'class': 'ka-chips', role: 'group', 'aria-label': 'Saring kontes' });
      var cari = el('input', null, { type: 'search', placeholder: 'Cari nama kontes', 'aria-label': 'Cari nama kontes', oninput: function () { pilihan.cari = cari.value; gambar(); } });
      cari.value = pilihan.cari;
      ganti([
        el('div', [el('p', 'Buat kontes, pantau peserta, koreksi uraian, dan umumkan hasil dari sini.', { 'class': 'muted' }), tombol('Buat kontes', function () { buka({ baru: '' }); })], { 'class': 'ka-atas' }),
        d.length ? ubin([['Kontes terbit', hidup.filter(function (k) { return k.terbit; }).length], ['Peserta', A.angka(jumlah('peserta'))],
          ['Uraian belum dinilai', A.angka(jumlah('belum')), null, jumlah('belum') > 0], ['Pertanyaan belum dijawab', A.angka(jumlah('tanya')), null, jumlah('tanya') > 0]]) : '',
        d.length ? el('div', [chips, cari], { 'class': 'ka-saring' }) : kosong('Belum ada kontes.', 'Kontes pertama bisa siap dalam beberapa menit. Soalnya bisa diimpor sekaligus dari berkas .tex.', tombol('Buat kontes pertama', function () { buka({ baru: '' }); })),
        tempat, hampa,
        foto ? el('p', 'Foto jawaban memakai ' + mb(foto) + ' dari 350 MB. Hapus foto kontes lama dari tab Hasil jika hampir penuh; nilainya tetap tersimpan.', { 'class': 'muted' }) : '',
      ]);
      gambar();
    });
  }
  function baris(k) {
    var s = keadaan(k), perlu = [
      k.tanya && k.tanya + ' pertanyaan belum dijawab', k.belum && k.belum + ' uraian belum dinilai',
      s[1] === 'Perlu diumumkan' && !k.belum && 'Hasil siap diumumkan'].filter(Boolean);
    return el('li', [
      el('div', [el('p', [A.pil(s[0], s[1]), k.asal === 'kelola' ? '' : el('span', 'Dari GitHub', { 'class': 'mono-dim' })], { 'class': 'kt-card-top' }), el('h2', tautan(k.nama, { k: k.slug })),
        el('p', A.jamPendek(k.mulai) + ' sampai ' + A.jamPendek(k.selesai) + ' WIB', { 'class': 'muted' }),
        perlu.length ? el('p', perlu.map(function (t) { return el('span', t); }), { 'class': 'ka-perlu' }) : '']),
      el('dl', [['Peserta', k.peserta], ['Pendaftar', k.pendaftar], ['Soal', Lib.jumlahSoal(k) || '0']].map(function (x) { return el('div', [el('dt', x[0]), el('dd', String(x[1]))]); }), { 'class': 'ka-info3' }),
      el('div', [tautan(k.terbit ? 'Buka dasbor' : 'Lanjutkan draf', k.terbit ? { k: k.slug } : { ubah: k.slug }, 'btn'), menu(k)], { 'class': 'ka-aksi' }),
    ]);
  }
  // less frequent actions, behind one button
  function menu(k, sesudah) {
    sesudah = sesudah || function () { daftar().catch(gagal); };
    var isi = [
      k.asal === 'kelola' && [k.terbit ? 'Ubah kontes' : 'Ubah draf', function () { buka({ ubah: k.slug }); }],
      k.asal === 'kelola' && ['Duplikat', function () { buka({ baru: '', salin: k.slug }); }],
      ['Lihat halaman peserta', function () { window.open(halaman(k), '_blank'); }],
      k.terbit && ['Salin tautan untuk peserta', function () { A.salin(new URL(halaman(k), location.href).href, 'Tautan disalin.'); }],
      k.terbit && [k.arsip ? 'Keluarkan dari arsip' : 'Arsipkan', function () { rpc('kelola_kontes_arsip', { slug: k.slug, ya: !k.arsip }).then(function () { bilang(k.arsip ? 'Kontes tampil lagi di daftar.' : 'Kontes diarsipkan. Halamannya tetap bisa dibuka lewat tautan.', 'ok'); sesudah(); }).catch(gagal); }],
      k.asal === 'kelola' && ['Hapus…', function () { hapus(k); }, true],
    ].filter(Boolean);
    var d = el('details', [el('summary', 'Lainnya', { 'class': 'btn btn-ghost', 'aria-label': 'Tindakan lain untuk ' + k.nama }), el('div', isi.map(function (x) { return el('button', x[0], { type: 'button', 'class': x[2] ? 'bahaya' : '', onclick: function () { d.open = false; x[1](); } }); }))], { 'class': 'ka-menu' });
    return d;
  }
  document.addEventListener('click', function (ev) { $all('.ka-menu[open]').forEach(function (d) { if (!d.contains(ev.target)) d.open = false; }); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') $all('.ka-menu[open]').forEach(function (d) { d.open = false; $('summary', d).focus(); }); });
  function hapus(k) {
    var x = k.peserta ? A.isian('Ketik nama kontes untuk melanjutkan', { type: 'text', autocomplete: 'off', required: true }) : null;
    A.dialog('Hapus ' + k.nama + '?', [el('p', k.peserta ? 'Jawaban, foto, dan nilai ' + k.peserta + ' peserta ikut terhapus dan tidak bisa dikembalikan. Kalau hanya ingin menyembunyikannya, pakai Arsipkan.' : 'Kontes ini belum punya peserta. Soalnya ikut terhapus dan tidak bisa dikembalikan.'), x], 'Hapus kontes', function () {
      if (x && x.masukan.value.trim() !== k.nama) throw { teks: 'Namanya belum sama. Ketik persis: ' + k.nama };
      return rpc('kelola_kontes_hapus', x ? { slug: k.slug, nama: x.masukan.value } : { slug: k.slug });
    }, true).then(function (ya) { if (ya) { bilang('Kontes dihapus.', 'ok'); buka({}, true); } });
  }

  // ---------------------------------------------------------------- dashboard of one contest
  var jamPantau = 0, jamDetik = 0;
  function dasbor(slug, tab) {
    clearInterval(jamPantau); clearInterval(jamDetik);
    var d = null, tab_, cariOrang = '', saringOrang = 'semua', sedang = false;
    muat();
    function ambil() {
      var t0 = Date.now();
      return rpc('kelola_pantau', { slug: slug }).then(function (x) {
        geser = Math.round(x.sekarang - (t0 + Date.now()) / 2); d = x;
        if (!d.kontes) throw { teks: 'Kontes ini tidak ditemukan.' };
      });
    }
    // every 15 s while the contest runs, every minute otherwise; not while someone types or the page is hidden
    function segar(paksa) {
      if (sedang || (!paksa && (document.hidden || $('dialog[open]')))) return Promise.resolve();
      sedang = true;
      return ambil().then(function () { sedang = false; if (paksa || !menulis()) gambar(); else kepala(); tanda.textContent = 'Diperbarui ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); tanda.className = 'muted'; }, function (e) {
        sedang = false; tanda.textContent = 'Belum bisa memperbarui: ' + A.pesan(e); tanda.className = 'login-msg no';
      });
    }
    function menulis() { var f = document.activeElement; return (f && tempat.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) || !!$('.ka-menu[open]', tempat) || tab_ === 'uraian' || $all('textarea', tempat).some(function (x) { return x.value.trim(); }); }
    var tanda = el('p', '', { 'class': 'muted', role: 'status' }), atas = el('div'), tabs = el('div', null, { 'class': 'ka-tabs ka-tabs-utama', role: 'tablist', 'aria-label': 'Bagian dasbor' }), tempat = el('div', null, { role: 'tabpanel', 'class': 'ka-isi' });

    function hitungan() {
      var now = kini(), p = d.peserta, sah = p.filter(function (x) { return !x.gugur; });
      return { semua: p.length, kerja: p.filter(function (x) { return !x.kumpul; }).length, aktif: p.filter(function (x) { return !x.kumpul && x.aktif && now - x.aktif < 90000; }).length,
        kumpul: p.filter(function (x) { return x.kumpul; }).length, daftar: d.terdaftar.length, tanya: d.tanya.filter(function (t) { return t.jawaban == null; }).length, sah: sah };
    }
    function kepala() {
      var k = d.kontes, s = keadaan(k), h = hitungan();
      k.peserta = h.semua;
      var hitung = el('strong', '', { 'data-hitung': '' });
      atas.replaceChildren(el('div', [
        el('div', [el('p', [A.pil(s[0], s[1]), k.arsip ? el('span', 'Diarsipkan', { 'class': 'mono-dim' }) : ''], { 'class': 'kt-card-top' }), el('h1', k.nama), el('p', [A.jamPendek(k.mulai) + ' sampai ' + A.jamPendek(k.selesai) + ' WIB · ' + Lib.jumlahSoal(k) + ' · ' + Lib.lama(k.durasi)])]),
        el('div', [hitung, el('div', [k.asal === 'kelola' ? tautan('Ubah', { ubah: slug }, 'btn') : '', menu(k, function () { segar(true); })], { 'class': 'ka-aksi' })], { 'class': 'ka-dasbor-kanan' }),
      ], { 'class': 'ka-dasbor' }));
      detik();
      var T = [['ringkasan', 'Ringkasan'], ['peserta', 'Peserta', h.semua], ['jawaban', 'Jawaban'], k.uraian ? ['uraian', 'Koreksi uraian', d.belum || '', d.belum] : null, ['pesan', 'Pertanyaan', h.tanya || '', h.tanya], k.uraian ? ['korektor', 'Korektor'] : null, ['pengawasan', 'Pengawasan'], ['hasil', 'Hasil']].filter(Boolean);
      if (!T.some(function (t) { return t[0] === tab_; })) tab_ = 'ringkasan';
      var fokus = tabs.contains(document.activeElement), geser = tabs.scrollLeft, baru = !tabs.firstChild;
      tabs.replaceChildren.apply(tabs, T.map(function (t) {
        return el('button', [el('span', t[1]), t[2] !== '' && t[2] != null ? el('small', String(t[2]), { 'class': t[3] ? 'perlu' : '' }) : ''], { type: 'button', role: 'tab', 'class': 'ka-tab', 'aria-selected': String(t[0] === tab_), tabindex: t[0] === tab_ ? '0' : '-1', 'data-tab': t[0], onclick: function () { pindah(t[0]); } });
      }));
      var b = $('[aria-selected=true]', tabs);
      tabs.scrollLeft = baru ? b.offsetLeft - tabs.offsetLeft - 20 : geser; // on a phone the open tab may be outside the view
      if (fokus) b.focus();
    }
    tabs.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
      var b = $all('button', tabs), i = b.indexOf(document.activeElement) + (ev.key === 'ArrowRight' ? 1 : -1);
      if (b[i]) pindah(b[i].dataset.tab);
    });
    function pindah(t) { tab_ = t; history.replaceState(null, '', alamat({ k: slug, t: t === 'ringkasan' ? null : t })); kepala(); $('[aria-selected=true]', tabs).scrollIntoView({ block: 'nearest', inline: 'nearest' }); isiTab(); }
    function detik() {
      var x = $('[data-hitung]', atas), k = d && d.kontes;
      if (!x || !k) return;
      var now = kini(), s = Lib.status(k, now);
      x.textContent = !k.terbit ? 'Belum terbit' : s === 'nanti' ? 'Mulai dalam ' + A.sisa(k.mulai - now) : s === 'jalan' ? 'Ditutup dalam ' + A.sisa(k.selesai - now) : now < k.hasil ? 'Hasil dalam ' + A.sisa(k.hasil - now) : '';
      $all('[data-sisa]', tempat).forEach(function (y) { y.textContent = A.sisa(Math.max(0, Number(y.dataset.sisa) - now)); });
    }
    function gambar() { kepala(); if (tab_ !== 'uraian') isiTab(); }
    function isiTab() {
      var f = { ringkasan: ringkasan, peserta: peserta, jawaban: jawaban, uraian: uraian, pesan: pesanTab, korektor: korektor, pengawasan: pengawasan, hasil: hasil }[tab_];
      f(); detik();
    }
    function isi(x) { tempat.replaceChildren.apply(tempat, [].concat(x).filter(Boolean)); }
    // for tabs with a call of their own: keeps what is shown until the answer is there
    function dari(nama, x, f) {
      var t = tab_;
      if (tempat.dataset.tab !== t) isi(el('p', 'Memuat…', { 'class': 'ka-muat', role: 'status' }));
      tempat.dataset.tab = t;
      rpc(nama, x).then(function (r) { if (tab_ === t && document.contains(tempat)) f(r); }, function (e) { if (tab_ === t) isi(el('div', [el('strong', A.pesan(e)), tombol('Coba lagi', isiTab)], { 'class': 'ka-kosong' })); });
    }

    // ---- overview
    function langkah() {
      var k = d.kontes, now = kini(), h = hitungan(), usai = now >= k.selesai, L = [];
      function l(beres, t, ket, aksi) { L.push({ beres: beres, t: t, ket: ket, aksi: aksi }); }
      l(k.terbit, 'Terbitkan kontes', k.terbit ? 'Kontes terlihat di daftar kontes.' : 'Draf hanya terlihat olehmu.', !k.terbit && tautan('Buka draf', { ubah: slug }, 'btn btn-ghost'));
      if (k.uraian) l(false, 'Tunjuk korektor', 'Boleh dilewati kalau kamu mengoreksi sendiri.', !usai && tombol('Atur korektor', function () { pindah('korektor'); }, true));
      if (h.tanya) l(false, 'Jawab ' + h.tanya + ' pertanyaan peserta', 'Peserta menunggu di ruang kontes.', tombol('Jawab', function () { pindah('pesan'); }));
      if (usai && k.uraian) l(!d.belum, 'Koreksi uraian', d.belum ? d.belum + ' lembar belum dinilai.' : 'Semua lembar yang masuk sudah dinilai.', d.belum && tombol('Mulai mengoreksi', function () { pindah('uraian'); }));
      if (usai) l(false, 'Periksa kunci jawaban', 'Lihat jawaban yang sering ditulis peserta. Jawaban lain yang juga benar bisa diterima.', tombol('Lihat jawaban', function () { pindah('jawaban'); }, true));
      if (usai) l(k.rilis && now >= k.hasil, 'Umumkan hasil', k.rilis ? (now >= k.hasil ? 'Peserta sudah bisa melihat nilai dan papan skor.' : 'Hasil keluar otomatis ' + A.jamPendek(k.hasil) + ' WIB.') : 'Hasil tertahan sampai kamu mengumumkannya.', !k.rilis && tombol('Buka tab Hasil', function () { pindah('hasil'); }, !!d.belum));
      return el('ul', L.map(function (x) { return el('li', [el('span', x.beres ? '✓' : '', { 'class': 'ka-cek' + (x.beres ? ' beres' : ''), role: 'img', 'aria-label': x.beres ? 'Selesai' : 'Belum' }), el('div', [el('strong', x.t), el('p', x.ket, { 'class': 'muted' })]), x.aksi || '']); }), { 'class': 'ka-langkah' });
    }
    function ringkasan() {
      var k = d.kontes, h = hitungan(), s = keadaan(k)[0], n = h.sah.filter(function (x) { return x.kumpul; }).map(function (x) { return x.nilai; });
      tempat.dataset.tab = tab_;
      isi([
        ubin([['Terdaftar, belum mulai', h.daftar], ['Sedang mengerjakan', h.kerja, h.kerja ? h.aktif + ' terhubung sekarang' : null], ['Sudah mengumpulkan', h.kumpul], k.uraian ? ['Uraian belum dinilai', d.belum, null, s === 'selesai' && d.belum > 0] : ['Pertanyaan', h.tanya, null, h.tanya > 0]]),
        el('div', [
          el('section', [el('h2', 'Langkah berikutnya'), langkah()], { 'class': 'kk-kotak' }),
          el('div', [
            s === 'jalan' ? el('section', [el('h2', 'Saat kontes berlangsung'), el('p', [tombol('Kirim pengumuman', umumkanPesan), tombol('Tambah waktu untuk semua', function () { waktu(null); }, true)], { 'class': 'akun-actions' })], { 'class': 'kk-kotak' }) : '',
            n.length ? el('section', [el('h2', 'Sebaran nilai'), sebaran(n, d.peserta[0].maks), el('p', 'Rata-rata ' + A.angka(rata(n)) + ', median ' + A.angka(median(n)) + ', tertinggi ' + A.angka(Math.max.apply(null, n)) + ' dari ' + A.angka(d.peserta[0].maks) + '.' + (d.belum ? ' Uraian yang belum dinilai dihitung 0.' : ''), { 'class': 'muted' })], { 'class': 'kk-kotak' }) : '',
            el('section', [el('h2', 'Jadwal'), el('dl', [['Mulai', k.mulai], ['Ditutup', k.selesai], ['Hasil', k.hasil]].map(function (x) { return el('div', [el('dt', x[0]), el('dd', Lib.waktu(x[1]))]); }).concat(el('div', [el('dt', 'Tautan'), el('dd', el('a', 'Halaman peserta', { href: halaman(k), target: '_blank' }))])), { 'class': 'kt-facts' })], { 'class': 'kk-kotak' }),
          ]),
        ], { 'class': 'ka-dua' }),
      ]);
    }
    function rata(n) { return n.reduce(function (a, b) { return a + b; }, 0) / n.length; }
    var median = Lib.median;
    // how many participants per range of scores
    function sebaran(n, maks) {
      var kel = Lib.sebaran(n, maks), puncak = Math.max.apply(null, kel.map(function (x) { return x.n; }));
      return el('table', [el('caption', 'Jumlah peserta menurut nilai', { 'class': 'kt-sr' }), el('tbody', kel.map(function (x) {
        return el('tr', [el('th', x.b > x.a ? x.a + '–' + x.b : String(x.a), { scope: 'row' }), el('td', [el('span', null, { 'class': 'ka-batang', style: 'width:' + (x.n ? Math.max(2, 82 * x.n / puncak) : 0) + '%' }), el('span', String(x.n))], { title: x.n + ' peserta dengan nilai ' + x.a + (x.b > x.a ? ' sampai ' + x.b : '') })]);
      }))], { 'class': 'ka-sebaran' });
    }

    // ---- participants
    function statusOrang(p) {
      if (p.gugur) return ['gugur', 'Didiskualifikasi'];
      if (p.kumpul) return ['kumpul', 'Mengumpulkan'];
      return p.aktif && kini() - p.aktif < 90000 ? ['aktif', 'Mengerjakan'] : ['putus', 'Tidak terhubung'];
    }
    function peserta() {
      tempat.dataset.tab = tab_;
      var k = d.kontes, now = kini(), jumlahSoal = k.isian + k.uraian;
      if (!d.peserta.length && !d.terdaftar.length) { isi(kosong('Belum ada peserta.', 'Bagikan tautan halaman kontes. Anggota bisa mendaftar sebelum kontes dimulai.', tombol('Salin tautan', function () { A.salin(new URL(halaman(k), location.href).href, 'Tautan disalin.'); }))); return; }
      var badan = el('tbody'), hampa = el('p', 'Tidak ada yang cocok.', { 'class': 'muted' });
      var cari = el('input', null, { type: 'search', placeholder: 'Cari nama, sekolah, atau email', 'aria-label': 'Cari peserta', oninput: function () { cariOrang = cari.value; barisan(); } });
      cari.value = cariOrang;
      var S_ = [['semua', 'Semua'], ['aktif', 'Mengerjakan'], ['putus', 'Tidak terhubung'], ['kumpul', 'Mengumpulkan'], ['daftar', 'Belum mulai'], ['gugur', 'Didiskualifikasi']];
      var semua = d.peserta.map(function (p) { return { p: p, s: statusOrang(p) }; }).concat(d.terdaftar.map(function (p) { return { p: p, s: ['daftar', 'Belum mulai'] }; }));
      var chips = el('div', S_.map(function (s) {
        var n = semua.filter(function (x) { return s[0] === 'semua' || x.s[0] === s[0]; }).length;
        return n ? el('button', s[1] + ' ' + n, { type: 'button', 'class': 'ka-chip', 'data-s': s[0], onclick: function () { saringOrang = s[0]; barisan(); } }) : '';
      }), { 'class': 'ka-chips', role: 'group', 'aria-label': 'Saring peserta' });
      function barisan() {
        var c = cariOrang.toLowerCase(), x = semua.filter(function (o) { return (saringOrang === 'semua' || o.s[0] === saringOrang) && [o.p.nama, o.p.sekolah, o.p.email, o.p.provinsi].join(' ').toLowerCase().indexOf(c) >= 0; });
        $all('button', chips).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === saringOrang)); });
        hampa.hidden = x.length > 0;
        badan.replaceChildren.apply(badan, x.map(function (o) {
          var p = o.p, mulai = !!p.id, kerja = mulai && !p.kumpul;
          return el('tr', [
            el('td', [el('strong', p.nama), el('small', [p.sekolah, p.provinsi].filter(Boolean).join(', ')), el('small', [p.email, p.wa].filter(Boolean).join(' · '))]),
            el('td', [el('span', o.s[1], { 'class': 'ka-orang', 'data-s': o.s[0] }), p.gugur && p.alasan ? el('small', p.alasan) : '', kerja && p.aktif && now - p.aktif > 90000 ? el('small', 'Terakhir ' + A.lalu(now - p.aktif)) : ''], { 'data-judul': 'Status' }),
            el('td', mulai ? [p.terjawab + (p.foto || 0) + ' / ' + jumlahSoal, A.maju(p.terjawab + (p.foto || 0), jumlahSoal, 'Terjawab')] : '–', { 'data-judul': 'Terjawab' }),
            el('td', !mulai ? 'Mendaftar ' + A.jamPendek(p.waktu) : kerja ? el('span', '', { 'data-sisa': p.batas }) : 'Kumpul ' + A.jamPendek(p.kumpul), { 'data-judul': kerja ? 'Sisa waktu' : 'Waktu' }),
            el('td', mulai ? A.angka(p.nilai) + ' / ' + A.angka(p.maks) : '–', { 'data-judul': 'Nilai sementara' }),
            el('td', mulai ? menuOrang(p) : ''),
          ]);
        }));
        detik();
      }
      isi([el('div', [chips, cari], { 'class': 'ka-saring' }),
        el('div', el('table', [el('thead', el('tr', ['Peserta', 'Status', 'Terjawab', 'Waktu', 'Nilai sementara', ''].map(function (t) { return el('th', t, { scope: 'col' }); }))), badan]), { 'class': 'ag-tabel ka-orang-tabel' }), hampa,
        el('p', [tombol('Unduh data peserta (CSV)', function () { unduhCsv(true); }, true), Lib.status(k, now) === 'jalan' ? tombol('Tambah waktu untuk semua', function () { waktu(null); }, true) : ''], { 'class': 'akun-actions' })]);
      barisan();
    }
    function menuOrang(p) {
      var keluar = d.kontes.rilis && kini() >= d.kontes.hasil, m = el('details', [el('summary', 'Atur', { 'class': 'btn btn-ghost', 'aria-label': 'Atur ' + p.nama }), el('div', [
        keluar ? null : ['Tambah waktu', function () { waktu(p); }], [p.gugur ? 'Batalkan diskualifikasi' : 'Diskualifikasi…', function () { gugur(p); }, !p.gugur], ['Ulangi dari awal…', function () { ulang(p); }, true],
      ].filter(Boolean).map(function (x) { return el('button', x[0], { type: 'button', 'class': x[2] ? 'bahaya' : '', onclick: function () { m.open = false; x[1](); } }); }))], { 'class': 'ka-menu' });
      return m;
    }
    function selesai(t) { return function (ya) { if (ya) { bilang(t, 'ok'); segar(true); } }; }
    function waktu(p) {
      var x = A.isian('Tambahan waktu (menit)', { type: 'number', min: 1, max: 600, step: 1, nilai: 10, required: true });
      A.dialog(p ? 'Tambah waktu untuk ' + p.nama : 'Tambah waktu untuk semua', [el('p', p ? (p.kumpul ? 'Dia sudah mengumpulkan. Dengan waktu tambahan, dia bisa melanjutkan mengerjakan mulai sekarang.' : 'Hanya batas waktu peserta ini yang berubah.') + ' Waktu hasil ikut mundur kalau batas barunya lebih malam.' : 'Batas semua peserta yang masih mengerjakan dan waktu tutup kontes mundur. Waktu di layar mereka ikut berubah dalam setengah menit.'), x], 'Tambah waktu',
        function () { return rpc('kelola_waktu', { slug: slug, peserta: p ? p.id : null, menit: Number(x.masukan.value) }); }).then(selesai('Waktu ditambah.'));
    }
    function gugur(p) {
      if (p.gugur) { rpc('kelola_gugur', { slug: slug, peserta: p.id, ya: false }).then(function () { selesai('Diskualifikasi dibatalkan.')(true); }).catch(gagal); return; }
      var x = A.isian('Alasan (peserta bisa membacanya)', { type: 'text', maxlength: 300, required: true });
      A.dialog('Diskualifikasi ' + p.nama + '?', [el('p', 'Peserta ini keluar dari papan skor dan tidak mendapat sertifikat. Jawabannya tetap tersimpan, dan keputusan ini bisa dibatalkan.'), x], 'Diskualifikasi', function () { return rpc('kelola_gugur', { slug: slug, peserta: p.id, ya: true, alasan: x.masukan.value }); }, true).then(selesai('Peserta didiskualifikasi.'));
    }
    function ulang(p) {
      A.dialog('Ulangi dari awal untuk ' + p.nama + '?', el('p', 'Semua jawaban, foto, dan nilainya dihapus dan tidak bisa dikembalikan. Dia bisa mulai lagi selama kontes masih dibuka.'), 'Hapus dan ulangi', function () { return rpc('kelola_ulang', { slug: slug, peserta: p.id }); }, true).then(selesai('Peserta bisa mulai lagi.'));
    }

    // ---- what the protection noted (jaga-atur.js); it has a button of its own to look again
    function pengawasan() {
      if (tempat.dataset.tab === tab_ && $('.pj-laporan', tempat)) return;
      tempat.dataset.tab = tab_; isi(window.PBJagaAtur.laporan('kontes', slug, 'peserta'));
    }
    // ---- answers per problem
    function jawaban() {
      dari('kelola_jawaban', { slug: slug }, function (r) {
        if (!r.peserta) { isi(kosong('Belum ada jawaban.', 'Setelah peserta mulai, di sini terlihat jawaban apa yang mereka tulis untuk setiap soal.')); return; }
        var berjalan = kini() < d.kontes.selesai;
        isi([el('p', 'Jawaban isian yang sama nilainya sudah digabung. Kalau ada jawaban lain yang juga benar, tekan Terima; nilai semua peserta langsung dihitung ulang.' + (berjalan ? ' Kontes masih berjalan, jadi angkanya masih berubah.' : ''), { 'class': 'muted' }),
          el('ol', r.soal.map(function (q) {
            var isian = q.jenis === 'isian', benar = q.jawab.reduce(function (n, j) { return n + (j.benar ? j.n : 0); }, 0), isi_ = q.jawab.reduce(function (n, j) { return n + j.n; }, 0), puncak = Math.max(r.peserta, 1);
            return el('li', [
              el('div', [el('strong', 'Soal ' + q.no), el('span', isian ? Math.round(100 * benar / puncak) + '% benar' : q.dinilai ? 'Rata-rata ' + A.angka(q.rata) + ' dari ' + A.angka(q.maks) : 'Belum dinilai', { 'class': 'ka-persen' }), isian ? A.maju(benar, r.peserta, 'Benar') : A.maju(q.rata || 0, q.maks, 'Rata-rata')], { 'class': 'ka-jawab-kepala' }),
              el('details', [el('summary', 'Soal' + (isian ? ' dan kunci' : '')), A.html(q.isi), isian ? el('div', [el('strong', 'Kunci: '), A.html(q.jawaban, 'kt-html')], { 'class': 'kt-kunci' }) : '']),
              isian ? (q.jawab.length ? el('table', [el('caption', 'Jawaban soal ' + q.no, { 'class': 'kt-sr' }), el('tbody', q.jawab.slice(0, 12).map(function (j) {
                return el('tr', [el('td', el('code', j.isi)), el('td', [el('span', null, { 'class': 'ka-batang' + (j.benar ? ' benar' : ''), style: 'width:' + Math.max(2, 70 * j.n / puncak) + '%' }), el('span', String(j.n))], { title: j.n + ' peserta' }), el('td', j.benar ? (j.lain ? 'Diterima' : 'Benar') : 'Salah', { 'class': j.benar ? 'ok' : 'no' }),
                  el('td', j.lain ? tombol('Batalkan', terima(q, j, false), true) : !j.benar && j.kanon ? tombol('Terima', terima(q, j, true), true) : '')]);
              }).concat(r.peserta > isi_ ? el('tr', [el('td', 'Kosong', { 'class': 'muted' }), el('td', [el('span', null, { 'class': 'ka-batang', style: 'width:' + Math.max(2, 70 * (r.peserta - isi_) / puncak) + '%' }), el('span', String(r.peserta - isi_))]), el('td'), el('td')]) : []))], { 'class': 'ka-jawab-tabel' }) : el('p', 'Belum ada yang menjawab.', { 'class': 'muted' })) : '',
            ], { 'class': 'kk-kotak' });
          }), { 'class': 'ka-jawab' }),
          r.umpan.length ? el('section', [el('h2', 'Masukan peserta'), el('p', 'Rata-rata ' + A.angka(rata(r.umpan.map(function (u) { return u.nilai; }))) + ' dari 5, dari ' + r.umpan.length + ' peserta.'), el('ul', r.umpan.filter(function (u) { return u.isi; }).map(function (u) { return el('li', [el('strong', u.nilai + ' dari 5'), el('p', u.isi)]); }), { 'class': 'ka-pesan' })], { 'class': 'kk-kotak' }) : '']);
      });
    }
    function terima(q, j, ya) { return function (ev) { ev.currentTarget.disabled = true; rpc('kelola_terima', { slug: slug, no: q.no, kanon: j.kanon, ya: ya }).then(function () { bilang(ya ? 'Jawaban "' + j.isi + '" diterima. Nilai dihitung ulang.' : 'Jawaban itu tidak lagi diterima.', 'ok'); jawaban(); }, function (e) { gagal(e); jawaban(); }); }; }

    // ---- marking
    function uraian() {
      tempat.dataset.tab = '';
      dari('kelola_uraian', { slug: slug }, function (r) {
        var meja = el('div');
        isi([r.menunggu ? el('p', r.menunggu + ' peserta masih mengerjakan atau mengunggah. Lembarnya muncul di sini setelah waktunya habis.', { 'class': 'ka-info' }) : '', meja]);
        A.meja(slug, r, meja, { berubah: function (x) { d.belum = x.lembar.filter(function (y) { return y.nilai == null; }).length; kepala(); } });
      });
    }

    // ---- questions and announcements
    function umumkanPesan() {
      var x = A.isian('Isi pengumuman', { rows: 4, maxlength: 1000, required: true });
      A.dialog('Kirim pengumuman', [el('p', 'Muncul di halaman kontes. Peserta yang sedang mengerjakan melihatnya dalam setengah menit.'), x], 'Kirim', function () { return rpc('kelola_pengumuman', { slug: slug, isi: x.masukan.value }); }).then(selesai('Pengumuman terkirim.'));
    }
    function pesanTab() {
      tempat.dataset.tab = tab_;
      isi(el('div', [
        el('section', [el('h2', 'Pertanyaan peserta'), d.tanya.length ? el('ul', d.tanya.map(function (t) {
          var x = el('textarea', null, { rows: 2, maxlength: 1000, 'aria-label': 'Jawaban untuk ' + t.nama }), umum = el('input', null, { type: 'checkbox' });
          return el('li', [el('p', [el('strong', t.nama), ' ', el('span', (t.soal ? 'Soal ' + t.soal + ' · ' : '') + A.lalu(kini() - t.waktu), { 'class': 'muted' })]), el('p', t.isi, { 'class': 'ka-tanya' }),
            t.jawaban != null ? el('p', [el('strong', 'Jawabanmu: '), t.jawaban]) : el('div', [x, el('label', [umum, ' Kirim juga ke semua peserta (tanpa nama penanya)'], { 'class': 'ka-centang' }),
              el('p', [tombol('Kirim jawaban', function (ev) { var b = ev.currentTarget; b.disabled = true; rpc('kelola_jawab_tanya', { nomor: t.no, jawaban: x.value, umum: umum.checked }).then(function () { x.value = ''; selesai('Jawaban terkirim.')(true); }, function (e) { b.disabled = false; gagal(e); }); }),
                el('button', 'Tidak ada komentar', { type: 'button', 'class': 'btn btn-ghost', onclick: function () { x.value = 'Tidak ada komentar.'; x.focus(); } })], { 'class': 'akun-actions' })])]);
        }), { 'class': 'ka-pesan' }) : el('p', 'Belum ada pertanyaan. Peserta bisa bertanya dari ruang kontes.', { 'class': 'muted' })], { 'class': 'kk-kotak' }),
        el('section', [el('h2', 'Pengumuman'), el('p', tombol('Kirim pengumuman', umumkanPesan)), d.pengumuman.length ? el('ul', d.pengumuman.map(function (p) {
          return el('li', [el('p', p.isi, { 'class': 'ka-tanya' }), el('p', [el('span', A.jamPendek(p.waktu) + ' WIB', { 'class': 'muted' }), tombol('Hapus', function () { A.dialog('Hapus pengumuman ini?', el('p', p.isi), 'Hapus', function () { return rpc('kelola_pengumuman_hapus', { nomor: p.no }); }, true).then(selesai('Pengumuman dihapus.')); }, true)], { 'class': 'ka-antara' })]);
        }), { 'class': 'ka-pesan' }) : el('p', 'Belum ada pengumuman.', { 'class': 'muted' })], { 'class': 'kk-kotak' }),
      ], { 'class': 'ka-dua' }));
    }

    // ---- correctors
    function korektor() {
      dari('kelola_pemeriksa', { slug: slug }, function gambarKorektor(r) {
        var awal = d.kontes.isian, nomor = []; for (var i = 1; i <= d.kontes.uraian; i++) nomor.push(awal + i);
        function atur(p) {
          var email = A.isian('Email akun korektor', { type: 'email', required: true, maxlength: 120, autocomplete: 'off', readonly: !!p, nilai: p ? p.email : '' }, p ? null : 'Orangnya harus sudah punya akun di situs ini, dan tidak ikut kontes ini.');
          var cek = nomor.map(function (n) { var c = el('input', null, { type: 'checkbox', value: n }); c.checked = !p || !p.soal || p.soal.indexOf(n) >= 0; return c; });
          A.dialog(p ? 'Atur bagian ' + p.nama : 'Tambah korektor', [email, el('fieldset', [el('legend', 'Soal yang dikoreksi')].concat(cek.map(function (c, i) { return el('label', [c, ' Soal ' + nomor[i]], { 'class': 'ka-centang' }); })))], 'Simpan', function () {
            var s = cek.filter(function (c) { return c.checked; }).map(function (c) { return Number(c.value); });
            if (!s.length) throw { teks: 'Pilih paling sedikit satu soal.' };
            return rpc('kelola_pemeriksa', { slug: slug, surel: email.masukan.value, ya: true, soal: s.length === nomor.length ? null : s }).then(function (x) { gambarKorektor(x); });
          }).then(function (ya) { if (ya) bilang('Korektor disimpan. Kirim tautan halaman koreksi kepadanya.', 'ok'); });
        }
        function hapusKorektor(p) { A.dialog('Hapus ' + p.nama + ' dari korektor?', el('p', 'Nilai yang sudah dia berikan tetap tersimpan.'), 'Hapus', function () { return rpc('kelola_pemeriksa', { slug: slug, surel: p.email, ya: false }).then(gambarKorektor); }, true); }
        var url = new URL('koreksi.html', location.href).href;
        isi([el('div', [el('p', 'Korektor hanya melihat lembar jawaban soal yang kamu berikan, tanpa nama peserta, dan baru setelah kontes ditutup. Halaman kelola tidak bisa mereka buka.', { 'class': 'muted' }), tombol('Tambah korektor', function () { atur(null); })], { 'class': 'ka-atas' }),
          r.length ? el('ul', r.map(function (p) {
            return el('li', [el('div', [el('p', A.pilKoreksi(p.status)), el('h3', p.nama), el('p', p.email, { 'class': 'muted' }), el('p', (p.soal ? 'Soal ' + p.soal.join(', ') : 'Semua soal uraian') + ' · ' + p.saya + ' lembar dia nilai' + (p.terakhir ? ' · terakhir ' + A.lalu(kini() - p.terakhir) : ''))]),
              el('div', [el('strong', p.dinilai + ' / ' + p.jumlah, { 'class': 'ka-angka' }), A.maju(p.dinilai, p.jumlah, 'Lembar dinilai'), el('div', [tombol('Atur bagian', function () { atur(p); }, true), tombol('Hapus', function () { hapusKorektor(p); }, true)], { 'class': 'ka-aksi' })], { 'class': 'ka-kor-kanan' })]);
          }), { 'class': 'ka-kor-daftar' }) : kosong('Belum ada korektor.', 'Tanpa korektor, kamu mengoreksi sendiri di tab Koreksi uraian.'),
          el('p', [tombol('Salin tautan halaman koreksi', function () { A.salin(url, 'Tautan disalin: ' + url); }, true)], { 'class': 'akun-actions' })]);
      });
    }

    // ---- results
    function hasil() {
      tempat.dataset.tab = tab_;
      var k = d.kontes, now = kini(), sah = hitungan().sah, usai = now >= k.selesai;
      if (!d.peserta.length) { isi(kosong('Belum ada nilai.', 'Peringkat muncul di sini setelah ada peserta yang mulai.')); return; }
      var b = Lib.peringkat(sah, k.medali), no = Object.keys(d.peserta[0].uraian).sort(function (x, y) { return x - y; }), M = {}, n = sah.map(function (x) { return x.nilai; });
      for (var i = k.isian + 1, u = []; i <= k.isian + k.uraian; i++) u.push(i);
      no = u; b.forEach(function (x) { if (x.medali) M[x.medali] = (M[x.medali] || 0) + 1; });
      var keluar = k.rilis && now >= k.hasil;
      isi([
        el('div', [el('div', [el('strong', keluar ? 'Hasil sudah keluar' : !usai ? 'Kontes belum ditutup' : k.rilis ? 'Hasil keluar otomatis ' + A.jamPendek(k.hasil) + ' WIB' : 'Hasil belum diumumkan'),
          el('p', keluar ? 'Peserta melihat nilai, pembahasan, dan papan skor' + (k.sertifikat ? ', dan bisa mengunduh sertifikat.' : '.') : d.belum ? d.belum + ' lembar uraian belum dinilai dan dihitung 0.' : k.uraian && !k.rilis ? 'Semua uraian sudah dinilai.' : 'Papan di bawah hanya terlihat olehmu.')]),
          usai ? (k.rilis ? tombol('Tahan hasil', function () { umumkan(false); }, true) : tombol('Umumkan hasil', function () { umumkan(true); })) : ''], { 'class': 'ka-umum' + (keluar ? ' keluar' : '') }),
        n.length ? ubin([['Peserta', sah.length, d.peserta.length > sah.length ? d.peserta.length - sah.length + ' didiskualifikasi' : null], ['Rata-rata', A.angka(rata(n)), 'median ' + A.angka(median(n))], ['Tertinggi', A.angka(Math.max.apply(null, n)), 'dari ' + A.angka(sah[0].maks)],
          k.medali ? ['Medali', (M.Emas || 0) + (M.Perak || 0) + (M.Perunggu || 0), (M.Emas || 0) + ' emas, ' + (M.Perak || 0) + ' perak, ' + (M.Perunggu || 0) + ' perunggu'] : null]) : '',
        el('div', el('table', [el('thead', el('tr', ['Peringkat', 'Nama', 'Sekolah', 'Provinsi'].concat(k.uraian ? ['Bagian A'].concat(no.map(function (x) { return 'Soal ' + x; })) : [], ['Nilai'], k.medali ? ['Penghargaan'] : []).map(function (t) { return el('th', t, { scope: 'col' }); }))),
          el('tbody', b.map(function (x) { return el('tr', [x.rank, x.nama, x.sekolah, x.provinsi].concat(k.uraian ? [A.angka(x.isian)].concat(no.map(function (q) { return x.uraian[q] == null ? '–' : A.angka(x.uraian[q]); })) : [], [A.angka(x.nilai)], k.medali ? [x.medali] : []).map(function (c) { return el('td', String(c)); })); }))]), { 'class': 'kt-tabel' }),
        el('p', [tombol('Unduh nilai (CSV)', function () { unduhCsv(false); }, true), k.asal === 'kelola' ? tombol('Atur batas medali', medali, true) : '',
          keluar ? tombol('Hapus foto jawaban…', hapusFoto, true) : ''], { 'class': 'akun-actions' }),
      ]);
    }
    function umumkan(ya) {
      var k = d.kontes, lagi = kini() < k.hasil;
      A.dialog(ya ? 'Umumkan hasil?' : 'Tahan hasil?', el('p', ya ? (d.belum ? d.belum + ' lembar uraian belum dinilai dan dihitung 0. ' : '') + (lagi ? 'Nilai, pembahasan, dan papan skor keluar otomatis ' + A.jamPendek(k.hasil) + ' WIB.' : 'Nilai, pembahasan, dan papan skor langsung terlihat oleh peserta.') + ' Setelah hasil keluar, korektor tidak bisa mengubah nilai lagi.' : 'Nilai, pembahasan, dan papan skor disembunyikan lagi dari peserta.'), ya ? 'Umumkan' : 'Tahan hasil',
        function () { return rpc('kelola_kontes_umumkan', { slug: slug, ya: ya }); }).then(selesai(ya ? (lagi ? 'Hasil akan keluar ' + A.jamPendek(k.hasil) + ' WIB.' : 'Hasil sudah bisa dilihat peserta.') : 'Hasil ditahan.'));
    }
    function hapusFoto() { A.dialog('Hapus foto jawaban?', el('p', 'Semua foto jawaban uraian kontes ini dihapus untuk memberi ruang. Nilai dan catatan korektor tetap tersimpan.'), 'Hapus foto', function () { return rpc('kelola_foto_hapus', { slug: slug }); }, true).then(selesai('Foto dihapus.')); }
    // the limits belong to the contest form, so they are changed there; this only shows what they give
    function medali() {
      var m = Object.assign({ emas: '', perak: '', perunggu: '' }, d.kontes.medali), n = hitungan().sah.map(function (x) { return x.nilai; }), ket = el('p', '', { 'class': 'ka-info' }), f = {};
      ['emas', 'perak', 'perunggu'].forEach(function (x) { f[x] = A.isian('Nilai minimal ' + x, { type: 'number', step: 'any', nilai: m[x], oninput: hitung }); });
      function ambilM() { var o = {}; Object.keys(f).forEach(function (x) { if (f[x].masukan.value !== '') o[x] = Number(f[x].masukan.value); }); return Object.keys(o).length ? o : null; }
      function hitung() { var o = ambilM(), c = {}; n.forEach(function (x) { var p = Lib.penghargaan(x, o); if (p) c[p] = (c[p] || 0) + 1; }); ket.textContent = 'Dengan batas ini: ' + (c.Emas || 0) + ' emas, ' + (c.Perak || 0) + ' perak, ' + (c.Perunggu || 0) + ' perunggu dari ' + n.length + ' peserta.'; }
      hitung();
      A.dialog('Batas medali', [el('div', [f.emas, f.perak, f.perunggu], { 'class': 'kk-baris' }), ket], 'Simpan', function () {
        var o = ambilM() || {};
        if ((o.emas != null && o.perak != null && o.emas < o.perak) || (o.perak != null && o.perunggu != null && o.perak < o.perunggu)) throw { teks: 'Batas emas harus paling tinggi, lalu perak, lalu perunggu.' };
        return rpc('kelola_medali', { slug: slug, medali: ambilM() });
      }).then(selesai('Batas medali disimpan.'));
    }
    function unduhCsv(orang) {
      rpc('kelola_kontes', { slug: slug }).then(function (p) {
        var k = d.kontes, no = []; for (var i = 1; i <= k.uraian; i++) no.push(k.isian + i);
        var sah = Lib.peringkat(p.filter(function (x) { return !x.gugur; }), k.medali), urut = sah.concat(p.filter(function (x) { return x.gugur; }));
        var isi_ = [['Peringkat', 'Nama', 'Sekolah', 'Provinsi', 'Email', 'WhatsApp', 'Status', 'Mulai', 'Kumpul', 'Bagian A'].concat(no.map(function (n) { return 'Soal ' + n; }), ['Nilai', 'Benar', 'Salah', 'Kosong', 'Penghargaan'])].concat(urut.map(function (r) {
          return [r.rank || '', r.nama, r.sekolah, r.provinsi, r.email, r.wa, r.gugur ? 'Didiskualifikasi' : r.kumpul ? 'Mengumpulkan' : 'Mengerjakan', A.jamPendek(r.mulai), A.jamPendek(r.kumpul), r.isian].concat(no.map(function (n) { return r.uraian[n]; }), [r.nilai, r.benar, r.salah, r.kosong, r.medali || '']);
        }), orang ? d.terdaftar.map(function (r) { return ['', r.nama, r.sekolah, r.provinsi, r.email, r.wa, 'Belum mulai']; }) : []);
        A.unduh(A.csv(isi_), slug + (orang ? '-peserta' : '-nilai') + '.csv');
      }).catch(gagal);
    }

    tab_ = tab || 'ringkasan';
    return ambil().then(function () {
      ganti([el('p', tautan('‹ Semua kontes', {})), atas, tabs, tempat, tanda]);
      gambar();
      jamDetik = setInterval(detik, 1000);
      var ke = 0;
      jamPantau = setInterval(function () {
        if (!document.contains(tempat)) { clearInterval(jamPantau); return; }
        var k = d.kontes, sibuk = k.terbit && kini() > k.mulai - 600000 && kini() < k.selesai + (k.unggah || 10) * 60000 + 60000;
        if (sibuk || ++ke % 4 === 0) segar();
      }, 15000);
    });
  }


  // ---------------------------------------------------------------- form, in steps
  // times are typed and shown in WIB, whatever the zone of this device
  function keWib(ms) { return new Date(ms + 7 * 3600000).toISOString().slice(0, 16); }
  function dariWib(t) { return t ? Date.parse(t.slice(0, 16) + ':00+07:00') : NaN; }
  function hariJam(hari, jam) { return keWib(Date.now() + hari * 86400000).slice(0, 11) + jam; }
  function soalKosong(n) { return Array.apply(null, Array(n)).map(function () { return { isi: '', jawaban: '', bahas: '' }; }); }
  function baru() {
    return { nama: '', deskripsi: '', jenjang: '', penyelenggara: '', sertifikat: true, mulai: hariJam(7, '09:00'), selesai: hariJam(7, '21:00'), hasil: hariJam(14, '19:00'), durasi: 120, unggah: 10,
      medali: { emas: '', perak: '', perunggu: '' }, aturan: '', jaga: {}, isian: { benar: 1, salah: 0, kosong: 0 }, maks: 7, a: soalKosong(10), b: soalKosong(3) };
  }
  // Changes that were not sent yet are also kept in this browser, in case it closes.
  function kunciCadangan(slug) { return 'pb.kk-draf:' + (slug || 'baru'); }
  function baca(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function tulis(k, v) { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) {} }
  var kotor = false;
  window.addEventListener('beforeunload', function (ev) { if (kotor) ev.preventDefault(); });

  function bukaForm(slug, asal) {
    muat();
    if (!slug && !asal) { formulir(null, baru()); return Promise.resolve(); }
    return rpc('kelola_kontes_isi', { slug: slug || asal }).then(function (k) {
      if (!k) throw { teks: 'Kontes ini tidak ditemukan.' };
      var d = Object.assign(baru(), k.naskah);
      d.a.concat(d.b).forEach(function (q) { q.isi = G.buka(q.isi); q.bahas = G.buka(q.bahas); });
      if (slug) { formulir(k, d); return; }
      var b = baru();
      Object.assign(d, { nama: (d.nama + ' (salinan)').slice(0, 100), mulai: b.mulai, selesai: b.selesai, hasil: b.hasil });
      formulir(null, d); bilang('Salinan dibuat. Periksa nama dan jadwalnya, lalu simpan.', 'ok');
    });
  }
  function formulir(ada, d) {
    G.panaskan();
    var terkunci = !!ada && ada.peserta > 0, slug = ada ? ada.slug : null, terbit = !!ada && ada.terbit, simpanan = kunciCadangan(slug), tunda = 0, langkahKini = 0;
    kotor = false;
    jaga = function () {
      if (!kotor) return true;
      if (!window.confirm('Perubahan belum disimpan. Keluar dari formulir?')) return false;
      kotor = false; clearTimeout(tunda); tulis(simpanan, null); return true;
    };
    function ubah() { kotor = true; keadaanSimpan('Belum disimpan'); clearTimeout(tunda); tunda = setTimeout(function () { tulis(simpanan, { t: Date.now(), d: d }); }, 800); hitung(); }
    function masukan(label, obj, kunci, sifat, ket) {
      var l = A.isian(label, Object.assign({ oninput: function () { obj[kunci] = x.type === 'number' ? (x.value === '' ? '' : Number(x.value)) : x.value; ubah(); } }, sifat), ket), x = l.masukan;
      x.value = obj[kunci] == null ? '' : obj[kunci];
      return l;
    }
    var angka = function (min, step) { return { type: 'number', min: min, step: step || 'any', inputmode: 'decimal' }; };
    var maksimum = el('strong'), total = el('p', '', { 'class': 'ka-info' });
    function hitung() {
      var a = d.a.length * (Number(d.isian.benar) || 0), b = d.b.length * (Number(d.maks) || 0);
      maksimum.textContent = A.angka(a + b);
      total.textContent = 'Nilai tertinggi: ' + A.angka(a + b) + (a && b ? ' (Bagian A ' + A.angka(a) + ', Bagian B ' + A.angka(b) + ').' : '.');
    }

    function bagian(huruf, daftarSoal) {
      var ol = el('ol', null, { 'class': 'kk-soal' });
      function gambar() {
        var awal = huruf === 'B' ? d.a.length : 0;
        ol.replaceChildren.apply(ol, daftarSoal.map(function (q, i) {
          var lihat = el('div', null, { 'class': 'kk-lihat kt-isi' }), jeda, baca_ = el('p', '', { 'class': 'ka-terbaca' });
          function segar() { var h = renderAman(q.isi); if (h) { window.PBAman.isi(lihat, h); A.gambarTikz(lihat); } else lihat.replaceChildren(el('p', 'Pratinjau soal muncul di sini.', { 'class': 'mono-dim' })); }
          function terbaca() {
            var j = String(q.jawaban || '').trim(), b = Lib.terbaca(j);
            baca_.className = 'ka-terbaca' + (b.jenis === 'teks' ? ' no' : '');
            baca_.textContent = !b.jenis ? '' : b.jenis !== 'teks' ? 'Terbaca: ' + b.teks : b.teks ? 'Ini terbaca sebagai teks, bukan angka. Peserta harus menulisnya persis sama.' : 'Tidak terbaca. Tulis angka eksak atau pilihan A sampai E.';
          }
          var isi = masukan('Soal (LaTeX, gambar dengan TikZ, Asymptote, atau berkas PNG dan JPG)', q, 'isi', { rows: 5, spellcheck: 'false', 'data-isi': huruf + (i + 1) });
          var bahas = masukan('Pembahasan (LaTeX), tampil setelah hasil diumumkan', q, 'bahas', { rows: 5, spellcheck: 'false' });
          isi.addEventListener('input', function () { clearTimeout(jeda); jeda = setTimeout(segar, 300); });
          var jawab = huruf === 'A' ? masukan('Jawaban', q, 'jawaban', { type: 'text', maxlength: 80, autocomplete: 'off', 'data-jawaban': i + 1 }) : null;
          if (jawab) { jawab.appendChild(baca_); jawab.addEventListener('input', terbaca); terbaca(); }
          segar();
          function geser_(n) { return function () { daftarSoal.splice(i + n, 0, daftarSoal.splice(i, 1)[0]); ubah(); gambarSemua(); }; }
          return el('li', [
            el('p', [el('strong', 'Soal ' + (awal + i + 1)),
              i > 0 && tombol('Naik', geser_(-1), true), i < daftarSoal.length - 1 && tombol('Turun', geser_(1), true),
              !terkunci && tombol('Hapus', function () { if (q.isi && !tanyaDulu(this, 'Yakin hapus?')) return; daftarSoal.splice(i, 1); ubah(); gambarSemua(); }, true)], { 'class': 'kk-kepala' }),
            el('div', [el('div', [isi, G.alatFoto(isi.masukan, lihat)]), lihat], { 'class': 'kk-dua' }), jawab,
            el('details', [el('summary', 'Pembahasan' + (q.bahas ? '' : ' (belum ada)')), bahas, G.alatFoto(bahas.masukan)]),
          ]);
        }));
        if (!daftarSoal.length) ol.replaceChildren(el('li', el('p', 'Belum ada soal di bagian ini.', { 'class': 'muted' })));
      }
      function impor() {
        window.ImporSoal.buka({ ruang: 100 - d.a.concat(d.b).filter(function (q) { return q.isi.trim(); }).length, jenis: [['isian', 'Isian (Bagian A)'], ['uraian', 'Uraian (Bagian B)']], tebak: function (s) { return s.opsi.length || (huruf === 'A' && Lib.kanon(s.jawaban)) ? 'isian' : huruf === 'A' && !s.bahas && !s.jawaban ? 'isian' : 'uraian'; } }).then(function (L) {
          if (!L) return;
          [[d.a, 'isian'], [d.b, 'uraian']].forEach(function (x) {
            var baru = L.filter(function (s) { return s.jenis === x[1]; }).map(function (s) { return { isi: window.ImporSoal.denganOpsi(s), jawaban: x[1] === 'isian' ? s.jawaban : '', bahas: s.bahas }; });
            // empty problems of the skeleton make room for the new ones
            if (baru.length) x[0].splice.apply(x[0], [0, x[0].length].concat(x[0].filter(function (q) { return q.isi.trim(); }), baru));
          });
          var a = L.filter(function (s) { return s.jenis === 'isian'; }).length;
          ubah(); gambarSemua(); bilang([a ? a + ' soal masuk ke Bagian A' : '', L.length - a ? L.length - a + ' soal masuk ke Bagian B' : ''].filter(Boolean).join(', ') + '.', 'ok');
        });
      }
      return { gambar: gambar, isi: [terkunci ? '' : el('p', [tombol('Impor dari TeX', impor, false, { 'data-impor': huruf }), el('span', 'Unggah atau tempel satu berkas .tex, termasuk gambar TikZ dan Asymptote.', { 'class': 'muted' })], { 'class': 'akun-actions' }), ol,
        terkunci ? '' : el('p', tombol('Tambah soal Bagian ' + huruf, function () { daftarSoal.push(soalKosong(1)[0]); ubah(); gambarSemua(); $('[data-isi="' + huruf + daftarSoal.length + '"]').focus(); }, true))] };
    }
    function tanyaDulu(b, t) { if (b.dataset.yakin) return true; var lama = b.textContent; b.dataset.yakin = 1; b.textContent = t; setTimeout(function () { delete b.dataset.yakin; b.textContent = lama; }, 4000); return false; }
    var B_A = bagian('A', d.a), B_B = bagian('B', d.b);
    function gambarSemua() { B_A.gambar(); B_B.gambar(); hitung(); }

    // the contest in the form that the server stores, and what is still wrong: [step, text]
    function susun(untukTerbit) {
      var salah = [], m = dariWib(d.mulai), s = dariWib(d.selesai), h = dariWib(d.hasil);
      function s_(l, t) { salah.push([l, t]); }
      if (String(d.nama).trim().length < 3) s_(0, 'Isi nama kontes.');
      if (isNaN(m) || isNaN(s) || isNaN(h)) s_(1, 'Isi ketiga waktu: mulai, ditutup, dan hasil.');
      else {
        if (s <= m) s_(1, 'Waktu ditutup harus setelah waktu mulai.');
        else if (untukTerbit && !terbit && s < Date.now()) s_(1, 'Waktu ditutup sudah lewat.');
        if (h < s + (d.b.length ? (Number(d.unggah) || 0) * 60000 : 0)) s_(1, 'Waktu hasil harus setelah kontes ditutup' + (d.b.length ? ' dan waktu unggah foto habis.' : '.'));
      }
      if (!(Number(d.durasi) >= 0) || Number(d.durasi) % 1) s_(1, 'Waktu pengerjaan harus bilangan bulat menit (0 = tanpa batas per peserta).');
      var soal = [];
      d.a.forEach(function (q, i) { soal.push({ no: i + 1, jenis: 'isian', benar: Number(d.isian.benar) || 0, salah: Number(d.isian.salah) || 0, kosong: Number(d.isian.kosong) || 0, q: q }); });
      d.b.forEach(function (q, i) { soal.push({ no: d.a.length + i + 1, jenis: 'uraian', benar: Number(d.maks) || 0, salah: 0, kosong: 0, q: q }); });
      if (untukTerbit && !soal.length) s_(2, 'Tambahkan paling sedikit satu soal.');
      soal = soal.map(function (x) {
        var q = x.q, j = String(q.jawaban || '').trim(), l = x.jenis === 'isian' ? 2 : 3;
        delete x.q;
        try { x.isi = G.render(q.isi, true); x.bahas = G.render(q.bahas, true); x.jawaban = x.jenis === 'isian' ? jawabanHtml(j) : ''; } catch (e) { s_(l, 'Soal ' + x.no + ': LaTeX belum benar (' + e.message + ').'); x.isi = ''; }
        if (untukTerbit) G.salah(q.isi).concat(G.salah(q.bahas)).forEach(function (t) { s_(l, 'Soal ' + x.no + ': ada gambar yang tidak bisa dibuat (' + t.split('\n').filter(function (y) { return y.trim(); }).pop() + ').'); });
        x.kanon = x.jenis === 'isian' ? Lib.kanon(j) : '';
        if (untukTerbit && !String(q.isi).trim()) s_(l, 'Soal ' + x.no + ' masih kosong. Isi atau hapus.');
        else if (untukTerbit && x.jenis === 'isian' && !x.kanon) s_(l, 'Soal ' + x.no + ': jawaban ' + (j ? '"' + j + '" tidak bisa dibaca sebagai nilai eksak.' : 'belum diisi.'));
        return x;
      });
      var md = {};
      ['emas', 'perak', 'perunggu'].forEach(function (n) { if (d.medali[n] !== '' && d.medali[n] != null) md[n] = Number(d.medali[n]); });
      if ((md.emas != null && md.perak != null && md.emas < md.perak) || (md.perak != null && md.perunggu != null && md.perak < md.perunggu)) s_(4, 'Batas nilai emas harus paling tinggi, lalu perak, lalu perunggu.');
      return { salah: salah, p: { slug: slug, terbit: untukTerbit, nama: d.nama, deskripsi: d.deskripsi, jenjang: d.jenjang, penyelenggara: d.penyelenggara, sertifikat: !!d.sertifikat, mulai: m, selesai: s, hasil: h, durasi: Number(d.durasi) || 0, unggah: Number(d.unggah) || 0,
        medali: Object.keys(md).length ? md : null, aturan: String(d.aturan).split('\n').map(function (t) { return t.trim(); }).filter(Boolean), naskah: denganFoto(d), soal: soal } };
    }
    var tanda = el('span', terbit ? 'Sudah terbit' : ada ? 'Draf' : 'Belum disimpan', { 'class': 'muted', role: 'status' });
    function keadaanSimpan(t) { tanda.textContent = t; }
    function simpan(untukTerbit) {
      return function (ev) {
        var b = ev.currentTarget, semua = [].concat.apply([], d.a.concat(d.b).map(function (q) { return [q.isi, q.bahas]; }));
        b.disabled = true;
        // the pictures first: participants get them finished
        // a draft does not wait longer than 8 seconds for them; publishing does
        var selesai = false, jam = untukTerbit ? 0 : setTimeout(function () { maju({ putus: false }); }, 8000);
        function maju(r) { if (selesai) return; selesai = true; clearTimeout(jam); b.disabled = false; lanjutSimpan(untukTerbit, b, r.putus && G.kurang(semua)); }
        G.siapkan(semua, function (n, dari) { if (!selesai) keadaanSimpan('Menggambar ' + n + ' dari ' + dari + ' gambar…'); }).then(maju);
      };
    }
    // the source keeps the uploaded pictures, so the form can be opened in another browser
    function denganFoto(d) {
      function satu(q) { return Object.assign({}, q, { isi: G.kemas(q.isi, [], true), bahas: G.kemas(q.bahas, [], true) }); }
      return Object.assign({}, d, { a: d.a.map(satu), b: d.b.map(satu) });
    }
    function lanjutSimpan(untukTerbit, b, kurang) {
      var x = susun(untukTerbit);
      if (untukTerbit && kurang) x.salah.push([2, 'Program gambar Asymptote belum bisa diunduh. Periksa koneksi lalu coba lagi.']);
      if (x.salah.length) { keadaanSimpan('Belum tersimpan'); tinjau(x.salah); ke(L.length - 1); var g = $('.kk-salah', akar); if (g) g.focus(); return; }
      if (JSON.stringify(x.p).length > 2900000) { keadaanSimpan('Belum tersimpan'); bilang('Kontes ini terlalu besar untuk disimpan. Sederhanakan gambar yang paling rumit atau kurangi soalnya.', 'no'); return; }
      b.disabled = true; keadaanSimpan('Menyimpan…');
      rpc('kelola_kontes_simpan', { p: x.p }).then(function (s) {
        var lahir = !slug;
        kotor = false; clearTimeout(tunda); tulis(simpanan, null);
        if (untukTerbit) { bilang(terbit ? 'Perubahan tersimpan.' : 'Kontes terbit. Halamannya sudah ada di daftar kontes.', 'ok'); buka({ k: s }, true); return; }
        slug = s; simpanan = kunciCadangan(s);
        if (lahir) history.replaceState(null, '', alamat({ ubah: s }));
        keadaanSimpan('Draf tersimpan ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })); bilang('Draf tersimpan. Peserta belum bisa melihatnya.', 'ok');
      }).catch(function (e) { keadaanSimpan('Belum tersimpan'); gagal(e); }).then(function () { b.disabled = false; });
    }

    // ---- the steps
    var sewa = new URLSearchParams(location.search).has('o'); // rented space: the server fills in the organizer
    var cekSertifikat = el('input', null, { type: 'checkbox', onchange: function () { d.sertifikat = cekSertifikat.checked; ubah(); } });
    cekSertifikat.checked = !!d.sertifikat;
    var jenjang = el('select', [['', 'Semua jenjang'], ['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']].map(function (x) { return el('option', x[1], { value: x[0] }); }), { onchange: function () { d.jenjang = jenjang.value; ubah(); } });
    jenjang.value = d.jenjang || '';
    var ringkas = el('div'), kotakTinjau = el('div');
    function jadwal() {
      var m = dariWib(d.mulai), s = dariWib(d.selesai);
      ringkas.textContent = isNaN(m) || isNaN(s) || s <= m ? '' : 'Kontes dibuka selama ' + A.sisa(s - m).replace(/:00$/, '').replace(/^(\d+):(\d\d)$/, '$1 jam $2 menit') + (Number(d.durasi) ? '. Setiap peserta mendapat ' + Lib.lama(Number(d.durasi)) + ' sejak menekan mulai' + (s - m > d.durasi * 60000 ? ', kapan saja selama kontes dibuka.' : '.') : '. Semua peserta selesai pada waktu tutup.');
    }
    var waktuBaris = el('div', [masukan('Mulai (WIB)', d, 'mulai', { type: 'datetime-local' }), masukan('Ditutup (WIB)', d, 'selesai', { type: 'datetime-local' }), masukan('Hasil keluar (WIB)', d, 'hasil', { type: 'datetime-local' })], { 'class': 'kk-baris' });
    var kerja = masukan('Waktu pengerjaan (menit)', d, 'durasi', angka(0, 1), 'Dihitung sejak peserta menekan mulai. 0 = sampai ditutup.');
    [waktuBaris, kerja].forEach(function (x) { x.addEventListener('input', jadwal); });
    ringkas.className = 'ka-info'; jadwal();
    var info = terkunci ? el('p', 'Sudah ada ' + ada.peserta + ' peserta yang mulai. Teks, kunci, nilai, dan waktu masih bisa diperbaiki. Jumlah soal tidak bisa diubah lagi.', { 'class': 'ka-info' }) : '';
    var L = [
      ['Informasi', [masukan('Nama kontes', d, 'nama', { type: 'text', maxlength: 100, placeholder: 'Kontes Bulanan Januari 2027', 'data-nama': true }), masukan('Keterangan singkat', d, 'deskripsi', { type: 'text', maxlength: 400, placeholder: 'Untuk siapa kontes ini dan apa materinya' }),
        el('label', [el('span', 'Jenjang'), jenjang, el('small', 'Peserta bisa menyaring jadwal kontes menurut jenjang. Siapa pun tetap boleh ikut.')], { 'class': 'kk-isian' }),
        sewa ? '' : masukan('Penyelenggara', d, 'penyelenggara', { type: 'text', maxlength: 100 }, 'Tampil di halaman kontes dan di sertifikat. Boleh kosong.'),
        masukan('Peraturan tambahan (satu baris, satu peraturan)', d, 'aturan', { rows: 3 }, 'Peraturan waktu, isian, dan unggah foto sudah ditulis otomatis.')]],
      ['Jadwal', [waktuBaris, el('div', [kerja, masukan('Tambahan waktu unggah foto (menit)', d, 'unggah', { type: 'number', min: 0, max: 180, step: 1 }, 'Untuk memotret kertas uraian setelah mengumpulkan.')], { 'class': 'kk-baris' }), ringkas]],
      ['Bagian A: Isian', [el('p', 'Diperiksa otomatis. Jawaban ditulis sebagai angka eksak, misalnya 12, -3/4, 2\\sqrt{3}, atau huruf pilihan A sampai E.', { 'class': 'muted' })].concat(B_A.isi)],
      ['Bagian B: Uraian', [el('p', 'Peserta mengunggah foto kertasnya, lalu kamu atau korektor menilainya. Kosongkan bagian ini kalau kontesnya hanya isian.', { 'class': 'muted' })].concat(B_B.isi)],
      ['Penilaian', [el('div', [masukan('Isian benar', d.isian, 'benar', angka(0)), masukan('Isian salah', d.isian, 'salah', angka(null)), masukan('Isian kosong', d.isian, 'kosong', angka(null)), masukan('Uraian, nilai tertinggi', d, 'maks', angka(1, 1))], { 'class': 'kk-baris' }), total,
        el('h3', 'Medali'), el('p', 'Boleh kosong. Batasnya bisa diatur dari tab Hasil setelah semua uraian dinilai.', { 'class': 'muted' }), el('div', ['emas', 'perak', 'perunggu'].map(function (n) { return masukan('Nilai minimal ' + n, d.medali, n, angka(0)); }), { 'class': 'kk-baris' }),
        el('h3', 'Sertifikat'), el('label', [cekSertifikat, ' Peserta bisa mengunduh sertifikat PDF setelah hasil keluar'], { 'class': 'ka-centang' })]],
      ['Pengawasan', [window.PBJagaAtur.formulir({ nilai: d.jaga, ubah: ubah, terkunci: terkunci, judul: 'Seberapa ketat kontes ini?' })]],
      ['Tinjau', [kotakTinjau]],
    ];
    function tinjau(salah) {
      var x = salah || susun(true).salah, m = dariWib(d.mulai), s = dariWib(d.selesai), h = dariWib(d.hasil);
      kotakTinjau.replaceChildren.apply(kotakTinjau, [
        x.length ? el('ul', x.map(function (t) { return el('li', [t[1] + ' ', el('button', 'Perbaiki', { type: 'button', 'class': 'linklike', onclick: function () { ke(t[0]); } })]); }), { 'class': 'kk-salah', role: 'alert', tabindex: '-1' }) : el('p', '✓ Semua sudah lengkap.', { 'class': 'ka-siap' }),
        el('dl', [['Nama', d.nama || '–'], ['Jenjang', d.jenjang || 'Semua jenjang'], ['Mulai', isNaN(m) ? '–' : Lib.waktu(m)], ['Ditutup', isNaN(s) ? '–' : Lib.waktu(s)], ['Hasil', isNaN(h) ? '–' : Lib.waktu(h)], ['Waktu pengerjaan', Lib.lama(Number(d.durasi) || 0)], ['Soal', Lib.jumlahSoal({ isian: d.a.length, uraian: d.b.length }) || '0'], ['Nilai tertinggi', maksimum.textContent], ['Sertifikat', d.sertifikat ? 'Ya' : 'Tidak']].map(function (y) { return el('div', [el('dt', y[0]), el('dd', y[1])]); }), { 'class': 'kt-facts' }),
        el('details', [el('summary', 'Lihat soal seperti peserta'), el('ol', d.a.concat(d.b).map(function (q, i) { return el('li', [el('p', el('span', String(i + 1), { 'class': 'ps-n' }), { 'class': 'kt-soal-head' }), A.html(renderAman(q.isi) || '<p>(kosong)</p>')], { 'class': 'kt-soal' }); }), { 'class': 'kt-soal-list' })]),
        terbit ? '' : el('p', 'Setelah terbit, nama dan jadwal kontes terlihat semua orang. Soal tetap tertutup sampai peserta mulai mengerjakan.', { 'class': 'muted' }),
      ].filter(Boolean));
      tandai(x);
    }
    function tandai(x) { $all('button', nav).forEach(function (b, i) { var n = x.filter(function (t) { return t[0] === i; }).length; b.classList.toggle('salah', n > 0); }); }
    var nav = el('ol', L.map(function (l, i) { return el('li', el('button', [el('span', String(i + 1), { 'class': 'ka-n' }), el('span', l[0])], { type: 'button', onclick: function () { ke(i); } })); }), { 'class': 'ka-langkah-nav', 'aria-label': 'Langkah' });
    var kotak = L.map(function (l) { return el('section', [el('h2', l[0])].concat(l[1]), { 'class': 'kk-kotak', hidden: true }); });
    var sblm = tombol('Sebelumnya', function () { ke(langkahKini - 1); }, true), lanjut = tombol('Berikutnya', function () { ke(langkahKini + 1); }), draf = tombol('Simpan draf', simpan(false), true), terbitkan = tombol(terbit ? 'Simpan perubahan' : 'Terbitkan', simpan(true));
    function ke(i) {
      langkahKini = Math.max(0, Math.min(L.length - 1, i));
      kotak.forEach(function (k, j) { k.hidden = j !== langkahKini; });
      $all('button', nav).forEach(function (b, j) { if (j === langkahKini) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
      if (langkahKini === L.length - 1) tinjau();
      sblm.hidden = langkahKini === 0; lanjut.hidden = langkahKini === L.length - 1; lanjut.classList.toggle('btn-ghost', terbit);
      terbitkan.hidden = !terbit && langkahKini !== L.length - 1; draf.hidden = terbit;
      var n = nav.children[langkahKini]; nav.scrollLeft = n.offsetLeft - 20;
      if (nav.getBoundingClientRect().top < 0) nav.scrollIntoView();
    }
    var cad = baca(simpanan), pulih = '';
    if (cad && cad.d && JSON.stringify(cad.d) !== JSON.stringify(d) && Array.isArray(cad.d.a) && (!terkunci || (cad.d.a.length === d.a.length && cad.d.b.length === d.b.length))) {
      pulih = el('div', [el('p', 'Ada perubahan dari ' + A.lalu(Date.now() - cad.t) + ' di perangkat ini yang belum sempat disimpan.'), el('p', [tombol('Pakai perubahan itu', function () { jaga = null; formulir(ada, cad.d); kotor = true; }), tombol('Buang', function () { tulis(simpanan, null); pulih.remove(); }, true)], { 'class': 'akun-actions' })], { 'class': 'ka-info' });
    }
    ganti([el('p', tautan(slug && terbit ? '‹ Dasbor kontes' : '‹ Semua kontes', slug && terbit ? { k: slug } : {})),
      el('div', [el('h1', ada ? 'Ubah kontes' : 'Kontes baru'), tanda], { 'class': 'ka-atas' }), info, pulih, nav].concat(kotak, el('div', [sblm, lanjut, el('span', null, { 'class': 'ka-regang' }), draf, terbitkan], { 'class': 'ka-kaki' })));
    gambarSemua(); ke(0);
  }

  // ---------------------------------------------------------------- start
  function rute() {
    var q = new URLSearchParams(location.search), f;
    sini = location.search;
    clearInterval(jamPantau); clearInterval(jamDetik);
    if (q.has('ubah')) f = function () { return bukaForm(q.get('ubah')); };
    else if (q.has('baru')) f = function () { return bukaForm(null, q.get('salin')); };
    else if (q.get('k')) f = function () { return dasbor(q.get('k'), q.get('t')); };
    else f = daftar;
    document.body.classList.toggle('kk-dalam', q.has('ubah') || q.has('baru') || !!q.get('k'));
    window.scrollTo(0, 0);
    (function jalankan() { f().catch(function (e) { galat(e, jalankan); }); })();
  }
  var sini = location.search;
  window.addEventListener('popstate', function () { if (jaga && !jaga()) { history.pushState(null, '', location.pathname + sini); return; } jaga = null; rute(); });
  if (!S.ada()) { location.replace('login.html?next=' + encodeURIComponent(location.pathname + location.search)); return; }
  rute();
})();

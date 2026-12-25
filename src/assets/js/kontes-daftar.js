// kontes/index.html (running and upcoming contests) and kontes/lalu.html (finished ones).
// Contests of the repository are in the page; those made on the site (kelola-kontes.html) come from
// the server. The last answer of the server is shown at once and replaced when the new one is there.
(function () {
  'use strict';
  var Lib = window.KontesLib, S = window.PBServer, tempat = document.querySelector('[data-kt-daftar]');
  if (!tempat) return;
  var LALU = tempat.getAttribute('data-kt-daftar') === 'lalu', SIMPAN = 'pb.kontes-daftar';
  var akun = window.PBAkun && window.PBAkun.get(), anggota = !!(S && akun && akun.server);
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, isi) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '') x.append(c); });
    return x;
  }
  var ZONA = { timeZone: 'Asia/Jakarta' };
  function tgl(t, o) { return new Date(t).toLocaleString('id-ID', Object.assign({}, ZONA, o)); }
  function jam(t) { return tgl(t, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' WIB'; }
  function tahun(k) { return tgl(k.mulai, { year: 'numeric' }); }
  function angka(n) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: 1 }); }
  // "2 hari": for rows, where a running clock would only distract
  function kiraKira(ms) { var m = Math.round(ms / 60000); return m < 60 ? Math.max(1, m) + ' menit' : m < 2880 ? Math.round(m / 60) + ' jam' : Math.round(m / 1440) + ' hari'; }
  function alamat(k) { return k.repo ? k.slug + '/index.html' : 'ikut/index.html?k=' + encodeURIComponent(k.slug); }

  var repo = JSON.parse($('[data-kontes-daftar]').textContent), dariServer = [], statusku = {}, nilaiku = {}, selisih = 0, menunggu = false, terlihat = 20;
  var pilih = { jenjang: '', tahun: '', cari: '' };
  function kini() { return Date.now() + selisih; }
  function semua() { return repo.concat(dariServer); }
  function latihan(k) { return k.jenis === 'latihan'; }

  // ---------------------------------------------------------------- one contest
  function label(k) { return [k.jenjang && el('span', 'kt-label', k.jenjang), latihan(k) && el('span', 'kt-label', 'Latihan')].filter(Boolean); }
  var KU = { terdaftar: 'Kamu terdaftar', kerja: 'Sedang kamu kerjakan', kumpul: 'Sudah kamu kumpulkan' };
  function baris(k) {
    var s = Lib.status(k, kini()), a = el('a', null, k.nama), n = nilaiku[k.slug], kanan = [];
    a.href = alamat(k);
    if (s === 'nanti') kanan.push(el('strong', null, kiraKira(k.mulai - kini()) + ' lagi'));
    if (s === 'jalan') kanan.push(el('strong', null, 'Ditutup ' + kiraKira(k.selesai - kini()) + ' lagi'));
    if (s === 'selesai' && n && n.nilai != null) kanan.push(el('strong', null, 'Nilaimu ' + angka(n.nilai) + ' / ' + angka(n.maks)), n.peringkat ? el('span', null, 'Peringkat ' + n.peringkat + ' dari ' + n.peserta) : null);
    else if (statusku[k.slug] && !(s === 'selesai' && statusku[k.slug] === 'terdaftar')) kanan.push(el('span', 'kt-ku', KU[statusku[k.slug]]));
    if (k.pendaftar && !(n && n.nilai != null)) kanan.push(el('span', null, angka(k.pendaftar) + (s === 'nanti' ? ' terdaftar' : ' peserta')));
    if (s === 'selesai' && k.keluar === false) kanan.push(el('span', null, 'Hasil belum keluar'));
    return el('li', 'kt-baris', [
      el('p', 'kt-tgl', [el('strong', null, tgl(k.mulai, { day: 'numeric' })), el('span', null, tgl(k.mulai, LALU ? { month: 'short', year: 'numeric' } : { month: 'short' }))]),
      el('div', 'kt-baris-isi', [el('h3', null, a), k.penyelenggara ? el('p', 'kt-oleh', 'Oleh ' + k.penyelenggara) : null,
        el('p', 'kt-baris-ket', label(k).concat(el('span', null, [s === 'nanti' ? tgl(k.mulai, { weekday: 'long' }) + ', ' + jam(k.mulai) : null, Lib.lama(k.durasi), Lib.jumlahSoal(k)].filter(Boolean).join(' · '))))]),
      el('div', 'kt-baris-kanan', kanan),
    ]);
  }
  // the contest that matters now, with a running clock
  function utama(k) {
    var s = Lib.status(k, kini()), ku = statusku[k.slug], a = el('a', null, k.nama), t = el('a', 'btn', s === 'jalan' ? (ku === 'kerja' ? 'Lanjutkan mengerjakan' : ku === 'kumpul' ? 'Lihat halaman kontes' : 'Buka kontes') : ku === 'terdaftar' ? 'Lihat halaman kontes' : 'Lihat dan daftar');
    a.href = t.href = alamat(k);
    var pil = el('span', 'kt-status', s === 'jalan' ? 'Berlangsung' : 'Kontes berikutnya'), hitung = el('strong', 'kt-hitung-besar');
    pil.setAttribute('data-status', s); hitung.setAttribute('data-sampai', s === 'jalan' ? k.selesai : k.mulai); hitung.setAttribute('role', 'timer');
    var f = el('dl', 'kt-utama-fakta', [[s === 'jalan' ? 'Ditutup' : 'Mulai', tgl(s === 'jalan' ? k.selesai : k.mulai, { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + jam(s === 'jalan' ? k.selesai : k.mulai)], ['Waktu pengerjaan', Lib.lama(k.durasi)], ['Soal', Lib.jumlahSoal(k)], k.pendaftar ? ['Peserta', angka(k.pendaftar) + ' orang'] : null].filter(Boolean).map(function (x) { return el('div', null, [el('dt', null, x[0]), el('dd', null, x[1])]); }));
    return el('section', 'kt-utama', [
      el('div', null, [el('p', 'kt-card-top', [pil].concat(label(k), ku ? el('span', 'kt-ku', KU[ku]) : [])), el('h2', null, a), k.penyelenggara ? el('p', 'kt-oleh', 'Oleh ' + k.penyelenggara) : null, k.deskripsi ? el('p', null, k.deskripsi) : null, el('p', 'kt-utama-aksi', t)]),
      el('div', 'kt-utama-jam', [el('p', null, s === 'jalan' ? 'Ditutup dalam' : 'Dimulai dalam'), hitung, f]),
    ]);
  }
  function detik() {
    var x = $('[data-sampai]'), sisa = x && Number(x.getAttribute('data-sampai')) - kini(), hari;
    if (!x) return;
    if (sisa <= 0) { gambar(); return; }
    sisa = Math.ceil(sisa / 1000) * 1000; hari = Math.floor(sisa / 86400000);
    x.textContent = hari > 0 ? hari + ' hari ' + Math.floor(sisa % 86400000 / 3600000) + ' jam' : Lib.jam(sisa);
  }

  // ---------------------------------------------------------------- lists
  function cocok(k) {
    return (!pilih.jenjang || !k.jenjang || k.jenjang === pilih.jenjang) && (!pilih.tahun || tahun(k) === pilih.tahun) && (k.nama + ' ' + (k.penyelenggara || '')).toLowerCase().indexOf(pilih.cari.toLowerCase()) >= 0;
  }
  function grup(judul, x, kaki) { return x.length ? el('section', 'kt-grup', [el('h2', null, judul), el('ol', 'kt-baris-daftar', x.map(baris)), kaki]) : null; }
  function tautan(t, ke) { var a = el('a', 'btn btn-ghost', t); a.href = ke; return el('p', 'kt-lagi', a); }
  function hampa(judul, ket) { return el('div', 'kt-hampa', [el('strong', null, judul), ket ? el('p', null, ket) : null]); }
  // the running contest that closes first, else the next one; official contests before practice
  function pilihUtama(x) {
    var now = kini(), jalan = x.filter(function (k) { return Lib.status(k, now) === 'jalan' && !latihan(k); }).sort(function (a, b) { return a.selesai - b.selesai; });
    return jalan[0] || x.filter(function (k) { return Lib.status(k, now) === 'nanti'; }).sort(function (a, b) { return a.mulai - b.mulai; })[0] || null;
  }
  var terakhir = '';
  function gambar() {
    var x = semua().filter(cocok), now = kini();
    function ber(s) { return x.filter(function (k) { return Lib.status(k, now) === s; }); }
    var lalu = ber('selesai').sort(function (a, b) { return b.selesai - a.selesai; });
    // a list that says the same is left alone, so the keyboard focus and a selection stay
    var tanda = JSON.stringify([x, pilih, statusku, nilaiku, terlihat, menunggu, x.map(function (k) { return Lib.status(k, now) + kiraKira(Math.abs(k.mulai - now)) + kiraKira(Math.abs(k.selesai - now)); })]);
    if (tanda === terakhir) return;
    terakhir = tanda;
    saringan();
    if (LALU) {
      var sisa = lalu.length - terlihat, lagi = null;
      if (sisa > 0) { lagi = el('button', 'btn btn-ghost', 'Tampilkan ' + Math.min(20, sisa) + ' lagi'); lagi.type = 'button'; lagi.addEventListener('click', function () { terlihat += 20; gambar(); }); }
      tempat.replaceChildren(lalu.length ? el('ol', 'kt-baris-daftar', lalu.slice(0, terlihat).map(baris)) : menunggu ? '' : pilih.cari || pilih.tahun || pilih.jenjang ? hampa('Tidak ada kontes yang cocok.', 'Coba kata lain, atau longgarkan saringannya.') : hampa('Belum ada kontes yang selesai.', 'Begitu sebuah kontes ditutup, soal dan hasilnya muncul di sini.'), lagi ? el('p', 'kt-lagi', lagi) : '');
      return;
    }
    var u = pilihUtama(x), jalan = ber('jalan').filter(function (k) { return k !== u; }).sort(function (a, b) { return a.selesai - b.selesai; }), nanti = ber('nanti').filter(function (k) { return k !== u; }).sort(function (a, b) { return a.mulai - b.mulai; });
    $('[data-utama]').replaceChildren(u ? utama(u) : menunggu ? '' : hampa('Kontes berikutnya sedang kami siapkan.', 'Sambil menunggu, coba kerjakan soal dari kontes sebelumnya.'));
    tempat.replaceChildren.apply(tempat, [
      grup('Sedang berlangsung', jalan.filter(function (k) { return !latihan(k); })), grup('Akan datang', nanti),
      grup('Latihan dengan batas waktu', jalan.filter(latihan)), grup('Baru selesai', lalu.slice(0, 3), tautan('Lihat semua kontes sebelumnya', 'lalu.html')),
    ].filter(Boolean));
    detik();
  }
  // filters appear only when there is something to choose
  function saringan() {
    var kotak = $('[data-saring]'), chips = $('[data-jenjang]'), th = $('[data-tahun]');
    var x = semua().filter(function (k) { return (Lib.status(k, kini()) === 'selesai') === LALU || !LALU; });
    var j = ['SD', 'SMP', 'SMA'].filter(function (n) { return x.some(function (k) { return k.jenjang === n; }); });
    kotak.hidden = LALU ? x.length < 2 : j.length < 2;
    chips.hidden = j.length < 2;
    if (chips.dataset.isi !== j.join()) {
      chips.dataset.isi = j.join();
      chips.replaceChildren.apply(chips, [''].concat(j).map(function (n) { var b = el('button', 'kt-chip', n || 'Semua jenjang'); b.type = 'button'; b.value = n; b.addEventListener('click', function () { pilih.jenjang = n; gambar(); }); return b; }));
    }
    Array.prototype.forEach.call(chips.children, function (b) { b.setAttribute('aria-pressed', String(b.value === pilih.jenjang)); });
    if (!th) return;
    var t = x.map(tahun).filter(function (n, i, s) { return s.indexOf(n) === i; }).sort().reverse();
    if (th.dataset.isi !== t.join()) {
      th.dataset.isi = t.join();
      th.replaceChildren.apply(th, [''].concat(t).map(function (n) { var o = el('option', null, n || 'Semua'); o.value = n; return o; }));
      th.value = pilih.tahun;
    }
    th.closest('label').hidden = t.length < 2;
  }
  if ($('[data-tahun]')) $('[data-tahun]').addEventListener('change', function (ev) { pilih.tahun = ev.target.value; terlihat = 20; gambar(); });
  if ($('[data-kt-cari]')) $('[data-kt-cari]').addEventListener('input', function (ev) { pilih.cari = ev.target.value.trim(); terlihat = 20; gambar(); });

  // ---------------------------------------------------------------- server
  function tanpaJam(k) { var x = Object.assign({}, k); delete x.sekarang; return x; }
  function ambil() {
    var kabar = $('[data-muat]'), ada = false;
    if (!S) { gambar(); return; }
    try { var l = JSON.parse(localStorage.getItem(SIMPAN) || 'null'); if (Array.isArray(l)) { dariServer = l.map(tanpaJam); ada = true; } } catch (e) {}
    menunggu = !ada; kabar.hidden = ada; kabar.className = 'kt-muat'; kabar.textContent = 'Memuat kontes…';
    gambar();
    S.rpc('kontes_daftar', {}, { tamu: true }).then(function (d) {
      if (d[0] && d[0].sekarang) selisih = d[0].sekarang - Date.now();
      dariServer = d.map(tanpaJam); menunggu = false; kabar.hidden = true;
      try { localStorage.setItem(SIMPAN, JSON.stringify(d)); } catch (e) {}
      gambar();
    }, function (e) {
      menunggu = !ada; // without a list nobody knows whether there is a contest
      kabar.hidden = false; kabar.className = 'kt-muat no';
      kabar.textContent = (e.net ? 'Server tidak terjangkau.' : 'Kontes terbaru belum bisa dimuat.') + (ada ? ' Daftar di bawah mungkin belum terbaru. ' : ' ');
      var b = el('button', 'btn btn-ghost', 'Coba lagi'); b.type = 'button'; b.addEventListener('click', ambil); kabar.appendChild(b);
      gambar();
    });
    // the page does not need these
    if (anggota) S.rpc('kontes_statusku').then(function (x) { statusku = x; gambar(); }, function () {});
    if (anggota) S.rpc('kontes_riwayat').then(function (x) { x.forEach(function (n) { nilaiku[n.slug] = n; }); gambar(); }, function () {});
  }
  ambil();
  setInterval(detik, 1000); setInterval(gambar, 15000);
})();

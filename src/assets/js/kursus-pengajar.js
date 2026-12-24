// The parts of kursus/mengajar.html around the classes: the application of a new tutor, the hours a
// tutor is free, the profile, and the sessions taught in a month with their fee.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];

  function lamar(akar, g, muat) {
    if (g && g.status === 'henti') return A.tambah((akar.replaceChildren(), akar), [K.kosong('Akun pengajarmu sedang dihentikan', g.catatan || 'Hubungi pengelola lewat halaman Bantuan.', el('a', 'Bantuan', { 'class': 'btn', href: 'bantuan.html' })), el('h2', 'Honor')].concat(rekap()));
    g = g || { jenjang: [], bidang: '', pengalaman: '', bio: '', status: '' };
    var jenjang = ['SD', 'SMP', 'SMA'].map(function (j) { var c = K.centang(j, g.jenjang.indexOf(j) >= 0); c.dataset.j = j; return c; });
    var bidang = A.isian('Bidang', { maxlength: 200, required: true, nilai: g.bidang, placeholder: 'Aljabar, kombinatorika' }), alami = A.isian('Pengalaman', { rows: 6, minlength: 20, maxlength: 3000, required: true, nilai: g.pengalaman }, 'Prestasi, pengalaman mengajar, dan tautan yang bisa dilihat. Hanya dibaca pengelola.');
    var bio = A.isian('Perkenalan singkat', { rows: 3, maxlength: 500, nilai: g.bio }, 'Dibaca murid di daftar kelas. Boleh diisi nanti.'), b = el('button', g.status ? 'Kirim ulang' : 'Kirim lamaran', { type: 'submit', 'class': 'btn' });
    var f = el('form', [el('fieldset', [el('legend', 'Jenjang yang bisa kamu ajar'), el('div', jenjang, { 'class': 'ks-centang-baris' })], { 'class': 'ks-kunci' }), bidang, alami, bio, el('p', b, { 'class': 'akun-actions' })], { 'class': 'ks-kotak ks-sempit' });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault(); b.disabled = true;
      K.rpc('kursus_lamar', { p: { jenjang: jenjang.filter(function (c) { return c.masukan.checked; }).map(function (c) { return c.dataset.j; }), bidang: bidang.masukan.value, pengalaman: alami.masukan.value, bio: bio.masukan.value } }).then(muat).then(function () { A.bilang('Lamaranmu terkirim.', 'ok'); }, function (e) { b.disabled = false; A.gagal(e); });
    });
    akar.replaceChildren(el('h1', g.status === 'menunggu' ? 'Lamaranmu sedang dibaca' : 'Mengajar di sini'), el('p', g.status === 'menunggu' ? 'Pengelola memeriksa lamaranmu. Kamu masih bisa mengubahnya di bawah.' : g.status === 'ditolak' ? 'Lamaranmu belum diterima.' + (g.catatan ? ' Catatan pengelola: ' + g.catatan : '') + ' Kamu boleh memperbaikinya dan mengirim ulang.' : 'Ingin mengajar di sini? Isi lamaran singkat ini. Setelah disetujui, kelas, jadwal, dan rekap mengajarmu ada di halaman ini.', { 'class': g.status ? 'ka-info' : 'lead' }), f);
  }

  // ---------------------------------------------------------------- free hours
  function jadwal(g) {
    var luang = {}, meja = el('table', null, { 'class': 'ks-luang' }), ganti = K.centang('Saya bersedia menggantikan pengajar lain', g.ganti), status = el('span', '', { 'class': 'muted', role: 'status' });
    g.waktu.forEach(function (w) { luang[w] = true; });
    var cat = null;
    function lukis(b, on) { var w = b.dataset.w; if (on) luang[w] = true; else delete luang[w]; b.setAttribute('aria-pressed', String(!!on)); status.textContent = Object.keys(luang).length + ' jam per minggu, belum disimpan'; }
    var badan = [];
    for (var j = 6; j <= 22; j++) (function (jam) {
      badan.push(el('tr', [el('th', (jam < 10 ? '0' : '') + jam + '.00', { scope: 'row' })].concat(HARI.map(function (h, i) { var w = (i + 1) * 100 + jam; return el('td', el('button', null, { type: 'button', 'data-w': w, 'aria-pressed': String(!!luang[w]), 'aria-label': h + ' ' + jam + '.00' })); }))));
    })(j);
    A.tambah(meja, [el('thead', el('tr', [el('td', '')].concat(HARI.map(function (h) { return el('th', el('abbr', h.slice(0, 3), { title: h }), { scope: 'col' }); })))), el('tbody', badan)]);
    // a mouse paints over several hours; touch scrolls the page and marks one by one
    meja.addEventListener('pointerdown', function (ev) { var b = ev.target.closest('button'); if (!b || ev.pointerType !== 'mouse' || ev.button) return; cat = b.getAttribute('aria-pressed') !== 'true'; lukis(b, cat); });
    meja.addEventListener('pointerover', function (ev) { var b = ev.target.closest('button'); if (b && cat !== null && ev.buttons) lukis(b, cat); });
    window.addEventListener('pointerup', function () { setTimeout(function () { cat = null; }, 0); });
    meja.addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b && cat === null) lukis(b, b.getAttribute('aria-pressed') !== 'true'); });
    var bidang = A.isian('Bidang', { maxlength: 200, nilai: g.bidang }), bio = A.isian('Perkenalan singkat', { rows: 3, maxlength: 500, nilai: g.bio }, 'Dibaca murid di daftar kelas.');
    var simpan = A.tombol('Simpan', function () {
      simpan.disabled = true;
      K.rpc('kursus_profil', { p: { bio: bio.masukan.value, bidang: bidang.masukan.value, ganti: ganti.masukan.checked, waktu: Object.keys(luang) } }).then(function () { status.textContent = ''; g.waktu = Object.keys(luang).map(Number); g.bio = bio.masukan.value; g.bidang = bidang.masukan.value; g.ganti = ganti.masukan.checked; A.bilang('Tersimpan.', 'ok'); }, A.gagal).then(function () { simpan.disabled = false; });
    });
    return [el('p', 'Tandai jam kamu bisa mengajar dalam seminggu, waktu WIB. Pengelola memakainya untuk mencari pengajar dan pengganti.', { 'class': 'lead' }), el('div', meja, { 'class': 'ks-luang-kotak' }), ganti,
      el('h2', 'Yang dibaca murid'), el('div', [bidang, bio], { 'class': 'ks-sempit' }), el('p', [simpan, status], { 'class': 'akun-actions' })];
  }

  // ---------------------------------------------------------------- the month
  K.tabelHonor = function (L) {
    var total = L.reduce(function (a, s) { return a + s.honor; }, 0), bayar = L.reduce(function (a, s) { return a + (s.dibayar ? s.honor : 0); }, 0);
    return el('div', el('table', [el('thead', el('tr', ['Tanggal', 'Kelas', 'Honor', 'Status'].map(function (h) { return el('th', h); }))),
      el('tbody', L.map(function (s) { return el('tr', [el('td', K.tglPendek(s.mulai)), el('td', [s.nama, s.judul ? el('small', s.judul) : '', s.ganti ? el('small', 'sebagai pengganti') : '']), el('td', s.honor ? K.rupiah(s.honor) : '-'), el('td', s.dibayar ? K.pil('Dibayar', 'beres') : K.pil('Belum', 'tunggu'))]); })),
      el('tfoot', el('tr', [el('th', L.length + ' sesi', { scope: 'row' }), el('td', A.angka(L.reduce(function (a, s) { return a + s.menit; }, 0) / 60) + ' jam'), el('td', el('strong', K.rupiah(total))), el('td', bayar < total && bayar ? 'sisa ' + K.rupiah(total - bayar) : '')]))]), { 'class': 'ks-tabel ks-honor', tabindex: '0', role: 'region', 'aria-label': 'Sesi bulan ini' });
  };
  K.pilihBulan = function (lukis) {
    var b = K.isoHari(Date.now()).slice(0, 7), nama = el('strong', '', { 'aria-live': 'polite' }), maju;
    function geser(n) { var d = new Date(b + '-15T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); b = d.toISOString().slice(0, 7); segar(); }
    function segar() { nama.textContent = K.bulan(Date.parse(b + '-15T00:00:00Z')); maju.disabled = b >= K.isoHari(Date.now()).slice(0, 7); lukis(b); }
    maju = A.tombol('›', function () { geser(1); }, true, { 'aria-label': 'Bulan berikutnya' });
    var x = el('div', [A.tombol('‹', function () { geser(-1); }, true, { 'aria-label': 'Bulan sebelumnya' }), nama, maju], { 'class': 'ks-kal-atas ks-bulan' });
    x.segar = segar;
    return x;
  };
  function rekap() {
    var isi = el('div'), minta = 0, bulan = K.pilihBulan(function (b) {
      var ini = ++minta;
      K.rpc('kursus_rekap', { bulan: b }).then(function (L) { if (ini === minta) isi.replaceChildren(L.length ? K.tabelHonor(L) : el('p', 'Belum ada jurnal yang terisi di bulan ini.', { 'class': 'muted' })); }, function (e) { if (ini === minta) isi.replaceChildren(el('p', A.pesan(e), { 'class': 'login-msg no' })); });
    });
    bulan.segar();
    return [el('p', 'Dihitung dari jurnal yang sudah kamu isi. Pengelola yang mentransfer dan menandainya sudah dibayar.', { 'class': 'muted' }), bulan, isi];
  }
  window.KursusPengajar = { lamar: lamar, luang: jadwal, rekap: rekap };
})();

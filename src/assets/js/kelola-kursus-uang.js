// kelola-kursus.html: invoices with the proofs of payment, the list of all pupils, announcements,
// and what pupils say about the sessions.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, KK = window.KursusKelola = window.KursusKelola || {}, saring = 'diperiksa', kelasPilih = '';

  // the photo of a transfer next to the decision
  function periksa(c, t) {
    var catatan = A.isian('Catatan untuk murid', { maxlength: 300, nilai: t.catatan || '' }, 'Isi alasannya kalau bukti ditolak.'), kotak = el('div', K.foto(t.bukti, 'Bukti transfer'), { 'class': 'rk-bukti' });
    function putus(status) { return K.rpc('kelola_kursus_tagihan', { nomor: t.no, p: { status: status, catatan: catatan.masukan.value } }); }
    var tolak = A.tombol('Bukti belum cocok', function () { tolak.disabled = true; putus('belum').then(function () { var x = tolak.closest('dialog'); if (x) x.close(); return c.muat(); }).then(function () { A.bilang('Dikembalikan ke murid.', 'ok'); }).catch(function (e) { tolak.disabled = false; A.gagal(e); }); }, true);
    c.dialog('Periksa transfer ' + t.dari, [el('p', t.judul + ', ' + t.nama + '. Jumlahnya ' + K.rupiah(t.jumlah) + '. Cocokkan dengan mutasi rekeningmu.'), kotak, catatan, el('p', tolak, { 'class': 'akun-actions' })], 'Tandai lunas', function () { return putus('lunas'); }, 'Tagihan lunas.');
  }
  function baris(c, t) {
    var s = K.papan.BAYAR[t.status], telat = t.status === 'belum' && t.tenggat && t.tenggat < K.isoHari(Date.now());
    return el('li', [el('div', [el('strong', t.dari), el('span', t.judul + ', ' + t.nama), el('span', t.status === 'lunas' ? 'Lunas ' + K.tglPendek(t.lunas) : t.tenggat ? 'Paling lambat ' + K.tglIso(t.tenggat) : 'Dibuat ' + K.tglPendek(t.dibuat), { 'class': 'muted' })]),
      el('p', [el('strong', K.rupiah(t.jumlah), { 'class': 'ks-nilai' }), telat ? K.pil('Lewat tenggat', 'batal') : K.pil(s[0], s[1]),
        t.status === 'diperiksa' ? A.tombol('Periksa bukti', function () { periksa(c, t); }) : t.status === 'belum' ? A.tombol('Tandai lunas', c.lakukan('kelola_kursus_tagihan', { nomor: t.no, p: { status: 'lunas', catatan: t.catatan } }, 'Tagihan lunas.'), true) : t.status === 'lunas' && t.bukti ? A.tombol('Lihat bukti', function () { A.dialog('Bukti transfer ' + t.dari, el('div', K.foto(t.bukti, 'Bukti transfer'), { 'class': 'rk-bukti' }), 'Tutup', function () { return Promise.resolve(); }); }, true) : '',
        t.status === 'belum' ? K.wa(t.wa, 'Halo ' + t.dari + ', mengingatkan ' + t.judul + ' untuk ' + t.nama + ' sebesar ' + K.rupiah(t.jumlah) + (t.tenggat ? ', paling lambat ' + K.tglIso(t.tenggat) : '') + '.', 'Ingatkan', 'btn btn-ghost') : '',
        t.status === 'belum' ? A.tombol('Batalkan', function () { c.dialog('Batalkan tagihan ini?', el('p', t.judul + ' untuk ' + t.dari + ' tidak perlu dibayar lagi.'), 'Batalkan tagihan', function () { return K.rpc('kelola_kursus_tagihan', { nomor: t.no, p: { status: 'batal', catatan: t.catatan } }); }, 'Tagihan dibatalkan.', true); }, true) : ''], { 'class': 'akun-actions' })]);
  }
  function buat(c) {
    var L = c.d.kelas.filter(function (k) { return k.status !== 'selesai' && k.murid.some(function (m) { return m.status === 'aktif'; }); });
    if (!L.length) return A.bilang('Belum ada kelas dengan murid aktif.', 'no');
    var kls = K.pilihan('Kelas', L.map(function (k) { return [k.slug, k.nama]; }), L.some(function (k) { return k.slug === kelasPilih; }) ? kelasPilih : L[0].slug), judul = A.isian('Untuk apa', { maxlength: 120, required: true, placeholder: 'Iuran ' + K.bulan(Date.now()) }), jumlah = A.isian('Jumlah (rupiah)', { type: 'number', min: 1000, step: 500, required: true });
    var tenggat = A.isian('Paling lambat', { type: 'date' }, 'Boleh kosong.'), hingga = A.isian('Kelas terbuka sampai', { type: 'date' }, 'Kalau diisi, masa kelas murid diperpanjang sampai tanggal ini setelah lunas.'), siapa = el('fieldset');
    function segar() {
      var k = L.filter(function (x) { return x.slug === kls.masukan.value; })[0];
      jumlah.masukan.value = k.harga || '';
      siapa.replaceChildren(el('legend', 'Murid')); k.murid.filter(function (m) { return m.status === 'aktif'; }).forEach(function (m) { var x = K.centang(m.nama + (m.sampai ? ', terbuka sampai ' + K.tglIso(m.sampai) : ''), true); x.masukan.value = m.id; siapa.appendChild(x); });
    }
    kls.masukan.addEventListener('change', segar); segar();
    c.dialog('Buat tagihan', [kls, judul, K.baris(jumlah, tenggat), hingga, siapa], 'Kirim tagihan', function () {
      return K.rpc('kelola_kursus_tagih', { kode: kls.masukan.value, p: { judul: judul.masukan.value, jumlah: Number(jumlah.masukan.value), tenggat: tenggat.masukan.value, hingga: hingga.masukan.value, murid: A.$all('input:checked', siapa).map(function (x) { return x.value; }) } });
    }, 'Tagihan terkirim ke murid.').then(function (ya) { if (ya) saring = 'belum'; });
  }
  KK.tagihan = function (c) {
    return function () {
      var S = c.d.tagihan, kotak = el('div'), jum = function (st) { return S.filter(function (t) { return t.status === st; }).reduce(function (a, t) { return a + t.jumlah; }, 0); }, bulan = K.isoHari(Date.now()).slice(0, 7);
      var masuk = S.filter(function (t) { return t.status === 'lunas' && K.isoHari(t.lunas).slice(0, 7) === bulan; }).reduce(function (a, t) { return a + t.jumlah; }, 0), n = S.filter(function (t) { return t.status === 'diperiksa'; }).length;
      if (!S.length) return [K.kosong('Belum ada tagihan', 'Kirim tagihan ke murid satu kelas sekaligus. Murid dan orang tuanya mengirim bukti transfer di sini, dan kamu tinggal mencocokkannya.', A.tombol('Buat tagihan', function () { buat(c); }))];
      if (saring === 'diperiksa' && !n) saring = 'belum';
      function lukis() {
        var L = S.filter(function (t) { return (saring === 'semua' || t.status === saring) && (!kelasPilih || t.kursus === kelasPilih); });
        kotak.replaceChildren(L.length ? el('ul', L.map(function (t) { return baris(c, t); }), { 'class': 'ks-baris' }) : el('p', 'Tidak ada tagihan di sini.', { 'class': 'ka-info' }));
      }
      var pilih = K.pilihan('Kelas', [['', 'Semua kelas']].concat(c.d.kelas.filter(function (k) { return S.some(function (t) { return t.kursus === k.slug; }); }).map(function (k) { return [k.slug, k.nama]; })), kelasPilih);
      pilih.masukan.addEventListener('change', function () { kelasPilih = pilih.masukan.value; lukis(); });
      lukis();
      return [K.papan.angka([['masuk bulan ini', K.rupiah(masuk)], ['belum dibayar', K.rupiah(jum('belum'))], ['sedang diperiksa', K.rupiah(jum('diperiksa'))]]),
        el('p', [A.tombol('Buat tagihan', function () { buat(c); }), A.tombol('Unduh CSV', function () { A.unduh(A.csv([['Nomor', 'Murid', 'Kelas', 'Tagihan', 'Jumlah', 'Status', 'Tenggat', 'Lunas']].concat(S.map(function (t) { return [t.no, t.dari, t.nama, t.judul, t.jumlah, K.papan.BAYAR[t.status][0], t.tenggat || '', t.lunas ? K.isoHari(t.lunas) : '']; }))), 'tagihan-' + K.isoHari(Date.now()) + '.csv'); }, true)], { 'class': 'akun-actions' }),
        K.saring([['diperiksa', 'Perlu diperiksa (' + n + ')'], ['belum', 'Belum dibayar'], ['lunas', 'Lunas'], ['semua', 'Semua']], saring, function (v) { saring = v; lukis(); }, 'Status'), el('div', pilih, { 'class': 'ks-sempit' }), kotak];
    };
  };
  // proofs that wait, for the list of requests
  KK.bukti = function (c) { return (c.d.tagihan || []).filter(function (t) { return t.status === 'diperiksa'; }).map(function (t) { return baris(c, t); }); };

  // ---------------------------------------------------------------- all pupils
  KK.murid = function (c) {
    return function () {
      var S = {}, kini = K.isoHari(Date.now()), pilih = 'aktif', kata = '', kotak = el('div');
      c.d.kelas.forEach(function (k) { k.murid.forEach(function (m) { var x = S[m.id] = S[m.id] || { m: m, L: [] }; x.L.push({ k: k, m: m }); }); });
      var L = Object.keys(S).map(function (i) { return S[i]; }).sort(function (a, b) { return a.m.nama.localeCompare(b.m.nama, 'id'); });
      if (!L.length) return [K.kosong('Belum ada murid', 'Murid muncul di sini setelah mendaftar ke salah satu kelas.')];
      function hidup(x) { return x.L.some(function (y) { return y.m.status === 'aktif' && y.k.status !== 'selesai' && !(y.m.sampai && y.m.sampai < kini); }); }
      function habis(x) { return x.L.some(function (y) { return y.m.status === 'aktif' && y.k.status !== 'selesai' && y.m.sampai && Date.parse(y.m.sampai) < Date.now() + 7 * 86400000; }); }
      function hutang(x) { return (c.d.tagihan || []).filter(function (t) { return t.id === x.m.id && t.status === 'belum'; }).reduce(function (a, t) { return a + t.jumlah; }, 0); }
      function lukis() {
        var T = L.filter(function (x) { return (pilih === 'semua' || (pilih === 'aktif' ? hidup(x) : habis(x))) && (x.m.nama + ' ' + x.m.sekolah + ' ' + x.m.email).toLowerCase().indexOf(kata) >= 0; });
        kotak.replaceChildren(T.length ? el('ul', T.map(function (x) {
          var h = hutang(x);
          return el('li', [el('div', [el('strong', x.m.nama), c.kontak(x.m), el('span', x.L.filter(function (y) { return y.m.status === 'aktif'; }).map(function (y) { return y.k.nama + (y.m.sampai ? ' (sampai ' + K.tglIso(y.m.sampai) + ')' : ''); }).join(', '))]), el('p', [h ? K.pil('Belum bayar ' + K.rupiah(h), 'tunggu') : '', habis(x) ? K.pil('Masa kelas hampir habis', 'tunggu') : ''], { 'class': 'ks-pil-baris' })]);
        }), { 'class': 'ks-baris' }) : el('p', 'Tidak ada murid yang cocok.', { 'class': 'ka-info' }));
      }
      var cari = A.isian('Cari', { type: 'search', placeholder: 'Nama, sekolah, atau email' });
      cari.masukan.addEventListener('input', function () { kata = cari.masukan.value.trim().toLowerCase(); lukis(); });
      lukis();
      return [K.saring([['aktif', 'Aktif (' + L.filter(hidup).length + ')'], ['habis', 'Hampir habis (' + L.filter(habis).length + ')'], ['semua', 'Semua (' + L.length + ')']], pilih, function (v) { pilih = v; lukis(); }, 'Murid'), el('div', cari, { 'class': 'ks-sempit' }), kotak,
        el('p', A.tombol('Unduh CSV', function () { A.unduh(A.csv([['Nama', 'Kelas sekolah', 'Sekolah', 'WhatsApp', 'Email', 'Kelas', 'Status', 'Sampai']].concat([].concat.apply([], L.map(function (x) { return x.L.map(function (y) { return [y.m.nama, y.m.kelas, y.m.sekolah, y.m.wa, y.m.email, y.k.nama, y.m.status, y.m.sampai || '']; }); })))), 'murid-' + kini + '.csv'); }, true), { 'class': 'akun-actions' })];
    };
  };

  // ---------------------------------------------------------------- announcements
  KK.kabar = function (c) {
    return function () {
      var ke = K.pilihan('Kepada', [['murid', 'Semua murid aktif'], ['pengajar', 'Semua pengajar']].concat(c.d.kelas.filter(function (k) { return k.status !== 'selesai' && k.status !== 'draf'; }).map(function (k) { return [k.slug, 'Murid dan pengajar ' + k.nama]; }))), judul = A.isian('Judul', { maxlength: 160, required: true, placeholder: 'Libur 1 sampai 5 Januari' }), isi = A.isian('Isi', { rows: 4, maxlength: 300 }, 'Paling banyak 300 huruf.'), b = el('button', 'Kirim pengumuman', { type: 'submit', 'class': 'btn' });
      var f = el('form', [ke, judul, isi, el('p', b, { 'class': 'akun-actions' })], { 'class': 'ks-sempit' });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault(); b.disabled = true;
        K.rpc('kelola_kursus_kabari', { p: { kepada: ke.masukan.value, judul: judul.masukan.value, isi: isi.masukan.value } }).then(function (n) { A.bilang(n ? 'Pengumuman terkirim ke ' + n + ' orang.' : 'Belum ada penerimanya.', n ? 'ok' : 'no'); if (n) { judul.masukan.value = isi.masukan.value = ''; } }, A.gagal).then(function () { b.disabled = false; });
      });
      return [el('p', 'Pengumuman muncul di lonceng penerimanya. Tidak dikirim lewat email atau WhatsApp.', { 'class': 'lead' }), f];
    };
  };

  // ---------------------------------------------------------------- feedback
  KK.umpan = function (c, n) {
    var L = c.d.umpan || [];
    if (!L.length) return el('p', 'Murid bisa memberi penilaian setelah setiap sesi. Hasilnya hanya terbaca di sini.', { 'class': 'ka-info' });
    var rata = L.reduce(function (a, u) { return a + u.nilai; }, 0) / L.length;
    return [el('p', ['Rata-rata ', el('strong', A.angka(Math.round(rata * 10) / 10) + ' dari 5'), ' dari ' + L.length + ' penilaian dalam empat bulan terakhir.']), el('ul', L.slice(0, n).map(function (u) { return el('li', [el('div', [u.isi ? K.paragraf('“' + u.isi + '”') : '', el('span', [u.dari, (u.judul || 'sesi') + ' di ' + u.nama, u.pengajar].filter(Boolean).join(', '), { 'class': 'muted' })]), el('strong', u.nilai + ' / 5', { 'class': 'ks-nilai' })]); }), { 'class': 'ks-baris' })];
  };
  KK.rataPengajar = function (c, nama) { var L = (c.d.umpan || []).filter(function (u) { return u.pengajar === nama; }); return L.length < 3 ? '' : 'Penilaian murid ' + A.angka(Math.round(10 * L.reduce(function (a, u) { return a + u.nilai; }, 0) / L.length) / 10) + ' dari 5 (' + L.length + ' penilaian)'; };
})();

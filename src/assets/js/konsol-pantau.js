// konsol.html: the overview and the page "Ketepatan pengajar". The rule of what is on time is in
// konsol-hitung.js, the data come from supabase/konsol.sql.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, H = window.KonsolHitung, G = window.KonsolGrafik, X = window.Konsol = {}, HARI = 86400000;
  X.NAMA = { masuk: 'Mulai sesi', materi: 'Materi', jurnal: 'Jurnal', rekaman: 'Rekaman' };

  // ---- shared by all parts of the console
  X.iso = function (n) { return K.isoHari(Date.now() + (n || 0) * HARI); };
  X.kepala = function (judul, ket, aksi) { return el('header', [el('div', [el('h1', judul), ket ? el('p', ket) : '']), aksi ? el('div', aksi, { 'class': 'kn-aksi' }) : ''], { 'class': 'kn-kepala' }); };
  X.ruang = function (s) { return 'kursus/ruang.html?k=' + s.kursus + '#sesi-' + s.no; };
  X.topik = function (s) { return s.judul || 'Sesi ' + K.tglPendek(s.mulai); };
  X.csv = function (nama, L) { return A.tombol('Unduh CSV', function () { A.unduh(A.csv(L()), nama + '-' + X.iso() + '.csv'); }, true); };
  // a box that waits for the server, and draws again with segar()
  X.kotak = function (ambil, lukis) {
    var x = el('div', null, { 'class': 'kn-isi', 'aria-live': 'off' }), ke = 0;
    x.segar = function () {
      var ini = ++ke;
      x.classList.add('muat');
      if (!x.firstChild) x.appendChild(el('p', 'Memuat…', { 'class': 'ka-muat' }));
      return Promise.resolve().then(ambil).then(function (d) { if (ini === ke) { x.replaceChildren(); A.tambah(x, lukis(d)); } }).catch(function (e) { if (ini === ke) x.replaceChildren(K.kosong('Belum bisa dimuat', X.pesan(e), A.tombol('Coba lagi', x.segar))); }).then(function () { if (ini === ke) x.classList.remove('muat'); });
    };
    x.segar();
    return x;
  };
  X.pesan = function (e) {
    var P = { 'baru saja diingatkan': 'Pengajar sudah diingatkan tentang sesi ini kurang dari 6 jam yang lalu.', 'tanpa pengajar': 'Sesi ini belum punya pengajar.', aturan: 'Periksa angkanya. Ada yang di luar batas.', isi: 'Tulis dulu catatannya untuk pengajar.', waktu: 'Periksa tanggal atau jamnya.', alasan: 'Tulis dulu apa yang perlu diperbaiki.', 'sudah disetujui': 'Yang ini sudah disetujui.' };
    return X.belum(e) ? 'Jalankan seluruh isi supabase/konsol.sql di SQL Editor Supabase, lalu muat ulang halaman ini.' : P[e && e.message] || A.pesan(e);
  };
  X.belum = function (e) { return !!e && (e.kode === 'PGRST202' || /schema cache/.test(e.message)); };
  X.gagal = function (e) { A.bilang(X.pesan(e), 'no'); };
  X.rpc = function (n, x) { return K.rpc(n, x).catch(function (e) { e.teks = X.pesan(e); throw e; }); };

  // the days, the tutor and the class that are looked at; kept while going from part to part
  var RENTANG = [['7', '7 hari terakhir'], ['30', '30 hari terakhir'], ['bulan', 'Bulan ini'], ['lalu', 'Bulan lalu'], ['90', '90 hari terakhir'], ['pilih', 'Pilih tanggal']];
  X.pilih = { rentang: '30', dari: '', hingga: '', guru: '', kelas: '' };
  X.hari = function () {
    var p = X.pilih, kini = X.iso(), b = kini.slice(0, 7) + '-01';
    if (p.rentang === 'pilih' && p.dari && p.hingga) return { dari: p.dari, hingga: p.hingga };
    if (p.rentang === 'bulan') return { dari: b, hingga: kini };
    if (p.rentang === 'lalu') { var akhir = new Date(Date.parse(b) - HARI).toISOString().slice(0, 10); return { dari: akhir.slice(0, 7) + '-01', hingga: akhir }; }
    return { dari: X.iso(1 - (Number(p.rentang) || 30)), hingga: kini };
  };
  // muat: asks the server again (other days). lukis: only draws again (other tutor or class)
  X.saring = function (muat, lukis, tambahan) {
    var p = X.pilih, r = K.pilihan('Rentang', RENTANG, p.rentang), dari = A.isian('Dari', { type: 'date', nilai: p.dari }), hingga = A.isian('Sampai', { type: 'date', nilai: p.hingga }), guru = K.pilihan('Pengajar', [['', 'Semua pengajar']], ''), kelas = K.pilihan('Kelas', [['', 'Semua kelas']], '');
    function tanggal() { dari.hidden = hingga.hidden = r.masukan.value !== 'pilih'; }
    r.masukan.addEventListener('change', function () {
      if (r.masukan.value === 'pilih' && !p.dari) { var h = X.hari(); dari.masukan.value = p.dari = h.dari; hingga.masukan.value = p.hingga = h.hingga; }
      p.rentang = r.masukan.value; tanggal(); muat();
    });
    [[dari, 'dari'], [hingga, 'hingga']].forEach(function (x) { x[0].masukan.addEventListener('change', function () { p[x[1]] = x[0].masukan.value; if (p.dari && p.hingga) muat(); }); });
    guru.masukan.addEventListener('change', function () { p.guru = guru.masukan.value; lukis(); });
    kelas.masukan.addEventListener('change', function () { p.kelas = kelas.masukan.value; lukis(); });
    tanggal();
    var x = el('div', [r, dari, hingga, guru, kelas].concat(tambahan || []), { 'class': 'kn-saring' });
    // the names that occur in these days
    x.isi = function (S) {
      function opsi(m, L, semua, kini) { var U = {}; L.forEach(function (o) { U[o[0]] = o[1]; }); m.replaceChildren(el('option', semua, { value: '' })); Object.keys(U).sort(function (a, b) { return U[a].localeCompare(U[b], 'id'); }).forEach(function (k) { m.appendChild(el('option', U[k], { value: k })); }); m.value = kini; if (m.value !== kini) { m.value = ''; return ''; } return kini; }
      p.guru = opsi(guru.masukan, [].concat.apply([], S.map(function (s) { return s.guru.map(function (g) { return [g.id, g.nama]; }); })), 'Semua pengajar', p.guru);
      p.kelas = opsi(kelas.masukan, S.map(function (s) { return [s.kursus, s.nama]; }), 'Semua kelas', p.kelas);
    };
    return x;
  };
  X.cocok = function (s) { var p = X.pilih; return (!p.guru || s.guru.some(function (g) { return g.id === p.guru; })) && (!p.kelas || s.kursus === p.kelas); };

  // ---- one state: a sign and words, never only a colour
  var TANDA = { tepat: '✓', telat: '!', lewat: '✕', nanti: '…', tanpa: '–' };
  X.tanda = function (h, p, s, bernama) {
    var t = { tepat: h === 'masuk' ? K.jam(p.waktu || 0) : 'Tepat', telat: 'Telat ' + H.lama(p.lama || 0), lewat: h === 'masuk' ? 'Tidak ditekan' : 'Belum ada', nanti: 'Menunggu', tanpa: s.status === 'batal' ? 'Batal' : 'Tidak dihitung' }[p.s];
    return el('span', [el('i', TANDA[p.s], { 'aria-hidden': 'true' }), bernama ? X.NAMA[h] + ': ' + t.toLowerCase() : t], { 'class': 'kn-tanda', 'data-s': p.s, title: X.NAMA[h] + (p.waktu ? ': ' + A.jamPendek(p.waktu) + ' WIB' : '') + (p.batas && p.s !== 'tanpa' ? ', batas ' + A.jamPendek(p.batas) + ' WIB' : '') });
  };
  function rentangJam(s) { return K.jam(s.mulai) + '–' + K.jam(s.mulai + s.menit * 60000); }
  function siapa(s) { return s.guru.map(function (g) { return g.nama; }).join(', ') || 'Belum ada pengajar'; }

  function ingatkan(s, hal, segar) {
    return A.dialog('Ingatkan ' + siapa(s) + '?', [el('p', X.topik(s) + ', ' + s.nama + ', ' + K.tanggal(s.mulai) + '. Yang diminta: ' + hal.map(function (h) { return X.NAMA[h].toLowerCase(); }).join(', ') + '.'), el('p', 'Pengingat muncul di lonceng pengajar. Kamu juga bisa menulis langsung:', { 'class': 'muted' }),
      el('p', s.guru.map(function (g) { return K.wa(g.wa, 'Halo ' + g.nama + ', mohon lengkapi ' + hal.join(', ') + ' untuk ' + X.topik(s) + ' (' + s.nama + ', ' + K.tanggal(s.mulai) + '). Berkasnya lewat tautan Google Drive, ya. Terima kasih.', 'WhatsApp ' + g.nama, 'btn btn-ghost'); }), { 'class': 'akun-actions' })], 'Kirim pengingat', function () { return X.rpc('kelola_konsol_ingatkan', { nomor: s.no, p: hal }); })
      .then(function (ya) { if (ya) { A.bilang('Pengingat terkirim.', 'ok'); segar(); } });
  }
  function catatMasuk(s, segar) {
    var x = A.isian('Pengajar mulai pada', { type: 'datetime-local', nilai: K.keInput(s.masuk || s.mulai) }, 'Waktu WIB. Kosongkan untuk menghapus catatannya.');
    A.dialog('Waktu mulai ' + X.topik(s), [el('p', 'Untuk pengajar yang lupa menekan tombol. Di daftar ini akan tertulis bahwa kamu yang mencatatnya.'), x], 'Simpan', function () { return X.rpc('kelola_konsol_masuk', { nomor: s.no, waktu: K.dariInput(x.masukan.value) }); }).then(function (ya) { if (ya) { A.bilang('Waktu mulai disimpan.', 'ok'); segar(); } });
  }
  function baris(s, a, segar) {
    var p = H.periksa(s, a, Date.now()), k = H.kurang(p);
    return el('tr', [el('th', [el('a', X.topik(s), { href: X.ruang(s) }), el('small', s.nama + ', ' + siapa(s) + (s.ganti ? ' (pengganti)' : ''))], { scope: 'row' }), el('td', [K.tglPendek(s.mulai), el('small', rentangJam(s))], { 'data-judul': 'Waktu' })].concat(H.HAL.map(function (h) {
      return el('td', [X.tanda(h, p[h], s), h === 'masuk' && s.dicatat ? el('small', 'dicatat pengelola') : '', h === 'materi' && s.materi.tunggu ? el('small', s.materi.tunggu + ' menunggu persetujuan') : '', h === 'materi' && s.materi.jumlah ? el('small', s.materi.jumlah + ' tautan' + (s.materi.drive < s.materi.jumlah ? ', ' + (s.materi.jumlah - s.materi.drive) + ' bukan Drive' : '')) : ''], { 'data-judul': X.NAMA[h] });
    }), el('td', [k.length ? A.tombol('Ingatkan', function () { ingatkan(s, k, segar); }) : '', s.status !== 'batal' && s.mulai < Date.now() && (s.dicatat || p.masuk.s !== 'tepat') ? A.tombol('Catat mulai', function () { catatMasuk(s, segar); }, true) : '', s.ingat ? el('small', 'diingatkan ' + A.lalu(Date.now() - s.ingat)) : ''], { 'class': 'kn-tombol' })), { 'data-batal': s.status === 'batal' ? '1' : null });
  }

  // ---------------------------------------------------------------- on time
  X.ketepatan = function () {
    var S = [], tampil = 'semua', saring = X.saring(function () { isi.segar(); }, function () { gambar(); }), hasil = el('div'), aturan;
    function gambar() {
      var kini = Date.now(), L = S.filter(X.cocok), P = L.map(function (s) { return H.periksa(s, aturan, kini); }), n = H.jumlah(P), guru = H.perGuru(L, aturan, kini).filter(function (g) { return !X.pilih.guru || g.id === X.pilih.guru; });
      var masalah = L.filter(function (s, i) { return H.HAL.some(function (h) { return P[i][h].s === 'telat' || P[i][h].s === 'lewat'; }); }), kurang = L.filter(function (s, i) { return H.kurang(P[i]).length; });
      var daftar = el('div'), M = { semua: L, masalah: masalah, kurang: kurang };
      function lukisDaftar(v) {
        tampil = v; var T = M[v], batas = 100;
        function isiDaftar() {
          daftar.replaceChildren(T.length ? el('div', el('table', [el('thead', el('tr', ['Sesi', 'Waktu'].concat(H.HAL.map(function (h) { return X.NAMA[h]; }), '').map(function (h) { return el('th', h, { scope: 'col' }); }))), el('tbody', T.slice(0, batas).map(function (s) { return baris(s, aturan, isi.segar); }))]), { 'class': 'kn-tabel kn-pantau' }) : el('p', v === 'semua' ? 'Tidak ada sesi di rentang ini.' : 'Tidak ada. Semuanya beres.', { 'class': 'kn-kosong' }));
          if (T.length > batas) daftar.appendChild(el('p', A.tombol('Tampilkan ' + Math.min(100, T.length - batas) + ' lagi', function () { batas += 100; isiDaftar(); }, true), { 'class': 'akun-actions' }));
        }
        isiDaftar();
      }
      lukisDaftar(tampil);
      hasil.replaceChildren();
      A.tambah(hasil, [el('section', [G.busur(H.persen(n.semua), 'tepat waktu')].concat(H.HAL.map(function (h) {
        var x = n[h], p = H.persen(x);
        return el('div', [el('h2', X.NAMA[h]), el('strong', p == null ? '-' : p + '%'), jalur(x), el('p', [x.tepat + ' tepat', x.telat ? x.telat + ' telat' : '', x.lewat ? x.lewat + ' belum ada' : ''].filter(Boolean).join(', '))]);
      })), { 'class': 'kn-kartu kn-skor' }),
      el('section', [el('header', [el('div', [el('h2', 'Pengajar'), el('p', 'Yang paling perlu dibantu ada di atas.')]), X.csv('ketepatan-pengajar', function () { return [['Pengajar', 'Sesi', 'Tepat waktu (%)'].concat(H.HAL.map(function (h) { return X.NAMA[h] + ' (%)'; }), 'Belum ada')].concat(guru.map(function (g) { return [g.nama, g.sesi, g.persen == null ? '' : g.persen].concat(H.HAL.map(function (h) { var p = H.persen(g.n[h]); return p == null ? '' : p; }), g.kurang); })); })]),
        guru.length ? el('div', el('table', [el('thead', el('tr', ['Pengajar', 'Sesi', 'Tepat waktu'].concat(H.HAL.map(function (h) { return X.NAMA[h]; }), 'Belum ada').map(function (h, i) { return el('th', h, { scope: 'col', 'class': i ? 'n' : null }); }))), el('tbody', guru.map(function (g) {
          return el('tr', [el('th', [el('button', g.nama, { type: 'button', 'class': 'kn-tautan', onclick: function () { X.pilih.guru = X.pilih.guru ? '' : g.id; saring.isi(S); gambar(); }, title: X.pilih.guru ? 'Tampilkan semua pengajar' : 'Hanya ' + g.nama })], { scope: 'row' }), el('td', A.angka(g.sesi), { 'class': 'n', 'data-judul': 'Sesi' }), el('td', [el('strong', g.persen == null ? '-' : g.persen + '%'), jalur(g.n.semua)], { 'class': 'n', 'data-judul': 'Tepat waktu' })]
            .concat(H.HAL.map(function (h) { var p = H.persen(g.n[h]); return el('td', p == null ? '-' : p + '%', { 'class': 'n', 'data-judul': X.NAMA[h] }); }), el('td', g.kurang ? el('b', String(g.kurang), { 'class': 'kn-merah' }) : '0', { 'class': 'n', 'data-judul': 'Belum ada' })));
        }))]), { 'class': 'kn-tabel' }) : el('p', 'Belum ada sesi yang diajar di rentang ini.', { 'class': 'kn-kosong' })], { 'class': 'kn-kartu' }),
      el('section', [el('header', [el('h2', 'Sesi'), X.csv('ketepatan-sesi', function () { return [['Tanggal', 'Jam', 'Kelas', 'Topik', 'Pengajar', 'Status'].concat(H.HAL.map(function (h) { return X.NAMA[h]; }), 'Hadir', 'Murid')].concat(L.map(function (s) { var p = H.periksa(s, aturan, kini); return [K.isoHari(s.mulai), K.jam(s.mulai), s.nama, s.judul, siapa(s), s.status].concat(H.HAL.map(function (h) { return X.tanda(h, p[h], s).lastChild.textContent; }), s.hadir, s.dicek); })); })]),
        K.saring([['semua', 'Semua (' + L.length + ')'], ['masalah', 'Ada yang telat atau kurang (' + masalah.length + ')'], ['kurang', 'Belum lengkap (' + kurang.length + ')']], tampil, lukisDaftar, 'Sesi'), daftar], { 'class': 'kn-kartu' })]);
    }
    var isi = X.kotak(function () { var h = X.hari(); return Promise.all([X.rpc('kelola_konsol_tepat', h), X.aturanKini()]); }, function (r) { S = r[0]; aturan = r[1]; saring.isi(S); gambar(); return [hasil, el('p', ['Batas waktunya: mulai sesi paling lambat ' + aturan.masuk + ' menit setelah jadwal, materi ' + (aturan.materi ? aturan.materi + ' jam' : 'tepat') + ' sebelum sesi, jurnal ' + aturan.jurnal + ' jam dan rekaman ' + aturan.rekaman + ' jam sesudahnya. ', el('a', 'Ubah aturan', { href: '#aturan' })], { 'class': 'muted' })]; });
    return [X.kepala('Ketepatan pengajar', 'Siapa yang mulai tepat waktu, membagikan materi, dan mengisi jurnalnya.'), saring, isi];
  };
  function jalur(x) {
    var d = x.tepat + x.telat + x.lewat, L = el('span', null, { 'class': 'kn-bagi', 'aria-hidden': 'true' });
    [['tepat', x.tepat], ['telat', x.telat], ['lewat', x.lewat]].forEach(function (b) { if (!b[1]) return; var i = el('i', null, { 'data-s': b[0] }); i.style.flexGrow = b[1]; L.appendChild(i); });
    if (!d) L.appendChild(el('i'));
    return L;
  }

  // ---------------------------------------------------------------- overview
  var ANTRE = [['pesanan', 'pesanan buku', 'Cek transfernya, lalu aktifkan.', 'kelola.html'], ['daftar', 'pendaftaran kelas', 'Terima atau tolak.', 'kelola-kursus.html#permintaan'], ['bukti', 'bukti transfer', 'Cocokkan dengan mutasi rekening.', 'kelola-kursus.html#permintaan'], ['lamaran', 'lamaran pengajar', 'Baca pengalamannya.', 'kelola-kursus.html#permintaan'],
    ['setuju', 'materi atau simulasi', 'Tampil ke murid setelah kamu setujui.', '#persetujuan'], ['jurnal', 'jurnal belum ditinjau', 'Baca, lalu setujui atau minta dilengkapi.', '#jurnal'], ['tiket', 'pesan baru', 'Pertanyaan dan permintaan pengganti.', 'kelola-kursus.html#tiket'], ['tanya', 'pertanyaan peserta kontes', 'Jawab dari halaman kontesnya.', 'kelola-kontes.html'], ['laporan', 'laporan soal', 'Soal atau kunci yang dianggap keliru.', 'kelola-diskusi.html'], ['komentar', 'komentar dilaporkan', 'Sembunyikan atau biarkan.', 'kelola-diskusi.html'], ['sewa', 'permintaan sewa', 'Penyelenggara baru menunggu.', 'kelola-sewa.html']];
  X.ringkasan = function () {
    return [X.kotak(function () { return Promise.all([X.rpc('kelola_konsol'), X.rpc('kelola_konsol_tepat', { dari: X.iso(-29), hingga: X.iso(1) }), X.rpc('kelola_konsol_statistik', { bulan: 6 }), X.rpc('kelola_konsol_jejak')]); }, function (r) {
      var d = r[0], S = r[1], st = r[2], a = d.angka, kini = Date.now(), hari = K.hariKe(kini), n = H.jumlah(S.filter(function (s) { return s.mulai <= kini; }).map(function (s) { return H.periksa(s, d.aturan, kini); })), L = ANTRE.filter(function (x) { return d.antre[x[0]]; }), jum = L.reduce(function (t, x) { return t + d.antre[x[0]]; }, 0);
      var kurang = S.filter(function (s) { return H.kurang(H.periksa(s, d.aturan, kini)).length; }), ini = S.filter(function (s) { return K.hariKe(s.mulai) === hari; }).reverse(), besok = S.filter(function (s) { return K.hariKe(s.mulai) === hari + 1 && s.status === 'jadwal'; }).length;
      X.simpanAturan(d.aturan);
      function deret(k) { return st.bulan.map(function (b) { return Number((st.deret[k] || {})[b] || 0); }); }
      function ubin(t, v, ket, href) { return el('a', [el('span', t), el('strong', v), el('small', ket)], { href: href }); }
      return [el('section', [el('div', [el('p', K.tanggal(kini)), el('h1', K.papan.sapa(K.papan.namaku())), el('p', jum || kurang.length ? K.papan.kalimat([jum ? jum + ' hal menunggu keputusanmu' : '', kurang.length ? kurang.length + ' sesi belum lengkap' : '']) + '.' : 'Semua sudah beres. Tidak ada yang menunggu.', { 'class': 'lead' }), el('p', [el('a', 'Periksa ketepatan', { 'class': 'btn', href: '#ketepatan' }), el('a', 'Tinjau jurnal', { 'class': 'btn btn-ghost', href: '#jurnal' })], { 'class': 'akun-actions' })]), G.busur(H.persen(n.semua), 'tepat waktu, 30 hari')], { 'class': 'kn-sampul' }),
        el('section', [ubin('Murid aktif', A.angka(a.murid), 'di ' + a.kelas + ' kelas', 'kelola-kursus.html#murid'), ubin('Pengajar aktif', A.angka(a.pengajar), ini.length + ' sesi hari ini', 'kelola-kursus.html#pengajar'), ubin('Anggota situs', A.angka(a.anggota), A.angka(a.anggota_baru) + ' baru dalam 30 hari', 'kelola.html'), ubin('Uang masuk', K.rupiah(a.masuk), 'bulan ini', '#statistik'), ubin('Tagihan terbuka', K.rupiah(a.piutang), 'belum dibayar murid', 'kelola-kursus.html#tagihan'), ubin('Honor terutang', K.rupiah(a.honor), 'belum ditransfer', 'kelola-kursus.html#honor')], { 'class': 'kn-ubin', 'aria-label': 'Angka utama' }),
        el('div', [el('section', [el('header', [el('div', [el('h2', 'Sesi hari ini'), el('p', besok ? besok + ' sesi lagi besok.' : 'Tidak ada sesi besok.')]), el('a', 'Jadwal', { href: 'kelola-kursus.html#jadwal' })]), ini.length ? el('ol', ini.map(function (s) {
          var p = H.periksa(s, d.aturan, kini), jalan = s.status === 'jadwal' && kini >= s.mulai && kini < s.mulai + s.menit * 60000;
          return el('li', [el('time', K.jam(s.mulai)), el('div', [el('a', X.topik(s), { href: X.ruang(s) }), el('span', s.nama + ', ' + siapa(s))]), el('div', s.status === 'batal' ? K.pil('Dibatalkan', 'batal') : [kini >= s.mulai ? X.tanda('masuk', p.masuk, s, true) : '', X.tanda('materi', p.materi, s, true)])], { 'data-jalan': jalan ? '1' : null });
        }), { 'class': 'kn-hari' }) : el('p', 'Tidak ada sesi hari ini.', { 'class': 'kn-kosong' })], { 'class': 'kn-kartu' }),
        el('section', [el('header', el('h2', 'Menunggu keputusanmu')), L.length ? el('ul', L.map(function (x) { return el('li', el('a', [el('b', A.angka(d.antre[x[0]])), el('span', [el('strong', x[1]), x[2]])], { href: x[3] })); }), { 'class': 'kn-antre' }) : el('p', 'Tidak ada yang menunggu.', { 'class': 'kn-kosong' })], { 'class': 'kn-kartu' })], { 'class': 'kn-dua' }),
        el('div', [G.grafik({ judul: 'Uang masuk', ket: 'Tagihan kelas yang lunas dan buku yang diaktifkan', bulan: st.bulan, uang: true, format: K.rupiah, deret: [{ nama: 'Kelas', nilai: deret('kursus') }, { nama: 'Buku', nilai: deret('buku') }] }), G.grafik({ judul: 'Sesi yang diajar', ket: 'Dihitung dari jurnal yang terisi', bulan: st.bulan, deret: [{ nama: 'Sesi', nilai: deret('sesi') }] })], { 'class': 'kn-dua kn-rata' }),
        el('section', [el('header', [el('h2', 'Perubahan terakhir'), el('a', 'Semua catatan', { href: '#jejak' })]), X.daftarJejak(r[3].slice(0, 6))], { 'class': 'kn-kartu' })];
    })];
  };

  var aturan = null;
  X.simpanAturan = function (a) { aturan = a; };
  X.aturanKini = function () { return aturan ? Promise.resolve(aturan) : X.rpc('kelola_konsol').then(function (d) { return aturan = d.aturan; }); };
})();

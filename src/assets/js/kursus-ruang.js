// kursus/ruang.html?k=<class>: sessions with the logbook, materials, the folder in Google Drive; the
// other tabs are in kursus-silabus, kursus-tugas, kursus-tanya and kursus-rapor.
// This file is what everyone in a class gets. Everything that only a tutor may do is in kursus-guru-*.js
// and kursus-nilai.js: their addresses stand in <template data-skrip-guru> and are loaded after the
// server has said that this account is not a pupil here. d.peran: murid, guru, ganti (stands in for
// one session) or kelola (manager of the site).
(function () {
  'use strict';
  var K = window.Kursus, akar = document.querySelector('[data-kelas-ruang]');
  if (!K || !akar || !K.wajibMasuk()) return;
  var A = K.A, el = A.el, P = K.papan, kode = K.param('k'), d = null, G = null, terbuka = {}, tuju = null, guru = null;
  var c = { kode: kode, muat: muat, dialog: dialog, simpan: simpan, buka: function (n) { terbuka[n] = true; } };
  // #sesi-12 opens that session, also when a notice or the syllabus leads there on the open page
  function alamat() { var m = /^#sesi-(\d+)$/.exec(location.hash); if (m) { tuju = m[1]; terbuka[tuju] = true; } }
  function gulir() { var x = tuju && document.getElementById('sesi-' + tuju); tuju = null; if (x) { x.open = true; x.scrollIntoView({ block: 'center' }); } }
  alamat();
  window.addEventListener('hashchange', function () { alamat(); setTimeout(gulir); });
  var HADIR = { hadir: 'Hadir', izin: 'Izin', sakit: 'Sakit', alpa: 'Alpa' };
  function simpan(n, x, kabar) { return K.rpc(n, x).then(function () { return muat(); }).then(function () { A.bilang(kabar, 'ok'); }); }
  function dialog(judul, isi, ya, kirim, kabar, bahaya) { return A.dialog(judul, isi, ya, kirim, bahaya).then(function (jadi) { if (jadi) muat().then(function () { A.bilang(kabar, 'ok'); }, A.gagal); return jadi; }); }
  function murid() { return d.peran === 'murid'; }

  // ---------------------------------------------------------------- materials
  function jenisMateri(m) { return m.berkas ? { n: m.tipe === 'application/pdf' ? 'PDF' : 'Gambar', j: 'dokumen' } : /^soal:/.test(m.tautan) ? { n: m.tautan.slice(5).split(',').length + ' soal dari bank soal', j: 'soal' } : K.kenali(m.tautan); }
  c.materiItem = function (m) {
    var x = jenisMateri(m), buka;
    if (m.berkas) buka = el('button', m.judul, { type: 'button', 'class': 'ks-tautan', onclick: function (ev) { var b = ev.currentTarget; b.disabled = true; K.unduh(m.berkas, m.judul).catch(A.gagal).then(function () { b.disabled = false; }); } });
    else if (x.j === 'soal') buka = el('a', m.judul, { href: K.ROOT + 'bank/latihan/index.html#ids=' + m.tautan.slice(5) + '&judul=' + encodeURIComponent(m.judul) });
    else buka = K.tautan(m.tautan, m.judul);
    return el('li', [el('i', null, { 'class': 'ra-berkas', 'data-j': x.j, 'aria-hidden': 'true' }), el('div', [buka, el('span', x.n + (m.berkas ? ', ' + (m.ukuran > 1048576 ? A.angka(Math.round(m.ukuran / 104857.6) / 10) + ' MB' : Math.ceil(m.ukuran / 1024) + ' KB') : '') + (m.waktu ? ', ' + K.tglPendek(m.waktu) : ''), { 'class': 'muted' })]),
      el('p', [x.lihat ? A.tombol('Lihat', function () { K.lihatTautan(m.tautan, m.judul); }, true) : x.j === 'soal' ? el('a', 'Simulasikan', { 'class': 'btn btn-ghost', href: K.ROOT + 'simulasi/index.html#ids=' + m.tautan.slice(5) + '&judul=' + encodeURIComponent(m.judul) }) : '', G ? G.materi(c, m) : ''], { 'class': 'akun-actions' })]);
  };
  function daftarMateri(L) { return el('ul', L.map(c.materiItem), { 'class': 'ks-baris ra-materi' }); }
  // the folder of the class in Google Drive
  function drive() {
    var a = c.alat; if (!a || (!a.folder && !c.atur)) return '';
    return el('section', [el('i', null, { 'class': 'ra-berkas', 'data-j': 'folder', 'aria-hidden': 'true' }), el('div', [el('h2', a.folder ? 'Folder kelas di Google Drive' : 'Belum ada folder Google Drive'), a.catatan ? K.berTautan(a.catatan) : el('p', a.folder ? 'Rekaman, materi, dan catatan kelas dikumpulkan di sini.' : 'Simpan rekaman, materi, dan catatan di satu folder Drive, lalu pasang tautannya di sini.')]),
      el('p', [a.folder ? K.tautan(a.folder, 'Buka Drive', 'btn') : '', a.folder && K.kenali(a.folder).lihat ? A.tombol('Lihat isinya', function () { K.lihatTautan(a.folder, 'Folder ' + d.nama); }, true) : '', G && c.atur ? A.tombol(a.folder ? 'Ubah' : 'Pasang folder', function () { G.drive(c); }, !!a.folder) : ''], { 'class': 'akun-actions' })], { 'class': 'ra-drive' });
  }
  function tabMateri() {
    var pilih = '', isi = el('div'), rekam = d.sesi.filter(function (s) { return s.rekaman && s.status !== 'batal'; }).reverse();
    function lukis() {
      isi.replaceChildren();
      if (pilih === 'rekaman') return A.tambah(isi, el('ul', rekam.map(function (s) { return c.materiItem({ judul: s.judul || 'Sesi ' + K.tglPendek(s.mulai), tautan: s.rekaman, waktu: s.mulai, tetap: true }); }), { 'class': 'ks-baris ra-materi ks-atas' }));
      var L = d.materi.filter(function (m) { var j = jenisMateri(m).j; return !pilih || (pilih === 'soal' ? j === 'soal' : j !== 'soal'); }), umum = L.filter(function (m) { return !m.sesi; });
      A.tambah(isi, [umum.length ? el('div', [el('h2', 'Untuk seluruh kelas'), daftarMateri(umum)]) : ''].concat(d.sesi.filter(function (s) { return L.some(function (m) { return m.sesi === s.no; }); }).reverse().map(function (s) {
        return el('div', [el('h2', (s.judul || 'Sesi') + ', ' + K.tglPendek(s.mulai)), daftarMateri(L.filter(function (m) { return m.sesi === s.no; }))]);
      }), L.length ? [] : [K.kosong('Belum ada materi', 'Catatan, tautan, dan paket latihan dari pengajar dikumpulkan di sini.')]));
    }
    lukis();
    return [drive(), G ? G.materiAtas(c) : '', d.materi.length && rekam.length || d.materi.some(function (m) { return /^soal:/.test(m.tautan); }) ? K.saring([['', 'Semua'], ['materi', 'Materi'], ['soal', 'Latihan']].concat(rekam.length ? [['rekaman', 'Rekaman (' + rekam.length + ')']] : []), '', function (v) { pilih = v; lukis(); }, 'Jenis materi') : '', isi];
  }

  // ---------------------------------------------------------------- sessions
  // how the session was: five numbers and a line; tutors only ever get an average over many sessions
  function umpan(s) {
    var K5 = ['Sulit diikuti', 'Kurang jelas', 'Cukup', 'Jelas', 'Sangat jelas'];
    return el('p', [s.umpan ? 'Penilaianmu: ' + K5[s.umpan - 1] + '. ' : '', A.tombol(s.umpan ? 'Ubah' : 'Beri penilaian untuk sesi ini', function () {
      var pilih = K5.map(function (t, i) { var r = el('input', null, { type: 'radio', name: 'umpan', value: i + 1, required: true }); r.checked = s.umpan === i + 1; return el('label', [r, el('span', t)]); }), kotak = el('div', pilih, { 'class': 'ks-pilih', role: 'radiogroup', 'aria-label': 'Penilaian' }), ket = A.isian('Yang bisa lebih baik', { rows: 3, maxlength: 1000 }, 'Boleh kosong.');
      dialog('Bagaimana sesi ini?', [el('p', 'Hanya dibaca pengelola situs. Pengajar tidak melihat namamu atau tulisanmu, hanya rata-rata dari banyak penilaian.'), kotak, ket], 'Kirim', function () { return K.rpc('kursus_umpan', { nomor: s.no, p: { nilai: Number(A.$('input:checked', kotak).value), isi: ket.masukan.value } }); }, 'Terima kasih, penilaianmu terkirim.');
    }, true, { 'class': 'ks-tautan' })]);
  }
  function sesiItem(s) {
    var st = K.statusSesi(s), materi = d.materi.filter(function (m) { return m.sesi === s.no; }), t = new Date(s.mulai + 7 * 3600000), h = murid() ? s.hadir : null, isi = [];
    if (s.status === 'batal') isi.push(K.paragraf('Dibatalkan: ' + s.alasan));
    if (s.ganti) isi.push(K.paragraf(s.pengajar + ' menggantikan pengajar kelas untuk sesi ini.'));
    if (s.status === 'jadwal' && s.tempat) isi.push(el('p', K.masukSesi(s) || 'Tempat: ' + s.tempat));
    [['Siapkan', s.status === 'selesai' ? '' : s.siapkan], ['Yang dipelajari', s.ringkas], ['Pekerjaan rumah', s.pr]].forEach(function (x) { if (x[1]) isi.push(el('h4', x[0]), K.berTautan(x[1])); });
    if (s.rekaman) isi.push(el('p', [K.kenali(s.rekaman).lihat && K.kenali(s.rekaman).j !== 'folder' ? A.tombol('Tonton rekaman', function () { K.lihatTautan(s.rekaman, 'Rekaman ' + (s.judul || K.tglPendek(s.mulai))); }, true) : K.tautan(s.rekaman, 'Buka rekaman', 'btn btn-ghost')], { 'class': 'akun-actions' }));
    if (h && h.c) isi.push(el('h4', 'Catatan untukmu'), K.paragraf(h.c, 'ks-catatan'));
    if (materi.length) isi.push(el('h4', 'Materi'), daftarMateri(materi));
    if (murid()) {
      if (s.pr && s.prBeres !== undefined) isi.push(el('label', [P.pr(s), el('span', 'Pekerjaan rumah sudah selesai')], { 'class': 'ka-centang' }));
      if (s.izin) isi.push(el('p', 'Kamu izin: ' + s.izin));
      if (s.umpan !== undefined && s.status === 'selesai') isi.push(umpan(s));
      var izin = P.tombolIzin(Object.assign({ nama: d.nama }, s), muat); if (izin) isi.push(el('p', izin, { 'class': 'akun-actions' }));
    } else if (G) isi = isi.concat(G.sesi(c, s));
    if (!isi.length) isi.push(el('p', s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now() ? 'Pengajar belum mengisi jurnal sesi ini.' : 'Belum ada catatan untuk sesi ini.', { 'class': 'muted' }));
    var x = el('details', [el('summary', [el('span', [el('b', String(t.getUTCDate())), el('small', new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' }).format(t))], { 'class': 'ks-tgl' }),
      el('span', [el('strong', s.judul || 'Sesi ' + (d.sesi.indexOf(s) + 1)), el('span', new Intl.DateTimeFormat('id-ID', { weekday: 'long', timeZone: 'UTC' }).format(t) + ', ' + K.rentang(s))], { 'class': 'ks-sesi-nama' }),
      el('span', [materi.length ? K.pil(materi.length + ' materi') : '', s.rekaman ? K.pil('Rekaman') : '', G ? G.tanda(c, s) : '', h ? K.pil(HADIR[h.s], h.s === 'hadir' ? 'beres' : 'tunggu') : K.pil(st[0], st[1])], { 'class': 'ks-pil-baris' })]), el('div', isi, { 'class': 'ks-sesi-isi' })], { id: 'sesi-' + s.no, 'data-s': st[1] });
    x.open = !!terbuka[s.no];
    x.addEventListener('toggle', function () { terbuka[s.no] = x.open; });
    return x;
  }
  function tabSesi() {
    var atas = G ? G.sesiAtas(c) : '';
    if (!d.sesi.length) return K.kosong('Belum ada sesi', c.atur ? 'Jadwalkan pertemuan pertama. Sesi mingguan bisa dibuat sekaligus.' : 'Jadwal muncul di sini setelah pengajar mengisinya.', atas || null);
    var kini = Date.now(), depan = d.sesi.filter(function (s) { return s.mulai + s.menit * 60000 > kini; }), beres = d.sesi.filter(function (s) { return depan.indexOf(s) < 0; }).reverse(), tunggu = [];
    if (!murid()) { tunggu = beres.filter(function (s) { return s.status === 'jadwal'; }); beres = beres.filter(function (s) { return s.status !== 'jadwal'; }); }
    function grup(judul, L, maks) {
      if (!L.length) return [];
      if (L.slice(maks).some(function (s) { return terbuka[s.no]; })) maks = L.length;
      var kotak = el('div', L.slice(0, maks).map(sesiItem), { 'class': 'ks-sesi' }), sisa = L.slice(maks);
      var semua = sisa.length ? A.tombol('Tampilkan ' + sisa.length + ' sesi lagi', function () { sisa.forEach(function (s) { kotak.appendChild(sesiItem(s)); }); semua.remove(); }, true) : '';
      return [el('h2', judul), kotak, semua];
    }
    return [atas].concat(grup('Menunggu jurnal', tunggu, 50), grup('Akan datang', depan, 4), grup('Sudah lewat', beres, 10));
  }

  // ---------------------------------------------------------------- the page
  function lapor() {
    var isi = A.isian('Apa yang terjadi?', { rows: 5, maxlength: 4000, required: true });
    A.dialog('Laporkan masalah di kelas ini', [el('p', 'Laporan ini hanya dibaca pengelola situs. Pengajar kelas tidak bisa melihatnya.'), isi], 'Kirim laporan', function () { return K.rpc('kursus_tiket_buat', { p: { jenis: 'kelas', kursus: kode, judul: 'Masalah di ' + d.nama, isi: isi.masukan.value } }); })
      .then(function (ya) { if (ya) A.bilang('Laporan terkirim. Jawabannya ada di halaman Bantuan.', 'ok'); });
  }
  function samping() {
    var kal = K.kalender(d.sesi.map(function (s) { return Object.assign({ nama: d.nama, kursus: kode }, s); }), P.agenda(function (s) { return '#sesi-' + s.no; }));
    return el('aside', [el('section', [el('h2', 'Jadwal'), kal])].concat(G ? G.samping(c) : []), { 'class': 'ra-sisi', 'aria-label': 'Jadwal dan anggota kelas' });
  }
  function gambar() {
    c.d = d; c.atur = d.peran === 'guru' || d.peran === 'kelola';
    var hidup = d.sesi.filter(function (s) { return s.status !== 'batal'; }), beres = hidup.filter(function (s) { return s.status === 'selesai'; }).length, isi = el('div', null, { 'class': 'ra-kelas-isi' }), X = window.KursusTab || {}, utuh = d.peran !== 'ganti';
    K.judul(d.nama); K.remah(d.nama);
    window.PBModeGanti(murid() ? 'murid' : d.peran === 'kelola' ? 'pengelola' : 'pengajar');
    akar.replaceChildren(el('header', [P.sampul(Object.assign({ slug: kode }, d)), el('div', [el('p', [K.JENIS[d.jenis] + (d.jenjang ? ' ' + d.jenjang : ''), d.status === 'selesai' ? 'kelas selesai' : ''].filter(Boolean).join(', '), { 'class': 'ra-jenis' }), el('h1', d.nama), el('p', [d.pengajar.map(function (g) { return g.nama; }).join(', '), d.jadwal].filter(Boolean).join(', ')),
      hidup.length ? el('div', [K.ukur(beres, hidup.length, beres + ' dari ' + hidup.length + ' sesi selesai'), el('span', beres + ' dari ' + hidup.length + ' sesi selesai')], { 'class': 'ra-kepala-ukur' }) : '',
      el('p', [K.tautan(d.tempat, 'Masuk kelas', 'btn'), c.alat && c.alat.folder ? K.tautan(c.alat.folder, 'Folder Drive', 'btn btn-ghost') : '', G ? G.kepala(c) : '', murid() ? A.tombol('Laporkan masalah', lapor, true) : ''], { 'class': 'akun-actions' })])], { 'class': 'rk-kepala ra-kepala', 'data-w': K.warna(kode) }),
    d.papan ? el('aside', [el('h2', 'Papan kelas'), K.berTautan(d.papan)], { 'class': 'ks-papan' }) : '', isi);
    var perlu = d.sesi.filter(function (s) { return s.atur && s.status === 'jadwal' && s.mulai + s.menit * 60000 < Date.now(); }).length;
    K.tab(isi, [['sesi', G ? 'Sesi dan jurnal' : 'Sesi', perlu || '', tabSesi, true]].concat(d.bab && (c.atur || d.bab.length) ? [X.silabus(c)] : [], [['materi', 'Materi', d.materi.length || '', tabMateri]], utuh ? [X.tugas(c)] : [], d.versi ? [X.tanya(c)] : [], X.murid && !murid() ? [X.murid(c)] : [], utuh ? [X.rapor(c)] : []), 'Bagian kelas');
    isi.appendChild(samping()); // next to the sessions only
    gulir();
  }
  // the scripts of the tutors, one after the other
  function skripGuru() {
    if (!guru) guru = A.$all('script', A.$('template[data-skrip-guru]').content).reduce(function (p, t) {
      return p.then(function () { return new Promise(function (ok, no) { var s = el('script', null, { src: t.getAttribute('src') }); s.onload = ok; s.onerror = function () { guru = null; no({ kode: 'net' }); }; document.body.appendChild(s); }); });
    }, Promise.resolve()).then(function () { G = window.KursusGuru; });
    return guru;
  }
  function muat() {
    return Promise.all([K.rpc('kursus_ruang', { kode: kode }), K.rpc('kursus_alat', { kode: kode }).catch(function () { return null; })]).then(function (x) {
      d = x[0]; c.alat = x[1]; // null: supabase/alat-kursus.sql is not run yet
      return murid() ? null : skripGuru();
    }).then(gambar);
  }
  // the room is closed for this account: say why and what helps
  function tertutup() {
    return K.rpc('kursus_saya').then(function (x) {
      var k = x.kelas.filter(function (y) { return y.slug === kode; })[0], ke = function (t, h, ghost) { return el('a', t, { 'class': 'btn' + (ghost ? ' btn-ghost' : ''), href: h }); }, daftar = ke('Lihat kelas lain', 'index.html', true);
      var S = !k ? null : k.ikut === 'menunggu' ? ['Pendaftaranmu sedang diperiksa', 'Ruang ' + k.nama + ' terbuka setelah pengelola menerima pendaftaranmu.', [ke('Lihat pendaftaranku', 'saya.html#hari-ini')]]
        : k.ikut === 'ditolak' ? ['Pendaftaranmu belum diterima', k.catatan || 'Hubungi pengelola untuk mengetahui alasannya.', [ke('Tanya pengelola', 'bantuan.html'), daftar]]
        : k.ikut === 'berhenti' ? ['Kamu tidak lagi terdaftar di kelas ini', k.catatan || 'Hubungi pengelola kalau kamu ingin ikut lagi.', [ke('Tanya pengelola', 'bantuan.html'), daftar]]
        : k.sampai && k.sampai < K.isoHari(Date.now()) ? ['Masa kelasmu sudah berakhir', 'Masa kelasmu di ' + k.nama + ' sampai ' + K.tglIso(k.sampai) + '. Setelah iurannya diperpanjang, ruang kelas terbuka lagi dengan semua materinya.', [ke('Lihat tagihan', 'saya.html#tagihan'), ke('Tanya pengelola', 'bantuan.html', true)]]
        : ['Kelas ini belum dibuka', k.nama + ' sedang disiapkan. Coba lagi nanti.', [ke('Ke kelasku', 'saya.html')]];
      S = S || ['Kamu belum terdaftar di kelas ini', 'Ruang kelas hanya untuk murid dan pengajarnya.', [ke('Tentang kelas ini', 'kelas.html?k=' + encodeURIComponent(kode)), ke('Ke kelasku', 'saya.html', true)]];
      K.judul(S[0]); K.remah(k ? k.nama : 'Kelas'); akar.replaceChildren(K.kosongHalaman(S[0], S[1], S[2]));
    });
  }
  function awal() { muat().catch(function (e) { var galat = K.galatHalaman(akar, awal); return e.kode === 'bukan anggota kelas' || e.message === 'bukan anggota kelas' ? tertutup().catch(galat) : galat(e); }); }
  awal();
})();

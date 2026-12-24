// Pieces that the rooms of pupils, tutors, parents and managers share: the ruler of the week, the list
// of what waits, the next session, classes with their progress, invoices, absence and a line of marks.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, HARI = 86400000, WIB = 7 * 3600000, NAMA = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  function ruang(s) { return K.ROOT + 'kursus/ruang.html?k=' + s.kursus + (s.no ? '#sesi-' + s.no : ''); }
  function bagian(judul, isi, sisi) { return el('section', [sisi ? el('div', [el('h2', judul), sisi], { 'class': 'ka-antara' }) : el('h2', judul)].concat(isi)); }

  // ---- the ruler of a week: sessions stand on it, deadlines hang under it.
  // o: { sesi: [..], tugas: [..], ke(s): address of a session or null, label(s) }
  function penggaris(o) {
    var kini = Date.now(), hariIni = K.hariKe(kini), geser = 0, akar = el('section', null, { 'class': 'rk-pekan rk-mulai', 'aria-label': 'Jadwal sepekan' });
    function tampil() {
      var senin = hariIni - (hariIni + 3) % 7 + geser * 7, isi = [], n = 0; // day 0, 1 January 1970, was a Thursday
      for (var i = 0; i < 7; i++) (function (h, i) {
        function ini(t) { return K.hariKe(t) === h; }
        var S = o.sesi.filter(function (s) { return ini(s.mulai); }), T = (o.tugas || []).filter(function (t) { return t.tutup && ini(t.tutup); });
        n += S.length + T.length;
        function tanda(kelas, jam, teks, ke, k, batal) { return el(ke ? 'a' : 'div', [el('b', jam), el('span', teks)], { href: ke || null, 'data-w': K.warna(k), 'class': kelas, title: jam + ' ' + teks, 'data-batal': batal ? '1' : null }); }
        isi.push(el('div', S.map(function (s) { return tanda('', K.jam(s.mulai), (o.label ? o.label(s) : s.nama) + (s.status === 'batal' ? ', dibatalkan' : ''), o.ke ? o.ke(s) : ruang(s), s.kursus, s.status === 'batal'); }), { 'class': 'rk-tegak', style: 'grid-column:' + (i + 1) }),
          el('p', [NAMA[i], el('b', String(new Date(h * HARI).getUTCDate()))], { 'class': 'rk-hari', 'data-kini': h === hariIni ? '1' : null, style: 'grid-column:' + (i + 1) + ';margin:0', 'aria-label': K.tanggal(h * HARI) }),
          el('div', T.map(function (t) { return tanda('', K.jam(t.tutup), 'Tenggat ' + t.judul, o.keTugas ? o.keTugas(t) : K.ROOT + 'kursus/tugas.html?t=' + t.no, t.kursus); }), { 'class': 'rk-gantung', style: 'grid-column:' + (i + 1) }));
      })(senin + i, i);
      var mistar = el('div', null, { 'class': 'rk-mistar', 'aria-hidden': 'true' });
      if (!geser) { var x = el('i'); x.style.left = 100 * ((kini + WIB) / HARI - senin) / 7 + '%'; mistar.appendChild(x); }
      akar.replaceChildren(el('div', [el('h2', geser === 0 ? 'Pekan ini' : geser === 1 ? 'Pekan depan' : geser === -1 ? 'Pekan lalu' : K.tglPendek(senin * HARI) + ' sampai ' + K.tglPendek((senin + 6) * HARI), { 'aria-live': 'polite' }),
        n ? '' : el('span', 'Tidak ada jadwal di pekan ini.', { 'class': 'muted' }), A.tombol('‹', function () { geser--; akar.classList.remove('rk-mulai'); tampil(); }, true, { 'aria-label': 'Pekan sebelumnya' }), A.tombol('›', function () { geser++; akar.classList.remove('rk-mulai'); tampil(); }, true, { 'aria-label': 'Pekan berikutnya' })], { 'class': 'rk-pekan-atas' }),
      el('div', [mistar].concat(isi), { 'class': 'rk-garis' }));
    }
    tampil();
    return akar;
  }

  // ---- the next session, with a countdown
  function berikut(sesi, aksi) {
    var s = sesi.filter(function (x) { return x.status === 'jadwal' && x.mulai + x.menit * 60000 > Date.now(); })[0];
    if (!s) return '';
    var hitung = el('strong', '', { 'class': 'ks-hitung' }), pasang = false;
    (function detak() {
      var t = s.mulai - Date.now();
      hitung.textContent = t <= 0 ? 'Sedang berlangsung' : t > HARI ? K.hariKe(s.mulai) - K.hariKe(Date.now()) + ' hari lagi' : 'Mulai ' + A.sisa(t) + ' lagi';
      if (document.contains(hitung)) pasang = true;
      if (document.contains(hitung) || !pasang) setTimeout(detak, 1000);
    })();
    return el('section', [el('div', [el('p', s.judul ? s.nama : 'Sesi berikutnya'), el('h2', s.judul || s.nama), el('p', K.kapan(s.mulai) + ', ' + K.rentang(s)), s.siapkan ? K.berTautan('Siapkan: ' + s.siapkan) : '', s.tempat && !K.tautan(s.tempat) ? el('p', 'Tempat: ' + s.tempat) : '']),
      el('div', [hitung, el('p', aksi ? aksi(s) : [K.masukSesi(s), el('a', 'Buka kelas', { 'class': 'btn btn-ghost', href: ruang(s) })], { 'class': 'akun-actions' })])], { 'class': 'ks-berikut' });
  }

  // ---- what waits. L: [{ judul, href, ket, tanda, dekat, w, isi: another element for the box }]
  function perlu(L, kosong) {
    if (!L.length) return el('p', kosong, { 'class': 'ka-info' });
    return el('ul', L.map(function (x) { return el('li', [x.kotak || el('i', null, { 'aria-hidden': 'true' }), el('div', [x.href ? el('a', x.judul, { href: x.href }) : el('strong', x.judul), x.ket ? el('span', x.ket) : '']), x.aksi || (x.tanda ? el('small', x.tanda, { 'data-s': x.dekat ? 'dekat' : '' }) : el('span'))], { 'data-w': x.k ? K.warna(x.k) : null }); }), { 'class': 'rk-perlu' });
  }
  function tenggat(t) { var d = K.hariKe(t) - K.hariKe(Date.now()); return t < Date.now() ? 'lewat tenggat' : d === 0 ? 'hari ini ' + K.jam(t) : d === 1 ? 'besok ' + K.jam(t) : d < 7 ? d + ' hari lagi' : K.tglPendek(t); }
  // homework of a session with a box to tick; done(s, on) after the server has it
  function pr(s, jadi) {
    var x = el('input', null, { type: 'checkbox', 'aria-label': 'Pekerjaan rumah ' + (s.judul || s.nama || '') + ' sudah selesai' });
    x.checked = !!s.prBeres;
    x.addEventListener('change', function () { x.disabled = true; K.rpc('kursus_pr_beres', { nomor: s.no, sudah: x.checked }).then(function () { x.disabled = false; s.prBeres = x.checked; if (jadi) jadi(); }, function (e) { x.disabled = false; x.checked = !x.checked; A.gagal(e); }); });
    return x;
  }

  function kelas(k, href, ket) {
    var m = k.maju || {};
    return el('li', el('a', [el('i', null, { 'data-w': K.warna(k.slug), 'aria-hidden': 'true' }), el('span', [el('strong', k.nama), ket]), m.dari ? el('span', [K.ukur(m.sesi, m.dari, m.sesi + ' dari ' + m.dari + ' sesi selesai'), el('small', m.sesi + ' dari ' + m.dari + ' sesi')]) : el('span', k.maju ? 'Belum ada sesi' : '')], { href: href }));
  }
  function daftarKelas(L) { return el('ul', L, { 'class': 'rk-kelas' }); }

  // the month next to the sessions of the chosen day
  function agenda(ke) {
    return function (s) {
      var st = K.statusSesi(s), isi = [el('span', K.jam(s.mulai)), el('span', [el('strong', s.nama), el('span', [K.kapan(s.mulai), s.judul, s.guru && s.guru.join(', ')].filter(Boolean).join(', '))]), st[1] ? K.pil(st[0], st[1]) : ''];
      return el('a', isi, { href: ke ? ke(s) : ruang(s), 'data-batal': s.status === 'batal' ? '1' : null });
    };
  }

  // ---- "I cannot come": the pupil, or a parent for a child
  function izin(s, muat, anak) {
    var alasan = A.isian('Alasan', { maxlength: 300, required: true, nilai: s.izin || '', placeholder: 'Ada lomba di sekolah' });
    return A.dialog(anak ? 'Izin untuk ' + anak.nama : 'Izin tidak hadir', [el('p', s.nama + ', ' + K.tanggal(s.mulai) + ', ' + K.rentang(s) + '. Pengajar langsung mendapat kabar.'), alasan], 'Kirim izin', function () {
      var p = { alasan: alasan.masukan.value }; if (anak) p.id = anak.id;
      return K.rpc('kursus_izin', { nomor: s.no, p: p });
    }).then(function (ya) { if (ya) return muat().then(function () { A.bilang('Izin terkirim ke pengajar.', 'ok'); }); });
  }
  function batalIzin(s, muat, anak) { var p = { alasan: '' }; if (anak) p.id = anak.id; return K.rpc('kursus_izin', { nomor: s.no, p: p }).then(muat).then(function () { A.bilang('Izin dibatalkan.', 'ok'); }).catch(A.gagal); }
  function tombolIzin(s, muat, anak) {
    if (s.status !== 'jadwal' || s.mulai < Date.now() || s.izin === undefined) return '';
    return s.izin ? A.tombol('Batalkan izin', function () { batalIzin(s, muat, anak); }, true) : A.tombol(anak ? 'Izin tidak hadir' : 'Tidak bisa hadir', function () { izin(s, muat, anak).catch(A.gagal); }, true);
  }

  // ---- invoices of a pupil: the account to pay to, and the photo of the transfer
  var BAYAR = { belum: ['Belum dibayar', 'tunggu'], diperiksa: ['Sedang diperiksa', 'jalan'], lunas: ['Lunas', 'beres'], batal: ['Dibatalkan', 'batal'] };
  function kirimBukti(t, muat) {
    var f = A.isian('Foto atau tangkapan layar bukti transfer', { type: 'file', accept: 'image/*', required: true }, 'JPG atau PNG. Pastikan tanggal dan jumlahnya terbaca.');
    return A.dialog('Kirim bukti ' + t.judul, [el('p', K.rupiah(t.jumlah) + ' untuk ' + t.nama + '.'), f], 'Kirim bukti', function () {
      if (!f.masukan.files[0]) throw { teks: 'Pilih fotonya dulu.' };
      return K.kecilkan(f.masukan.files[0]).then(function (d) { return K.rpc('kursus_bukti', { nomor: t.no, data: d }); });
    }).then(function (ya) { if (ya) return muat().then(function () { A.bilang('Bukti terkirim. Pengelola akan memeriksanya.', 'ok'); }); });
  }
  function tagihan(L, muat) {
    var r = K.cfg.rekening, buka = L.filter(function (t) { return t.status === 'belum' || t.status === 'diperiksa'; });
    if (!L.length) return [K.kosong('Belum ada tagihan', 'Tagihan dari pengelola muncul di sini, lengkap dengan tenggat dan cara membayarnya.')];
    return [buka.length && r ? el('p', ['Transfer ke ' + r.bank + ' ', el('strong', r.nomor), ' a.n. ' + r.nama + ', lalu kirim buktinya di bawah. ', A.tombol('Salin nomor rekening', function () { A.salin(r.nomor, 'Nomor rekening disalin.'); }, true, { 'class': 'ks-tautan' })], { 'class': 'ka-info' }) : '',
      el('ul', L.map(function (t) {
        var s = BAYAR[t.status], telat = t.status === 'belum' && t.tenggat && t.tenggat < K.isoHari(Date.now());
        return el('li', [el('div', [el('strong', t.judul), el('span', [t.nama, t.status === 'lunas' ? 'dibayar ' + K.tglPendek(t.lunas) : t.tenggat ? 'paling lambat ' + K.tglIso(t.tenggat) : ''].filter(Boolean).join(', '), { 'class': 'muted' }), t.catatan ? el('span', 'Catatan: ' + t.catatan) : '']),
          el('p', [el('strong', K.rupiah(t.jumlah), { 'class': 'ks-nilai' }), telat ? K.pil('Lewat tenggat', 'batal') : K.pil(s[0], s[1]), t.status === 'belum' || t.status === 'diperiksa' ? A.tombol(t.status === 'belum' ? 'Kirim bukti' : 'Ganti bukti', function () { kirimBukti(t, muat).catch(A.gagal); }, t.status !== 'belum') : ''], { 'class': 'akun-actions' })]);
      }), { 'class': 'ks-baris' })];
  }

  // ---- marks of quizzes from the first to the last, 0 to 100
  function grafik(L) {
    var W = 560, H = 190, kiri = 34, n = L.length, X = function (i) { return n < 2 ? kiri + (W - kiri) / 2 : kiri + 14 + i * (W - kiri - 40) / (n - 1); }, Y = function (v) { return 12 + (100 - v) * (H - 36) / 100; };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Nilai tugas dalam persen: ' + L.map(function (x) { return Math.round(x.v); }).join(', ') + '">'
      + [0, 50, 100].map(function (v) { return '<path class="g" d="M' + kiri + ' ' + Y(v) + 'H' + W + '"/><text x="0" y="' + (Y(v) + 4) + '">' + v + '</text>'; }).join('')
      + (n > 1 ? '<path class="l" d="M' + L.map(function (x, i) { return X(i).toFixed(1) + ' ' + Y(x.v).toFixed(1); }).join('L') + '"/>' : '')
      + L.map(function (x, i) { return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(x.v).toFixed(1) + '" r="5.5"/>' + (i === n - 1 || n < 9 ? '<text x="' + X(i).toFixed(1) + '" y="' + (Y(x.v) + (x.v > 85 ? 22 : -13)).toFixed(1) + '" text-anchor="middle">' + Math.round(x.v) + '</text>' : ''); }).join('') + '</svg>';
    var w = el('div', null, { 'class': 'rk-grafik' }); window.PBAman.isi(w, svg);
    return w;
  }
  function persen(L) { return L.filter(function (t) { return t.hasil && t.hasil.maks; }).map(function (t) { return { v: 100 * t.hasil.nilai / t.hasil.maks, t: t }; }); }
  function angka(L) { return el('dl', L.map(function (x) { return el('div', [el('dt', x[0]), el('dd', x[1])]); }), { 'class': 'rk-angka' }); }
  function hadir(sesi) {
    var n = { total: 0 };
    sesi.forEach(function (s) { if (s.hadir) { n.total++; n[s.hadir] = (n[s.hadir] || 0) + 1; } });
    return n;
  }
  function jejak(sesi) { var N = { hadir: 'hadir', izin: 'izin', sakit: 'sakit', alpa: 'tanpa kabar' }; return el('div', sesi.filter(function (s) { return s.hadir; }).slice(-30).map(function (s) { return el('i', null, { 'data-h': s.hadir, title: K.tglPendek(s.mulai) + ': ' + N[s.hadir] }); }), { 'class': 'ks-jejak', 'aria-hidden': 'true' }); }
  function sapa(nama) { var j = new Date(Date.now() + WIB).getUTCHours(); return 'Selamat ' + (j < 11 ? 'pagi' : j < 15 ? 'siang' : j < 18 ? 'sore' : 'malam') + ', ' + nama; }
  // the next session inside a sentence: "berikutnya besok 09.00"
  function nanti(s) { var k = K.kapan(s.mulai); return 'berikutnya ' + (/^(Hari|Besok)/.test(k) ? k.toLowerCase() : k) + ' ' + K.jam(s.mulai); }
  function namaku() { var a = window.PBAkun && window.PBAkun.get(); return a ? String(a.nama || '').trim().split(/\s+/)[0] : ''; }
  function kalimat(L) { L = L.filter(Boolean); return L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + (L.length > 2 ? ',' : '') + ' dan ' + L[L.length - 1]; }

  // ---- cards of a dashboard. The colours come from src/assets/css/ruang-alat.css
  function sampul(k) { var x = el('span', null, { 'class': 'kl-sampul ra-motif', 'data-w': K.warna(k.slug || k.kursus), 'aria-hidden': 'true' }); window.PBAman.isi(x, window.PBKelas.svg(k.slug ? k : { slug: k.kursus, nama: k.nama })); return x; }
  // the greeting: what waits today, on a coloured band. isi: more elements
  function sambut(judul, teks, isi) { return el('header', [el('div', [el('p', K.tanggal(Date.now()), { 'class': 'ra-tanggal' }), el('h1', judul), teks ? el('p', teks) : ''].concat(isi || []))], { 'class': 'rk-sapa ra-sambut' }); }
  // a ring for a share of 100, with the number inside
  function donat(persen, label) { var x = el('span', persen == null ? '–' : Math.round(persen) + '%', { 'class': 'ra-donat', role: 'img', 'aria-label': label + ': ' + (persen == null ? 'belum ada' : Math.round(persen) + ' persen') }); x.style.setProperty('--p', persen || 0); return x; }
  // L: [{ nama, isi (text or element), ket, sisi: element at the right, href }]
  function kartu(L) { return el('ul', L.filter(Boolean).map(function (x) { return el('li', el(x.href ? 'a' : 'div', [el('span', [el('span', x.nama, { 'class': 'ra-nama' }), x.isi == null ? '' : el('strong', x.isi), x.ket ? el('small', x.ket) : '']), x.sisi || ''], { href: x.href || null })); }), { 'class': 'ra-kartu' }); }
  // a class as a card: its colour and drawing, what comes next, how far it is
  function kartuKelas(k, href, ket, tanda) {
    var m = k.maju || {};
    return el('li', el('a', [sampul(k), el('span', [K.JENIS[k.jenis], k.jenjang].filter(Boolean).join(' '), { 'class': 'ra-jenis' }), el('strong', k.nama), el('span', ket, { 'class': 'ra-ket' }), tanda || '',
      m.dari ? el('span', [K.ukur(m.sesi, m.dari, m.sesi + ' dari ' + m.dari + ' sesi selesai'), el('small', m.sesi + ' dari ' + m.dari + ' sesi')], { 'class': 'ra-maju' }) : el('small', 'Belum ada sesi')], { href: href }));
  }
  function kartuDaftar(L) { return el('ul', L, { 'class': 'ra-kelas' }); }
  // columns for a few months. L: [{ nama, n, teks }]
  function kolom(L, label) {
    var maks = Math.max.apply(null, L.map(function (x) { return x.n; }).concat(1));
    return el('div', L.map(function (x) { var b = el('i'); b.style.height = (x.n ? Math.max(3, 100 * x.n / maks) : 0) + '%'; return el('div', [el('b', x.teks), el('span', b), el('small', x.nama)], { title: x.nama + ': ' + x.teks }); }), { 'class': 'ra-kolom', role: 'img', 'aria-label': label + ': ' + L.map(function (x) { return x.nama + ' ' + x.teks; }).join(', ') });
  }

  K.papan = { sampul: sampul, sambut: sambut, donat: donat, kartu: kartu, kartuKelas: kartuKelas, kartuDaftar: kartuDaftar, kolom: kolom, ruang: ruang, bagian: bagian, penggaris: penggaris, berikut: berikut, perlu: perlu, tenggat: tenggat, pr: pr, kelas: kelas, daftarKelas: daftarKelas, agenda: agenda, tombolIzin: tombolIzin, tagihan: tagihan, BAYAR: BAYAR, grafik: grafik, persen: persen, angka: angka, hadir: hadir, jejak: jejak, sapa: sapa, namaku: namaku, nanti: nanti, kalimat: kalimat };
})();

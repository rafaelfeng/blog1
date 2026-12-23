// kontes/saya.html (own contests, scores, certificates) and kontes/peringkat.html (season table).
// Both are for members: kontes_riwayat and kontes_musim in supabase/skema.sql.
(function () {
  'use strict';
  var Lib = window.KontesLib, S = window.PBServer, akar = document.querySelector('[data-kontes-akun]');
  if (!akar) return;
  var ROOT = document.body.getAttribute('data-root') || '', akun = window.PBAkun && window.PBAkun.get();
  function el(tag, cls, isi, sifat) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    Object.keys(sifat || {}).forEach(function (n) { if (sifat[n] != null) x.setAttribute(n, sifat[n]); });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '') x.append(c); });
    return x;
  }
  function tautan(t, ke, cls) { return el('a', cls, t, { href: ke }); }
  function angka(n) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: 1 }); }
  function tgl(t) { return new Date(t).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' }); }
  function alamat(k) { return k.asal === 'repo' ? encodeURIComponent(k.slug) + '/index.html' : 'ikut/index.html?k=' + encodeURIComponent(k.slug); }
  function ganti() { akar.replaceChildren.apply(akar, Array.prototype.filter.call(arguments, Boolean)); }
  function hampa(judul, ket, aksi) { return el('div', 'kt-hampa', [el('strong', null, judul), el('p', null, ket), aksi ? el('p', 'kt-hampa-aksi', aksi) : null]); }
  function ubin(isi) { return el('dl', 'kt-ubin', isi.map(function (x) { return el('div', null, [el('dt', null, x[0]), el('dd', null, [String(x[1]), x[2] ? el('small', null, x[2]) : null])]); })); }
  function medali(m, n) { return el('span', 'kt-medali', n == null ? m : m + ' ' + n, { 'data-m': m }); }
  function gagal(e, lagi) {
    var b = el('button', 'btn btn-ghost', 'Coba lagi', { type: 'button' }); b.addEventListener('click', lagi);
    ganti(e.kode === 'habis' || e.kode === 'masuk' ? masuk() : e.kode === 'PGRST202' ? hampa('Peringkat musim sedang disiapkan.', 'Sementara itu, papan skor tiap kontes bisa dibuka di halaman kontesnya.') : hampa(e.net ? 'Server tidak terjangkau.' : 'Belum bisa dimuat.', 'Periksa koneksimu lalu coba lagi.', b));
  }
  function masuk() {
    var next = '?next=' + encodeURIComponent(location.pathname);
    return hampa('Masuk untuk melihat halaman ini.', 'Nilai, peringkat, dan sertifikat tersimpan di akunmu. Akun gratis.', [tautan('Masuk', ROOT + 'login.html' + next, 'btn'), tautan('Daftar gratis', ROOT + 'daftar.html' + next, 'btn btn-ghost')]);
  }

  // ---------------------------------------------------------------- own contests
  function saya() {
    return Promise.all([S.rpc('kontes_riwayat'), S.rpc('kontes_statusku'), S.rpc('kontes_daftar', {}, { tamu: true })]).then(function (r) {
      var riwayat = r[0], now = r[2][0] ? r[2][0].sekarang : Date.now();
      var nanti = r[2].filter(function (k) { return r[1][k.slug] === 'terdaftar' && k.selesai > now; }).sort(function (a, b) { return a.mulai - b.mulai; });
      if (!riwayat.length && !nanti.length) { ganti(hampa('Kamu belum mengikuti kontes.', 'Setelah kontes pertamamu, nilai, peringkat, dan sertifikatmu tersimpan di sini.', tautan('Lihat jadwal kontes', 'index.html', 'btn'))); return; }
      var nilai = riwayat.filter(function (k) { return k.nilai != null && !k.gugur && k.maks > 0; }), M = {}, terbaik = nilai.filter(function (k) { return k.peringkat; }).sort(function (a, b) { return a.peringkat / a.peserta - b.peringkat / b.peserta; })[0];
      nilai.forEach(function (k) { k.persen = Math.max(0, 100 * k.nilai / k.maks); k.dapat = Lib.penghargaan(k.nilai, k.medali); if (k.dapat) M[k.dapat] = (M[k.dapat] || 0) + 1; });
      var jumlahM = (M.Emas || 0) + (M.Perak || 0) + (M.Perunggu || 0);
      ganti(
        nilai.length ? ubin([['Kontes diikuti', riwayat.length], ['Rata-rata nilai', angka(Math.round(nilai.reduce(function (n, k) { return n + k.persen; }, 0) / nilai.length)) + '%', 'dari nilai maksimum'],
          terbaik ? ['Peringkat terbaik', terbaik.peringkat, 'dari ' + terbaik.peserta + ' peserta, ' + terbaik.nama] : null, nilai.every(function (k) { return k.medali === undefined; }) ? null : ['Medali', jumlahM, jumlahM ? ['Emas', 'Perak', 'Perunggu'].filter(function (m) { return M[m]; }).map(function (m) { return M[m] + ' ' + m.toLowerCase(); }).join(', ') : 'Belum ada']].filter(Boolean)) : null,
        nilai.length > 1 ? grafik(nilai.slice(0, 12).reverse()) : null,
        nanti.length ? el('section', 'kt-grup', [el('h2', null, 'Kontes yang akan kamu ikuti'), el('ul', 'kt-riwayat', nanti.map(function (k) { return el('li', null, [el('div', null, [el('h3', null, tautan(k.nama, alamat(k))), el('p', null, Lib.waktu(k.mulai))]), el('div', 'kt-riwayat-kanan', el('span', 'kt-ku', k.mulai > now ? 'Terdaftar' : 'Sudah dibuka'))]); }))]) : null,
        riwayat.length ? el('section', 'kt-grup', [el('h2', null, 'Riwayat'), el('ul', 'kt-riwayat', riwayat.map(satu))]) : null
      );
    });
  }
  function satu(k) {
    var ket = k.gugur ? 'Didiskualifikasi' : !k.kumpul ? 'Sedang kamu kerjakan' : k.nilai == null ? (k.rilis === false ? 'Jawaban sedang diperiksa' : 'Hasil keluar ' + tgl(k.hasil)) : '';
    return el('li', null, [
      el('div', null, [el('h3', null, tautan(k.nama, alamat(k))), el('p', null, [tgl(k.mulai), k.jenjang, k.penyelenggara && 'oleh ' + k.penyelenggara].filter(Boolean).join(' · '))]),
      el('div', 'kt-riwayat-kanan', ket ? el('span', null, ket) : [k.dapat ? medali(k.dapat) : null, el('span', null, [el('strong', null, angka(k.nilai) + ' / ' + angka(k.maks)), k.peringkat ? el('small', null, 'Peringkat ' + k.peringkat + ' dari ' + k.peserta) : null]), k.kode ? tautan('Sertifikat', ROOT + 'sertifikat.html?kode=' + encodeURIComponent(k.kode), 'btn btn-ghost') : null]),
    ]);
  }
  // score of each contest as a percentage, oldest first. The list below has the same numbers.
  function grafik(x) {
    return el('section', 'kt-grup', [el('h2', null, 'Perkembangan nilai'), el('div', 'kt-kotak', [
      el('ol', 'kt-kolom', x.map(function (k) {
        var p = Math.round(k.persen), t = k.nama + ': ' + p + '%' + (k.peringkat ? ', peringkat ' + k.peringkat + ' dari ' + k.peserta : '');
        return el('li', null, [el('a', null, [el('b', null, p + '%'), el('i', null, null, { style: 'height:' + Math.max(1.5, p * 1.4) + 'px' })], { href: alamat(k), title: t, 'aria-label': t }),
          el('span', null, new Date(k.mulai).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short' }))]);
      })), el('p', 'mono-dim', 'Persentase nilaimu dari nilai maksimum' + (x.length === 12 ? ', 12 kontes terakhir.' : '.'))])]);
  }

  // ---------------------------------------------------------------- season
  function musim(tahun) {
    return S.rpc('kontes_musim', tahun ? { tahun: tahun } : {}).then(function (d) {
      if (!d.papan.length) { ganti(hampa('Belum ada peringkat.', 'Peringkat dihitung setelah hasil kontes pertama keluar.', tautan('Lihat jadwal kontes', 'index.html', 'btn'))); return; }
      var ku = d.papan.filter(function (b) { return b.saya; })[0], pilih = el('select', null, d.pilihan.map(function (t) { return el('option', null, String(t), { value: t }); }), { 'aria-label': 'Tahun' });
      pilih.value = d.tahun;
      pilih.addEventListener('change', function () { pilih.disabled = true; musim(Number(pilih.value)).catch(function (e) { gagal(e, buka); }); });
      var penuh = d.papan.length <= 30, semua = el('button', 'btn btn-ghost', 'Tampilkan semua peserta', { type: 'button' }), cari = el('input', null, null, { type: 'search', placeholder: 'Cari nama, sekolah, atau provinsi', 'aria-label': 'Cari peserta' }), badan = el('tbody'), kosong = el('p', 'muted', 'Tidak ada yang cocok.');
      function isi() {
        var c = cari.value.trim().toLowerCase(), x = d.papan.filter(function (b) { return [b.nama, b.sekolah, b.provinsi].join(' ').toLowerCase().indexOf(c) >= 0; });
        kosong.hidden = x.length > 0;
        semua.hidden = penuh || !!c;
        if (!semua.hidden) x = x.filter(function (b, i) { return i < 25 || b.saya; });
        badan.replaceChildren.apply(badan, x.map(function (b) {
          var m = [['Emas', b.emas], ['Perak', b.perak], ['Perunggu', b.perunggu]].filter(function (y) { return y[1]; }).map(function (y) { return medali(y[0], y[1]); });
          return el('tr', b.saya ? 'kt-saya' : null, [el('td', 'kt-no', String(b.peringkat)), el('td', null, [el('strong', null, b.nama + (b.saya ? ' (kamu)' : '')), el('small', null, [b.sekolah, b.provinsi].filter(Boolean).join(', '))]), el('td', 'kt-angka', String(b.ikut), { 'data-judul': 'Kontes' }), el('td', 'kt-medali-sel', m.length ? m : '–', { 'data-judul': 'Medali' }), el('td', 'kt-angka', el('strong', null, angka(b.poin)), { 'data-judul': 'Poin' })]);
        }));
      }
      cari.addEventListener('input', isi); semua.addEventListener('click', function () { penuh = true; isi(); }); isi();
      var lain = d.peserta - d.papan.filter(function (b) { return b.peringkat <= 100 || !b.saya; }).length;
      ganti(
        ubin([['Peringkatmu', ku ? ku.peringkat : '–', ku ? 'dari ' + d.peserta + ' peserta' : 'Ikuti satu kontes untuk masuk peringkat'], ['Poinmu', ku ? angka(ku.poin) : '0', ku ? 'dari ' + ku.ikut + ' kontes' : null], ['Kontes musim ini', d.kontes, 'selama ' + d.tahun]]),
        el('div', 'kt-saring', [el('label', 'kt-pilihan', [el('span', null, 'Musim'), pilih]), el('label', 'kt-cari', cari)]),
        el('div', 'kt-tabel kt-tabel-musim', el('table', null, [el('thead', null, el('tr', null, ['Peringkat', 'Peserta', 'Kontes', 'Medali', 'Poin'].map(function (t) { return el('th', t === 'Kontes' || t === 'Poin' ? 'kt-angka' : null, t, { scope: 'col' }); }))), badan])), kosong, el('p', 'kt-lagi', semua),
        lain > 0 ? el('p', 'muted', 'Tabel ini memuat 100 peserta teratas' + (ku && ku.peringkat > 100 ? ' dan posisimu' : '') + '.') : null,
        el('details', 'kt-kotak', [el('summary', null, 'Cara menghitung poin'), el('p', null, 'Poin satu kontes adalah persentase nilaimu dari nilai maksimum. Kalau kamu mendapat 30 dari 40, poinmu 75. Nilai negatif dihitung 0. Semua poin dalam setahun dijumlahkan, jadi makin sering ikut, makin besar peluangmu naik. Kontes dari penyelenggara lain dan latihan ulang tidak dihitung.')])
      );
    });
  }
  var f = akar.getAttribute('data-kontes-akun') === 'musim' ? musim : saya;
  function buka() { ganti(el('p', 'kt-muat', 'Memuat…', { role: 'status' })); f().catch(function (e) { gagal(e, buka); }); }
  if (!S || !akun || !akun.server) ganti(masuk()); else buka();
})();

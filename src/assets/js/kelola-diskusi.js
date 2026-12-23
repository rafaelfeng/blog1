// kelola-diskusi.html: error reports, reported comments, all comments, blocked members. On
// kelola.html it only writes how much is waiting. The server gives this to managers only.
(function () {
  'use strict';
  var S = window.PBServer, D = window.PBDiskusi, akar = document.querySelector('[data-kd]'), ringkas = document.querySelector('[data-kd-ringkas]');
  if (!S || !S.ada()) { if (akar) location.replace('login.html?next=' + encodeURIComponent(location.pathname)); return; }
  if (ringkas) {
    S.rpc('kelola_diskusi').then(function (d) {
      ringkas.textContent = d.jumlah.soal || d.jumlah.dilapor ? 'Menunggu: ' + d.jumlah.soal + ' laporan kesalahan soal dan ' + d.jumlah.dilapor + ' komentar yang dilaporkan.' : 'Tidak ada laporan yang menunggu.';
    }, function (e) { if (e.kode === 'PGRST202') ringkas.textContent = 'Belum aktif. Jalankan supabase/diskusi.sql di Supabase.'; });
  }
  if (!akar || !D) return;
  var el = D.el, tombol = D.tombol, yakin = D.yakin, kabar = document.querySelector('[data-kabar]');
  var BAGIAN = [['soal', 'Kesalahan soal'], ['dilapor', 'Komentar dilaporkan'], ['komentar', 'Semua komentar'], ['blokir', 'Diblokir']];
  var JENIS = { soal: 'Teks soal', jawaban: 'Jawaban', solusi: 'Penyelesaian', gambar: 'Gambar', terjemahan: 'Terjemahan', sumber: 'Sumber', lain: 'Lainnya' };
  var KOSONG = { soal: 'Tidak ada laporan yang menunggu.', dilapor: 'Tidak ada komentar yang menunggu diperiksa.', komentar: 'Belum ada komentar.', blokir: 'Tidak ada anggota yang diblokir.' };
  var pada = BAGIAN.some(function (b) { return '#' + b[0] === location.hash; }) ? location.hash.slice(1) : 'soal', lama = false, mulai = 0;
  function bilang(t, jenis) { kabar.className = 'login-msg' + (jenis ? ' ' + jenis : ''); kabar.textContent = t; }
  function gagal(e) { bilang(D.pesan(e), 'no'); }
  function lakukan(nama, isi, lapor) { return S.rpc(nama, isi).then(function () { return muat(); }).then(function () { bilang(lapor, 'ok'); }).catch(gagal); }
  function siapa(x) { return [el('strong', x.nama || 'Akun sudah dihapus'), x.email ? ' ' + x.email : '', x.sekolah ? ', ' + x.sekolah : '']; }
  // "~12" is a topic that a member started
  function soal(id, no) { return el('a', id.charAt(0) === '~' ? 'Topik forum ' + id.slice(1) : id, { href: (id.charAt(0) === '~' ? 'forum/index.html?t=' + encodeURIComponent(id) + '#' : 'bank/' + encodeURIComponent(id) + '/index.html#') + (no ? 'komentar-' + no : 'diskusi') }); }

  function laporan(l) {
    var jawab = el('input', null, { type: 'text', maxlength: 500, value: l.tanggapan, 'aria-label': 'Tanggapan untuk pelapor', placeholder: 'Tanggapan untuk pelapor (boleh kosong)' });
    function tutup(status, t) { return function () { lakukan('kelola_diskusi_laporan', { nomor: l.no, status: status, tanggapan: jawab.value }, t); }; }
    return [el('p', [el('span', JENIS[l.jenis], { 'class': 'dk-lencana' }), soal(l.soal), el('span', D.lalu(l.dibuat), { 'class': 'muted' })], { 'class': 'dk-kepala' }),
      D.tulisan(l.isi), el('p', siapa(l), { 'class': 'muted' }),
      l.status === 'baru' ? el('div', [jawab, tombol('Sudah diperbaiki', tutup('selesai', 'Ditandai sudah diperbaiki.'), 'btn'), tombol('Bukan kesalahan', tutup('tolak', 'Laporan ditutup.'))], { 'class': 'dk-atur' })
        : el('div', [el('span', (l.status === 'selesai' ? 'Sudah diperbaiki' : 'Bukan kesalahan') + (l.tanggapan ? ': ' + l.tanggapan : '')), tombol('Buka lagi', tutup('baru', 'Laporan dibuka lagi.'))], { 'class': 'dk-atur' })];
  }
  function blokirForm(k) {
    D.dialog('Blokir ' + k.nama, [
      el('p', 'Anggota ini tetap bisa memakai situs dan membaca diskusi, tetapi tidak bisa menulis.'),
      D.isian('Lama', el('select', [['7', '7 hari'], ['30', '30 hari'], ['', 'Sampai dibuka lagi']].map(function (o) { return el('option', o[1], { value: o[0] }); }), { name: 'hari' })),
      D.isian('Alasan (dibaca anggota ini)', el('input', null, { name: 'alasan', type: 'text', maxlength: 300 })),
      el('label', [el('input', null, { type: 'checkbox', name: 'semua' }), el('span', 'Sembunyikan semua komentarnya')], { 'class': 'dk-tanda' }),
    ], 'Blokir', function (f) {
      return S.rpc('kelola_diskusi_blokir', { anggota: k.penulis, hari: Number(f.elements.hari.value) || null, alasan: f.elements.alasan.value, sembunyikan: f.elements.semua.checked })
        .then(function () { return muat(); }).then(function () { bilang(k.nama + ' diblokir dari diskusi.', 'ok'); });
    });
  }
  function komentar(k) {
    var aturan = function (t, tindakan, lapor) { return tombol(t, function () { lakukan('kelola_diskusi_komentar', { nomor: k.no, tindakan: tindakan }, lapor); }); };
    return [el('p', [k.status === 'sembunyi' && el('span', 'Disembunyikan', { 'class': 'dk-lencana' }), soal(k.soal, k.no), el('span', (k.balasan ? 'balasan, ' : '') + D.lalu(k.dibuat), { 'class': 'muted' })], { 'class': 'dk-kepala' }),
      D.tulisan(k.isi), el('p', siapa(k), { 'class': 'muted' }),
      k.laporan.length ? el('p', 'Dilaporkan ' + k.laporan.length + ' anggota: ' + k.laporan.filter(Boolean).join('; '), { 'class': 'dk-ket' }) : '',
      el('div', [
        k.status === 'sembunyi' ? aturan('Tampilkan', 'tampil', 'Komentar tampil lagi.') : pada === 'dilapor' ? aturan('Biarkan', 'tampil', 'Komentar dibiarkan.') : '',
        k.status === 'tampil' ? aturan('Sembunyikan', 'sembunyi', 'Komentar disembunyikan.') : pada === 'dilapor' ? aturan('Tetap sembunyikan', 'sembunyi', 'Komentar tetap disembunyikan.') : '',
        yakin('Hapus', function () { return lakukan('kelola_diskusi_komentar', { nomor: k.no, tindakan: 'hapus' }, 'Komentar dihapus.'); }),
        k.penulis && !k.pengelola && (k.diblokir ? el('span', 'Penulis sudah diblokir', { 'class': 'muted' }) : tombol('Blokir penulis', function () { blokirForm(k); })),
      ], { 'class': 'dk-atur' })];
  }
  function diblokir(b) {
    return [el('p', siapa(b)), el('p', 'Sejak ' + D.tanggal(b.sejak) + (b.sampai ? ', sampai ' + D.tanggal(b.sampai, true) : ', sampai dibuka lagi') + (b.alasan ? '. Alasan: ' + b.alasan : ''), { 'class': 'muted' }),
      el('div', yakin('Buka blokir', function () { return lakukan('kelola_diskusi_buka', { anggota: b.id }, 'Blokir dibuka.'); }), { 'class': 'dk-atur' })];
  }

  function ke(bagian, m, l) { pada = bagian; mulai = m || 0; lama = !!l; history.replaceState(null, '', '#' + bagian); muat().then(function () { bilang(''); }).catch(gagal); }
  function muat() {
    return S.rpc('kelola_diskusi', { bagian: pada, mulai: mulai, lama: lama }).then(function (d) {
      if (!d.isi.length && mulai) { mulai = Math.max(0, mulai - 30); return muat(); } // the last one of a page was handled
      var buat = pada === 'soal' ? laporan : pada === 'blokir' ? diblokir : komentar;
      akar.hidden = false;
      akar.replaceChildren(
        el('nav', BAGIAN.map(function (b) { return tombol(b[1] + (d.jumlah[b[0]] ? ' (' + d.jumlah[b[0]] + ')' : ''), function () { ke(b[0]); }, 'dk-tab', { 'aria-current': b[0] === pada ? 'true' : null }); }), { 'class': 'dk-tabs', 'aria-label': 'Bagian' }),
        pada === 'soal' ? el('p', tombol(lama ? 'Lihat yang menunggu' : 'Lihat yang sudah ditangani', function () { ke('soal', 0, !lama); }, 'dk-aksi')) : '',
        d.isi.length ? el('ul', d.isi.map(function (x) { return el('li', buat(x)); }), { 'class': 'dk-antre' }) : el('p', lama ? 'Belum ada laporan yang ditangani.' : KOSONG[pada], { 'class': 'muted' }),
        el('p', [mulai > 0 && tombol('Sebelumnya', function () { ke(pada, mulai - 30, lama); }), d.isi.length === 30 && tombol('Berikutnya', function () { ke(pada, mulai + 30, lama); })], { 'class': 'akun-actions' }));
    });
  }
  muat().then(function () { bilang(''); }).catch(gagal);
})();

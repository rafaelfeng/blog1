// konsol.html: the logbooks with their review, what waits for a yes before pupils see it, and the
// materials and recordings (links to Google Drive). Approvals and the messages beside a logbook are in
// supabase/alat-kursus.sql; without that file these parts stay away.
(function () {
  'use strict';
  var K = window.Kursus, A = K.A, el = A.el, H = window.KonsolHitung, X = window.Konsol;
  var TINJAU = { '': ['Belum ditinjau', 'tunggu'], diperbarui: ['Sudah diperbaiki, tinjau lagi', 'tunggu'], perbaiki: ['Dikembalikan ke pengajar', 'batal'], disetujui: ['Disetujui', 'beres'] }, HADIR = { hadir: 'hadir', izin: 'izin', sakit: 'sakit', alpa: 'tanpa kabar' };
  function status(s) { return s.tinjau ? s.tinjau.status : ''; }
  function perlu(s) { return !status(s) || status(s) === 'diperbarui'; }
  function guru(s) { return s.guru.map(function (g) { return g.nama; }).join(', '); }
  function tautan(t, teks) { return K.tautan(t, teks + (H.drive(t) ? ' di Drive' : ''), 'btn btn-ghost'); }

  function jurnal(s, a, segar) {
    var p = H.periksa(s, a, Date.now()), t = TINJAU[status(s)], hadir = s.daftar.filter(function (h) { return h.status === 'hadir'; }).length;
    function putus(st, c) { return X.rpc('kelola_konsol_tinjau', { nomor: s.no, p: { status: st, catatan: c || '' } }); }
    function kembalikan() {
      var c = A.isian('Yang perlu dilengkapi', { rows: 4, maxlength: 1000, required: true, nilai: status(s) === 'perbaiki' ? s.tinjau.catatan : '', placeholder: 'Tolong tulis nomor pekerjaan rumahnya dan tautan rekamannya.' });
      A.dialog('Kembalikan jurnal ' + guru(s), [el('p', 'Pengajar mendapat kabar dan catatanmu, lalu bisa mengubah jurnalnya.'), c], 'Kembalikan', function () { return putus('perbaiki', c.masukan.value); }).then(function (ya) { if (ya) { A.bilang('Jurnal dikembalikan.', 'ok'); segar(); } });
    }
    return el('article', [el('header', [el('div', [el('h3', el('a', X.topik(s), { href: X.ruang(s) })), el('p', [s.nama, guru(s) + (s.ganti ? ' (pengganti)' : ''), K.tanggal(s.mulai) + ', ' + K.rentang(s)].filter(Boolean).join(', '))]), K.pil(t[0], t[1])]),
      s.tinjau && s.tinjau.catatan ? el('p', 'Catatanmu: ' + s.tinjau.catatan, { 'class': 'kn-catatan' }) : '',
      el('dl', [el('div', [el('dt', 'Yang dipelajari'), el('dd', K.berTautan(s.ringkas))]), el('div', [el('dt', 'Pekerjaan rumah'), el('dd', s.pr ? K.berTautan(s.pr) : el('span', 'Tidak ditulis', { 'class': 'muted' }))]),
        el('div', [el('dt', 'Kehadiran'), el('dd', s.daftar.length ? [el('strong', hadir + ' dari ' + s.daftar.length + ' hadir'), el('ul', s.daftar.filter(function (h) { return h.status !== 'hadir' || h.catatan; }).map(function (h) { return el('li', [el('b', h.nama), ' ' + HADIR[h.status], h.catatan ? el('span', '“' + h.catatan + '”') : ''], { 'data-s': h.status }); }), { 'class': 'kn-hadir' })] : el('span', 'Tidak dicatat', { 'class': 'muted' }))])]),
      pesan(s),
      el('footer', [el('p', [X.tanda('jurnal', p.jurnal, s), el('span', 'diisi ' + A.jamPendek(s.diisi) + ' WIB', { 'class': 'muted' })]), el('p', [s.rekaman ? tautan(s.rekaman, 'Rekaman') : '', status(s) !== 'disetujui' ? A.tombol(status(s) === 'perbaiki' ? 'Ubah catatan' : 'Minta dilengkapi', kembalikan, true) : A.tombol('Batalkan persetujuan', function () { putus('').then(segar, X.gagal); }, true),
        status(s) !== 'disetujui' ? A.tombol('Setujui', function (ev) { ev.currentTarget.disabled = true; putus('disetujui').then(function () { A.bilang('Jurnal disetujui.', 'ok'); segar(); }, X.gagal); }) : ''], { 'class': 'akun-actions' })])], { 'class': 'kn-kartu kn-jurnal' });
  }
  // the conversation about one logbook, fetched when it is opened
  var adaPesan = true;
  function pesan(s) {
    if (!adaPesan) return '';
    var isi = el('div'), x = el('details', [el('summary', 'Percakapan dengan pengajar'), isi], { 'class': 'kn-rinci' });
    function muat() {
      return X.rpc('kursus_jurnal_pesan', { nomor: s.no }).then(function (L) {
        var t = A.isian('Pesan', { rows: 2, maxlength: 1000, required: true }), b = el('button', 'Kirim', { type: 'submit', 'class': 'btn' }), f = el('form', [t, b], { 'class': 'rk-tulis' });
        f.addEventListener('submit', function (ev) { ev.preventDefault(); b.disabled = true; X.rpc('kursus_jurnal_balas', { nomor: s.no, isi: t.masukan.value }).then(muat, function (e) { b.disabled = false; X.gagal(e); }); });
        isi.replaceChildren(); A.tambah(isi, [L.length ? el('ol', L.map(function (m) { return el('li', [el('span', (m.saya ? 'Kamu' : m.oleh) + ', ' + A.jamPendek(m.dibuat), { 'class': 'muted' }), K.berTautan(m.isi)], { 'data-dari': m.pengelola ? 'kelola' : 'anggota' }); }), { 'class': 'ks-obrolan' }) : el('p', 'Belum ada pesan.', { 'class': 'muted' }), f]);
      }, function (e) { if (X.belum(e)) { adaPesan = false; x.remove(); } else isi.replaceChildren(el('p', X.pesan(e), { 'class': 'muted' })); });
    }
    x.addEventListener('toggle', function () { if (x.open && !isi.firstChild) { isi.appendChild(el('p', 'Memuat…', { 'class': 'muted' })); muat(); } });
    return x;
  }
  X.jurnal = function () {
    var S = [], aturan, tampil = 'perlu', hasil = el('div'), kata = '', cari = A.isian('Cari isi', { type: 'search', placeholder: 'Topik, murid, atau kata' }), saring = X.saring(function () { isi.segar(); }, gambar, [cari]);
    cari.masukan.addEventListener('input', function () { kata = cari.masukan.value.trim().toLowerCase(); gambar(); });
    function gambar() {
      var L = S.filter(X.cocok).filter(function (s) { return !kata || (s.judul + ' ' + s.nama + ' ' + s.ringkas + ' ' + s.pr + ' ' + s.daftar.map(function (h) { return h.nama; }).join(' ')).toLowerCase().indexOf(kata) >= 0; });
      var M = { perlu: L.filter(perlu), perbaiki: L.filter(function (s) { return status(s) === 'perbaiki'; }), disetujui: L.filter(function (s) { return status(s) === 'disetujui'; }), semua: L }, daftar = el('div', null, { 'class': 'kn-daftar' });
      function lukis(v) {
        tampil = v; var T = M[v], batas = 30, tepat = T.filter(perlu);
        function lagi() {
          daftar.replaceChildren(); A.tambah(daftar, T.length ? T.slice(0, batas).map(function (s) { return jurnal(s, aturan, isi.segar); }) : el('p', v === 'perlu' ? 'Semua jurnal di rentang ini sudah ditinjau.' : 'Tidak ada jurnal di sini.', { 'class': 'kn-kosong' }));
          if (T.length > batas) daftar.appendChild(el('p', A.tombol('Tampilkan lagi', function () { batas += 30; lagi(); }, true), { 'class': 'akun-actions' }));
        }
        lagi(); semua.hidden = v !== 'perlu' || tepat.length < 2; semua.textContent = 'Setujui semua (' + tepat.length + ')';
      }
      var semua = A.tombol('', function () {
        var T = M.perlu;
        A.dialog('Setujui ' + T.length + ' jurnal?', el('p', 'Semua jurnal yang belum ditinjau di daftar ini ditandai disetujui. Kamu masih bisa membatalkannya satu per satu.'), 'Setujui semua', function () { return X.rpc('kelola_konsol_setujui', { p: T.map(function (s) { return s.no; }) }); }).then(function (ya) { if (ya) { A.bilang('Jurnal disetujui.', 'ok'); isi.segar(); } });
      });
      hasil.replaceChildren(el('div', [K.saring([['perlu', 'Perlu ditinjau (' + M.perlu.length + ')'], ['perbaiki', 'Dikembalikan (' + M.perbaiki.length + ')'], ['disetujui', 'Disetujui (' + M.disetujui.length + ')'], ['semua', 'Semua (' + L.length + ')']], tampil, lukis, 'Jurnal'), el('p', [semua, X.csv('jurnal', function () { return [['Tanggal', 'Jam', 'Kelas', 'Topik', 'Pengajar', 'Yang dipelajari', 'Pekerjaan rumah', 'Rekaman', 'Hadir', 'Tidak hadir', 'Diisi', 'Tinjauan', 'Catatan']].concat(M[tampil].map(function (s) {
        return [K.isoHari(s.mulai), K.jam(s.mulai), s.nama, s.judul, guru(s), s.ringkas, s.pr, s.rekaman, s.daftar.filter(function (h) { return h.status === 'hadir'; }).map(function (h) { return h.nama; }).join('; '), s.daftar.filter(function (h) { return h.status !== 'hadir'; }).map(function (h) { return h.nama + ' (' + HADIR[h.status] + ')'; }).join('; '), A.jamPendek(s.diisi), TINJAU[status(s)][0], s.tinjau ? s.tinjau.catatan : '']; })); })], { 'class': 'akun-actions' })], { 'class': 'kn-alat' }), daftar);
      lukis(tampil);
    }
    var isi = X.kotak(function () { return Promise.all([X.rpc('kelola_konsol_jurnal', X.hari()), X.aturanKini()]); }, function (r) { S = r[0]; aturan = r[1]; saring.isi(S); gambar(); return hasil; });
    return [X.kepala('Jurnal sesi', 'Catatan pengajar setelah tiap sesi. Setujui, atau kembalikan dengan catatan.'), saring, isi];
  };

  // ---------------------------------------------------------------- approvals
  var PUTUS = { menunggu: ['Menunggu', 'tunggu'], setuju: ['Disetujui', 'beres'], revisi: ['Perlu diperbaiki', 'batal'] };
  X.persetujuan = function () {
    var tampil = 'menunggu', isi;
    function putus(t, ya, c) { return X.rpc('kursus_tinjau_putus', { nomor: t.no, setuju: ya, pesan: c || '' }); }
    function kembalikan(t) {
      var c = A.isian('Yang perlu diperbaiki', { rows: 4, maxlength: 1000, required: true });
      A.dialog('Kembalikan ' + t.judul + '?', [el('p', 'Murid belum bisa melihatnya. Pengajar mendapat catatanmu dan bisa mengirim lagi.'), c], 'Kembalikan', function () { return putus(t, false, c.masukan.value); }).then(function (ya) { if (ya) { A.bilang('Dikembalikan ke pengajar.', 'ok'); isi.segar(); } });
    }
    function satu(t) {
      var p = PUTUS[t.status] || [t.status, ''], sim = t.jenis === 'simulasi';
      return el('article', [el('header', [el('div', [el('h3', t.judul), el('p', [sim ? 'Simulasi' + (t.soal ? ', ' + t.soal + ' soal' : '') : 'Materi', t.nama, t.sesiMulai ? (t.sesiJudul || 'Sesi') + ', ' + K.tglPendek(t.sesiMulai) : '', 'dari ' + (t.oleh || 'pengajar') + ', ' + A.lalu(Date.now() - t.dibuat)].filter(Boolean).join(', '))]), K.pil(p[0], p[1])]),
        t.catatan ? el('p', t.catatan, { 'class': 'kn-catatan' }) : '',
        el('footer', [el('p', !sim && t.tautan && !H.drive(t.tautan) && !/^soal:/.test(t.tautan) ? K.pil('Bukan Google Drive', 'tunggu') : ''), el('p', [sim && t.tugas ? el('a', 'Lihat soal', { 'class': 'btn btn-ghost', href: 'kursus/susun.html?k=' + t.kursus + '&t=' + t.tugas }) : /^https:/.test(t.tautan) ? K.tautan(t.tautan, 'Buka', 'btn btn-ghost') : '',
          t.status === 'menunggu' ? A.tombol('Kembalikan', function () { kembalikan(t); }, true) : '', t.status === 'menunggu' ? A.tombol('Setujui', function (ev) { ev.currentTarget.disabled = true; putus(t, true).then(function () { A.bilang('Disetujui. Murid sekarang bisa melihatnya.', 'ok'); isi.segar(); }, function (e) { X.gagal(e); isi.segar(); }); }) : ''], { 'class': 'akun-actions' })])], { 'class': 'kn-kartu kn-jurnal' });
    }
    isi = X.kotak(function () { return X.rpc('kursus_tinjau_daftar', { saring: tampil }).catch(function (e) { if (X.belum(e)) return null; throw e; }); }, function (L) {
      if (!L) return K.kosong('Persetujuan belum menyala', 'Jalankan supabase/alat-kursus.sql di SQL Editor Supabase. Sampai itu, materi pengajar langsung tampil ke murid.');
      return L.length ? el('div', L.map(satu), { 'class': 'kn-daftar' }) : el('p', tampil === 'menunggu' ? 'Tidak ada yang menunggu persetujuanmu.' : 'Belum ada di sini.', { 'class': 'kn-kosong' });
    });
    return [X.kepala('Persetujuan materi', 'Materi dan simulasi dari pengajar tampil ke murid setelah kamu setujui.'), K.saring([['menunggu', 'Menunggu'], ['setuju', 'Disetujui'], ['revisi', 'Dikembalikan']], tampil, function (v) { tampil = v; isi.segar(); }, 'Status'), isi];
  };

  // ---------------------------------------------------------------- materials and recordings
  var RUPA = { drive: ['Google Drive', 'beres'], tautan: ['Tautan lain', 'tunggu'], berkas: ['Berkas di situs', 'tunggu'], soal: ['Soal dari bank', ''], rekaman: ['Rekaman', ''] };
  function rupa(m) { return /^soal:/.test(m.tautan) ? 'soal' : m.berkas ? 'berkas' : H.drive(m.tautan) ? 'drive' : 'tautan'; }
  X.materi = function () {
    var L = [], F = [], tampil = 'semua', hasil = el('div'), saring = X.saring(function () { isi.segar(); }, gambar);
    function hapus(m) { A.dialog('Hapus ' + m.judul + '?', el('p', 'Materi hilang dari ruang kelas ' + m.nama + '.' + (m.berkas ? ' Berkasnya ikut terhapus.' : ' Berkas aslinya di Google Drive tidak tersentuh.')), 'Hapus', function () { return X.rpc('kursus_materi_hapus', { nomor: m.no }); }, true).then(function (ya) { if (ya) { A.bilang('Materi dihapus.', 'ok'); isi.segar(); } }); }
    function buka(m) { return m.jenis === 'berkas' ? A.tombol('Unduh', function () { K.unduh(m.berkas, m.judul).catch(X.gagal); }, true) : m.jenis === 'soal' ? el('a', 'Buka kelas', { 'class': 'btn btn-ghost', href: 'kursus/ruang.html?k=' + m.kursus + '#materi' }) : K.tautan(m.tautan, 'Buka', 'btn btn-ghost'); }
    function gambar() {
      var T = L.filter(X.cocok), M = { semua: T, materi: T.filter(function (m) { return m.jenis !== 'rekaman'; }), rekaman: T.filter(function (m) { return m.jenis === 'rekaman'; }), luar: T.filter(function (m) { return m.jenis === 'berkas' || (m.jenis === 'tautan' || m.jenis === 'rekaman') && !H.drive(m.tautan); }) }, daftar = el('div');
      function lukis(v) {
        tampil = v; var N = M[v];
        daftar.replaceChildren(N.length ? el('div', el('table', [el('thead', el('tr', ['Judul', 'Kelas dan sesi', 'Dibagikan', 'Tempat', ''].map(function (h) { return el('th', h, { scope: 'col' }); }))), el('tbody', N.map(function (m) {
          var r = RUPA[m.jenis], luar = M.luar.indexOf(m) >= 0;
          return el('tr', [el('th', [m.judul, m.ukuran ? el('small', A.angka(Math.round(m.ukuran / 1024)) + ' KB') : ''], { scope: 'row' }), el('td', [m.nama, el('small', m.sesi ? (m.topik || 'Sesi') + ', ' + K.tglPendek(m.mulai) : 'untuk seluruh kelas')], { 'data-judul': 'Kelas' }), el('td', [m.dibuat ? K.tglPendek(m.dibuat) : '-', el('small', m.oleh || 'tidak tercatat')], { 'data-judul': 'Dibagikan' }), el('td', [K.pil(r[0], r[1]), m.jenis === 'rekaman' && luar ? el('small', 'bukan Google Drive') : ''], { 'data-judul': 'Tempat' }), el('td', [buka(m), m.no ? A.tombol('Hapus', function () { hapus(m); }, true) : ''], { 'class': 'kn-tombol' })]);
        }))]), { 'class': 'kn-tabel' }) : el('p', v === 'luar' ? 'Semua tautan sudah ada di Google Drive.' : 'Belum ada yang dibagikan di rentang ini.', { 'class': 'kn-kosong' }));
      }
      lukis(tampil); hasil.replaceChildren();
      A.tambah(hasil, [F.length ? el('section', [el('header', el('div', [el('h2', 'Folder kelas'), el('p', 'Folder Google Drive yang dipakai tiap kelas.')])), el('ul', F.map(function (f) { return el('li', el('a', [el('strong', f.nama), el('span', f.catatan || 'Google Drive')], { href: f.folder, target: '_blank', rel: 'noopener noreferrer' })); }), { 'class': 'kn-folder' })], { 'class': 'kn-kartu' }) : '',
        el('section', [el('div', [K.saring([['semua', 'Semua (' + T.length + ')'], ['materi', 'Materi (' + M.materi.length + ')'], ['rekaman', 'Rekaman (' + M.rekaman.length + ')'], ['luar', 'Di luar Drive (' + M.luar.length + ')']], tampil, lukis, 'Materi'), X.csv('materi', function () { return [['Tanggal', 'Judul', 'Kelas', 'Sesi', 'Oleh', 'Tempat', 'Tautan']].concat(M[tampil].map(function (m) { return [m.dibuat ? K.isoHari(m.dibuat) : '', m.judul, m.nama, m.topik || '', m.oleh, RUPA[m.jenis][0], m.tautan]; })); })], { 'class': 'kn-alat' }), daftar], { 'class': 'kn-kartu' })]);
    }
    var isi = X.kotak(function () { var h = X.hari(); return Promise.all([X.rpc('kelola_konsol_materi', h), X.rpc('kelola_konsol_tepat', h)]); }, function (r) {
      // recordings stand in the logbook of their session; here they are one list with the materials
      F = r[0].folder.filter(function (f) { return /^https:\/\//i.test(f.folder); });
      L = r[0].materi.map(function (m) { m.jenis = rupa(m); m.guru = r[1].filter(function (s) { return s.no === m.sesi; }).map(function (s) { return s.guru; })[0] || []; return m; })
        .concat(r[1].filter(function (s) { return s.rekaman; }).map(function (s) { return { jenis: 'rekaman', judul: 'Rekaman ' + X.topik(s), nama: s.nama, kursus: s.kursus, tautan: s.rekaman, dibuat: s.direkam, oleh: guru(s), sesi: s.no, topik: s.judul, mulai: s.mulai, guru: s.guru }; })).sort(function (a, b) { return (b.dibuat || 0) - (a.dibuat || 0); });
      saring.isi(L); gambar(); return hasil;
    });
    return [X.kepala('Materi dan rekaman', 'Semua berkas disimpan di Google Drive. Situs ini hanya menyimpan tautannya.', el('a', 'Buka Google Drive', { 'class': 'btn btn-ghost', href: 'https://drive.google.com/drive/my-drive', target: '_blank', rel: 'noopener' })), saring, isi];
  };
})();

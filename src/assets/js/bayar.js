// Proof of payment (docs/pembayaran.md). One window for everything that is paid: PBBayar.kirim({ jenis,
// rujuk, judul, harga }) asks for the photo, the amount and the day. bayar.html, further below, lists what
// is still to be paid and every payment of the account. The server side is supabase/bayar.sql.
(function () {
  'use strict';
  var A = window.KontesAlat, el = A.el, ROOT = document.body.getAttribute('data-root') || '', cfg = document.querySelector('[data-bayar], [data-kursus]');
  cfg = cfg ? JSON.parse(cfg.textContent) : {};
  var STATUS = { menunggu: ['Sedang diperiksa', 'jalan'], diterima: ['Diterima', 'beres'], ditolak: ['Belum bisa diterima', 'batal'], batal: ['Dibatalkan', 'batal'] };
  var PESAN = {
    PGRST202: 'Unggah bukti belum menyala di situs ini. Kirim buktinya lewat WhatsApp dulu.', jumlah: 'Isi jumlah yang kamu transfer, minimal Rp1.000.', tanggal: 'Periksa tanggal transfernya.', judul: 'Tulis untuk apa pembayarannya.', berkas: 'Foto itu tidak bisa dibaca. Pakai JPG atau PNG.',
    'terlalu besar': 'Fotonya terlalu besar.', penuh: 'Ruang foto di situs sudah penuh. Kirim buktinya lewat WhatsApp.', maksimal: 'Sudah 20 bukti terkirim hari ini. Coba lagi besok, atau kirim lewat WhatsApp.', 'tidak ada': 'Pembayaran ini sudah selesai atau dibatalkan. Muat ulang halaman ini.',
  };
  function rupiah(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function belum(e) { return e.kode === 'PGRST202' || /schema cache/.test(e.message); }
  function rpc(n, x) { return A.rpc(n, x).catch(function (e) { e.teks = belum(e) ? PESAN.PGRST202 : PESAN[e.kode] || PESAN[e.message]; throw e; }); }
  function kini() { return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10); } // today in WIB
  function tgl(v) { return new Date(v + 'T12:00:00+07:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }); }
  function wa(teks, label, kelas) { var n = String(cfg.wa || '').replace(/\D/g, '').replace(/^0/, '62'); return n ? el('a', label, { href: 'https://wa.me/' + n + '?text=' + encodeURIComponent(teks), target: '_blank', rel: 'noopener', 'class': kelas }) : ''; }

  // a photo as JPEG of about 120 KB: a receipt stays readable, and hundreds fit in the free database
  function kecilkan(f) {
    return new Promise(function (ok, no) {
      var g = new Image(), u = URL.createObjectURL(f);
      g.onload = function () {
        URL.revokeObjectURL(u);
        var c = document.createElement('canvas'), sisi = 1400, mutu = 0.7, t = '';
        for (var i = 0; i < 8; i++) {
          var z = Math.min(1, sisi / Math.max(g.naturalWidth, g.naturalHeight)), x;
          c.width = Math.max(1, Math.round(g.naturalWidth * z)); c.height = Math.max(1, Math.round(g.naturalHeight * z));
          x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
          t = c.toDataURL('image/jpeg', mutu).split(',')[1];
          if (t.length < 165000) break;
          if (mutu > 0.5) mutu -= 0.1; else sisi -= 180;
        }
        ok(t);
      };
      g.onerror = function () { URL.revokeObjectURL(u); no({ teks: PESAN.berkas }); };
      g.src = u;
    });
  }
  function foto(no, alt) {
    var g = el('img', null, { alt: alt }), a = el('a', g, { target: '_blank', 'class': 'by-foto', title: 'Buka ukuran penuh' });
    rpc('bayar_foto', { nomor: no }).then(function (t) {
      var b = atob(t), x = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) x[i] = b.charCodeAt(i);
      a.href = g.src = URL.createObjectURL(new Blob([x], { type: 'image/jpeg' }));
    }, function () { a.replaceWith(el('p', 'Foto tidak bisa dimuat.', { 'class': 'muted' })); });
    return a;
  }
  function lihat(b) { return A.dialog('Bukti ' + b.judul, el('div', foto(b.no, 'Bukti transfer ' + b.judul)), 'Tutup', function () { return Promise.resolve(); }); }
  // the picture field with a look at what was chosen
  function pilihFoto(wajib) {
    var f = A.isian('Foto atau tangkapan layar bukti transfer' + (wajib ? '' : ' (boleh kosong)'), { type: 'file', accept: 'image/*', required: wajib }, 'JPG atau PNG. Pastikan tanggal, jumlah, dan nama penerimanya terbaca.'), pratinjau = el('img', null, { alt: 'Bukti yang dipilih', 'class': 'by-pratinjau', hidden: true });
    f.masukan.addEventListener('change', function () {
      if (pratinjau.src) URL.revokeObjectURL(pratinjau.src);
      pratinjau.hidden = !f.masukan.files[0];
      if (f.masukan.files[0]) pratinjau.src = URL.createObjectURL(f.masukan.files[0]);
    });
    pratinjau.addEventListener('error', function () { pratinjau.hidden = true; });
    f.appendChild(pratinjau);
    f.data = function () { return f.masukan.files[0] ? kecilkan(f.masukan.files[0]) : Promise.resolve(''); };
    return f;
  }
  function rekening() {
    var r = cfg.rekening;
    return r ? el('p', [el('span', ['Transfer ke ' + r.bank + ' ', el('strong', r.nomor), ' a.n. ' + r.nama]), A.tombol('Salin nomor', function () { A.salin(r.nomor, 'Nomor rekening disalin.'); }, true)], { 'class': 'by-rekening' }) : '';
  }

  // t: { jenis, rujuk, judul, harga }. Without rujuk (contest, other) the name is typed in the window.
  // Gives true once the proof has arrived.
  function kirim(t) {
    var bebas = !t.rujuk, jenis = el('select', [el('option', 'Pendaftaran kontes', { value: 'kontes' }), el('option', 'Lainnya', { value: 'lain' })]), judul = A.isian('Nama kontes atau keperluan', { maxlength: 110, required: true, placeholder: 'Misalnya: Kontes Januari 2027' });
    jenis.value = t.jenis || 'kontes';
    var jumlah = A.isian('Jumlah yang ditransfer (rupiah)', { type: 'number', min: 1000, step: 1, inputmode: 'numeric', required: true, nilai: t.harga || '' }), tanggal = A.isian('Tanggal transfer', { type: 'date', required: true, max: kini(), nilai: kini() }), f = pilihFoto(true), pesan = A.isian('Pesan untuk pengelola (boleh kosong)', { maxlength: 300, placeholder: 'Misalnya: ditransfer dari rekening ibu' });
    return A.dialog(bebas ? 'Kirim bukti pembayaran' : 'Kirim bukti ' + t.judul, [rekening(), bebas ? [el('label', [el('span', 'Untuk'), jenis], { 'class': 'kk-isian' }), judul] : '', el('div', [jumlah, tanggal], { 'class': 'kk-baris' }), f, pesan,
      el('p', ['Tidak bisa mengunggah? ', wa('Halo, saya sudah membayar ' + (t.judul || '') + (t.rujuk ? ' (nomor ' + t.rujuk + ')' : '') + (t.harga ? ' sebesar ' + rupiah(t.harga) : '') + '. Ini buktinya:', 'Kirim lewat WhatsApp')], { 'class': 'muted by-wa' })].flat(), 'Kirim bukti', function () {
      if (!f.masukan.files[0]) throw { teks: 'Pilih fotonya dulu.' };
      return f.data().then(function (d) {
        return rpc('bayar_kirim', { p: { jenis: bebas ? jenis.value : t.jenis, rujuk: String(t.rujuk || ''), judul: bebas ? judul.masukan.value : '', jumlah: Number(jumlah.masukan.value), tanggal: tanggal.masukan.value, pesan: pesan.masukan.value, data: d } }).catch(function (e) {
          // a site without supabase/bayar.sql still takes proofs of invoices
          if (belum(e) && t.jenis === 'tagihan') return A.rpc('kursus_bukti', { nomor: Number(t.rujuk), data: d });
          throw e;
        });
      });
    }).then(function (ya) { if (ya) { saya = null; A.bilang('Bukti terkirim. Pengelola akan memeriksanya.', 'ok'); } return ya; });
  }
  // the button of one thing that is to be paid, for other pages; it says so when a proof already waits
  var saya = null;
  function tombol(t, selesai) {
    var x = el('span', null, { 'class': 'by-tombol' }), b = A.tombol('Kirim bukti transfer', function () { kirim(t).then(function (ya) { if (ya) { segar(); if (selesai) selesai(); } }).catch(A.gagal); });
    x.appendChild(b);
    function segar() {
      saya = saya || rpc('bayar_saya');
      saya.then(function (d) {
        var k = d.terbuka.filter(function (y) { return y.jenis === t.jenis && y.rujuk === String(t.rujuk); })[0];
        if (!k) return;
        b.textContent = k.menunggu ? 'Ganti bukti' : 'Kirim bukti transfer'; b.classList.toggle('btn-ghost', !!k.menunggu);
        A.$all('small', x).forEach(function (s) { s.remove(); });
        if (k.menunggu) x.prepend(el('small', 'Bukti terkirim, sedang diperiksa')); else if (k.catatan) x.prepend(el('small', 'Bukti belum diterima: ' + k.catatan));
      }, function () { saya = null; });
    }
    segar();
    return x;
  }
  window.PBBayar = { PESAN: PESAN, rekening: rekening, kirim: kirim, tombol: tombol, foto: foto, lihat: lihat, pilihFoto: pilihFoto, rpc: rpc, belum: belum, rupiah: rupiah, tgl: tgl, kini: kini, STATUS: STATUS };

  // ---------------------------------------------------------------- bayar.html
  var akar = document.querySelector('[data-bayar-halaman]');
  if (!akar) return;
  function pil(s) { return el('span', STATUS[s][0], { 'class': 'ks-pil', 'data-s': STATUS[s][1] }); }
  function terbuka(t) {
    return el('li', [el('div', [el('strong', t.judul), el('span', [t.anak ? 'untuk ' + t.dari : '', t.jenis !== 'tagihan' && t.jenis !== 'sewa' ? 'nomor ' + t.rujuk : '', t.tenggat ? (t.jenis === 'sewa' ? 'masa sewa sampai ' : 'paling lambat ') + tgl(t.tenggat) : ''].filter(Boolean).join(', '), { 'class': 'muted' }), !t.menunggu && t.catatan ? el('span', 'Bukti sebelumnya belum diterima: ' + t.catatan, { 'class': 'by-tolak' }) : '']),
      el('p', [el('strong', t.harga ? rupiah(t.harga) : 'Harga lewat WhatsApp', { 'class': 'ks-nilai' }), t.menunggu ? pil('menunggu') : '', A.tombol(t.menunggu ? 'Ganti bukti' : 'Kirim bukti', function () { buka(t); }, !!t.menunggu)], { 'class': 'akun-actions' })]);
  }
  function riwayat(b) {
    return el('li', [el('div', [el('strong', b.judul), el('span', ['Nomor ' + b.no, tgl(b.tanggal), b.cara === 'wa' ? 'dikonfirmasi lewat WhatsApp' : ''].filter(Boolean).join(', '), { 'class': 'muted' }), b.catatan && b.status !== 'diterima' ? el('span', 'Catatan: ' + b.catatan) : '']),
      el('p', [el('strong', rupiah(b.jumlah), { 'class': 'ks-nilai' }), pil(b.status), b.foto ? A.tombol('Lihat bukti', function () { lihat(b); }, true) : ''], { 'class': 'akun-actions' })]);
  }
  function buka(t) { kirim(t).then(function (ya) { if (ya) return muat(); }).catch(A.gagal); }
  function bagian(judul, L, gambar, kosong) { return el('section', [el('h2', judul), L.length ? el('ul', L.map(gambar), { 'class': 'ks-baris' }) : el('p', kosong, { 'class': 'muted' })]); }
  function muat() {
    return rpc('bayar_saya').then(function (d) {
      akar.replaceChildren(rekening() || '', bagian('Perlu dibayar', d.terbuka, terbuka, 'Tidak ada yang perlu dibayar.'),
        el('p', [el('span', 'Membayar pendaftaran kontes atau hal lain?'), A.tombol('Kirim bukti lain', function () { buka({}); }, true)], { 'class': 'by-lain' }),
        bagian('Riwayat pembayaran', d.riwayat, riwayat, 'Belum ada pembayaran.'));
      return d;
    });
  }
  if (!window.PBServer.ada()) return; // the gate asks to log in
  muat().then(function (d) {
    // bayar.html?untuk=buku-1001 opens the window of that order at once
    var m = /^(buku|daftar|tagihan|sewa)-(.+)$/.exec(new URLSearchParams(location.search).get('untuk') || ''), t = m && d.terbuka.filter(function (x) { return x.jenis === m[1] && x.rujuk === m[2]; })[0];
    if (m) history.replaceState(null, '', location.pathname);
    if (t && !t.menunggu) buka(t);
  }).catch(function (e) {
    akar.replaceChildren(el('div', [el('strong', 'Belum bisa dimuat'), el('p', A.pesan(e)), el('p', [A.tombol('Coba lagi', function () { location.reload(); }), wa('Halo, saya ingin mengirim bukti pembayaran.', 'Kirim lewat WhatsApp', 'btn btn-ghost')], { 'class': 'akun-actions' })], { 'class': 'ka-kosong' }));
  });
})();

// The account page (akun.html, scripts/lib/anggota-templates.js): who is logged in, the books
// and contests of the account, and the progress that this browser remembers (pb.solved).
(function () {
  'use strict';
  var Akun = window.PBAkun, S = window.PBServer;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function angka(n) { return Number(n).toLocaleString('id-ID'); }
  function tanggal(ms) { return new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function teks(tag, isi, kelas) { var x = document.createElement(tag); x.textContent = isi; if (kelas) x.className = kelas; return x; }
  function tulis(s, isi) { var x = $(s); if (x) x.textContent = isi; }

  // Marks of the problem bank begin with "bank-"; those of a book with "<slug>:", except for the
  // first book (scripts/build.js loadOsnFormat).
  var selesai = [];
  try { var x = JSON.parse(localStorage.getItem('pb.solved') || '{}'); selesai = Object.keys(x).filter(function (k) { return x[k]; }); } catch (e) {}
  var bank = selesai.filter(function (k) { return k.indexOf('bank-') === 0; }).length;
  function selesaiBuku(slug) {
    return selesai.filter(function (k) { return k.indexOf('bank-') !== 0 && (k.indexOf(':') < 0 ? slug === Akun.BUKU_LAMA : k.indexOf(slug + ':') === 0); }).length;
  }

  function rak(a) {
    var punya = Akun.buku(), pesanan = a.daftar_pesanan || [], total = 0, ada = false;
    $all('[data-rak]').forEach(function (r) {
      var slug = r.getAttribute('data-rak'), dijual = r.getAttribute('data-dijual') === '1', p = punya[slug], n = selesaiBuku(slug), soal = Number(r.getAttribute('data-soal'));
      var tunggu = pesanan.some(function (o) { return o.buku === slug; });
      var status = $('[data-rak-status]', r), beli = $('[data-rak-beli]', r), contoh = $('[data-rak-contoh]', r), maju = $('[data-rak-maju]', r);
      total += n;
      if (p) ada = true;
      status.classList.toggle('punya', !dijual || !!p);
      status.textContent = !dijual ? 'Terbuka untuk semua'
        : !p ? (tunggu ? 'Menunggu pemeriksaan pembayaran' : 'Belum dimiliki')
        : a.pengelola ? 'Terbuka penuh (pengelola)'
        : 'Kelas ' + p.kelas + (p.kelas === 1 ? ', dengan penyelesaian' : ', tanpa penyelesaian') + (p.sampai ? ', sampai ' + tanggal(p.sampai) : '');
      $('[data-rak-buka]', r).hidden = dijual && !p;
      beli.hidden = !dijual || !!p && p.kelas === 1;
      beli.textContent = p ? 'Naik ke Kelas 1' : 'Lihat keanggotaan';
      beli.classList.toggle('btn-ghost', !!p);
      if (contoh) contoh.hidden = !!p;
      maju.hidden = !n;
      $('.kl-bar > span', maju).style.width = Math.min(100, 100 * n / soal) + '%';
      $('.muted', maju).textContent = angka(n) + ' dari ' + angka(soal) + ' soal selesai';
    });
    tulis('[data-ak-buku]', angka(total));
    var tanda = $('[data-ak-tanda]');
    if (tanda) { tanda.hidden = !ada; tulis('[data-ak-id]', a.id || ''); }
  }
  function pesanan(a) {
    var kotak = $('[data-ak-pesanan]');
    kotak.replaceChildren.apply(kotak, (a.daftar_pesanan || []).map(function (o) {
      var h3 = $('[data-rak="' + o.buku + '"] h3');
      return teks('p', 'Pesanan nomor ' + o.no + ' (' + (h3 ? h3.textContent : o.buku) + ', Kelas ' + o.kelas + ', Rp' + angka(o.harga) + ') menunggu pemeriksaan pembayaran.', 'beli-sudah');
    }));
  }
  function tampil() {
    var a = Akun.get();
    $all('[data-akun-in]').forEach(function (x) { x.hidden = !a; });
    $all('[data-akun-out]').forEach(function (x) { x.hidden = !!a; });
    if (!a) return;
    var nama = String(a.nama || a.u || 'Akun').trim();
    tulis('[data-ak-nama]', nama);
    tulis('[data-ak-inisial]', nama.split(/\s+/).slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase());
    tulis('[data-ak-ket]', [window.PBFokus.namaPeran(a.peran), a.sekolah, a.provinsi, a.email].filter(Boolean).join(' · '));
    $all('[data-pengelola]').forEach(function (x) { x.hidden = !a.pengelola; });
    $all('[data-anggota]').forEach(function (x) { x.hidden = !a.server; });
    tulis('[data-ak-bank]', angka(bank));
    rak(a); pesanan(a);
  }
  function isiForm() {
    var a = Akun.get(), f = $('[data-profil]');
    if (f && a && a.server) ['nama', 'peran', 'sekolah', 'provinsi', 'wa'].forEach(function (n) { if (a[n]) f.elements[n].value = n === 'peran' ? window.PBFokus.namaPeran(a[n]) : a[n]; });
  }
  function riwayat() {
    var a = Akun.get(), kotak = $('[data-ak-riwayat]');
    if (!S || !kotak || !a || !a.server) return;
    S.rpc('kontes_riwayat').then(function (d) {
      $('[data-ak-kontes-kotak]').hidden = false;
      tulis('[data-ak-kontes]', angka(d.length));
      kotak.hidden = !d.length;
      $('ul', kotak).replaceChildren.apply($('ul', kotak), d.map(function (k) {
        var li = document.createElement('li'), l = teks('a', k.nama);
        l.href = k.asal === 'kelola' ? 'kontes/ikut/index.html?k=' + encodeURIComponent(k.slug) : 'kontes/' + encodeURIComponent(k.slug) + '/index.html';
        li.append(l, teks('span', tanggal(k.mulai), 'muted'), teks('strong', k.nilai == null ? 'Hasil keluar ' + tanggal(k.hasil) : 'Nilai ' + angka(k.nilai) + ' dari ' + angka(k.maks)));
        if (k.kode) { var c = teks('a', 'Sertifikat'); c.href = 'sertifikat.html?kode=' + encodeURIComponent(k.kode); li.append(c); }
        return li;
      }));
    }).catch(function () {}); // the rest of the page does not need it
  }

  // correctors of a contest get the way to their marking queue
  function korektor() {
    var a = Akun.get(), b = $('[data-korektor]');
    if (S && b && a && a.server) S.rpc('kontes_periksa').then(function (d) { b.hidden = !d.length; }, function () {});
  }

  tampil(); isiForm(); riwayat(); korektor();
  Akun.segar.then(tampil);
  document.addEventListener('pb-akun', tampil);
})();

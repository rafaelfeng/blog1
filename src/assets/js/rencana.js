// The levels and weeks of Langkah demi Langkah (rencana/): progress per week and following the weekly
// schedule. Record: belajar.js. Who may open which week: langkah.js. A session itself: sesi.js.
(function () {
  'use strict';
  var B = window.PBBelajar, H = window.PBHitung, L = window.PBLangkah;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var isi = JSON.parse($('[data-rencana-isi]').textContent);
  function ids(r) { return r.minggu.map(function (m) { return m.soal; }); }
  function tanggal(h) { return new Date(h + 'T12:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long' }); }

  // the plan of the reader's own level stands first
  function fokus() {
    var j = window.PBFokus && window.PBFokus.get().j, daftar = $('.rc-daftar');
    if (!daftar) return;
    $all('.fokus-tanda', daftar).forEach(function (x) { x.remove(); });
    isi.slice().sort(function (a, b) { return (b.jenjang === j) - (a.jenjang === j); }).forEach(function (r) {
      var k = $('.rc-kartu[data-rencana="' + r.id + '"]');
      daftar.appendChild(k);
      if (r.jenjang === j) { var t = document.createElement('span'); t.className = 'fokus-tanda'; t.textContent = 'Jenjangmu'; k.insertBefore(t, k.firstChild); }
    });
  }
  fokus();
  document.addEventListener('pb-fokus', fokus);

  function lukis() {
    var boleh = !!(L.simpanan() || {}).boleh, atur = B ? B.atur() : {}, semua = B ? B.semua() : {};
    isi.forEach(function (r) {
      var kotak = $('[data-rencana="' + r.id + '"]'), ikut = atur.rencana === r.id;
      var p = H.posisi(ids(r), semua, ikut ? atur.mulai : null, H.tgl(new Date()));
      $all('[data-tangga="' + r.id + '"] li').forEach(function (li, i) {
        li.classList.toggle('is-kunci', !r.minggu[i].buka && !boleh);
        li.classList.toggle('is-kini', !!B && !p.tamat && i === p.minggu && (ikut || p.selesai > 0));
        li.style.setProperty('--isi', 100 * p.per[i] / r.minggu[i].soal.length + '%');
      });
      if (B) {
        var maju = $('[data-rc-maju]', kotak);
        maju.hidden = !ikut && !p.selesai;
        $('.kl-bar > span', maju).style.width = 100 * p.selesai / p.total + '%';
        maju.lastElementChild.textContent = p.selesai + ' dari ' + p.total + ' soal selesai';
        kotak.classList.toggle('ikut', ikut);
      }
      var buka = $('[data-rc-buka]', kotak);
      if (buka) { if (ikut) buka.textContent = 'Lanjutkan minggu ' + (p.minggu + 1); return; }

      // the page of one level
      $all('[data-minggu]').forEach(function (d) {
        var i = Number(d.getAttribute('data-minggu')), n = p.per[i], m = r.minggu[i].soal.length, kunci = !r.minggu[i].buka && !boleh;
        d.classList.toggle('selesai', n === m);
        d.classList.toggle('is-kunci', kunci);
        $('[data-rc-tanda]', d).textContent = n === m ? 'Selesai' : n ? n + ' dari ' + m : kunci ? 'Premium' : boleh ? 'Terbuka' : 'Gratis';
      });
      if (!B) return;
      $('[data-rc-tamu]').hidden = true;
      $('[data-rc-anggota]').hidden = false;
      var mulai = $('[data-rc-ikut]'), lanjut = $('[data-rc-lanjut]');
      mulai.hidden = ikut;
      if (atur.rencana) mulai.textContent = 'Ganti jadwal mingguanku ke ' + r.jenjang;
      lanjut.hidden = p.tamat;
      lanjut.href = 'sesi.html#' + r.id + '-' + (p.minggu + 1);
      lanjut.textContent = (p.selesai ? 'Lanjutkan minggu ' : 'Mulai minggu ') + (p.minggu + 1);
      $('[data-rc-ulang]').hidden = $('[data-rc-henti]').hidden = !ikut;
      if (ikut) {
        $('[data-rc-ket]').textContent = p.tamat ? 'Semua soalnya selesai. Hebat! Lanjut ke jenjang berikutnya, atau racik latihanmu sendiri.'
          : 'Dimulai ' + tanggal(atur.mulai) + '. Menurut jadwal sekarang minggu ' + (p.jadwal + 1) + (p.minggu < p.jadwal ? ', kamu masih di minggu ' + (p.minggu + 1) + '. Tidak apa-apa, lanjutkan dari sana.' : p.minggu > p.jadwal ? ', kamu sudah di minggu ' + (p.minggu + 1) + '.' : '.');
      }
    });
  }
  // links from before the sessions: rencana/sd.html#minggu-3
  var lama = /^#minggu-(\d+)$/.exec(location.hash);
  if (lama && $('[data-minggu]')) $('#minggu-' + lama[1]) && $('#minggu-' + lama[1]).scrollIntoView();
  var ikuti = $('[data-rc-ikut]');
  if (ikuti && B) {
    var id = isi[0].id;
    ikuti.addEventListener('click', function () { B.ubahAtur({ rencana: id, mulai: H.tgl(new Date()) }); });
    $('[data-rc-ulang]').addEventListener('click', function () { B.ubahAtur({ mulai: H.tgl(new Date()) }); });
    $('[data-rc-henti]').addEventListener('click', function () { B.ubahAtur({ rencana: '', mulai: null }); $('[data-rc-ket]').textContent = 'Kamu tidak lagi mengikuti jadwal ini. Soal yang sudah selesai tetap tercatat.'; });
  }
  lukis();
  document.addEventListener('pb-belajar', lukis);
  document.addEventListener('pb-langkah', lukis);
})();

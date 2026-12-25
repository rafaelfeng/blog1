// The dashboard (belajar.html). All numbers come from the member's own record (belajar.js) and
// the rules in belajar-hitung.js; the problems from bank/daftar.json (daftar.js).
(function () {
  'use strict';
  var B = window.PBBelajar, H = window.PBHitung, D = window.PBDaftar;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  if (!B) { $('[data-bj-tamu]').hidden = false; return; }
  $('[data-bj-isi]').hidden = false;
  var N = JSON.parse($('[data-bj-nama]').textContent), items = null, gagalMuat = false;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function angka(n) { return Number(n).toLocaleString('id-ID'); }
  function tulis(s, t) { $(s).textContent = t; }
  function kini() { return H.tgl(new Date()); }

  // SD, SMP or SMA: the focus of the whole site (fokus-awal.js), else the plan's
  function jenjang() {
    var r = rencanaku();
    return window.PBFokus.get().j || (r ? r.jenjang : 'SMA');
  }
  function rencanaku() { var id = B.atur().rencana; return N.rencana.filter(function (r) { return r.id === id; })[0] || null; }
  function posisi(r) { return H.posisi(r.minggu.map(function (m) { return m.soal; }), B.semua(), B.atur().mulai, kini()); }

  var STATUS = { ok: 'Tersimpan di akunmu', tunggu: 'Menyimpan…', luring: 'Belum terhubung. Kemajuanmu aman di perangkat ini dan dikirim begitu ada koneksi.', lama: 'Tersimpan di perangkat ini. Penyimpanan di akun belum aktif.', lokal: 'Akun ini menyimpan kemajuan di perangkat ini saja.' };

  // ---------------------------------------------------------------- the top
  function atas() {
    var hari = B.hari(), r = H.runtut(hari, kini()), t = B.atur().target;
    tulis('[data-bj-halo]', 'Halo, ' + window.PBAkun.label());
    tulis('[data-bj-status]', STATUS[B.status()]);
    var selesai = Object.keys(B.semua()).filter(function (k) { return B.semua()[k].d; }).length;
    tulis('[data-bj-kalimat]', !selesai && !r.aktif ? 'Kerjakan satu soal di bawah ini, lalu pilih bagaimana hasilnya. Dasbor ini terisi dari situ.'
      : angka(selesai) + ' soal selesai. ' + (r.hariIni >= t ? 'Target hari ini tercapai.' : r.hariIni ? 'Kurang ' + (t - r.hariIni) + ' soal lagi untuk target hari ini.' : r.sekarang ? 'Kerjakan satu soal hari ini supaya hitungan harimu tidak terputus.' : 'Mulai lagi hari ini dengan satu soal.'));
    tulis('[data-bj-runtut]', angka(r.sekarang));
    tulis('[data-bj-terpanjang]', r.terpanjang > r.sekarang ? 'Terpanjang ' + angka(r.terpanjang) + ' hari' : r.sekarang > 1 ? 'Ini yang terpanjang sejauh ini' : 'Satu soal sehari sudah cukup');
    tulis('[data-bj-hari]', angka(r.hariIni));
    tulis('[data-bj-dari]', ' dari ' + t + ' soal');
    $('[data-bj-hari-bar]').style.width = Math.min(100, 100 * r.hariIni / t) + '%';
    var pilih = $('[data-bj-target]');
    if (document.activeElement !== pilih) pilih.value = String(t);
  }
  function kotakRencana() {
    var k = $('[data-bj-rencana]'), r = rencanaku();
    if (!r) {
      k.innerHTML = '<p>Pilih jenjangmu dan kerjakan enam soal setiap minggu, dengan langkah dan alasannya.</p><p><a class="btn btn-ghost" href="rencana/index.html">Pilih jenjang</a></p>';
      return;
    }
    var p = posisi(r), m = r.minggu[p.minggu], n = p.per[p.minggu], kunci = !terbuka(m);
    k.innerHTML = p.tamat ? '<p><strong>' + esc(r.jenjang) + ' selesai</strong></p><p>Semua ' + p.total + ' soal sudah kamu kerjakan.</p><p><a class="btn btn-ghost" href="rencana/index.html">Pilih jenjang lain</a></p>'
      : '<p class="bj-minggu"><strong>Minggu ' + (p.minggu + 1) + ': ' + esc(m.judul) + '</strong><span class="muted">' + esc(r.jenjang) + ', ' + n + ' dari ' + m.soal.length + ' soal minggu ini' + (p.minggu < p.jadwal ? ', jadwalnya minggu ' + (p.jadwal + 1) : '') + '</span></p>' +
        '<span class="kl-bar" aria-hidden="true"><span style="width:' + 100 * n / m.soal.length + '%"></span></span>' + (kunci ? '<p class="muted">Minggu ini termasuk Premium.</p>' : '') + '<p><a class="btn' + (kunci ? ' btn-ghost' : '') + '" href="rencana/sesi.html#' + esc(r.id) + '-' + (p.minggu + 1) + '">' + (kunci ? 'Lihat cara membukanya' : 'Lanjutkan') + '</a></p>';
  }
  // the free weeks, and every week with access (langkah.js)
  function terbuka(m) { return !!m.buka || !!(window.PBLangkah.simpanan() || {}).boleh; }
  document.addEventListener('pb-langkah', function () { if (B) { kotakRencana(); saran(); } });

  // ---------------------------------------------------------------- calendar: weeks from left to right
  var kolomLama = 0;
  function kalender() {
    var kotak = $('[data-bj-kal]'), hari = B.hari(), t = B.atur().target, akhir = kini();
    var kolom = Math.max(8, Math.min(53, Math.floor((kotak.clientWidth - 30) / 17)));
    kolomLama = kotak.clientWidth;
    var hariKe = (new Date(akhir + 'T12:00:00Z').getUTCDay() + 6) % 7; // Monday = 0
    var awal = H.geser(akhir, -(kolom - 1) * 7 - hariKe), html = '', bulan = '', aktif = 0, jumlah = 0, lama = '';
    for (var w = 0; w < kolom; w++) {
      var senin = H.geser(awal, w * 7), nama = new Date(senin + 'T12:00:00Z').toLocaleDateString('id-ID', { month: 'short', timeZone: 'UTC' });
      // no name in the last columns, where it would not fit
      // a month that starts in the second column would run into the label of the first
      if (nama !== lama && w === 1) bulan = '';
      if (nama !== lama && w < kolom - 1) bulan += '<span style="grid-column:' + (w + 2) + ' / span 3">' + nama + '</span>';
      lama = nama;
      for (var d = 0; d < 7; d++) {
        var h = H.geser(senin, d);
        if (h > akhir) continue;
        var n = hari[h] || 0;
        if (n) { aktif++; jumlah += n; }
        html += '<button type="button" tabindex="-1" data-h="' + h + '" data-n="' + (!n ? 0 : n >= t * 2 ? 4 : n >= t ? 3 : n * 2 >= t ? 2 : 1) + '" style="grid-area:' + (d + 2) + '/' + (w + 2) + '"' + (h === akhir ? ' class="kini"' : '') + '></button>';
      }
    }
    kotak.style.setProperty('--kolom', kolom);
    kotak.setAttribute('role', 'img');
    kotak.setAttribute('aria-label', aktif + ' hari latihan dan ' + jumlah + ' soal dalam ' + kolom + ' minggu terakhir');
    kotak.innerHTML = bulan + '<span class="h" style="grid-area:2/1">Sen</span><span class="h" style="grid-area:4/1">Rab</span><span class="h" style="grid-area:6/1">Jum</span>' + html;
    ringkasKal = aktif + ' hari, ' + jumlah + ' soal dalam ' + kolom + ' minggu terakhir';
    tulis('[data-bj-kal-ket]', ringkasKal);
  }
  var ringkasKal = '';
  function sel(ev) {
    var b = ev.target.closest('[data-h]');
    if (!b) return;
    var h = b.getAttribute('data-h'), n = B.hari()[h] || 0;
    tulis('[data-bj-kal-ket]', new Date(h + 'T12:00:00Z').toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }) + ': ' + (n ? n + ' soal' : 'tidak ada latihan'));
  }
  $('[data-bj-kal]').addEventListener('mouseover', sel);
  $('[data-bj-kal]').addEventListener('click', sel);
  $('[data-bj-kal]').addEventListener('mouseleave', function () { tulis('[data-bj-kal-ket]', ringkasKal); });
  window.addEventListener('resize', function () { if ($('[data-bj-kal]').clientWidth !== kolomLama) kalender(); });

  // ---------------------------------------------------------------- next problems
  var teks = {}, tampil = '';
  function pernyataan(id) {
    if (!teks[id]) teks[id] = fetch('bank/' + encodeURIComponent(id) + '/soal.html').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      // soal.html is written for bank/index.html, one folder down
      .then(function (t) { return t.replace(/(src|href)="\.\.\//g, '$1="'); });
    return teks[id];
  }
  function saran() {
    var ol = $('[data-bj-saran]'), j = jenjang();
    $all('[data-bj-jenjang]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-bj-jenjang') === j)); });
    if (!items) { if (gagalMuat) ol.innerHTML = '<li class="bk-empty">Daftar soal gagal dimuat. Periksa koneksimu, lalu muat ulang halaman ini.</li>'; return; }
    var r = rencanaku(), minggu = r && r.jenjang === j ? r.minggu[posisi(r).minggu] : null;
    var list = H.saran({ soal: B.semua(), items: items, jenjang: j, kini: kini(), rencana: minggu && terbuka(minggu) ? minggu.soal : [], n: 6 });
    var tanda = list.map(function (x) { return x.d.id + x.sebab; }).join();
    if (tanda === tampil) return; // nothing new: leave the page where it is
    tampil = tanda;
    var SEBAB = { ulang: 'Coba lagi', rencana: 'Latihan minggu ini', lemah: 'Perlu diperkuat', baru: 'Jarang kamu latih' };
    ol.innerHTML = list.length ? list.map(function (x) {
      var d = x.d, href = 'bank/' + esc(d.id) + '/index.html';
      return '<li><p class="bj-sebab"><strong>' + SEBAB[x.sebab] + '</strong><span>' + esc(N.t[(d.t || [])[0]] || '') + '</span></p><a class="bj-label" href="' + href + '">' + esc(d.l) + '</a>' +
        '<div class="bj-teks soal-statement protectable" data-teks="' + esc(d.id) + '"><span class="sk sk-line"></span><span class="sk sk-line w80"></span></div>' +
        '<p class="bj-bawah">' + D.stars(d.s, 'Tingkat ' + d.g + ' dari 10') + '<a class="btn btn-ghost" href="' + href + '">Kerjakan</a></p></li>';
    }).join('') : '<li class="bk-empty">Semua soal jenjang ini sudah selesai. Pilih jenjang lain di atas.</li>';
    list.forEach(function (x) {
      var k = $('[data-teks="' + x.d.id + '"]', ol);
      pernyataan(x.d.id).then(function (t) { k.innerHTML = t; if (window.PBTikz && window.PBTikz.render) window.PBTikz.render(k); }, function () { k.textContent = 'Buka soalnya untuk membaca.'; });
    });
  }

  // ---------------------------------------------------------------- topics
  function hasil(x) {
    return [x.sendiri && x.sendiri + ' bisa sendiri', x.dibantu && x.dibantu + ' dengan bantuan', x.belum && x.belum + ' belum bisa'].filter(Boolean).join(', ');
  }
  function topik() {
    var per = H.perTopik(B.semua(), items || [], N.bab), l = H.lemah(per), k = $('[data-bj-lemah]'), j = jenjang();
    if (!items) return;
    var dinilai = Object.keys(per).reduce(function (n, t) { return n + per[t].sendiri + per[t].dibantu + per[t].belum; }, 0);
    k.innerHTML = l.length ? '<ul class="bj-lemah">' + l.slice(0, 4).map(function (x) {
      return '<li><div><strong>' + esc(N.t[x.t] || x.t) + '</strong><span class="muted">' + hasil(x) + '</span></div><a class="btn btn-ghost" href="bank/index.html?t=' + encodeURIComponent(x.t) + '&amp;jj=' + j + '&amp;o=mudah">Latih topik ini</a></li>';
    }).join('') + '</ul>' : '<p class="muted">' + (dinilai >= 10 ? 'Belum ada topik yang tertinggal. Terus nilai hasilmu setelah mengerjakan soal.' : 'Setelah mengerjakan soal, pilih "Bisa sendiri", "Dengan bantuan", atau "Belum bisa". Topik muncul di sini setelah 3 soalnya kamu nilai.') + '</p>';

    var ada = {};
    items.forEach(function (d) { var t = (d.t || [])[0]; if (t && d.jj === j) ada[t] = (ada[t] || 0) + 1; });
    $('[data-bj-topik]').innerHTML = Object.keys(N.b).map(function (b) {
      var ts = Object.keys(N.t).filter(function (t) { return N.tb[t] === b; });
      var sudah = ts.filter(function (t) { return per[t]; }).sort(function (x, y) { return per[y].selesai - per[x].selesai; });
      var belum = ts.filter(function (t) { return !per[t] && ada[t]; });
      var n = sudah.reduce(function (s, t) { return s + per[t].selesai; }, 0);
      return '<section class="bj-kotak"><h3>' + esc(N.b[b]) + '<span>' + angka(n) + ' selesai</span></h3>' +
        (sudah.length ? '<ul>' + sudah.map(function (t) {
          var x = per[t], r = x.sendiri + x.dibantu + x.belum;
          return '<li><a href="bank/index.html?t=' + encodeURIComponent(t) + '">' + esc(N.t[t]) + '</a><span class="bj-n">' + angka(x.selesai) + '</span>' +
            (r ? '<span class="bj-bar" role="img" aria-label="' + hasil(x) + '" title="' + hasil(x) + '">' + [[3, x.sendiri], [2, x.dibantu], [1, x.belum]].filter(function (y) { return y[1]; }).map(function (y) { return '<i class="r' + y[0] + '" style="flex:' + y[1] + '"></i>'; }).join('') + '</span>' : '<span class="bj-bar kosong" title="Belum dinilai"></span>') + '</li>';
        }).join('') + '</ul>' : '') +
        (belum.length ? '<p class="bj-belum"><span class="muted">Belum disentuh:</span> ' + belum.map(function (t) { return '<a href="bank/index.html?t=' + encodeURIComponent(t) + '&amp;jj=' + j + '">' + esc(N.t[t]) + '</a>'; }).join(', ') + '</p>' : '') + '</section>';
    }).join('');
  }

  function semua() { atas(); kotakRencana(); kalender(); if (B.siap() || B.status() !== 'ok') { saran(); topik(); } }
  $('[data-bj-target]').addEventListener('change', function (ev) { B.ubahAtur({ target: Number(ev.target.value) }); });
  $all('[data-bj-jenjang]').forEach(function (b) {
    b.addEventListener('click', function () { window.PBFokus.set(b.getAttribute('data-bj-jenjang')); });
  });
  document.addEventListener('pb-belajar', semua);
  document.addEventListener('pb-fokus', function () { saran(); topik(); });
  semua();
  D.muat('bank/').then(function (d) { items = d; }, function () { gagalMuat = true; }).then(semua);
})();

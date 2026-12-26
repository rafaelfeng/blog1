// The sheet at the top of the front page that turns through what is on: classes and contests
// (sorotan() in scripts/lib/platform-templates.js, looks in depan.css, rules in docs/merek.md).
// The page itself holds one general card for each. With the server real ones take their place: contests
// for everybody, classes for members only, because visitors get no data of a class.
// It turns by itself, but stops for good once the reader chooses a card, waits while it is pointed at,
// focused or out of sight, has a pause button, and stands still for readers who ask for less motion.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else { var P = factory(); document.querySelectorAll('[data-sorotan]').forEach(P.pasang); }
})(this, function () {
  'use strict';
  var HARI = 86400000, JEDA = 7000;

  // ---- what is shown
  // running contests first (the one that closes first), then the next ones within two months; the level
  // of the reader before the others. Practice contests are always open, so they are no event.
  function pilihKontes(D, now, jenjang) {
    function cocok(k) { return !jenjang || !k.jenjang || k.jenjang === jenjang ? 0 : 1; }
    return D.filter(function (k) { return k.jenis !== 'latihan' && k.selesai > now && k.mulai < now + 60 * HARI; })
      .sort(function (a, b) { return cocok(a) - cocok(b) || (a.mulai > now) - (b.mulai > now) || (a.mulai > now ? a.mulai - b.mulai : a.selesai - b.selesai); }).slice(0, 3);
  }
  // classes that take pupils, not switched off by the manager and not the reader's own
  function pilihKelas(D, X, jenjang) {
    function cocok(k) { return !jenjang || !k.jenjang || k.jenjang === jenjang ? 0 : 1; }
    return D.filter(function (k) { return X.buka(k) && k.promo !== false && !k.saya; }).map(function (k, i) { return [cocok(k), i, k]; })
      .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; })
      // packages of one camp share a card
      .filter(function (k, i, L) { return !k.seri || L.findIndex(function (x) { return x.seri === k.seri; }) === i; }).slice(0, 2);
  }
  // one after the other: class, contest, class, contest, contest
  function selang(a, b) { var h = []; for (var i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) h.push(a[i]); if (b[i]) h.push(b[i]); } return h; }
  function kapan(k, now) {
    var jalan = k.mulai <= now, m = Math.max(1, Math.round((jalan ? k.selesai - now : k.mulai - now) / 60000));
    var t = m < 60 ? m + ' menit' : m < 2880 ? Math.round(m / 60) + ' jam' : Math.round(m / 1440) + ' hari';
    return jalan ? 'Sedang berlangsung, ditutup ' + t + ' lagi' : 'Mulai ' + t + ' lagi';
  }

  // ---- the cards
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) { x.setAttribute(k, sifat[k]); });
    [].concat(isi || []).forEach(function (c) { if (c) x.append(c); });
    return x;
  }
  function kartu(o) {
    return el('li', [o.gambar, el('div', [el('p', o.label, { 'class': 'sr-label' }), el('h2', o.judul), o.teks ? el('p', o.teks, { 'class': 'sr-teks' }) : '', el('p', o.fakta, { 'class': 'sr-fakta' }), el('a', o.tombol, { 'class': 'btn', href: o.ke, 'aria-label': o.tombol + ': ' + o.judul })], { 'class': 'sr-isi' })], { 'data-jenis': o.jenis });
  }

  function pasang(kotak) {
    var S = window.PBServer, X = window.PBKelas, Lib = window.KontesLib, daftar = kotak.querySelector('ul'), titik = kotak.querySelector('[data-sr-titik]'), jeda = kotak.querySelector('[data-sr-jeda]');
    var kini = 0, jam = 0, dipilih = false, diam = matchMedia('(prefers-reduced-motion: reduce)').matches, tahan = false, tampak = true;
    var umum = { kelas: daftar.querySelector('[data-jenis="kelas"]'), kontes: daftar.querySelector('[data-jenis="kontes"]') };
    function banyak() { return daftar.children.length; }
    function atur() {
      clearTimeout(jam);
      var jalan = !diam && banyak() > 1;
      jeda.setAttribute('aria-label', diam ? 'Putar otomatis' : 'Hentikan putaran'); jeda.setAttribute('data-diam', diam ? '1' : '0');
      daftar.setAttribute('aria-live', jalan ? 'off' : 'polite');
      kotak.toggleAttribute('data-jalan', jalan && !tahan && tampak && !document.hidden);
      if (jalan && !tahan && tampak && !document.hidden) jam = setTimeout(function () { ke(kini + 1); }, JEDA);
    }
    function ke(n) {
      kini = (n + banyak()) % banyak();
      Array.prototype.forEach.call(daftar.children, function (x, i) { x.toggleAttribute('data-kini', i === kini); x.inert = i !== kini; });
      Array.prototype.forEach.call(titik.children, function (b, i) { if (i === kini) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      atur();
    }
    function pilih(n) { dipilih = true; diam = true; ke(n); }
    function susun(L) {
      daftar.replaceChildren.apply(daftar, L);
      L.forEach(function (x, i) { x.setAttribute('role', 'group'); x.setAttribute('aria-roledescription', 'kartu'); x.setAttribute('aria-label', (i + 1) + ' dari ' + L.length); });
      titik.replaceChildren.apply(titik, L.map(function (x, i) { var b = el('button', null, { type: 'button', 'aria-label': x.querySelector('h2').textContent }); b.addEventListener('click', function () { pilih(i); }); return b; }));
      kotak.querySelector('[data-sr-kendali]').hidden = L.length < 2;
      ke(0);
    }
    jeda.addEventListener('click', function () { diam = !diam; tahan = false; atur(); });
    kotak.querySelector('[data-sr-maju]').addEventListener('click', function () { pilih(kini + 1); });
    kotak.querySelector('[data-sr-mundur]').addEventListener('click', function () { pilih(kini - 1); });
    // only a mouse stays on it; a finger that tapped has left again
    kotak.addEventListener('pointerenter', function (ev) { if (ev.pointerType === 'mouse') { tahan = true; atur(); } });
    kotak.addEventListener('pointerleave', function () { tahan = false; atur(); });
    kotak.addEventListener('focusin', function (ev) { if (ev.target !== jeda && ev.target.matches(':focus-visible')) { tahan = true; atur(); } });
    kotak.addEventListener('focusout', function () { tahan = false; atur(); });
    var x0 = null, y0 = 0;
    daftar.addEventListener('touchstart', function (ev) { x0 = ev.touches[0].clientX; y0 = ev.touches[0].clientY; }, { passive: true });
    daftar.addEventListener('touchend', function (ev) {
      if (x0 === null || banyak() < 2) return;
      var dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0; x0 = null;
      if (Math.abs(dx) > 44 && Math.abs(dx) > 1.5 * Math.abs(dy)) pilih(kini + (dx < 0 ? 1 : -1));
    }, { passive: true });
    document.addEventListener('visibilitychange', atur);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (E) { tampak = E[0].isIntersecting; atur(); }).observe(kotak);
    susun([umum.kelas, umum.kontes].filter(Boolean));
    if (!S) return;

    var jenjang = window.PBFokus && window.PBFokus.get().j, anggota = S.ada();
    var gambarKontes = umum.kontes && umum.kontes.querySelector('.kl-sampul');
    function kartuKontes(k) {
      var g = gambarKontes.cloneNode(true), now = Date.now(), d = new Date(k.mulai), o = { timeZone: 'Asia/Jakarta' };
      g.append(el('p', [el('strong', d.toLocaleString('id-ID', { timeZone: o.timeZone, day: 'numeric' })), d.toLocaleString('id-ID', { timeZone: o.timeZone, month: 'long' })], { 'class': 'sr-tanggal' }));
      return kartu({ jenis: 'kontes', gambar: g, label: ['Kontes', k.jenjang].filter(Boolean).join(' '), judul: k.nama, teks: X.ringkas(k.deskripsi, 110) || (k.penyelenggara ? 'Oleh ' + k.penyelenggara : ''),
        fakta: [kapan(k, now), Lib.lama(k.durasi), Lib.jumlahSoal(k)].filter(Boolean).join(' · '), tombol: k.mulai <= now ? 'Buka kontes' : 'Lihat dan daftar', ke: 'kontes/ikut/index.html?k=' + encodeURIComponent(k.slug) });
    }
    function kartuKelas(k, semua) {
      var sisa = X.sisa(k), P = X.paket(semua, k).filter(X.buka), banyak = P.length > 1, murah = P[P.length - 1];
      return kartu({ jenis: 'kelas', gambar: X.sampul(k), label: ['Kelas', k.jenjang].filter(Boolean).join(' '), judul: banyak ? k.seri : k.nama, teks: k.promo_teks || X.ringkas(k.ket, 110),
        fakta: [banyak ? P.length + ' paket, mulai ' + X.harga(murah) : X.harga(k), X.hemat(k), X.jadwal(k), sisa <= 5 ? 'Sisa ' + sisa + ' tempat' : X.mulai(k)].filter(Boolean).join(' · '), tombol: banyak ? 'Lihat paketnya' : 'Lihat kelas ini', ke: 'kursus/kelas.html?k=' + encodeURIComponent(k.slug) });
    }
    function tanya(f, a, o) { return S.rpc(f, a, o).catch(function () { return null; }); }
    Promise.all([umum.kontes ? tanya('kontes_daftar', {}, { tamu: true }) : null, anggota && umum.kelas ? tanya('kursus_daftar', {}) : null]).then(function (r) {
      if (dipilih || kotak.contains(document.activeElement)) return; // never change a card under the reader's hand
      var T = r[0] ? pilihKontes(r[0], Date.now(), jenjang).map(kartuKontes) : [], K = r[1] ? pilihKelas(r[1], X, jenjang).map(function (k) { return kartuKelas(k, r[1]); }) : [];
      if (!T.length && !K.length) return;
      var murid = r[1] && r[1].some(function (k) { return k.saya === 'aktif'; });
      if (!K.length && umum.kelas && !(murid && T.length)) K = [umum.kelas]; // a pupil needs no invitation to the classes
      if (!T.length && umum.kontes) T = [umum.kontes];
      susun(selang(K, T));
    });
  }
  return { pilihKontes: pilihKontes, pilihKelas: pilihKelas, selang: selang, kapan: kapan, pasang: pasang };
});

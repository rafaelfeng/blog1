// Movement of the pages. Rules:
// - everything is visible without this file; only parts still below the screen are held back, so nothing
//   flashes and nothing moves the layout (only transform, opacity and clip-path are used, in gerak.css);
// - each part moves once; nothing moves for readers who ask for reduced motion.
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(); else factory().mulai();
})(this, function () {
  'use strict';
  // "5.406" on its way up: same number of characters at the end, thousands with a dot
  function angka(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '.'); }
  function langkah(akhir, u) { return angka(akhir * (1 - Math.pow(1 - Math.max(0, Math.min(1, u)), 4))); }

  // what comes in when it is scrolled into sight: groups come one after the other
  var MASUK = 'main h2, .ld-sheet, .ld-jenjang > li, .ld-kontes > li, .ld-bidang, .ko-isi > li, .ko-temu dl > div, .ld-kegiatan > section, .ld-buku-inner > *, .ku-daftar > li, .kl-list > li, .chapter-card, .fp-part, .fp-feature, .fp-steps > li, .beli-card, .harian-card, .rc-kartu > *, .kt-kartu';
  var HANYA = '.kl-tahun, .ld-derajat, .ld-bidang ul'; // their own movement: bars grow, angles open

  function hitung(el) {
    var akhir = Number(el.textContent.replace(/\./g, '')), t0 = 0;
    if (!akhir) return;
    el.style.display = 'inline-block'; el.style.minWidth = el.offsetWidth + 'px'; // the text beside it stays still
    requestAnimationFrame(function satu(t) {
      t0 = t0 || t; var u = (t - t0) / 1400;
      el.textContent = langkah(akhir, u);
      if (u < 1) requestAnimationFrame(satu);
    });
  }

  function mulai() {
    var d = document, semua = function (s) { return Array.prototype.slice.call(d.querySelectorAll(s)); };
    if (!('IntersectionObserver' in window)) return;
    // contents of a chapter: mark the part being read
    var isi = {}; semua('.materi-toc a[href^="#"]').forEach(function (a) { isi[a.getAttribute('href').slice(1)] = a; });
    if (Object.keys(isi).length) {
      var baca = function () {
        var kini = null;
        Object.keys(isi).forEach(function (id) { var h = d.getElementById(id); if (h && h.getBoundingClientRect().top < 160) kini = isi[id]; });
        Object.keys(isi).forEach(function (id) { if (isi[id] === kini) isi[id].setAttribute('aria-current', 'true'); else isi[id].removeAttribute('aria-current'); });
      }, antre = 0;
      addEventListener('scroll', function () { if (!antre) antre = requestAnimationFrame(function () { antre = 0; baca(); }); }, { passive: true });
      baca();
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var io = new IntersectionObserver(function (es) {
      var n = 0;
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var x = e.target; io.unobserve(x);
        if (x.hasAttribute('data-naik')) { hitung(x); return; }
        if (x.matches(HANYA)) { x.classList.add('gr-jalan'); x.classList.remove('gr-tunggu'); return; }
        x.style.transitionDelay = Math.min(n++, 7) * 60 + 'ms';
        x.classList.add('gr-datang'); x.classList.remove('gr-tunggu');
        setTimeout(function () { x.classList.remove('gr-datang'); x.style.transitionDelay = ''; }, 1200);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    var bawah = innerHeight;
    // measure first, change afterwards: one layout for the whole page
    semua(MASUK).filter(function (x) { return !x.closest('[data-bank], .materi') && !(x.parentElement && x.parentElement.closest(MASUK)) && x.getBoundingClientRect().top > bawah; })
      .forEach(function (x) { x.classList.add('gr-tunggu'); io.observe(x); });
    semua(HANYA).forEach(function (x) { x.classList.add('gr-tunggu'); io.observe(x); });
    semua('[data-naik]').forEach(function (x) { io.observe(x); });
    // a part that is searched, linked to or printed must never stay hidden
    var lepas = function () { semua('.gr-tunggu').forEach(function (x) { x.classList.remove('gr-tunggu'); }); };
    addEventListener('beforeprint', lepas);
  }
  return { angka: angka, langkah: langkah, mulai: mulai };
});

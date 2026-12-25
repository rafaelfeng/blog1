// The error screen of the whole site: a wrong address, no connection, a page that failed, the time
// limit of visitors, a page for other accounts. One file draws them all, with its own look, so it
// works on print pages too (they have no site stylesheet) and inside 404.html, which loads nothing.
//   PBGalat.layar({ jenis, judul, isi, aksi })   takes the place of the contents of the page
//   PBGalat.html({ ... })                        the same as text; the build writes 404.html with it
// jenis: hilang (404), putus (no connection), rusak (failed), waktu (time is over), kunci (no access)
// aksi: [{ teks, ke }] with an address, or [{ teks, klik }] with a function; the first is the main one
(function () {
  'use strict';
  function e(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---- drawings: every one is an angle, like the logo
  function titik(r, d) { var t = d * Math.PI / 180; return (150 + r * Math.cos(t)).toFixed(1) + ' ' + (150 - r * Math.sin(t)).toFixed(1); }
  function garis(d, r) { return '<path class="k" d="M150 150L' + titik(r || 112, d) + '"/>'; }
  function juring(a, b, r) { return '<path class="j" d="M150 150L' + titik(r, a) + 'A' + r + ' ' + r + ' 0 ' + (b - a > 180 ? 1 : 0) + ' 0 ' + titik(r, b) + 'Z"/>'; }
  function spiral(a, b, r1, r2) { var d = '', i, n = 90; for (i = 0; i <= n; i++) d += (i ? 'L' : 'M') + titik(r1 + (r2 - r1) * i / n, a + (b - a) * i / n); return '<path class="s" d="' + d + '"/>'; }
  function busur(r) { var d = '', i; for (i = 0; i < 72; i++) d += 'M' + titik(r, i * 5) + 'L' + titik(r + (i % 6 ? 5 : 11), i * 5); return '<path class="u" d="' + d + '"/>'; }
  function teks(x, y, t, k) { return '<text x="' + x + '" y="' + y + '"' + (k ? ' class="' + k + '"' : '') + '>' + t + '</text>'; }
  var P = '<circle class="p" cx="150" cy="150" r="9"/>';
  var GAMBAR = {
    // a whole turn and 44 degrees more
    hilang: busur(124) + juring(0, 44, 100) + spiral(0, 404, 38, 74) + garis(0) + garis(44) + P + teks(92, 226, '404°'),
    // the two legs do not meet
    putus: busur(124) + '<path class="s t" d="M' + titik(62, 8) + 'A62 62 0 0 0 ' + titik(62, 112) + '"/><path class="k" d="M' + titik(40, 0) + 'L' + titik(112, 0) + 'M' + titik(40, 120) + 'L' + titik(112, 120) + '"/><circle class="p t" cx="150" cy="150" r="9"/>' + teks(150, 218, '? °'),
    rusak: busur(124) + juring(0, 60, 88) + '<path class="k" d="M150 150L262 150M150 150L' + titik(52, 60) + 'L' + titik(70, 78) + 'L' + titik(76, 48) + 'L' + titik(112, 60) + '"/>' + P + teks(104, 218, '≠ 60°'),
    // the hand went all the way round
    waktu: busur(124) + juring(96, 449, 104) + garis(90, 100) + garis(96, 72) + P,
    kunci: busur(124) + '<path class="j" d="M150 58L92 158H208Z"/><path class="k" d="M88 214V158H212V214ZM112 158V120A38 38 0 0 1 188 120V158"/><circle class="p" cx="150" cy="182" r="8"/><path class="k tipis" d="M150 184V198"/>',
  };

  var BAWAAN = {
    hilang: ['Halaman tidak ditemukan', '404° adalah satu putaran penuh lebih 44°. Kamu sudah berkeliling, tetapi halaman ini memang tidak ada. Alamatnya mungkin berubah atau salah ketik.'],
    putus: ['Kamu sedang tidak terhubung', 'Halaman ini belum bisa diambil. Periksa koneksi internetmu. Begitu tersambung lagi, halaman ini terbuka sendiri.'],
    rusak: ['Halaman ini belum bisa dibuka', 'Maaf, ada yang macet di pihak kami. Pekerjaan yang sudah tersimpan tidak hilang. Coba lagi sebentar lagi, ya.'],
    waktu: ['Waktu melihat tanpa akun sudah habis', ''],
    kunci: ['Halaman ini bukan untuk akunmu', ''],
  };

  var GAYA = '.galat{--g1:#2340D6;--g2:#101B52;--gk:#fff;--gt:#121A3E;--gt2:#3B4570;--gg:#D9E1F7;--gb:#F7F9FF;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);width:100%;max-width:1000px;margin:clamp(24px,6vh,72px) auto;overflow:hidden;border:1px solid var(--gg);border-radius:28px;background:radial-gradient(120% 90% at 0 0,rgba(35,64,214,.07),transparent 60%),var(--gk);color:var(--gt);box-shadow:0 2px 4px rgba(18,26,62,.04),0 40px 80px -48px rgba(18,26,62,.55);font:400 17px/1.6 "Plus Jakarta Sans","Jakarta Pengganti",system-ui,-apple-system,"Segoe UI",Arial,sans-serif;text-align:left}'
    + '.galat *{box-sizing:border-box}.galat-isi{display:flex;flex-direction:column;justify-content:center;padding:clamp(28px,5vw,60px)}'
    + '.galat h1{margin:0 0 14px;color:var(--gt);font-family:inherit;font-weight:800;font-size:clamp(1.8rem,4.2vw,2.75rem);line-height:1.1;letter-spacing:-.035em;text-wrap:balance}.galat h1:focus{outline:none}'
    + '.galat p{margin:0;max-width:34em;color:var(--gt2)}.galat .galat-aksi{display:flex;flex-wrap:wrap;gap:10px;margin-top:26px}'
    + '.galat :is(.galat-aksi a,button){display:inline-block;min-height:46px;padding:11px 20px;border:1.5px solid var(--g1);border-radius:12px;background:transparent;color:var(--gl,var(--g1));font-family:inherit;font-weight:700;font-size:1rem;line-height:1.35;text-decoration:none;cursor:pointer}'
    + '.galat .galat-aksi>:first-child,.galat form button{border-color:transparent;background:linear-gradient(180deg,#3A57EA,#2340D6 60%,#1D36BC);background-origin:border-box;color:#fff;box-shadow:inset 0 1px rgba(255,255,255,.28),0 12px 22px -14px rgba(35,64,214,.9)}'
    + '.galat .galat-aksi>:first-child:hover,.galat form button:hover{background:#162C9E;color:#fff}.galat .galat-aksi>:not(:first-child):hover{background:rgba(35,64,214,.09)}'
    + '.galat :is(a,button,input):focus-visible{outline:3px solid #FFCF33;outline-offset:2px}'
    + '.galat form{display:flex;gap:8px;margin-top:26px;max-width:30em}.galat input{flex:1;min-width:0;min-height:46px;padding:9px 14px;border:1.5px solid #97A3CC;border-radius:12px;background:var(--gk);color:var(--gt);font:inherit}'
    + '.galat-gambar{display:grid;place-items:center;min-height:320px;padding:28px;background:radial-gradient(60% 55% at 72% 24%,rgba(92,120,255,.55),transparent 70%),radial-gradient(70% 60% at 12% 100%,rgba(255,207,51,.2),transparent 70%),linear-gradient(rgba(170,188,255,.08) 1px,transparent 1px) 0 0/26px 26px,linear-gradient(90deg,rgba(170,188,255,.08) 1px,transparent 1px) 0 0/26px 26px,linear-gradient(150deg,#1B2C86,#101B52 55%,#0A1238)}'
    + '.galat svg{display:block;width:100%;max-width:330px;height:auto;overflow:visible}.galat .j{fill:url(#g-kuning)}.galat .k,.galat .s,.galat .u{fill:none;stroke-linecap:round;stroke-linejoin:round}'
    + '.galat .k{stroke:#fff;stroke-width:11}.galat .k.tipis{stroke-width:6}.galat .s{stroke:#8FA4FF;stroke-width:4}.galat .t{stroke-dasharray:2 11}.galat .u{stroke:rgba(200,212,255,.38);stroke-width:1.6}'
    + '.galat .p{fill:#FFCF33;stroke:#101B52;stroke-width:4}.galat .p.t{fill:none;stroke:#8FA4FF;stroke-dasharray:3 6}.galat text{fill:#fff;font:800 34px "Plus Jakarta Sans",system-ui,Arial,sans-serif;letter-spacing:-.03em;text-anchor:middle}'
    + '.galat[data-gelap]{--gk:#181E43;--gt:#EEF1FF;--gt2:#C5CCEC;--gg:#333C6E;--gb:#0E1330;--gl:#C6D0FF}.galat[data-gelap=papan]{--gk:#1C3329;--gt:#F3F7EE;--gt2:#CFDDD2;--gg:#38574A;--gb:#12241C;--gl:#FFEBB0}'
    + '.galat-halaman{display:flex;flex-direction:column;min-height:100vh;margin:0;padding:20px clamp(16px,4vw,40px);box-sizing:border-box;background:radial-gradient(50% 420px at 85% 0,rgba(35,64,214,.13),transparent),radial-gradient(40% 360px at 0 0,rgba(255,207,51,.16),transparent),linear-gradient(#E3E9FB 1px,transparent 1px) 0 0/26px 26px,linear-gradient(90deg,#E3E9FB 1px,transparent 1px) 0 0/26px 26px,#F7F9FF}'
    + '.galat-halaman:has([data-gelap]){background:radial-gradient(50% 420px at 85% 0,rgba(110,135,255,.18),transparent),#0E1330}.galat-halaman:has([data-gelap=papan]){background:#12241C}'
    + '.galat-merek{display:inline-flex;align-items:center;gap:11px;align-self:flex-start;color:#121A3E;font:800 1.12rem/1.1 "Plus Jakarta Sans",system-ui,Arial,sans-serif;letter-spacing:-.025em;text-decoration:none}.galat-merek svg{width:40px;height:40px}.galat-halaman:has([data-gelap]) .galat-merek{color:#fff}.galat-halaman>.galat{margin-block:auto}'
    + '@media(max-width:760px){.galat{grid-template-columns:1fr;margin-block:20px;border-radius:22px}.galat-gambar{order:-1;min-height:0;padding:18px}.galat svg{max-width:210px}.galat-isi{padding:26px 22px 30px}}'
    + '@media(prefers-reduced-motion:no-preference){.galat .s:not(.t){stroke-dasharray:620;animation:g-putar 1.5s cubic-bezier(.3,.7,.2,1) backwards}.galat .j{transform-origin:150px 150px;animation:g-buka .6s .5s cubic-bezier(.2,.7,.2,1) backwards}@keyframes g-putar{from{stroke-dashoffset:620}}@keyframes g-buka{from{transform:scale(0)}}}'
    + '@media print{.galat{display:none}}';

  function tombol(a, i) { return a.ke ? '<a href="' + e(a.ke) + '"' + (a.id ? ' id="' + e(a.id) + '"' : '') + '>' + e(a.teks) + '</a>' : '<button type="button" data-g="' + i + '">' + e(a.teks) + '</button>'; }
  // cari: { ke, isi }: a field to search the problems
  function html(o) {
    var b = BAWAAN[o.jenis] || BAWAAN.rusak, isi = o.isi == null ? b[1] : o.isi;
    return '<section class="galat" data-jenis="' + e(o.jenis) + '"' + (o.gelap ? ' data-gelap="' + e(o.gelap) + '"' : '') + ' aria-labelledby="galat-judul"><div class="galat-isi"><h1 id="galat-judul" tabindex="-1">' + e(o.judul || b[0]) + '</h1><p>' + e(isi) + '</p>'
      + (o.cari ? '<form action="' + e(o.cari) + '" method="get" role="search"><input type="search" name="q" placeholder="Cari soal, topik, atau kompetisi" aria-label="Cari soal"><button type="submit">Cari</button></form>' : '')
      + (o.aksi && o.aksi.length ? '<div class="galat-aksi">' + o.aksi.map(tombol).join('') + '</div>' : '')
      + '</div><div class="galat-gambar" aria-hidden="true"><svg viewBox="0 0 300 300"><defs><linearGradient id="g-kuning" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#FFE48A"/><stop offset="1" stop-color="#F5B400"/></linearGradient></defs>' + (GAMBAR[o.jenis] || GAMBAR.rusak) + '</svg></div></section>';
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { html: html, GAYA: GAYA }; return; }

  // the dark looks of the panel "Tampilan"; print pages stay light
  function gelap() { var t = ''; try { t = (JSON.parse(localStorage.getItem('pb.rupa')) || {}).tema; } catch (x) {} return t === 'malam' || t === 'papan' ? t : ''; }
  function gaya() { if (document.getElementById('galat-gaya')) return; var s = document.createElement('style'); s.id = 'galat-gaya'; s.textContent = GAYA; document.head.appendChild(s); }
  function buat(o) {
    o.gelap = document.body.classList.contains('print-view') ? '' : gelap();
    gaya();
    var k = document.createElement('div');
    k.innerHTML = html(o);
    (o.aksi || []).forEach(function (a, i) { if (a.klik) k.querySelector('[data-g="' + i + '"]').addEventListener('click', a.klik); });
    return k.firstChild;
  }
  function layar(o) {
    var cetak = document.body.classList.contains('print-view') || document.body.classList.contains('galat-halaman'), m = document.querySelector('main') || document.body, ROOT = document.body.getAttribute('data-root') || '', x = buat(o);
    if (cetak) {
      // a print page has no header of the site: the logo leads back to it
      var l = document.createElement('a'), g = document.createElement('img');
      l.className = 'galat-merek'; l.href = ROOT + 'index.html'; g.src = ROOT + 'assets/img/logo.svg'; g.alt = ''; g.width = g.height = 40;
      l.append(g, (document.title.split(' · ')[1] || 'Beranda'));
      document.body.className = 'galat-halaman';
      m = document.createElement('main');
      document.body.replaceChildren(l, m);
      m.style.margin = 'auto 0'; m.style.width = '100%';
    } else m.className = 'container';
    m.replaceChildren(x);
    document.title = (o.judul || (BAWAAN[o.jenis] || BAWAAN.rusak)[0]) + document.title.replace(/^[^·]*/, ' ');
    x.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return x;
  }
  window.PBGalat = { layar: layar, buat: buat };
})();

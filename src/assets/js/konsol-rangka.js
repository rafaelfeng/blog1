// The frame of the console (scripts/lib/konsol-bingkai.js): marks where you are, folds the menu, shows
// what waits next to it, the time in WIB, and the search over classes, people and contests.
(function () {
  'use strict';
  var ROOT = document.body.getAttribute('data-root') || '', H = document.documentElement, sisi = document.querySelector('[data-kn-sisi]');
  if (!sisi) return;
  var lipat = document.querySelector('[data-kn-lipat]:not(html)'), sempit = matchMedia('(max-width: 1000px)');
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function buat(tag, teks, kelas) { var x = document.createElement(tag); if (teks != null) x.textContent = teks; if (kelas) x.className = kelas; return x; }

  // ---- where you are: the page, and for a page with parts the part after #
  function tandai() {
    var A = $all('[data-kn]', sisi).filter(function (a) { return a.pathname === location.pathname; }), kena = A.filter(function (a) { return a.hash && a.hash === location.hash; })[0] || A[0];
    $all('[data-kn]', sisi).forEach(function (a) { if (a === kena) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  window.addEventListener('hashchange', function () { tandai(); buka(false); });

  // ---- the menu: folded to icons on a computer, over the page on a phone
  function buka(on) { sisi.classList.toggle('buka', on); H.classList.toggle('kn-diam', on); nyata(); if (on) sisi.querySelector('a').focus(); }
  function nyata() { lipat.setAttribute('aria-expanded', String(sempit.matches ? sisi.classList.contains('buka') : !H.hasAttribute('data-kn-lipat'))); }
  lipat.addEventListener('click', function () {
    if (sempit.matches) return buka(!sisi.classList.contains('buka'));
    var on = H.toggleAttribute('data-kn-lipat');
    try { if (on) localStorage.setItem('pb.konsol.lipat', '1'); else localStorage.removeItem('pb.konsol.lipat'); } catch (e) {}
    nyata();
  });
  sisi.addEventListener('click', function (ev) { if (ev.target === sisi) buka(false); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && sisi.classList.contains('buka')) { buka(false); lipat.focus(); } });

  // ---- what waits (src/assets/js/peran.js asks the server)
  function hitung() {
    var p = null; try { p = JSON.parse(localStorage.getItem('pb.peran')); } catch (e) {}
    $all('[data-kn-hitung]').forEach(function (x) { var n = p && p.tunggu && p.tunggu[x.getAttribute('data-kn-hitung')] || 0; x.hidden = !n; x.textContent = n > 99 ? '99+' : n; });
  }
  window.addEventListener('pb-peran', hitung);

  var jam = document.querySelector('[data-kn-jam]');
  (function detak() {
    jam.replaceChildren(buat('strong', new Date().toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).replace(':', '.')), ' WIB');
    setTimeout(detak, 60000 - Date.now() % 60000);
  })();

  // ---- search
  var kotak = null, masukan, daftar, tunda, minta = 0;
  function menu(k) { return $all('[data-kn]', sisi).filter(function (a) { return !k || a.title.toLowerCase().indexOf(k) >= 0; }).map(function (a) { return { t: a.title, k: 'Halaman', h: a.href }; }); }
  function lukis(L, ket) {
    daftar.replaceChildren.apply(daftar, L.length ? L.map(function (x) { var li = buat('li'), a = buat('a'); a.href = x.h; a.append(buat('strong', x.t), buat('span', x.k)); li.appendChild(a); return li; }) : [buat('li', ket, 'muted')]);
  }
  function cari() {
    var k = masukan.value.trim().toLowerCase(), ini = ++minta, M = menu(k);
    clearTimeout(tunda);
    lukis(M, k.length < 2 ? 'Ketik sedikitnya dua huruf.' : 'Mencari…');
    if (k.length < 2) return;
    tunda = setTimeout(function () {
      window.PBServer.rpc('kelola_konsol_cari', { kata: k }).then(function (d) {
        if (ini !== minta) return;
        lukis(M.concat(d.kelas.map(function (x) { return { t: x.nama, k: 'Kelas', h: ROOT + 'kursus/ruang.html?k=' + encodeURIComponent(x.slug) }; }),
          d.orang.map(function (x) { return { t: x.nama, k: [x.pengajar ? 'Pengajar' : x.murid ? 'Murid' : 'Anggota', x.sekolah, x.email].filter(Boolean).join(', '), h: ROOT + 'kelola.html?cari=' + encodeURIComponent(x.email) }; }),
          d.kontes.map(function (x) { return { t: x.nama, k: 'Kontes', h: ROOT + 'kelola-kontes.html?k=' + encodeURIComponent(x.slug) }; })), 'Tidak ada yang cocok dengan “' + masukan.value.trim() + '”.');
      }, function (e) { if (ini === minta) lukis(M, /PGRST202|schema cache/.test(e.kode + e.message) ? 'Pencarian menyala setelah supabase/konsol.sql dijalankan.' : 'Pencarian belum berhasil. Periksa koneksimu.'); });
    }, 220);
  }
  function bukaCari() {
    if (!kotak) {
      kotak = buat('dialog', null, 'kn-dialog-cari'); masukan = buat('input'); daftar = buat('ul');
      masukan.type = 'search'; masukan.placeholder = 'Nama kelas, orang, email, atau kontes'; masukan.setAttribute('aria-label', 'Cari di konsol'); kotak.setAttribute('aria-label', 'Cari');
      kotak.append(masukan, daftar); document.body.appendChild(kotak);
      masukan.addEventListener('input', cari);
      kotak.addEventListener('click', function (ev) { if (ev.target === kotak || ev.target.closest('a')) kotak.close(); });
      kotak.addEventListener('keydown', function (ev) {
        var L = $all('a', daftar), i = L.indexOf(document.activeElement);
        if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); i += ev.key === 'ArrowDown' ? 1 : -1; (L[i] || (i < 0 ? masukan : L[L.length - 1] || masukan)).focus(); }
        if (ev.key === 'Enter' && document.activeElement === masukan && L[0]) { ev.preventDefault(); L[0].click(); }
      });
    }
    if (!kotak.open) kotak.showModal();
    masukan.select(); cari();
  }
  document.querySelector('[data-kn-cari]').addEventListener('click', bukaCari);
  document.addEventListener('keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k' && H.getAttribute('data-gerbang') === 'buka') { ev.preventDefault(); bukaCari(); } });
  if (/Mac|iPhone|iPad/.test(navigator.platform)) document.querySelector('[data-kn-cari] kbd').textContent = '⌘ K';

  // kelola.html?cari=...: the member that was chosen in the search
  document.addEventListener('DOMContentLoaded', function () {
    var c = document.querySelector('[data-kelola] [data-cari]'), k = new URLSearchParams(location.search).get('cari');
    if (c && k) { c.value = k; c.dispatchEvent(new Event('input')); }
  });

  sempit.addEventListener('change', function () { buka(false); });
  tandai(); hitung(); nyata();
})();

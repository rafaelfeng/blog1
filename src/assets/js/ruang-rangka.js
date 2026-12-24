// The frame of the course area (scripts/lib/kursus-bingkai.js): marks where you are, fills in the own
// classes, opens the menu on a phone, and shows the notices behind the bell.
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun, ROOT = document.body.getAttribute('data-root') || '', H = document.documentElement;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function buat(tag, teks, kelas) { var x = document.createElement(tag); if (teks != null) x.textContent = teks; if (kelas) x.className = kelas; return x; }
  // each class keeps one of six colours, so it is recognised on the ruler, in the calendar and in the menu
  window.PBWarna = function (k) { for (var i = 0, n = 7; i < String(k).length; i++) n = (n * 31 + String(k).charCodeAt(i)) % 9973; return n % 6; };

  function simpanan() { var a = Akun && Akun.get(), p = null; try { p = JSON.parse(localStorage.getItem('pb.peran')); } catch (e) {} return a && p && p.u === a.id ? p : {}; }
  function mode() { return H.getAttribute('data-mode'); }

  // ---- where you are
  function tandai() {
    var sini = location.pathname, id = location.hash.slice(1), k = new URLSearchParams(location.search).get('k'), hal = $all('[data-bagian]').filter(function (a) { return a.pathname === sini; });
    if (!hal.some(function (a) { return a.dataset.bagian === id; })) id = document.body.dataset.bagian || (hal[0] || { dataset: {} }).dataset.bagian;
    $all('[data-bagian]').forEach(function (a) { if (a.pathname === sini && a.dataset.bagian === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $all('[data-peran]').forEach(function (a) { if (a.dataset.peran === mode()) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    $all('[data-rel-kelas] a').forEach(function (a) { if (a.pathname === sini && a.dataset.k === k) a.setAttribute('aria-current', 'page'); });
    $all('.rk-bawah a').forEach(function (a) { if (a.pathname === sini) a.setAttribute('aria-current', 'page'); });
  }
  // a page that knows the role only after loading (one class) says it here
  window.PBModeGanti = function (m) { if (m === mode()) return; H.setAttribute('data-mode', m); try { localStorage.setItem('pb.mode', m); } catch (e) {} kelas(); tandai(); };

  function kelas() {
    var x = $('[data-rel-kelas]'), L = (simpanan().kelas || []).filter(function (k) { return k.p === mode(); });
    if (!x) return;
    x.hidden = !L.length;
    x.replaceChildren(buat('p', mode() === 'pengajar' ? 'Kelas yang kamu ajar' : 'Kelasmu'));
    L.forEach(function (k) { var a = buat('a'), t = buat('i'); t.dataset.w = window.PBWarna(k.k); a.href = ROOT + 'kursus/ruang.html?k=' + k.k; a.dataset.k = k.k; a.append(t, buat('span', k.n)); x.appendChild(a); });
  }
  function hitungan() { var t = simpanan().tunggu || {}; $all('[data-hitung]').forEach(function (x) { var n = t[x.dataset.hitung] || 0; x.hidden = !n; x.textContent = n > 99 ? '99+' : n; }); }

  // ---- the menu on a phone
  var rel = $('[data-rel]'), tombol = $('[data-rel-buka]');
  function buka(on) { rel.classList.toggle('buka', on); H.classList.toggle('rk-diam', on); tombol.setAttribute('aria-expanded', String(on)); if (on) $('a', rel).focus(); }
  if (rel && tombol) {
    tombol.addEventListener('click', function () { buka(!rel.classList.contains('buka')); });
    rel.addEventListener('click', function (ev) { if (ev.target === rel || ev.target.closest('a')) buka(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && rel.classList.contains('buka')) { buka(false); tombol.focus(); } });
  }

  // ---- notices
  var kabar = $('[data-kabar]'), isi = $('[data-kabar-isi]');
  function lalu(ms) { var m = Math.round(ms / 60000); return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.floor(m / 60) + ' jam lalu' : Math.floor(m / 1440) + ' hari lalu'; }
  if (kabar) kabar.addEventListener('toggle', function () {
    if (!kabar.open || !S || !S.ada()) return;
    S.rpc('kursus_kabar').then(function (L) {
      var ul = buat('ul');
      L.forEach(function (k) {
        var a = buat(k.tautan ? 'a' : 'div'), li = buat('li');
        if (k.tautan) { a.href = ROOT + 'kursus/' + k.tautan; a.addEventListener('click', function () { kabar.open = false; }); }
        a.append(buat('strong', k.judul), k.isi ? buat('span', k.isi) : '', buat('small', lalu(Date.now() - k.waktu)));
        if (k.baru) li.dataset.baru = '1';
        li.appendChild(a); ul.appendChild(li);
      });
      isi.replaceChildren(buat('h2', 'Kabar'), L.length ? ul : buat('p', 'Belum ada kabar. Tugas baru, perubahan jadwal, dan balasan muncul di sini.', 'muted'));
      if (!L.some(function (k) { return k.baru; })) return;
      return S.rpc('kursus_kabar_baca', { nomor: L[0].no }).then(function () {
        var p = simpanan(); if (p.tunggu) { p.tunggu.kabar = 0; try { localStorage.setItem('pb.peran', JSON.stringify(p)); } catch (e) {} }
        hitungan();
      });
    }).catch(function (e) { isi.replaceChildren(buat('p', /PGRST202|schema cache/.test(e.kode + e.message) ? 'Kabar belum tersedia di situs ini.' : 'Kabar belum bisa dimuat. Periksa koneksimu.', 'muted')); });
  });

  // ---- the open pages: "Ruang belajar" goes to the room of the highest role
  var ruangku = $('[data-ruangku]'), l = ' ' + H.getAttribute('data-level') + ' ';
  if (ruangku) { if (/ pengelola /.test(l)) ruangku.href = ROOT + 'kelola-kursus.html'; else if (/ pengajar /.test(l)) ruangku.href = ROOT + 'kursus/mengajar.html'; else if (/ wali /.test(l) && !/ murid /.test(l)) ruangku.href = ROOT + 'kursus/keluarga.html'; }

  window.addEventListener('hashchange', tandai);
  window.addEventListener('pb-peran', function () { kelas(); hitungan(); tandai(); });
  kelas(); tandai();
})();

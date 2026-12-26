// Bookmarks and notes (simpanan.html): choose problems and make a printable or online set of
// them. The set is only an address (bank/latihan/ with the ids after the #), read by paket.js.
(function () {
  'use strict';
  var B = window.PBBelajar, D = window.PBDaftar;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  if (!B) { $('[data-bj-tamu]').hidden = false; return; }
  $('[data-bj-isi]').hidden = false;
  var N = JSON.parse($('[data-bj-nama]').textContent), by = null, saring = 'b', urut = 'baru', pilih = {}, batas = 20, MAKS = 40, tampil = null, teks = {};
  var ol = $('[data-sp-daftar]'), form = $('[data-sp-set]'), pesan = $('[data-sp-pesan]');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function cocok(s, f) { return f === 'b' ? !!s.b : f === 'c' ? !!s.c : s.r === 1; }
  function daftar(f) {
    var semua = B.semua();
    var l = Object.keys(semua).filter(function (k) { return k.indexOf('bank-') === 0 && by[k.slice(5)] && cocok(semua[k], f); }).map(function (k) { return { s: semua[k], d: by[k.slice(5)] }; });
    var topik = function (x) { return (N.b[x.d.b] || '') + (N.t[(x.d.t || [])[0]] || ''); };
    return l.sort(function (a, b) {
      return (urut === 'mudah' ? a.d.g - b.d.g : urut === 'topik' ? topik(a).localeCompare(topik(b)) || a.d.g - b.d.g : 0) || (b.s.b || b.s.w || 0) - (a.s.b || a.s.w || 0) || (a.d.id < b.d.id ? -1 : 1);
    });
  }
  var KOSONG = { b: 'Belum ada soal tersimpan. Kalau ketemu soal yang ingin kamu coba lagi nanti, tekan "Simpan".', c: 'Belum ada catatan. Kamu bisa menulisnya di bawah setiap soal, dan hanya kamu yang membacanya.', r: 'Tidak ada soal yang kamu tandai "Belum bisa".' };

  function baris(x) {
    var d = x.d, id = esc(d.id), href = 'bank/' + id + '/index.html';
    return '<li data-id="' + id + '"><label class="sp-cek"><input type="checkbox" data-sp-pilih' + (pilih[d.id] ? ' checked' : '') + ' aria-label="Pilih ' + esc(d.l) + '"></label>' +
      '<div class="sp-isi"><a class="bj-label" href="' + href + '">' + esc(d.l) + '</a><p class="muted">' + esc(N.t[(d.t || [])[0]] || '') + ' ' + D.stars(d.s, 'Tingkat ' + d.g + ' dari 10') + (x.s.d ? ' <span class="sp-selesai">Selesai</span>' : '') + '</p>' +
      '<div class="soal-statement protectable" data-teks></div>' +
      '<details' + (x.s.c ? ' open' : '') + '><summary>' + (x.s.c ? 'Catatanmu' : 'Tambah catatan') + '</summary><textarea rows="2" maxlength="4000" data-sp-catatan aria-label="Catatan untuk ' + esc(d.l) + '">' + esc(x.s.c || '') + '</textarea></details></div>' +
      '<button type="button" class="bj-simpan kecil" data-sp-lepas aria-pressed="' + !!x.s.b + '"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 2.75h10v14.5l-5-3.6-5 3.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg><span>' + (x.s.b ? 'Tersimpan' : 'Simpan') + '</span></button></li>';
  }
  function muatTeks(li) {
    var id = li.getAttribute('data-id'), k = $('[data-teks]', li);
    if (!teks[id]) teks[id] = fetch('bank/' + encodeURIComponent(id) + '/soal.html').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) { return t.replace(/(src|href)="\.\.\//g, '$1="'); });
    teks[id].then(function (t) { k.innerHTML = t; if (window.PBTikz && window.PBTikz.render) window.PBTikz.render(k); }, function () { delete teks[id]; k.textContent = 'Buka soalnya untuk membaca.'; });
  }
  function dipilih() { return daftar(saring).map(function (x) { return x.d.id; }).filter(function (id) { return pilih[id]; }); }
  function alat() {
    var n = dipilih().length, l = daftar(saring).length;
    $('[data-sp-jumlah]').textContent = n ? n + ' soal dipilih' : 'Pilih semua';
    var c = $('[data-sp-semua]');
    c.checked = n > 0 && n === Math.min(l, MAKS); c.indeterminate = n > 0 && !c.checked; c.disabled = !l;
    $('[data-sp-cetak]').disabled = $('[data-sp-kerjakan]').disabled = !n || n > MAKS;
    pesan.textContent = n > MAKS ? 'Satu lembar paling banyak ' + MAKS + ' soal. Kurangi ' + (n - MAKS) + ' soal.' : '';
  }
  // the list keeps its rows while someone works in it; it is drawn again only when other
  // problems belong in it
  function lukis() {
    $('[data-bj-status]').textContent = { ok: 'Tersimpan di akunmu', tunggu: 'Menyimpan…', luring: 'Belum terhubung. Perubahanmu aman di perangkat ini.', lama: 'Tersimpan di perangkat ini. Penyimpanan di akun belum aktif.', lokal: 'Tersimpan di perangkat ini saja.' }[B.status()];
    if (!by) return;
    $all('[data-sp-saring]').forEach(function (b) {
      var f = b.getAttribute('data-sp-saring');
      b.setAttribute('aria-pressed', String(f === saring));
      $('.n', b).textContent = daftar(f).length;
    });
    var l = daftar(saring), tanda = [saring, urut, batas].concat(l.slice(0, batas).map(function (x) { return x.d.id; })).join();
    var menulis = document.activeElement && ol.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA';
    if (tanda !== tampil && !menulis) {
      tampil = tanda;
      ol.innerHTML = l.length ? l.slice(0, batas).map(baris).join('') : '<li class="bk-empty">' + KOSONG[saring] + (saring === 'b' ? ' <a href="bank/index.html">Cari soal</a>' : '') + '</li>';
      $all('[data-id]', ol).forEach(muatTeks);
    }
    $('[data-sp-lagi]').hidden = l.length <= batas;
    form.hidden = !l.length;
    alat();
  }

  $all('[data-sp-saring]').forEach(function (b) { b.addEventListener('click', function () { saring = b.getAttribute('data-sp-saring'); batas = 20; lukis(); }); });
  $('[data-sp-urut]').addEventListener('change', function (ev) { urut = ev.target.value; lukis(); });
  $('[data-sp-lagi]').addEventListener('click', function () { batas += 20; lukis(); });
  $('[data-sp-semua]').addEventListener('change', function (ev) {
    var ya = ev.target.checked;
    pilih = {};
    if (ya) daftar(saring).slice(0, MAKS).forEach(function (x) { pilih[x.d.id] = 1; });
    $all('[data-id]', ol).forEach(function (li) { $('[data-sp-pilih]', li).checked = !!pilih[li.getAttribute('data-id')]; });
    alat();
  });
  ol.addEventListener('change', function (ev) {
    var id = (ev.target.closest('[data-id]') || ol).getAttribute('data-id');
    if (ev.target.matches('[data-sp-pilih]')) { if (ev.target.checked) pilih[id] = 1; else delete pilih[id]; alat(); }
    if (ev.target.matches('[data-sp-catatan]')) B.catat('bank-' + id, ev.target.value);
  });
  ol.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-sp-lepas]');
    if (!t) return;
    var li = t.closest('[data-id]'), id = li.getAttribute('data-id'), ya = !B.soal('bank-' + id).b;
    if (!ya) delete pilih[id];
    // the row stays until the page is opened again, so a wrong tap is undone with a second one
    t.setAttribute('aria-pressed', String(ya)); $('span', t).textContent = ya ? 'Tersimpan' : 'Simpan';
    li.classList.toggle('lepas', !ya && saring === 'b');
    $('[data-sp-pilih]', li).checked = !!pilih[id];
    B.tandai('bank-' + id, ya);
    tampil = [saring, urut, batas].concat(daftar(saring).slice(0, batas).map(function (x) { return x.d.id; })).join();
  });
  function ke(hal) {
    var ids = dipilih();
    if (!ids.length || ids.length > MAKS) return;
    location.href = 'bank/latihan/' + hal + '#ids=' + ids.join(',') + '&judul=' + encodeURIComponent(form.judul.value.trim() || form.judul.placeholder);
  }
  form.addEventListener('submit', function (ev) { ev.preventDefault(); ke('cetak.html'); });
  $('[data-sp-kerjakan]').addEventListener('click', function () { ke('index.html'); });
  document.addEventListener('pb-belajar', lukis);
  lukis();
  D.muat('bank/').then(function (d) { by = {}; d.forEach(function (p) { by[p.id] = p; }); lukis(); }, function () { ol.innerHTML = '<li class="bk-empty">Daftar soal gagal dimuat. Periksa koneksimu, lalu muat ulang halaman ini.</li>'; });
})();

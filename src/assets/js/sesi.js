// A session of Langkah demi Langkah (rencana/sesi.html): one week, one screen at a time.
//   #sd-3     the key idea of week 3 of the SD plan
//   #sd-3-2   its second problem: answer, steps that open one by one, how it went
//   #sd-3-7   after the last problem: the summary
// The week is a file of the build (scripts/lib/langkah.js), encrypted unless it is free. How many steps
// were opened stays in this tab only; the result goes to the record (belajar.js), for a visitor to
// pb.solved, which moves to the account at the first login.
(function () {
  'use strict';
  var B = window.PBBelajar, H = window.PBHitung, L = window.PBLangkah, Akun = window.PBAkun;
  var kotak = document.querySelector('[data-sesi]'), JALUR = JSON.parse(document.querySelector('[data-rencana-isi]').textContent);
  var judulSitus = document.title;
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function baca() { try { return JSON.parse(localStorage.getItem('pb.solved') || '{}') || {}; } catch (e) { return {}; } }
  var tamu = {}; // what a visitor chose, for this tab
  function hasil(id) { return B ? B.soal('bank-' + id) : { d: baca()['bank-' + id] ? 1 : 0, r: tamu[id] || 0 }; }
  function nilai(id, rasa) {
    if (B) { B.nilai('bank-' + id, rasa); return; }
    var s = baca();
    tamu[id] = rasa;
    if (rasa > 1) s['bank-' + id] = 1; else delete s['bank-' + id];
    try { localStorage.setItem('pb.solved', JSON.stringify(s)); } catch (e) {}
  }

  // ---------------------------------------------------------------- where: plan, week, screen
  var kini = null; // { r, m, no, ke, isi }
  var muat = {}, terbuka = {}, giliran = 0;
  function alamat(r, no, ke) { return '#' + r.id + '-' + no + (ke ? '-' + ke : ''); }
  function uraikan() {
    var x = /^#([a-z0-9-]+?)-(\d{1,2})(?:-(\d{1,2}))?$/.exec(location.hash);
    if (!x) return null;
    var r = JALUR.filter(function (y) { return y.id === x[1]; })[0], m = r && r.minggu[x[2] - 1];
    if (m) m.kode = 'langkah-' + r.id + '-' + x[2];
    return m ? { r: r, m: m, no: Number(x[2]), ke: Math.min(Number(x[3] || 0), m.soal.length + 1) } : null;
  }
  function ambil(m, kunci) {
    if (muat[m.berkas]) return muat[m.berkas];
    muat[m.berkas] = fetch(m.berkas).then(function (r) {
      if (!r.ok) { var e = new Error('net'); e.status = r.status; throw e; }
      return r.json();
    }).then(function (x) { return !m.buka ? L.buka(kunci, x) : x.ct ? window.PBSoal.buka(m.kode, x) : x; });
    muat[m.berkas].catch(function () { delete muat[m.berkas]; });
    return muat[m.berkas];
  }
  function buka() {
    var w = uraikan(), ini = ++giliran;
    if (!w) { location.replace('index.html'); return; }
    var j = $('[data-ss-jenjang]');
    j.href = w.r.id + '.html'; j.textContent = w.r.jenjang;
    document.title = 'Minggu ' + w.no + ': ' + w.m.judul + ' · ' + judulSitus;
    if (kini && kini.m === w.m) { w.isi = kini.isi; tampil(w); return; }
    kotak.innerHTML = '<p class="muted" role="status">Menyiapkan soal…</p>';
    (w.m.buka ? Promise.resolve({ boleh: true }) : L.akses()).then(function (b) {
      if (!b.boleh) return { tolak: b };
      return ambil(w.m, b.kunci).catch(function (e) {
        if (w.m.buka || e.message === 'net' || e instanceof TypeError) throw e;
        // the key was changed since the last answer: ask once more
        return L.akses(true).then(function (c) { return c.boleh ? ambil(w.m, c.kunci) : { tolak: c }; });
      });
    }).then(function (x) {
      if (ini !== giliran) return;
      if (x.tolak) { kini = null; kunci(w, x.tolak); return; }
      w.isi = x;
      tampil(w);
    }).catch(function (e) {
      if (ini !== giliran) return;
      kini = null;
      if (e.kode === 'jatah') { kotak.innerHTML = '<section class="lk-kunci" role="alert"><h1>Belum bisa dibuka</h1>' + window.PBSoal.pesan(e) + '</section>'; return; }
      // 404: the site was built again since this page was opened, and the files have new names
      gagal(e.status === 404 ? 'Latihannya baru diperbarui. Muat ulang halaman ini.' : 'Soalnya belum bisa dimuat. Periksa koneksimu, lalu coba lagi.', e.status === 404);
    });
  }
  function gagal(teks, ulang) {
    kotak.innerHTML = '<section class="lk-kunci" role="alert"><h1>Belum bisa dibuka</h1><p>' + esc(teks) + '</p><p><button type="button" class="btn">' + (ulang ? 'Muat ulang' : 'Coba lagi') + '</button></p></section>';
    $('button', kotak).addEventListener('click', function () { if (ulang) location.reload(); else buka(); });
  }

  // ---------------------------------------------------------------- a week that is not open for this reader
  function kunci(w, b) {
    if (b.sebab === 'luring') { gagal('Aksesmu belum bisa diperiksa. Periksa koneksimu, lalu coba lagi.'); return; }
    if (b.sebab === 'lama') { gagal('Minggu premium sedang disiapkan. Coba lagi nanti.'); return; }
    kotak.replaceChildren($('[data-ss-kunci]').content.cloneNode(true));
    $('[data-ss-judul]', kotak).textContent = 'Minggu ' + w.no + ': ' + w.m.judul;
    $('[data-ss-isi]', kotak).textContent = w.m.soal.length + ' soal pilihan' + (w.m.n ? ', ' + (w.m.n === w.m.soal.length ? 'semuanya' : w.m.n) + ' dengan langkah dan alasannya' : '');
    var g = $('[data-ss-gratis]', kotak);
    if (g) g.href = alamat(w.r, 1);
    $('[data-ss-masuk]', kotak).href += Akun.sini();
  }

  // ---------------------------------------------------------------- the screens
  function kepala(w) {
    var n = w.m.soal.length, li = '';
    for (var i = 0; i <= n + 1; i++) {
      var s = i > 0 && i <= n ? hasil(w.m.soal[i - 1]) : {}, nama = !i ? 'Ide kunci' : i > n ? 'Rangkuman' : 'Soal ' + i;
      li += '<li class="' + (s.r === 1 ? 'is-ulang' : s.d ? 'is-selesai' : '') + '"><a href="' + alamat(w.r, w.no, i) + '"' + (i === w.ke ? ' aria-current="step"' : '') + ' aria-label="' + nama + (s.r === 1 ? ', coba lagi' : s.d ? ', selesai' : '') + '">' + (!i ? 'Ide' : i > n ? 'Hasil' : i) + '</a></li>';
    }
    return '<header class="ss-atas"><p>' + esc(w.r.jenjang) + ', minggu ' + w.no + ' dari ' + w.r.minggu.length + '</p><h1 tabindex="-1">' + esc(w.m.judul) + '</h1><nav aria-label="Bagian minggu ini"><ol>' + li + '</ol></nav></header>';
  }
  function tampil(w) {
    var pindah = !kini || kini.m !== w.m || kini.ke !== w.ke;
    var awal = !kini;
    kini = w;
    kotak.innerHTML = kepala(w) + (w.ke === 0 ? ide(w) : w.ke > w.m.soal.length ? rangkum(w) : soal(w));
    if (w.ke > 0 && w.ke <= w.m.soal.length) pasang(w);
    if (pindah && !awal) { window.scrollTo(0, 0); $('.ss-atas h1', kotak).focus({ preventScroll: true }); }
  }
  // answers and marks change the small numbers at the top, not the screen
  function segarkan() { if (kini) $('.ss-atas', kotak).outerHTML = kepala(kini); }

  function ide(w) {
    var mulai = 0;
    w.m.soal.some(function (id, i) { if (hasil(id).d) return false; mulai = i + 1; return true; });
    return '<section class="ss-ide"><h2>Ide kunci minggu ini</h2><p>' + esc(w.isi.fokus) + '</p>' +
      (w.isi.materi.length ? '<p class="ss-materi">Materinya di buku: ' + w.isi.materi.map(function (x) { return '<a href="' + esc(x.h) + '">' + esc(x.t) + '</a>'; }).join('; ') + '</p>' : '') +
      '</section><p class="ss-jalan"><a class="btn" href="' + alamat(w.r, w.no, mulai || 1) + '">' + (mulai > 1 ? 'Lanjutkan ke soal ' + mulai : 'Mulai soal 1') + '</a><a class="btn btn-ghost" href="../bank/latihan/cetak.html#ids=' + w.m.soal.join(',') + '&judul=' + encodeURIComponent(w.r.jenjang + ' minggu ' + w.no + ': ' + w.m.judul) + '">Cetak soalnya</a></p>';
  }

  function soal(w) {
    var x = w.isi.soal[w.ke - 1], n = w.m.soal.length, huruf = 'ABCDE'.slice(0, x.p || 0).split('');
    var jawab = !x.a ? '' : '<form class="ss-jawab" data-ss-jawab>' + (huruf.length
      ? '<fieldset><legend>Jawabanmu</legend>' + huruf.map(function (h) { return '<button type="submit" name="a" value="' + h + '">' + h + '</button>'; }).join('') + '</fieldset>'
      : '<label for="ss-a">Jawabanmu</label><span><input id="ss-a" name="a" autocomplete="off" autocapitalize="none" spellcheck="false"><button class="btn" type="submit">Periksa</button></span>') +
      '<p class="ss-pesan" data-ss-pesan role="status"></p></form>';
    return '<article class="ss-soal"><header><h2>Soal ' + w.ke + '</h2><a href="../bank/' + esc(x.id) + '/index.html">' + esc(x.l) + '</a>' +
      (x.en ? '<div class="lang-switch" role="group" aria-label="Bahasa soal"><button type="button" data-ss-bahasa="id" aria-pressed="true">ID</button><button type="button" data-ss-bahasa="en" aria-pressed="false">EN</button></div>' : '') + '</header>' +
      '<div class="soal-statement protectable" data-ss-teks="id">' + x.h + '</div>' + (x.en ? '<div class="soal-statement protectable" data-ss-teks="en" lang="en" hidden>' + x.en + '</div>' : '') + jawab +
      '</article><section class="ss-langkah" aria-labelledby="ss-l"><h2 id="ss-l">Langkahnya</h2><div data-ss-langkah></div></section>' +
      '<section class="ss-hasil" aria-labelledby="ss-h"><h2 id="ss-h">Bagaimana hasilmu?</h2><div class="bj-rasa" role="group" aria-labelledby="ss-h"><button type="button" data-ss-rasa="3">Bisa sendiri</button><button type="button" data-ss-rasa="2">Dengan bantuan</button><button type="button" data-ss-rasa="1">Belum bisa</button></div><p class="bj-ket" data-ss-ket role="status"></p></section>' +
      '<p class="ss-jalan"><a class="btn" href="' + alamat(w.r, w.no, w.ke + 1) + '">' + (w.ke < n ? 'Soal berikutnya' : 'Lihat hasil minggu ini') + '</a><a class="btn btn-ghost" href="' + alamat(w.r, w.no, w.ke - 1) + '">' + (w.ke > 1 ? 'Soal sebelumnya' : 'Ide kunci') + '</a></p>';
  }

  // the steps that are open, then one button for the next
  function langkah(x, fokus) {
    var k = $('[data-ss-langkah]', kotak), n = terbuka[x.id] || 0, s = x.s;
    if (!s.length) {
      k.innerHTML = '<p class="muted">Langkah untuk soal ini belum ditulis. ' + (x.sol ? 'Penyelesaiannya bisa kamu buka di bawah.' : 'Mulai dari ide kunci minggu ini, lalu tulis apa yang diketahui dan apa yang dicari.') + '</p>' + (x.sol ? '<div data-ss-sol><button type="button" class="btn btn-ghost" data-ss-solusi>Buka penyelesaian</button></div>' : '');
      return;
    }
    k.innerHTML = '<ol>' + s.slice(0, n).map(function (y, i) { return '<li' + (i === n - 1 ? ' tabindex="-1"' : '') + ' style="--i:' + i + '"><strong>' + y[0] + '</strong><p><b>Alasannya.</b> ' + y[1] + '</p></li>'; }).join('') + '</ol>' +
      (n < s.length ? '<button type="button" class="btn btn-ghost" data-ss-lagi>Buka langkah ' + (n + 1) + ' dari ' + s.length + '</button>' + (n ? '' : '<p class="muted">Coba dulu sendiri. Langkah pertama tidak langsung memberi jawabannya.</p>')
        : '<p class="muted">Semua langkah sudah terbuka. Tutup halamannya sebentar dan tulis ulang dengan kata-katamu sendiri.</p>');
    if (fokus) $('li:last-child', k).focus({ preventScroll: true });
  }
  function rasa(x) {
    var s = hasil(x.id), r = s.r || 0;
    Array.prototype.forEach.call(kotak.querySelectorAll('[data-ss-rasa]'), function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-ss-rasa')) === r)); });
    $('[data-ss-ket]', kotak).textContent = !B ? (s.d ? 'Dicatat di perangkat ini. Daftar gratis supaya tersimpan di akunmu.' : '') : r === 1 ? 'Dicatat. Soal ini muncul lagi di dasbormu mulai besok.' : r ? 'Dicatat sebagai selesai.' : s.d ? 'Sudah selesai. Pilih hasilnya supaya saran soalmu lebih tepat.' : '';
  }
  function sidik(t) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (y) { return ('0' + y.toString(16)).slice(-2); }).join(''); });
  }
  // the readings of an answer: as it is, and "39.000" or "Rp39.000" as thousands
  function bacaan(v, pilihan) {
    if (pilihan) return [v];
    var t = v.replace(/^rp\.?\s*/i, ''), out = [window.OSNAnswers.canon(t)];
    if (/^-?\d{1,3}([.,]\d{3})+$/.test(t)) out.push(window.OSNAnswers.canon(t.replace(/[.,]/g, '')));
    return out;
  }
  function pasang(w) {
    var x = w.isi.soal[w.ke - 1], f = $('[data-ss-jawab]', kotak), pid = 'bank-' + x.id;
    langkah(x); rasa(x);
    // the first problem that is opened starts the weekly schedule, unless there is one
    if (B && !B.atur().rencana) B.ubahAtur({ rencana: w.r.id, mulai: H.tgl(new Date()) });
    if (f) f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var v = (ev.submitter && ev.submitter.value || (f.a.value || '')).trim(), pesan = $('[data-ss-pesan]', f);
      if (!v) return;
      Promise.all(bacaan(v, x.p).map(function (a) { return sidik(pid + '|' + a); })).then(function (h) {
        var ok = h.some(function (y) { return x.a.split(',').indexOf(y) >= 0; }), n = terbuka[x.id] || 0;
        if (kini !== w) return;
        if (x.p) Array.prototype.forEach.call(f.querySelectorAll('button'), function (b) { b.classList.toggle('is-ini', b.value === v); });
        f.classList.toggle('is-benar', ok); f.classList.toggle('is-salah', !ok);
        pesan.textContent = ok ? (n ? 'Benar, dengan ' + n + ' langkah terbuka.' : 'Benar, tanpa membuka satu langkah pun.') : (x.p ? v + ' belum tepat. ' : 'Belum tepat. ') + (n < x.s.length ? 'Coba lagi, atau buka satu langkah.' : 'Coba lagi.');
        // a right answer fills in the result; what the reader chose stays
        if (ok && !(hasil(x.id).r > 1)) { nilai(x.id, n ? 2 : 3); rasa(x); segarkan(); }
      });
    });
  }
  kotak.addEventListener('click', function (ev) {
    var t = ev.target.closest('button');
    if (!t || !kini || !kini.ke || kini.ke > kini.m.soal.length) return;
    var x = kini.isi.soal[kini.ke - 1], v;
    if (t.hasAttribute('data-ss-lagi')) { terbuka[x.id] = (terbuka[x.id] || 0) + 1; langkah(x, true); }
    else if ((v = t.getAttribute('data-ss-rasa'))) { nilai(x.id, hasil(x.id).r === Number(v) ? 0 : Number(v)); rasa(x); segarkan(); }
    else if ((v = t.getAttribute('data-ss-bahasa'))) ['id', 'en'].forEach(function (b) { $('[data-ss-teks="' + b + '"]', kotak).hidden = b !== v; $('[data-ss-bahasa="' + b + '"]', kotak).setAttribute('aria-pressed', String(b === v)); });
    else if (t.hasAttribute('data-ss-solusi')) solusi(x);
  });
  // the solution of the bank, for every account
  function solusi(x) {
    var k = $('[data-ss-sol]', kotak);
    if (!Akun.get()) { k.innerHTML = '<p>Penyelesaian terbuka untuk anggota. <a href="../daftar.html' + esc(Akun.sini()) + '">Daftar gratis</a> atau <a href="../login.html' + esc(Akun.sini()) + '">masuk</a>.</p>'; return; }
    terbuka[x.id] = Math.max(1, terbuka[x.id] || 0); // read before answering counts as help
    (x.sol.id ? Akun.key('k3').then(function (c) { return c ? Akun.decryptText(c, x.sol) : Promise.reject(new Error('kunci')); }) : window.PBSoal.solusi(x.id, x.sol))
      .then(function (h) { k.innerHTML = '<div class="ss-solusi protectable">' + h + '</div>'; }, function () { k.innerHTML = '<p>Penyelesaiannya belum bisa dibuka. <a href="../bank/' + esc(x.id) + '/index.html#solusi">Buka di halaman soalnya</a>.</p>'; });
  }

  function rangkum(w) {
    var n = { 3: 0, 2: 0, 1: 0, 0: 0 }, no = w.no, akhir = no >= w.r.minggu.length, selesai = 0;
    var li = w.isi.soal.map(function (x, i) {
      var s = hasil(x.id), r = s.r || (s.d ? 9 : 0);
      n[r === 9 ? 0 : r]++; if (s.d) selesai++;
      return '<li class="r' + (r === 9 ? 3 : r) + '"><a href="' + alamat(w.r, no, i + 1) + '"><span>Soal ' + (i + 1) + '</span><strong>' + ({ 3: 'Bisa sendiri', 2: 'Dengan bantuan', 1: 'Coba lagi', 9: 'Selesai' }[r] || 'Belum dikerjakan') + '</strong></a></li>';
    }).join('');
    var total = w.m.soal.length;
    var kata = selesai === total ? (n[2] ? 'Minggu ini selesai, kerja bagus. Beberapa hari lagi, ulangi soal yang tadi masih perlu bantuan, kali ini tanpa membuka langkahnya.' : 'Minggu ini selesai.')
      : n[1] ? 'Kembali ke soal yang belum bisa dan buka langkahnya satu per satu.' : 'Masih ada ' + (total - selesai) + ' soal yang menunggu.';
    return '<section class="ss-rangkum"><h2>' + selesai + ' dari ' + total + ' soal selesai</h2><p>' + kata + '</p><ol>' + li + '</ol></section>' +
      (B ? '' : '<p class="ss-simpan">Hasil ini hanya ada di perangkat ini. <a href="../daftar.html' + esc(Akun.sini()) + '">Daftar gratis</a> supaya tersimpan di akunmu.</p>') +
      '<p class="ss-jalan">' + (akhir ? '<a class="btn" href="' + w.r.id + '.html">Kembali ke daftar minggu</a>' : '<a class="btn" href="' + alamat(w.r, no + 1) + '">Lanjut ke minggu ' + (no + 1) + '</a><a class="btn btn-ghost" href="' + w.r.id + '.html">Daftar minggu</a>') + '</p>';
  }

  window.addEventListener('hashchange', buka);
  document.addEventListener('pb-belajar', function () { if (kini) { segarkan(); if (kini.ke > 0 && kini.ke <= kini.m.soal.length) rasa(kini.isi.soal[kini.ke - 1]); } });
  buka();
})();

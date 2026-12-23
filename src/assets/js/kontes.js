// Contest pages (kontes/): list, contest page and contest room.
//
// All data of a participant goes through `Simpanan`, whose methods return promises. Today it
// keeps the attempt in this browser. A server version only has to offer the same four
// methods (docs/contest-system.md); nothing else in this file knows where the data lives.
(function () {
  'use strict';
  var Lib = window.KontesLib;
  var ROOT = document.body.getAttribute('data-root') || '';
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
  function sha256Hex(t) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) {
      return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    });
  }
  var STATUS = { nanti: 'Akan datang', jalan: 'Berlangsung', selesai: 'Selesai' };

  // ---------------------------------------------------------------- participant data
  // attempt = { mulai, batas, jawab: { no: text }, kumpul: time or null }
  var Simpanan = (function () {
    var akun = window.PBAkun && window.PBAkun.get();
    var KEY = 'pb.kontes:' + (akun ? akun.u : 'tamu');
    function semua() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
    // throws when the browser refuses (private mode, storage full): the caller tells the participant
    function tulis(slug, p) { var s = semua(); if (p) s[slug] = p; else delete s[slug]; localStorage.setItem(KEY, JSON.stringify(s)); return p; }
    function janji(f) { return new Promise(function (ok) { ok(f()); }); }
    // an attempt whose time ran out while the page was closed counts as handed in at the deadline
    function baca(slug) {
      var p = semua()[slug] || null;
      if (p && !p.kumpul && Date.now() >= p.batas) p.kumpul = p.batas;
      return p;
    }
    return {
      KEY: KEY,
      ambil: function (k) { return janji(function () { return baca(k.slug); }); },
      mulai: function (k) {
        return janji(function () {
          var now = Date.now();
          if (Lib.status(k, now) !== 'jalan') throw new Error('tutup');
          return baca(k.slug) || tulis(k.slug, { mulai: now, batas: Lib.batas(k, now), jawab: {}, kumpul: null });
        });
      },
      simpan: function (k, jawab) {
        return janji(function () {
          var p = baca(k.slug);
          if (!p || p.kumpul) throw new Error('tutup');
          Object.keys(jawab).forEach(function (no) { p.jawab[no] = jawab[no]; });
          return tulis(k.slug, p);
        });
      },
      kumpul: function (k) {
        return janji(function () {
          var p = baca(k.slug);
          if (!p) throw new Error('tutup');
          if (!p.kumpul) p.kumpul = Date.now();
          return tulis(k.slug, p);
        });
      },
      // practice contests only
      ulang: function (k) { return janji(function () { return tulis(k.slug, null); }); },
    };
  })();

  // ---------------------------------------------------------------- list
  var kartu = $all('[data-kartu]');
  function susun() {
    kartu.forEach(function (c) {
      var s = Lib.status({ mulai: Number(c.getAttribute('data-mulai')), selesai: Number(c.getAttribute('data-selesai')) }, Date.now());
      var pil = $('[data-status]', c);
      if (pil.getAttribute('data-status') === s) return;
      pil.setAttribute('data-status', s); pil.textContent = STATUS[s];
      $('[data-grup="' + s + '"] ol').appendChild(c);
    });
    $all('[data-grup]').forEach(function (g) { g.hidden = !$('[data-kartu]', g); });
  }
  if (kartu.length) { susun(); setInterval(susun, 10000); return; }

  var cfg = $('[data-kontes]');
  if (!cfg) return;
  var K = JSON.parse(cfg.textContent);
  if ($('[data-ruang]')) ruang(); else detail();

  function perluMasuk() { return K.perluAkun && !(window.PBAkun && window.PBAkun.get()); }
  function keLogin(ke) { return ROOT + 'login.html?next=' + encodeURIComponent(new URL(ke, location.href).pathname); }

  // ---------------------------------------------------------------- contest page
  function detail() {
    var box = $('[data-aksi]'), pil = $('.kt-head [data-status]');
    var p = null, gambar = '', cek = 0;

    function tombol(teks, aksi, ghost) {
      var b = el('button', 'btn' + (ghost ? ' btn-ghost' : ''), teks);
      b.type = 'button'; b.addEventListener('click', aksi);
      return b;
    }
    function tautan(teks, href) { var a = el('a', 'btn', teks); a.href = href; return a; }
    function isi() { box.textContent = ''; for (var i = 0; i < arguments.length; i++) if (arguments[i]) box.appendChild(arguments[i]); }
    function hitung(label, sampai) {
      var x = el('p', 'kt-hitung', label + ' ');
      var j = el('strong'); j.setAttribute('data-sampai', sampai); x.appendChild(j);
      return x;
    }

    function mulai() {
      Simpanan.mulai(K).then(function () { location.href = 'ruang.html'; }, function (e) {
        isi(el('p', 'kt-galat', e.message === 'tutup' ? 'Kontes tidak sedang dibuka.' : 'Peramban ini tidak mengizinkan penyimpanan, jadi jawabanmu tidak bisa disimpan. Matikan mode privat lalu coba lagi.'));
      });
    }
    // redraws the buttons only when the situation changes, so the keyboard focus stays put
    function tampil() {
      var now = Date.now(), s = Lib.status(K, now);
      if (p && !p.kumpul && now >= p.batas) p.kumpul = p.batas;
      var g = s + '|' + (p ? (p.kumpul ? 'kumpul' : 'kerja') : '') ;
      if (g !== gambar) {
        gambar = g;
        pil.setAttribute('data-status', s); pil.textContent = STATUS[s];
        if (p && !p.kumpul) isi(hitung('Sisa waktumu', p.batas), tautan('Lanjutkan mengerjakan', 'ruang.html'));
        else if (p) isi(el('p', null, 'Kamu sudah mengumpulkan jawaban.'), K.jenis === 'latihan' && s === 'jalan' ? tombol('Ulangi dari awal', ulang, true) : null);
        else if (s === 'nanti') isi(hitung('Dimulai dalam', K.mulai));
        else if (s === 'selesai') isi(el('p', null, 'Kontes ini sudah ditutup.'));
        else if (!K.soalTerbit) isi(el('p', null, 'Soal sedang disiapkan. Halaman ini memuat ulang sendiri saat soalnya siap.'));
        else if (perluMasuk()) isi(el('p', null, 'Masuk dulu untuk mengikuti kontes ini.'), tautan('Masuk', keLogin('index.html')));
        else isi(tombol('Setuju dan mulai', mulai), el('p', 'mono-dim', 'Waktu berjalan begitu tombol ditekan.'));
        hasil(s);
      }
      $all('[data-sampai]', box).forEach(function (x) {
        var sisa = Number(x.getAttribute('data-sampai')) - now, hari = Math.floor(sisa / 86400000);
        x.textContent = hari > 0 ? hari + ' hari ' + Lib.jam(sisa % 86400000) : Lib.jam(sisa);
      });
      // the site is rebuilt after the start (problems) and after the results: look for the new page
      var tunggu = (s !== 'nanti' && !K.soalTerbit) || (now >= K.hasil && !K.kunciTerbit);
      if (tunggu && now - cek > 60000) {
        cek = now;
        fetch(location.pathname, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
          var baru = t && new DOMParser().parseFromString(t, 'text/html').querySelector('[data-kontes]');
          if (!baru) return;
          var b = JSON.parse(baru.textContent);
          if (b.soalTerbit !== K.soalTerbit || b.kunciTerbit !== K.kunciTerbit) location.reload();
        }).catch(function () {});
      }
    }
    function ulang() { Simpanan.ulang(K).then(function () { location.reload(); }); }

    // own result and solutions: after handing in, or for everyone once the contest is over
    function hasil(s) {
      var bahas = $('[data-pembahasan]');
      if (bahas) bahas.hidden = !((p && p.kumpul) || (!p && s === 'selesai'));
      if (!p || !p.kumpul) return;
      var out = $('[data-hasil]');
      out.hidden = false;
      if (!K.kunciTerbit) {
        out.textContent = '';
        out.appendChild(el('h2', null, 'Hasilmu'));
        out.appendChild(el('p', null, Date.now() < K.hasil ? 'Jawabanmu tersimpan di peramban ini. Nilai dan pembahasan keluar bersama pengumuman hasil; buka lagi halaman ini dari perangkat yang sama.' : 'Hasil sedang disiapkan. Halaman ini memuat ulang sendiri saat hasilnya siap.'));
        return;
      }
      periksa(p).then(function (h) {
        var n = Lib.nilai(K.soal, h), m = Lib.penghargaan(n.nilai, K.medali);
        out.textContent = '';
        out.appendChild(el('h2', null, 'Hasilmu'));
        out.appendChild(el('p', 'kt-skor', n.nilai + ' / ' + n.maks));
        out.appendChild(el('p', null, n.benar + ' benar, ' + n.salah + ' salah, ' + n.kosong + ' kosong' + (m ? '. Setara medali ' + m.toLowerCase() + '.' : '.')));
        K.soal.forEach(function (q) {
          var li = $('[data-hasil-no="' + q.no + '"]');
          if (!li || q.jenis === 'uraian') return;
          var t = $('[data-tanda]', li), a = $('[data-jawabmu]', li);
          t.className = 'kt-tanda ' + (h[q.no] === true ? 'ok' : h[q.no] === false ? 'no' : '');
          t.textContent = h[q.no] === true ? 'Benar' : h[q.no] === false ? 'Salah' : 'Kosong';
          a.hidden = h[q.no] === undefined;
          a.textContent = 'Jawabanmu: ' + p.jawab[q.no];
        });
      });
    }

    Simpanan.ambil(K).then(function (x) { p = x; tampil(); setInterval(tampil, 500); });
    // started, answered or handed in from another tab, or back from the room with the back button
    function segar() { Simpanan.ambil(K).then(function (x) { p = x; tampil(); }); }
    window.addEventListener('storage', function (ev) { if (ev.key === Simpanan.KEY) segar(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) segar(); });
  }

  // { no: true | false | undefined } for the short-answer problems
  function periksa(p) {
    var h = {};
    return Promise.all(K.soal.map(function (q) {
      var j = p.jawab[q.no];
      if (q.jenis === 'uraian' || !Lib.kanon(j)) return null;
      return sha256Hex(Lib.bahanHash(K.slug, q.no, j)).then(function (x) { h[q.no] = x === q.hash; });
    })).then(function () { return h; });
  }

  // ---------------------------------------------------------------- contest room
  function ruang() {
    var p = null, tertunda = {}, timer = null, tamat = false, ingat5 = false;
    var status = $('[data-simpan]'), jam = $('[data-jam]'), dialog = $('[data-dialog]');
    var isian = $all('[data-jawab]');
    function keluar() { location.replace('index.html#hasil'); }
    function terisi(x) { return x.type === 'checkbox' ? x.checked : !!x.value.trim(); }
    function nilaiDari(x) { return x.type === 'checkbox' ? (x.checked ? '1' : '') : x.value.trim(); }
    function titik() { isian.forEach(function (x) { $('[data-titik="' + x.getAttribute('data-jawab') + '"]').classList.toggle('on', terisi(x)); }); }
    function isiDari(jawab) {
      isian.forEach(function (x) {
        var v = jawab[x.getAttribute('data-jawab')] || '';
        if (x.type === 'checkbox') x.checked = v === '1'; else x.value = v;
      });
      titik();
    }

    function simpan() {
      clearTimeout(timer); timer = null;
      if (tamat || !Object.keys(tertunda).length) return Promise.resolve();
      var kirim = tertunda; tertunda = {};
      return Simpanan.simpan(K, kirim).then(function () {
        status.classList.remove('no');
        status.textContent = 'Tersimpan di peramban ini';
      }, function (e) {
        if (e.message === 'tutup') { tamat = true; keluar(); return; }
        Object.keys(kirim).forEach(function (no) { if (!(no in tertunda)) tertunda[no] = kirim[no]; });
        status.classList.add('no');
        status.textContent = 'Belum tersimpan. Jangan tutup halaman ini.';
        throw e;
      });
    }
    function simpanDiam() { simpan().catch(function () {}); }
    function kumpul() {
      if (tamat) return;
      simpan().then(function () {
        if (tamat) return null;
        tamat = true;
        return Simpanan.kumpul(K).then(keluar);
      }).catch(function () { tamat = false; });
    }
    function detak() {
      if (tamat) return;
      var sisa = p.batas - Date.now();
      jam.textContent = Lib.jam(sisa);
      jam.classList.toggle('mepet', sisa <= 300000);
      if (sisa <= 300000 && sisa > 0 && !ingat5) { ingat5 = true; $('[data-umumkan]').textContent = 'Sisa waktu kurang dari lima menit.'; }
      // answers are saved while typing; the store refuses anything after the deadline
      if (sisa <= 1000 && timer) simpanDiam();
      if (sisa <= 0) { tamat = true; if (dialog.open) dialog.close(); keluar(); }
    }

    if (perluMasuk()) { location.replace(keLogin('index.html')); return; }
    Simpanan.ambil(K).then(function (x) {
      if (!x || x.kumpul || !K.soalTerbit) { location.replace('index.html'); return; }
      p = x;
      isiDari(p.jawab);
      $('[data-tunggu]').hidden = true;
      $('[data-ruang]').hidden = false;
      detak(); setInterval(detak, 250);
    });

    // the clock sits right under the site header, whose height depends on the screen
    var kepala = $('.topbar');
    function letak() { document.body.style.setProperty('--kt-kepala', (kepala && getComputedStyle(kepala).position === 'sticky' ? kepala.offsetHeight - 1 : 0) + 'px'); }
    letak(); window.addEventListener('resize', letak);

    isian.forEach(function (x) {
      x.addEventListener('input', function () {
        tertunda[x.getAttribute('data-jawab')] = nilaiDari(x);
        status.textContent = 'Menyimpan…';
        titik();
        clearTimeout(timer); timer = setTimeout(simpanDiam, 400);
      });
      // Enter goes to the next answer
      x.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' || x.type === 'checkbox') return;
        ev.preventDefault();
        var y = isian[isian.indexOf(x) + 1];
        if (y) y.focus();
      });
    });
    window.addEventListener('pagehide', simpanDiam);
    document.addEventListener('visibilitychange', function () { if (document.hidden) simpanDiam(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) location.reload(); });
    // the same contest open in a second tab: show what was typed there
    window.addEventListener('storage', function (ev) {
      if (ev.key !== Simpanan.KEY || !p || tamat) return;
      Simpanan.ambil(K).then(function (x) {
        if (!x || x.kumpul) { tamat = true; keluar(); return; }
        if (!Object.keys(tertunda).length) isiDari(x.jawab);
      });
    });

    $all('[data-kumpul]').forEach(function (b) {
      b.addEventListener('click', function () {
        var kosong = isian.filter(function (x) { return !terisi(x); }).length;
        $('[data-dialog-isi]').textContent = (kosong ? kosong + ' soal masih kosong. ' : 'Semua soal sudah terisi. ') + 'Setelah dikumpulkan, jawaban tidak bisa diubah.';
        dialog.returnValue = '';
        dialog.showModal();
      });
    });
    dialog.addEventListener('close', function () { if (dialog.returnValue === 'ya') kumpul(); });
  }
})();

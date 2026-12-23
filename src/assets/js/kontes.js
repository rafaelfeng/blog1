// Contest pages (kontes/): list, contest page and contest room.
//
// All data of a participant goes through `Simpanan`, whose methods return promises. Practice
// contests keep the attempt in this browser; official contests (K.server) keep it on the server
// (server.js, supabase/skema.sql), which also has the clock, the problems and the score.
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
  var Lokal = (function () {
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

  // The same methods on the server. Answers that did not arrive yet are also kept here, so a
  // reload or a lost connection does not lose them.
  function Jauh() {
    var S = window.PBServer, akun = window.PBAkun.get();
    var KEY = 'pb.kontes-tanda', TUNDA = 'pb.kontes-kirim:' + K.slug + ':' + (akun ? akun.id : '');
    function tunda() { try { return JSON.parse(localStorage.getItem(TUNDA) || '{}') || {}; } catch (e) { return {}; } }
    function tulisTunda(t) { try { if (Object.keys(t).length) localStorage.setItem(TUNDA, JSON.stringify(t)); else localStorage.removeItem(TUNDA); } catch (e) {} }
    function beriTahu() { try { localStorage.setItem(KEY, K.slug + ':' + Date.now()); } catch (e) {} }
    return {
      KEY: KEY, tunda: tunda, server: true,
      ambil: function () {
        var t0 = Date.now();
        return S.rpc('kontes_saya', { slug: K.slug }, { tamu: true }).then(function (r) {
          selisih = Math.round(r.sekarang - (t0 + Date.now()) / 2);
          ['mulai', 'selesai', 'hasil', 'durasi', 'medali'].forEach(function (n) { K[n] = r[n]; });
          return r.ikut;
        });
      },
      mulai: function () { return S.rpc('kontes_mulai', { slug: K.slug }).then(function (p) { beriTahu(); return p; }); },
      simpan: function (k, jawab, akhir) {
        var isi = {}, t = tunda();
        Object.keys(jawab).forEach(function (no) { t[no] = jawab[no]; isi[no] = { isi: jawab[no], kanon: Lib.kanon(jawab[no]) }; });
        tulisTunda(t);
        return S.rpc('kontes_simpan', { slug: K.slug, jawab: isi }, { akhir: akhir }).then(function () {
          var u = tunda();
          Object.keys(jawab).forEach(function (no) { if (u[no] === jawab[no]) delete u[no]; });
          tulisTunda(u); beriTahu();
        }, function (e) { if (e.kode === 'tutup') tulisTunda({}); throw e; });
      },
      kumpul: function () { return S.rpc('kontes_kumpul', { slug: K.slug }).then(function (p) { tulisTunda({}); beriTahu(); return p; }); },
      soal: function () { return S.rpc('kontes_soal', { slug: K.slug }); },
      hasil: function () { return S.rpc('kontes_hasil', { slug: K.slug }); },
    };
  }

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
  // official contests run on the server's clock: the difference with this device, in ms
  var selisih = 0;
  function kini() { return Date.now() + selisih; }
  var Simpanan = K.server ? Jauh() : Lokal;
  if ($('[data-ruang]')) ruang(); else detail();

  // the server knows only its own members, not the older hand-made accounts
  function perluMasuk() { var a = window.PBAkun && window.PBAkun.get(); return K.server ? !(a && a.server) : K.perluAkun && !a; }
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
        isi(el('p', 'kt-galat', e.message === 'tutup' ? 'Kontes tidak sedang dibuka.' : K.server ? galatServer(e) : 'Peramban ini tidak mengizinkan penyimpanan, jadi jawabanmu tidak bisa disimpan. Matikan mode privat lalu coba lagi.'));
      });
    }
    function galatServer(e) {
      setTimeout(function () { gambar = ''; }, 5000); // the button comes back for another try
      return e.net ? 'Server tidak terjangkau. Periksa koneksimu.' : e.kode === 'habis' || e.kode === 'masuk' ? 'Sesimu berakhir. Masuk lagi.' : 'Belum bisa mulai (' + e.message + ').';
    }
    // redraws the buttons only when the situation changes, so the keyboard focus stays put
    function tampil() {
      var now = kini(), s = Lib.status(K, now);
      if (p && !p.kumpul && now >= p.batas) p.kumpul = p.batas;
      var g = s + '|' + (p ? (p.kumpul ? 'kumpul' : 'kerja') : '') ;
      if (g !== gambar) {
        gambar = g;
        pil.setAttribute('data-status', s); pil.textContent = STATUS[s];
        if (p && !p.kumpul) isi(hitung('Sisa waktumu', p.batas), tautan('Lanjutkan mengerjakan', 'ruang.html'));
        else if (p) isi(el('p', null, 'Kamu sudah mengumpulkan jawaban.'), K.jenis === 'latihan' && s === 'jalan' ? tombol('Ulangi dari awal', ulang, true) : null);
        else if (s === 'nanti') isi(hitung('Dimulai dalam', K.mulai));
        else if (s === 'selesai') isi(el('p', null, 'Kontes ini sudah ditutup.'));
        else if (!K.soalTerbit && !K.server) isi(el('p', null, 'Soal sedang disiapkan. Halaman ini memuat ulang sendiri saat soalnya siap.'));
        else if (perluMasuk()) {
          isi(el('p', null, 'Masuk dulu untuk mengikuti kontes ini.'), tautan('Masuk', keLogin('index.html')));
          if (K.server) { var d = tautan('Daftar gratis', keLogin('index.html').replace('login.html', 'daftar.html')); d.className = 'btn btn-ghost'; d.style.marginTop = '8px'; box.appendChild(d); }
        }
        else isi(tombol('Setuju dan mulai', mulai), el('p', 'mono-dim', 'Waktu berjalan begitu tombol ditekan.'));
        hasil(s);
      }
      $all('[data-sampai]', box).forEach(function (x) {
        var sisa = Number(x.getAttribute('data-sampai')) - now, hari = Math.floor(sisa / 86400000);
        x.textContent = hari > 0 ? hari + ' hari ' + Lib.jam(sisa % 86400000) : Lib.jam(sisa);
      });
      // the site is rebuilt after the start (problems) and after the results: look for the new page
      if (K.server) { if (now >= K.hasil) hasilServer(); return; }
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
      if (bahas && !K.server) bahas.hidden = !((p && p.kumpul) || (!p && s === 'selesai'));
      if (!p || !p.kumpul || (K.server && dariServer)) return;
      var out = $('[data-hasil]');
      out.hidden = false;
      if (!K.kunciTerbit) {
        out.textContent = '';
        out.appendChild(el('h2', null, 'Hasilmu'));
        out.appendChild(el('p', null, K.server ? 'Jawabanmu tersimpan di server. Nilai, pembahasan, dan papan skor muncul di halaman ini pada waktu pengumuman hasil.' : kini() < K.hasil ? 'Jawabanmu tersimpan di peramban ini. Nilai dan pembahasan keluar bersama pengumuman hasil; buka lagi halaman ini dari perangkat yang sama.' : 'Hasil sedang disiapkan. Halaman ini memuat ulang sendiri saat hasilnya siap.'));
        return;
      }
      periksa(p).then(function (h) {
        tampilNilai(Lib.nilai(K.soal, h));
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

    function tampilNilai(n) {
      var out = $('[data-hasil]'), m = Lib.penghargaan(n.nilai, K.medali);
      out.hidden = false; out.textContent = '';
      out.appendChild(el('h2', null, 'Hasilmu'));
      out.appendChild(el('p', 'kt-skor', n.nilai + ' / ' + n.maks));
      out.appendChild(el('p', null, n.benar + ' benar, ' + n.salah + ' salah, ' + n.kosong + ' kosong' + (m ? (K.server ? '. Medali ' : '. Setara medali ') + m.toLowerCase() + '.' : '.')));
    }

    // official contest: score, solutions and scoreboard from the server, once they are out.
    // Pages that are open at that moment do not all ask in the same second.
    var dariServer = false, coba = 0;
    function hasilServer() {
      if (dariServer || perluMasuk() || Date.now() < coba) return;
      if (!coba && kini() - K.hasil < 20000) { coba = Date.now() + Math.random() * 15000; return; }
      coba = Date.now() + 30000;
      Simpanan.hasil().then(function (h) {
        dariServer = true;
        if (h.nilai) tampilNilai(h.nilai);
        var ol = $('[data-pembahasan] ol');
        ol.textContent = '';
        h.soal.forEach(function (q) {
          var li = kartuSoal(q, q.jenis === 'uraian' ? 'Uraian' : 'Isian');
          var t = el('span', 'kt-tanda');
          if (h.nilai && q.jenis === 'isian') { t.className += q.benar === true ? ' ok' : q.benar === false ? ' no' : ''; t.textContent = q.benar === true ? 'Benar' : q.benar === false ? 'Salah' : 'Kosong'; }
          $('.kt-soal-head', li).appendChild(t);
          if (q.jenis === 'isian' && q.jawabmu) li.appendChild(el('p', 'kt-jawabmu', 'Jawabanmu: ' + q.jawabmu));
          if (q.jawaban) { var w = el('div', 'kt-kunci'); w.appendChild(el('strong', null, 'Jawaban: ')); w.appendChild(html(q.jawaban)); li.appendChild(w); }
          if (q.bahas) { var d = el('details'); d.appendChild(el('summary', null, 'Pembahasan')); d.appendChild(html(q.bahas)); li.appendChild(d); }
          ol.appendChild(li);
        });
        $('[data-pembahasan]').hidden = false;
        var papan = $('[data-papan]'), badan = $('tbody', papan);
        badan.textContent = '';
        Lib.peringkat(h.papan, K.medali).forEach(function (b) {
          var tr = el('tr', b.saya ? 'kt-saya' : '');
          [b.rank, b.nama, b.sekolah, b.nilai].concat(K.medali ? [b.medali] : []).forEach(function (c) { tr.appendChild(el('td', null, c)); });
          badan.appendChild(tr);
        });
        papan.hidden = !h.papan.length;
        gambarTikz();
      }, function () {});
    }

    // the page still shows schedule and rules when the server cannot be reached
    (function awal() {
      Simpanan.ambil(K).then(function (x) { p = x; tampil(); setInterval(tampil, 500); }, function (e) {
        isi(el('p', 'kt-galat', e.message === 'tidak ada' ? 'Kontes ini belum tersedia di server.' : 'Server tidak terjangkau. Mencoba lagi…'));
        setTimeout(awal, 5000);
      });
    })();
    // started, answered or handed in from another tab, or back from the room with the back button
    function segar() { Simpanan.ambil(K).then(function (x) { p = x; tampil(); }).catch(function () {}); }
    window.addEventListener('storage', function (ev) { if (ev.key === Simpanan.KEY) segar(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) segar(); });
  }

  function html(t) { var x = el('div', 'kt-html'); x.innerHTML = String(t || '').replace(/\{\{ROOT\}\}/g, ROOT); return x; }
  function gambarTikz() { if (window.PBTikz && window.PBTikz.render) window.PBTikz.render($('main')); }
  // one problem that came from the server, like the ones in kontes-templates.js
  function kartuSoal(q, ket) {
    var li = el('li', 'kt-soal'), kepala = el('p', 'kt-soal-head'), badan = html(q.isi);
    li.id = 'soal-' + q.no;
    kepala.appendChild(el('span', 'ps-n', q.no)); kepala.appendChild(el('span', 'mono-dim', ket));
    badan.className = 'kt-isi protectable';
    li.appendChild(kepala); li.appendChild(badan);
    if (q.sumber) li.appendChild(el('p', 'mono-dim', q.sumber));
    return li;
  }
  function isiRuang(soal) {
    var ol = $('[data-soal]'), indeks = $('[data-indeks]');
    ol.textContent = indeks.textContent = '';
    soal.forEach(function (q) {
      var li = kartuSoal(q, q.jenis === 'uraian' ? 'Uraian' : 'Isian · benar ' + q.benar + ', salah ' + q.salah + ', kosong ' + q.kosong);
      var l = el('label', q.jenis === 'uraian' ? 'kt-uraian' : 'kt-jawab'), x = el('input');
      x.setAttribute('data-jawab', q.no);
      if (q.jenis === 'uraian') { x.type = 'checkbox'; l.appendChild(x); l.appendChild(document.createTextNode(' Sudah saya kerjakan di kertas')); }
      else {
        x.type = 'text'; x.maxLength = 80; x.autocomplete = 'off'; x.spellcheck = false; x.setAttribute('autocapitalize', 'none');
        l.appendChild(el('span', null, 'Jawaban nomor ' + q.no)); l.appendChild(x);
      }
      li.appendChild(l); ol.appendChild(li);
      var i = el('li'), a = el('a', null, q.no);
      a.href = '#soal-' + q.no; a.setAttribute('data-titik', q.no);
      i.appendChild(a); indeks.appendChild(i);
    });
    gambarTikz();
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
    var p = null, tertunda = {}, timer = null, tamat = false, habis = false, ingat5 = false;
    var status = $('[data-simpan]'), jam = $('[data-jam]'), dialog = $('[data-dialog]');
    var isian = [], kirimJalan = null;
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

    function simpan(akhir) {
      clearTimeout(timer); timer = null;
      // one at a time, so an older answer never arrives after a newer one
      if (kirimJalan && !akhir) return kirimJalan.then(function () { return simpan(); }, function () { return simpan(); });
      if (tamat || !Object.keys(tertunda).length) return Promise.resolve();
      var kirim = tertunda; tertunda = {};
      kirimJalan = Simpanan.simpan(K, kirim, akhir).then(function () {
        kirimJalan = null;
        status.classList.remove('no');
        status.textContent = K.server ? 'Tersimpan di server' : 'Tersimpan di peramban ini';
      }, function (e) {
        kirimJalan = null;
        if (e.message === 'tutup') { tamat = true; keluar(); return; }
        Object.keys(kirim).forEach(function (no) { if (!(no in tertunda)) tertunda[no] = kirim[no]; });
        status.classList.add('no');
        status.textContent = e.kode === 'habis' || e.kode === 'masuk' ? 'Sesimu berakhir. Masuk lagi di tab lain, lalu kembali ke sini.' : 'Belum tersimpan. Jangan tutup halaman ini.';
        if (K.server && !timer) timer = setTimeout(simpanDiam, 4000);
        throw e;
      });
      return kirimJalan;
    }
    function simpanDiam() { simpan().catch(function () {}); }
    // the page is being closed or hidden: do not wait for an earlier request
    function simpanAkhir() { simpan(true).catch(function () {}); }
    function kumpul() {
      if (tamat) return;
      simpan().then(function () {
        if (tamat) return null;
        tamat = true;
        return Simpanan.kumpul(K).then(keluar);
      }).catch(function () { tamat = false; status.classList.add('no'); status.textContent = 'Belum terkumpul. Periksa koneksi lalu tekan Kumpulkan lagi.'; });
    }
    function detak() {
      if (tamat || habis) return;
      var sisa = p.batas - kini();
      jam.textContent = Lib.jam(sisa);
      jam.classList.toggle('mepet', sisa <= 300000);
      if (sisa <= 300000 && sisa > 0 && !ingat5) { ingat5 = true; $('[data-umumkan]').textContent = 'Sisa waktu kurang dari lima menit.'; }
      // answers are saved while typing; the store refuses anything after the deadline
      if (sisa <= 1000 && timer) simpanDiam();
      if (sisa <= 0) {
        if (dialog.open) dialog.close();
        habis = true;
        (K.server ? simpan().catch(function () {}) : Promise.resolve()).then(function () { tamat = true; keluar(); });
      }
    }

    if (perluMasuk()) { location.replace(keLogin('index.html')); return; }
    (function buka() {
      Simpanan.ambil(K).then(function (x) {
        if (!x || x.kumpul || (!K.server && !K.soalTerbit)) { location.replace('index.html'); return null; }
        return Promise.resolve(K.server ? Simpanan.soal().then(isiRuang) : null).then(function () {
          p = x;
          isian = $all('[data-jawab]');
          isian.forEach(dengar);
          // answers that were typed while the connection was gone
          var sisa = K.server ? Simpanan.tunda() : {};
          Object.keys(sisa).forEach(function (no) { p.jawab[no] = tertunda[no] = sisa[no]; });
          isiDari(p.jawab);
          $('[data-tunggu]').hidden = true;
          $('[data-ruang]').hidden = false;
          simpanDiam();
          detak(); setInterval(detak, 250);
        });
      }).catch(function (e) {
        if (!K.server) throw e;
        if (e.kode === 'habis' || e.kode === 'masuk') { location.replace(keLogin('ruang.html')); return; }
        $('[data-tunggu]').textContent = 'Server tidak terjangkau. Mencoba lagi… Waktumu tetap berjalan.';
        setTimeout(buka, 3000);
      });
    })();

    // the clock sits right under the site header, whose height depends on the screen
    var kepala = $('.topbar');
    function letak() { document.body.style.setProperty('--kt-kepala', (kepala && getComputedStyle(kepala).position === 'sticky' ? kepala.offsetHeight - 1 : 0) + 'px'); }
    letak(); window.addEventListener('resize', letak);

    function dengar(x) {
      x.addEventListener('input', function () {
        tertunda[x.getAttribute('data-jawab')] = nilaiDari(x);
        status.textContent = 'Menyimpan…';
        titik();
        clearTimeout(timer); timer = setTimeout(simpanDiam, K.server ? 1200 : 400);
      });
      // Enter goes to the next answer
      x.addEventListener('keydown', function (ev) {
        if (ev.key !== 'Enter' || x.type === 'checkbox') return;
        ev.preventDefault();
        var y = isian[isian.indexOf(x) + 1];
        if (y) y.focus();
      });
    }
    window.addEventListener('pagehide', simpanAkhir);
    window.addEventListener('online', simpanDiam);
    document.addEventListener('visibilitychange', function () { if (document.hidden) simpanAkhir(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) location.reload(); });
    // the same contest open in a second tab: show what was typed there
    window.addEventListener('storage', function (ev) {
      if (ev.key !== Simpanan.KEY || !p || tamat) return;
      Simpanan.ambil(K).then(function (x) {
        if (!x || x.kumpul) { tamat = true; keluar(); return; }
        if (!Object.keys(tertunda).length) isiDari(x.jawab);
      }).catch(function () {});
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

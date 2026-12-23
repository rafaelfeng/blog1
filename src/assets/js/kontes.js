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
          ['mulai', 'selesai', 'hasil', 'durasi', 'medali', 'rilis', 'unggah', 'isian', 'uraian', 'terdaftar', 'pendaftar', 'sertifikat'].forEach(function (n) { K[n] = r[n]; });
          K.pengumuman = r.pengumuman || [];
          if (K.dinamis) kenalkan(r);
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
      // deadline (a manager can give more time), announcements, answers to own questions
      denyut: function () {
        var t0 = Date.now();
        return S.rpc('kontes_denyut', { slug: K.slug }).then(function (r) { selisih = Math.round(r.sekarang - (t0 + Date.now()) / 2); K.pengumuman = r.pengumuman; return r.ikut; });
      },
      tanya: function (no, isi) { return S.rpc('kontes_tanya', { slug: K.slug, soal: no, isi: isi }); },
      ikuti: function (ya) { return S.rpc('kontes_ikuti', { slug: K.slug, ya: ya }); },
      umpan: function (n, isi) { return S.rpc('kontes_umpan', { slug: K.slug, nilai: n, isi: isi }); },
      soal: function () { return S.rpc('kontes_soal', { slug: K.slug }); },
      hasil: function () { return S.rpc('kontes_hasil', { slug: K.slug }); },
      foto: function (id) { return S.rpc('kontes_foto', { foto: id }).then(function (t) { return 'data:image/jpeg;base64,' + t; }); },
      tambahFoto: function (no, data) { return S.rpc('kontes_foto_tambah', { slug: K.slug, no: no, data: data }).then(function (f) { beriTahu(); return f; }); },
      hapusFoto: function (id) { return S.rpc('kontes_foto_hapus', { foto: id }).then(beriTahu); },
    };
  }

  // ---------------------------------------------------------------- list
  var STATUSKU = { terdaftar: 'Kamu terdaftar', kerja: 'Sedang kamu kerjakan', kumpul: 'Sudah kamu kumpulkan' };
  // "2 hari lagi": for cards, where a running clock would only distract
  function kiraKira(ms) { var m = Math.round(ms / 60000); return m < 60 ? Math.max(1, m) + ' menit' : m < 2880 ? Math.round(m / 60) + ' jam' : Math.round(m / 1440) + ' hari'; }
  function susun() {
    var now = Date.now() + selisihDaftar;
    $all('[data-kartu]').forEach(function (c) {
      var k = { mulai: Number(c.getAttribute('data-mulai')), selesai: Number(c.getAttribute('data-selesai')) }, s = Lib.status(k, now);
      var pil = $('[data-status]', c), grup = $('[data-grup="' + s + '"] ol'), kapan = $('[data-kapan]', c);
      if (!kapan) { kapan = el('span', 'mono-dim'); kapan.setAttribute('data-kapan', ''); $('.kt-card-top', c).appendChild(kapan); }
      kapan.textContent = s === 'nanti' ? 'Mulai ' + kiraKira(k.mulai - now) + ' lagi' : s === 'jalan' ? 'Ditutup ' + kiraKira(k.selesai - now) + ' lagi' : '';
      if (c.parentNode === grup && pil.getAttribute('data-status') === s) return;
      pil.setAttribute('data-status', s); pil.textContent = STATUS[s];
      grup.appendChild(c);
    });
    $all('[data-grup]').forEach(function (g) {
      var s = g.getAttribute('data-grup'), x = $all('[data-kartu]', g), ol = $('ol', g), ke = s === 'selesai' ? -1 : 1, n = s === 'nanti' ? 'data-mulai' : 'data-selesai';
      // next one first; of the finished contests the newest
      var urut = x.slice().sort(function (p, q) { return ke * (p.getAttribute(n) - q.getAttribute(n)); });
      if (urut.some(function (c, i) { return c !== x[i]; })) urut.forEach(function (c) { ol.appendChild(c); });
      if (s === 'selesai') lipat(g, urut);
      g.hidden = !x.length;
    });
    var kosong = $('[data-kosong]');
    if (kosong) kosong.hidden = !!$('[data-kartu]') || menunggu;
  }
  var terbuka = false;
  function lipat(g, x) {
    var b = $('[data-semua]', g);
    x.forEach(function (c, i) { c.hidden = !terbuka && i >= 6; });
    if (terbuka || x.length <= 6) { if (b) b.remove(); return; }
    if (!b) { b = el('button', 'btn btn-ghost'); b.type = 'button'; b.setAttribute('data-semua', ''); b.addEventListener('click', function () { terbuka = true; susun(); }); g.appendChild(b); }
    b.textContent = 'Tampilkan semua (' + x.length + ')';
  }
  // Contests that were made on the site (kelola-kontes.html) are not in the page: ask the server.
  // The last answer is shown at once and replaced when the new one is there.
  var SIMPAN_DAFTAR = 'pb.kontes-daftar', selisihDaftar = 0, menunggu = false;
  function kartuServer(k) {
    var li = el('li', 'kt-card'), kiri = el('div'), atas = el('p', 'kt-card-top'), pil = el('span', 'kt-status'), h = el('h3'), a = el('a', null, k.nama);
    li.setAttribute('data-kartu', ''); li.setAttribute('data-server', k.slug); li.setAttribute('data-mulai', k.mulai); li.setAttribute('data-selesai', k.selesai);
    pil.setAttribute('data-status', '');
    atas.appendChild(pil);
    a.href = 'ikut/index.html?k=' + encodeURIComponent(k.slug); h.appendChild(a);
    kiri.appendChild(atas); kiri.appendChild(h);
    if (k.penyelenggara) kiri.appendChild(el('p', 'mono-dim', 'Oleh ' + k.penyelenggara));
    kiri.appendChild(el('p', 'kt-card-desc', k.deskripsi));
    li.appendChild(kiri); li.appendChild(fakta([['Mulai', Lib.waktu(k.mulai)], ['Ditutup', Lib.waktu(k.selesai)], ['Waktu kerja', Lib.lama(k.durasi)], ['Soal', Lib.jumlahSoal(k)], k.pendaftar ? ['Peserta', k.pendaftar + ' orang'] : null].filter(Boolean)));
    return li;
  }
  function pasang(d) {
    $all('[data-server]').forEach(function (x) { x.remove(); });
    d.forEach(function (k) { $('[data-grup] ol').appendChild(kartuServer(k)); });
    susun();
  }
  function tandai(status) {
    Object.keys(status).forEach(function (slug) {
      var c = $('[data-server="' + slug + '"]') || ($('a[href="' + slug + '/index.html"]') || { closest: function () { return null; } }).closest('[data-kartu]');
      if (!c || $('.kt-ku', c)) return;
      $('.kt-card-top', c).appendChild(el('span', 'kt-ku', STATUSKU[status[slug]]));
    });
  }
  function dariServer() {
    var S = window.PBServer, kabar = $('[data-muat]');
    if (!S || !kabar) return;
    var lama = null, akun = window.PBAkun && window.PBAkun.get();
    try { lama = JSON.parse(localStorage.getItem(SIMPAN_DAFTAR) || 'null'); } catch (e) {}
    if (Array.isArray(lama)) pasang(lama);
    menunggu = true; kabar.hidden = Array.isArray(lama); kabar.className = 'kt-muat'; kabar.textContent = 'Memuat kontes terbaru…'; susun();
    S.rpc('kontes_daftar', {}, { tamu: true }).then(function (d) {
      menunggu = false; kabar.hidden = true;
      if (d[0] && d[0].sekarang) selisihDaftar = d[0].sekarang - Date.now();
      try { localStorage.setItem(SIMPAN_DAFTAR, JSON.stringify(d)); } catch (e) {}
      if (JSON.stringify(d.map(tanpaJam)) !== JSON.stringify((lama || []).map(tanpaJam)) || !lama) pasang(d); else susun();
      if (akun && akun.server) S.rpc('kontes_statusku').then(tandai, function () {});
    }).catch(function (e) {
      menunggu = false;
      kabar.hidden = false; kabar.className = 'kt-muat no'; kabar.textContent = (e.net ? 'Server tidak terjangkau.' : 'Kontes terbaru belum bisa dimuat.') + (lama ? ' Daftar di bawah mungkin belum terbaru. ' : ' ');
      var b = el('button', 'btn btn-ghost', 'Coba lagi'); b.type = 'button'; b.addEventListener('click', dariServer); kabar.appendChild(b);
      susun();
    });
  }
  function tanpaJam(k) { var x = Object.assign({}, k); delete x.sekarang; return x; }
  function fakta(isi) {
    var dl = el('dl', 'kt-facts');
    isi.forEach(function (x) { var d = el('div'); d.appendChild(el('dt', null, x[0])); d.appendChild(el('dd', null, x[1])); dl.appendChild(d); });
    return dl;
  }
  if ($('[data-grup]')) { susun(); dariServer(); setInterval(susun, 10000); return; }

  var cfg = $('[data-kontes]');
  if (!cfg) return;
  var K = JSON.parse(cfg.textContent);
  // kontes/ikut/ serves every contest that was made on the site: ?k=<slug>
  var Q = '';
  if (K.dinamis) {
    K.slug = new URLSearchParams(location.search).get('k') || '';
    if (!/^[a-z0-9-]{1,80}$/.test(K.slug)) { location.replace('../index.html'); return; }
    Q = '?k=' + K.slug;
  }
  // official contests run on the server's clock: the difference with this device, in ms
  var selisih = 0;
  function kini() { return Date.now() + selisih; }
  var Simpanan = K.server ? Jauh() : Lokal;
  if ($('[data-ruang]')) ruang(); else detail();

  // the server knows only its own members, not the older hand-made accounts
  function perluMasuk() { var a = window.PBAkun && window.PBAkun.get(); return K.server ? !(a && a.server) : K.perluAkun && !a; }
  function keLogin(ke) { return ROOT + 'login.html?next=' + encodeURIComponent(new URL(ke, location.href).pathname + Q); }

  // name, times and rules of a contest that is not in the page
  var kenal = '';
  function kenalkan(r) {
    var baru = JSON.stringify([r.nama, r.deskripsi, r.aturan, r.mulai, r.selesai, r.hasil, r.durasi, r.unggah, r.isian, r.uraian, r.penyelenggara, r.pendaftar]);
    if (baru === kenal) return;
    kenal = baru; K.nama = r.nama;
    document.title = document.title.replace(/^[^·]*/, r.nama + ' ');
    $all('[data-k-nama]').forEach(function (x) { x.textContent = r.nama; });
    var ket = $('[data-k-deskripsi]'), f = $('[data-k-fakta]'), at = $('[data-k-aturan]');
    if (ket) { ket.textContent = r.deskripsi; ket.hidden = !r.deskripsi; }
    if (f) { var d = fakta([['Mulai', Lib.waktu(r.mulai)], ['Ditutup', Lib.waktu(r.selesai)], ['Hasil', Lib.waktu(r.hasil)], ['Waktu kerja', Lib.lama(r.durasi)], ['Soal', Lib.jumlahSoal(r)], r.pendaftar ? ['Peserta', r.pendaftar + ' orang'] : null].filter(Boolean)); f.replaceChildren.apply(f, Array.prototype.slice.call(d.childNodes)); }
    if (at) at.replaceChildren.apply(at, Lib.aturan(r, true).map(function (t) { return el('li', null, t); }));
    var draf = $('[data-k-draf]');
    if (draf) draf.hidden = r.terbit;
    var oleh = $('[data-k-oleh]');
    if (oleh) { oleh.textContent = r.penyelenggara ? 'Oleh ' + r.penyelenggara : ''; oleh.hidden = !r.penyelenggara; }
  }

  // announcements, newest first; `baru`: numbers that were not seen before get a mark
  function daftarPengumuman(x, baru) {
    x.replaceChildren.apply(x, (K.pengumuman || []).map(function (p) {
      var li = el('li', baru && baru[p.no] ? 'baru' : null);
      li.appendChild(el('p', null, p.isi)); li.appendChild(el('span', 'mono-dim', new Date(p.waktu).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' WIB'));
      return li;
    }));
  }

  // ---------------------------------------------------------------- photos of essay answers
  // smaller JPEG of a photo, as base64: at most 1600 px and about 500 KB
  function kecilkan(file) {
    return new Promise(function (ok, no) {
      var g = new Image(), u = URL.createObjectURL(file);
      g.onload = function () {
        URL.revokeObjectURL(u);
        var c = document.createElement('canvas'), sisi = 1600, mutu = 0.72, t = '';
        for (var i = 0; i < 6; i++) {
          var z = Math.min(1, sisi / Math.max(g.naturalWidth, g.naturalHeight));
          c.width = Math.max(1, Math.round(g.naturalWidth * z)); c.height = Math.max(1, Math.round(g.naturalHeight * z));
          var x = c.getContext('2d');
          x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(g, 0, 0, c.width, c.height);
          t = c.toDataURL('image/jpeg', mutu).split(',')[1];
          if (t.length < 700000) break;
          if (mutu > 0.5) mutu -= 0.12; else sisi -= 300;
        }
        ok(t);
      };
      g.onerror = function () { URL.revokeObjectURL(u); no(new Error('bukan foto')); };
      g.src = u;
    });
  }
  var GALAT_FOTO = { tutup: 'Waktu mengunggah sudah habis.', 'bukan foto': 'Berkas ini bukan foto yang bisa dibaca. Pakai JPG atau PNG.', 'terlalu besar': 'Foto terlalu besar.',
    maksimal: 'Paling banyak 6 foto untuk satu soal.', penuh: 'Penyimpanan foto di situs penuh. Segera hubungi panitia.', habis: 'Sesimu berakhir. Masuk lagi di tab lain.', masuk: 'Sesimu berakhir. Masuk lagi di tab lain.' };
  function bukaFoto(src) {
    var d = el('dialog', 'kt-foto-besar'), g = el('img'), t = el('button', 'btn', 'Tutup');
    g.src = src; g.alt = 'Foto jawaban'; t.type = 'button';
    t.addEventListener('click', function () { d.close(); });
    d.addEventListener('close', function () { d.remove(); });
    d.appendChild(t); d.appendChild(g); document.body.appendChild(d); d.showModal();
  }
  // p.foto: the photos of this participant; berubah() after every change
  function kotakFoto(no, p, berubah) {
    var kotak = el('div', 'kt-foto'), daftar = el('ul'), label = el('label', 'btn btn-ghost', 'Tambah foto jawaban nomor ' + no), pilih = el('input'), kabar = el('p', 'mono-dim');
    pilih.type = 'file'; pilih.accept = 'image/*'; pilih.multiple = true; pilih.setAttribute('data-foto', no);
    kabar.setAttribute('role', 'status');
    label.appendChild(pilih); kotak.appendChild(daftar); kotak.appendChild(label); kotak.appendChild(kabar);
    function milik() { return p.foto.filter(function (f) { return f.no === no; }); }
    function bicara(t, salah) { kabar.textContent = t; kabar.classList.toggle('kt-galat', !!salah); }
    function gambar() {
      daftar.replaceChildren.apply(daftar, milik().map(function (f, i) {
        var li = el('li'), b = el('button', 'kt-foto-kecil'), g = el('img'), h = el('button', 'kt-foto-hapus', 'Hapus');
        b.type = h.type = 'button'; g.alt = 'Foto ' + (i + 1) + ' soal ' + no;
        if (f.src) g.src = f.src; else Simpanan.foto(f.id).then(function (s) { f.src = g.src = s; }, function () { g.alt = 'Foto ' + (i + 1) + ' (belum bisa ditampilkan)'; });
        b.appendChild(g); b.addEventListener('click', function () { if (f.src) bukaFoto(f.src); });
        h.addEventListener('click', function () {
          h.disabled = true;
          Simpanan.hapusFoto(f.id).then(function () { p.foto.splice(p.foto.indexOf(f), 1); bicara('Foto dihapus.'); gambar(); berubah(); }, function (e) { h.disabled = false; bicara(GALAT_FOTO[e.kode] || 'Belum terhapus. Periksa koneksimu.', true); });
        });
        li.appendChild(b); li.appendChild(h);
        return li;
      }));
      daftar.hidden = !milik().length;
      if (!kabar.textContent) bicara(milik().length ? '' : 'Belum ada foto. Foto kertasmu dengan terang dan tegak, satu halaman per foto.');
    }
    pilih.addEventListener('change', function () {
      var files = Array.prototype.slice.call(pilih.files), n = 0;
      pilih.value = ''; pilih.disabled = true; label.classList.add('sibuk');
      files.reduce(function (janji, file) {
        return janji.then(function () {
          bicara('Mengunggah foto ' + (n + 1) + ' dari ' + files.length + '…');
          return kecilkan(file).then(function (t) {
            return Simpanan.tambahFoto(no, t).then(function (f) { f.src = 'data:image/jpeg;base64,' + t; p.foto.push(f); n++; gambar(); berubah(); });
          });
        });
      }, Promise.resolve()).then(function () { bicara(n + ' foto tersimpan di server.'); }, function (e) {
        bicara((n ? n + ' foto tersimpan. ' : '') + (GALAT_FOTO[e.kode || e.message] || 'Foto belum terkirim. Periksa koneksi lalu coba lagi.'), true);
      }).then(function () { pilih.disabled = false; label.classList.remove('sibuk'); });
    });
    gambar();
    return kotak;
  }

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
      Simpanan.mulai(K).then(function () { location.href = 'ruang.html' + Q; }, function (e) {
        isi(el('p', 'kt-galat', e.message === 'tutup' ? 'Kontes tidak sedang dibuka.' : K.server ? galatServer(e) : 'Peramban ini tidak mengizinkan penyimpanan, jadi jawabanmu tidak bisa disimpan. Matikan mode privat lalu coba lagi.'));
      });
    }
    function galatServer(e) {
      setTimeout(function () { gambar = ''; }, 5000); // the button comes back for another try
      return e.net ? 'Server tidak terjangkau. Periksa koneksimu.' : e.kode === 'habis' || e.kode === 'masuk' ? 'Sesimu berakhir. Masuk lagi.' : e.kode === 'pemeriksa' ? 'Kamu korektor kontes ini, jadi tidak bisa ikut sebagai peserta.' : e.kode === 'peserta penuh' ? 'Jumlah peserta kontes ini sudah penuh.' : 'Belum bisa mulai (' + e.message + ').';
    }
    // before the start: signing up, and close to the start a waiting room that opens by itself
    function sebelum(now) {
      var dekat = K.mulai - now < 600000, akun = !perluMasuk();
      isi(hitung('Dimulai dalam', K.mulai));
      if (!K.server) return;
      if (!akun) { box.appendChild(el('p', null, 'Masuk dulu supaya bisa langsung mulai.')); box.appendChild(tautan('Masuk', keLogin('index.html'))); return; }
      if (K.terdaftar) box.appendChild(el('p', 'kt-siap', '✓ Kamu sudah terdaftar.' + (dekat ? ' Biarkan halaman ini terbuka. Tombol mulai muncul sendiri.' : '')));
      else if (K.terdaftar === false) box.appendChild(tombol('Daftar kontes ini', ikuti(true)));
      var b = tombol('Simpan ke kalender', kalender, true); b.style.marginTop = '8px'; if (!dekat) box.appendChild(b);
      if (K.terdaftar && !dekat) { var x = el('button', 'linklike', 'Batalkan pendaftaran'); x.type = 'button'; x.addEventListener('click', ikuti(false)); var q = el('p', 'kt-batal'); q.appendChild(x); box.appendChild(q); }
    }
    function ikuti(ya) {
      return function (ev) {
        ev.currentTarget.disabled = true;
        Simpanan.ikuti(ya).then(function () { K.terdaftar = ya; K.pendaftar += ya ? 1 : -1; tampil(); }, function (e) { gambar = ''; tampil(); box.appendChild(el('p', 'kt-galat', galatServer(e).replace('Belum bisa mulai', 'Belum bisa mendaftar'))); });
      };
    }
    function kalender() {
      function t(ms) { return new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''); }
      function a(x) { return String(x || '').replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n'); }
      var url = location.href.split('#')[0];
      var isi_ = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//kontes//ID', 'BEGIN:VEVENT', 'UID:' + K.slug + '@' + location.host, 'DTSTAMP:' + t(Date.now()), 'DTSTART:' + t(K.mulai), 'DTEND:' + t(K.selesai), 'SUMMARY:' + a(K.nama), 'DESCRIPTION:' + a('Waktu kerja: ' + Lib.lama(K.durasi) + '. ' + url), 'URL:' + url, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + a(K.nama), 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      var l = el('a'); l.href = URL.createObjectURL(new Blob([isi_], { type: 'text/calendar' })); l.download = K.slug + '.ics'; l.click(); setTimeout(function () { URL.revokeObjectURL(l.href); }, 10000);
    }
    var pengumumanLama = '';
    function pengumuman() {
      var x = $('[data-pengumuman]'), kini_ = JSON.stringify(K.pengumuman || []);
      if (!x || kini_ === pengumumanLama) return;
      pengumumanLama = kini_; x.hidden = !(K.pengumuman || []).length; daftarPengumuman($('ul', x));
    }
    // redraws the buttons only when the situation changes, so the keyboard focus stays put
    function tampil() {
      var now = kini(), s = Lib.status(K, now);
      if (p && !p.kumpul && now >= p.batas) p.kumpul = p.batas;
      var g = [s, p ? (p.gugur ? 'gugur' : p.kumpul ? 'kumpul' : 'kerja') : '', !!K.terdaftar, s === 'nanti' && K.mulai - now < 600000].join('|');
      if (g !== gambar) {
        gambar = g;
        pil.setAttribute('data-status', s); pil.textContent = STATUS[s];
        if (p && p.gugur) isi(el('p', 'kt-galat', 'Kamu didiskualifikasi dari kontes ini.'), p.alasan ? el('p', null, 'Alasan panitia: ' + p.alasan) : null);
        else if (p && !p.kumpul) isi(hitung('Sisa waktumu', p.batas), tautan('Lanjutkan mengerjakan', 'ruang.html' + Q));
        else if (p) isi(el('p', null, 'Kamu sudah mengumpulkan jawaban.'), K.jenis === 'latihan' && s === 'jalan' ? tombol('Ulangi dari awal', ulang, true) : null);
        else if (s === 'nanti') sebelum(now);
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
      if (K.server) { pengumuman(); unggah(now); if (now >= K.hasil && K.rilis !== false) hasilServer(); return; }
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
    // photos can still be sent for some minutes after handing in
    var kotakUnggah = null;
    function unggah(now) {
      var boleh = p && p.kumpul && !p.gugur && K.uraian > 0 && now < p.batasFoto;
      if (!boleh) { if (kotakUnggah) { kotakUnggah.remove(); kotakUnggah = null; } return; }
      if (kotakUnggah) { $('[data-sisa]', kotakUnggah).textContent = Lib.jam(p.batasFoto - now); return; }
      var x = kotakUnggah = el('section', 'kt-bagian kt-unggah'), t = el('p', null, 'Sisa waktu mengunggah foto jawaban: '), j = el('strong');
      j.setAttribute('data-sisa', ''); t.appendChild(j);
      x.id = 'unggah'; x.appendChild(el('h2', null, 'Foto jawaban uraian')); x.appendChild(t);
      $('[data-hasil]').parentNode.insertBefore(x, $('[data-hasil]'));
      Simpanan.soal().then(function (soal) {
        soal.forEach(function (q) { if (q.jenis === 'uraian') { x.appendChild(el('h3', null, 'Soal ' + q.no)); x.appendChild(kotakFoto(q.no, p, function () {})); } });
      }, function () { x.remove(); setTimeout(function () { kotakUnggah = null; }, 4000); });
    }
    function ulang() { Simpanan.ulang(K).then(function () { location.reload(); }); }

    // own result and solutions: after handing in, or for everyone once the contest is over
    function hasil(s) {
      var bahas = $('[data-pembahasan]');
      if (bahas && !K.server) bahas.hidden = !((p && p.kumpul) || (!p && s === 'selesai'));
      if (!p || !p.kumpul || p.gugur || (K.server && dariServer)) return;
      var out = $('[data-hasil]');
      out.hidden = false;
      if (!K.kunciTerbit) {
        out.textContent = '';
        out.appendChild(el('h2', null, 'Hasilmu'));
        out.appendChild(el('p', null, K.server ? (kini() >= K.hasil && K.rilis === false ? 'Jawabanmu tersimpan. Panitia masih memeriksa jawaban uraian; nilai, pembahasan, dan papan skor muncul di halaman ini setelah diumumkan.' : 'Jawabanmu tersimpan di server. Nilai, pembahasan, dan papan skor muncul di halaman ini pada waktu pengumuman hasil, ' + Lib.waktu(K.hasil) + '.') : kini() < K.hasil ? 'Jawabanmu tersimpan di peramban ini. Nilai dan pembahasan keluar bersama pengumuman hasil; buka lagi halaman ini dari perangkat yang sama.' : 'Hasil sedang disiapkan. Halaman ini memuat ulang sendiri saat hasilnya siap.'));
        if (K.server) kotakUmpan(out);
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
      if (n.uraian && Object.keys(n.uraian).length) out.appendChild(el('p', null, 'Bagian A ' + n.isian + ' / ' + n.maks_isian + ', Bagian B ' + (n.nilai - n.isian) + ' / ' + (n.maks - n.maks_isian)));
      out.appendChild(el('p', null, (n.uraian && Object.keys(n.uraian).length ? 'Isian: ' : '') + n.benar + ' benar, ' + n.salah + ' salah, ' + n.kosong + ' kosong' + (m ? (K.server ? '. Medali ' : '. Setara medali ') + m.toLowerCase() + '.' : '.')));
    }

    // what the participant thought of the contest; can be changed later
    function kotakUmpan(out) {
      var d = el('details', 'kt-umpan'), pilih = el('div', 'kk-skor'), t = el('textarea'), b = el('button', 'btn', 'Kirim masukan'), kabar = el('p', 'mono-dim'), n = p.umpan ? p.umpan.nilai : 0, l = el('label', 'kk-isian');
      d.appendChild(el('summary', null, p.umpan ? 'Masukanmu sudah terkirim. Ubah?' : 'Bagaimana kontesnya? Beri masukan'));
      pilih.setAttribute('role', 'radiogroup'); pilih.setAttribute('aria-label', 'Nilai kontes, 1 kurang sampai 5 sangat baik');
      [1, 2, 3, 4, 5].forEach(function (i) { var w = el('label'), r = el('input'); r.type = 'radio'; r.name = 'umpan'; r.checked = i === n; r.addEventListener('change', function () { n = i; }); w.appendChild(r); w.appendChild(el('span', null, i)); pilih.appendChild(w); });
      t.rows = 3; t.maxLength = 1000; t.value = p.umpan ? p.umpan.isi : ''; l.appendChild(el('span', null, 'Komentar (boleh kosong)')); l.appendChild(t);
      b.type = 'button'; kabar.setAttribute('role', 'status');
      b.addEventListener('click', function () {
        if (!n) { kabar.textContent = 'Pilih angka 1 sampai 5 dulu.'; return; }
        b.disabled = true;
        Simpanan.umpan(n, t.value).then(function () { p.umpan = { nilai: n, isi: t.value }; kabar.textContent = 'Terima kasih, masukanmu terkirim.'; }, function () { kabar.textContent = 'Belum terkirim. Periksa koneksimu.'; }).then(function () { b.disabled = false; });
      });
      d.appendChild(el('p', 'mono-dim', '1 = kurang, 5 = sangat baik. Panitia melihatnya tanpa namamu.')); d.appendChild(pilih); d.appendChild(l); d.appendChild(b); d.appendChild(kabar);
      out.appendChild(d);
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
        // once the results are out they come first; schedule and rules move to the end
        var dua = $('.kt-dua'); dua.parentNode.appendChild(dua);
        if (h.nilai && !(p && p.gugur)) {
          tampilNilai(h.nilai);
          var out = $('[data-hasil]'), papanKu = Lib.peringkat(h.papan, K.medali), ku = papanKu.filter(function (b) { return b.saya; })[0];
          if (ku) out.appendChild(el('p', null, 'Peringkat ' + ku.rank + ' dari ' + papanKu.length + ' peserta.'));
          if (h.kode) { var ser = el('p', 'akun-actions'), as = tautan('Lihat dan unduh sertifikat', ROOT + 'sertifikat.html?kode=' + h.kode); ser.appendChild(as); out.appendChild(ser); }
          if (p) kotakUmpan(out);
        }
        var ol = $('[data-pembahasan] ol');
        ol.textContent = '';
        h.soal.forEach(function (q) {
          var li = kartuSoal(q, q.jenis === 'uraian' ? 'Uraian' : 'Isian');
          var t = el('span', 'kt-tanda');
          if (h.nilai && q.jenis === 'isian') { t.className += q.benar === true ? ' ok' : q.benar === false ? ' no' : ''; t.textContent = q.benar === true ? 'Benar' : q.benar === false ? 'Salah' : 'Kosong'; }
          if (h.nilai && q.jenis === 'uraian') t.textContent = (q.nilai == null ? (q.foto ? 'Belum dinilai' : 'Tidak ada jawaban') : 'Nilai ' + q.nilai + ' / ' + q.maks);
          $('.kt-soal-head', li).appendChild(t);
          if (q.rata != null) $('.kt-soal-head .mono-dim', li).textContent += q.jenis === 'isian' ? ' · dijawab benar oleh ' + q.rata + '% peserta' : ' · rata-rata ' + q.rata + '% dari nilai penuh';
          if (q.foto) {
            var bf = el('p', 'kt-foto-milik');
            q.foto.forEach(function (id, i) {
              var b = el('button', 'btn btn-ghost', 'Foto jawabanmu ' + (i + 1)); b.type = 'button';
              b.addEventListener('click', function () { Simpanan.foto(id).then(bukaFoto, function () {}); });
              bf.appendChild(b);
            });
            li.appendChild(bf);
          }
          if (q.catatan) li.appendChild(el('p', 'kt-catatan', 'Catatan pemeriksa: ' + q.catatan));
          if (q.jenis === 'isian' && q.jawabmu) li.appendChild(el('p', 'kt-jawabmu', 'Jawabanmu: ' + q.jawabmu));
          if (q.jawaban) { var w = el('div', 'kt-kunci'); w.appendChild(el('strong', null, 'Jawaban: ')); w.appendChild(html(q.jawaban)); li.appendChild(w); }
          if (q.bahas) { var d = el('details'); d.appendChild(el('summary', null, 'Pembahasan')); d.appendChild(html(q.bahas)); li.appendChild(d); }
          ol.appendChild(li);
        });
        $('[data-pembahasan]').hidden = false;
        papanServer(h);
        gambarTikz();
      }, function () {});
    }

    // the scoreboard: everyone, or only the participant's own province; ranks are always overall
    function papanServer(h) {
      var papan = $('[data-papan]'), tabel = $('table', papan), baris = Lib.peringkat(h.papan, K.medali), saya = baris.filter(function (b) { return b.saya; })[0];
      var uraian = h.soal.filter(function (q) { return q.jenis === 'uraian'; }), prov = saya && saya.provinsi;
      var kepala = ['Peringkat', 'Nama', 'Sekolah', 'Provinsi'].concat(uraian.length ? ['Bagian A'].concat(uraian.map(function (q) { return 'Soal ' + q.no; })) : [], ['Nilai'], K.medali ? ['Penghargaan'] : []);
      function isiTabel(sempit) {
        var tr = el('tr');
        kepala.forEach(function (t) { var th = el('th', null, t); th.scope = 'col'; tr.appendChild(th); });
        $('thead', tabel).replaceChildren(tr);
        $('tbody', tabel).replaceChildren.apply($('tbody', tabel), baris.filter(function (b) { return !sempit || b.provinsi === prov; }).map(function (b) {
          var r = el('tr', b.saya ? 'kt-saya' : '');
          [b.rank, b.nama, b.sekolah, b.provinsi].concat(uraian.length ? [b.isian].concat(uraian.map(function (q) { var n = b.uraian[q.no]; return n == null ? '–' : n; })) : [], [b.nilai], K.medali ? [b.medali] : []).forEach(function (c) { r.appendChild(el('td', null, c)); });
          return r;
        }));
      }
      var lama = $('.kt-pilih', papan);
      if (lama) lama.remove();
      if (prov) {
        var pilih = el('p', 'kt-pilih');
        [['Semua peserta', false], ['Provinsiku (' + prov + ')', true]].forEach(function (x, i) {
          var b = el('button', 'btn' + (i ? ' btn-ghost' : ''), x[0]);
          b.type = 'button'; b.setAttribute('aria-pressed', String(!i));
          b.addEventListener('click', function () { $all('button', pilih).forEach(function (y) { y.classList.toggle('btn-ghost', y !== b); y.setAttribute('aria-pressed', String(y === b)); }); isiTabel(x[1]); });
          pilih.appendChild(b);
        });
        papan.insertBefore(pilih, $('.kt-tabel', papan));
      }
      isiTabel(false);
      papan.hidden = !baris.length;
      var medal = {}; baris.forEach(function (b) { if (b.medali) medal[b.medali] = (medal[b.medali] || 0) + 1; });
      var jum = $('[data-papan-ket]', papan) || papan.insertBefore(el('p', 'muted'), $('.kt-tabel', papan));
      jum.setAttribute('data-papan-ket', ''); jum.textContent = baris.length + ' peserta' + (K.medali ? ': ' + ['Emas', 'Perak', 'Perunggu'].map(function (m) { return (medal[m] || 0) + ' ' + m.toLowerCase(); }).join(', ') : '') + '.';
    }

    // the page still shows schedule and rules when the server cannot be reached
    (function awal() {
      Simpanan.ambil(K).then(function (x) { p = x; tampil(); setInterval(tampil, 500); }, function (e) {
        if (K.dinamis && e.kode === 'tidak ada') { $all('[data-k-nama]').forEach(function (x) { x.textContent = 'Kontes tidak ditemukan'; }); isi(tautan('Lihat semua kontes', '../index.html')); return; }
        isi(el('p', 'kt-galat', e.message === 'tidak ada' ? 'Kontes ini belum tersedia di server.' : 'Server tidak terjangkau. Mencoba lagi…'));
        setTimeout(awal, 5000);
      });
    })();
    // started, answered or handed in from another tab, or back from the room with the back button
    function segar() { Simpanan.ambil(K).then(function (x) { p = x; tampil(); }).catch(function () {}); }
    // the schedule can change and announcements come: a look every minute while the page is open
    if (K.server) setInterval(function () { if (!document.hidden && (kini() < K.hasil + 3600000 || K.rilis === false) && !dariServer) segar(); }, 60000);
    window.addEventListener('storage', function (ev) { if (ev.key === Simpanan.KEY) segar(); });
    window.addEventListener('pageshow', function (ev) { if (ev.persisted) segar(); });
  }

  function html(t) { var x = el('div', 'kt-html'); window.PBAman.isi(x, String(t || '').replace(/\{\{ROOT\}\}/g, ROOT)); return x; }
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
  function isiRuang(soal, p) {
    var bagian = '';
    var ol = $('[data-soal]'), indeks = $('[data-indeks]');
    ol.textContent = indeks.textContent = '';
    soal.forEach(function (q) {
      if (K.uraian && K.isian && q.jenis !== bagian) {
        bagian = q.jenis;
        ol.appendChild(el('li', 'kt-judul-bagian', bagian === 'uraian' ? 'Bagian B: Uraian' : 'Bagian A: Isian singkat'));
      }
      var li = kartuSoal(q, q.jenis === 'uraian' ? 'Uraian · paling tinggi ' + q.benar : 'Isian · benar ' + q.benar + ', salah ' + q.salah + ', kosong ' + q.kosong);
      var l;
      if (q.jenis === 'uraian') l = kotakFoto(q.no, p, function () { titikFoto(p); });
      else {
        l = el('label', 'kt-jawab');
        var x = el('input');
        x.setAttribute('data-jawab', q.no);
        x.type = 'text'; x.maxLength = 80; x.autocomplete = 'off'; x.spellcheck = false; x.setAttribute('autocapitalize', 'none');
        l.appendChild(el('span', null, 'Jawaban nomor ' + q.no)); l.appendChild(x);
        var baca = el('span', 'kt-terbaca'); baca.setAttribute('data-terbaca', q.no); l.appendChild(baca);
      }
      var ragu = el('button', 'kt-ragu', 'Tandai ragu-ragu');
      ragu.type = 'button'; ragu.setAttribute('data-ragu', q.no); ragu.setAttribute('aria-pressed', 'false');
      $('.kt-soal-head', li).appendChild(ragu);
      li.appendChild(l); ol.appendChild(li);
      var i = el('li'), a = el('a', null, q.no);
      a.href = '#soal-' + q.no; a.setAttribute('data-titik', q.no);
      if (q.jenis === 'uraian') a.setAttribute('data-uraian', q.no);
      i.appendChild(a); indeks.appendChild(i);
    });
    titikFoto(p);
    gambarTikz();
  }
  function titikFoto(p) {
    $all('[data-uraian]').forEach(function (a) { a.classList.toggle('on', p.foto.some(function (f) { return String(f.no) === a.getAttribute('data-uraian'); })); });
  }

  // how an answer is understood, so that a typing mistake shows at once
  function terbaca(t) {
    var b = Lib.terbaca(t);
    return !b.jenis ? ['', ''] : b.jenis === 'teks' ? ['Belum terbaca sebagai angka. Contoh penulisan: 12, -3/4, 2√3.', 'no'] : ['Terbaca: ' + b.teks, ''];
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
    function keluar() { location.replace('index.html' + Q + (K.server && K.uraian ? '#unggah' : '#hasil')); }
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

    // ---- marks "not sure", kept in this browser
    var RAGU = 'pb.kontes-ragu:' + K.slug, ragu = {};
    try { ragu = JSON.parse(localStorage.getItem(RAGU) || '{}') || {}; } catch (e) {}
    function tampilRagu() {
      $all('[data-ragu]').forEach(function (b) { var n = b.getAttribute('data-ragu'), ya = !!ragu[n]; b.setAttribute('aria-pressed', String(ya)); b.textContent = ya ? 'Ragu-ragu' : 'Tandai ragu-ragu'; var a = $('[data-titik="' + n + '"]'); if (a) a.classList.toggle('ragu', ya); });
    }
    function baca(x) { var b = $('[data-terbaca="' + x.getAttribute('data-jawab') + '"]'), t = terbaca(x.value); if (b) { b.textContent = t[0]; b.className = 'kt-terbaca ' + t[1]; } }

    // ---- announcements, questions and the deadline from the server
    var dilihat = null, sambung = true;
    function denyut() {
      if (tamat || habis || !K.server) return;
      Simpanan.denyut().then(function (x) {
        if (!sambung) { sambung = true; status.classList.remove('no'); status.textContent = 'Terhubung lagi'; simpanDiam(); }
        if (!x) { tamat = true; keluar(); return; } // the attempt was taken back by a manager
        if (x.gugur || (x.kumpul && !p.kumpul && kini() < x.batas)) { tamat = true; keluar(); return; }
        if (x.batas !== p.batas) { umumkanJam(x.batas > p.batas ? 'Panitia menambah waktumu.' : 'Batas waktumu berubah.'); p.batas = x.batas; p.batasFoto = x.batasFoto; if (x.batas - kini() > 300000) ingat5 = false; }
        p.tanya = x.tanya; kabarBaru();
      }, function (e) { if (e.net) { sambung = false; status.classList.add('no'); status.textContent = 'Koneksi terputus. Jawabanmu disimpan di perangkat ini dulu.'; } });
    }
    function umumkanJam(t) { var b = $('[data-r-pesan]'); $('[data-umumkan]').textContent = t; if (b) { b.textContent = t; b.hidden = false; setTimeout(function () { b.hidden = true; }, 12000); } }
    function kabarBaru() {
      var b = $('[data-r-kabar]');
      if (!b) return;
      var n = 0, baru = {}, terjawab = (p.tanya || []).filter(function (t) { return t.jawaban != null; });
      var semua = K.pengumuman.map(function (x) { return 'p' + x.no; }).concat(terjawab.map(function (x) { return 't' + x.no; }));
      if (!dilihat) { dilihat = {}; semua.forEach(function (x) { dilihat[x] = 1; }); }
      semua.forEach(function (x) { if (!dilihat[x]) { n++; if (x[0] === 'p') baru[x.slice(1)] = true; } });
      b.hidden = false; $('[data-r-kabar-n]').textContent = n || ''; $('[data-r-kabar-n]').hidden = !n;
      if (n && n !== Number(b.dataset.n || 0)) umumkanJam('Ada kabar baru dari panitia. Buka "Panitia" di atas soal.');
      b.dataset.n = n;
      daftarPengumuman($('[data-r-pengumuman]'), baru);
      $('[data-r-tanpa]').hidden = K.pengumuman.length > 0;
      $('[data-r-tanya-daftar]').replaceChildren.apply($('[data-r-tanya-daftar]'), (p.tanya || []).slice().reverse().map(function (t) {
        var li = el('li', !dilihat['t' + t.no] && t.jawaban != null ? 'baru' : null);
        li.appendChild(el('p', null, (t.soal ? 'Soal ' + t.soal + ': ' : '') + t.isi)); li.appendChild(el('p', t.jawaban != null ? 'kt-balas' : 'mono-dim', t.jawaban != null ? 'Panitia: ' + t.jawaban : 'Menunggu jawaban panitia'));
        return li;
      }));
      b._semua = semua;
    }
    function siapkanKabar(soal) {
      var b = $('[data-r-kabar]'), f = $('[data-r-tanya]');
      if (!b || !f) return;
      soal.forEach(function (q) { var o = el('option', null, 'Soal ' + q.no); o.value = q.no; f.soal.appendChild(o); });
      b.addEventListener('toggle', function () { if (b.open) { (b._semua || []).forEach(function (x) { dilihat[x] = 1; }); $('[data-r-kabar-n]').hidden = true; b.dataset.n = 0; } });
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var t = f.isi.value.trim(), k = $('[data-r-tanya-kabar]'), kirim = $('button', f);
        if (t.length < 3) { k.textContent = 'Tulis pertanyaanmu dulu.'; return; }
        kirim.disabled = true;
        Simpanan.tanya(f.soal.value ? Number(f.soal.value) : null, t).then(function () { f.isi.value = ''; k.textContent = 'Terkirim. Jawabannya muncul di sini.'; denyut(); }, function (e) { k.textContent = e.kode === 'maksimal' ? 'Paling banyak 10 pertanyaan untuk satu kontes.' : e.kode === 'tutup' ? 'Waktumu sudah habis.' : 'Belum terkirim. Periksa koneksimu.'; }).then(function () { kirim.disabled = false; });
      });
      dilihat = null; kabarBaru();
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
        status.textContent = e.kode === 'habis' || e.kode === 'masuk' ? 'Sesimu berakhir. Masuk lagi di tab lain, lalu kembali ke sini.' : e.net && K.server ? 'Koneksi terputus. Jawabanmu aman di perangkat ini dan dikirim lagi otomatis.' : 'Belum tersimpan. Jangan tutup halaman ini.';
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
      if (sisa <= 300000 && sisa > 0 && !ingat5) { ingat5 = true; umumkanJam('Sisa waktu kurang dari lima menit.'); }
      // answers are saved while typing; the store refuses anything after the deadline
      if (sisa <= 1000 && timer) simpanDiam();
      if (sisa <= 0) {
        if (dialog.open) dialog.close();
        habis = true;
        (K.server ? simpan().catch(function () {}) : Promise.resolve()).then(function () { tamat = true; keluar(); });
      }
    }

    $('.kt-bar-nama').href = 'index.html' + Q;
    if (perluMasuk()) { location.replace(keLogin('index.html')); return; }
    (function buka() {
      Simpanan.ambil(K).then(function (x) {
        if (!x || x.kumpul || (!K.server && !K.soalTerbit)) { location.replace('index.html' + Q); return null; }
        return Promise.resolve(K.server ? Simpanan.soal().then(function (soal) { isiRuang(soal, x); p = x; siapkanKabar(soal); }) : null).then(function () {
          p = x;
          isian = $all('[data-jawab]');
          isian.forEach(dengar);
          // answers that were typed while the connection was gone
          var sisa = K.server ? Simpanan.tunda() : {};
          Object.keys(sisa).forEach(function (no) { p.jawab[no] = tertunda[no] = sisa[no]; });
          isiDari(p.jawab);
          $('[data-tunggu]').hidden = true;
          $('[data-ruang]').hidden = false;
          isian.forEach(baca); tampilRagu();
          $all('[data-ragu]').forEach(function (b) { b.addEventListener('click', function () { var n = b.getAttribute('data-ragu'); if (ragu[n]) delete ragu[n]; else ragu[n] = 1; try { localStorage.setItem(RAGU, JSON.stringify(ragu)); } catch (e) {} tampilRagu(); }); });
          simpanDiam();
          detak(); setInterval(detak, 250);
          if (K.server) setInterval(denyut, 30000);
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
        titik(); baca(x);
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
    window.addEventListener('online', function () { simpanDiam(); denyut(); });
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
        var nomor = function (x) { return x.getAttribute('data-jawab') || x.getAttribute('data-uraian'); };
        var kosong = isian.filter(function (x) { return !terisi(x); }).map(nomor), salahBaca = isian.filter(function (x) { return x.type === 'text' && terbaca(x.value)[1]; }).map(nomor);
        var tanpaFoto = $all('[data-uraian]:not(.on)').map(nomor), yakin = Object.keys(ragu).filter(function (n) { return $('[data-ragu="' + n + '"]'); });
        var isi = $('[data-dialog-isi]'), ul = el('ul', 'kt-ringkas');
        function satu(t, no) {
          if (!no.length) return;
          var li = el('li', null, t + ' '); no.forEach(function (n) { var a = el('a', null, n); a.href = '#soal-' + n; a.addEventListener('click', function () { dialog.close(); }); li.appendChild(a); li.appendChild(document.createTextNode(' ')); }); ul.appendChild(li);
        }
        satu('Masih kosong: soal', kosong); satu('Belum ada foto: soal', tanpaFoto); satu('Tidak terbaca sebagai angka: soal', salahBaca); satu('Ditandai ragu-ragu: soal', yakin);
        isi.replaceChildren(ul.children.length ? ul : el('p', null, 'Semua soal sudah terisi.'), el('p', null, 'Setelah dikumpulkan, jawaban tidak bisa diubah.' + (K.server && K.uraian && K.unggah ? ' Foto uraian masih bisa diunggah selama ' + K.unggah + ' menit.' : '')));
        dialog.returnValue = '';
        dialog.showModal();
      });
    });
    dialog.addEventListener('close', function () { if (dialog.returnValue === 'ya') kumpul(); });
  }
})();

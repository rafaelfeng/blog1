// jadi-pengajar.html: the application of a new tutor. The draft stays in this browser until it is sent,
// also while a visitor makes an account. The server keeps one row per account (kursus_lamar) with
// jenjang, bidang, pengalaman and bio; education and link are written into pengalaman as lines.
(function () {
  'use strict';
  var f = document.querySelector('[data-lamaran]'), S = window.PBServer, Akun = window.PBAkun, DRAF = 'pb.lamaran';
  if (!f || !S || !Akun) return;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function buat(tag, teks, kelas) { var x = document.createElement(tag); if (teks) x.textContent = teks; if (kelas) x.className = kelas; return x; }
  var kabar = $('[data-lm-kabar]'), kirim = $('[data-lm-kirim]'), draf = $('[data-lm-draf]'), status = $('[data-lm-status]'), tulis = $('[data-lm-tulis]'), alur = $('[data-lm-alur]').children;
  var TEKS = ['lain', 'pendidikan', 'pengalaman', 'tautan', 'bio'], BIDANG = $all('[name=bidang]', f).map(function (x) { return x.value; }), a = Akun.get(), punya = null;

  function pilihan(n) { return $all('[name=' + n + ']:checked', f).map(function (x) { return x.value; }); }
  function baca() { var d = { jenjang: pilihan('jenjang'), bidang: pilihan('bidang') }; TEKS.forEach(function (n) { d[n] = f.elements[n].value; }); return d; }
  function isi(d) {
    ['jenjang', 'bidang'].forEach(function (n) { $all('[name=' + n + ']', f).forEach(function (x) { x.checked = (d[n] || []).indexOf(x.value) >= 0; }); });
    TEKS.forEach(function (n) { f.elements[n].value = d[n] || ''; });
    lukis();
  }
  function namaBidang(d) { return d.bidang.concat(d.lain.trim() || []).join(', '); }
  // to and from the four fields of the server
  function keServer(d) {
    var awal = [d.pendidikan.trim() && 'Pendidikan: ' + d.pendidikan.trim(), d.tautan.trim() && 'Tautan: ' + d.tautan.trim()].filter(Boolean);
    return { jenjang: d.jenjang, bidang: namaBidang(d), pengalaman: awal.concat(awal.length ? '' : [], d.pengalaman.trim()).join('\n'), bio: d.bio.trim() };
  }
  function dariServer(g) {
    var d = { jenjang: g.jenjang, bidang: [], pendidikan: '', tautan: '', bio: g.bio }, lain = [];
    String(g.bidang || '').split(/\s*,\s*/).forEach(function (b) { var ada = BIDANG.filter(function (x) { return x.toLowerCase() === b.toLowerCase(); })[0]; if (ada) d.bidang.push(ada); else if (b) lain.push(b); });
    d.lain = lain.join(', ');
    d.pengalaman = String(g.pengalaman || '').replace(/^Pendidikan: (.*)\n?/, function (m, x) { d.pendidikan = x; return ''; }).replace(/^Tautan: (.*)\n?/, function (m, x) { d.tautan = x; return ''; }).trim();
    return d;
  }

  function lukis() {
    var d = baca(), n = d.pengalaman.trim().length, nama = a ? String(a.nama || '') : '';
    $('[data-lm-hitung]').textContent = n < 20 ? 'Minimal 20 huruf' + (n ? ', kurang ' + (20 - n) : '') + '.' : n + ' dari 2.300 huruf.';
    $('[data-lm-nama]').textContent = nama || 'Namamu';
    $('[data-lm-inisial]').textContent = nama ? nama.split(/\s+/).slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase() : '?';
    $('[data-lm-bidang]').textContent = [namaBidang(d), d.jenjang.join(', ')].filter(Boolean).join(' · ') || 'Bidang yang kamu pilih';
    $('[data-lm-bio]').textContent = d.bio.trim() || 'Perkenalanmu muncul di sini.';
  }
  var jam;
  // the owner is kept with the draft: on a shared computer it is not offered to another account
  function simpan() { try { localStorage.setItem(DRAF, JSON.stringify({ u: a ? a.id : '', d: baca() })); draf.textContent = 'Draf tersimpan di perangkat ini'; } catch (e) {} }
  function ambilDraf() { try { var x = JSON.parse(localStorage.getItem(DRAF)); return x && x.d && (!x.u || a && x.u === a.id) ? x.d : null; } catch (e) { return null; } }
  function buangDraf() { clearTimeout(jam); try { localStorage.removeItem(DRAF); } catch (e) {} draf.textContent = ''; }
  f.addEventListener('input', function () { lukis(); clearTimeout(jam); jam = setTimeout(simpan, 400); });

  // ---- how far the application is
  function langkah(n) { Array.prototype.forEach.call(alur, function (li, i) { li.className = i < n ? 'selesai' : i === n ? 'kini' : ''; if (i === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); }); }
  function papan(jenis, judul, teks, aksi) {
    status.dataset.s = jenis;
    status.replaceChildren(buat('h2', judul), buat('p', teks));
    if (aksi) { var p = buat('p', '', 'akun-actions'), l = buat('a', aksi[0], 'btn'); l.href = aksi[1]; p.appendChild(l); status.appendChild(p); }
    status.hidden = false;
  }
  function tampil(g) {
    punya = g;
    status.hidden = true; tulis.hidden = false;
    kirim.textContent = g ? 'Simpan perubahan' : 'Kirim lamaran';
    if (!g) return langkah(0);
    if (g.status === 'aktif') { langkah(2); tulis.hidden = true; return papan('terima', 'Kamu sudah menjadi pengajar', 'Jadwal, kelas, dan waktu luangmu ada di ruang pengajar.', ['Buka ruang pengajar', 'kursus/mengajar.html']); }
    if (g.status === 'henti') { langkah(-1); tulis.hidden = true; return papan('tolak', 'Akun pengajarmu sedang dihentikan', g.catatan || 'Hubungi pengelola lewat halaman bantuan.', ['Buka bantuan', 'kursus/bantuan.html']); }
    if (g.status === 'ditolak') { langkah(0); kirim.textContent = 'Kirim ulang'; return papan('tolak', 'Lamaranmu belum diterima', (g.catatan ? 'Catatan pengelola: ' + g.catatan + ' ' : '') + 'Kamu boleh memperbaikinya dan mengirim ulang.'); }
    langkah(1);
    papan('tunggu', 'Lamaranmu sedang dibaca', 'Pengelola memeriksa lamaranmu. Hasilnya muncul di halaman ini. Selama menunggu, isinya masih bisa kamu ubah di bawah.');
  }
  var PESAN = { lamaran: 'Pilih jenjang, isi bidang, dan ceritakan pengalamanmu (minimal 20 huruf).', 'sudah pengajar': 'Akun ini sudah terdaftar sebagai pengajar.', net: 'Server tidak terjangkau. Drafmu aman di perangkat ini. Coba lagi sebentar lagi.', ramai: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.' };
  function pesan(e) { return PESAN[e.kode] || PESAN[e.message] || (/PGRST202|schema cache/.test(e.kode + e.message) ? 'Pendaftaran pengajar belum dibuka di situs ini.' : 'Belum berhasil. Coba lagi.'); }
  function salah(t, x) { kabar.className = 'login-msg no'; kabar.textContent = t; if (x) x.focus(); }
  function alamat(hal) { return hal + '?next=' + encodeURIComponent(location.pathname + '#lamaran'); }
  function berakhir(e) { return e.kode === 'habis' || e.kode === 'masuk'; }

  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var d = baca();
    if (!d.jenjang.length) return salah('Pilih paling tidak satu jenjang.', f.querySelector('[name=jenjang]'));
    if (!namaBidang(d)) return salah('Pilih paling tidak satu bidang.', f.querySelector('[name=bidang]'));
    if (d.pengalaman.trim().length < 20) return salah('Ceritakan pengalamanmu, minimal 20 huruf.', f.elements.pengalaman);
    if (d.tautan.trim() && !/^https?:\/\/\S+\.\S+$/.test(d.tautan.trim())) return salah('Tautan harus diawali https://', f.elements.tautan);
    kabar.textContent = '';
    clearTimeout(jam); simpan();
    if (!S.ada()) { location.href = alamat(a ? 'login.html' : 'daftar.html'); return; }
    kirim.disabled = true;
    S.rpc('kursus_lamar', { p: keServer(d) }).then(function () {
      buangDraf();
      return muat().then(function () { status.tabIndex = -1; status.focus({ preventScroll: true }); $('#lamaran').scrollIntoView({ block: 'start' }); });
    }).catch(function (e) { if (berakhir(e)) location.href = alamat('login.html'); else salah(pesan(e)); }).then(function () { kirim.disabled = false; });
  });

  function muat() {
    return S.rpc('kursus_saya').then(function (x) {
      var d = ambilDraf();
      tampil(x.pengajar);
      if (d) isi(d); else if (x.pengajar) isi(dariServer(x.pengajar));
      if (d) draf.textContent = x.pengajar ? 'Ada perubahan yang belum dikirim' : 'Drafmu masih ada. Periksa, lalu kirim.';
    });
  }
  langkah(0);
  var ada = ambilDraf();
  if (ada) isi(ada); else lukis();
  if (S.ada()) muat().catch(function (e) { if (!berakhir(e)) salah(pesan(e)); });
  else if (!a) kirim.textContent = 'Lanjut buat akun';
})();

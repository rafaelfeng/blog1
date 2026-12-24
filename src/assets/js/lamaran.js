// jadi-pengajar.html: the application of a new tutor, and the waiting room after it. The faces of the
// page are listed in scripts/lib/lamaran-templates.js. A visitor makes an account first. The draft stays
// in this browser until it is sent; the server keeps one row per account (kursus_lamar).
(function () {
  'use strict';
  var f = document.querySelector('[data-lamaran]'), S = window.PBServer, Akun = window.PBAkun, B = document.body, DRAF = 'pb.lamaran';
  if (!f || !S || !Akun) return;
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function buat(tag, teks, kelas) { var x = document.createElement(tag); if (teks) x.textContent = teks; if (kelas) x.className = kelas; return x; }
  var kabar = $('[data-lm-kabar]'), kirim = $('[data-lm-kirim]'), draf = $('[data-lm-draf]'), status = $('[data-lm-status]'), ruang = $('[data-lm-tunggu]'), batal = $('[data-lm-batal]');
  var TEKS = ['lain', 'kelas', 'alasan', 'pendidikan', 'kota', 'pengalaman', 'prestasi', 'bawaan', 'tautan', 'mulai', 'wa', 'bio'], BANYAK = ['jenjang', 'bidang', 'alat'], SATU = ['status', 'lama', 'jam'];
  var BIDANG = $all('[name=bidang]', f).map(function (x) { return x.value; }), a = Akun.get(), punya = null;
  function tahap(t) { B.dataset.tahap = t; ruang.hidden = t !== 'tunggu'; batal.hidden = t !== 'ubah'; }

  // ---- the fields
  function pilihan(n) { return $all('[name=' + n + ']:checked', f).map(function (x) { return x.value; }); }
  function baca() {
    var d = {};
    BANYAK.forEach(function (n) { d[n] = pilihan(n); });
    SATU.forEach(function (n) { d[n] = pilihan(n)[0] || ''; });
    TEKS.forEach(function (n) { d[n] = f.elements[n].value; });
    return d;
  }
  function isi(d) {
    BANYAK.concat(SATU).forEach(function (n) { var v = [].concat(d[n] || []); $all('[name=' + n + ']', f).forEach(function (x) { x.checked = v.indexOf(x.value) >= 0; }); });
    TEKS.forEach(function (n) { f.elements[n].value = d[n] || ''; });
    lukis();
  }
  function namaBidang(d) { return d.bidang.concat(d.lain.trim() || []).join(', '); }
  function keServer(d) {
    var l = {};
    ['kelas', 'alasan', 'status', 'pendidikan', 'kota', 'lama', 'prestasi', 'bawaan', 'alat', 'tautan', 'jam', 'mulai', 'wa'].forEach(function (n) { l[n] = typeof d[n] === 'string' ? d[n].trim() : d[n]; });
    return { jenjang: d.jenjang, bidang: namaBidang(d), pengalaman: d.pengalaman.trim(), bio: d.bio.trim(), lamaran: l };
  }
  function dariServer(g) {
    var d = Object.assign({ wa: a && a.wa || '' }, g.lamaran, { jenjang: g.jenjang, bidang: [], bio: g.bio, pengalaman: g.pengalaman }), lain = [];
    String(g.bidang || '').split(/\s*,\s*/).forEach(function (b) { var ada = BIDANG.filter(function (x) { return x.toLowerCase() === b.toLowerCase(); })[0]; if (ada) d.bidang.push(ada); else if (b) lain.push(b); });
    d.lain = lain.join(', ');
    // an application from before the groups had these two as lines of the text
    if (!d.alasan) d.pengalaman = String(g.pengalaman || '').replace(/^Pendidikan: (.*)\n?/, function (m, x) { d.pendidikan = x; return ''; }).replace(/^Tautan: (.*)\n?/, function (m, x) { d.tautan = x; return ''; }).trim();
    return d;
  }

  // ---- what is still missing: [field, group, message]
  function panjang(d, n) { return d[n].trim().length; }
  function kurang(d) {
    return [
      !d.jenjang.length && ['jenjang', 'tujuan', 'Pilih paling tidak satu jenjang.'], !namaBidang(d) && ['bidang', 'tujuan', 'Pilih paling tidak satu bidang.'],
      panjang(d, 'alasan') < 20 && ['alasan', 'tujuan', 'Tulis alasanmu, minimal 20 huruf.'],
      !d.status && ['status', 'latar', 'Pilih kesibukanmu sekarang.'], !d.lama && ['lama', 'latar', 'Pilih berapa lama kamu sudah mengajar.'],
      panjang(d, 'pengalaman') < 20 && ['pengalaman', 'latar', 'Ceritakan pengalamanmu, minimal 20 huruf.'],
      panjang(d, 'bawaan') < 20 && ['bawaan', 'bekal', 'Tulis apa yang kamu bawa ke kelas, minimal 20 huruf.'],
      d.tautan.trim() && !/^https:\/\/[^\s<>"]+\.[^\s<>"]+$/i.test(d.tautan.trim()) && ['tautan', 'bekal', 'Tautan harus diawali https://'],
      !d.jam && ['jam', 'waktu', 'Pilih waktu yang kamu punya setiap minggu.'], d.wa.replace(/\D/g, '').length < 8 && ['wa', 'waktu', 'Isi nomor WhatsApp yang bisa dihubungi.'],
    ].filter(Boolean);
  }
  function lukis() {
    var d = baca(), nama = a ? String(a.nama || '') : '', K = kurang(d);
    $all('[data-lm-hitung]').forEach(function (x) { var n = panjang(d, x.dataset.lmHitung), maks = f.elements[x.dataset.lmHitung].maxLength; x.textContent = n < 20 ? 'Minimal 20 huruf' + (n ? ', kurang ' + (20 - n) : '') + '.' : n + ' dari ' + maks.toLocaleString('id-ID') + ' huruf.'; });
    $all('[data-lm-ke]').forEach(function (x) { var id = x.dataset.lmKe, beres = id === 'kenalan' ? !!d.bio.trim() : !K.some(function (k) { return k[1] === id; }); x.parentNode.className = beres ? 'beres' : ''; if (beres) x.setAttribute('aria-label', x.textContent + ', sudah lengkap'); else x.removeAttribute('aria-label'); });
    $('[data-lm-nama]').textContent = nama || 'Namamu';
    $('[data-lm-inisial]').textContent = nama ? nama.split(/\s+/).slice(0, 2).map(function (k) { return k.charAt(0); }).join('').toUpperCase() : '?';
    $('[data-lm-bidang]').textContent = [namaBidang(d), d.jenjang.join(', ')].filter(Boolean).join(' · ') || 'Bidang yang kamu pilih';
    $('[data-lm-bio]').textContent = d.bio.trim() || 'Perkenalanmu muncul di sini.';
  }
  function bersihkan() { $all('[data-salah]', f).forEach(function (x) { x.removeAttribute('data-salah'); }); $all('[aria-invalid]', f).forEach(function (x) { x.removeAttribute('aria-invalid'); }); kabar.textContent = ''; }
  function salah(t, n) {
    kabar.className = 'login-msg no'; kabar.textContent = t;
    if (!n) return;
    var x = $('[data-isian=' + n + ']', f), m = $('[name=' + n + ']', f);
    x.dataset.salah = t; m.setAttribute('aria-invalid', 'true');
    m.focus({ preventScroll: true }); x.scrollIntoView({ block: 'center' });
  }

  // ---- the draft. The owner is kept with it: on a shared computer it is not offered to another account
  var jam;
  function simpan() { try { localStorage.setItem(DRAF, JSON.stringify({ u: a ? a.id : '', d: baca() })); draf.textContent = 'Draf tersimpan di perangkat ini.'; } catch (e) {} }
  function ambilDraf() { try { var x = JSON.parse(localStorage.getItem(DRAF)); return x && x.d && (!x.u || a && x.u === a.id) ? x.d : null; } catch (e) { return null; } }
  function buangDraf() { clearTimeout(jam); try { localStorage.removeItem(DRAF); } catch (e) {} draf.textContent = ''; }
  f.addEventListener('input', function (ev) { var x = ev.target.closest('[data-salah]'); if (x) bersihkan(); lukis(); clearTimeout(jam); jam = setTimeout(simpan, 400); });

  // ---- the state of the application
  function papan(jenis, judul, teks, aksi) {
    status.dataset.s = jenis;
    status.replaceChildren(buat('h2', judul), buat('p', teks));
    if (aksi) { var p = buat('p', '', 'akun-actions'), l = buat('a', aksi[0], 'btn'); l.href = aksi[1]; p.appendChild(l); status.appendChild(p); }
    status.hidden = false;
  }
  function tgl(ms) { return new Date(ms).toLocaleString('id-ID', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).replace(/(\d\d)[:.](\d\d)$/, '$1.$2') + ' WIB'; }
  function tunggu(g) {
    $('[data-lm-tunggu-judul]').textContent = g.dibaca ? 'Lamaranmu sedang dipertimbangkan' : 'Lamaranmu sudah kami terima';
    $('[data-lm-tunggu-ket]').textContent = g.dibaca ? 'Pengelola sudah membukanya. Keputusannya muncul di halaman ini.' : 'Terima kasih, ' + String(a && a.nama || 'calon pengajar').split(/\s+/)[0] + '. Halaman ini berubah begitu pengelola membukanya.';
    var L = [['Terkirim', g.dikirim ? tgl(g.dikirim) : '', 'selesai'], ['Dibaca pengelola', g.dibaca ? tgl(g.dibaca) : 'Menunggu giliran', g.dibaca ? 'selesai' : 'kini'], ['Keputusan', g.dibaca ? 'Sedang dipertimbangkan' : 'Setelah dibaca', g.dibaca ? 'kini' : ''], ['Ruang pengajar terbuka', 'Kalau kamu diterima', '']];
    $('[data-lm-jejak]').replaceChildren.apply($('[data-lm-jejak]'), L.map(function (x) { var li = buat('li', '', x[2]); li.append(buat('strong', x[0]), buat('span', x[1])); if (x[2] === 'kini') li.setAttribute('aria-current', 'step'); return li; }));
    var j = $('[data-lm-jawaban]'); j.replaceChildren.apply(j, window.PBLamaran.lukis(g));
    tahap('tunggu');
  }
  function tampil(g) {
    punya = g;
    status.hidden = true;
    kirim.textContent = g ? g.status === 'ditolak' ? 'Kirim ulang' : 'Simpan perubahan' : 'Kirim lamaran';
    if (!g) return tahap('tulis');
    if (g.status === 'menunggu') return tunggu(g);
    if (g.status === 'aktif') { tahap('selesai'); return papan('terima', 'Kamu sudah menjadi pengajar', 'Jadwal, kelas, dan waktu luangmu ada di ruang pengajar.', ['Buka ruang pengajar', 'kursus/mengajar.html']); }
    if (g.status === 'henti') { tahap('selesai'); return papan('tolak', 'Akun pengajarmu sedang dihentikan', g.catatan || 'Hubungi pengelola lewat halaman bantuan.', ['Buka bantuan', 'kursus/bantuan.html']); }
    tahap('ubah'); batal.hidden = true;
    papan('tolak', 'Lamaranmu belum diterima', (g.catatan ? 'Catatan pengelola: ' + g.catatan + ' ' : '') + 'Kamu boleh memperbaikinya dan mengirim ulang.');
  }
  $('[data-lm-ubah]').addEventListener('click', function () { tahap('ubah'); window.scrollTo(0, 0); $('[name=jenjang]', f).focus({ preventScroll: true }); });
  batal.addEventListener('click', function () { buangDraf(); bersihkan(); isi(dariServer(punya)); tunggu(punya); window.scrollTo(0, 0); });

  var PESAN = { lamaran: 'Masih ada bagian yang belum lengkap. Periksa pilihan dan panjang tulisannya.', tautan: 'Tautan harus diawali https://', 'sudah pengajar': 'Akun ini sudah terdaftar sebagai pengajar.', net: 'Server tidak terjangkau. Drafmu aman di perangkat ini. Coba lagi sebentar lagi.', ramai: 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.' };
  function pesan(e) { return PESAN[e.kode] || PESAN[e.message] || (/PGRST202|schema cache/.test(e.kode + e.message) ? 'Pendaftaran pengajar belum dibuka di situs ini.' : 'Belum berhasil. Coba lagi.'); }
  function alamat(hal) { return hal + '?next=' + encodeURIComponent(location.pathname + '#lamaran'); }
  function berakhir(e) { return e.kode === 'habis' || e.kode === 'masuk'; }
  $all('[data-lm-akun]').forEach(function (x) { x.href = alamat(x.getAttribute('href')); });

  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var d = baca(), k = kurang(d)[0];
    bersihkan();
    if (k) return salah(k[2], k[0]);
    clearTimeout(jam); simpan();
    if (!S.ada()) { location.href = alamat('login.html'); return; }
    kirim.disabled = true;
    S.rpc('kursus_lamar', { p: keServer(d) }).then(function () {
      buangDraf();
      return muat().then(function () { window.scrollTo(0, 0); $('#lm-tunggu-j').focus({ preventScroll: true }); if (window.PBPeranAmbil) window.PBPeranAmbil(); });
    }).catch(function (e) { if (berakhir(e)) location.href = alamat('login.html'); else salah(pesan(e)); }).then(function () { kirim.disabled = false; });
  });

  function kelas() {
    var x = f.elements.kelas;
    return S.rpc('kursus_daftar').then(function (L) { L.forEach(function (k) { var o = buat('option', k.nama + (k.jenjang ? ' (' + k.jenjang + ')' : '')); o.value = k.slug; x.appendChild(o); }); $('[data-isian=kelas]').hidden = !L.length; }, function () { $('[data-isian=kelas]').hidden = true; });
  }
  function muat() {
    return S.rpc('kursus_saya').then(function (x) {
      var d = ambilDraf(), g = x.pengajar;
      if (d) isi(Object.assign(baca(), d)); else isi(g ? dariServer(g) : Object.assign(baca(), { wa: a && a.wa || '' }));
      tampil(g);
      if (d) draf.textContent = g ? 'Ada perubahan yang belum dikirim.' : 'Drafmu masih ada. Periksa, lalu kirim.';
      // the pages are newer than the database: nothing may get lost
      if (!x.lamar && !(g && /^(aktif|henti)$/.test(g.status))) { kirim.disabled = true; kabar.className = 'login-msg'; kabar.textContent = 'Formulir ini sedang diperbarui dan belum bisa dikirim. Drafmu tersimpan. Coba lagi nanti.'; }
    });
  }
  lukis();
  if (!S.ada()) tahap('tamu');
  else kelas().then(muat).catch(function (e) { if (berakhir(e)) return tahap('tamu'); tahap('tulis'); var d = ambilDraf(); if (d) isi(Object.assign(baca(), d)); salah(pesan(e)); });
})();

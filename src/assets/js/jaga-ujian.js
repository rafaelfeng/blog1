// Protection of a timed paper (docs/jaga-ujian.md): contest room (kontes.js), quiz of a class
// (kursus-kerja.js) and, only for the pupil, the simulation page (simulasi.js). What is on comes
// from the organizer (jaga-atur.js); counting and handing in are done by supabase/jaga-ujian.sql.
//
// A browser can only make cheating harder and visible. A second phone cannot be seen from here, and
// somebody who knows how can hold reports back. The texts for organizers say so.
(function () {
  'use strict';
  var U = window.PBUjian, JEDA = 3000, HILANG = 20000, FOTO = 180000; // ms away before it counts; room closed; taking a photo
  var HITUNG = { keluar: 1, layar: 1, tutup: 1 };
  function el(t, isi, s) { return U.el(t, isi, s); }
  function lama(d) { return d < 60 ? d + ' detik' : Math.floor(d / 60) + ' menit' + (d % 60 ? ' ' + d % 60 + ' detik' : ''); }
  function aktif(j) { return !!j && Object.keys(j).length > 0; }

  // ---------------------------------------------------------------- the rules in words
  // foto: the paper has answers that are photographed
  function aturan(j, foto) {
    if (!aktif(j)) return [];
    return [
      j.pindah && 'Tetap di halaman ini sampai selesai. Pindah tab atau membuka aplikasi lain lebih dari 3 detik akan tercatat.' + (foto ? ' Mengambil foto jawaban tidak dihitung.' : ''),
      j.penuh && 'Soal dikerjakan dalam layar penuh. Keluar dari layar penuh juga tercatat.',
      j.batas && 'Pada catatan ke-' + j.batas + ', jawabanmu otomatis dikumpulkan.',
      j.salin && 'Menyalin, menempel, klik kanan, dan mencetak dimatikan.',
      (j.acakSoal || j.acakOpsi) && 'Urutan ' + (j.acakSoal && j.acakOpsi ? 'soal dan pilihan jawabanmu' : j.acakSoal ? 'soalmu' : 'pilihan jawabanmu') + ' berbeda dari peserta lain. Di halaman hasil, urutannya kembali seperti naskah asli.',
      j.perangkat && 'Kerjakan di satu perangkat. Kalau harus berganti, perangkat yang lama terkunci.',
      j.tanda && 'Namamu tampil samar di belakang soal.',
    ].filter(Boolean);
  }

  // ---------------------------------------------------------------- another order for everyone
  // The same person always gets the same order: it is made from the account and the paper.
  function acak(L, benih) {
    var h = 2166136261, i, j, t, s = String(benih);
    for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    function angka() { h = h + 0x6D2B79F5 | 0; var x = Math.imul(h ^ h >>> 15, 1 | h); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }
    L = L.slice();
    for (i = L.length - 1; i > 0; i--) { j = Math.floor(angka() * (i + 1)); t = L[i]; L[i] = L[j]; L[j] = t; }
    return L;
  }
  // kelompok(x): problems only change places within their own part of the paper
  function acakSoal(L, benih, kelompok) {
    var per = {}, urut = [];
    L.forEach(function (x) { var k = kelompok ? kelompok(x) : ''; if (!per[k]) { per[k] = []; urut.push(k); } per[k].push(x); });
    return [].concat.apply([], urut.map(function (k) { return acak(per[k], benih + '|' + k); }));
  }
  // Order of the choices as a list of the original places, or null when they must stay: choices that
  // speak about each other ("semua benar", "A dan C") make no sense in another order.
  var RUJUK = /semua|seluruh|tidak ada|bukan salah satu|kedua|di atas|di bawah|jawaban lain|\b[A-H]\s*(dan|atau|and|or|&|,)\s*[A-H]\b|\((i|ii|iii|iv|v|\d)\)|\b(all|none|both|neither|above|below)\b/i;
  function acakOpsi(teks, benih) {
    if (teks.length < 2 || teks.some(function (t) { return RUJUK.test(t); })) return null;
    return acak(teks.map(function (_, i) { return i; }), benih);
  }
  function huruf(i) { return String.fromCharCode(65 + i); }
  // letters as shown to the original ones and back; urut from acakOpsi
  function keAsli(v, urut) { return urut ? v.replace(/[A-H]/g, function (h) { var i = urut[h.charCodeAt(0) - 65]; return i == null ? h : huruf(i); }).split('').sort().join('') : v; }
  function keTampil(v, urut) { return urut ? v.replace(/[A-H]/g, function (h) { var i = urut.indexOf(h.charCodeAt(0) - 65); return i < 0 ? h : huruf(i); }).split('').sort().join('') : v; }

  // ---------------------------------------------------------------- the server
  function server(jenis, kunci) {
    function rpc(n, x, o) { return window.PBServer.rpc(n, Object.assign({ jenis: jenis, kunci: String(kunci) }, x), o); }
    return {
      // supabase/jaga-ujian.sql not run yet (404): nothing is protected
      info: function () { return rpc('ujian_info', {}, { tamu: true }).catch(function (e) { if (e.status === 404) return { jaga: {}, keluar: 0 }; throw e; }); },
      masuk: function (ambil) { return rpc('ujian_masuk', { ambil: !!ambil }); },
      catat: function (apa, d) { return rpc('ujian_catat', { apa: apa, lama: d }); },
    };
  }

  // ---------------------------------------------------------------- while working
  // o: { aturan, kunci: name of this attempt in the browser, nama, area: element with the problems, tanda: element
  //      for the count, catat(apa, lama), masuk(ambil) or null, habis(): handed in by the limit, keluar: count so far }
  function mulai(o) {
    var j = o.aturan, akar = document.documentElement, mati = false, terkunci = false, n = o.keluar || 0, pergi = null, jamPergi = 0, sampai = 0, fotoSejak = 0, sudahPenuh = false, lepasan = [], jam = [];
    var bisaPenuh = !!(akar.requestFullscreen && document.fullscreenEnabled), penuh = !!j.penuh && bisaPenuh, tetikus = window.matchMedia('(hover: hover)').matches, DETAK = 'pb.jaga:' + o.kunci, ANTRE = DETAK + ':antre';
    function baca(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
    function tulis(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function pasang(x, nama, f, opsi) { x.addEventListener(nama, f, opsi); lepasan.push(function () { x.removeEventListener(nama, f, opsi); }); }

    // ---- reports go one after the other; without a connection they wait here
    var antre = baca(ANTRE, []), kirimJalan = false;
    function lapor(apa, d) { antre.push([apa, d || 0]); if (antre.length > 60) antre.splice(1, 1); tulis(ANTRE, antre); kirim(); }
    function kirim() {
      if (kirimJalan || mati || !antre.length) return;
      kirimJalan = true;
      o.catat(antre[0][0], antre[0][1]).then(function (r) {
        kirimJalan = false; antre.shift(); tulis(ANTRE, antre.length ? antre : null);
        n = r.keluar; tampil();
        if (r.kumpul) { lepas(); o.habis(); } else kirim();
      }, function (e) {
        kirimJalan = false;
        if (e.net || e.kode === 'ramai' || e.kode === 'habis' || e.kode === 'masuk') return; // tried again with the next beat
        antre.shift(); tulis(ANTRE, antre.length ? antre : null);
      });
    }
    function hitungan() { return n + antre.filter(function (x) { return HITUNG[x[0]]; }).length; }
    function tampil() {
      if (!o.tanda) return;
      var k = hitungan();
      o.tanda.hidden = false; o.tanda.dataset.n = k ? '1' : '';
      o.tanda.textContent = !(j.pindah || j.penuh) ? 'Diawasi' : k ? 'Keluar ' + k + (j.batas ? ' dari ' + j.batas : ' kali') : 'Diawasi';
      o.tanda.title = aturan(j).join(' ');
    }

    // ---- layers over the paper
    var lapis = null;
    function tutup() { if (lapis) { lapis.close(); lapis.remove(); lapis = null; } }
    function layar(judul, isi, teks, f, gelap) {
      tutup();
      var b = el('button', teks, { type: 'button', 'class': 'btn', onclick: function () { f(b); } });
      lapis = el('dialog', [el('h2', judul, { id: 'pj-judul' })].concat(isi.filter(Boolean).map(function (t) { return typeof t === 'string' ? el('p', t) : t; }), b), { 'class': 'pj-lapis' + (gelap ? ' pj-tutup' : ''), 'aria-labelledby': 'pj-judul' });
      lapis.addEventListener('cancel', function (ev) { ev.preventDefault(); });
      // Escape twice closes a dialog in some browsers all the same
      lapis.addEventListener('close', function () { if (lapis && lapis === this && !mati) this.showModal(); });
      document.body.appendChild(lapis); lapis.showModal(); b.focus();
    }
    function masukPenuh(sesudah) { akar.requestFullscreen().then(function () { sudahPenuh = true; sesudah(); }, function () { lapor('tanpa-layar'); penuh = false; sesudah(); }); }
    function gerbang() {
      if (!penuh || document.fullscreenElement || terkunci || mati) return false;
      layar('Kerjakan dalam layar penuh', ['Soalnya muncul setelah layar penuh menyala. ' + (j.batas ? 'Kalau tercatat keluar ' + j.batas + ' kali, jawabanmu otomatis dikumpulkan.' : 'Kalau kamu keluar dari layar penuh, itu akan tercatat.')], 'Masuk layar penuh', function () { masukPenuh(tutup); }, true);
      return true;
    }
    function ingatkan(d) {
      var k = hitungan(), sisa = j.batas ? j.batas - k : 0;
      if (j.batas && sisa <= 0) { layar('Jawabanmu dikumpulkan', ['Kamu sudah tercatat keluar ' + k + ' kali. Tunggu sebentar.'], 'Baik', function () {}, true); return; }
      layar('Kamu tadi keluar dari ruang ini', ['Tercatat ' + k + ' kali' + (d ? ', yang terakhir ' + lama(d) : '') + '.', j.batas ? (sisa === 1 ? 'Sekali lagi, jawabanmu otomatis dikumpulkan.' : 'Pada catatan ke-' + j.batas + ', jawabanmu otomatis dikumpulkan.') : 'Penyelenggara bisa melihat catatan ini.'],
        penuh && !document.fullscreenElement ? 'Kembali ke layar penuh' : 'Lanjut mengerjakan', function () { if (penuh && !document.fullscreenElement) masukPenuh(tutup); else tutup(); }, penuh && !document.fullscreenElement);
    }

    // ---- away and back
    function diluar() { return j.pindah && (document.hidden || tetikus && !document.hasFocus()) ? 'keluar' : penuh && sudahPenuh && !document.fullscreenElement ? 'layar' : ''; }
    function hitung() { // the time to come back is over
      if (!pergi || pergi.lapor || mati) return;
      pergi.lapor = true; lapor(pergi.apa, 0); denyut();
    }
    function periksa() {
      if (mati || terkunci || Date.now() < sampai) return;
      var apa = diluar();
      if (apa && !pergi) {
        var foto = Date.now() - fotoSejak < 4000;
        pergi = { apa: apa, t: Date.now(), foto: foto, lapor: false };
        jamPergi = setTimeout(hitung, foto ? FOTO : JEDA); denyut();
      } else if (!apa && pergi || pergi && pergi.apa === 'keluar' && apa === 'layar') {
        var p = pergi, d = Math.round((Date.now() - p.t) / 1000), batas = (p.foto ? FOTO : JEDA) / 1000;
        pergi = null; clearTimeout(jamPergi); fotoSejak = 0;
        // full screen that ended because another window came up belongs to the same time away
        var hilang = apa === 'layar'; if (hilang) sudahPenuh = false;
        // timers of a hidden page can be stopped: then it is counted now
        if (p.lapor) lapor('selesai', d); else if (d >= batas) lapor(p.apa, d); else { if (p.foto) lapor('foto', d); if ((hilang || p.apa === 'layar') && !gerbang()) tutup(); denyut(); return; }
        denyut(); ingatkan(d);
      }
      // a paper without full screen stays covered, also during the first seconds
      if (pergi && pergi.apa === 'layar' && !lapis) layar('Layar penuhnya mati', ['Segera kembali. Lebih dari 3 detik akan tercatat.'], 'Kembali ke layar penuh', function () { masukPenuh(periksa); }, true);
    }
    pasang(document, 'visibilitychange', periksa);
    pasang(window, 'blur', function () { setTimeout(periksa, 200); }); pasang(window, 'focus', function () { setTimeout(periksa, 0); });
    pasang(document, 'fullscreenchange', periksa);
    pasang(document, 'click', function (ev) { if (ev.target.matches && ev.target.matches('input[type=file]')) fotoSejak = Date.now(); }, true);
    pasang(window, 'online', kirim);

    // ---- closing the room: the last beat stays in the browser
    function denyut() { if (!mati && !terkunci) tulis(DETAK, { t: Date.now(), hitung: !!(pergi && pergi.lapor), foto: !!(pergi && pergi.foto), pergi: pergi ? pergi.t : 0 }); }
    var dulu = j.pindah && baca(DETAK, null);
    if (dulu && !dulu.hitung) {
      var absen = Date.now() - (dulu.pergi || dulu.t);
      if (absen > (dulu.foto ? FOTO : HILANG)) { lapor('tutup', Math.round(absen / 1000)); setTimeout(function () { if (!terkunci && !mati) ingatkan(Math.round(absen / 1000)); }, 400); }
    }
    pasang(window, 'pagehide', denyut);

    // ---- copying and printing
    var dalam = '', terakhir = 0;
    function larang(ev) {
      ev.preventDefault();
      if (Date.now() - terakhir < 10000) return;
      terakhir = Date.now(); lapor('salin'); kabar('Menyalin, menempel, dan mencetak dimatikan di sini.');
    }
    var roti = null, jamRoti = 0;
    function kabar(t) { if (!roti) roti = el('p', '', { 'class': 'pj-kabar', role: 'status' }); (lapis || document.body).appendChild(roti); roti.textContent = t; clearTimeout(jamRoti); jamRoti = setTimeout(function () { if (roti) roti.remove(); }, 4000); }
    if (j.salin) {
      var kolom = function (x) { return x && x.matches && x.matches('input, textarea'); };
      // moving text around within one's own answer is allowed
      ['copy', 'cut'].forEach(function (nama) { pasang(document, nama, function (ev) { if (kolom(ev.target)) dalam = ev.target.value.slice(ev.target.selectionStart, ev.target.selectionEnd); else larang(ev); }, true); });
      pasang(document, 'paste', function (ev) { var t = ev.clipboardData ? ev.clipboardData.getData('text') : ''; if (!dalam || t !== dalam) larang(ev); }, true);
      pasang(document, 'contextmenu', function (ev) { ev.preventDefault(); }, true);
      ['dragstart', 'drop'].forEach(function (nama) { pasang(document, nama, function (ev) { ev.preventDefault(); }, true); });
      pasang(document, 'keydown', function (ev) { if ((ev.ctrlKey || ev.metaKey) && /^[psu]$/i.test(ev.key)) larang(ev); }, true);
      pasang(window, 'beforeprint', function () { if (Date.now() - terakhir >= 10000) { terakhir = Date.now(); lapor('salin'); } });
      akar.classList.add('pj-salin'); lepasan.push(function () { akar.classList.remove('pj-salin'); });
    }

    // ---- the name behind the problems
    if (j.tanda && o.nama && o.area) {
      var c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 380; c.height = 230;
      x.translate(190, 115); x.rotate(-.38); x.textAlign = 'center'; x.fillStyle = 'rgba(122, 134, 178, .17)'; x.font = '600 17px sans-serif'; x.fillText(o.nama.slice(0, 34), 0, 0);
      var cap = el('div', null, { 'class': 'pj-tanda', 'aria-hidden': 'true' }); cap.style.backgroundImage = 'url(' + c.toDataURL() + ')';
      o.area.classList.add('pj-area'); o.area.appendChild(cap); lepasan.push(function () { cap.remove(); });
    }

    // ---- one device, and one tab of it
    var saluran = null;
    function kunciDiri(judul, isi, teks, f) { terkunci = true; pergi = null; clearTimeout(jamPergi); tulis(DETAK, null); layar(judul, isi, teks, f, true); }
    function lain() {
      if (terkunci || mati) return;
      kunciDiri('Ruang ini terbuka di perangkat lain', ['Hanya satu perangkat yang bisa dipakai. Jawaban yang sudah tersimpan akan ikut terbawa.', 'Bukan kamu yang membukanya? Pakai perangkat ini, lalu segera ganti kata sandimu.'], 'Pakai perangkat ini', function (b) {
        b.disabled = true;
        // a new page brings the answers of the other device
        o.masuk(true).then(function () { location.reload(); }, function (e) { b.disabled = false; if (e.kode === 'tutup') { lepas(); o.habis(); } else kabar('Belum bisa. Periksa koneksimu.'); });
      });
    }
    function masuk() { if (!o.masuk || !j.perangkat || terkunci || mati) return; o.masuk(false).then(function (r) { if (r.lain) lain(); }, function () {}); }
    if (j.perangkat && window.BroadcastChannel) {
      saluran = new BroadcastChannel(DETAK);
      saluran.onmessage = function () { if (!mati) kunciDiri('Ruang ini terbuka di tab lain', ['Lanjutkan di tab yang terakhir kamu buka, lalu tutup yang ini.'], 'Pakai tab ini', function () { saluran.postMessage('ambil'); location.reload(); }); };
      saluran.postMessage('ambil'); lepasan.push(function () { saluran.close(); });
    }

    function lepas() {
      if (mati) return;
      mati = true; jam.forEach(clearInterval); clearTimeout(jamPergi); lepasan.forEach(function (f) { f(); }); tutup(); if (roti) roti.remove();
      tulis(DETAK, null); tulis(ANTRE, null); if (o.tanda) o.tanda.hidden = true;
      if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    }
    sampai = Date.now() + 1500;
    if (j.penuh && !bisaPenuh) lapor('tanpa-layar');
    gerbang(); tampil(); masuk(); denyut(); kirim();
    jam.push(setInterval(function () { periksa(); if (!pergi) denyut(); kirim(); tampil(); }, 2000), setInterval(masuk, 20000));
    return { lepas: lepas, lain: lain, terkunci: function () { return terkunci; } };
  }

  window.PBJaga = { aktif: aktif, aturan: aturan, acakSoal: acakSoal, acakOpsi: acakOpsi, keAsli: keAsli, keTampil: keTampil, server: server, mulai: mulai };
})();

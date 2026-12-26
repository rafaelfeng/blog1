// simulasi/ (scripts/lib/simulasi-templates.js): mock exams made of the problems of the bank.
//   #ids=..&m=60&n=4,-1,0&judul=..   the sheet before the start; #p=<paper> a real paper
// A running exam is kept in this browser (pb.simulasi.jalan) after every change. Results are kept
// here (pb.simulasi) and, for a member, on the server too (supabase/alat-kursus.sql).
// Most problems have no answer key yet. Those are marked by the pupil next to the solution, and the
// page always says how many that are.
(function () {
  'use strict';
  var akar = document.querySelector('[data-simulasi]'), A = window.KontesAlat, U = window.PBUjian;
  if (!akar || !A || !U || !window.PBDaftar) return;
  var el = A.el, tombol = A.tombol, ROOT = document.body.getAttribute('data-root') || '', cfg = JSON.parse(A.$('[data-simulasi-isi]').textContent);
  var JALAN = 'pb.simulasi.jalan', SIMPAN = 'pb.simulasi', DATA = [], PER = {}, jam = 0, alat = null, tabKini = 'naskah';
  var RACIK = { jj: '', b: '', g: '', j: '', n: 10, baru: false };
  var SULIT = { mudah: ['Mudah', 1, 3], sedang: ['Sedang', 4, 6], sulit: ['Sulit', 7, 10] }, JENIS = { 'pilihan-ganda': 'Pilihan ganda', isian: 'Isian', uraian: 'Uraian' }, MENIT = { 'pilihan-ganda': 3, isian: 6, uraian: 30 };

  // ---- storage
  function baca(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function tulis(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function riwayat() { return baca(SIMPAN, []); }
  function selesaiSoal(id) { var s = baca('pb.solved', {}); s['bank-' + id] = 1; tulis('pb.solved', s); }
  function anggota() { return !!(window.PBServer && window.PBServer.ada()); }
  // the newest of both sides wins; rubah grows with every change of a result
  function kirim(r) { if (anggota()) window.PBServer.rpc('simulasi_simpan', { p: r }).then(function () { r.kirim = r.rubah || 0; simpanRiwayat(r, true); }, function () {}); }
  function simpanRiwayat(r, diam) {
    var L = riwayat().filter(function (x) { return x.id !== r.id; }); L.push(r);
    L.sort(function (a, b) { return b.waktu - a.waktu; }); tulis(SIMPAN, L.slice(0, 100));
    if (!diam) kirim(r);
  }
  function samakan() {
    if (!anggota()) return Promise.resolve();
    return window.PBServer.rpc('simulasi_saya').then(function (L) {
      var sini = {}; riwayat().forEach(function (r) { sini[r.id] = r; });
      L.forEach(function (r) { if (!sini[r.id] || (r.rubah || 0) > (sini[r.id].rubah || 0)) { r.kirim = r.rubah || 0; simpanRiwayat(r, true); } });
      riwayat().forEach(function (r) { if (r.kirim !== (r.rubah || 0)) kirim(r); });
    }, function () {});
  }
  function uuid() { if (crypto.randomUUID) return crypto.randomUUID(); var b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-'); }

  // ---- words
  function lama(ms) { var s = Math.round(ms / 1000), m = Math.floor(s / 60); return m >= 60 ? Math.floor(m / 60) + ' jam' + (m % 60 ? ' ' + m % 60 + ' menit' : '') : m ? m + ' menit' + (m < 10 && s % 60 ? ' ' + s % 60 + ' detik' : '') : s + ' detik'; }
  function menit(m) { return m ? lama(m * 60000) : 'tanpa batas waktu'; }
  function tanggal(t) { return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function usulWaktu(L) { var m = L.reduce(function (a, d) { return a + (MENIT[d.j] || 6) * (d.jj === 'SD' && d.j !== 'uraian' ? .7 : 1); }, 0); return Math.max(5, Math.min(270, Math.round(m / 5) * 5)); }
  function namaNaskah(p) { var d = p.L[0]; return [cfg.lomba[d.k] || d.k || 'Lain', d.y, d.r].filter(Boolean).join(' '); }
  function sebut(d) { return d.t.map(function (t) { return cfg.topik[t]; }).filter(Boolean)[0] || cfg.bidang[d.b] || 'Lain'; }
  function acak(L) { L = L.slice(); for (var i = L.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = L[i]; L[i] = L[j]; L[j] = t; } return L; }
  function alamat(c) { return '#ids=' + c.ids.join(',') + '&m=' + c.m + '&n=' + c.n.join(',') + '&judul=' + encodeURIComponent(c.judul) + (window.PBJaga.aktif(c.jaga) ? '&jaga=' + Object.keys(c.jaga).map(function (k) { return k === 'batas' ? 'batas' + c.jaga.batas : k; }).join('.') : ''); }
  // rules of a protected room for oneself (jaga-ujian.js), also when a link brings them along
  var JAGA = ['pindah', 'penuh', 'salin', 'acakSoal', 'acakOpsi', 'tanda'];
  function bacaJaga(t) {
    var j = {}; String(t || '').split('.').forEach(function (x) { var m = /^batas(\d{1,2})$/.exec(x); if (m && +m[1] > 0 && +m[1] <= 20) j.batas = +m[1]; else if (JAGA.indexOf(x) >= 0) j[x] = true; });
    if (!j.pindah && !j.penuh) delete j.batas;
    return j;
  }

  // ---------------------------------------------------------------- choose
  function ganti() { clearInterval(jam); if (alat) { alat.lepas(); alat = null; } document.body.classList.remove('sm-ujian', 'sm-jeda'); document.body.classList.add('sm-dalam'); window.onbeforeunload = null; document.onkeydown = null; document.onvisibilitychange = null; akar.replaceChildren(); A.tambah(akar, Array.prototype.slice.call(arguments)); }
  function pilih(tab) {
    if (tab) tabKini = tab;
    var jalan = baca(JALAN, null), isi = el('div', null, { 'class': 'sm-isi' }), T = [['naskah', 'Naskah asli', naskah], ['racik', 'Racik sendiri', racik], ['riwayat', 'Riwayat', daftarRiwayat]], bar = el('div', T.map(function (t) {
      return el('button', t[1], { type: 'button', role: 'tab', 'class': 'sm-tab', 'aria-selected': String(t[0] === tabKini), onclick: function () { pilih(t[0]); } });
    }), { 'class': 'sm-tabs', role: 'tablist', 'aria-label': 'Jenis simulasi' });
    if (location.hash) history.replaceState(null, '', location.pathname);
    ganti(jalan ? el('section', [el('div', [el('h2', 'Simulasimu belum selesai'), el('p', jalan.judul + (jalan.batas && !jalan.jeda ? jalan.batas > Date.now() ? ', sisa ' + lama(jalan.batas - Date.now()) : ', waktunya sudah habis' : ''))]), el('p', [tombol('Lanjutkan', function () { ujian(jalan); }), tombol('Buang', function () { A.dialog('Buang simulasi ini?', el('p', 'Jawaban yang sudah diisi hilang.'), 'Buang', function () { tulis(JALAN, null); }, true).then(function (ya) { if (ya) pilih(); }); }, true)], { 'class': 'akun-actions' })], { 'class': 'sm-lanjut' }) : '', bar, isi);
    A.tambah(isi, T.filter(function (t) { return t[0] === tabKini; })[0][2]());
    document.body.classList.remove('sm-dalam');
  }
  function pilihan(label, opsi, nilai, f) { var s = el('select', opsi.map(function (o) { return el('option', o[1], { value: o[0] }); }), { onchange: function () { f(s.value); } }); s.value = nilai; return el('label', [el('span', label), s]); }
  function keping(label, opsi, kini, f) {
    return el('fieldset', [el('legend', label), el('div', opsi.map(function (o) { return el('button', o[1], { type: 'button', 'aria-pressed': String(String(o[0]) === String(kini)), onclick: function (ev) { A.$all('button', ev.currentTarget.parentNode).forEach(function (b) { b.setAttribute('aria-pressed', String(b === ev.currentTarget)); }); f(o[0]); } }); }), { 'class': 'sm-keping' })]);
  }

  var saring = { jj: '', k: '' };
  function naskah() {
    var semua = Object.keys(PER).map(function (p) { return { p: p, L: PER[p] }; }), wadah = el('ul', null, { 'class': 'sm-naskah' }), lagi = el('p', null, { 'class': 'sm-lagi' }), banyak = 24;
    var lomba = {}; semua.forEach(function (x) { var d = x.L[0]; lomba[d.k] = (lomba[d.k] || 0) + 1; });
    var hist = {}; riwayat().forEach(function (r) { if (r.p && !hist[r.p]) hist[r.p] = r; });
    function lukis() {
      var L = semua.filter(function (x) { var d = x.L[0]; return (!saring.jj || d.jj === saring.jj) && (!saring.k || d.k === saring.k); }).sort(function (a, b) { return (b.L[0].y || 0) - (a.L[0].y || 0) || namaNaskah(a).localeCompare(namaNaskah(b), 'id', { numeric: true }); });
      wadah.replaceChildren.apply(wadah, L.slice(0, banyak).map(function (x) {
        var d = x.L[0], h = hist[x.p], n = h && hitung(h);
        return el('li', el('button', [el('span', d.jj || 'Umum', { 'class': 'sm-jenjang', 'data-jj': d.jj }), el('strong', namaNaskah(x)), el('span', x.L.length + ' soal, usul waktu ' + menit(usulWaktu(x.L))), h ? el('span', 'Terakhir: ' + n.benar + ' dari ' + n.total + ' benar', { 'class': 'sm-pernah' }) : ''], { type: 'button', onclick: function () { siap(dariNaskah(x.p)); } }));
      }));
      if (!L.length) wadah.appendChild(el('li', 'Tidak ada naskah dengan pilihan ini.', { 'class': 'sm-hampa' }));
      lagi.replaceChildren(); if (L.length > banyak) lagi.appendChild(tombol('Tampilkan ' + Math.min(24, L.length - banyak) + ' lagi dari ' + (L.length - banyak), function () { banyak += 24; lukis(); }, true));
    }
    lukis();
    return [el('div', [pilihan('Jenjang', [['', 'Semua jenjang'], ['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']], saring.jj, function (v) { saring.jj = v; banyak = 24; lukis(); }),
      pilihan('Lomba', [['', 'Semua lomba']].concat(Object.keys(lomba).sort().map(function (k) { return [k, (cfg.lomba[k] || k || 'Lain') + ' (' + lomba[k] + ')']; })), saring.k, function (v) { saring.k = v; banyak = 24; lukis(); }),
      tombol('Pilihkan satu', function () { var L = semua.filter(function (x) { var d = x.L[0]; return (!saring.jj || d.jj === saring.jj) && (!saring.k || d.k === saring.k) && !hist[x.p]; }); if (L.length) siap(dariNaskah(acak(L)[0].p)); else A.bilang('Semua naskah di pilihan ini sudah pernah kamu kerjakan.'); }, true)], { 'class': 'sm-saring' }), wadah, lagi];
  }
  function dariNaskah(p) { var L = PER[p].slice().sort(function (a, b) { return a.o - b.o; }); return { judul: namaNaskah({ L: L }), ids: L.map(function (d) { return d.id; }), m: usulWaktu(L), n: [1, 0, 0], p: p }; }

  function racik() {
    var ket = el('p', '', { 'class': 'sm-ada', role: 'status' }), mulai = tombol('Siapkan simulasi', function () {
      var L = acak(cocok()).slice(0, RACIK.n).sort(function (a, b) { return a.g - b.g; });
      if (L.length) siap({ judul: ['Simulasi', RACIK.jj, RACIK.b && cfg.bidang[RACIK.b], RACIK.g && SULIT[RACIK.g][0].toLowerCase()].filter(Boolean).join(' '), ids: L.map(function (d) { return d.id; }), m: usulWaktu(L), n: [1, 0, 0] });
    });
    function cocok() { var s = RACIK.baru ? baca('pb.solved', {}) : {}, g = SULIT[RACIK.g]; return DATA.filter(function (d) { return (!RACIK.jj || d.jj === RACIK.jj) && (!RACIK.b || d.b === RACIK.b) && (!g || (d.g >= g[1] && d.g <= g[2])) && (!RACIK.j || d.j === RACIK.j) && !s['bank-' + d.id]; }); }
    function segar() { var n = cocok().length; ket.textContent = n ? n.toLocaleString('id-ID') + ' soal cocok. Simulasi mengambil ' + Math.min(n, RACIK.n) + ' secara acak, dari yang mudah ke yang sulit.' : 'Belum ada soal yang cocok. Coba longgarkan pilihannya.'; mulai.disabled = !n; }
    function atur(k) { return function (v) { RACIK[k] = k === 'n' ? Number(v) : v; segar(); }; }
    var baru = el('input', null, { type: 'checkbox', onchange: function () { RACIK.baru = baru.checked; segar(); } }); baru.checked = RACIK.baru;
    segar();
    return [el('div', [['Pemanasan', '5 soal mudah untuk memulai hari', { g: 'mudah', n: 5 }], ['Setengah babak', '10 soal campuran, semua bidang', { g: '', n: 10 }], ['Uji mental', '10 soal sulit, siapkan banyak kertas', { g: 'sulit', n: 10 }]].map(function (c) {
      return el('button', [el('strong', c[0]), el('span', c[1])], { type: 'button', onclick: function () { Object.assign(RACIK, { b: '', j: '' }, c[2]); if (cocok().length) mulai.click(); else segar(); } });
    }), { 'class': 'sm-cepat' }),
    el('div', [keping('Jenjang', [['', 'Semua'], ['SD', 'SD'], ['SMP', 'SMP'], ['SMA', 'SMA']], RACIK.jj, atur('jj')), keping('Bidang', [['', 'Semua']].concat(Object.keys(cfg.bidang).map(function (b) { return [b, cfg.bidang[b]]; })), RACIK.b, atur('b')),
      keping('Kesulitan', [['', 'Campuran']].concat(Object.keys(SULIT).map(function (g) { return [g, SULIT[g][0]]; })), RACIK.g, atur('g')), keping('Bentuk soal', [['', 'Semua']].concat(Object.keys(JENIS).map(function (j) { return [j, JENIS[j]]; })), RACIK.j, atur('j')),
      keping('Banyak soal', [5, 10, 15, 20, 25, 30, 40].map(function (n) { return [n, n]; }), RACIK.n, atur('n')), el('label', [baru, el('span', 'Hanya soal yang belum pernah kuselesaikan')], { 'class': 'ka-centang' }), el('div', [ket, mulai], { 'class': 'sm-racik-kaki' })], { 'class': 'sm-racik' })];
  }

  // ---------------------------------------------------------------- the sheet before the start
  function siap(c) {
    var L = c.ids.map(cari).filter(Boolean), per = {}, tanpa = L.filter(function (d) { return !d.a && d.j !== 'uraian'; }).length, uraian = L.filter(function (d) { return d.j === 'uraian'; }).length;
    if (!L.length) { A.bilang('Soal simulasi ini tidak ditemukan.', 'no'); return pilih(); }
    c.ids = L.map(function (d) { return d.id; });
    L.forEach(function (d) { per[d.j] = (per[d.j] || 0) + 1; });
    var wkt = A.isian('Waktu (menit)', { type: 'number', min: 0, max: 600, nilai: c.m }, 'Usulan dari jumlah dan bentuk soalnya, bukan waktu resmi. Isi 0 untuk tanpa batas.');
    var nilai = pilihan('Penilaian', [['1,0,0', 'Benar 1, salah 0'], ['4,-1,0', 'Benar 4, salah -1, kosong 0'], ['7,0,0', 'Benar 7, salah 0']], c.n.join(','), function (v) { c.n = v.split(',').map(Number); });
    var mode = 'ujian', latih = keping('Suasana', [['ujian', 'Seperti ujian'], ['latihan', 'Latihan santai']], mode, function (v) { mode = v; ket.textContent = KET[v]; jaga.hidden = v !== 'ujian'; }), KET = { ujian: 'Waktu terus berjalan walaupun halaman ini ditutup. Kepindahan ke tab lain dicatat untukmu sendiri.', latihan: 'Waktu boleh dijeda kapan saja.' }, ket = el('p', KET.ujian, { 'class': 'muted' });
    c.jaga = c.jaga || {};
    var jaga = el('details', [el('summary', 'Pakai pengawasan seperti kontes'), window.PBJagaAtur.formulir({ nilai: c.jaga, ubah: function () {}, sendiri: true, tanpa: ['perangkat'] })], { 'class': 'sm-jaga', open: window.PBJaga.aktif(c.jaga) });
    function pakai() { c.m = Math.max(0, Math.min(600, Math.round(Number(wkt.masukan.value) || 0))); return c; }
    history.replaceState(null, '', alamat(c));
    ganti(el('section', [el('div', [el('p', tombol('Pilih simulasi lain', function () { pilih(); }, true, { 'class': 'ks-tautan' })), el('h2', c.judul), el('dl', [['Soal', L.length]].concat(Object.keys(per).map(function (j) { return [JENIS[j] || 'Lain', per[j]]; })).map(function (x) { return el('div', [el('dt', x[0]), el('dd', String(x[1]))]); }), { 'class': 'sm-fakta' }),
      el('ul', [el('li', 'Siapkan kertas, pensil, dan air minum. Notifikasinya matikan dulu.'), el('li', 'Jawaban tersimpan di peramban ini setiap kali berubah.'), tanpa ? el('li', (tanpa === L.length ? 'Soal-soal ini' : tanpa + ' soal') + ' belum punya kunci di bank soal. Setelah selesai, kamu mencocokkan sendiri jawabanmu dengan pembahasannya.') : '', uraian ? el('li', uraian + ' soal uraian dikerjakan di kertas, lalu kamu nilai sendiri.') : ''], { 'class': 'sm-siap-ket' })]),
    el('form', [wkt, nilai, latih, ket, jaga, el('p', [el('button', 'Mulai sekarang', { type: 'submit', 'class': 'btn sm-mulai' }), tombol('Salin tautan', function () { A.salin(location.href.split('#')[0] + alamat(pakai()), 'Tautan disalin. Siapa pun yang membukanya mendapat simulasi yang sama.'); }, true), el('a', 'Cetak', { 'class': 'btn btn-ghost', href: ROOT + 'bank/latihan/cetak.html#ids=' + c.ids.join(',') + '&judul=' + encodeURIComponent(c.judul) })], { 'class': 'akun-actions' })], { onsubmit: function (ev) {
      ev.preventDefault(); pakai();
      function jalan() { var t = Date.now(), j = mode === 'ujian' ? c.jaga : {}; ujian({ id: uuid(), judul: c.judul, p: c.p, ids: j.acakSoal ? acak(c.ids) : c.ids, jaga: j, m: c.m, n: c.n, mode: mode, mulai: t, batas: c.m ? t + c.m * 60000 : 0, jeda: 0, lepas: 0, jawab: {}, ragu: {}, w: {}, keluar: 0, kini: 0 }); }
      if (baca(JALAN, null)) A.dialog('Ganti simulasi yang belum selesai?', el('p', 'Hanya satu simulasi yang bisa berjalan. Jawaban simulasi sebelumnya hilang.'), 'Mulai yang ini', function () {}, true).then(function (ya) { if (ya) jalan(); }); else jalan();
    } })], { 'class': 'sm-siap' }));
    akar.scrollIntoView({ block: 'start' });
  }
  function cari(id) { return cari.peta[id]; }

  // ---------------------------------------------------------------- the exam
  var teks = {};
  function isiSoal(id) {
    return teks[id] || (teks[id] = window.PBSoal.teks(id).catch(function (e) { delete teks[id]; throw e; }));
  }
  function ujian(s) {
    var L = s.ids.map(cari).filter(Boolean), N = L.length, masuk = Date.now(), waktu = el('strong', '', { 'class': 'sm-jam', role: 'timer' }), petak = el('nav', null, { 'class': 'sm-petak', 'aria-label': 'Nomor soal' }), kotak = el('div', null, { 'class': 'sm-soal-kotak' }), garis = el('span'), hitungan = el('p', '', { 'class': 'sm-hitungan' }), tamat = false, kaliPeringatan = 0, jaga = s.jaga || {}, J = null, awas = el('span', '', { 'class': 'ru-awas', hidden: true });
    function ingat() { if (!tamat && !tulis(JALAN, s) && !kaliPeringatan++) A.bilang('Peramban ini tidak bisa menyimpan. Jangan tutup halaman ini.', 'no'); }
    // time on a problem counts only while the page is on the screen
    function catat() { var t = Date.now(), d = L[s.kini]; if (!s.jeda && !document.hidden && d) s.w[d.id] = (s.w[d.id] || 0) + Math.min(t - masuk, 3600000); masuk = t; }
    function sisa() { return s.batas - (s.jeda || Date.now()); }
    function terisi(d) { return !!s.jawab[d.id]; }
    function lukisPetak() {
      A.$all('button', petak).forEach(function (b, i) { var d = L[i]; b.dataset.s = terisi(d) ? 'isi' : ''; b.dataset.ragu = s.ragu[d.id] ? '1' : ''; if (i === s.kini) { b.setAttribute('aria-current', 'step'); } else b.removeAttribute('aria-current'); b.setAttribute('aria-label', 'Soal ' + (i + 1) + (terisi(d) ? ', terisi' : ', kosong') + (s.ragu[d.id] ? ', ragu-ragu' : '')); });
      var n = L.filter(terisi).length, r = L.filter(function (d) { return s.ragu[d.id]; }).length; hitungan.textContent = n + ' dari ' + N + ' terisi' + (r ? ', ' + r + ' ragu-ragu' : ''); garis.style.transform = 'scaleX(' + n / N + ')';
    }
    function jawab(d, v) { if (v) s.jawab[d.id] = v; else delete s.jawab[d.id]; ingat(); lukisPetak(); }
    var pilihKini = null; // chooses the i-th choice of the problem on the screen
    function isian(d, badan) {
      pilihKini = null;
      if (d.j === 'uraian') { var c = el('input', null, { type: 'checkbox', onchange: function () { jawab(d, c.checked ? '✓' : ''); } }); c.checked = !!s.jawab[d.id]; return el('label', [c, el('span', 'Sudah kukerjakan di kertas')], { 'class': 'ka-centang' }); }
      if (d.j === 'pilihan-ganda') {
        var P = A.$all('.choices > li, .choices > .choice', badan), ada = P.length >= 2 && P.length <= 8, n = ada ? P.length : 5;
        // the choices themselves are the buttons; letters alone only where a picture holds the choices
        var urut = ada && jaga.acakOpsi ? window.PBJaga.acakOpsi(P.map(function (x) { return (A.$('.choice-text', x) || x).textContent; }), s.id + '|' + d.id) : null;
        if (urut) { P = urut.map(function (i) { return P[i]; }); P[0].parentNode.replaceChildren.apply(P[0].parentNode, P); }
        function asli(i) { return String.fromCharCode(65 + (urut ? urut[i] : i)); }
        var K_ = [], pilih_ = function (i) { if (!K_[i]) return; var h = asli(i); jawab(d, s.jawab[d.id] === h ? '' : h); segar(); }, segar = function () { K_.forEach(function (x, i) { x.setAttribute('aria-pressed', String(asli(i) === s.jawab[d.id])); }); };
        for (var i = 0; i < n; i++) (function (i) {
          var h = String.fromCharCode(65 + i), x = ada ? A.$('.choice', P[i]) || P[i] : el('button', el('span', h, { 'class': 'choice-letter' }), { type: 'button', 'aria-label': 'Jawaban ' + h });
          if (ada) { var l = A.$('.choice-letter', x); if (l) l.textContent = h; x.setAttribute('role', 'button'); x.tabIndex = 0; x.addEventListener('keydown', function (ev) { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); pilih_(i); } }); }
          x.classList.add('ru-opsi'); x.addEventListener('click', function () { pilih_(i); }); K_.push(x);
        })(i);
        pilihKini = pilih_; segar();
        return ada ? '' : el('div', K_, { 'class': 'sm-huruf', role: 'group', 'aria-label': 'Jawaban' });
      }
      var x = el('input', null, { maxlength: 120, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Jawaban' }), b = el('small', '', { 'class': 'muted' }); x.value = s.jawab[d.id] || '';
      function dibaca() { var r = window.KontesLib.terbaca(x.value); b.textContent = r.teks && r.teks !== x.value.trim() ? 'Terbaca ' + r.teks : 'Angka, pecahan 3/4, akar sqrt(2), atau pangkat 2^10'; }
      x.addEventListener('input', function () { jawab(d, x.value.trim()); dibaca(); }); dibaca();
      return el('label', [el('span', 'Jawaban'), x, b], { 'class': 'kt-jawab' });
    }
    function buka(i) {
      catat(); s.kini = Math.max(0, Math.min(N - 1, i)); ingat(); lukisPetak();
      var d = L[s.kini], no = s.kini, badan = el('div', el('p', 'Memuat soal…', { 'class': 'muted' }), { 'class': 'sm-soal' }), kolom = el('div', null, { 'class': 'sm-jawab' }), ragu = tombol('Ragu-ragu', function () { s.ragu[d.id] = !s.ragu[d.id]; if (!s.ragu[d.id]) delete s.ragu[d.id]; ragu.setAttribute('aria-pressed', String(!!s.ragu[d.id])); ingat(); lukisPetak(); }, true, { 'class': 'ru-tandai sm-ragu', 'aria-pressed': String(!!s.ragu[d.id]) });
      kotak.replaceChildren(el('div', [el('h2', ['Soal ', String(no + 1), el('small', ' dari ' + N)]), el('span', JENIS[d.j] || '', { 'class': 'muted' }), ragu], { 'class': 'sm-soal-atas' }), badan, kolom, el('p', [no ? tombol('Sebelumnya', function () { buka(no - 1); }, true) : el('span'), no < N - 1 ? tombol('Berikutnya', function () { buka(no + 1); }) : tombol('Periksa dan kumpulkan', akhir)], { 'class': 'sm-langkah' }));
      (function muat() {
        isiSoal(d.id).then(function (t) { if (s.kini !== no || tamat) return; badan.innerHTML = t; A.gambarTikz(badan); kolom.replaceChildren(); A.tambah(kolom, isian(d, badan)); },
          function (e) { if (s.kini !== no) return; var k = el('div'); k.innerHTML = window.PBSoal.pesan(e); badan.replaceChildren(k, tombol('Coba lagi', muat, true)); });
      })();
      if (L[no + 1]) isiSoal(L[no + 1].id).catch(function () {});
      if (alat) alat.segar();
      var b = petak.children[no]; if (b) petak.scrollTo({ left: b.offsetLeft - petak.clientWidth / 2, top: b.offsetTop - petak.clientHeight / 2 });
      scrollTo(0, 0);
    }
    function akhir() {
      var kosong = [], ragu = []; L.forEach(function (d, i) { if (!terisi(d)) kosong.push(i + 1); if (s.ragu[d.id]) ragu.push(i + 1); });
      A.dialog('Kumpulkan sekarang?', [el('p', kosong.length ? 'Masih kosong: soal ' + kosong.join(', ') + '.' : 'Semua soal sudah terisi.'), ragu.length ? el('p', 'Kamu tandai ragu-ragu: soal ' + ragu.join(', ') + '.') : '', s.batas ? el('p', 'Sisa waktu ' + lama(Math.max(0, sisa())) + '.') : ''], 'Kumpulkan', function () {}).then(function (ya) { if (ya) kumpul(); });
    }
    function kumpul() {
      if (tamat) return;
      catat(); tamat = true;
      var r = { id: s.id, waktu: Date.now(), judul: s.judul, p: s.p, ids: s.ids, m: s.m, n: s.n, mode: s.mode, keluar: s.keluar, pakai: Math.min((s.jeda || Date.now()) - s.mulai - s.lepas, s.m ? s.m * 60000 : Infinity), jawab: s.jawab, w: {}, nilai: {}, rubah: 0 };
      if (J) J.lepas(); J = null;
      Object.keys(s.w).forEach(function (id) { r.w[id] = Math.round(s.w[id] / 1000); });
      periksa(r, L).then(function () { simpanRiwayat(r); tulis(JALAN, null); hasil(r); scrollTo(0, 0); });
    }
    function detak() {
      if (!s.batas) { waktu.textContent = 'Tanpa batas'; return; }
      var t = sisa(); waktu.textContent = window.KontesLib.jam(Math.max(0, t)); waktu.classList.toggle('mepet', t < 300000);
      [300000, 60000].forEach(function (b) { if (t < b && t > b - 1100 && !s.jeda) A.bilang(b === 60000 ? 'Tinggal 1 menit.' : 'Tinggal 5 menit.'); });
      if (t <= 0) { clearInterval(jam); A.bilang('Waktu habis. Jawabanmu dikumpulkan.'); kumpul(); }
    }
    var jeda = s.mode === 'latihan' ? tombol('Jeda', function () {
      if (s.jeda) { var d = Date.now() - s.jeda; if (s.batas) s.batas += d; s.lepas += d; s.jeda = 0; masuk = Date.now(); } else { catat(); s.jeda = Date.now(); }
      tampilJeda(); ingat();
    }, true) : '';
    function tampilJeda() { if (jeda) jeda.textContent = s.jeda ? 'Lanjutkan' : 'Jeda'; document.body.classList.toggle('sm-jeda', !!s.jeda); }
    L.forEach(function (d, i) { petak.appendChild(el('button', String(i + 1), { type: 'button', onclick: function () { buka(i); } })); });
    history.replaceState(null, '', location.pathname);
    ganti();
    alat = U.pasang({ kini: function () { return s.kini + 1; }, jam: waktu, tombol: [['← →', 'Pindah soal'], ['A sampai E', 'Pilih jawaban'], ['R', 'Tandai ragu-ragu'], ['C', 'Buka kertas coretan']] });
    A.tambah(akar, [el('header', [el('div', [el('strong', s.judul), hitungan], { 'class': 'sm-judul' }), awas, alat.bilah, waktu, jeda, tombol('Kumpulkan', akhir), el('span', garis, { 'class': 'ru-garis', 'aria-hidden': 'true' })], { 'class': 'sm-atas' }),       el('div', [kotak, el('aside', [el('h3', 'Nomor soal'), petak, el('p', [el('span', [el('i'), 'Terisi']), el('span', [el('i', null, { 'data-kunci-ragu': '' }), 'Ragu-ragu'])], { 'class': 'ru-kunci' })], { 'class': 'sm-sisi' })], { 'class': 'sm-meja' }), el('p', ['Simulasi dijeda. ', tombol('Lanjutkan', function () { jeda.click(); })], { 'class': 'sm-tirai' })]);
    document.body.classList.add('sm-ujian');
    window.onbeforeunload = function () { catat(); ingat(); };
    document.onvisibilitychange = function () { if (tamat) return; if (document.hidden) { var t = Date.now(), d = L[s.kini]; if (!s.jeda) { s.w[d.id] = (s.w[d.id] || 0) + t - masuk; if (!J) s.keluar++; } } masuk = Date.now(); ingat(); if (!document.hidden) detak(); };
    document.onkeydown = function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || s.jeda || A.$('dialog[open]') || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
      var h = ev.key.toUpperCase(), huruf = /^[A-H]$/.test(h) ? h.charCodeAt(0) - 65 : -1;
      if (ev.key === 'ArrowRight') buka(s.kini + 1); else if (ev.key === 'ArrowLeft') buka(s.kini - 1); else if (h === 'R') A.$('.sm-ragu', kotak).click(); else if (h === 'C' && !pilihKini) alat.coret();
      else if (pilihKini && huruf >= 0) pilihKini(huruf); else return;
      ev.preventDefault();
    };
    if (window.PBJaga.aktif(jaga)) J = window.PBJaga.mulai({ aturan: jaga, keluar: s.keluar, kunci: 'sim:' + s.id, nama: ((window.PBAkun && window.PBAkun.get()) || {}).nama || '', area: kotak, tanda: awas, masuk: null,
      // nobody else sees this count
      catat: function (apa) { if (/^(keluar|layar|tutup)$/.test(apa)) { s.keluar++; ingat(); } return Promise.resolve({ keluar: s.keluar, kumpul: !!jaga.batas && s.keluar >= jaga.batas }); },
      habis: function () { A.bilang('Batas keluar tercapai. Jawabanmu dikumpulkan.'); kumpul(); } });
    buka(s.kini); tampilJeda(); detak(); jam = setInterval(function () { if (!s.jeda) detak(); }, 1000);
  }

  // ---------------------------------------------------------------- marking
  function sha(t) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }); }
  // the same form as the answer check of a problem (paket.js, scripts/lib/answers.js)
  function rapi(v) { v = v.trim(); return /^\(?[A-Ea-e]\)?\.?$/.test(v) ? v.replace(/[().]/g, '').toUpperCase() : window.OSNAnswers ? window.OSNAnswers.canon(v) : v.replace(/\s+/g, ''); }
  function periksa(r, L) {
    return Promise.all(L.map(function (d) {
      if (!r.jawab[d.id]) { r.nilai[d.id] = -1; return null; } // left open
      if (!d.a || d.j === 'uraian' || !window.crypto || !crypto.subtle) return null;
      return Promise.all([sha('bank-' + d.id + '|' + rapi(r.jawab[d.id])), d.ah || window.PBSoal.buka(d.id).then(function (x) { return x.a || ''; })]).then(function (x) { r.nilai[d.id] = x[1].split(',').indexOf(x[0]) >= 0 ? 1 : 0; if (r.nilai[d.id]) selesaiSoal(d.id); }, function () { return null; }); // no connection: marked by hand
    }));
  }
  // nilai of a problem: 1 right, 0 wrong, -1 left open, missing = still to be marked
  function hitung(r) {
    var h = { total: r.ids.length, benar: 0, salah: 0, kosong: 0, belum: 0 };
    r.ids.forEach(function (id) { var v = r.nilai[id]; h[v === 1 ? 'benar' : v === 0 ? 'salah' : v === -1 ? 'kosong' : 'belum']++; });
    h.skor = h.benar * r.n[0] + h.salah * r.n[1] + h.kosong * r.n[2]; h.maks = h.total * r.n[0]; h.persen = Math.round(100 * h.benar / h.total);
    return h;
  }
  function batang(L, label) {
    return el('table', [el('caption', label), el('tbody', L.map(function (x) { return el('tr', [el('th', x[0], { scope: 'row' }), el('td', el('span', el('i', null, { style: 'width:' + (x[2] ? Math.max(x[1] ? 2 : 0, 100 * x[1] / x[2]) : 0) + '%' }), { 'class': 'sm-batang' }), { title: x[0] + ': ' + x[3] }), el('td', x[3])]); }))], { 'class': 'sm-tabel-batang' });
  }
  function hasil(r) {
    var L = r.ids.map(cari).filter(Boolean), atas = el('div'), daftar = el('ol', null, { 'class': 'sm-hasil-daftar' });
    function beri(d, v) { r.nilai[d.id] = v; r.rubah = (r.rubah || 0) + 1; if (v === 1) selesaiSoal(d.id); simpanRiwayat(r); lukisAtas(); }
    function lukisAtas() {
      var h = hitung(r), kel = {}, sul = {};
      L.forEach(function (d) { var k = sebut(d), g = d.g <= 3 ? 'Mudah' : d.g <= 6 ? 'Sedang' : 'Sulit', v = r.nilai[d.id]; [[kel, k], [sul, g]].forEach(function (x) { var y = x[0][x[1]] = x[0][x[1]] || [0, 0]; if (v !== undefined) { y[1]++; if (v === 1) y[0]++; } }); });
      function baris(o, urut) { return (urut || Object.keys(o).sort(function (a, b) { return o[b][1] - o[a][1]; })).filter(function (k) { return o[k]; }).slice(0, 8).map(function (k) { return [k, o[k][0], o[k][1], o[k][1] ? o[k][0] + ' dari ' + o[k][1] : 'belum dinilai']; }); }
      var cincin = el('div', el('p', [el('strong', String(h.benar)), el('span', 'dari ' + h.total + ' benar')]), { 'class': 'sm-cincin', role: 'img', 'aria-label': h.benar + ' dari ' + h.total + ' benar' }); cincin.style.setProperty('--p', h.persen);
      var ulang = L.filter(function (d) { return r.nilai[d.id] === 0 || r.nilai[d.id] === -1; });
      atas.replaceChildren(el('section', [cincin, el('div', [el('p', 'Hasil simulasi, ' + tanggal(r.waktu)), el('h2', r.judul),
        h.belum ? el('p', h.belum + ' jawaban belum punya kunci. Buka pembahasannya di bawah, lalu tandai benar atau salah. Skor di sini ikut berubah.', { 'class': 'sm-perlu' }) : '',
        el('dl', [['Skor', A.angka(h.skor) + ' dari ' + A.angka(h.maks)], ['Salah', h.salah], ['Kosong', h.kosong], ['Waktu', lama(r.pakai) + (r.m ? ' dari ' + menit(r.m) : '')], r.mode === 'ujian' ? ['Keluar', (r.keluar || 0) + ' kali'] : null].filter(Boolean).map(function (x) { return el('div', [el('dt', x[0]), el('dd', String(x[1]))]); }), { 'class': 'sm-fakta' }),
        el('p', [ulang.length ? tombol('Ulangi ' + ulang.length + ' soal yang belum benar', function () { siap({ judul: 'Ulangan ' + r.judul.replace(/^Ulangan /, ''), ids: ulang.map(function (d) { return d.id; }), m: usulWaktu(ulang), n: r.n }); }) : '', tombol('Simulasi baru', function () { pilih(); scrollTo(0, 0); }, true), tombol('Tantang teman', function () { A.salin(location.href.split('#')[0] + alamat(r), 'Tautan disalin. Temanmu mendapat soal dan waktu yang sama.'); }, true), tombol('Cetak hasil', function () { window.print(); }, true)], { 'class': 'akun-actions' })])], { 'class': 'sm-hasil' }),
      el('div', [batang(baris(kel), 'Benar per topik'), batang(baris(sul, ['Mudah', 'Sedang', 'Sulit']), 'Benar per tingkat kesulitan'), waktuSoal()], { 'class': 'sm-rinci' }));
    }
    function waktuSoal() {
      var T = L.map(function (d, i) { return ['Soal ' + (i + 1), r.w[d.id] || 0]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6), maks = Math.max.apply(null, T.map(function (t) { return t[1]; }).concat(1));
      return batang(T.map(function (t) { return [t[0], t[1], maks, lama(t[1] * 1000)]; }), 'Paling banyak makan waktu');
    }
    L.forEach(function (d, i) {
      var x = el('li', null), ket = el('div', null, { 'class': 'sm-tandai' }), soal = el('details', [el('summary', 'Lihat soal')]);
      function lukis() {
        var v = r.nilai[d.id], kunci = !!d.a && d.j !== 'uraian' && r.jawab[d.id];
        x.dataset.s = v === 1 ? 'benar' : v === 0 ? 'salah' : v === -1 ? 'kosong' : 'belum';
        ket.replaceChildren(); A.tambah(ket, v === -1 || (kunci && v !== undefined) ? el('span', v === 1 ? 'Benar' : v === 0 ? 'Salah' : 'Kosong', { 'class': 'sm-pil' }) : [['Benar', 1], ['Salah', 0]].map(function (o) { return el('button', o[0], { type: 'button', 'aria-pressed': String(v === o[1]), onclick: function () { beri(d, o[1]); lukis(); } }); }));
      }
      lukis();
      soal.addEventListener('toggle', function () { if (soal.open && !soal._ada) { soal._ada = true; isiSoal(d.id).then(function (t) { var b = el('div', null, { 'class': 'sm-soal' }); b.innerHTML = t; soal.appendChild(b); A.gambarTikz(b); }, function () { soal._ada = false; }); } });
      A.tambah(x, [el('b', String(i + 1)), el('div', [el('p', [el('span', r.jawab[d.id] ? d.j === 'uraian' ? 'Dikerjakan di kertas' : ['Jawabanmu ', el('strong', r.jawab[d.id])] : 'Tidak dijawab'), el('span', [sebut(d), r.w[d.id] ? lama(r.w[d.id] * 1000) : ''].filter(Boolean).join(', '), { 'class': 'muted' })]), soal]), el('a', 'Soal dan pembahasan', { href: ROOT + 'bank/' + d.id + '/index.html', target: '_blank', rel: 'noopener' }), ket]);
      daftar.appendChild(x);
    });
    ganti(atas, el('h2', 'Jawabanmu'), daftar); lukisAtas();
  }

  // ---------------------------------------------------------------- earlier results
  function daftarRiwayat() {
    var R = riwayat();
    if (!R.length) return el('div', [el('strong', 'Belum ada simulasi yang selesai'), el('p', 'Hasil, waktu per soal, dan perkembanganmu dikumpulkan di sini.' + (anggota() ? '' : ' Masuk ke akunmu supaya riwayatnya ikut ke perangkat lain.'))], { 'class': 'ka-kosong' });
    var L = R.filter(function (r) { return !hitung(r).belum; }).slice(0, 12).reverse(), W = 640, H = 170, X = function (i) { return L.length < 2 ? W / 2 : 46 + i * (W - 76) / (L.length - 1); }, Y = function (v) { return 14 + (100 - v) * (H - 34) / 100; }, g = '';
    if (L.length > 1) {
      var T = L.map(function (r, i) { return { x: X(i), y: Y(hitung(r).persen), v: hitung(r).persen, r: r }; }), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), buat = function (n, s, isi) { var e = document.createElementNS(NS, n); Object.keys(s).forEach(function (k) { e.setAttribute(k, s[k]); }); if (isi != null) e.textContent = isi; svg.appendChild(e); return e; };
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Persen benar di ' + L.length + ' simulasi terakhir: ' + T.map(function (t) { return t.v; }).join(', '));
      [0, 50, 100].forEach(function (v) { buat('path', { 'class': 'g', d: 'M40 ' + Y(v) + 'H' + W }); buat('text', { x: 0, y: Y(v) + 4 }, v + '%'); });
      buat('path', { 'class': 'l', d: 'M' + T.map(function (t) { return t.x.toFixed(1) + ' ' + t.y.toFixed(1); }).join('L') });
      T.forEach(function (t, i) { var c = buat('circle', { cx: t.x, cy: t.y, r: 5 }), j = document.createElementNS(NS, 'title'); j.textContent = t.r.judul + ', ' + tanggal(t.r.waktu) + ': ' + t.v + '%'; c.appendChild(j); if (i === T.length - 1) buat('text', { x: t.x, y: t.y + (t.v > 80 ? 24 : -14), 'text-anchor': 'middle', 'class': 'k' }, t.v + '%'); });
      g = el('figure', [el('figcaption', 'Persen benar, dari yang lama ke yang terbaru'), svg], { 'class': 'sm-tren' });
    }
    var soal = R.reduce(function (a, r) { return a + r.ids.length; }, 0), pakai = R.reduce(function (a, r) { return a + r.pakai; }, 0);
    return [el('dl', [['simulasi selesai', R.length], ['soal dikerjakan', soal], ['waktu berlatih', lama(pakai)]].map(function (x) { return el('div', [el('dt', x[0]), el('dd', String(x[1]))]); }), { 'class': 'sm-ringkas' }), g,
      el('ul', R.map(function (r) {
        var h = hitung(r);
        return el('li', [el('div', [el('strong', r.judul), el('span', tanggal(r.waktu) + ', ' + r.ids.length + ' soal, ' + lama(r.pakai), { 'class': 'muted' })]), el('span', h.benar + ' dari ' + h.total + (h.belum ? ', ' + h.belum + ' belum dinilai' : '')), el('p', [tombol('Buka', function () { hasil(r); scrollTo(0, 0); }, true), tombol('Hapus', function () { A.dialog('Hapus hasil ini?', el('p', r.judul + ', ' + tanggal(r.waktu)), 'Hapus', function () { return (anggota() ? window.PBServer.rpc('simulasi_hapus', { siapa: r.id }).catch(function (e) { if (e.kode !== 'PGRST202') throw e; }) : Promise.resolve()).then(function () { tulis(SIMPAN, riwayat().filter(function (x) { return x.id !== r.id; })); }); }, true).then(function (ya) { if (ya) pilih('riwayat'); }); }, true, { 'class': 'ks-tautan' })], { 'class': 'akun-actions' })]);
      }), { 'class': 'sm-riwayat' })];
  }

  // ---------------------------------------------------------------- start
  function awal() {
    var h = new URLSearchParams(location.hash.slice(1)), n = (h.get('n') || '').split(',').map(Number), p = h.get('p');
    if (h.get('hasil')) { var r = riwayat().filter(function (x) { return x.id === h.get('hasil'); })[0]; if (r) return hasil(r); }
    if (p && PER[p]) return siap(dariNaskah(p));
    if (h.get('ids')) { var ids = h.get('ids').split(',').filter(cari).slice(0, 100), m = Number(h.get('m')); return siap({ judul: (h.get('judul') || 'Simulasi').slice(0, 160), ids: ids, m: m >= 0 && m <= 600 && h.has('m') ? Math.round(m) : usulWaktu(ids.map(cari)), n: n.length === 3 && n.every(function (x) { return isFinite(x) && Math.abs(x) <= 20; }) && n[0] > 0 ? n : [1, 0, 0], jaga: bacaJaga(h.get('jaga')) }); }
    pilih(location.hash === '#riwayat' ? 'riwayat' : location.hash === '#racik' ? 'racik' : null);
  }
  window.PBDaftar.muat(ROOT + 'bank/').then(function (D) {
    DATA = D; cari.peta = {}; D.forEach(function (d) { cari.peta[d.id] = d; (PER[d.p] = PER[d.p] || []).push(d); });
    var f = window.PBFokus && window.PBFokus.get(); if (f && /^(SD|SMP|SMA)$/.test(f.j)) saring.jj = RACIK.jj = f.j;
    awal(); samakan().then(function () { if (tabKini === 'riwayat' && A.$('.sm-tabs')) pilih(); });
    window.addEventListener('hashchange', function () { if (!document.body.classList.contains('sm-ujian') && location.hash) awal(); });
  }, function () { akar.replaceChildren(el('p', 'Bank soal belum bisa dimuat. Periksa koneksi, lalu muat ulang halaman ini.', { 'class': 'login-msg no' })); });
})();

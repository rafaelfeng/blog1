// What every part of the discussion shares: small elements, times, messages, dialogs, and the text of
// members. That text is put on the page as text; only formulas between $ signs become HTML, made by
// KaTeX. Used by utas.js, diskusi.js, forum.js and kelola-diskusi.js as window.PBDiskusi.
(function () {
  'use strict';
  var S = window.PBServer, Akun = window.PBAkun;
  if (!S || !Akun) return;
  var ROOT = document.body.getAttribute('data-root') || '';
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, isi, sifat) {
    var x = document.createElement(tag);
    Object.keys(sifat || {}).forEach(function (k) {
      var v = sifat[k];
      if (/^on/.test(k)) x.addEventListener(k.slice(2), v); else if (v === true) x.setAttribute(k, ''); else if (v !== false && v != null) x.setAttribute(k, v);
    });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '' && c !== false) x.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c))); });
    return x;
  }
  function tombol(t, f, kelas, sifat) { return el('button', t, Object.assign({ type: 'button', 'class': kelas || 'btn btn-ghost', onclick: f }, sifat)); }
  // asks once more on the button itself; f returns a promise
  function yakin(t, f, kelas) {
    var b = tombol(t, function () {
      if (b.dataset.yakin) { delete b.dataset.yakin; b.textContent = t; b.disabled = true; f().then(null, function () {}).then(function () { b.disabled = false; }); return; }
      b.dataset.yakin = 1; b.textContent = 'Yakin? ' + t;
      setTimeout(function () { if (b.dataset.yakin) { delete b.dataset.yakin; b.textContent = t; } }, 5000);
    }, kelas);
    return b;
  }
  function tanggal(ms, jam) { return new Date(ms).toLocaleString('id-ID', jam ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }); }
  function lalu(ms) {
    var m = Math.floor((Date.now() - ms) / 60000);
    return m < 1 ? 'baru saja' : m < 60 ? m + ' menit lalu' : m < 1440 ? Math.floor(m / 60) + ' jam lalu' : m < 10080 ? Math.floor(m / 1440) + ' hari lalu' : tanggal(ms);
  }
  var PESAN = {
    net: 'Server tidak terjangkau. Periksa koneksi lalu coba lagi.', ramai: 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.',
    habis: 'Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.', masuk: 'Sesimu sudah berakhir. Masuk lagi untuk melanjutkan, ya.',
    diblokir: 'Akunmu sedang tidak bisa menulis di diskusi.', 'terlalu sering': 'Kamu sudah menulis cukup banyak. Istirahat sebentar, lalu coba lagi.',
    'topik terlalu sering': 'Kamu sudah membuat beberapa topik hari ini. Coba lagi besok.', dikunci: 'Topik ini dikunci, jadi tidak bisa dibalas lagi.', judul: 'Judul topik paling sedikit 5 huruf.',
    'terlalu banyak': 'Simpananmu sudah penuh. Lepas beberapa dulu.', sama: 'Tulisan yang sama sudah terkirim.', isi: 'Tulisannya masih terlalu pendek.', 'tidak ada': 'Topik atau tulisan ini sudah tidak ada.',
    'bukan pengelola': 'Akun ini bukan pengelola situs.', pengelola: 'Pengelola situs tidak bisa diblokir.', PGRST202: 'Basis data belum diperbarui. Jalankan supabase/diskusi.sql, lalu supabase/forum.sql di Supabase.',
  };
  function pesan(e) { return PESAN[e.kode] || 'Belum berhasil (' + (e.kode || e.message) + '). Coba lagi.'; }

  // ---------------------------------------------------------------- text with formulas
  var RUMUS = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$((?:\\[\s\S]|[^$\\\n])+?)\$/g;
  var katexSiap;
  function katex() {
    if (!katexSiap) katexSiap = window.katex ? Promise.resolve() : new Promise(function (ya, tidak) {
      document.head.appendChild(el('script', null, { src: ROOT + 'assets/katex/katex.min.js', onload: ya, onerror: function () { katexSiap = null; tidak(); } }));
    });
    return katexSiap;
  }
  function rumus(s, isi, blok, asal) {
    katex().then(function () {
      try { window.katex.render(isi, s, { displayMode: blok, throwOnError: true, trust: false, strict: false, maxSize: 20, maxExpand: 200 }); }
      catch (e) { s.textContent = asal; s.classList.add('dk-salah'); s.title = 'Rumus ini belum benar'; }
    }, function () {});
  }
  // text with formulas, without blocks: also for titles
  function baris(teks, x) {
    var i = 0, m;
    x = x || el('span');
    RUMUS.lastIndex = 0;
    while ((m = RUMUS.exec(teks))) {
      var blok = m[1] != null || m[2] != null, depan = teks.slice(i, m.index);
      if (depan) x.appendChild(document.createTextNode(blok ? depan.replace(/\s+$/, '') : depan));
      var s = el('span', m[0], { 'class': blok ? 'dk-blok' : 'dk-rumus' });
      rumus(s, m[1] || m[2] || m[3] || m[4], blok, m[0]);
      x.appendChild(s);
      i = RUMUS.lastIndex;
      if (blok) i += /^\s*/.exec(teks.slice(i))[0].length; // the formula has its own line already
      RUMUS.lastIndex = i;
    }
    if (i < teks.length) x.appendChild(document.createTextNode(teks.slice(i)));
    return x;
  }
  // Lines that start with "> " are a quote; its first line may name the post: "> #3 Budi W."
  function kutipan(teks, x) {
    teks.split(/((?:^>(?: .*)?(?:\n|$))+)/m).forEach(function (t, i) {
      if (i % 2 === 0) { t = t.replace(/^\n+|\s+$/g, ''); if (t) baris(t, x.appendChild(el('div', null, { 'class': 'dk-alinea' }))); return; }
      var isi = t.replace(/^> ?/gm, '').trim(), m = /^#(\d{1,6}) (.{1,40})(?:\n|$)/.exec(isi), q = el('blockquote', null, { 'class': 'dk-kutip' });
      if (m) { q.appendChild(el('button', '#' + m[1] + ' ' + m[2], { type: 'button', 'class': 'dk-dari', 'data-ke': m[1] })); isi = isi.slice(m[0].length); }
      if (isi) baris(isi, q.appendChild(el('div')));
      x.appendChild(q);
    });
    return x;
  }
  // [solusi]...[/solusi] and [petunjuk]...[/petunjuk] stay closed until the reader opens them
  function tertutup(label, isi) { return el('details', [el('summary', label), isi], { 'class': 'dk-solusi' }); }
  function tulisan(teks) {
    var x = el('div', null, { 'class': 'dk-teks' });
    String(teks).split(/\[(solusi|petunjuk)\]([\s\S]*?)\[\/\1\]/).forEach(function (t, i, semua) {
      if (i % 3 === 0) { if (t.trim()) kutipan(t, x); }
      else if (i % 3 === 2) x.appendChild(tertutup(semua[i - 1] === 'solusi' ? 'Solusi' : 'Petunjuk', kutipan(t.trim(), el('div'))));
    });
    return x;
  }

  // An avatar drawn from a number: a small pattern of triangles, the same on the left and the right.
  function avatar(no, nama) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), d = '', d2 = '', n = Number(no) || 0;
    function acak() { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; }
    if (no == null) return el('span', nama === 'Anggota' ? '?' : nama.charAt(0).toUpperCase(), { 'class': 'dk-avatar', 'aria-hidden': 'true' });
    n = n % 2147483648; acak();
    for (var y = 0; y < 4; y++) for (var c = 0; c < 2; c++) {
      var r = acak(), naik = acak() < .5, a = [c, y], b = naik ? [c + 1, y] : [c, y + 1], e = [c + 1, y + 1], f = naik ? [c, y + 1] : [c + 1, y];
      var pola = r < .72 ? [naik ? [a, b, f] : [a, b, e]] : [];
      if (r > .3) pola.push(naik ? [b, e, f] : [a, f, e]);
      pola.forEach(function (p, i) {
        [function (q) { return q; }, function (q) { return [4 - q[0], q[1]]; }].forEach(function (g) {
          var t = 'M' + p.map(function (q) { return g(q).join(' '); }).join('L') + 'z';
          if ((i + (r > .5 ? 1 : 0)) % 2) d += t; else d2 += t;
        });
      });
    }
    s.setAttribute('viewBox', '0 0 4 4'); s.setAttribute('class', 'dk-avatar'); s.setAttribute('aria-hidden', 'true');
    [[d, 1], [d2, .45]].forEach(function (p) { var q = document.createElementNS(NS, 'path'); q.setAttribute('d', p[0]); q.setAttribute('opacity', p[1]); s.appendChild(q); });
    return s;
  }

  // icons, drawn for this site on a grid of 20
  var IKON = {
    suka: 'M10 16.5C5 13 3 10.4 3 7.7A3.7 3.7 0 0 1 10 6a3.7 3.7 0 0 1 7 1.7c0 2.7-2 5.3-7 8.8z', kutip: 'M8 5.500C5.5 6.5 4 8.5 4 11v3.500h4.500V10H6.200M16 5.500c-2.5 1-4 3-4 5.500v3.500h4.500V10h-2.3',
    balas: 'M8 5 3.5 9.5 8 14M3.5 9.500H12a4.5 4.5 0 0 1 4.5 4.500v1.5', lapor: 'M5 17V3.500h9.500L12 7.500l2.5 4H5', simpan: 'M5.5 3h9v14L10 13.5 5.5 17z',
    sematkan: 'M7 3h6l-1 5 3 3H5l3-3zM10 11v6', dikunci: 'M5 9h10v7.500H5zM7 9V6.500a3 3 0 0 1 6 0V9', jumlah: 'M3 4.500h14v9H9l-3.5 3v-3H3z', cari: 'M9 3.500a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM13 13l4 4',
    penuh: 'M12 3.500h4.500V8M8 16.500H3.500V12M16 4l-5 5M4 16l5-5', tutup: 'M5 5l10 10M15 5 5 15', baru: 'M10 4v12M4 10h12', baca: 'M3 10.5 7 14.5 16.5 5', kembali: 'M12 4.5 6.5 10l5.5 5.5', soal: 'M5 3h7l3.5 3.500V17H5zM8 9.500h5M8 12.500h5',
  };
  function ikon(nama) {
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('class', 'dk-ikon'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IKON[nama]); s.appendChild(p);
    return s;
  }

  // ---------------------------------------------------------------- dialog with a small form
  // isian: elements of the form; kirim(form) -> promise of a text to show, or null to close at once
  function dialog(judul, isian, label, kirim) {
    var kabar = el('p', null, { 'class': 'login-msg', role: 'status' }), kirimBtn = el('button', label, { type: 'submit', 'class': 'btn' });
    var batal = tombol('Batal', function () { d.close(); });
    var f = el('form', [el('h2', judul)].concat(isian, kabar, el('p', [kirimBtn, batal], { 'class': 'akun-actions' })), { method: 'dialog' });
    var d = el('dialog', f, { 'class': 'dk-dialog', 'aria-label': judul });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      kirimBtn.disabled = true; kabar.className = 'login-msg'; kabar.textContent = 'Mengirim…';
      kirim(f).then(function (t) {
        if (!t) return d.close();
        f.replaceChildren(el('h2', judul), el('p', t), el('p', tombol('Tutup', function () { d.close(); }, 'btn'), { 'class': 'akun-actions' }));
        $('button', f).focus();
      }, function (e) { kabar.className = 'login-msg no'; kabar.textContent = pesan(e); kirimBtn.disabled = false; });
    });
    d.addEventListener('close', function () { d.remove(); });
    document.body.appendChild(d);
    d.showModal();
    return d;
  }
  function isian(label, x) { return el('label', [el('span', label), x], { 'class': 'dk-isian' }); }

  // an account with a session on the server; older accounts with a user name have none
  function anggota() { var a = Akun.get(); return !!(a && a.server && S.ada()); }

  window.PBDiskusi = {
    ROOT: ROOT, el: el, tombol: tombol, yakin: yakin, tanggal: tanggal, lalu: lalu, pesan: pesan, tulisan: tulisan, baris: baris, tertutup: tertutup,
    avatar: avatar, ikon: ikon, dialog: dialog, isian: isian, anggota: anggota,
  };
})();

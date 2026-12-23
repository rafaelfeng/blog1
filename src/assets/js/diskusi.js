// Discussion under a problem of the bank and the form "Laporkan kesalahan" (docs/diskusi.md).
// Everything comes from functions in supabase/diskusi.sql. What members type is put on the page
// as text; only formulas between $ signs become HTML, made by KaTeX.
// kelola-diskusi.js uses the helpers in window.PBDiskusi.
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
    habis: 'Sesimu berakhir. Masuk lagi untuk melanjutkan.', masuk: 'Sesimu berakhir. Masuk lagi untuk melanjutkan.',
    diblokir: 'Akunmu sedang tidak bisa menulis di diskusi.', 'terlalu sering': 'Kamu sudah menulis cukup banyak. Istirahat sebentar, lalu coba lagi.',
    sama: 'Tulisan yang sama sudah terkirim.', isi: 'Tulisannya masih terlalu pendek.', 'tidak ada': 'Komentar ini sudah tidak ada. Muat ulang halaman.',
    'bukan pengelola': 'Akun ini bukan pengelola situs.', pengelola: 'Pengelola situs tidak bisa diblokir.', PGRST202: 'Basis data belum diperbarui. Jalankan supabase/diskusi.sql di Supabase.',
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
  function tulisan(teks) {
    var x = el('div', null, { 'class': 'dk-teks' }), i = 0, m, rumus = [];
    RUMUS.lastIndex = 0;
    while ((m = RUMUS.exec(teks))) {
      var blok = m[1] != null || m[2] != null, depan = teks.slice(i, m.index);
      if (depan) x.appendChild(document.createTextNode(blok ? depan.replace(/\s+$/, '') : depan));
      var s = el('span', m[0], { 'class': blok ? 'dk-blok' : 'dk-rumus' });
      rumus.push([s, m[1] || m[2] || m[3] || m[4], blok, m[0]]);
      x.appendChild(s);
      i = RUMUS.lastIndex;
      if (blok) i += /^\s*/.exec(teks.slice(i))[0].length; // the formula has its own line already
      RUMUS.lastIndex = i;
    }
    if (i < teks.length) x.appendChild(document.createTextNode(teks.slice(i)));
    if (rumus.length) katex().then(function () {
      rumus.forEach(function (r) {
        try { window.katex.render(r[1], r[0], { displayMode: r[2], throwOnError: true, trust: false, strict: false, maxSize: 20, maxExpand: 200 }); }
        catch (e) { r[0].textContent = r[3]; r[0].classList.add('dk-salah'); r[0].title = 'Rumus ini belum benar'; }
      });
    }, function () {});
    return x;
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

  window.PBDiskusi = { el: el, tombol: tombol, yakin: yakin, tanggal: tanggal, lalu: lalu, pesan: pesan, tulisan: tulisan, dialog: dialog, isian: isian };

  // ================================================================ on a problem page
  var kotak = $('[data-diskusi]');
  if (!kotak) return;
  var kode = kotak.getAttribute('data-diskusi'), wadah = $('[data-dk-isi]', kotak), data = null;
  function anggota() { var a = Akun.get(); return !!(a && a.server && S.ada()); }

  // ---------------------------------------------------------------- error report
  var JENIS = [['soal', 'Teks soal salah atau tidak lengkap'], ['jawaban', 'Jawaban salah'], ['solusi', 'Penyelesaian salah atau kurang jelas'], ['gambar', 'Gambar salah atau tidak muncul'], ['terjemahan', 'Terjemahan salah'], ['sumber', 'Sumber atau tahun salah'], ['lain', 'Lainnya']];
  function namaJenis(j) { return JENIS.filter(function (x) { return x[0] === j; })[0][1]; }
  var lapor = $('[data-lapor-soal]');
  if (lapor) lapor.addEventListener('click', function () {
    if (!anggota()) { location.href = ROOT + 'login.html?next=' + encodeURIComponent(location.pathname + location.search); return; }
    dialog('Laporkan kesalahan', [
      isian('Yang salah', el('select', JENIS.map(function (j) { return el('option', j[1], { value: j[0] }); }), { name: 'jenis' })),
      isian('Jelaskan kesalahannya', el('textarea', null, { name: 'teks', rows: 5, minlength: 5, maxlength: 2000, required: true, placeholder: 'Misalnya: seharusnya $x^2+1$, bukan $x^2-1$' })),
    ], 'Kirim laporan', function (f) {
      return S.rpc('diskusi_lapor_soal', { kode: kode, jenis: f.elements.jenis.value, teks: f.elements.teks.value }).then(function () {
        if (data) muat();
        return 'Terima kasih. Pengelola akan memeriksa laporanmu, dan jawabannya muncul di bawah soal ini.';
      });
    });
  });

  if (!anggota()) {
    var a = Akun.get();
    if (a) wadah.replaceChildren(el('p', a.server ? ['Sesimu berakhir. ', el('a', 'Masuk lagi', { href: ROOT + 'login.html?next=' + encodeURIComponent(location.pathname) }), ' untuk membuka diskusi.'] : 'Diskusi terbuka untuk akun yang masuk dengan email. Akun lama dengan nama pengguna belum bisa ikut.', { 'class': 'dk-tamu' }));
    return;
  }

  // ---------------------------------------------------------------- comments
  // the form for a new comment, a reply or a change
  function formulir(o) {
    var t = el('textarea', null, { rows: o.balas ? 3 : 4, maxlength: 3000, required: true, 'aria-label': o.label, placeholder: o.contoh || '' });
    var tanda = el('input', null, { type: 'checkbox' }), lihat = el('div', null, { 'class': 'dk-pratinjau', hidden: true }), kabar = el('p', null, { 'class': 'login-msg', role: 'status' });
    var kirim = el('button', o.tombol, { type: 'submit', 'class': 'btn' }), tunda;
    t.value = o.isi || ''; tanda.checked = !!o.solusi;
    function pratinjau() {
      RUMUS.lastIndex = 0;
      var ada = RUMUS.test(t.value);
      lihat.hidden = !ada;
      if (ada) lihat.replaceChildren(el('span', 'Pratinjau', { 'class': 'muted' }), tulisan(t.value));
    }
    t.addEventListener('input', function () { clearTimeout(tunda); tunda = setTimeout(pratinjau, 250); });
    pratinjau();
    var f = el('form', [t, lihat,
      el('div', [el('label', [tanda, el('span', 'Berisi solusi atau jawaban')], { 'class': 'dk-tanda', title: 'Isinya tertutup sampai pembaca membukanya' }), el('span', 'Tulis rumus di antara tanda $, misalnya $x^2$', { 'class': 'muted' })], { 'class': 'dk-opsi' }),
      kabar, el('p', [kirim, o.batal && tombol('Batal', o.batal)], { 'class': 'akun-actions' })], { 'class': 'dk-form', method: 'post' });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      kirim.disabled = true; kabar.className = 'login-msg'; kabar.textContent = 'Mengirim…';
      o.kirim(t.value, tanda.checked).then(function (no) { return muat(no); }).catch(function (e) { kabar.className = 'login-msg no'; kabar.textContent = pesan(e); kirim.disabled = false; });
    });
    return f;
  }

  function satu(k, balasan) {
    var li = el('li', null, { 'class': 'dk-item', id: 'komentar-' + k.no, tabindex: '-1' });
    if (k.isi == null) {
      li.appendChild(el('p', k.status === 'hapus' ? 'Komentar ini dihapus.' : 'Komentar ini disembunyikan pengelola.', { 'class': 'dk-kosong' }));
    } else {
      var kabar = el('p', null, { 'class': 'login-msg', role: 'status' }), isi = tulisan(k.isi), bawah = el('div');
      if (k.solusi) isi = el('details', [el('summary', 'Berisi solusi. Buka untuk membaca'), isi], { 'class': 'dk-solusi' });
      var gagal = function (e) { kabar.className = 'login-msg no'; kabar.textContent = pesan(e); };
      var ulang = function (janji) { return janji.then(function () { return muat(); }).catch(gagal); };
      var tampil = k.status === 'tampil', tulis = !data.blokir, link = 'dk-aksi';
      var suka = tombol('', function () {
        suka.disabled = true;
        S.rpc('diskusi_suka', { nomor: k.no, ya: !k.disuka }).then(function (n) { k.disuka = !k.disuka; k.suka = n; labelSuka(); }).catch(gagal).then(function () { suka.disabled = false; });
      }, link + ' dk-suka');
      var labelSuka = function () { suka.textContent = 'Suka' + (k.suka ? ' ' + k.suka : ''); suka.setAttribute('aria-pressed', String(!!k.disuka)); };
      labelSuka();
      li.append(
        el('span', k.nama.charAt(0).toUpperCase(), { 'class': 'dk-inisial', 'aria-hidden': 'true' }),
        el('div', [
          el('p', [el('strong', k.nama), k.pengelola && el('span', 'Pengelola', { 'class': 'dk-lencana' }), el('time', lalu(k.dibuat) + (k.diubah ? ', diedit' : ''), { datetime: new Date(k.dibuat).toISOString(), title: tanggal(k.dibuat, true) })], { 'class': 'dk-kepala' }),
          !tampil && el('p', k.milik && !data.pengelola ? 'Komentarmu disembunyikan. Pengelola akan memeriksanya.' : 'Disembunyikan dari anggota lain.', { 'class': 'dk-ket' }),
          isi,
          el('div', [
            tampil && tulis && !k.milik ? suka : k.suka ? el('span', k.suka + ' suka', { 'class': 'muted' }) : '',
            tampil && tulis && tombol('Balas', function () {
              if (bawah.firstChild) return bawah.replaceChildren();
              bawah.replaceChildren(formulir({ balas: true, label: 'Balasan untuk ' + k.nama, tombol: 'Kirim balasan', batal: function () { bawah.replaceChildren(); }, kirim: function (t, s) { return S.rpc('diskusi_tulis', { kode: kode, teks: t, balas: k.no, solusi: s }); } }));
              $('textarea', bawah).focus();
            }, link),
            k.milik && tampil && tulis && tombol('Ubah', function () {
              bawah.replaceChildren(formulir({ isi: k.isi, solusi: k.solusi, label: 'Ubah komentar', tombol: 'Simpan', batal: function () { bawah.replaceChildren(); }, kirim: function (t, s) { return S.rpc('diskusi_ubah', { nomor: k.no, teks: t, solusi: s }).then(function () { return k.no; }); } }));
              $('textarea', bawah).focus();
            }, link),
            k.milik && yakin('Hapus', function () { return ulang(S.rpc('diskusi_hapus', { nomor: k.no })); }, link),
            data.pengelola && tombol(tampil ? 'Sembunyikan' : 'Tampilkan', function () { ulang(S.rpc('kelola_diskusi_komentar', { nomor: k.no, tindakan: tampil ? 'sembunyi' : 'tampil' })); }, link),
            data.pengelola && !k.milik && yakin('Hapus', function () { return ulang(S.rpc('kelola_diskusi_komentar', { nomor: k.no, tindakan: 'hapus' })); }, link),
            !k.milik && !data.pengelola && tampil && tulis && (k.dilapor ? el('span', 'Sudah dilaporkan', { 'class': 'muted' }) : tombol('Laporkan', function () {
              dialog('Laporkan komentar', [isian('Alasan', el('textarea', null, { name: 'alasan', rows: 3, maxlength: 300, required: true, placeholder: 'Misalnya: kata kasar, spam, atau data pribadi' }))], 'Kirim laporan', function (f) {
                return S.rpc('diskusi_lapor', { nomor: k.no, alasan: f.elements.alasan.value }).then(function () { muat(); return 'Terima kasih. Pengelola akan memeriksa komentar ini.'; });
              });
            }, link)),
          ], { 'class': 'dk-baris' }),
          kabar, bawah,
        ], { 'class': 'dk-badan' }));
    }
    if (balasan && balasan.length) li.appendChild(el('ol', balasan.map(function (b) { return satu(b); }), { 'class': 'dk-daftar dk-balasan' }));
    return li;
  }

  function gambar() {
    var anak = {}, akar = [], tampak = data.komentar.filter(function (k) { return k.isi != null; }).length;
    data.komentar.forEach(function (k) { if (k.induk) (anak[k.induk] = anak[k.induk] || []).push(k); else akar.push(k); });
    // replies whose first comment is not in the answer (only with hundreds of comments)
    Object.keys(anak).forEach(function (i) { if (!akar.some(function (k) { return String(k.no) === i; })) akar = akar.concat(anak[i]); });
    $('#dk-judul').textContent = 'Diskusi' + (tampak ? ' (' + tampak + ')' : '');
    var STATUS = { baru: 'Menunggu diperiksa', selesai: 'Sudah diperbaiki', tolak: 'Sudah diperiksa, tidak diubah' };
    wadah.replaceChildren.apply(wadah, [
      data.laporanku.length && el('ul', data.laporanku.map(function (l) {
        return el('li', [el('strong', STATUS[l.status] + '. '), 'Laporanmu (' + namaJenis(l.jenis).toLowerCase() + ', ' + tanggal(l.dibuat) + ')', l.tanggapan ? ': ' + l.tanggapan : '.']);
      }), { 'class': 'dk-laporanku', 'aria-label': 'Laporanmu tentang soal ini' }),
      akar.length ? el('ol', akar.map(function (k) { return satu(k, anak[k.no]); }), { 'class': 'dk-daftar' }) : el('p', 'Belum ada diskusi untuk soal ini.' + (data.blokir ? '' : ' Mulai dengan pertanyaan atau cara lain.'), { 'class': 'muted' }),
      data.blokir ? el('p', 'Akunmu tidak bisa menulis di diskusi ' + (data.blokir.sampai ? 'sampai ' + tanggal(data.blokir.sampai, true) : 'untuk saat ini') + (data.blokir.alasan ? '. Alasan: ' + data.blokir.alasan : '') + '.', { 'class': 'dk-ket' })
        : el('div', [el('p', ['Kamu menulis sebagai ', el('strong', data.nama.replace(/\.$/, '')), '. Jangan menulis nomor telepon atau data pribadi.'], { 'class': 'muted' }),
          formulir({ label: 'Tulis komentar', tombol: 'Kirim', contoh: 'Tulis pertanyaan, petunjuk, atau cara lain', kirim: function (t, s) { return S.rpc('diskusi_tulis', { kode: kode, teks: t, solusi: s }); } })], { 'class': 'dk-tulis' }),
    ].filter(Boolean));
  }
  function sorot(id) { var x = document.getElementById(id); if (x) { x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true }); x.classList.add('dk-baru'); } }
  function muat(no) {
    return S.rpc('diskusi_baca', { kode: kode }).then(function (d) { data = d; gambar(); if (no) sorot('komentar-' + no); });
  }
  function mulai() {
    wadah.replaceChildren(el('p', 'Memuat diskusi…', { 'class': 'muted', role: 'status' }));
    muat(/^#komentar-\d+$/.test(location.hash) ? location.hash.slice(10) : null).catch(function (e) {
      // before supabase/diskusi.sql has been run there is no discussion to show
      if (e.kode === 'PGRST202' && !(Akun.get() || {}).pengelola) { kotak.hidden = true; if (lapor) lapor.hidden = true; return; }
      wadah.replaceChildren(el('p', pesan(e), { 'class': 'login-msg no', role: 'status' }), el('p', tombol('Coba lagi', mulai), { 'class': 'akun-actions' }));
    });
  }
  // asked for only when the reader comes near it
  if (/^#(diskusi|komentar-\d+)$/.test(location.hash) || !window.IntersectionObserver) mulai();
  else {
    var amati = new IntersectionObserver(function (x) { if (x.some(function (y) { return y.isIntersecting; })) { amati.disconnect(); mulai(); } }, { rootMargin: '300px' });
    wadah.replaceChildren(el('p', 'Memuat diskusi…', { 'class': 'muted' }));
    amati.observe(kotak);
  }
})();

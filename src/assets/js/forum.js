// The forum (forum/index.html): topics on the left, the open topic on the right; on a phone one after
// the other. The address keeps the state: ?t= open topic, ?s= list, ?tag=, ?q=, ?baru=1 new topic.
// The posts are drawn by utas.js; functions: supabase/forum.sql.
(function () {
  'use strict';
  var S = window.PBServer, D = window.PBDiskusi, akar = document.querySelector('[data-forum]');
  if (!S || !D || !akar) return;
  function $(s, r) { return (r || document).querySelector(s); }
  var el = D.el, tombol = D.tombol, ikon = D.ikon;
  if (!D.anggota()) {
    var a = window.PBAkun.get();
    if (a) $('[data-fr-tamu] p').textContent = a.server ? 'Sesimu berakhir. Masuk lagi untuk membuka diskusi.' : 'Diskusi terbuka untuk akun yang masuk dengan email. Akun lama dengan nama pengguna belum bisa ikut.';
    $('[data-fr-tamu]').hidden = false;
    return;
  }

  var SARING = [['semua', 'Semua'], ['belum', 'Belum dibaca'], ['soal', 'Soal bank'], ['umum', 'Umum'], ['simpan', 'Tersimpan'], ['saya', 'Topikku']];
  var KOSONG = { semua: 'Belum ada topik. Mulai yang pertama.', belum: 'Semua sudah kamu baca.', soal: 'Belum ada diskusi soal. Buka satu soal, lalu mulai obrolannya di bawahnya.', umum: 'Belum ada topik umum. Mulai yang pertama.', simpan: 'Belum ada topik atau tulisan yang kamu simpan.', saya: 'Kamu belum menulis di topik mana pun.' };
  var st, daftar = [], lagi = false, minta = 0, utas = null, buka = 0, pengelola = false, awal = document.title, terakhir = 0;
  function baca() {
    var p = new URLSearchParams(location.search), s = p.get('s');
    return { t: p.get('t') || '', s: SARING.some(function (x) { return x[0] === s; }) ? s : 'semua', tag: p.get('tag') || '', q: p.get('q') || '', baru: p.get('baru') === '1' };
  }
  function alamat(x, hash) {
    var p = new URLSearchParams(), y = Object.assign({}, st, x);
    if (y.t) p.set('t', y.t); if (y.s !== 'semua') p.set('s', y.s); if (y.tag) p.set('tag', y.tag); if (y.q) p.set('q', y.q); if (y.baru) p.set('baru', '1');
    return (String(p) ? '?' + p : location.pathname) + (hash || '');
  }
  function ke(x, ganti) {
    history[ganti ? 'replaceState' : 'pushState'](null, '', alamat(x));
    terapkan();
  }

  // ---------------------------------------------------------------- frame
  var belum = el('span'), tab = el('div', SARING.map(function (x) {
    return tombol(x[0] === 'belum' ? [x[1], belum] : x[1], function () { ke({ s: x[0], t: st.t, baru: false }, true); }, 'fr-tab', { 'data-s': x[0] });
  }), { 'class': 'fr-tabs', role: 'group', 'aria-label': 'Tampilkan' });
  var cari = el('input', null, { type: 'search', placeholder: 'Cari topik atau tulisan', 'aria-label': 'Cari topik atau tulisan', maxlength: 80 });
  var tag = el('input', null, { type: 'text', list: 'fr-tag', placeholder: 'Saring menurut tag', 'aria-label': 'Saring menurut tag', maxlength: 30, autocomplete: 'off' }), pilihanTag = el('datalist', null, { id: 'fr-tag' });
  var hapusTag = tombol(ikon('tutup'), function () { ke({ tag: '' }, true); }, 'fr-hapus', { 'aria-label': 'Hapus saringan tag', hidden: true });
  var ol = el('ol', null, { 'class': 'fr-topik' }), kabar = el('p', null, { 'class': 'fr-kabar', role: 'status' });
  var kiri = el('div', [el('div', [el('div', [ikon('cari'), cari], { 'class': 'fr-kolom' }), el('div', [ikon('cari'), tag, hapusTag, pilihanTag], { 'class': 'fr-kolom' }), tab], { 'class': 'fr-saring' }), el('div', [ol, kabar], { 'class': 'fr-gulung' })], { 'class': 'fr-kiri' });
  var kanan = el('div', null, { 'class': 'fr-kanan', tabindex: '-1' });
  function alat(nama, label, f, sifat) { return tombol([ikon(nama), el('span', label)], f, 'fr-alat', sifat); }
  akar.replaceChildren(
    el('div', [el('h1', 'Diskusi'), el('div', [
      alat('baca', 'Tandai semua dibaca', function (ev) { var b = ev.currentTarget; b.disabled = true; S.rpc('forum_baca_semua').then(function () { return muatDaftar(); }).catch(gagalDaftar).then(function () { b.disabled = false; }); }),
      alat('baru', 'Topik baru', function () { ke({ t: '', baru: true }); }),
    ], { 'class': 'fr-alat-baris' })], { 'class': 'fr-judul' }),
    kiri, kanan);
  akar.hidden = false;
  var tunda;
  cari.addEventListener('input', function () { clearTimeout(tunda); tunda = setTimeout(function () { ke({ q: cari.value.trim() }, true); }, 350); });
  function pakaiTag() { var v = tag.value.trim().toLowerCase(); if (v !== st.tag) ke({ tag: v }, true); }
  tag.addEventListener('change', pakaiTag);
  // a choice from the list of the browser comes as an input event
  tag.addEventListener('input', function () { if (!tag.value || Array.prototype.some.call(pilihanTag.children, function (o) { return o.value === tag.value; })) pakaiTag(); });

  // ---------------------------------------------------------------- list
  function gagalDaftar(e) { kabar.replaceChildren(D.pesan(e), ' ', tombol('Coba lagi', function () { muatDaftar(); }, 'dk-aksi')); }
  function baris(x) {
    var pilih = x.kunci === st.t, lambang = [x.sematkan && 'sematkan', x.dikunci && 'dikunci'].filter(Boolean);
    var link = el('a', [
      el('span', [lambang.map(ikon), D.baris(x.judul || x.kunci)].flat(), { 'class': 'fr-nama' }),
      el('span', [el('span', x.penulis || 'Soal bank', { 'class': 'fr-oleh' }), el('span', [String(Math.max(0, x.jumlah - (x.penulis ? 1 : 0))), ikon('jumlah')], { 'class': 'fr-jumlah', title: 'Jumlah balasan' })], { 'class': 'fr-dua' }),
      el('span', [ikon('balas'), D.tanggal(x.akhir) + (x.oleh ? ' oleh ' + x.oleh : '')], { 'class': 'fr-akhir', title: D.tanggal(x.akhir, true) }),
      x.sembunyi && el('span', 'Disembunyikan dari anggota lain', { 'class': 'fr-akhir' }),
    ], { href: alamat({ t: x.kunci, baru: false }), 'class': 'fr-baris' + (x.baru ? ' baru' : ''), 'aria-current': pilih ? 'true' : null });
    link.addEventListener('click', function (ev) {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button) return;
      ev.preventDefault();
      x.baru = false; ke({ t: x.kunci, baru: false });
    });
    if (lambang.length || x.baru) link.appendChild(el('span', [x.sematkan && 'Disematkan. ', x.dikunci && 'Dikunci. ', x.baru && 'Belum dibaca.'], { 'class': 'fr-suara' }));
    return el('li', link);
  }
  function gambarDaftar() {
    ol.replaceChildren.apply(ol, daftar.map(baris));
    kabar.replaceChildren(!daftar.length ? (st.q || st.tag ? 'Tidak ada topik yang cocok.' : KOSONG[st.s]) : '', lagi ? tombol('Muat topik berikutnya', function (ev) { ev.target.disabled = true; muatDaftar(true); }) : '');
  }
  function muatDaftar(tambah) {
    var ini = ++minta;
    terakhir = Date.now();
    return S.rpc('forum_daftar', { saring: st.s, tag: st.tag || null, cari: st.q || null, mulai: tambah ? daftar.length : 0 }).then(function (d) {
      if (ini !== minta) return;
      var ada = {};
      if (tambah) daftar.forEach(function (x) { ada[x.kunci] = 1; });
      daftar = tambah ? daftar.concat(d.isi.filter(function (x) { return !ada[x.kunci]; })) : d.isi;
      lagi = d.lagi; pengelola = d.pengelola;
      belum.textContent = d.belum ? ' (' + d.belum + ')' : '';
      if (d.tag) pilihanTag.replaceChildren.apply(pilihanTag, d.tag.map(function (t) { return el('option', null, { value: t }); }));
      gambarDaftar();
    }).catch(function (e) { if (ini === minta) gagalDaftar(e); });
  }

  // ---------------------------------------------------------------- right side
  function kepala(judul, alatnya, bawah) {
    return el('div', [
      el('div', [tombol(ikon('kembali'), tutup, 'fr-ikon fr-kembali', { 'aria-label': 'Kembali ke daftar topik' }), el('h2', judul), el('div', [
        tombol(ikon('penuh'), function (ev) { ev.currentTarget.setAttribute('aria-pressed', String(akar.classList.toggle('penuh'))); }, 'fr-ikon fr-lebar', { 'aria-label': 'Sembunyikan daftar topik', title: 'Sembunyikan daftar topik', 'aria-pressed': String(akar.classList.contains('penuh')) }),
        tombol(ikon('tutup'), tutup, 'fr-ikon fr-lebar', { 'aria-label': 'Tutup topik', title: 'Tutup topik' }),
      ], { 'class': 'fr-pojok' })], { 'class': 'fr-kepala-1' }),
      el('div', [el('div', bawah, { 'class': 'fr-tag' }), el('div', alatnya, { 'class': 'fr-alat-baris' })], { 'class': 'fr-kepala-2' }),
    ], { 'class': 'fr-kepala' });
  }
  function tutup() { akar.classList.remove('penuh'); ke({ t: '', baru: false }); }
  function labelTag(t) { return tombol(t, function () { ke({ tag: t, t: window.matchMedia('(max-width: 820px)').matches ? '' : st.t }, true); }, 'fr-label', { title: 'Lihat topik dengan tag ini' }); }
  function isianTag(nilai) {
    var x = el('input', null, { type: 'text', maxlength: 160, value: (nilai || []).join(', '), placeholder: 'Misalnya: geometri, osn, tips' });
    var saran = Array.prototype.slice.call(pilihanTag.children, 0, 10).map(function (o) {
      return tombol(o.value, function () { var l = pecah(x.value); if (l.indexOf(o.value) < 0 && l.length < 5) x.value = l.concat(o.value).join(', '); }, 'fr-label');
    });
    return { x: x, isi: [D.isian('Tag, dipisahkan koma (paling banyak 5)', x), saran.length ? el('p', saran, { 'class': 'fr-saran' }) : ''] };
  }
  function pecah(t) { return t.split(',').map(function (x) { return x.trim(); }).filter(Boolean); }

  function halamanKosong() {
    utas = null;
    kanan.replaceChildren(el('div', [ikon('jumlah'), el('p', 'Pilih topik di sebelah kiri, atau mulai topik baru.')], { 'class': 'fr-kosong' }));
  }
  function halamanBaru() {
    utas = null;
    var judul = el('input', null, { type: 'text', maxlength: 120, minlength: 5, required: true, placeholder: 'Misalnya: Cara cepat menghitung sisa pembagian' }), t = isianTag();
    var f = D.penyunting({ label: 'Isi tulisan pertama', tombol: 'Buat topik', baris: 9, draf: 'topik', tanpaTanda: true, batal: tutup, contoh: 'Tulis pertanyaan atau ceritamu',
      tambahan: [D.isian('Judul', judul)].concat(t.isi),
      kirim: function (teks) {
        return S.rpc('forum_topik_baru', { judul: judul.value, teks: teks, tag: pecah(t.x.value) }).then(function (kunci) { f.bersih(); ke({ t: kunci, baru: false, s: 'semua', tag: '', q: '' }, true); return muatDaftar(); });
      } });
    kanan.replaceChildren(kepala('Topik baru', [], []), el('div', [el('p', 'Mau membahas satu soal bank? Tulis di halaman soal itu, supaya topiknya terhubung dengan soalnya. Jangan menulis nomor telepon atau data pribadi.', { 'class': 'muted' }), f], { 'class': 'fr-gulung fr-baru' }));
    judul.focus({ preventScroll: true });
  }

  // the statement is the file that the lists of the bank use; its links start at the root of the site
  function soal(kode) {
    var href = D.ROOT + 'bank/' + encodeURIComponent(kode) + '/', x = el('div', el('p', 'Memuat soal…', { 'class': 'muted' }), { 'class': 'soal-statement protectable' });
    fetch(href + 'soal.html').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) {
      x.innerHTML = t;
      if (window.PBTikz && window.PBTikz.render) window.PBTikz.render(x);
    }).catch(function () { x.textContent = 'Buka halaman soal untuk membaca soalnya.'; });
    return el('section', [x, el('p', el('a', [ikon('soal'), 'Buka soal, petunjuk, dan penyelesaian'], { href: href + 'index.html' }), { 'class': 'fr-buka' })], { 'class': 'fr-soal', 'aria-label': 'Soal' });
  }
  function halamanTopik(kode, no) {
    var ini = ++buka, bank = kode.charAt(0) !== '~', atas = el('div'), isi = el('div', null, { 'class': 'ut' }), gulung = el('div', [bank ? soal(kode) : '', isi], { 'class': 'fr-gulung' });
    var x = daftar.filter(function (d) { return d.kunci === kode; })[0];
    atas.appendChild(kepala(x ? D.baris(x.judul) : 'Memuat…', [], []));
    kanan.replaceChildren(atas, gulung);
    var kabarAtas = el('p', null, { 'class': 'login-msg', role: 'status' });
    function lakukan(tindakan) {
      return S.rpc('kelola_forum', { kode: kode, tindakan: tindakan }).then(function () { if (tindakan === 'hapus') { tutup(); return muatDaftar(); } muatDaftar(); return utas.muat(); })
        .catch(function (e) { kabarAtas.className = 'login-msg no'; kabarAtas.textContent = D.pesan(e); });
    }
    function gambarKepala(d) {
      var t = d.topik, judul = t.judul || kode;
      document.title = judul.replace(/\$/g, '') + ' · ' + awal;
      var simpan = alat('simpan', t.simpan ? 'Tersimpan' : 'Simpan', function () {
        simpan.disabled = true;
        S.rpc('forum_simpan', { kode: kode, ya: !t.simpan }).then(function () { t.simpan = !t.simpan; simpan.setAttribute('aria-pressed', String(t.simpan)); simpan.lastChild.textContent = t.simpan ? 'Tersimpan' : 'Simpan'; if (st.s === 'simpan') muatDaftar(); })
          .catch(function (e) { kabarAtas.className = 'login-msg no'; kabarAtas.textContent = D.pesan(e); }).then(function () { simpan.disabled = false; });
      }, { 'aria-pressed': String(t.simpan) });
      function atur(teks, tindakan) { return tombol(teks, function () { lakukan(tindakan); }, 'dk-aksi'); }
      var urus = [
        !bank && (d.pengelola || (t.milik && !t.dikunci && !d.blokir)) && tombol('Ubah judul dan tag', function () {
          var j = el('input', null, { type: 'text', maxlength: 120, minlength: 5, required: true, value: t.judul }), g = isianTag(t.tag);
          D.dialog('Ubah judul dan tag', [D.isian('Judul', j)].concat(g.isi), 'Simpan', function () {
            return S.rpc('forum_topik_ubah', { kode: kode, judul: j.value, tag: pecah(g.x.value) }).then(function () { muatDaftar(); return utas.muat(); });
          });
        }, 'dk-aksi'),
        d.pengelola && atur(t.sematkan ? 'Lepas sematan' : 'Sematkan', t.sematkan ? 'lepas' : 'sematkan'),
        d.pengelola && atur(t.dikunci ? 'Buka kunci' : 'Kunci', t.dikunci ? 'buka' : 'kunci'),
        d.pengelola && !bank && atur(t.sembunyi ? 'Tampilkan' : 'Sembunyikan', t.sembunyi ? 'tampil' : 'sembunyi'),
        d.pengelola && !bank && D.yakin('Hapus topik', function () { return lakukan('hapus'); }, 'dk-aksi'),
      ].filter(Boolean);
      atas.replaceChildren(kepala(D.baris(judul), [
        t.jumlah || t.milik ? simpan : '',
        !d.blokir && (!t.dikunci || d.pengelola) && alat('balas', 'Balas', function () { utas.tulis(); }),
      ], [t.sematkan && el('span', [ikon('sematkan'), 'Disematkan'], { 'class': 'fr-tanda' }), t.dikunci && el('span', [ikon('dikunci'), 'Dikunci'], { 'class': 'fr-tanda' })].concat((t.tag || []).map(labelTag))),
      urus.length ? el('div', [el('span', d.pengelola ? 'Kelola topik' : 'Topikmu', { 'class': 'muted' })].concat(urus, kabarAtas), { 'class': 'fr-urus' }) : kabarAtas);
    }
    utas = D.utas(isi, {
      kode: kode, kosong: 'Belum ada yang menulis di sini. Jadilah yang pertama, dengan pertanyaan atau cara lain.',
      link: function (n) { return alamat({}, '#komentar-' + n); }, setelah: function (d) { if (ini === buka) gambarKepala(d); },
    });
    isi.hidden = true;
    var tunggu = gulung.appendChild(el('p', 'Memuat tulisan…', { 'class': 'fr-kabar', role: 'status' }));
    utas.muat().then(function () {
      if (ini !== buka) return;
      isi.hidden = false; tunggu.remove();
      if (no) return utas.muat(no);
    }).then(function () { if (ini === buka) muatDaftar(); }).catch(function (e) {
      if (ini !== buka) return;
      atas.replaceChildren(kepala('Topik tidak bisa dibuka', [], []));
      tunggu.replaceChildren(D.pesan(e), ' ', tombol('Coba lagi', function () { halamanTopik(kode, no); }, 'dk-aksi'));
    });
  }

  // ---------------------------------------------------------------- state
  function terapkan(pertama) {
    var lama = st;
    st = baca();
    if (cari.value.trim() !== st.q) cari.value = st.q;
    tag.value = st.tag; hapusTag.hidden = !st.tag;
    Array.prototype.forEach.call(tab.children, function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-s') === st.s)); });
    akar.classList.toggle('terbuka', !!(st.t || st.baru));
    if (!lama || lama.t !== st.t || lama.baru !== st.baru) {
      buka++; document.title = awal;
      if (st.baru) halamanBaru(); else if (st.t) halamanTopik(st.t, pertama && /^#komentar-\d+$/.test(location.hash) ? location.hash.slice(10) : null); else halamanKosong();
      // on a phone the topic takes the place of the list
      if (lama && akar.getBoundingClientRect().top < 0) akar.scrollIntoView();
      if (lama && (st.t || st.baru) && !st.baru) kanan.focus({ preventScroll: true });
    }
    if (!lama || lama.s !== st.s || lama.tag !== st.tag || lama.q !== st.q) { kabar.textContent = 'Memuat…'; muatDaftar(); } else gambarDaftar();
  }
  window.addEventListener('popstate', function () { terapkan(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - terakhir > 60000 && daftar.length <= 40) muatDaftar(); });
  terapkan(true);
})();

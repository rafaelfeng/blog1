// An open topic: the posts, the bar of buttons beside each, and the editor with formulas. Used under a
// problem of the bank (diskusi.js) and in the forum (forum.js). Functions: supabase/forum.sql.
(function () {
  'use strict';
  var S = window.PBServer, D = window.PBDiskusi;
  if (!S || !D) return;
  var el = D.el, tombol = D.tombol, ikon = D.ikon;

  // ---------------------------------------------------------------- editor
  // [label, name, before, after]; between them goes the selected text. Inside $...$ or not: see sisip()
  var RUMUS = [
    ['x²', 'Pangkat', '^{', '}'], ['x₁', 'Indeks', '_{', '}'], ['a⁄b', 'Pecahan', '\\frac{', '}{}'], ['√', 'Akar', '\\sqrt{', '}'], ['∑', 'Jumlah', '\\sum_{', '}^{}'],
    ['≤', 'Kurang dari atau sama dengan', '\\le ', ''], ['≥', 'Lebih dari atau sama dengan', '\\ge ', ''], ['≠', 'Tidak sama dengan', '\\ne ', ''], ['×', 'Kali', '\\times ', ''],
    ['≡', 'Kongruen', '\\equiv ', ''], ['∠', 'Sudut', '\\angle ', ''], ['π', 'Pi', '\\pi ', ''],
  ];
  // is this position between two $ signs?
  function dalamRumus(t) { return (t.replace(/\\\$/g, '').replace(/\$\$/g, '$').match(/\$/g) || []).length % 2 === 1; }
  function sisip(t, depan, belakang, rumus) {
    var a = t.selectionStart, b = t.selectionEnd, pilih = t.value.slice(a, b), bungkus = rumus && !dalamRumus(t.value.slice(0, a));
    var isi = (bungkus ? '$' : '') + depan + pilih + belakang + (bungkus ? '$' : '');
    if (t.value.length + isi.length - pilih.length > t.maxLength) return;
    t.setRangeText(isi, a, b, 'end');
    // the cursor goes to the first place that is still empty
    var letak = pilih ? isi.indexOf('{}') + 1 : (bungkus ? 1 : 0) + depan.length;
    if (letak > 0) t.setSelectionRange(a + letak, a + letak);
    t.focus(); t.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // MathLive (0.8 MB) is loaded when someone asks for the formula field
  var mathlive;
  function muatMathlive() {
    if (!mathlive) mathlive = new Promise(function (ya, tidak) {
      document.head.appendChild(el('script', null, { src: D.ROOT + 'assets/mathlive/mathlive.min.js', onload: function () {
        try { window.MathfieldElement.fontsDirectory = new URL(D.ROOT + 'assets/mathlive/fonts', location.href).href; window.MathfieldElement.soundsDirectory = null; } catch (e) {}
        ya();
      }, onerror: function () { mathlive = null; tidak(new Error('rumus')); } }));
    });
    return mathlive;
  }

  // o: { label, tombol, isi, solusi, contoh, baris, draf (key), tambahan (more fields), batal(), kirim(teks, solusi) -> promise }
  // Returns the form, with .teks (the textarea) and .bersih().
  function penyunting(o) {
    var t = el('textarea', null, { rows: o.baris || 5, maxlength: 6000, required: true, 'aria-label': o.label, placeholder: o.contoh || '' });
    var tanda = el('input', null, { type: 'checkbox' }), lihat = el('div', null, { 'class': 'dk-pratinjau', hidden: true }), kabar = el('p', null, { 'class': 'login-msg', role: 'status' });
    var kirim = el('button', o.tombol, { type: 'submit', 'class': 'btn' }), laci = el('div', null, { 'class': 'ut-laci', hidden: true }), tunda, draf = o.draf && 'pb.draf.' + o.draf;
    t.value = o.isi || ''; tanda.checked = !!o.solusi;
    try { if (draf && !t.value) t.value = sessionStorage.getItem(draf) || ''; } catch (e) {}
    function pratinjau() {
      var perlu = /\$|\\\(|\\\[|^> |\[(solusi|petunjuk)\]/m.test(t.value);
      lihat.hidden = !perlu;
      if (perlu) lihat.replaceChildren(el('span', 'Pratinjau', { 'class': 'muted' }), D.tulisan(t.value));
    }
    t.addEventListener('input', function () {
      clearTimeout(tunda); tunda = setTimeout(pratinjau, 200);
      try { if (draf) { if (t.value) sessionStorage.setItem(draf, t.value); else sessionStorage.removeItem(draf); } } catch (e) {}
    });
    pratinjau();
    var bukaLaci = tombol('Rumus', function () {
      if (!laci.hidden) { laci.hidden = true; bukaLaci.setAttribute('aria-expanded', 'false'); t.focus(); return; }
      laci.hidden = false; bukaLaci.setAttribute('aria-expanded', 'true');
      laci.replaceChildren(el('p', 'Memuat editor rumus…', { 'class': 'muted' }));
      muatMathlive().then(function () {
        var mf = new window.MathfieldElement();
        var masuk = function (tanda2) { return function () {
          var r = mf.getValue('latex-without-placeholders').replace(/\\differentialD/g, 'd').replace(/\\exponentialE/g, 'e').replace(/\\imaginaryI/g, 'i').trim();
          if (!r) return mf.focus();
          var a = t.selectionStart, depan = t.value.slice(0, a), dalam = dalamRumus(depan);
          t.setRangeText(dalam ? r : tanda2 === '$' ? '$' + r + '$' : (depan && !/\n$/.test(depan) ? '\n' : '') + '$$' + r + '$$\n', a, t.selectionEnd, 'end');
          laci.hidden = true; bukaLaci.setAttribute('aria-expanded', 'false'); t.focus(); t.dispatchEvent(new Event('input', { bubbles: true }));
        }; };
        mf.setAttribute('aria-label', 'Rumus'); mf.smartSuperscript = false; // 7^100 keeps all its digits up there
        laci.replaceChildren(mf, el('p', 'Ketik / untuk pecahan, ^ untuk pangkat, _ untuk indeks, dan sqrt untuk akar.', { 'class': 'muted' }),
          el('p', [tombol('Sisipkan di kalimat', masuk('$'), 'btn'), tombol('Sisipkan di baris sendiri', masuk('$$'))], { 'class': 'akun-actions' }));
        mf.focus();
      }).catch(function () { laci.replaceChildren(el('p', 'Editor rumus tidak bisa dimuat. Tulis rumus di antara tanda $, misalnya $x^2$.', { 'class': 'muted' })); });
    }, 'ut-alat ut-alat-teks', { 'aria-expanded': 'false', title: 'Tulis rumus tanpa kode' });
    var alat = el('div', [bukaLaci].concat(RUMUS.map(function (r) { return tombol(r[0], function () { sisip(t, r[2], r[3], true); }, 'ut-alat', { title: r[1], 'aria-label': r[1] }); }),
      tombol('Petunjuk', function () { sisip(t, '[petunjuk]', '[/petunjuk]'); }, 'ut-alat ut-alat-teks', { title: 'Bagian yang tertutup sampai dibuka pembaca' }),
      tombol('Solusi', function () { sisip(t, '[solusi]', '[/solusi]'); }, 'ut-alat ut-alat-teks', { title: 'Bagian yang tertutup sampai dibuka pembaca' })), { 'class': 'ut-alat-baris', role: 'group', 'aria-label': 'Sisipkan' });
    var f = el('form', [].concat(o.tambahan || [], el('div', [alat, laci, t], { 'class': 'ut-kotak' }), lihat,
      el('div', [o.tanpaTanda ? '' : el('label', [tanda, el('span', 'Seluruh tulisan ini solusi')], { 'class': 'dk-tanda', title: 'Isinya tertutup sampai pembaca membukanya' }), el('span', 'Tulis rumus di antara tanda $, misalnya $x^2$', { 'class': 'muted' })], { 'class': 'dk-opsi' }),
      kabar, el('p', [kirim, o.batal && tombol('Batal', o.batal)], { 'class': 'akun-actions' })), { 'class': 'dk-form', method: 'post' });
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      kirim.disabled = true; kabar.className = 'login-msg'; kabar.textContent = 'Mengirim…';
      o.kirim(t.value, tanda.checked).then(function () { kabar.textContent = ''; }, function (e) { kabar.className = 'login-msg no'; kabar.textContent = D.pesan(e); }).then(function () { kirim.disabled = false; });
    });
    f.teks = t;
    f.bersih = function () { t.value = ''; tanda.checked = false; pratinjau(); try { if (draf) sessionStorage.removeItem(draf); } catch (e) {} };
    return f;
  }

  // ---------------------------------------------------------------- topic
  // the text of a post as a quote: no quotes inside it, solutions left out, and never half a formula
  function kutip(k) {
    var isi = k.solusi ? '(solusi)' : k.isi.replace(/^>.*\n?/gm, '').replace(/\[(solusi|petunjuk)\][\s\S]*?\[\/\1\]/g, '($1)').trim();
    if (isi.length > 500) { isi = isi.slice(0, 500); if (dalamRumus(isi)) isi = isi.slice(0, isi.lastIndexOf('$')).replace(/\$$/, ''); isi = isi.trim() + ' …'; }
    return ('#' + k.nomor + ' ' + k.nama + '\n' + isi).replace(/^/gm, '> ') + '\n\n';
  }

  // o: { kode, link(no) -> address of a post, setelah(data) after every load, kosong: text without posts }
  // Returns { muat(no) -> promise, tulis() , data() }.
  function utas(wadah, o) {
    var data = null, pos = [], jawab = null, form = null;
    var ol = el('ol', null, { 'class': 'ut-daftar' }), lagi = el('div'), kaki = el('div', null, { 'class': 'ut-tulis' }), untuk = el('p', null, { 'class': 'ut-untuk', hidden: true });

    function ambil(dari, sampai) { // every page up to the post with id `sampai`, or up to number -sampai
      return S.rpc('forum_buka', { kode: o.kode, dari: dari }).then(function (d) {
        var isi = d.isi, akhir = isi.length ? isi[isi.length - 1].nomor : 0;
        if (d.lagi && sampai && (sampai > 0 ? !isi.some(function (k) { return k.no === sampai; }) : akhir < -sampai)) {
          return ambil(akhir, sampai).then(function (e) { d.isi = isi.concat(e.isi); d.lagi = e.lagi; return d; });
        }
        return d;
      });
    }
    function muat(no) {
      var akhir = pos.length ? pos[pos.length - 1].nomor : 0;
      return ambil(0, no ? Number(no) : -akhir).then(function (d) {
        // while the topic is open, "new" stays what was new when it was opened
        if (data) d.dibaca = data.dibaca;
        data = d; pos = d.isi; gambar();
        if (o.setelah) o.setelah(d);
        if (no) sorot(no);
      });
    }
    function sorot(no) {
      var x = document.getElementById('komentar-' + no);
      if (!x) return;
      x.scrollIntoView({ block: 'center' }); x.focus({ preventScroll: true });
      x.classList.remove('dk-baru'); void x.offsetWidth; x.classList.add('dk-baru');
    }
    function membalas(k, denganKutipan) {
      if (!form) return;
      jawab = k;
      untuk.hidden = !k;
      if (k) untuk.replaceChildren('Membalas ', el('strong', '#' + k.nomor + ' ' + k.nama), tombol('Batal', function () { membalas(null); }, 'dk-aksi'));
      if (denganKutipan) { var t = form.teks; t.value = t.value.replace(/\s+$/, '') + (t.value.trim() ? '\n\n' : '') + kutip(k); t.dispatchEvent(new Event('input', { bubbles: true })); t.setSelectionRange(t.value.length, t.value.length); }
      form.scrollIntoView({ block: 'nearest' }); form.teks.focus();
    }

    function satu(k) {
      var li = el('li', null, { 'class': 'ut-pos', id: 'komentar-' + k.no, tabindex: '-1' });
      if (k.isi == null) { li.classList.add('ut-hilang'); li.appendChild(el('p', ['#' + k.nomor, k.status === 'hapus' ? ' Tulisan ini dihapus.' : ' Tulisan ini disembunyikan pengelola.'])); return li; }
      var kabar = el('p', null, { 'class': 'login-msg', role: 'status' }), badan = el('div', null, { 'class': 'ut-badan' });
      var tampil = k.status === 'tampil', tulis = tampil && !data.blokir, kunci = data.topik.dikunci && !data.pengelola;
      function gagal(e) { kabar.className = 'login-msg no'; kabar.textContent = D.pesan(e); }
      function ulang(janji) { return janji.then(function () { return muat(); }).catch(gagal); }
      function isi() {
        var x = D.tulisan(k.isi);
        if (k.solusi) x = D.tertutup('Solusi', x);
        badan.replaceChildren(x, k.edit ? el('p', 'Diedit ' + k.edit + ' kali, terakhir ' + D.tanggal(k.diubah, true) + '.' + (k.alasan ? ' Alasan: ' + k.alasan : ''), { 'class': 'ut-edit' }) : '');
      }
      function alat(nama, label, f, ditekan) {
        return tombol([ikon(nama), el('span', label)], f, 'ut-tombol', { title: label, 'aria-label': label + ' tulisan #' + k.nomor, 'aria-pressed': ditekan == null ? null : String(!!ditekan) });
      }
      function ubahTanda(b, label, ditekan) { b.setAttribute('aria-pressed', String(!!ditekan)); b.title = label; b.lastChild.textContent = label; b.setAttribute('aria-label', label + ' tulisan #' + k.nomor); }
      var suka = alat('suka', k.disuka ? 'Disukai' : 'Suka', function () {
        suka.disabled = true;
        S.rpc('diskusi_suka', { nomor: k.no, ya: !k.disuka }).then(function (n) { k.disuka = !k.disuka; k.suka = n; ubahTanda(suka, k.disuka ? 'Disukai' : 'Suka', k.disuka); jumlahSuka(); }).catch(gagal).then(function () { suka.disabled = false; });
      }, k.disuka);
      var simpan = alat('simpan', k.simpan ? 'Tersimpan' : 'Simpan', function () {
        simpan.disabled = true;
        S.rpc('forum_simpan', { kode: o.kode, nomor: k.no, ya: !k.simpan }).then(function () { k.simpan = !k.simpan; ubahTanda(simpan, k.simpan ? 'Tersimpan' : 'Simpan', k.simpan); }).catch(gagal).then(function () { simpan.disabled = false; });
      }, k.simpan);
      var lapor = alat('lapor', k.dilapor ? 'Sudah dilaporkan' : 'Laporkan', function () {
        D.dialog('Laporkan tulisan #' + k.nomor, [D.isian('Alasan', el('textarea', null, { name: 'alasan', rows: 3, maxlength: 300, required: true, placeholder: 'Misalnya: kata kasar, spam, atau data pribadi' }))], 'Kirim laporan', function (f) {
          return S.rpc('diskusi_lapor', { nomor: k.no, alasan: f.elements.alasan.value }).then(function () { muat().catch(gagal); return 'Terima kasih. Pengelola akan memeriksa tulisan ini.'; });
        });
      });
      lapor.disabled = k.dilapor; lapor.classList.add('ut-lapor');
      var hitung = el('span', null, { 'class': 'ut-suka' });
      function jumlahSuka() { hitung.textContent = k.suka ? k.suka + ' suka' : ''; }
      function ubah() {
        var alasan = el('input', null, { type: 'text', maxlength: 120, placeholder: 'Misalnya: memperbaiki rumus' });
        var f = penyunting({ label: 'Ubah tulisan', tombol: 'Simpan', isi: k.isi, solusi: k.solusi, batal: isi, tambahan: D.isian('Alasan perubahan (boleh kosong)', alasan),
          kirim: function (t, s) { return S.rpc('forum_ubah', { nomor: k.no, teks: t, solusi: s, alasan: alasan.value }).then(function () { return muat(k.no); }); } });
        badan.replaceChildren(f); f.teks.focus();
      }
      isi(); jumlahSuka();
      if (data.dibaca && k.dibuat > data.dibaca && !k.milik) li.classList.add('ut-belum');
      li.append(
        el('div', [D.avatar(k.rupa, k.nama), el('div', [el('strong', k.nama), k.pengelola && el('span', 'Pengelola', { 'class': 'dk-lencana' }), el('span', k.tulisan + ' tulisan', { 'class': 'muted' })], { 'class': 'ut-nama' })], { 'class': 'ut-penulis' }),
        el('div', [
          el('p', [el('time', D.tanggal(k.dibuat, true), { datetime: new Date(k.dibuat).toISOString(), title: D.lalu(k.dibuat) }), hitung, li.classList.contains('ut-belum') && el('span', 'Baru', { 'class': 'ut-baru' }),
            el('a', '#' + k.nomor, { href: o.link(k.no), 'class': 'ut-nomor', title: 'Tautan ke tulisan ini' })], { 'class': 'ut-atas' }),
          !tampil && el('p', k.milik && !data.pengelola ? 'Tulisanmu disembunyikan. Pengelola akan memeriksanya.' : 'Disembunyikan dari anggota lain.', { 'class': 'dk-ket' }),
          k.jawab && !new RegExp('^> #' + k.jawab.nomor + ' ').test(k.isi) && el('p', ['Membalas ', el('button', '#' + k.jawab.nomor + (k.jawab.nama ? ' ' + k.jawab.nama : ''), { type: 'button', 'class': 'dk-dari', 'data-ke': k.jawab.nomor })], { 'class': 'ut-jawab' }),
          badan, kabar,
          (k.milik || data.pengelola) && el('p', [
            k.milik && tulis && tombol('Ubah', ubah, 'dk-aksi'),
            k.milik && D.yakin('Hapus', function () { return ulang(S.rpc('diskusi_hapus', { nomor: k.no })); }, 'dk-aksi'),
            data.pengelola && tombol(tampil ? 'Sembunyikan' : 'Tampilkan', function () { ulang(S.rpc('kelola_diskusi_komentar', { nomor: k.no, tindakan: tampil ? 'sembunyi' : 'tampil' })); }, 'dk-aksi'),
            data.pengelola && !k.milik && D.yakin('Hapus', function () { return ulang(S.rpc('kelola_diskusi_komentar', { nomor: k.no, tindakan: 'hapus' })); }, 'dk-aksi'),
          ], { 'class': 'ut-kelola' }),
        ], { 'class': 'ut-isi' }),
        el('div', [
          tulis && !k.milik && lapor,
          tulis && !kunci && alat('kutip', 'Kutip', function () { membalas(k, true); }),
          tulis && !k.milik && suka,
          tulis && !kunci && alat('balas', 'Balas', function () { membalas(k); }),
          tampil && simpan,
        ], { 'class': 'ut-sisi', role: 'group', 'aria-label': 'Tindakan untuk tulisan #' + k.nomor }));
      return li;
    }

    function gambar() {
      var ada = pos.some(function (k) { return k.isi != null; });
      ol.replaceChildren.apply(ol, ada ? pos.map(satu) : []);
      ol.hidden = !ada;
      lagi.replaceChildren(!ada ? el('p', o.kosong, { 'class': 'ut-kosong' }) : data.lagi ? el('p', tombol('Muat tulisan berikutnya', function (ev) {
        ev.target.disabled = true;
        ambil(pos[pos.length - 1].nomor).then(function (d) { pos = pos.concat(d.isi); data.lagi = d.lagi; gambar(); }).catch(function (e) { ev.target.disabled = false; ev.target.textContent = D.pesan(e); });
      }), { 'class': 'akun-actions ut-lagi' }) : '');
      var tutup = data.blokir ? 'Akunmu tidak bisa menulis di diskusi ' + (data.blokir.sampai ? 'sampai ' + D.tanggal(data.blokir.sampai, true) : 'untuk saat ini') + (data.blokir.alasan ? '. Alasan: ' + data.blokir.alasan : '') + '.'
        : data.topik.dikunci && !data.pengelola ? 'Topik ini dikunci, jadi tidak bisa dibalas lagi.' : '';
      if (tutup) { form = null; kaki.replaceChildren(el('p', tutup, { 'class': 'dk-ket' })); return; }
      if (form) return; // what someone is writing stays
      form = penyunting({ label: 'Tulis balasan', tombol: 'Kirim', baris: 4, draf: o.kode, contoh: 'Tulis pertanyaan, petunjuk, atau cara lain', kirim: function (t, s) {
        return S.rpc('forum_tulis', { kode: o.kode, teks: t, balas: jawab && jawab.no, solusi: s }).then(function (no) { form.bersih(); jawab = null; untuk.hidden = true; return muat(no); });
      } });
      kaki.replaceChildren(el('p', ['Kamu menulis sebagai ', el('strong', data.nama.replace(/\.$/, '')), '. Jangan menulis nomor telepon atau data pribadi.'], { 'class': 'muted' }), untuk, form);
    }
    // the number in a quote or in "Membalas" leads to that post
    wadah.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-ke]');
      if (!b) return;
      var k = pos.filter(function (x) { return String(x.nomor) === b.getAttribute('data-ke'); })[0];
      if (k) sorot(k.no);
    });
    wadah.replaceChildren(ol, lagi, kaki);
    return { muat: muat, tulis: function () { membalas(null); }, data: function () { return data; } };
  }

  D.penyunting = penyunting;
  D.utas = utas;
})();

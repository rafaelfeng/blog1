// What a contest page shows after the results: the sections as tabs, the scoreboard with search,
// and the statistics. Everything comes from one answer of the server (kontes_hasil); used by kontes.js.
(function () {
  'use strict';
  var Lib = window.KontesLib, HALAMAN = 50;
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, isi, sifat) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    Object.keys(sifat || {}).forEach(function (n) { if (sifat[n] != null) x.setAttribute(n, sifat[n]); });
    [].concat(isi == null ? [] : isi).forEach(function (c) { if (c != null && c !== '') x.append(c); });
    return x;
  }
  function angka(n) { return Number(n).toLocaleString('id-ID', { maximumFractionDigits: 1 }); }

  // daftar: [[id of the section, name]]. The open tab is in the address (#papan), so it can be shared.
  function tab(daftar) {
    var tempat = $('[data-k-tab]');
    if (!tempat || tempat.firstChild) return;
    var bagian = daftar.map(function (t) { return document.getElementById(t[0]); });
    var tombol = daftar.map(function (t, i) {
      var b = el('button', null, t[1], { type: 'button', role: 'tab', id: 'tab-' + t[0], 'aria-controls': t[0] });
      b.addEventListener('click', function () { buka(i, true); });
      bagian[i].setAttribute('role', 'tabpanel'); bagian[i].setAttribute('aria-labelledby', 'tab-' + t[0]);
      return b;
    });
    var baris = el('div', 'kt-tab', tombol, { role: 'tablist', 'aria-label': 'Bagian halaman kontes' });
    baris.addEventListener('keydown', function (ev) {
      var i = tombol.indexOf(document.activeElement) + (ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : NaN);
      if (tombol[i]) { buka(i, true); tombol[i].focus(); }
    });
    function buka(i, tulis) {
      tombol.forEach(function (b, j) { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; bagian[j].hidden = i !== j; });
      if (tombol[i].offsetLeft < baris.scrollLeft || tombol[i].offsetLeft + tombol[i].offsetWidth > baris.scrollLeft + baris.clientWidth) baris.scrollLeft = tombol[i].offsetLeft - 16;
      if (tulis) history.replaceState(null, '', location.pathname + location.search + '#' + daftar[i][0]);
    }
    function dariAlamat() {
      var h = location.hash.slice(1), soal = h && document.getElementById(h), i = -1;
      bagian.forEach(function (b, j) { if (soal && b.contains(soal)) i = j; });
      buka(Math.max(0, i));
      if (i >= 0 && soal !== bagian[i]) soal.scrollIntoView();
    }
    tempat.append(baris); dariAlamat();
    window.addEventListener('hashchange', dariAlamat);
  }

  // ---------------------------------------------------------------- scoreboard
  // baris: from Lib.peringkat, ranks are always over everyone
  function papan(h, baris, medali) {
    var kotak = $('[data-papan]'), tabel = $('table', kotak), uraian = h.soal.filter(function (q) { return q.jenis === 'uraian'; }), ku = baris.filter(function (b) { return b.saya; })[0], sampai = HALAMAN, M = {};
    baris.forEach(function (b) { if (b.medali) M[b.medali] = (M[b.medali] || 0) + 1; });
    var ket = baris.length + ' peserta' + (medali ? ': ' + ['Emas', 'Perak', 'Perunggu'].map(function (m) { return (M[m] || 0) + ' ' + m.toLowerCase(); }).join(', ') : '') + '.';
    var cari = el('input', null, null, { type: 'search', placeholder: 'Cari nama atau sekolah', 'aria-label': 'Cari nama atau sekolah' });
    var prov = baris.map(function (b) { return b.provinsi; }).filter(function (p, i, x) { return p && x.indexOf(p) === i; }).sort();
    var pilih = el('select', null, [el('option', null, 'Semua', { value: '' })].concat(prov.map(function (p) { return el('option', null, p + (ku && ku.provinsi === p ? ' (provinsimu)' : ''), { value: p }); })));
    var lagi = el('button', 'btn btn-ghost', '', { type: 'button' }), hampa = el('p', 'muted', 'Tidak ada yang cocok.');
    var kepala = ['Peringkat', 'Peserta'].concat(uraian.length ? ['Bagian A'].concat(uraian.map(function (q) { return 'Soal ' + q.no; })) : [], ['Nilai'], medali ? ['Penghargaan'] : []);
    $('thead', tabel).replaceChildren(el('tr', null, kepala.map(function (t, i) { return el('th', i > 1 && t !== 'Penghargaan' ? 'kt-angka' + (t === 'Nilai' ? '' : ' kt-rinci') : null, t, { scope: 'col' }); })));
    function satu(b) {
      return el('tr', b.saya ? 'kt-saya' : null, [el('td', 'kt-no', String(b.rank)), el('td', null, [el('strong', null, b.nama + (b.saya ? ' (kamu)' : '')), el('small', null, [b.sekolah, b.provinsi].filter(Boolean).join(', '))])]
        .concat(uraian.length ? [b.isian].concat(uraian.map(function (q) { return b.uraian[q.no]; })).map(function (n) { return el('td', 'kt-angka kt-rinci', n == null ? '–' : angka(n)); }) : [], [el('td', 'kt-angka kt-skor', el('strong', null, angka(b.nilai)))], medali ? [el('td', 'kt-penghargaan', b.medali ? el('span', 'kt-medali', b.medali, { 'data-m': b.medali }) : '')] : []));
    }
    function isi() {
      var c = cari.value.trim().toLowerCase(), x = baris.filter(function (b) { return (!pilih.value || b.provinsi === pilih.value) && (b.nama + ' ' + b.sekolah).toLowerCase().indexOf(c) >= 0; }), t = x.slice(0, sampai);
      // the own row is always there, also when it is further down
      if (ku && x.indexOf(ku) >= sampai) t.push(ku);
      $('tbody', tabel).replaceChildren.apply($('tbody', tabel), t.map(satu));
      hampa.hidden = x.length > 0; tabel.hidden = !x.length;
      lagi.hidden = x.length <= sampai; lagi.textContent = 'Tampilkan ' + Math.min(HALAMAN, x.length - sampai) + ' lagi';
    }
    cari.addEventListener('input', function () { sampai = HALAMAN; isi(); }); pilih.addEventListener('change', function () { sampai = HALAMAN; isi(); });
    lagi.addEventListener('click', function () { sampai += HALAMAN; isi(); });
    var wadah = $('.kt-tabel', kotak);
    wadah.before(el('p', 'muted', ket), el('div', 'kt-saring', [prov.length > 1 ? el('label', 'kt-pilihan', [el('span', null, 'Provinsi'), pilih]) : null, el('label', 'kt-cari', cari)]));
    wadah.after(hampa, el('p', 'kt-lagi', lagi));
    isi();
  }

  // ---------------------------------------------------------------- statistics
  function batang(p, cls) { return el('i', cls, null, { style: 'width:' + p + '%' }); }
  function statistik(h, baris) {
    var tempat = $('[data-statistik] > div'), n = baris.map(function (b) { return b.nilai; }), ku = baris.filter(function (b) { return b.saya; })[0], maks = h.soal.reduce(function (s, q) { return s + q.maks; }, 0);
    var kel = Lib.sebaran(n, maks), puncak = Math.max.apply(null, kel.map(function (k) { return k.n; })), rata = n.reduce(function (a, b) { return a + b; }, 0) / n.length;
    function milikku(k, i) { return ku && ku.nilai >= k.a && (ku.nilai <= k.b || i === kel.length - 1 || ku.nilai < kel[i + 1].a); }
    var sebaran = el('table', 'kt-batang', [el('caption', 'kt-sr', 'Jumlah peserta menurut nilai'), el('tbody', null, kel.map(function (k, i) {
      var r = k.b > k.a ? angka(k.a) + (k.a < 0 ? ' sampai ' : '–') + angka(k.b) : angka(k.a), aku = milikku(k, i);
      return el('tr', aku ? 'kt-aku' : null, [el('th', null, r, { scope: 'row' }), el('td', null, [k.n ? batang(Math.max(1.5, 56 * k.n / puncak)) : null, el('span', null, k.n + (aku ? ' (kamu)' : ''))], { title: k.n + ' peserta dengan nilai ' + r })]);
    }))]);
    var soal = el('table', 'kt-batang kt-batang-soal', [el('caption', 'kt-sr', 'Hasil tiap soal'), el('thead', null, el('tr', null, [el('td')].concat(['Semua peserta'], h.nilai ? ['Kamu'] : []).map(function (t) { return typeof t === 'string' ? el('th', null, t, { scope: 'col' }) : t; }))), el('tbody', null, h.soal.filter(function (q) { return q.rata != null; }).map(function (q) {
      var kamu = !h.nilai ? '' : q.jenis === 'uraian' ? (q.nilai == null ? 'Kosong' : angka(q.nilai) + ' / ' + angka(q.maks)) : q.benar === true ? 'Benar' : q.benar === false ? 'Salah' : 'Kosong';
      return el('tr', null, [el('th', null, el('a', null, 'Soal ' + q.no, { href: '#soal-' + q.no }), { scope: 'row' }), el('td', null, [q.rata ? batang(Math.max(1.5, 60 * q.rata / 100)) : null, el('span', null, q.rata + '%')], { title: q.jenis === 'uraian' ? 'Rata-rata ' + q.rata + '% dari nilai penuh' : 'Dijawab benar oleh ' + q.rata + '% peserta' }), h.nilai ? el('td', 'kt-kamu' + (q.benar === true ? ' ok' : ''), kamu) : null]);
    }))]);
    tempat.replaceChildren(
      el('dl', 'kt-ubin', [['Peserta', n.length], ['Rata-rata', angka(rata), 'dari ' + angka(maks)], ['Median', angka(Lib.median(n))], ['Tertinggi', angka(Math.max.apply(null, n))]].map(function (x) { return el('div', null, [el('dt', null, x[0]), el('dd', null, [String(x[1]), x[2] ? el('small', null, x[2]) : null])]); })),
      el('div', 'kt-dua-rata', [el('section', 'kt-kotak', [el('h3', null, 'Sebaran nilai'), sebaran]), el('section', 'kt-kotak', [el('h3', null, 'Tingkat keberhasilan per soal'), soal, el('p', 'mono-dim', 'Isian: persentase peserta yang menjawab benar.' + (h.soal.some(function (q) { return q.jenis === 'uraian'; }) ? ' Uraian: rata-rata nilai dibanding nilai penuh.' : ''))])]));
  }

  window.KontesHasil = { tab: tab, papan: papan, statistik: statistik };
})();

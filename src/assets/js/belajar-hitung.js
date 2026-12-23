// The arithmetic behind the dashboard, without a page or storage, so that it can be tested
// (scripts/test/belajar.test.js): days in a row, results per topic, what to do next, and
// where someone is in a training plan.
//   soal  = { "bank-<id>": { d: 1 solved, w: when (ms), r: 1 could not | 2 with help | 3 alone, b: bookmarked (ms), c: note, z: when it could not be done (ms) } }
//   hari  = { "2026-12-23": number of problems }
//   items = the list of the problem bank (daftar.js)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PBHitung = factory();
})(this, function () {
  'use strict';
  function dua(n) { return (n < 10 ? '0' : '') + n; }
  // the calendar day where the reader is
  function tgl(d) { return d.getFullYear() + '-' + dua(d.getMonth() + 1) + '-' + dua(d.getDate()); }
  // counting is done at noon UTC, so a change of clock never skips or repeats a day
  function geser(hari, n) { return new Date(Date.parse(hari + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function selisih(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000); }

  // Days in a row up to today. A day without practice yet does not break it until it is over.
  function runtut(hari, kini) {
    var ada = Object.keys(hari).filter(function (h) { return hari[h] > 0; }).sort();
    var terpanjang = 0, n = 0;
    ada.forEach(function (h, i) { n = i && geser(ada[i - 1], 1) === h ? n + 1 : 1; terpanjang = Math.max(terpanjang, n); });
    var t = hari[kini] > 0 ? kini : geser(kini, -1), sekarang = 0;
    while (hari[t] > 0) { sekarang++; t = geser(t, -1); }
    return { sekarang: sekarang, terpanjang: terpanjang, hariIni: hari[kini] || 0, aktif: ada.length };
  }

  // Results per topic. A problem counts for its first topic. Problems of the book have the
  // chapter in their id ("al-manipulasi-12"); bab says to which topic a chapter belongs.
  function perTopik(soal, items, bab) {
    var by = {}, out = {};
    items.forEach(function (d) { by['bank-' + d.id] = d; });
    Object.keys(soal).forEach(function (id) {
      var s = soal[id];
      if (!s.d && !s.r) return;
      var t = by[id] ? (by[id].t || [])[0] : id.indexOf('bank-') === 0 ? null : (bab || {})[id.replace(/-\d+$/, '')];
      if (!t) return;
      var x = out[t] || (out[t] = { selesai: 0, sendiri: 0, dibantu: 0, belum: 0 });
      if (s.d) x.selesai++;
      if (s.r === 3) x.sendiri++; else if (s.r === 2) x.dibantu++; else if (s.r === 1) x.belum++;
    });
    return out;
  }
  // A topic is weak on the reader's own word only: at least 3 rated problems, and less than 60%
  // done alone (with help counts half). The weakest first.
  function lemah(topik) {
    return Object.keys(topik).map(function (t) {
      var x = topik[t], n = x.sendiri + x.dibantu + x.belum;
      return { t: t, n: n, sendiri: x.sendiri, dibantu: x.dibantu, belum: x.belum, nilai: n ? (x.sendiri + x.dibantu / 2) / n : 1 };
    }).filter(function (x) { return x.n >= 3 && x.nilai < 0.6; }).sort(function (a, b) { return a.nilai - b.nilai || b.n - a.n; });
  }

  // the difficulty (1-10) to offer: that of the last problems done alone, a step up after five
  function sasaran(soal, items) {
    var by = {};
    items.forEach(function (d) { by['bank-' + d.id] = d; });
    var g = Object.keys(soal).filter(function (id) { return by[id] && soal[id].d && soal[id].r !== 2 && soal[id].w; })
      .sort(function (a, b) { return soal[b].w - soal[a].w; }).slice(0, 10).map(function (id) { return by[id].g; }).sort(function (a, b) { return a - b; });
    if (!g.length) return null;
    return Math.min(10, g[Math.floor(g.length / 2)] + (g.length >= 5 ? 1 : 0));
  }

  // the same seed gives the same order: the suggestions stay the same for a whole day
  function acak(benih) {
    var a = 2166136261;
    for (var i = 0; i < benih.length; i++) a = Math.imul(a ^ benih.charCodeAt(i), 16777619);
    return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // Up to n problems that are not solved yet, each with the reason it is here:
  //   ulang (could not do it, some days ago), rencana (this week's set), lemah (a weak topic),
  //   baru (a topic with few solved problems)
  // o = { soal, items, jenjang, kini, rencana: [ids of this week], n }
  function saran(o) {
    var by = {}, out = [], pakai = {}, n = o.n || 6, r = acak(o.kini);
    o.items.forEach(function (d) { by[d.id] = d; });
    var sudah = function (id) { return (o.soal['bank-' + id] || {}).d; };
    var tambah = function (d, sebab) { if (d && !pakai[d.id] && !sudah(d.id) && out.length < n) { pakai[d.id] = 1; out.push({ d: d, sebab: sebab }); return true; } return false; };

    var ulang = Object.keys(o.soal).filter(function (k) {
      var s = o.soal[k];
      return k.indexOf('bank-') === 0 && s.r === 1 && !s.d && by[k.slice(5)] && !(s.z && tgl(new Date(s.z)) === o.kini);
    }).sort();
    ulang.slice(0, 1).forEach(function (k) { tambah(by[k.slice(5)], 'ulang'); });
    ulang.forEach(function (k) { pakai[k.slice(5)] = 1; });
    (o.rencana || []).filter(function (id) { return !sudah(id); }).slice(0, 2).forEach(function (id) { tambah(by[id], 'rencana'); });

    var topik = perTopik(o.soal, o.items), g = sasaran(o.soal, o.items);
    var kolam = o.items.filter(function (d) { return d.jj === o.jenjang && (d.t || []).length && !sudah(d.id) && !pakai[d.id]; });
    var ada = {};
    kolam.forEach(function (d) { ada[d.t[0]] = (ada[d.t[0]] || 0) + 1; });
    // near the wanted difficulty, with an answer to compare with when there is one
    if (g == null) g = kolam.length ? kolam.map(function (d) { return d.g; }).sort(function (a, b) { return a - b; })[Math.floor(kolam.length / 5)] : 1;
    var pilih = function (t) {
      var c = kolam.filter(function (d) { return d.t[0] === t && !pakai[d.id]; }).map(function (d) { return { d: d, x: Math.abs(d.g - g) - (d.a ? 0.8 : 0) + r() }; });
      c.sort(function (a, b) { return a.x - b.x; });
      return c.length ? c[0].d : null;
    };
    var kurang = lemah(topik).map(function (x) { return x.t; }).filter(function (t) { return ada[t]; });
    kurang.slice(0, 2).forEach(function (t) { tambah(pilih(t), 'lemah'); });
    // topics with enough problems, the least practised first
    var jarang = Object.keys(ada).filter(function (t) { return ada[t] >= 10; }).map(function (t) { return { t: t, x: (topik[t] ? topik[t].selesai : 0) + r() }; })
      .sort(function (a, b) { return a.x - b.x; }).map(function (x) { return x.t; });
    for (var i = 0; i < jarang.length && out.length < n; i++) tambah(pilih(jarang[i]), kurang.indexOf(jarang[i]) >= 0 ? 'lemah' : 'baru');
    return out;
  }

  // Where someone is in a plan. minggu = [[ids], ...]. The week to work on is the first one that
  // is not finished; `jadwal` is the week the calendar has reached.
  function posisi(minggu, soal, mulai, kini) {
    var per = minggu.map(function (ids) { return ids.filter(function (id) { return (soal['bank-' + id] || {}).d; }).length; });
    var i = 0;
    while (i < minggu.length && per[i] >= minggu[i].length) i++;
    var total = minggu.reduce(function (a, m) { return a + m.length; }, 0);
    return {
      per: per, total: total, selesai: per.reduce(function (a, b) { return a + b; }, 0),
      minggu: Math.min(i, minggu.length - 1), tamat: i >= minggu.length,
      jadwal: mulai ? Math.max(0, Math.min(minggu.length - 1, Math.floor(selisih(mulai, kini) / 7))) : null,
    };
  }

  return { tgl: tgl, geser: geser, selisih: selisih, runtut: runtut, perTopik: perTopik, lemah: lemah, sasaran: sasaran, saran: saran, posisi: posisi };
});

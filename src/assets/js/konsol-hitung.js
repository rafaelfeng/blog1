// What counts as on time (docs/konsol.md). No page and no server in here, so that the rule stands in one
// place and is tested: scripts/test/konsol.test.js. Times are milliseconds.
(function (f) { if (typeof module === 'object' && module.exports) module.exports = f(); else window.KonsolHitung = f(); })(function () {
  'use strict';
  var MENIT = 60000, JAM = 3600000, HAL = ['masuk', 'materi', 'jurnal', 'rekaman'];
  // tepat: done in time. telat: done, but late (by `lama`). lewat: not done and too late. nanti: still has time. tanpa: does not count
  function nilai(waktu, batas, kini) {
    if (waktu) return waktu <= batas ? { s: 'tepat', waktu: waktu, batas: batas } : { s: 'telat', waktu: waktu, batas: batas, lama: waktu - batas };
    return kini <= batas ? { s: 'nanti', batas: batas } : { s: 'lewat', batas: batas, lama: kini - batas };
  }
  // s: a session as situs.pantau_json gives it. a: the rules (situs.aturan_konsol)
  function periksa(s, a, kini) {
    var T = { s: 'tanpa' }, akhir = s.mulai + s.menit * MENIT;
    if (s.status === 'batal') return { masuk: T, materi: T, jurnal: T, rekaman: T };
    var m = nilai(s.masuk, s.mulai + a.masuk * MENIT, kini);
    if (m.s === 'telat') m.lama = s.masuk - s.mulai; // "7 minutes late" is said from the start, not from the end of the grace
    return {
      masuk: !s.masuk && s.mulai < a.sejak ? T : m,
      materi: !s.materi.jumlah && !a.wajib_materi ? T : nilai(s.materi.pertama, s.mulai - a.materi * JAM, kini),
      jurnal: nilai(s.diisi, akhir + a.jurnal * JAM, kini),
      rekaman: !s.rekaman && !a.wajib_rekaman ? T : nilai(s.rekaman ? s.direkam || s.diisi : null, akhir + a.rekaman * JAM, kini),
    };
  }
  function kosong() { return { tepat: 0, telat: 0, lewat: 0, nanti: 0, tanpa: 0 }; }
  // share of what was due that was done in time; null: nothing was due yet
  function persen(n) { var d = n.tepat + n.telat + n.lewat; return d ? Math.round(100 * n.tepat / d) : null; }
  function jumlah(P) {
    var x = { semua: kosong() };
    HAL.forEach(function (h) { x[h] = kosong(); });
    P.forEach(function (p) { HAL.forEach(function (h) { x[h][p[h].s]++; x.semua[p[h].s]++; }); });
    return x;
  }
  // per tutor: { id, nama, wa, sesi, n: numbers, persen, kurang: what is still missing }; the lowest share first
  function perGuru(S, a, kini) {
    var G = {};
    S.forEach(function (s) {
      if (s.status === 'batal' || s.mulai > kini) return;
      var p = periksa(s, a, kini);
      s.guru.forEach(function (g) { var x = G[g.id] = G[g.id] || { id: g.id, nama: g.nama, wa: g.wa, sesi: 0, P: [] }; x.sesi++; x.P.push(p); });
    });
    return Object.keys(G).map(function (k) {
      var x = G[k]; x.n = jumlah(x.P); x.persen = persen(x.n.semua); x.kurang = x.n.materi.lewat + x.n.jurnal.lewat + x.n.rekaman.lewat; delete x.P;
      return x;
    }).sort(function (b, c) { return (b.persen == null ? 101 : b.persen) - (c.persen == null ? 101 : c.persen) || b.nama.localeCompare(c.nama); });
  }
  // what a reminder can ask for: missing, and not the start of a session, which is over
  function kurang(p) { return ['materi', 'jurnal', 'rekaman'].filter(function (h) { return p[h].s === 'lewat'; }); }
  function lama(ms) { var m = Math.max(1, Math.round(ms / MENIT)); return m < 60 ? m + ' menit' : m < 2880 ? Math.round(m / 60) + ' jam' : Math.round(m / 1440) + ' hari'; }
  function drive(t) { return /^https:\/\/(drive|docs)\.google\.com\//i.test(t || ''); }
  return { HAL: HAL, periksa: periksa, jumlah: jumlah, persen: persen, perGuru: perGuru, kurang: kurang, lama: lama, drive: drive };
});

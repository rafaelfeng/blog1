// For the two Web Workers that draw pictures (TikZ: scripts/lib/inti-tikz.js puts this in front of
// TikZJax; Asymptote: assets/asymptote/pekerja.js imports it). Big files are stored in parts of
// 256 KB. A part that stalls or breaks is asked for again, alone; parts that arrived stay in the
// service worker (src/sw.js), so a slow or broken connection still gets there, also after a reload.
//   PBUnduh.ambil(folder, { nama, bagian, ukuran }) -> Promise of an ArrayBuffer
// Tells the page how far it is: { type: 'unduh', n: bytes, dari: bytes }.
(function (S) {
  'use strict';
  var DIAM = 20000, ULANG = 6; // ms without a byte; tries for each part
  function tidur(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function ambil(folder, f) {
    var UKUR = 262144, hasil = new Uint8Array(f.ukuran), sampai = [], antre = [], terakhir = 0;
    for (var i = 0; i < f.bagian; i++) { antre.push(i); sampai.push(0); }
    function kabar(paksa) {
      var t = Date.now(); if (!paksa && t - terakhir < 200) return; terakhir = t;
      S.postMessage({ type: 'unduh', n: sampai.reduce(function (a, b) { return a + b; }, 0), dari: f.ukuran });
    }
    function sekali(i) {
      var c = new AbortController(), jam = 0, awal = i * UKUR, panjang = Math.min(UKUR, f.ukuran - awal);
      function hidup() { clearTimeout(jam); jam = setTimeout(function () { c.abort(); }, DIAM); }
      hidup(); sampai[i] = 0;
      return fetch(folder + f.nama + '-' + i + '.bin', { signal: c.signal }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        var p = r.body.getReader();
        return (function lagi() {
          return p.read().then(function (x) {
            if (x.done) { if (sampai[i] !== panjang) throw new Error('berkas terpotong'); return; }
            if (sampai[i] + x.value.length > panjang) throw new Error('isi berkas lain');
            hasil.set(x.value, awal + sampai[i]); sampai[i] += x.value.length; hidup(); kabar();
            return lagi();
          });
        })();
      }).then(function () { clearTimeout(jam); }, function (e) { clearTimeout(jam); c.abort(); throw e; });
    }
    function satu(i, n) {
      return sekali(i).catch(function (e) {
        if (n >= ULANG) throw new Error('muat: ' + f.nama + '-' + i + ': ' + (e && e.name === 'AbortError' ? 'tidak ada jawaban' : (e && e.message) || e));
        return tidur(500 * Math.pow(2, n - 1)).then(function () { return satu(i, n + 1); });
      });
    }
    function jalur() { return antre.length ? satu(antre.shift(), 1).then(jalur) : Promise.resolve(); }
    kabar(true);
    return Promise.all([jalur(), jalur(), jalur(), jalur()]).then(function () { kabar(true); return hasil.buffer; });
  }
  S.PBUnduh = { ambil: ambil };
})(self);

// Contest rules shared by the build (Node) and the browser (assets/js/konteslib.js):
// status by time, personal deadline, scoring, ranking and medals. No DOM, no storage.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./answers'));
  else root.KontesLib = factory(root.OSNAnswers);
})(typeof self !== 'undefined' ? self : this, function (Answers) {
  'use strict';

  // 'nanti' (not started), 'jalan' (open) or 'selesai' (over). Times are ms since 1970;
  // the start belongs to the contest, the end does not.
  function status(k, now) {
    if (now < k.mulai) return 'nanti';
    return now < k.selesai ? 'jalan' : 'selesai';
  }

  // Deadline of one participant: their own timer, but never after the contest closes.
  function batas(k, mulaiPeserta) {
    return k.durasi ? Math.min(mulaiPeserta + k.durasi * 60000, k.selesai) : k.selesai;
  }

  // What is hashed for the answer check. Multiple choice: "(c)", "C." and "c" are the same.
  function kanon(jawaban) {
    var t = String(jawaban == null ? '' : jawaban).trim();
    var m = /^\(?([A-Ea-e])[).]?$/.exec(t);
    if (m) return m[1].toUpperCase();
    return t ? Answers.canon(t) || '' : '';
  }
  function bahanHash(slug, no, jawaban) { return 'kontes:' + slug + ':' + no + '|' + kanon(jawaban); }

  // soal: [{ no, jenis, benar, salah, kosong }], hasil: { no: true | false | undefined }
  // Essays are marked by people, so they are not part of the automatic score.
  function nilai(soal, hasil) {
    var r = { nilai: 0, maks: 0, benar: 0, salah: 0, kosong: 0 };
    soal.forEach(function (s) {
      if (s.jenis === 'uraian') return;
      r.maks += s.benar;
      var h = hasil[s.no];
      if (h === true) { r.benar++; r.nilai += s.benar; }
      else if (h === false) { r.salah++; r.nilai += s.salah; }
      else { r.kosong++; r.nilai += s.kosong; }
    });
    return r;
  }

  function penghargaan(n, medali) {
    if (!medali) return '';
    if (medali.emas != null && n >= medali.emas) return 'Emas';
    if (medali.perak != null && n >= medali.perak) return 'Perak';
    if (medali.perunggu != null && n >= medali.perunggu) return 'Perunggu';
    return '';
  }

  // Highest first; equal scores share a rank and the next rank is skipped (1, 2, 2, 4).
  function peringkat(baris, medali) {
    var urut = baris.slice().sort(function (a, b) { return b.nilai - a.nilai || String(a.nama).localeCompare(String(b.nama)); });
    var rank = 0;
    return urut.map(function (b, i) {
      if (!i || urut[i - 1].nilai !== b.nilai) rank = i + 1;
      return Object.assign({}, b, { rank: rank, medali: penghargaan(b.nilai, medali) });
    });
  }

  // 3725000 ms -> "1:02:05"; rounded up, so 0:00 means really over
  function jam(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
  }

  return { status: status, batas: batas, kanon: kanon, bahanHash: bahanHash, nilai: nilai, penghargaan: penghargaan, peringkat: peringkat, jam: jam };
});

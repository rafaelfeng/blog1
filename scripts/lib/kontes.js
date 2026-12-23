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
  // How an answer is understood, to show it while typing: { teks, jenis } with jenis 'pilihan',
  // 'angka', 'kira' (a root or a decimal without an end), 'teks' (not a number) or '' (nothing typed).
  function terbaca(jawaban) {
    var k = kanon(jawaban);
    if (!String(jawaban == null ? '' : jawaban).trim()) return { teks: '', jenis: '' };
    if (/^[A-E]$/.test(k)) return { teks: 'pilihan ' + k, jenis: 'pilihan' };
    if (/^-?\d+(\/\d+)?$/.test(k)) return { teks: k, jenis: 'angka' };
    if (/^~-?[\d.]+(e[+-]?\d+)?$/i.test(k)) return { teks: 'kira-kira ' + Number(k.slice(1)).toLocaleString('id-ID', { maximumFractionDigits: 4 }), jenis: 'kira' };
    return { teks: k, jenis: 'teks' };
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

  // How many scores fall in each range, at most 8 ranges: [{ a: from, b: to, n: count }]. With negative
  // marks the first range starts below 0.
  function sebaran(nilai, maks) {
    var rendah = Math.min.apply(null, [0].concat(nilai)), lebar = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000].filter(function (w) { return (maks - rendah + 1) / w <= 8; })[0] || Math.ceil((maks - rendah + 1) / 8);
    var awal = Math.floor(rendah / lebar) * lebar, kel = [];
    for (var a = awal; a <= maks; a += lebar) kel.push({ a: a, b: Math.min(maks, a + lebar - 1), n: 0 });
    nilai.forEach(function (x) { kel[Math.min(kel.length - 1, Math.floor((x - awal) / lebar))].n++; });
    return kel;
  }
  function median(nilai) { var u = nilai.slice().sort(function (a, b) { return a - b; }), i = u.length >> 1; return u.length % 2 ? u[i] : (u[i - 1] + u[i]) / 2; }

  // 3725000 ms -> "1:02:05"; rounded up, so 0:00 means really over
  function jam(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    var h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + two(m) : m) + ':' + two(s % 60);
  }

  // ---- texts that both the built pages and the pages from the server show
  function waktu(t) {
    var o = { timeZone: 'Asia/Jakarta' }, d = new Date(t);
    return new Intl.DateTimeFormat('id-ID', Object.assign({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }, o)).format(d) + ', '
      + new Intl.DateTimeFormat('id-ID', Object.assign({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, o)).format(d) + ' WIB';
  }
  function lama(durasi) {
    if (!durasi) return 'Tanpa batas waktu per peserta';
    var h = Math.floor(durasi / 60), m = durasi % 60;
    return [h && h + ' jam', m && m + ' menit'].filter(Boolean).join(' ');
  }
  // k.isian, k.uraian: how many problems of each kind
  function jumlahSoal(k) { return [k.isian && k.isian + ' isian', k.uraian && k.uraian + ' uraian'].filter(Boolean).join(' + '); }
  function aturan(k, server) {
    return [
      k.durasi ? 'Waktu pengerjaan ' + lama(k.durasi) + ', dihitung sejak kamu menekan tombol mulai, dan tidak bisa dihentikan sementara.' : 'Jawaban bisa diubah sampai kontes ditutup.',
      'Kontes ditutup ' + waktu(k.selesai) + ', walaupun waktumu belum habis.',
      k.isian ? 'Tulis jawaban isian sebagai angka eksak, misalnya 12, -3/4, atau 2√3.' : '',
      k.uraian ? (server ? 'Soal uraian dikerjakan di kertas. Foto jawabanmu, lalu unggah di ruang kontes' + (k.unggah ? ' atau paling lambat ' + k.unggah + ' menit setelah kamu mengumpulkan.' : ' sebelum waktumu habis.') : 'Soal uraian dikerjakan di kertas dan tidak masuk nilai otomatis.') : '',
      server ? 'Jawaban tersimpan di server selama kamu mengetik. Jika koneksi putus, buka lagi ruang kontes dan lanjutkan; waktu tetap berjalan.' : '',
    ].concat(k.aturan || []).filter(Boolean);
  }

  return { waktu: waktu, lama: lama, jumlahSoal: jumlahSoal, aturan: aturan, status: status, batas: batas, kanon: kanon, terbaca: terbaca, bahanHash: bahanHash, nilai: nilai, penghargaan: penghargaan, peringkat: peringkat, sebaran: sebaran, median: median, jam: jam };
});

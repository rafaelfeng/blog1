// Reads content/kontes/*.yml (format: docs/contest-system.md) and decides what the built
// site may contain at this moment. The site is static, so whatever is written into a page
// can be read by anyone. Therefore:
//   before `mulai`                     no problems (the first build after the start adds them)
//   official contest, before `hasil`   problems, but no answer key, solutions or scoreboard
//   afterwards, and practice contests  everything
'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const Kontes = require('./kontes');
const { sha256Hex } = require('./crypto');

const JENIS = ['latihan', 'resmi'];
const JENJANG = ['', 'SD', 'SMP', 'SMA'];
const JENIS_SOAL = ['isian', 'uraian'];

// Times need an explicit zone ("2027-01-10T09:00+07:00"): the build runs in UTC.
function waktu(v, nama) {
  const s = v instanceof Date ? v.toISOString() : String(v ?? '').trim();
  const t = /T\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(s) ? Date.parse(s) : NaN;
  if (Number.isNaN(t)) throw new Error(`${nama}: tulis seperti "2027-01-10T09:00+07:00" (dengan zona waktu)`);
  return t;
}
function angka(v, bawaan, nama) {
  if (v === undefined || v === null || v === '') return bawaan;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${nama} harus angka`);
  return v;
}

// The checked contest, not rendered yet. `bank`: problem id -> problem of the database.
function baca(slug, d, bank = new Map()) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new Error('nama berkas hanya boleh huruf kecil, angka, dan tanda hubung');
  if (slug === 'ikut') throw new Error('nama "ikut" dipakai oleh halaman kontes yang dibuat di situs');
  if (!d || typeof d !== 'object') throw new Error('berkas kosong');
  if (!d.nama) throw new Error('nama wajib diisi');
  const k = {
    slug, nama: String(d.nama), deskripsi: String(d.deskripsi || ''), jenis: d.jenis || 'latihan',
    mulai: waktu(d.mulai, 'mulai'), selesai: waktu(d.selesai, 'selesai'),
    durasi: angka(d.durasi, 0, 'durasi'), perluAkun: d.perlu_akun === true,
    aturan: (d.aturan || []).map(String), medali: d.medali || null, jenjang: String(d.jenjang || ''),
  };
  if (!JENIS.includes(k.jenis)) throw new Error(`jenis harus salah satu dari: ${JENIS.join(', ')}`);
  if (!JENJANG.includes(k.jenjang)) throw new Error('jenjang harus SD, SMP, SMA, atau dikosongkan');
  if (k.selesai <= k.mulai) throw new Error('selesai harus setelah mulai');
  if (k.durasi < 0) throw new Error('durasi tidak boleh negatif');
  k.hasil = d.hasil ? waktu(d.hasil, 'hasil') : k.selesai;
  if (k.hasil < k.selesai) throw new Error('hasil tidak boleh sebelum selesai');
  if (!Array.isArray(d.soal) || !d.soal.length) throw new Error('soal wajib diisi');
  k.soal = d.soal.map((s, i) => {
    const no = i + 1, di = `soal ${no}`;
    const b = s.bank ? bank.get(String(s.bank)) : null;
    if (s.bank && !b) throw new Error(`${di}: "${s.bank}" tidak ada di bank soal atau belum terbit`);
    const isi = s.isi || (b && b.statement);
    if (!isi) throw new Error(`${di}: isi atau bank wajib diisi`);
    const jenis = s.jenis || (b && b.klas.jenis === 'uraian' ? 'uraian' : 'isian');
    if (!JENIS_SOAL.includes(jenis)) throw new Error(`${di}: jenis harus salah satu dari: ${JENIS_SOAL.join(', ')}`);
    const jawaban = String(s.jawaban ?? (b && b.meta.jawaban) ?? '').trim();
    if (jenis === 'isian' && !Kontes.kanon(jawaban)) throw new Error(`${di}: jawaban wajib diisi`);
    const n = s.nilai && typeof s.nilai === 'object' ? s.nilai : { benar: s.nilai };
    return {
      no, jenis, isi: String(isi), jawaban, pembahasan: String(s.pembahasan || ''),
      sumber: b ? String((b.meta.sumber || {}).label || '') : '',
      benar: angka(n.benar, jenis === 'uraian' ? 7 : 1, `${di}: nilai`),
      salah: angka(n.salah, 0, `${di}: nilai salah`),
      kosong: angka(n.kosong, 0, `${di}: nilai kosong`),
    };
  });
  k.papan = (d.papan || []).map((p, i) => {
    if (!p || !p.nama) throw new Error(`papan baris ${i + 1}: nama wajib diisi`);
    return { nama: String(p.nama), sekolah: String(p.sekolah || ''), nilai: angka(p.nilai, 0, `papan baris ${i + 1}: nilai`) };
  });
  return k;
}

// The contest as published at time `now`. render(latex) -> HTML.
// Official contests with a server: the page gets no problems at any time, `untukServer` goes to
// the database (scripts/sinkron.js) and the database decides who may see what, and when.
async function terbitkan(k, now, render, server = false) {
  const lewatServer = server && k.jenis === 'resmi';
  const soalTerbit = !lewatServer && now >= k.mulai;
  const kunciTerbit = soalTerbit && (k.jenis === 'latihan' || now >= k.hasil);
  const soal = [];
  const kirim = [];
  // everything is rendered even before the start, so a mistake shows up in time to fix it
  for (const s of k.soal) {
    const x = { no: s.no, jenis: s.jenis, benar: s.benar, salah: s.salah, kosong: s.kosong, sumber: s.sumber, isiHtml: render(s.isi) };
    const kunciHtml = !s.jawaban ? '' : render(/\$/.test(s.jawaban) || /^[A-Ea-e]$/.test(s.jawaban) ? s.jawaban : `$${s.jawaban}$`);
    const bahasHtml = s.pembahasan ? render(s.pembahasan) : '';
    if (kunciTerbit) {
      Object.assign(x, { kunciHtml, bahasHtml });
      if (s.jenis === 'isian') x.hash = await sha256Hex(Kontes.bahanHash(k.slug, s.no, s.jawaban));
    }
    if (lewatServer) kirim.push({ no: s.no, jenis: s.jenis, benar: s.benar, salah: s.salah, kosong: s.kosong, sumber: s.sumber, isi: x.isiHtml, kanon: s.jenis === 'isian' ? Kontes.kanon(s.jawaban) : '', jawaban: kunciHtml, bahas: bahasHtml });
    soal.push(x);
  }
  return {
    ...k, soalTerbit, kunciTerbit, server: lewatServer, perluAkun: k.perluAkun || lewatServer,
    untukServer: lewatServer ? kirim : null,
    jumlah: { isian: k.soal.filter((s) => s.jenis === 'isian').length, uraian: k.soal.filter((s) => s.jenis === 'uraian').length },
    soal: soalTerbit ? soal : [],
    papan: kunciTerbit ? Kontes.peringkat(k.papan, k.medali) : [],
  };
}

// Every contest of the folder, newest first. render(latex, file) -> HTML; onError(file, message).
async function muat({ dir, bank, now = Date.now(), render, onError, server = false }) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.yml')).sort()) {
    try {
      const k = baca(f.slice(0, -4), yaml.load(fs.readFileSync(path.join(dir, f), 'utf8')), bank);
      out.push(await terbitkan(k, now, (latex) => render(latex, f, k.jenis === 'resmi'), server));
    } catch (e) {
      onError(`content/kontes/${f}`, e.message);
    }
  }
  return out.sort((a, b) => b.mulai - a.mulai || a.slug.localeCompare(b.slug));
}

module.exports = { muat, baca, terbitkan, waktu };

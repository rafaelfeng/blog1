// Makes the folder assets/vendor/tikzjax-<version>.<REVISI>/ from the package @drgrice1/tikzjax (GPL-3.0).
//
// TikZJax downloads a picture of the memory of TeX (6 MB) and then up to 20 small files one after
// the other. Here all of that is one file of 2 MB, in parts (src/assets/unduh/unduh.js):
//   - pages of the memory that are empty (2130 of 2500) are left out, also when a drawing starts;
//   - the bytes are sorted: first byte 1 of every 8, then byte 2, ... gzip packs that far better;
//   - tex.wasm and the TeX files, except those of pgfplots, are in the same file.
// run-tex.js is changed in five places to read it. A new version of the package that looks
// different stops the build. Change REVISI when the output changes: browsers keep the folder.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const REVISI = 'b2';
const HAL = 65536, POTONG = 262144;

// parts of a big file; what unduh.js needs to know about it
function potong(ke, nama, isi) {
  const n = Math.ceil(isi.length / POTONG);
  for (let i = 0; i < n; i++) fs.writeFileSync(path.join(ke, `${nama}-${i}.bin`), isi.subarray(i * POTONG, (i + 1) * POTONG));
  return { nama, bagian: n, ukuran: isi.length };
}
function bungkus(inti, berkas, lain) {
  const ada = [], isi = [];
  for (let i = 0; i * HAL < inti.length; i++) { const h = inti.subarray(i * HAL, (i + 1) * HAL); if (h.some((b) => b)) { ada.push(i); isi.push(h); } }
  const b = Buffer.concat(isi), urut = Buffer.alloc(b.length), N = b.length / 8;
  for (let k = 0, j = 0; k < 8; k++) for (let i = 0; i < N; i++) urut[j++] = b[i * 8 + k];
  let dari = 0; const letak = {};
  for (const [nama, x] of berkas) { letak[nama] = [dari, x.length]; dari += x.length; }
  const kepala = Buffer.from(JSON.stringify({ halaman: ada, berkas: letak, lain })), n = Buffer.alloc(4);
  n.writeUInt32LE(kepala.length);
  return zlib.gzipSync(Buffer.concat([n, kepala, urut, ...berkas.map((x) => x[1])]), { level: 9, memLevel: 9 });
}
// runs in the worker, in front of run-tex.js; PETA is filled in below
function awalan(S, PETA) {
  var isi = null, halaman = [], berkas = {}, ingat = {}, lain = [];
  S.PBInti = {
    muat: function (folder, buka) {
      return S.PBUnduh.ambil(folder + '/', PETA).then(function (b) {
        var x = buka(new Uint8Array(b)), n = new DataView(x.buffer, x.byteOffset).getUint32(0, true), K = JSON.parse(new TextDecoder().decode(x.subarray(4, 4 + n)));
        var a = 4 + n, L = K.halaman.length * 65536, N = L / 8;
        halaman = K.halaman; lain = K.lain; isi = new Uint8Array(L);
        for (var k = 0; k < 8; k++) for (var i = 0, j = a + k * N, o = k; i < N; i++, j++, o += 8) isi[o] = x[j];
        Object.keys(K.berkas).forEach(function (f) { var z = K.berkas[f]; berkas[f] = x.slice(a + L + z[0], a + L + z[0] + z[1]); });
      });
    },
    pasang: function (memori) { var m = new Uint8Array(memori); for (var i = 0; i < halaman.length; i++) m.set(isi.subarray(i * 65536, (i + 1) * 65536), halaman[i] * 65536); },
    berkas: function (f, unduh) {
      if (berkas[f]) return Promise.resolve(berkas[f].slice());
      // TeX also asks for names that do not exist; the answer needs no trip to the server
      if (lain.indexOf(f) < 0) return Promise.reject(new Error(f + ' not available'));
      if (!ingat[f]) { ingat[f] = unduh(f); ingat[f].catch(function () { delete ingat[f]; }); }
      return ingat[f].then(function (b) { return b.slice(); });
    },
  };
}
const GANTI = [
  ['const c=async A=>{const t=await fetch(', 'const c=A=>self.PBInti.berkas(A,c0),c0=async A=>{const t=await fetch('],
  ['i=await c("tex.wasm.gz"),o=new Uint8Array(await c("core.dump.gz"),0,65536*B.pages)', 'await self.PBInti.muat(A,(b=>n.default.ungzip(b))),i=await WebAssembly.compile(await c("tex.wasm.gz"))'],
  ['new Uint8Array(n.buffer,0,65536*B.pages).set(o.slice(0))', 'self.PBInti.pasang(n.buffer)'],
  ['{try{const t=await fetch(A);if(!t.ok)', '{try{const t={ok:!1};if(!t.ok)'],
  ['await B.executeAsync(a.instance.exports)', 'await B.executeAsync((a.instance||a).exports)'],
];
function buat(dari, ke) {
  fs.cpSync(dari, ke, { recursive: true, filter: (f) => !/\.map$|core\.dump\.gz$|tex\.wasm\.gz$/.test(f) });
  const gz = (f) => zlib.gunzipSync(fs.readFileSync(path.join(dari, f)));
  const semua = fs.readdirSync(path.join(dari, 'tex_files')).sort(), tex = semua.filter((f) => !/pgfplots|datavisualization/.test(f));
  const peta = potong(ke, 'inti', bungkus(gz('core.dump.gz'), [['tex.wasm.gz', gz('tex.wasm.gz')], ...tex.map((f) => [`tex_files/${f}`, gz(path.join('tex_files', f))])], semua.filter((f) => !tex.includes(f)).map((f) => `tex_files/${f}`)));
  let js = fs.readFileSync(path.join(dari, 'run-tex.js'), 'utf8').replace(/\/\/# sourceMappingURL=.*\s*$/, '');
  for (const [a, b] of GANTI) {
    if (js.split(a).length !== 2) throw new Error(`run-tex.js of TikZJax looks different, see scripts/lib/inti-tikz.js: ${a}`);
    js = js.replace(a, () => b);
  }
  const unduh = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'assets', 'unduh', 'unduh.js'), 'utf8');
  fs.writeFileSync(path.join(ke, 'run-tex.js'), `/* TikZJax, GPL-3.0, changed by scripts/lib/inti-tikz.js of this site */\n${unduh}\n(${awalan})(self, ${JSON.stringify(peta)});\n${js}`);
  return peta;
}
// WebAssembly without the notes for a debugger (custom sections): 33 MB of Asymptote become 4 MB
function tanpaCatatan(b) {
  const x = [b.subarray(0, 8)];
  for (let i = 8; i < b.length;) {
    let j = i + 1, n = 0, s = 0, c;
    do { c = b[j++]; n += (c & 127) * 2 ** s; s += 7; } while (c > 127);
    if (b[i] !== 0) x.push(b.subarray(i, j + n));
    i = j + n;
  }
  return Buffer.concat(x);
}
module.exports = { buat, potong, tanpaCatatan, REVISI };

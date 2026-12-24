// Web Worker that compiles Asymptote code to SVG, for src/assets/js/gambar-tex.js.
//   in:  { nomor, kode, label: [[text, width, height, depth], ...] }
//   out: { nomor, svg, label: [[number, r, g, b, text], ...] } or { nomor, salah }
// The compiler is the package asymptote-web (Asymptote 3.15 as WebAssembly, LGPL-3.0), copied by
// scripts/build.js to assets/vendor/asymptote-<version>/. The page stops this worker when a drawing never
// ends. Every drawing gets a new copy of the compiler: after an error the old one is unusable.
import buat from '../vendor/asymptote-0.3.3.b2/asymptote.js';
import '../unduh/unduh.js';
import PETA from '../vendor/asymptote-0.3.3.b2/peta.js';
import { epsToSvg } from '../vendor/asymptote-0.3.3.b2/asymptote-web.js';

const VENDOR = new URL('../vendor/asymptote-0.3.3.b2/', import.meta.url), PUSTAKA = '/usr/local/share/asymptote/';
// program and library are one compressed file in parts (scripts/build.js)
async function inti() {
  const isi = await self.PBUnduh.ambil(VENDOR.href, PETA);
  const b = typeof DecompressionStream === 'function' ? await new Response(new Blob([isi]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null;
  if (!b) throw new Error('Peramban ini terlalu lama untuk Asymptote. Perbarui dulu, atau gambar dengan TikZ.');
  return [await WebAssembly.compile(b.slice(0, PETA.wasm)), b.slice(PETA.wasm)];
}
const teks = async (nama) => { const r = await fetch(new URL(nama, import.meta.url)); if (!r.ok) throw new Error(`muat: ${nama}`); return r.text(); };
let bahan = null;
function muat() {
  bahan = bahan || Promise.all([inti(), teks('label.asy'), teks('olympiad.asy'), teks('cse5.asy')]);
  bahan.catch(() => { bahan = null; });
  return bahan;
}
const kutip = (t) => `'${t.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

async function gambar({ kode, label }) {
  const [[wasm, data], polaLabel, olympiad, cse5] = await muat(), keluar = [], galat = [];
  const M = await buat({
    print: (t) => keluar.push(t), printErr: (t) => galat.push(t),
    instantiateWasm: (impor, jadi) => { WebAssembly.instantiate(wasm, impor).then((i) => jadi(i, wasm)); return {}; },
    getPreloadedPackage: () => data.slice(0), locateFile: (f) => new URL(f, VENDOR).href,
  });
  const f = `${PUSTAKA}plain_Label.asy`, asli = M.FS.readFile(f, { encoding: 'utf8' }), ganti = 'fill(f,align(texpath(s,p0),S,align,p0),p0);';
  if (!asli.includes(ganti)) throw new Error('plain_Label.asy: baris label tidak ditemukan');
  const isi = polaLabel.replace('/*TEKS*/', () => label.map((l) => kutip(l[0])).join(',')).replace('/*UKUR*/', () => label.map((l) => `{${l.slice(1).join(',')}}`).join(','));
  M.FS.writeFile(f, asli.replace('struct Label {', () => `${isi}\nstruct Label {`).replace(ganti, 'situs_label(f,s,embed(t)*shiftless(T),S,align,p0);'));
  M.FS.writeFile(`${PUSTAKA}olympiad.asy`, olympiad);
  M.FS.writeFile(`${PUSTAKA}cse5.asy`, cse5);
  M.FS.writeFile('/tmp/soal.asy', kode);
  let hasil;
  try { hasil = M.callMain(['-f', 'eps', '-tex', 'none', '-noV', '-o', '/tmp/hasil', '/tmp/soal.asy']); } catch (e) { galat.push(String((e && e.message) || e)); hasil = -1; }
  if (hasil !== 0) return { salah: galat.join('\n').replace(/^: warning .*$/gm, '').replace(/\/tmp\/soal\.asy: ?/g, 'baris ').trim() || 'Kode Asymptote tidak bisa dijalankan.' };
  if (!M.FS.analyzePath('/tmp/hasil.eps').exists) return { salah: 'Kode ini tidak menggambar apa pun.' };
  const daftar = keluar.map((t) => /^@L (\d+) (\S+) (\S+) (\S+) ([\s\S]*)$/.exec(t)).filter(Boolean).map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), m[5]]);
  const svg = epsToSvg(M.FS.readFile('/tmp/hasil.eps', { encoding: 'utf8' }));
  return /<(?:path|image)\b/.test(svg) ? { svg, label: daftar } : { salah: 'Kode ini tidak menggambar apa pun.' };
}
self.onmessage = async (ev) => {
  const { nomor } = ev.data;
  try { self.postMessage(Object.assign({ nomor }, await gambar(ev.data))); } catch (e) { self.postMessage({ nomor, muat: e && /^muat|Failed to fetch|NetworkError|Load failed/.test(e.message), salah: String((e && e.message) || e) }); }
};

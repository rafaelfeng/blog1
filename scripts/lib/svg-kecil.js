// Makes the SVG files of dvisvgm small without a visible change. dvisvgm writes absolute
// coordinates with up to 7 digits and one element per line and per letter; here
//   - coordinates get 2 decimals (0.01 pt, about 0.02 px on screen) and are relative. Each part of a
//     path is rounded from its own first point, so the same letter always gives the same text,
//     which gzip then packs well;
//   - neighbouring paths with the same look become one path (filled ones only when they do not touch);
//   - empty groups, unused definitions and the XML prolog go away.
// Used by tikz.js right after a picture is compiled; tikz-cache/ holds the small files.
// Anything unknown is left as it is.

'use strict';

const NUM = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
const ARITY = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, Z: 0 };

// n in hundredths -> "1.5", ".05", "-3"
function pendek(n, per = 100) {
  const s = String(n / per);
  return s.replace(/^(-?)0\./, '$1.');
}
const bulat = (s, d) => pendek(Math.round(parseFloat(s) * 10 ** d) || 0, 10 ** d);
const deret = (a) => a.map((v) => pendek(v)).reduce((s, v) => (s && v[0] !== '-' && !(v[0] === '.' && /\.\d*$/.test(s)) ? `${s} ${v}` : s + v), '');

// path data with absolute commands -> { d, kotak: [x0, y0, x1, y1] } or null when it holds something else
function jalur(d) {
  const cmds = [];
  const re = /([a-zA-Z])([^a-zA-Z]*)/g;
  let m;
  while ((m = re.exec(d))) {
    const n = ARITY[m[1]];
    if (n === undefined) return null;
    const v = (m[2].match(NUM) || []).map(Number);
    if (n === 0 ? v.length : !v.length || v.length % n) return null;
    if (!n) cmds.push(['Z', []]);
    for (let i = 0; i < v.length; i += n) cmds.push([m[1] === 'M' && i ? 'L' : m[1], v.slice(i, i + n)]);
  }
  if (!cmds.length || cmds[0][0] !== 'M') return null;
  let out = '';
  let last = '';
  let sx = 0; let sy = 0; let rx = 0; let ry = 0; // first point of the part: exact, and rounded in hundredths
  let x = 0; let y = 0; let cx = 0; let cy = 0; // current point: exact, and as written
  const kotak = [Infinity, Infinity, -Infinity, -Infinity];
  const tulis = (c, v) => {
    const s = deret(v);
    const sama = c === last && c !== 'z' && c !== 'm';
    out += (sama ? (s[0] === '-' || (s[0] === '.' && /\.\d*$/.test(out)) ? '' : ' ') : c) + s;
    last = c;
  };
  for (const [c, v] of cmds) {
    if (c === 'Z') { tulis('z', []); x = sx; y = sy; cx = rx; cy = ry; continue; }
    if (c === 'M') {
      const px = Math.round(v[0] * 100); const py = Math.round(v[1] * 100);
      if (out) tulis('m', [px - cx, py - cy]); else tulis('M', [px, py]);
      [sx, sy] = v; rx = cx = px; ry = cy = py; [x, y] = v;
      kotak[0] = Math.min(kotak[0], px); kotak[1] = Math.min(kotak[1], py); kotak[2] = Math.max(kotak[2], px); kotak[3] = Math.max(kotak[3], py);
      continue;
    }
    const p = c === 'H' ? [v[0], y] : c === 'V' ? [x, v[0]] : v;
    const r = [];
    for (let i = 0; i < p.length; i += 2) {
      const px = rx + Math.round((p[i] - sx) * 100); const py = ry + Math.round((p[i + 1] - sy) * 100);
      kotak[0] = Math.min(kotak[0], px); kotak[1] = Math.min(kotak[1], py); kotak[2] = Math.max(kotak[2], px); kotak[3] = Math.max(kotak[3], py);
      r.push(px - cx, py - cy);
    }
    if (p.length === 2 && c !== 'T') {
      if (!r[1]) tulis('h', [r[0]]);
      else if (!r[0]) tulis('v', [r[1]]);
      else tulis('l', r);
    } else tulis(c.toLowerCase(), r);
    x = p[p.length - 2]; y = p[p.length - 1];
    cx += r[r.length - 2]; cy += r[r.length - 1];
  }
  return { d: out, kotak };
}

function urai(svg) {
  const akar = { nama: '', attr: {}, anak: [] };
  const tumpuk = [akar];
  const re = /<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:'[^']*'|"[^"]*"))*)\s*(\/?)>|<[?!][^>]*>|[^<\s][^<]*/g;
  let m;
  while ((m = re.exec(svg))) {
    if (!m[2]) { if (m[0][0] !== '<') return null; continue; } // text: not from dvisvgm --no-fonts
    if (m[1]) { if (tumpuk.pop().nama !== m[2]) return null; continue; }
    const el = { nama: m[2], attr: {}, anak: [] };
    m[3].replace(/([\w:-]+)\s*=\s*(?:'([^']*)'|"([^"]*)")/g, (_, k, a, b) => { el.attr[k] = a !== undefined ? a : b; });
    tumpuk[tumpuk.length - 1].anak.push(el);
    if (!m[4]) tumpuk.push(el);
  }
  return tumpuk.length === 1 && akar.anak.length === 1 && akar.anak[0].nama === 'svg' ? akar.anak[0] : null;
}

const RUMIT = ['clip-path', 'opacity', 'fill-opacity', 'stroke-opacity', 'transform', 'id', 'style', 'fill-rule'];

function rapikan(el, waris, pakai) {
  const w = { ...waris };
  for (const k of ['fill', 'stroke']) if (el.attr[k] !== undefined) w[k] = el.attr[k];
  if (el.attr.style || el.nama === 'pattern' || el.nama === 'clipPath') w.rumit = true;
  if (el.attr.id && !pakai.has(el.attr.id)) delete el.attr.id;
  if (el.attr['stroke-width']) el.attr['stroke-width'] = bulat(el.attr['stroke-width'], 3);
  if (/^translate\([^)]*\)$/.test(el.attr.transform || '')) el.attr.transform = `translate(${el.attr.transform.match(NUM).map((v) => bulat(v, 2)).join(' ')})`;
  if (el.nama === 'path') {
    const j = jalur(el.attr.d || '');
    if (j) { el.attr.d = j.d; el.kotak = [j.kotak]; }
  }
  const anak = [];
  for (const a of el.anak) {
    const b = rapikan(a, w, pakai);
    if (!b) continue;
    if (b.nama === 'g' && !Object.keys(b.attr).length) anak.push(...b.anak); else anak.push(b);
  }
  el.anak = [];
  for (const b of anak) {
    const a = el.anak[el.anak.length - 1];
    if (a && !w.rumit && a.kotak && b.kotak && gabung(a, b, w)) continue;
    el.anak.push(b);
  }
  if (el.nama === 'defs' && !el.anak.length) return null;
  if (el.nama === 'g') {
    if (!el.anak.length) return null;
    const b = el.anak[0];
    if (el.anak.length === 1 && !b.attr.transform && !b.attr['clip-path'] && !['transform', 'clip-path'].some((k) => el.attr[k] && b.nama !== 'path' && b.nama !== 'g')) {
      b.attr = { ...el.attr, ...b.attr };
      return b;
    }
  }
  return el;
}

// paths a and b, drawn one after the other, as one path
function gabung(a, b, w) {
  const ka = Object.keys(a.attr); const kb = Object.keys(b.attr);
  if (ka.length !== kb.length || ka.some((k) => k !== 'd' && a.attr[k] !== b.attr[k]) || RUMIT.some((k) => a.attr[k] !== undefined)) return false;
  const isi = a.attr.fill !== undefined ? a.attr.fill : w.fill;
  const garis = a.attr.stroke !== undefined ? a.attr.stroke : w.stroke;
  if (isi !== 'none') {
    if (garis && garis !== 'none') return false;
    if (a.kotak.some((p) => b.kotak.some((q) => p[0] <= q[2] && q[0] <= p[2] && p[1] <= q[3] && q[1] <= p[3]))) return false;
  }
  a.attr.d += b.attr.d; // b starts with an absolute M
  a.kotak.push(...b.kotak);
  return true;
}

function tulisSvg(el) {
  const attr = Object.entries(el.attr).map(([k, v]) => ` ${k}='${v}'`).join('');
  return el.anak.length ? `<${el.nama}${attr}>${el.anak.map(tulisSvg).join('')}</${el.nama}>` : `<${el.nama}${attr}/>`;
}

function kecil(svg) {
  const el = urai(svg);
  if (!el) return svg;
  const pakai = new Set([...svg.matchAll(/(?:url\(|href=['"])#([^)'"]+)/g)].map((m) => m[1]));
  const { width, height, viewBox } = el.attr;
  if (!/^[\d.]+pt$/.test(width) || !/^[\d.]+pt$/.test(height) || !viewBox) return svg;
  el.attr = { xmlns: 'http://www.w3.org/2000/svg', ...(/xlink:href/.test(svg) ? { 'xmlns:xlink': 'http://www.w3.org/1999/xlink' } : {}), width: `${bulat(width, 2)}pt`, height: `${bulat(height, 2)}pt`, viewBox: viewBox.trim().split(/\s+/).map((v) => bulat(v, 2)).join(' ') };
  return tulisSvg(rapikan(el, {}, pakai));
}

module.exports = { kecil, jalur };

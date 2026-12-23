// The looks a reader can choose (panel "Tampilan" in the header). The colors of the default look
// stand in the stylesheets as usual. This file rewrites them while building:
//
//   color: #59638A          ->  color: var(--w1-59638a, #59638A)
//   background: #E9EEFD     ->  background: var(--w2-e9eefd, #E9EEFD)
//
// and adds, for each look, what that color becomes there. So every stylesheet, also a new one,
// works in the dark looks without rules of its own. The same color may become light as a letter and
// dark as a background; that is why letters (1), backgrounds (2) and borders (3) are apart.
// Without a chosen look the value after the comma counts, so the default look never changes.
// The tokens of each look (--paper, --ink, ...) are in src/assets/css/tema.css.
'use strict';

// h, s: tint of the paper; card: lightness of a white sheet (dark looks only)
const TEMA = {
  polos: { h: 220, s: .1 },
  krem: { h: 40, s: .55 },
  malam: { h: 229, s: .42, card: .165, gelap: true },
  papan: { h: 153, s: .3, card: .155, gelap: true },
};
const HURUF = /^(color|fill|stroke|text-decoration-color|caret-color|-webkit-text-fill-color)$/;
const LATAR = /^background(-color|-image)?$/;
const GARIS = /^(border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|column-rule)$/;
// tokens that serve as letters and as a filled shape: each use gets its own name in a dark look
const AKSEN = ['biru', 'biru-tua', 'c-navy', 'c-oxblood', 'c-zaitun', 'c-oker', 'c-grafit', 'c-slate'];
const TINTA = ['ink', 'ink-2', 'ink-3'];

function keHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
const hsl = (h, s, l, a = 1) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${(l * 100).toFixed(1)}%${a < 1 ? ` / ${a}` : ''})`;
const jepit = (x, a, b) => Math.min(b, Math.max(a, x));
function baca(teks) {
  if (teks[0] === '#') {
    const x = teks.slice(1), p = x.length < 5 ? [...x].map((c) => c + c) : x.match(/../g);
    return { rgb: p.slice(0, 3).map((c) => parseInt(c, 16)), a: p[3] ? parseInt(p[3], 16) / 255 : 1 };
  }
  const n = teks.match(/[\d.]+/g).map(Number);
  return { rgb: n.slice(0, 3), a: n.length > 3 ? n[3] : 1 };
}

// the color in another look, or null when it stays as it is. jenis: 1 letter, 2 background, 3 border
function ubah({ rgb, a }, jenis, t) {
  const [h, s, l] = keHsl(rgb);
  // the grays and pale blues of the default look; other hues (right, wrong, warning) keep their hue
  const kertas = s < .16 || (h > 200 && h < 262);
  if (!t.gelap) {
    if (!kertas || (s > .5 && l < .6) || l > .995 || l < .02) return null;
    return hsl(t.h, jenis === 1 ? t.s * .5 : t.s, jenis === 1 && l < .6 ? l * .85 : l, a);
  }
  if (jenis === 1) {
    if (l > .62) return null;
    return kertas ? hsl(t.h, .3, jepit(1 - l * .55, .74, .94), a) : hsl(h, .6, .76, a);
  }
  if (a < .5) return null; // a veil over something else
  if (jenis === 2) {
    if (l < .6) return null;
    return kertas ? hsl(t.h, t.s, t.card + (1 - l) * .85, a) : hsl(h, jepit(s, .2, .42), .19 + (1 - l) * .25, a);
  }
  if (l < .3 && kertas) return hsl(t.h, .3, .8, a);
  if (l < .6 && !kertas) return hsl(h, .5, .6, a);
  return kertas ? hsl(t.h, t.s * .8, jepit(t.card + .1 + (1 - l) * .7, 0, .55), a) : hsl(h, .3, .34, a);
}

const WARNA = /#[0-9a-f]{3,8}\b|rgba?\([\d.,\s/%]+\)/gi;
// splits at a character that is not inside brackets or quotes (data: addresses hold both)
function pecah(isi, tanda) {
  const out = [];
  let mulai = 0, d = 0, kutip = '';
  for (let i = 0; i < isi.length; i++) {
    const c = isi[i];
    if (kutip) { if (c === kutip) kutip = ''; } else if (c === '"' || c === "'") kutip = c;
    else if (c === '(') d++; else if (c === ')') d--;
    else if (c === tanda && !d) { out.push(isi.slice(mulai, i)); mulai = i + 1; }
  }
  return [...out, isi.slice(mulai)];
}

function tema(css) {
  const dipakai = new Map();
  const isi = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]*)\{([^{}]*)\}/g, (all, pilih, badan) => {
    if (/@font-face/.test(pilih)) return all;
    const kuning = /background(-color)?\s*:\s*var\(--kuning\)/.test(badan);
    return `${pilih}{${pecah(badan, ';').map((d) => {
      const m = /^(\s*)([\w-]+)(\s*:\s*)([\s\S]+)$/.exec(d);
      if (!m) return d;
      const p = m[2].toLowerCase(), jenis = HURUF.test(p) ? 1 : LATAR.test(p) ? 2 : GARIS.test(p) ? 3 : 0;
      if (!jenis) return d;
      let nilai = m[4];
      if (!/url\(/.test(nilai)) {
        nilai = nilai.replace(WARNA, (w) => {
          const nama = `--w${jenis}-${w[0] === '#' ? w.slice(1).toLowerCase() : w.replace(/^\w+\(|\)$/g, '').replace(/\./g, 'd').replace(/[^\dd]+/g, '-')}`;
          if (!dipakai.has(nama)) dipakai.set(nama, [baca(w), jenis]);
          return `var(${nama}, ${w})`;
        });
      }
      nilai = nilai.replace(/var\(--([\w-]+)\)/g, (v, n) => {
        // letters on the highlighter stay dark ink
        if (jenis === 1 && kuning && TINTA.includes(n)) return `var(--tinta-tetap, ${v})`;
        if (jenis !== 2 && AKSEN.includes(n)) return `var(--t-${n}, ${v})`;
        if (jenis === 2 && TINTA.includes(n)) return `var(--l-${n}, ${v})`;
        return v;
      });
      return m[1] + m[2] + m[3] + nilai;
    }).join(';')}}`;
  });
  const aturan = Object.entries(TEMA).map(([nama, t]) => {
    const v = [...dipakai].map(([n, [w, jenis]]) => { const x = ubah(w, jenis, t); return x && `${n}:${x}`; }).filter(Boolean);
    return v.length ? `html[data-tema="${nama}"]{${v.join(';')}}` : '';
  }).join('\n');
  return `${isi}\n${aturan}\n`;
}

module.exports = tema;
module.exports.TEMA = TEMA;

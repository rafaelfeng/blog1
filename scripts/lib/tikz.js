// Compiles TikZ pictures to SVG with latex + dvisvgm.
//
// Every picture is cached in tikz-cache/<hash>.svg (committed to git), so a
// build on a machine without LaTeX still works for pictures that did not change.
// Glyphs are converted to paths (--no-fonts), so the SVG holds no TeX source.
// The cache holds the files after svg-kecil.js, which makes them less than half as large.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const TikzJax = require('./tikzjax');
const { kecil } = require('./svg-kecil');

const ROOT = path.resolve(__dirname, '..', '..');
const CACHE_DIR = path.join(ROOT, 'tikz-cache');
const WORK_DIR = path.join(ROOT, '.tikz-build');
const PREAMBLE_FILE = path.join(ROOT, 'latex', 'tikz-preamble.tex');

let hasLatex = null;
function latexAvailable() {
  if (hasLatex === null) {
    try {
      execFileSync('latex', ['--version'], { stdio: 'ignore' });
      execFileSync('dvisvgm', ['--version'], { stdio: 'ignore' });
      hasLatex = true;
    } catch {
      hasLatex = false;
    }
  }
  return hasLatex;
}

function preamble() {
  return fs.readFileSync(PREAMBLE_FILE, 'utf8');
}

function compile(code, warn) {
  const pre = preamble();
  const hash = crypto.createHash('sha256').update(pre).update('\0').update(code).digest('hex').slice(0, 20);
  const cached = path.join(CACHE_DIR, `${hash}.svg`);
  if (fs.existsSync(cached)) {
    const svg = fs.readFileSync(cached, 'utf8');
    return { hash, svg: svg.startsWith('<?xml') ? simpan(cached, svg) : svg }; // a file of an older build
  }

  if (!latexAvailable()) {
    warn('TikZ picture is not in tikz-cache/ and LaTeX is not installed: showing a placeholder');
    return { hash, svg: null };
  }

  fs.mkdirSync(WORK_DIR, { recursive: true });
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const base = path.join(WORK_DIR, hash);
  const doc = `\\documentclass[tikz,border=3pt]{standalone}\n${pre}\n\\begin{document}\n${code}\n\\end{document}\n`;
  fs.writeFileSync(`${base}.tex`, doc);
  try {
    execFileSync('latex', ['-interaction=nonstopmode', '-halt-on-error', `-output-directory=${WORK_DIR}`, `${base}.tex`], {
      stdio: 'pipe',
    });
    execFileSync('dvisvgm', ['--no-fonts=1', '--bbox=papersize', '--optimize', '-o', cached, `${base}.dvi`], { stdio: 'pipe' });
  } catch (e) {
    const log = fs.existsSync(`${base}.log`) ? fs.readFileSync(`${base}.log`, 'utf8') : String(e);
    const err = log.split('\n').filter((l) => l.startsWith('!')).slice(0, 3).join(' ');
    warn(`TikZ compile failed: ${err || e.message}`);
    return { hash, svg: null };
  }
  return { hash, svg: simpan(cached, fs.readFileSync(cached, 'utf8')) };
}

// puts the small form of a picture in the cache
function simpan(file, svg) {
  const s = kecil(svg);
  fs.writeFileSync(file, s);
  return s;
}

// Strip the XML prolog and generator comment so the SVG can be inlined.
// --l is the width of the picture in TeX points; the stylesheets size prints and phones with it.
function inlineSvg(svg, hash) {
  return svg
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/<!--[\s\S]*?-->\s*/g, '')
    // make ids unique per picture so several pictures on one page do not clash
    .replace(/id='([^']+)'/g, `id='t${hash}-$1'`)
    .replace(/href='#([^']+)'/g, `href='#t${hash}-$1'`)
    .replace(/url\(#([^)]+)\)/g, `url(#t${hash}-$1)`)
    .replace(/ xmlns='[^']*'/, '') // not needed inside HTML
    .replace(/<svg /, `<svg class="tikz" role="img" aria-label="diagram" `)
    // pictures in pt look small on screen: show them 1.4x larger (still vector)
    .replace(/(<svg[^>]*?)width='([\d.]+)pt' height='([\d.]+)pt'/, (m, a, w, h) => `${a}style='--l:${Math.round(w)}' width='${+(w * 1.4).toFixed(2)}pt' height='${+(h * 1.4).toFixed(2)}pt'`);
}

function usedHashes() {
  return used;
}
const used = new Set();

// figure key (see tex.js figureKeySource) -> cached svg hash, for the editor's previews
const figIndex = new Map();
function figureIndex() {
  return figIndex;
}

function render(code, warn, keySource) {
  const { hash, svg } = compile(code.trim(), warn);
  used.add(hash);
  if (keySource && svg) figIndex.set(crypto.createHash('sha256').update(keySource).digest('hex').slice(0, 16), hash);
  // no LaTeX here and not in the cache: the browser draws it (TikZJax, scripts/lib/tikzjax.js)
  if (!svg) {
    if (!TikzJax.supported(code)) return `<figure class="tikz-figure tikz-missing">[diagram not compiled]</figure>`;
    return `<figure class="tikz-figure tikz-browser">${TikzJax.tag(code.trim(), preamble())}</figure>`;
  }
  return `<figure class="tikz-figure">${inlineSvg(svg, hash)}</figure>`;
}

module.exports = { render, compile, usedHashes, figureIndex, latexAvailable, CACHE_DIR };

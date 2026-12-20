// Competition logos: content/bank/logo/<kode>.svg|png|jpg|webp, uploaded from the editor
// (panel "Logo kompetisi") or added by hand. A competition in kompetisi.yml may also name
// its file with `logo:`. Without a file the site shows a monogram badge in the cover style.
// The files are copied to dist/assets/logo/.
'use strict';
const fs = require('fs');
const path = require('path');
const { escapeHtml: e } = require('./tex');

const EXT = /\.(svg|png|jpe?g|webp)$/i;
let files = {}; // kode -> file name

function slug(x) { return String(x || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

// reads the logo folder; reg is kompetisi.yml
function init(dir, reg) {
  files = {};
  const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => EXT.test(f)) : [];
  const byBase = {};
  have.forEach((f) => { byBase[slug(f.replace(EXT, ''))] = f; });
  (reg || []).forEach((c) => {
    const f = (c.logo && have.includes(c.logo) && c.logo) || byBase[slug(c.kode)];
    if (f) files[c.kode] = f;
  });
  // a file for a competition not (yet) in kompetisi.yml still works by its name
  Object.keys(byBase).forEach((b) => { if (!Object.values(files).includes(byBase[b])) files[b.toUpperCase()] = files[b.toUpperCase()] || byBase[b]; });
  return files;
}
function copy(dir, out) {
  if (!fs.existsSync(dir)) return;
  fs.mkdirSync(out, { recursive: true });
  Object.values(files).forEach((f) => fs.copyFileSync(path.join(dir, f), path.join(out, f)));
}
function fileOf(kode) { return kode ? files[kode] || files[String(kode).toUpperCase()] || null : null; }
// short text for the monogram: "OSN-P SMA" -> "OSN", "IWYMIC" -> "IWYMIC"
function monogram(kode) {
  const w = String(kode || '?').split(/[\s\-_/]+/)[0];
  return w.length > 6 ? w.slice(0, 6) : w;
}
// cls: extra classes (komp-logo-sm, komp-logo-lg)
function html(kode, rel, cls = '') {
  if (!kode) return '';
  const f = fileOf(kode);
  if (f) return `<img class="komp-logo ${cls}" src="${rel}assets/logo/${e(f)}" alt="Logo ${e(kode)}" loading="lazy">`;
  return `<span class="komp-logo mono ${cls}" title="${e(kode)}" aria-hidden="true">${e(monogram(kode))}</span>`;
}

module.exports = { init, copy, html, fileOf, monogram, all: () => ({ ...files }) };

// Adds the version of every local stylesheet and script to its address in a page
// (site.css -> site.css?v=1a2b3c4d5e). GitHub Pages lets a browser keep files for 10 minutes and
// browsers may keep them longer. Without a version, a page from a new deploy can be shown with
// the stylesheet of the old one. The version is a hash of the content, so a file that did not
// change keeps its address and stays in the cache.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const TAG = /(<(?:script|link)\b[^>]*?\s(?:src|href)=")([^"?#:]+\.(?:css|js))(")/g;

// dist: the folder of the built site; missing(file): called for an address without a file
function versi(dist, missing = () => {}) {
  const known = new Map();
  const hash = (file) => {
    if (!known.has(file)) known.set(file, fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 10) : '');
    return known.get(file);
  };
  // rel: address of the page inside the site, e.g. bank/index.html
  return (html, rel) => html.replace(TAG, (all, a, url, z) => {
    const v = hash(path.resolve(dist, path.dirname(rel), url));
    if (!v) { missing(`${rel}: ${url}`); return all; }
    return `${a}${url}?v=${v}${z}`;
  });
}

module.exports = versi;

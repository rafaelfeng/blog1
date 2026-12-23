// The row of drop-down buttons under a problem (hints, solution, ...). Everything starts closed;
// app.js opens and closes the panels, and opens one at once when the address ends in its id (#solusi).
'use strict';

const { escapeHtml: e } = require('./tex');

const PANAH = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// daftar: [{ id, label, isi, anggota }] (empty entries are left out); anggota: stays away until
// soal-saya.js finds a member. catatan: a line of text after the buttons.
function laci(daftar, catatan = '') {
  const ada = daftar.filter(Boolean);
  return `<div class="laci">
        <div class="laci-baris">${ada.map((x) => `<button type="button" class="laci-tombol" data-laci="${x.id}" aria-expanded="false" aria-controls="${x.id}"${x.anggota ? ' data-laci-anggota hidden' : ''}>${e(x.label)} ${PANAH}</button>`).join('')}${catatan ? `<p class="laci-catatan">${e(catatan)}</p>` : ''}</div>
        ${ada.map((x) => `<section class="laci-isi" id="${x.id}" aria-label="${e(x.label)}" hidden>${x.isi}</section>`).join('\n        ')}
      </div>`;
}

module.exports = { laci };

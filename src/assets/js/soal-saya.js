// The member's own part of the problem bank: on a problem page the bookmark, "how did it go" and
// the private note (scripts/lib/belajar-templates.js); in lists a bookmark on every row.
// Rows arrive while the reader scrolls, so new ones are watched for.
(function () {
  'use strict';
  var B = window.PBBelajar, ROOT = document.body.getAttribute('data-root') || '';
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  var IKON = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 2.75h10v14.5l-5-3.6-5 3.6z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>';

  function lukisSimpan(t) {
    var ada = !!(B && B.soal(t.getAttribute('data-simpan')).b);
    t.setAttribute('aria-pressed', String(ada));
    $('span', t).textContent = ada ? 'Tersimpan' : t.classList.contains('kecil') ? 'Simpan' : 'Simpan soal';
    t.hidden = false;
  }
  function pasang(baris) {
    if ($('[data-simpan]', baris)) return;
    var pid = baris.getAttribute('data-pid'), ke = $('.ps-row-side', baris) || $('.ps-item-head', baris);
    if (!pid) { // a row of bank/index.html: the id is in its address
      var m = /(?:^|\/)([a-z0-9-]+)\/index\.html/.exec(($('.ps-row-n', baris) || document.body).getAttribute('href') || '');
      pid = m && 'bank-' + m[1];
    }
    if (!pid || !ke) return;
    var t = document.createElement('button');
    t.type = 'button'; t.className = 'bj-simpan kecil'; t.setAttribute('data-simpan', pid);
    t.innerHTML = IKON + '<span></span>';
    ke.appendChild(t);
    lukisSimpan(t);
  }
  function semua(r) { $all('.ps-row, .ps-item', r).forEach(pasang); }

  if (B) {
    semua(document);
    $all('[data-bank-list], [data-lt-items]').forEach(function (l) { new MutationObserver(function () { semua(l); }).observe(l, { childList: true }); });
  }
  $all('.bj-simpan').forEach(lukisSimpan);
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest && ev.target.closest('[data-simpan]');
    if (!t) return;
    if (!B) { location.href = ROOT + 'daftar.html?next=' + encodeURIComponent(location.pathname + location.search); return; }
    var id = t.getAttribute('data-simpan');
    B.tandai(id, !B.soal(id).b);
  });

  var panel = $('[data-soal-saya]');
  function lukis() {
    $all('.bj-simpan').forEach(lukisSimpan);
    if (!panel || !B) return;
    var id = panel.getAttribute('data-soal-saya'), s = B.soal(id), c = $('[data-catatan]', panel);
    $all('[data-rasa]', panel).forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-rasa')) === s.r)); });
    // a note written on another device must arrive before this box can replace it
    c.readOnly = !B.siap() && !/^(luring|lama)$/.test(B.status());
    $('[data-rasa-ket]', panel).textContent = s.r === 1 ? 'Dicatat. Soal ini muncul lagi di dasbormu mulai besok.' : s.r ? 'Dicatat sebagai selesai.' : s.d ? 'Sudah ditandai selesai. Pilih hasilnya supaya saran soalmu lebih tepat.' : 'Pilihanmu menentukan saran soal di dasbor.';
    if (document.activeElement !== c && !c.dataset.kotor) c.value = s.c || '';
  }
  if (panel && B) {
    var pid = panel.getAttribute('data-soal-saya'), catatan = $('[data-catatan]', panel), ket = $('[data-catatan-ket]', panel), timer;
    panel.hidden = false;
    var tombol = $('[data-laci-anggota]');
    if (tombol) tombol.hidden = false;
    // one way to mark a problem, not two
    var lama = $('[data-mark-done]');
    if (lama) lama.parentNode.hidden = true;
    $all('[data-rasa]', panel).forEach(function (b) {
      b.addEventListener('click', function () { var n = Number(b.getAttribute('data-rasa')); B.nilai(pid, B.soal(pid).r === n ? 0 : n); });
    });
    var catat = function () {
      clearTimeout(timer);
      if (!catatan.dataset.kotor) return;
      delete catatan.dataset.kotor;
      B.catat(pid, catatan.value);
      ket.textContent = 'Catatan tersimpan. Hanya kamu yang bisa melihatnya.';
    };
    catatan.addEventListener('input', function () { catatan.dataset.kotor = 1; ket.textContent = 'Menyimpan…'; clearTimeout(timer); timer = setTimeout(catat, 900); });
    catatan.addEventListener('blur', catat);
    // before belajar.js sends what is left
    window.addEventListener('pagehide', catat, true);
  }
  lukis();
  document.addEventListener('pb-belajar', lukis);
})();

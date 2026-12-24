// The figure of the front page: a circle with points A, B and C that can be moved. The angle
// at C is always half of the arc AB on the other side, whatever the reader does.
// The build draws the first position with the same code (scripts/lib/platform-templates.js),
// so the figure is complete without a script; in the browser this file makes it move.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.pasang(document.querySelector('[data-sudut]'));
})(this, function () {
  'use strict';
  var O = { x: 230, y: 214 }, R = 160;
  var AWAL = { A: 208, B: 332, C: 112 };

  function mod(x) { return ((x % 360) + 360) % 360; }
  function di(deg, r) { var t = deg * Math.PI / 180; return { x: O.x + r * Math.cos(t), y: O.y - r * Math.sin(t) }; }
  function n(x) { return Math.round(x * 100) / 100; }
  function p(q) { return n(q.x) + ' ' + n(q.y); }
  function derajat(x) { return String(Math.round(x * 10) / 10).replace('.', ',') + '°'; }

  // the arc AB that does not contain C: { mulai, besar } in degrees, counterclockwise
  function busur(s) {
    var d = mod(s.B - s.A);
    return mod(s.C - s.A) < d ? { mulai: s.B, besar: 360 - d } : { mulai: s.A, besar: d };
  }
  // a small arc around point q, from direction a over w degrees
  function lengkung(q, r, a, w) {
    var f = function (t) { t = t * Math.PI / 180; return { x: q.x + r * Math.cos(t), y: q.y - r * Math.sin(t) }; };
    return 'M' + p(f(a)) + 'A' + r + ' ' + r + ' 0 ' + (w > 180 ? 1 : 0) + ' 0 ' + p(f(a + w));
  }
  function arah(dari, ke) { return mod(Math.atan2(dari.y - ke.y, ke.x - dari.x) * 180 / Math.PI); }

  // everything that depends on the position of the points
  function gambar(s) {
    var A = di(s.A, R), B = di(s.B, R), C = di(s.C, R), b = busur(s), pusat = b.besar, keliling = pusat / 2;
    var ca = arah(C, A), cb = arah(C, B), mulai = mod(cb - ca) <= 180 ? ca : cb;
    var tengahC = (mulai + keliling) - keliling / 2, tengahO = b.mulai + pusat / 2;
    var labelC = { x: C.x + 60 * Math.cos(tengahC * Math.PI / 180), y: C.y - 60 * Math.sin(tengahC * Math.PI / 180) };
    var labelO = di(tengahO, 50);
    var teks = pusat === 180
      ? 'AB melalui pusat lingkaran, jadi sudut di C siku-siku.'
      : mod(s.B - s.A) === pusat
        ? 'Di mana pun C pada busur ini, sudutnya tetap ' + derajat(keliling) + ': setengah dari sudut pusat.'
        : 'C pindah ke busur seberang, sudutnya menjadi ' + derajat(keliling) + '. Dengan sudut semula jumlahnya 180°.';
    return {
      titik: { A: A, B: B, C: C },
      label: { A: di(s.A, R + 26), B: di(s.B, R + 26), C: di(s.C, R + 26), c: labelC, o: labelO },
      segitiga: 'M' + p(A) + 'L' + p(C) + 'L' + p(B) + 'Z',
      jari: 'M' + p(A) + 'L' + p(O) + 'L' + p(B),
      busur: lengkung(O, R, b.mulai, pusat),
      sudutC: lengkung(C, 34, mulai, keliling),
      juring: 'M' + p(C) + 'L' + lengkung(C, 88, mulai, keliling).slice(1) + 'Z', // the angle, marked with a highlighter
      sudutO: lengkung(O, 24, b.mulai, pusat),
      keliling: derajat(keliling), pusat: derajat(pusat), teks: teks,
    };
  }

  // sebelum: something between the drawing and its explanation
  function html(sebelum) {
    var g = gambar(AWAL);
    var t = function (k, q, isi, cls) { return '<text fill="currentColor" stroke="none" text-anchor="middle" data-l="' + k + '" class="' + cls + '" x="' + n(q.x) + '" y="' + n(q.y) + '">' + isi + '</text>'; };
    var titik = function (k) {
      return '<g class="sdt-titik" data-titik="' + k + '" tabindex="0" role="slider" aria-label="Titik ' + k + ' pada lingkaran" aria-valuemin="0" aria-valuemax="359" aria-valuenow="' + AWAL[k] + '" aria-valuetext="' + AWAL[k] + ' derajat" transform="translate(' + p(g.titik[k]) + ')"><circle r="26" fill="transparent" stroke="none" class="sdt-sentuh"/><circle r="9" class="sdt-bulat"/></g>';
    };
    return '<figure class="sdt" data-sudut>' +
      '<svg viewBox="0 0 460 396" fill="none" stroke="currentColor" role="group" aria-label="Lingkaran dengan sudut keliling ACB dan sudut pusat AOB">' +
      '<circle class="sdt-lingkaran" cx="' + O.x + '" cy="' + O.y + '" r="' + R + '"/>' +
      '<path class="sdt-juring" data-d="juring" d="' + g.juring + '"/><path class="sdt-busur" data-d="busur" d="' + g.busur + '"/><path class="sdt-jari" data-d="jari" d="' + g.jari + '"/>' +
      '<path class="sdt-segitiga" data-d="segitiga" d="' + g.segitiga + '"/>' +
      '<path class="sdt-sudut" data-d="sudutC" d="' + g.sudutC + '"/><path class="sdt-sudut" data-d="sudutO" d="' + g.sudutO + '"/>' +
      '<circle class="sdt-pusat" cx="' + O.x + '" cy="' + O.y + '" r="4"/>' +
      t('c', g.label.c, g.keliling, 'sdt-nilai') + t('o', g.label.o, g.pusat, 'sdt-nilai sdt-kecil') +
      ['A', 'B', 'C'].map(function (k) { return t(k, g.label[k], k, 'sdt-huruf'); }).join('') +
      ['A', 'B', 'C'].map(titik).join('') +
      '</svg>' + (sebelum || '') + '<figcaption><strong>Geser titik C.</strong> <span data-teks>' + g.teks + '</span></figcaption></figure>';
  }

  function pasang(el) {
    if (!el) return;
    var svg = el.querySelector('svg'), teks = el.querySelector('[data-teks]');
    var s = { A: AWAL.A, B: AWAL.B, C: AWAL.C }, jalan = 0;
    function lukis() {
      var g = gambar(s);
      ['juring', 'busur', 'jari', 'segitiga', 'sudutC', 'sudutO'].forEach(function (k) { svg.querySelector('[data-d="' + k + '"]').setAttribute('d', g[k]); });
      ['A', 'B', 'C', 'c', 'o'].forEach(function (k) { var x = svg.querySelector('[data-l="' + k + '"]'); x.setAttribute('x', n(g.label[k].x)); x.setAttribute('y', n(g.label[k].y)); });
      svg.querySelector('[data-l="c"]').textContent = g.keliling;
      svg.querySelector('[data-l="o"]').textContent = g.pusat;
      ['A', 'B', 'C'].forEach(function (k) {
        var x = svg.querySelector('[data-titik="' + k + '"]');
        x.setAttribute('transform', 'translate(' + p(g.titik[k]) + ')');
        x.setAttribute('aria-valuenow', Math.round(s[k]) % 360);
        x.setAttribute('aria-valuetext', Math.round(s[k]) % 360 + ' derajat, sudut di C ' + g.keliling);
      });
      if (teks.textContent !== g.teks) teks.textContent = g.teks;
    }
    // points keep a distance of 12 degrees; A and B move in steps of 2, so angles stay whole
    function taruh(k, deg) {
      deg = mod(k === 'C' ? deg : Math.round(deg / 2) * 2);
      var bebas = ['A', 'B', 'C'].every(function (j) { var d = mod(deg - s[j]); return j === k || Math.min(d, 360 - d) >= 12; });
      if (bebas) { s[k] = deg; lukis(); }
      return bebas;
    }
    el.querySelectorAll('[data-titik]').forEach(function (t) {
      var k = t.getAttribute('data-titik'), pegang = false;
      t.addEventListener('pointerdown', function (ev) { cancelAnimationFrame(jalan); pegang = true; t.setPointerCapture(ev.pointerId); t.classList.add('on'); });
      t.addEventListener('pointermove', function (ev) {
        if (!pegang) return;
        var m = svg.getScreenCTM().inverse(), x = m.a * ev.clientX + m.e, y = m.d * ev.clientY + m.f;
        taruh(k, Math.atan2(O.y - y, x - O.x) * 180 / Math.PI);
      });
      ['pointerup', 'pointercancel'].forEach(function (e) { t.addEventListener(e, function () { pegang = false; t.classList.remove('on'); }); });
      t.addEventListener('keydown', function (ev) {
        var d = { ArrowLeft: 4, ArrowUp: 4, ArrowRight: -4, ArrowDown: -4 }[ev.key];
        if (d) { ev.preventDefault(); cancelAnimationFrame(jalan); for (var i = 1; i < 20 && !taruh(k, s[k] + i * d); i++); } // steps over the other points
      });
    });
    // one short movement of C on arrival shows that the figure can be moved
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      var t0 = 0, dari = 40, ke = AWAL.C;
      s.C = dari; lukis();
      var langkah = function (now) {
        t0 = t0 || now + 350;
        var u = Math.max(0, Math.min(1, (now - t0) / 1500));
        s.C = dari + (ke - dari) * (1 - Math.pow(1 - u, 3));
        lukis();
        if (u < 1) jalan = requestAnimationFrame(langkah);
      };
      jalan = requestAnimationFrame(langkah);
    }
  }
  return { gambar: gambar, html: html, pasang: pasang, AWAL: AWAL };
});

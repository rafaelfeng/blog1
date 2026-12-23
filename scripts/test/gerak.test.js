// Movement: counting up ends on exactly the number that was on the page.
const test = require('node:test');
const assert = require('node:assert');
const G = require('../../src/assets/js/gerak');

test('counter: ends on the printed number, never passes it, never gets longer', () => {
  for (const [n, teks] of [[5406, '5.406'], [271, '271'], [16, '16'], [1234567, '1.234.567']]) {
    assert.equal(G.langkah(n, 1), teks);
    assert.equal(G.langkah(n, 7), teks); // a late frame
    assert.equal(G.langkah(n, 0), '0');
    let lalu = 0;
    for (let u = 0; u <= 1; u += 0.05) {
      const x = Number(G.langkah(n, u).replace(/\./g, ''));
      assert.ok(x >= lalu && x <= n);
      assert.ok(G.langkah(n, u).length <= teks.length);
      lalu = x;
    }
  }
});

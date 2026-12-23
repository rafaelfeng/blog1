// The figure of the front page: the angle at C is half of the arc across from it, always.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../../src/assets/js/sudut-keliling');

const ukur = (A, C, B) => {
  const u = [A.x - C.x, A.y - C.y], v = [B.x - C.x, B.y - C.y];
  return Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))) * 180 / Math.PI;
};

test('the angle written at C is the angle that is drawn, on both arcs', () => {
  for (const [A, B] of [[208, 332], [10, 200], [90, 270], [300, 40]]) {
    for (let C = 1; C < 360; C += 7) {
      if ([A, B].some((x) => Math.min(Math.abs(C - x), 360 - Math.abs(C - x)) < 12)) continue;
      const g = S.gambar({ A, B, C });
      const nilai = (t) => Number(t.replace('°', '').replace(',', '.'));
      assert.ok(Math.abs(ukur(g.titik.A, g.titik.C, g.titik.B) - nilai(g.keliling)) < 0.06, `${A} ${B} ${C}`);
      assert.strictEqual(nilai(g.pusat), 2 * nilai(g.keliling));
    }
  }
});

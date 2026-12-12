// Hình học dựng bằng code: pháp tuyến hỏng (NaN, bằng 0) hay chỉ số vượt mảng thì máy tính thường bỏ qua,
// nhưng GPU điện thoại vẽ thành mảng đen kèm đốm trắng chói qua bloom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundNozzle, flatNozzle, polygonNozzle, missileGeo } from '../src/gfx/shapes.js';

function checkGeo(name, g) {
  const pos = g.attributes.position;
  if (g.index) {
    for (const i of g.index.array) assert.ok(i < pos.count, `${name}: chỉ số ${i} vượt số đỉnh ${pos.count}`);
  }
  for (let i = 0; i < pos.count * 3; i++) assert.ok(Number.isFinite(pos.array[i]), `${name}: toạ độ đỉnh không hợp lệ`);
  const n = g.attributes.normal;
  assert.ok(n, `${name}: thiếu pháp tuyến`);
  for (let i = 0; i < n.count; i++) {
    const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i));
    assert.ok(l > 0.5, `${name}: pháp tuyến đỉnh ${i} dài ${l}`);
  }
}

test('vòi phụt và tên lửa: pháp tuyến hợp lệ, chỉ số không vượt mảng', () => {
  const sets = {
    round: roundNozzle(1.4, -0.5, 8.75, 0.62, 1.0, 18),
    flat: flatNozzle(0.75, 0, 8.85, 0.56, 0.34, 0.8),
    poly: polygonNozzle(1.4, -0.35, 8.55, 0.86, 0.42, 1.85, true),
    polyPlain: polygonNozzle(1, 0, 8, 0.7, 0.4, 1.2, false),
  };
  for (const [kind, parts] of Object.entries(sets)) {
    for (const [k, g] of Object.entries(parts)) if (g?.attributes) checkGeo(`${kind}.${k}`, g);
  }
  checkGeo('missile', missileGeo());
});

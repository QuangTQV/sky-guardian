import { test } from 'node:test';
import assert from 'node:assert/strict';

// input.js đọc localStorage/screen khi tạo đối tượng; các hàm thuần thì không, nhưng import cần có localStorage.
globalThis.localStorage ??= { getItem: () => null, setItem: () => {} };
const { screenGravity, tiltAngles } = await import('../src/input.js');

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('cầm dọc thẳng đứng: trọng lực hướng xuống mép dưới màn hình', () => {
  const s = screenGravity(90, 0, 0);
  assert.ok(near(s.y, -1) && near(s.x, 0));
});

test('cầm ngang (màn hình xoay 90°) thẳng đứng: trọng lực vẫn hướng xuống mép dưới màn hình', () => {
  // Máy xoay ngược chiều kim đồng hồ: mép trái của máy chĩa xuống đất (gamma = -90).
  const s = screenGravity(0, -90, 90);
  assert.ok(near(s.y, -1, 1e-9), JSON.stringify(s));
  assert.ok(near(s.x, 0, 1e-9));
});

test('cầm ngang, xoay như vô lăng sang phải thì roll dương', () => {
  // Từ tư thế cầm ngang ngửa 45°, xoay theo chiều kim đồng hồ quanh trục vuông góc màn hình.
  const flat = tiltAngles(0, -45, 90);
  assert.ok(near(flat.roll, 0, 1e-6));
  // Cầm ngang thì mép trên của máy nằm bên trái màn hình. Xoay vô lăng sang phải = mép trái màn hình
  // (mép trên của máy) nhấc lên = beta dương.
  const turned = tiltAngles(20, -45, 90);
  assert.ok(turned.roll > 10, JSON.stringify(turned));
});

test('kéo mép trên màn hình về phía mình (màn hình dựng đứng hơn) làm pitch giảm', () => {
  const laidBack = tiltAngles(0, -45, 90);
  const upright = tiltAngles(0, -75, 90);
  assert.ok(upright.pitch < laidBack.pitch);
});

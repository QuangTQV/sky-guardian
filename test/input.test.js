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

test('màn hình xoay sau khi lấy tư thế giữa: lấy lại tư thế giữa, không tự lái lệch', async () => {
  const handlers = {};
  const prev = { window: globalThis.window, screen: globalThis.screen };
  globalThis.window = { addEventListener: (n, f) => (handlers[n] = f) };
  globalThis.screen = { orientation: { angle: 0 } };
  try {
    const { createInput } = await import('../src/input.js?rot');
    const input = createInput();
    input.setGyro(true);
    const feed = (beta, gamma, n = 6) => { for (let i = 0; i < n; i++) handlers.deviceorientation({ beta, gamma }); };
    // cầm ngang ngửa 45° nhưng trình duyệt còn báo màn hình dọc (đang xoay / đang vào toàn màn hình)
    input.calibrate();
    feed(0, -45);
    // màn hình đã xoay ngang xong, máy vẫn cầm y nguyên: không được lái
    screen.orientation.angle = 90;
    feed(0, -45);
    input.poll(1 / 60);
    assert.ok(Math.abs(input.state.stickX) < 0.05 && Math.abs(input.state.stickY) < 0.05, JSON.stringify(input.state));
    // xoay vô lăng sang phải thì rẽ phải
    feed(20, -45);
    input.poll(1 / 60);
    assert.ok(input.state.stickX > 0.3, JSON.stringify(input.state));
  } finally {
    globalThis.window = prev.window;
    globalThis.screen = prev.screen;
  }
});

test('xoay vô lăng không làm đổi góc lên xuống, và góc rẽ đúng bằng góc xoay', () => {
  // cầm ngang (màn hình xoay 90°), ngửa 45°; tìm beta/gamma cho từng góc xoay vô lăng bằng cách quét
  const find = (phi) => {
    let best = null;
    for (let b = -60; b <= 60; b += 0.25) for (let g = -89; g <= -1; g += 0.25) {
      const s = screenGravity(b, g, 90);
      const th = Math.PI / 4, p = (phi * Math.PI) / 180;
      const e = Math.hypot(s.x - Math.sin(p) * Math.cos(th), s.y + Math.cos(p) * Math.cos(th), s.z + Math.sin(th));
      if (!best || e < best.e) best = { b, g, e };
    }
    return tiltAngles(best.b, best.g, 90);
  };
  const straight = find(0);
  const turned = find(40);
  assert.ok(Math.abs(turned.pitch - straight.pitch) < 1.5, `${turned.pitch} vs ${straight.pitch}`);
  assert.ok(Math.abs(turned.roll - 40) < 1.5, String(turned.roll));
});

test('con quay lên xuống: đợi tay yên mới lấy tư thế giữa, đẩy ra xa thì chúi, về giữa thì bay ngang, giữ nghiêng thì giữ lệnh', async () => {
  const handlers = {};
  const prev = { window: globalThis.window, screen: globalThis.screen };
  globalThis.window = { addEventListener: (n, f) => (handlers[n] = f) };
  globalThis.screen = { orientation: { angle: 90 } };
  try {
    const { createInput } = await import('../src/input.js?pitch');
    const input = createInput();
    input.setGyro(true);
    let t = 0;
    const feed = (gamma, n = 1) => { for (let i = 0; i < n; i++) handlers.deviceorientation({ beta: 0, gamma, timeStamp: (t += 16) }); };
    input.calibrate();
    // tay vừa chạm nút BAY còn đang đưa máy về tư thế chơi: chưa lấy giữa
    for (let g = -80; g <= -50; g += 5) feed(g);
    input.poll(1 / 60);
    assert.equal(input.state.tiltPitch, null);
    feed(-45, 10);
    input.poll(1 / 60);
    assert.ok(Math.abs(input.state.tiltPitch) < 0.01, JSON.stringify(input.state));
    // đẩy mép trên ra xa (màn hình ngửa thêm 15°) thì chúi mũi
    feed(-30, 6);
    input.poll(1 / 60);
    assert.ok(input.state.tiltPitch < -0.3, JSON.stringify(input.state));
    // kéo về phía mình thì ngóc
    feed(-60, 6);
    input.poll(1 / 60);
    assert.ok(input.state.tiltPitch > 0.3, JSON.stringify(input.state));
    // giữ nghiêng nhẹ 8° suốt ~20 s: máy bay giữ lệnh, không tự trôi về ngang
    feed(-37, 20);
    input.poll(1 / 60);
    const held = input.state.tiltPitch;
    assert.ok(held < -0.15, JSON.stringify(input.state));
    feed(-37, 1250);
    input.poll(1 / 60);
    assert.ok(Math.abs(input.state.tiltPitch - held) < 0.01, JSON.stringify(input.state));
  } finally {
    globalThis.window = prev.window;
    globalThis.screen = prev.screen;
  }
});

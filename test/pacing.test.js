import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPacer } from '../src/pacing.js';

/** Giả lập màn hình hz trong `sec` giây; trả số khung được vẽ mỗi giây ở giây cuối. */
function run(hz, cap, sec = 4) {
  const p = createPacer();
  p.cap = cap;
  let drawn = 0;
  for (let i = 0; i < hz * sec; i++) {
    const now = (i * 1000) / hz;
    if (p.tick(now) && now >= (sec - 1) * 1000) drawn++;
  }
  return { drawn, p };
}

test('không giới hạn: vẽ mọi khung theo màn hình', () => {
  assert.equal(run(120, 0).drawn, 120);
  assert.equal(run(240, 0).p.hz, 240);
});

test('giới hạn thấp hơn màn hình thì vẽ gần đúng mức chọn', () => {
  for (const [hz, cap] of [[240, 90], [144, 120], [240, 185], [120, 60], [165, 144]]) {
    const { drawn } = run(hz, cap);
    assert.ok(Math.abs(drawn - cap) <= 3, `${hz} Hz, giới hạn ${cap}: vẽ ${drawn}`);
  }
});

test('mức chọn cao hơn màn hình: vẽ mọi khung, mục tiêu bằng tần số quét', () => {
  const { drawn, p } = run(120, 185);
  assert.equal(drawn, 120);
  assert.equal(p.target(), 120);
  assert.equal(run(240, 185).p.target(), 185);
  assert.equal(run(144, 0).p.target(), 60);
});

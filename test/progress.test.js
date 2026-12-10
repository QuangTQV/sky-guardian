import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTRACTS, REWARD, applyRun, contractsFor } from '../src/contracts.js';

test('nhiệm vụ ngày: cố định theo ngày, đủ ba mức khó', () => {
  const a = contractsFor('2026-12-10');
  assert.deepEqual(a, contractsFor('2026-12-10'));
  assert.deepEqual(a.map((c) => c.tier), [0, 1, 2]);
  const days = new Set();
  for (let d = 1; d <= 28; d++) days.add(contractsFor(`2026-02-${String(d).padStart(2, '0')}`).map((c) => c.id).join());
  assert.ok(days.size > 5, 'các ngày khác nhau có bộ nhiệm vụ khác nhau');
  for (const c of CONTRACTS) assert.ok(c.n > 0 && c.text.includes('{n}'));
});

test('nhiệm vụ ngày: cộng dồn qua các ván, chỉ thưởng một lần, sang ngày mới thì làm lại', () => {
  const day = '2026-12-10';
  const [easy] = contractsFor(day);
  const half = { [easy.stat]: easy.max ? easy.n : Math.ceil(easy.n / 2) };
  let r = applyRun(null, day, half);
  if (!easy.max) {
    assert.equal(r.finished.length, 0);
    r = applyRun(r.state, day, half);
  }
  assert.ok(r.finished.some((c) => c.id === easy.id));
  assert.ok(r.xp >= REWARD[0]);
  const again = applyRun(r.state, day, { [easy.stat]: 999 });
  assert.ok(!again.finished.some((c) => c.id === easy.id), 'không thưởng lại');
  const next = applyRun(r.state, '2026-12-11', {});
  assert.deepEqual(next.state.done, []);
});

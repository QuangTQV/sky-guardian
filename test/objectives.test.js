import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE_POS, clockTo, objectives } from '../src/objectives.js';

const game = (mission, enemies, extra = {}) => ({
  mission,
  player: { pos: { x: 0, y: 500, z: 0 }, yaw: 0 },
  enemies: enemies.map((e, i) => ({ hp: 10, id: i, ...e })),
  allies: [],
  base: { hp: 100, max: 100 },
  op: null,
  ...extra,
});

test('chế áp phòng không: phá radar trước, xong radar thì tới bệ tên lửa gần nhất', () => {
  const g = game('sead', [{ kind: 'sam', pos: { x: 0, z: -3000 } }, { kind: 'radar', pos: { x: 0, z: -5000 } }, { kind: 'sam', pos: { x: 0, z: -1000 } }]);
  let o = objectives(g);
  assert.equal(o.primary.kind, 'radar');
  assert.equal(o.lines[0].done, false);
  g.enemies[1].hp = 0;
  o = objectives(g);
  assert.equal(o.primary.pos.z, -1000);
  assert.equal(o.lines[0].done, true);
  assert.equal(o.lines[1].params.n, 2);
});

test('đánh chặn: mục tiêu chính là oanh tạc cơ gần căn cứ nhất, căn cứ nằm trong danh sách cần bảo vệ', () => {
  const g = game('intercept', [{ kind: 'bomber', pos: { x: 6000, z: 0 } }, { kind: 'bomber', pos: { x: 2000, z: 0 } }, { kind: 'fighter', pos: { x: 100, z: 0 } }]);
  const o = objectives(g);
  assert.equal(o.primary.pos.x, 2000);
  assert.deepEqual(o.protect.map((x) => x.label), ['CĂN CỨ']);
  assert.equal(o.protect[0].pos, BASE_POS);
  assert.ok(o.lines.some((l) => l.kind === 'protect'));
});

test('không chiến: mục tiêu chính là địch gần nhất; căn cứ chỉ cần bảo vệ khi đang bị đánh', () => {
  const g = game('dogfight', [{ kind: 'fighter', pos: { x: 0, z: -4000 } }, { kind: 'drone', pos: { x: 0, z: -900 } }]);
  assert.equal(objectives(g).primary.kind, 'drone');
  assert.equal(objectives(g).protect.length, 0);
  g.base.hp = 60;
  assert.equal(objectives(g).protect.length, 1);
});

test('hướng đồng hồ: phía trước là 12 giờ, bên phải 3 giờ, phía sau 6 giờ, bên trái 9 giờ', () => {
  const p = { pos: { x: 0, z: 0 }, yaw: 0 };
  assert.equal(clockTo(p, { x: 0, z: -100 }).clock, 12);
  assert.equal(clockTo(p, { x: 100, z: 0 }).clock, 3);
  assert.equal(clockTo(p, { x: 0, z: 100 }).clock, 6);
  assert.equal(clockTo(p, { x: -100, z: 0 }).clock, 9);
  assert.equal(clockTo({ pos: { x: 0, z: 0 }, yaw: Math.PI / 2 }, { x: 100, z: 0 }).clock, 12);
  assert.equal(Math.round(clockTo(p, { x: 300, z: -400 }).d), 500);
});

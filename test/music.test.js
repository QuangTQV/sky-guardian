import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intensityOf, layerLevels } from '../src/music.js';

const P = { pos: { x: 0, y: 500, z: 0 }, hp: 100, maxHp: 100 };
const enemy = (x, extra = {}) => ({ hp: 10, pos: { x, y: 500, z: 0 }, ...extra });

test('độ căng tăng theo tình huống', () => {
  assert.equal(intensityOf(null), 0);
  const calm = intensityOf({ player: P, enemies: [], warn: {} });
  const far = intensityOf({ player: P, enemies: [enemy(8000)], warn: {} });
  const near = intensityOf({ player: P, enemies: [enemy(800), enemy(900)], warn: {} });
  const hot = intensityOf({ player: P, enemies: [enemy(800, { ace: true })], warn: { missile: true } });
  assert.ok(calm < far && far < near && near < hot, `${calm} ${far} ${near} ${hot}`);
  assert.ok(hot <= 1);
});

test('lớp nhạc bật dần: nền → bass → trống → arpeggio', () => {
  const a = layerLevels(0.2);
  assert.ok(a.pad > 0.5 && a.bass === 0 && a.drums === 0 && a.arp === 0);
  const b = layerLevels(0.5);
  assert.ok(b.bass > 0.9 && b.drums > 0 && b.arp === 0);
  const c = layerLevels(1);
  assert.ok(c.drums === 1 && c.arp === 1);
  assert.equal(layerLevels(1, true).drums, 0);
});

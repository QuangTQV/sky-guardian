import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS, nextMission, saveStars, starsFor, starText, totalStars } from '../src/campaign.js';
import { createGame, step } from '../src/game.js';

const R = { time: 100, hp: 90, acc: 50, dodges: 4, base: 100, gun: 5, missile: 5, low: 3, ground: 8, lost: 0, hold: 100 };

test('20 nhiệm vụ hai chương, mỗi nhiệm vụ có đợt, mục tiêu và đúng 2 điều kiện sao có chữ mô tả', () => {
  assert.equal(MISSIONS.length, 20);
  for (const m of MISSIONS) {
    assert.ok(m.waves.length >= 1 && m.goals.length >= 1, m.id);
    assert.equal(m.stars.length, 2, m.id);
    for (const s of m.stars) assert.notEqual(starText(s)[0], 'Hoàn thành nhiệm vụ', `${m.id}: ${s.kind}`);
  }
});

test('sao: thua thì 0 sao, thắng mà trượt thử thách thì 1 sao', () => {
  const m = MISSIONS[0];
  assert.deepEqual(starsFor(m, R, true), [true, true, true]);
  assert.deepEqual(starsFor(m, R, false), [false, false, false]);
  assert.deepEqual(starsFor(m, { ...R, time: 999, hp: 10 }, true), [true, false, false]);
});

test('lưu tiến độ giữ số sao cao nhất; nhiệm vụ tiếp là nhiệm vụ đầu chưa xong', () => {
  let p = { stars: {} };
  assert.equal(nextMission(p), 0);
  p = saveStars(p, 'm1', [true, true, false]);
  p = saveStars(p, 'm1', [true, false, false]);
  assert.equal(p.stars.m1, 2);
  assert.equal(totalStars(p), 2);
  assert.equal(nextMission(p), 1);
});

test('chơi nhiệm vụ: hết đợt cuối thì thắng, có kết quả cho tính sao', () => {
  const g = createGame({ plane: 'f16', seed: 3, story: 0, cine: false, perks: false });
  assert.equal(g.landingsOn, false);
  const input = { stickX: 0, stickY: 0, boost: false, fire: false, flare: false };
  for (let wave = 1; wave <= MISSIONS[0].waves.length; wave++) {
    for (let i = 0; i < 400 && g.wave < wave; i++) step(g, input, 0.05);
    assert.equal(g.wave, wave);
    assert.equal(g.enemies.filter((e) => e.kind === 'drone').length, MISSIONS[0].waves[wave - 1].drones);
    for (const e of g.enemies) e.gone = true;
    g.enemies.length = 0;
    step(g, input, 0.05);
  }
  assert.equal(g.over, true);
  assert.equal(g.overReason, 'victory');
  assert.ok(g.story.won && g.story.time > 0);
});

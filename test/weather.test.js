import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SKIES, WEATHER, createWeather, gustAt, pickWeather } from '../src/weather.js';
import { MISSIONS } from '../src/campaign.js';
import { createGame, step } from '../src/game.js';
import { makeRng } from '../src/math.js';
import { hudStyle, hudUnits, machOf } from '../src/hudstyle.js';
import { createCallouts } from '../src/callouts.js';
import { AIRCRAFT } from '../src/aircraft.js';

test('thời tiết ngẫu nhiên: trời quang hay gặp nhất, giông bão hiếm nhất, đủ cả bốn kiểu', () => {
  const r = makeRng(5);
  const n = {};
  for (let i = 0; i < 4000; i++) {
    const k = pickWeather(r);
    n[k] = (n[k] ?? 0) + 1;
  }
  for (const k of Object.keys(WEATHER)) assert.ok(n[k] > 0, k);
  assert.ok(n.clear > n.cloudy && n.cloudy > n.storm);
});

test('nhiệm vụ chiến dịch quyết định bầu trời và thời tiết; preset và weather đều hợp lệ', () => {
  for (const m of MISSIONS) {
    assert.ok(SKIES.includes(m.preset), m.id);
    if (m.weather) assert.ok(WEATHER[m.weather], m.id);
  }
  const storm = MISSIONS.findIndex((m) => m.weather === 'storm');
  const night = MISSIONS.findIndex((m) => m.preset === 'night');
  assert.ok(storm >= 0 && night >= 0);
  assert.equal(createGame({ story: storm, seed: 1 }).weather.kind, 'storm');
  assert.equal(createGame({ story: night, seed: 1 }).weather.sky, 'night');
  assert.equal(createGame({ story: 0, seed: 1 }).weather.kind, 'clear');
});

test('gió giật: trong giới hạn, giông mạnh hơn trời quang, cùng thời điểm thì như nhau', () => {
  const calm = createWeather(makeRng(3), { preset: 'noon', weather: 'clear' });
  const storm = createWeather(makeRng(3), { preset: 'noon', weather: 'storm' });
  let a = 0;
  let b = 0;
  for (let t = 0; t < 60; t += 0.1) {
    const q = gustAt(storm, t);
    for (const v of [q.roll, q.pitch, q.lift]) assert.ok(Math.abs(v) <= 1.0001);
    b += Math.abs(q.roll);
    a += Math.abs(gustAt(calm, t).roll);
  }
  assert.ok(b > a * 4);
  assert.deepEqual(gustAt(storm, 12.3), gustAt(storm, 12.3));
});

test('giông bão xô lệch máy bay và có sét; trời quang thì không có sét', () => {
  const run = (story) => {
    const g = createGame({ story, seed: 9 });
    let bolts = 0;
    let maxBank = 0;
    for (let i = 0; i < 60 * 40; i++) {
      step(g, { stickX: 0, stickY: 0 }, 1 / 60);
      g.player.hp = g.player.maxHp;
      g.player.pos.y = Math.max(g.player.pos.y, 900);
      maxBank = Math.max(maxBank, Math.abs(g.player.bank));
      bolts += g.events.filter((e) => e.type === 'lightning').length;
      g.events.length = 0;
    }
    return { bolts, maxBank };
  };
  const storm = run(MISSIONS.findIndex((m) => m.weather === 'storm'));
  const calm = run(0);
  assert.ok(storm.bolts >= 1);
  assert.equal(calm.bolts, 0);
  assert.ok(storm.maxBank > calm.maxBank);
});

test('thời tiết không làm xê dịch diễn biến trận: cùng seed thì địch xuất hiện như nhau', () => {
  const a = createGame({ seed: 77 });
  const b = createGame({ seed: 77 });
  b.weather = { ...b.weather, gust: 0, lightning: false };
  for (let i = 0; i < 60 * 8; i++) {
    step(a, {}, 1 / 60);
    step(b, {}, 1 / 60);
  }
  assert.deepEqual(a.enemies.map((e) => e.kind), b.enemies.map((e) => e.kind));
});

test('HUD theo máy bay: Mỹ, Pháp dùng knot / feet; Nga, Trung Quốc dùng km/h / mét; F-5E, MiG-21 là kính ngắm quang học', () => {
  for (const id of Object.keys(AIRCRAFT)) assert.ok(hudStyle(id), id);
  assert.equal(hudStyle('f16').units, 'imperial');
  assert.equal(hudStyle('rafale').units, 'imperial');
  assert.equal(hudStyle('su27').units, 'metric');
  assert.equal(hudStyle('j20').units, 'metric');
  assert.equal(hudStyle('f5e').reticle, 'sight');
  assert.equal(hudStyle('mig21').reticle, 'sight');
  assert.ok(hudStyle('f35').hmd);
  const imp = hudUnits(hudStyle('f16'), 100, 1000);
  assert.equal(imp.spd, 194);
  assert.equal(imp.alt, 3280);
  const met = hudUnits(hudStyle('su27'), 100, 1000);
  assert.equal(met.spd, 360);
  assert.equal(met.alt, 1000);
  assert.ok(Math.abs(machOf(340.3, 0) - 1) < 0.001);
  assert.ok(machOf(300, 11000) > 1);
});

test('giọng cảnh báo: "Pull up" khi sắp đâm, "Missile" chỉ khi có quả mới, không nói dồn', () => {
  const c = createCallouts();
  const g = { player: { hp: 100, maxHp: 100 }, missiles: [], warn: { low: false } };
  assert.equal(c.step(g, 0), null);
  g.warn.low = true;
  assert.equal(c.step(g, 1), 'pullUp');
  assert.equal(c.step(g, 1.5), null);
  assert.equal(c.step(g, 3.3), 'pullUp');
  g.warn.low = false;
  g.missiles.push({ enemy: true, target: g.player });
  assert.equal(c.step(g, 4), 'missile');
  assert.equal(c.step(g, 9), null);
  g.missiles.push({ enemy: true, target: g.player });
  assert.equal(c.step(g, 10), 'missile');
  g.player.hp = 20;
  assert.equal(c.step(g, 11), 'warning');
  assert.equal(c.step(g, 30), null);
});

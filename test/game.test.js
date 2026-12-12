import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARENA_R, BONUS, FEATS, MISSION_CYCLE, PERKS, RESUPPLY, choosePerk, continueRun, createGame, fwdOf, slotPos, spawnEnemy, step, waveSpec, featsOf, applyDamage } from '../src/game.js';
import { AIRCRAFT, AIRCRAFT_ORDER } from '../src/aircraft.js';
import { DEG, add, forwardOf, scale, v3, wrapAngle, yawPitchOf, rotateToward, angleBetween } from '../src/math.js';

const idle = { stickX: 0, stickY: 0, boost: false, fire: false, flare: false };

function run(g, seconds, input = idle, dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) step(g, input, dt);
}

/** Game "sạch": không sinh đợt địch tự động. */
function quietGame(plane = 'f16') {
  const g = createGame({ plane, seed: 42 });
  g.nextWaveAt = Infinity;
  return g;
}

/** Đặt một máy bay địch ngay trước mũi người chơi. */
function enemyAhead(g, d, kind = 'drone', props = {}) {
  const p = g.player;
  const pos = add(p.pos, scale(fwdOf(p), d));
  return spawnEnemy(g, kind, { pos, yaw: p.yaw, pitch: 0, ...props });
}

test('toán hướng bay: yaw/pitch ↔ vector', () => {
  const f = forwardOf(30 * DEG, 10 * DEG);
  const back = yawPitchOf(f);
  assert.ok(Math.abs(back.yaw - 30 * DEG) < 1e-9);
  assert.ok(Math.abs(back.pitch - 10 * DEG) < 1e-9);
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9);
  const r = rotateToward(v3(0, 0, -1), v3(1, 0, 0), 10 * DEG);
  assert.ok(Math.abs(angleBetween(r, v3(0, 0, -1)) - 10 * DEG) < 1 * DEG);
});

test('nghiêng cánh sang phải thì máy bay rẽ phải; kéo cần thì lên cao', () => {
  const g = quietGame();
  run(g, 2, { ...idle, stickX: 1 });
  assert.ok(g.player.yaw > 20 * DEG, `yaw ${g.player.yaw}`);
  assert.ok(g.player.bank > 60 * DEG);
  const y0 = g.player.pos.y;
  run(g, 2, { ...idle, stickY: 1 });
  assert.ok(g.player.pos.y > y0 + 50);
});

test('thả cần thì mũi tự về ngang', () => {
  const g = quietGame();
  run(g, 1, { ...idle, stickY: 1 });
  const p0 = g.player.pitch;
  run(g, 4);
  assert.ok(Math.abs(g.player.pitch) < p0 * 0.3);
});

test('tăng tốc làm nhanh hơn và hao bình tăng tốc', () => {
  const g = quietGame();
  const v0 = g.player.speed;
  run(g, 3, { ...idle, boost: true });
  assert.ok(g.player.speed > v0 + 40);
  assert.ok(g.player.boost < 0.6);
});

test('chúi xuống biển là rơi máy bay, hết ván', () => {
  const g = quietGame();
  g.player.pos.y = 100;
  g.player.pitch = -60 * DEG;
  run(g, 3, { ...idle, stickY: -1 });
  assert.equal(g.over, true);
  assert.ok(g.events.some((e) => e.type === 'over'));
});

test('pháo tự bắn và hạ UAV ngay trước mũi', () => {
  const g = quietGame();
  const e = enemyAhead(g, 400);
  run(g, 1.5);
  assert.ok(e.hp <= 0);
  assert.equal(g.kills, 1);
  assert.ok(g.score >= 100);
});

test('khoá mục tiêu sau 1 giây rồi tên lửa dẫn đường bắn hạ tiêm kích', () => {
  const g = quietGame();
  const e = enemyAhead(g, 2000, 'fighter');
  e.stats.turn = 0; // đứng yên hướng, để test chắc chắn
  e.missileCd = 1e9;
  e.gunCd = 1e9;
  run(g, 1.2);
  assert.equal(g.player.lock.locked, true);
  assert.equal(g.player.lock.target, e);
  const before = g.player.missiles;
  // Tránh việc máy bay địch thả mồi nhiệt làm test thất thường.
  g.rng = () => 0.99;
  step(g, { ...idle, fire: true }, 1 / 60);
  assert.equal(g.player.missiles, before - 1);
  run(g, 9);
  assert.ok(e.hp <= 0, `hp ${e.hp}`);
});

test('tên lửa địch bám người chơi; thả mồi nhiệt thì bị đánh lừa', () => {
  const g = quietGame();
  const p = g.player;
  g.missiles.push({ id: 99, enemy: true, pos: add(p.pos, v3(0, 0, 1500)), dir: v3(0, 0, -1), speed: 400, target: p, life: 7 });
  step(g, idle, 1 / 60);
  assert.equal(g.warn.missile, true);
  g.rng = () => 0.1; // mồi nhiệt chắc chắn hiệu quả
  step(g, { ...idle, flare: true }, 1 / 60);
  assert.equal(g.warn.missile, false);
  run(g, 6);
  assert.equal(p.hp, p.maxHp);
});

test('tên lửa địch không bị lừa thì trúng và trừ máu', () => {
  const g = quietGame();
  const p = g.player;
  g.missiles.push({ id: 99, enemy: true, pos: add(p.pos, scale(fwdOf(p), 600)), dir: scale(fwdOf(p), -1), speed: 430, target: p, life: 7 });
  run(g, 3);
  assert.ok(p.hp < p.maxHp);
});

test('bay ra ngoài vùng tác chiến thì tự quay về', () => {
  const g = quietGame();
  g.player.pos = v3(0, 900, -(ARENA_R + 300));
  g.player.yaw = 0; // đang bay ra xa
  run(g, 8);
  assert.ok(Math.hypot(g.player.pos.x, g.player.pos.z) < ARENA_R + 300);
});

test('các đợt: đợt 1 chỉ có UAV, hết địch thì sang đợt mới và nạp lại vũ khí', () => {
  assert.deepEqual(waveSpec(1), { type: 'dogfight', drones: 4, fighters: 0, bombers: 0, escorts: 0, ace: 0, awacs: 0, carrier: 0, destroyers: 0, sams: 0, targets: 0, tanks: 0, arty: 0, escort: null, round: 0 });
  assert.ok(waveSpec(MISSION_CYCLE + 2).fighters >= 3);
  const g = createGame({ plane: 'mig21', seed: 1, perks: false });
  run(g, 2.5);
  assert.equal(g.wave, 1);
  assert.equal(g.enemies.length, 4);
  assert.ok(g.enemies.every((e) => e.kind === 'drone'));
  g.player.missiles = 0;
  for (const e of g.enemies) e.hp = 0;
  run(g, 5);
  assert.equal(g.wave, 2);
  assert.equal(g.player.missiles, AIRCRAFT.mig21.stats.missiles);
  assert.ok(g.enemies.some((e) => e.kind === 'fighter'));
});

test('dữ liệu máy bay đủ thông tin', () => {
  for (const id of AIRCRAFT_ORDER) {
    const a = AIRCRAFT[id];
    assert.ok(a.name && a.origin && a.maker && a.firstFlight && a.facts.length >= 2, id);
    for (const k of ['cruise', 'max', 'turn', 'roll', 'hp', 'missiles']) assert.ok(a.stats[k] > 0, `${id}.${k}`);
    // Chỉ máy bay thật sự không có pháo (J-20) mới được để gun = 0.
    assert.ok(a.noGun ? a.stats.gun === 0 : a.stats.gun > 0, `${id}.gun`);
  }
});

test('tự chơi ngẫu nhiên 3 phút ở đợt cao không lỗi chương trình', () => {
  for (const plane of AIRCRAFT_ORDER) {
    const g = createGame({ plane, seed: 7 });
    g.wave = 4;
    for (let i = 0; i < 60 * 180 && !g.over; i++) {
      const t = i / 60;
      step(g, { stickX: Math.sin(t * 0.7), stickY: Math.sin(t * 0.31) * 0.6 + (g.player.pos.y < 400 ? 1 : 0), boost: Math.sin(t) > 0.6, fire: i % 300 === 0, flare: i % 500 === 0 }, 1 / 60);
      const p = g.player.pos;
      assert.ok(Number.isFinite(p.x + p.y + p.z));
      for (const e of g.enemies) assert.ok(Number.isFinite(e.pos.x + e.pos.y + e.pos.z));
    }
  }
});

test('máy bay tàng hình: địch khó khoá hơn; người chơi tàng hình thì địch phóng tên lửa ở cự ly gần hơn', () => {
  const g = quietGame('f22');
  assert.equal(g.spec.stealth, 1);
  const e = enemyAhead(g, 1000, 'fighter', { stealth: 1 });
  e.stats.turn = 0;
  e.missileCd = 1e9;
  run(g, 1.5);
  assert.equal(g.player.lock.locked, false, 'F-22 địch: 1,5 giây chưa khoá được');
  run(g, 0.7);
  assert.equal(g.player.lock.locked, true);

  // Địch đối diện người chơi ở 2 km: máy bay thường bị phóng tên lửa, máy bay tàng hình thì chưa.
  for (const [plane, expect] of [['f16', true], ['f35', false]]) {
    const h = quietGame(plane);
    h.wave = 4;
    const p = h.player;
    const pos = add(p.pos, scale(fwdOf(p), 2000));
    const foe = spawnEnemy(h, 'fighter', { pos, yaw: p.yaw + Math.PI, missileCd: 0, lockT: 5 });
    foe.stats.turn = 0;
    step(h, idle, 1 / 60);
    assert.equal(h.missiles.some((m) => m.enemy), expect, plane);
  }
});

// ---------- nhiệm vụ và luật chơi mới ----------
import { ACE_NAMES, STREAK_WINDOW } from '../src/game.js';
import { ISLANDS, groundHeight } from '../src/islands.js';

test('các đợt lặp theo vòng: đợt 3 đánh chặn oanh tạc cơ, đợt 8 có át chủ bài', () => {
  assert.equal(waveSpec(3).type, 'intercept');
  assert.ok(waveSpec(3).bombers >= 2);
  assert.equal(waveSpec(8).type, 'ace');
  assert.equal(waveSpec(8).ace, 1);
  assert.ok(waveSpec(MISSION_CYCLE + 3).bombers > waveSpec(3).bombers, 'vòng sau đông hơn');
  const g = createGame({ plane: 'f16', seed: 7 });
  g.wave = 7;
  g.nextWaveAt = 0;
  step(g, idle, 1 / 60);
  const ace = g.enemies.find((e) => e.ace);
  assert.ok(ace && ACE_NAMES.includes(ace.callsign));
  assert.ok(ace.hp > ace.stats.hp, 'trùm máu dày hơn tiêm kích thường');
});

test('oanh tạc cơ lọt tới căn cứ thì căn cứ mất máu, hết máu là thua', () => {
  const g = quietGame();
  g.player.pos = v3(3000, 900, 3000); // ở xa, không can thiệp
  for (let k = 0; k < 3; k++) {
    const b = spawnEnemy(g, 'bomber');
    b.pos = v3(0, 1500, -500 - k * 50);
    b.yaw = Math.PI; // bay về phía căn cứ (+z)
  }
  run(g, 3);
  assert.ok(g.base.hp < 100);
  assert.equal(g.over, true);
  assert.equal(g.overReason, 'base');
});

test('hạ địch liên tiếp thì nhân điểm, quá thời gian thì về x1', () => {
  const g = quietGame();
  const kill = () => {
    const e = enemyAhead(g, 300);
    e.hp = 1;
    run(g, 0.3);
    assert.ok(e.hp <= 0, 'pháo phải hạ được UAV ngay trước mũi');
  };
  kill();
  const s1 = g.score;
  kill();
  assert.equal(g.score - s1, 200, 'chiếc thứ hai x2');
  assert.equal(g.bestStreak, 2);
  run(g, STREAK_WINDOW + 0.5);
  const s2 = g.score;
  kill();
  assert.equal(g.score - s2, 100, 'đứt chuỗi thì về x1');
});

test('tên lửa địch trượt thì được thưởng né', () => {
  const g = quietGame();
  const p = g.player;
  g.missiles.push({ id: 99, enemy: true, pos: add(p.pos, v3(0, 0, 3000)), dir: v3(0, 0, -1), speed: 430, target: p, life: 0.05, atPlayer: true });
  const s = g.score;
  run(g, 0.2);
  assert.equal(g.dodges, 1);
  assert.ok(g.score > s);
});

test('đâm vào núi thì rơi; địa hình khớp giữa logic và đồ hoạ', () => {
  const isl = ISLANDS.find((i) => !i.base && i.H > 250);
  // tìm đỉnh cao nhất quanh tâm đảo
  let best = { h: -1 };
  for (let x = -isl.R; x <= isl.R; x += 20) for (let z = -isl.R; z <= isl.R; z += 20) {
    const h = groundHeight(isl.x + x, isl.z + z);
    if (h > best.h) best = { h, x: isl.x + x, z: isl.z + z };
  }
  assert.ok(best.h > 60, `đảo phải có đồi (${best.h})`);
  const g = quietGame();
  g.player.pos = v3(best.x, best.h - 10, best.z);
  step(g, idle, 1 / 60);
  assert.equal(g.over, true);
  assert.equal(g.overReason, 'crash');
  assert.equal(groundHeight(9000, 9000), 0, 'ngoài đảo là mặt biển');
});

// ---------- F-35B cất / hạ cánh thẳng đứng ----------
import { CINE, PAD, GEAR_H, padGround, vtolPose } from '../src/vtol.js';

test('F-35B bắt đầu bằng cảnh cất cánh thẳng đứng trên sân đỗ, xong thì tự lái và đợt 1 tới', () => {
  const g = createGame({ plane: 'f35b', seed: 1 });
  assert.equal(g.cine.kind, 'takeoff');
  assert.ok(Math.abs(g.player.pos.y - (padGround() + GEAR_H)) < 0.01, 'đứng trên càng');
  assert.equal(g.player.pos.x, PAD.x);
  run(g, 4);
  assert.ok(g.player.stovl > 0.99 && g.player.pos.y > padGround() + 10, 'cửa mở, đang bốc lên thẳng');
  assert.ok(Math.abs(g.player.pos.z - PAD.z) < 0.01, 'chưa tiến về trước');
  run(g, CINE.takeoff);
  assert.equal(g.cine, null);
  assert.equal(g.player.stovl, 0);
  assert.equal(g.player.gear, 0);
  assert.ok(g.player.speed >= g.spec.stats.cruise * 0.8);
  run(g, 2.5);
  assert.equal(g.wave, 1);
  assert.ok(!g.over);
});

test('máy bay khác không có cảnh cất cánh; F-35B có thể chạm để bỏ qua', () => {
  assert.equal(createGame({ plane: 'f35', seed: 1 }).cine, null);
  const g = createGame({ plane: 'f35b', seed: 1 });
  g.cine.skip = true;
  step(g, idle, 1 / 60);
  assert.equal(g.cine, null);
  assert.ok(g.player.pos.y > 200);
});

test('F-35B về căn cứ hạ cánh thẳng đứng sau nhiệm vụ đánh chặn và được hồi đầy', () => {
  const g = createGame({ plane: 'f35b', seed: 1, cine: false, perks: false });
  g.wave = 3;
  g.mission = 'intercept';
  g.nextWaveAt = null;
  g.enemies = [];
  g.player.hp = 20;
  g.player.missiles = 0;
  step(g, idle, 1 / 60);
  assert.equal(g.cine.kind, 'land');
  run(g, CINE.land - 1.5);
  assert.ok(Math.abs(g.player.pos.y - (padGround() + GEAR_H)) < 0.5, 'đã chạm đất');
  run(g, 1.6);
  assert.equal(g.cine.kind, 'takeoff');
  assert.equal(g.player.hp, g.player.maxHp);
  assert.equal(g.player.missiles, g.spec.stats.missiles);
});

test('đường bay cất/hạ cánh liền mạch, không giật', () => {
  for (const kind of ['takeoff', 'land']) {
    let prev = vtolPose(kind, 0);
    for (let t = 0.02; t <= CINE[kind]; t += 0.02) {
      const q = vtolPose(kind, t);
      const d = Math.hypot(q.pos.x - prev.pos.x, q.pos.y - prev.pos.y, q.pos.z - prev.pos.z);
      assert.ok(d < 4, `${kind} t=${t.toFixed(2)} nhảy ${d.toFixed(2)} m`);
      prev = q;
    }
  }
});

// ---------- màn chơi đa dạng ----------

test('vòng nhiệm vụ đủ 9 loại màn và lặp lại', () => {
  const types = Array.from({ length: MISSION_CYCLE }, (_, i) => waveSpec(i + 1).type);
  assert.deepEqual(types, ['dogfight', 'dogfight', 'intercept', 'escort', 'sead', 'awacs', 'strike', 'ace', 'carrier']);
  assert.equal(waveSpec(MISSION_CYCLE + 6).type, 'awacs');
});

/** Chạy đợt thứ n (đặt người chơi ở chỗ an toàn, ra lệnh sinh đợt ngay). */
function startWave(n) {
  const g = createGame({ plane: 'f16', seed: 5 });
  g.wave = n - 1;
  g.nextWaveAt = 0;
  step(g, idle, 1 / 60);
  return g;
}

test('đánh chặn: oanh tạc cơ đi theo tổ, hộ tống giữ đội hình rồi tách ra khi người chơi tới gần', () => {
  const g = startWave(3);
  g.player.pos = v3(-ARENA_R + 200, 3500, 0); // ở xa, quay lưng
  const bombers = g.enemies.filter((e) => e.kind === 'bomber');
  const escorts = g.enemies.filter((e) => e.state === 'escort');
  assert.equal(bombers.length, 2);
  assert.equal(escorts.length, 2);
  const lead = bombers.find((b) => !b.lead);
  run(g, 8);
  for (const e of escorts) {
    if (e.state !== 'escort') continue;
    const gap = Math.hypot(...['x', 'y', 'z'].map((k) => slotPos(lead, e.slot)[k] - e.pos[k]));
    assert.ok(gap < 120, `hộ tống lệch đội hình ${gap.toFixed(0)} m`);
  }
  assert.ok(escorts.every((e) => e.state === 'escort'), 'chưa tách khi người chơi ở xa');
  g.player.pos = add(lead.pos, v3(0, 0, 0));
  g.player.pos = add(g.player.pos, scale(fwdOf(lead), -1500));
  run(g, 0.1);
  assert.ok(escorts.every((e) => e.state !== 'escort'), 'tách đội khi người chơi tới gần');
});

test('máy bay cảnh báo sớm bay vòng, thấy người chơi thì tháo chạy, thoát được thì biến mất', () => {
  const g = startWave(6);
  const aw = g.enemies.find((e) => e.kind === 'awacs');
  assert.ok(aw && aw.boss);
  g.player.pos = v3(-aw.center.x, 3000, -aw.center.z); // phía đối diện vùng tác chiến
  g.player.hp = 1e9;
  run(g, 5);
  assert.equal(aw.state, 'orbit');
  const r = Math.hypot(aw.pos.x - aw.center.x, aw.pos.z - aw.center.z);
  assert.ok(Math.abs(r - 1300) < 250, `bán kính vòng ${r.toFixed(0)}`);
  g.player.pos = add(aw.pos, v3(0, 0, 0));
  g.player.pos = add(g.player.pos, scale(fwdOf(aw), -3000));
  run(g, 0.1);
  assert.equal(aw.state, 'flee');
  g.player.pos = v3(0, 3000, 0);
  run(g, 60);
  assert.ok(aw.gone || !g.enemies.includes(aw), 'đã thoát');
});

test('săn tàu sân bay: cụm tàu ở trên biển, pháo ít tác dụng, tên lửa đánh chìm được', () => {
  const g = startWave(9);
  const ships = g.enemies.filter((e) => e.ship);
  assert.equal(ships.filter((e) => e.kind === 'carrier').length, 1);
  assert.equal(ships.filter((e) => e.kind === 'destroyer').length, 2);
  for (const sh of ships) assert.equal(groundHeight(sh.pos.x, sh.pos.z), 0, 'tàu nằm trên biển');
  const ds = ships.find((e) => e.kind === 'destroyer');
  const hp0 = ds.hp;
  // đạn pháo trúng tàu chỉ gây 40% sát thương
  g.player.pos = add(ds.pos, v3(0, 200, 600));
  g.player.yaw = yawPitchOf(v3(ds.pos.x - g.player.pos.x, 0, ds.pos.z - g.player.pos.z)).yaw;
  g.player.hp = 1e9;
  g.player.pitch = yawPitchOf(add(ds.pos, scale(g.player.pos, -1))).pitch;
  ds.hp = hp0;
  const before = g.score;
  // 2 tên lửa (300 sát thương mỗi quả) đánh chìm khu trục hạm 500 máu
  for (let i = 0; i < 2; i++) g.missiles.push({ id: 900 + i, enemy: false, pos: add(ds.pos, v3(0, 30, 0)), dir: v3(0, -1, 0), speed: 430, target: ds, life: 3 });
  run(g, 0.3);
  assert.ok(ds.hp <= 0, `khu trục hạm còn ${ds.hp}`);
  assert.ok(g.score - before >= 1200);
  assert.equal(g.wrecks.length, 1, 'xác tàu chìm dần');
});

test('khu trục hạm phóng tên lửa hành trình; tên lửa tới căn cứ thì căn cứ mất máu', () => {
  const g = quietGame();
  g.player.pos = v3(3000, 3000, 3000);
  g.player.hp = 1e9;
  const c = spawnEnemy(g, 'cruise', { pos: v3(0, 60, 1200), yaw: 0 });
  c.speed = 230;
  run(g, 8);
  assert.ok(g.base.hp < 100);
  assert.ok(!g.enemies.includes(c));
});

test('bay sát mặt biển thì pháo phòng không của tàu bắn tản mát hơn', () => {
  const dmg = (alt) => {
    let total = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = createGame({ plane: 'f16', seed });
      g.nextWaveAt = Infinity;
      const sh = spawnEnemy(g, 'destroyer', { pos: v3(0, 8, -3000), yaw: 0 });
      sh.missileCd = sh.cruiseT = 1e9;
      g.player.pos = v3(0, alt, -2000);
      g.player.hp = 1e9;
      // bay ngang qua tàu ở cự ly 1 km, giữ độ cao
      g.player.yaw = Math.PI / 2;
      for (let i = 0; i < 600; i++) {
        g.player.pos.y = alt;
        g.player.pitch = 0;
        g.player.pos.x = -1500 + i * 5;
        step(g, idle, 1 / 60);
      }
      total += 1e9 - g.player.hp;
    }
    return total;
  };
  const high = dmg(900);
  const low = dmg(60);
  assert.ok(high > 0, 'trên cao bị bắn trúng');
  assert.ok(low < high * 0.4, `sát mặt biển ít trúng hơn (${low} so với ${high})`);
});

// ---------- nâng cấp, đồng đội, vật phẩm, bộ đàm ----------

function clearWave(g) {
  for (const e of g.enemies) e.hp = 0;
  step(g, idle, 1 / 60);
  step(g, idle, 1 / 60);
}

test('hết đợt thì dừng trận để chọn 1 trong 3 nâng cấp; chọn xong áp dụng ngay và trận chạy tiếp', () => {
  const g = createGame({ plane: 'mig21', seed: 3 });
  run(g, 2.5);
  clearWave(g);
  assert.ok(g.choice, 'đang chờ chọn');
  assert.equal(g.choice.options.length, 3);
  assert.equal(new Set(g.choice.options).size, 3);
  const t = g.t;
  run(g, 2);
  assert.equal(g.t, t, 'trận dừng trong lúc chọn');
  g.choice.options = ['missiles', 'armor', 'gun'];
  assert.ok(choosePerk(g, 'missiles'));
  assert.equal(g.choice, null);
  assert.equal(g.player.maxMissiles, AIRCRAFT.mig21.stats.missiles + 2);
  assert.equal(g.player.missiles, g.player.maxMissiles);
  run(g, 5);
  assert.equal(g.wave, 2, 'trận chạy tiếp sang đợt sau');
});

test('nâng cấp có cấp tối đa và không bị đề nghị lại khi đã đầy', () => {
  const g = createGame({ plane: 'f16', seed: 4 });
  g.perks = Object.fromEntries(Object.entries(PERKS).map(([k, v]) => [k, v.max]));
  g.perks.gun = 0;
  g.nextWaveAt = null;
  g.wave = 1;
  step(g, idle, 1 / 60);
  assert.deepEqual(g.choice.options, ['gun']);
});

test('nâng cấp giáp tăng máu tối đa; F-35B chọn xong mới về hạ cánh', () => {
  const g = createGame({ plane: 'f35b', seed: 2, cine: false });
  g.wave = 3;
  g.mission = 'intercept';
  g.nextWaveAt = null;
  step(g, idle, 1 / 60);
  assert.ok(g.choice);
  assert.equal(g.cine, null, 'chưa hạ cánh khi đang chọn');
  g.choice.options = ['armor', 'gun', 'lock'];
  choosePerk(g, 'armor');
  assert.equal(g.player.maxHp, Math.round(AIRCRAFT.f35b.stats.hp * 1.15));
  assert.equal(g.cine.kind, 'land');
});

test('đồng đội: bay theo đội hình khi vắng địch, tự hạ địch, có thể bị bắn hạ', () => {
  const g = createGame({ plane: 'f16', seed: 6 });
  g.nextWaveAt = Infinity;
  g.choice = { options: ['wingman'] };
  choosePerk(g, 'wingman');
  assert.equal(g.allies.length, 1);
  const a = g.allies[0];
  run(g, 6);
  const gap = Math.hypot(...['x', 'y', 'z'].map((k) => slotPos(g.player, a.slot)[k] - a.pos[k]));
  assert.ok(gap < 150, `lệch đội hình ${gap.toFixed(0)} m`);
  // một UAV ngay trước mũi đồng đội
  const e = spawnEnemy(g, 'drone', { pos: add(a.pos, scale(fwdOf(a), 400)), yaw: a.yaw });
  e.hp = 5;
  g.player.hp = 1e9;
  run(g, 4);
  assert.ok(e.hp <= 0, 'đồng đội hạ được UAV');
  assert.ok(g.score > 0);
  a.hp = 1;
  const f = spawnEnemy(g, 'fighter', { pos: add(a.pos, scale(fwdOf(a), -300)), yaw: a.yaw, target: a, retargetT: 99 });
  f.skill.accuracy = 1;
  f.missileCd = 1e9;
  run(g, 6);
  assert.equal(g.allies.length, 0, 'đồng đội bị bắn hạ');
});

test('hạ địch có thể rơi vật phẩm; bay qua là nhặt', () => {
  const g = quietGame();
  g.rng = () => 0.01; // luôn rơi, loại đầu tiên (sửa chữa)
  const e = enemyAhead(g, 300);
  g.player.hp = 10;
  e.hp = 1;
  run(g, 0.3);
  assert.equal(g.pickups.length, 1);
  g.player.pos = { ...g.pickups[0].pos };
  run(g, 0.1);
  assert.equal(g.pickups.length, 0);
  assert.ok(g.player.hp > 10, 'đã sửa chữa');
});

test('bộ đàm: mỗi đợt có câu của chỉ huy', () => {
  const g = createGame({ plane: 'f16', seed: 9 });
  run(g, 2.5);
  assert.ok(g.radio && g.radio.who && g.radio.text);
});

/** Game đang ở đợt `wave` với thử thách phụ `id` (không sinh thêm địch). */
function bonusGame(id, wave = 2) {
  const g = quietGame();
  g.wave = wave;
  g.mission = 'dogfight';
  g.nextWaveAt = null;
  g.bonus = { id, need: id === 'fast' ? 0 : BONUS[id].need ?? 0, n: 0, done: false, failed: false, start: g.t, limit: 30, text: 'x' };
  return g;
}

test('thử thách phụ: từ đợt 2 mỗi đợt có một thử thách', () => {
  const g = createGame({ plane: 'f16', seed: 5, perks: false });
  run(g, 2.5);
  assert.equal(g.wave, 1);
  assert.equal(g.bonus, null, 'đợt đầu không có thử thách');
  g.enemies.length = 0;
  run(g, 5);
  assert.equal(g.wave, 2);
  assert.ok(g.bonus && BONUS[g.bonus.id] && g.bonus.text);
});

test('thử thách hạ bằng pháo: đủ số thì hoàn thành, được điểm và 4 thẻ nâng cấp', () => {
  const g = bonusGame('gun');
  g.bonus.need = 1;
  const e = enemyAhead(g, 400);
  e.hp = 1;
  const before = g.score;
  run(g, 1, { ...idle });
  assert.ok(e.hp <= 0);
  assert.ok(g.bonus.done, 'hoàn thành');
  assert.equal(g.bonusDone, 1);
  assert.ok(g.score - before >= 300);
  run(g, 0.1);
  assert.equal(g.choice?.options.length, 4, 'thêm một thẻ khi hoàn thành thử thách');
});

test('thử thách không trúng đòn: trúng đạn là hỏng; giữ tới hết đợt là hoàn thành', () => {
  const g = bonusGame('noHit');
  g.enemies.length = 0;
  run(g, 0.1);
  assert.ok(g.bonus.done);

  const h = bonusGame('noHit');
  const f = spawnEnemy(h, 'drone', { pos: add(h.player.pos, v3(0, 0, 3000)) });
  h.player.missiles = 0;
  // mô phỏng trúng đạn qua tên lửa địch ngay sát người chơi
  h.missiles.push({ id: 999, enemy: true, pos: add(h.player.pos, v3(0, 0, 5)), dir: v3(0, 0, -1), speed: 400, target: h.player, life: 5, atPlayer: true });
  run(h, 0.2);
  assert.ok(h.bonus.failed, 'trúng đòn thì hỏng');
  h.enemies.length = 0;
  run(h, 0.1);
  assert.ok(!h.bonus.done);
});

test('thử thách tốc độ: quá giờ thì hỏng', () => {
  const g = bonusGame('fast');
  g.bonus.limit = 1;
  enemyAhead(g, 3000);
  run(g, 1.5);
  assert.ok(g.bonus.failed);
});

test('thử thách hằng ngày: vỏ mỏng giảm độ bền, bầy đàn thêm địch', () => {
  const s = AIRCRAFT.f16.stats;
  const glass = createGame({ plane: 'f16', seed: 1, mod: 'glass' });
  assert.equal(glass.player.maxHp, Math.round(s.hp * 0.6));
  glass.choice = { options: ['armor'] };
  choosePerk(glass, 'armor');
  assert.equal(glass.player.maxHp, Math.round(s.hp * 0.6 * 1.15), 'giáp vẫn giữ biến thể vỏ mỏng');
  const count = (mod) => {
    const g = createGame({ plane: 'f16', seed: 1, mod, perks: false });
    run(g, 2.5);
    return g.enemies.length;
  };
  assert.ok(count('swarm') > count(null));
  assert.equal(createGame({ mod: 'khong-co' }).mod, null);
});

test('lực G tăng khi lượn gắt và về 1 khi bay thẳng', () => {
  const g = quietGame();
  run(g, 3, { ...idle, stickX: 1 });
  assert.ok(g.player.gl > 4.5, `G ${g.player.gl}`);
  run(g, 6);
  assert.ok(g.player.gl < 2, `G ${g.player.gl}`);
});

// ---------- thao diễn và phân cảnh không chiến ----------
import { ENEMY_LOCK } from '../src/game.js';
import { MANEUVERS, poseFrom, startManeuver, stepManeuver, upOf } from '../src/maneuvers.js';

test('tư thế từ hướng mũi và hướng trên khớp ngược với yaw/pitch/bank', () => {
  for (const [yaw, pitch, bank] of [[0.3, 0.2, 0.5], [-2, -0.4, -1.2], [1, 0.7, 2.5]]) {
    const q = poseFrom(forwardOf(yaw, pitch), upOf(yaw, pitch, bank));
    assert.ok(Math.abs(wrapAngle(q.yaw - yaw)) < 1e-6 && Math.abs(q.pitch - pitch) < 1e-6 && Math.abs(wrapAngle(q.bank - bank)) < 1e-6);
  }
});

function flyManeuver(id) {
  const o = { pos: v3(0, 2000, 0), yaw: 0.5, pitch: 0, bank: 0, speed: 200 };
  startManeuver(o, id, 1);
  let minSpeed = o.speed;
  let maxNose = 0;
  for (let i = 0; i < 1000 && o.man; i++) {
    stepManeuver(o, 1 / 60);
    minSpeed = Math.min(minSpeed, o.speed);
    if (o.pose) maxNose = Math.max(maxNose, o.pose.pitch);
    for (const k of ['yaw', 'pitch', 'bank']) assert.ok(Number.isFinite(o[k]), `${id} ${k}`);
  }
  assert.equal(o.man, null, `${id} phải kết thúc`);
  return { o, minSpeed, maxNose };
}

test('lăn thùng: xong vẫn giữ hướng cũ, cánh thăng bằng', () => {
  const { o } = flyManeuver('roll');
  assert.ok(Math.abs(wrapAngle(o.yaw - 0.5)) < 0.05 && Math.abs(o.bank) < 0.05);
});

test('Split-S quay ngược hướng và mất độ cao; Immelmann quay ngược và lên cao', () => {
  const s = flyManeuver('split').o;
  assert.ok(Math.abs(wrapAngle(s.yaw - 0.5 - Math.PI)) < 0.1 && s.pos.y < 1800, `split y ${s.pos.y}`);
  const im = flyManeuver('immel').o;
  assert.ok(Math.abs(wrapAngle(im.yaw - 0.5 - Math.PI)) < 0.1 && im.pos.y > 2150, `immel y ${im.pos.y}`);
});

test('rắn hổ mang dựng mũi quá 80° và mất tốc độ; lá vàng rơi mất tốc độ và tụt độ cao', () => {
  const c = flyManeuver('cobra');
  assert.ok(c.maxNose > 80 * DEG && c.minSpeed < 120);
  const l = flyManeuver('leaf');
  assert.ok(l.minSpeed < 110 && l.o.pos.y < 2000);
});

test('địch phải khoá đủ lâu mới phóng tên lửa; người chơi thấy cảnh báo bị khoá', () => {
  const g = quietGame('f16');
  g.wave = 4;
  const p = g.player;
  const foe = spawnEnemy(g, 'fighter', { pos: add(p.pos, scale(fwdOf(p), 2000)), yaw: p.yaw + Math.PI, missileCd: 0 });
  foe.stats.turn = 0;
  step(g, idle, 1 / 60);
  assert.equal(g.missiles.some((m) => m.enemy), false, 'chưa khoá xong thì chưa bắn');
  run(g, 0.5);
  assert.equal(g.warn.locked, true);
  run(g, ENEMY_LOCK.normal);
  assert.equal(g.missiles.some((m) => m.enemy), true);
});

test('thả mồi nhiệt khi tên lửa địch tới gần thì tự lăn thùng né; Su-57 làm rắn hổ mang; có thời gian nghỉ', () => {
  for (const [plane, id] of [['f16', 'roll'], ['su57', 'cobra']]) {
    const g = quietGame(plane);
    const p = g.player;
    g.missiles.push({ id: 900, enemy: true, pos: add(p.pos, scale(fwdOf(p), -800)), dir: fwdOf(p), speed: 300, target: p, life: 8, atPlayer: true });
    step(g, { ...idle, flare: true }, 1 / 60);
    assert.equal(p.man?.id, id, plane);
    run(g, 3);
    assert.equal(p.man, null);
    step(g, { ...idle, evade: true }, 1 / 60);
    assert.equal(p.man, null, 'còn trong thời gian nghỉ');
  }
  const h = quietGame('f16');
  step(h, { ...idle, flare: true }, 1 / 60);
  assert.equal(h.player.man, null, 'không có tên lửa thì thả mồi nhiệt không thao diễn');
  step(h, { ...idle, evade: true }, 1 / 60);
  assert.equal(h.player.man?.id, 'roll', 'phím Q luôn thao diễn');
});

test('địch thao diễn né khi tên lửa của người chơi lao tới', () => {
  const g = quietGame();
  g.rng = () => 0.1; // luôn chọn lăn thùng và tên lửa mất dấu
  const e = enemyAhead(g, 1000, 'fighter');
  e.pos.y = 2000;
  g.missiles.push({ id: 901, pos: add(e.pos, v3(0, 0, 900)), dir: v3(0, 0, -1), speed: 400, target: e, life: 8 });
  step(g, idle, 1 / 60);
  assert.equal(e.man?.id, 'roll');
  assert.equal(g.missiles[0].target, null, 'tên lửa mất dấu');
});

test('tên lửa địch mất dấu lướt sát qua thì có sự kiện né sát nút', () => {
  const g = quietGame();
  const p = g.player;
  const f = fwdOf(p);
  // Tên lửa đã mất dấu bay ngược chiều, sát bên cạnh người chơi.
  g.missiles.push({ id: 902, enemy: true, pos: add(add(p.pos, scale(f, 400)), v3(30, 0, 0)), dir: scale(f, -1), speed: 400, target: null, life: 5, atPlayer: true });
  const seen = [];
  for (let i = 0; i < 120; i++) {
    step(g, idle, 1 / 60);
    seen.push(...g.events.map((e) => e.type));
    g.events.length = 0;
  }
  assert.ok(seen.includes('nearMiss'));
});

test('mồi nhiệt không giới hạn số lượng, chỉ nghỉ ngắn giữa hai lần thả', () => {
  const g = quietGame();
  let drops = 0;
  for (let i = 0; i < 60 * 40; i++) {
    step(g, { ...idle, flare: true }, 1 / 60);
    drops += g.events.filter((e) => e.type === 'flare' && !e.enemy).length;
    g.events.length = 0;
  }
  assert.ok(drops >= 45, `thả được ${drops} lần trong 40 giây`);
  assert.ok(drops <= 52, 'vẫn có khoảng nghỉ giữa hai lần thả');
});

// ---------- tàng hình theo mức: F-22 > F-35 > Su-57 > máy bay thường ----------
import { STEALTH, radarRange, rollPerks, spotted, stealthOf } from '../src/game.js';

test('tàng hình theo mức: F-22 tốt nhất, F-35 tốt, Su-57 hạn chế', () => {
  const s = (id) => AIRCRAFT[id].stealth ?? 0;
  assert.ok(s('f22') > s('f35') && s('f35') > s('su57') && s('su57') > s('su35'));
  assert.equal(s('f35'), s('f35b'));
  for (const id of ['f22', 'f35', 'f35b', 'su57']) assert.ok(AIRCRAFT[id].rcs, id);

  // Khoảng cách địch bắt đầu phóng được tên lửa vào người chơi: F-22 gần nhất.
  const launchAt = (plane) => {
    for (let d = 2900; d >= 700; d -= 100) {
      const h = quietGame(plane);
      h.wave = 4;
      const p = h.player;
      const foe = spawnEnemy(h, 'fighter', { pos: add(p.pos, scale(fwdOf(p), d)), yaw: p.yaw + Math.PI, missileCd: 0, lockT: 9 });
      foe.stats.turn = 0;
      step(h, idle, 1 / 60);
      if (h.missiles.some((m) => m.enemy)) return d;
    }
    return 0;
  };
  const r = Object.fromEntries(['f16', 'su57', 'f35', 'f22'].map((id) => [id, launchAt(id)]));
  assert.ok(r.f16 > r.su57 && r.su57 > r.f35 && r.f35 > r.f22, JSON.stringify(r));

  // Địch tàng hình hiện trên radar ở cự ly gần hơn.
  const g = quietGame('f16');
  const e22 = enemyAhead(g, 1000, 'fighter', { stealth: s('f22') });
  const e57 = enemyAhead(g, 1000, 'fighter', { stealth: s('su57') });
  const e16 = enemyAhead(g, 1000, 'fighter');
  assert.ok(radarRange(e22, g) < radarRange(e57, g) && radarRange(e57, g) < radarRange(e16, g));
});

test('địch tàng hình: HUD chỉ đánh dấu khi đã vào tầm radar / tầm mắt, mở khoang phóng tên lửa thì lộ', () => {
  const g = quietGame('f16');
  const far22 = enemyAhead(g, 3000, 'fighter', { stealth: 1 });
  const far16 = enemyAhead(g, 3000, 'fighter', { stealth: 0 });
  const near22 = enemyAhead(g, 1200, 'fighter', { stealth: 1 });
  assert.equal(spotted(far22, g), false, 'F-22 địch ở 3 km chưa hiện');
  assert.equal(spotted(far16, g), true);
  assert.equal(spotted(near22, g), true, 'trong tầm mắt');
  far22.bayUntil = g.t + STEALTH.bay;
  assert.equal(spotted(far22, g), true, 'vừa mở khoang phóng tên lửa');
});

test('người chơi tàng hình: tiêm kích địch mất dấu nhiều hơn, ít bị bắn trúng hơn', () => {
  const trial = (plane) => {
    let seen = 0, n = 0, dmg = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const g = createGame({ plane, seed, perks: false, cine: false, landings: false });
      g.nextWaveAt = Infinity;
      g.wave = 5;
      g.player.hp = g.player.maxHp = 1e6;
      for (let i = 0; i < 3; i++) spawnEnemy(g, 'fighter');
      for (let t = 0; t < 40; t += 1 / 60) {
        const p = g.player;
        const hp = p.hp;
        step(g, { ...idle, stickX: Math.sin(t * 0.37 + seed) * 0.6, stickY: (p.pos.y < 600 ? 0.7 : 0) + Math.sin(t * 0.23) * 0.3 }, 1 / 60);
        dmg += hp - p.hp;
        for (const e of g.enemies) if (e.mind) { n++; if (g.t - e.mind.seenAt < 1.5) seen++; }
      }
    }
    return { seen: seen / n, dmg };
  };
  const f16 = trial('f16');
  const f22 = trial('f22');
  assert.ok(f22.seen < f16.seen - 0.2, JSON.stringify({ f16, f22 }));
  assert.ok(f22.dmg < f16.dmg * 0.75, JSON.stringify({ f16, f22 }));
});

test('mở khoang vũ khí: máy bay tàng hình lộ diện một lúc rồi tàng hình lại', () => {
  const g = quietGame('f22');
  const p = g.player;
  assert.equal(stealthOf(p, g), 1);
  step(g, { ...idle, fire: true }, 1 / 60);
  assert.ok(stealthOf(p, g) < 0.5, 'vừa phóng tên lửa');
  run(g, STEALTH.bay + 0.1);
  assert.equal(stealthOf(p, g), 1);
});

test('J-20 không có pháo: không bắn pháo, không có nâng cấp hay thử thách pháo, mang nhiều tên lửa', () => {
  const g = quietGame('j20');
  assert.equal(g.spec.noGun, true);
  assert.ok(g.player.maxMissiles >= 8);
  enemyAhead(g, 300, 'drone');
  run(g, 1);
  assert.equal(g.shots, 0, 'không có viên pháo nào');
  for (let i = 0; i < 30; i++) assert.ok(!rollPerks(g, 4).includes('gun'));
  // Địch lái J-20 cũng không bắn pháo.
  const h = quietGame('f16');
  const p = h.player;
  const foe = spawnEnemy(h, 'fighter', { pos: add(p.pos, scale(fwdOf(p), 400)), yaw: p.yaw + Math.PI, noGun: true, missileCd: 1e9 });
  foe.stats.turn = 0;
  const hp = p.hp;
  run(h, 2);
  assert.equal(h.tracers.filter((t) => t.enemy).length, 0);
  assert.equal(p.hp, hp);
});

test('sắp hết tên lửa thì chỉ huy thả tiếp tế phía trước, bay qua nhặt được +4; lặp lại khi lại thiếu', () => {
  const g = quietGame();
  const p = g.player;
  p.missiles = 0;
  run(g, 3);
  assert.ok(!g.pickups.some((it) => it.supply), 'chưa thả ngay');
  run(g, 4);
  const box = g.pickups.find((it) => it.supply);
  assert.ok(box, 'đã thả tiếp tế');
  assert.ok(g.radio?.text.includes('Tiếp tế'));
  // nằm phía trước, trên đường bay
  const f = { x: box.pos.x - p.pos.x, z: box.pos.z - p.pos.z };
  assert.ok(Math.hypot(f.x, f.z) < RESUPPLY.ahead + 150);
  p.missiles = 0;
  p.pos = { ...box.pos };
  run(g, 0.1);
  assert.equal(p.missiles, Math.min(p.maxMissiles, 4));
  assert.ok(!g.pickups.some((it) => it.supply));
  // bắn hết lại: lần thả kế tiếp cách lần trước ít nhất 20 giây
  p.missiles = 0;
  run(g, 8);
  assert.ok(!g.pickups.some((it) => it.supply), 'chưa đủ 20 giây');
  run(g, 14);
  // kiện mới nằm ngay đường bay nên có thể đã bay xuyên qua và nhặt luôn
  assert.ok(g.pickups.some((it) => it.supply) || p.missiles === Math.min(p.maxMissiles, 4));
});

test('nghiêng cánh rồi kéo cần thì siết vòng rẽ (như tiêm kích thật), cánh ngang thì kéo là ngóc mũi', () => {
  const turned = (input) => {
    const g = quietGame();
    const p = g.player;
    p.pos.y = 1500;
    let tot = 0;
    let prev = p.yaw;
    for (let i = 0; i < 180; i++) {
      step(g, input, 1 / 60);
      tot += wrapAngle(p.yaw - prev);
      prev = p.yaw;
    }
    return { turn: tot, pitch: p.pitch };
  };
  const bankOnly = turned({ stickX: 1, stickY: 0 });
  const bankPull = turned({ stickX: 1, stickY: 1 });
  const levelPull = turned({ stickX: 0, stickY: 1 });
  assert.ok(bankPull.turn > bankOnly.turn * 1.4, 'kéo cần khi nghiêng làm rẽ gắt hơn hẳn');
  assert.ok(bankPull.pitch < levelPull.pitch * 0.6, 'nghiêng gắt thì kéo cần ít làm ngóc mũi');
  assert.ok(Math.abs(levelPull.turn) < 0.01);
  // con quay: đang nghiêng cánh, ngả máy về phía mình cũng siết vòng rẽ
  const gyroPull = turned({ stickX: 1, stickY: 0, tiltPitch: 0.8, manY: 0 });
  assert.ok(gyroPull.turn > bankOnly.turn * 1.2);
});

test('thua rồi bấm chơi tiếp: hồi sinh đầy máu, đầy tên lửa, đánh lại đúng đợt vừa thua, điểm về mốc đầu đợt', () => {
  const g = createGame({ plane: 'f16', seed: 7 });
  g.player.pos.y = 1500;
  run(g, 8);
  assert.equal(g.wave, 1);
  const s0 = g.waveScore;
  g.score += 500;
  g.player.missiles = 0;
  g.player.pos.y = 0; // đâm xuống biển
  run(g, 0.1);
  assert.ok(g.over);
  assert.ok(continueRun(g));
  assert.ok(!g.over);
  assert.equal(g.player.hp, g.player.maxHp);
  assert.equal(g.player.missiles, g.player.maxMissiles);
  assert.equal(g.score, s0);
  assert.equal(g.enemies.length, 0);
  run(g, 4);
  assert.equal(g.wave, 1, 'đánh lại đợt 1');
  assert.ok(g.enemies.length > 0);
  // màn luyện hạ cánh thì không có chơi tiếp
  const l = createGame({ mode: 'landing', level: 0 });
  l.over = true;
  assert.equal(continueRun(l), false);
});

test('chiến công khi hạ: đối đầu bằng pháo, tầm xa bằng tên lửa, thoát hiểm, mở màn được cộng điểm', () => {
  const g = quietGame();
  const p = g.player;
  const e = enemyAhead(g, 500, 'fighter', { yaw: p.yaw + Math.PI });
  const ids = featsOf(g, e, 'gun').map((f) => f.id);
  assert.ok(ids.includes('headOn') && ids.includes('first'), ids.join());
  g.kills = 3;
  const far = enemyAhead(g, 3000, 'fighter');
  assert.deepEqual(featsOf(g, far, 'missile').map((f) => f.id), ['long']);
  p.hp = p.maxHp * 0.1;
  assert.ok(featsOf(g, far, 'missile').some((f) => f.id === 'clutch'));
  // điểm thưởng vào tổng điểm và hiện trên HUD
  g.kills = 0;
  p.hp = p.maxHp;
  const before = g.score;
  applyDamage(g, e, 1e6, 'gun');
  assert.ok(g.killFeats.length >= 2);
  assert.ok(g.score - before >= FEATS.headOn.pts + FEATS.first.pts);
  assert.deepEqual(featsOf(g, e, 'allyGun'), []);
});

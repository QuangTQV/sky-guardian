import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, applyDamage, step } from '../src/game.js';
import { add, scale, v3, norm } from '../src/math.js';
import { ISLANDS, groundHeight } from '../src/islands.js';
import { AAA, ESCORTEES, GROUND, SAM, enemyIslands, groundSpots, lineOfSight } from '../src/war.js';

const idle = { stickX: 0, stickY: 0, boost: false, fire: false, flare: false };
function run(g, sec, input = idle) {
  for (let i = 0; i < sec * 60 && !g.over; i++) step(g, input, 1 / 60);
}
/** Bắt đầu đợt n ngay (không cảnh, không nâng cấp). */
function startWave(n, seed = 5) {
  const g = createGame({ plane: 'f16', seed, perks: false, landings: false });
  g.wave = n - 1;
  g.nextWaveAt = 0;
  step(g, idle, 1 / 60);
  return g;
}

test('đảo địch và chỗ đặt mục tiêu: trên đất liền, cách nhau, nằm trong vùng tác chiến', () => {
  const list = enemyIslands();
  assert.ok(list.length >= 3, 'đủ đảo cho các nhiệm vụ');
  assert.ok(list.every((i) => !i.base));
  const g = createGame({ plane: 'f16', seed: 3 });
  for (const isl of list) {
    const spots = groundSpots(g, isl, 6);
    assert.equal(spots.length, 6);
    for (const s of spots) assert.ok(groundHeight(s.x, s.z) > 3, 'mục tiêu không nằm dưới nước');
  }
});

test('tầm nhìn radar bị núi che', () => {
  const isl = ISLANDS.filter((i) => !i.base).sort((a, b) => b.H - a.H)[0];
  const peak = v3(isl.x, 0, isl.z);
  let best = peak;
  for (let dx = -isl.R * 0.5; dx <= isl.R * 0.5; dx += 20) {
    for (let dz = -isl.R * 0.5; dz <= isl.R * 0.5; dz += 20) {
      if (groundHeight(isl.x + dx, isl.z + dz) > groundHeight(best.x, best.z)) best = v3(isl.x + dx, 0, isl.z + dz);
    }
  }
  const h = groundHeight(best.x, best.z);
  const a = v3(best.x - isl.R * 1.6, 5, best.z);
  const b = v3(best.x + isl.R * 1.6, 5, best.z);
  assert.equal(lineOfSight(a, b), false, 'hai điểm sát mặt biển hai bên núi không thấy nhau');
  assert.equal(lineOfSight(add(a, v3(0, h + 300, 0)), add(b, v3(0, h + 300, 0))), true, 'trên cao thấy nhau');
});

test('chế áp phòng không: radar, bệ tên lửa, pháo trên đảo; bệ tên lửa khoá đủ lâu mới phóng', () => {
  const g = startWave(5);
  assert.equal(g.mission, 'sead');
  const sams = g.enemies.filter((e) => e.kind === 'sam');
  assert.equal(sams.length, 2);
  assert.equal(g.enemies.filter((e) => e.kind === 'radar').length, 1);
  assert.equal(g.enemies.filter((e) => e.kind === 'aaa').length, 2);
  for (const e of g.enemies.filter((o) => o.ground)) assert.ok(groundHeight(e.pos.x, e.pos.z) > 3);
  // Người chơi trên cao, thấy rõ một bệ, ngoài tầm pháo.
  const s = sams[0];
  g.enemies = [s];
  s.missileCd = 0;
  const p = g.player;
  p.hp = 1e9;
  p.pos = add(s.pos, v3(2600, 1400, 0));
  p.yaw = -Math.PI / 2;
  step(g, idle, 1 / 60);
  assert.equal(g.missiles.length, 0);
  run(g, 0.6);
  assert.equal(g.warn.sam, true, 'cảnh báo radar phòng không khoá');
  run(g, SAM.lockTime);
  const m = g.missiles.find((o) => o.sam);
  assert.ok(m, 'đã phóng tên lửa phòng không');
  assert.equal(g.warn.samMissile, true);
  // Phá bệ phóng: tên lửa mất dẫn đường.
  s.hp = 0;
  run(g, 0.3);
  assert.notEqual(m.target, p, 'bệ bị phá thì tên lửa bay mù');
});

test('bay sát mặt biển dưới tầm radar thì bệ tên lửa không khoá được', () => {
  const g = startWave(5);
  const s = g.enemies.find((e) => e.kind === 'sam');
  g.enemies = [s];
  s.missileCd = 0;
  const p = g.player;
  p.hp = 1e9;
  // đặt người chơi trên biển, cách bệ 3 km, thấp hơn SAM.minAgl
  let dir = norm(v3(s.pos.x, 0, s.pos.z));
  let at = add(s.pos, scale(dir, 3000));
  at.y = 40;
  assert.equal(groundHeight(at.x, at.z) < 5, true, 'điểm thử ở trên biển');
  for (let i = 0; i < 60 * 4; i++) {
    p.pos = { ...at };
    p.pitch = 0;
    step(g, idle, 1 / 60);
  }
  assert.equal(g.missiles.filter((m) => m.sam).length, 0);
  assert.equal(s.lockT < SAM.lockTime, true);
});

test('pháo phòng không bắn chặn khi máy bay ở gần', () => {
  const g = startWave(5);
  const a = g.enemies.find((e) => e.kind === 'aaa');
  g.enemies = [a];
  const p = g.player;
  p.hp = 1e9;
  for (let i = 0; i < 60 * 3; i++) {
    p.pos = add(a.pos, v3(0, 600, AAA.range * 0.5));
    step(g, idle, 1 / 60);
  }
  const bursts = g.events.filter((e) => e.type === 'flak').length;
  assert.ok(bursts >= 5, `pháo bắn ${bursts} loạt trong 3 giây`);
  // bay thấp (dưới AAA.lowAgl) thì pháo bắn chính xác hơn
  for (let i = 0; i < 60 * 8; i++) {
    p.pos = add(a.pos, v3(0, 200, 500));
    step(g, idle, 1 / 60);
  }
  assert.ok(p.hp < 1e9, 'bay thấp gần pháo thì trúng mảnh');
});

test('tấn công mặt đất: sở chỉ huy là mục tiêu chính, pháo ít tác dụng, tên lửa phá được', () => {
  const g = startWave(7);
  assert.equal(g.mission, 'strike');
  const cmd = g.enemies.find((e) => e.kind === 'command');
  assert.ok(cmd && cmd.boss && cmd.ground);
  assert.ok(g.enemies.some((e) => e.kind === 'depot'));
  assert.ok(g.enemies.some((e) => e.kind === 'hangar'));
  const hp0 = cmd.hp;
  applyDamage(g, cmd, 10, 'gun');
  assert.ok(hp0 - cmd.hp < 10, 'pháo kém hiệu quả với bê tông');
  applyDamage(g, cmd, 100, 'missile');
  applyDamage(g, cmd, 100, 'missile');
  assert.ok(cmd.hp <= 0, 'tên lửa không đối đất phá được');
  run(g, 0.1);
  assert.ok(!g.enemies.includes(cmd));
  assert.ok(g.wrecks.some((w) => w.ground), 'để lại xác cháy');
});

test('hộ tống: oanh tạc cơ bay tới đảo mục tiêu, thả bom, về căn cứ thì đợt kết thúc', () => {
  const g = startWave(4);
  assert.equal(g.mission, 'escort');
  const bombers = g.allies.filter((a) => a.kind === 'escortee');
  assert.equal(bombers.length, 2);
  assert.equal(bombers[0].type, 'b1b');
  assert.equal(bombers[0].name, 'Thần Sấm 1');
  g.op.maxRaids = 0;
  g.player.hp = 1e9;
  let bombedAt = null;
  for (let i = 0; i < 60 * 200 && g.nextWaveAt == null; i++) {
    g.enemies = [];
    g.player.pos = add(bombers[0].pos, v3(0, 300, 200));
    step(g, idle, 1 / 60);
    if (g.op?.bombed && bombedAt == null) bombedAt = g.t;
  }
  assert.ok(bombedAt != null, 'đã thả bom');
  assert.ok(bombers.every((b) => b.gone), 'cả tổ bay về căn cứ');
  assert.ok(g.nextWaveAt != null, 'đợt kết thúc');
  assert.equal(g.op.failed, false);
});

test('hộ tống thất bại khi mất cả hai oanh tạc cơ trước khi thả bom', () => {
  const g = startWave(4);
  g.op.maxRaids = 0;
  const score0 = g.score;
  for (const a of g.allies.filter((o) => o.kind === 'escortee')) {
    a.hp = 1;
    applyDamage(g, a, 50, 'enemy');
  }
  assert.equal(g.op.failed, true);
  run(g, 0.2);
  assert.ok(g.nextWaveAt != null, 'đợt kết thúc');
  assert.ok(g.score - score0 < 200, 'không có thưởng hết đợt');
});

test('nhiệm vụ hộ tống vòng sau dùng B-2, tàng hình khiến địch khó khoá', () => {
  const g = startWave(4 + 9);
  const b = g.allies.find((a) => a.kind === 'escortee');
  assert.equal(b.type, 'b2');
  assert.ok(b.stealth > 0.5);
  assert.equal(ESCORTEES.b2.name, 'B-2 Spirit');
  assert.ok(GROUND.command.boss);
});

test('tự chơi ngẫu nhiên qua các nhiệm vụ mới không lỗi chương trình', () => {
  for (const n of [4, 5, 7]) {
    const g = startWave(n, 11);
    for (let i = 0; i < 60 * 90 && !g.over; i++) {
      const t = i / 60;
      step(g, { stickX: Math.sin(t * 0.7), stickY: Math.sin(t * 0.31) * 0.6 + (g.player.pos.y < 300 ? 1 : 0), boost: Math.sin(t) > 0.6, fire: i % 200 === 0, flare: i % 400 === 0 }, 1 / 60);
      const p = g.player.pos;
      assert.ok(Number.isFinite(p.x + p.y + p.z));
      for (const e of [...g.enemies, ...g.allies]) assert.ok(Number.isFinite(e.pos.x + e.pos.y + e.pos.z), e.kind);
      for (const m of g.missiles) assert.ok(Number.isFinite(m.pos.x + m.pos.y + m.pos.z));
    }
  }
});

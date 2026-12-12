import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step } from '../src/game.js';
import { AIRCRAFT } from '../src/aircraft.js';
import { MISSIONS } from '../src/campaign.js';
import { DASH, HUNT } from '../src/ops.js';
import { objectives } from '../src/objectives.js';
import { groundHeight } from '../src/islands.js';
import { v3 } from '../src/math.js';

const idle = { stickX: 0, stickY: 0, boost: false, fire: false, flare: false };
const DT = 0.05;

/** Trận chiến dịch ở nhiệm vụ `id`, chạy tới khi đợt 1 bắt đầu. Người chơi bất tử, đứng yên trên căn cứ. */
function story(id, plane = 'f16') {
  const g = createGame({ plane, seed: 7, story: MISSIONS.findIndex((m) => m.id === id), cine: false, perks: false });
  for (let i = 0; i < 400 && g.wave < 1; i++) tick(g);
  assert.equal(g.wave, 1, id);
  return g;
}

function tick(g, input = idle, each = null) {
  const p = g.player;
  p.hp = p.maxHp;
  p.pos = p.pin ?? v3(0, 900, 600);
  p.yaw = 0;
  p.pitch = 0;
  p.bank = 0;
  each?.(g);
  step(g, input, DT);
}

function runUntil(g, cond, seconds, each = null) {
  for (let t = 0; t < seconds && !cond(g) && !g.over; t += DT) tick(g, idle, each);
  return cond(g);
}

const kill = (pred) => (g) => {
  for (const e of g.enemies) if (pred(e)) e.hp = 0;
};

test('mưa tên lửa: từng loạt nối nhau, bắn rơi hết mọi loạt mới qua đợt; bỏ mặc thì căn cứ trúng đòn', () => {
  const g = story('m21');
  const w = MISSIONS.find((m) => m.id === 'm21').waves[0];
  assert.equal(g.enemies.filter((e) => e.kind === 'cruise').length, w.per);
  assert.equal(g.op.left, w.salvos - 1);
  // hết tên lửa của loạt đầu nhưng còn loạt sau: đợt chưa xong
  kill((e) => e.kind === 'cruise')(g);
  tick(g);
  tick(g);
  assert.equal(g.wave, 1);
  assert.ok(runUntil(g, (x) => x.wave >= 2, 120, kill((e) => e.kind === 'cruise')), 'diệt hết các loạt thì sang đợt 2');

  const h = story('m21');
  const before = h.base.hp;
  runUntil(h, () => false, 30);
  assert.ok(h.base.hp < before, 'tên lửa lọt tới căn cứ');
});

test('trinh sát tốc độ cao: nhanh hơn mọi máy bay người chơi, để thoát là thua; hạ cả hai là thắng', () => {
  const fastest = Math.max(...Object.values(AIRCRAFT).map((a) => a.stats.max));
  assert.ok(DASH.speed > fastest, 'đuổi theo sau đuôi không kịp');
  const g = story('m20');
  const r = g.enemies.find((e) => e.dash);
  assert.ok(r && r.type === 'mig31');
  runUntil(g, (x) => x.over, 90);
  assert.equal(g.overReason, 'opFail');

  const h = story('m20');
  assert.ok(runUntil(h, (x) => x.over, 120, kill((e) => e.dash)));
  assert.equal(h.overReason, 'victory');
});

test('trụ vững: địch đổ vào liên tục, đủ giờ thì thắng; oanh tạc cơ có xuất hiện', () => {
  const g = story('m23');
  let spawned = 0;
  let bomber = false;
  const seen = new Set();
  runUntil(g, (x) => x.over, 140, (x) => {
    for (const e of x.enemies) {
      if (!seen.has(e)) {
        seen.add(e);
        spawned++;
        if (e.kind === 'bomber') bomber = true;
      }
    }
    kill(() => true)(x);
  });
  assert.equal(g.overReason, 'victory');
  assert.ok(g.t - g.playT >= 100, 'không thắng trước khi hết giờ');
  assert.ok(spawned >= 10, `địch tới liên tục (${spawned})`);
  assert.ok(bomber);
});

test('đấu dao găm: cả hai chỉ dùng pháo; máy bay không pháo thì vẫn được dùng tên lửa', () => {
  const g = story('m25');
  assert.ok(runUntil(g, (x) => x.wave >= 2, 30, kill(() => true)));
  const ace = g.enemies.find((e) => e.ace);
  assert.ok(ace && g.gunsOnly);
  assert.equal(ace.skill.missiles, false);
  const n = g.player.missiles;
  tick(g, { ...idle, fire: true });
  assert.equal(g.player.missiles, n, 'không phóng được tên lửa');
  assert.ok(!g.missiles.some((m) => !m.enemy));
  // không có tiếp tế tên lửa trong trận đấu pháo
  g.player.missiles = 0;
  runUntil(g, () => false, 10);
  assert.ok(!g.pickups.some((it) => it.supply));

  const h = story('m25', 'f117');
  runUntil(h, (x) => x.wave >= 2, 30, kill(() => true));
  assert.equal(h.gunsOnly, false);
});

test('đoàn xe: xe chạy theo tuyến về cảng, lọt quá số cho phép là thua; diệt hết là thắng', () => {
  const g = story('m22');
  const cv = g.enemies.filter((e) => e.convoy);
  assert.equal(cv.length, 7);
  const start = cv.map((e) => ({ ...e.pos }));
  runUntil(g, () => false, 20);
  const moved = cv.filter((e, i) => Math.hypot(e.pos.x - start[i].x, e.pos.z - start[i].z) > 60);
  assert.ok(moved.length >= 5, 'đoàn xe đang chạy');
  for (const e of cv) assert.ok(groundHeight(e.pos.x, e.pos.z) > 2, 'xe không chạy xuống biển');
  runUntil(g, (x) => x.over, 600);
  assert.equal(g.overReason, 'opFail');
  assert.ok(g.op.escaped > g.op.allow);

  const h = story('m22');
  assert.ok(runUntil(h, (x) => x.over, 30, kill((e) => e.convoy)));
  assert.equal(h.overReason, 'victory');
});

test('săn bệ phóng: ẩn thì không đánh dấu được, dựng tên lửa thì lộ, phóng thì căn cứ trúng sau một lúc; bay thấp lại gần thì phát hiện', () => {
  const g = story('m24');
  const tels = g.enemies.filter((e) => e.kind === 'tel');
  assert.equal(tels.length, 3);
  assert.ok(tels.every((e) => e.hidden));
  assert.ok(!tels.includes(objectives(g).primary), 'bệ đang ẩn không phải mục tiêu đánh dấu');
  const hp0 = g.base.hp;
  assert.ok(runUntil(g, (x) => tels.some((e) => e.phase === 'erect'), 60));
  const up = tels.find((e) => e.phase === 'erect');
  assert.equal(up.hidden, false);
  assert.ok(runUntil(g, () => g.op.launches > 0, HUNT.erect + 1));
  assert.ok(runUntil(g, () => g.base.hp < hp0, HUNT.flight + 2), 'tên lửa đạn đạo trúng căn cứ');

  const h = story('m24');
  const t = h.enemies.find((e) => e.kind === 'tel' && e.hidden);
  h.player.pin = v3(t.pos.x + 200, groundHeight(t.pos.x + 200, t.pos.z) + 150, t.pos.z);
  tick(h);
  tick(h);
  assert.equal(t.hidden, false, 'bay thấp lại gần thì phát hiện');
  h.player.pin = null;
  assert.ok(runUntil(h, (x) => x.over, 120, kill((e) => e.kind === 'tel')));
  assert.equal(h.overReason, 'victory');
});

test('chương 3: tám nhiệm vụ, mỗi nhiệm vụ dùng ít nhất một lối chơi mới', () => {
  const NEW = ['salvo', 'dash', 'holdout', 'duel', 'convoy', 'hunt'];
  const ch3 = MISSIONS.slice(MISSIONS.findIndex((m) => m.id === 'm20'), MISSIONS.findIndex((m) => m.id === 'm28'));
  assert.equal(ch3.length, 8);
  for (const m of ch3) assert.ok(m.waves.some((w) => NEW.includes(w.type)), m.id);
  for (const k of NEW) assert.ok(ch3.some((m) => m.waves.some((w) => w.type === k)), k);
});

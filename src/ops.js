// Sáu kiểu nhiệm vụ của chương 3, mỗi kiểu một lối chơi riêng (không lặp các nhiệm vụ cũ):
//  - salvo:   mưa tên lửa hành trình, từng loạt từ nhiều hướng bay sát mặt biển vào căn cứ;
//  - dash:    máy bay trinh sát tốc độ cao lao thẳng qua vùng trời, nhanh hơn mọi tiêm kích: phải đón đầu;
//  - holdout: trụ vững đủ thời gian, địch đổ vào không ngớt (có oanh tạc cơ nhắm căn cứ);
//  - duel:    đấu dao găm với át chủ bài, cả hai bên chỉ dùng pháo;
//  - convoy:  đoàn xe tiếp tế chạy dọc đảo về cảng, diệt trước khi chúng tới nơi;
//  - hunt:    săn bệ phóng tên lửa đạn đạo di động, ẩn mình và chỉ lộ diện khi dựng tên lửa.
// Thuần logic như game.js, war.js (không DOM, không Three.js), ngẫu nhiên qua g.rng.
// Phe địch hư cấu; không mô phỏng hệ thống vũ khí có thật.

import { dist, norm, sub, v3, yawPitchOf } from './math.js';
import { groundHeight } from './islands.js';
import { ARENA_R, spawnEnemy, warApi } from './game.js';
import { GROUND, enemyIslands, groundSpots, landNear, landPoint } from './war.js';
import { clockTo } from './objectives.js';

const CMD = 'Chỉ huy';
const rand = (g, lo, hi) => lo + g.rng() * (hi - lo);
const pick = (g, arr) => arr[Math.floor(g.rng() * arr.length)];
const alive = (e) => e.hp > 0 && !e.gone;

/** Mưa tên lửa: `every` giây một loạt, các quả trong loạt dàn hàng ngang cách nhau `spread` mét. */
export const SALVO = { every: 15, spread: 140 };
/**
 * Trinh sát tốc độ cao (dựa trên MiG-31, máy bay đánh chặn tốc độ Mach 2,8): bay thẳng ở độ cao lớn,
 * nhanh hơn tốc độ tối đa của mọi máy bay người chơi nên đuổi theo sau đuôi là vô ích, phải bay chặn đầu.
 * Một quả tên lửa là đủ hạ; né bằng mồi nhiệt với xác suất `flare`.
 */
export const DASH = { speed: 330, alt: 3000, hp: 35, gap: 6, flare: 0.3, out: 600 };
/** Trụ vững: mỗi `every` giây (nhanh dần về cuối) một tốp địch, tối đa `max` chiếc cùng lúc; oanh tạc cơ mỗi `bomberEvery` giây. */
export const HOLD = { every: 7, max: 7, bomberEvery: 34 };
/** Đoàn xe: tốc độ m/s, khoảng cách giữa các xe, bán kính coi như đã tới điểm. */
export const CONVOY = { speed: 8, gap: 26, reach: 30 };
/**
 * Bệ phóng tên lửa đạn đạo di động: ẩn mình `hide` giây, dựng tên lửa `erect` giây (lộ diện), phóng, đứng lộ
 * thêm `exposed` giây rồi chạy sang chỗ khác cách `move` mét và lại ẩn. Tên lửa bay `flight` giây tới căn cứ,
 * không chặn được (quá nhanh, quá cao với tiêm kích). Bay dưới 600 m trong bán kính `spotR` là phát hiện được.
 */
export const HUNT = { hide: [26, 46], first: [12, 30], erect: 7, exposed: 20, flight: 24, dmg: 14, spotR: 650, spotAgl: 600, spotT: 18, move: 240, speed: 9 };

export const OPS_LINES = {
  salvo: ['Radar bắt được một loạt tên lửa hành trình mới!', 'Thêm một loạt nữa, chúng bay sát mặt sóng!', 'Loạt mới đang tới, đừng để quả nào lọt qua!'],
  dash: ['Mục tiêu tốc độ rất cao, độ cao lớn. Nó đang chụp ảnh căn cứ!', 'Một chiếc trinh sát nữa vừa vượt biên giới!'],
  hold: ['Đoàn tàu chưa ra khỏi cảng. Giữ trời thêm chút nữa!', 'Địch vẫn đổ vào, trụ lại!', 'Sắp xong rồi, đừng để chúng chọc thủng!'],
  convoyLeak: ['Một xe đã tới cảng! Chặn những chiếc còn lại!'],
  telErect: ['Bệ phóng đang dựng tên lửa! Diệt nó ngay!', 'Phát hiện bệ phóng lộ diện, nó sắp phóng!'],
  telLaunch: ['Tên lửa đạn đạo đã rời bệ! Không chặn được nữa, tìm bệ phóng tiếp theo!'],
  telSpot: ['Thấy rồi! Bệ phóng nấp dưới lưới nguỵ trang!'],
};

// ---------- bắt đầu đợt ----------

export function startSalvo(g, w) {
  g.op = { kind: 'salvo', left: w.salvos ?? 3, per: w.per ?? 4, every: w.every ?? SALVO.every, nextAt: g.t + (w.every ?? SALVO.every), n: 0, over: false, failed: false };
  launchSalvo(g, g.op);
}

export function startDash(g, w) {
  g.op = { kind: 'dash', left: w.dash ?? 1, allow: w.allow ?? 0, escaped: 0, cur: null, nextAt: null, n: 0, over: false, failed: false };
  launchDash(g, g.op);
}

export function startHoldout(g, w) {
  const total = w.hold ?? 90;
  g.op = { kind: 'holdout', total, end: g.t + total, nextAt: g.t + 2, bomberAt: w.bombers ? g.t + HOLD.bomberEvery * 0.5 : Infinity, over: false, failed: false };
}

/** Đấu dao găm: cả hai chỉ dùng pháo. Máy bay không có pháo (F-117, J-20) thì vẫn được dùng tên lửa. */
export function startDuel(g) {
  g.gunsOnly = !g.spec.noGun;
  g.op = { kind: 'duel', over: false, failed: false };
  if (!g.gunsOnly) warApi().toast(g, 'Máy bay của bạn không có pháo: được phép dùng tên lửa', 'info');
}

/** Chỉnh át chủ bài của đợt đấu dao găm: không mang tên lửa, áp sát để bắn pháo. */
export function duelAce(g, ace) {
  if (!ace) return;
  ace.skill = { ...ace.skill, missiles: false, accuracy: Math.max(0.35, ace.skill.accuracy ?? 0.4) };
  for (const e of g.enemies) if (e.skill) e.skill = { ...e.skill, missiles: false };
}

/**
 * Đoàn xe: chọn đảo địch, đường đi từ bờ này qua giữa đảo sang cảng ở bờ bên kia. Xe dàn hàng dọc phía sau
 * điểm xuất phát, xe tăng đi đầu và cuối, xe tải ở giữa; pháo phòng không dọc đường, tên lửa phòng không ở cảng.
 */
export function startConvoy(g, w) {
  const isls = enemyIslands();
  const isl = isls.length ? isls.reduce((b, i) => (i.R > b.R ? i : b)) : { x: 2600, z: 0, R: 500 };
  const a = rand(g, 0, Math.PI * 2);
  const side = g.rng() < 0.5 ? 1 : -1;
  const route = [landPoint(isl, a, 0.75), landPoint(isl, a + (Math.PI / 2) * side, 0.3), landPoint(isl, a + Math.PI, 0.8)];
  const dest = route[route.length - 1];
  g.op = { kind: 'convoy', route, dest, allow: w.allow ?? 1, escaped: 0, x: isl.x, z: isl.z, R: isl.R, over: false, failed: false };
  const kinds = ['tank', ...Array(w.trucks ?? 4).fill('truck'), ...(w.tanks > 1 ? Array(w.tanks - 1).fill('tank') : [])];
  const s0 = route[0];
  const d0 = norm(v3(route[1].x - s0.x, 0, route[1].z - s0.z));
  kinds.forEach((kind, i) => {
    let x = s0.x - d0.x * CONVOY.gap * i;
    let z = s0.z - d0.z * CONVOY.gap * i;
    if (groundHeight(x, z) < 4) ({ x, z } = landNear(g, s0, 1, 60)[0]);
    const e = spawnEnemy(g, kind, { pos: v3(x, groundHeight(x, z) + GROUND[kind].aim, z) });
    e.convoy = true;
    e.wp = 1;
    e.yaw = Math.atan2(d0.x, -d0.z);
    // xe sau xuất phát muộn hơn một chút để giữ đội hình hàng dọc
    e.waitT = i * 0.6;
  });
  const mid = route[1];
  for (const s of landNear(g, mid, w.aaa ?? 2, 120, 40)) spawnEnemy(g, 'aaa', { pos: v3(s.x, s.y + GROUND.aaa.aim, s.z) });
  for (const s of landNear(g, dest, w.sams ?? 0, 140, 50)) spawnEnemy(g, 'sam', { pos: v3(s.x, s.y + GROUND.sam.aim, s.z) });
}

/** Săn bệ phóng: mỗi bệ một đảo khác nhau (nếu đủ đảo), giờ phóng đầu tiên lệch nhau. Có tên lửa phòng không canh. */
export function startHunt(g, w) {
  const isls = [...enemyIslands()].sort(() => g.rng() - 0.5);
  const n = w.launchers ?? 3;
  g.op = { kind: 'hunt', inbound: [], launches: 0, total: n, over: false, failed: false };
  for (let i = 0; i < n; i++) {
    const isl = isls[i % Math.max(1, isls.length)] ?? { x: 2600, z: 0, R: 500 };
    const s = groundSpots(g, isl, 1, 0)[0];
    const e = spawnEnemy(g, 'tel', { pos: v3(s.x, s.y + GROUND.tel.aim, s.z) });
    e.hidden = true;
    e.phase = 'hide';
    e.phaseT = rand(g, ...HUNT.first) + i * 9;
    e.erect = 0;
    e.loaded = true;
    e.seenUntil = 0;
  }
  for (let i = 0; i < (w.sams ?? 0); i++) {
    const isl = isls[i % Math.max(1, isls.length)];
    if (!isl) break;
    const s = groundSpots(g, isl, 1, 0)[0];
    spawnEnemy(g, 'sam', { pos: v3(s.x, s.y + GROUND.sam.aim, s.z) });
  }
}

// ---------- mỗi khung ----------

function launchSalvo(g, op) {
  op.left -= 1;
  op.n += 1;
  const a = rand(g, 0, Math.PI * 2);
  const R = ARENA_R - 250;
  const c = v3(Math.sin(a) * R, 60, -Math.cos(a) * R);
  const yaw = yawPitchOf(v3(-c.x, 0, -c.z)).yaw;
  const sx = Math.cos(a);
  const sz = Math.sin(a);
  for (let i = 0; i < op.per; i++) {
    const off = (i - (op.per - 1) / 2) * SALVO.spread;
    // so le trước sau một chút như loạt phóng thật (các bệ phóng cách nhau vài giây)
    const back = (i % 2) * 160;
    const pos = v3(c.x + sx * off + Math.sin(a) * back, 60, c.z + sz * off - Math.cos(a) * back);
    spawnEnemy(g, 'cruise', { pos, yaw, pitch: 0 });
  }
  const api = warApi();
  api.toast(g, 'Loạt {n}: {k} tên lửa hành trình từ hướng {c} giờ!', 'bad', { n: op.n, k: op.per, c: clockTo(g.player, c).clock });
  api.radio(g, CMD, pick(g, OPS_LINES.salvo), 1);
  g.events.push({ type: 'baseWarn' });
}

function launchDash(g, op) {
  op.left -= 1;
  op.n += 1;
  const a = rand(g, 0, Math.PI * 2);
  const R = ARENA_R + DASH.out;
  const entry = v3(Math.sin(a) * R, DASH.alt + rand(g, -300, 400), -Math.cos(a) * R);
  // bay ngang qua căn cứ (chụp ảnh), lệch một chút cho khó đoán
  const b = a + Math.PI + rand(g, -0.35, 0.35);
  const exit = v3(Math.sin(b) * R, entry.y, -Math.cos(b) * R);
  const e = spawnEnemy(g, 'fighter', {
    type: 'mig31', name: 'MiG-31 trinh sát', pos: entry, yaw: yawPitchOf(sub(exit, entry)).yaw, pitch: 0,
    speed: DASH.speed, hp: DASH.hp, dash: true, exit, boss: true, noGun: true, stealth: 0,
    stats: { cruise: DASH.speed, max: DASH.speed, turn: 6, roll: 60 }, skill: { accuracy: 0, missiles: false, turn: 1 },
    flareChance: DASH.flare, state: 'dash',
  });
  e.maxHp = e.hp;
  op.cur = e;
  op.nextAt = null;
  const api = warApi();
  api.toast(g, 'Trinh sát tốc độ cao từ hướng {c} giờ! Bay chặn đầu, đừng đuổi theo!', 'bad', { c: clockTo(g.player, entry).clock });
  api.radio(g, CMD, pick(g, OPS_LINES.dash), 1);
}

/** Máy bay trinh sát: lao thẳng về điểm ra, không vòng lại, không tấn công. Tới nơi là thoát. */
export function updateDash(g, e, dt) {
  const api = warApi();
  e.speed = DASH.speed;
  api.steerToward(e, sub(e.exit, e.pos), dt, false, e.stats);
  if (dist(e.pos, e.exit) > 400) return;
  e.gone = true;
  const op = g.op;
  if (!op || op.kind !== 'dash') return;
  op.escaped += 1;
  if (op.escaped <= op.allow) {
    api.toast(g, 'Một máy bay trinh sát đã thoát!', 'bad');
    return;
  }
  op.failed = true;
  op.over = true;
  for (const o of g.enemies) o.gone = true;
  api.toast(g, 'Máy bay trinh sát đã thoát: ảnh chụp căn cứ đã về tay địch', 'bad');
  api.radio(g, CMD, 'Nó thoát rồi. Toàn bộ bố trí của ta giờ nằm trên bàn của chúng.', 2);
}

/** Xe trong đoàn: đi theo các điểm của tuyến đường, né nước; tới cảng là lọt lưới. */
export function updateConvoyUnit(g, e, dt) {
  const op = g.op;
  e.moving = false;
  if (!op || op.kind !== 'convoy' || op.over) return;
  if ((e.waitT -= dt) > 0) return;
  const P = op.route[Math.min(e.wp, op.route.length - 1)];
  const dx = P.x - e.pos.x;
  const dz = P.z - e.pos.z;
  if (Math.hypot(dx, dz) < CONVOY.reach) {
    e.wp += 1;
    if (e.wp < op.route.length) return;
    convoyLeak(g, e);
    return;
  }
  const want = Math.atan2(dx, -dz);
  let yaw = want;
  for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
    const a = want + off;
    if (groundHeight(e.pos.x + Math.sin(a) * 14, e.pos.z - Math.cos(a) * 14) > 3) {
      yaw = a;
      break;
    }
  }
  const turn = Math.atan2(Math.sin(yaw - e.yaw), Math.cos(yaw - e.yaw));
  e.yaw += Math.max(-dt * 0.8, Math.min(dt * 0.8, turn));
  e.aimYaw = e.yaw;
  e.pos.x += Math.sin(e.yaw) * CONVOY.speed * dt;
  e.pos.z -= Math.cos(e.yaw) * CONVOY.speed * dt;
  e.pos.y = groundHeight(e.pos.x, e.pos.z) + GROUND[e.kind].aim;
  e.moving = true;
}

function convoyLeak(g, e) {
  const op = g.op;
  e.gone = true;
  op.escaped += 1;
  const api = warApi();
  if (op.escaped <= op.allow) {
    api.toast(g, 'Một xe đã lọt tới cảng ({n}/{a})', 'bad', { n: op.escaped, a: op.allow });
    api.radio(g, CMD, pick(g, OPS_LINES.convoyLeak), 1);
    return;
  }
  op.failed = true;
  op.over = true;
  for (const o of g.enemies) o.gone = true;
  api.toast(g, 'Quá nhiều xe tới được cảng: nhiệm vụ thất bại', 'bad');
  api.radio(g, CMD, 'Hàng tiếp tế đã lên tàu. Chúng ta để lọt quá nhiều.', 2);
}

/** Bệ phóng di động: ẩn, dựng tên lửa (lộ), phóng, đứng lộ, chạy sang chỗ khác, lại ẩn. */
export function updateTel(g, e, dt) {
  const op = g.op;
  const api = warApi();
  const p = g.player;
  e.phaseT -= dt;
  e.moving = false;
  // Bay thấp quét gần là phát hiện được bệ đang ẩn (như phi công trinh sát bằng mắt).
  if (e.hidden && !g.over) {
    const d = Math.hypot(p.pos.x - e.pos.x, p.pos.z - e.pos.z);
    if (d < HUNT.spotR && p.pos.y - groundHeight(p.pos.x, p.pos.z) < HUNT.spotAgl) {
      e.hidden = false;
      e.seenUntil = g.t + HUNT.spotT;
      api.toast(g, 'Phát hiện bệ phóng đang ẩn nấp!', 'good');
      api.radio(g, CMD, pick(g, OPS_LINES.telSpot), 1);
    }
  }
  if (e.phase === 'hide') {
    if (!e.hidden && g.t > e.seenUntil) e.hidden = true;
    if (e.phaseT > 0) return;
    e.phase = 'erect';
    e.phaseT = HUNT.erect;
    e.hidden = false;
    api.toast(g, 'Bệ phóng đang dựng tên lửa ở hướng {c} giờ! Diệt nó trước khi phóng!', 'bad', { c: clockTo(p, e.pos).clock });
    api.radio(g, CMD, pick(g, OPS_LINES.telErect), 1);
    g.events.push({ type: 'baseWarn' });
    return;
  }
  if (e.phase === 'erect') {
    e.erect = Math.min(1, 1 - e.phaseT / HUNT.erect);
    if (e.phaseT > 0) return;
    e.phase = 'exposed';
    e.phaseT = HUNT.exposed;
    e.loaded = false;
    const top = v3(e.pos.x + Math.sin(e.yaw) * 2, e.pos.y + 12, e.pos.z - Math.cos(e.yaw) * 2);
    g.events.push({ type: 'ballistic', pos: top });
    if (op?.kind === 'hunt') {
      op.inbound.push(g.t + HUNT.flight);
      op.launches += 1;
    }
    api.toast(g, 'Tên lửa đạn đạo đã phóng! Trúng căn cứ sau {s} giây', 'bad', { s: HUNT.flight });
    api.radio(g, CMD, pick(g, OPS_LINES.telLaunch), 1);
    return;
  }
  if (e.phase === 'exposed') {
    e.erect = Math.max(0, e.erect - dt / 5);
    if (e.phaseT > 0) return;
    e.phase = 'move';
    e.erect = 0;
    const a = rand(g, 0, Math.PI * 2);
    const to = landNear(g, { x: e.pos.x + Math.sin(a) * HUNT.move, y: 0, z: e.pos.z - Math.cos(a) * HUNT.move }, 1, 120)[0];
    e.to = to;
    return;
  }
  // chạy sang chỗ ẩn mới; tới nơi (hoặc hết giờ) thì nạp tên lửa mới và ẩn đi
  const dx = e.to.x - e.pos.x;
  const dz = e.to.z - e.pos.z;
  if (Math.hypot(dx, dz) < 15 || e.phaseT < -40) {
    e.phase = 'hide';
    e.hidden = true;
    e.loaded = true;
    e.phaseT = rand(g, ...HUNT.hide);
    return;
  }
  const want = Math.atan2(dx, -dz);
  const turn = Math.atan2(Math.sin(want - e.yaw), Math.cos(want - e.yaw));
  e.yaw += Math.max(-dt, Math.min(dt, turn));
  const nx = e.pos.x + Math.sin(e.yaw) * HUNT.speed * dt;
  const nz = e.pos.z - Math.cos(e.yaw) * HUNT.speed * dt;
  if (groundHeight(nx, nz) > 3) {
    e.pos.x = nx;
    e.pos.z = nz;
  } else e.to = { x: e.pos.x, z: e.pos.z };
  e.pos.y = groundHeight(e.pos.x, e.pos.z) + GROUND.tel.aim;
  e.moving = true;
}

/** Mỗi khung của nhiệm vụ chương 3 đang chạy. */
export function updateOps(g, dt) {
  const op = g.op;
  if (!op || op.over) return;
  const api = warApi();
  if (op.kind === 'salvo') {
    if (op.left > 0 && g.t >= op.nextAt) {
      launchSalvo(g, op);
      op.nextAt = g.t + op.every;
    }
    if (op.left <= 0 && !g.enemies.some((e) => e.kind === 'cruise' && alive(e))) {
      op.over = true;
      api.toast(g, 'Không còn tên lửa nào trên trời!', 'good');
    }
  } else if (op.kind === 'dash') {
    if (op.cur && !alive(op.cur)) {
      op.cur = null;
      if (op.left > 0) op.nextAt = g.t + DASH.gap;
    }
    if (!op.cur && op.left > 0 && op.nextAt != null && g.t >= op.nextAt) launchDash(g, op);
    if (!op.cur && op.left <= 0) op.over = true;
  } else if (op.kind === 'holdout') holdTick(g, op, dt);
  else if (op.kind === 'convoy') {
    if (!g.enemies.some((e) => e.convoy && alive(e))) {
      op.over = true;
      // đoàn xe bị xoá sổ: phòng không đi kèm rút vào rừng, đợt kết thúc
      for (const e of g.enemies) if (e.ground) e.gone = true;
      api.toast(g, 'Đoàn xe bị xoá sổ!', 'good');
    }
  } else if (op.kind === 'hunt') {
    while (op.inbound.length && g.t >= op.inbound[0]) {
      op.inbound.shift();
      api.hitBase(g, HUNT.dmg, 3, 'Tên lửa đạn đạo đánh trúng căn cứ!');
    }
    if (!g.enemies.some((e) => e.kind === 'tel' && alive(e)) && !op.inbound.length) {
      op.over = true;
      for (const e of g.enemies) if (e.ground) e.gone = true;
      api.toast(g, 'Đã diệt hết bệ phóng tên lửa đạn đạo!', 'good');
    }
  }
}

function holdTick(g, op) {
  const api = warApi();
  if (g.t >= op.end) {
    op.over = true;
    // hết giờ: địch rút lui (biến khỏi trận), đoàn tàu đã ra khơi an toàn
    for (const e of g.enemies) e.gone = true;
    api.toast(g, 'Trụ vững thành công! Địch rút lui', 'good');
    api.radio(g, CMD, 'Đoàn tàu đã ra khơi an toàn. Bạn vừa giữ cả bầu trời.', 2);
    return;
  }
  const air = g.enemies.filter((e) => !e.ground && alive(e)).length;
  if (g.t >= op.bomberAt) {
    op.bomberAt = g.t + HOLD.bomberEvery;
    spawnEnemy(g, 'bomber');
    api.toast(g, 'Oanh tạc cơ đang lao về căn cứ!', 'bad');
  }
  if (g.t < op.nextAt || air >= HOLD.max) return;
  // càng về cuối địch tới càng dày
  const left = (op.end - g.t) / op.total;
  op.nextAt = g.t + HOLD.every * (0.55 + 0.45 * left) * rand(g, 0.8, 1.2);
  if (g.rng() < 0.6) spawnEnemy(g, 'fighter');
  else for (let i = 0; i < 2; i++) spawnEnemy(g, 'drone');
  if (g.rng() < 0.3) api.radio(g, CMD, pick(g, OPS_LINES.hold), 1);
}

/** Đợt có đang chờ việc khác ngoài hạ hết địch không. */
export function opsBusy(g) {
  const op = g.op;
  if (!op || op.over) return false;
  if (op.kind === 'salvo') return op.left > 0;
  if (op.kind === 'dash') return op.left > 0 || !!op.cur;
  if (op.kind === 'holdout') return true;
  if (op.kind === 'hunt') return op.inbound.length > 0;
  return false;
}

/** Ước lượng giây còn lại trước khi máy bay trinh sát thoát (để HUD nhắc). */
export function dashEta(e) {
  return e?.exit ? Math.max(0, Math.round((dist(e.pos, e.exit) - 400) / DASH.speed)) : 0;
}


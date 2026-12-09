// Toàn bộ logic game: bay, bắn, tên lửa, AI địch, các đợt tấn công. Không đụng DOM hay Three.js,
// để test được bằng `node --test`. Đơn vị: mét, giây, radian.

import { AIRCRAFT, AIRCRAFT_ORDER } from './aircraft.js';
import {
  DEG, add, angleBetween, clamp, dist, forwardOf, len, makeRng, norm, rotateToward, scale, sub, v3, wrapAngle, yawPitchOf,
} from './math.js';
import { groundHeight } from './islands.js';
import { CINE, vtolPose } from './vtol.js';

/** Bán kính vùng tác chiến tính từ căn cứ (gốc toạ độ). */
export const ARENA_R = 4500;
/** Thấp hơn độ cao này là chạm mặt biển. */
export const CRASH_Y = 12;
export const MAX_BANK = 80 * DEG;
const MAX_PITCH = 75 * DEG;
const CEILING = 4000;

const GUN = { range: 900, rate: 0.07, fireCone: 6 * DEG, hitAssist: 2.2 * DEG, size: 10 };
const LOCK = { cone: 24 * DEG, range: 3200, time: 1.0 };
const MISSILE = { speed: 430, life: 10, hitR: 16, turnPlayer: 60 * DEG, turnEnemy: 34 * DEG, dmgPlayer: 100, dmgEnemy: 40 };
const FLARES = 6;
const BOOST_DRAIN = 0.2;
const BOOST_REGEN = 0.12;

const DRONE = { speed: 110, turn: 18, hp: 25, score: 100 };
const FIGHTER_SCORE = 300;
/** Oanh tạc cơ (phe địch hư cấu): chậm, bền, bay thẳng tới căn cứ, có xạ thủ đuôi. */
const BOMBER = { speed: 150, turn: 9, hp: 160, score: 500, bombRange: 380, baseDamage: 34 };
const ACE = { hpK: 2.5, score: 1500, flareChance: 0.65 };
/** Biệt danh hư cấu của phi công át chủ bài phe địch. */
export const ACE_NAMES = ['Bão Thép', 'Diều Hâu Đen', 'Sói Xám', 'Rắn Lục', 'Sấm Sét'];
/** Hạ địch liên tiếp trong khoảng này (giây) thì tăng hệ số điểm, tối đa x5. */
export const STREAK_WINDOW = 7;
const DODGE_BONUS = 150;
/** Máy bay cảnh báo sớm (hư cấu): bay vòng tuần tra xa căn cứ, thấy người chơi thì tháo chạy. */
const AWACS = { speed: 140, flee: 185, hp: 140, score: 1500, orbitR: 1300, alt: 2600, spotR: 3600, callEvery: 22 };
/** Cụm tàu hư cấu: tàu sân bay phóng tiêm kích, khu trục hạm có pháo phòng không, tên lửa phòng không và tên lửa hành trình. */
const SHIP = {
  carrier: { name: 'Tàu sân bay', hp: 1400, score: 3000, speed: 9, size: 70, aimY: 12, launchEvery: 26 },
  destroyer: { name: 'Khu trục hạm', hp: 500, score: 1200, speed: 9, size: 35, aimY: 8, cruiseEvery: 30 },
};
/** Vỏ thép: pháo ít tác dụng, tên lửa gây sát thương gấp ba. */
const ARMOR = { gun: 0.4, missile: 3 };
const FLAK = { range: 2600, rate: 0.5, dmg: 7, blast: 30, low: 120 };
const CRUISE = { speed: 230, hp: 12, score: 250, alt: 35, baseDamage: 12 };
/** Số đợt trong một vòng nhiệm vụ. */
export const MISSION_CYCLE = 6;

export function createGame({ plane = 'f16', seed = Date.now(), cine = true } = {}) {
  const spec = AIRCRAFT[plane] ?? AIRCRAFT.f16;
  const s = spec.stats;
  const g = {
    rng: makeRng(seed),
    t: 0,
    spec,
    player: {
      pos: v3(0, 900, 600),
      yaw: 0,
      pitch: 0,
      bank: 0,
      speed: s.cruise,
      hp: s.hp,
      maxHp: s.hp,
      missiles: s.missiles,
      flares: FLARES,
      boost: 1,
      boosting: false,
      gunCd: 0,
      missileCd: 0,
      lock: { target: null, t: 0, locked: false },
      firing: false,
      stovl: 0,
      gear: 0,
      fan: 0,
    },
    enemies: [],
    missiles: [],
    flares: [],
    tracers: [],
    nextId: 1,
    wave: 0,
    nextWaveAt: 2,
    score: 0,
    kills: 0,
    toasts: [],
    /** Sự kiện một lần cho lớp hiển thị và âm thanh; main.js đọc rồi xoá. */
    events: [],
    warn: { missile: false, low: false, out: false },
    over: false,
    /** Căn cứ trên đảo ở gốc toạ độ: oanh tạc cơ lọt tới thì mất máu, hết máu là thua. */
    base: { hp: 100, max: 100 },
    mission: 'dogfight',
    streak: { n: 0, until: 0 },
    bestStreak: 0,
    shots: 0,
    hits: 0,
    dodges: 0,
    hitMarkT: -9,
    killT: -9,
    killMult: 1,
    overReason: null,
    /** Cảnh dàn dựng đang chạy (F-35B cất/hạ cánh thẳng đứng): { kind, t, skip }. */
    cine: null,
    /** Xác tàu đang chìm (chỉ để hiển thị và nổ phụ). */
    wrecks: [],
    /** Thời điểm người chơi bắt đầu tự lái (sau cảnh cất cánh). */
    playT: 0,
  };
  if (spec.stovl && cine) startCine(g, 'takeoff');
  return g;
}

// ---------- cảnh cất / hạ cánh thẳng đứng ----------

function startCine(g, kind) {
  g.cine = { kind, t: 0, skip: false };
  g.nextWaveAt = null;
  g.missiles = [];
  g.flares = [];
  g.tracers = [];
  g.player.lock = { target: null, t: 0, locked: false };
  g.player.firing = false;
  applyPose(g);
  if (kind === 'land') toast(g, 'Về căn cứ hạ cánh thẳng đứng, tiếp đạn', 'good');
}

function applyPose(g) {
  const p = g.player;
  const q = vtolPose(g.cine.kind, g.cine.t, g.spec.stats.cruise);
  p.pos = { ...q.pos };
  p.yaw = q.yaw;
  p.pitch = q.pitch;
  p.bank = q.bank;
  p.speed = q.speed;
  p.stovl = q.stovl;
  p.gear = q.gear;
  p.fan = q.fan;
  g.cine.phase = q.phase;
}

function updateCine(g, dt) {
  const c = g.cine;
  c.t += c.skip ? 99 : dt;
  c.skip = false;
  g.warn = { missile: false, low: false, out: false };
  if (c.t < CINE[c.kind]) return applyPose(g);
  if (c.kind === 'land') {
    // Đứng trên sân đỗ: hồi đầy máu, nạp đủ tên lửa và mồi nhiệt, rồi cất cánh lại.
    const p = g.player;
    p.hp = p.maxHp;
    p.missiles = g.spec.stats.missiles;
    p.flares = FLARES;
    p.boost = 1;
    toast(g, 'Đã tiếp đạn, hồi đầy máu', 'good');
    startCine(g, 'takeoff');
    return;
  }
  c.t = CINE.takeoff;
  applyPose(g);
  const p = g.player;
  p.speed = Math.max(p.speed, g.spec.stats.cruise * 0.8);
  p.stovl = p.gear = p.fan = 0;
  g.cine = null;
  g.playT = g.t;
  g.nextWaveAt = g.t + 2;
}

const rand = (g, lo, hi) => lo + g.rng() * (hi - lo);
const pick = (g, arr) => arr[Math.floor(g.rng() * arr.length)];

function toast(g, text, kind = 'info') {
  g.toasts.push({ text, kind, until: g.t + 2.4 });
  if (g.toasts.length > 3) g.toasts.shift();
}

export const fwdOf = (o) => forwardOf(o.yaw, o.pitch);

/**
 * Một bước mô phỏng.
 * input: { stickX, stickY: -1..1 (phải / ngóc lên là dương), boost: bool, fire: bool (một lần), flare: bool (một lần) }
 */
export function step(g, input, dtRaw) {
  if (g.over) return g;
  const dt = Math.min(dtRaw, 0.05);
  g.t += dt;
  g.toasts = g.toasts.filter((t) => t.until > g.t);
  if (g.cine) {
    updateCine(g, dt);
    return g;
  }
  updatePlayer(g, input, dt);
  updateLock(g, dt);
  updateGun(g, dt);
  if (input.fire) fireMissile(g);
  if (input.flare) dropFlares(g);
  for (const e of g.enemies) updateEnemy(g, e, dt);
  updateMissiles(g, dt);
  updateFlares(g, dt);
  g.tracers = g.tracers.filter((tr) => (tr.life -= dt) > 0);
  g.enemies = g.enemies.filter((e) => e.hp > 0 && !e.gone);
  updateWrecks(g, dt);
  updateWaves(g);
  return g;
}

// ---------- người chơi ----------

/** Mô hình bay arcade: nghiêng cánh để rẽ, kéo cần để lên xuống, máy bay luôn "ngoan". */
function fly(o, stats, stickX, stickY, boost, dt) {
  const targetBank = clamp(stickX, -1, 1) * MAX_BANK;
  o.bank += clamp(targetBank - o.bank, -stats.roll * DEG * dt, stats.roll * DEG * dt);
  const speedK = clamp(o.speed / stats.cruise, 0.7, 1.15);
  o.yaw = wrapAngle(o.yaw + (stats.turn * DEG * Math.sin(o.bank)) / Math.sin(MAX_BANK) * speedK * dt);
  const sy = clamp(stickY, -1, 1);
  // Thả cần thì mũi tự về ngang từ từ, người mới chơi không bị chúi xuống biển.
  if (Math.abs(sy) < 0.05) o.pitch -= o.pitch * Math.min(1, 0.6 * dt);
  o.pitch = clamp(o.pitch + sy * stats.turn * 0.9 * DEG * dt, -MAX_PITCH, MAX_PITCH);
  const target = boost ? stats.max : stats.cruise;
  o.speed += (target - o.speed) * 0.7 * dt - Math.sin(o.pitch) * 12 * dt;
  o.speed = clamp(o.speed, stats.cruise * 0.55, stats.max * 1.08);
  o.pos = add(o.pos, scale(fwdOf(o), o.speed * dt));
}

function updatePlayer(g, input, dt) {
  const p = g.player;
  const s = g.spec.stats;
  const wantBoost = !!input.boost && p.boost > 0.02;
  p.boosting = wantBoost;
  p.boost = clamp(p.boost + (wantBoost ? -BOOST_DRAIN : BOOST_REGEN) * dt, 0, 1);

  let stickX = input.stickX ?? 0;
  let stickY = input.stickY ?? 0;
  // Ra khỏi vùng tác chiến: tự lái vòng về căn cứ.
  const horiz = Math.hypot(p.pos.x, p.pos.z);
  g.warn.out = horiz > ARENA_R;
  if (horiz > ARENA_R) {
    const home = yawPitchOf(v3(-p.pos.x, 0, -p.pos.z)).yaw;
    const err = wrapAngle(home - p.yaw);
    const k = clamp((horiz - ARENA_R) / 600, 0.3, 1);
    stickX = stickX * (1 - k) + clamp(err * 2, -1, 1) * k;
  }
  if (p.pos.y > CEILING) stickY = Math.min(stickY, -0.4);
  fly(p, s, stickX, stickY, wantBoost, dt);

  const v = fwdOf(p);
  // Địa hình: nhìn trước 2,5 giây để cảnh báo kéo lên trước khi đâm núi.
  const gh = groundHeight(p.pos.x, p.pos.z);
  const ahead = add(p.pos, scale(v, p.speed * 2.5));
  const ghA = groundHeight(ahead.x, ahead.z);
  g.warn.low = (p.pos.y < 100 && v.y < -0.08) || (ghA > 20 && ahead.y < ghA + 40) || (gh > 20 && p.pos.y < gh + 50);
  if (p.pos.y < Math.max(CRASH_Y, gh + 4)) {
    p.hp = 0;
    g.events.push({ type: 'explode', pos: { ...p.pos }, big: true });
    toast(g, gh > CRASH_Y ? 'Đâm vào núi!' : 'Rơi xuống biển!', 'bad');
    g.overReason = 'crash';
    gameOver(g);
  }
}

function damagePlayer(g, amount) {
  const p = g.player;
  if (g.over) return;
  p.hp = Math.max(0, p.hp - amount);
  g.lastHitT = g.t;
  g.events.push({ type: 'hit', amount });
  if (p.hp <= 0) {
    g.events.push({ type: 'explode', pos: { ...p.pos }, big: true });
    g.overReason = 'shot';
    gameOver(g);
  }
}

function gameOver(g) {
  if (g.over) return;
  g.over = true;
  g.events.push({ type: 'over' });
}

// ---------- vũ khí người chơi ----------

/** Mục tiêu gần tâm ngắm nhất trong một hình nón phía trước. */
function bestTarget(g, from, dir, cone, range) {
  let best = null;
  let bestAng = cone;
  for (const e of g.enemies) {
    const to = sub(e.pos, from);
    const d = len(to);
    if (d > range) continue;
    const a = angleBetween(dir, to);
    if (a < bestAng) {
      bestAng = a;
      best = e;
    }
  }
  return best ? { e: best, ang: bestAng } : null;
}

function updateLock(g, dt) {
  const p = g.player;
  const L = p.lock;
  const c = bestTarget(g, p.pos, fwdOf(p), LOCK.cone, LOCK.range);
  if (!c) {
    L.target = null;
    L.t = 0;
    L.locked = false;
    return;
  }
  if (L.target !== c.e) {
    L.target = c.e;
    L.t = 0;
    L.locked = false;
  }
  // Máy bay tàng hình của địch khó khoá hơn.
  L.need = c.e.stealth ? LOCK.time * 1.7 : LOCK.time;
  L.t += dt;
  if (!L.locked && L.t >= L.need) {
    L.locked = true;
    g.events.push({ type: 'locked' });
  }
}

/** Pháo tự bắn khi có mục tiêu gần tâm ngắm (điện thoại không đủ tay để vừa lái vừa giữ cò). */
function updateGun(g, dt) {
  const p = g.player;
  p.gunCd -= dt;
  const v = fwdOf(p);
  const c = bestTarget(g, p.pos, v, GUN.fireCone, GUN.range);
  p.firing = !!c;
  if (!c || p.gunCd > 0) return;
  p.gunCd = GUN.rate;
  const d = dist(c.e.pos, p.pos);
  const hit = c.ang < GUN.hitAssist + Math.atan((c.e.size ?? GUN.size) / d);
  const to = hit ? { ...c.e.pos } : add(p.pos, scale(v, GUN.range));
  g.tracers.push({ from: add(p.pos, scale(v, 12)), to, life: 0.09, enemy: false });
  g.events.push({ type: 'gun' });
  g.shots += 1;
  if (hit) {
    g.hits += 1;
    damageEnemy(g, c.e, g.spec.stats.gun, 'gun');
  }
}

function fireMissile(g) {
  const p = g.player;
  if (p.missiles <= 0 || p.missileCd > g.t) {
    if (p.missiles <= 0) toast(g, 'Hết tên lửa', 'info');
    return;
  }
  p.missiles -= 1;
  p.missileCd = g.t + 0.6;
  const v = fwdOf(p);
  g.missiles.push({
    id: g.nextId++,
    enemy: false,
    pos: add(p.pos, add(scale(v, 8), v3(0, -2, 0))),
    dir: v,
    speed: p.speed,
    target: p.lock.locked ? p.lock.target : null,
    life: MISSILE.life,
  });
  g.events.push({ type: 'missile', enemy: false });
  if (!p.lock.locked) toast(g, 'Chưa khoá mục tiêu, tên lửa bay thẳng', 'info');
}

function dropFlares(g) {
  const p = g.player;
  if (p.flares <= 0) return;
  p.flares -= 1;
  const v = fwdOf(p);
  const made = [];
  for (let i = 0; i < 3; i++) {
    const f = {
      pos: add(p.pos, scale(v, -10)),
      vel: add(scale(v, p.speed * 0.5), v3(rand(g, -40, 40), rand(g, -30, 10), rand(g, -40, 40))),
      life: 2.8,
    };
    g.flares.push(f);
    made.push(f);
  }
  g.events.push({ type: 'flare' });
  // Tên lửa địch đang bám có khả năng cao bị mồi nhiệt đánh lừa.
  for (const m of g.missiles) {
    if (m.enemy && m.target === p && dist(m.pos, p.pos) < 2500 && g.rng() < 0.8) {
      m.target = pick(g, made);
    }
  }
}

function enemyScore(e) {
  if (e.score) return e.score;
  if (e.ace) return ACE.score;
  if (e.kind === 'drone') return DRONE.score;
  if (e.kind === 'bomber') return BOMBER.score;
  return FIGHTER_SCORE;
}

function damageEnemy(g, e, amount, by) {
  if (e.hp <= 0) return;
  if (e.ship) amount *= ARMOR[by] ?? 1;
  e.hp -= amount;
  e.hitT = g.t;
  g.hitMarkT = g.t;
  g.events.push({ type: 'enemyHit', by });
  if (e.hp > 0) return;
  // Liên hoàn: hạ tiếp trong STREAK_WINDOW giây thì hệ số điểm tăng (tối đa x5).
  const s = g.streak;
  s.n = g.t < s.until ? s.n + 1 : 1;
  s.until = g.t + STREAK_WINDOW;
  g.bestStreak = Math.max(g.bestStreak, s.n);
  const mult = Math.min(5, s.n);
  const pts = enemyScore(e) * mult;
  g.score += pts;
  g.kills += 1;
  g.killT = g.t;
  g.killMult = mult;
  const label = e.kind === 'drone' ? 'UAV' : e.name;
  if (e.ship) g.wrecks.push({ id: g.nextId++, type: e.type, pos: { ...e.pos }, yaw: e.yaw, t: 0, boomT: 0, len: e.size * 1.8 });
  toast(g, `Hạ ${label} +${pts}${mult > 1 ? ` (liên hoàn x${mult})` : ''}`, 'good');
  g.events.push({ type: 'explode', pos: { ...e.pos }, big: e.kind !== 'drone', by });
  const last = g.enemies.every((o) => o === e || o.hp <= 0 || o.gone);
  // Chậm thời gian một chút cho những pha đáng xem: hạ bằng tên lửa, hạ trùm, hạ chiếc cuối của đợt.
  g.events.push({ type: 'kill', by, mult, ace: !!e.ace, slow: by === 'missile' || e.ace || e.boss || last });
  if (e.ace) toast(g, `Đã hạ át chủ bài "${e.callsign}"!`, 'good');
  if (e.kind === 'carrier') toast(g, 'Tàu sân bay địch đang chìm!', 'good');
  if (e.kind === 'awacs') toast(g, 'Đã hạ máy bay cảnh báo sớm! Địch mất "mắt"', 'good');
  if (g.player.lock.target === e) g.player.lock = { target: null, t: 0, locked: false };
}

// ---------- tên lửa và mồi nhiệt ----------

function updateMissiles(g, dt) {
  const p = g.player;
  for (const m of g.missiles) {
    m.speed = Math.min(MISSILE.speed, m.speed + 300 * dt);
    const tgt = m.target;
    const alive = tgt && (tgt === p ? !g.over : tgt.life != null ? tgt.life > 0 : tgt.hp > 0);
    if (alive) {
      // Ngắm vượt trước một chút theo hướng bay của mục tiêu.
      const d = dist(tgt.pos, m.pos);
      const lead = tgt.vel ? scale(tgt.vel, Math.min(1, d / m.speed)) : tgt.yaw != null ? scale(fwdOf(tgt), tgt.speed * Math.min(1, d / m.speed)) : v3();
      m.dir = rotateToward(m.dir, sub(add(tgt.pos, lead), m.pos), (m.enemy ? MISSILE.turnEnemy : MISSILE.turnPlayer) * dt);
      // Máy bay địch thả mồi nhiệt khi tên lửa của người chơi tới gần.
      if (!m.enemy && (tgt.kind === 'fighter' || tgt.kind === 'awacs') && !m.checked && d < 900) {
        m.checked = true;
        if (g.rng() < (tgt.flareChance ?? 0.3)) {
          const f = { pos: { ...tgt.pos }, vel: scale(fwdOf(tgt), tgt.speed * 0.4), life: 2.5 };
          g.flares.push(f);
          g.events.push({ type: 'flare', enemy: true });
          if (g.rng() < 0.6) m.target = f;
        }
      }
    }
    m.pos = add(m.pos, scale(m.dir, m.speed * dt));
    m.life -= dt;
    if (alive && dist(m.pos, tgt.pos) < MISSILE.hitR) {
      m.life = 0;
      if (tgt === p) {
        m.hitPlayer = true;
        damagePlayer(g, MISSILE.dmgEnemy);
        g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
        toast(g, 'Trúng tên lửa!', 'bad');
      } else if (tgt.hp != null) damageEnemy(g, tgt, MISSILE.dmgPlayer, 'missile');
      else g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
    }
    // Chạm biển hoặc núi thì nổ: lượn sát núi để cắt đuôi tên lửa địch.
    if (m.life > 0 && m.pos.y < groundHeight(m.pos.x, m.pos.z)) {
      m.life = 0;
      if (m.pos.y > 1) g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
    }
  }
  for (const m of g.missiles) {
    if (m.life <= 0 && m.atPlayer && !m.hitPlayer && !g.over) {
      g.dodges += 1;
      g.score += DODGE_BONUS;
      toast(g, `Né tên lửa +${DODGE_BONUS}`, 'good');
      g.events.push({ type: 'dodge' });
    }
  }
  g.missiles = g.missiles.filter((m) => m.life > 0);
  g.warn.missile = g.missiles.some((m) => m.enemy && m.target === p);
}

function updateFlares(g, dt) {
  for (const f of g.flares) {
    f.vel = add(scale(f.vel, 1 - 0.8 * dt), v3(0, -25 * dt, 0));
    f.pos = add(f.pos, scale(f.vel, dt));
    f.life -= dt;
  }
  g.flares = g.flares.filter((f) => f.life > 0);
}

// ---------- địch ----------

/** Độ khó tăng dần theo đợt. */
function skill(wave) {
  return {
    turn: clamp(0.7 + wave * 0.05, 0.7, 1),
    accuracy: clamp(0.2 + wave * 0.05, 0.2, 0.55),
    missiles: wave >= 3,
  };
}

export function spawnEnemy(g, kind, props = {}) {
  const p = g.player;
  const bearing = rand(g, 0, Math.PI * 2);
  const r = rand(g, 2400, 3400);
  const pos = v3(p.pos.x + Math.sin(bearing) * r, rand(g, 500, 1500), p.pos.z - Math.cos(bearing) * r);
  // Giữ trong vùng tác chiến.
  const h = Math.hypot(pos.x, pos.z);
  if (h > ARENA_R - 300) {
    pos.x *= (ARENA_R - 300) / h;
    pos.z *= (ARENA_R - 300) / h;
  }
  const face = yawPitchOf(sub(p.pos, pos));
  const base = { id: g.nextId++, kind, pos, yaw: face.yaw, pitch: 0, bank: 0, gunCd: 0, missileCd: rand(g, 6, 10), state: 'attack', stateT: 0 };
  let e;
  if (kind === 'bomber') {
    // Xuất phát ở mép vùng tác chiến, bay thẳng về căn cứ ở gốc toạ độ.
    const a = rand(g, 0, Math.PI * 2);
    const bpos = v3(Math.sin(a) * (ARENA_R - 200), rand(g, 1400, 1900), -Math.cos(a) * (ARENA_R - 200));
    e = {
      ...base, pos: bpos, yaw: yawPitchOf(v3(-bpos.x, 0, -bpos.z)).yaw,
      type: 'bomber', name: 'Oanh tạc cơ', speed: BOMBER.speed, hp: BOMBER.hp,
      stats: { cruise: BOMBER.speed, max: BOMBER.speed, turn: BOMBER.turn, roll: 25 },
      skill: { accuracy: 0.18 }, state: 'run', warned: 0,
    };
  } else if (kind === 'awacs') {
    // Vòng tuần tra quanh một điểm xa căn cứ, trên cao.
    const a = rand(g, 0, Math.PI * 2);
    const center = v3(Math.sin(a) * 3000, AWACS.alt, -Math.cos(a) * 3000);
    e = {
      ...base, pos: add(center, v3(AWACS.orbitR, 0, 0)), yaw: Math.PI, type: 'awacs', name: 'Máy bay cảnh báo sớm',
      speed: AWACS.speed, hp: AWACS.hp, score: AWACS.score, boss: true, center, state: 'orbit', callT: AWACS.callEvery,
      stats: { cruise: AWACS.speed, max: AWACS.speed, turn: 10, roll: 30 }, flareChance: 0.45, size: 18,
    };
  } else if (kind === 'carrier' || kind === 'destroyer') {
    const S = SHIP[kind];
    e = {
      ...base, type: kind, name: S.name, ship: true, speed: S.speed, hp: S.hp, score: S.score, size: S.size,
      stats: { cruise: S.speed, max: S.speed, turn: 2, roll: 5 }, state: 'sail', flakT: rand(g, 0, 1),
      missileCd: rand(g, 4, 8), launchT: 6, cruiseT: rand(g, 12, 20), boss: kind === 'carrier',
    };
  } else if (kind === 'cruise') {
    e = {
      ...base, type: 'cruise', name: 'Tên lửa hành trình', speed: CRUISE.speed, hp: CRUISE.hp, score: CRUISE.score, size: 6,
      stats: { cruise: CRUISE.speed, max: CRUISE.speed, turn: 30, roll: 120 }, state: 'run',
    };
  } else if (kind === 'drone') {
    e = { ...base, type: 'drone', name: 'UAV', speed: DRONE.speed, hp: DRONE.hp, stats: { cruise: DRONE.speed, max: DRONE.speed, turn: DRONE.turn, roll: 60 }, waypoint: null };
  } else {
    const spec = AIRCRAFT[pick(g, AIRCRAFT_ORDER)];
    const sk = skill(g.wave);
    const st = spec.stats;
    e = {
      ...base,
      type: spec.id,
      name: spec.name,
      speed: st.cruise,
      hp: Math.round(st.hp * 0.6),
      stats: { ...st, turn: st.turn * sk.turn * 0.85 },
      stealth: !!spec.stealth,
      skill: sk,
    };
  }
  Object.assign(e, props);
  e.maxHp ??= e.hp;
  g.enemies.push(e);
  return e;
}

/** Lái máy bay về một hướng mong muốn bằng cùng mô hình bay với người chơi. */
function steerToward(o, dir, dt, boost = false, stats = o.stats) {
  const want = yawPitchOf(dir);
  const yawErr = wrapAngle(want.yaw - o.yaw);
  const stickX = clamp(yawErr * 2.2, -1, 1);
  const stickY = clamp((want.pitch - o.pitch) * 3, -1, 1);
  fly(o, stats, stickX, stickY, boost, dt);
}

// ---------- đội hình ----------

/** Vị trí ô trong đội hình theo hệ trục của máy bay dẫn đầu: x sang phải, y lên, z ra sau. */
export function slotPos(lead, slot) {
  const f = forwardOf(lead.yaw, 0);
  const r = v3(Math.cos(lead.yaw), 0, Math.sin(lead.yaw));
  return add(add(lead.pos, scale(r, slot.x)), add(v3(0, slot.y, 0), scale(f, -slot.z)));
}

/** Giữ chỗ trong đội hình: chỉnh tốc độ để đuổi kịp ô, lái về điểm phía trước ô. */
function formationFly(e, lead, dt) {
  const P = slotPos(lead, e.slot);
  const lf = fwdOf(lead);
  const err = sub(P, e.pos);
  const along = err.x * lf.x + err.y * lf.y + err.z * lf.z;
  const want = clamp(lead.speed + along * 0.4, lead.speed * 0.75, lead.speed * 1.6);
  e.speed = want;
  const aim = add(P, scale(lf, Math.max(80, lead.speed * 1.5)));
  steerToward(e, sub(aim, e.pos), dt, false, { ...e.stats, cruise: want, max: want, turn: Math.max(e.stats.turn, 25) });
}

/** Tiêm kích hộ tống tách đội khi người chơi tới gần, khi bị bắn hoặc khi máy bay được hộ tống bị hạ. */
function escortBreaks(g, e) {
  const p = g.player;
  const L = e.lead;
  const gone = !L || L.hp <= 0 || L.gone;
  const near = dist(p.pos, e.pos) < 2600 || (!gone && dist(p.pos, L.pos) < 2800);
  const hurt = e.hitT != null || (!gone && L.hitT != null);
  if (!(gone || near || hurt)) return false;
  e.state = 'attack';
  e.lead = null;
  if (!g.escortBroke) {
    g.escortBroke = true;
    toast(g, 'Tiêm kích hộ tống tách đội, lao vào bạn!', 'bad');
  }
  return true;
}

/** Né núi: nếu phía trước thấp hơn đỉnh địa hình + khoảng an toàn thì kéo lên. */
function terrainSafe(e, want, margin) {
  const ahead = add(e.pos, scale(fwdOf(e), e.speed * 3));
  const top = Math.max(groundHeight(e.pos.x, e.pos.z), groundHeight(ahead.x, ahead.z));
  return e.pos.y < top + margin ? add(norm(want), v3(0, 1.2, 0)) : want;
}

function updateBomber(g, e, dt) {
  const p = g.player;
  const hd = Math.hypot(e.pos.x, e.pos.z);
  if (e.state === 'run') {
    const L = e.lead;
    if (L && L.hp > 0 && !L.gone && L.state === 'run') formationFly(e, L, dt);
    else steerToward(e, terrainSafe(e, v3(-e.pos.x, 0, -e.pos.z), 400), dt);
    for (const km of [2, 1]) {
      if (hd < km * 1000 + BOMBER.bombRange && e.warned < 3 - km) {
        e.warned = 3 - km;
        toast(g, `Oanh tạc cơ còn ${km} km tới căn cứ!`, 'bad');
        g.events.push({ type: 'baseWarn' });
      }
    }
    if (hd < BOMBER.bombRange) {
      // Thả bom: căn cứ mất máu, rồi quay đầu rút lui.
      e.state = 'egress';
      hitBase(g, BOMBER.baseDamage, 4, 'Căn cứ trúng bom!');
    }
  } else {
    steerToward(e, terrainSafe(e, v3(e.pos.x, 0, e.pos.z), 400), dt);
    if (hd > ARENA_R + 300) e.gone = true; // đã thoát
  }
  // Xạ thủ đuôi bắn khi người chơi bám phía sau.
  const toP = sub(p.pos, e.pos);
  const d = len(toP);
  const back = scale(fwdOf(e), -1);
  e.gunCd -= dt;
  if (d < 700 && angleBetween(back, toP) < 50 * DEG && e.gunCd <= 0 && !g.over) {
    e.gunCd = 0.15;
    const hit = g.rng() < e.skill.accuracy;
    g.tracers.push({ from: add(e.pos, scale(back, 15)), to: hit ? { ...p.pos } : add(e.pos, scale(norm(toP), 700)), life: 0.09, enemy: true });
    g.events.push({ type: 'enemyGun', pos: { ...e.pos } });
    if (hit) damagePlayer(g, 2);
  }
}

function hitBase(g, dmg, booms, msg) {
  g.base.hp = Math.max(0, g.base.hp - dmg);
  for (let i = 0; i < booms; i++) g.events.push({ type: 'explode', pos: v3(rand(g, -150, 300), 30, rand(g, -400, 400)), big: true });
  g.events.push({ type: 'baseHit' });
  toast(g, `${msg} Còn ${g.base.hp}%`, 'bad');
  if (g.base.hp <= 0) {
    toast(g, 'Căn cứ bị phá huỷ!', 'bad');
    g.overReason = 'base';
    gameOver(g);
  }
}

function updateAwacs(g, e, dt) {
  const p = g.player;
  const d = dist(p.pos, e.pos);
  if (e.state === 'orbit') {
    const rel = v3(e.pos.x - e.center.x, 0, e.pos.z - e.center.z);
    const r = Math.max(1, len(rel));
    const tang = v3(-rel.z / r, 0, rel.x / r);
    const want = add(tang, scale(rel, clamp((AWACS.orbitR - r) / 500, -1, 1) / r));
    want.y = clamp((AWACS.alt - e.pos.y) / 800, -0.3, 0.3);
    steerToward(e, terrainSafe(e, want, 300), dt);
    // Còn sống thì gọi thêm tiêm kích tới.
    e.callT -= dt;
    if (e.callT <= 0) {
      e.callT = AWACS.callEvery;
      if (g.enemies.filter((o) => o.kind === 'fighter').length < 4) {
        spawnEnemy(g, 'fighter');
        toast(g, 'Máy bay cảnh báo sớm gọi thêm tiêm kích!', 'warn');
      }
    }
    if (d < AWACS.spotR || e.hitT != null) {
      e.state = 'flee';
      toast(g, 'Máy bay cảnh báo sớm phát hiện bạn, đang tháo chạy!', 'warn');
    }
    return;
  }
  // Tháo chạy: quay lưng lại người chơi, hạ thấp dần, chạy hết tốc lực ra khỏi vùng tác chiến.
  const away = v3(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z);
  const out = v3(e.pos.x, 0, e.pos.z);
  const want = add(norm(away), scale(norm(out), 0.6));
  want.y = e.pos.y > 900 ? -0.12 : 0;
  steerToward(e, terrainSafe(e, want, 300), dt, true, { ...e.stats, cruise: AWACS.flee, max: AWACS.flee });
  if (Math.hypot(e.pos.x, e.pos.z) > ARENA_R + 400) {
    e.gone = true;
    toast(g, 'Máy bay cảnh báo sớm đã thoát!', 'bad');
  }
}

/** Đường biển thoáng cho cụm tàu: không có đảo trong một hành lang dài 2,4 km, rộng ±400 m. */
function findSeaLane(g) {
  for (let i = 0; i < 80; i++) {
    const a = rand(g, 0, Math.PI * 2);
    const r = rand(g, 2400, 3700);
    const pos = v3(Math.sin(a) * r, 0, -Math.cos(a) * r);
    const yaw = wrapAngle(a + Math.PI / 2 + rand(g, -0.6, 0.6) + (g.rng() < 0.5 ? Math.PI : 0));
    const f = forwardOf(yaw, 0);
    const rt = v3(Math.cos(yaw), 0, Math.sin(yaw));
    let ok = true;
    for (let k = -300; k <= 2400 && ok; k += 100) {
      for (const side of [-400, 0, 400]) {
        const q = add(add(pos, scale(f, k)), scale(rt, side));
        if (groundHeight(q.x, q.z) > 0.5 || Math.hypot(q.x, q.z) > ARENA_R - 200) {
          ok = false;
          break;
        }
      }
    }
    if (ok) return { pos, yaw };
  }
  return { pos: v3(0, 0, -(ARENA_R - 900)), yaw: Math.PI / 2 };
}

function spawnCarrierGroup(g, destroyers) {
  const lane = findSeaLane(g);
  const mk = (kind, x, z) => {
    const S = SHIP[kind];
    const pos = slotPos({ pos: lane.pos, yaw: lane.yaw }, { x, y: 0, z });
    pos.y = S.aimY;
    return spawnEnemy(g, kind, { pos, yaw: lane.yaw });
  };
  const carrier = mk('carrier', 0, 0);
  const slots = [[-320, -380], [320, -380], [0, 450]];
  for (let i = 0; i < destroyers; i++) mk('destroyer', ...slots[i % slots.length]);
  return carrier;
}

function updateShip(g, e, dt) {
  const p = g.player;
  // Hải trình: đi thẳng, gặp đảo phía trước hoặc sắp ra khỏi vùng tác chiến thì bẻ lái từ từ.
  const f = forwardOf(e.yaw, 0);
  const ahead = add(e.pos, scale(f, 700));
  if (groundHeight(ahead.x, ahead.z) > 0.5 || Math.hypot(ahead.x, ahead.z) > ARENA_R - 300) e.yaw = wrapAngle(e.yaw + 0.06 * dt);
  e.pos = add(e.pos, scale(f, e.speed * dt));
  e.pitch = 0;
  e.bank = Math.sin(g.t * 0.5 + e.id) * 0.012;
  if (g.over) return;
  const toP = sub(p.pos, e.pos);
  const d = len(toP);
  // Bay sát mặt biển: radar điều khiển hoả lực khó bắt, pháo bắn tản mát, không phóng được tên lửa phòng không.
  const low = p.pos.y < FLAK.low;
  e.flakT -= dt;
  if (d < FLAK.range && e.flakT <= 0) {
    e.flakT = FLAK.rate * (e.kind === 'carrier' ? 1.5 : 1);
    const spread = (low ? 150 : 45) + d * 0.03;
    const at = add(p.pos, scale(fwdOf(p), p.speed * 0.5 * g.rng()));
    const burst = add(at, v3(rand(g, -spread, spread), rand(g, -spread, spread) * 0.6, rand(g, -spread, spread)));
    if (burst.y < 5) burst.y = 5 + g.rng() * 20;
    g.tracers.push({ from: add(e.pos, v3(0, 10, 0)), to: burst, life: 0.08, enemy: true });
    g.events.push({ type: 'flak', pos: burst });
    if (dist(burst, p.pos) < FLAK.blast) damagePlayer(g, FLAK.dmg);
  }
  if (e.kind === 'destroyer') {
    e.missileCd -= dt;
    const inAir = g.missiles.filter((m) => m.enemy).length;
    if (!low && d < 5000 && d > 800 && e.missileCd <= 0 && inAir < 2) {
      e.missileCd = rand(g, 9, 14);
      const dir = norm(add(norm(toP), v3(0, 1.5, 0)));
      g.missiles.push({ id: g.nextId++, enemy: true, pos: add(e.pos, v3(0, 12, 0)), dir, speed: 60, target: p, life: 12, atPlayer: true });
      g.events.push({ type: 'missile', enemy: true });
      toast(g, 'Tên lửa phòng không từ tàu! Bay sát mặt biển để tránh radar', 'bad');
    }
    e.cruiseT -= dt;
    if (e.cruiseT <= 0) {
      e.cruiseT = SHIP.destroyer.cruiseEvery;
      const c = spawnEnemy(g, 'cruise', { pos: add(e.pos, v3(0, 25, 0)), yaw: yawPitchOf(v3(-e.pos.x, 0, -e.pos.z)).yaw, pitch: 0.4 });
      c.speed = 120;
      toast(g, 'Khu trục hạm phóng tên lửa hành trình vào căn cứ!', 'bad');
      g.events.push({ type: 'baseWarn' });
    }
  } else {
    // Tàu sân bay phóng tiêm kích từ đường băng chéo.
    e.launchT -= dt;
    if (e.launchT <= 0) {
      e.launchT = SHIP.carrier.launchEvery;
      if (g.enemies.filter((o) => o.fromCarrier).length < 2 + Math.floor(g.wave / MISSION_CYCLE)) {
        const pos = add(add(e.pos, scale(f, -60)), v3(0, 6, 0));
        const fi = spawnEnemy(g, 'fighter', { pos, yaw: e.yaw, pitch: 0.2, fromCarrier: true, state: 'extend', stateT: 5 });
        fi.speed = fi.stats.cruise * 0.8;
        toast(g, 'Tàu sân bay phóng tiêm kích!', 'warn');
        g.events.push({ type: 'launch', pos: { ...pos } });
      }
    }
  }
}

function updateCruise(g, e, dt) {
  const toB = v3(-e.pos.x, 0, -e.pos.z);
  const hd = len(toB);
  // Bay bám địa hình ở độ cao thấp để khó bị phát hiện.
  const f = norm(toB);
  let top = groundHeight(e.pos.x, e.pos.z);
  for (const k of [200, 400]) top = Math.max(top, groundHeight(e.pos.x + f.x * k, e.pos.z + f.z * k));
  const want = add(f, v3(0, clamp((top + CRUISE.alt - e.pos.y) / 150, -0.5, 0.8), 0));
  e.speed = Math.min(CRUISE.speed, e.speed + 60 * dt);
  steerToward(e, want, dt, false, { ...e.stats, cruise: e.speed, max: e.speed });
  if (hd < 150) {
    e.gone = true;
    g.events.push({ type: 'explode', pos: { ...e.pos }, big: true });
    hitBase(g, CRUISE.baseDamage, 2, 'Tên lửa hành trình đánh trúng căn cứ!');
  }
}

function updateWrecks(g, dt) {
  for (const w of g.wrecks) {
    w.t += dt;
    w.boomT -= dt;
    if (w.t < 6 && w.boomT <= 0) {
      // nổ phụ dọc thân tàu đang chìm
      w.boomT = 0.5 + g.rng() * 0.6;
      const f = forwardOf(w.yaw, 0);
      g.events.push({ type: 'explode', pos: add(w.pos, add(scale(f, rand(g, -0.4, 0.4) * w.len), v3(0, rand(g, 0, 12), 0))), big: g.rng() < 0.5 });
    }
  }
  g.wrecks = g.wrecks.filter((w) => w.t < 16);
}

function updateEnemy(g, e, dt) {
  const p = g.player;
  if (e.kind === 'bomber') return updateBomber(g, e, dt);
  if (e.ship) return updateShip(g, e, dt);
  if (e.kind === 'awacs') return updateAwacs(g, e, dt);
  if (e.kind === 'cruise') return updateCruise(g, e, dt);
  if (e.state === 'escort' && !escortBreaks(g, e)) return formationFly(e, e.lead, dt);
  if (e.kind === 'drone') {
    // UAV bay tuần tra giữa các điểm ngẫu nhiên, không tấn công.
    if (!e.waypoint || dist(e.waypoint, e.pos) < 250) {
      const a = rand(g, 0, Math.PI * 2);
      const r = rand(g, 500, ARENA_R - 800);
      e.waypoint = v3(Math.sin(a) * r, rand(g, 400, 1300), -Math.cos(a) * r);
    }
    steerToward(e, terrainSafe(e, sub(e.waypoint, e.pos), 150), dt);
    return;
  }

  const toP = sub(p.pos, e.pos);
  const d = len(toP);
  const v = fwdOf(e);
  e.stateT -= dt;
  const playerBehind = angleBetween(scale(v, -1), toP) < 40 * DEG && d < 1200;
  // Át chủ bài phản ứng nhanh hơn khi bị bám đuôi.
  if (e.state === 'attack' && playerBehind && e.stateT <= 0 && g.rng() < (e.ace ? 1.6 : 0.6) * dt * 3) {
    e.state = 'evade';
    e.stateT = rand(g, 1.8, 3);
    e.breakDir = g.rng() < 0.5 ? -1 : 1;
  } else if (e.state === 'attack' && d < 220) {
    e.state = 'extend';
    e.stateT = rand(g, 1.5, 2.5);
  } else if (e.state !== 'attack' && e.stateT <= 0) e.state = 'attack';

  let want;
  if (e.state === 'evade') {
    want = add(forwardOf(e.yaw + e.breakDir * 1.6, 0.15), v3());
  } else if (e.state === 'extend') {
    want = v;
  } else {
    const lead = scale(fwdOf(p), p.speed * clamp(d / 700, 0, 1.5));
    want = sub(add(p.pos, lead), e.pos);
  }
  // Không lao xuống biển, không bay ra khỏi vùng tác chiến.
  if (e.pos.y < 300) want = add(norm(want), v3(0, 0.8, 0));
  want = terrainSafe(e, want, 250);
  if (Math.hypot(e.pos.x, e.pos.z) > ARENA_R) want = add(norm(want), norm(v3(-e.pos.x, 0, -e.pos.z)));
  steerToward(e, want, dt, d > 2000);

  // Pháo.
  e.gunCd -= dt;
  const ang = angleBetween(v, toP);
  if (ang < 4 * DEG && d < 700 && e.gunCd <= 0 && !g.over) {
    e.gunCd = 0.12;
    const hit = g.rng() < e.skill.accuracy;
    g.tracers.push({ from: add(e.pos, scale(v, 10)), to: hit ? { ...p.pos } : add(e.pos, scale(v, 700)), life: 0.09, enemy: true });
    g.events.push({ type: 'enemyGun', pos: { ...e.pos } });
    if (hit) damagePlayer(g, 3);
  }
  // Tên lửa (từ đợt 3), mỗi lúc trên trời tối đa 2 quả bám người chơi.
  e.missileCd -= dt;
  const inAir = g.missiles.filter((m) => m.enemy).length;
  // Người chơi lái máy bay tàng hình: địch chỉ phóng tên lửa được ở cự ly gần hơn.
  // Máy bay cảnh báo sớm còn sống thì dẫn đường cho địch: tầm phóng xa hơn.
  const awacs = g.enemies.some((o) => o.kind === 'awacs' && o.hp > 0);
  const range = (g.spec.stealth ? 1500 : 2600) * (awacs ? 1.35 : 1);
  if (e.skill.missiles && ang < 15 * DEG && d > 600 && d < range && e.missileCd <= 0 && inAir < 2 && !g.over) {
    e.missileCd = e.ace ? rand(g, 6, 9) : rand(g, 10, 16);
    g.missiles.push({ id: g.nextId++, enemy: true, pos: add(e.pos, scale(v, 8)), dir: v, speed: e.speed, target: p, life: MISSILE.life, atPlayer: true });
    g.events.push({ type: 'missile', enemy: true });
    toast(g, 'Tên lửa địch! Thả mồi nhiệt hoặc rẽ gắt', 'bad');
  }
}

// ---------- các đợt tấn công ----------

/**
 * Nhiệm vụ theo đợt, lặp mỗi MISSION_CYCLE đợt:
 * 1–2 không chiến, 3 đánh chặn tổ bay oanh tạc cơ có hộ tống, 4 săn máy bay cảnh báo sớm,
 * 5 át chủ bài, 6 săn cụm tàu sân bay. Mỗi vòng sau đông địch hơn.
 */
export function waveSpec(n) {
  const c = ((n - 1) % MISSION_CYCLE) + 1;
  const round = Math.floor((n - 1) / MISSION_CYCLE);
  const w = { type: 'dogfight', drones: 0, fighters: 0, bombers: 0, escorts: 0, ace: 0, awacs: 0, carrier: 0, destroyers: 0 };
  if (c === 1) return { ...w, drones: 4, fighters: Math.min(6, round * 2) };
  if (c === 2) return { ...w, drones: 2, fighters: Math.min(6, 1 + round * 2) };
  if (c === 3) return { ...w, type: 'intercept', bombers: 2 + round, escorts: 2 + round };
  if (c === 4) return { ...w, type: 'awacs', awacs: 1, escorts: 2 + round, drones: 1 };
  if (c === 5) return { ...w, type: 'ace', drones: 2, fighters: round, ace: 1 };
  return { ...w, type: 'carrier', carrier: 1, destroyers: Math.min(3, 2 + round), fighters: 1 + round };
}

/** Tổ bay: chiếc dẫn đầu, các chiếc cùng loại bám theo, tiêm kích hộ tống ở hai bên và phía trên. */
function spawnFormation(g, lead, followers, escorts) {
  const BSLOT = [[-90, 0, 110], [90, 0, 110], [0, 0, 220], [-180, 0, 220], [180, 0, 220]];
  for (let i = 0; i < followers; i++) {
    const [x, y, z] = BSLOT[i % BSLOT.length];
    const slot = { x, y, z };
    spawnEnemy(g, lead.kind, { pos: slotPos(lead, slot), yaw: lead.yaw, lead, slot });
  }
  const ESLOT = [[-260, 60, -80], [260, 60, -80], [0, 180, 160], [-380, 120, 200], [380, 120, 200]];
  for (let i = 0; i < escorts; i++) {
    const [x, y, z] = ESLOT[i % ESLOT.length];
    const slot = { x, y, z };
    spawnEnemy(g, 'fighter', { pos: slotPos(lead, slot), yaw: lead.yaw, lead, slot, state: 'escort' });
  }
}

function spawnAce(g) {
  const spec = AIRCRAFT[pick(g, ['su57', 'f22', 'su35', 'rafale'])];
  const callsign = pick(g, ACE_NAMES);
  const st = spec.stats;
  return spawnEnemy(g, 'fighter', {
    type: spec.id,
    name: `${spec.name} "${callsign}"`,
    callsign,
    ace: true,
    boss: true,
    hp: Math.round(st.hp * 0.6 * ACE.hpK),
    stats: { ...st, turn: st.turn * 1.02 },
    stealth: !!spec.stealth,
    skill: { turn: 1.02, accuracy: 0.5, missiles: true },
    flareChance: ACE.flareChance,
  });
}

function updateWaves(g) {
  if (g.over) return;
  if (g.nextWaveAt == null && g.enemies.length === 0) {
    // Hết địch: thưởng điểm, hồi một phần máu, nạp lại tên lửa và mồi nhiệt.
    const p = g.player;
    const bonus = 200 * g.wave;
    g.score += bonus;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
    p.missiles = g.spec.stats.missiles;
    p.flares = FLARES;
    toast(g, `Hoàn thành đợt ${g.wave} +${bonus}`, 'good');
    g.events.push({ type: 'wave_clear', wave: g.wave });
    g.nextWaveAt = g.t + 4;
    // F-35B về căn cứ hạ cánh thẳng đứng sau mỗi nhiệm vụ đánh chặn hoặc hạ át chủ bài.
    if (g.spec.stovl && g.mission !== 'dogfight') startCine(g, 'land');
  }
  if (g.nextWaveAt != null && g.t >= g.nextWaveAt) {
    g.nextWaveAt = null;
    g.wave += 1;
    const w = waveSpec(g.wave);
    g.mission = w.type;
    for (let i = 0; i < w.drones; i++) spawnEnemy(g, 'drone');
    for (let i = 0; i < w.fighters; i++) spawnEnemy(g, 'fighter');
    g.escortBroke = false;
    if (w.bombers) spawnFormation(g, spawnEnemy(g, 'bomber'), w.bombers - 1, w.escorts);
    if (w.awacs) spawnFormation(g, spawnEnemy(g, 'awacs'), 0, w.escorts);
    if (w.carrier) spawnCarrierGroup(g, w.destroyers);
    let ace = null;
    if (w.ace) ace = spawnAce(g);
    if (w.type === 'intercept') toast(g, `Đợt ${g.wave} – ĐÁNH CHẶN: tổ bay ${w.bombers} oanh tạc cơ, ${w.escorts} tiêm kích hộ tống đang tới căn cứ!`, 'warn');
    else if (w.type === 'awacs') toast(g, `Đợt ${g.wave} – SĂN MÁY BAY CẢNH BÁO SỚM: hạ nó trước khi nó tháo chạy!`, 'warn');
    else if (w.type === 'carrier') toast(g, `Đợt ${g.wave} – SĂN TÀU SÂN BAY: đánh chìm cụm tàu địch. Bay sát mặt biển để tránh pháo!`, 'warn');
    else if (w.type === 'ace') toast(g, `Đợt ${g.wave} – ÁT CHỦ BÀI "${ace.callsign}" xuất hiện!`, 'warn');
    else toast(g, `Đợt ${g.wave}: ${w.fighters ? `${w.fighters} tiêm kích, ` : ''}${w.drones} UAV`, 'warn');
    g.events.push({ type: 'wave', wave: g.wave, mission: w.type });
  }
}

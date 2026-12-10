// Màn hạ cánh: người chơi tự đưa máy bay về đường băng hoặc tàu sân bay, tự giữ ga, thả càng, giữ góc
// trượt và tốc độ tiếp cận như phi công thật. Thuần logic (không DOM, không Three.js) để test được.
// Đơn vị: mét, giây, radian. Hệ toạ độ như game.js: hướng (yaw) 0 bay về phía -z.

import { AIRCRAFT } from './aircraft.js';
import { DEG, clamp, forwardOf, wrapAngle } from './math.js';
import { groundHeight } from './islands.js';

/** Bánh xe nằm thấp hơn tâm máy bay chừng này mét khi càng đã thả. */
export const GEAR_H = 1.8;
const SEA_Y = 12;

/**
 * Đường băng trên đảo căn cứ (world.js dựng ở x = 0, z từ -700 tới 700, mặt nhựa cao 19,1 m).
 * Hạ cánh về phía +z (hướng π): ngưỡng đường băng ở z = -700. Phía bắc thoáng, đường trượt 3° không
 * vướng núi; phía nam có đảo cao chắn ngang (test kiểm tra).
 */
export const RUNWAY = { x: 0, z: -700, y: 19.1, h: Math.PI, len: 1400, halfW: 25, aim: 300, gs: 3 * DEG };

/**
 * Tàu sân bay phe ta (models.js carrierModel). Boong chéo tính trong hệ toạ độ của tàu: mép đuôi ở
 * (-0,5; 116), chạy chếch 0,16 rad sang trái về phía mũi, dài 170 m, rộng 34 m, mặt boong cao 6,2 m
 * so với gốc tàu (gốc tàu đặt ở độ cao 12 m như tàu địch). Bốn sợi cáp hãm tính từ mép đuôi.
 */
export const DECK = { lx: -0.5, lz: 116, top: 6.2, angle: -0.16, len: 170, halfW: 16, aim: 72, gs: 3.5 * DEG, wires: [48, 60, 72, 84], baseY: 12 };
/** Vị trí tàu: vùng biển trống phía đông căn cứ, đường tiếp cận đi qua biển (test kiểm tra). */
export const CARRIER_AT = { x: 3000, z: 250 };

/** Bốn màn luyện tập, khó dần. preset là thời điểm trong ngày cho world.js. */
export const LEVELS = [
  { kind: 'runway', name: 'Đường băng · trời quang', wind: 0, gust: 0, turb: 0, off: 0, hdg: 0, preset: 'noon' },
  { kind: 'runway', name: 'Đường băng · gió ngang', wind: 7, gust: 3, turb: 0.8, off: 260, hdg: 9 * DEG, preset: 'dawn' },
  { kind: 'carrier', name: 'Tàu sân bay', wind: 2, gust: 1, turb: 0.4, off: 120, hdg: 4 * DEG, ship: 8, heave: 0.4, preset: 'noon' },
  { kind: 'carrier', name: 'Tàu sân bay · hoàng hôn, biển động', wind: 5, gust: 4, turb: 1.2, off: 220, hdg: 8 * DEG, ship: 11, heave: 1.6, preset: 'sunset' },
];

/** Chỉ máy bay hải quân (càng, khung và móc hãm gia cường) hạ được trên tàu; móc hãm của máy bay trên bộ chỉ để dừng khẩn cấp. */
export const carrierCapable = (spec) => !!spec?.carrier;
/** Máy bay luyện màn tàu sân bay khi máy bay đang chọn không hạ được trên tàu. */
export const NAVY_PLANE = 'fa18e';

const START_D = 4200;
const MAX_TRIES = 3;
const fwdH = (h) => ({ x: Math.sin(h), z: -Math.cos(h) });
const rightH = (h) => ({ x: Math.cos(h), z: Math.sin(h) });

function toast(g, text, kind = 'info', params) {
  g.toasts.push({ text, params, kind, until: g.t + 2.6 });
  if (g.toasts.length > 3) g.toasts.shift();
}

/** Toạ độ thế giới của một điểm (lx, lz) trên tàu. Tàu hướng yaw thì mesh xoay -yaw quanh trục y. */
function shipPoint(ship, lx, lz) {
  const c = Math.cos(ship.yaw);
  const s = Math.sin(ship.yaw);
  return { x: ship.x + lx * c - lz * s, z: ship.z + lx * s + lz * c };
}

/** Ngưỡng hạ cánh hiện tại { x, y, z, h, vy } (tàu chạy và boong nhấp nhô nên tính lại mỗi bước). */
export function siteOf(L) {
  if (L.kind === 'runway') return { x: RUNWAY.x, y: RUNWAY.y, z: RUNWAY.z, h: RUNWAY.h, vy: 0 };
  const s = L.ship;
  const p = shipPoint(s, DECK.lx, DECK.lz);
  const w = (2 * Math.PI) / 9;
  return { x: p.x, z: p.z, y: s.y + DECK.top + s.heave * Math.sin(L.t * w), h: wrapAngle(s.yaw + DECK.angle), vy: s.heave * w * Math.cos(L.t * w) };
}

const geo = (L) => (L.kind === 'runway' ? RUNWAY : DECK);

/** Vị trí máy bay so với ngưỡng: along (dọc hướng hạ cánh), cross (lệch phải), height (trên mặt hạ cánh). */
export function relOf(L, pos) {
  const S = siteOf(L);
  const f = fwdH(S.h);
  const r = rightH(S.h);
  const dx = pos.x - S.x;
  const dz = pos.z - S.z;
  return { along: dx * f.x + dz * f.z, cross: dx * r.x + dz * r.z, height: pos.y - S.y, S };
}

/**
 * Chỉ dẫn tiếp cận: góc nhìn xuống điểm chạm (độ), lệch so với góc trượt chuẩn, lệch hướng tâm (độ),
 * và số đèn trắng của PAPI (0..4; 2 là đúng góc trượt).
 */
export function guidance(L, pos) {
  const G = geo(L);
  const R = relOf(L, pos);
  const d = Math.max(1, G.aim - R.along);
  const angle = Math.atan2(R.height - GEAR_H, d) / DEG;
  const gsDev = angle - G.gs / DEG;
  const locDev = Math.atan2(R.cross, d + 600) / DEG;
  const white = gsDev > 0.5 ? 4 : gsDev > 0.17 ? 3 : gsDev > -0.17 ? 2 : gsDev > -0.5 ? 1 : 0;
  return { angle, gsDev, locDev, white, dist: G.aim - R.along, ...R };
}

/** Bắt đầu một màn hạ cánh. opts: { level (chỉ số LEVELS), campaign }. */
export function startLanding(g, kind, opts = {}) {
  const lvl = LEVELS[opts.level ?? (kind === 'carrier' ? 2 : 0)];
  const s = g.spec.stats;
  const L = {
    kind,
    level: opts.level ?? null,
    campaign: !!opts.campaign,
    preset: opts.campaign ? null : lvl.preset,
    t: 0,
    tries: opts.tries ?? 1,
    phase: 'air',
    /** Tốc độ tiếp cận và tốc độ thất tốc (m/s), tỉ lệ theo tốc độ hành trình của từng máy bay. */
    vApp: s.cruise * 0.42,
    vStall: s.cruise * 0.42 * 0.78,
    wind: lvl.wind,
    gust: lvl.gust,
    turb: lvl.turb,
    windDir: kind === 'runway' ? 1 : -1,
    off: lvl.off,
    hdg: lvl.hdg,
    lvl,
    ship: kind === 'carrier' ? { x: CARRIER_AT.x, z: CARRIER_AT.z, y: DECK.baseY, yaw: 0, speed: lvl.ship ?? 8, heave: lvl.heave ?? 0.4 } : null,
    result: null,
    msgT: 0,
    sink: 0,
    stall: false,
  };
  g.landing = L;
  g.nextWaveAt = null;
  g.missiles = [];
  g.flares = [];
  g.tracers = [];
  placeOnApproach(g, L, g.rng);
  toast(g, kind === 'carrier' ? 'Hạ cánh trên tàu sân bay: thả càng và móc hãm, bám đèn quang học' : 'Hạ cánh xuống đường băng: thả càng, bám đèn PAPI, giảm ga khi chạm đất', 'warn');
  g.events.push({ type: 'landStart', kind });
  return L;
}

/** Đặt máy bay lên đường tiếp cận cách điểm chạm START_D mét, lệch ngẫu nhiên theo độ khó. */
function placeOnApproach(g, L, rng, d = START_D) {
  const G = geo(L);
  const S = siteOf(L);
  const f = fwdH(S.h);
  const r = rightH(S.h);
  const side = rng() < 0.5 ? -1 : 1;
  const off = L.off * (0.6 + 0.4 * rng()) * side;
  const back = d - G.aim;
  const p = g.player;
  p.pos = { x: S.x - f.x * back + r.x * off, y: S.y + Math.tan(G.gs) * d + GEAR_H + (rng() - 0.3) * L.off * 0.2, z: S.z - f.z * back + r.z * off };
  p.yaw = wrapAngle(S.h - side * L.hdg);
  p.pitch = -G.gs;
  p.bank = 0;
  p.speed = L.vApp * 1.05;
  p.thr = 0.55;
  p.gear = 0;
  p.gearCmd = 0;
  p.boosting = false;
  p.man = null;
  p.pose = null;
  p.lock = { target: null, t: 0, locked: false };
  p.firing = false;
  p.stovl = 0;
  p.fan = 0;
  L.phase = 'air';
  L.prevY = p.pos.y;
  g.playT = g.t;
}

/** Gió (m/s, theo trục x/z) lúc t: gió ngang cố định cộng giật cơn. */
function windAt(L) {
  const S = siteOf(L);
  const r = rightH(S.h);
  const gust = L.gust * (Math.sin(L.t * 0.7) + 0.5 * Math.sin(L.t * 1.9 + 1)) / 1.5;
  const k = (L.wind + gust) * L.windDir;
  return { x: r.x * k, z: r.z * k };
}

/**
 * Một bước màn hạ cánh. input: stickX/stickY lái, boost (giữ) tăng ga, down (giữ) giảm ga,
 * fire hoặc gear (một lần) thả/thu càng.
 */
export function updateLanding(g, input, dt) {
  const L = g.landing;
  const p = g.player;
  L.t += dt;
  g.warn = { missile: false, low: false, out: false, locked: false };
  if (L.ship) {
    const f = forwardOf(L.ship.yaw, 0);
    L.ship.x += f.x * L.ship.speed * dt;
    L.ship.z += f.z * L.ship.speed * dt;
  }
  if (L.phase === 'done') {
    if (L.ship && L.trapRel) followDeck(L, p);
    if (L.t >= L.doneAt) finishLanding(g, true);
    return;
  }
  if (L.phase === 'reset') {
    if (L.t >= L.resetAt) placeOnApproach(g, L, g.rng, 3200);
    return;
  }
  // Ga: giữ nút tăng tốc để tăng, giữ nút mồi nhiệt (hoặc F/Ctrl) để giảm.
  if (input.boost) p.thr = Math.min(1, p.thr + 0.45 * dt);
  if (input.down) p.thr = Math.max(0, p.thr - 0.45 * dt);
  if ((input.fire || input.gear) && L.phase === 'air') {
    p.gearCmd = p.gearCmd ? 0 : 1;
    g.events.push({ type: 'gear', down: !!p.gearCmd });
  }
  p.gear = clamp(p.gear + Math.sign(p.gearCmd - p.gear) * 0.5 * dt, 0, 1);
  if (L.phase === 'air') flyAir(g, L, p, input, dt);
  else if (L.phase === 'roll' || L.phase === 'bolter') rollOut(g, L, p, input, dt);
  else if (L.phase === 'trap') trap(g, L, p, dt);
}

/** Bay trên không: mô hình tiếp cận chậm, thật hơn so với khi không chiến. */
function flyAir(g, L, p, input, dt) {
  const vA = L.vApp;
  const sx = clamp(input.stickX ?? 0, -1, 1);
  const sy = clamp(input.stickY ?? 0, -1, 1);
  const tb = sx * 35 * DEG;
  p.bank += clamp(tb - p.bank, -45 * DEG * dt, 45 * DEG * dt);
  // Vòng liệng đúng chuẩn: tốc độ đổi hướng = g·tan(nghiêng)/v.
  p.yaw = wrapAngle(p.yaw + (9.81 * Math.tan(p.bank)) / Math.max(30, p.speed) * dt);
  // Thả cần thì giữ nguyên góc ngóc (đã trim), không tự về ngang như khi không chiến.
  p.pitch = clamp(p.pitch + sy * 7 * DEG * dt, -20 * DEG, 20 * DEG);
  const gearDrag = 1 - 0.1 * p.gear;
  const target = vA * (0.45 + 1.15 * p.thr) * gearDrag;
  p.speed += ((target - p.speed) * 0.3 - Math.sin(p.pitch) * 9.81) * dt;
  p.speed = clamp(p.speed, 20, vA * 2.6);
  // Thiếu lực nâng khi chậm: chìm thêm; dưới tốc độ thất tốc thì rơi nhanh và mũi chúi xuống.
  const soft = vA * 0.92;
  let sink = Math.max(0, (soft - p.speed) / (soft - L.vStall)) ** 2 * 3;
  L.stall = p.speed < L.vStall;
  if (L.stall) {
    sink += (L.vStall - p.speed) * 0.9 + 2;
    p.pitch -= 4 * DEG * dt;
  }
  const turbV = L.turb * Math.sin(L.t * 1.3) * Math.sin(L.t * 0.37 + 2) * 2;
  const w = windAt(L);
  const f = forwardOf(p.yaw, p.pitch);
  const y0 = p.pos.y;
  p.pos = {
    x: p.pos.x + (f.x * p.speed + w.x) * dt,
    y: p.pos.y + (f.y * p.speed - sink + turbV) * dt,
    z: p.pos.z + (f.z * p.speed + w.z) * dt,
  };
  // Tốc độ chìm (m/s, dương là đi xuống), làm mượt để hiển thị.
  const vs = dt > 0 ? (y0 - p.pos.y) / dt : 0;
  L.sink += (vs - L.sink) * Math.min(1, dt * 6);
  p.gl = 1 + Math.abs(Math.tan(p.bank)) * 0.4;
  checkContact(g, L, p, vs);
  if (g.landing !== L || L.phase !== 'air') return;
  // Bay vòng lại (cố ý hoặc lỡ): qua hết đường băng mà chưa chạm, hay lệch xa khỏi đường tiếp cận.
  const R = relOf(L, p.pos);
  const G = geo(L);
  if (R.along > G.len + 150 || Math.abs(R.cross) > 1800 || R.along < -(START_D + 2500) || p.pos.y > 1500) {
    missed(g, L, R.along > G.len ? 'Bay vòng lại' : 'Lệch khỏi đường tiếp cận');
  }
}

/** Va chạm: chạm mặt hạ cánh thì xét chất lượng, chạm chỗ khác là rơi. */
function checkContact(g, L, p, vs) {
  const R = relOf(L, p.pos);
  const G = geo(L);
  const on = R.along >= 0 && R.along <= G.len && Math.abs(R.cross) <= G.halfW;
  const bottom = p.pos.y - (p.gear > 0.5 ? GEAR_H : 1.0);
  if (on && bottom <= R.S.y) return touchdown(g, L, p, vs + R.S.vy, R);
  if (L.kind === 'carrier') {
    // Thân tàu: dài 264 m, rộng chừng 60 m quanh gốc tàu; boong cao hơn mặt biển nên chạm thấp hơn boong là đâm vào tàu.
    const s = L.ship;
    const c = Math.cos(s.yaw);
    const sn = Math.sin(s.yaw);
    const dx = p.pos.x - s.x;
    const dz = p.pos.z - s.z;
    const lx = dx * c + dz * sn;
    const lz = -dx * sn + dz * c;
    if (lx > -32 && lx < 26 && lz > -134 && lz < 134 && bottom < R.S.y) {
      return crash(g, L, lz > 100 && bottom < R.S.y - 3 ? 'Đâm vào đuôi tàu!' : bottom > R.S.y - 3 ? 'Lệch khỏi boong hạ cánh, đâm vào máy bay đỗ!' : 'Đâm vào thân tàu!');
    }
  }
  const gh = groundHeight(p.pos.x, p.pos.z);
  if (p.pos.y - 1 < Math.max(SEA_Y, gh)) crash(g, L, gh > SEA_Y ? (L.kind === 'runway' && R.along < 0 ? 'Chạm đất trước đường băng!' : 'Đâm xuống đất!') : 'Rơi xuống biển!');
}

/** Lúc bánh xe chạm: càng chưa thả, chạm quá mạnh, nghiêng hay lệch hướng nhiều là rơi. */
function touchdown(g, L, p, sinkRate, R) {
  const G = geo(L);
  const carrier = L.kind === 'carrier';
  const bankD = Math.abs(p.bank) / DEG;
  const hdgD = Math.abs(wrapAngle(p.yaw - R.S.h)) / DEG;
  const shipV = carrier ? L.ship.speed * Math.cos(DECK.angle) : 0;
  const vRel = p.speed - shipV;
  const td = { sink: sinkRate, along: R.along, cross: R.cross, bank: bankD, hdg: hdgD, speed: p.speed };
  L.td = td;
  if (p.gear < 0.95) return crash(g, L, carrier ? 'Chưa thả càng và móc hãm!' : 'Hạ cánh bằng bụng: chưa thả càng!');
  if (sinkRate > (carrier ? 7 : 5)) return crash(g, L, 'Chạm quá mạnh, gãy càng!');
  if (bankD > 12) return crash(g, L, 'Đầu cánh quệt xuống mặt đất!');
  if (hdgD > 15) return crash(g, L, 'Lệch hướng quá nhiều khi chạm đất!');
  if (vRel > L.vApp * 1.4) return crash(g, L, 'Quá nhanh, càng không chịu nổi!');
  p.pos.y = R.S.y + GEAR_H;
  p.bank = 0;
  L.sink = 0;
  g.events.push({ type: 'touchdown', sink: sinkRate, carrier, pos: { x: p.pos.x, y: R.S.y, z: p.pos.z } });
  if (!carrier) {
    // Chạm mạnh nhưng chưa gãy: hỏng nhẹ.
    if (sinkRate > 3.5) {
      p.hp = Math.max(1, p.hp - p.maxHp * 0.25);
      toast(g, 'Chạm đất mạnh! Càng bị hư hại', 'warn');
    }
    L.phase = 'roll';
    toast(g, 'Chạm đất! Giảm ga hết để phanh', 'info');
    return;
  }
  // Móc hãm ở sau bánh chính nên bắt sợi cáp đầu tiên phía trước điểm chạm (cách ít hơn 4 m về sau).
  const wire = G.wires.findIndex((wd) => wd >= R.along - 4);
  if (wire < 0) {
    L.phase = 'bolter';
    L.bolter = true;
    toast(g, 'TRƯỢT CÁP! Tăng ga hết để cất lên lại', 'bad');
    g.events.push({ type: 'bolter' });
    return;
  }
  td.wire = wire + 1;
  L.phase = 'trap';
  L.trapRel = { along: Math.max(R.along, G.wires[wire]), cross: R.cross, v: vRel };
  g.events.push({ type: 'trap', wire: wire + 1 });
}

/** Lăn trên đường băng (phanh khi giảm ga) hoặc trượt cáp trên boong (phải tăng ga để cất lên lại). */
function rollOut(g, L, p, input, dt) {
  const R = relOf(L, p.pos);
  const G = geo(L);
  const carrier = L.kind === 'carrier';
  const shipV = carrier ? L.ship.speed * Math.cos(DECK.angle) : 0;
  let vRel = p.speed - shipV;
  if (L.phase === 'roll') {
    const brake = p.thr < 0.15 ? 6.5 : p.thr < 0.4 ? 2.5 : 0.6;
    vRel = Math.max(0, vRel - brake * dt);
    p.yaw = wrapAngle(p.yaw + clamp(input.stickX ?? 0, -1, 1) * 5 * DEG * Math.min(1, vRel / 20) * dt);
  } else {
    const target = L.vApp * (0.45 + 1.15 * p.thr);
    vRel += (target - vRel) * 0.35 * dt;
  }
  p.speed = vRel + shipV;
  p.pitch += (0 - p.pitch) * Math.min(1, dt * 2);
  p.bank = 0;
  const f = fwdH(p.yaw);
  p.pos = { x: p.pos.x + f.x * p.speed * dt, y: R.S.y + GEAR_H, z: p.pos.z + f.z * p.speed * dt };
  const R2 = relOf(L, p.pos);
  if (L.phase === 'roll') {
    if (Math.abs(R2.cross) > G.halfW && vRel > 12) return crash(g, L, 'Lao khỏi đường băng!');
    if (R2.along > G.len && vRel > 15) return crash(g, L, 'Lao ra khỏi cuối đường băng!');
    if (vRel < 2) return succeed(g, L);
    return;
  }
  // Trượt cáp: tới mũi boong thì đủ tốc độ là bay tiếp, thiếu là rơi xuống biển.
  if (R2.along > G.len || Math.abs(R2.cross) > G.halfW + 2) {
    if (vRel < L.vStall) return crash(g, L, 'Không đủ tốc độ, rơi khỏi mũi tàu!');
    p.pitch = 6 * DEG;
    missed(g, L, 'Trượt cáp! Bay vòng lại');
  }
}

/** Đã móc cáp: dừng hẳn trong khoảng 2 giây, sau đó chấm điểm. */
function trap(g, L, p, dt) {
  const T = L.trapRel;
  T.v = Math.max(0, T.v - Math.max(18, T.v / 2) * dt);
  T.along += T.v * dt;
  p.pitch += (0 - p.pitch) * Math.min(1, dt * 3);
  followDeck(L, p);
  p.speed = T.v + L.ship.speed;
  if (T.v <= 0) succeed(g, L);
}

function followDeck(L, p) {
  const S = siteOf(L);
  const f = fwdH(S.h);
  const r = rightH(S.h);
  const T = L.trapRel;
  p.pos = { x: S.x + f.x * T.along + r.x * T.cross, y: S.y + GEAR_H, z: S.z + f.z * T.along + r.z * T.cross };
  p.yaw = S.h;
}

/** Bay vòng lại: mất một lượt (nhiên liệu chỉ đủ MAX_TRIES lượt), đưa về đường tiếp cận. */
function missed(g, L, why) {
  L.tries += 1;
  if (L.tries > MAX_TRIES) return crash(g, L, 'Hết nhiên liệu! Phi công phải nhảy dù', 'fuel');
  toast(g, why, 'warn');
  toast(g, 'Lượt tiếp cận {n}/{max}', 'info', { n: L.tries, max: MAX_TRIES });
  L.phase = 'reset';
  L.resetAt = L.t + 2.5;
  g.events.push({ type: 'goAround' });
}

/** Chấm điểm kiểu sĩ quan hướng dẫn hạ cánh (LSO): điểm chạm, tốc độ chìm, lệch tâm, nghiêng, tốc độ. */
export function gradeLanding(kind, td, vApp) {
  const G = kind === 'runway' ? RUNWAY : DECK;
  let pen = Math.abs(td.cross) / (kind === 'runway' ? 5 : 3) + td.bank / 5 + Math.max(0, Math.abs(td.speed - vApp) / vApp - 0.08) * 10;
  if (kind === 'runway') pen += Math.abs(td.along - G.aim) / 120 + Math.max(0, td.sink - 1.5) * 0.6;
  else pen += [1.8, 0.8, 0, 0.8][td.wire - 1] + Math.max(0, td.sink - 4.5) * 0.5;
  const grade = pen < 0.8 ? 'XUẤT SẮC' : pen < 1.8 ? 'TỐT' : pen < 3 ? 'ĐẠT' : 'NGUY HIỂM';
  return { pen, grade };
}

function succeed(g, L) {
  const p = g.player;
  const { pen, grade } = gradeLanding(L.kind, L.td, L.vApp);
  const base = L.kind === 'carrier' ? 2500 : 1500;
  const points = Math.max(100, Math.round(base * Math.max(0.2, 1 - pen / 5)) - (L.tries - 1) * 300);
  g.score += points;
  g.landings = (g.landings ?? 0) + 1;
  L.result = { grade, points, ...L.td, tries: L.tries, kind: L.kind };
  g.lastLanding = L.result;
  p.speed = L.ship ? L.ship.speed : 0;
  if (L.kind === 'runway') L.trapRel = null;
  L.phase = 'done';
  L.doneAt = L.t + 4;
  toast(g, 'Hạ cánh {grade} +{points}', 'good', { grade, points });
  g.events.push({ type: 'landed', grade, points });
}

function crash(g, L, why, reason = 'crash') {
  const p = g.player;
  p.hp = 0;
  if (reason === 'crash') g.events.push({ type: 'explode', pos: { ...p.pos }, big: true });
  toast(g, why, 'bad');
  L.phase = 'crashed';
  L.result = { crashed: true, why, kind: L.kind };
  g.lastLanding = L.result;
  g.overReason = reason === 'fuel' ? 'fuel' : 'landCrash';
  if (!g.over) {
    g.over = true;
    g.events.push({ type: 'over' });
  }
}

/** Kết thúc màn: luyện tập thì sang màn kế (hết thì xong), chiến dịch thì tiếp đạn rồi cất cánh đánh tiếp. */
function finishLanding(g, ok) {
  const L = g.landing;
  if (!ok) return;
  const p = g.player;
  if (!L.campaign) {
    const next = (L.level ?? 0) + 1;
    if (next < LEVELS.length) {
      const k = LEVELS[next].kind;
      // Màn tàu sân bay cần máy bay hải quân.
      if (k === 'carrier' && !carrierCapable(g.spec)) switchPlane(g, NAVY_PLANE);
      startLanding(g, k, { level: next });
      return;
    }
    g.landing = null;
    g.overReason = 'trainDone';
    g.over = true;
    g.events.push({ type: 'over' });
    return;
  }
  // Chiến dịch: hồi đầy máu, nạp đủ tên lửa, cất cánh lại từ chỗ vừa đáp.
  p.hp = p.maxHp;
  p.missiles = p.maxMissiles;
  p.boost = 1;
  const S = siteOf(L);
  const f = fwdH(S.h);
  p.pos = { x: S.x + f.x * (geo(L).len + 300), y: S.y + 120, z: S.z + f.z * (geo(L).len + 300) };
  p.yaw = S.h;
  p.pitch = 8 * DEG;
  p.bank = 0;
  p.speed = g.spec.stats.cruise;
  p.gear = p.gearCmd = 0;
  g.landing = null;
  g.playT = g.t;
  g.nextWaveAt = g.t + 3;
  toast(g, 'Đã tiếp đạn, hồi đầy máu. Cất cánh!', 'good');
}

/** Đổi máy bay giữa các màn luyện tập (chỉ dùng khi sang màn tàu sân bay). */
export function switchPlane(g, id) {
  const spec = AIRCRAFT[id];
  g.spec = spec;
  g.pstats = { ...spec.stats };
  const p = g.player;
  p.hp = p.maxHp = spec.stats.hp;
  p.missiles = p.maxMissiles = spec.stats.missiles;
  p.stealth = spec.stealth ?? 0;
  toast(g, 'Đổi sang {name}: màn này cần máy bay hải quân có móc hãm', 'info', { name: spec.name });
}

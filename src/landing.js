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

/**
 * Khí động học khi tiếp cận (càng, cánh tà đã thả), tính theo đơn vị g. Máy bay bay theo góc đường bay (gam),
 * còn mũi (pitch) ngóc cao hơn một góc tấn alpha = pitch - gam. Lực nâng = (v / vApp)² · (alpha - a0) / (aoa - a0):
 * ở đúng tốc độ tiếp cận, đúng góc tấn `aoa` thì lực nâng vừa bằng trọng lượng.
 * - Chậm hơn thì phải ngóc mũi nhiều hơn; vượt `stall` thì lực nâng sụt, mũi chúi (thất tốc).
 * - Lực cản: cản hình dạng tăng theo v², cản cảm ứng tăng khi chậm (lực nâng² / v²), càng thêm `gear`. Bay chậm
 *   quá thì càng chậm càng cản ("phía sau đường cong lực đẩy"): phải thêm ga, không chỉ kéo mũi.
 * - Lực đẩy tối đa `tmax` g (không đốt sau); động cơ phản lực tăng / giảm lực đẩy trễ chừng `spool` giây.
 * - Sát mặt đất (dưới nửa sải cánh) có đệm khí: lực nâng tăng tới `ge`, cản cảm ứng giảm, máy bay "lướt" thêm.
 */
export const AERO = { aoa: 8 * DEG, a0: -2 * DEG, stall: 16 * DEG, cdp: 0.07, cdi: 0.07, gear: 0.04, tmax: 0.33, spool: 1.2, ge: 0.14, roll: 0.02, brake: 0.6, aeroBrake: 0.2 };
/** Lực đẩy (0..1) cần để giữ đường trượt ở tốc độ tiếp cận khi càng đã thả. */
export const THR_APP = (AERO.cdp + AERO.cdi + AERO.gear - Math.sin(3 * DEG)) / AERO.tmax;
/** Tốc độ chìm lúc chạm (m/s): quá `runway` / `carrier` là gãy càng; quá `hurt*` thì hư hại (mất máu). */
export const SINK = { runway: 8, carrier: 11, hurtRunway: 5, hurtCarrier: 8.5 };
/**
 * Dù hãm (máy bay có `chute` trong aircraft.js, chỉ dùng trên đường băng): bung sau khi chạm đất, cần `open` giây để
 * phồng hết, lực hãm `drag` g ở tốc độ tiếp cận và giảm theo bình phương tốc độ. Bung khi còn nhanh hơn `maxV` lần
 * tốc độ tiếp cận thì dù bị xé rách. Gió ngang thổi dù về phía xuôi gió nên mũi máy bay quay về phía gió (`wv` rad/s
 * cho mỗi m/s gió ngang). Chậm dưới `off` m/s thì phi công cắt dù.
 */
export const CHUTE = { drag: 0.3, open: 0.8, maxV: 1.25, wv: 0.005, off: 10 };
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

/**
 * Ngưỡng hạ cánh hiện tại { x, y, z, h, vy } (tàu chạy và boong nhấp nhô nên tính lại mỗi bước).
 * stab: bỏ phần nhấp nhô (đèn quang học trên tàu được ổn định bằng con quay, chỉ đường trượt trung bình).
 */
export function siteOf(L, stab = false) {
  if (L.kind === 'runway') return { x: RUNWAY.x, y: RUNWAY.y, z: RUNWAY.z, h: RUNWAY.h, vy: 0 };
  const s = L.ship;
  const p = shipPoint(s, DECK.lx, DECK.lz);
  const w = (2 * Math.PI) / 9;
  const k = stab ? 0 : 1;
  return { x: p.x, z: p.z, y: s.y + DECK.top + k * s.heave * Math.sin(L.t * w), h: wrapAngle(s.yaw + DECK.angle), vy: k * s.heave * w * Math.cos(L.t * w) };
}

const geo = (L) => (L.kind === 'runway' ? RUNWAY : DECK);

/** Vị trí máy bay so với ngưỡng: along (dọc hướng hạ cánh), cross (lệch phải), height (trên mặt hạ cánh). */
export function relOf(L, pos, stab = false) {
  const S = siteOf(L, stab);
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
  const R = relOf(L, pos, true);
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
  if (kind === 'runway') {
    // Đài kiểm soát: đường băng hướng 180° nên gọi là đường băng 18; gió báo theo hướng gió thổi tới (độ la bàn).
    const w = windAt(L);
    const v = Math.hypot(w.x, w.z);
    const from = Math.round(((Math.atan2(-w.x, w.z) / DEG + 360) % 360) / 10) * 10 || 360;
    toast(g, v < 0.5 ? 'Đài: đường băng 18, lặng gió, được phép hạ cánh' : 'Đài: đường băng 18, gió {dir}° {v} m/s, được phép hạ cánh', 'info', { dir: String(from).padStart(3, '0'), v: Math.round(v) });
  } else toast(g, 'LSO: tàu ngay phía trước, gió trên boong {v} m/s. Gọi bóng khi thấy đèn', 'info', { v: Math.round(L.ship.speed + L.wind) });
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
  L.gam = -G.gs;
  p.pitch = L.gam + AERO.aoa * 0.9;
  p.bank = 0;
  p.speed = L.vApp * 1.05;
  p.thr = THR_APP;
  L.thrust = THR_APP;
  L.aoa = p.pitch - L.gam;
  L.vel = null;
  L.calls = {};
  L.callT = 0;
  L.chute = null;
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
  } else if ((input.fire || input.gear) && L.phase === 'roll' && g.spec.chute && !L.chute) deployChute(g, L, p);
  p.gear = clamp(p.gear + Math.sign(p.gearCmd - p.gear) * 0.5 * dt, 0, 1);
  if (L.phase === 'air') flyAir(g, L, p, input, dt);
  else if (L.phase === 'roll' || L.phase === 'bolter') rollOut(g, L, p, input, dt);
  else if (L.phase === 'trap') trap(g, L, p, dt);
}

/** Lực đẩy thật đuổi theo cần ga với độ trễ của động cơ phản lực. */
function spool(L, p, dt) {
  L.thrust += (p.thr - L.thrust) * Math.min(1, dt / AERO.spool);
}
/** Gia tốc lực đẩy (g); ga nhỏ nhất vẫn còn chút lực đẩy (động cơ chạy không tải). */
const thrustG = (L) => Math.max(0.07, L.thrust) * AERO.tmax;

/** Hệ số lực nâng theo góc tấn (1 ở góc tấn tiếp cận chuẩn), sụt sau góc thất tốc. */
export function liftK(alpha) {
  const k = (alpha - AERO.a0) / (AERO.aoa - AERO.a0);
  if (alpha <= AERO.stall) return k;
  const kS = (AERO.stall - AERO.a0) / (AERO.aoa - AERO.a0);
  return kS * Math.max(0.45, 1 - (alpha - AERO.stall) / (8 * DEG));
}

/**
 * Luồng khí xoáy sau đuôi tàu (burble): khí bị đảo tàu và thân tàu xé ra, chừng 150–600 m sau đuôi thì giáng xuống
 * (máy bay "chìm" bất ngờ, phải thêm ga), sát đuôi tàu thì đẩy lên nhẹ. Mạnh theo gió trên boong.
 */
function burbleAt(L, along) {
  if (L.kind !== 'carrier') return 0;
  const wod = L.ship.speed + L.wind;
  const k = wod / 14;
  if (along < -600 || along > 20) return 0;
  if (along < -150) return -k * 1.4 * Math.sin(((along + 600) / 450) * Math.PI);
  return k * 0.3 * Math.sin(((along + 150) / 170) * Math.PI);
}

/** Bay trên không: lực nâng theo góc tấn và tốc độ, lực đẩy trễ, đệm khí sát đất. */
function flyAir(g, L, p, input, dt) {
  const vA = L.vApp;
  const sx = clamp(input.stickX ?? 0, -1, 1);
  const sy = clamp(input.stickY ?? 0, -1, 1);
  const tb = sx * 35 * DEG;
  p.bank += clamp(tb - p.bank, -45 * DEG * dt, 45 * DEG * dt);
  // Cần lên xuống xoay mũi (đã trim: thả cần thì giữ nguyên góc ngóc, không tự về ngang như khi không chiến).
  p.pitch = clamp(p.pitch + sy * 7 * DEG * dt, -20 * DEG, 25 * DEG);
  spool(L, p, dt);
  const R0 = relOf(L, p.pos);
  // Đệm khí: dưới nửa sải cánh (ước theo chiều dài thân) lực nâng tăng, cản cảm ứng giảm.
  const span = (g.spec.length ?? 15) * 0.65;
  const hW = Math.max(0, p.pos.y - (p.gear > 0.5 ? GEAR_H : 1) - Math.max(SEA_Y, groundHeight(p.pos.x, p.pos.z), Math.abs(R0.cross) < 40 && R0.along > -20 && R0.along < geo(L).len ? R0.S.y : -1e9));
  const ge = 1 + AERO.ge * clamp(1 - hW / (span * 0.5), 0, 1) ** 2;
  const q = (p.speed / vA) ** 2;
  let alpha = p.pitch - L.gam;
  const nL = q * liftK(alpha) * ge;
  L.stall = alpha > AERO.stall;
  if (L.stall) p.pitch -= 5 * DEG * dt; // thất tốc: mũi tự chúi xuống
  // Góc đường bay đổi theo phần lực nâng dư (nghiêng cánh thì phần nâng thẳng đứng giảm).
  L.gam += (9.81 / Math.max(25, p.speed)) * (nL * Math.cos(p.bank) - Math.cos(L.gam)) * dt;
  L.gam = clamp(L.gam, -35 * DEG, 30 * DEG);
  alpha = p.pitch - L.gam;
  L.aoa = alpha;
  // Vòng liệng: tốc độ đổi hướng = g · lực nâng · sin(nghiêng) / v.
  p.yaw = wrapAngle(p.yaw + (9.81 * nL * Math.sin(p.bank)) / Math.max(30, p.speed * Math.cos(L.gam)) * dt);
  // Tốc độ: lực đẩy - cản hình dạng - cản cảm ứng - cản càng - thành phần trọng lực dọc đường bay.
  const drag = AERO.cdp * q + (AERO.cdi * nL * nL) / Math.max(0.2, q) / ge + AERO.gear * p.gear;
  p.speed += 9.81 * (thrustG(L) - drag - Math.sin(L.gam)) * dt;
  p.speed = clamp(p.speed, 20, vA * 2.6);
  // Nhiễu động và luồng xoáy sau đuôi tàu làm máy bay chìm / nổi (gió thẳng đứng, m/s).
  const turbV = L.turb * Math.sin(L.t * 1.3) * Math.sin(L.t * 0.37 + 2) * 1.4 + burbleAt(L, R0.along);
  const w = windAt(L);
  const f = forwardOf(p.yaw, L.gam);
  const y0 = p.pos.y;
  L.vel = { x: f.x * p.speed + w.x, y: f.y * p.speed + turbV, z: f.z * p.speed + w.z };
  p.pos = { x: p.pos.x + L.vel.x * dt, y: p.pos.y + L.vel.y * dt, z: p.pos.z + L.vel.z * dt };
  // Tốc độ chìm (m/s, dương là đi xuống), làm mượt để hiển thị.
  const vs = dt > 0 ? (y0 - p.pos.y) / dt : 0;
  L.sink += (vs - L.sink) * Math.min(1, dt * 6);
  p.gl = nL;
  if (L.kind === 'carrier') lso(g, L, p);
  if (g.landing !== L || L.phase !== 'air') return;
  checkContact(g, L, p, vs);
  if (g.landing !== L || L.phase !== 'air') return;
  // Bay vòng lại (cố ý hoặc lỡ): qua hết đường băng mà chưa chạm, hay lệch xa khỏi đường tiếp cận.
  const R = relOf(L, p.pos);
  const G = geo(L);
  if (R.along > G.len + 150 || Math.abs(R.cross) > 1800 || R.along < -(START_D + 2500) || p.pos.y > 1500) {
    missed(g, L, R.along > G.len ? 'Bay vòng lại' : 'Lệch khỏi đường tiếp cận');
  }
}

/**
 * Sĩ quan hướng dẫn hạ cánh (LSO) trên tàu: gọi chỉnh khi lệch, và ra lệnh bay vòng lại (wave-off) khi ở gần mà
 * vẫn lệch nguy hiểm, chưa thả càng hay quá chậm: lúc đó cố đáp là đâm vào đuôi tàu.
 */
export const LSO = { ball: 1400, waveOff: 450, gs: 1.2, low: 1.5, high: 9, lineup: 8, every: 2.4 };
function lso(g, L, p) {
  const G = guidance(L, p.pos);
  if (G.dist < 0) return;
  if (G.dist < LSO.ball && !L.calls.ball) {
    L.calls.ball = true;
    toast(g, 'LSO: thấy bóng. Giữ góc tấn, bám quả cầu', 'info');
    return;
  }
  const slow = p.speed < L.vApp * 0.9 || L.aoa > AERO.aoa + 3 * DEG;
  if (G.dist < LSO.waveOff && G.dist > 40 && !L.calls.waveOff) {
    // Lệch so với đường trượt tính bằng mét (góc lệch phóng đại khi tới gần đuôi tàu nên không dùng góc).
    const errH = Math.tan(G.gsDev * DEG) * G.dist;
    const low = (G.gsDev < -LSO.gs && errH < -LSO.low) || (slow && errH < -LSO.low * 0.6);
    const why = p.gear < 0.95 ? 'chưa thả càng' : low ? 'quá thấp' : Math.abs(G.cross) > LSO.lineup ? 'lệch tâm boong' : errH > LSO.high ? 'quá cao' : null;
    if (why) {
      L.calls.waveOff = true;
      g.events.push({ type: 'waveOff' });
      return missed(g, L, 'LSO: BAY VÒNG LẠI! ({why})', { why: { k: why } });
    }
  }
  if (L.t < L.callT || G.dist > LSO.ball) return;
  let call = null;
  if (G.gsDev < -0.45 && slow) call = 'LSO: thấp và chậm, TĂNG GA!';
  else if (G.gsDev < -0.45) call = 'LSO: hơi thấp, thêm ga';
  else if (G.gsDev > 0.6) call = 'LSO: hơi cao, đừng chúi mũi, bớt ga';
  else if (G.locDev > 1) call = 'LSO: lệch phải, về trái cho vào tâm';
  else if (G.locDev < -1) call = 'LSO: lệch trái, về phải cho vào tâm';
  else if (slow) call = 'LSO: chậm, thêm ga';
  else if (p.speed > L.vApp * 1.12) call = 'LSO: nhanh quá, bớt ga';
  if (call) {
    toast(g, call, 'warn');
    L.callT = L.t + LSO.every;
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
  // Trôi ngang so với mặt hạ cánh (m/s): gió ngang chưa bù hết thì bánh xe bị kéo ngang lúc chạm.
  const vel = L.vel ?? { x: 0, z: 0 };
  const rr = rightH(R.S.h);
  // Trên tàu thì tính so với boong đang chạy (boong chéo nên tàu chạy cũng làm boong trượt ngang).
  const sf = carrier ? forwardOf(L.ship.yaw, 0) : null;
  const drift = vel.x * rr.x + vel.z * rr.z - (carrier ? (sf.x * rr.x + sf.z * rr.z) * L.ship.speed : 0);
  const pitchD = p.pitch / DEG;
  const td = { sink: sinkRate, along: R.along, cross: R.cross, bank: bankD, hdg: hdgD, speed: p.speed, drift, pitch: pitchD };
  L.td = td;
  if (p.gear < 0.95) return crash(g, L, carrier ? 'Chưa thả càng và móc hãm!' : 'Hạ cánh bằng bụng: chưa thả càng!');
  // Càng chịu lực kiểu arcade (cứng hơn máy bay thật): quá ngưỡng này mới gãy, thấp hơn một chút thì chỉ hư hại.
  if (sinkRate > (carrier ? SINK.carrier : SINK.runway)) return crash(g, L, 'Chạm quá mạnh, gãy càng!');
  if (bankD > 12) return crash(g, L, 'Đầu cánh quệt xuống mặt đất!');
  if (hdgD > 15) return crash(g, L, 'Lệch hướng quá nhiều khi chạm đất!');
  if (Math.abs(drift) > 9) return crash(g, L, 'Trôi ngang khi chạm, gãy càng!');
  if (vRel > L.vApp * 1.6) return crash(g, L, 'Quá nhanh, càng không chịu nổi!');
  // Bánh mũi chạm trước (mũi chúi): càng mũi yếu, chạm mạnh là gãy, nhẹ thì máy bay nảy chồm chồm.
  if (!carrier && pitchD < -0.5 && sinkRate > 4.5) return crash(g, L, 'Bánh mũi chạm trước, gãy càng mũi!');
  p.pos.y = R.S.y + GEAR_H;
  p.bank = 0;
  L.sink = 0;
  g.events.push({ type: 'touchdown', sink: sinkRate, carrier, pos: { x: p.pos.x, y: R.S.y, z: p.pos.z } });
  if (!carrier) {
    const hurt = (k, msg) => {
      p.hp = Math.max(1, p.hp - p.maxHp * k);
      toast(g, msg, 'warn');
    };
    // Chạm mạnh nhưng chưa gãy, quệt đuôi, bánh mũi chạm trước hay trôi ngang: hỏng nhẹ.
    if (sinkRate > SINK.hurtRunway) hurt(0.25, 'Chạm đất mạnh! Càng bị hư hại');
    if (pitchD > 15) hurt(0.2, 'Ngóc mũi quá cao, quệt đuôi xuống đường băng!');
    if (pitchD < -0.5) hurt(0.1, 'Bánh mũi chạm trước, máy bay nảy chồm!');
    if (Math.abs(drift) > 5) hurt(0.1, 'Trôi ngang khi chạm, lốp bị miết!');
    L.phase = 'roll';
    toast(g, 'Chạm đất! Hạ mũi, giảm ga hết để phanh', 'info');
    return;
  }
  if (sinkRate > SINK.hurtCarrier) {
    p.hp = Math.max(1, p.hp - p.maxHp * 0.25);
    toast(g, 'Chạm boong mạnh! Càng bị hư hại', 'warn');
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

/**
 * Lăn trên đường băng hoặc trượt cáp trên boong. Đường băng: sau khi chạm, mũi còn ngóc; kéo cần giữ mũi cao thì cánh
 * hãm bằng khí động (hiệu quả khi còn nhanh), thả cần thì mũi hạ dần. Bánh mũi chạm đất rồi phanh bánh mới ăn hết sức
 * và mới lái bánh mũi được. Gió ngang đẩy máy bay trôi khi còn nhanh. Trượt cáp: phải tăng ga hết để cất lên lại.
 */
function rollOut(g, L, p, input, dt) {
  const R = relOf(L, p.pos);
  const G = geo(L);
  const carrier = L.kind === 'carrier';
  const shipV = carrier ? L.ship.speed * Math.cos(DECK.angle) : 0;
  let vRel = p.speed - shipV;
  spool(L, p, dt);
  const q = (p.speed / L.vApp) ** 2;
  let crossV = 0;
  if (L.phase === 'roll') {
    const sy = clamp(input.stickY ?? 0, -1, 1);
    // Giữ mũi cao (tối đa 13°) để hãm gió chỉ khi kéo cần rõ ràng (điện thoại hơi ngửa không tính) và còn nhanh;
    // dưới ~60% tốc độ tiếp cận thì cánh lái độ cao hết sức, mũi tự hạ. Đang phanh mà không kéo thì mũi hạ nhanh hơn.
    const holdMax = 13 * DEG * clamp((vRel / L.vApp - 0.6) / 0.3, 0, 1);
    if (sy > 0.4 && p.pitch > 0.5 * DEG && p.pitch <= holdMax) p.pitch = Math.min(holdMax, p.pitch + (sy - 0.4) * 4 * DEG * dt);
    else p.pitch = Math.max(0, p.pitch - (input.down ? 6 : 4) * DEG * dt);
    const noseDown = p.pitch < 1 * DEG;
    // Phanh bánh khi đã chạm đất: ga về hết là phanh tự động hết sức (không cần giữ nút), đang giữ nút giảm ga thì
    // phanh luôn (ga còn cao thì phanh nhẹ). Còn để ga thì không phanh: động cơ đẩy máy bay lăn tiếp.
    // Mũi còn ngóc thì cánh còn nâng, bánh chính bớt bám đường nên phanh chỉ ăn một nửa.
    L.braking = !!input.down || p.thr < 0.05;
    const brakeK = !L.braking ? 0 : p.thr < 0.15 ? 1 : 0.4;
    const decel = 9.81 * (AERO.roll + AERO.cdp * q + AERO.aeroBrake * q * Math.sin(p.pitch) / Math.sin(13 * DEG) + brakeK * AERO.brake * (noseDown ? 1 : 0.5) + chuteDrag(g, L, p, q, vRel, dt) - thrustG(L));
    vRel = Math.max(0, vRel - decel * dt);
    // Lái bằng bánh mũi (khi mũi đã hạ) hoặc bằng bánh lái hướng (khi còn nhanh).
    const steer = noseDown ? 5 : 2.5 * clamp(vRel / L.vApp, 0, 1);
    p.yaw = wrapAngle(p.yaw + clamp(input.stickX ?? 0, -1, 1) * steer * DEG * Math.min(1, vRel / 20) * dt);
    const w = windAt(L);
    const rr = rightH(R.S.h);
    crossV = (w.x * rr.x + w.z * rr.z) * 0.12 * clamp(vRel / L.vApp, 0, 1);
  } else {
    vRel += 9.81 * (thrustG(L) - AERO.roll - AERO.cdp * q) * dt;
    p.pitch += (0 - p.pitch) * Math.min(1, dt * 2);
  }
  p.speed = vRel + shipV;
  p.bank = 0;
  const f = fwdH(p.yaw);
  const rr = rightH(R.S.h);
  p.pos = { x: p.pos.x + (f.x * p.speed + rr.x * crossV) * dt, y: R.S.y + GEAR_H, z: p.pos.z + (f.z * p.speed + rr.z * crossV) * dt };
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
    p.pitch = 6 * DEG + AERO.aoa;
    L.gam = 6 * DEG;
    missed(g, L, 'Trượt cáp! Bay vòng lại');
  }
}

/** Bung dù hãm (nút càng sau khi chạm đất). Còn quá nhanh thì dù rách, không hãm được. */
function deployChute(g, L, p) {
  const fast = p.speed > L.vApp * CHUTE.maxV;
  L.chute = { state: fast ? 'torn' : 'open', t: 0, k: 0, n: g.spec.chute };
  g.events.push({ type: 'chute', torn: fast });
  toast(g, fast ? 'Dù hãm bị xé rách: bung khi còn quá nhanh!' : 'Bung dù hãm!', fast ? 'bad' : 'good');
}

/** Lực hãm của dù (g) ở tốc độ tương đối q; lo phồng dù, gió ngang và cắt dù khi đã chậm. */
function chuteDrag(g, L, p, q, vRel, dt) {
  const C = L.chute;
  if (!C || C.state !== 'open') return 0;
  C.t += dt;
  C.k = clamp(C.t / CHUTE.open, 0, 1) ** 2;
  if (vRel < CHUTE.off) {
    C.state = 'off';
    toast(g, 'Cắt dù hãm', 'info');
    g.events.push({ type: 'chuteOff' });
    return 0;
  }
  // Gió ngang đẩy dù về phía xuôi gió: đuôi bị kéo theo, mũi quay về phía gió thổi tới.
  const w = windAt(L);
  const rr = rightH(siteOf(L).h);
  p.yaw = wrapAngle(p.yaw - (w.x * rr.x + w.z * rr.z) * CHUTE.wv * C.k * clamp(vRel / L.vApp, 0, 1) * dt);
  return CHUTE.drag * q * C.k;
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
function missed(g, L, why, params) {
  L.tries += 1;
  if (L.tries > MAX_TRIES) return crash(g, L, 'Hết nhiên liệu! Phi công phải nhảy dù', 'fuel');
  toast(g, why, 'warn', params);
  toast(g, 'Lượt tiếp cận {n}/{max}', 'info', { n: L.tries, max: MAX_TRIES });
  L.phase = 'reset';
  L.resetAt = L.t + 2.5;
  g.events.push({ type: 'goAround' });
}

/** Chấm điểm kiểu sĩ quan hướng dẫn hạ cánh (LSO): điểm chạm, tốc độ chìm, lệch tâm, nghiêng, tốc độ. */
export function gradeLanding(kind, td, vApp) {
  const G = kind === 'runway' ? RUNWAY : DECK;
  let pen = Math.abs(td.cross) / (kind === 'runway' ? 5 : 3) + td.bank / 5 + Math.max(0, Math.abs(td.speed - vApp) / vApp - 0.08) * 10 + Math.max(0, Math.abs(td.drift ?? 0) - 1) / 2;
  // Đường băng: nâng mũi rồi lướt trên đệm khí nên bánh chạm sau điểm ngắm; vùng chạm tốt là 50–250 m sau điểm ngắm.
  if (kind === 'runway') pen += Math.max(0, Math.abs(td.along - G.aim - 150) - 100) / 120 + Math.max(0, td.sink - 1.5) * 0.6;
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

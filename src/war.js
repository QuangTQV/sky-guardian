// Tình huống chiến tranh: hộ tống oanh tạc cơ phe ta, chế áp phòng không (SEAD), tấn công mặt đất, yểm trợ quân ta
// trên mặt đất (CAS), và mặt trận nền (pháo binh nổ xa, bộ đàm các đơn vị khác) chạy ở mọi đợt.
// Thuần logic như game.js (không DOM, không Three.js), ngẫu nhiên qua g.rng.
//
// Mục tiêu mặt đất nằm trong g.enemies với `ground: true` (bệ tên lửa, radar, pháo phòng không, kho, nhà chứa,
// sở chỉ huy), nên người chơi khoá, bắn pháo, phóng tên lửa vào chúng như với địch trên không: khoá vào mục tiêu
// mặt đất thì tên lửa đóng vai tên lửa không đối đất. Oanh tạc cơ phe ta nằm trong g.allies với kind 'escortee'.
// Phòng không địch thuộc "Liên minh Thép" hư cấu, không mô phỏng hệ thống có thật.

import { DEG, add, clamp, dist, len, makeRng, norm, scale, sub, v3, yawPitchOf } from './math.js';
import { CITY, ISLANDS, groundHeight } from './islands.js';
import { ARENA_R, STEALTH, fwdOf, spawnEnemy, stealthOf, warApi } from './game.js';
import { opsBusy, updateConvoyUnit, updateTel } from './ops.js';

/**
 * Oanh tạc cơ phe ta được hộ tống (số liệu thật lấy từ thông tin công khai của Không quân Mỹ, làm tròn):
 * B-1B Lancer: dài 44,5 m, sải cánh 41,8 m (xoè) / 24,1 m (cụp), bốn động cơ, cánh cụp xoè.
 * B-2 Spirit: dài 21 m, sải cánh 52,4 m, cánh bay (không đuôi), bốn động cơ chìm trong cánh, tàng hình.
 * speed/hp là chỉ số game, không phải số liệu thật.
 */
export const ESCORTEES = {
  b1b: { name: 'B-1B Lancer', hp: 240, speed: 150, stealth: 0, size: 26 },
  b2: { name: 'B-2 Spirit', hp: 200, speed: 140, stealth: 0.9, size: 26 },
};
/** Biệt danh hư cấu của tổ bay oanh tạc. */
export const ESCORT_NAMES = ['Thần Sấm 1', 'Thần Sấm 2'];
const ESCORT = { alt: 1500, bombR: 380, homeR: 900, raidEvery: 24 };

/** Mục tiêu mặt đất của địch (hư cấu). size: bán kính để ngắm pháo; aim: độ cao điểm ngắm trên mặt đất. */
export const GROUND = {
  sam: { name: 'Bệ phóng tên lửa phòng không', hp: 120, score: 700, size: 12, aim: 3 },
  radar: { name: 'Radar cảnh giới', hp: 90, score: 600, size: 14, aim: 6 },
  aaa: { name: 'Pháo phòng không', hp: 70, score: 400, size: 9, aim: 2 },
  depot: { name: 'Kho nhiên liệu', hp: 110, score: 500, size: 18, aim: 5 },
  hangar: { name: 'Nhà chứa máy bay', hp: 160, score: 600, size: 22, aim: 6 },
  command: { name: 'Sở chỉ huy', hp: 260, score: 1500, size: 20, aim: 6, boss: true },
  tank: { name: 'Xe tăng', hp: 75, score: 450, size: 7, aim: 2 },
  arty: { name: 'Pháo tự hành', hp: 65, score: 500, size: 8, aim: 2 },
  truck: { name: 'Xe tải tiếp tế', hp: 40, score: 350, size: 7, aim: 2 },
  tel: { name: 'Bệ phóng tên lửa đạn đạo', hp: 90, score: 1200, size: 9, aim: 2.5, boss: true },
};
/** Vỏ bê tông, thép: pháo kém hiệu quả, tên lửa (không đối đất) gây sát thương lớn. */
export const GROUND_ARMOR = { gun: 0.6, missile: 2.5 };

/**
 * Tên lửa phòng không: radar phải nhìn thấy máy bay (không bị núi che, máy bay cao hơn `minAgl` so với mặt đất
 * ngay dưới) đủ `lockTime` giây mới phóng. Tên lửa dẫn đường bằng lệnh từ radar mặt đất: radar mất dấu
 * (bay thấp, nấp sau núi) hoặc bệ phóng bị phá là tên lửa bay mù. Nhanh hơn tên lửa không đối không nhưng
 * rẽ kém hơn, nên rẽ gắt vào phút chót cũng thoát được. Mồi nhiễu (cùng nút mồi nhiệt) ít tác dụng hơn.
 */
export const SAM = { range: 5200, radarK: 1.3, lockTime: 2.6, minAgl: 70, speed: 520, accel: 280, turn: 28 * DEG, life: 14, dmg: 45, decoyK: 0.55 };
/**
 * Yểm trợ mặt đất: quân ta giữ đầu cầu đổ bộ trên đảo địch, đoàn xe tăng địch tiến vào (tốc độ `speed` m/s),
 * tới tầm `tankRange` thì bắn vào trận địa; pháo tự hành đứng xa nã đạn mỗi `artyEvery` giây (đạn bay `shellTime` s).
 * Độ trụ vững của quân ta `hold` về 0 là thất bại. Sau `second` giây địch tung thêm một tốp xe tăng.
 */
export const CAS = { hold: 100, speed: 7, tankRange: 380, tankEvery: 3.2, tankDmg: 2.2, artyEvery: 7, artyDmg: 1.6, shellTime: 2.4, second: 40, markEvery: 14 };
/** Mặt trận nền: pháo binh hai bên nã nhau trên các đảo xa, bộ đàm các phi đội khác (chỉ để tạo không khí). */
const FRONT = { fireMin: 1.2, fireMax: 4.5, chatterMin: 38, chatterMax: 70 };
/** Pháo phòng không: tầm gần, bắn chính xác hơn khi máy bay bay thấp (ngược với tên lửa phòng không). */
export const AAA = { range: 1900, rate: 0.4, dmg: 6, blast: 28, lowAgl: 500 };

const rand = (g, lo, hi) => lo + g.rng() * (hi - lo);
const pick = (g, arr) => arr[Math.floor(g.rng() * arr.length)];

/** Câu bộ đàm cho các nhiệm vụ mới (phụ đề). Biệt danh hư cấu. */
export const WAR_LINES = {
  escort: ['Thần Sấm đã cất cánh, nhiệm vụ của bạn là đưa họ tới mục tiêu và về an toàn!', 'Tổ bay oanh tạc cần yểm trợ. Đừng để tiêm kích địch tới gần họ!'],
  sead: ['Lưới phòng không địch đang chặn đường. Phá radar trước, rồi diệt các bệ tên lửa!', 'Bay thấp, nấp sau núi. Radar không thấy bạn thì tên lửa không phóng được!'],
  strike: ['Mục tiêu: sở chỉ huy và kho tàng trên đảo địch. Khoá mục tiêu mặt đất để phóng tên lửa không đối đất!', 'Đánh sập sở chỉ huy, chúng sẽ mất liên lạc toàn mặt trận!'],
  bombsAway: ['Đã thả bom! Mục tiêu bị phá huỷ, quay về căn cứ!', 'Bom đã rơi trúng mục tiêu. Đưa chúng tôi về nhà!'],
  bomberHit: ['Chúng tôi trúng đạn! Có tiêm kích bám đuôi!', 'Đang bị tấn công, cần yểm trợ ngay!'],
  bomberDown: ['Mất một oanh tạc cơ! Tổ lái đã nhảy dù!'],
  escortHome: ['Thần Sấm đã về căn cứ. Cảm ơn đã yểm trợ!'],
  samLaunch: ['Tên lửa phòng không đã phóng! Bay thấp, nấp sau núi!', 'Phát hiện tên lửa đất đối không! Cơ động ngay!'],
  radarDown: ['Radar cảnh giới đã tắt. Phòng không địch giờ là kẻ mù một nửa!'],
  commandDown: ['Sở chỉ huy địch đã sụp đổ! Mặt trận của chúng rối loạn!'],
  cas: ['Quân ta đổ bộ lên đảo đang bị xe tăng địch phản công. Diệt thiết giáp trước khi chúng tràn qua đầu cầu!', 'Bộ binh cần yểm trợ trên không ngay! Pháo địch đang nã vào trận địa!'],
  casMark: ['Khói đỏ đánh dấu xe tăng dẫn đầu, đánh ngay!', 'Đã thả khói đỏ vào đội hình địch. Mục tiêu ở chỗ khói!', 'Xe tăng địch cách trận địa vài trăm mét, khói đỏ đánh dấu!'],
  casLow: ['Chúng tôi không trụ được lâu nữa! Cần yểm trợ ngay!', 'Thương vong nặng! Xe tăng đang tràn vào!'],
  casReinf: ['Thêm một tốp thiết giáp địch đang tiến tới từ phía sau đảo!', 'Phát hiện xe tăng tăng viện của địch!'],
  casHeld: ['Đầu cầu đã giữ vững! Cảm ơn không quân!', 'Thiết giáp địch bị đánh tan. Bộ binh tiến lên!'],
  casLost: ['Đầu cầu thất thủ, quân ta đang rút ra bờ biển!'],
  // bộ đàm của các đơn vị khác trên mặt trận (biệt danh hư cấu)
  chatter: [
    ['Hải Âu 3', 'Hải Âu 3 đã hạ một tiêm kích địch ở phía đông, quay về tiếp nhiên liệu.'],
    ['Đài kiểm soát', 'Mọi đơn vị chú ý: phát hiện tổ bay lạ hướng tây bắc, độ cao năm nghìn.'],
    ['Kiếm Bạc 1', 'Kiếm Bạc 1 trúng đạn, động cơ bên phải mất lực, đang về căn cứ.'],
    ['Pháo binh', 'Pháo binh khai hoả vào toạ độ đã định. Tránh xa khu vực đảo phía nam!'],
    ['Đài kiểm soát', 'Máy bay tiếp dầu đang ở điểm hẹn, ai cần tiếp nhiên liệu báo ngay.'],
    ['Hải Âu 4', 'Đã thấy dù của tổ lái bị bắn rơi, gửi toạ độ cho trực thăng cứu hộ.'],
    ['Soái hạm', 'Hạm đội đã vào vị trí, tên lửa phòng không sẵn sàng yểm trợ.'],
    ['Kiếm Bạc 2', 'Tên lửa phòng không địch vừa phóng gần bờ biển, cẩn thận khi bay qua!'],
  ],
};

// ---------- địa hình và đảo mục tiêu ----------

/** Radar ở a nhìn thấy b không (không bị địa hình che), lấy mẫu mỗi 120 m. */
export function lineOfSight(a, b) {
  const n = Math.max(2, Math.ceil(dist(a, b) / 120));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const y = a.y + (b.y - a.y) * t;
    if (groundHeight(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > y + 2) return false;
  }
  return true;
}

/** Đảo của địch (không phải đảo căn cứ), đủ xa căn cứ và nằm gọn trong vùng tác chiến. */
export function enemyIslands() {
  return ISLANDS.filter((i) => !i.base && !i.city && Math.hypot(i.x, i.z) > 1800 && Math.hypot(i.x, i.z) + i.R < ARENA_R - 200 && i.R >= 300);
}

/**
 * Chỗ đặt các mục tiêu trên đảo: mặt đất trên mực nước, khá bằng phẳng, cách nhau ít nhất `gap` mét.
 * Trả về đúng n điểm (nới điều kiện dần nếu đảo chật).
 */
export function groundSpots(g, isl, n, gap = 110) {
  const out = [];
  for (let pass = 0; pass < 3 && out.length < n; pass++) {
    const need = gap * (1 - pass * 0.3);
    for (let i = 0; i < 160 && out.length < n; i++) {
      const a = rand(g, 0, Math.PI * 2);
      const r = isl.R * Math.sqrt(g.rng()) * 0.7;
      const x = isl.x + Math.sin(a) * r;
      const z = isl.z - Math.cos(a) * r;
      const h = groundHeight(x, z);
      if (h < 6) continue;
      const slope = Math.max(...[[8, 0], [-8, 0], [0, 8], [0, -8]].map(([dx, dz]) => Math.abs(groundHeight(x + dx, z + dz) - h)));
      if (slope > 4 + pass * 4) continue;
      if (out.some((q) => Math.hypot(q.x - x, q.z - z) < need)) continue;
      out.push({ x, y: h, z });
    }
  }
  while (out.length < n) out.push({ x: isl.x, y: groundHeight(isl.x, isl.z), z: isl.z });
  return out;
}

/** Đối tượng mục tiêu mặt đất (spawnEnemy gọi khi kind thuộc GROUND). */
export function groundUnit(g, base, kind) {
  const G = GROUND[kind];
  return {
    ...base, type: kind, name: G.name, ground: true, hp: G.hp, score: G.score, size: G.size, boss: !!G.boss,
    speed: 0, pitch: 0, bank: 0, yaw: rand(g, -Math.PI, Math.PI), stats: { cruise: 0, max: 0, turn: 0, roll: 0 },
    state: 'idle', lockT: 0, missileCd: rand(g, 2, 5), flakT: rand(g, 0, 1),
  };
}

/** Đặt một loạt mục tiêu mặt đất lên đảo. */
function placeGround(g, isl, kinds) {
  const spots = groundSpots(g, isl, kinds.length);
  return kinds.map((kind, i) => {
    const s = spots[i];
    return spawnEnemy(g, kind, { pos: v3(s.x, s.y + GROUND[kind].aim, s.z) });
  });
}

/** Chọn đảo tác chiến cho đợt: ngẫu nhiên trong các đảo địch. */
function opIsland(g) {
  const list = enemyIslands();
  return list.length ? pick(g, list) : ISLANDS[ISLANDS.length - 1];
}

// ---------- bắt đầu nhiệm vụ ----------

/** Chế áp phòng không: radar cảnh giới, các bệ tên lửa, pháo phòng không trên một đảo. */
export function startSead(g, w) {
  const isl = w.city || g.story?.m.city ? CITY : opIsland(g);
  const kinds = ['radar', ...Array(w.sams).fill('sam'), 'aaa', 'aaa'];
  placeGround(g, isl, kinds);
  g.op = { kind: 'sead', x: isl.x, z: isl.z, R: isl.R };
}

/** Tấn công mặt đất: sở chỉ huy, kho nhiên liệu, nhà chứa máy bay; có pháo và tên lửa phòng không bảo vệ. */
export function startStrike(g, w) {
  const isl = w.city || g.story?.m.city ? CITY : opIsland(g);
  const kinds = ['command', 'depot', 'depot', 'hangar', ...Array(w.targets - 4).fill('depot'), 'aaa', 'aaa', ...Array(w.sams).fill('sam')];
  placeGround(g, isl, kinds);
  g.op = { kind: 'strike', x: isl.x, z: isl.z, R: isl.R };
}

/** Điểm trên đất liền theo hướng a (rad, 0 = bắc/−z) từ tâm đảo, cách tâm frac·R, lùi vào trong nếu gặp nước. */
export function landPoint(isl, a, frac) {
  for (let r = isl.R * frac; r > 0; r -= 15) {
    const x = isl.x + Math.sin(a) * r;
    const z = isl.z - Math.cos(a) * r;
    const h = groundHeight(x, z);
    if (h > 5) return { x, y: h, z };
  }
  return { x: isl.x, y: groundHeight(isl.x, isl.z), z: isl.z };
}

/** n điểm trên đất liền quanh P trong bán kính spread, cách nhau ít nhất gap. */
export function landNear(g, P, n, spread, gap = 22) {
  const out = [];
  for (let i = 0; i < n * 40 && out.length < n; i++) {
    const x = P.x + rand(g, -spread, spread);
    const z = P.z + rand(g, -spread, spread);
    const h = groundHeight(x, z);
    if (h < 4 || out.some((q) => Math.hypot(q.x - x, q.z - z) < gap)) continue;
    out.push({ x, y: h, z });
  }
  while (out.length < n) out.push({ ...P });
  return out;
}

/** Xe tăng hoặc pháo tự hành địch tại điểm s, mũi hướng về đầu cầu quân ta. */
function armorAt(g, kind, s, op) {
  const e = spawnEnemy(g, kind, { pos: v3(s.x, s.y + GROUND[kind].aim, s.z) });
  e.yaw = Math.atan2(op.fx - s.x, -(op.fz - s.z));
  e.fireT = rand(g, 1, CAS.tankEvery + 2);
  e.speedK = rand(g, 0.85, 1.15);
  return e;
}

/**
 * Yểm trợ mặt đất: đầu cầu quân ta ở bờ đảo phía căn cứ, thiết giáp địch xuất phát từ bờ bên kia,
 * pháo tự hành đứng lại phía sau, có pháo phòng không đi kèm.
 */
export function startCas(g, w) {
  const isl = opIsland(g);
  const toBase = Math.atan2(-isl.x, isl.z);
  const F = landPoint(isl, toBase, 0.72);
  const E = landPoint(isl, toBase + Math.PI + rand(g, -0.5, 0.5), 0.4);
  g.op = { kind: 'cas', x: isl.x, z: isl.z, R: isl.R, fx: F.x, fy: F.y, fz: F.z, ex: E.x, ez: E.z, hold: CAS.hold, low: 0, reinfAt: g.t + CAS.second, reinfN: Math.ceil(w.tanks / 2), markAt: g.t + 7, markSaid: -99, mark: null, fireT: 0, over: false, failed: false };
  for (const s of landNear(g, E, w.tanks, 110)) armorAt(g, 'tank', s, g.op);
  const back = landPoint(isl, toBase + Math.PI, 0.85);
  for (const s of landNear(g, back, w.arty, 90, 40)) armorAt(g, 'arty', s, g.op);
  for (const s of landNear(g, E, 1, 60)) spawnEnemy(g, 'aaa', { pos: v3(s.x, s.y + GROUND.aaa.aim, s.z) });
  for (let i = 0; i < w.sams; i++) for (const s of landNear(g, back, 1, 150)) spawnEnemy(g, 'sam', { pos: v3(s.x, s.y + GROUND.sam.aim, s.z) });
}

/** Quân ta bị bắn: giảm độ trụ vững, cảnh báo khi nguy, thất thủ khi về 0. */
function casDamage(g, n) {
  const op = g.op;
  if (!op || op.kind !== 'cas' || op.over) return;
  op.hold = Math.max(0, op.hold - n);
  const api = warApi();
  if ((op.hold < 50 && op.low === 0) || (op.hold < 25 && op.low === 1)) {
    op.low += 1;
    api.radio(g, 'Bộ binh', pick(g, WAR_LINES.casLow), 2);
  }
  if (op.hold > 0) return;
  op.failed = true;
  op.over = true;
  for (const e of g.enemies) e.gone = true;
  api.toast(g, 'Đầu cầu thất thủ: nhiệm vụ yểm trợ thất bại', 'bad');
  api.radio(g, 'Bộ binh', pick(g, WAR_LINES.casLost), 3);
}

/** Xe tăng: tiến về đầu cầu (tránh xuống biển), tới tầm thì dừng lại bắn vào trận địa. */
function updateTank(g, e, dt) {
  const op = g.op;
  e.moving = false;
  if (!op || op.kind !== 'cas' || op.over) return;
  const dx = op.fx - e.pos.x;
  const dz = op.fz - e.pos.z;
  const d = Math.hypot(dx, dz);
  const want = Math.atan2(dx, -dz);
  if (d > CAS.tankRange * 0.7) {
    let yaw = want;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const a = want + off;
      if (groundHeight(e.pos.x + Math.sin(a) * 14, e.pos.z - Math.cos(a) * 14) > 3) {
        yaw = a;
        break;
      }
    }
    const turn = Math.atan2(Math.sin(yaw - e.yaw), Math.cos(yaw - e.yaw));
    e.yaw += clamp(turn, -dt * 0.8, dt * 0.8);
    const sp = CAS.speed * (e.speedK ?? 1);
    e.pos.x += Math.sin(e.yaw) * sp * dt;
    e.pos.z -= Math.cos(e.yaw) * sp * dt;
    e.pos.y = groundHeight(e.pos.x, e.pos.z) + GROUND.tank.aim;
    e.moving = true;
  }
  if (d > CAS.tankRange) return;
  e.aimYaw = want;
  e.fireT -= dt;
  if (e.fireT > 0) return;
  e.fireT = CAS.tankEvery * rand(g, 0.8, 1.3);
  const hit = v3(op.fx + rand(g, -28, 28), 0, op.fz + rand(g, -28, 28));
  hit.y = groundHeight(hit.x, hit.z) + 1;
  const muzzle = add(e.pos, v3(Math.sin(want) * 5, 1.2, -Math.cos(want) * 5));
  g.tracers.push({ from: muzzle, to: hit, life: 0.1, enemy: true });
  g.events.push({ type: 'cannon', pos: muzzle });
  g.events.push({ type: 'explode', pos: hit, small: true, ground: true, delay: 0.15 });
  casDamage(g, CAS.tankDmg);
}

/** Pháo tự hành: đứng xa, nã đạn cầu vồng vào trận địa (đạn rơi sau shellTime giây). */
function updateArty(g, e, dt) {
  const op = g.op;
  if (!op || op.kind !== 'cas' || op.over) return;
  e.aimYaw = Math.atan2(op.fx - e.pos.x, -(op.fz - e.pos.z));
  e.fireT -= dt;
  if (e.fireT > 0) return;
  e.fireT = CAS.artyEvery * rand(g, 0.8, 1.25);
  const hit = v3(op.fx + rand(g, -45, 45), 0, op.fz + rand(g, -45, 45));
  hit.y = groundHeight(hit.x, hit.z) + 1;
  g.events.push({ type: 'cannon', pos: add(e.pos, v3(0, 3, 0)), big: true });
  g.events.push({ type: 'explode', pos: hit, ground: true, delay: CAS.shellTime });
  casDamage(g, CAS.artyDmg);
}

/** Mỗi khung trong nhiệm vụ yểm trợ: tăng viện, khói đỏ đánh dấu mục tiêu, quân ta bắn trả, kết thúc. */
export function updateCasOp(g, dt) {
  const op = g.op;
  if (!op || op.kind !== 'cas' || op.over) return;
  const api = warApi();
  const F = v3(op.fx, op.fy, op.fz);
  const armor = g.enemies.filter((e) => (e.kind === 'tank' || e.kind === 'arty') && e.hp > 0 && !e.gone);
  if (op.reinfN && g.t >= op.reinfAt) {
    for (const s of landNear(g, { x: op.ex, y: 0, z: op.ez }, op.reinfN, 110)) armorAt(g, 'tank', s, op);
    op.reinfN = 0;
    api.toast(g, 'Thiết giáp địch tăng viện!', 'bad');
    api.radio(g, 'Bộ binh', pick(g, WAR_LINES.casReinf), 2);
  }
  // khói đỏ: bộ binh đánh dấu xe tăng gần đầu cầu nhất
  const tanks = armor.filter((e) => e.kind === 'tank').sort((a, b) => dist(a.pos, F) - dist(b.pos, F));
  if (g.t >= op.markAt && tanks.length) {
    const t = tanks[0];
    op.mark = { x: t.pos.x, y: t.pos.y - GROUND.tank.aim, z: t.pos.z, at: g.t };
    op.markAt = g.t + CAS.markEvery;
    if (g.t > op.markSaid + 30) {
      op.markSaid = g.t;
      api.radio(g, 'Bộ binh', pick(g, WAR_LINES.casMark), 1);
    }
  }
  // quân ta bắn trả bằng súng máy, súng chống tăng (chỉ hình ảnh)
  op.fireT -= dt;
  if (op.fireT <= 0 && tanks.length && dist(tanks[0].pos, F) < 700) {
    op.fireT = rand(g, 0.15, 0.5);
    const t = tanks[Math.floor(g.rng() * Math.min(3, tanks.length))];
    g.tracers.push({ from: v3(op.fx + rand(g, -25, 25), op.fy + 1.5, op.fz + rand(g, -25, 25)), to: add(t.pos, v3(rand(g, -8, 8), rand(g, 0, 4), rand(g, -8, 8))), life: 0.07, enemy: false });
  }
  if (armor.length || op.reinfN) return;
  op.over = true;
  const pts = Math.round(op.hold * 8 * Math.max(1, g.wave));
  g.score += pts;
  api.toast(g, 'Đầu cầu giữ vững ({hold}%) +{pts}', 'good', { hold: Math.round(op.hold), pts });
  api.radio(g, 'Bộ binh', pick(g, WAR_LINES.casHeld), 2);
}

// ---------- mặt trận nền ----------

/** Đảo có giao tranh nền (world.js vẽ cột khói, chớp pháo ở đây). */
export function frontIslands() {
  return enemyIslands();
}

/**
 * Mặt trận nền ở mọi đợt: pháo binh nổ trên các đảo xa (sự kiện `front`, world vẽ chớp lửa, audio nghe tiếng rền
 * tới trễ theo khoảng cách) và bộ đàm các đơn vị khác. Dùng bộ ngẫu nhiên riêng để không đổi diễn biến trận.
 */
export function updateFront(g) {
  if (g.over || g.landing) return;
  const f = (g.front ??= { rng: makeRng(0x5eed), fireAt: g.t + 2, chatAt: g.t + 30 });
  const list = frontIslands();
  if (g.t >= f.fireAt && list.length) {
    f.fireAt = g.t + FRONT.fireMin + f.rng() * (FRONT.fireMax - FRONT.fireMin);
    const isl = list[Math.floor(f.rng() * list.length)];
    if (!(g.op && g.op.x === isl.x && g.op.z === isl.z)) {
      const a = f.rng() * Math.PI * 2;
      const P = landPoint(isl, a, 0.2 + f.rng() * 0.6);
      g.events.push({ type: 'front', pos: v3(P.x, P.y + 2, P.z), big: f.rng() < 0.3 });
    }
  }
  if (g.t >= f.chatAt) {
    f.chatAt = g.t + FRONT.chatterMin + f.rng() * (FRONT.chatterMax - FRONT.chatterMin);
    if (!g.radio || g.t > g.radio.until + 3) {
      const [who, text] = WAR_LINES.chatter[Math.floor(f.rng() * WAR_LINES.chatter.length)];
      warApi().radio(g, who, text, 0);
    }
  }
}

/**
 * Hộ tống: hai oanh tạc cơ phe ta xuất phát gần người chơi, bay tới đảo mục tiêu, thả bom rồi về căn cứ.
 * Địch có tiêm kích chờ sẵn và gọi thêm từng đợt nhắm vào oanh tạc cơ.
 */
export function startEscort(g, w) {
  // nhiệm vụ bom hạt nhân: mục tiêu luôn là thành phố cảng của địch
  const isl = w.nuke ? CITY : opIsland(g);
  const S = ESCORTEES[w.escort];
  const p = g.player;
  const to = v3(isl.x - p.pos.x, 0, isl.z - p.pos.z);
  const yaw = yawPitchOf(to).yaw;
  const f = norm(to);
  const r = v3(Math.cos(yaw), 0, Math.sin(yaw));
  const list = [];
  ESCORT_NAMES.forEach((name, i) => {
    const slot = { x: i ? 120 : 0, y: i ? -30 : 0, z: i ? 140 : 0 };
    const pos = add(add(p.pos, scale(f, 350 - slot.z)), scale(r, slot.x));
    pos.y = Math.max(ESCORT.alt, groundHeight(pos.x, pos.z) + 400) + slot.y;
    const a = {
      id: g.nextId++, ally: true, kind: 'escortee', type: w.escort, name, pos, yaw, pitch: 0, bank: 0, speed: S.speed,
      hp: S.hp, maxHp: S.hp, stealth: S.stealth, size: S.size, stats: { cruise: S.speed, max: S.speed, turn: 14, roll: 35 },
      slot, lead: i ? list[0] : null, phase: 'ingress',
    };
    list.push(a);
    g.allies.push(a);
  });
  g.op = { kind: 'escort', nuke: !!w.nuke, x: isl.x, z: isl.z, R: isl.R, total: list.length, lost: 0, bombed: false, over: false, failed: false, raids: 0, maxRaids: 1 + w.round, raidAt: g.t + ESCORT.raidEvery };
}

// ---------- cập nhật ----------

/** Oanh tạc cơ phe ta: bay đội hình, thả bom trên đảo mục tiêu, quay về căn cứ hạ cánh. */
export function updateEscortee(g, a, dt) {
  const api = warApi();
  const op = g.op;
  const L = a.lead;
  if (L && L.hp > 0 && !L.gone) {
    a.phase = L.phase;
    api.formationFly(a, L, dt);
  } else {
    a.lead = null;
    const dest = a.phase === 'ingress' ? v3(op.x, 0, op.z) : v3(0, 0, 0);
    const to = sub(dest, a.pos);
    to.y = 0;
    const want = add(norm(to), v3(0, clamp((Math.max(ESCORT.alt, groundHeight(a.pos.x, a.pos.z) + 400) - a.pos.y) / 600, -0.25, 0.25), 0));
    api.steerToward(a, api.terrainSafe(a, want, 400), dt);
    const hd = Math.hypot(to.x, to.z);
    if (a.phase === 'ingress' && hd < ESCORT.bombR) bombRun(g, a);
    else if (a.phase === 'egress' && hd < ESCORT.homeR) a.phase = 'home';
  }
  if (a.phase === 'home' && !a.gone) {
    a.gone = true;
    if (!g.allies.some((o) => o.kind === 'escortee' && o !== a && o.hp > 0 && !o.gone)) escortDone(g);
  }
  // Tên lửa địch lao tới gần: tự thả mồi nhiệt.
  for (const m of g.missiles) {
    if (!m.enemy || m.target !== a || m.checked || dist(m.pos, a.pos) > 700) continue;
    m.checked = true;
    const fl = { pos: { ...a.pos }, vel: scale(fwdOf(a), a.speed * 0.4), life: 2.5 };
    g.flares.push(fl);
    g.events.push({ type: 'flare', enemy: false });
    if (g.rng() < 0.45) m.target = fl;
  }
  if (a.hitT != null && g.t - a.hitT < 0.1 && g.t > (op.hitSaid ?? -99) + 12) {
    op.hitSaid = g.t;
    api.radio(g, a.name, pick(g, WAR_LINES.bomberHit), 1);
  }
}

/** Thả bom: chuỗi nổ lớn trên đảo mục tiêu, cả tổ bay quay về. */
function bombRun(g, a) {
  const op = g.op;
  a.phase = 'egress';
  if (op.bombed) return;
  op.bombed = true;
  if (op.nuke) return nukeDrop(g, a);
  for (let i = 0; i < 10; i++) {
    const r = rand(g, 0, op.R * 0.5);
    const ang = rand(g, 0, Math.PI * 2);
    const x = op.x + Math.sin(ang) * r;
    const z = op.z - Math.cos(ang) * r;
    g.events.push({ type: 'explode', pos: v3(x, groundHeight(x, z) + 4, z), big: true, delay: i * 0.18 });
  }
  g.events.push({ type: 'bombs', pos: v3(op.x, 0, op.z) });
  warApi().toast(g, 'Oanh tạc cơ đã thả bom trúng mục tiêu! Hộ tống họ về căn cứ', 'good');
  warApi().radio(g, a.name, pick(g, WAR_LINES.bombsAway), 2);
}

// ---------- bom hạt nhân (nhiệm vụ chiến dịch "Mặt trời thứ hai") ----------
// B-2 Spirit mang được bom hạt nhân rơi tự do (B61, B83). Ở đây quả bom có dù hãm, rơi NUKE.fall giây
// rồi nổ trên không ở độ cao NUKE.burst m. Mọi thứ trong NUKE.kill m quanh tâm nổ bị xoá sổ.
export const NUKE = { fall: 7, burst: 450, kill: 4000 };

/** Chiếc dẫn đầu thả bom: quả bom rơi chậm dần (dù hãm) về tâm thành phố. */
function nukeDrop(g, a) {
  const op = g.op;
  const gy = Math.max(0, groundHeight(op.x, op.z));
  const end = v3(op.x, gy + NUKE.burst, op.z);
  g.nuke = { pos: { ...a.pos }, from: { ...a.pos }, to: end, t0: g.t, at: g.t + NUKE.fall, chute: false, done: false };
  g.events.push({ type: 'nukeDrop', bomb: g.nuke });
  warApi().toast(g, 'BOM ĐÃ THẢ! Mọi máy bay rời xa thành phố!', 'warn');
  warApi().radio(g, a.name, 'Bom đã rời khoang. Tất cả rời khỏi khu vực, ngay!', 3);
}

/** Mỗi khung: quả bom rơi (dù bung sau 1 giây), tới giờ thì nổ. */
export function updateNuke(g) {
  const n = g.nuke;
  if (!n || n.done) return;
  const k = Math.min(1, (g.t - n.t0) / NUKE.fall);
  // trôi ngang chậm dần theo quán tính, rơi đều khi dù đã bung
  const e = 1 - (1 - k) * (1 - k);
  n.pos = v3(n.from.x + (n.to.x - n.from.x) * e, n.from.y + (n.to.y - n.from.y) * k, n.from.z + (n.to.z - n.from.z) * e);
  n.chute = g.t - n.t0 > 1;
  if (g.t < n.at) return;
  n.done = true;
  const c = n.to;
  // địch trong vùng nổ bốc hơi (không tính điểm cho người chơi), tên lửa đang bay cũng mất
  for (const o of g.enemies) {
    if (o.gone || o.hp <= 0) continue;
    if (Math.hypot(o.pos.x - c.x, o.pos.z - c.z) < NUKE.kill) {
      o.hp = 0;
      o.gone = true;
      g.events.push({ type: 'explode', pos: { ...o.pos }, big: true, delay: 0.4 + g.rng() * 1.5 });
    }
  }
  g.missiles = g.missiles.filter((m) => !m.enemy);
  g.events.push({ type: 'nuke', pos: { ...c } });
  warApi().radio(g, 'Chỉ huy', 'Mục tiêu đã bị xoá sổ. Đưa oanh tạc cơ về nhà.', 3);
}

/** Tổ bay đã về (hoặc đã mất hết): kết thúc nhiệm vụ, địch còn lại rút lui. */
function escortDone(g) {
  const op = g.op;
  if (op.over) return;
  op.over = true;
  for (const e of g.enemies) e.gone = true;
  if (op.failed) return;
  const pts = 400 * (op.total - op.lost) * Math.max(1, g.wave);
  g.score += pts;
  warApi().toast(g, 'Hộ tống thành công: {n}/{total} oanh tạc cơ về căn cứ +{pts}', 'good', { n: op.total - op.lost, total: op.total, pts });
  warApi().radio(g, ESCORT_NAMES[0], pick(g, WAR_LINES.escortHome), 2);
}

/** Một oanh tạc cơ bị bắn hạ (gọi từ damageAlly). */
export function escorteeDown(g, a) {
  const op = g.op;
  if (!op || op.kind !== 'escort') return;
  op.lost += 1;
  warApi().radio(g, a.name, pick(g, WAR_LINES.bomberDown), 2);
  const left = g.allies.filter((o) => o.kind === 'escortee' && o !== a && o.hp > 0 && !o.gone);
  if (left.length === 0) {
    op.failed = !op.bombed || op.lost >= op.total;
    if (op.failed) warApi().toast(g, 'Nhiệm vụ hộ tống thất bại: mất toàn bộ oanh tạc cơ', 'bad');
    escortDone(g);
  }
}

/** Mỗi khung trong nhiệm vụ hộ tống: gọi thêm tiêm kích địch nhắm vào oanh tạc cơ. */
export function updateEscortOp(g) {
  const op = g.op;
  if (!op || op.kind !== 'escort' || op.over || g.t < op.raidAt || op.raids >= op.maxRaids) return;
  op.raids += 1;
  op.raidAt = g.t + ESCORT.raidEvery;
  const prey = g.allies.filter((o) => o.kind === 'escortee' && o.hp > 0 && !o.gone);
  if (!prey.length) return;
  for (let i = 0; i < 2; i++) {
    const t = pick(g, prey);
    const ang = rand(g, 0, Math.PI * 2);
    const pos = v3(t.pos.x + Math.sin(ang) * 2600, t.pos.y + rand(g, -200, 300), t.pos.z - Math.cos(ang) * 2600);
    const e = spawnEnemy(g, 'fighter', { pos, yaw: yawPitchOf(sub(t.pos, pos)).yaw, target: t, retargetT: 20 });
    e.prey = t;
  }
  warApi().toast(g, 'Tiêm kích địch đang lao vào tổ bay oanh tạc!', 'bad');
  g.events.push({ type: 'baseWarn' });
}

/** Đợt có đang chờ việc khác ngoài việc hạ hết địch không (hộ tống: oanh tạc cơ chưa về). */
export function opBusy(g) {
  // yểm trợ mặt đất: còn tốp tăng viện chưa tới thì đợt chưa xong dù đã diệt hết xe tăng đầu tiên
  return !!(g.op && !g.op.over && (g.op.kind === 'escort' || (g.op.kind === 'cas' && g.op.reinfN > 0))) || opsBusy(g);
}

/** Mục tiêu mặt đất: radar quay, pháo phòng không bắn chặn, bệ tên lửa khoá và phóng. */
export function updateGround(g, e, dt) {
  if (e.convoy) return updateConvoyUnit(g, e, dt);
  if (e.kind === 'tel') return updateTel(g, e, dt);
  if (e.kind === 'truck') return;
  if (e.kind === 'tank') return updateTank(g, e, dt);
  if (e.kind === 'arty') return updateArty(g, e, dt);
  const p = g.player;
  if (e.kind === 'radar' || e.kind === 'depot' || e.kind === 'hangar' || e.kind === 'command') return;
  const api = warApi();
  const eye = add(e.pos, v3(0, 8, 0));
  const toP = sub(p.pos, eye);
  const d = len(toP);
  const agl = p.pos.y - groundHeight(p.pos.x, p.pos.z);
  if (e.kind === 'aaa') {
    e.flakT -= dt;
    if (g.over || d > AAA.range || e.flakT > 0 || !lineOfSight(eye, p.pos)) return;
    e.flakT = AAA.rate;
    e.aimYaw = yawPitchOf(toP).yaw;
    // bay thấp thì pháo bắn trúng hơn, bay cao thì đạn tản mát
    const spread = (agl < AAA.lowAgl ? 22 : 70) + d * 0.02;
    const at = add(p.pos, scale(fwdOf(p), p.speed * 0.4 * g.rng()));
    const burst = add(at, v3(rand(g, -spread, spread), rand(g, -spread, spread) * 0.6, rand(g, -spread, spread)));
    burst.y = Math.max(burst.y, groundHeight(burst.x, burst.z) + 5);
    g.tracers.push({ from: eye, to: burst, life: 0.08, enemy: true });
    g.events.push({ type: 'flak', pos: burst });
    if (dist(burst, p.pos) < AAA.blast) api.damagePlayer(g, AAA.dmg);
    return;
  }
  // Bệ tên lửa phòng không.
  const radarUp = g.enemies.some((o) => o.kind === 'radar' && o.hp > 0);
  const range = SAM.range * (radarUp ? SAM.radarK : 1) * (1 - STEALTH.launch * stealthOf(p, g));
  const seen = !g.over && !g.cine && d < range && agl > SAM.minAgl && lineOfSight(eye, p.pos);
  e.target = seen ? p : null;
  e.missileCd -= dt;
  const inAir = g.missiles.some((m) => m.site === e);
  if (seen && !inAir && e.missileCd <= 0) {
    e.lockT += dt * (radarUp ? 1.35 : 1);
    e.aimYaw = yawPitchOf(toP).yaw;
  } else e.lockT = Math.max(0, e.lockT - dt * 1.5);
  if (e.lockT < SAM.lockTime) return;
  e.lockT = 0;
  e.missileCd = rand(g, 9, 14);
  const dir = norm(add(norm(toP), v3(0, 1.6, 0)));
  g.missiles.push({ id: g.nextId++, enemy: true, sam: true, site: e, pos: eye, dir, speed: 50, target: p, life: SAM.life, atPlayer: true, dmg: SAM.dmg });
  g.events.push({ type: 'missile', enemy: true, sam: true });
  g.events.push({ type: 'launch', pos: { ...eye } });
  api.toast(g, 'Tên lửa phòng không! Bay thấp hoặc nấp sau núi để radar mất dấu', 'bad');
  if (g.t > (g.samSaid ?? -99) + 20) {
    g.samSaid = g.t;
    api.radio(g, g.allies.find((a) => a.kind === 'ally')?.name ?? 'Chỉ huy', pick(g, WAR_LINES.samLaunch), 2);
  }
}

/**
 * Dẫn đường tên lửa phòng không mỗi khung: tăng tốc tới SAM.speed; radar mặt đất mất dấu (bệ bị phá,
 * máy bay nấp sau núi hoặc bay quá thấp) thì tên lửa bay mù theo hướng cũ.
 */
export function guideSam(g, m, dt) {
  m.speed = Math.min(SAM.speed, m.speed + SAM.accel * dt);
  const p = g.player;
  if (m.target !== p) return;
  m.checkT = (m.checkT ?? 0) - dt;
  if (m.checkT > 0) return;
  m.checkT = 0.2;
  const agl = p.pos.y - groundHeight(p.pos.x, p.pos.z);
  const site = m.site;
  const lost = !site || site.hp <= 0 || agl < SAM.minAgl * 0.6 || !lineOfSight(add(site.pos, v3(0, 8, 0)), p.pos);
  if (!lost) return;
  m.target = null;
  warApi().toast(g, 'Tên lửa phòng không mất dấu!', 'good');
}

/** Mục tiêu mặt đất bị phá: câu bộ đàm cho mục tiêu quan trọng, xác cháy âm ỉ. */
export function groundDestroyed(g, e) {
  g.wrecks.push({ id: g.nextId++, ground: true, type: e.type, pos: { ...e.pos }, yaw: e.yaw, t: 0, boomT: 0, len: e.size });
  if (e.kind === 'radar') warApi().radio(g, 'Chỉ huy', pick(g, WAR_LINES.radarDown), 2);
  if (e.kind === 'command') warApi().radio(g, 'Chỉ huy', pick(g, WAR_LINES.commandDown), 2);
}

// Thao diễn không chiến: kịch bản theo thời gian cho một máy bay (địch hoặc người chơi).
// Hàm thuần, không phụ thuộc Three.js. Mỗi thao diễn nhận khung toạ độ lúc bắt đầu (F trước, U trên, R phải)
// và trả về hướng đường bay, hướng mũi và hướng "trên" của máy bay theo thời gian, nên làm được cả vòng lộn
// qua phương thẳng đứng (yaw/pitch thường bị kẹt ở ±90°).

import { add, clamp, cross, dot, forwardOf, norm, scale, v3, wrapAngle } from './math.js';

/**
 * Tư thế (yaw, pitch, bank) từ hướng mũi f và hướng trên u, khớp với
 * forwardOf(yaw, pitch) và rotation.set(pitch, -yaw, -bank, 'YXZ') của mô hình.
 */
export function poseFrom(f, u) {
  const n = norm(f);
  const yaw = Math.atan2(n.x, -n.z);
  const pitch = Math.asin(clamp(n.y, -1, 1));
  const r = v3(Math.cos(yaw), 0, Math.sin(yaw));
  const u0 = v3(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), Math.sin(pitch) * Math.cos(yaw));
  return { yaw, pitch, bank: Math.atan2(dot(u, r), dot(u, u0)) };
}

/** Hướng trên (u) của máy bay từ yaw, pitch, bank. */
export function upOf(yaw, pitch, bank) {
  const r = v3(Math.cos(yaw), 0, Math.sin(yaw));
  const u0 = v3(-Math.sin(pitch) * Math.sin(yaw), Math.cos(pitch), Math.sin(pitch) * Math.cos(yaw));
  return add(scale(r, Math.sin(bank)), scale(u0, Math.cos(bank)));
}

const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, k) => a + (b - a) * k;
/** Quay véc-tơ a quanh trục k (đơn vị) một góc th. */
function spin(a, k, th) {
  const c = Math.cos(th);
  const s = Math.sin(th);
  return add(add(scale(a, c), scale(cross(k, a), s)), scale(k, dot(k, a) * (1 - c)));
}

/**
 * Bảng thao diễn. dur: giây. sample(k, F, U, R, side) với k = 0..1 trả về
 * { vel: hướng đường bay (đơn vị), speedK: hệ số tốc độ so với lúc bắt đầu, nose, up: tư thế để vẽ }.
 * evade: xác suất làm tên lửa đang bám ở gần mất dấu.
 */
export const MANEUVERS = {
  // Lăn thùng: bay theo đường xoắn ốc quanh hướng cũ, cánh quay trọn một vòng.
  roll: {
    name: 'Lăn thùng',
    dur: 1.7,
    evade: 0.55,
    sample(k, F, U, R, side) {
      const th = ease(k) * Math.PI * 2 * side;
      const lateral = add(scale(R, Math.sin(th) * 0.32 * side), scale(U, (1 - Math.cos(th)) * 0.22));
      const vel = norm(add(F, scale(lateral, Math.sin(Math.PI * k))));
      return { vel, speedK: 1, nose: vel, up: spin(U, F, th) };
    },
  },
  // Split-S: lật ngửa rồi kéo cần lộn nửa vòng xuống dưới, bay ngược hướng cũ ở độ cao thấp hơn.
  split: {
    name: 'Split-S',
    dur: 2.6,
    evade: 0.4,
    sample(k, F, U, R, side) {
      if (k < 0.25) {
        const th = ease(k / 0.25) * Math.PI * side;
        return { vel: F, speedK: 1, nose: F, up: spin(U, F, th) };
      }
      const th = ease((k - 0.25) / 0.75) * Math.PI;
      const vel = norm(add(scale(F, Math.cos(th)), scale(U, -Math.sin(th))));
      const up = norm(add(scale(F, -Math.sin(th)), scale(U, -Math.cos(th))));
      return { vel, speedK: 1.08, nose: vel, up };
    },
  },
  // Immelmann: kéo lộn nửa vòng lên trên rồi lăn ngửa thành bay thẳng, quay đầu ở độ cao cao hơn.
  immel: {
    name: 'Immelmann',
    dur: 2.8,
    evade: 0.2,
    sample(k, F, U, R, side) {
      if (k < 0.75) {
        const th = ease(k / 0.75) * Math.PI;
        const vel = norm(add(scale(F, Math.cos(th)), scale(U, Math.sin(th))));
        const up = norm(add(scale(F, -Math.sin(th)), scale(U, Math.cos(th))));
        return { vel, speedK: lerp(1, 0.8, k), nose: vel, up };
      }
      const back = scale(F, -1);
      const th = ease((k - 0.75) / 0.25) * Math.PI * side;
      return { vel: back, speedK: 0.8, nose: back, up: spin(scale(U, -1), back, th) };
    },
  },
  // Lá vàng rơi: mũi ngóc cao, mất tốc độ, máy bay chao trái phải như chiếc lá và tụt độ cao;
  // kẻ đang bám đuôi dễ bị vượt lên phía trước.
  leaf: {
    name: 'Lá vàng rơi',
    dur: 4,
    evade: 0.35,
    sample(k, F, U, R, side) {
      const env = Math.sin(Math.PI * k);
      const sw = Math.sin(k * Math.PI * 5) * side;
      const vel = norm(add(add(scale(F, 1), scale(U, -0.55 * env)), scale(R, sw * 0.35 * env)));
      let nose = norm(add(scale(F, Math.cos(0.6 * env)), scale(U, Math.sin(0.6 * env))));
      nose = spin(nose, U, -sw * 0.45 * env);
      const up = spin(norm(add(scale(U, Math.cos(0.6 * env)), scale(F, -Math.sin(0.6 * env)))), nose, sw * 0.55 * env);
      return { vel, speedK: lerp(1, 0.38, Math.min(1, env * 1.6)), nose, up };
    },
  },
  // Rắn hổ mang (Pugachev's Cobra): mũi dựng quá phương thẳng đứng trong chớp mắt rồi hạ xuống, máy bay vẫn
  // trôi theo hướng cũ và mất rất nhiều tốc độ; radar Doppler và kẻ bám đuôi đều dễ mất dấu.
  cobra: {
    name: 'Rắn hổ mang',
    dur: 2.1,
    evade: 0.7,
    sample(k, F, U) {
      const a = Math.sin(Math.PI * Math.min(1, k * 1.15)) * 1.75;
      const nose = norm(add(scale(F, Math.cos(a)), scale(U, Math.sin(a))));
      const up = norm(add(scale(U, Math.cos(a)), scale(F, -Math.sin(a))));
      return { vel: F, speedK: lerp(1, 0.45, Math.min(1, k * 1.6)), nose, up };
    },
  },
};

/** Bắt đầu một thao diễn cho máy bay o (yaw/pitch/bank/speed/pos). */
export function startManeuver(o, id, side = 1) {
  const F = forwardOf(o.yaw, 0);
  const U = v3(0, 1, 0);
  const R = norm(cross(F, U));
  o.man = { id, t: 0, F, U, R, side: side < 0 ? -1 : 1, speed0: o.speed, evaded: new Set() };
  return o.man;
}

/**
 * Một bước thao diễn: cập nhật vị trí, hướng bay (yaw/pitch/bank dùng cho logic) và o.pose (tư thế để vẽ,
 * có thể khác hướng bay như khi mũi dựng đứng). Trả về true khi đã xong (o.man bị xoá).
 */
export function stepManeuver(o, dt) {
  // thao diễn tự đặt góc trực tiếp: xoá quán tính lăn / ngóc của mô hình bay để lúc trả lại cần lái không bị giật
  o.rollRate = 0;
  o.levelRate = 0;
  o.pitchRate = 0;
  const m = o.man;
  const M = MANEUVERS[m.id];
  m.t += dt;
  const k = Math.min(1, m.t / M.dur);
  const s = M.sample(k, m.F, m.U, m.R, m.side);
  o.speed = m.speed0 * s.speedK;
  o.pos = add(o.pos, scale(s.vel, o.speed * dt));
  const path = poseFrom(s.vel, s.up);
  o.yaw = path.yaw;
  o.pitch = path.pitch;
  o.bank = path.bank;
  o.pose = poseFrom(s.nose, s.up);
  if (k < 1) return false;
  // Kết thúc: về bay ngang theo hướng mới, cánh thăng bằng (bỏ phần vòng quay thừa).
  o.pitch = clamp(o.pitch, -0.6, 0.6);
  o.bank = wrapAngle(o.bank);
  if (Math.abs(o.bank) > Math.PI / 2) o.bank = 0;
  o.speed = Math.max(o.speed, m.speed0 * 0.7);
  o.man = null;
  o.pose = null;
  return true;
}

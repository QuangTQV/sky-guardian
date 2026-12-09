// Cảnh cất cánh và hạ cánh thẳng đứng của F-35B: hàm thuần theo thời gian, không đụng DOM hay Three.js.
// Trả về tư thế máy bay và ba hệ số cho lớp hiển thị:
//   stovl: 0 = cấu hình bay thường, 1 = cửa quạt nâng mở hết, miệng phụt xoay xuống (~95°)
//   gear:  0 = càng thu, 1 = càng hạ
//   fan:   công suất luồng phụt xuống đất (bụi, lửa)

import { groundHeight } from './islands.js';

/** Bãi đáp trên sân đỗ của đảo căn cứ, mũi máy bay hướng -z (dọc sân đỗ, tránh nhà chứa và tháp). */
export const PAD = { x: 200, z: -20 };
/** Tâm máy bay cao hơn mặt đất bao nhiêu khi đứng trên càng (bánh chạm đất). */
export const GEAR_H = 1.75;
export const HOVER_H = 40;
export const CINE = { takeoff: 12, land: 14 };

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function padGround() {
  return groundHeight(PAD.x, PAD.z) + 0.3; // mặt bê tông sân đỗ
}

/**
 * Tư thế tại thời điểm t (giây) của cảnh `kind` ('takeoff' | 'land').
 * cruise: tốc độ hành trình của máy bay (m/s) để cuối cảnh cất cánh nối mượt vào bay thường.
 */
export function vtolPose(kind, t, cruise = 160) {
  const g0 = padGround() + GEAR_H;
  const pose = { pos: { x: PAD.x, y: g0, z: PAD.z }, yaw: 0, pitch: 0, bank: 0, speed: 0, stovl: 0, gear: 1, fan: 0, phase: '' };
  const wob = (k) => {
    pose.bank = Math.sin(t * 1.7) * 0.025 * k;
    pose.pitch += Math.sin(t * 1.3 + 1) * 0.015 * k;
  };

  if (kind === 'takeoff') {
    pose.stovl = smooth(0.2, 1.8, t);
    pose.fan = smooth(1.0, 2.6, t);
    if (t < 2.6) {
      pose.phase = 'Mở cửa quạt nâng, xoay miệng phụt xuống';
      return pose;
    }
    if (t < 5.6) {
      pose.pos.y = g0 + (HOVER_H - GEAR_H) * smooth(2.6, 5.6, t);
      pose.phase = 'Cất cánh thẳng đứng';
      wob(smooth(2.6, 3.5, t));
      return pose;
    }
    if (t < 7) {
      pose.pos.y = padGround() + HOVER_H;
      pose.phase = 'Bay treo';
      wob(1);
      return pose;
    }
    // Chuyển sang bay bằng: tăng tốc đều, leo cao, đóng cửa và thu càng.
    const T = CINE.takeoff - 7;
    const tau = Math.min(t - 7, T);
    const a = (cruise * 0.8) / T;
    pose.speed = a * tau;
    pose.pos.z = PAD.z - 0.5 * a * tau * tau;
    pose.pos.y = padGround() + HOVER_H + 220 * smooth(0, T, tau) ** 1.3;
    pose.pitch = 0.16 * smooth(0.5, 3, tau);
    pose.stovl = 1 - smooth(1.2, 4.2, tau);
    pose.gear = 1 - smooth(0.8, 2.2, tau);
    pose.fan = 1 - smooth(0, 1.5, tau);
    wob(1 - smooth(0, 1.5, tau));
    pose.phase = 'Chuyển sang bay bằng';
    return pose;
  }

  // Hạ cánh: giảm tốc dần tới bay treo trên bãi đáp, hạ thẳng xuống, đóng cửa.
  const A = 7;
  const v0 = 110;
  if (t < A) {
    const left = A - t;
    pose.speed = v0 * (left / A);
    pose.pos.z = PAD.z + (v0 / (2 * A)) * left * left;
    pose.pos.y = padGround() + HOVER_H + 120 * (left / A) ** 1.5;
    pose.pitch = 0.07 * smooth(0, 3, t);
    pose.stovl = smooth(0, 3, t);
    pose.gear = smooth(1.5, 3.5, t);
    pose.fan = smooth(3.5, 6, t);
    pose.phase = 'Giảm tốc, xoay miệng phụt xuống';
    return pose;
  }
  pose.stovl = 1 - smooth(13, 14, t);
  if (t < 9) {
    pose.pos.y = padGround() + HOVER_H;
    pose.pitch = 0.07 * (1 - smooth(A, 8.5, t));
    pose.fan = 1;
    pose.phase = 'Bay treo trên bãi đáp';
    wob(1);
    return pose;
  }
  if (t < 12.5) {
    pose.pos.y = g0 + (HOVER_H - GEAR_H) * (1 - smooth(9, 12.5, t));
    pose.fan = 1;
    pose.phase = 'Hạ cánh thẳng đứng';
    wob(1 - smooth(11.5, 12.5, t));
    return pose;
  }
  pose.fan = 1 - smooth(12.5, 13.5, t);
  pose.phase = 'Tiếp đạn, nạp nhiên liệu';
  return pose;
}

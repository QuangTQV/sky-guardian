// Phép tính vector 3D tối giản cho logic game (không phụ thuộc Three.js để test bằng node).
// Hệ trục giống Three.js: y hướng lên, máy bay hướng mặc định về -z.
// yaw tăng = quay sang phải (nhìn từ trên xuống), pitch dương = ngóc mũi lên.

export const DEG = Math.PI / 180;
export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a, k) => v3(a.x * k, a.y * k, a.z * k);
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const len = (a) => Math.hypot(a.x, a.y, a.z);
export const dist = (a, b) => len(sub(a, b));
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function norm(a) {
  const l = len(a) || 1;
  return v3(a.x / l, a.y / l, a.z / l);
}

/** Hướng bay từ góc yaw/pitch. */
export function forwardOf(yaw, pitch) {
  const cp = Math.cos(pitch);
  return v3(Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
}

/** Ngược lại: góc yaw/pitch của một hướng. */
export function yawPitchOf(dir) {
  const n = norm(dir);
  return { yaw: Math.atan2(n.x, -n.z), pitch: Math.asin(clamp(n.y, -1, 1)) };
}

export const angleBetween = (a, b) => Math.acos(clamp(dot(norm(a), norm(b)), -1, 1));

/** Đưa góc về khoảng (-π, π]. */
export function wrapAngle(a) {
  a %= Math.PI * 2;
  if (a > Math.PI) a -= Math.PI * 2;
  if (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** Xoay hướng a về phía b, tối đa maxAngle (rad). */
export function rotateToward(a, b, maxAngle) {
  const ang = angleBetween(a, b);
  if (ang <= maxAngle || ang < 1e-6) return norm(b);
  const u = norm(a);
  let k = cross(u, norm(b));
  // Ngược hướng hoàn toàn: chọn đại một trục vuông góc.
  if (len(k) < 1e-6) k = Math.abs(u.y) < 0.9 ? cross(u, v3(0, 1, 0)) : cross(u, v3(1, 0, 0));
  k = norm(k);
  // Công thức Rodrigues (k vuông góc với u nên bỏ được số hạng k(k·u)).
  const c = Math.cos(maxAngle);
  const s = Math.sin(maxAngle);
  return norm(add(scale(u, c), scale(cross(k, u), s)));
}

/** Bộ sinh số ngẫu nhiên có seed (mulberry32) để test lặp lại được. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

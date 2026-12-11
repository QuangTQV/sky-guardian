// Bố cục các đảo và hàm độ cao địa hình, thuần tính toán (không Three.js) để logic game dùng cho
// va chạm và đồ hoạ dùng để dựng hình: hai bên luôn khớp nhau.

function rng(seed) {
  let s = (seed * 16807) % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Nhiễu giá trị 2D có seed, nội suy mượt; fbm cộng nhiều tầng. */
function makeNoise(seed) {
  const r = rng(seed);
  const P = new Float32Array(256).map(() => r());
  const h = (x, y) => P[(((x * 73856093) ^ (y * 19349663)) >>> 0) & 255];
  const n = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = h(xi, yi);
    const b = h(xi + 1, yi);
    const c = h(xi, yi + 1);
    const d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, oct = 5) => {
    let s = 0;
    let amp = 0.5;
    let f = 1;
    for (let i = 0; i < oct; i++) {
      s += n(x * f, y * f) * amp;
      f *= 2.03;
      amp *= 0.5;
    }
    return s / (1 - 0.5 ** oct);
  };
}

/**
 * Hàm độ cao cục bộ của một đảo (toạ độ tính từ tâm đảo). flat: bán kính vùng san phẳng ở cao độ flatY.
 * Mép đảo chìm xuống dưới mặt biển (âm) để bờ cát gặp nước tự nhiên.
 */
export function makeIslandHeight(seed, R, H, { flat = 0, flatY = 0 } = {}) {
  const r = rng(seed * 7919 + 13);
  const noise = makeNoise(seed + 3);
  const bumps = Array.from({ length: 5 }, () => ({ a: r() * Math.PI * 2, f: 1 + Math.floor(r() * 4), k: 0.06 + r() * 0.12 }));
  const peaks = Array.from({ length: 3 }, () => ({ x: (r() - 0.5) * R * 0.8, z: (r() - 0.5) * R * 0.8, s: 0.3 + r() * 0.4, k: 0.5 + r() * 0.6 }));
  return (x, z) => {
    const a = Math.atan2(z, x);
    let rb = R;
    for (const b of bumps) rb += Math.sin(a * b.f + b.a) * b.k * R;
    const d = Math.hypot(x, z) / rb;
    const base = Math.max(0, 1 - d * 0.97);
    let peak = 0;
    for (const p of peaks) {
      const q = Math.hypot(x - p.x, z - p.z) / (R * p.s);
      peak += Math.exp(-q * q) * p.k;
    }
    const n = noise((x / R) * 2.2 + 10, (z / R) * 2.2 + 10);
    let h = H * Math.pow(base, 1.1) * (0.35 + 0.45 * peak + 0.55 * n) - 6 - Math.max(0, d - 1) * 60;
    if (flat) {
      const f = Math.hypot(x, z) / flat;
      const k = f < 1 ? 1 : Math.max(0, 1 - (f - 1) * 2.5);
      h = h * (1 - k) + flatY * k;
    }
    return h;
  };
}

/** Đảo căn cứ ở gốc toạ độ và 10 đảo cố định (cùng vị trí mọi ván). */
export const ISLANDS = [
  { seed: 3, x: 0, z: 0, R: 1000, H: 160, flat: 760, flatY: 18, base: true },
  ...Array.from({ length: 10 }, (_, i) => {
    const a = i * 2.39996 + 0.7;
    const r = 1500 + ((i * 977) % 3200);
    return { seed: i + 10, x: Math.sin(a) * r, z: -Math.cos(a) * r, R: 260 + ((i * 131) % 460), H: 110 + ((i * 53) % 260) };
  }),
];
for (const isl of ISLANDS) isl.height = makeIslandHeight(isl.seed, isl.R, isl.H, isl);
/** Đảo có thành phố cảng của Liên minh Thép (hư cấu): thấp, khá bằng, đủ rộng cho nhà cao tầng. */
export const CITY = ISLANDS[6];
CITY.city = true;

/** Độ cao mặt đất tại (x, z) trong thế giới; ngoài đảo trả 0 (mặt biển). */
export function groundHeight(x, z) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = x - isl.x;
    const dz = z - isl.z;
    const lim = isl.R * 1.5;
    if (dx * dx + dz * dz > lim * lim) continue;
    h = Math.max(h, isl.height(dx, dz));
  }
  return h;
}

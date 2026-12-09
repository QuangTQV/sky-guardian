// Hoạ tiết sinh bằng code (không cần file ảnh): vỏ máy bay có đường ghép tấm và sơn ngụy trang,
// bản đồ pháp tuyến cho mặt biển, hạt khói/mây mềm.

import * as THREE from '../../vendor/three/three.module.js';

function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function rng(seed) {
  let s = (seed * 16807) % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function tex(c, srgb, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Bản đồ độ cao chuyển thành bản đồ pháp tuyến (Sobel), dùng cho rãnh ghép tấm, đinh tán. */
function heightToNormal(hc, strength = 2) {
  const w = hc.width;
  const h = hc.height;
  const src = hc.getContext('2d').getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const H = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = (-dx / l) * 127 + 128;
      img.data[i + 1] = (dy / l) * 127 + 128;
      img.data[i + 2] = (1 / l) * 127 + 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// Lưới tấm vỏ dùng chung: mỗi ô hoạ tiết ứng với 6 m trên thân máy bay.
const SIZE = 512;
let panelLayout = null;
function panels() {
  if (panelLayout) return panelLayout;
  const r = rng(11);
  const rows = [];
  let y = 0;
  while (y < SIZE) {
    const hh = 40 + Math.floor(r() * 50);
    const row = [];
    let x = Math.floor(r() * 60);
    while (x < SIZE + 60) {
      const ww = 50 + Math.floor(r() * 110);
      row.push({ x: x - 60, y, w: ww, h: Math.min(hh, SIZE - y), tone: r() });
      x += ww;
    }
    rows.push(...row);
    y += hh;
  }
  panelLayout = rows;
  return rows;
}

let normalCache = null;
/** Pháp tuyến cho rãnh tấm và đinh tán (dùng chung mọi máy bay). */
export function panelNormal() {
  if (normalCache) return normalCache;
  const hc = canvas(SIZE);
  const x = hc.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, SIZE, SIZE);
  x.strokeStyle = '#8a8a8a';
  x.lineWidth = 1.5;
  for (const p of panels()) x.strokeRect(p.x + 0.5, p.y + 0.5, p.w, p.h);
  x.fillStyle = '#9a9a9a';
  for (const p of panels()) {
    for (let k = 6; k < p.w - 4; k += 9) {
      x.fillRect(p.x + k, p.y + 3, 1.5, 1.5);
      x.fillRect(p.x + k, p.y + p.h - 4, 1.5, 1.5);
    }
  }
  normalCache = tex(heightToNormal(hc, 1.6), false);
  return normalCache;
}

/** Bảng sơn ngụy trang theo từng máy bay (màu theo không gian sRGB). */
export const SCHEMES = {
  metal: { base: ['#b9bfc5', '#b1b7be', '#c0c5ca', '#acb3ba'], blobs: null, metal: 0.55, rough: 0.36 },
  gray2: { base: ['#98a2ab'], blobs: ['#8a949d', '#a8b1b9'], metal: 0.25, rough: 0.5 },
  ghost: { base: ['#a7b1ba'], blobs: ['#8c97a1', '#9aa5ae'], metal: 0.25, rough: 0.55 },
  dark: { base: ['#60676d'], blobs: ['#585f65', '#686f75'], metal: 0.2, rough: 0.62 },
  splinter: { base: ['#8aa6be'], blobs: ['#6e8eab', '#b3c6d4', '#5c7c99'], metal: 0.25, rough: 0.48 },
  pixel: { base: ['#7f93a5'], pixels: ['#5d7183', '#9fb0bf', '#4c5f70', '#b8c5d0'], metal: 0.25, rough: 0.5 },
  rafale: { base: ['#8f99a1'], blobs: ['#848e96'], metal: 0.3, rough: 0.45 },
  enemy: { base: ['#3d4249'], blobs: ['#30353b', '#464b52'], metal: 0.3, rough: 0.5 },
  drone: { base: ['#c4c8cc'], blobs: ['#b5b9bd'], metal: 0.2, rough: 0.55 },
};

const mapCache = new Map();
/** Hoạ tiết màu: sơn nền + vết ngụy trang (lặp liền mạch) + tông tấm khác nhau + rãnh tối. */
export function schemeMap(name) {
  if (mapCache.has(name)) return mapCache.get(name);
  const sc = SCHEMES[name] ?? SCHEMES.gray2;
  const c = canvas(SIZE);
  const x = c.getContext('2d');
  const r = rng(name.length * 97 + 5);
  x.fillStyle = sc.base[0];
  x.fillRect(0, 0, SIZE, SIZE);
  // Kim loại trần: mỗi tấm một tông hơi khác.
  if (sc.base.length > 1) {
    for (const p of panels()) {
      x.fillStyle = sc.base[Math.floor(p.tone * sc.base.length)];
      x.fillRect(p.x, p.y, p.w, p.h);
    }
  }
  const wrapDraw = (fn) => {
    for (const ox of [-SIZE, 0, SIZE]) for (const oy of [-SIZE, 0, SIZE]) fn(ox, oy);
  };
  if (sc.blobs) {
    for (let i = 0; i < 26; i++) {
      const cx = r() * SIZE;
      const cy = r() * SIZE;
      const col = sc.blobs[i % sc.blobs.length];
      const pts = Array.from({ length: 7 }, (_, k) => {
        const a = (k / 7) * Math.PI * 2;
        const rr = 40 + r() * 70;
        return [Math.cos(a) * rr * 1.6, Math.sin(a) * rr * 0.8];
      });
      x.fillStyle = col;
      wrapDraw((ox, oy) => {
        x.beginPath();
        pts.forEach(([px, py], k) => (k ? x.lineTo(cx + px + ox, cy + py + oy) : x.moveTo(cx + px + ox, cy + py + oy)));
        x.closePath();
        x.fill();
      });
    }
  }
  if (sc.pixels) {
    // Ngụy trang ô vuông (kiểu Su-57): cụm ô nhỏ.
    const cell = 32;
    for (let i = 0; i < 46; i++) {
      const col = sc.pixels[i % sc.pixels.length];
      const cx = Math.floor(r() * (SIZE / cell));
      const cy = Math.floor(r() * (SIZE / cell));
      x.fillStyle = col;
      for (let k = 0; k < 9; k++) {
        const px = ((cx + Math.floor(r() * 5) - 2 + SIZE / cell) % (SIZE / cell)) * cell;
        const py = ((cy + Math.floor(r() * 3) - 1 + SIZE / cell) % (SIZE / cell)) * cell;
        x.fillRect(px, py, cell, cell);
      }
    }
  }
  // Bụi bẩn nhẹ và rãnh ghép tấm tối màu.
  for (let i = 0; i < 2500; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.04})`;
    x.fillRect(r() * SIZE, r() * SIZE, 1 + r() * 3, 1 + r() * 3);
  }
  x.strokeStyle = 'rgba(20,24,28,0.22)';
  x.lineWidth = 1;
  for (const p of panels()) x.strokeRect(p.x + 0.5, p.y + 0.5, p.w, p.h);
  const t = tex(c, true);
  mapCache.set(name, t);
  return t;
}

/**
 * Bản đồ pháp tuyến mặt biển lặp liền mạch: tổng các sóng sin có tần số nguyên theo cả hai trục,
 * tính đạo hàm trực tiếp nên không bị răng cưa.
 */
export function oceanNormal() {
  const N = 256;
  const c = canvas(N);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(N, N);
  const r = rng(3);
  const waves = Array.from({ length: 14 }, (_, i) => {
    const kx = Math.round((r() - 0.5) * (4 + i * 2));
    const ky = Math.round((r() - 0.5) * (4 + i * 2)) || 1;
    return { kx, ky, a: 1 / (1 + i * 0.55), ph: r() * Math.PI * 2 };
  });
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const t = (2 * Math.PI * (w.kx * x + w.ky * y)) / N + w.ph;
        const d = Math.cos(t) * w.a;
        dx += d * w.kx;
        dy += d * w.ky;
      }
      const s = 0.035;
      const l = Math.hypot(dx * s, dy * s, 1);
      const i = (y * N + x) * 4;
      img.data[i] = (-dx * s / l) * 127 + 128;
      img.data[i + 1] = (-dy * s / l) * 127 + 128;
      img.data[i + 2] = (1 / l) * 127 + 128;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = tex(c, false);
  t.anisotropy = 8;
  return t;
}

/** Hạt mềm có gợn: dùng cho mây và khói (kênh alpha). */
export function puffTexture(seed = 1) {
  const S = 128;
  const c = canvas(S);
  const x = c.getContext('2d');
  const r = rng(seed);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.pow(r(), 0.7) * S * 0.28;
    const cx = S / 2 + Math.cos(a) * d;
    const cy = S / 2 + Math.sin(a) * d;
    const rad = S * (0.1 + r() * 0.16);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.32)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
  }
  // Làm mép tròn mềm.
  x.globalCompositeOperation = 'destination-in';
  const m = x.createRadialGradient(S / 2, S / 2, S * 0.2, S / 2, S / 2, S / 2);
  m.addColorStop(0, 'rgba(0,0,0,1)');
  m.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = m;
  x.fillRect(0, 0, S, S);
  return tex(c, false, false);
}

/** Chấm sáng tròn mềm cho lửa, tia lửa, đèn. */
export function glowTexture() {
  const c = canvas(64);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return tex(c, false, false);
}

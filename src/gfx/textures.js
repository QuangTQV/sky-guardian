// Hoạ tiết sinh bằng code (không cần file ảnh): chi tiết tấm vỏ máy bay (sơn tính trong gfx/livery.js),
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
// Bố cục tính trên lưới 512, vẽ ra ảnh gấp RES lần để rãnh ghép và đinh tán sắc nét khi nhìn gần.
const SIZE = 512;
const RES = 2;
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
  const hc = canvas(SIZE * RES);
  // đọc lại điểm ảnh ngay sau khi vẽ (heightToNormal): giữ canvas trên CPU để không bắt GPU dừng chờ
  const x = hc.getContext('2d', { willReadFrequently: true });
  x.scale(RES, RES);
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
  normalCache = tex(heightToNormal(hc, 1.6 / RES), false);
  return normalCache;
}

let detailCache = null;
/**
 * Chi tiết tấm vỏ dùng chung cho sơn (dữ liệu tuyến tính, không phải màu):
 * kênh đỏ = hệ số tối ở rãnh ghép, đinh tán, nắp kiểm tra; kênh xanh lá = tông riêng của từng tấm (0,5 là trung bình).
 */
export function panelDetail() {
  if (detailCache) return detailCache;
  const c = canvas(SIZE * RES);
  const x = c.getContext('2d');
  x.scale(RES, RES);
  const r = rng(29);
  x.fillStyle = 'rgb(255,128,0)';
  x.fillRect(0, 0, SIZE, SIZE);
  for (const p of panels()) {
    x.fillStyle = `rgb(255,${Math.round(100 + p.tone * 56)},0)`;
    x.fillRect(p.x, p.y, p.w, p.h);
  }
  // tấm nhỏ và nắp kiểm tra hình chữ nhật bo góc
  for (let i = 0; i < 30; i++) {
    const w = 10 + r() * 26;
    const h = 8 + r() * 18;
    const px = r() * SIZE;
    const py = r() * SIZE;
    x.fillStyle = `rgb(255,${Math.round(90 + r() * 80)},0)`;
    x.fillRect(px, py, w, h);
    x.strokeStyle = 'rgba(215,128,0,0.9)';
    x.lineWidth = 1;
    x.strokeRect(px + 0.5, py + 0.5, w, h);
  }
  // vệt bẩn nhỏ
  for (let i = 0; i < 1800; i++) {
    const v = Math.round(200 + r() * 55);
    x.fillStyle = `rgba(${v},${Math.round(110 + r() * 36)},0,0.35)`;
    x.fillRect(r() * SIZE, r() * SIZE, 1 + r() * 4, 1 + r() * 2);
  }
  // rãnh ghép tấm và hàng đinh tán
  x.strokeStyle = 'rgb(190,128,0)';
  x.lineWidth = 1;
  for (const p of panels()) x.strokeRect(p.x + 0.5, p.y + 0.5, p.w, p.h);
  x.fillStyle = 'rgb(225,128,0)';
  for (const p of panels()) {
    for (let k = 6; k < p.w - 4; k += 9) {
      x.fillRect(p.x + k, p.y + 3, 1.5, 1.5);
      x.fillRect(p.x + k, p.y + p.h - 4, 1.5, 1.5);
    }
  }
  detailCache = tex(c, false);
  return detailCache;
}

/**
 * Bản đồ pháp tuyến mặt biển lặp liền mạch: tổng các sóng sin có tần số nguyên theo cả hai trục,
 * tính đạo hàm trực tiếp nên không bị răng cưa.
 */
export function oceanNormal() {
  const N = 512;
  const c = canvas(N);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(N, N);
  const r = rng(3);
  // Nhiều sóng, hướng rải đều quanh một hướng gió chính (±80°), bước sóng trải rộng, biên độ giảm theo tần số
  // như phổ sóng biển thật: không còn vệt sọc thẳng lặp lại.
  const waves = [];
  const seen = new Set();
  while (waves.length < 56) {
    const i = waves.length;
    const k = 3 + Math.pow(i / 55, 1.4) * 42;
    const ang = 0.5 + (r() - 0.5) * 2.8;
    const kx = Math.round(Math.cos(ang) * k);
    const ky = Math.round(Math.sin(ang) * k);
    const key = `${kx},${ky}`;
    if ((!kx && !ky) || seen.has(key)) continue;
    seen.add(key);
    waves.push({ kx, ky, a: 0.55 / Math.pow(Math.hypot(kx, ky), 1.15) * (0.6 + r() * 0.8), ph: r() * Math.PI * 2 });
  }
  // cos(a + b) = cos a·cos b − sin a·sin b: bảng sẵn theo x và theo y, khỏi gọi hàm lượng giác cho từng điểm ảnh.
  const M = waves.length;
  const cx = new Float32Array(M * N);
  const sx = new Float32Array(M * N);
  const cy = new Float32Array(M * N);
  const sy = new Float32Array(M * N);
  waves.forEach((w, i) => {
    for (let k = 0; k < N; k++) {
      const ax = (2 * Math.PI * w.kx * k) / N + w.ph;
      const ay = (2 * Math.PI * w.ky * k) / N;
      cx[i * N + k] = Math.cos(ax);
      sx[i * N + k] = Math.sin(ax);
      cy[i * N + k] = Math.cos(ay);
      sy[i * N + k] = Math.sin(ay);
    }
  });
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let dx = 0;
      let dy = 0;
      for (let i = 0; i < M; i++) {
        const w = waves[i];
        const d = (cx[i * N + x] * cy[i * N + y] - sx[i * N + x] * sy[i * N + y]) * w.a;
        dx += d * w.kx;
        dy += d * w.ky;
      }
      const s = 0.13;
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

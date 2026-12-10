// Mây tích: mỗi đám là nhiều cụm bông, sáng phía mặt trời, tối ở đáy. Tất cả vẽ trong một lần gọi GPU,
// sắp xếp xa → gần vài khung hình một lần để lớp trong suốt chồng đúng.

import * as THREE from '../../vendor/three/three.module.js';
import { billboardMesh } from './particles.js';
import { puffTexture } from './textures.js';

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * Bóng mây trên biển và đảo: bản đồ độ che phủ nhìn từ trên xuống (vẽ một lần từ vị trí các cụm mây),
 * mỗi điểm trên mặt đất lấy mẫu theo hướng mặt trời lên tới độ cao mây. Đồng phục dùng chung cho ocean và terrain.
 */
export const CLOUD_SHADOW = {
  uCloudTex: { value: null },
  uCloudShadow: { value: 0 },
  uCloudSpan: { value: 18000 },
  uCloudH: { value: 1150 },
  uCloudSun: { value: new THREE.Vector3(0, 1, 0) },
};
export const CLOUD_SHADOW_GLSL = /* glsl */ `
uniform sampler2D uCloudTex;
uniform float uCloudShadow;
uniform float uCloudSpan;
uniform float uCloudH;
uniform vec3 uCloudSun;
float cloudShadow(vec3 wp) {
  if (uCloudShadow <= 0.0) return 0.0;
  vec2 q = wp.xz + uCloudSun.xz / max(uCloudSun.y, 0.2) * max(uCloudH - wp.y, 0.0);
  vec2 uv = q / uCloudSpan + 0.5;
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  return texture2D(uCloudTex, uv).r * uCloudShadow * inside;
}`;

function shadowTexture(items, span) {
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, N, N);
  ctx.filter = 'blur(2px)';
  const k = N / span;
  for (const it of items) {
    const x = (it.x / span + 0.5) * N;
    const y = (it.z / span + 0.5) * N;
    const r = it.size * 0.42 * k;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.32)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.18)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function createClouds(U, { count = 30, puffs = 14, radius = 7000, seed = 7 } = {}) {
  const r = rng(seed);
  const items = [];
  for (let c = 0; c < count; c++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * radius;
    const cx = Math.sin(a) * d;
    const cz = -Math.cos(a) * d;
    const base = 800 + r() * 900;
    const w = 260 + r() * 420;
    const h = 120 + r() * 220;
    const n = puffs - 3 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const ox = (r() - 0.5) * 1.6 * w;
      const oz = (r() - 0.5) * 1.6 * w * 0.6;
      // càng gần tâm đám mây càng cao: dáng tích có đỉnh tròn, đáy phẳng
      const center = 1 - Math.min(1, Math.hypot(ox / w, oz / (w * 0.6)));
      const oy = r() * h * (0.35 + center);
      const size = (0.7 + r() * 0.5) * w * (0.75 + center * 0.6);
      items.push({ x: cx + ox, y: base + oy + size * 0.25, z: cz + oz, size, rot: r() * 6.28, ox, oy: oy / h - 0.4, oz, d: 0 });
    }
  }
  CLOUD_SHADOW.uCloudTex.value = shadowTexture(items, CLOUD_SHADOW.uCloudSpan.value);
  const bb = billboardMesh(items.length, { map: puffTexture(5), U, nearFade: 1.4 });
  bb.mesh.renderOrder = 1;
  const lit = new THREE.Color();
  const shade = new THREE.Color();
  const tmp = new THREE.Color();
  const n = new THREE.Vector3();

  /** Tính lại màu từng cụm theo hướng và màu nắng của thời điểm hiện tại. */
  function relight() {
    const sun = U.uSunDir.value;
    // Bóng mây rõ khi nắng cao, mờ dần lúc mặt trời gần chân trời.
    CLOUD_SHADOW.uCloudSun.value.copy(sun);
    CLOUD_SHADOW.uCloudShadow.value = 0.55 * Math.min(1, Math.max(0, (sun.y - 0.08) * 3));
    lit.copy(U.uSunColor.value).lerp(new THREE.Color(1, 1, 1), 0.55).multiplyScalar(1.12);
    shade.copy(U.uHorizon.value).lerp(U.uTop.value, 0.5).multiplyScalar(0.5);
    for (const it of items) {
      n.set(it.ox, it.oy * 300 + 120, it.oz).normalize();
      const k = Math.min(1, Math.max(0, 0.5 + 0.5 * n.dot(sun)) * 0.75 + (it.oy + 0.4) * 0.35);
      it.color = tmp.copy(shade).lerp(lit, k).toArray();
    }
    fill();
  }

  function fill() {
    const P = bb.aPos.array;
    const C = bb.aColor.array;
    items.forEach((it, i) => {
      P[i * 3] = it.x; P[i * 3 + 1] = it.y; P[i * 3 + 2] = it.z;
      C[i * 4] = it.color[0]; C[i * 4 + 1] = it.color[1]; C[i * 4 + 2] = it.color[2]; C[i * 4 + 3] = 0.85;
      bb.aSize.array[i] = it.size;
      bb.aRot.array[i] = it.rot;
    });
    bb.geo.instanceCount = items.length;
    for (const at of [bb.aPos, bb.aColor, bb.aSize, bb.aRot]) at.needsUpdate = true;
  }

  let frame = 0;
  function update(camPos) {
    if (frame++ % 10 !== 0) return;
    for (const it of items) it.d = (it.x - camPos.x) ** 2 + (it.y - camPos.y) ** 2 + (it.z - camPos.z) ** 2;
    items.sort((a, b) => b.d - a.d);
    fill();
  }

  return { mesh: bb.mesh, relight, update, get count() { return items.length; } };
}

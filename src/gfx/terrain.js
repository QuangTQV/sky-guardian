// Đảo: địa hình sinh từ nhiễu (đồi, sườn dốc, bãi cát), tô màu trong shader theo độ cao và độ dốc,
// rừng cây vẽ hàng loạt (một lượt vẽ cho mọi đảo), đảo căn cứ có đường băng kẻ vạch, sân đỗ, tháp chỉ huy.

import * as THREE from '../../vendor/three/three.module.js';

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

/** Hoạ tiết nhiễu xám lặp liền mạch, dùng làm chi tiết bề mặt đảo. */
let noiseTex = null;
export function noiseTexture() {
  if (noiseTex) return noiseTex;
  const N = 256;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(N, N);
  const r = rng(77);
  const layers = [4, 8, 16, 32, 64].map((g) => ({ g, v: Float32Array.from({ length: g * g }, () => r()) }));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let s = 0;
      let amp = 0.5;
      for (const { g, v } of layers) {
        const fx = (x / N) * g;
        const fy = (y / N) * g;
        const xi = Math.floor(fx);
        const yi = Math.floor(fy);
        const u = fx - xi;
        const w = fy - yi;
        const su = u * u * (3 - 2 * u);
        const sw = w * w * (3 - 2 * w);
        const at = (i, j) => v[((j % g) * g + (i % g))];
        const a = at(xi, yi);
        const b = at(xi + 1, yi);
        const cc = at(xi, yi + 1);
        const d = at(xi + 1, yi + 1);
        s += (a + (b - a) * su + (cc - a) * sw + (a - b - cc + d) * su * sw) * amp;
        amp *= 0.5;
      }
      const k = (y * N + x) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.min(255, s * 255 * 1.03);
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  noiseTex = new THREE.CanvasTexture(c);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  return noiseTex;
}

// Tô màu theo độ cao, độ dốc và nhiễu (giá trị màu tuyến tính).
let terrainMat = null;
function terrainMaterial() {
  if (terrainMat) return terrainMat;
  terrainMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTPos;\nvarying vec3 vTN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise;\nvarying vec3 vTPos;\nvarying vec3 vTN;')
      .replace('#include <map_fragment>', `
  float hgt = vTPos.y;
  float slope = 1.0 - normalize(vTN).y;
  float n1 = texture2D(uNoise, vTPos.xz * 0.0021).r;
  float n2 = texture2D(uNoise, vTPos.xz * 0.019).r * 0.5 + texture2D(uNoise, mat2(0.6, -0.8, 0.8, 0.6) * vTPos.xz * 0.0071).r * 0.5;
  // hai tầng chi tiết xoay lệch nhau để không lộ ô lặp
  float n3 = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * vTPos.xz * 0.043).r * 0.6 + texture2D(uNoise, mat2(0.28, -0.96, 0.96, 0.28) * vTPos.xz * 0.0137).r * 0.4;
  vec3 sand = vec3(0.62, 0.52, 0.32);
  vec3 wet = vec3(0.36, 0.3, 0.2);
  vec3 grass = vec3(0.16, 0.27, 0.07);
  vec3 forest = vec3(0.05, 0.13, 0.04);
  vec3 dry = vec3(0.3, 0.29, 0.13);
  vec3 rock = vec3(0.3, 0.28, 0.25);
  vec3 col = mix(grass, forest, smoothstep(0.38, 0.62, n1 + n2 * 0.25));
  col = mix(col, dry, smoothstep(0.62, 0.8, n2) * 0.6);
  float beach = smoothstep(2.0, 7.0, hgt + (n2 - 0.5) * 6.0);
  col = mix(mix(wet, sand, smoothstep(-0.5, 1.5, hgt)), col, beach);
  col = mix(col, rock * (0.8 + 0.4 * n3), smoothstep(0.32, 0.5, slope + (n2 - 0.5) * 0.2));
  col *= 0.8 + 0.4 * n3;
  col = mix(col, vec3(0.08, 0.2, 0.2), smoothstep(0.0, -6.0, hgt));
  diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.55, smoothstep(1.5, -0.5, vTPos.y));');
  };
  terrainMat.customProgramCacheKey = () => 'terrain';
  return terrainMat;
}

/**
 * Một đảo đồi. Trả về {mesh, height(x, z), info} với height cho toạ độ cục bộ (để rải cây, đặt công trình).
 * flat: bán kính vùng san phẳng ở giữa (đảo căn cứ).
 */
export function islandTerrain(seed, R, H, { flat = 0, flatY = 0, seg = 72 } = {}) {
  const r = rng(seed * 7919 + 13);
  const noise = makeNoise(seed + 3);
  const bumps = Array.from({ length: 5 }, () => ({ a: r() * Math.PI * 2, f: 1 + Math.floor(r() * 4), k: 0.06 + r() * 0.12 }));
  const peaks = Array.from({ length: 3 }, () => ({ x: (r() - 0.5) * R * 0.8, z: (r() - 0.5) * R * 0.8, s: 0.3 + r() * 0.4, k: 0.5 + r() * 0.6 }));
  const height = (x, z) => {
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
    const n = noise(x / R * 2.2 + 10, z / R * 2.2 + 10);
    let h = H * Math.pow(base, 1.1) * (0.35 + 0.45 * peak + 0.55 * n) - 6 - Math.max(0, d - 1) * 60;
    if (flat) {
      const f = Math.hypot(x, z) / flat;
      const k = f < 1 ? 1 : Math.max(0, 1 - (f - 1) * 2.5);
      h = h * (1 - k) + flatY * k;
    }
    return h;
  };
  const size = R * 2.8;
  const N = seg;
  const pos = new Float32Array((N + 1) * (N + 1) * 3);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = (i / N - 0.5) * size;
      const z = (j / N - 0.5) * size;
      const k = (j * (N + 1) + i) * 3;
      pos[k] = x;
      pos[k + 1] = height(x, z);
      pos[k + 2] = z;
    }
  }
  const idx = [];
  const under = (a) => pos[a * 3 + 1] < -5;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + 1;
      const c = a + N + 1;
      const d = c + 1;
      if (under(a) && under(b) && under(c) && under(d)) continue; // bỏ phần chìm sâu cho nhẹ
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, terrainMaterial());
  mesh.receiveShadow = true;
  return { mesh, height, R, H };
}

/**
 * Rừng cây trên mọi đảo: một InstancedMesh (tán cây khối đa diện, màu xanh lệch nhau).
 * isl: [{height, R, H, x, z}] toạ độ thế giới của tâm đảo.
 */
export function forest(isl, { count = 2600, seed = 5 } = {}) {
  const r = rng(seed);
  // tán cây: khối cầu có gợn (nhiễu theo hướng), tối dần xuống gốc như bị che sáng
  const geo = new THREE.SphereGeometry(1, 9, 6);
  const gp = geo.attributes.position;
  const tone = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < gp.count; i++) {
    v.fromBufferAttribute(gp, i);
    const k = 1 + 0.16 * Math.sin(v.x * 5.1 + v.y * 2.3) * Math.cos(v.z * 4.7 - v.y * 3.1) + 0.08 * Math.sin(v.y * 9 + v.x * 7);
    v.multiplyScalar(k);
    if (v.y < 0) v.y *= 0.55; // đáy tán phẳng hơn
    gp.setXYZ(i, v.x, v.y, v.z);
    const ao = 0.45 + 0.55 * Math.min(1, Math.max(0, (v.y + 0.6) / 1.4));
    tone.push(ao, ao, ao);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3));
  geo.computeVertexNormals();
  geo.translate(0, 0.55, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, vertexColors: true });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  const greens = ['#2c4a1c', '#36551f', '#243f18', '#3d5a24', '#2f4f2a'].map((c) => new THREE.Color(c));
  const total = isl.reduce((a, i) => a + i.R * i.R, 0);
  let n = 0;
  for (const it of isl) {
    const want = Math.round((count * it.R * it.R) / total);
    let tries = 0;
    let placed = 0;
    while (placed < want && tries < want * 12 && n < count) {
      tries++;
      const x = (r() - 0.5) * it.R * 2.2;
      const z = (r() - 0.5) * it.R * 2.2;
      const h = it.height(x, z);
      if (h < 6 || h > it.H * 0.8) continue;
      const slope = Math.abs(it.height(x + 4, z) - h) + Math.abs(it.height(x, z + 4) - h);
      if (slope > 3.2) continue;
      if (it.clear && Math.hypot(x, z) < it.clear) continue;
      const k = 6 + r() * 9;
      p.set(it.x + x, h - 1, it.z + z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      s.set(k * (0.8 + r() * 0.3), k * (1 + r() * 0.5), k * (0.8 + r() * 0.3));
      m.compose(p, q, s);
      mesh.setMatrixAt(n, m);
      col.copy(greens[Math.floor(r() * greens.length)]).multiplyScalar(0.8 + r() * 0.4);
      mesh.setColorAt(n, col);
      n++;
      placed++;
    }
  }
  mesh.count = n;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Hoạ tiết đường băng: vạch ngưỡng, vạch tâm, vạch chạm bánh, mép (không có chữ số thật của sân bay nào). */
function runwayTexture() {
  const W = 128;
  const H = 2048;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  x.fillStyle = '#3a3d42';
  x.fillRect(0, 0, W, H);
  const r = rng(9);
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.05})`;
    x.fillRect(r() * W, r() * H, 1 + r() * 2, 1 + r() * 4);
  }
  // vết bánh xe đen ở vùng chạm bánh
  for (const y0 of [180, H - 420]) {
    const g = x.createLinearGradient(0, y0, 0, y0 + 240);
    g.addColorStop(0, 'rgba(10,10,10,0)');
    g.addColorStop(0.5, 'rgba(10,10,10,0.45)');
    g.addColorStop(1, 'rgba(10,10,10,0)');
    x.fillStyle = g;
    x.fillRect(W * 0.3, y0, W * 0.4, 240);
  }
  x.fillStyle = '#e9ecef';
  x.fillRect(4, 0, 3, H);
  x.fillRect(W - 7, 0, 3, H);
  for (let y = 120; y < H - 120; y += 56) x.fillRect(W / 2 - 1.5, y, 3, 30);
  for (const top of [true, false]) {
    for (let k = 0; k < 8; k++) {
      const px = 12 + k * 13.5;
      const y = top ? 12 : H - 62;
      x.fillRect(px, y, 8, 50);
    }
    for (const d of [150, 230, 310]) {
      const y = top ? d : H - d - 24;
      x.fillRect(W * 0.28, y, 8, 24);
      x.fillRect(W * 0.72 - 8, y, 8, 24);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Đảo căn cứ: địa hình có vùng san phẳng, đường băng, đường lăn, sân đỗ, nhà chứa, tháp chỉ huy, bồn nhiên liệu. */
export function baseIsland() {
  const FLAT_Y = 18;
  const t = islandTerrain(3, 1000, 160, { flat: 760, flatY: FLAT_Y, seg: 88 });
  const g = new THREE.Group();
  g.add(t.mesh);
  // mặt đường nằm sát mặt đất: đẩy lên trước trong bộ đệm độ sâu để không nhấp nháy khi nhìn từ xa
  const lift = (m, k) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k * 2 });
  const std = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const concrete = lift(std('#8d9096', 0.9), 2);
  const y = FLAT_Y + 0.8;
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(50, 1400), lift(new THREE.MeshStandardMaterial({ map: runwayTexture(), roughness: 0.85 }), 4));
  runway.rotation.x = -Math.PI / 2;
  runway.position.y = y + 0.3;
  runway.receiveShadow = true;
  g.add(runway);
  const shoulder = new THREE.Mesh(new THREE.PlaneGeometry(70, 1440), lift(std('#5e6267'), 1));
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.y = y;
  g.add(shoulder);
  const taxi = new THREE.Mesh(new THREE.PlaneGeometry(22, 1100), concrete);
  taxi.rotation.x = -Math.PI / 2;
  taxi.position.set(110, y + 0.15, 0);
  g.add(taxi);
  for (const z of [-500, 0, 500]) {
    const link = new THREE.Mesh(new THREE.PlaneGeometry(90, 18), concrete);
    link.rotation.x = -Math.PI / 2;
    link.position.set(65, y + 0.2, z);
    g.add(link);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(130, 420), concrete);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(200, y + 0.1, -60);
  g.add(apron);
  // nhà chứa máy bay mái vòm
  const hangarMat = std('#7c848c', 0.6, 0.4);
  const doorMat = std('#3d4248', 0.7, 0.3);
  for (let i = 0; i < 5; i++) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 46, 20, 1, false, 0, Math.PI), hangarMat);
    h.rotation.z = Math.PI / 2;
    h.rotation.y = Math.PI / 2;
    h.position.set(300, y, -240 + i * 80);
    h.castShadow = true;
    g.add(h);
    const door = new THREE.Mesh(new THREE.CircleGeometry(19.5, 20, 0, Math.PI), doorMat);
    door.rotation.y = -Math.PI / 2;
    door.position.set(276.8, y, -240 + i * 80);
    g.add(door);
  }
  // tháp chỉ huy
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 30, 12), std('#c9ccd0', 0.7));
  tower.position.set(190, y + 15, 220);
  g.add(tower);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(8, 6, 6, 12), new THREE.MeshStandardMaterial({ color: '#1f3346', roughness: 0.1, metalness: 0.8 }));
  cab.position.set(190, y + 33, 220);
  g.add(cab);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 1, 12), std('#5b6168'));
  roof.position.set(190, y + 36.5, 220);
  g.add(roof);
  // bồn nhiên liệu
  for (let i = 0; i < 3; i++) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 10, 18), std('#d7dadd', 0.5, 0.2));
    tank.position.set(240 + i * 24, y + 5, 330);
    g.add(tank);
  }
  return { group: g, terrain: t, clear: 780 };
}

// Đảo: địa hình sinh từ nhiễu (đồi, sườn dốc, bãi cát), tô màu trong shader theo độ cao và độ dốc,
// rừng cây vẽ hàng loạt (một lượt vẽ cho mọi đảo), đảo căn cứ có đường băng kẻ vạch, sân đỗ, tháp chỉ huy.

import * as THREE from '../../vendor/three/three.module.js';
import { makeIslandHeight } from '../islands.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from './clouds.js';

function rng(seed) {
  let s = (seed * 16807) % 2147483647 || 1;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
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
/** Đồng hồ cho sóng vỗ bờ; world.js gán uTime dùng chung trước khi vẽ. */
export const TERRAIN_U = { uTime: { value: 0 } };
/**
 * Bảng màu đất theo vùng khí hậu của bản đồ (maps.js: biome). Một vật liệu dùng chung cho mọi đảo; đổi bản đồ
 * chỉ đổi giá trị uniform, không dựng lại shader.
 */
const BIOMES = {
  tropical: {
    sand: [0.62, 0.52, 0.32], wet: [0.36, 0.3, 0.2], grass: [0.16, 0.27, 0.07], lush: [0.12, 0.25, 0.05],
    forest: [0.05, 0.13, 0.04], dry: [0.3, 0.29, 0.13], rock: [0.3, 0.28, 0.25], strata: 0, snow: 0, snowLine: 9999,
  },
  // sa mạc: cát vàng cam, đất khô đỏ, vách đá sa thạch đỏ có vân tầng, vạt cỏ khô thưa
  desert: {
    sand: [0.78, 0.56, 0.33], wet: [0.45, 0.31, 0.2], grass: [0.66, 0.43, 0.25], lush: [0.6, 0.38, 0.22],
    forest: [0.48, 0.26, 0.14], dry: [0.55, 0.44, 0.24], rock: [0.62, 0.27, 0.13], strata: 1, snow: 0, snowLine: 9999,
  },
  // xứ lạnh: bờ sỏi xám, cỏ lãnh nguyên nâu xanh, đất rừng thông sẫm, đá granite xám lạnh, tuyết từ ~70 m
  arctic: {
    sand: [0.42, 0.42, 0.4], wet: [0.22, 0.23, 0.23], grass: [0.25, 0.28, 0.17], lush: [0.2, 0.25, 0.14],
    forest: [0.1, 0.15, 0.1], dry: [0.36, 0.33, 0.24], rock: [0.33, 0.34, 0.36], strata: 0, snow: 1, snowLine: 70,
  },
};
const BIOME_U = {
  uSand: { value: new THREE.Color() }, uWet: { value: new THREE.Color() }, uGrass: { value: new THREE.Color() },
  uLush: { value: new THREE.Color() }, uForest: { value: new THREE.Color() }, uDry: { value: new THREE.Color() },
  uRock: { value: new THREE.Color() }, uSnowCol: { value: new THREE.Color(0.86, 0.9, 0.95) },
  uStrata: { value: 0 }, uSnow: { value: 0 }, uSnowLine: { value: 9999 },
};
/** Vật liệu đất dùng chung (không huỷ khi dựng lại bản đồ). */
export const sharedTerrainMaterial = () => terrainMaterial();

/** Đổi bảng màu đất theo vùng khí hậu ('tropical' | 'desert' | 'arctic'). */
export function setBiome(name) {
  const b = BIOMES[name] ?? BIOMES.tropical;
  for (const k of ['sand', 'wet', 'grass', 'lush', 'forest', 'dry', 'rock']) BIOME_U[`u${k[0].toUpperCase()}${k.slice(1)}`].value.setRGB(...b[k]);
  BIOME_U.uStrata.value = b.strata;
  BIOME_U.uSnow.value = b.snow;
  BIOME_U.uSnowLine.value = b.snowLine;
}
setBiome('tropical');

function terrainMaterial() {
  if (terrainMat) return terrainMat;
  terrainMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  terrainMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNoise = { value: noiseTexture() };
    sh.uniforms.uTime = TERRAIN_U.uTime;
    Object.assign(sh.uniforms, CLOUD_SHADOW);
    Object.assign(sh.uniforms, BIOME_U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTPos;\nvarying vec3 vTN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uNoise;\nuniform float uTime;\nvarying vec3 vTPos;\nvarying vec3 vTN;\nuniform vec3 uSand, uWet, uGrass, uLush, uForest, uDry, uRock, uSnowCol;\nuniform float uStrata, uSnow, uSnowLine;\n${CLOUD_SHADOW_GLSL}`)
      .replace('#include <map_fragment>', `
  float hgt = vTPos.y;
  float slope = 1.0 - normalize(vTN).y;
  float n1 = texture2D(uNoise, vTPos.xz * 0.0021).r;
  float n2 = texture2D(uNoise, vTPos.xz * 0.019).r * 0.5 + texture2D(uNoise, mat2(0.6, -0.8, 0.8, 0.6) * vTPos.xz * 0.0071).r * 0.5;
  // hai tầng chi tiết xoay lệch nhau để không lộ ô lặp
  float n3 = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * vTPos.xz * 0.043).r * 0.6 + texture2D(uNoise, mat2(0.28, -0.96, 0.96, 0.28) * vTPos.xz * 0.0137).r * 0.4;
  vec3 sand = uSand;
  vec3 wet = uWet;
  vec3 grass = uGrass;
  vec3 forest = uForest;
  vec3 dry = uDry;
  vec3 rock = uRock;
  // Cỏ: ba tầng nhiễu (mảng lớn, bụi cỏ, ngọn cỏ) cho mặt đất lốm đốm tự nhiên thay vì một màu phẳng.
  float n4 = texture2D(uNoise, mat2(0.6, 0.8, -0.8, 0.6) * vTPos.xz * 0.11).r;
  float n5 = texture2D(uNoise, mat2(-0.3, 0.95, -0.95, -0.3) * vTPos.xz * 0.37).r;
  vec3 lush = uLush;
  vec3 col = mix(grass, lush, mix(0.5, smoothstep(0.35, 0.65, n4), 1.0 - smoothstep(0.15, 0.8, length(fwidth(vTPos.xz)) * 0.11)));
  col = mix(col, forest, smoothstep(0.38, 0.62, n1 + n2 * 0.25));
  col = mix(col, dry, smoothstep(0.64, 0.82, n2 * 0.8 + n4 * 0.2) * 0.45);
  // tầng ngọn cỏ chỉ hiện khi nhìn gần (mờ dần theo cỡ điểm ảnh để không sinh vân moiré ở xa)
  float fade5 = 1.0 - smoothstep(0.08, 0.6, length(fwidth(vTPos.xz)) * 0.37);
  col *= 1.0 + (0.28 * n5 - 0.14) * fade5;
  float beach = smoothstep(2.0, 7.0, hgt + (n2 - 0.5) * 6.0);
  col = mix(mix(wet, sand, smoothstep(-0.5, 1.5, hgt)), col, beach);
  // đá: sa mạc có vân phân tầng theo độ cao (lớp trầm tích đỏ, vàng xen nhau), lượn nhẹ theo nhiễu
  float strata = 0.8 + 0.2 * sin(hgt * 0.55 + n1 * 5.0) + 0.12 * sin(hgt * 1.9 + n2 * 3.0);
  vec3 rockC = rock * (0.8 + 0.4 * n3) * mix(1.0, strata, uStrata);
  col = mix(col, rockC, smoothstep(0.32, 0.5, slope + (n2 - 0.5) * 0.2));
  // tuyết: phủ trên cao và mặt bằng, vách dốc lộ đá; dưới đường tuyết còn lốm đốm vạt tuyết
  float snowH = smoothstep(uSnowLine - 30.0, uSnowLine + 30.0, hgt + (n2 - 0.5) * 70.0 + (n1 - 0.5) * 40.0);
  float snowM = uSnow * snowH * (1.0 - smoothstep(0.42, 0.7, slope + (n3 - 0.5) * 0.25));
  col = mix(col, uSnowCol * (0.9 + 0.12 * n3), snowM);
  col *= 0.8 + 0.4 * n3;
  col = mix(col, vec3(0.08, 0.2, 0.2), smoothstep(0.0, -6.0, hgt));
  // Sóng vỗ bờ: mép nước dâng lên rút xuống trên bãi cát, để lại cát ướt sẫm và bọt trắng đứt đoạn.
  float swash = 0.6 + 0.5 * sin(uTime * 0.8 + n2 * 9.0 + n1 * 4.0);
  col = mix(col, wet * 0.85, smoothstep(1.7, 0.6, hgt) * 0.6);
  float foamBand = smoothstep(swash + 0.45, swash, hgt) * smoothstep(-0.05, 0.3, hgt);
  float breakup = smoothstep(0.42, 0.7, n3 + 0.2 * sin(dot(vTPos.xz, vec2(0.11, 0.07)) * 3.0 - uTime * 1.3));
  col = mix(col, vec3(0.86, 0.89, 0.9), foamBand * (0.35 + 0.65 * breakup) * 0.9);
  // Bóng mây trôi trên đảo.
  col *= 1.0 - cloudShadow(vTPos) * 0.6;
  diffuseColor.rgb = col;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
  // Gồ ghề nhỏ của mặt đất từ nhiễu (không cần bản đồ pháp tuyến): nghiêng pháp tuyến theo độ dốc của nhiễu.
  {
    vec2 bp = vTPos.xz * 0.043;
    float e = 0.02;
    float hx = texture2D(uNoise, bp + vec2(e, 0.0)).r - texture2D(uNoise, bp - vec2(e, 0.0)).r;
    float hz = texture2D(uNoise, bp + vec2(0.0, e)).r - texture2D(uNoise, bp - vec2(0.0, e)).r;
    float land = smoothstep(1.0, 4.0, vTPos.y) * (1.0 - smoothstep(0.1, 0.7, length(fwidth(vTPos.xz)) * 0.043));
    normal = normalize(normal + (viewMatrix * vec4(-hx, 0.0, -hz, 0.0)).xyz * 2.2 * land);
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.95, 0.55, smoothstep(1.5, -0.5, vTPos.y));');
  };
  terrainMat.customProgramCacheKey = () => 'terrain';
  return terrainMat;
}

/**
 * Một đảo đồi. Trả về {mesh, height(x, z), info} với height cho toạ độ cục bộ (để rải cây, đặt công trình).
 * flat: bán kính vùng san phẳng ở giữa (đảo căn cứ).
 */
export function islandTerrain(seed, R, H, { flat = 0, flatY = 0, seg = 72, style = 'hills' } = {}) {
  const height = makeIslandHeight(seed, R, H, { flat, flatY, style });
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
/**
 * Một cây lá rộng: thân nâu và tán gồm ba khối tròn chụm lại (bóng cây không còn là một quả cầu).
 * Màu theo đỉnh (thân nâu, tán xanh sáng dần lên ngọn), pháp tuyến tán bẻ ra từ tâm tán cho bóng tròn mềm
 * kiểu tranh vẽ thay vì gờ cạnh. Gốc ở y = 0, cao khoảng 2 đơn vị.
 */
function broadleafGeo(r, lo = false) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.07, 0.11, 0.9, lo ? 4 : 6, 1, true).translate(0, 0.45, 0);
  parts.push({ g: trunk, color: (y) => [0.33, 0.24, 0.16].map((c) => c * (0.7 + 0.3 * y)), center: null });
  const lumps = [
    [0, 1.25, 0, 0.78],
    [0.42 + (r() - 0.5) * 0.2, 1.0, 0.18, 0.55],
    [-0.36, 1.05, -0.28 + (r() - 0.5) * 0.2, 0.58],
    [0.05, 1.7, -0.08, 0.5],
  ];
  const C = new THREE.Vector3(0, 1.25, 0);
  for (const [x, y, z, rad] of lumps) {
    const g = lo ? new THREE.IcosahedronGeometry(rad, 0) : new THREE.SphereGeometry(rad, 7, 5);
    const gp = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < gp.count; i++) {
      v.fromBufferAttribute(gp, i);
      const k = 1 + 0.12 * Math.sin(v.x * 9.1 + v.y * 4.3) * Math.cos(v.z * 8.7 - v.y * 5.1);
      v.multiplyScalar(k);
      if (v.y < 0) v.y *= 0.6;
      gp.setXYZ(i, v.x, v.y, v.z);
    }
    g.translate(x, y, z);
    parts.push({ g, center: C });
  }
  return finishTree(parts, (y, top) => {
    // dưới tán tối và hơi lam, ngọn sáng và ngả vàng
    const t = Math.min(1, Math.max(0, (y - 0.6) / 1.6));
    return [0.42 + 0.48 * t + 0.08 * top, 0.5 + 0.42 * t, 0.42 + 0.14 * t];
  });
}

/** Cây dừa: thân cong mảnh có đốt, chùm tàu lá rủ xuống. Gốc ở y = 0, cao khoảng 2 đơn vị. */
function palmGeo(r, lo = false) {
  const parts = [];
  const bend = 0.25 + r() * 0.25;
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector3(bend * t * t, t * 1.75, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const trunk = new THREE.TubeGeometry(curve, lo ? 3 : 8, 0.045, lo ? 3 : 5, false);
  const tp = trunk.attributes.position;
  const tc = [];
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const ring = 0.85 + 0.15 * Math.sin(y * 60);
    tc.push(0.42 * ring, 0.33 * ring, 0.22 * ring);
  }
  trunk.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  parts.push({ g: trunk, fixed: true });
  const top = pts[6];
  const N = 8;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + r() * 0.3;
    const L = 0.8 + r() * 0.25;
    // tàu lá: dải 5 đoạn, rộng ở giữa, cong rủ xuống theo parabol
    const g = new THREE.PlaneGeometry(1, 1, lo ? 2 : 5, 1);
    const gp = g.attributes.position;
    for (let k = 0; k < gp.count; k++) {
      const u = gp.getX(k) + 0.5;
      const side = gp.getY(k);
      const w = Math.sin(Math.PI * Math.min(1, u * 1.1)) * 0.17;
      const x = u * L;
      const y = 0.25 * u - 0.75 * u * u * L;
      gp.setXYZ(k, x, y, side * w * 2 * (1 - u * 0.3));
    }
    g.rotateX((r() - 0.5) * 0.6);
    g.rotateY(a);
    g.translate(top.x, top.y, top.z);
    parts.push({ g, center: new THREE.Vector3(top.x, top.y - 0.3, top.z) });
  }
  return finishTree(parts, (y) => {
    const t = Math.min(1, Math.max(0, y - 1.2));
    return [0.62 + 0.3 * t, 0.78 + 0.2 * t, 0.42];
  });
}

/**
 * Cây thông: thân thẳng, bốn tầng tán hình nón nhỏ dần lên ngọn, mép tán răng cưa. Mặt trên tán có tuyết đọng
 * (màu theo đỉnh: chỗ pháp tuyến hướng lên thì trắng). Gốc ở y = 0, cao khoảng 2 đơn vị.
 */
function coniferGeo(r, lo = false) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.035, 0.06, 0.7, lo ? 4 : 6, 1, true).translate(0, 0.35, 0);
  parts.push({ g: trunk, color: (y) => [0.3, 0.22, 0.16].map((c) => c * (0.7 + 0.3 * y)) });
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const rad = 0.52 * (1 - t * 0.72) * (0.9 + r() * 0.2);
    const h = 0.62 * (1 - t * 0.35);
    const y0 = 0.38 + t * 1.25;
    const g = new THREE.ConeGeometry(rad, h, lo ? 6 : 10, 1, true);
    const gp = g.attributes.position;
    const v = new THREE.Vector3();
    for (let k = 0; k < gp.count; k++) {
      v.fromBufferAttribute(gp, k);
      // mép dưới tán lởm chởm (cành thông), xoay lệch mỗi tầng
      if (v.y < 0) {
        const a = Math.atan2(v.z, v.x);
        const jag = 1 + 0.18 * Math.sin(a * 7 + i * 1.7) * (lo ? 0 : 1);
        v.x *= jag;
        v.z *= jag;
        v.y -= 0.06 * Math.abs(Math.sin(a * 7 + i));
      }
      gp.setXYZ(k, v.x, v.y, v.z);
    }
    g.translate(0, y0 + h / 2, 0);
    parts.push({ g, snow: true });
  }
  return finishTree(parts, (y) => {
    const t = Math.min(1, Math.max(0, (y - 0.4) / 1.6));
    return [0.16 + 0.08 * t, 0.27 + 0.1 * t, 0.2 + 0.05 * t];
  });
}

/** Gộp các phần cây; phần có tâm tán thì pháp tuyến trộn với hướng từ tâm ra (bóng tròn mềm). */
function finishTree(parts, leafColor) {
  const out = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (const { g, center, fixed, color, snow } of parts) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    geo.computeVertexNormals();
    const gp = geo.attributes.position;
    const gn = geo.attributes.normal;
    const cols = fixed ? null : [];
    for (let i = 0; i < gp.count; i++) {
      v.fromBufferAttribute(gp, i);
      if (center) {
        n.fromBufferAttribute(gn, i);
        const out = v.clone().sub(center).normalize();
        n.lerp(out, 0.75).normalize();
        gn.setXYZ(i, n.x, n.y, n.z);
      }
      if (cols) {
        const c = color ? color(v.y) : leafColor(v.y, Math.max(0, v.y - 1.5));
        if (snow) {
          // tuyết đọng trên mặt tán hướng lên trời
          n.fromBufferAttribute(gn, i);
          const k = Math.min(1, Math.max(0, (n.y - 0.35) / 0.4)) * 0.85;
          for (let j = 0; j < 3; j++) c[j] += ([0.9, 0.93, 0.97][j] - c[j]) * k;
        }
        cols.push(...c);
      }
    }
    if (cols) geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    out.push(geo);
  }
  return mergeAll(out);
}

function mergeAll(list) {
  let count = 0;
  for (const g of list) count += g.attributes.position.count;
  const pos = new Float32Array(count * 3);
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/**
 * Rừng cây cho mọi đảo, vẽ hàng loạt: ba kiểu cây lá rộng (khác dáng tán) và cây dừa ở dải gần bờ.
 * Màu từng cây là một sắc nhân lên màu theo đỉnh (thân vẫn nâu, tán xanh lệch vàng / lam khác nhau).
 */
export function forest(isl, { count = 2600, seed = 5, biome = 'tropical' } = {}) {
  const r = rng(seed);
  const arctic = biome === 'arctic';
  const desert = biome === 'desert';
  const make = (lo) => (arctic
    ? [coniferGeo(rng(11), lo), coniferGeo(rng(23), lo), coniferGeo(rng(37), lo), coniferGeo(rng(41), lo), coniferGeo(rng(53), lo)]
    : [broadleafGeo(rng(11), lo), broadleafGeo(rng(23), lo), broadleafGeo(rng(37), lo), palmGeo(rng(41), lo), palmGeo(rng(53), lo)]);
  const kinds = make(false);
  const palm = (k) => !arctic && k >= 3;
  // sa mạc: cây thưa (bụi gai, chà là quanh bờ nước), xứ lạnh: rừng thông dày ở dải đất thấp
  if (desert) count = Math.round(count * 0.14);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  // Lá cây thật để ánh sáng xuyên qua: phía khuất nắng vẫn sáng nhẹ (bóng không đen kịt).
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.13, 0.06);',
    );
  };
  const items = kinds.map(() => []);
  const total = isl.reduce((a, i) => a + i.R * i.R, 0);
  const tints = (arctic
    ? ['#e3e3e3', '#d6dcd8', '#e8e4de', '#dadada', '#ced6d2'] // gần trung tính: màu xanh và tuyết đã nằm trong màu theo đỉnh
    : desert
      ? ['#6b6a2e', '#7a6f34', '#5f6330', '#81743a', '#6a5f2c']
      : ['#3f6a26', '#4a7a2c', '#355f24', '#5a8030', '#36602f', '#4b6e25', '#2f5a2a']).map((c) => new THREE.Color(c));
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
      // xứ lạnh: thông chỉ mọc dưới đường tuyết; nơi khác: không lên quá 80% đỉnh
      if (h < 5 || h > (arctic ? Math.min(it.H * 0.8, 95) : it.H * 0.8)) continue;
      const slope = Math.abs(it.height(x + 4, z) - h) + Math.abs(it.height(x, z + 4) - h);
      if (slope > 3.2) continue;
      if (it.clear && Math.hypot(x, z) < it.clear) continue;
      let k;
      let size;
      if (arctic) {
        k = Math.floor(r() * 5);
        size = 8 + r() * 8;
      } else if (desert) {
        // chà là ở dải sát bờ, còn lại là bụi gai thấp
        k = h < 12 && r() < 0.6 ? 3 + Math.floor(r() * 2) : Math.floor(r() * 3);
        size = palm(k) ? 8 + r() * 5 : 2.2 + r() * 2.8;
      } else {
        // gần bờ (thấp) chủ yếu là dừa, lên cao là cây lá rộng
        const coast = h < 16 ? 0.75 : h < 28 ? 0.25 : 0.03;
        k = r() < coast ? 3 + Math.floor(r() * 2) : Math.floor(r() * 3);
        size = palm(k) ? 9 + r() * 6 : 6.5 + r() * 9;
      }
      items[k].push({ x: it.x + x, y: h - 0.6, z: it.z + z, size, rot: r() * 6.28, sq: 0.85 + r() * 0.3, tint: tints[Math.floor(r() * tints.length)], light: 0.85 + r() * 0.3 });
      n++;
      placed++;
    }
  }
  // Chia rừng thành ô CELL m: ô ngoài khung nhìn bị bỏ qua (frustum culling theo ô), ô xa dùng mẫu ít đa giác
  // và vẽ thưa bớt (ở xa vài điểm ảnh, sương đã nhạt bớt nên mắt không thấy khác).
  const CELL = 700;
  const lows = make(true);
  const group = new THREE.Group();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  const Y = new THREE.Vector3(0, 1, 0);
  kinds.forEach((geo, k) => {
    const cells = new Map();
    for (const t of items[k]) {
      const key = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(t);
    }
    for (const list of cells.values()) {
      // Xáo thứ tự để giảm mật độ (chỉ vẽ phần đầu danh sách) thì cây thưa đều trong ô.
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      let cx = 0;
      let cz = 0;
      list.forEach((t, i) => {
        p.set(t.x, t.y, t.z);
        q.setFromAxisAngle(Y, t.rot);
        sc.set(t.size * t.sq, t.size * (palm(k) ? 1 : 0.9 + t.sq * 0.2), t.size * (2 - t.sq));
        m.compose(p, q, sc);
        mesh.setMatrixAt(i, m);
        // sắc cây chuẩn hoá quanh màu trắng để thân giữ màu nâu
        col.copy(t.tint).multiplyScalar(1 / 0.36).multiplyScalar(t.light * 0.47);
        col.r = Math.min(col.r, 1.3);
        mesh.setColorAt(i, col);
        cx += t.x / list.length;
        cz += t.z / list.length;
      });
      mesh.computeBoundingSphere();
      Object.assign(mesh.userData, { full: list.length, hi: geo, lo: lows[k], cx, cz, far: false });
      group.add(mesh);
    }
  });
  let density = 1;
  const fit = (mesh) => {
    mesh.count = Math.max(1, Math.round(mesh.userData.full * density * (mesh.userData.far ? 0.6 : 1)));
  };
  /** Mật độ 0..1 theo mức đồ hoạ (máy yếu vẽ bớt cây). */
  group.userData.setDensity = (k) => {
    density = k;
    for (const mesh of group.children) fit(mesh);
  };
  /** Gọi mỗi khung: ô xa hơn LOD m dùng mẫu ít đa giác (có khoảng trễ để khỏi đổi qua lại liên tục). */
  const LOD = 1100;
  group.userData.lod = (cam) => {
    for (const mesh of group.children) {
      const u = mesh.userData;
      const d = Math.hypot(cam.x - u.cx, cam.z - u.cz) - mesh.boundingSphere.radius * 0.5;
      const far = u.far ? d > LOD - 120 : d > LOD + 120;
      if (far === u.far) continue;
      u.far = far;
      mesh.geometry = far ? u.lo : u.hi;
      fit(mesh);
    }
  };
  return group;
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
/** Bê tông sân bay: tấm 5 m có khe co giãn, vệt dầu và bánh xe, mỗi tấm một tông. Một ô hoạ tiết = 20 m. */
let concreteTex = null;
function concreteTexture() {
  if (concreteTex) return concreteTex;
  const N = 512;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d');
  const r = rng(41);
  const cell = N / 4;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const v = 138 + Math.floor(r() * 22);
      x.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      x.fillRect(i * cell, j * cell, cell, cell);
    }
  }
  for (let k = 0; k < 4000; k++) {
    const v = 110 + Math.floor(r() * 70);
    x.fillStyle = `rgba(${v},${v},${v},0.25)`;
    x.fillRect(r() * N, r() * N, 1 + r() * 2, 1 + r() * 2);
  }
  for (let k = 0; k < 14; k++) {
    const gx = r() * N;
    const gy = r() * N;
    const rr = 8 + r() * 30;
    const gr = x.createRadialGradient(gx, gy, 0, gx, gy, rr);
    gr.addColorStop(0, 'rgba(40,38,34,0.35)');
    gr.addColorStop(1, 'rgba(40,38,34,0)');
    x.fillStyle = gr;
    x.fillRect(gx - rr, gy - rr, rr * 2, rr * 2);
  }
  x.strokeStyle = 'rgba(55,57,60,0.85)';
  x.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    x.beginPath();
    x.moveTo(i * cell, 0);
    x.lineTo(i * cell, N);
    x.moveTo(0, i * cell);
    x.lineTo(N, i * cell);
    x.stroke();
  }
  concreteTex = new THREE.CanvasTexture(c);
  concreteTex.colorSpace = THREE.SRGBColorSpace;
  concreteTex.wrapS = concreteTex.wrapT = THREE.RepeatWrapping;
  concreteTex.anisotropy = 8;
  return concreteTex;
}

/** Tôn sóng cho mái vòm nhà chứa máy bay: sọc sáng tối theo chu vi. */
let ribTex = null;
function ribTexture() {
  if (ribTex) return ribTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 16;
  const x = c.getContext('2d');
  for (let i = 0; i < 256; i++) {
    const v = Math.round(150 + 60 * Math.sin((i / 256) * Math.PI * 2 * 32));
    x.fillStyle = `rgb(${v},${v},${v})`;
    x.fillRect(i, 0, 1, 16);
  }
  ribTex = new THREE.CanvasTexture(c);
  ribTex.colorSpace = THREE.SRGBColorSpace;
  ribTex.wrapS = ribTex.wrapT = THREE.RepeatWrapping;
  ribTex.repeat.set(3, 1);
  return ribTex;
}

/** Mặt phẳng nằm ngang có toạ độ hoạ tiết theo mét (20 m một ô bê tông). */
function slab(w, h) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / 20, (uv.getY(i) * h) / 20);
  return geo;
}

export function baseIsland(isl) {
  const FLAT_Y = isl.flatY;
  const t = islandTerrain(isl.seed, isl.R, isl.H, { flat: isl.flat, flatY: FLAT_Y, seg: 88 });
  const g = new THREE.Group();
  g.add(t.mesh);
  // mặt đường nằm sát mặt đất: đẩy lên trước trong bộ đệm độ sâu để không nhấp nháy khi nhìn từ xa
  const lift = (m, k) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k * 2 });
  const std = (color, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const concrete = lift(new THREE.MeshStandardMaterial({ map: concreteTexture(), roughness: 0.9 }), 2);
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
  const taxi = new THREE.Mesh(slab(22, 1100), concrete);
  taxi.rotation.x = -Math.PI / 2;
  taxi.position.set(110, y + 0.15, 0);
  g.add(taxi);
  for (const z of [-500, 0, 500]) {
    const link = new THREE.Mesh(slab(90, 18), concrete);
    link.rotation.x = -Math.PI / 2;
    link.position.set(65, y + 0.2, z);
    g.add(link);
  }
  const apron = new THREE.Mesh(slab(130, 420), concrete);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(200, y + 0.1, -60);
  g.add(apron);
  // nhà chứa máy bay mái vòm
  const hangarMat = new THREE.MeshStandardMaterial({ color: '#b4bac0', map: ribTexture(), roughness: 0.6, metalness: 0.12 });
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
  // mặt bê tông nhận bóng nhà chứa, tháp và máy bay đỗ
  for (const m of g.children) if (m.material === concrete) m.receiveShadow = true;
  return { group: g, terrain: t, clear: 780 };
}

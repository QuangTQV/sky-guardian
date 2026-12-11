// Mây tích: mỗi đám là nhiều cụm bông vẽ bằng billboard, tất cả trong một lần gọi GPU, sắp xếp xa → gần vài khung
// hình một lần để lớp trong suốt chồng đúng.
//
// Ánh sáng tính trên từng điểm ảnh: hoạ tiết cụm bông mang bản đồ độ cao "súp lơ" (kênh R) và pháp tuyến nhỏ (G, B);
// cộng với pháp tuyến lớn của cụm trong đám (cụm trên đỉnh hướng lên, cụm rìa hướng ra ngoài) để ra pháp tuyến cuối.
// Phía mặt trời sáng ấm, đáy mây tối xám xanh (ánh trời phía trên, ánh biển phía dưới), mép mỏng sáng rực khi nhìn
// ngược nắng (tán xạ thuận, "viền bạc"). Xa thì hoà vào màu sương.
// Cho giống mây tích thật: đáy đám mây cắt phẳng theo độ cao ngưng tụ (mọi cụm cùng đám có chung đáy), mép cụm
// bị nhiễu bào mòn thành tua xơ thay vì viền tròn, và độ sáng tính theo độ cao thật trong đám (đáy xám, đỉnh trắng).

import * as THREE from '../../vendor/three/three.module.js';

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
  // Không đặt bộ lọc làm mờ khi vẽ từng đốm: trình duyệt sẽ làm mờ riêng từng lần vẽ (mây dày ~2300 đốm là ~2300
  // lượt làm mờ trên GPU, đứng hình gần một giây lúc vào trận). Vẽ hết rồi làm mờ cả tấm một lần ở cuối.
  const k = N / span;
  for (const it of items) {
    const x = (it.x / span + 0.5) * N;
    const y = (it.z / span + 0.5) * N;
    const r = it.size * 0.42 * k;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.28)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.15)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const out = document.createElement('canvas');
  out.width = out.height = N;
  const o = out.getContext('2d');
  o.filter = 'blur(2px)';
  o.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/**
 * Hoạ tiết cụm bông 256×256 (DataTexture để giữ nguyên màu ở chỗ trong suốt): nhiều chỏm cầu chồng nhau thành
 * mặt súp lơ. R = độ cao, G/B = pháp tuyến x/y (0,5 = phẳng), A = mật độ (mép xốp, khuyết theo nhiễu).
 */
function puffMap(seed) {
  const S = 256;
  const r = rng(seed);
  const H = new Float32Array(S * S);
  const blobs = [];
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.pow(r(), 0.6) * 0.3;
    // chỏm to ở giữa, nhỏ dần ra rìa; nửa trên nhiều chỏm hơn (đỉnh mây cuộn lên)
    const rad = (0.07 + r() * 0.12) * (1.15 - d * 1.6);
    blobs.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d * 0.9 - 0.03, rad]);
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const v = (y + 0.5) / S;
      let h = 0;
      for (const [bx, by, br] of blobs) {
        const dd = br * br - (u - bx) ** 2 - (v - by) ** 2;
        if (dd > 0) h = Math.max(h, Math.sqrt(dd));
      }
      H[y * S + x] = h;
    }
  }
  let max = 0;
  for (const h of H) max = Math.max(max, h);
  const data = new Uint8Array(S * S * 4);
  const at = (x, y) => H[Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))] / max;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const h = at(x, y);
      const dx = (at(x + 3, y) - at(x - 3, y)) * 4;
      const dy = (at(x, y + 3) - at(x, y - 3)) * 4;
      // hàng 0 của DataTexture là v = 0 (dưới) nên trục y của ảnh trùng trục v
      const nx = -dx;
      const ny = -dy;
      const u = (x + 0.5) / S - 0.5;
      const v = (y + 0.5) / S - 0.5;
      const rim = 1 - Math.min(1, Math.max(0, (Math.hypot(u, v) - 0.36) / 0.13));
      // mật độ tăng êm từ mép chỏm (h = 0) vào trong: không có viền tròn sắc
      const e = Math.min(1, h / 0.45);
      const dens = e * e * (3 - 2 * e) * rim;
      const i = (y * S + x) * 4;
      data[i] = Math.round(h * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, nx * 0.5 + 0.5)) * 255);
      data[i + 2] = Math.round(Math.min(1, Math.max(0, ny * 0.5 + 0.5)) * 255);
      data[i + 3] = Math.round(dens * 255);
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Nhiễu giá trị lặp liền 128×128 (4 tầng) để bào mòn mép cụm bông. */
function noiseMap(seed) {
  const S = 128;
  const r = rng(seed);
  const layers = [8, 16, 32, 64].map((n) => {
    const g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return { n, g };
  });
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let v = 0;
      let amp = 0.5;
      let tot = 0;
      for (const { n, g } of layers) {
        const fx = (x / S) * n;
        const fy = (y / S) * n;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = fx - ix;
        const ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const at = (a, b) => g[((b + n) % n) * n + ((a + n) % n)];
        const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
        const bot = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
        v += (top + (bot - top) * sy) * amp;
        tot += amp;
        amp *= 0.5;
      }
      const i = (y * S + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round((v / tot) * 255);
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

const vert = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aN;     // xyz: pháp tuyến lớn của cụm trong đám mây, w: độ cao tương đối trong đám (0 đáy → 1 đỉnh)
attribute float aSize;
attribute float aRot;
attribute vec2 aCloud;  // x: độ cao đáy đám mây, y: chiều dày đám
uniform float uFogDensity;
varying vec2 vCloud;
varying float vSeed;
varying vec2 vUv;
varying vec2 vRot;
varying vec4 vN;
varying float vFog;
varying float vNear;
varying vec3 vWorld;
void main() {
  vec4 mv = viewMatrix * vec4(aPos, 1.0);
  float c = cos(aRot);
  float s = sin(aRot);
  vec2 off = mat2(c, s, -s, c) * position.xy * aSize;
  mv.xy += off;
  vUv = uv;
  vRot = vec2(c, s);
  vN = aN;
  vCloud = aCloud;
  vSeed = fract(aRot * 7.31);
  float d = -mv.z;
  // mờ dần khi camera đi xuyên qua để không bị che kín màn hình
  vNear = smoothstep(aSize * 0.15, aSize * 1.4, d);
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  // vị trí thế giới của điểm trên tấm (để tính hướng nhìn)
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vWorld = aPos + camR * off.x + camU * off.y;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uSkyAmb;
uniform vec3 uSeaAmb;
uniform float uOpacity;
uniform sampler2D uNoise;
varying vec2 vCloud;
varying float vSeed;
varying vec2 vUv;
varying vec2 vRot;
varying vec4 vN;
varying float vFog;
varying float vNear;
varying vec3 vWorld;
void main() {
  vec4 tx = texture2D(uMap, vUv);
  if (tx.a < 0.01) discard;
  // bào mòn mép: chỗ mỏng bị nhiễu ăn vào thành tua xơ, lõi dày giữ nguyên
  float nz = texture2D(uNoise, vUv * 1.4 + vSeed * 3.7).r * 0.6 + texture2D(uNoise, vUv * 3.3 - vSeed * 5.1).r * 0.4;
  float a = smoothstep(nz * 0.45, nz * 0.45 + 0.6, tx.a);
  // đáy phẳng: cắt dưới độ cao ngưng tụ của đám, mép cắt hơi gợn
  float hb = vWorld.y - vCloud.x;
  a *= smoothstep(-4.0, 34.0, hb + (nz - 0.5) * 24.0);
  float dens = a * uOpacity * vNear;
  if (dens < 0.004) discard;
  // pháp tuyến nhỏ (mặt súp lơ) trong hệ toạ độ màn hình, xoay theo tấm, rồi đổi ra hệ thế giới
  vec2 p = (vUv - 0.5) * 2.0;
  vec2 g = (tx.gb - 0.5) * 2.0 + p * 0.55;
  vec2 gr = mat2(vRot.x, vRot.y, -vRot.y, vRot.x) * g;
  vec3 camR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 camB = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec3 nSmall = normalize(gr.x * camR + gr.y * camU + (0.5 + tx.r) * camB);
  // nhìn gần (camera sát mây) thì bớt chi tiết nhỏ để mây không lổn nhổn như bọt
  vec3 N = normalize(nSmall * mix(0.45, 1.0, vFog * 0.5 + vNear * 0.5) + vN.xyz * 1.2);
  float ndl = dot(N, uSunDir);
  float wrap = clamp(ndl * 0.6 + 0.4, 0.0, 1.0);
  // phần dày (đáy, lõi) tự che nắng; đỉnh cao và mép mỏng sáng hơn
  // độ cao thật trong đám (0 đáy → 1 đỉnh): đáy dày tự che nắng, xám; đỉnh trắng
  float h = clamp(hb / max(vCloud.y, 1.0), 0.0, 1.0);
  float occl = mix(0.38, 1.0, smoothstep(0.0, 0.75, h)) * mix(0.72, 1.0, tx.r) * mix(0.85, 1.0, nz);
  vec3 V = normalize(cameraPosition - vWorld);
  float toSun = max(dot(-V, uSunDir), 0.0);
  // nhìn ngược nắng: cả đám mây hửng sáng (tán xạ thuận), phần mỏng sáng rực hơn
  float thin = 1.0 - smoothstep(0.0, 1.0, tx.a);
  float silver = pow(toSun, 8.0) * (0.6 + 1.1 * thin) + pow(toSun, 3.0) * 0.3;
  vec3 amb = mix(uSeaAmb, uSkyAmb, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 col = amb * mix(0.65, 1.0, occl) + uSunCol * (wrap * wrap * occl * 1.25 + silver);
  col = mix(col, uFogColor, vFog);
  gl_FragColor = vec4(col, dens);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Hoạ tiết bông mây và nhiễu không phụ thuộc thời tiết: sinh một lần, dùng chung cho mọi lần dựng lại lớp mây
// (trước đây sinh lại mỗi lần đổi thời tiết, tốn ~30 ms và bỏ lại hoạ tiết cũ trên GPU).
const texCache = {};

export function createClouds(U, { count = 38, puffs = 20, radius = 7500, seed = 7 } = {}) {
  const r = rng(seed);
  const items = [];
  for (let c = 0; c < count; c++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * radius;
    const cx = Math.sin(a) * d;
    const cz = -Math.cos(a) * d;
    const base = 800 + r() * 900;
    // vài đám mây tích dựng cao (congestus), còn lại mây tích thường
    const tall = r() < 0.25;
    const w = 280 + r() * 420;
    const h = tall ? 380 + r() * 300 : 120 + r() * 200;
    const n = Math.round((puffs - 4 + r() * 8) * (tall ? 1.4 : 1) * 1.5);
    for (let i = 0; i < n; i++) {
      const ox = (r() - 0.5) * 1.7 * w;
      const oz = (r() - 0.5) * 1.7 * w * 0.6;
      // càng gần tâm đám mây càng cao: đỉnh tròn cuộn lên, đáy phẳng
      const center = 1 - Math.min(1, Math.hypot(ox / w, oz / (w * 0.6)));
      const oy = Math.pow(r(), 0.8) * h * (0.25 + center * 0.9);
      const size = (0.55 + r() * 0.45) * w * (0.6 + center * 0.55) * 0.82;
      const hy = Math.min(1, oy / (h * 0.9));
      // pháp tuyến lớn: hướng ra ngoài tâm đám, nghiêng lên theo độ cao
      const n3 = new THREE.Vector3(ox / w, hy * 1.4 - 0.35, oz / (w * 0.6)).normalize();
      // cụm thấp thò xuống dưới đáy rồi bị cắt phẳng trong shader
      items.push({ x: cx + ox, y: base + oy + size * 0.08, z: cz + oz, size, rot: r() * 6.28, n: n3, h: hy, base, ch: h + w * 0.35, d: 0 });
    }
  }
  CLOUD_SHADOW.uCloudTex.value = shadowTexture(items, CLOUD_SHADOW.uCloudSpan.value);

  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  const attr = (k) => new THREE.InstancedBufferAttribute(new Float32Array(items.length * k), k).setUsage(THREE.DynamicDrawUsage);
  const aPos = attr(3);
  const aN = attr(4);
  const aSize = attr(1);
  const aRot = attr(1);
  const aCloud = attr(2);
  for (const [k, v] of Object.entries({ aPos, aN, aSize, aRot, aCloud })) geo.setAttribute(k, v);
  geo.instanceCount = items.length;
  const uni = {
    uMap: { value: (texCache.puff ??= puffMap(5)) },
    uFogColor: U.uFogColor,
    uFogDensity: U.uFogDensity,
    uSunDir: U.uSunDir,
    uSunCol: { value: new THREE.Color() },
    uSkyAmb: { value: new THREE.Color() },
    uSeaAmb: { value: new THREE.Color() },
    uOpacity: { value: 0.92 },
    uNoise: { value: (texCache.noise ??= noiseMap(11)) },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: uni, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, fog: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;

  /** Màu nắng, ánh trời, ánh biển theo thời điểm hiện tại. */
  function relight() {
    const sun = U.uSunDir.value;
    // Bóng mây rõ khi nắng cao, mờ dần lúc mặt trời gần chân trời.
    CLOUD_SHADOW.uCloudSun.value.copy(sun);
    CLOUD_SHADOW.uCloudShadow.value = 0.55 * Math.min(1, Math.max(0, (sun.y - 0.08) * 3));
    // trời giông, chạng vạng: mây tối đi (mây dày chặn sáng)
    const dark = U.uNight?.value ?? 0;
    uni.uSunCol.value.copy(U.uSunColor.value).lerp(new THREE.Color(1, 1, 1), 0.35).multiplyScalar(1.15 * (1 - dark * 0.5));
    uni.uSkyAmb.value.copy(U.uTop.value).lerp(U.uHorizon.value, 0.55).multiplyScalar(0.95 * (1 - dark * 0.2));
    uni.uSeaAmb.value.copy(U.uHorizon.value).lerp(U.uGround.value, 0.6).multiplyScalar(0.42);
    fill();
  }

  function fill() {
    items.forEach((it, i) => {
      aPos.array.set([it.x, it.y, it.z], i * 3);
      aN.array.set([it.n.x, it.n.y, it.n.z, it.h], i * 4);
      aSize.array[i] = it.size;
      aRot.array[i] = it.rot;
      aCloud.array.set([it.base, it.ch], i * 2);
    });
    for (const at of [aPos, aN, aSize, aRot, aCloud]) at.needsUpdate = true;
  }

  let frame = 0;
  function update(camPos) {
    if (frame++ % 10 !== 0) return;
    for (const it of items) it.d = (it.x - camPos.x) ** 2 + (it.y - camPos.y) ** 2 + (it.z - camPos.z) ** 2;
    items.sort((a, b) => b.d - a.d);
    fill();
  }

  return { mesh, relight, update, get count() { return items.length; } };
}

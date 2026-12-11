// Bầu trời bằng shader (dải màu, quầng mặt trời, đĩa mặt trời rất sáng để bloom), ba thời điểm trong ngày,
// và bản đồ môi trường sinh từ chính bầu trời để vỏ máy bay phản chiếu đúng màu trời.

import * as THREE from '../../vendor/three/three.module.js';

const dirFrom = (elevDeg, azDeg) => {
  const e = (elevDeg * Math.PI) / 180;
  const a = (azDeg * Math.PI) / 180;
  // az 0 = phía trước lúc xuất phát (-z), tăng theo chiều kim đồng hồ nhìn từ trên.
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
};

/** Mỗi thời điểm: màu trời, mặt trời, sương, ánh sáng. Màu nhập kiểu sRGB, three tự đổi sang tuyến tính. */
export const PRESETS = {
  dawn: {
    sun: dirFrom(9, 35), top: '#2a4f8c', horizon: '#e9b993', ground: '#9a8c88',
    sunColor: '#ffc690', sunI: 2.6, hemiSky: '#b9c6e0', hemiGround: '#50535a', hemiI: 0.35,
    fog: 0.00011, exposure: 0.95, cirrus: 0.9, light: [1.0, 0.86, 0.76], water: '#0f3550', shallow: '#3aa7a6', envI: 0.9,
  },
  noon: {
    sun: dirFrom(55, 150), top: '#1552a8', horizon: '#a9c9e6', ground: '#86a5bd',
    sunColor: '#fff3df', sunI: 3.2, hemiSky: '#d6e8ff', hemiGround: '#4d5862', hemiI: 0.4,
    fog: 0.0001, exposure: 0.95, cirrus: 0.6, light: [1, 1, 1], water: '#0b3b5e', shallow: '#2fc0c0', envI: 1.0,
  },
  sunset: {
    sun: dirFrom(6, -30), top: '#1d3266', horizon: '#f08a4e', ground: '#8a5a52',
    sunColor: '#ffb066', sunI: 2.4, hemiSky: '#c7a9b8', hemiGround: '#4c4448', hemiI: 0.35,
    fog: 0.00011, exposure: 0.9, cirrus: 1.0, light: [1.0, 0.74, 0.6], water: '#13304a', shallow: '#3f9a9a', envI: 0.85,
  },
  // đêm trăng: "mặt trời" là mặt trăng (ánh bạc xanh, yếu), trời đầy sao; thành phố lên đèn
  night: {
    sun: dirFrom(32, 120), top: '#040a1a', horizon: '#18243d', ground: '#0d121c',
    sunColor: '#a9bcff', sunI: 0.55, hemiSky: '#4d5f8f', hemiGround: '#11151e', hemiI: 0.28,
    fog: 0.00012, exposure: 1.35, cirrus: 0.35, light: [0.42, 0.47, 0.66], water: '#030c18', shallow: '#0b2f3a', envI: 0.35,
    disc: 5, stars: 1, night: true,
  },
};

/** Xám hoá một màu theo thời tiết u ám: giữ độ sáng tương đối, giảm sắc, tối đi. */
function overcast(c, dim) {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  const grey = new THREE.Color(l, l * 1.02, l * 1.08).multiplyScalar(1 - dim * 0.5);
  return c.lerp(grey, dim);
}

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // luôn ở mặt phẳng xa nhất
  gl_Position.z = p.w * 0.99999;
}`;

const frag = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uDisc;
uniform float uCirrus;
uniform float uTime;
uniform float uStars;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    s += a * vnoise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float s = max(dot(d, uSunDir), 0.0);
  // phía mặt trời, chân trời ấm và sáng hơn
  vec3 horizon = uHorizon * (1.0 + 0.35 * pow(s, 3.0));
  vec3 col = mix(horizon, uTop, pow(clamp(h, 0.0, 1.0), 0.42));
  col = mix(col, uGround, smoothstep(0.0, -0.08, h));
  col += uSunColor * (pow(s, 6.0) * 0.18 + pow(s, 48.0) * 0.5 + pow(s, 600.0) * 2.0);
  col += uSunColor * smoothstep(0.99955, 0.9998, s) * uDisc;
  // mây ti: dải mỏng trên cao, kéo dài theo một hướng, sáng ửng phía mặt trời
  if (h > 0.0 && uCirrus > 0.0) {
    vec2 uv = d.xz / (h + 0.15);
    uv = mat2(0.8, -0.6, 0.6, 0.8) * uv * vec2(0.45, 1.6);
    float c = fbm(uv * 1.1 + vec2(uTime * 0.004, 0.0));
    c = smoothstep(0.5, 0.82, c) * smoothstep(0.02, 0.3, h) * uCirrus;
    vec3 cc = mix(uHorizon, vec3(1.0), 0.55) * 1.05 + uSunColor * (pow(s, 5.0) * 0.8);
    col = mix(col, cc, c * 0.6);
  }
  // sao: lưới trên mặt cầu, mỗi ô may ra có một ngôi sao, lấp lánh nhẹ, mờ dần về phía chân trời
  if (h > 0.0 && uStars > 0.0) {
    vec2 uv = vec2(atan(d.x, d.z) * 160.0, h * 260.0);
    vec2 cell = floor(uv);
    float r = hash(cell);
    if (r > 0.975) {
      vec2 f = fract(uv) - 0.5 - (vec2(hash(cell + 7.1), hash(cell + 3.3)) - 0.5) * 0.6;
      float tw = 0.75 + 0.25 * sin(uTime * (2.0 + r * 6.0) + r * 40.0);
      float b = smoothstep(0.16, 0.0, length(f)) * (r - 0.975) * 40.0 * tw;
      col += vec3(0.85, 0.9, 1.0) * b * uStars * smoothstep(0.02, 0.25, h);
    }
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Tạo bầu trời. `U` là bộ uniform dùng chung với biển, mây (cùng hướng nắng, màu sương...).
 * Trả về {mesh, U, apply(name, scene, lights), preset}.
 */
export function createSky(renderer) {
  const U = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColor: { value: new THREE.Color() },
    uFogColor: { value: new THREE.Color() },
    uFogDensity: { value: 0.00012 },
    uTime: { value: 0 },
    /** Độ tối để thành phố lên đèn: 0 ban ngày → 1 ban đêm. */
    uNight: { value: 0 },
  };
  const make = (extra) =>
    new THREE.ShaderMaterial({
      uniforms: { ...U, ...extra },
      vertexShader: vert,
      fragmentShader: frag,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
  const cirrus = { value: 0.7 };
  const stars = { value: 0 };
  const disc = { value: 24 };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), make({ uDisc: disc, uCirrus: cirrus, uStars: stars }));
  mesh.scale.setScalar(9000);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  // Bầu trời thu nhỏ để sinh bản đồ môi trường: dưới chân trời là màu biển tối.
  const envGround = { value: new THREE.Color() };
  const envMesh = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    make({ uDisc: { value: 6 }, uGround: envGround, uCirrus: cirrus, uStars: { value: 0 } }),
  );
  const envScene = new THREE.Scene();
  envScene.add(envMesh);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  let current = null;

  /** wx: thời tiết (weather.js) { dim, fog } để xám trời, tối nắng, dày sương; bỏ trống là trời quang. */
  function apply(name, scene, { sun, hemi }, wx = null) {
    const p = PRESETS[name] ?? PRESETS.noon;
    const dim = wx?.dim ?? 0;
    const fogK = wx?.fog ?? 1;
    current = name;
    U.uTop.value.set(p.top);
    U.uHorizon.value.set(p.horizon);
    overcast(U.uTop.value, dim);
    overcast(U.uHorizon.value, dim);
    U.uSunDir.value.copy(p.sun);
    U.uSunColor.value.set(p.sunColor);
    overcast(U.uSunColor.value, dim * 0.6).multiplyScalar(1 - dim * 0.55);
    U.uFogColor.value.copy(U.uHorizon.value).lerp(overcast(new THREE.Color(p.ground), dim), 0.4);
    U.uGround.value.copy(U.uFogColor.value);
    U.uFogDensity.value = p.fog * fogK;
    U.uNight.value = p.night ? 1 : Math.min(1, Math.max(0, 1 - p.sun.y * 3.2) + dim * 0.5);
    cirrus.value = (p.cirrus ?? 0.7) * (1 - dim);
    stars.value = (p.stars ?? 0) * (1 - dim);
    disc.value = (p.disc ?? 24) * (1 - dim * 0.95);
    // nhìn xuống từ trên cao là biển qua lớp sương: trộn màu nước với màu sương để mặt khuất không ngả xanh đậm
    envGround.value.set(p.water).multiplyScalar(1.6).lerp(U.uFogColor.value, 0.55);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0, 0.1, 200);
    scene.environment = envRT.texture;
    scene.environmentIntensity = p.envI * (1 - dim * 0.35);
    scene.fog.color.copy(U.uFogColor.value);
    scene.fog.density = U.uFogDensity.value;
    sun.color.copy(U.uSunColor.value);
    sun.intensity = p.sunI * (1 - dim * 0.7);
    hemi.color.set(p.hemiSky);
    overcast(hemi.color, dim);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiI * (1 + dim * 0.4);
    // biển dưới trời u ám cũng xám tối đi
    const water = overcast(new THREE.Color(p.water), dim * 0.7).multiplyScalar(1 - dim * 0.3);
    const shallow = overcast(new THREE.Color(p.shallow), dim * 0.7).multiplyScalar(1 - dim * 0.3);
    return { ...p, water: '#' + water.getHexString(), shallow: '#' + shallow.getHexString(), light: p.light.map((v) => v * (1 - dim * 0.4)) };
  }

  return { mesh, U, apply, get preset() { return current; } };
}

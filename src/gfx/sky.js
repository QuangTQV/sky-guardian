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
    sunColor: '#ffc690', sunI: 2.6, hemiSky: '#b9c6e0', hemiGround: '#3a4250', hemiI: 0.35,
    fog: 0.00011, exposure: 0.95, light: [1.0, 0.86, 0.76], water: '#0f3550', shallow: '#3aa7a6', envI: 0.9,
  },
  noon: {
    sun: dirFrom(55, 150), top: '#1552a8', horizon: '#a9c9e6', ground: '#86a5bd',
    sunColor: '#fff3df', sunI: 3.2, hemiSky: '#d6e8ff', hemiGround: '#2d4a5a', hemiI: 0.4,
    fog: 0.0001, exposure: 0.95, light: [1, 1, 1], water: '#0b3b5e', shallow: '#2fc0c0', envI: 1.0,
  },
  sunset: {
    sun: dirFrom(6, -30), top: '#1d3266', horizon: '#f08a4e', ground: '#8a5a52',
    sunColor: '#ffb066', sunI: 2.4, hemiSky: '#c7a9b8', hemiGround: '#372f3a', hemiI: 0.35,
    fog: 0.00011, exposure: 0.9, light: [1.0, 0.74, 0.6], water: '#13304a', shallow: '#3f9a9a', envI: 0.85,
  },
};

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
varying vec3 vDir;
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
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), make({ uDisc: { value: 24 } }));
  mesh.scale.setScalar(9000);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  // Bầu trời thu nhỏ để sinh bản đồ môi trường: dưới chân trời là màu biển tối.
  const envGround = { value: new THREE.Color() };
  const envMesh = new THREE.Mesh(
    new THREE.SphereGeometry(50, 32, 16),
    make({ uDisc: { value: 6 }, uGround: envGround }),
  );
  const envScene = new THREE.Scene();
  envScene.add(envMesh);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  let current = null;

  function apply(name, scene, { sun, hemi }) {
    const p = PRESETS[name] ?? PRESETS.noon;
    current = name;
    U.uTop.value.set(p.top);
    U.uHorizon.value.set(p.horizon);
    U.uGround.value.set(p.horizon);
    U.uSunDir.value.copy(p.sun);
    U.uSunColor.value.set(p.sunColor);
    U.uFogColor.value.set(p.horizon).lerp(new THREE.Color(p.ground), 0.4);
    U.uGround.value.copy(U.uFogColor.value);
    U.uFogDensity.value = p.fog;
    envGround.value.set(p.water).multiplyScalar(1.6);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0, 0.1, 200);
    scene.environment = envRT.texture;
    scene.environmentIntensity = p.envI;
    scene.fog.color.copy(U.uFogColor.value);
    scene.fog.density = p.fog;
    sun.color.set(p.sunColor);
    sun.intensity = p.sunI;
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiI;
    return p;
  }

  return { mesh, U, apply, get preset() { return current; } };
}

// Vụ nổ hạt nhân trên không (chỉ để hiển thị): chớp sáng, cầu lửa, vỏ mây ngưng tụ, vòng sóng xung kích trên mặt
// đất / biển, lớp bụi cuộn sát mặt đất, rồi đám mây hình nấm (thân + mũ cuộn) bốc lên và nguội dần.
// Các khối khói dùng chung một shader "cuộn": đỉnh đẩy ra theo nhiễu 3D trôi lên (mặt khói sôi), tự phát sáng theo
// độ nóng (trắng → vàng → cam → đỏ thẫm), phần nguội nhận nắng như mây. Tỷ lệ thu nhỏ cho vừa vùng tác chiến.

import * as THREE from '../../vendor/three/three.module.js';

const NOISE = /* glsl */ `
float nHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(nHash(i), nHash(i + vec3(1,0,0)), f.x), mix(nHash(i + vec3(0,1,0)), nHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(nHash(i + vec3(0,0,1)), nHash(i + vec3(1,0,1)), f.x), mix(nHash(i + vec3(0,1,1)), nHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
`;

const billowVert = /* glsl */ `
uniform float uTime;
uniform float uAmp;
uniform float uFreq;
uniform float uRoll;
varying vec3 vN;
varying vec3 vW;
varying float vNz;
varying float vFogD;
varying vec3 vP;
${NOISE}
void main() {
  // nhiễu trôi theo thời gian: mặt khói cuộn lên và sôi
  vec3 p = position * uFreq + vec3(0.0, -uTime * uRoll, uTime * 0.07);
  float n = fbm(p);
  vNz = n;
  vP = p;
  vec3 pos = position + normal * (n - 0.45) * uAmp;
  vec4 w = modelMatrix * vec4(pos, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 mv = viewMatrix * w;
  vFogD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const billowFrag = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSmoke;
uniform float uHeat;
uniform float uOpacity;
uniform float uHotBelow;
uniform float uTime;
varying vec3 vP;
varying vec3 vN;
varying vec3 vW;
varying float vNz;
varying float vFogD;
${NOISE}
vec3 heatCol(float t) {
  // thang nhiệt: đỏ thẫm → cam → vàng → trắng
  return mix(mix(vec3(0.35, 0.03, 0.0), vec3(1.0, 0.32, 0.03), smoothstep(0.0, 0.4, t)),
             mix(vec3(1.0, 0.75, 0.25), vec3(1.0, 0.97, 0.9), smoothstep(0.75, 1.0, t)), smoothstep(0.4, 0.75, t));
}
void main() {
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float ndl = clamp(dot(N, uSunDir) * 0.6 + 0.4, 0.0, 1.0);
  // phần lõm (nhiễu thấp) tối hơn: khối khói có chiều sâu
  // chi tiết nhỏ tính theo từng điểm ảnh (không lộ mặt lưới đa giác), trộn với khối cuộn lớn từ đỉnh
  float fine = fbm(vP * 3.1 + vec3(0.0, -uTime * 0.5, 0.0));
  float nz = vNz * 0.6 + fine * 0.4;
  float occ = mix(0.4, 1.0, smoothstep(0.25, 0.75, nz));
  vec3 amb = mix(uFogColor * 0.55, uFogColor * 0.9, N.y * 0.5 + 0.5);
  vec3 col = uSmoke * (amb + uSunColor * ndl * 0.9) * occ;
  // tự phát sáng: chỗ lõm nóng hơn (lõi lộ ra giữa các cuộn khói); mặt dưới mũ nấm hắt lửa đỏ
  float t = clamp(uHeat * (1.3 - nz * 0.75), 0.0, 1.0);
  float under = uHotBelow * smoothstep(0.2, -0.6, N.y);
  col += heatCol(t) * (t * t * 7.0) + heatCol(0.35) * under * 1.6;
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * vFogD * vFogD * 0.35);
  col = mix(col, uFogColor, fog);
  // mép mềm: bề mặt nhìn xiên mờ đi (khói không có viền cứng)
  float edge = smoothstep(0.0, 0.45, abs(dot(N, V)));
  gl_FragColor = vec4(col, uOpacity * edge);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const glowFrag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying vec3 vN;
varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  // vỏ cầu: sáng ở viền (nhìn tiếp tuyến), trong suốt ở giữa
  float rim = pow(1.0 - abs(dot(normalize(vN), V)), 2.5);
  gl_FragColor = vec4(uColor, uOpacity * rim);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const glowVert = /* glsl */ `
varying vec3 vN;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createNuke(scene, U) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const billow = (smoke, { amp, freq, roll, hotBelow = 0 }) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime, uSunDir: U.uSunDir, uSunColor: U.uSunColor, uFogColor: U.uFogColor, uFogDensity: U.uFogDensity,
        uSmoke: { value: new THREE.Color(smoke) }, uHeat: { value: 0 }, uOpacity: { value: 1 }, uHotBelow: { value: hotBelow },
        uAmp: { value: amp }, uFreq: { value: freq }, uRoll: { value: roll },
      },
      vertexShader: billowVert,
      fragmentShader: billowFrag,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
  const glow = (color) =>
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 } },
      vertexShader: glowVert, fragmentShader: glowFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });

  // cầu lửa: hình cầu đơn vị, phóng to theo bán kính
  const fireball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), billow('#5a4a42', { amp: 0.32, freq: 2.2, roll: 0.35 }));
  // thân nấm: ống loe ở đáy, đỉnh nối vào mũ
  const stemGeo = new THREE.CylinderGeometry(0.55, 1, 1, 40, 30, true).translate(0, 0.5, 0);
  const stem = new THREE.Mesh(stemGeo, billow('#6b5e57', { amp: 0.35, freq: 2.6, roll: 0.6, hotBelow: 0.25 }));
  // mũ nấm: vòng xuyến dẹt cuộn trong ra ngoài, mặt dưới hắt lửa
  const cap = new THREE.Mesh(new THREE.TorusGeometry(1, 0.55, 28, 64).rotateX(Math.PI / 2), billow('#756a64', { amp: 0.4, freq: 1.8, roll: 0.45, hotBelow: 1 }));
  const capTop = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), billow('#7d726c', { amp: 0.3, freq: 1.7, roll: 0.25 }));
  // lớp bụi cuộn sát mặt đất (base surge)
  const skirt = new THREE.Mesh(new THREE.TorusGeometry(1, 0.35, 16, 80).rotateX(Math.PI / 2), billow('#8d8073', { amp: 0.5, freq: 3.5, roll: 0.2 }));
  // vỏ mây ngưng tụ (không khí ẩm bị sóng áp suất làm lạnh đột ngột) và vòng sóng xung kích
  const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), glow('#f2f6ff'));
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
  // chớp sáng: tấm sáng cộng lớn hướng về camera
  const flashTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,240,210,0.8)');
    gr.addColorStop(1, 'rgba(255,200,120,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(4, 3.6, 3), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, fog: false }));
  for (const m of [skirt, stem, cap, capTop, fireball, shell, ring, flare]) {
    m.frustumCulled = false;
    m.renderOrder = 3;
    group.add(m);
  }
  let st = null;

  return {
    get active() {
      return !!st;
    },
    /** Độ chói toàn màn hình 0..1 (HUD vẽ lớp trắng). */
    flash: 0,
    /** Tâm cầu lửa hiện tại (camera nhìn vào). */
    center: new THREE.Vector3(),
    start(pos, groundY, time) {
      st = { x: pos.x, y: pos.y, z: pos.z, gy: groundY, t0: time };
      group.visible = true;
    },
    reset() {
      st = null;
      group.visible = false;
      this.flash = 0;
    },
    update(time) {
      if (!st) return;
      const a = time - st.t0;
      const fade = 1 - smooth(70, 100, a);
      if (fade <= 0) return this.reset();
      // chớp sáng: lên đỉnh tức thì, tắt trong ~2 giây (đuôi dài hơn)
      this.flash = a < 0 ? 0 : Math.exp(-a * 2.2) * 0.95 + Math.exp(-a * 0.5) * 0.08;
      flare.position.set(st.x, st.y, st.z);
      flare.scale.setScalar(2500 * (0.3 + this.flash));
      flare.material.opacity = Math.min(1, this.flash * 1.4);

      // cầu lửa nở cực nhanh rồi chậm lại, bốc lên (nóng nhẹ hơn không khí), nguội dần
      const rise = 1900 * (1 - Math.exp(-a / 16));
      const R = 330 * (1 - Math.exp(-a * 4)) + Math.min(a, 12) * 8;
      const cy = st.y + rise;
      this.center.set(st.x, cy, st.z);
      const heat = Math.exp(-a / 3.2);
      fireball.position.set(st.x, cy, st.z);
      fireball.scale.set(R, R * (1 - smooth(4, 14, a) * 0.35), R);
      fireball.material.uniforms.uHeat.value = Math.min(1, heat * 1.15);
      fireball.material.uniforms.uOpacity.value = (1 - smooth(8, 20, a)) * fade;

      // mũ nấm: hình thành từ giây thứ 3, toả rộng dần; đỉnh vòm phủ lên trên
      const capK = smooth(2.5, 24, a);
      const capR = R * 0.75 + 520 * capK;
      cap.position.set(st.x, cy - R * 0.25, st.z);
      cap.scale.set(capR, capR * 0.7, capR);
      cap.material.uniforms.uHeat.value = heat * 0.75;
      cap.material.uniforms.uHotBelow.value = Math.exp(-a / 10) * 0.9;
      cap.material.uniforms.uOpacity.value = smooth(2.5, 6, a) * fade;
      capTop.position.set(st.x, cy - R * 0.05, st.z);
      capTop.scale.set(capR * 1.25, capR * 0.75, capR * 1.25);
      capTop.material.uniforms.uHeat.value = heat * 0.5;
      capTop.material.uniforms.uOpacity.value = smooth(4, 10, a) * fade;

      // thân: từ mặt đất lên tới đáy mũ, to dần
      const top = cy - R * 0.3;
      const sr = 60 + R * 0.22 + 120 * smooth(2, 30, a);
      stem.position.set(st.x, st.gy, st.z);
      stem.scale.set(sr, Math.max(1, top - st.gy), sr);
      stem.material.uniforms.uHeat.value = heat * 0.4;
      stem.material.uniforms.uOpacity.value = smooth(2, 7, a) * 0.95 * fade;

      // bụi cuộn sát mặt đất: lan nhanh rồi chậm, mỏng dần
      const sk = 220 + 1100 * (1 - Math.exp(-a / 5));
      skirt.position.set(st.x, st.gy + 30, st.z);
      skirt.scale.set(sk, sk * 0.45, sk);
      skirt.material.uniforms.uOpacity.value = smooth(0.8, 3, a) * (1 - smooth(18, 45, a)) * 0.4 * fade;

      // vỏ ngưng tụ: phồng ra trong 3 giây đầu rồi tan
      const sh = 300 + 2600 * smooth(0.15, 3, a);
      shell.position.set(st.x, st.y, st.z);
      shell.scale.setScalar(sh);
      shell.material.uniforms.uOpacity.value = smooth(0.1, 0.5, a) * (1 - smooth(1.5, 3.5, a)) * 0.6;

      // vòng sóng xung kích chạy trên mặt đất / biển ~700 m/s
      const rr = a * 700;
      ring.position.set(st.x, Math.max(st.gy, 0) + 4, st.z);
      ring.scale.setScalar(Math.max(1, rr));
      ring.material.opacity = (1 - smooth(1, 7, a)) * 0.55;
    },
  };
}

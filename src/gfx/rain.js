// Mưa quanh camera: các vệt nước trong một hộp đi theo camera, toạ độ quấn vòng nên hạt mưa đứng yên trong không
// gian (bay qua chúng thì thấy lao vào mặt). Vệt dài theo vận tốc tương đối giữa hạt mưa và máy bay: bay nhanh thì
// vệt xiên dài như lao vào màn mưa. Toàn bộ chuyển động tính trong vertex shader, mỗi khung chỉ đổi vài uniform.

import * as THREE from '../../vendor/three/three.module.js';

const vert = /* glsl */ `
attribute vec3 aSeed;
attribute float aEnd;
uniform vec3 uCam;
uniform vec3 uOff;
uniform vec3 uRel;
uniform float uBox;
uniform float uLen;
varying float vA;
void main() {
  vec3 local = mod(aSeed * uBox + uOff, uBox) - uBox * 0.5;
  // vệt: đầu ở vị trí hạt, đuôi lùi theo vận tốc tương đối (giới hạn độ dài để không thành sợi dây)
  vec3 streak = uRel * uLen;
  float L = length(streak);
  if (L > 9.0) streak *= 9.0 / L;
  vec3 p = uCam + local - streak * aEnd;
  float d = length(local) / (uBox * 0.5);
  vA = (1.0 - smoothstep(0.35, 1.0, d)) * (1.0 - aEnd * 0.85);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const frag = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vA;
void main() {
  gl_FragColor = vec4(uColor, vA * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createRain({ count = 2600, box = 90 } = {}) {
  const pos = new Float32Array(count * 2 * 3);
  const seed = new Float32Array(count * 2 * 3);
  const end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    for (let e = 0; e < 2; e++) {
      seed.set(s, (i * 2 + e) * 3);
      end[i * 2 + e] = e;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  const U = {
    uCam: { value: new THREE.Vector3() },
    uOff: { value: new THREE.Vector3() },
    uRel: { value: new THREE.Vector3() },
    uBox: { value: box },
    uLen: { value: 0.03 },
    uColor: { value: new THREE.Color(0.75, 0.8, 0.88) },
    uOpacity: { value: 0 },
  };
  const mesh = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
    uniforms: U, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, fog: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  // hạt mưa rơi ~9 m/s, xiên theo gió
  const fall = new THREE.Vector3();
  const world = new THREE.Vector3();
  const lastCam = new THREE.Vector3();
  const camVel = new THREE.Vector3();
  let has = false;
  const wrap = (x) => ((x % box) + box) % box;

  return {
    mesh,
    /**
     * Mỗi khung. amount: độ dày mưa 0..1 (0 = tắt); wind: { x, z } m/s; light: độ sáng (đêm tối hơn).
     */
    update(camPos, dt, amount, wind, light = 1) {
      mesh.visible = amount > 0.01;
      if (!mesh.visible) {
        has = false;
        return;
      }
      if (has && dt > 0) camVel.copy(camPos).sub(lastCam).divideScalar(dt);
      // camera nhảy (đổi góc nhìn, cảnh quay): bỏ qua vận tốc khung này
      if (!has || camVel.length() > 900) camVel.set(0, 0, 0);
      lastCam.copy(camPos);
      has = true;
      fall.set(wind.x, -9, wind.z);
      world.addScaledVector(fall, dt);
      world.set(wrap(world.x), wrap(world.y), wrap(world.z));
      U.uCam.value.copy(camPos);
      U.uOff.value.set(wrap(world.x - camPos.x), wrap(world.y - camPos.y), wrap(world.z - camPos.z));
      U.uRel.value.copy(fall).sub(camVel);
      U.uOpacity.value = Math.min(1, amount) * 0.45 * light;
      geo.setDrawRange(0, Math.floor(count * Math.min(1, 0.3 + amount * 0.7)) * 2);
    },
  };
}

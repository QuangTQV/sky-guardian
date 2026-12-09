// Hệ hạt vẽ hàng loạt: mỗi hệ là MỘT lần gọi GPU cho hàng nghìn tấm billboard (lửa, khói, mảnh vỡ).
// Dùng chung bộ dựng billboard với mây.

import * as THREE from '../../vendor/three/three.module.js';

const bbVert = /* glsl */ `
attribute vec3 aPos;
attribute vec4 aColor;
attribute float aSize;
attribute float aRot;
uniform float uFogDensity;
uniform float uNearFade;
varying vec2 vUv;
varying vec4 vColor;
varying float vFog;
void main() {
  vec4 mv = viewMatrix * vec4(aPos, 1.0);
  float c = cos(aRot);
  float s = sin(aRot);
  mv.xy += mat2(c, s, -s, c) * position.xy * aSize;
  vUv = uv;
  vColor = aColor;
  float d = -mv.z;
  // mờ dần khi camera đi xuyên qua (mây) để không bị che kín màn hình
  if (uNearFade > 0.0) vColor.a *= smoothstep(aSize * 0.15, aSize * uNearFade, d);
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  gl_Position = projectionMatrix * mv;
}`;

const bbFrag = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform vec3 uLight;
uniform float uAdditive;
varying vec2 vUv;
varying vec4 vColor;
varying float vFog;
void main() {
  float a = texture2D(uMap, vUv).a * vColor.a;
  if (a < 0.003) discard;
  vec3 col = vColor.rgb * mix(uLight, vec3(1.0), uAdditive);
  // hạt cộng sáng thì mờ đi trong sương, hạt thường thì hoà vào màu sương
  col = mix(col, uFogColor * (1.0 - uAdditive), vFog);
  gl_FragColor = vec4(col, a * (1.0 - vFog * uAdditive * 0.8));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Lưới billboard dạng instanced với các thuộc tính aPos, aColor (rgba), aSize, aRot. */
export function billboardMesh(capacity, { map, U, additive = false, nearFade = 0 }) {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  const attr = (n) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * n), n);
    a.setUsage(THREE.DynamicDrawUsage);
    return a;
  };
  const aPos = attr(3);
  const aColor = attr(4);
  const aSize = attr(1);
  const aRot = attr(1);
  geo.setAttribute('aPos', aPos);
  geo.setAttribute('aColor', aColor);
  geo.setAttribute('aSize', aSize);
  geo.setAttribute('aRot', aRot);
  geo.instanceCount = 0;
  const uLight = { value: new THREE.Color(1, 1, 1) };
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uFogColor: U.uFogColor,
      uFogDensity: U.uFogDensity,
      uLight,
      uAdditive: { value: additive ? 1 : 0 },
      uNearFade: { value: nearFade },
    },
    vertexShader: bbVert,
    fragmentShader: bbFrag,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, geo, aPos, aColor, aSize, aRot, uLight, capacity };
}

// Bảng màu lửa theo tuổi hạt: trắng vàng rất sáng → cam → đỏ sẫm (giá trị > 1 để bloom).
function fireRamp(t, out) {
  if (t < 0.12) {
    const k = t / 0.12;
    out[0] = 3.2 - 0.8 * k; out[1] = 2.6 - 1.2 * k; out[2] = 1.6 - 1.2 * k;
  } else if (t < 0.55) {
    const k = (t - 0.12) / 0.43;
    out[0] = 2.4 - 1.6 * k; out[1] = 1.4 - 1.15 * k; out[2] = 0.4 - 0.33 * k;
  } else {
    const k = (t - 0.55) / 0.45;
    out[0] = 0.8 - 0.6 * k; out[1] = 0.25 - 0.2 * k; out[2] = 0.07 - 0.05 * k;
  }
  return out;
}

/**
 * Một hệ hạt. emit({x,y,z, vx,vy,vz, life, size, grow, color:[r,g,b], alpha, fire, drag, gravity, spin})
 * fire = true: màu theo bảng lửa; ngược lại màu cố định, hiện nhanh rồi tan dần.
 */
export function createParticles(scene, { capacity, map, U, additive, sort = false, renderOrder = 0 }) {
  const bb = billboardMesh(capacity, { map, U, additive });
  bb.mesh.renderOrder = renderOrder;
  scene.add(bb.mesh);
  const live = [];
  const pool = [];
  const tmpCol = [0, 0, 0];
  const camPos = new THREE.Vector3();

  function emit(o) {
    if (live.length >= capacity) return;
    const p = pool.pop() ?? {};
    p.x = o.x; p.y = o.y; p.z = o.z;
    p.vx = o.vx ?? 0; p.vy = o.vy ?? 0; p.vz = o.vz ?? 0;
    p.life = p.max = o.life;
    p.size = o.size;
    p.grow = o.grow ?? 0;
    p.color = o.color ?? [1, 1, 1];
    p.alpha = o.alpha ?? 1;
    p.fire = !!o.fire;
    p.drag = o.drag ?? 0;
    p.gravity = o.gravity ?? 0;
    p.rot = Math.random() * Math.PI * 2;
    p.spin = o.spin ?? (Math.random() - 0.5) * 1.2;
    p.heat = o.heat ?? 1;
    p.d = 0;
    live.push(p);
  }

  function update(dt, camera) {
    camPos.copy(camera.position);
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i];
      p.life -= dt;
      if (p.life <= 0) {
        pool.push(p);
        live[i] = live[live.length - 1];
        live.pop();
        continue;
      }
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy *= k; p.vz *= k;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size += p.grow * dt;
      p.rot += p.spin * dt;
    }
    if (sort) {
      for (const p of live) p.d = (p.x - camPos.x) ** 2 + (p.y - camPos.y) ** 2 + (p.z - camPos.z) ** 2;
      live.sort((a, b) => b.d - a.d);
    }
    const P = bb.aPos.array;
    const C = bb.aColor.array;
    const S = bb.aSize.array;
    const R = bb.aRot.array;
    for (let i = 0; i < live.length; i++) {
      const p = live[i];
      const t = 1 - p.life / p.max;
      P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z;
      let a;
      if (p.fire) {
        fireRamp(t, tmpCol);
        C[i * 4] = tmpCol[0] * p.heat; C[i * 4 + 1] = tmpCol[1] * p.heat; C[i * 4 + 2] = tmpCol[2] * p.heat;
        a = p.alpha * (1 - t) ** 1.5;
      } else {
        C[i * 4] = p.color[0]; C[i * 4 + 1] = p.color[1]; C[i * 4 + 2] = p.color[2];
        a = p.alpha * Math.min(1, t * 8) * (1 - t) ** 1.3;
      }
      C[i * 4 + 3] = a;
      S[i] = p.size;
      R[i] = p.rot;
    }
    bb.geo.instanceCount = live.length;
    for (const at of [bb.aPos, bb.aColor, bb.aSize, bb.aRot]) {
      at.clearUpdateRanges();
      at.addUpdateRange(0, live.length * at.itemSize);
      at.needsUpdate = true;
    }
  }

  return { emit, update, uLight: bb.uLight, get count() { return live.length; }, clear() { pool.push(...live); live.length = 0; } };
}

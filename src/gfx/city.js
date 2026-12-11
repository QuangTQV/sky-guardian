// Thành phố cảng của Liên minh Thép (hư cấu) trên đảo CITY: vài trăm toà nhà vẽ hàng loạt (InstancedMesh).
// Nhà cao ở trung tâm, thấp dần ra ngoại ô, xếp theo ô phố. Cửa sổ vẽ bằng shader theo toạ độ thế giới
// (tầng cao 3,5 m) nên không bị kéo giãn theo chiều cao nhà; trời càng tối càng nhiều cửa sổ sáng đèn.
// blast(): sóng xung kích lan ra từ tâm nổ, nhà nó đi qua sụp thành đống đổ nát cháy đen.

import * as THREE from '../../vendor/three/three.module.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** isl: đảo { x, z, R }, height(x, z): độ cao mặt đất thế giới. U: uniform chung (uSunDir). */
export function createCity(isl, height, U, { seed = 21 } = {}) {
  const r = rng(seed);
  const items = [];
  const BLOCK = 46;
  const span = isl.R * 0.78;
  for (let gx = -span; gx <= span; gx += BLOCK) {
    for (let gz = -span; gz <= span; gz += BLOCK) {
      const d = Math.hypot(gx, gz) / span;
      if (d > 1) continue;
      // mỗi ô phố 1–2 toà, chừa đường phố giữa các ô
      const n = d < 0.45 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const x = isl.x + gx + (r() - 0.5) * 14 + (n > 1 ? (i ? 9 : -9) : 0);
        const z = isl.z + gz + (r() - 0.5) * 14;
        const h0 = height(x, z);
        if (h0 < 3 || h0 > 60) continue;
        const sl = Math.abs(height(x + 10, z) - h0) + Math.abs(height(x, z + 10) - h0);
        if (sl > 7) continue;
        // trung tâm: cao ốc 60–170 m; ngoại ô: nhà 10–35 m
        const core = Math.max(0, 1 - d * 1.6);
        const tall = 10 + r() * 25 + core * core * (50 + r() * 120);
        const w = (n > 1 ? 12 : 16) + r() * 10;
        items.push({ x, z, y: h0 - 2, w, dz: w * (0.7 + r() * 0.6), h: tall, rot: r() < 0.15 ? Math.PI / 4 : 0, tint: 0.55 + r() * 0.35, ruined: false });
      }
    }
  }
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const uNight = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCityW;\nvarying vec3 vCityN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvec4 cw = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\nvCityW = cw.xyz;\nvCityN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCityW;\nvarying vec3 vCityN;\nuniform float uNight;\nfloat cityHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  // mặt tường: lưới cửa sổ (tầng 3,5 m, ô 3,2 m); mái: tối hơn, không cửa
  float wall = 1.0 - step(0.6, abs(vCityN.y));
  vec2 f = vec2(abs(vCityN.x) > abs(vCityN.z) ? vCityW.z : vCityW.x, vCityW.y);
  vec2 g = f / vec2(3.2, 3.5);
  vec2 cell = floor(g);
  vec2 q = fract(g);
  // khử răng cưa: mép ô cửa mềm theo cỡ điểm ảnh; ở xa (ô cửa nhỏ hơn ~2 điểm ảnh) thay lưới bằng màu trung bình
  // của nó, nếu không các ô cửa nhỏ hơn điểm ảnh sẽ nhấp nháy khi camera di chuyển
  vec2 fw = fwidth(g);
  float winNear = 1.0 - smoothstep(0.2, 0.5, max(fw.x, fw.y));
  vec2 e = fw * 0.75 + 1e-4;
  vec2 box = smoothstep(vec2(0.18, 0.22) - e, vec2(0.18, 0.22) + e, q) * (1.0 - smoothstep(vec2(0.82, 0.78) - e, vec2(0.82, 0.78) + e, q));
  float winSharp = wall * box.x * box.y;
  float win = mix(wall * 0.36, winSharp, winNear);
  float h = cityHash(vec3(cell, floor(vCityW.x * 0.02) + floor(vCityW.z * 0.02) * 7.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.32, 0.38, 0.45), win);
  diffuseColor.rgb *= mix(0.72, 1.0, wall);
  // đèn trong nhà: ban ngày vài ô, chạng vạng gần nửa; nhà đổ nát (màu gần đen) thì tắt. Ở xa: độ sáng trung bình.
  float share = 0.08 + uNight * 0.42;
  float lit = mix(wall * 0.36 * share, winSharp * step(h, share), winNear) * step(0.12, vColor.r);
  totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * lit * (0.6 + uNight * 2.2);
  roughnessFactor = mix(roughnessFactor, 0.25, win);`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const place = (b, i) => {
    q.setFromAxisAngle(Y, b.rot + (b.ruined ? b.tilt : 0));
    const h = b.ruined ? b.h * b.left : b.h;
    m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.w, h, b.dz));
    mesh.setMatrixAt(i, m4);
    if (b.ruined) col.setRGB(0.07, 0.065, 0.06);
    else col.setRGB(b.tint * 0.95, b.tint * 0.93, b.tint * 0.9);
    mesh.setColorAt(i, col);
  };
  items.forEach(place);
  mesh.computeBoundingSphere();
  mesh.receiveShadow = false;
  mesh.castShadow = false;

  let shock = null;
  return {
    mesh,
    count: items.length,
    /** Mỗi khung: độ tối của trời (0 trưa → 1 chạng vạng) và sóng xung kích. Trả các toà vừa sụp (để đặt lửa, khói). */
    update(time) {
      uNight.value = U.uNight.value;
      if (!shock) return null;
      const R = (time - shock.t0) * 700;
      const fell = [];
      items.forEach((b, i) => {
        if (b.ruined) return;
        if (Math.hypot(b.x - shock.x, b.z - shock.z) > R) return;
        b.ruined = true;
        b.left = 0.12 + r() * 0.25;
        b.tilt = (r() - 0.5) * 0.4;
        place(b, i);
        fell.push(b);
      });
      if (fell.length) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
      if (R > isl.R * 1.5) shock = null;
      return fell;
    },
    /** Vụ nổ tại (x, z) lúc time. */
    blast(x, z, time) {
      shock = { x, z, t0: time };
    },
    /** Toà đổ nát ngẫu nhiên (đốt lửa âm ỉ). */
    ruin() {
      const list = items.filter((b) => b.ruined);
      return list.length ? list[Math.floor(r() * list.length)] : null;
    },
    /** Ván mới: dựng lại thành phố nguyên vẹn. */
    reset() {
      shock = null;
      let any = false;
      items.forEach((b, i) => {
        if (!b.ruined) return;
        b.ruined = false;
        place(b, i);
        any = true;
      });
      if (any) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
      }
    },
  };
}

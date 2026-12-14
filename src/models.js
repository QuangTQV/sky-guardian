// Mô hình 3D dựng hoàn toàn bằng code. Tiêm kích có thật dựng theo kích thước công khai (dài, sải cánh),
// đơn giản hoá nhưng giữ đặc điểm nhận dạng; UAV của phe địch là hư cấu. Mũi về -z, đơn vị mét.
//
// Mỗi máy bay là một bảng thông số: thân theo mặt cắt, cánh và đuôi có biên dạng, cửa hút gió, miệng phụt,
// buồng lái, tên lửa. Hàm `jet` dựng thành hình học, gom theo vật liệu để chỉ tốn vài lượt vẽ.

import * as THREE from '../vendor/three/three.module.js';
import { glowTexture } from './gfx/textures.js';
import { LIVERY, liveryMaterial } from './gfx/livery.js';
import { fin, flatNozzle, loft, mergeGeos, missileGeo, mirrorX, naca, polygonNozzle, roundNozzle, setDetail, wing } from './gfx/shapes.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35, ...opts }));
  return matCache.get(key);
}
const MISSILE = () => mat('#ffffff', { roughness: 0.4, metalness: 0.15, vertexColors: true });

// ---------- vật liệu ----------

// Máy bay tàng hình (F-22, F-35, Su-57) không tách màu mũi radar: lớp phủ hấp thụ sóng phủ liền.
// Sơn vỏ: xem gfx/livery.js.

const MATS = {
  radome: () => mat('#5f666d', { roughness: 0.5, metalness: 0.1 }),
  frame: () => mat('#33383e', { roughness: 0.6, metalness: 0.3 }),
  armor: () => mat('#465661', { roughness: 0.38, metalness: 0.62, side: THREE.DoubleSide }),
  energy: () => mat('#5beaff', { roughness: 0.22, metalness: 0.1, emissive: '#18cfff', emissiveIntensity: 2.2, side: THREE.DoubleSide }),
  dark: () => mat('#0d0f11', { roughness: 0.95, metalness: 0 }),
  nozzle: () => mat('#ffffff', { roughness: 0.42, metalness: 0.72, vertexColors: true, side: THREE.DoubleSide }),
  inner: () => mat('#34383a', { roughness: 0.72, metalness: 0.72, side: THREE.DoubleSide }),
  missile: MISSILE,
  pilot: () => mat('#3c4031', { roughness: 0.85, metalness: 0 }),
  visor: () => mat('#141414', { roughness: 0.1, metalness: 0.8 }),
  // cánh quạt nén ở đáy cửa hút gió: kim loại xám, hơi bóng
  fan: () => mat('#3e4347', { roughness: 0.45, metalness: 0.8 }),
  // tay kéo ghế phóng: sọc vàng đen (vàng là phần lớn nhìn thấy)
  warn: () => mat('#d8b021', { roughness: 0.5, metalness: 0 }),
  // màn hình đa chức năng trong buồng lái: hơi sáng xanh, không phụ thuộc ánh sáng
  mfd: () => mat('#1a3a30', { roughness: 0.2, metalness: 0, emissive: '#0f3a2a', emissiveIntensity: 0.8 }),
  // dải đèn đội hình đang tắt (bay tác chiến): xám xanh, không tự sáng, vì dải mảnh tự sáng sẽ lấp lánh khi ở xa
  form: () => formMat ??= new THREE.MeshStandardMaterial({ color: 0x8f9c8e, roughness: 0.55, metalness: 0 }),
  seam: () => seamMat ??= seamMaterial(),
  vapor: () => vaporMat ??= vaporMaterial(),
  hud: () => hudMat ??= new THREE.MeshBasicMaterial({ color: '#4dff9a', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
};
let hudMat = null;
let seamMat = null;
let vaporMat = null;
/**
 * Mây hơi nước trên cánh khi kéo gắt: áp suất trên lưng cánh tụt làm hơi ẩm ngưng tụ thành màng trắng bám mặt cánh.
 * Ba lớp mỏng xếp chồng; màu theo đỉnh mã hoá (u dọc dây cung, s dọc sải, lớp). Độ đậm uK do world.js đặt theo độ gắt.
 */
function vaporMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uT: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vC; varying vec3 vP; varying float vFace;
      void main() {
        vC = color; vP = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vFace = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uK; uniform float uT;
      varying vec3 vC; varying vec3 vP; varying float vFace;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float n3(vec3 p) {
        vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      void main() {
        float u = vC.r, s = vC.g, l = vC.b;
        // dòng khí chảy về đuôi (+z): hoạ tiết trôi nhanh ra sau
        vec3 q = vP * vec3(3.5, 5.0, 0.55) + vec3(0.0, 0.0, -uT * 7.0);
        float nz = n3(q) * 0.55 + n3(q * vec3(2.6, 2.6, 1.8) + 7.1) * 0.3 + n3(q * 6.0 + 3.3) * 0.15;
        float edge = smoothstep(0.0, 0.12, u) * (1.0 - smoothstep(0.45, 1.0, u)) * smoothstep(0.0, 0.08, s) * (1.0 - smoothstep(0.6, 0.95, s));
        float lead = 1.0 - smoothstep(0.15, 0.9, u) * 0.75;
        float d = edge * lead * smoothstep(0.38, 0.72, nz + uK * 0.2 - l * 0.1) * (1.0 - l * 0.3);
        float a = uK * d * 0.7 * smoothstep(0.05, 0.45, vFace);
        if (a < 0.003) discard;
        gl_FragColor = vec4(vec3(0.93, 0.95, 0.98), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}
/**
 * Khe bản lề cánh lái: dải rất mảnh (vài cm), nhìn từ xa nhỏ hơn một điểm ảnh nên sẽ lấp lánh khi máy bay chuyển động.
 * Vẽ bằng phép nhân màu (làm tối mặt vỏ bên dưới) và mờ dần theo khoảng cách tới camera: nhìn gần rõ nét, xa thì biến mất.
 */
function seamMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: 'varying float vD; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vD; void main() { float f = 1.0 - smoothstep(4.0, 16.0, vD); gl_FragColor = vec4(vec3(1.0 - 0.6 * f), 1.0); }',
    blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}
let formMat = null;
const glassCache = new Map();
function glass(gold) {
  if (!glassCache.has(gold)) {
    glassCache.set(gold, new THREE.MeshStandardMaterial({
      color: gold ? '#6b5a2a' : '#2a3a4a', roughness: 0.04, metalness: 0.6, transparent: true, opacity: gold ? 0.72 : 0.5,
      envMapIntensity: 2.2, depthWrite: false,
    }));
  }
  return glassCache.get(gold);
}
const lightCache = new Map();
function light(r, g, b) {
  const key = `${r},${g},${b}`;
  if (!lightCache.has(key)) lightCache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), fog: false }));
  return lightCache.get(key);
}
let glowTex = null;
function glowSprite(color, size) {
  glowTex ??= glowTexture();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

// ---------- dựng máy bay từ bảng thông số ----------

/** Mặt cắt buồng lái tại z (nội suy tuyến tính giữa các trạm). */
function sectionAt(st, z) {
  for (let i = 0; i < st.length - 1; i++) {
    const a = st[i];
    const b = st[i + 1];
    if (z >= a[0] && z <= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0] || 1);
      return a.map((v, k) => v + ((b[k] ?? v) - v) * t);
    }
  }
  return st[st.length - 1];
}

/**
 * Thông số:
 * body: trạm thân chính; radome: số trạm đầu tiên sơn màu mũi radar; bodyOpen: thân hở mũi (cửa hút gió ở mũi)
 * pods: thân phụ (cửa hút gió, khoang động cơ, gáy lưng) {st, mirror, open, plug}
 * canopy: trạm kính; frames: vị trí z khung kính; seats: z ghế phi công
 * wings, fins, nozzles, missiles, pitot, extra
 */
function jet(spec) {
  const P = { paint: [], radome: [], glass: [], frame: [], armor: [], energy: [], dark: [], nozzle: [], inner: [], missile: [], pilot: [], visor: [], hud: [], form: [], seam: [], rail: [], vapor: [], fan: [], warn: [], mfd: [] };
  // cánh cụp xoè: cánh ngoài bên phải (sơn, khe bản lề, cần xả tĩnh điện), aircraftModel() gắn lên trục xoay hai bên
  if (spec.swing) P.swing = { paint: [], seam: [], frame: [] };
  const body = spec.body;
  const r = spec.radome ?? 0;
  if (r > 1) {
    P.radome.push(loft(body.slice(0, r), { capStart: !spec.bodyOpen, capEnd: false }));
    P.paint.push(loft(body.slice(r - 1), { capStart: false }));
  } else P.paint.push(loft(body, { capStart: !spec.bodyOpen }));
  if (spec.bodyOpen) plug(P, body[0], 0.15);

  for (const pod of spec.pods ?? []) {
    const x = pod.x ?? 0;
    const g = loft(pod.st, { capStart: !pod.open, capEnd: pod.capEnd ?? true, seg: pod.seg ?? 28 }).translate(x, 0, 0);
    P[pod.mat ?? 'paint'].push(g);
    if (pod.mirror) P[pod.mat ?? 'paint'].push(mirrorX(g));
    if (pod.open) {
      plug(P, pod.st[0], 0.2, false, x);
      if (pod.mirror) plug(P, pod.st[0], 0.2, true, x);
    }
  }

  if (spec.noSurf) {
    for (const w of spec.wings ?? []) P.paint.push(wing(w));
    for (const f of spec.fins ?? []) P.paint.push(fin(f.sec, f));
  } else controlSurfaces(P, spec);

  if (spec.canopy) {
    const st = spec.canopy;
    P.glass.push(loft(st, { seg: 28, sub: 4 }));
    for (const z of spec.frames ?? []) {
      const [, w, ht, hb, y, n] = sectionAt(st, z);
      P.frame.push(loft([[z - 0.05, w * 1.04 + 0.01, ht * 1.04 + 0.01, hb, y, n], [z + 0.05, w * 1.04 + 0.01, ht * 1.04 + 0.01, hb, y, n]], { seg: 28, sub: 1 }));
    }
    // seatX: lệch ngang từng ghế (Su-34 hai ghế ngồi cạnh nhau); mặc định giữa thân
    for (const [i, z] of (spec.seats ?? []).entries()) {
      const sx = spec.seatX?.[i] ?? 0;
      const [, cwid, ht, , y] = sectionAt(st, z);
      const head = y + ht * 0.62 * (sx ? 0.9 : 1);
      const put = (list, g) => list.push(g.translate(sx, 0, 0));
      put(P.pilot, loft([[z - 0.15, 0.01], [z - 0.12, 0.09], [z, 0.135], [z + 0.12, 0.11], [z + 0.15, 0.02]], { seg: 12, sub: 2 }).translate(0, head, 0));
      put(P.visor, loft([[z - 0.16, 0.06, 0.05, 0.05], [z - 0.1, 0.12, 0.07, 0.07]], { seg: 12, sub: 1 }).translate(0, head - 0.01, 0));
      put(P.pilot, loft([[z - 0.05, 0.2, 0.16, 0.16], [z + 0.25, 0.22, 0.18, 0.18]], { seg: 10, sub: 1 }).translate(0, head - 0.38, 0));
      put(P.frame, loft([[z + 0.22, 0.17, 0.25, 0.25], [z + 0.36, 0.17, 0.25, 0.25, 0, 5]], { seg: 12, sub: 1 }).translate(0, head - 0.05, 0));
      // ghế phóng: lưng ghế, hộp dù trên đỉnh, tay kéo phóng vàng đen phía trên đầu; bệ điều khiển hai bên hông
      put(P.frame, new THREE.BoxGeometry(0.46, 0.78, 0.12).translate(0, head - 0.36, z + 0.42));
      put(P.frame, new THREE.BoxGeometry(0.4, 0.2, 0.26).translate(0, head + 0.1, z + 0.36));
      put(P.warn, new THREE.TorusGeometry(0.075, 0.014, 6, 14, Math.PI).translate(0, head + 0.2, z + 0.26));
      if (cwid > 0.3 && !sx) {
        for (const k of [1, -1]) P.frame.push(new THREE.BoxGeometry(0.1, 0.07, 0.7).translate(k * (cwid * 0.78), head - 0.52, z + 0.05));
      }
    }
  }

  // Bệ thiết bị (màu tối, che sau kính) và kính HUD nghiêng trước ghế trước: nhìn qua kính buồng lái thấy rõ.
  if (spec.canopy && spec.seats?.length) {
    const z = spec.seats[0];
    const [, w, ht, , y] = sectionAt(spec.canopy, z - 0.7);
    if (w > 0.15) {
      const cw = Math.min(w * 0.82, 0.36);
      P.frame.push(loft([[z - 1.05, cw * 0.9, ht * 0.28, 0.05, y, 3], [z - 0.62, cw, ht * 0.34, 0.05, y, 3]], { seg: 16, sub: 1 }));
      // ba màn hình đa chức năng trên mặt bảng đồng hồ hướng về phi công
      for (const sx of [-1, 0, 1]) {
        const sw = cw * 0.42;
        P.mfd.push(new THREE.PlaneGeometry(sw, sw * 0.8).rotateX(-0.25).translate(sx * cw * 0.55, y + ht * 0.12, z - 0.6));
      }
      const hud = new THREE.PlaneGeometry(cw * 0.75, ht * 0.32);
      hud.rotateX(-0.35);
      hud.translate(0, y + ht * 0.34 + ht * 0.15, z - 0.72);
      P.hud.push(hud);
    }
  }

  details(P, spec);
  if (!spec.noSurf) surfaces(P, spec);
  sensors(P, spec);
  vaporSheet(P, spec);
  if (spec.canopy) canopySill(P, spec.canopy);

  // Mắt phi công (ghế trước): vị trí đặt camera buồng lái. Phi công ngồi ghế nâng cao, mũ gần chạm nóc vòm kính
  // (mắt ~3/4 chiều cao vòm): nhìn qua được mũi máy bay, mũi không che giữa màn hình.
  let eye = null;
  if (spec.canopy && spec.seats?.length) {
    const z = spec.seats[0];
    const [, , ht, , y] = sectionAt(spec.canopy, z);
    eye = new THREE.Vector3(spec.seatX?.[0] ?? 0, y + ht * 0.9 + 0.04, z - 0.08);
  }

  const nozzles = [];
  for (const n of spec.nozzles ?? []) {
    for (const x of n.x ? [n.x, -n.x] : [0]) {
      const parts = n.poly
        ? polygonNozzle(x, n.y, n.z, n.poly[0], n.poly[1], n.len, n.integrated)
        : n.flat ? flatNozzle(x, n.y, n.z, n.flat[0], n.flat[1], n.len) : roundNozzle(x, n.y, n.z, n.r, n.len, n.petals ?? 16);
      // Vòi phụt phải dùng vật liệu kim loại riêng: sơn thân có lớp muội phía đuôi sẽ làm đen cả cánh phụt.
      P.nozzle.push(parts.shell);
      if (parts.rim) P.nozzle.push(parts.rim);
      if (parts.petals) P.nozzle.push(parts.petals);
      if (parts.rails) P.nozzle.push(parts.rails);
      if (parts.bands) P.nozzle.push(parts.bands);
      if (parts.throat) P.nozzle.push(parts.throat);
      if (parts.seams) P.dark.push(parts.seams);
      P.inner.push(parts.inner);
      if (parts.backplate) P.inner.push(parts.backplate);
      if (parts.turbine) P.fan.push(parts.turbine);
      if (!n.flat && !n.poly) {
        // vòng giữ lửa buồng đốt tăng lực và nón đuôi tua-bin ở đáy lòng ống phụt
        P.inner.push(new THREE.TorusGeometry(n.r * 0.52, n.r * 0.035, 6, 28).translate(x, n.y, n.z + n.len * 0.38));
        P.inner.push(new THREE.ConeGeometry(n.r * 0.26, n.r * 0.45, 14).rotateX(Math.PI / 2).translate(x, n.y, n.z + n.len * 0.2 + n.r * 0.22));
      }
      const r = n.poly ? Math.min(n.poly[0], n.poly[1] * 1.4) : n.flat ? Math.min(n.flat[0], n.flat[1] * 1.4) : n.r * 0.85;
      nozzles.push({ x, y: n.y, z: n.z + n.len, r });
    }
  }

  for (const m of spec.missiles ?? []) {
    const len = m.len ?? 2.9;
    const g = missileGeo(len, m.r ?? 0.065);
    g.translate(m.x, m.y, m.z);
    P.missile.push(g, mirrorX(g));
    if (!m.pylon) {
      // giá phóng ở đầu cánh: thanh dẹt ôm lưng tên lửa, nối lên mép cánh
      const r = m.r ?? 0.065;
      const rail = new THREE.BoxGeometry(0.075, 0.16, len * 0.72).translate(m.x, m.y + r + 0.075, m.z - len * 0.04);
      const nose = new THREE.BoxGeometry(0.075, 0.1, 0.25).rotateX(0.5).translate(m.x, m.y + r + 0.09, m.z - len * 0.4);
      // để riêng (cùng sơn) cho đèn đầu cánh còn tìm đúng mút cánh
      P.rail.push(rail, mirrorX(rail), nose, mirrorX(nose));
    }
    if (m.pylon) {
      const top = m.pylon - m.y;
      const py = fin([[0, m.z - 0.6, m.z + 0.5, 0.18], [top + 0.15, m.z - 0.4, m.z + 0.6, 0.18]], { x: m.x, y: m.y + (m.r ?? 0.065) * 0.5 });
      P.paint.push(py, mirrorX(py));
    }
  }

  if (spec.pitot) {
    const [z, y, len] = spec.pitot;
    P.frame.push(loft([[z - len, 0.004], [z - len + 0.05, 0.025], [z + 0.3, 0.035]], { seg: 8, sub: 1 }).translate(0, y, 0));
  }
  spec.extra?.(P);
  return { parts: P, nozzles, eye, marks: marksOf(spec), swing: spec.swing };
}

/**
 * Gờ sắc (chine) dọc mũi và sườn máy bay tàng hình: tới zFull cạnh sắc hoàn toàn, mờ dần tới zEnd.
 * Mặt cắt trên chuyển về kiểu tròn (n = 2) để chỉ mép ngang thành cạnh, đúng như mũi F-22 / F-35 / J-20.
 */
function chined(st, zFull, zEnd, k = 1) {
  return st.map(([z, w, ht = w, hb = ht, y = 0, n = 2]) => {
    const c = k * (z <= zFull ? 1 : Math.max(0, 1 - (z - zFull) / (zEnd - zFull)));
    return c > 0 ? [z, w, ht, hb, y, n + (2.1 - n) * c, c] : [z, w, ht, hb, y, n];
  });
}

/** Mép trên và dưới của thân tại z. */
function bodyAt(spec, z) {
  const [, w, ht, hb, y = 0] = sectionAt(spec.body, z);
  return { w, top: y + ht, bottom: y - hb, y };
}

/**
 * Chi tiết nhỏ dựng thêm cho mọi máy bay (vị trí tự tính từ thân, kính, đuôi):
 * ăng-ten phiến trên lưng và dưới bụng, dải đèn đội hình phát sáng nhẹ hai bên thân và trên đuôi đứng.
 */
function details(P, spec) {
  const body = spec.body;
  const z0 = body[0][0];
  const z1 = body[body.length - 1][0];
  const L = z1 - z0;
  const blade = (z, y, up, h = 0.32, c = 0.42) => {
    const g = fin([[0, z - c * 0.2, z + c * 0.8, 0.12], [h, z + c * 0.35, z + c * 0.75, 0.1]], { y });
    if (!up) g.scale(1, -1, 1).translate(0, 2 * y, 0);
    P.frame.push(g);
  };
  // ăng-ten liên lạc: một phiến trên sống lưng sau kính, một dưới bụng khoảng giữa thân
  const cEnd = spec.canopy ? spec.canopy[spec.canopy.length - 1][0] : z0 + L * 0.3;
  const zt = Math.min(cEnd + 0.9, z0 + L * 0.55);
  blade(zt, bodyAt(spec, zt).top - 0.02, true);
  const zb = z0 + L * 0.42;
  const under = Math.min(bodyAt(spec, zb).bottom, ...(spec.pods ?? []).filter((p) => !p.x && !p.mirror).map((p) => sectionAt(p.st, zb)[4] - sectionAt(p.st, zb)[3]));
  blade(zb, under + 0.02, false, 0.26, 0.36);

  // đèn đội hình: dải mảnh hai bên thân trước (dưới kính), thân sau, và giữa đuôi đứng
  const strip = (x, y, z, sy, sz, rot = 0) => {
    const g = new THREE.BoxGeometry(0.018, sy, sz);
    g.rotateZ(rot);
    g.translate(x, y, z);
    P.form.push(g, mirrorX(g));
  };
  const zf = (spec.seats?.[0] ?? z0 + L * 0.25) + 1.0;
  const f = bodyAt(spec, zf);
  strip(f.w + 0.008, f.y + (f.top - f.y) * 0.15, zf, 0.06, 0.65);
  const za = z0 + L * 0.72;
  const a = bodyAt(spec, za);
  strip(a.w + 0.008, a.y + (a.top - a.y) * 0.2, za, 0.06, 0.55);
  const fn = (spec.fins ?? []).find((q) => q.sec[1][0] > 1);
  if (fn) {
    const [r0, r1] = fn.sec;
    const cant = fn.cant ?? 0;
    const hMid = r1[0] * 0.45;
    const t = hMid / r1[0];
    const le = r0[1] + (r1[1] - r0[1]) * t;
    const te = r0[2] + (r1[2] - r0[2]) * t;
    const zc = le + (te - le) * 0.45;
    const half = (te - le) * (r0[3] + (r1[3] - r0[3]) * t) * 0.5 + 0.01;
    const bx = (fn.x ?? 0) + hMid * Math.sin(cant);
    const by = (fn.y ?? 0) + hMid * Math.cos(cant);
    const len = r1[0] * 0.5;
    // mặt ngoài của đuôi (đuôi giữa thì cả hai mặt nhờ mirrorX)
    strip(bx + Math.cos(cant) * half, by - Math.sin(cant) * half, zc, len, 0.07, -cant);
  }
}

/** Thông số cho ký hiệu vẽ trong sơn (gfx/livery.js): kính, cửa hút gió, khu bước chân trên cánh. */
function marksOf(spec) {
  const out = { can: [0, 0, 0, 0], intk: [0, 0, 0, -1], walk: [0, 0, 0, -99] };
  if (spec.canopy) {
    const c = spec.canopy;
    const zs = c[1][0];
    out.can = [zs, c[c.length - 1][0], c[1][4] ?? 0, bodyAt(spec, zs + 0.35).w];
  }
  const pod = (spec.pods ?? []).find((p) => p.open);
  if (pod) {
    const [z, w, ht, , y = 0] = pod.st[0];
    out.intk = [pod.x ?? 0, y, z, Math.max(w, ht)];
  }
  // cánh chính: cánh có sải dài nhất
  const main = (spec.wings ?? []).reduce((b, w) => (!b || w[1][0] - w[0][0] > b[1][0] - b[0][0] ? w : b), null);
  if (main) out.walk = [main[0][0], main[0][1], main[0][2], main[0][3]];
  return out;
}

/** Lòng tối của cửa hút gió: một đĩa đặt lùi vào trong miệng để nhìn vào thấy đen sâu. */
function plug(P, st, depth, mirror = false, x = 0) {
  const [z, w, ht = w, hb = ht, y = 0, n = 2, ch = 0, nIn = n, sk = 0, rk = 0] = st;
  const sec = (zz) => [zz, w * 0.92, ht * 0.92, hb * 0.92, y, n, ch, nIn, sk, rk];
  const g = loft([sec(z + depth), sec(z + depth + 0.05)], { seg: 24, sub: 1 }).translate(x, 0, 0);
  P.dark.push(mirror ? mirrorX(g) : g);
  // Mặt quạt nén nhìn qua cửa hút gió: đĩa cánh quạt xoắn và chóp mũi giữa (ống thật dài và cong, ở đây đặt nông
  // ngay trước tấm chắn tối để nhìn chéo vẫn thấy).
  const r = Math.min(w, ht, hb) * 0.82;
  if (r < 0.12) return;
  const zf = z + depth - 0.02;
  const parts = [];
  const N = 22;
  for (let i = 0; i < N; i++) {
    const b = new THREE.BoxGeometry(0.012, r * 0.7, r * 0.22).translate(0, r * 0.58, 0);
    b.rotateY(0.6); // góc xoắn của cánh quạt
    b.rotateZ((i / N) * Math.PI * 2);
    parts.push(b);
  }
  parts.push(new THREE.ConeGeometry(r * 0.26, r * 0.42, 16).rotateX(-Math.PI / 2).translate(0, 0, -r * 0.21));
  parts.push(new THREE.TorusGeometry(r * 0.94, r * 0.04, 6, 32));
  const fan = mergeGeos(parts).translate(x, y, zf);
  P.fan.push(mirror ? mirrorX(fan) : fan);
}

// ---------- chi tiết bề mặt dựng thêm cho mọi máy bay ----------

/** Điểm trên mặt cánh (bảng [x, mép trước, mép sau, y, độ dày]) tại tỉ lệ sải s, tỉ lệ dây cung u, mặt trên (+1) hay dưới (−1). */
function onWing(w, s, u, side, lift = 0.006) {
  const a = w[0];
  const b = w[w.length - 1];
  const L = (k) => a[k] + (b[k] - a[k]) * s;
  const c = L(2) - L(1);
  return new THREE.Vector3(L(0), L(3) + side * (naca(u, L(4)) * c + lift), L(1) + u * c);
}

/**
 * Dải mảnh nằm áp trên mặt cánh nối các điểm pts (khe bản lề cánh lái, rãnh cánh tà).
 * Mặt tam giác quay về phía `side` (+y hoặc −y) để không bị cắt mặt sau.
 */
function ribbon(pts, side, width = 0.022) {
  const pos = [];
  const up = new THREE.Vector3(0, 1, 0);
  const off = new THREE.Vector3();
  const ring = pts.map((p, i) => {
    const d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]);
    off.crossVectors(d, up).normalize().multiplyScalar(width / 2);
    return [p.clone().add(off), p.clone().sub(off)];
  });
  const tri = (p, q, r) => {
    const n = q.clone().sub(p).cross(r.clone().sub(p));
    for (const v of n.y * side >= 0 ? [p, q, r] : [p, r, q]) pos.push(v.x, v.y, v.z);
  };
  for (let i = 0; i < ring.length - 1; i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[i + 1];
    tri(a, b, c);
    tri(b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? side : 0)), 3));
  return g;
}

/** Đường trên cánh theo sải (u cố định, s từ s0 đến s1) hoặc theo dây cung (s cố định, u từ u0 đến u1). */
const spanLine = (w, u, s0, s1, side) => ribbon([0, 0.25, 0.5, 0.75, 1].map((k) => onWing(w, s0 + (s1 - s0) * k, u, side)), side);
const chordLine = (w, s, u0, u1, side) => ribbon([0, 0.33, 0.66, 1].map((k) => onWing(w, s, u0 + (u1 - u0) * k, side)), side);

/** Cần xả tĩnh điện: que mảnh chĩa về sau ở mép sau gần đầu cánh. */
function wick(w, s) {
  const p = onWing(w, s, 1, 0, 0);
  return new THREE.CylinderGeometry(0.006, 0.01, 0.26, 5).rotateX(Math.PI / 2).translate(p.x, p.y, p.z + 0.1);
}

// ---------- cánh lái chuyển động ----------
// Mỗi đỉnh cánh/đuôi mang thuộc tính ctl = (hệ số cánh liệng, hệ số lái độ cao, hệ số bánh lái đứng, khoảng cách sau bản lề).
// Shader sơn (gfx/livery.js) dời đỉnh theo uniform uCtl mà world.js tính từ tốc độ nghiêng, chúc ngóc, đổi hướng.
// Quy ước dấu: cánh liệng phải (+x) vểnh lên khi lăn phải; đuôi ngang vểnh mép sau khi kéo; cánh mũi ngược lại.

/** Thêm trạm cắt ngang tại các tỉ lệ sải fracs (nội suy trên đường gấp khúc) để cánh lái có mép rõ ràng. */
function splitSpan(sec, fracs) {
  const x0 = sec[0][0];
  const x1 = sec[sec.length - 1][0];
  const out = sec.map((r) => r.slice());
  for (const f of fracs) {
    const x = x0 + (x1 - x0) * f;
    if (out.some((r) => Math.abs(r[0] - x) < (x1 - x0) * 0.01)) continue;
    const i = out.findIndex((r, k) => k < out.length - 1 && x > r[0] && x < out[k + 1][0]);
    if (i < 0) continue;
    const A = out[i];
    const B = out[i + 1];
    const t = (x - A[0]) / (B[0] - A[0]);
    out.splice(i + 1, 0, A.map((v, k) => v + (B[k] - v) * t));
  }
  return out;
}

/** Mép trước/sau tại toạ độ sải ax (đường gấp khúc). */
function chordAt(sec, ax) {
  for (let i = 0; i < sec.length - 1; i++) {
    const A = sec[i];
    const B = sec[i + 1];
    if (ax <= B[0] || i === sec.length - 2) {
      const t = Math.max(0, Math.min(1, (ax - A[0]) / (B[0] - A[0] || 1)));
      return [A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
    }
  }
  return [sec[0][1], sec[0][2]];
}

/** Gắn ctl cho hình cánh (toạ độ cánh: x sải, z dây cung). rule(s, u, c, side, z) → [a, e, r, d] hoặc null. */
function tagCtl(g, sec, rule) {
  const p = g.attributes.position;
  const x0 = sec[0][0];
  const x1 = sec[sec.length - 1][0];
  const out = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const ax = Math.abs(x);
    const [le, te] = chordAt(sec, ax);
    const c = te - le;
    const r = rule((ax - x0) / (x1 - x0 || 1), (p.getZ(i) - le) / (c || 1), c, x >= 0 ? 1 : -1, p.getZ(i));
    if (r) out.set(r, i * 4);
  }
  g.setAttribute('ctl', new THREE.BufferAttribute(out, 4));
  return g;
}

const CTL = new WeakMap(); // P → Map(cánh → [trạm, luật ctl]) để chi tiết gắn trên cánh lái đi theo
const HINGE = 0.75; // trùng một vòng đỉnh của dây cung (cosine, 12 đoạn) nên mép bản lề sắc
function controlSurfaces(P, spec) {
  const wings = spec.wings ?? [];
  const span = (w) => w[w.length - 1][0] - w[0][0];
  const main = spec.swing ? wings[spec.swing.wing] : wings.reduce((b, w) => (!b || span(w) > span(b) ? w : b), null);
  const mainTe = main ? main[0][2] : 0;
  const isTail = (w) => w !== main && w[0][1] > mainTe - 1.5 && span(w) > 1.2;
  const isCanard = (w) => w !== main && main && w[0][2] < main[0][1] + 0.6 && span(w) > 0.6;
  const tailless = !wings.some(isTail);
  const rules = new Map();
  CTL.set(P, rules);
  for (const w of wings) {
    if (w === main && spec.swing) {
      // cánh xoay: không có cánh liệng (F-14 lăn bằng cánh cản trên lưng cánh và đuôi ngang lệch nhau), chỉ dựng nửa phải
      P.swing.paint.push(tagCtl(wing(w, { mirror: false }), w, () => null));
      for (const side of [1, -1]) P.swing.seam.push(spanLine(w, 0.76, 0.08, 0.95, side), chordLine(w, 0.5, 0.76, 1, side));
      P.swing.seam.push(spanLine(w, 0.13, 0.05, 0.92, 1), spanLine(w, 0.5, 0.15, 0.72, 1));
      P.swing.frame.push(wick(w, 0.97), wick(w, 0.86));
    } else if (w === main) {
      const sec = splitSpan(w, [0.08, 0.5, 0.53, 0.95]);
      const rule = (s, u, c, side) => {
        if (u < HINGE + 0.004 || s < 0.075 || s > 0.951) return null;
        const d = (u - HINGE) * c;
        const out = s >= 0.529;
        // ngoài: cánh liệng; máy bay không đuôi ngang (cánh tam giác): cả dải sau làm cánh lái kép (elevon)
        return [out ? -side : -side * 0.5 * (tailless ? 1 : 0), tailless ? -1 : 0, 0, d];
      };
      rules.set(w, [sec, rule]);
      P.paint.push(tagCtl(wing(sec), sec, rule));
    } else if (isTail(w) || isCanard(w)) {
      // đuôi ngang/cánh mũi xoay toàn bộ quanh trục ở ~40% dây cung gốc; đuôi ngang lệch nhau hỗ trợ lăn
      const tail = isTail(w);
      const pivot = w[0][1] + (w[0][2] - w[0][1]) * 0.4;
      const rule = (s, u, c, side, z) => [tail ? -side * 0.4 : 0, tail ? -1 : 1, 0, z - pivot];
      rules.set(w, [w, rule]);
      P.paint.push(tagCtl(wing(w), w, rule));
    } else P.paint.push(wing(w));
  }
  for (const f of spec.fins ?? []) {
    if (f.sec[1][0] < 1) {
      P.paint.push(fin(f.sec, f));
      continue;
    }
    const sec = f.sec.map(([h, le, te, t]) => [h, le, te, 0, t]);
    const s0 = Math.max(0.05, -sec[0][0] / (sec[1][0] - sec[0][0]) + 0.08);
    const split = splitSpan(sec, [s0, 0.88]);
    const fsec = split.map(([h, le, te, , t]) => [h, le, te, t]);
    P.paint.push(fin(fsec, { ...f, tag: (g) => tagCtl(g, split, (s, u, c) => (u < HINGE + 0.004 || s < s0 - 0.001 || s > 0.881 ? null : [0, 0, 1, (u - HINGE) * c])) }));
  }
}

/** Màng hơi nước trên lưng cánh chính (chỉ hiện khi kéo gắt, xem vaporMaterial). */
function vaporSheet(P, spec) {
  if (spec.swing) return;
  const wings = spec.wings ?? [];
  const span = (w) => w[w.length - 1][0] - w[0][0];
  const main = wings.reduce((b, w) => (!b || span(w) > span(b) ? w : b), null);
  if (!main || span(main) < 1.5) return;
  const NU = 10;
  const NS = 8;
  const layers = [];
  for (let l = 0; l < 3; l++) {
    const pos = [];
    const col = [];
    const idx = [];
    for (let j = 0; j <= NS; j++) {
      for (let i = 0; i <= NU; i++) {
        const u = i / NU;
        const s = j / NS;
        // vòm dày nhất ở khoảng 30% dây cung và gần gốc cánh
        const dome = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.4)), 0.7) * (1 - s * 0.6);
        const v = onWing(main, s, u, 1, 0.05 + (0.1 + l * 0.17) * dome);
        pos.push(v.x, v.y, v.z);
        col.push(u, s, l / 2);
      }
    }
    for (let j = 0; j < NS; j++) {
      for (let i = 0; i < NU; i++) {
        const a = j * (NU + 1) + i;
        idx.push(a, a + 1, a + NU + 1, a + 1, a + NU + 2, a + NU + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    layers.push(g, mirrorX(g));
  }
  P.vapor.push(...layers);
}

/** Cần xả tĩnh điện hai bên; nằm trên cánh lái thì gắn ctl và vẽ bằng sơn vỏ để bẻ theo. */
function wicks(P, w, s) {
  const r = CTL.get(P)?.get(w);
  const pair = [wick(w, s), mirrorX(wick(w, s))];
  if (!r) return P.frame.push(...pair);
  for (const g of pair) {
    tagCtl(g, r[0], r[1]);
    if (g.attributes.ctl.array.some((v) => v !== 0)) P.paint.push(g);
    else P.frame.push(g);
  }
}

/**
 * Khe bản lề của bề mặt điều khiển (cánh liệng, cánh tà, cánh tà mép trước trên cánh chính, bánh lái trên đuôi đứng)
 * và cần xả tĩnh điện ở đầu cánh, đuôi ngang, đuôi đứng. Vẽ bằng dải tối mảnh áp sát mặt vỏ: nhìn gần thấy
 * cánh chia thành các tấm điều khiển như máy bay thật.
 */
function surfaces(P, spec) {
  const wings = spec.wings ?? [];
  const span = (w) => w[w.length - 1][0] - w[0][0];
  const main = spec.swing ? wings[spec.swing.wing] : wings.reduce((b, w) => (!b || span(w) > span(b) ? w : b), null);
  if (!main) return;
  const mainTe = main[0][2];
  for (const w of wings) {
    if (w === main && spec.swing) continue;
    if (w === main) {
      const parts = [];
      for (const side of [1, -1]) parts.push(spanLine(w, 0.76, 0.05, 0.95, side), chordLine(w, 0.52, 0.76, 1, side));
      parts.push(spanLine(w, 0.13, 0.08, 0.92, 1), chordLine(w, 0.5, 0, 0.13, 1));
      const g = mergeGeos(parts);
      P.seam.push(g, mirrorX(g));
      wicks(P, w, 0.97);
      wicks(P, w, 0.84);
    } else if (w[0][1] > mainTe - 1.5 && span(w) > 1.2) {
      // đuôi ngang xoay toàn bộ: không có khe bản lề, chỉ có cần xả tĩnh điện ở đầu
      wicks(P, w, 0.95);
    }
  }
  for (const f of spec.fins ?? []) {
    if (f.sec[1][0] < 1) continue;
    const w = f.sec.map(([h, le, te, t]) => [h, le, te, 0, t]);
    const s0 = Math.max(0.05, -w[0][0] / (w[1][0] - w[0][0]) + 0.08);
    const place = (g) => g.rotateZ(Math.PI / 2).rotateZ(-(f.cant ?? 0)).translate(f.x ?? 0, f.y ?? 0, 0);
    const g = place(mergeGeos([spanLine(w, 0.72, s0, 0.88, 1), spanLine(w, 0.72, s0, 0.88, -1), chordLine(w, 0.88, 0.72, 1, 1), chordLine(w, 0.88, 0.72, 1, -1)]));
    const wk = place(wick(w, 0.96));
    P.seam.push(g);
    P.frame.push(wk);
    if (f.mirror) P.seam.push(mirrorX(g)), P.frame.push(mirrorX(wk));
  }
}

/**
 * Cảm biến đặc trưng từng loại (theo ảnh công khai): ổ hồng ngoại hình cầu trước kính, cửa sổ quang điện tử
 * dưới cằm, ống tiếp dầu trên không cố định. sensors: [{ kind: 'ball' | 'chin' | 'probe', ... }]
 */
function sensors(P, spec) {
  for (const s of spec.sensors ?? []) {
    if (s.kind === 'ball') {
      P.glass.push(loft([[s.z - s.r * 1.2, 0.01], [s.z - s.r * 0.6, s.r * 0.85], [s.z + s.r * 0.2, s.r], [s.z + s.r * 1.2, 0.02]], { seg: 16, sub: 2 }).translate(s.x, s.y, 0));
      P.frame.push(loft([[s.z + s.r * 0.3, s.r * 1.05, s.r * 0.5, 0.02], [s.z + s.r * 1.6, s.r * 0.7, s.r * 0.35, 0.02]], { seg: 12, sub: 1 }).translate(s.x, s.y, 0));
    } else if (s.kind === 'chin') {
      // bầu nhỏ dưới cằm, mặt trước là cửa sổ kính nhiều mặt
      const y = bodyAt(spec, s.z).bottom + 0.03;
      P.paint.push(loft([[s.z - 0.55, 0.02, 0.01, 0.02, 0, 1.6], [s.z - 0.2, 0.2, 0.02, 0.16, 0, 1.6], [s.z + 0.3, 0.22, 0.02, 0.18, 0, 1.6], [s.z + 0.7, 0.02, 0.01, 0.02, 0, 1.6]], { seg: 16, sub: 2 }).translate(0, y, 0));
      P.glass.push(loft([[s.z - 0.42, 0.02, 0.01, 0.02, 0, 1.3], [s.z - 0.25, 0.15, 0.01, 0.15, 0, 1.3], [s.z + 0.05, 0.16, 0.01, 0.16, 0, 1.3], [s.z + 0.2, 0.02, 0.01, 0.02, 0, 1.3]], { seg: 12, sub: 1 }).translate(0, y - 0.035, 0));
    } else if (s.kind === 'probe') {
      // [x, y, z gốc, z đầu]: ống thẳng chạy dọc mũi, đầu nối hình phễu
      const [x, y, z0, z1] = s.at;
      P.paint.push(loft([[z1 - 0.2, 0.035], [z1 - 0.1, 0.065], [z1 + 0.05, 0.06], [z1 + 0.3, 0.05], [z0 - 0.3, 0.06], [z0, 0.11, 0.08, 0.03]], { seg: 12, sub: 2 }).translate(x, y, 0));
      P.frame.push(loft([[z1 - 0.26, 0.012], [z1 - 0.2, 0.04], [z1 - 0.14, 0.045]], { seg: 10, sub: 1 }).translate(x, y, 0));
    }
  }
}

/** Gờ khung đáy kính buồng lái: ống mảnh chạy dọc hai mép kính, nối kính với thân. */
function canopySill(P, st) {
  const pts = [];
  for (let i = 1; i < st.length - 1; i++) {
    const [z, w, , hb = 0.05, y = 0] = st[i];
    pts.push(new THREE.Vector3(w * 0.99, y - hb * 0.3, z));
  }
  if (pts.length < 2) return;
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.026, 6);
  P.frame.push(g, mirrorX(g));
}

// ---------- các máy bay (kích thước theo số liệu công khai, làm tròn) ----------

/** MiG-21 (dài 14,5 m, sải 7,2 m): thân ống tròn, cửa hút gió ở mũi có nón chống sốc, cánh tam giác, gáy lưng. */
const mig21 = () => jet({
  body: [[-7.3, 0.45], [-6.8, 0.56], [-5.5, 0.66, 0.68, 0.64], [-4, 0.72, 0.74, 0.7], [-1, 0.76, 0.76, 0.74], [3, 0.74, 0.72, 0.72], [5.5, 0.66, 0.64, 0.64], [7.0, 0.56], [7.25, 0.54]],
  bodyOpen: true,
  pods: [
    { st: [[-3.0, 0.04, 0.02, 0.01, 0.6], [-2.4, 0.27, 0.26, 0.05, 0.62], [2, 0.27, 0.24, 0.05, 0.62], [5, 0.2, 0.15, 0.05, 0.6], [6.4, 0.04, 0.02, 0.01, 0.56]] },
  ],
  canopy: [[-4.7, 0.02, 0.02, 0.02, 0.56], [-4.2, 0.34, 0.36, 0.05, 0.56], [-3.4, 0.38, 0.42, 0.05, 0.56], [-2.6, 0.31, 0.34, 0.05, 0.56], [-2.2, 0.2, 0.22, 0.05, 0.58]],
  frames: [-4.1, -3.3],
  seats: [-3.4],
  wings: [
    [[0.5, -1.6, 4.1, -0.2, 0.045], [3.58, 3.3, 4.0, -0.32, 0.035]],
    [[0.45, 4.7, 6.9, -0.02, 0.05], [1.95, 6.3, 6.85, -0.02, 0.04]],
  ],
  fins: [
    { sec: [[-0.5, 2.2, 7.2, 0.045], [2.9, 6.1, 7.05, 0.04]], y: 0.62 },
    { sec: [[0.3, 4.6, 6.7, 0.05], [-0.7, 5.6, 6.6, 0.05]], y: -0.55 },
  ],
  nozzles: [{ x: 0, y: 0, z: 7.15, r: 0.5, len: 0.6, petals: 14 }],
  missiles: [{ x: 2.25, y: -0.62, z: 1.9, pylon: -0.28 }],
  pitot: [-7.3, 0.4, 1.1],
  extra(P) {
    P.radome.push(loft([[-8.05, 0.01], [-7.7, 0.16], [-7.3, 0.28], [-6.9, 0.33]], { seg: 20, sub: 3 }));
  },
});

/** F-5E (dài 14,5 m, sải 8,1 m): mũi nhọn dài, hai động cơ sát nhau, cửa hút gió hai bên, gờ gốc cánh. */
const f5e = () => jet({
  body: [[-7.4, 0.02], [-6.5, 0.2, 0.2, 0.18], [-5, 0.42, 0.45, 0.38], [-3.5, 0.6, 0.62, 0.5], [-2, 0.72, 0.68, 0.55, 0, 2.2], [0, 0.95, 0.7, 0.6, 0, 2.5], [3, 0.95, 0.68, 0.6, 0, 2.6], [5.5, 0.86, 0.62, 0.55, 0, 2.5], [6.9, 0.74, 0.5, 0.46, 0, 2.4], [7.05, 0.72, 0.48, 0.44, 0, 2.4]],
  radome: 3,
  pods: [{ st: [[-2.3, 0.3, 0.36, 0.36, -0.05, 2.4], [-0.5, 0.34, 0.4, 0.4, -0.05, 2.3], [1.8, 0.26, 0.3, 0.3, 0, 2.2], [3.2, 0.06, 0.08, 0.08, 0.05]], mirror: true, open: true, x: 0.85 }],
  canopy: [[-4.4, 0.02, 0.02, 0.02, 0.45], [-3.9, 0.33, 0.34, 0.05, 0.45], [-3.2, 0.36, 0.42, 0.05, 0.45], [-2.4, 0.3, 0.32, 0.05, 0.45], [-0.8, 0.14, 0.16, 0.05, 0.5]],
  frames: [-3.85, -2.6],
  seats: [-3.2],
  wings: [
    [[0.7, -1.0, 2.8, -0.2, 0.045], [4.0, 1.7, 2.4, -0.2, 0.035]],
    [[0.5, -2.9, 0.4, -0.12, 0.025], [1.15, -0.4, 0.6, -0.16, 0.025]],
    [[0.6, 4.8, 6.6, 0.02, 0.05], [2.25, 6.0, 6.7, 0.02, 0.04]],
  ],
  fins: [{ sec: [[-0.5, 2.0, 7.0, 0.05], [2.7, 5.5, 6.6, 0.045]], y: 0.5 }],
  nozzles: [{ x: 0.38, y: 0, z: 6.95, r: 0.32, len: 0.55, petals: 12 }],
  missiles: [{ x: 4.08, y: -0.2, z: 1.4 }],
  pitot: [-7.4, 0, 0.9],
});

/** F-16 (dài 15,1 m, sải 9,96 m): cửa hút gió dưới bụng, kính liền khối nhô cao, gờ gốc cánh hoà vào thân. */
const f16 = () => jet({
  body: [[-7.6, 0.02], [-6.8, 0.25, 0.26, 0.22], [-5.5, 0.48, 0.5, 0.42], [-4, 0.6, 0.62, 0.5, 0, 2.2], [-2.5, 0.7, 0.66, 0.55, 0, 2.4], [0, 0.85, 0.66, 0.62, 0, 2.6], [3, 0.85, 0.64, 0.6, 0, 2.5], [5.5, 0.72, 0.6, 0.55, 0, 2.2], [7.0, 0.6, 0.55, 0.55], [7.3, 0.58, 0.55, 0.55]],
  radome: 3,
  pods: [
    // cửa hút gió dưới bụng kiểu "miệng cười": rộng hơn cao, mép trên phẳng hơn, đáy cong
    { st: [[-3.4, 0.52, 0.28, 0.42, -0.86, 2.6], [-1.2, 0.52, 0.36, 0.42, -0.82, 2.8], [1.5, 0.42, 0.32, 0.32, -0.66, 2.6], [3.4, 0.15, 0.12, 0.12, -0.45]], open: true },
    { st: [[-2.2, 0.06, 0.03, 0.02, 0.5], [-1.4, 0.3, 0.26, 0.08, 0.52], [2.5, 0.32, 0.26, 0.08, 0.52], [5.6, 0.22, 0.12, 0.08, 0.5], [6.6, 0.05, 0.02, 0.02, 0.48]] },
  ],
  canopy: [[-5.3, 0.02, 0.02, 0.02, 0.45], [-4.7, 0.38, 0.46, 0.05, 0.45], [-3.7, 0.44, 0.64, 0.05, 0.45], [-2.7, 0.4, 0.56, 0.05, 0.45], [-1.8, 0.28, 0.36, 0.05, 0.46], [-1.0, 0.12, 0.14, 0.05, 0.5]],
  frames: [-2.3],
  seats: [-3.6],
  wings: [
    [[0.7, -1.2, 3.2, -0.05, 0.04], [4.75, 2.0, 2.8, -0.05, 0.035]],
    [[0.55, -4.6, 1.0, -0.06, 0.025], [1.35, -0.6, 1.0, -0.06, 0.03]],
    [[0.6, 4.6, 7.0, -0.15, 0.045], [2.9, 6.2, 7.1, -0.36, 0.04]],
  ],
  fins: [
    { sec: [[-0.5, 2.1, 7.2, 0.045], [3.85, 5.9, 6.9, 0.04]], y: 0.55 },
    { sec: [[0.2, 4.9, 6.5, 0.05], [-0.65, 5.6, 6.4, 0.05]], x: 0.55, y: -0.45, cant: -0.5, mirror: true },
  ],
  nozzles: [{ x: 0, y: 0, z: 7.25, r: 0.58, len: 0.9, petals: 16 }],
  missiles: [{ x: 4.9, y: -0.05, z: 2.2 }, { x: 3.3, y: -0.5, z: 1.3, pylon: -0.12, len: 3.6, r: 0.09 }],
  pitot: [-7.6, 0, 0.8],
});

/** Su-30MK2 / Su-35S (dài 21,9 m, sải 14,7–15,3 m): thân nâng rộng, hai động cơ cách xa, hai đuôi đứng. */
function flanker(twoSeat) {
  const canopy = twoSeat
    ? [[-8.5, 0.02, 0.02, 0.02, 0.62], [-7.7, 0.45, 0.42, 0.05, 0.62], [-6.6, 0.5, 0.6, 0.05, 0.62], [-5.1, 0.48, 0.58, 0.05, 0.62], [-4.2, 0.36, 0.4, 0.05, 0.64], [-2.4, 0.18, 0.18, 0.05, 0.7]]
    : [[-8.5, 0.02, 0.02, 0.02, 0.62], [-7.7, 0.45, 0.42, 0.05, 0.62], [-6.8, 0.5, 0.6, 0.05, 0.62], [-5.8, 0.42, 0.48, 0.05, 0.62], [-4.4, 0.24, 0.24, 0.05, 0.66]];
  return jet({
    // mũi chúc xuống và lưng gù sau buồng lái: dáng "thiên nga" đặc trưng của họ Flanker
    body: [[-10.9, 0.02, 0.02, 0.02, -0.4], [-10, 0.27, 0.27, 0.23, -0.3], [-8.5, 0.6, 0.62, 0.5, -0.12], [-6.5, 0.85, 0.82, 0.68, 0, 2.2], [-4, 0.95, 0.88, 0.62, 0, 2.4], [-2, 0.9, 0.8, 0.5, 0, 2.6], [2, 0.8, 0.55, 0.38, 0, 3], [6, 0.6, 0.42, 0.3, 0, 3], [8.5, 0.35, 0.28, 0.24], [10.3, 0.05, 0.05, 0.05]],
    radome: 3,
    pods: [{
      st: [[-4.7, 0.55, 0.42, 0.42, -0.85, 6], [-2.5, 0.6, 0.55, 0.55, -0.78, 4], [1, 0.72, 0.68, 0.68, -0.62, 2.6], [5, 0.74, 0.7, 0.7, -0.52, 2.1], [8.8, 0.66, 0.66, 0.66, -0.5, 2]],
      mirror: true, open: true, x: 1.45,
    }],
    canopy,
    frames: twoSeat ? [-7.6, -5.9, -4.4] : [-7.6, -6.0],
    seats: twoSeat ? [-6.7, -5.2] : [-6.6],
    wings: [
      [[0.3, -7.2, 8.2, -0.28, 0.03], [2.3, -3.0, 7.8, -0.3, 0.035]],
      [[2.2, -1.4, 4.8, -0.28, 0.04], [7.35, 3.3, 4.7, -0.32, 0.035]],
      [[2.0, 6.6, 9.1, -0.4, 0.04], [5.0, 8.5, 9.3, -0.42, 0.035]],
    ],
    fins: [
      { sec: [[-0.6, 3.9, 9.2, 0.045], [4.2, 7.6, 8.9, 0.04]], x: 2.15, y: 0.05, cant: 0.04, mirror: true },
      { sec: [[0.3, 6.0, 8.0, 0.05], [-1.0, 7.2, 8.0, 0.05]], x: 2.3, y: -0.6, cant: -0.15, mirror: true },
    ],
    nozzles: [{ x: 1.45, y: -0.5, z: 8.75, r: 0.62, len: 1.0, petals: 18 }],
    missiles: [{ x: 7.42, y: -0.32, z: 3.8 }, { x: 4.2, y: -0.85, z: 2.0, pylon: -0.32, len: 3.6, r: 0.1 }, { x: 5.7, y: -0.78, z: 2.9, pylon: -0.32 }],
    pitot: [-10.9, -0.4, 1.0],
    extra(P) {
      // ổ cảm biến hồng ngoại trước kính chắn gió, lệch phải
      P.glass.push(loft([[-8.75, 0.01], [-8.6, 0.12], [-8.4, 0.14], [-8.25, 0.02]], { seg: 14, sub: 2 }).translate(0.18, 0.6, 0));
    },
  });
}
const su30 = () => flanker(true);
const su35 = () => flanker(false);

/** F-22 (dài 18,9 m, sải 13,6 m): thân dẹt có gờ sắc, cánh hình thoi, hai đuôi chếch 27°, miệng phụt dẹt. */
const f22 = () => jet({
  body: chined([[-9.5, 0.02, 0.02, 0.02, 0, 1.6], [-8.5, 0.35, 0.27, 0.22, 0, 1.5], [-7, 0.75, 0.55, 0.42, 0, 1.5], [-5, 1.05, 0.7, 0.52, 0, 1.6], [-2, 1.3, 0.74, 0.56, 0, 1.8], [2, 1.6, 0.7, 0.58, 0, 2.4], [6, 1.5, 0.6, 0.52, 0, 2.6], [8.5, 1.3, 0.48, 0.42, 0, 3], [9.3, 1.25, 0.42, 0.36, 0, 3.5]], -5, 2),
  // cửa hút gió caret: miệng hình bình hành, thành ngoài nghiêng theo sườn thân, mép trên chìa ra trước
  pods: [{ st: [[-4.5, 0.5, 0.6, 0.62, -0.14, 5, 0, 7, -0.38, -0.5], [-2, 0.58, 0.66, 0.66, -0.12, 3, 0, 4, -0.18], [2, 0.6, 0.62, 0.62, -0.08, 2.2], [6, 0.52, 0.5, 0.5, -0.02, 2.5], [8, 0.3, 0.3, 0.3, 0, 2.5]], mirror: true, open: true, x: 1.35 }],
  canopy: [[-7.3, 0.02, 0.02, 0.02, 0.46], [-6.4, 0.5, 0.5, 0.05, 0.48], [-5.1, 0.6, 0.68, 0.05, 0.5], [-3.9, 0.55, 0.58, 0.05, 0.52], [-2.9, 0.34, 0.38, 0.05, 0.56], [-1.6, 0.12, 0.16, 0.05, 0.62]],
  seats: [-5.0],
  wings: [
    [[1.2, -2.6, 5.4, -0.05, 0.035], [6.8, 2.6, 3.5, -0.08, 0.03]],
    [[1.6, 6.0, 9.4, -0.05, 0.035], [5.2, 8.2, 9.1, -0.05, 0.03]],
  ],
  fins: [{ sec: [[-0.6, 4.1, 8.5, 0.04], [3.3, 6.4, 7.6, 0.035]], x: 1.85, y: 0.36, cant: 0.47, mirror: true }],
  nozzles: [{ x: 0.75, y: 0, z: 8.85, len: 0.8, flat: [0.56, 0.34] }],
});

/** V-61 Hải Lưu: tái dựng theo dáng tiêm kích đánh chặn thân dài, hai động cơ và đuôi đôi. */
const HAILUU_BODY = chined([
  [-10.8, 0.02, 0.02, 0.02, 0, 1.6], [-10.0, 0.24, 0.19, 0.16, 0, 1.7],
  [-8.4, 0.58, 0.4, 0.32, 0, 1.8], [-6.2, 0.88, 0.58, 0.46, 0, 1.9],
  [-3.2, 1.14, 0.7, 0.76, -0.02, 2.25], [-0.2, 1.14, 0.68, 0.75, -0.07, 2.45],
  [3.2, 1.05, 0.58, 0.7, -0.08, 2.7], [5.8, 0.91, 0.48, 0.42, -0.08, 3.05],
  // Sống giữa hai động cơ kéo dài và khép thành mũi nhọn đa diện sau miệng xả.
  [7.5, 0.66, 0.34, 0.25, -0.04, 3.15], [8.55, 0.54, 0.27, 0.2, -0.05, 3.1],
  [9.45, 0.38, 0.2, 0.15, -0.035, 3.1], [10.1, 0.23, 0.13, 0.095, -0.02, 3.0],
  [10.7, 0.09, 0.06, 0.045, -0.01, 2.8], [11.1, 0.008, 0.008, 0.008, 0, 2.5],
], -6.3, 6.6);
const HAILUU_ENGINE_X = 1.04;
const HAILUU_ENGINES = [[
  [-4.8, 0.37, 0.35, 0.35, -0.35, 3.3], [-3.8, 0.5, 0.44, 0.44, -0.36, 3.5],
  [-1.5, 0.56, 0.5, 0.52, -0.38, 3.7], [3.8, 0.57, 0.51, 0.52, -0.38, 3.7],
  [6.6, 0.58, 0.46, 0.45, -0.36, 3.8], [7.8, 0.59, 0.4, 0.39, -0.35, 3.0],
  [8.55, 0.55, 0.38, 0.38, -0.35, 3.2],
]];
const HAILUU_WINGS = [[
  [0.62, -5.3, 1.1, -0.1, 0.055], [1.8, -4.15, 2.2, -0.13, 0.052],
  [3.0, -2.15, 3.45, -0.17, 0.048], [4.3, 0.05, 4.95, -0.22, 0.043],
  [5.25, 1.45, 5.75, -0.27, 0.037], [5.9, 2.4, 5.65, -0.29, 0.032],
]];
const HAILUU_TAIL = [
  [0.22, 7.02, 8.42, 0.06, 0.078], [0.62, 7.16, 8.6, 0.045, 0.067],
  [1.08, 7.48, 8.82, 0.01, 0.056], [1.46, 7.94, 9.02, -0.025, 0.042],
  [1.7, 8.44, 9.04, -0.045, 0.03], [1.8, 8.78, 8.94, -0.055, 0.018],
  [1.86, 9.02, 9.04, -0.06, 0.006],
];
const HAILUU_FIN = [
  [-0.3, 5.85, 8.05, 0.056], [1.12, 6.4, 8.76, 0.044],
  [1.4, 6.9, 8.94, 0.03], [1.62, 7.56, 9.02, 0.021],
  [1.8, 8.34, 8.96, 0.011], [1.86, 8.9, 8.91, 0.004],
];

const hailuu = () => jet({
  body: HAILUU_BODY,
  pods: [{ st: HAILUU_ENGINES[0], mirror: true, open: true, capEnd: false, x: HAILUU_ENGINE_X, seg: 16, mat: 'paint' }],
  canopy: [[-8.55, 0.02, 0.02, 0.02, 0.48], [-7.8, 0.31, 0.32, 0.035, 0.49], [-6.7, 0.42, 0.48, 0.04, 0.52], [-5.35, 0.39, 0.45, 0.04, 0.55], [-4.35, 0.2, 0.23, 0.03, 0.57]],
  frames: [-7.8, -5.35], seats: [-6.3],
  wings: [...HAILUU_WINGS, HAILUU_TAIL],
  fins: [{ sec: HAILUU_FIN, x: HAILUU_ENGINE_X + 0.08, y: 0.46, cant: 0.32, mirror: true }],
  nozzles: [{ x: HAILUU_ENGINE_X, y: -0.35, z: 8.55, len: 1.1, poly: [0.52, 0.38], integrated: true }],
  missiles: [
    { x: 3.45, y: -0.52, z: 1.8, pylon: -0.16, len: 2.8, r: 0.075 },
    { x: 4.55, y: -0.48, z: 2.7, pylon: -0.22, len: 2.5, r: 0.07 },
  ],
  sensors: [{ kind: 'chin', z: -8.8 }],
  extra(P) {
    const mirrored = (geo) => {
      if (!geo.index) geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
      return mirrorX(geo);
    };
    const top = (st, x, z, lift = 0.04) => {
      const [, w, ht, , y = 0, n = 2] = sectionAt(st, z);
      const q = Math.sqrt(Math.max(0.02, 1 - (x / w) ** 2));
      return new THREE.Vector3(x, y + ht * Math.pow(q, 2 / n) + lift, z);
    };
    const facet = (pts) => {
      const center = pts.reduce((v, p) => v.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
      const pos = [];
      for (let i = 0; i < pts.length; i++) pos.push(center.x, center.y, center.z, pts[i].x, pts[i].y, pts[i].z, pts[(i + 1) % pts.length].x, pts[(i + 1) % pts.length].y, pts[(i + 1) % pts.length].z);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    };
    const wingTop = (x, u, lift = 0.055) => {
      const w = HAILUU_WINGS[0];
      let i = 0;
      while (i < w.length - 2 && x > w[i + 1][0]) i++;
      const a = w[i], b = w[i + 1];
      const t = THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
      const L = (k) => a[k] + (b[k] - a[k]) * t;
      const chord = L(2) - L(1);
      return new THREE.Vector3(x, L(3) + naca(u, L(4)) * chord + lift, L(1) + u * chord);
    };
    // Hai khoang vũ khí âm bụng, nắp vát theo trục thân.
    const belly = (x, z) => {
      const [, w, , h, y = 0, n = 2] = sectionAt(HAILUU_BODY, z);
      return y - h * Math.pow(Math.sqrt(Math.max(0.02, 1 - (x / w) ** 2)), 2 / n) - 0.008;
    };
    for (const sx of [-1, 1]) {
      const bay = [[0.28, -1.45], [0.74, -0.88], [0.78, 2.95], [0.5, 3.75], [0.3, 3.1], [0.28, -1.45]];
      P.dark.push(ribbon(bay.map(([x, z]) => new THREE.Vector3(sx * x, belly(x, z), z)), -1, 0.028));

      if (sx > 0) {
      // Viền titan mảnh quanh cửa hút, gioăng tối bên trong và đầu bu lông đều quanh miệng.
      const [iz, iw, iht, ihb, iy = -0.35, inx = 3.3] = HAILUU_ENGINES[0][0];
      const lip = loft([
        [iz - 0.065, iw * 1.005, iht * 1.005, ihb * 1.005, iy, inx],
        [iz - 0.018, iw * 1.075, iht * 1.075, ihb * 1.075, iy, inx],
        [iz + 0.045, iw * 1.015, iht * 1.015, ihb * 1.015, iy, inx],
      ], { seg: 40, sub: 1, capStart: false, capEnd: false }).translate(HAILUU_ENGINE_X, 0, 0);
      P.armor.push(lip, mirrorX(lip));
      const gasket = loft([
        [iz + 0.048, iw * 0.99, iht * 0.99, ihb * 0.99, iy, inx],
        [iz + 0.075, iw * 0.99, iht * 0.99, ihb * 0.99, iy, inx],
      ], { seg: 40, sub: 1, capStart: false, capEnd: false }).translate(HAILUU_ENGINE_X, 0, 0);
      P.dark.push(gasket, mirrorX(gasket));
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const bx = Math.sign(c) * Math.pow(Math.abs(c), 2 / inx) * iw * 1.045;
        const by = iy + Math.sign(s) * Math.pow(Math.abs(s), 2 / inx) * iht * 1.045;
        const bolt = new THREE.CylinderGeometry(0.018, 0.018, 0.016, 6).rotateX(Math.PI / 2).translate(HAILUU_ENGINE_X + bx, by, iz - 0.02);
        P.armor.push(bolt, mirrorX(bolt));
      }

      // Tấm giáp gốc cánh lớn, chia cánh xuôi thành các lớp khí động học rõ ràng.
      for (const panel of [
        [[2.0, 0.12], [2.25, 0.78], [3.2, 0.68], [3.55, 0.18]],
        [[3.7, 0.14], [4.0, 0.7], [5.15, 0.58], [5.55, 0.2]],
      ]) {
        const edge = panel.map(([x, u]) => wingTop(x, u, 0.065));
        const g = new THREE.BufferGeometry();
        const c = edge.reduce((v, p) => v.add(p), new THREE.Vector3()).multiplyScalar(1 / edge.length);
        const pos = [];
        for (let i = 0; i < edge.length; i++) pos.push(c.x, c.y, c.z, edge[i].x, edge[i].y, edge[i].z, edge[(i + 1) % edge.length].x, edge[(i + 1) % edge.length].y, edge[(i + 1) % edge.length].z);
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        P.armor.push(g, mirrored(g));
        const seam = ribbon(edge.slice(0, 3), 1, 0.03);
        P.energy.push(seam, mirrored(seam));
      }
      // Đường ghép tấm mảnh trên cánh và đuôi, nằm trước bản lề để không trôi khi cánh lái chuyển động.
      for (const u of [0.22, 0.56]) {
        const pts = [];
        for (let i = 0; i <= 10; i++) pts.push(wingTop(1.35 + i * 0.39, u, 0.012));
        const seam = ribbon(pts, 1, 0.012);
        P.seam.push(seam, mirrored(seam));
      }
      for (const x of [2.55, 4.45]) {
        const pts = [];
        for (let i = 0; i <= 6; i++) pts.push(wingTop(x, 0.18 + i * 0.07, 0.012));
        const seam = ribbon(pts, 1, 0.012);
        P.seam.push(seam, mirrored(seam));
      }
      // Chốt lục giác nhỏ trên các mảng giáp vai, chỉ nằm ở phần cánh cố định.
      for (const [x, u] of [[2.2, 0.3], [2.8, 0.34], [3.95, 0.28], [4.65, 0.32]]) {
        const p = wingTop(x, u, 0.073);
        P.armor.push(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 6).translate(p.x, p.y, p.z));
        const m = wingTop(-x, u, 0.073);
        P.armor.push(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 6).translate(m.x, m.y, m.z));
      }
      }

      // Giáp nóc hai động cơ, khe làm mát và dải dẫn sáng kéo thẳng vào vòi phụt.
      const engine = HAILUU_ENGINES[0];
      for (const z of [4.45, 4.7, 4.95, 5.2]) {
        const [, , h, , y = -0.35] = sectionAt(engine, z);
        P.dark.push(new THREE.BoxGeometry(0.34, 0.016, 0.045).translate(sx * HAILUU_ENGINE_X, y + h + 0.012, z));
      }
      const flow = [];
      for (let i = 0; i <= 10; i++) {
        const z = 5.65 + i * 0.27;
        const [, , h, , y = -0.35] = sectionAt(engine, z);
        flow.push(new THREE.Vector3(sx * HAILUU_ENGINE_X, y + h + 0.022, z));
      }
      P.energy.push(ribbon(flow, 1, 0.035));
      if (sx > 0) {
      // Nắp giáp trên vai thân, hai lớp lớn thay cho các mảng nhỏ rời rạc.
      for (const [x0, z0, x1, z1] of [[0.35, -3.8, 0.86, -1.0], [0.38, -0.45, 0.82, 2.35]]) {
        const pts = [[x0, z0], [x1, z0 + 0.65], [x1 - 0.08, z1 - 0.7], [x0 + 0.04, z1]].map(([x, z]) => top(HAILUU_BODY, x, z, 0.045));
        const g = new THREE.BufferGeometry();
        const c = pts.reduce((v, p) => v.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length), pos = [];
        for (let i = 0; i < pts.length; i++) pos.push(c.x, c.y, c.z, pts[i].x, pts[i].y, pts[i].z, pts[(i + 1) % pts.length].x, pts[(i + 1) % pts.length].y, pts[(i + 1) % pts.length].z);
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        P.armor.push(g, mirrored(g));
      }
      }
    }
    // Giáp gò má mũi: hai mặt vát tách khỏi vòm kính, nhấn dáng đầu nhọn nhiều mặt.
    const cheek = [[0.43, -8.32], [0.57, -7.72], [0.68, -6.55], [0.56, -6.86]];
    const cheekPlate = facet(cheek.map(([x, z]) => top(HAILUU_BODY, x, z, 0.045)));
    P.armor.push(cheekPlate, mirrored(cheekPlate));
    const cheekEdge = cheek.slice(0, 3).map(([x, z]) => top(HAILUU_BODY, x, z, 0.058));
    P.seam.push(ribbon(cheekEdge, 1, 0.012), mirrored(ribbon(cheekEdge, -1, 0.012)));

    // Sống lưng sau: hai đường ghép tấm chạy thẳng về chóp đuôi, cùng cụm khe thoát nhiệt nhỏ.
    for (const sx of [-1, 1]) {
      const rail = [];
      for (let i = 0; i <= 12; i++) {
        const z = 5.85 + i * 0.29;
        rail.push(top(HAILUU_BODY, sx * 0.19, z, 0.018));
      }
      P.seam.push(ribbon(rail, 1, 0.016));
    }
    for (const z of [5.85, 6.08, 6.31, 6.54]) {
      const p = top(HAILUU_BODY, 0, z, 0.02);
      P.dark.push(new THREE.BoxGeometry(0.27, 0.018, 0.035).translate(0, p.y, z));
    }

    // Ốp giáp đa diện trên hai đuôi đứng, có mép vát và đường gân chạy theo góc nghiêng.
    const finCant = 0.32;
    const finPoint = (h, u, lift = 0.018) => {
      const [, le, te, thick] = sectionAt(HAILUU_FIN, h);
      const chord = te - le;
      const offset = naca(u, thick) * chord + lift;
      return new THREE.Vector3(
        HAILUU_ENGINE_X + 0.08 + h * Math.sin(finCant) + offset * Math.cos(finCant),
        0.46 + h * Math.cos(finCant) - offset * Math.sin(finCant),
        le + u * chord,
      );
    };
    for (const panel of [
      [[0.35, 0.18], [1.3, 0.13], [1.62, 0.31], [0.82, 0.42]],
      [[0.38, 0.57], [0.92, 0.48], [1.28, 0.61], [0.68, 0.76]],
    ]) {
      const g = facet(panel.map(([h, u]) => finPoint(h, u)));
      P.armor.push(g, mirrored(g));
    }
    const finRidge = [];
    for (let i = 0; i <= 8; i++) finRidge.push(finPoint(0.38 + i * 0.15, 0.47, 0.027));
    const ridge = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(finRidge), 18, 0.012, 5, false);
    P.frame.push(ridge, mirrored(ridge));

    // Cảm biến hồng ngoại trên sống lưng và hai cửa quang học ở má mũi.
    P.glass.push(loft([[-1.2, 0.014, 0.018, 0.018, 0.68], [-0.8, 0.08, 0.025, 0.025, 0.71], [0.55, 0.09, 0.025, 0.025, 0.69], [1.15, 0.012, 0.014, 0.014, 0.65]], { seg: 18, sub: 2 }));
    for (const sx of [-1, 1]) {
      const lens = loft([[-8.4, 0.02, 0.025, 0.025, 0.14], [-8.1, 0.09, 0.03, 0.03, 0.16], [-7.75, 0.08, 0.03, 0.03, 0.16], [-7.5, 0.015, 0.02, 0.02, 0.14]], { seg: 16, sub: 2 });
      P.glass.push(lens.translate(sx * 0.68, 0, 0));
    }
  },
});

/** F-35A (dài 15,7 m, sải 10,7 m): thân bầu, một động cơ, cửa hút gió hai bên có gờ DSI, hai đuôi chếch. */
const F35 = {
  // thân liền khối rộng và rất dày (~2 m từ bụng lên lưng: khoang vũ khí dưới bụng, quạt nâng / nhiên liệu trên lưng; nhiều thể tích trong cho khoang vũ khí, nhiên liệu): sau cửa hút gió thân phình ra
  // ôm trọn hai ống hút gió thành "vai" rộng, lưng phẳng
  body: chined([[-7.8, 0.02, 0.02, 0.02, 0, 1.8], [-7, 0.3, 0.25, 0.2, 0, 1.7], [-5.5, 0.74, 0.56, 0.46, 0, 1.8], [-4, 1.02, 0.74, 0.62, 0, 2.1], [-2.3, 1.52, 0.96, 0.8, 0, 2.5], [0, 1.76, 1.06, 0.88, 0, 2.7], [3.5, 1.68, 1.02, 0.84, 0, 2.7], [6, 1.2, 0.8, 0.7, 0, 2.3], [7.3, 0.7, 0.62, 0.62], [7.6, 0.64, 0.6, 0.6]], -4, 3),
  // cửa hút gió không vách ngăn (DSI): thành trong phẳng ôm u lồi trên thân, mép ngoài nghiêng, miệng vát xiên
  pods: [{ st: [[-3.9, 0.42, 0.45, 0.45, 0, 3, 0, 5, -0.3, -0.42], [-1.5, 0.5, 0.52, 0.52, 0, 2.2, 0, 3, -0.12], [1.5, 0.42, 0.45, 0.45, 0, 2], [3.5, 0.15, 0.2, 0.2, 0.05]], mirror: true, open: true, x: 1.2 }],
  canopy: [[-6.0, 0.02, 0.02, 0.02, 0.5], [-5.3, 0.42, 0.46, 0.05, 0.5], [-4.3, 0.48, 0.6, 0.05, 0.5], [-3.1, 0.42, 0.52, 0.05, 0.5], [-2.2, 0.25, 0.26, 0.05, 0.52], [-1.0, 0.1, 0.1, 0.05, 0.56]],
  frames: [-5.25],
  seats: [-4.2],
  wings: [
    [[1.2, -1.8, 4.0, -0.05, 0.035], [5.35, 1.6, 2.7, -0.06, 0.03]],
    [[1.0, 5.0, 7.6, -0.05, 0.035], [3.4, 6.5, 7.5, -0.05, 0.03]],
  ],
  fins: [{ sec: [[-0.6, 3.0, 6.9, 0.04], [2.7, 5.3, 6.4, 0.035]], x: 1.15, y: 0.42, cant: 0.42, mirror: true }],
  // cửa sổ nhắm quang điện tử (EOTS) dưới cằm
  sensors: [{ kind: 'chin', z: -5.6 }],
};
const f35 = () => jet({ ...F35, nozzles: [{ x: 0, y: 0, z: 7.5, r: 0.62, len: 0.9, petals: 16 }] });
/** F-35B: cùng khung F-35A nhưng miệng phụt xoay và các cửa quạt nâng là phần động, dựng riêng trong stovlRig(). */
const f35b = () => jet(F35);

/** Su-57 (dài 20,1 m, sải 14,1 m): thân dẹt rộng, hai động cơ cách xa, gờ gốc cánh di động, đuôi nhỏ chếch. */
const su57 = () => jet({
  body: chined([[-10, 0.02, 0.02, 0.02, 0, 1.8], [-9, 0.35, 0.3, 0.25, 0, 1.8], [-7.5, 0.7, 0.55, 0.45, 0, 1.8], [-5.5, 0.9, 0.6, 0.5, 0, 2], [-3, 0.9, 0.55, 0.45, 0, 2.2], [1, 0.8, 0.45, 0.35, 0, 2.5], [5, 0.6, 0.38, 0.3, 0, 2.6], [8.5, 0.35, 0.25, 0.22], [9.9, 0.05, 0.05, 0.05]], -6, 1),
  // cửa hút gió hình hộp dưới gờ gốc cánh, chuyển dần sang tròn ở khoang động cơ
  pods: [{ st: [[-3.9, 0.58, 0.46, 0.5, -0.66, 7], [-2.2, 0.62, 0.52, 0.56, -0.6, 5], [-0.5, 0.66, 0.58, 0.6, -0.54, 3.2], [4.5, 0.68, 0.62, 0.62, -0.46, 2.2], [8.8, 0.6, 0.6, 0.6, -0.45, 2]], mirror: true, open: true, x: 1.6, seg: 36 }],
  canopy: [[-7.7, 0.02, 0.02, 0.02, 0.48], [-7.0, 0.42, 0.44, 0.05, 0.48], [-6.0, 0.48, 0.6, 0.05, 0.48], [-4.8, 0.42, 0.5, 0.05, 0.48], [-3.6, 0.2, 0.22, 0.05, 0.5]],
  frames: [-6.95],
  seats: [-5.9],
  wings: [
    [[0.3, -6.9, 8.0, -0.28, 0.028], [2.7, -3.6, 7.8, -0.3, 0.03]],
    [[2.4, -5.6, -3.4, -0.24, 0.035], [3.7, -4.2, -3.5, -0.24, 0.03]],
    [[2.6, -2.2, 4.6, -0.24, 0.035], [7.0, 2.8, 4.0, -0.28, 0.03]],
    [[2.2, 6.2, 9.4, -0.38, 0.035], [5.6, 8.6, 9.3, -0.4, 0.03]],
  ],
  fins: [{ sec: [[-0.6, 4.8, 9.0, 0.04], [2.8, 7.4, 8.4, 0.035]], x: 2.0, y: 0.05, cant: 0.45, mirror: true }],
  nozzles: [{ x: 1.6, y: -0.45, z: 8.7, r: 0.58, len: 0.9, petals: 18 }],
  pitot: [-10, 0, 0.7],
  // ổ hồng ngoại hình cầu trước kính, lệch phải
  sensors: [{ kind: 'ball', x: 0.16, y: 0.45, z: -7.95, r: 0.13 }],
});

/** Rafale (dài 15,3 m, sải 10,9 m): cánh tam giác, cánh mũi sát buồng lái, hai động cơ sát nhau, một đuôi đứng. */
const rafale = () => jet({
  body: [[-7.6, 0.02], [-6.8, 0.25, 0.25, 0.2], [-5.5, 0.48, 0.5, 0.4], [-4, 0.62, 0.62, 0.5, 0, 2.2], [-2, 0.72, 0.64, 0.55, 0, 2.4], [1, 0.9, 0.64, 0.55, 0, 2.6], [4.5, 0.92, 0.6, 0.52, 0, 2.6], [6.8, 0.8, 0.48, 0.45, 0, 2.4], [7.2, 0.78, 0.46, 0.44, 0, 2.4]],
  radome: 3,
  pods: [{ st: [[-2.7, 0.36, 0.4, 0.4, -0.55, 2.2], [-0.2, 0.42, 0.45, 0.45, -0.5, 2.4], [2.8, 0.34, 0.35, 0.35, -0.35, 2.2], [4.2, 0.1, 0.1, 0.1, -0.2]], mirror: true, open: true, x: 0.85 }],
  canopy: [[-5.4, 0.02, 0.02, 0.02, 0.46], [-4.8, 0.38, 0.4, 0.05, 0.46], [-3.9, 0.42, 0.55, 0.05, 0.46], [-2.9, 0.36, 0.46, 0.05, 0.46], [-1.9, 0.18, 0.2, 0.05, 0.48]],
  frames: [-4.75],
  seats: [-3.8],
  wings: [
    [[0.6, -3.9, -2.0, 0.15, 0.04], [2.6, -2.7, -2.1, 0.17, 0.035]],
    [[0.8, -1.5, 5.4, -0.15, 0.04], [5.4, 3.6, 4.2, -0.18, 0.03]],
  ],
  fins: [{ sec: [[-0.5, 2.2, 7.0, 0.045], [3.4, 5.6, 6.4, 0.04]], y: 0.48 }],
  nozzles: [{ x: 0.5, y: 0, z: 7.1, r: 0.4, len: 0.55, petals: 14 }],
  missiles: [{ x: 5.48, y: -0.18, z: 3.0 }, { x: 3.4, y: -0.62, z: 2.0, pylon: -0.2 }],
  pitot: [-7.6, 0, 0.7],
  // ống tiếp dầu cố định phía phải trước kính chắn gió
  sensors: [{ kind: 'probe', at: [0.3, 0.52, -4.9, -6.7] }],
});

/** UAV của phe địch hư cấu: thân thon, cánh thẳng dài, đuôi chữ V, cánh quạt đẩy. */
const drone = () =>
  jet({
    body: [[-4.2, 0.05], [-3.8, 0.35, 0.4, 0.33], [-3, 0.5, 0.55, 0.45], [-1, 0.55, 0.55, 0.48], [1.5, 0.45, 0.42, 0.38], [3.2, 0.2, 0.2, 0.18], [3.7, 0.1, 0.1, 0.1]],
    radome: 3,
    wings: [[[0.3, -0.6, 0.9, 0.35, 0.12], [7.5, 0.1, 0.7, 0.4, 0.1]]],
    fins: [
      { sec: [[-0.15, 2.3, 3.65, 0.08], [1.6, 3.2, 3.65, 0.07]], y: 0.1, cant: 0.75, mirror: true },
      { sec: [[0.1, 2.6, 3.5, 0.08], [-0.6, 3.1, 3.5, 0.07]], y: -0.12 },
    ],
  });

/** Oanh tạc cơ của phe địch hư cấu (không mô phỏng loại có thật): thân dài, cánh xuôi cao, bốn động cơ treo. */
const bomber = () => jet({
  body: [[-15, 0.05], [-14, 0.6], [-12, 1.2, 1.3, 1.1], [-9, 1.55, 1.6, 1.4], [0, 1.6, 1.6, 1.45], [8, 1.4, 1.3, 1.2], [12, 0.9, 0.9, 0.7, 0.3], [15, 0.35, 0.3, 0.25, 0.6]],
  radome: 3,
  pods: [
    { st: [[-3.6, 0.5, 0.5, 0.5, -0.35], [-2.5, 0.58, 0.58, 0.58, -0.35], [0.4, 0.55, 0.55, 0.55, -0.35], [1.5, 0.44, 0.44, 0.44, -0.35]], mirror: true, open: true, x: 5.5 },
    { st: [[-1.3, 0.5, 0.5, 0.5, 0.05], [-0.2, 0.58, 0.58, 0.58, 0.05], [2.7, 0.55, 0.55, 0.55, 0.05], [3.8, 0.44, 0.44, 0.44, 0.05]], mirror: true, open: true, x: 10 },
  ],
  // buồng lái bậc nhô trên lưng mũi: dải kính nhiều ô nhìn rõ từ trước và bên
  canopy: [[-13.3, 0.02, 0.02, 0.02, 1.0], [-12.6, 0.8, 0.42, 0.3, 1.05], [-11.6, 0.98, 0.56, 0.3, 1.12], [-10.4, 0.9, 0.46, 0.3, 1.2], [-9.4, 0.4, 0.2, 0.3, 1.3]],
  frames: [-12.55, -12.0, -11.3, -10.6],
  wings: [
    [[1.4, -3.5, 3.5, 0.75, 0.07], [17, 4.6, 6.9, 1.5, 0.05]],
    [[0.5, 10.6, 14.6, 1.1, 0.06], [6.6, 13.6, 15.1, 1.25, 0.05]],
  ],
  fins: [{ sec: [[-0.8, 8.2, 14.8, 0.07], [6.2, 12.6, 15.3, 0.06]], y: 0.85 }],
  nozzles: [{ x: 5.5, y: -0.35, z: 1.5, r: 0.44, len: 0.5, petals: 0 }, { x: 10, y: 0.05, z: 3.8, r: 0.44, len: 0.5, petals: 0 }],
  extra(P) {
    // giá treo nối hai cặp động cơ lên mặt dưới cánh (trước đây treo lơ lửng), ăng-ten lưng và bụng, nón đuôi
    for (const [x, y, h, z0, z1] of [[5.5, 0.05, 0.95, -1.9, 0.6], [10, 0.45, 0.75, 0.9, 3.0]]) {
      const py = fin([[0, z0, z1, 0.09], [h, z0 + 0.5, z1 + 0.3, 0.09]], { x, y });
      P.paint.push(py, mirrorX(py));
    }
    P.paint.push(fin([[0, -6.2, -4.8, 0.08], [0.9, -5.6, -4.9, 0.06]], { y: 1.55 }));
    P.paint.push(fin([[0, 3.2, 4.4, 0.08], [-0.7, 3.8, 4.4, 0.06]], { y: -1.4 }));
    P.radome.push(loft([[14.6, 0.32, 0.3, 0.25, 0.6], [15.6, 0.22, 0.2, 0.18, 0.62], [16.2, 0.02, 0.02, 0.02, 0.64]], { seg: 16, sub: 2 }));
  }
});

/** Máy bay cảnh báo sớm của phe địch hư cấu: thân chở khách, cánh xuôi thấp, bốn động cơ, đĩa radar trên lưng. */
const awacs = () => jet({
  body: [[-20, 0.1], [-19, 1.0, 1.0, 0.9], [-17, 1.9, 2.0, 1.8], [-13, 2.3, 2.4, 2.2], [8, 2.3, 2.4, 2.2], [14, 1.6, 1.8, 1.4, 0.5], [19, 0.5, 0.6, 0.4, 1.3], [20, 0.2, 0.2, 0.2, 1.5]],
  radome: 3,
  canopy: [[-18.4, 0.02, 0.02, 0.02, 0.9], [-17.8, 1.1, 0.55, 0.05, 0.95], [-16.9, 1.45, 0.62, 0.05, 1.05], [-16.2, 0.5, 0.25, 0.05, 1.25]],
  frames: [-17.3],
  wings: [
    [[2.2, -4, 4, -1.2, 0.07], [22, 5.5, 8.2, 0.3, 0.05]],
    [[0.6, 14, 18.6, 0.8, 0.06], [8, 17.3, 19.6, 1.0, 0.05]],
  ],
  fins: [{ sec: [[-0.8, 12, 19.6, 0.07], [9, 17.2, 20.2, 0.06]], y: 1.8 }],
  pods: [
    { st: [[-5.6, 0.75, 0.75, 0.75, -1.9], [-4.5, 0.85, 0.85, 0.85, -1.9], [-1, 0.8, 0.8, 0.8, -1.9], [0.3, 0.6, 0.6, 0.6, -1.9]], mirror: true, open: true, x: 7 },
    { st: [[-3.3, 0.7, 0.7, 0.7, -1.4], [-2.3, 0.8, 0.8, 0.8, -1.4], [1.2, 0.75, 0.75, 0.75, -1.4], [2.4, 0.55, 0.55, 0.55, -1.4]], mirror: true, open: true, x: 12.5 },
  ],
  nozzles: [{ x: 7, y: -1.9, z: 0.3, r: 0.55, len: 0.4, petals: 0 }, { x: 12.5, y: -1.4, z: 2.4, r: 0.5, len: 0.4, petals: 0 }],
  extra(P) {
    // đĩa radar 10 m trên hai trụ chéo
    P.radome.push(loft([[-5, 0.1, 0.2, 0.2], [-4.2, 3.2, 0.5, 0.45, 0, 2], [0, 5, 0.65, 0.6, 0, 2], [4.2, 3.2, 0.5, 0.45, 0, 2], [5, 0.1, 0.2, 0.2]], { seg: 40, sub: 2 }).rotateY(Math.PI / 2).translate(0, 5.3, 6));
    for (const sx of [-1, 1]) P.paint.push(fin([[0, 5, 7.2, 0.16], [2.9, 5.4, 6.8, 0.14]], { x: sx * 0.9, y: 2.2, cant: -sx * 0.25 }));
  },
});

/** JAS 39 Gripen (dài 14,1 m, sải 8,4 m): nhỏ, cửa hút gió hai bên, cánh mũi sát cửa hút gió, cánh tam giác. */
const gripen = () => jet({
  body: [[-7.05, 0.02], [-6.3, 0.22, 0.22, 0.18], [-5.0, 0.42, 0.44, 0.36], [-3.6, 0.55, 0.56, 0.46, 0, 2.2], [-1.5, 0.62, 0.58, 0.5, 0, 2.4], [1.5, 0.66, 0.56, 0.5, 0, 2.5], [4.5, 0.6, 0.5, 0.46, 0, 2.3], [6.4, 0.5, 0.46, 0.44], [6.75, 0.48, 0.45, 0.44]],
  radome: 3,
  pods: [{ st: [[-2.6, 0.3, 0.38, 0.38, -0.05, 2.6], [-0.6, 0.36, 0.42, 0.42, -0.05, 2.4], [2.4, 0.26, 0.3, 0.3, 0, 2.2], [3.8, 0.06, 0.08, 0.08, 0.05]], mirror: true, open: true, x: 0.72 }],
  canopy: [[-4.9, 0.02, 0.02, 0.02, 0.42], [-4.4, 0.34, 0.38, 0.05, 0.42], [-3.6, 0.38, 0.5, 0.05, 0.42], [-2.7, 0.33, 0.42, 0.05, 0.42], [-1.6, 0.14, 0.16, 0.05, 0.46]],
  frames: [-4.35],
  seats: [-3.5],
  wings: [
    [[0.9, -2.3, -0.7, 0.32, 0.035], [2.6, -1.3, -0.65, 0.34, 0.03]],
    [[0.6, -0.8, 4.6, -0.12, 0.04], [4.2, 3.0, 3.85, -0.14, 0.03]],
  ],
  fins: [{ sec: [[-0.5, 1.8, 6.5, 0.045], [2.6, 4.9, 6.1, 0.04]], y: 0.45 }],
  nozzles: [{ x: 0, y: 0, z: 6.7, r: 0.42, len: 0.55, petals: 14 }],
  missiles: [{ x: 4.28, y: -0.14, z: 3.0 }, { x: 2.6, y: -0.55, z: 2.0, pylon: -0.12 }],
  pitot: [-7.05, 0, 0.6],
});

/** J-10C (dài 16,9 m kể cả ống pitot, sải 9,75 m): cửa hút gió DSI dưới bụng, cánh mũi sau buồng lái, cánh tam giác, hai vây bụng. */
const j10c = () => jet({
  body: [[-7.7, 0.02], [-6.9, 0.25, 0.26, 0.22], [-5.6, 0.48, 0.5, 0.42], [-4.1, 0.6, 0.62, 0.5, 0, 2.2], [-2.5, 0.68, 0.64, 0.52, 0, 2.4], [0.5, 0.78, 0.62, 0.55, 0, 2.5], [4, 0.74, 0.58, 0.55, 0, 2.3], [6.6, 0.62, 0.55, 0.55], [7.15, 0.6, 0.55, 0.55]],
  radome: 3,
  // cửa hút gió bụng kiểu DSI: không vách ngăn, u lồi trên thân ngay trước miệng, mép dưới vát nhô ra trước
  pods: [{ st: [[-3.1, 0.6, 0.4, 0.42, -0.9, 3, 0, 3, 0, 0.5], [-1.6, 0.62, 0.46, 0.45, -0.84, 2.6], [1.5, 0.5, 0.38, 0.38, -0.66, 2.4], [3.6, 0.18, 0.14, 0.14, -0.45]], open: true }],
  canopy: [[-5.4, 0.02, 0.02, 0.02, 0.45], [-4.8, 0.38, 0.44, 0.05, 0.45], [-3.9, 0.43, 0.6, 0.05, 0.45], [-2.9, 0.38, 0.5, 0.05, 0.45], [-1.6, 0.14, 0.16, 0.05, 0.5]],
  frames: [-4.75],
  seats: [-3.8],
  wings: [
    [[0.6, -2.3, -0.9, -0.05, 0.035], [2.55, -1.3, -0.8, 0.05, 0.03]],
    [[0.6, -0.2, 5.2, -0.15, 0.04], [4.87, 3.7, 4.6, -0.18, 0.03]],
  ],
  fins: [
    { sec: [[-0.5, 2.0, 7.1, 0.045], [3.2, 5.4, 6.7, 0.04]], y: 0.5 },
    { sec: [[0.2, 4.6, 6.4, 0.05], [-0.6, 5.4, 6.3, 0.05]], x: 0.5, y: -0.45, cant: -0.45, mirror: true },
  ],
  nozzles: [{ x: 0, y: 0, z: 7.1, r: 0.56, len: 0.85, petals: 16 }],
  missiles: [{ x: 3.4, y: -0.3, z: 2.4, pylon: -0.17 }, { x: 2.2, y: -0.45, z: 1.6, pylon: -0.16, len: 3.6, r: 0.09 }],
  sensors: [{ kind: 'ball', x: 0.15, y: 0.48, z: -5.55, r: 0.1 }],
  extra(P) {
    P.paint.push(loft([[-4.1, 0.02, 0.02, 0.02, -0.46], [-3.6, 0.3, 0.02, 0.12, -0.46], [-3.0, 0.42, 0.02, 0.06, -0.48], [-2.6, 0.4, 0.02, 0.02, -0.48]], { seg: 20, sub: 2 }));
  },
  pitot: [-7.7, 0, 0.9],
});

/** MiG-29 (dài 17,4 m, sải 11,4 m): hai động cơ cách xa dưới thân, gờ gốc cánh lớn, hai đuôi đứng hơi chếch. */
const mig29 = () => jet({
  body: [[-8.7, 0.02, 0.02, 0.02, -0.32], [-7.9, 0.25, 0.25, 0.21, -0.24], [-6.6, 0.5, 0.52, 0.42, -0.1], [-5.0, 0.7, 0.68, 0.55, 0, 2.2], [-3, 0.8, 0.72, 0.5, 0, 2.4], [-1, 0.78, 0.66, 0.42, 0, 2.6], [2, 0.68, 0.45, 0.32, 0, 3], [5.5, 0.48, 0.34, 0.26, 0, 3], [7.6, 0.28, 0.22, 0.2], [8.4, 0.05, 0.05, 0.05]],
  radome: 3,
  pods: [{
    st: [[-3.4, 0.45, 0.38, 0.38, -0.78, 5], [-1.8, 0.5, 0.48, 0.48, -0.72, 3.5], [1, 0.58, 0.56, 0.56, -0.58, 2.5], [4.5, 0.58, 0.56, 0.56, -0.48, 2.1], [7.7, 0.52, 0.52, 0.52, -0.45, 2]],
    mirror: true, open: true, x: 1.15,
  }],
  canopy: [[-6.8, 0.02, 0.02, 0.02, 0.55], [-6.1, 0.4, 0.4, 0.05, 0.55], [-5.3, 0.45, 0.55, 0.05, 0.55], [-4.4, 0.38, 0.45, 0.05, 0.55], [-3.2, 0.2, 0.22, 0.05, 0.6]],
  frames: [-6.05, -4.6],
  seats: [-5.2],
  wings: [
    [[0.3, -5.6, 6.6, -0.25, 0.03], [1.9, -2.2, 6.3, -0.27, 0.035]],
    [[1.8, -0.6, 4.4, -0.25, 0.04], [5.68, 3.0, 4.3, -0.3, 0.035]],
    [[1.7, 5.7, 7.9, -0.38, 0.04], [3.9, 7.3, 8.0, -0.4, 0.035]],
  ],
  fins: [{ sec: [[-0.5, 3.6, 7.9, 0.045], [3.4, 6.5, 7.7, 0.04]], x: 1.75, y: 0.0, cant: 0.1, mirror: true }],
  nozzles: [{ x: 1.15, y: -0.45, z: 7.65, r: 0.5, len: 0.85, petals: 16 }],
  missiles: [{ x: 4.3, y: -0.62, z: 2.6, pylon: -0.28 }, { x: 3.2, y: -0.68, z: 2.2, pylon: -0.28, len: 3.6, r: 0.1 }],
  pitot: [-8.7, -0.32, 0.9],
  extra(P) {
    // ổ cảm biến hồng ngoại trước kính chắn gió, lệch phải
    P.glass.push(loft([[-7.0, 0.01], [-6.85, 0.1], [-6.65, 0.12], [-6.5, 0.02]], { seg: 14, sub: 2 }).translate(0.15, 0.52, 0));
  },
});

/** F-15C (dài 19,4 m, sải 13 m): cửa hút gió hình hộp hai bên, kính giọt nước cao, cánh lớn, hai đuôi đứng thẳng. */
const f15c = () => jet({
  body: [[-9.7, 0.02], [-8.8, 0.28, 0.28, 0.24], [-7.3, 0.56, 0.58, 0.48], [-5.6, 0.7, 0.7, 0.56, 0, 2.2], [-3.5, 0.9, 0.66, 0.5, 0, 2.6], [0, 1.3, 0.6, 0.45, 0, 3], [4, 1.35, 0.55, 0.45, 0, 3.2], [7.5, 1.2, 0.5, 0.45, 0, 3], [9.2, 1.1, 0.48, 0.45, 0, 3], [9.5, 1.08, 0.46, 0.44, 0, 3]],
  radome: 3,
  pods: [{ st: [[-4.6, 0.5, 0.62, 0.62, -0.15, 5], [-2.4, 0.55, 0.62, 0.62, -0.15, 4], [1.5, 0.55, 0.55, 0.55, -0.12, 3], [5, 0.4, 0.45, 0.45, -0.05, 2.6], [7, 0.15, 0.2, 0.2, 0]], mirror: true, open: true, x: 1.3 }],
  canopy: [[-7.5, 0.02, 0.02, 0.02, 0.55], [-6.8, 0.42, 0.46, 0.05, 0.55], [-5.7, 0.5, 0.7, 0.05, 0.55], [-4.5, 0.46, 0.6, 0.05, 0.55], [-3.3, 0.3, 0.36, 0.05, 0.56], [-1.8, 0.12, 0.14, 0.05, 0.6]],
  frames: [-6.75],
  seats: [-5.6],
  wings: [
    [[1.5, -0.6, 5.4, 0.05, 0.04], [6.52, 3.6, 5.3, -0.05, 0.03]],
    [[1.0, 6.8, 9.4, -0.05, 0.04], [4.3, 8.6, 9.6, -0.05, 0.035]],
  ],
  fins: [{ sec: [[-0.4, 5.0, 9.3, 0.045], [3.2, 7.6, 9.1, 0.04]], x: 1.6, y: 0.35, cant: 0, mirror: true }],
  nozzles: [{ x: 0.72, y: 0, z: 9.45, r: 0.52, len: 0.9, petals: 16 }],
  missiles: [{ x: 1.95, y: -0.75, z: -1.8 }, { x: 1.95, y: -0.75, z: 1.8 }, { x: 3.6, y: -0.35, z: 2.6, pylon: -0.02, len: 3.6, r: 0.09 }],
  pitot: [-9.7, 0, 0.8],
});

/**
 * F-14D Tomcat (dài 19,1 m, sải 19,55 m khi xoè, 11,65 m khi cụp): hai khoang động cơ cách xa nhau, giữa là thân dẹt
 * ("pancake"), cửa hút gió hình hộp dưới phần gốc cánh cố định (glove), cánh ngoài xoay từ 20° đến 68°, buồng lái
 * hai chỗ ngồi nối tiếp, hai đuôi đứng hơi chếch ra ngoài, hai vây bụng, ổ cảm biến kép dưới cằm.
 * Tên lửa Phoenix dưới khe giữa hai động cơ, Sidewinder trên giá ở phần gốc cánh.
 */
const f14 = () => jet({
  body: [[-9.5, 0.02], [-8.7, 0.26, 0.26, 0.24], [-7.4, 0.5, 0.52, 0.46], [-5.9, 0.62, 0.66, 0.55, 0, 2.2], [-4.2, 0.74, 0.66, 0.52, 0, 2.6], [-2.2, 0.95, 0.5, 0.4, 0, 3], [1, 1.05, 0.42, 0.34, 0, 3.2], [5, 1.0, 0.38, 0.3, 0, 3.2], [8, 0.85, 0.2, 0.2, 0, 3], [9.6, 0.7, 0.06, 0.06, 0, 3]],
  radome: 3,
  pods: [{
    st: [[-3.6, 0.52, 0.6, 0.6, -0.25, 7], [-2.2, 0.58, 0.62, 0.62, -0.22, 5], [1.5, 0.62, 0.6, 0.6, -0.2, 3], [6, 0.58, 0.56, 0.56, -0.12, 2.4], [8.9, 0.56, 0.54, 0.54, -0.06, 2]],
    mirror: true, open: true, x: 1.55,
  }],
  canopy: [[-7.4, 0.02, 0.02, 0.02, 0.55], [-6.7, 0.4, 0.42, 0.05, 0.55], [-5.6, 0.48, 0.62, 0.05, 0.55], [-3.9, 0.48, 0.62, 0.05, 0.56], [-2.6, 0.36, 0.42, 0.05, 0.56], [-1.4, 0.12, 0.14, 0.05, 0.58]],
  frames: [-6.65, -4.6],
  seats: [-5.6, -3.7],
  wings: [
    // phần gốc cánh cố định: mép trước xuôi gắt, bọc gốc cánh ngoài khi cụp
    [[0.9, -5.4, 2.4, 0.25, 0.035], [2.95, -0.9, 2.3, 0.25, 0.055]],
    // cánh ngoài (vẽ ở góc xoè 20°), trục xoay trong gốc cánh
    [[2.35, -0.55, 2.55, 0.26, 0.045], [9.75, 2.15, 3.35, 0.2, 0.03]],
    // đuôi ngang xoay toàn bộ
    [[1.2, 5.6, 8.6, -0.1, 0.04], [4.1, 8.1, 9.2, -0.12, 0.035]],
  ],
  swing: { wing: 1, pivot: [2.7, 0.25, 0.35], max: 48 },
  fins: [
    { sec: [[-0.2, 4.4, 8.3, 0.045], [3.0, 7.4, 9.0, 0.04]], x: 1.55, y: 0.36, cant: 0.09, mirror: true },
    { sec: [[0.2, 6.6, 8.2, 0.05], [-0.7, 7.6, 8.4, 0.05]], x: 1.6, y: -0.62, cant: -0.3, mirror: true },
  ],
  nozzles: [{ x: 1.55, y: -0.06, z: 8.9, r: 0.52, len: 0.9, petals: 16 }],
  missiles: [
    { x: 0.42, y: -0.62, z: -1.4, pylon: -0.36, len: 3.96, r: 0.19 },
    { x: 0.42, y: -0.55, z: 3.6, pylon: -0.3, len: 3.96, r: 0.19 },
    { x: 2.2, y: -0.42, z: -1.6, pylon: 0.18 },
  ],
  sensors: [{ kind: 'chin', z: -7.6 }],
  pitot: [-9.5, 0, 0.6],
});

/**
 * MiG-31 (dài 22,7 m, sải 13,5 m): thân dài, cửa hút gió hình hộp rất lớn hai bên, cánh vai có gờ gốc cánh,
 * hai đuôi đứng, hai vây bụng, buồng lái hai chỗ nối tiếp. Bốn tên lửa tầm xa R-33 nửa chìm dưới bụng.
 */
const mig31 = () => jet({
  body: [[-11.3, 0.02], [-10.4, 0.3, 0.3, 0.26], [-8.8, 0.6, 0.62, 0.52], [-7, 0.7, 0.74, 0.6, 0, 2.2], [-5, 0.72, 0.74, 0.6, 0, 2.4], [-2, 0.74, 0.62, 0.5, 0, 2.8], [2, 0.74, 0.56, 0.46, 0, 3], [6, 0.7, 0.5, 0.45, 0, 3], [9.4, 0.55, 0.42, 0.4, 0, 3], [10.4, 0.4, 0.35, 0.35]],
  radome: 3,
  pods: [{
    st: [[-5.6, 0.5, 0.74, 0.74, -0.05, 7], [-3.5, 0.56, 0.76, 0.76, -0.05, 5], [1, 0.6, 0.7, 0.7, -0.05, 3], [6, 0.6, 0.64, 0.64, -0.05, 2.4], [10.5, 0.6, 0.6, 0.6, -0.05, 2]],
    mirror: true, open: true, x: 1.1,
  }],
  canopy: [[-8.6, 0.02, 0.02, 0.02, 0.62], [-7.9, 0.42, 0.4, 0.05, 0.62], [-6.9, 0.48, 0.55, 0.05, 0.62], [-5.2, 0.46, 0.5, 0.05, 0.63], [-4.0, 0.36, 0.36, 0.05, 0.64], [-2.6, 0.15, 0.15, 0.05, 0.68]],
  frames: [-7.85, -6.1, -4.5],
  seats: [-6.8, -5.0],
  wings: [
    [[0.9, -4.4, 4.6, 0.3, 0.03], [1.9, -1.0, 4.5, 0.3, 0.035]],
    [[1.8, -1.0, 4.9, 0.3, 0.04], [6.73, 3.4, 4.9, 0.2, 0.035]],
    [[1.6, 7.6, 10.6, 0.0, 0.04], [4.4, 9.6, 10.9, 0.0, 0.035]],
  ],
  fins: [
    { sec: [[-0.4, 5.6, 10.6, 0.045], [3.6, 9.0, 10.6, 0.04]], x: 1.4, y: 0.55, cant: 0.08, mirror: true },
    { sec: [[0.2, 8.0, 10.2, 0.05], [-0.9, 9.0, 10.3, 0.05]], x: 1.3, y: -0.62, cant: -0.3, mirror: true },
  ],
  nozzles: [{ x: 1.1, y: -0.05, z: 10.5, r: 0.58, len: 1.0, petals: 18 }],
  missiles: [
    { x: 0.5, y: -0.78, z: -1.6, pylon: -0.48, len: 4.15, r: 0.19 },
    { x: 0.5, y: -0.78, z: 4.0, pylon: -0.48, len: 4.15, r: 0.19 },
    { x: 3.7, y: -0.05, z: 2.2, pylon: 0.26, len: 3.6, r: 0.12 },
  ],
  pitot: [-11.3, 0, 1.0],
});

/**
 * Mirage 2000-5 (dài 14,4 m, sải 9,1 m): cánh tam giác không đuôi ngang, cửa hút gió nửa tròn hai bên có nón chống
 * sốc, gờ nhỏ trên cửa hút gió, đuôi đứng cao, ống tiếp dầu cố định trước kính bên phải.
 */
const mirage2000 = () => jet({
  body: [[-7.2, 0.02], [-6.4, 0.22, 0.22, 0.2], [-5.0, 0.44, 0.46, 0.4], [-3.6, 0.55, 0.58, 0.48, 0, 2.2], [-1.5, 0.62, 0.6, 0.5, 0, 2.4], [1.5, 0.66, 0.56, 0.5, 0, 2.4], [4.5, 0.6, 0.5, 0.48, 0, 2.2], [6.3, 0.5, 0.46, 0.46], [6.7, 0.48, 0.45, 0.45]],
  radome: 3,
  pods: [{ st: [[-2.8, 0.32, 0.42, 0.42, -0.05, 1.8], [-1.2, 0.38, 0.46, 0.46, -0.05, 2], [2, 0.3, 0.36, 0.36, 0, 2], [3.6, 0.06, 0.08, 0.08, 0]], mirror: true, open: true, x: 0.8 }],
  canopy: [[-5.0, 0.02, 0.02, 0.02, 0.44], [-4.5, 0.34, 0.38, 0.05, 0.44], [-3.7, 0.38, 0.5, 0.05, 0.44], [-2.8, 0.33, 0.42, 0.05, 0.44], [-1.7, 0.14, 0.16, 0.05, 0.48]],
  frames: [-4.45],
  seats: [-3.6],
  wings: [
    [[0.95, -2.4, -1.3, 0.14, 0.04], [1.4, -2.0, -1.3, 0.14, 0.04]],
    [[0.55, -2.0, 5.9, -0.12, 0.04], [4.56, 4.4, 5.6, -0.15, 0.03]],
  ],
  fins: [{ sec: [[-0.5, 2.4, 6.4, 0.045], [2.9, 5.2, 6.3, 0.04]], y: 0.45 }],
  nozzles: [{ x: 0, y: 0, z: 6.7, r: 0.42, len: 0.6, petals: 14 }],
  missiles: [{ x: 3.4, y: -0.45, z: 3.6, pylon: -0.15 }, { x: 0.9, y: -0.85, z: 1.5, pylon: -0.5 }],
  sensors: [{ kind: 'probe', at: [0.32, 0.5, -4.4, -6.3] }],
  pitot: [-7.2, 0, 0.8],
  extra(P) {
    // nón chống sốc nửa vòng trong mỗi cửa hút gió
    const cone = loft([[-3.3, 0.01], [-2.95, 0.12], [-2.6, 0.2]], { seg: 16, sub: 2 }).scale(1, 1.4, 1).translate(0.5, -0.05, 0);
    P.paint.push(cone, mirrorX(cone));
  },
});

/**
 * Su-34 (dài 23,3 m, sải 14,7 m): khung Su-27 với mũi dẹt rộng ("thú mỏ vịt"), buồng lái bọc giáp hai ghế ngồi
 * cạnh nhau, cánh mũi nhỏ, đuôi giữa kéo dài chứa radar nhìn sau.
 */
const su34 = () => jet({
  body: [[-11.7, 0.02, 0.02, 0.02, 0, 1.6], [-10.8, 0.42, 0.18, 0.18, 0, 1.6], [-9.5, 0.78, 0.42, 0.38, 0, 1.8], [-7.5, 1.0, 0.75, 0.6, 0, 2.2], [-5.0, 1.05, 0.85, 0.65, 0, 2.4], [-2, 0.95, 0.7, 0.5, 0, 2.6], [2, 0.8, 0.55, 0.38, 0, 3], [6, 0.6, 0.42, 0.3, 0, 3], [8.5, 0.4, 0.3, 0.26], [10.5, 0.32, 0.3, 0.28], [11.6, 0.18, 0.18, 0.18]],
  radome: 3,
  pods: [{
    st: [[-4.7, 0.55, 0.42, 0.42, -0.85, 6], [-2.5, 0.6, 0.55, 0.55, -0.78, 4], [1, 0.72, 0.68, 0.68, -0.62, 2.6], [5, 0.74, 0.7, 0.7, -0.52, 2.1], [8.8, 0.66, 0.66, 0.66, -0.5, 2]],
    mirror: true, open: true, x: 1.45,
  }],
  canopy: [[-8.6, 0.02, 0.02, 0.02, 0.72], [-7.9, 0.7, 0.32, 0.05, 0.72], [-7.0, 0.85, 0.48, 0.05, 0.72], [-5.8, 0.8, 0.46, 0.05, 0.74], [-4.6, 0.5, 0.3, 0.05, 0.78], [-3.2, 0.2, 0.15, 0.05, 0.82]],
  frames: [-7.8, -6.2],
  seats: [-6.6, -6.6],
  seatX: [0.42, -0.42],
  wings: [
    [[1.0, -5.6, -4.2, 0.15, 0.035], [3.0, -4.6, -4.1, 0.12, 0.03]],
    [[0.3, -7.0, 8.2, -0.28, 0.03], [2.3, -3.0, 7.8, -0.3, 0.035]],
    [[2.2, -1.4, 4.8, -0.28, 0.04], [7.35, 3.3, 4.7, -0.32, 0.035]],
    [[2.0, 6.6, 9.1, -0.4, 0.04], [5.0, 8.5, 9.3, -0.42, 0.035]],
  ],
  fins: [
    { sec: [[-0.6, 3.9, 9.2, 0.045], [4.2, 7.6, 8.9, 0.04]], x: 2.15, y: 0.05, cant: 0.04, mirror: true },
    { sec: [[0.3, 6.0, 8.0, 0.05], [-1.0, 7.2, 8.0, 0.05]], x: 2.3, y: -0.6, cant: -0.15, mirror: true },
  ],
  nozzles: [{ x: 1.45, y: -0.5, z: 8.75, r: 0.62, len: 1.0, petals: 18 }],
  missiles: [{ x: 7.42, y: -0.32, z: 3.8 }, { x: 4.2, y: -0.85, z: 2.0, pylon: -0.32, len: 4.2, r: 0.16 }, { x: 5.7, y: -0.78, z: 2.9, pylon: -0.32 }],
});

/**
 * F-117 Nighthawk (dài 20,1 m, sải 13,2 m): thân hình chóp ghép từ các mặt phẳng gãy góc, cánh xuôi rất gắt,
 * đuôi chữ V, cửa hút gió có lưới trên lưng hai bên buồng lái, miệng xả dẹt hình khe phía sau. Không có pháo,
 * vũ khí trong khoang. Sơn đen mờ, vẽ phẳng từng mặt (liv.flat) cho thấy rõ các mặt gãy.
 */
const f117 = () => jet({
  // Thân kim tự tháp nhiều mặt phẳng: mép sườn sắc chạy liền từ mũi ra mút cánh, cùng góc xuôi 67,5° với mép trước cánh
  body: [[-10.05, 0.02, 0.02, 0.02, 0, 1], [-8.6, 0.6, 0.34, 0.15, 0, 1], [-7, 1.25, 0.72, 0.28, 0, 1], [-5.4, 1.9, 1.0, 0.36, 0, 1], [-3, 2.0, 1.25, 0.42, 0, 1], [1, 2.05, 1.3, 0.45, 0, 1], [5, 2.0, 1.1, 0.42, 0, 1], [8, 1.75, 0.65, 0.32, 0, 1], [9.6, 1.5, 0.28, 0.16, 0, 1]],
  canopy: [[-7.4, 0.02, 0.02, 0.02, 0.5, 1], [-6.4, 0.5, 0.42, 0.2, 0.6, 1], [-5.2, 0.68, 0.56, 0.2, 0.7, 1], [-4.0, 0.62, 0.5, 0.2, 0.85, 1], [-2.8, 0.3, 0.25, 0.2, 1.05, 1]],
  frames: [-6.3, -4.6],
  seats: [-5.0],
  // mép trước nối thẳng mép sườn thân; mép sau xuôi ngược nhẹ vào gốc (một nửa của hình chữ W nhìn từ trên)
  wings: [[[1.9, -5.41, 8.0, 0.0, 0.02], [6.6, 5.93, 7.25, 0.0, 0.02]]],
  fins: [{ sec: [[0, 5.4, 9.5, 0.035], [3.1, 8.4, 10.2, 0.03]], x: 1.0, y: 0.42, cant: 0.8, mirror: true }],
  nozzles: [{ x: 1.0, y: 0.1, z: 9.3, len: 0.45, flat: [0.75, 0.07] }],
  sensors: [{ kind: 'chin', z: -7.6 }],
  extra(P) {
    // lưới cửa hút gió trên mặt thân hai bên sau buồng lái: tấm tối nằm áp theo độ dốc mặt thân
    const grill = new THREE.BoxGeometry(0.62, 0.04, 1.4).rotateZ(-0.57).translate(1.12, 0.58, -2.4);
    P.dark.push(grill, mirrorX(grill));
    // bốn ống pitot nhiều mặt chụm ở chóp mũi, đặc trưng của F-117
    for (const [x, y] of [[0.07, 0.05], [-0.07, 0.05], [0.07, -0.03], [-0.07, -0.03]]) {
      P.frame.push(loft([[-11.0, 0.006, 0.006, 0.006, 0, 1], [-10.9, 0.02, 0.02, 0.02, 0, 1], [-9.7, 0.035, 0.035, 0.035, 0, 1]], { seg: 4, sub: 1 }).translate(x * 1.6, y, 0));
    }
  },
});

/**
 * Su-47 Berkut (dài 22,6 m, sải 15,2 m): máy bay thử nghiệm cánh xuôi ngược (mép trước chĩa về phía trước),
 * cánh mũi, hai đuôi đứng và đuôi ngang trên hai dầm động cơ, đuôi giữa dài kiểu Su-27. Vũ khí trong khoang.
 */
const su47 = () => jet({
  body: [[-11.2, 0.02], [-10.3, 0.28, 0.28, 0.24], [-8.7, 0.62, 0.62, 0.5], [-6.7, 0.85, 0.8, 0.62, 0, 2.2], [-4.2, 1.0, 0.72, 0.55, 0, 2.4], [-1, 1.05, 0.6, 0.45, 0, 2.6], [3, 0.9, 0.5, 0.38, 0, 3], [7, 0.6, 0.4, 0.3, 0, 3], [9.5, 0.38, 0.3, 0.26], [11.3, 0.08, 0.08, 0.08]],
  radome: 3,
  pods: [{
    st: [[-5.0, 0.5, 0.6, 0.6, -0.25, 2.6], [-3, 0.58, 0.66, 0.66, -0.25, 2.4], [1, 0.66, 0.66, 0.66, -0.3, 2.2], [5, 0.68, 0.66, 0.66, -0.35, 2.1], [8.9, 0.62, 0.62, 0.62, -0.4, 2]],
    mirror: true, open: true, x: 1.5,
  }],
  canopy: [[-8.5, 0.02, 0.02, 0.02, 0.62], [-7.7, 0.45, 0.42, 0.05, 0.62], [-6.8, 0.5, 0.6, 0.05, 0.62], [-5.8, 0.42, 0.48, 0.05, 0.62], [-4.4, 0.24, 0.24, 0.05, 0.66]],
  frames: [-7.6, -6.0],
  seats: [-6.6],
  wings: [
    [[1.3, -5.4, -3.6, 0.15, 0.035], [3.2, -4.5, -3.5, 0.12, 0.03]],
    [[0.9, -3.6, 4.6, -0.15, 0.03], [2.2, 0.1, 4.6, -0.15, 0.035]],
    [[2.1, 0.2, 4.6, -0.15, 0.04], [7.58, -1.6, -0.1, -0.25, 0.03]],
    [[1.9, 7.2, 9.6, -0.38, 0.04], [4.6, 8.8, 9.8, -0.4, 0.035]],
  ],
  fins: [{ sec: [[-0.5, 5.2, 9.4, 0.045], [3.6, 8.0, 9.3, 0.04]], x: 1.9, y: 0.2, cant: 0.12, mirror: true }],
  nozzles: [{ x: 1.5, y: -0.4, z: 8.85, r: 0.6, len: 1.0, petals: 18 }],
  pitot: [-11.2, 0, 1.0],
  extra(P) {
    P.glass.push(loft([[-8.75, 0.01], [-8.6, 0.12], [-8.4, 0.14], [-8.25, 0.02]], { seg: 14, sub: 2 }).translate(0.18, 0.6, 0));
  },
});

/** Eurofighter Typhoon (dài 16 m, sải 10,95 m): cửa hút gió dưới bụng, cánh mũi phía trước buồng lái, cánh tam giác, một đuôi đứng. */
const typhoon = () => jet({
  body: [[-8.0, 0.02], [-7.2, 0.24, 0.25, 0.2], [-5.9, 0.48, 0.5, 0.4], [-4.3, 0.62, 0.62, 0.5, 0, 2.2], [-2.3, 0.7, 0.62, 0.5, 0, 2.4], [1, 0.82, 0.6, 0.5, 0, 2.6], [4.5, 0.85, 0.56, 0.5, 0, 2.6], [7.2, 0.78, 0.5, 0.48, 0, 2.4], [7.6, 0.76, 0.48, 0.46, 0, 2.4]],
  radome: 3,
  // cửa hút gió bụng rộng gần hết thân: mép dưới (tấm lái gió) nhô ra trước, vách chia giữa tách hai ống dẫn
  pods: [{ st: [[-2.8, 0.82, 0.4, 0.46, -0.9, 3.2, 0, 3.2, 0, 0.45], [-1.4, 0.84, 0.46, 0.48, -0.84, 3.2], [2, 0.74, 0.4, 0.4, -0.64, 3], [4.8, 0.3, 0.16, 0.16, -0.4]], open: true }],
  canopy: [[-5.6, 0.02, 0.02, 0.02, 0.45], [-5.0, 0.38, 0.42, 0.05, 0.45], [-4.1, 0.42, 0.58, 0.05, 0.45], [-3.1, 0.38, 0.5, 0.05, 0.45], [-1.8, 0.14, 0.16, 0.05, 0.5]],
  frames: [-4.95],
  seats: [-4.0],
  wings: [
    [[0.55, -5.5, -4.4, -0.08, 0.035], [2.0, -4.85, -4.45, -0.1, 0.03]],
    [[0.7, 0.2, 6.6, -0.22, 0.04], [5.47, 4.8, 5.6, -0.26, 0.03]],
  ],
  fins: [{ sec: [[-0.5, 2.6, 7.4, 0.045], [3.2, 5.9, 7.0, 0.04]], y: 0.48 }],
  nozzles: [{ x: 0.48, y: 0, z: 7.55, r: 0.4, len: 0.6, petals: 14 }],
  missiles: [{ x: 5.55, y: -0.3, z: 4.2 }, { x: 3.6, y: -0.7, z: 3.0, pylon: -0.24 }, { x: 0.95, y: -0.98, z: 1.0, len: 3.6, r: 0.09 }],
  // ổ hồng ngoại PIRATE bên trái trước kính chắn gió
  sensors: [{ kind: 'ball', x: -0.3, y: 0.43, z: -5.75, r: 0.11 }],
  extra(P) {
    P.paint.push(new THREE.BoxGeometry(0.035, 0.78, 0.9).translate(0, -0.9, -2.25));
  },
  pitot: [-8.0, 0, 0.6],
});

/** J-20 (dài khoảng 20,4 m, sải 12,9 m): thân dài có gờ, cửa hút gió DSI, cánh mũi, cánh tam giác, hai đuôi chếch xoay toàn bộ, hai vây bụng. */
const j20 = () => jet({
  body: chined([[-10.2, 0.02, 0.02, 0.02, 0, 1.7], [-9.2, 0.33, 0.3, 0.24, 0, 1.6], [-7.6, 0.68, 0.6, 0.46, 0, 1.6], [-5.6, 0.9, 0.7, 0.54, 0, 1.8], [-2.5, 1.05, 0.7, 0.54, 0, 2.0], [1.5, 1.22, 0.64, 0.52, 0, 2.4], [5.5, 1.15, 0.55, 0.48, 0, 2.6], [8.5, 0.95, 0.46, 0.42, 0, 2.6], [9.6, 0.85, 0.4, 0.36, 0, 2.6]], -5.6, 2),
  // cửa hút gió không vách ngăn (DSI) của J-20: thành trong phẳng, mép ngoài nghiêng, miệng vát xiên
  pods: [{ st: [[-5.1, 0.54, 0.58, 0.6, -0.18, 3.5, 0, 5, -0.3, -0.45], [-2.6, 0.6, 0.64, 0.64, -0.16, 2.4, 0, 3.2, -0.12], [2, 0.62, 0.6, 0.6, -0.1, 2.2], [6.5, 0.58, 0.5, 0.5, -0.05, 2.2], [9.7, 0.55, 0.5, 0.5, -0.05, 2]], mirror: true, open: true, x: 1.25 }],
  canopy: [[-8.2, 0.02, 0.02, 0.02, 0.5], [-7.3, 0.46, 0.48, 0.05, 0.52], [-6.0, 0.54, 0.64, 0.05, 0.54], [-4.8, 0.48, 0.54, 0.05, 0.56], [-3.6, 0.22, 0.26, 0.05, 0.6]],
  seats: [-5.9],
  wings: [
    // cánh mũi lớn, vểnh lên, đặt trên vai cửa hút gió; gờ gốc cánh nối từ cánh mũi xuống cánh chính
    [[1.4, -4.9, -2.1, 0.32, 0.035], [4.1, -3.0, -2.1, 0.55, 0.03]],
    [[1.3, -2.6, 0.2, 0.18, 0.03], [2.1, -0.6, 0.6, 0.12, 0.025]],
    [[1.4, -1.6, 6.8, 0.05, 0.035], [6.45, 4.8, 6.0, 0.0, 0.03]],
  ],
  fins: [
    { sec: [[-0.5, 6.2, 9.4, 0.04], [2.5, 8.1, 9.2, 0.035]], x: 1.55, y: 0.4, cant: 0.4, mirror: true },
    { sec: [[0.2, 7.0, 9.0, 0.04], [-0.9, 7.9, 9.0, 0.04]], x: 1.6, y: -0.45, cant: -0.5, mirror: true },
  ],
  nozzles: [{ x: 0.85, y: -0.05, z: 9.7, r: 0.5, len: 0.85, petals: 18 }],
  // cửa sổ quang điện tử dưới cằm
  sensors: [{ kind: 'chin', z: -7.4 }],
});

/** JF-17 (dài 14,9 m, sải 9,45 m): cửa hút gió DSI hai bên, gờ gốc cánh, cánh hình thang xuôi, một đuôi đứng. */
const jf17 = () => jet({
  body: [[-7.4, 0.02], [-6.6, 0.24, 0.24, 0.2], [-5.3, 0.46, 0.48, 0.4], [-3.8, 0.58, 0.6, 0.48, 0, 2.2], [-2, 0.66, 0.6, 0.5, 0, 2.4], [1, 0.7, 0.58, 0.5, 0, 2.5], [4.5, 0.62, 0.52, 0.48, 0, 2.3], [6.9, 0.5, 0.48, 0.46], [7.25, 0.48, 0.46, 0.45]],
  radome: 3,
  pods: [{ st: [[-2.8, 0.32, 0.4, 0.4, -0.1, 2.4], [-0.8, 0.38, 0.44, 0.44, -0.1, 2.3], [2.2, 0.28, 0.32, 0.32, -0.05, 2.2], [3.8, 0.06, 0.08, 0.08, 0]], mirror: true, open: true, x: 0.8 }],
  canopy: [[-5.2, 0.02, 0.02, 0.02, 0.44], [-4.6, 0.36, 0.4, 0.05, 0.44], [-3.7, 0.4, 0.54, 0.05, 0.44], [-2.8, 0.34, 0.44, 0.05, 0.44], [-1.6, 0.14, 0.16, 0.05, 0.48]],
  frames: [-4.55],
  seats: [-3.6],
  wings: [
    [[0.6, -2.6, 1.0, -0.05, 0.03], [1.25, -0.2, 1.0, -0.06, 0.03]],
    [[0.9, 0.4, 4.0, -0.08, 0.04], [4.72, 3.0, 3.9, -0.14, 0.03]],
    [[0.5, 5.2, 7.1, -0.05, 0.04], [2.5, 6.4, 7.2, -0.08, 0.035]],
  ],
  fins: [
    { sec: [[-0.5, 2.4, 7.2, 0.045], [3.0, 5.6, 6.9, 0.04]], y: 0.48 },
    { sec: [[0.2, 4.9, 6.6, 0.05], [-0.55, 5.6, 6.5, 0.05]], x: 0.45, y: -0.42, cant: -0.5, mirror: true },
  ],
  nozzles: [{ x: 0, y: 0, z: 7.2, r: 0.45, len: 0.6, petals: 14 }],
  missiles: [{ x: 4.8, y: -0.14, z: 3.0 }, { x: 3.0, y: -0.5, z: 2.0, pylon: -0.1 }],
  pitot: [-7.4, 0, 0.7],
});

/** F/A-18E (dài 18,3 m, sải 13,6 m): gờ gốc cánh rất lớn, cửa hút gió chữ nhật dưới gờ, hai đuôi chếch ra ngoài. */
const fa18e = () => jet({
  body: [[-9.2, 0.02], [-8.4, 0.26, 0.26, 0.22], [-7.0, 0.52, 0.54, 0.44], [-5.4, 0.66, 0.66, 0.52, 0, 2.2], [-3.5, 0.76, 0.64, 0.5, 0, 2.4], [0, 0.92, 0.6, 0.48, 0, 2.6], [4, 0.95, 0.56, 0.48, 0, 2.8], [7.5, 0.88, 0.5, 0.46, 0, 2.6], [8.9, 0.82, 0.48, 0.45, 0, 2.6]],
  radome: 3,
  // cửa hút gió caret hình thang: sát thân phẳng, mép ngoài nghiêng vào, miệng vát xiên khi nhìn ngang
  pods: [{ st: [[-2.6, 0.42, 0.42, 0.42, -0.5, 5, 0, 8, -0.28, -0.35], [-0.8, 0.46, 0.48, 0.48, -0.45, 3.2, 0, 5, -0.1], [3, 0.42, 0.42, 0.42, -0.3, 2.4], [6, 0.2, 0.2, 0.2, -0.15]], mirror: true, open: true, x: 1.05 }],
  canopy: [[-6.9, 0.02, 0.02, 0.02, 0.5], [-6.2, 0.4, 0.44, 0.05, 0.5], [-5.2, 0.46, 0.62, 0.05, 0.5], [-4.1, 0.42, 0.52, 0.05, 0.5], [-2.8, 0.2, 0.24, 0.05, 0.54]],
  frames: [-6.15],
  seats: [-5.1],
  wings: [
    [[0.6, -6.0, 1.0, 0.02, 0.03], [1.6, -1.2, 1.0, 0.0, 0.035]],
    [[1.3, 0.0, 4.8, -0.02, 0.04], [6.81, 3.0, 4.3, -0.08, 0.03]],
    [[1.0, 7.0, 9.4, -0.1, 0.04], [3.7, 8.4, 9.5, -0.14, 0.035]],
  ],
  fins: [{ sec: [[-0.4, 4.3, 7.9, 0.045], [3.0, 6.6, 7.8, 0.04]], x: 1.35, y: 0.35, cant: 0.35, mirror: true }],
  nozzles: [{ x: 0.55, y: 0, z: 8.9, r: 0.48, len: 0.8, petals: 16 }],
  missiles: [{ x: 6.9, y: -0.08, z: 3.4 }, { x: 4.6, y: -0.6, z: 2.6, pylon: -0.1 }, { x: 3.1, y: -0.62, z: 2.2, pylon: -0.06, len: 3.6, r: 0.09 }],
  pitot: [-9.2, 0, 0.5],
});

/** KF-21 (dài 16,9 m, sải 11,2 m): thân có gờ góc cạnh, cửa hút gió hai bên, hai đuôi chếch, tên lửa treo nửa chìm dưới bụng. */
const kf21 = () => jet({
  body: chined([[-8.45, 0.02, 0.02, 0.02, 0, 1.7], [-7.6, 0.32, 0.26, 0.2, 0, 1.6], [-6.2, 0.64, 0.46, 0.34, 0, 1.6], [-4.4, 0.86, 0.54, 0.4, 0, 1.8], [-1.5, 1.1, 0.56, 0.42, 0, 2.0], [2, 1.28, 0.54, 0.44, 0, 2.4], [5.5, 1.15, 0.5, 0.42, 0, 2.6], [7.8, 0.95, 0.44, 0.4, 0, 2.6], [8.3, 0.9, 0.42, 0.4, 0, 2.6]], -4.4, 2.5),
  pods: [{ st: [[-3.8, 0.46, 0.48, 0.48, -0.1, 1.4], [-1.6, 0.52, 0.54, 0.54, -0.1, 1.7], [2, 0.52, 0.5, 0.5, -0.05, 2.1], [5.5, 0.42, 0.42, 0.42, 0, 2.3], [7.6, 0.25, 0.28, 0.28, 0, 2.3]], mirror: true, open: true, x: 1.2 }],
  canopy: [[-6.4, 0.02, 0.02, 0.02, 0.42], [-5.6, 0.42, 0.44, 0.05, 0.42], [-4.5, 0.47, 0.58, 0.05, 0.42], [-3.4, 0.42, 0.48, 0.05, 0.42], [-2.2, 0.18, 0.22, 0.05, 0.45]],
  frames: [-5.55],
  seats: [-4.5],
  wings: [
    [[1.3, -1.4, 5.0, -0.05, 0.035], [5.6, 2.6, 3.7, -0.08, 0.03]],
    [[1.2, 6.0, 8.4, -0.05, 0.035], [3.9, 7.6, 8.4, -0.05, 0.03]],
  ],
  fins: [{ sec: [[-0.6, 4.0, 7.9, 0.04], [2.6, 6.2, 7.4, 0.035]], x: 1.55, y: 0.35, cant: 0.45, mirror: true }],
  nozzles: [{ x: 0.6, y: 0, z: 8.3, r: 0.5, len: 0.8, petals: 16 }],
  missiles: [{ x: 0.55, y: -0.5, z: -1.4, len: 3.6, r: 0.09 }, { x: 0.55, y: -0.5, z: 2.4, len: 3.6, r: 0.09 }, { x: 4.1, y: -0.38, z: 2.8, pylon: -0.08 }],
  pitot: [-8.45, 0, 0.6],
});
const su27 = () => flanker(false);

// ---------- oanh tạc cơ phe ta (nhiệm vụ hộ tống, war.js) ----------

/**
 * B-2 Spirit (dài 21 m, sải 52,4 m, cao 5,2 m): cánh bay không đuôi, mép trước xuôi 33°, mép sau răng cưa
 * (giữa nhọn ra sau, hai khấc lõm ngay sau miệng phụt rồi một mũi nhọn, ra đầu cánh thì vát về trước).
 * Bốn động cơ chìm trong hai bướu lưng, cửa hút gió trên lưng, miệng phụt dạng rãnh trên mặt cánh.
 */
const b2 = () => jet({
  body: [[-10.5, 0.05, 0.03, 0.03], [-9.6, 1.1, 0.42, 0.32, 0, 2.2], [-7.8, 2.0, 0.92, 0.55, 0, 2.4], [-5, 2.7, 1.2, 0.68, 0, 2.6], [-1.5, 2.9, 1.15, 0.68, 0, 2.6], [2.5, 2.5, 0.85, 0.55, 0, 2.5], [6.5, 1.5, 0.4, 0.32, 0, 2.4], [9.8, 0.4, 0.08, 0.08]],
  pods: [{
    st: [[-3.3, 0.85, 0.32, 0.08, 0.62, 3], [-2.2, 1.05, 0.5, 0.25, 0.5, 2.6], [2, 1.15, 0.48, 0.28, 0.42, 2.5], [5.6, 0.85, 0.22, 0.2, 0.3, 2.4], [7.4, 0.3, 0.04, 0.04, 0.22]],
    mirror: true, open: true, x: 4.3,
  }],
  canopy: [[-8.4, 0.02, 0.02, 0.02, 0.78], [-8.0, 0.7, 0.26, 0.05, 0.78], [-7.2, 0.88, 0.32, 0.05, 0.84], [-6.5, 0.55, 0.12, 0.05, 0.9]],
  frames: [-7.6],
  wings: [[
    [0, -10.5, 10.3, 0, 0.055],
    [5.0, -7.25, 6.7, 0, 0.055],
    [10.8, -3.5, 10.3, 0, 0.05],
    [26.2, 6.5, 7.4, 0, 0.03],
  ]],
  noSurf: true,
  extra(P) {
    // rãnh xả khí phía sau hai bướu động cơ, nằm trên mặt cánh ngay trước khấc lõm
    for (const sx of [-1, 1]) {
      P.dark.push(new THREE.BoxGeometry(1.7, 0.08, 1.6).translate(sx * 4.3, 0.36, 6.0));
      P.frame.push(new THREE.BoxGeometry(1.9, 0.05, 0.2).translate(sx * 4.3, 0.4, 6.85));
    }
  },
});

/**
 * B-1B Lancer (dài 44,5 m, sải 41,8 m xoè / 24,1 m cụp, cao 10,4 m): thân dài hoà vào gốc cánh cố định,
 * cánh cụp xoè (dựng ở góc xuôi trung bình), bốn động cơ trong hai bầu dưới gốc cánh, đuôi ngang xoay
 * toàn bộ gắn thấp trên đuôi đứng, hai cánh nhỏ giảm rung ở mũi.
 */
const b1b = () => jet({
  body: [[-22.2, 0.02], [-21, 0.45, 0.45, 0.4], [-19, 0.95, 0.95, 0.8], [-16, 1.35, 1.25, 1.1, 0, 2.2], [-12, 1.6, 1.4, 1.3, 0, 2.4], [-6, 2.0, 1.45, 1.4, 0, 2.6], [0, 2.3, 1.4, 1.4, 0, 2.6], [6, 2.0, 1.3, 1.3, 0, 2.5], [12, 1.5, 1.2, 1.1, 0.1, 2.3], [17, 1.0, 1.0, 0.8, 0.3, 2.2], [21, 0.5, 0.6, 0.4, 0.5], [22.3, 0.15, 0.2, 0.15, 0.6]],
  radome: 3,
  pods: [{ st: [[-3.5, 1.0, 0.55, 0.55, -1.95, 4], [-2, 1.15, 0.66, 0.66, -1.95, 4], [5, 1.15, 0.62, 0.62, -1.95, 3.5], [8.4, 1.05, 0.55, 0.55, -1.95, 3]], mirror: true, open: true, x: 3.2 }],
  canopy: [[-17.8, 0.02, 0.02, 0.02, 1.1], [-17.2, 0.9, 0.35, 0.05, 1.15], [-16.2, 1.05, 0.45, 0.05, 1.2], [-15.0, 0.6, 0.2, 0.05, 1.3]],
  frames: [-16.9, -16.3],
  wings: [
    [[1.5, -11, 6, 0, 0.06], [6.8, -2.5, 5, 0.05, 0.05]],
    [[6.6, -2.0, 3.6, 0.1, 0.05], [17.5, 7.6, 9.6, 0.4, 0.035]],
    [[0.4, 16.5, 21.5, 2.0, 0.04], [7.2, 20.5, 22.6, 2.0, 0.035]],
    [[1.0, -18.3, -17.4, -0.2, 0.04], [2.0, -17.8, -17.3, -0.5, 0.04]],
  ],
  fins: [{ sec: [[-0.5, 12.5, 22.0, 0.045], [7.5, 19.5, 23.0, 0.04]], y: 1.0 }],
  nozzles: [{ x: 2.62, y: -1.95, z: 8.35, r: 0.47, len: 0.9, petals: 14 }, { x: 3.78, y: -1.95, z: 8.35, r: 0.47, len: 0.9, petals: 14 }],
  pitot: [-22.2, 0, 0.8],
});

const BUILDERS = { mig21, f5e, f16, su30, su35, f22, hailuu, f35, f35b, su57, rafale, gripen, j10c, mig29, f15c, f14, mig31, mirage2000, su34, f117, su47, typhoon, j20, jf17, fa18e, kf21, su27, drone, bomber, awacs, b2, b1b };

// Sơn theo từng loại (không có phù hiệu quốc gia). Kính phủ vàng cho các loại có lớp phủ thật.
const GOLD_GLASS = new Set(['f16', 'f22', 'hailuu', 'f35', 'f35b', 'j20', 'fa18e', 'kf21']);

/** Dựng máy bay hoàn chỉnh: gom hình theo vật liệu (vài lượt vẽ), thêm đèn hàng hải và đèn đuôi địch. */
export function aircraftModel(type, color, enemy = false) {
  setDetail(enemy ? 1 : 1.5);
  const { parts, nozzles, eye, marks, swing } = (BUILDERS[type] ?? f16)();
  setDetail(1);
  const g = new THREE.Group();
  // Sơn: muội khói bắt đầu từ miệng phụt (hoặc đuôi thân), mép đuôi đỏ của địch ở 30% trên cùng của đuôi đứng.
  // Hải Lưu có đuôi dài ôm sát hai vòi phụt; giữ phần vỏ quanh đuôi sạch màu, tránh muội shader phủ đen cả cụm.
  const rear = type === 'hailuu' ? 12 : nozzles.length ? Math.min(...nozzles.map((n) => n.z)) - 0.3 : 99;
  let topY = 0;
  for (const geo of parts.paint) {
    geo.computeBoundingBox();
    topY = Math.max(topY, geo.boundingBox.max.y);
  }
  const livKey = enemy || !LIVERY[type] ? (type === 'drone' && !enemy ? 'drone' : 'enemy') : type;
  const matFor = {
    paint: liveryMaterial(`${livKey}:${type}`, LIVERY[livKey], { rear, tipY: topY * 0.7, marks: type === 'drone' ? null : marks, own: !enemy }),
    glass: glass(GOLD_GLASS.has(type) && !enemy),
  };
  matFor.rail = matFor.paint;
  // Máy bay địch thường ở xa: gộp bớt vật liệu nhỏ để đỡ lượt vẽ.
  if (enemy) {
    parts.frame.push(...parts.pilot.splice(0), ...parts.visor.splice(0), ...parts.radome.splice(0), ...parts.fan.splice(0), ...parts.warn.splice(0));
    parts.mfd.length = 0;
    parts.hud.length = 0;
    parts.form.length = 0;
    parts.seam.length = 0;
    parts.vapor.length = 0;
    parts.dark.push(...parts.inner.splice(0));
  }
  let box = null;
  for (const [key, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const geo = mergeGeos(list);
    const m = new THREE.Mesh(geo, matFor[key] ?? MATS[key]());
    const solid = key !== 'glass' && key !== 'hud' && key !== 'seam' && key !== 'vapor';
    m.castShadow = solid;
    m.receiveShadow = solid;
    if (key === 'glass') m.renderOrder = 1;
    if (key === 'hud') m.renderOrder = 2;
    if (key === 'seam') m.renderOrder = 1;
    if (key === 'vapor') {
      m.renderOrder = 3;
      m.visible = false;
      g.userData.vapor = m;
    }
    m.userData.part = key;
    g.add(m);
    if (key === 'paint') {
      geo.computeBoundingBox();
      box = geo;
    }
  }
  const wingRig = swing ? swingRig(g, parts.swing, swing, matFor.paint) : null;
  // đầu cánh (điểm xa nhất theo x) và đỉnh đuôi (điểm cao nhất)
  let right = null;
  let top = null;
  const v = new THREE.Vector3();
  for (const geo of wingRig ? [box, wingRig.geo] : [box]) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (!right || v.x > right.x) right = v.clone();
      if (!top || v.y > top.y) top = v.clone();
    }
  }
  const lights = [];
  const addLight = (pos, rgb, glowCol, size) => {
    // bóng đèn chỉ sáng vừa: chấm nhỏ hơn 1 điểm ảnh mà quá sáng sẽ lấp lánh qua bloom, quầng sáng do sprite lo
    // cánh cụp xoè: đèn gắn lên cánh ngoài, đi theo trục xoay
    const host = wingRig ? wingRig.pivots[pos.x > 0 ? 0 : 1] : g;
    const at = wingRig ? pos.clone().sub(host.position) : pos;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), light(...rgb.map((v) => v * 0.3)));
    m.position.copy(at);
    host.add(m);
    const s = glowSprite(glowCol, size);
    s.position.copy(at);
    host.add(s);
    lights.push(s);
  };
  if (enemy) addLight(top.clone().setY(top.y + 0.08), [6, 0.4, 0.3], '#ff3020', 2.5);
  else if (type !== 'drone') {
    addLight(right.clone().setX(right.x + 0.06), [0.3, 5, 0.8], '#30ff70', 0.8);
    addLight(right.clone().setX(-right.x - 0.06), [6, 0.3, 0.3], '#ff3030', 0.8);
  }
  if (type === 'drone') {
    const prop = new THREE.Mesh(loft([[-0.03, 1.1, 0.06, 0.06, 0, 2], [0.03, 1.1, 0.06, 0.06, 0, 2]], { seg: 16, sub: 1 }), MATS.dark());
    prop.position.z = 3.78;
    g.add(prop);
    g.userData.prop = prop;
  }
  g.userData.nozzles = nozzles;
  g.userData.type = type;
  g.userData.eye = eye ?? new THREE.Vector3(0, 1, -3);
  if (type === 'f35b') stovlRig(g, matFor.paint);
  bakeAO(g, `${type}:${enemy}`);
  // Càng đáp thêm sau khi tính bóng khuất: lúc bay càng thu, không được làm tối bụng máy bay.
  if (!enemy && type !== 'drone' && type !== 'f35b' && type !== 'b2' && type !== 'b1b') gearRig(g, box, type);
  g.userData.tips = [right.clone(), right.clone().setX(-right.x)];
  if (wingRig) wingRig.bind(g.userData.tips);
  g.userData.lights = lights;
  if (!enemy) g.userData.ctl = matFor.paint.userData.ctl ?? null;
  return g;
}

/**
 * Cánh cụp xoè (F-14): cánh ngoài hai bên gắn trên trục xoay ở gốc cánh. Hình cánh giữ toạ độ máy bay (sơn tính
 * theo toạ độ đỉnh nên hoạ tiết không trượt), lưới con lùi lại đúng bằng vị trí trục. userData.sweep(k) đặt góc:
 * k = 0 xoè hết (20°), k = 1 cụp hết (thêm spec.max độ, tới 68°); đầu cánh userData.tips đi theo để vệt hơi đúng chỗ.
 */
function swingRig(g, parts, spec, paint) {
  const [px, py, pz] = spec.pivot;
  const geo = mergeGeos(parts.paint);
  const seam = parts.seam.length ? mergeGeos(parts.seam) : null;
  const frame = mergeGeos(parts.frame);
  const pivots = [1, -1].map((sx) => {
    const pv = new THREE.Group();
    pv.position.set(sx * px, py, pz);
    const add = (gm, m, key) => {
      const mesh = new THREE.Mesh(sx > 0 ? gm : mirrorX(gm), m);
      mesh.position.set(-sx * px, -py, -pz);
      const solid = key !== 'seam';
      mesh.castShadow = solid;
      mesh.receiveShadow = solid;
      if (!solid) mesh.renderOrder = 1;
      mesh.userData.part = key;
      pv.add(mesh);
    };
    add(geo, paint, 'paint');
    if (seam) add(seam, MATS.seam(), 'seam');
    add(frame, MATS.frame(), 'frame');
    g.add(pv);
    return pv;
  });
  const max = THREE.MathUtils.degToRad(spec.max);
  let tips = null;
  let rest = null;
  const sweep = (k) => {
    const a = max * Math.max(0, Math.min(1, k));
    pivots[0].rotation.y = -a;
    pivots[1].rotation.y = a;
    if (!tips) return;
    // đầu cánh phải quanh trục: x' = x cos a − z sin a, z' = x sin a + z cos a (so với trục)
    const dx = rest.x - px;
    const dz = rest.z - pz;
    const x = px + dx * Math.cos(a) - dz * Math.sin(a);
    const z = pz + dx * Math.sin(a) + dz * Math.cos(a);
    tips[0].set(x, rest.y, z);
    tips[1].set(-x, rest.y, z);
  };
  g.userData.sweep = sweep;
  return { geo, pivots, bind: (t) => ((tips = t), (rest = t[0].clone())) };
}

// ---------- càng đáp (máy bay phe ta, dùng trong màn hạ cánh) ----------

/**
 * Càng mũi và hai càng chính đặt theo kích thước thân, bánh chạm đất ở y = -1,8 (landing.js GEAR_H).
 * Nhóm co giãn theo trục y (world.js placePlane) để trông như càng thu lên bụng. Máy bay hải quân có
 * thêm móc hãm dưới đuôi, thò ra cùng lúc thả càng.
 */
function gearRig(g, box, type) {
  const bb = box.boundingBox;
  const zmin = bb.min.z;
  const L = bb.max.z - zmin;
  const frame = mat('#a3a9ae', { roughness: 0.45, metalness: 0.5 });
  const dark = MATS.dark();
  const chrome = mat('#d8dde2', { roughness: 0.18, metalness: 0.95 });
  const parts = { strut: [], tire: [], hub: [], door: [], chrome: [] };
  const W = -1.8;
  const track = L * 0.078;
  const legs = [
    [0, zmin + L * 0.2, 0.27, true],
    [track, zmin + L * 0.6, 0.38, false],
    [-track, zmin + L * 0.6, 0.38, false],
  ];
  for (const [x, zc, r, nose] of legs) {
    const cy = W + r;
    const top = -0.35;
    // Thanh chống chính, ống giảm chấn bóng ở nửa dưới, thanh chéo đỡ về phía trước.
    parts.strut.push(new THREE.CylinderGeometry(0.09, 0.1, top - cy, 10).translate(x, (top + cy) / 2, zc));
    parts.chrome.push(new THREE.CylinderGeometry(0.065, 0.065, 0.45, 10).translate(x, cy + 0.38, zc));
    const brace = new THREE.CylinderGeometry(0.04, 0.04, 1.1, 6).rotateX(nose ? 0.7 : -0.7).translate(x, (top + cy) / 2 + 0.1, zc + (nose ? -0.35 : 0.35));
    parts.strut.push(brace);
    // Bánh: mũi hai bánh nhỏ, chính một bánh lớn mỗi bên.
    const wheels = nose ? [-0.17, 0.17] : [x > 0 ? 0.05 : -0.05];
    for (const dx of wheels) {
      parts.tire.push(new THREE.TorusGeometry(r * 0.72, r * 0.3, 10, 22).rotateY(Math.PI / 2).translate(x + dx, cy, zc));
      parts.hub.push(new THREE.CylinderGeometry(r * 0.5, r * 0.5, r * 0.5, 14).rotateZ(Math.PI / 2).translate(x + dx, cy, zc));
    }
    parts.strut.push(new THREE.CylinderGeometry(0.05, 0.05, nose ? 0.5 : 0.3, 6).rotateZ(Math.PI / 2).translate(x, cy, zc));
    // Cửa khoang càng mở dọc thân.
    const side = x === 0 ? 1 : Math.sign(x);
    for (const ds of x === 0 ? [-1, 1] : [side]) {
      parts.door.push(new THREE.BoxGeometry(0.03, 0.55, nose ? 1.1 : 1.5).translate(x + ds * (nose ? 0.32 : 0.28), -0.62, zc + (nose ? -0.2 : 0.1)));
    }
  }
  if (type === 'fa18e' || type === 'f14') {
    // Móc hãm: thanh dài chĩa xuống phía sau, đầu móc sơn vạch vàng đen.
    parts.strut.push(new THREE.CylinderGeometry(0.06, 0.05, 2.6, 8).rotateX(-1.05).translate(0, -0.95, bb.max.z - 2.2));
    parts.chrome.push(new THREE.BoxGeometry(0.22, 0.1, 0.3).translate(0, -1.6, bb.max.z - 1.1));
  }
  const gear = new THREE.Group();
  const mk = (list, m) => list.length && gear.add(Object.assign(new THREE.Mesh(mergeGeos(list), m), { castShadow: true }));
  mk(parts.strut, frame);
  mk(parts.chrome, chrome);
  mk(parts.tire, dark);
  mk(parts.hub, mat('#6d747a', { roughness: 0.4, metalness: 0.7 }));
  mk(parts.door, frame);
  gear.visible = false;
  g.add(gear);
  g.userData.gear = gear;
}

// ---------- bóng khuất (ambient occlusion) tính sẵn theo đỉnh ----------
//
// Chân cánh, cửa hút gió, quanh buồng lái, khe giữa hai động cơ ít nhận ánh sáng trời: tính một lần cho mỗi
// loại máy bay bằng cách rải bề mặt vào lưới khối, rồi từ mỗi đỉnh bắn tia theo nửa cầu phía pháp tuyến
// xem bao nhiêu tia bị chính máy bay chặn. Kết quả nhân vào màu theo đỉnh.

const AO_DIRS = (() => {
  const out = [];
  const N = 32;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    out.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return out;
})();
const aoCache = new Map();
const aoMatCache = new Map();

// Bóng che khuất tính một lần cho mỗi loại máy bay (~15 ms trên máy tính, ~70 ms trên điện thoại). Lưu vào máy
// (1 byte mỗi đỉnh) để các lần mở game sau khỏi tính lại; đổi thuật toán / hình máy bay thì số đỉnh lệch và tự tính lại.
const AO_VER = 1;
const AO_KEY = (key) => `sky-guardian:ao${AO_VER}:${key}`;
const fits = (ao, counts) => !!ao && ao.length === counts.length && ao.every((a, i) => a.length === counts[i]);
function loadAO(key, counts) {
  try {
    const raw = globalThis.localStorage?.getItem(AO_KEY(key));
    if (!raw) return null;
    const { n, d } = JSON.parse(raw);
    if (n.length !== counts.length || n.some((c, i) => c !== counts[i])) return null;
    const bytes = Uint8Array.from(atob(d), (ch) => ch.charCodeAt(0));
    let at = 0;
    return n.map((c) => Float32Array.from(bytes.subarray(at, (at += c)), (b) => b / 255));
  } catch {
    return null;
  }
}
function saveAO(key, ao) {
  try {
    const total = ao.reduce((s, a) => s + a.length, 0);
    const bytes = new Uint8Array(total);
    let at = 0;
    for (const a of ao) for (let i = 0; i < a.length; i++) bytes[at++] = Math.round(Math.max(0, Math.min(1, a[i])) * 255);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    globalThis.localStorage?.setItem(AO_KEY(key), JSON.stringify({ n: ao.map((a) => a.length), d: btoa(bin) }));
  } catch {
    // hết chỗ lưu: lần sau tính lại, không sao
  }
}
/**
 * Tính sẵn bóng che khuất cho một loại máy bay (dựng thử rồi bỏ) khi máy rảnh, để lúc địch loại đó xuất hiện lần đầu
 * không khựng. Trả về true nếu đã phải làm việc (đã có sẵn thì false).
 */
export function prepareAircraft(type, enemy = true) {
  const key = `${type}:${enemy}`;
  if (aoCache.has(key)) return false;
  const m = aircraftModel(type, '#888', enemy);
  m.traverse((o) => o.geometry?.dispose());
  return true;
}

function bakeAO(g, key) {
  g.updateMatrixWorld(true);
  const meshes = [];
  g.traverse((o) => {
    if (o.isMesh && !o.material.transparent && !o.material.isMeshBasicMaterial) meshes.push(o);
  });
  const counts = meshes.map((m) => m.geometry.attributes.position.count);
  let ao = aoCache.get(key);
  if (!fits(ao, counts)) ao = loadAO(key, counts);
  if (!fits(ao, counts)) {
    ao = computeAO(meshes);
    saveAO(key, ao);
  }
  aoCache.set(key, ao);
  meshes.forEach((m, i) => {
    const geo = m.geometry;
    const a = ao[i];
    const n = geo.attributes.position.count;
    if (a.length !== n) return;
    const old = geo.attributes.color;
    const c = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < 3; j++) c[k * 3 + j] = (old ? old.getComponent(k, j) : 1) * a[k];
    }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
    if (!m.material.vertexColors) {
      const src = m.material;
      if (!aoMatCache.has(src)) {
        const v = src.clone();
        v.vertexColors = true;
        aoMatCache.set(src, v);
      }
      m.material = aoMatCache.get(src);
    }
  });
}

function computeAO(meshes) {
  const P = [];
  const Nn = [];
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  for (const m of meshes) {
    const pa = m.geometry.attributes.position;
    const na = m.geometry.attributes.normal;
    nm.getNormalMatrix(m.matrixWorld);
    const pos = new Float32Array(pa.count * 3);
    const nor = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) {
      v.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld);
      pos.set([v.x, v.y, v.z], i * 3);
      box.expandByPoint(v);
      if (na) {
        v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
        nor.set([v.x, v.y, v.z], i * 3);
      }
    }
    P.push(pos);
    Nn.push(nor);
  }
  const size = box.getSize(new THREE.Vector3());
  const res = Math.min(0.3, Math.max(0.08, Math.max(size.x, size.y, size.z) / 150));
  const pad = 3;
  const o = box.min.clone().subScalar(pad);
  const nx = Math.ceil((size.x + pad * 2) / res);
  const ny = Math.ceil((size.y + pad * 2) / res);
  const nz = Math.ceil((size.z + pad * 2) / res);
  const grid = new Uint8Array(nx * ny * nz);
  const mark = (x, y, z) => {
    const i = Math.floor((x - o.x) / res);
    const j = Math.floor((y - o.y) / res);
    const k = Math.floor((z - o.z) / res);
    grid[(k * ny + j) * nx + i] = 1;
  };
  // rải điểm trên từng tam giác với bước nhỏ hơn cỡ ô
  meshes.forEach((m, mi) => {
    const pos = P[mi];
    const idx = m.geometry.index;
    const tri = idx ? idx.count / 3 : pos.length / 9;
    for (let t = 0; t < tri; t++) {
      const a = (idx ? idx.getX(t * 3) : t * 3) * 3;
      const b = (idx ? idx.getX(t * 3 + 1) : t * 3 + 1) * 3;
      const c = (idx ? idx.getX(t * 3 + 2) : t * 3 + 2) * 3;
      const e = Math.max(
        Math.hypot(pos[a] - pos[b], pos[a + 1] - pos[b + 1], pos[a + 2] - pos[b + 2]),
        Math.hypot(pos[a] - pos[c], pos[a + 1] - pos[c + 1], pos[a + 2] - pos[c + 2]),
      );
      const n = Math.min(60, Math.ceil(e / (res * 0.7)));
      for (let u = 0; u <= n; u++) {
        for (let w = 0; w <= n - u; w++) {
          const s = u / Math.max(1, n);
          const q = w / Math.max(1, n);
          const r = 1 - s - q;
          mark(pos[a] * r + pos[b] * s + pos[c] * q, pos[a + 1] * r + pos[b + 1] * s + pos[c + 1] * q, pos[a + 2] * r + pos[b + 2] * s + pos[c + 2] * q);
        }
      }
    }
  });
  const reach = 2.6;
  const step = res * 1.1;
  const steps = Math.ceil(reach / step);
  return meshes.map((m, mi) => {
    const pos = P[mi];
    const nor = Nn[mi];
    const n = pos.length / 3;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const px = pos[i * 3];
      const py = pos[i * 3 + 1];
      const pz = pos[i * 3 + 2];
      const qx = nor[i * 3];
      const qy = nor[i * 3 + 1];
      const qz = nor[i * 3 + 2];
      let occ = 0;
      let sum = 0;
      for (const d of AO_DIRS) {
        const cos = d[0] * qx + d[1] * qy + d[2] * qz;
        if (cos < 0.08) continue;
        sum += cos;
        let x = px + qx * res * 2;
        let y = py + qy * res * 2;
        let z = pz + qz * res * 2;
        for (let k = 1; k <= steps; k++) {
          x += d[0] * step;
          y += d[1] * step;
          z += d[2] * step;
          const gi = Math.floor((x - o.x) / res);
          const gj = Math.floor((y - o.y) / res);
          const gk = Math.floor((z - o.z) / res);
          if (gi < 0 || gj < 0 || gk < 0 || gi >= nx || gj >= ny || gk >= nz) break;
          if (grid[(gk * ny + gj) * nx + gi]) {
            occ += cos * (1 - (k / steps) * 0.5);
            break;
          }
        }
      }
      const a = sum > 0 ? 1 - occ / sum : 1;
      out[i] = 0.28 + 0.72 * Math.pow(a, 1.3);
    }
    return out;
  });
}

/** Tô một màu cho vật liệu dùng màu theo đỉnh (vật liệu miệng phụt). */
function tint(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}

/**
 * Phần động của F-35B (STOVL): cửa quạt nâng lớn sau buồng lái (bản lề phía sau, mở lên),
 * cánh quạt nâng, hai cửa hút gió phụ, hai cửa bụng mở sang hai bên, miệng phụt xoay ba khớp
 * (3BSM, xoay xuống khoảng 95°) và càng đáp. userData.stovl(k, t) đặt cấu hình, k: 0 → 1.
 */
function stovlRig(g, paint) {
  const add = (mesh, parent = g) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const pivot = (x, y, z, parent = g) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    parent.add(p);
    return p;
  };
  const dark = MATS.dark();
  const frame = mat('#9aa0a6', { roughness: 0.5, metalness: 0.4 });

  // Cửa quạt nâng: tấm cong dài 2,6 m, bản lề ở mép sau (z = 1,6).
  const doorGeo = loft([[0, 0.05, 0.012, 0.012, 0, 2], [0.18, 0.46, 0.035, 0.02, 0, 4], [2.4, 0.5, 0.035, 0.02, 0, 4], [2.6, 0.42, 0.02, 0.02, 0, 4]], { seg: 24, sub: 2 });
  doorGeo.translate(0, 0, -2.6);
  const door = pivot(0, 1.08, 1.6);
  add(new THREE.Mesh(doorGeo, paint), door);
  // Hốc quạt và cánh quạt (chỉ hiện khi cửa mở).
  const well = add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 28).scale(1, 1, 2.3), dark));
  well.position.set(0, 1.052, 0.3);
  const fan = pivot(0, 1.062, 0.3);
  const blade = new THREE.BoxGeometry(0.06, 0.012, 0.44).translate(0, 0, 0.27);
  const blades = [];
  for (let i = 0; i < 18; i++) blades.push(blade.clone().rotateY((i / 18) * Math.PI * 2));
  blades.push(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 16));
  add(new THREE.Mesh(mergeGeos(blades), mat('#6c7076', { roughness: 0.35, metalness: 0.85 })), fan);

  // Hai cửa hút gió phụ sau cửa lớn.
  const aux = [-1, 1].map((sx) => {
    const p = pivot(sx * 0.27, 1.04, 2.75);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.025, 0.8).translate(0, 0, -0.4), paint), p);
    return p;
  });
  // Cửa bụng của luồng quạt: bản lề ở mép ngoài, mở xuống hai bên.
  const bellyWell = add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 1.9), dark));
  bellyWell.position.set(0, -0.865, 0.35);
  const belly = [-1, 1].map((sx) => {
    const p = pivot(sx * 0.6, -0.88, 0.35);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 2.0).translate(-sx * 0.29, 0, 0), paint), p);
    return p;
  });

  // Miệng phụt xoay ba khớp: mỗi khớp một khối cầu che khe hở khi gập.
  const NZ = '#6f6c68';
  const segGeo = tint(new THREE.CylinderGeometry(0.6, 0.6, 0.42, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.21), NZ);
  const ball = tint(new THREE.SphereGeometry(0.6, 24, 12), NZ);
  const nozMat = MATS.nozzle();
  const segs = [];
  let parent = g;
  let z = 7.5;
  for (let i = 0; i < 3; i++) {
    const s = pivot(0, 0, z, parent);
    add(new THREE.Mesh(ball, nozMat), s);
    if (i < 2) add(new THREE.Mesh(segGeo, nozMat), s);
    segs.push(s);
    parent = s;
    z = 0.4;
  }
  const tip = roundNozzle(0, 0, 0, 0.6, 0.85, 16);
  add(new THREE.Mesh(tip.shell, nozMat), segs[2]);
  add(new THREE.Mesh(tip.inner, MATS.inner()), segs[2]);
  g.userData.nozzles = [{ x: 0, y: 0, z: 0.85, r: 0.52, parent: segs[2] }];

  // Càng đáp: càng mũi và hai càng chính, bánh chạm đất ở y = -1,75.
  const gear = pivot(0, 0, 0);
  const gearParts = { strut: [], tire: [] };
  for (const [x, zc, r, top] of [[0, -4.6, 0.25, -0.45], [1.3, 1.6, 0.33, -0.5], [-1.3, 1.6, 0.33, -0.5]]) {
    const cy = -1.75 + r;
    gearParts.strut.push(new THREE.CylinderGeometry(0.07, 0.07, top - cy, 8).translate(x, (top + cy) / 2, zc));
    gearParts.tire.push(new THREE.CylinderGeometry(r, r, r * 0.65, 18).rotateZ(Math.PI / 2).translate(x, cy, zc));
  }
  add(new THREE.Mesh(mergeGeos(gearParts.strut), frame), gear);
  add(new THREE.Mesh(mergeGeos(gearParts.tire), dark), gear);
  g.userData.gear = gear;

  g.userData.stovl = (k, t) => {
    const e = k * k * (3 - 2 * k);
    door.rotation.x = 1.15 * e;
    for (const a of aux) a.rotation.x = 0.75 * e;
    belly[0].rotation.z = -1.35 * e;
    belly[1].rotation.z = 1.35 * e;
    for (const s of segs) s.rotation.x = 0.553 * e; // 3 × 0,553 ≈ 95°
    const open = k > 0.02;
    fan.visible = well.visible = bellyWell.visible = open;
    fan.rotation.y = t * 40 * k;
  };
  g.userData.stovl(0, 0);
}

// ---------- tàu chiến (hư cấu, không phù hiệu) ----------

// ---------- hoạ tiết tàu (vẽ canvas một lần, lặp lại) ----------

function shipRng(seed) {
  let v = seed;
  return () => ((v = (v * 16807) % 2147483647) / 2147483647);
}
function shipCanvasTex(N, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = N;
  draw(c.getContext('2d'), N);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Sàn bay: lớp phủ chống trượt lấm tấm, mảng mòn sáng tối, vệt lốp và vết dầu chạy dọc boong. */
const deckTex = () => shipCanvasTex(512, (x, N) => {
  const r = shipRng(5);
  x.fillStyle = '#9a9ea2';
  x.fillRect(0, 0, N, N);
  for (let i = 0; i < 40; i++) {
    const g = x.createRadialGradient(r() * N, r() * N, 0, 0, 0, 0);
    x.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + r() * 0.05})`;
    x.beginPath();
    x.ellipse(r() * N, r() * N, 20 + r() * 80, 10 + r() * 50, r() * 3, 0, Math.PI * 2);
    x.fill();
  }
  for (let i = 0; i < 26000; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + r() * 0.1})`;
    x.fillRect(r() * N, r() * N, 1, 1);
  }
  // vệt lốp đen dọc boong (trục v = z)
  for (let i = 0; i < 30; i++) {
    const cx = r() * N;
    const y0 = r() * N;
    x.strokeStyle = `rgba(15,15,15,${0.08 + r() * 0.15})`;
    x.lineWidth = 2 + r() * 3;
    x.beginPath();
    x.moveTo(cx, y0);
    x.quadraticCurveTo(cx + (r() - 0.5) * 20, y0 + 60, cx + (r() - 0.5) * 30, y0 + 120 + r() * 160);
    x.stroke();
  }
  for (let i = 0; i < 12; i++) {
    x.fillStyle = `rgba(20,18,15,${0.1 + r() * 0.15})`;
    x.beginPath();
    x.ellipse(r() * N, r() * N, 4 + r() * 14, 3 + r() * 9, r() * 3, 0, Math.PI * 2);
    x.fill();
  }
});
/** Mạn tàu: đường hàn tấm thép ngang dọc, vệt rỉ và muối chảy từ trên xuống. */
const hullTex = () => shipCanvasTex(512, (x, N) => {
  const r = shipRng(9);
  x.fillStyle = '#b4b8bc';
  x.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`;
    x.fillRect(r() * N, r() * N, 2, 2);
  }
  x.strokeStyle = 'rgba(0,0,0,0.13)';
  x.lineWidth = 1.5;
  for (let y = 0; y < N; y += 64) {
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(N, y);
    x.stroke();
  }
  for (let k = 0; k < 16; k++) {
    const xx = k * 32 + ((k % 2) * 16);
    x.beginPath();
    x.moveTo(xx, 0);
    x.lineTo(xx, N);
    x.stroke();
  }
  // vệt chảy: canvas y = 0 là phía trên mạn tàu
  for (let i = 0; i < 70; i++) {
    const xx = r() * N;
    const y0 = r() * N * 0.7;
    const len = 40 + r() * 200;
    const g = x.createLinearGradient(0, y0, 0, y0 + len);
    const rust = r() < 0.35;
    g.addColorStop(0, rust ? 'rgba(110,70,40,0.22)' : 'rgba(40,40,40,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(xx, y0, 1.5 + r() * 3, len);
  }
});
/** Thượng tầng: tấm ốp, cửa sập, vệt bẩn nhẹ. */
const topTex = () => shipCanvasTex(256, (x, N) => {
  const r = shipRng(13);
  x.fillStyle = '#c4c8cc';
  x.fillRect(0, 0, N, N);
  for (let i = 0; i < 3000; i++) {
    x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`;
    x.fillRect(r() * N, r() * N, 2, 2);
  }
  x.strokeStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < N; y += 42) x.strokeRect(0, y, N, 42);
  for (let i = 0; i < 4; i++) {
    const dx = r() * (N - 20);
    const dy = r() * (N - 30);
    x.fillStyle = 'rgba(60,64,68,0.5)';
    x.fillRect(dx, dy, 14, 24);
  }
});

const shipMats = () => ({
  hull: mat('#7b838a', { roughness: 0.72, metalness: 0.25, map: hullTex() }),
  deck: mat('#5d6266', { roughness: 0.92, metalness: 0.05, map: deckTex() }),
  top: mat('#7f868d', { roughness: 0.6, metalness: 0.25, map: topTex() }),
  dark: mat('#1c1f22', { roughness: 0.8, metalness: 0.2 }),
  line: mat('#e8e6dc', { roughness: 0.8, metalness: 0 }),
  yellow: mat('#d9b33a', { roughness: 0.8, metalness: 0 }),
  boot: mat('#2a2c2e', { roughness: 0.8, metalness: 0.1 }),
  red: mat('#8e2a22', { roughness: 0.7, metalness: 0.1 }),
  glass: mat('#0d1a24', { roughness: 0.1, metalness: 0.6, emissive: '#1a2a36' }),
  metal: mat('#9aa1a8', { roughness: 0.35, metalness: 0.8 }),
});
let SHIP_MATS = null;

const box = (w, h, d, x, y, z, ry = 0) => new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z);
const cyl = (r0, r1, h, x, y, z, seg = 12) => new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z);

/** Thân tàu: loft theo z, mũi nhọn hướng -z, mặt cắt gần hộp, đáy chìm dưới nước. */
function hull(st, wl) {
  return loft(st.map(([z, w, top, n = 3]) => [z, w, (top - (wl - 9)) / 2, (top - (wl - 9)) / 2, (top + wl - 9) / 2, n]), { seg: 28, sub: 3 });
}

/** Toạ độ hoạ tiết phẳng theo vị trí: sàn bay chiếu từ trên xuống, mạn và thượng tầng chiếu theo hướng mặt. */
function planarUV(geo, kind) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    if (kind === 'deck' || ay > 0.7) {
      uv[i * 2] = x / 40;
      uv[i * 2 + 1] = z / 40;
    } else {
      const s = kind === 'hull' ? 36 : 14;
      uv[i * 2] = (ax > 0.7 ? z : x + z) / s;
      uv[i * 2 + 1] = -y / (kind === 'hull' ? 22 : 14);
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

function buildShip(P, parts) {
  const g = new THREE.Group();
  for (const [k, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const geo = mergeGeos(list);
    if (k === 'deck' || k === 'hull' || k === 'top') planarUV(geo, k);
    const m = new THREE.Mesh(geo, P[k]);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** Tàu sân bay dài 260 m: sàn bay chéo, đảo chỉ huy mạn phải, máy bay đỗ trên sàn. Gốc toạ độ cao hơn mặt nước 12 m. */
function carrierModel() {
  const P = (SHIP_MATS ??= shipMats());
  const wl = -12;
  const parts = { hull: [], deck: [], top: [], dark: [], line: [], yellow: [], boot: [], red: [], glass: [], metal: [] };
  parts.hull.push(hull([[-132, 2, 6, 2], [-120, 11, 5.5], [-95, 17, 5], [-50, 20, 5], [90, 20, 5], [124, 18, 5], [130, 17, 5]], wl));
  parts.boot.push(hull([[-131, 2.4, wl + 1.2, 2], [-120, 11.4, wl + 1.2], [-95, 17.4, wl + 1.2], [-50, 20.4, wl + 1.2], [90, 20.4, wl + 1.2], [124, 18.4, wl + 1.2], [130.5, 17.4, wl + 1.2]], wl));
  // sàn bay: phần thẳng và phần chéo lệch về mạn trái, gờ mép sàn và lưới an toàn hai bên
  parts.deck.push(box(42, 1.2, 250, 2, 5.6, 2));
  parts.deck.push(box(34, 1.2, 170, -14, 5.62, 32, 0.16));
  parts.line.push(box(0.8, 0.1, 230, 2, 6.25, 2));
  parts.line.push(box(0.6, 0.1, 160, -14, 6.27, 32, 0.16));
  for (const sx of [-1, 1]) parts.yellow.push(box(0.4, 0.1, 150, -14 + sx * 15, 6.28, 32, 0.16));
  for (let z = -110; z < 0; z += 18) parts.line.push(box(0.5, 0.1, 8, 2 + 12, 6.25, z));
  for (const [x, z0, z1] of [[23.2, -118, 128], [-19.2, -100, -30]]) parts.dark.push(box(1.2, 0.5, z1 - z0, x, 5.4, (z0 + z1) / 2));
  // vạch vùng chạm bánh ở đuôi boong chéo: hai dải trắng ngang, khung chữ nhật chấm
  for (const d of [8, 40]) parts.line.push(box(30, 0.1, 0.8, -0.5 - 0.159 * d, 6.29, 116 - 0.987 * d, 0.16));
  // hai đường phóng (máy phóng) ở mũi: rãnh tối dài, tấm chắn luồng phụt dựng nghiêng phía sau
  for (const x of [-4, 10]) {
    parts.dark.push(box(0.6, 0.1, 85, x, 6.24, -78));
    parts.metal.push(box(1.6, 0.12, 2.2, x, 6.3, -118));
    parts.top.push(new THREE.BoxGeometry(10, 0.4, 4).rotateX(-1.0).translate(x, 7.4, -30));
  }
  // thang máy chở máy bay: viền ô vuông lớn ở mép sàn
  for (const [x, z] of [[19, -45], [19, 0], [-14, 60]]) {
    parts.dark.push(box(14, 0.08, 0.4, x, 6.26, z - 8));
    parts.dark.push(box(14, 0.08, 0.4, x, 6.26, z + 8));
    parts.dark.push(box(0.4, 0.08, 16, x - 7, 6.26, z));
  }
  // khoang chứa máy bay: cửa mở lớn tối ở mạn phải, ụ nhô (sponson) và dãy xuồng cứu sinh dưới mép sàn
  parts.dark.push(box(0.4, 7, 22, 20.3, -1, -2));
  parts.dark.push(box(0.4, 7, 22, 20.3, -1, 40));
  for (const z of [-95, -60, 70, 105]) parts.hull.push(box(5, 3, 14, 21, 3, z));
  for (let z = -80; z < 110; z += 9) {
    for (const sx of [-1, 1]) parts.metal.push(new THREE.CylinderGeometry(0.9, 0.9, 2.4, 8).rotateX(Math.PI / 2).translate(sx * 20.2, 3.6, z));
  }
  // mỏ neo ở mũi
  for (const sx of [-1, 1]) parts.dark.push(box(0.3, 2.2, 1.6, sx * 7.5, 1, -118));
  // Đảo chỉ huy mạn phải: khối dưới, tầng chỉ huy bay có dải cửa kính nghiêng, tầng lái tàu, cột buồm
  // mạng ăng-ten, hai mảng radar phẳng, đĩa radar xoay, đèn đỏ trên đỉnh.
  parts.top.push(box(9, 12, 32, 18, 12, 30));
  parts.top.push(box(8.4, 4.5, 24, 18, 20.2, 27));
  parts.glass.push(box(8.6, 1.4, 24.2, 18, 21, 27));
  parts.top.push(box(7.6, 4, 16, 18, 24.5, 24));
  parts.glass.push(box(7.8, 1.3, 16.2, 18, 25.2, 24));
  parts.top.push(box(7, 1, 18, 18, 27, 24));
  parts.glass.push(box(9.2, 1.1, 0.3, 18, 21, 15)); // kính mặt trước tầng chỉ huy bay
  for (const [z, ry] of [[15.9, 0], [32.1, Math.PI]]) {
    parts.top.push(box(4.6, 4.6, 0.5, 18, 15.5, z, ry));
    parts.dark.push(box(4, 4, 0.6, 18, 15.5, z, ry));
  }
  parts.top.push(cyl(0.45, 0.8, 14, 18, 34, 24));
  parts.metal.push(box(7, 0.25, 0.25, 18, 36, 24));
  parts.metal.push(box(4.5, 0.25, 0.25, 18, 39, 24));
  for (const sx of [-1, 1]) parts.metal.push(cyl(0.08, 0.08, 4, 18 + sx * 3.2, 37.8, 24, 5));
  parts.dark.push(box(3.6, 0.6, 1.4, 18, 30.5, 24));
  parts.top.push(new THREE.CylinderGeometry(1.8, 1.8, 0.3, 16).rotateZ(Math.PI / 2).translate(18, 32.2, 29));
  parts.red.push(cyl(0.3, 0.3, 0.6, 18, 41.3, 24, 8));
  // máy bay đỗ: thân dài, cánh gập dựng lên, hai đuôi đứng (dáng chung chung, không theo kiểu thật nào)
  const jet = [];
  jet.push(new THREE.CylinderGeometry(0.75, 0.9, 15, 8).rotateX(Math.PI / 2));
  jet.push(new THREE.ConeGeometry(0.75, 3, 8).rotateX(-Math.PI / 2).translate(0, 0, -9));
  jet.push(box(7.5, 0.25, 4.5, 0, 0, 1.5));
  for (const sx of [-1, 1]) {
    jet.push(new THREE.BoxGeometry(0.25, 2.6, 2.4).rotateZ(sx * -0.15).translate(sx * 3.9, 1.2, 2)); // đầu cánh gập dựng đứng
    jet.push(new THREE.BoxGeometry(0.2, 2.6, 2.4).rotateZ(sx * 0.4).translate(sx * 1.4, 1.6, 6)); // đuôi đứng chếch
    jet.push(box(2.8, 0.15, 1.8, sx * 1.6, 0.1, 7.2)); // đuôi ngang
  }
  jet.push(box(0.8, 0.5, 2.4, 0, 0.9, -5.5));
  const jetGeo = mergeGeos(jet);
  for (let i = 0; i < 6; i++) parts.dark.push(jetGeo.clone().rotateY(-0.6).translate(14, 7.3, -80 + i * 14));
  for (let i = 0; i < 4; i++) parts.dark.push(jetGeo.clone().rotateY(0.5).translate(12, 7.3, 70 + i * 13));
  // xe kéo và xe cứu hoả nhỏ trên sàn
  for (const [x, z] of [[8, -62], [16, 52], [-2, -95]]) parts.yellow.push(box(2, 1.2, 3.4, x, 6.8, z));
  parts.red.push(box(2.4, 2, 5, 21, 7.2, 48));
  return buildShip(P, parts);
}

/** Khu trục hạm dài 150 m: mũi cao, khối thượng tầng có mảng radar phẳng, tháp pháo mũi, ống khói, bãi trực thăng. Gốc cao hơn mặt nước 8 m. */
function destroyerModel() {
  const P = (SHIP_MATS ??= shipMats());
  const wl = -8;
  const parts = { hull: [], deck: [], top: [], dark: [], line: [], yellow: [], boot: [] };
  parts.hull.push(hull([[-76, 0.6, 4, 2], [-60, 6, 3], [-35, 9, 1.5], [40, 9, 1], [70, 8, 1], [75, 7.6, 1]], wl));
  parts.boot.push(hull([[-75.5, 0.9, wl + 1, 2], [-60, 6.4, wl + 1], [-35, 9.4, wl + 1], [40, 9.4, wl + 1], [70, 8.4, wl + 1], [75.5, 8, wl + 1]], wl));
  parts.deck.push(box(14, 0.4, 20, 0, 1.3, 62));
  parts.line.push(box(8, 0.1, 0.5, 0, 1.55, 62));
  parts.line.push(box(0.5, 0.1, 8, 0, 1.55, 62));
  // thượng tầng
  parts.top.push(box(13, 9, 36, 0, 6, -6));
  parts.top.push(box(10, 6, 14, 0, 13, -14));
  parts.dark.push(box(10.2, 1.3, 4, 0, 14.5, -20.5));
  for (const [x, z, ry] of [[5.2, -14, 0], [-5.2, -14, 0]]) parts.top.push(box(0.4, 5, 6, x, 13, z, ry));
  parts.top.push(cyl(0.6, 0.9, 20, 0, 26, -10));
  parts.top.push(box(9, 0.6, 0.6, 0, 31, -10));
  parts.top.push(box(5, 7, 9, 0, 8, 18));
  parts.dark.push(box(4.2, 0.6, 7.6, 0, 11.7, 18));
  // pháo mũi và ô phóng tên lửa
  parts.top.push(box(4.5, 2.6, 6, 0, 3.6, -44));
  parts.top.push(new THREE.CylinderGeometry(0.25, 0.3, 7, 8).rotateX(Math.PI / 2).translate(0, 3.8, -50));
  parts.dark.push(box(7, 0.5, 9, 0, 2.2, -32));
  parts.dark.push(box(7, 0.5, 7, 0, 1.6, 40));
  return buildShip(P, parts);
}

export function shipModel(type) {
  return type === 'carrier' ? carrierModel() : destroyerModel();
}

/** Tên lửa hành trình hư cấu: thân dài 6 m, cánh gấp ngang, lửa phụt sau đuôi. */
export function cruiseModel() {
  const g = new THREE.Group();
  const parts = [missileGeo(6, 0.28)];
  parts.push(box(3.2, 0.06, 0.7, 0, 0, 0.2));
  const m = new THREE.Mesh(mergeGeos(parts), mat('#8c9298', { roughness: 0.5, metalness: 0.3 }));
  m.castShadow = true;
  g.add(m);
  const flame = glowSprite(new THREE.Color(5, 2.6, 1.2), 3.2);
  flame.position.z = 3.3;
  g.add(flame);
  return g;
}

// ---------- vũ khí, hiệu ứng ----------

export function missileModel(enemy) {
  const g = new THREE.Group();
  const geo = missileGeo(3, 0.12);
  const m = new THREE.Mesh(geo, enemy ? mat('#9aa0a8', { roughness: 0.5, metalness: 0.3 }) : MISSILE());
  g.add(m);
  const flame = glowSprite(new THREE.Color(5, 2.6, 1.2), 2.2);
  flame.position.z = 1.8;
  g.add(flame);
  return g;
}

/** Đảo đồi thấp: khối cầu méo theo nhiễu, tô màu cát → cỏ → đá theo độ cao. */
export function islandModel(seed, radius, height) {
  let s = seed * 7919 + 13;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const geo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = geo.attributes.position;
  const bumps = Array.from({ length: 6 }, () => ({ a: r() * Math.PI * 2, f: 1 + Math.floor(r() * 4), k: 0.1 + r() * 0.2 }));
  const colors = [];
  const sand = new THREE.Color('#d8c48f');
  const grass = new THREE.Color('#3f7d3a');
  const forest = new THREE.Color('#2b5a2c');
  const rock = new THREE.Color('#7b7468');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    let k = 1;
    for (const b of bumps) k += Math.sin(ang * b.f + b.a) * b.k;
    const hNoise = 1 + (r() - 0.5) * 0.25;
    pos.setXYZ(i, x * radius * k, y * height * hNoise * (0.7 + 0.3 * k), z * radius * k);
    const t = y;
    const c = t < 0.08 ? sand : t < 0.45 ? grass.clone().lerp(forest, r()) : forest.clone().lerp(rock, (t - 0.45) * 1.6);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }));
  m.receiveShadow = true;
  m.position.y = -height * 0.08;
  return m;
}

/** Đảo căn cứ: đảo thấp có đường băng và vài nhà chứa máy bay. */
export function baseModel() {
  const g = new THREE.Group();
  g.add(islandModel(3, 900, 40));
  const runway = new THREE.Mesh(new THREE.BoxGeometry(60, 2, 1400), mat('#3d4148', { roughness: 0.9, metalness: 0 }));
  runway.position.y = 30;
  g.add(runway);
  for (let i = -600; i <= 600; i += 60) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 25), mat('#f1f5f9', { roughness: 0.6, metalness: 0 }));
    dash.position.set(0, 31.1, i);
    g.add(dash);
  }
  for (let i = 0; i < 4; i++) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 70, 16, 1, false, 0, Math.PI), mat('#8b939c', { roughness: 0.7 }));
    h.rotation.z = Math.PI / 2;
    h.rotation.y = Math.PI / 2;
    h.position.set(110, 30, -300 + i * 90);
    g.add(h);
  }
  return g;
}

// ---------- mục tiêu mặt đất của địch (hư cấu, nhiệm vụ chế áp phòng không và tấn công mặt đất) ----------

const GROUND_MATS = () => ({
  olive: mat('#565b45', { roughness: 0.8, metalness: 0.15 }),
  dark: mat('#2b2e2a', { roughness: 0.85, metalness: 0.2 }),
  tire: mat('#151515', { roughness: 0.95, metalness: 0 }),
  can: mat('#6a6f58', { roughness: 0.7, metalness: 0.2 }),
  concrete: mat('#8e9088', { roughness: 0.95, metalness: 0 }),
  tank: mat('#a9adaa', { roughness: 0.55, metalness: 0.35 }),
  sand: mat('#8b7d5c', { roughness: 1, metalness: 0 }),
  glass: mat('#1d2a33', { roughness: 0.2, metalness: 0.6 }),
  burnt: mat('#1a1918', { roughness: 1, metalness: 0 }),
});

/** Xe tải 6 bánh: thân, cabin, bánh. Gốc ở mặt đất, mũi về -z. */
function truck(P, len = 9, w = 2.5) {
  P.olive.push(box(w, 1.2, len, 0, 1.6, 0.5), box(w, 1.6, 2.2, 0, 2.0, -len / 2 + 0.6));
  P.glass.push(box(w * 0.9, 0.6, 0.05, 0, 2.4, -len / 2 - 0.52));
  for (const z of [-len / 2 + 1.2, len * 0.1, len / 2 - 0.8]) {
    for (const sx of [-1, 1]) P.tire.push(new THREE.CylinderGeometry(0.55, 0.55, 0.45, 12).rotateZ(Math.PI / 2).translate(sx * (w / 2 - 0.1), 0.55, z));
  }
}

/** Thân xe bánh xích: thân dưới vát, xích hai bên với bánh chịu lực. Gốc ở mặt đất, mũi về -z. */
function tracked(P, len = 7, w = 3.4) {
  P.olive.push(box(w * 0.78, 1.0, len, 0, 1.35, 0), box(w * 0.74, 0.5, len * 0.9, 0, 0.75, 0));
  P.olive.push(new THREE.BoxGeometry(w * 0.78, 0.6, 1.2).rotateX(-0.5).translate(0, 1.1, -len / 2 + 0.15)); // tấm giáp mũi vát
  for (const sx of [-1, 1]) {
    P.tire.push(box(0.62, 0.95, len * 1.02, sx * (w / 2 - 0.31), 0.55, 0));
    for (let i = 0; i < 6; i++) P.dark.push(new THREE.CylinderGeometry(0.36, 0.36, 0.66, 10).rotateZ(Math.PI / 2).translate(sx * (w / 2 - 0.31), 0.45, -len * 0.4 + (i * len * 0.8) / 5));
    P.olive.push(box(0.7, 0.08, len, sx * (w / 2 - 0.3), 1.1, 0)); // chắn bùn
  }
}

/**
 * Mô hình mục tiêu mặt đất theo loại (war.js GROUND). wrecked: xác cháy đen, sập thấp.
 * friendly: xe của quân ta (sơn khác, chỉ để trang trí ở đầu cầu).
 * userData.turret: phần xoay theo hướng ngắm (bệ phóng, pháo); userData.spin: ăng-ten radar quay.
 */
export function groundModel(type, wrecked = false, friendly = false) {
  const M = GROUND_MATS();
  if (friendly) M.olive = M.can = mat('#6b6650', { roughness: 0.85, metalness: 0.15 });
  const P = { olive: [], dark: [], tire: [], can: [], concrete: [], tank: [], sand: [], glass: [] };
  const T = { olive: [], dark: [], can: [] };
  let spinGeo = null;
  let erector = null;
  if (type === 'sam') {
    truck(P, 10);
    // bệ phóng 4 ống chứa tên lửa nghiêng lên, xoay theo hướng ngắm
    const tilt = 0.75;
    for (const [x, y] of [[-0.55, 0], [0.55, 0], [-0.55, 1.0], [0.55, 1.0]]) {
      T.can.push(new THREE.CylinderGeometry(0.42, 0.42, 7, 12).rotateX(tilt - Math.PI / 2).translate(x, 3.6 + y + Math.sin(tilt) * 0.5, 1.6));
    }
    T.dark.push(box(2.4, 0.4, 2, 0, 2.5, 2.6));
  } else if (type === 'tank') {
    // xe tăng chiến đấu chủ lực chung chung (không mô phỏng mẫu thật): tháp pháo dẹt vát, pháo nòng dài
    tracked(P, 7, 3.4);
    T.olive.push(new THREE.CylinderGeometry(1.25, 1.55, 0.8, 8).translate(0, 2.25, 0.3), box(2.4, 0.7, 1.4, 0, 2.2, 1.5));
    T.dark.push(new THREE.CylinderGeometry(0.1, 0.13, 5.2, 10).rotateX(Math.PI / 2).translate(0, 2.3, -3.6), new THREE.CylinderGeometry(0.2, 0.2, 0.9, 10).rotateX(Math.PI / 2).translate(0, 2.3, -1.6));
    T.can.push(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 10).translate(0.55, 2.8, 0.6), box(0.5, 0.35, 0.5, -0.6, 2.8, 0.4));
  } else if (type === 'arty') {
    // pháo tự hành: tháp pháo hộp lớn ở phía sau, nòng dài nâng cao
    tracked(P, 7.6, 3.4);
    T.olive.push(box(3, 1.9, 3.8, 0, 2.75, 1.2));
    T.dark.push(new THREE.CylinderGeometry(0.13, 0.17, 7, 10).rotateX(-(Math.PI / 2 - 0.55)).translate(0, 4.9, -3.8), box(0.9, 0.9, 0.8, 0, 3.1, -0.8));
  } else if (type === 'truck') {
    // xe tải tiếp tế: cabin, thùng hàng phủ bạt khung vòm
    truck(P, 9);
    P.can.push(box(2.5, 2.2, 5.6, 0, 3.3, 1.4));
    for (const z of [-1.2, 0.6, 2.4, 4.0]) P.dark.push(box(2.6, 0.12, 0.12, 0, 4.45, z));
  } else if (type === 'tel') {
    // Bệ phóng di động tên lửa đạn đạo (hư cấu, kiểu xe 8 bánh tải nặng): cabin rộng phía trước, giá dựng ở sau,
    // tên lửa nằm ngang khi chạy, dựng đứng trước khi phóng (userData.erector xoay quanh trục ngang ở đuôi xe).
    const L = 14;
    const W = 3.1;
    P.olive.push(box(W, 1.0, L, 0, 1.5, 0), box(W, 2.0, 2.6, 0, 2.2, -L / 2 + 1.3));
    P.glass.push(box(W * 0.9, 0.7, 0.05, 0, 2.7, -L / 2 - 0.02));
    for (let i = 0; i < 4; i++) {
      const z = -L / 2 + 1.6 + i * 2.1 + (i > 1 ? 2.2 : 0);
      for (const sx of [-1, 1]) P.tire.push(new THREE.CylinderGeometry(0.72, 0.72, 0.55, 14).rotateZ(Math.PI / 2).translate(sx * (W / 2 - 0.12), 0.72, z));
    }
    P.dark.push(box(0.5, 0.9, 0.9, -1.1, 2.4, L / 2 - 0.5), box(0.5, 0.9, 0.9, 1.1, 2.4, L / 2 - 0.5)); // chân chống thuỷ lực
    erector = { pivotZ: L / 2 - 0.6, pivotY: 2.4, len: 11.5 };
  } else if (type === 'radar') {
    P.olive.push(box(3, 2.6, 7, 0, 1.3, 0));
    P.dark.push(new THREE.CylinderGeometry(0.35, 0.45, 6, 10).translate(0, 5.6, 0));
    spinGeo = mergeGeos([box(9, 3.2, 0.35, 0, 0, 0).rotateX(-0.25), box(0.6, 0.6, 1.2, 0, -0.4, 0.5)]);
  } else if (type === 'aaa') {
    // ụ bao cát tròn, giữa là pháo hai nòng xoay
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      P.sand.push(box(2.6, 1.1, 1.0, Math.sin(a) * 5, 0.55, Math.cos(a) * 5, a));
    }
    T.olive.push(new THREE.CylinderGeometry(1.4, 1.6, 1.2, 14).translate(0, 1.1, 0), box(2.2, 1.4, 2.2, 0, 2.2, 0.2));
    for (const sx of [-0.45, 0.45]) T.dark.push(new THREE.CylinderGeometry(0.12, 0.14, 4.5, 8).rotateX(Math.PI / 2 - 0.6).translate(sx, 3.6, -1.6));
  } else if (type === 'depot') {
    // ba bồn chứa nhiên liệu nắp vòm, đường ống nối
    for (const [x, z] of [[-9, -4], [0, 5], [9, -4]]) {
      P.tank.push(new THREE.CylinderGeometry(5.5, 5.5, 8, 24).translate(x, 4, z));
      P.tank.push(new THREE.SphereGeometry(5.5, 24, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1).translate(x, 8, z));
      P.dark.push(new THREE.CylinderGeometry(5.6, 5.6, 0.35, 24).translate(x, 2.2, z));
    }
    P.dark.push(new THREE.CylinderGeometry(0.35, 0.35, 18, 8).rotateZ(Math.PI / 2).translate(0, 1, -4));
    P.concrete.push(box(30, 0.4, 22, 0, 0.2, 0));
  } else if (type === 'hangar') {
    // nhà chứa máy bay kiên cố: vòm bê tông nửa trụ, cửa trước tối
    P.concrete.push(new THREE.CylinderGeometry(10, 10, 26, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, 0, 0));
    P.dark.push(new THREE.CylinderGeometry(9.6, 9.6, 0.3, 24, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, 0, -13.05));
    P.concrete.push(box(22, 0.4, 34, 0, 0.2, -3));
  } else {
    // sở chỉ huy: khối bê tông hai tầng, cột ăng-ten, vòm radar nhỏ
    P.concrete.push(box(24, 6, 16, 0, 3, 0), box(12, 3.5, 9, 3, 7.7, 1));
    P.glass.push(box(10, 1, 0.1, 3, 8, -3.55));
    for (const [x, h] of [[-9, 16], [-6, 12]]) P.dark.push(new THREE.CylinderGeometry(0.18, 0.28, h, 6).translate(x, 6 + h / 2, -4));
    P.tank.push(new THREE.SphereGeometry(2.2, 16, 10).translate(7, 10.6, 3));
  }
  const g = new THREE.Group();
  const add = (list, m, parent = g) => {
    if (!list.length) return null;
    const mesh = new THREE.Mesh(mergeGeos(list), wrecked ? M.burnt : m);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  for (const [k, list] of Object.entries(P)) add(list, M[k]);
  if (T.olive.length || T.dark.length || T.can.length) {
    const turret = new THREE.Group();
    for (const [k, list] of Object.entries(T)) add(list, M[k], turret);
    g.add(turret);
    g.userData.turret = turret;
  }
  if (spinGeo) {
    const spin = new THREE.Group();
    spin.position.y = 9;
    add([spinGeo], M.dark, spin);
    g.add(spin);
    g.userData.spin = spin;
  }
  if (erector && !wrecked) {
    // giá dựng + tên lửa: gốc ở trục xoay đuôi xe, nằm ngang hướng về mũi xe (−z); xoay x âm là dựng lên
    const pivot = new THREE.Group();
    pivot.position.set(0, erector.pivotY, erector.pivotZ);
    const frame = new THREE.Mesh(mergeGeos([box(0.25, 0.3, erector.len, -0.75, 0, -erector.len / 2), box(0.25, 0.3, erector.len, 0.75, 0, -erector.len / 2)]), M.dark);
    pivot.add(frame);
    const missile = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, erector.len - 1.6, 16).rotateX(Math.PI / 2).translate(0, 0.75, -erector.len / 2 + 0.3), mat('#d6d8d2', { roughness: 0.5, metalness: 0.2 }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.9, 16).rotateX(-Math.PI / 2).translate(0, 0.75, -erector.len - 0.15), mat('#3b3f3a', { roughness: 0.6 }));
    for (const m of [body, nose]) m.castShadow = true;
    missile.add(body, nose);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(box(0.08, 0.9, 1.1, 0, 0, 0), M.dark);
      fin.position.set(Math.sin((i * Math.PI) / 2) * 0.75, 0.75 + Math.cos((i * Math.PI) / 2) * 0.75, -0.6);
      fin.rotation.z = (i * Math.PI) / 2;
      missile.add(fin);
    }
    pivot.add(missile);
    g.add(pivot);
    g.userData.erector = pivot;
    g.userData.missile = missile;
  }
  // xác: sập thấp, nghiêng lệch
  if (wrecked) {
    g.scale.set(1, 0.35, 1);
    g.rotation.z = 0.08;
  }
  return g;
}

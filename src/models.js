// Mô hình 3D dựng hoàn toàn bằng code: 4 tiêm kích có thật (dáng đơn giản hoá nhưng giữ đặc điểm
// nhận dạng), UAV địch hư cấu, đảo, mây, mặt biển. Máy bay hướng về -z, đơn vị mét.

import * as THREE from '../vendor/three/three.module.js';
import { mergeModel } from './gfx/merge.js';
import { SCHEMES, glowTexture, panelNormal, schemeMap } from './gfx/textures.js';

const matCache = new Map();
export function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35, ...opts }));
  return matCache.get(key);
}
const GLASS = () => mat('#1d2b3a', { roughness: 0.08, metalness: 0.9 });
const DARK = () => mat('#22262b', { roughness: 0.7, metalness: 0.4 });
const NOZZLE = () => mat('#4a4744', { roughness: 0.45, metalness: 0.85 });

/** Thân: tiện tròn từ biên dạng [z, bán kính], z âm là mũi. */
function fuselage(profile, color, sx = 1, sy = 1) {
  // LatheGeometry quay quanh trục y; điểm (r, y). Đặt y = -z rồi xoay để mũi về -z.
  const pts = profile.map(([z, r]) => new THREE.Vector2(Math.max(0.001, r), -z)).reverse();
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.rotateX(-Math.PI / 2);
  geo.scale(sx, sy, 1);
  return new THREE.Mesh(geo, mat(color));
}

/** Tấm phẳng (cánh, đuôi ngang) từ các điểm [sải x, vị trí dọc thân z] của nửa phải, tự lấy đối xứng. */
function wings(half, color, y = 0, thick = 0.18, mirror = true) {
  const g = new THREE.Group();
  for (const s of mirror ? [1, -1] : [1]) {
    const shape = new THREE.Shape();
    half.forEach(([x, z], i) => (i ? shape.lineTo(s * x, -z) : shape.moveTo(s * x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2); // hình (x, y) → (x, -z), độ dày theo y
    geo.translate(0, y - thick / 2, 0);
    g.add(new THREE.Mesh(geo, mat(color)));
  }
  return g;
}

/**
 * Đuôi đứng từ các điểm [z dọc thân, chiều cao y], điểm đầu và cuối là chân đuôi. Chân được kéo dài
 * xuống thêm `root` mét để cắm ngập vào thân (thân thon dần về sau nên không để hở khe).
 */
function fin(pts, color, x = 0, y = 0, cant = 0, thick = 0.16, root = 0.8) {
  const shape = new THREE.Shape();
  const first = pts[0];
  const last = pts[pts.length - 1];
  const outline = [...pts, [last[0], last[1] - root], [first[0], first[1] - root]];
  outline.forEach(([z, h], i) => (i ? shape.lineTo(z, h) : shape.moveTo(z, h)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick / 2);
  geo.rotateY(-Math.PI / 2); // xoay -90° quanh y: trục x của hình → trục z thật (đuôi nằm ở z dương), độ dày theo x
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, 0);
  m.rotation.z = -cant;
  return m;
}

function canopy(z, len, w, h, y) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), GLASS());
  m.scale.set(w, h, len);
  m.position.set(0, y, z);
  return m;
}

function cylZ(r1, r2, length, material, x, y, z, seg = 14) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, length, seg, 1, true), material);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

function finish(g, nozzles) {
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  g.userData.nozzles = nozzles; // [{x, y, z, r}] để gắn lửa đốt sau
  return g;
}

/** MiG-21: thân ống tròn, cửa hút gió ở mũi có nón chống sốc, cánh tam giác. */
function mig21(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-7.3, 0.46], [-6.6, 0.58], [-4, 0.72], [0, 0.76], [4.5, 0.7], [6.9, 0.56], [7.2, 0.52]], c));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.1, 14), DARK());
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -7.5;
  g.add(cone);
  g.add(cylZ(0.46, 0.46, 0.2, DARK(), 0, 0, -7.25));
  g.add(canopy(-3.6, 1.5, 0.42, 0.55, 0.5));
  // gáy lưng chạy từ buồng lái về đuôi
  g.add(fuselage([[-3.2, 0.01], [-2.4, 0.28], [4.5, 0.26], [5.5, 0.01]], c, 0.9, 1).translateY(0.62));
  g.add(wings([[0.6, -1.4], [3.6, 3.4], [3.6, 3.9], [0.6, 4.1]], c, -0.15));
  g.add(wings([[0.5, 4.8], [1.9, 6.4], [1.9, 6.8], [0.5, 6.9]], c, 0));
  g.add(fin([[2.6, 0.6], [6.4, 3.4], [7.0, 3.4], [7.1, 0.6]], c, 0, 0));
  g.add(cylZ(0.5, 0.55, 0.6, NOZZLE(), 0, 0, 7.4));
  return finish(g, [{ x: 0, y: 0, z: 7.7, r: 0.48 }]);
}

/** F-5E: mũi nhọn dài, hai động cơ nhỏ sát nhau, cánh hình thang có gờ gốc cánh (LERX). */
function f5e(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-7.4, 0.02], [-5.5, 0.42], [-3, 0.66], [0, 0.82], [5, 0.78], [7, 0.66]], c, 1.15, 0.85));
  g.add(canopy(-3.4, 1.4, 0.4, 0.5, 0.45));
  for (const s of [1, -1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 2.6), mat(c));
    intake.position.set(s * 0.82, -0.05, -0.8);
    g.add(intake);
    g.add(cylZ(0.34, 0.36, 0.6, NOZZLE(), s * 0.36, 0, 7.2));
  }
  g.add(wings([[0.6, -2.0], [1.1, -0.4], [4.0, 1.6], [4.0, 2.3], [0.6, 2.7]], c, -0.18));
  for (const s of [1, -1]) g.add(cylZ(0.08, 0.08, 2.4, mat('#e5e7eb'), s * 4.05, -0.18, 1.2)); // tên lửa ở đầu cánh
  g.add(wings([[0.5, 4.9], [2.2, 6.2], [2.2, 6.7], [0.5, 6.8]], c, 0.05));
  g.add(fin([[2.4, 0.6], [5.6, 2.9], [6.5, 2.9], [6.8, 0.6]], c));
  return finish(g, [{ x: 0.36, y: 0, z: 7.5, r: 0.32 }, { x: -0.36, y: 0, z: 7.5, r: 0.32 }]);
}

/** F-16: cửa hút gió dưới bụng, buồng lái kính liền khối nhô cao, cánh tam giác cụt, một đuôi đứng. */
function f16(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-7.6, 0.04], [-5.8, 0.5], [-3.5, 0.78], [0, 0.9], [4.5, 0.84], [7.1, 0.58]], c, 1.1, 0.9));
  g.add(canopy(-4.1, 1.7, 0.45, 0.7, 0.45));
  const intake = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 3.6), mat(c));
  intake.position.set(0, -0.85, -1.4);
  g.add(intake);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.62), DARK());
  mouth.position.set(0, -0.85, -3.21);
  mouth.rotation.y = Math.PI;
  g.add(mouth);
  g.add(wings([[0.6, -3.0], [1.2, -0.6], [4.7, 2.0], [4.7, 2.8], [0.8, 3.2]], c, -0.05));
  for (const s of [1, -1]) g.add(cylZ(0.08, 0.08, 2.6, mat('#e5e7eb'), s * 4.8, -0.05, 2.0));
  g.add(wings([[0.6, 4.8], [2.8, 6.3], [2.8, 6.9], [0.6, 7.0]], c, -0.05));
  g.add(fin([[2.4, 0.7], [5.8, 3.8], [6.7, 3.8], [7.0, 0.7]], c));
  g.add(cylZ(0.55, 0.62, 0.8, NOZZLE(), 0, 0, 7.4));
  return finish(g, [{ x: 0, y: 0, z: 7.8, r: 0.55 }]);
}

/** Su-30 (và Su-35): thân nâng rộng, hai động cơ cách xa nhau, hai đuôi đứng. Su-30 buồng lái hai chỗ dài. */
function su30(c, twoSeat = true) {
  const g = new THREE.Group();
  g.add(fuselage([[-10.8, 0.05], [-9, 0.55], [-6.5, 0.9], [-3, 1.0], [0, 0.95], [6, 0.7], [9.2, 0.35]], c, 1, 0.95));
  g.add(twoSeat ? canopy(-6.6, 2.4, 0.55, 0.75, 0.55) : canopy(-7.0, 1.6, 0.55, 0.75, 0.55));
  // thân nâng phẳng nối hai động cơ (dáng "mái chèo" đặc trưng họ Su-27)
  g.add(wings([[0.5, -6.8], [2.0, -3.0], [2.4, 0], [2.4, 6.0], [0.6, 7.0]], c, -0.25, 0.5));
  for (const s of [1, -1]) {
    g.add(fuselage([[-2.5, 0.55], [0, 0.78], [6, 0.78], [8.6, 0.68]], c).translateX(s * 1.45).translateY(-0.45));
    const intake = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 3.2), mat(c));
    intake.position.set(s * 1.45, -0.75, -3.0);
    g.add(intake);
    g.add(cylZ(0.62, 0.68, 0.9, NOZZLE(), s * 1.45, -0.45, 9.0));
    g.add(fin([[4.2, 0.6], [7.6, 4.2], [8.8, 4.2], [9.1, 0.6]], c, s * 2.1, 0.1, s * 0.26));
  }
  g.add(wings([[2.2, -1.0], [7.3, 3.4], [7.3, 4.6], [2.3, 4.8]], c, -0.2));
  for (const s of [1, -1]) g.add(cylZ(0.09, 0.09, 3, mat('#e5e7eb'), s * 7.35, -0.2, 3.3));
  g.add(wings([[2.0, 6.6], [5.0, 8.6], [5.0, 9.3], [2.0, 9.1]], c, -0.35));
  const sting = new THREE.Mesh(new THREE.ConeGeometry(0.35, 2.5, 10), mat(c));
  sting.rotation.x = Math.PI / 2;
  sting.position.set(0, -0.2, 9.4);
  g.add(sting);
  return finish(g, [{ x: 1.45, y: -0.45, z: 9.45, r: 0.62 }, { x: -1.45, y: -0.45, z: 9.45, r: 0.62 }]);
}

/** Su-35S: cùng khung thân họ Su-27 với Su-30 nhưng một chỗ ngồi. */
const su35 = (c) => su30(c, false);

/** Miệng phụt dẹt hình chữ nhật (F-22). */
function flatNozzle(x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.9), NOZZLE());
  m.position.set(x, y, z);
  return m;
}

/** F-22: mũi có gờ sắc, cửa hút gió hai bên, cánh hình thoi, hai đuôi đứng chếch, miệng phụt dẹt. */
function f22(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-9.5, 0.05], [-7.5, 0.5], [-5, 0.8], [-2, 0.9], [3, 0.9], [7, 0.8], [8.9, 0.6]], c, 1.5, 0.62));
  g.add(canopy(-5.6, 2.0, 0.5, 0.62, 0.42));
  for (const s of [1, -1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.95, 4.6), mat(c));
    intake.position.set(s * 1.35, -0.1, -1.6);
    intake.rotation.z = s * 0.12;
    g.add(intake);
    g.add(flatNozzle(s * 0.7, 0, 9.2));
    g.add(fin([[4.0, 0.5], [6.4, 3.4], [7.6, 3.4], [8.4, 0.5]], c, s * 1.85, 0.2, s * 0.47));
  }
  g.add(wings([[1.2, -2.5], [6.8, 2.6], [6.8, 3.4], [2.0, 5.2]], c, -0.05, 0.22));
  g.add(wings([[1.6, 6.0], [5.2, 8.2], [5.2, 9.1], [1.6, 9.3]], c, -0.05));
  return finish(g, [{ x: 0.7, y: 0, z: 9.65, r: 0.42 }, { x: -0.7, y: 0, z: 9.65, r: 0.42 }]);
}

/** F-35: thân bầu, một động cơ, cửa hút gió hai bên, cánh hình thang, hai đuôi đứng chếch. */
function f35(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-7.8, 0.05], [-6, 0.55], [-3.5, 0.95], [0, 1.05], [4, 1.0], [6.8, 0.7], [7.6, 0.6]], c, 1.35, 0.8));
  g.add(canopy(-4.3, 1.8, 0.5, 0.7, 0.55));
  for (const s of [1, -1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.95, 3.6), mat(c));
    intake.position.set(s * 1.25, -0.05, -1.4);
    intake.rotation.z = s * 0.12;
    g.add(intake);
    g.add(fin([[3.2, 0.6], [5.4, 2.7], [6.4, 2.7], [6.9, 0.6]], c, s * 1.15, 0.3, s * 0.42));
  }
  g.add(wings([[1.2, -1.5], [5.3, 1.8], [5.3, 2.7], [1.4, 4.0]], c, -0.05, 0.22));
  g.add(wings([[1.0, 5.2], [3.4, 6.6], [3.4, 7.5], [1.0, 7.6]], c, -0.05));
  g.add(cylZ(0.6, 0.62, 0.8, NOZZLE(), 0, 0, 7.8));
  return finish(g, [{ x: 0, y: 0, z: 8.2, r: 0.55 }]);
}

/** Su-57: thân dẹt rộng, hai động cơ cách xa nhau, gờ gốc cánh di động, đuôi đứng nhỏ chếch. */
function su57(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-10, 0.05], [-8, 0.5], [-6, 0.8], [-3, 0.85], [0, 0.8], [6, 0.6], [9.5, 0.3]], c, 1.4, 0.7));
  g.add(canopy(-6.4, 2.0, 0.5, 0.65, 0.42));
  g.add(wings([[0.5, -6.5], [2.6, -4.0], [2.8, 0], [2.8, 6.5], [0.6, 7.5]], c, -0.25, 0.45));
  g.add(wings([[2.5, -5.5], [3.6, -4.2], [3.6, -3.6], [2.6, -3.2]], c, -0.2));
  for (const s of [1, -1]) {
    g.add(fuselage([[-3, 0.55], [0, 0.72], [6, 0.72], [8.6, 0.62]], c).translateX(s * 1.6).translateY(-0.4));
    g.add(cylZ(0.58, 0.62, 0.8, NOZZLE(), s * 1.6, -0.4, 9.0));
    g.add(fin([[5.0, 0.5], [7.4, 2.8], [8.4, 2.8], [8.9, 0.5]], c, s * 2.0, 0.05, s * 0.45));
  }
  g.add(wings([[2.6, -2.2], [7.0, 2.8], [7.0, 4.0], [2.6, 4.6]], c, -0.2));
  g.add(wings([[2.2, 6.2], [5.6, 8.6], [5.6, 9.3], [2.2, 9.4]], c, -0.35));
  return finish(g, [{ x: 1.6, y: -0.4, z: 9.4, r: 0.56 }, { x: -1.6, y: -0.4, z: 9.4, r: 0.56 }]);
}

/** Rafale: cánh tam giác, cánh mũi đặt sát phía trước, hai động cơ sát nhau, một đuôi đứng. */
function rafale(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-7.6, 0.05], [-6, 0.45], [-3.5, 0.75], [0, 0.85], [4.5, 0.85], [7, 0.62]], c, 1.2, 0.85));
  g.add(canopy(-4.2, 1.7, 0.42, 0.6, 0.48));
  for (const s of [1, -1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.75, 3.0), mat(c));
    intake.position.set(s * 0.85, -0.55, -1.4);
    g.add(intake);
    g.add(cylZ(0.4, 0.42, 0.6, NOZZLE(), s * 0.5, 0, 7.2));
  }
  g.add(wings([[0.8, -3.8], [2.6, -2.6], [2.6, -2.1], [0.8, -2.0]], c, 0.1));
  g.add(wings([[0.8, -1.5], [5.4, 3.6], [5.4, 4.2], [0.9, 5.4]], c, -0.15));
  for (const s of [1, -1]) g.add(cylZ(0.08, 0.08, 2.4, mat('#e5e7eb'), s * 5.45, -0.15, 3.0));
  g.add(fin([[2.4, 0.7], [5.6, 3.4], [6.4, 3.4], [7.0, 0.7]], c));
  return finish(g, [{ x: 0.5, y: 0, z: 7.5, r: 0.4 }, { x: -0.5, y: 0, z: 7.5, r: 0.4 }]);
}

/** UAV của phe địch hư cấu: thân thon, cánh thẳng dài, đuôi chữ V, cánh quạt đẩy. */
function drone(c) {
  const g = new THREE.Group();
  g.add(fuselage([[-4.2, 0.1], [-3.5, 0.45], [-1, 0.55], [2.5, 0.4], [3.6, 0.15]], c));
  g.add(wings([[0.4, -0.6], [7.5, 0.1], [7.5, 0.7], [0.4, 0.9]], c, 0.35, 0.12));
  for (const s of [1, -1]) {
    const v = fin([[2.4, 0.2], [3.2, 1.6], [3.6, 1.6], [3.6, 0.2]], c, 0, 0.1, s * 0.75, 0.1, 0.3);
    g.add(v);
  }
  const prop = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.05), DARK());
  prop.position.z = 3.75;
  prop.userData.keep = true;
  g.add(prop);
  g.userData.prop = prop;
  return finish(g, []);
}

const BUILDERS = { mig21, f5e, f16, su30, su35, f22, f35, su57, rafale, drone };

// Sơn theo từng loại (không có phù hiệu quốc gia). Kính phủ vàng cho các loại có lớp phủ thật.
const PAINT = { mig21: 'metal', f5e: 'gray2', f16: 'gray2', su30: 'splinter', su35: 'splinter', f22: 'ghost', f35: 'dark', su57: 'pixel', rafale: 'rafale', drone: 'drone' };
const GOLD_GLASS = new Set(['f16', 'f22', 'f35']);
const BODY = '#000001'; // màu tạm để nhận ra mảnh vỏ khi thay vật liệu

const skinCache = new Map();
function skin(scheme) {
  if (!skinCache.has(scheme)) {
    const sc = SCHEMES[scheme];
    skinCache.set(scheme, new THREE.MeshStandardMaterial({
      map: schemeMap(scheme), normalMap: panelNormal(), normalScale: new THREE.Vector2(0.7, 0.7),
      metalness: sc.metal, roughness: sc.rough,
    }));
  }
  return skinCache.get(scheme);
}
const glass = (gold) => mat(gold ? '#2e2a1c' : '#121a24', { roughness: 0.05, metalness: 1, envMapIntensity: 1.8 });
const light = (r, g, b) => {
  const key = `light${r},${g},${b}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), fog: false }));
  return matCache.get(key);
};

let glowTex = null;
function glowSprite(color, size) {
  glowTex ??= glowTexture();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}

/** Điểm ngoài cùng bên phải/trái của mô hình (đầu cánh) để gắn đèn. */
function wingtips(g) {
  let right = null;
  let left = null;
  const v = new THREE.Vector3();
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (!right || v.x > right.x) right = v.clone();
      if (!left || v.x < left.x) left = v.clone();
    }
  });
  return { right, left };
}

/** Phe ta: sơn riêng từng loại, đèn hàng hải. Phe địch: sơn xám đen, đèn đỏ trên đuôi. Gộp khối khi xong. */
export function aircraftModel(type, color, enemy = false) {
  const g = (BUILDERS[type] ?? f16)(BODY);
  const body = mat(BODY);
  const glassMat = GLASS();
  const paint = skin(enemy ? 'enemy' : PAINT[type] ?? 'gray2');
  const gl = glass(GOLD_GLASS.has(type) && !enemy);
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material === body) o.material = paint;
    else if (o.material === glassMat) o.material = gl;
  });
  const { right, left } = wingtips(g);
  const lights = [];
  const addLight = (p, rgb, glowCol, size) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), light(...rgb));
    m.position.copy(p);
    g.add(m);
    const s = glowSprite(glowCol, size);
    s.position.copy(p);
    lights.push(s);
  };
  if (enemy) {
    addLight(new THREE.Vector3(0, 1.4, 4), [6, 0.4, 0.3], '#ff3020', 3);
  } else if (type !== 'drone') {
    addLight(right.clone().setX(right.x + 0.1), [0.3, 5, 0.8], '#30ff70', 0.8);
    addLight(left.clone().setX(left.x - 0.1), [6, 0.3, 0.3], '#ff3030', 0.8);
  }
  const merged = mergeModel(g);
  for (const s of lights) merged.add(s);
  merged.userData.lights = lights;
  return merged;
}

// ---------- vũ khí, hiệu ứng ----------

export function missileModel(enemy) {
  const g = new THREE.Group();
  g.add(cylZ(0.12, 0.12, 3, mat(enemy ? '#9ca3af' : '#f1f5f9'), 0, 0, 0, 8));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 8), mat('#334155'));
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.7;
  g.add(nose);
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

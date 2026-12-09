// Thế giới 3D: dựng cảnh từ trạng thái game (game.js) mỗi khung hình. Chỉ đọc trạng thái, không sửa.

import * as THREE from '../vendor/three/three.module.js';
import { ARENA_R, fwdOf } from './game.js';
import { AIRCRAFT } from './aircraft.js';
import * as Mo from './models.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SKY_TOP = new THREE.Color('#2f6db5');
const SKY_HORIZON = new THREE.Color('#cfe3f2');
const FOG = 0xbcd3e4;

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(FOG, 1800, 9500);
  const camera = new THREE.PerspectiveCamera(65, 1, 0.5, 14000);

  scene.add(new THREE.HemisphereLight(0xdcecff, 0x2d4a5a, 1.3));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 400 });
  scene.add(sun, sun.target);
  const SUN_DIR = new THREE.Vector3(-0.45, 0.55, -0.7).normalize();

  // Vòm trời: dải màu theo độ cao, đi theo camera, để đường chân trời nghiêng đúng khi máy bay lượn.
  const skyGeo = new THREE.SphereGeometry(12000, 32, 16);
  const skyCol = [];
  const sp = skyGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const k = clamp(sp.getY(i) / 12000, -1, 1);
    const c = k < 0 ? new THREE.Color('#9dbad0') : SKY_HORIZON.clone().lerp(SKY_TOP, Math.pow(k, 0.55));
    skyCol.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(skyCol, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);
  const glowTex = Mo.glowTexture();
  const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff6d8, fog: false, depthWrite: false }));
  sunDisc.scale.setScalar(1400);
  scene.add(sunDisc);

  // Biển: tấm lớn đi theo camera, hoạ tiết dịch theo toạ độ để trông như đứng yên.
  const oceanTex = Mo.oceanTexture();
  const OCEAN = 30000;
  const TILE = 160;
  oceanTex.repeat.set(OCEAN / TILE, OCEAN / TILE);
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(OCEAN, OCEAN),
    new THREE.MeshStandardMaterial({ map: oceanTex, roughness: 0.32, metalness: 0.25, color: 0xffffff }),
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.receiveShadow = true;
  scene.add(ocean);

  // Đảo cố định trong vùng tác chiến (cùng vị trí mọi ván) và đảo căn cứ ở gốc toạ độ.
  scene.add(Mo.baseModel());
  const islands = [];
  for (let i = 0; i < 10; i++) {
    const a = i * 2.39996 + 0.7;
    const r = 1500 + ((i * 977) % 3200);
    const isl = Mo.islandModel(i + 10, 250 + ((i * 131) % 450), 90 + ((i * 53) % 220));
    isl.position.set(Math.sin(a) * r, isl.position.y, -Math.cos(a) * r);
    scene.add(isl);
    islands.push(isl);
  }

  // Mây: các sprite lớn rải khắp vùng trời.
  const cloudTex = [0, 1, 2, 3].map((i) => Mo.cloudTexture(i + 1));
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (ARENA_R + 2500);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 4], transparent: true, depthWrite: false, opacity: 0.9 }));
    const s = 300 + Math.random() * 500;
    m.scale.set(s * 2, s, 1);
    m.position.set(Math.sin(a) * r, 700 + Math.random() * 1200, -Math.cos(a) * r);
    scene.add(m);
  }

  // ---------- máy bay, tên lửa ----------
  let playerModel = null;
  let playerType = null;
  const flames = [];
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  function setPlayer(type) {
    if (playerType === type) return;
    if (playerModel) scene.remove(playerModel);
    playerType = type;
    playerModel = Mo.aircraftModel(type, AIRCRAFT[type].color);
    flames.length = 0;
    for (const n of playerModel.userData.nozzles) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(n.r * 0.85, 1, 12, 1, true), flameMat);
      f.rotation.x = -Math.PI / 2;
      f.position.set(n.x, n.y, n.z);
      f.geometry.translate(0, -0.5, 0);
      playerModel.add(f);
      flames.push(f);
    }
    scene.add(playerModel);
  }

  const objects = new Map();
  function sync(list, make, place) {
    const seen = new Set();
    for (const it of list) {
      let o = objects.get(it);
      if (!o) {
        o = make(it);
        objects.set(it, o);
        scene.add(o);
      }
      seen.add(it);
      place(o, it);
    }
    return seen;
  }
  const alive = new Set();

  // ---------- hạt hiệu ứng: khói, lửa, mồi nhiệt ----------
  const parts = [];
  const spritePool = [];
  function emit(p) {
    let s = spritePool.pop();
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false }));
      scene.add(s);
    }
    s.visible = true;
    s.material.color.set(p.color);
    s.material.blending = p.add ? THREE.AdditiveBlending : THREE.NormalBlending;
    parts.push({ s, grow: 0, vx: 0, vy: 0, vz: 0, alpha: 1, ...p, max: p.life });
  }
  function updateParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        spritePool.push(p.s);
        parts.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.size += p.grow * dt;
      p.s.position.set(p.x, p.y, p.z);
      p.s.scale.setScalar(p.size);
      p.s.material.opacity = p.alpha * clamp(p.life / p.max, 0, 1);
    }
  }

  function fx(e) {
    const r = Math.random;
    if (e.type === 'explode') {
      const n = e.big ? 26 : 12;
      for (let i = 0; i < n; i++) {
        const k = e.big ? 1 : 0.6;
        emit({ x: e.pos.x, y: e.pos.y, z: e.pos.z, vx: (r() - 0.5) * 60 * k, vy: (r() - 0.5) * 60 * k, vz: (r() - 0.5) * 60 * k, life: 0.6 + r() * 0.5, size: 8 * k, grow: 30 * k, color: r() < 0.5 ? '#ffb347' : '#ff6a1a', add: true });
      }
      for (let i = 0; i < n / 2; i++) {
        emit({ x: e.pos.x, y: e.pos.y, z: e.pos.z, vx: (r() - 0.5) * 20, vy: (r() - 0.2) * 15, vz: (r() - 0.5) * 20, life: 2.5, size: 12, grow: 18, color: '#3b3b3b', alpha: 0.6 });
      }
    }
  }

  // Vệt đạn pháo: đoạn thẳng cập nhật mỗi khung hình.
  const tracerGeo = new THREE.BufferGeometry();
  tracerGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6 * 64), 3));
  const tracerColors = new Float32Array(6 * 64);
  tracerGeo.setAttribute('color', new THREE.Float32BufferAttribute(tracerColors, 3));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
  tracers.frustumCulled = false;
  scene.add(tracers);

  // ---------- camera ----------
  const camPos = new THREE.Vector3(0, 900, 640);
  const tmp = new THREE.Vector3();
  const up = new THREE.Vector3();
  let current = null;
  let smokeT = 0;

  function placePlane(o, a, t) {
    o.position.set(a.pos.x, a.pos.y, a.pos.z);
    o.rotation.set(a.pitch, -a.yaw, -a.bank, 'YXZ');
    if (o.userData.prop) o.userData.prop.rotation.z = t * 40;
  }

  function render(g, dt) {
    if (g !== current) {
      for (const o of objects.values()) scene.remove(o);
      objects.clear();
      current = g;
    }
    const p = g.player;
    setPlayer(g.spec.id);
    placePlane(playerModel, p, g.t);
    playerModel.visible = !g.over;
    for (const f of flames) {
      const k = p.boosting ? 1 : 0.25;
      f.scale.set(1, 1, 1);
      f.scale.y = (p.boosting ? 6 : 2) * (0.85 + Math.random() * 0.3);
      f.material.opacity = 0.5 + 0.4 * k;
    }

    // Máy bay địch.
    alive.clear();
    for (const s of sync(g.enemies, (e) => Mo.aircraftModel(e.type, '#888', true), (o, e) => placePlane(o, e, g.t))) alive.add(s);
    for (const s of sync(g.missiles, (m) => Mo.missileModel(m.enemy), (o, m) => {
      o.position.set(m.pos.x, m.pos.y, m.pos.z);
      o.lookAt(m.pos.x - m.dir.x, m.pos.y - m.dir.y, m.pos.z - m.dir.z);
    })) alive.add(s);
    for (const [k, o] of objects) {
      if (!alive.has(k)) {
        scene.remove(o);
        objects.delete(k);
      }
    }

    // Khói tên lửa, mồi nhiệt, vệt hơi đầu cánh khi rẽ gắt.
    smokeT -= dt;
    if (smokeT <= 0 && dt > 0) {
      smokeT = 0.03;
      for (const m of g.missiles) {
        emit({ x: m.pos.x, y: m.pos.y, z: m.pos.z, life: 1.6, size: 3, grow: 6, color: '#e5e7eb', alpha: 0.55 });
        emit({ x: m.pos.x, y: m.pos.y, z: m.pos.z, life: 0.08, size: 3, color: '#ffcf70', add: true });
      }
      for (const f of g.flares) emit({ x: f.pos.x, y: f.pos.y, z: f.pos.z, life: 0.9, size: 6, grow: 4, color: '#fff2b0', add: true });
      if (Math.abs(p.bank) > 1.1 && !g.over) {
        const v = fwdOf(p);
        const right = new THREE.Vector3(v.x, v.y, v.z).cross(new THREE.Vector3(0, 1, 0)).normalize();
        const span = (AIRCRAFT[p.spec?.id ?? g.spec.id]?.length ?? 15) * 0.32;
        for (const s of [1, -1]) {
          emit({ x: p.pos.x + right.x * span * s, y: p.pos.y + right.y * span * s, z: p.pos.z + right.z * span * s, life: 0.5, size: 1.4, grow: 1, color: '#ffffff', alpha: 0.5 });
        }
      }
    }
    updateParts(dt);

    // Vệt đạn.
    const pos = tracerGeo.attributes.position.array;
    let n = 0;
    for (const tr of g.tracers.slice(-64)) {
      const k = n * 6;
      pos[k] = tr.from.x;
      pos[k + 1] = tr.from.y;
      pos[k + 2] = tr.from.z;
      pos[k + 3] = tr.to.x;
      pos[k + 4] = tr.to.y;
      pos[k + 5] = tr.to.z;
      const c = tr.enemy ? [1, 0.35, 0.3] : [1, 0.85, 0.4];
      tracerColors.set([...c, ...c], k);
      n++;
    }
    tracerGeo.setDrawRange(0, n * 2);
    tracerGeo.attributes.position.needsUpdate = true;
    tracerGeo.attributes.color.needsUpdate = true;

    // Camera bám đuôi: phía sau, hơi cao, nghiêng theo cánh một nửa cho cảm giác lượn mà không chóng mặt.
    const v = fwdOf(p);
    const fwd = new THREE.Vector3(v.x, v.y, v.z);
    const want = tmp.set(p.pos.x, p.pos.y, p.pos.z).addScaledVector(fwd, -21 - p.speed * 0.03).add(new THREE.Vector3(0, 5, 0));
    camPos.lerp(want, 1 - Math.exp(-dt * 7));
    if (g.t < 0.1 || dt === 0) camPos.copy(want);
    camera.position.copy(camPos);
    const right = fwd.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const b = p.bank * 0.5;
    up.set(0, 1, 0).multiplyScalar(Math.cos(b)).addScaledVector(right, Math.sin(b));
    camera.up.copy(up);
    camera.lookAt(p.pos.x + v.x * 60, p.pos.y + v.y * 60 + 3, p.pos.z + v.z * 60);
    camera.fov = 62 + (p.speed - g.spec.stats.cruise) * 0.08;
    camera.updateProjectionMatrix();

    finishFrame();
  }

  function finishFrame() {
    sky.position.copy(camera.position);
    sunDisc.position.copy(camera.position).addScaledVector(SUN_DIR, 10000);
    ocean.position.set(camera.position.x, 0, camera.position.z);
    oceanTex.offset.set(camera.position.x / TILE, -camera.position.z / TILE);
    sun.target.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(SUN_DIR, 200);
    renderer.render(scene, camera);
  }

  /** Màn hình chính: máy bay đang chọn bay chậm, camera quay vòng quanh. */
  function renderHangar(type, t) {
    setPlayer(type);
    for (const o of objects.values()) scene.remove(o);
    objects.clear();
    current = null;
    const pos = { x: 0, y: 2300, z: -t * 60 }; // trên tầng mây, không vướng núi
    placePlane(playerModel, { pos, yaw: 0, pitch: 0.05, bank: Math.sin(t * 0.6) * 0.25 }, t);
    playerModel.visible = true;
    for (const f of flames) f.scale.y = 2;
    const L = AIRCRAFT[type].length;
    const a = t * 0.25;
    camera.position.set(pos.x + Math.sin(a) * L * 1.6, pos.y + L * 0.35, pos.z + Math.cos(a) * L * 1.6);
    camera.up.set(0, 1, 0);
    // Nhìn lệch sang phải để máy bay nằm ở nửa trái màn hình (bảng thông tin ở nửa phải).
    const right = new THREE.Vector3().subVectors(new THREE.Vector3(pos.x, pos.y, pos.z), camera.position).cross(new THREE.Vector3(0, 1, 0)).normalize();
    camera.lookAt(pos.x + right.x * L * 0.55, pos.y, pos.z + right.z * L * 0.55);
    camera.fov = 50;
    camera.updateProjectionMatrix();
    updateParts(0.016);
    finishFrame();
  }

  /** Toạ độ màn hình (px CSS) của một điểm 3D; behind = nằm sau camera. */
  const pv = new THREE.Vector3();
  function project(p3, w, h) {
    pv.set(p3.x, p3.y, p3.z).project(camera);
    const behind = pv.z > 1;
    let x = pv.x;
    let y = pv.y;
    if (behind) {
      x = -x;
      y = -y;
    }
    return { x: ((x + 1) / 2) * w, y: ((1 - y) / 2) * h, behind };
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function lowerQuality() {
    sun.castShadow = false;
    renderer.setPixelRatio(1);
  }

  return { render, renderHangar, fx, project, resize, lowerQuality, islands };
}

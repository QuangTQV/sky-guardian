// Thế giới 3D: dựng cảnh từ trạng thái game (game.js) mỗi khung hình. Chỉ đọc trạng thái, không sửa.
// Đồ hoạ: trời và biển bằng shader, mây và hạt vẽ hàng loạt, bloom + ACES, chất lượng tự điều chỉnh.

import { INTRO_S } from './campaign.js';
import * as THREE from '../vendor/three/three.module.js';
import { fwdOf } from './game.js';
import { forwardOf } from './math.js';
import { CAS, GROUND, frontIslands } from './war.js';
import { AIRCRAFT } from './aircraft.js';
import * as Mo from './models.js';
import { createSky, PRESETS } from './gfx/sky.js';
import { createOcean, swellAt } from './gfx/ocean.js';
import { DECK, RUNWAY, guidance } from './landing.js';
import { CLOUD_SHADOW, createClouds } from './gfx/clouds.js';
import { createParticles } from './gfx/particles.js';
import { createPost, drawOverlay } from './gfx/post.js';
import { createCockpit } from './gfx/cockpit.js';
import { glowTexture, puffTexture } from './gfx/textures.js';
import { TERRAIN_U, baseIsland, forest, islandTerrain, setBiome, sharedTerrainMaterial } from './gfx/terrain.js';
import { CITY, ISLANDS, MAP, groundHeight, setMap as setLogicMap } from './islands.js';
import { mapOf } from './maps.js';
import { createCity } from './gfx/city.js';
import { createNuke } from './gfx/nuke.js';
import { createRain } from './gfx/rain.js';
import { padGround } from './vtol.js';

const PRESET_NAMES = Object.keys(PRESETS);


// Vệt hơi nước đầu cánh: dải băng luôn quay về phía camera, mờ dần theo tuổi.
const trailVert = /* glsl */ `
attribute float aAlpha;
varying float vAlpha;
varying float vFog;
uniform float uFogDensity;
void main() {
  vAlpha = aAlpha;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  vFog = 1.0 - exp(-uFogDensity * uFogDensity * mv.z * mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const trailFrag = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying float vFog;
void main() {
  gl_FragColor = vec4(uColor, vAlpha * (1.0 - vFog));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function createTrail(scene, U, max = 90) {
  const pos = new Float32Array(max * 2 * 3);
  const alpha = new Float32Array(max * 2);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let i = 0; i < max - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uFogDensity: U.uFogDensity },
    vertexShader: trailVert, fragmentShader: trailFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  const pts = [];
  const side = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const trailColor = new THREE.Color(1, 1, 1);
  return {
    mesh,
    push(p, strength) {
      pts.unshift({ p: p.clone(), s: strength });
      if (pts.length > max) pts.pop();
    },
    clear() { pts.length = 0; },
    update(camera, light) {
      mesh.material.uniforms.uColor.value.copy(light).lerp(trailColor, 0.55);
      const n = pts.length;
      for (let i = 0; i < max; i++) {
        const k = Math.min(i, n - 1);
        if (n < 2) {
          alpha[i * 2] = alpha[i * 2 + 1] = 0;
          continue;
        }
        const pt = pts[k];
        tan.subVectors(pts[Math.max(0, k - 1)].p, pts[Math.min(n - 1, k + 1)].p).normalize();
        toCam.subVectors(camera.position, pt.p).normalize();
        const age = k / max;
        side.crossVectors(tan, toCam).normalize().multiplyScalar(0.08 + age * 0.45);
        pos.set([pt.p.x + side.x, pt.p.y + side.y, pt.p.z + side.z, pt.p.x - side.x, pt.p.y - side.y, pt.p.z - side.z], i * 6);
        const a = i < n ? pt.s * (1 - age) ** 1.6 * 0.24 : 0;
        alpha[i * 2] = alpha[i * 2 + 1] = a;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aAlpha.needsUpdate = true;
    },
  };
}

// Lửa đốt sau: nón trong suốt, lõi trắng vàng → cam, vệt sốc (shock diamonds) chạy dọc, rung nhẹ.
const flameVert = /* glsl */ `
uniform float uTime;
uniform float uPower;
uniform float uWarm;
varying float vAlong;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 p = position;
  float a = -p.y;
  float spread = smoothstep(0.05, 0.7, a);
  float wobble = sin(uTime * 23.0 + a * 17.0) * 0.04 + sin(uTime * 31.0 - a * 11.0) * 0.025;
  p.xz *= 1.0 + wobble * spread * (0.5 + 0.5 * uPower) * mix(1.0, 1.7, uWarm);
  p.x += sin(uTime * 17.0 + a * 12.0) * 0.045 * spread * uWarm;
  p.z += cos(uTime * 19.0 - a * 10.0) * 0.03 * spread * uWarm;
  vAlong = a;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const flameFrag = /* glsl */ `
uniform float uTime;
uniform float uPower;
uniform float uLen;
uniform float uSpace;
uniform float uFacingFloor;
uniform float uWarm;
varying float vAlong;
varying vec3 vN;
varying vec3 vV;
void main() {
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float core = pow(max(facing, uFacingFloor), 1.6);
  float a = vAlong;
  vec3 hot = mix(vec3(4.0, 3.4, 2.6), vec3(3.2, 1.15, 0.04), uWarm);
  vec3 mid = mix(vec3(3.2, 1.3, 0.35), vec3(2.1, 0.42, 0.008), uWarm);
  vec3 dry = mix(vec3(0.9, 0.55, 0.35), vec3(1.25, 0.16, 0.004), uWarm);
  vec3 col = mix(hot, mid, smoothstep(0.0, 0.55, a));
  col = mix(dry, col, min(uPower, 1.0));
  // Kim cương Mach: dòng phụt quá giãn nở dội sóng nén qua lại thành các đĩa sáng ĐỨNG YÊN so với miệng phụt,
  // cách nhau ~1,3 lần đường kính miệng phụt, sáng nhất ở lõi và yếu dần về sau. Chỉ rõ khi bật đốt sau.
  float x = a * uLen / uSpace;
  float node = fract(x + 0.35) - 0.5;
  node = exp(-node * node * 60.0) * exp(-x * 0.42) * pow(facing, 2.5);
  float burner = smoothstep(0.75, 1.0, uPower);
  float diamonds = 1.0 + 1.6 * burner * node * (0.88 + 0.12 * sin(uTime * 41.0));
  float flick = mix(0.88 + 0.12 * sin(uTime * 67.0 + a * 9.0),
    0.82 + 0.14 * sin(uTime * 67.0 + a * 9.0) + 0.04 * sin(uTime * 43.0 - a * 15.0), uWarm);
  float alpha = core * (1.0 - a) * (1.0 - a) * diamonds * flick * (0.35 + 0.65 * uPower) * mix(1.0, 1.45, uWarm);
  gl_FragColor = vec4(mix(col * alpha, col, uWarm), alpha);
}`;

// Nón hơi nước (hiệu ứng Prandtl-Glauert): bay sát vận tốc âm trong không khí ẩm, áp suất tụt sau sóng xung kích trên
// thân và cánh làm hơi nước ngưng tụ thành chiếc "chuông" trắng mỏng quanh giữa thân, mép trước sắc, loang về sau,
// chập chờn hiện tắt. Vẽ rất mỏng để vẫn thấy rõ máy bay bên trong.
const coneVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const coneFrag = /* glsl */ `
uniform float uK;
uniform float uT;
uniform vec3 uLight;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main() {
  float a = vUv.y; // 0 = mép trước, 1 = mép sau
  float body = smoothstep(0.0, 0.06, a) * (1.0 - smoothstep(0.12, 1.0, a));
  // vệt sọc chạy dọc chuông (tuần hoàn quanh vòng để không có đường nối), đổi liên tục như hơi nước sôi
  float u = vUv.x * 6.2831853;
  float streak = 0.7 + 0.3 * sin(u * 11.0 + 2.2 * sin(u * 3.0 + uT * 2.3) + a * 4.0 - uT * 6.0);
  streak *= 0.75 + 0.25 * sin(u * 4.0 - uT * 3.1 + a * 7.0);
  // mặt chuông nhìn nghiêng (mép viền) dày hơn mặt nhìn thẳng
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float alpha = uK * body * streak * (0.2 + 0.8 * rim * rim) * 0.5;
  gl_FragColor = vec4(uLight * 1.05, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
  // Kiểm tra lỗi shader bắt trình duyệt chờ biên dịch xong từng shader một (đứng hình lúc vào trận, nhất là
  // trên điện thoại). Chỉ bật khi gỡ lỗi (?debug).
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has('debug');
  // GPU bị thu hồi / trả lại: Three.js tự chặn mặc định và dựng lại tài nguyên; ở đây chỉ báo cho main.js
  let lost = false;
  const api = { onContextLost: null, onContextRestored: null };
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    api.onContextLost?.();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    api.onContextRestored?.();
  });
  renderer.setPixelRatio(baseDpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false; // đếm cả các lượt hậu kỳ trong một khung hình

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xbcd3e4, 0.00012);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 20000);

  const hemi = new THREE.HemisphereLight(0xdcecff, 0x2d4a5a, 0.4);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 200 });
  scene.add(hemi, sun, sun.target);

  // Ánh chớp khi nổ: một đèn điểm dùng chung, sáng vụt rồi tắt.
  const boom = new THREE.PointLight(0xffa050, 0, 900, 2);
  scene.add(boom);

  const sky = createSky(renderer);
  scene.add(sky.mesh);
  const U = sky.U;
  TERRAIN_U.uTime = U.uTime;

  // Đất liền của bản đồ đang chọn: đảo căn cứ ở gốc toạ độ, các đảo cố định (cùng vị trí mọi ván), rừng và
  // thành phố cảng của địch (hư cấu). Đổi bản đồ thì huỷ cả nhóm và dựng lại (bảng màu đất đổi qua uniform).
  let land = null;
  let landMap = null;
  let islands = [];
  let islandInfo = [];
  let trees = null;
  let city = null;
  // Mặt đất nhận bóng (đảo, căn cứ): bóng đổ chỉ phủ ô ±16 m quanh máy bay người chơi, nên chỉ bật nhận bóng cho
  // khối nào chạm ô đó; khối ở xa khỏi phải lấy mẫu bản đồ bóng trên từng điểm ảnh mà hình ảnh y hệt.
  let shadowGround = [];
  let groundSpheres = [];
  const shSphere = new THREE.Sphere();
  function shadowReceivers(focus) {
    // ô bóng 32 × 32 m, sâu 200 m theo hướng nắng: một quả cầu bao ngoài là đủ để xét chạm
    shSphere.center.copy(focus).addScaledVector(U.uSunDir.value, -60);
    shSphere.radius = 110;
    for (let i = 0; i < shadowGround.length; i++) shadowGround[i].receiveShadow = groundSpheres[i].intersectsSphere(shSphere);
  }
  function disposeLand(g) {
    const keep = sharedTerrainMaterial();
    const mats = new Set();
    g.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [o.material].flat()) if (m && m !== keep) mats.add(m);
    });
    for (const m of mats) {
      for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
      m.dispose();
    }
  }
  function buildLand() {
    if (land) {
      scene.remove(land);
      disposeLand(land);
    }
    const M = mapOf(MAP);
    setBiome(M.biome);
    land = new THREE.Group();
    islands = [];
    islandInfo = [];
    const treeSites = [];
    for (const isl of ISLANDS) {
      if (isl.base) {
        const base = baseIsland(isl);
        land.add(base.group);
        treeSites.push({ ...base.terrain, x: 0, z: 0, clear: base.clear });
      } else {
        // cao nguyên vách dựng, núi sống dao cần lưới dày hơn để mép vách sắc
        const t = islandTerrain(isl.seed, isl.R, isl.H, { seg: isl.style === 'hills' ? 96 : 128, style: isl.style });
        t.mesh.position.set(isl.x, 0, isl.z);
        land.add(t.mesh);
        islands.push(t.mesh);
        treeSites.push({ ...t, x: isl.x, z: isl.z });
      }
      islandInfo.push({ x: isl.x, z: isl.z, r: isl.R });
    }
    land.updateMatrixWorld(true);
    shadowGround = [];
    land.traverse((o) => o.isMesh && o.receiveShadow && shadowGround.push(o));
    groundSpheres = shadowGround.map((o) => {
      o.geometry.computeBoundingSphere();
      return o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld);
    });
    trees = forest(treeSites, { count: 6000, biome: M.biome });
    land.add(trees);
    city = createCity(CITY, groundHeight, U);
    land.add(city.mesh);
    scene.add(land);
    landMap = MAP;
  }
  buildLand();
  const nuke = createNuke(scene, U);
  // quả bom rơi có dù hãm: thân, cánh đuôi, tán dù sọc cam trắng
  const bomb = (() => {
    const gp = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x5c6166, roughness: 0.5, metalness: 0.4 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 3.6, 16), dark);
    gp.add(body);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), dark);
    nose.position.y = -1.8;
    gp.add(nose);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.5), dark);
      fin.position.set(Math.cos((i * Math.PI) / 2) * 0.3, 1.5, Math.sin((i * Math.PI) / 2) * 0.3);
      fin.rotation.y = (-i * Math.PI) / 2;
      gp.add(fin);
    }
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 8;
    const x = c.getContext('2d');
    for (let i = 0; i < 16; i++) {
      x.fillStyle = i % 2 ? '#f5f5f0' : '#ef6a1f';
      x.fillRect(i * 16, 0, 16, 8);
    }
    const chute = new THREE.Mesh(new THREE.SphereGeometry(4.5, 32, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), roughness: 0.9, side: THREE.DoubleSide }));
    chute.position.y = 11;
    gp.add(chute);
    const lines = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 16 }, (_, i) => {
        const a = (i >> 1) * (Math.PI / 4);
        return i % 2 ? new THREE.Vector3(Math.cos(a) * 4.2, 9.3, Math.sin(a) * 4.2) : new THREE.Vector3(0, 1.8, 0);
      })),
      new THREE.LineBasicMaterial({ color: 0xdddddd }),
    );
    gp.add(lines);
    gp.userData.chute = [chute, lines];
    gp.visible = false;
    scene.add(gp);
    return gp;
  })();
  const ocean = createOcean(U, islandInfo);
  scene.add(ocean.mesh);
  // máy cảm ứng (thường là điện thoại) ít cụm mây hơn: mây trong suốt chồng lớp tốn nhiều điểm ảnh
  // mây: trời quang ít đám, u ám / mưa thì dựng lại với nhiều đám hơn (đổi theo thời tiết của trận)
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cloudOpts = (dense) => (coarse ? { count: dense ? 48 : 30, puffs: 15 } : { count: dense ? 70 : 38 });
  let clouds = createClouds(U, cloudOpts(false));
  let cloudsDense = false;
  function setClouds(dense) {
    if (dense === cloudsDense) return;
    cloudsDense = dense;
    const old = clouds.mesh;
    scene.remove(old);
    old.geometry.dispose();
    CLOUD_SHADOW.uCloudTex.value?.dispose();
    clouds = createClouds(U, { ...cloudOpts(dense), seed: dense ? 19 : 7 });
    scene.add(clouds.mesh);
    // Giữ vật liệu cũ thêm vài giây: shader được Three.js đếm số vật liệu đang dùng, huỷ ngay thì shader mây bị xoá
    // rồi phải biên dịch lại cho lớp mây mới (đứng hình lúc vào trận trời nhiều mây). Vật liệu mới nhận lại shader
    // cũ ở lần biên dịch / vẽ đầu tiên, sau đó mới huỷ vật liệu cũ.
    setTimeout(() => old.material.dispose(), 5000);
  }
  scene.add(clouds.mesh);
  // mưa quanh camera, tia sét (đường gấp khúc từ chân mây xuống biển, loé trong tích tắc)
  const rain = createRain(matchMedia('(pointer: coarse)').matches ? { count: 1500 } : {});
  scene.add(rain.mesh);
  const boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
  const bolt = new THREE.Line(boltGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(6, 6, 9), transparent: true, opacity: 0, fog: false, depthWrite: false }));
  bolt.frustumCulled = false;
  bolt.renderOrder = 2;
  scene.add(bolt);
  let boltK = 0;
  let hemiBase = 0.4;
  function strike(pos) {
    const a = boltGeo.attributes.position.array;
    let x = pos.x;
    let z = pos.z;
    const n = a.length / 3;
    for (let i = 0; i < n; i++) {
      const y = pos.y * (1 - i / (n - 1));
      a.set([x, y, z], i * 3);
      x += (Math.random() - 0.5) * 90;
      z += (Math.random() - 0.5) * 90;
    }
    boltGeo.attributes.position.needsUpdate = true;
    boltK = 1;
  }

  // Hạt: lửa (cộng sáng) và khói (che phủ, có sắp xếp xa → gần).
  const smoke = createParticles(scene, { capacity: 1600, map: puffTexture(9), U, additive: false, sort: true, renderOrder: 2 });
  const fire = createParticles(scene, { capacity: 1600, map: glowTexture(), U, additive: true, renderOrder: 3 });

  const trails = [createTrail(scene, U), createTrail(scene, U)];
  let vapor = 0;
  const tipW = new THREE.Vector3();

  // ---------- máy bay, tên lửa ----------
  const makeFlameMat = () =>
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPower: { value: 0.3 }, uLen: { value: 8 }, uSpace: { value: 1.3 }, uFacingFloor: { value: 0 }, uWarm: { value: 0 } },
      vertexShader: flameVert,
      fragmentShader: flameFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
  const playerFlame = makeFlameMat();
  const allyFlame = makeFlameMat();
  const PICK_COL = { repair: [0.4, 3, 0.8], missile: [3, 2.2, 0.5], overdrive: [0.6, 1.8, 3.4] };
  const ringGeo = new THREE.TorusGeometry(9, 0.7, 8, 40);
  function makePickup(it) {
    const g = new THREE.Group();
    const c = new THREE.Color(...PICK_COL[it.kind]);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    glow.scale.setScalar(it.supply ? 38 : 26);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    g.add(glow, ring);
    g.userData.glow = glow;
    g.userData.ring = ring;
    if (it.supply) {
      // Kiện tiếp tế thả dù: thùng hàng sọc vàng, dù tròn cam trắng, dây dù, và cột sáng vàng cao
      // để thấy từ xa (như pháo hiệu đánh dấu bãi thả). Khói cam bốc từ thùng (xem chỗ cập nhật).
      ring.scale.setScalar(2.2);
      const crate = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(4, 3, 6), new THREE.MeshStandardMaterial({ color: '#4b5320', roughness: 0.8 }));
      const band = new THREE.MeshStandardMaterial({ color: '#f2b705', roughness: 0.6, emissive: '#f2b705', emissiveIntensity: 0.4 });
      for (const z of [-1.8, 1.8]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(4.1, 3.1, 0.5), band);
        b.position.z = z;
        crate.add(b);
      }
      crate.add(box);
      const chute = new THREE.Mesh(
        new THREE.SphereGeometry(9, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.42),
        new THREE.MeshStandardMaterial({ color: '#ff7a1a', roughness: 0.9, side: THREE.DoubleSide, emissive: '#ff5a00', emissiveIntensity: 0.25 }),
      );
      chute.position.y = 14;
      const lineMat = new THREE.LineBasicMaterial({ color: '#d9d9d9' });
      const pts = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        pts.push(new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(Math.cos(a) * 8.2, 14 + 9 * Math.cos(Math.PI * 0.42) - 0.3, Math.sin(a) * 8.2));
      }
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(4, 4, 1600, 8, 1, true),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 0.25), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      );
      beam.position.y = -300; // cao 500 m trên kiện hàng, xuyên xuống tận mặt đất
      // dù chở hàng nặng thật (G-11) rộng khoảng 30 m: phóng to cả thùng lẫn dù theo đúng tỉ lệ đó
      const rig = new THREE.Group();
      rig.add(crate, chute, lines);
      rig.scale.setScalar(1.6);
      g.add(rig, beam);
      g.userData.crate = crate;
      g.userData.chute = chute;
      g.userData.beam = beam;
    }
    return g;
  }
  const enemyFlame = makeFlameMat();
  const glowTex = glowTexture();
  function addFlames(model, material) {
    const list = [];
    const hailuu = model.userData.type === 'hailuu';
    for (const n of model.userData.nozzles ?? []) {
      // V-61 có vòi chữ nhật: chừa tâm miệng xả thoáng, luồng lửa thu ở gốc rồi loe ra phía sau.
      const plumeProfile = hailuu
        ? new THREE.SplineCurve([
            new THREE.Vector2(n.r * 0.62, 0),
            new THREE.Vector2(n.r * 0.94, -0.1),
            new THREE.Vector2(n.r * 1.2, -0.27),
            new THREE.Vector2(n.r * 1.16, -0.42),
            new THREE.Vector2(n.r * 0.92, -0.62),
            new THREE.Vector2(n.r * 0.56, -0.83),
            new THREE.Vector2(n.r * 0.025, -1),
          ]).getPoints(32)
        : null;
      const geo = hailuu
        ? new THREE.LatheGeometry(plumeProfile, 40)
        : new THREE.CylinderGeometry(n.r * 0.85, n.r * 0.3, 1, 16, 1, true).translate(0, -0.5, 0);
      const f = new THREE.Mesh(geo, material);
      f.rotation.x = -Math.PI / 2;
      f.position.set(n.x, n.y, n.z);
      f.renderOrder = 4;
      const host = n.parent ?? model; // F-35B: lửa gắn vào khớp cuối của miệng phụt xoay
      host.add(f);
      const glowColor = hailuu ? new THREE.Color(1.25, 0.36, 0.08) : new THREE.Color(1.5, 0.65, 0.25);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: glowColor, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      glow.position.set(n.x, n.y, n.z + (hailuu ? 0.25 : 0.3));
      glow.scale.setScalar(n.r * 3.6);
      glow.renderOrder = 4;
      host.add(glow);
      list.push({ f, glow, r: n.r, flameK: hailuu ? 1.25 : 1 });
    }
    return list;
  }

  let playerModel = null;
  let playerType = null;
  let flames = [];
  const coneMat = new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 }, uT: { value: 0 }, uLight: smoke.uLight },
    vertexShader: coneVert,
    fragmentShader: coneFrag,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  /** Chuông hơi nước theo kích thước từng máy bay: quanh đoạn thân ngang cánh, loe dần về sau. */
  function vaporCone(model) {
    const tip = model.userData.tips?.[0];
    if (!tip) return null;
    const half = Math.abs(tip.x);
    const zf = tip.z - half * 0.55;
    const zb = tip.z + half * 0.75;
    const geo = new THREE.CylinderGeometry(half * 1.05, half * 0.32, zb - zf, 48, 6, true);
    geo.rotateX(Math.PI / 2); // trục y → z: đáy (bán kính nhỏ) ra trước, uv.y = 0 ở mép trước
    geo.translate(0, tip.y * 0.5, (zf + zb) / 2);
    const m = new THREE.Mesh(geo, coneMat);
    m.visible = false;
    m.renderOrder = 5;
    model.add(m);
    return m;
  }
  let coneK = 0;

  function setPlayer(type) {
    if (playerType === type) return;
    if (playerModel) scene.remove(playerModel);
    playerType = type;
    playerFlame.uniforms.uFacingFloor.value = type === 'hailuu' ? 0.8 : 0;
    playerFlame.uniforms.uWarm.value = type === 'hailuu' ? 1 : 0;
    playerModel = Mo.aircraftModel(type, AIRCRAFT[type].color);
    flames = addFlames(playerModel, playerFlame);
    playerModel.userData.cone = vaporCone(playerModel);
    sharpenTextures(playerModel);
    scene.add(playerModel);
  }

  // ---------- dù hãm khi lăn trên đường băng ----------
  /**
   * Tán dù nửa cầu sọc cam trắng (theo múi), mặt lồi quay ra sau, miệng dù hướng về máy bay; dây dù nối mép tán về
   * đuôi máy bay. Dựng sẵn hai bộ (dòng Su-27 dùng hai dù), mỗi khung chỉ đặt vị trí, độ phồng và độ đung đưa.
   */
  const CHUTE_R = 3.2;
  const CHUTE_RIM = 12;
  const chutes = [];
  function makeChute() {
    const geo = new THREE.SphereGeometry(CHUTE_R, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    geo.rotateX(Math.PI / 2); // đỉnh nửa cầu (+y) quay ra sau (+z)
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const orange = new THREE.Color(0xf26b1d);
    const white = new THREE.Color(0xf4f1ea);
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i));
      const c = Math.floor(((a + Math.PI) / (Math.PI * 2)) * 8) % 2 ? orange : white;
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const canopy = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    const lines = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(CHUTE_RIM * 6), 3)),
      new THREE.LineBasicMaterial({ color: 0xd9d4c7, transparent: true, opacity: 0.7 }),
    );
    lines.frustumCulled = false;
    const grp = new THREE.Group();
    grp.add(canopy, lines);
    grp.visible = false;
    grp.userData = { canopy, lines };
    scene.add(grp);
    return grp;
  }
  function updateChute(g) {
    const L = g.landing;
    const C = L?.chute;
    const on = !!C && C.state === 'open' && !g.over;
    const n = on ? C.n : 0;
    while (chutes.length < n) chutes.push(makeChute());
    const p = g.player;
    const len = AIRCRAFT[g.spec.id].length ?? 15;
    chutes.forEach((grp, i) => {
      grp.visible = i < n;
      if (!grp.visible) return;
      const k = C.k;
      const side = n > 1 ? (i ? 1 : -1) : 0;
      const riser = len * 0.85 + 3 + i * 1.5;
      // gốc đặt ở đuôi máy bay, xoay theo hướng máy bay (đuôi về +z)
      grp.position.set(p.pos.x, p.pos.y, p.pos.z);
      grp.rotation.set(0, -p.yaw, 0, 'YXZ');
      const { canopy, lines } = grp.userData;
      const sway = Math.sin(time * 2.1 + i * 1.7) * 0.06 * k;
      const s = 0.15 + 0.85 * k;
      const tail = len * 0.5;
      // dù phồng thì bay lên ngang đuôi đứng (chưa phồng thì kéo lê sát mặt đường)
      canopy.position.set(side * 2.6 * k + sway * riser, -0.8 + 3.4 * k, tail + riser * (0.55 + 0.45 * k));
      canopy.scale.set(s, s, 0.4 + 0.6 * k);
      // dây dù: từ mép tán về điểm buộc ở đuôi
      const arr = lines.geometry.attributes.position.array;
      for (let j = 0; j < CHUTE_RIM; j++) {
        const a = (j / CHUTE_RIM) * Math.PI * 2;
        arr.set([canopy.position.x + Math.cos(a) * CHUTE_R * s, canopy.position.y + Math.sin(a) * CHUTE_R * s, canopy.position.z, 0, 0.3, tail], j * 6);
      }
      lines.geometry.attributes.position.needsUpdate = true;
    });
  }

  const objects = new Map();
  // Dựng mô hình mới tốn vài chục ms trên điện thoại: mỗi khung chỉ dựng một cái ở xa (địch xuất hiện cách 2-3 km
  // nên trễ một hai khung không ai thấy), cái ở gần (tên lửa vừa bắn, máy bay sát bên) thì dựng ngay.
  let builds = 0;
  function sync(list, make, place, alive) {
    for (const it of list) {
      let o = objects.get(it);
      if (!o) {
        const far = it.pos && camera.position.distanceToSquared(it.pos) > 900 * 900;
        // khung đầu của trận (đang biên dịch sẵn shader) thì dựng hết
        if (far && builds >= 1 && warmedFor === current) continue;
        builds++;
        o = make(it);
        objects.set(it, o);
        scene.add(o);
      }
      alive.add(it);
      place(o, it);
    }
  }
  const alive = new Set();
  const makeEnemy = (e) => {
    if (e.ground) return Mo.groundModel(e.type);
    if (e.ship) return Mo.shipModel(e.type);
    if (e.kind === 'cruise') return Mo.cruiseModel();
    const m = Mo.aircraftModel(e.type, '#888', true);
    m.userData.flames = addFlames(m, enemyFlame);
    sharpenTextures(m);
    return m;
  };

  // ---------- hiệu ứng ----------
  const rnd = Math.random;
  const SMOKE = [0.42, 0.42, 0.44];
  const DARK_SMOKE = [0.12, 0.12, 0.13];
  const SUPPLY_SMOKE = [1.0, 0.5, 0.12];
  const DIRT = [0.33, 0.28, 0.21];
  const RED_SMOKE = [0.78, 0.14, 0.09];
  // Rung camera: biên độ (m) tắt dần, cộng dồn khi trúng đạn hay có vụ nổ gần.
  let shake = 0;
  // Tên lửa đạn đạo vừa rời bệ: bốc thẳng đứng, tăng tốc, nghiêng dần về phía căn cứ (quay theo trọng lực),
  // kéo vệt lửa sáng và cột khói trắng dày. Chỉ là hình ảnh; trúng căn cứ do ops.js tính giờ.
  const rockets = [];
  // Máy bay bị hạ không biến mất: thân xác giữ quán tính, mất lực nâng nên cắm dần xuống theo trọng lực,
  // lực cản khung vỡ hãm tốc độ ngang (cận tốc rơi ~70 m/s), cánh mất cân bằng nên lăn xoáy ốc.
  // Động cơ tắt, lửa cháy và khói đen dày kéo thành vệt; chạm biển tung cột nước, chạm đất nổ bùng.
  const WRECK = { g: 9.8, drag: 0.14, life: 26, roll: [1.2, 3.4] };
  const falling = [];
  function addWreck(o, e) {
    for (const fl of o.userData.flames ?? []) {
      fl.f.visible = false;
      fl.glow.visible = false;
    }
    const f = fwdOf(e);
    const sp = Math.max(60, e.speed ?? 150);
    const big = (e.size ?? 12) > 20 || e.kind === 'bomber' || e.boss;
    falling.push({
      o, big,
      x: e.pos.x, y: e.pos.y, z: e.pos.z,
      vx: f.x * sp + (rnd() - 0.5) * 12, vy: f.y * sp - 4, vz: f.z * sp + (rnd() - 0.5) * 12,
      roll: -(e.bank ?? 0), // máy bay lớn lăn chậm, máy bay nhỏ xoáy nhanh
      rollV: (rnd() < 0.5 ? -1 : 1) * (big ? 0.35 : WRECK.roll[0] + rnd() * (WRECK.roll[1] - WRECK.roll[0])),
      yaw: e.yaw, t: 0,
    });
  }
  function wreckFx(dt) {
    for (let i = falling.length - 1; i >= 0; i--) {
      const w = falling[i];
      w.t += dt;
      const d = Math.exp(-WRECK.drag * dt);
      w.vx *= d;
      w.vz *= d;
      w.vy = w.vy * d - WRECK.g * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.z += w.vz * dt;
      w.roll += w.rollV * dt;
      w.rollV *= 1 + dt * 0.15; // xoáy nhanh dần khi tốc độ rơi tăng
      const h = Math.hypot(w.vx, w.vz);
      if (h > 1) w.yaw = Math.atan2(w.vx, -w.vz);
      w.o.position.set(w.x, w.y, w.z);
      w.o.rotation.set(Math.atan2(w.vy, h), -w.yaw, w.roll, 'YXZ');
      // lửa nhiều nhất lúc mới trúng, khói đen đặc kéo vệt dài (máy bay lớn khói to hơn)
      const k = w.big ? 2 : 1;
      if (rnd() < dt * 40) fire.emit({ x: w.x, y: w.y, z: w.z, vx: w.vx * 0.3, vy: w.vy * 0.3, vz: w.vz * 0.3, drag: 3, life: 0.35, size: 4 * k, grow: 10 * k, fire: true, heat: 1.4, alpha: 0.85 });
      if (rnd() < dt * 32) smoke.emit({ x: w.x + (rnd() - 0.5) * 2, y: w.y, z: w.z + (rnd() - 0.5) * 2, vx: (rnd() - 0.5) * 2, vy: 1 + rnd(), vz: (rnd() - 0.5) * 2, drag: 0.6, life: 7 + rnd() * 4, size: 4 * k, grow: 7 * k, color: rnd() < 0.7 ? DARK_SMOKE : SMOKE, alpha: 0.8 });
      const ground = groundHeight(w.x, w.z);
      const sea = ground <= 0.5;
      const floor = sea ? swellAt(w.x, w.z, time).h : ground;
      if (w.y <= floor + 1 || w.t > WRECK.life) {
        if (w.y <= floor + 1) {
          if (sea) splashFx(w.x, floor, w.z, k);
          else fx({ type: 'explode', pos: { x: w.x, y: floor + 2, z: w.z }, big: w.big, ground: true });
        }
        scene.remove(w.o);
        falling.splice(i, 1);
      }
    }
  }
  // Xác rơi xuống biển: cột nước trắng phụt cao rồi đổ xuống, vòng bọt loang trên mặt nước.
  function splashFx(x, y, z, k) {
    for (let i = 0; i < 18 * k; i++) {
      const a = rnd() * Math.PI * 2;
      const s = (2 + rnd() * 6) * k;
      smoke.emit({ x: x + Math.sin(a) * 2, y: y + 1, z: z + Math.cos(a) * 2, vx: Math.sin(a) * s, vy: (18 + rnd() * 22) * Math.sqrt(k), vz: Math.cos(a) * s, gravity: 14, drag: 0.5, life: 3 + rnd() * 1.5, size: (4 + rnd() * 4) * k, grow: 9 * k, color: FOAM, alpha: 0.75 });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      smoke.emit({ x, y: y + 0.5, z, vx: Math.sin(a) * 9 * k, vy: 0.3, vz: Math.cos(a) * 9 * k, drag: 0.8, life: 6 + rnd() * 2, size: 5 * k, grow: 6 * k, color: FOAM, alpha: 0.5 });
    }
  }
  function rocketFx(dt) {
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i];
      r.t += dt;
      r.vy += 55 * dt;
      const tilt = Math.min(0.5, Math.max(0, r.t - 3) * 0.08);
      const h = Math.hypot(r.x, r.z) || 1;
      r.x -= (r.x / h) * r.vy * tilt * dt;
      r.z -= (r.z / h) * r.vy * tilt * dt;
      r.y += r.vy * dt;
      fire.emit({ x: r.x, y: r.y - 4, z: r.z, vy: -r.vy * 0.3, life: 0.25, size: 7, grow: 10, fire: true, heat: 1.8 });
      if (rnd() < 0.8) smoke.emit({ x: r.x + (rnd() - 0.5) * 2, y: r.y - 8, z: r.z + (rnd() - 0.5) * 2, vx: (rnd() - 0.5) * 3, vy: 1, vz: (rnd() - 0.5) * 3, drag: 0.4, life: 14, size: 12, grow: 9, color: SMOKE, alpha: 0.85 });
      if (r.t > 10) rockets.splice(i, 1);
    }
  }
  // Sự kiện hẹn giờ (chuỗi nổ của loạt bom): { at, e }
  const delayed = [];
  function fx(e) {
    if (e.delay) {
      delayed.push({ at: time + e.delay, e: { ...e, delay: 0 } });
      return;
    }
    if (e.type === 'touchdown') {
      // Bánh xe chạm: khói lốp trắng xám bung ra hai bên.
      const n = Math.min(14, 4 + Math.round(e.sink * 2));
      for (let i = 0; i < n; i++) smoke.emit({ x: e.pos.x + (rnd() - 0.5) * 4, y: e.pos.y + 0.5, z: e.pos.z + (rnd() - 0.5) * 4, vx: (rnd() - 0.5) * 6, vy: 1 + rnd() * 2, vz: (rnd() - 0.5) * 6, drag: 1.2, life: 1.6 + rnd(), size: 2.5, grow: 5, color: SMOKE, alpha: 0.55 });
      shake = Math.min(2.5, shake + Math.min(1.5, e.sink * 0.25));
      return;
    }
    if (e.type === 'nukeDrop') {
      kc = { kind: 'bombCam', ref: e.bomb, start: performance.now(), t0: time, side: Math.random() < 0.5 ? -1 : 1 };
      return;
    }
    if (e.type === 'lightning') {
      strike(e.pos);
      return;
    }
    if (e.type === 'nuke') {
      const gy = Math.max(0, groundHeight(e.pos.x, e.pos.z));
      nuke.start(e.pos, gy, time);
      city.blast(e.pos.x, e.pos.z, time);
      shake = 2.5;
      kc = { kind: 'nukeCam', pos: { ...e.pos }, gy, start: performance.now(), t0: time };
      return;
    }
    if (e.type === 'trap') shake = Math.min(2.5, shake + 0.8);
    if (e.type === 'hit') shake = Math.min(2.5, shake + 0.9);
    if (e.type === 'baseHit') shake = Math.min(2.5, shake + 0.6);
    if (e.type === 'flak') {
      // đạn pháo phòng không nổ: chớp sáng rồi cụm khói đen lơ lửng
      const { x, y, z } = e.pos;
      fire.emit({ x, y, z, life: 0.12, size: 9, grow: 30, fire: true, heat: 1.1 });
      for (let i = 0; i < 4; i++) smoke.emit({ x: x + (rnd() - 0.5) * 4, y: y + (rnd() - 0.5) * 4, z: z + (rnd() - 0.5) * 4, vx: (rnd() - 0.5) * 6, vy: rnd() * 2, vz: (rnd() - 0.5) * 6, drag: 1.5, life: 3 + rnd() * 2, size: 5 + rnd() * 3, grow: 5, color: DARK_SMOKE, alpha: 0.8 });
      const dc = camPos.distanceTo(tmp.set(x, y, z));
      shake = Math.min(2.5, shake + 0.8 * Math.max(0, 1 - dc / 120));
      return;
    }
    if (e.type === 'cannon') {
      // chớp nòng pháo xe tăng / pháo tự hành, khói đẩy ra và bụi tung dưới đất
      const { x, y, z } = e.pos;
      const k = e.big ? 1.6 : 1;
      fire.emit({ x, y, z, life: 0.08, size: 5 * k, grow: 25 * k, fire: true, heat: 1.6 });
      for (let i = 0; i < 5; i++) smoke.emit({ x, y, z, vx: (rnd() - 0.5) * 8, vy: rnd() * 3, vz: (rnd() - 0.5) * 8, drag: 1.4, life: 2 + rnd(), size: 3 * k, grow: 6 * k, color: i < 2 ? SMOKE : DIRT, alpha: 0.6 });
      return;
    }
    if (e.type === 'front') {
      // pháo binh nổ trên đảo xa: chớp sáng lớn (bloom nhìn thấy từ xa) và cụm khói bốc lên
      const { x, y, z } = e.pos;
      const k = e.big ? 1.5 : 1;
      fire.emit({ x, y, z, life: 0.22, size: 40 * k, grow: 80 * k, fire: true, heat: 1.6 });
      for (let i = 0; i < 4; i++) smoke.emit({ x: x + (rnd() - 0.5) * 20, y, z: z + (rnd() - 0.5) * 20, vx: (rnd() - 0.5) * 6, vy: 6 + rnd() * 6, vz: (rnd() - 0.5) * 6, drag: 0.5, life: 7 + rnd() * 3, size: 22 * k, grow: 18, color: rnd() < 0.5 ? DARK_SMOKE : DIRT, alpha: 0.6 });
      return;
    }
    if (e.type === 'ballistic') {
      rockets.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, vy: 8, t: 0 });
      for (let i = 0; i < 40; i++) {
        const a = rnd() * Math.PI * 2;
        const sp = 14 + rnd() * 22;
        smoke.emit({ x: e.pos.x, y: e.pos.y - 10, z: e.pos.z, vx: Math.sin(a) * sp, vy: 2 + rnd() * 6, vz: Math.cos(a) * sp, drag: 0.7, life: 9 + rnd() * 5, size: 14, grow: 14, color: SMOKE, alpha: 0.75 });
      }
      fire.emit({ x: e.pos.x, y: e.pos.y - 6, z: e.pos.z, life: 0.5, size: 40, grow: 60, fire: true, heat: 1.6 });
      shake = Math.min(2.5, shake + Math.max(0, 1.6 - camPos.distanceTo(tmp.set(e.pos.x, e.pos.y, e.pos.z)) / 900));
      return;
    }
    if (e.type === 'launch') {
      for (let i = 0; i < 10; i++) smoke.emit({ x: e.pos.x + (rnd() - 0.5) * 6, y: e.pos.y, z: e.pos.z + (rnd() - 0.5) * 6, vx: (rnd() - 0.5) * 10, vy: 3 + rnd() * 4, vz: (rnd() - 0.5) * 10, drag: 1, life: 2.5, size: 6, grow: 10, color: SMOKE, alpha: 0.6 });
      return;
    }
    if (e.type !== 'explode') return;
    const dc = camPos.distanceTo(tmp.set(e.pos.x, e.pos.y, e.pos.z));
    shake = Math.min(2.5, shake + (e.big ? 2.2 : 1.1) * Math.max(0, 1 - dc / (e.big ? 400 : 220)));
    const { x, y, z } = e.pos;
    const k = e.big ? 1 : e.small ? 0.32 : 0.6;
    const dark = e.ground ? DIRT : DARK_SMOKE; // nổ dưới đất tung bụi đất
    fire.emit({ x, y, z, life: 0.16, size: 30 * k, grow: 90 * k, fire: true, heat: 1.2 });
    for (let i = 0; i < (e.big ? 22 : 12); i++) {
      const s = 26 * k * (0.4 + rnd());
      fire.emit({ x, y, z, vx: (rnd() - 0.5) * 2 * s, vy: (rnd() - 0.4) * 2 * s, vz: (rnd() - 0.5) * 2 * s, drag: 2.2, life: 0.6 + rnd() * 0.7, size: (5 + rnd() * 6) * k, grow: 14 * k, fire: true, alpha: 0.55 });
    }
    for (let i = 0; i < (e.big ? 26 : 12); i++) {
      const s = 14 * k;
      smoke.emit({ x, y, z, vx: (rnd() - 0.5) * 2 * s, vy: (rnd() - 0.3) * s, vz: (rnd() - 0.5) * 2 * s, drag: 1.2, life: 2.6 + rnd() * 1.8, size: (8 + rnd() * 8) * k, grow: 16 * k, color: rnd() < 0.5 ? dark : SMOKE, alpha: 0.75 });
    }
    // mảnh vỡ và tia lửa rơi theo trọng lực
    for (let i = 0; i < (e.big ? 16 : 8); i++) {
      const s = 60 * k;
      fire.emit({ x, y, z, vx: (rnd() - 0.5) * 2 * s, vy: (rnd() - 0.2) * s, vz: (rnd() - 0.5) * 2 * s, gravity: 30, drag: 0.6, life: 0.8 + rnd() * 0.8, size: 1.6, heat: 1.5, fire: true });
    }
    boom.position.set(x, y, z);
    boom.intensity = e.big ? 1.5e5 : 6e4;
  }

  // Vệt đạn pháo: đoạn thẳng rất sáng để bloom làm phát quang.
  const MAX_TR = 64;
  const tracerGeo = new THREE.BufferGeometry();
  tracerGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6 * MAX_TR), 3));
  const tracerColors = new Float32Array(6 * MAX_TR);
  tracerGeo.setAttribute('color', new THREE.Float32BufferAttribute(tracerColors, 3));
  const tracers = new THREE.LineSegments(tracerGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  tracers.frustumCulled = false;
  tracers.renderOrder = 5;
  scene.add(tracers);

  // ---------- chất lượng ----------
  // tier 3 "siêu nét": như tier 2 + bóng 4096, tia nắng, làm nét mạnh hơn (main.js cho vẽ trên độ phân giải
  // màn hình tới 1,5 lần); tier 2: khử răng cưa + bloom + bóng 2048 + tia nắng; tier 1: bloom + bóng; tier 0: vẽ thẳng.
  let post = null;
  try {
    post = createPost(renderer);
  } catch (err) {
    console.warn('Không bật được hậu kỳ', err);
  }
  let tier = 2;
  let scale = 1;
  let W = 1;
  let H = 1;
  function applySize() {
    renderer.setPixelRatio(baseDpr * scale);
    renderer.setSize(W, H, false);
    const v = renderer.getDrawingBufferSize(new THREE.Vector2());
    post?.setSize(v.x, v.y);
  }
  let treeDensity = 1;
  function setQuality(t) {
    tier = post ? t : 0;
    sun.castShadow = tier >= 1;
    ocean.setLite(tier <= 1);
    const size = tier >= 3 ? 4096 : tier >= 2 ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    post?.setMSAA(tier >= 2);
    treeDensity = tier >= 2 ? 1 : tier >= 1 ? 0.6 : 0.4;
    trees.userData.setDensity?.(treeDensity);
    if (post) {
      post.rays = tier >= 2;
      post.sharp = tier >= 3 ? 0.5 : tier >= 2 ? 0.35 : 0.25;
    }
  }
  // Lọc dị hướng tối đa cho mọi hoạ tiết (mặt biển, đảo, đường băng nhìn xiên vẫn nét).
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  function sharpenTextures(root) {
    const seen = new Set();
    root.traverse((o) => {
      for (const m of [o.material].flat()) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const texs = [m.map, m.normalMap, m.roughnessMap, m.alphaMap, ...Object.values(m.uniforms ?? {}).map((u) => u.value)];
        for (const t of texs) {
          if (t?.isTexture && t.anisotropy < maxAniso) {
            t.anisotropy = maxAniso;
            t.needsUpdate = true;
          }
        }
      }
    });
  }
  function setScale(s) {
    scale = s;
    applySize();
  }

  // ---------- thời điểm trong ngày ----------
  // Chỉnh màu kiểu phim theo thời điểm: vùng tối hơi xanh/tím, vùng sáng ấm.
  const GRADE = {
    dawn: { lift: [0.012, 0.006, 0.03], gain: [1.04, 0.99, 0.95] },
    noon: { lift: [0.0, 0.006, 0.016], gain: [1.02, 1.0, 0.97] },
    sunset: { lift: [0.022, 0.004, 0.034], gain: [1.06, 0.97, 0.9] },
  };
  let preset = null;
  /** wx: thời tiết của trận (weather.js), bỏ trống là trời quang. */
  let lastPreset = null;
  function setPreset(name, wx = null) {
    lastPreset = [name, wx];
    const key = `${name}:${wx?.kind ?? 'clear'}:${landMap}`;
    if (preset === key) return;
    preset = key;
    const p = sky.apply(name, scene, { sun, hemi }, wx, mapOf(landMap).biome);
    hemiBase = hemi.intensity;
    setClouds((wx?.cover ?? 0) > 0.5);
    ocean.setColors(p.water, p.shallow);
    clouds.relight();
    smoke.uLight.value.setRGB(...p.light);
    // trời u ám: tối hơn một chút, bỏ bớt sắc ấm / lạnh của thời điểm trong ngày
    const dim = wx?.dim ?? 0;
    renderer.toneMappingExposure = p.exposure * (1 - dim * 0.12);
    if (post) {
      post.exposure = p.exposure * (1 - dim * 0.12);
      const gr = GRADE[name] ?? GRADE.noon;
      post.setGrade(gr.lift.map((v) => v * (1 - dim)), gr.gain.map((v) => v + (1 - v) * dim));
    }
  }

  // ---------- buồng lái (lớp vẽ đè) ----------
  const cock = createCockpit();
  const cockScene = new THREE.Scene();
  const cockCam = new THREE.PerspectiveCamera(70, 1, 0.02, 10);
  const cockSun = new THREE.DirectionalLight(0xffffff, 2);
  const cockHemi = new THREE.HemisphereLight(0xdcecff, 0x2d4a5a, 1.1);
  cockScene.add(cock.group, cockSun, cockSun.target, cockHemi);
  const cockpitOverlay = { scene: cockScene, camera: cockCam };
  /** Góc nhìn: 'chase' (bám đuôi) hoặc 'cockpit' (trong buồng lái). */
  let view = 'chase';
  let overlayOn = false;
  const eyeW = new THREE.Vector3();
  const head = new THREE.Quaternion();
  const headE = new THREE.Euler(0, 0, 0, 'YXZ');
  let lookPitch = 0;
  const earV = new THREE.Vector3();
  const earW = new THREE.Vector3();
  /**
   * Rung khung máy bay: kéo G lớn (luồng khí xoáy trên cánh, từ ~5 G) và gió giật. Rung tần số cao, biên độ nhỏ,
   * xoay camera quanh chính nó nên không làm lệch tâm ngắm quá vài pixel. k: hệ số theo góc nhìn.
   */
  function buffet(g, k) {
    const p = g.player;
    const pull = Math.max(0, Math.min(1, ((p.gl ?? 1) - 5) / 4));
    const a = (pull * 0.0045 + (p.turb ?? 0) * 0.006) * k;
    if (a < 1e-5) return;
    const t = g.t;
    camera.rotateX((Math.sin(t * 71) * 0.5 + Math.sin(t * 113 + 1) * 0.3 + Math.sin(t * 29 + 2) * 0.2) * a);
    camera.rotateZ((Math.sin(t * 83 + 3) * 0.5 + Math.sin(t * 131) * 0.3 + Math.sin(t * 37 + 4) * 0.2) * a * 0.7);
  }
  /**
   * Phân cảnh camera ngắn (thời gian thật, main.js làm chậm trận cùng lúc):
   * kill (quay quanh vụ nổ trùm), nearMiss (bên cạnh máy bay nhìn tên lửa lướt qua),
   * missileCam (bám sau tên lửa tới lúc trúng), merge (nhìn ngang lúc giao đầu).
   */
  let kc = null;
  const SCENE_MS = { kill: 1500, nearMiss: 1100, missileCam: 2200, merge: 1100, bombCam: 7600, nukeCam: 14000, reveal: 6200 };

  // ---------- camera ----------
  const camPos = new THREE.Vector3(0, 900, 640);
  // camera bám đuôi: khoảng lệch so với máy bay (được làm mượt), có đang ở chế độ bám đuôi ở khung trước không
  const camOff = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const tmp3 = new THREE.Vector3();
  const Y5 = new THREE.Vector3(0, 5, 0);
  /** Hệ số khoảng lùi camera bám đuôi (người chơi thu phóng). */
  let chaseZoom = 1;
  let chaseOn = false;
  const tmp = new THREE.Vector3();
  const up = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);
  let current = null;
  let speedBlur = 0;
  let emitT = 0;
  let time = 0;

  // Cánh lái theo động tác: cánh liệng theo tốc độ lăn, lái độ cao theo tốc độ ngóc và độ kéo khi lượn, bánh lái theo tốc độ đổi hướng.
  const wrapA = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  const clampA = (x, m) => Math.max(-m, Math.min(m, x));
  function steerSurfaces(u, q, t) {
    const prev = u.ctlPrev;
    u.ctlPrev = { bank: q.bank, pitch: q.pitch, yaw: q.yaw, t };
    const dt = prev ? t - prev.t : 0;
    if (!(dt > 0) || dt > 0.5) return;
    const roll = wrapA(q.bank - prev.bank) / dt;
    const pitch = wrapA(q.pitch - prev.pitch) / dt;
    const yaw = wrapA(q.yaw - prev.yaw) / dt;
    const want = [clampA(roll * 0.22, 0.38), clampA(pitch * 0.5 + Math.min(0.9, Math.abs(q.bank)) * 0.16, 0.32), clampA(yaw * 0.35, 0.3)];
    const k = 1 - Math.exp(-dt * 9);
    const c = u.ctl;
    c.x += (want[0] - c.x) * k;
    c.y += (want[1] - c.y) * k;
    c.z += (want[2] - c.z) * k;
  }

  // Sóng nhiệt sau ống phụt của máy bay người chơi: chiếu miệng phụt và điểm cuối luồng nóng (30 m sau) lên màn hình.
  const hzA = new THREE.Vector3();
  const hzB = new THREE.Vector3();
  let hazeK = 0;
  const hzC = new THREE.Vector3();
  const hzD = new THREE.Vector3();
  const hzDir = new THREE.Vector3();
  /** Sóng nhiệt: mỗi miệng phụt một luồng (tối đa hai: hai động cơ ngoài cùng), dài hơn khi bật buồng đốt. */
  let burnWas = false;
  let burnOffT = 9;
  let lightT = 9;
  const RING_S = 0.5;
  const ringC = new THREE.Vector3();
  const ringP = new THREE.Vector3();
  /**
   * Xung áp suất lúc bật đốt sau: một vỏ cầu không khí bị nén lan ra từ miệng phụt, chỉ thấy được qua độ méo của
   * cảnh phía sau (như ảnh chụp schlieren), không có màu nên không che máy bay. Mờ dần trong nửa giây.
   */
  function ringFx() {
    const noz = playerModel?.userData.nozzles;
    if (lightT >= RING_S || !noz?.length || !playerModel.visible || view === 'cockpit') return post.setRing(0, 0, 0, 0, 0);
    ringC.set(0, 0, 0);
    for (const n of noz) ringC.add(ringP.set(n.x, n.y, n.z + 0.5).applyMatrix4((n.parent ?? playerModel).matrixWorld));
    ringC.divideScalar(noz.length);
    const d = ringC.distanceTo(camera.position);
    ringP.copy(ringC).project(camera);
    if (ringP.z > 1 || ringP.z < -1) return post.setRing(0, 0, 0, 0, 0);
    const k = lightT / RING_S;
    const R = 1.5 + 70 * lightT; // m (hiển thị chậm hơn vận tốc âm để mắt kịp thấy)
    const toScreen = 1 / (d * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    post.setRing((ringP.x + 1) / 2, (ringP.y + 1) / 2, R * toScreen, Math.max(0.006, R * 0.28 * toScreen), 0.014 * (1 - k) * (1 - k), d);
  }

  function hazeFx() {
    const noz = playerModel?.userData.nozzles;
    if (!noz?.length || !playerModel.visible || view === 'cockpit') return post.setHaze(0, 0, 0, 0, 0, 0);
    let a = noz[0];
    let b = noz[0];
    for (const n of noz) {
      if (n.x < a.x) a = n;
      if (n.x > b.x) b = n;
    }
    const pair = a === b || Math.abs(a.x - b.x) < 0.3 ? [a] : [a, b];
    playerModel.updateMatrixWorld();
    // luồng khí nóng thấy rõ chỉ vài chục mét sau miệng phụt; xa hơn đã hoà vào không khí
    const len = 10 + hazeK * 16;
    const out = [];
    let dist = 0;
    let w = 0;
    for (const n of pair) {
      // miệng phụt gắn trên khớp xoay (F-35B) thì lấy theo khớp: luồng nóng đi đúng hướng miệng phụt đang chỉ
      const ref = n.parent ?? playerModel;
      hzA.set(n.x, n.y, n.z).applyMatrix4(ref.matrixWorld);
      hzDir.set(n.x, n.y, n.z + 1).applyMatrix4(ref.matrixWorld).sub(hzA).normalize();
      const dd = hzA.distanceTo(camera.position);
      dist = Math.max(dist, dd);
      // luồng chĩa về camera bám đuôi: giới hạn 30% khoảng cách để phối cảnh không phóng to nó ra nửa màn hình
      hzB.copy(hzA).addScaledVector(hzDir, Math.min(len, dd * 0.3));
      hzC.copy(hzA).project(camera);
      hzD.copy(hzB).project(camera);
      if (hzC.z > 1 || hzD.z > 1 || hzC.z < -1) return post.setHaze(0, 0, 0, 0, 0, 0);
      out.push([(hzC.x + 1) / 2, (hzC.y + 1) / 2, (hzD.x + 1) / 2, (hzD.y + 1) / 2]);
      // bề rộng luồng ở miệng phụt tính theo chiều cao màn hình
      w = Math.max(w, ((n.r ?? 0.5) * 1.6) / (dd * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)));
    }
    const [p0, p1] = out;
    post.setHaze(p0[0], p0[1], p0[2], p0[3], w, hazeK * 2, dist, p1 ?? null);
  }

  function placePlane(o, a, t) {
    o.position.set(a.pos.x, a.pos.y, a.pos.z);
    // Đang thao diễn: vẽ theo tư thế riêng (mũi có thể khác hướng bay, như rắn hổ mang).
    const q = a.pose ?? a;
    o.rotation.set(q.pitch, -q.yaw, -q.bank, 'YXZ');
    if (o.userData.prop) o.userData.prop.rotation.z = t * 40;
    if (o.userData.ctl) steerSurfaces(o.userData, q, t);
    o.userData.stovl?.(a.stovl ?? 0, t);
    // cánh cụp xoè: xoè hết khi bay chậm hoặc thả càng, cụp dần khi tăng tốc (như máy tính dữ liệu bay của F-14)
    const sw = o.userData.sweep;
    if (sw && a.swing != null) sw(a.swing);
    else if (sw && a.speed != null) {
      // lượn gắt mất tốc hoặc chuẩn bị hạ cánh thì xoè hết 20°, bay thường khoảng 42°, tăng tốc là cụp hết 68°
      const st = AIRCRAFT[o.userData.type].stats;
      const lo = st.cruise * 0.75;
      const hi = st.cruise * 1.3;
      const want = (a.gear ?? 0) > 0.02 ? 0 : Math.max(0, Math.min(1, (a.speed - lo) / (hi - lo)));
      const k = (o.userData.swingK ??= want);
      const dt = Math.max(0, Math.min(0.1, t - (o.userData.swingT ?? t)));
      o.userData.swingT = t;
      // cánh thật xoay khoảng 12°/giây: hết hành trình mất 4 giây
      o.userData.swingK = k + Math.max(-dt * 0.25, Math.min(dt * 0.25, want - k));
      sw(o.userData.swingK);
    }
    const gear = o.userData.gear;
    if (gear) {
      gear.visible = (a.gear ?? 0) > 0.02;
      gear.scale.set(1, Math.max(0.02, a.gear ?? 0), 1);
    }
  }

  /** Mục tiêu mặt đất: đặt trên nền đất (điểm ngắm cao hơn nền `aim`), bệ phóng / pháo xoay theo hướng ngắm, radar quay. */
  function placeGround(o, e, t) {
    o.position.set(e.pos.x, e.pos.y - (GROUND[e.kind]?.aim ?? 0), e.pos.z);
    o.rotation.set(0, -e.yaw, 0);
    const tu = o.userData.turret;
    if (tu) {
      const d = -((e.aimYaw ?? e.yaw) - e.yaw) - tu.rotation.y;
      // bám 10% mỗi khung 60 FPS, quy theo thời gian để FPS cao không làm tháp xoay nhanh hơn
      tu.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (1 - Math.pow(0.9, frameDt * 60));
    }
    if (o.userData.spin) o.userData.spin.rotation.y = t * 1.4;
    // bệ phóng đạn đạo: dựng tên lửa gần thẳng đứng (~85°), sau khi phóng giá trống cho tới khi nạp tên lửa mới
    if (o.userData.erector) {
      o.userData.erector.rotation.x = -(e.erect ?? 0) * 1.48;
      o.userData.missile.visible = e.loaded !== false;
    }
  }

  /**
   * Tàu nổi trên sóng lừng: lấy độ cao mặt nước ở mũi, đuôi và hai mạn rồi tính độ nhô, góc chúi và góc lắc.
   * Thân càng dài càng "san phẳng" các con sóng ngắn, nên tàu sân bay gần như đứng yên còn khu trục hạm
   * chồm lên hạ xuống rõ hơn. Lắc ngang chậm và trễ hơn sóng một chút như quán tính thật của thân tàu.
   */
  function floatShip(o, e, roll0) {
    const L = e.len ?? (e.size ?? 35) * 1.8;
    const B = L * 0.16;
    const fx = Math.sin(e.yaw), fz = -Math.cos(e.yaw);
    const sx = -fz, sz = fx;
    const bow = swellAt(e.pos.x + fx * L * 0.4, e.pos.z + fz * L * 0.4, time).h;
    const stern = swellAt(e.pos.x - fx * L * 0.4, e.pos.z - fz * L * 0.4, time).h;
    const port = swellAt(e.pos.x - sx * B, e.pos.z - sz * B, time - 0.6).h;
    const star = swellAt(e.pos.x + sx * B, e.pos.z + sz * B, time - 0.6).h;
    const mid = swellAt(e.pos.x, e.pos.z, time).h;
    const heave = (bow + stern + port + star + mid * 2) / 6;
    o.position.set(e.pos.x, e.pos.y + heave, e.pos.z);
    // biên độ lắc đã giảm vì hai mạn cách nhau ít so với bước sóng; nhân thêm để thân hẹp lắc rõ hơn thân rộng
    o.rotation.set(Math.atan2(bow - stern, L * 0.8), -e.yaw, roll0 + Math.atan2(star - port, B * 2) * 1.4, 'YXZ');
    return heave;
  }

  /** Tàu chạy: bọt trắng ở mũi và vệt sóng sau đuôi; tên lửa hành trình kéo vệt khói mỏng. */
  const FOAM = [0.93, 0.95, 0.97];
  // ---------- chiến trường ----------
  // Cột khói đen từ các đảo đang giao tranh (một cột mỗi đảo, vị trí cố định theo đảo).
  const plumes = frontIslands().slice(0, 5).map((isl, i) => {
    const a = i * 2.4 + 0.7;
    for (let r = isl.R * 0.45; r > 0; r -= 20) {
      const x = isl.x + Math.sin(a) * r;
      const z = isl.z - Math.cos(a) * r;
      if (groundHeight(x, z) > 5) return { x, y: groundHeight(x, z), z };
    }
    return { x: isl.x, y: groundHeight(isl.x, isl.z), z: isl.z };
  });
  // Đầu cầu quân ta trong nhiệm vụ yểm trợ: vài xe tăng phe ta quay về phía địch.
  let beach = null;
  let beachOp = null;
  function battleFx(g, dt) {
    for (const P of plumes) {
      if (rnd() > dt * 2.2 || camPos.distanceTo(tmp.set(P.x, P.y, P.z)) > 9000) continue;
      smoke.emit({ x: P.x + (rnd() - 0.5) * 12, y: P.y, z: P.z + (rnd() - 0.5) * 12, vx: 3 + rnd() * 2, vy: 20 + rnd() * 6, vz: (rnd() - 0.5) * 2, drag: 0.02, life: 18 + rnd() * 4, size: 16 + rnd() * 8, grow: 11, color: DARK_SMOKE, alpha: 0.6 });
      if (rnd() < 0.3) fire.emit({ x: P.x, y: P.y + 2, z: P.z, vy: 6, life: 0.7, size: 12, grow: 10, fire: true, alpha: 0.6 });
    }
    // bụi sau xe tăng đang chạy
    for (const e of g.enemies) {
      if (!e.moving || rnd() > dt * 7) continue;
      const bx = e.pos.x - Math.sin(e.yaw) * 4;
      const bz = e.pos.z + Math.cos(e.yaw) * 4;
      smoke.emit({ x: bx + (rnd() - 0.5) * 3, y: e.pos.y - 1.5, z: bz + (rnd() - 0.5) * 3, vx: (rnd() - 0.5) * 2, vy: 1 + rnd(), vz: (rnd() - 0.5) * 2, drag: 0.8, life: 3 + rnd() * 2, size: 4, grow: 7, color: DIRT, alpha: 0.5 });
    }
    const op = g.op;
    // khói đỏ bộ binh thả đánh dấu mục tiêu, cháy trong một chu kỳ đánh dấu
    if (op?.mark && g.t - op.mark.at < CAS.markEvery && rnd() < dt * 14) {
      const m = op.mark;
      smoke.emit({ x: m.x + (rnd() - 0.5) * 2, y: m.y + 0.5, z: m.z + (rnd() - 0.5) * 2, vx: 1.5 + rnd(), vy: 3 + rnd() * 2, vz: (rnd() - 0.5), drag: 0.4, life: 6 + rnd() * 2, size: 3, grow: 7, color: RED_SMOKE, alpha: 0.85 });
    }
    if (op !== beachOp) {
      if (beach) scene.remove(beach);
      beach = null;
      beachOp = op;
      if (op?.kind === 'cas') {
        beach = new THREE.Group();
        const face = Math.atan2(op.ex - op.fx, -(op.ez - op.fz));
        for (let i = 0; i < 4; i++) {
          const m = Mo.groundModel(i === 3 ? 'aaa' : 'tank', false, true);
          const side = (i - 1.5) * 22;
          const x = op.fx + Math.cos(face) * side + Math.sin(face) * (i % 2) * 10;
          const z = op.fz + Math.sin(face) * side - Math.cos(face) * (i % 2) * 10;
          m.position.set(x, groundHeight(x, z), z);
          m.rotation.y = -face + (rnd() - 0.5) * 0.3;
          beach.add(m);
        }
        scene.add(beach);
      }
    }
  }

  function shipFx(g, dt) {
    for (const e of g.enemies) {
      if (e.kind === 'cruise') {
        if (rnd() < dt * 30) smoke.emit({ x: e.pos.x, y: e.pos.y, z: e.pos.z, life: 1.6, size: 1.5, grow: 4, color: SMOKE, alpha: 0.35 });
        continue;
      }
      if (!e.ship) continue;
      const L = e.size * 1.8;
      const fx = Math.sin(e.yaw);
      const fz = -Math.cos(e.yaw);
      const n = rnd() < dt * 18 ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const side = rnd() < 0.5 ? -1 : 1;
        const sx = Math.cos(e.yaw) * side;
        const sz = Math.sin(e.yaw) * side;
        // đuôi tàu: vệt rộng dần
        const wy = swellAt(e.pos.x, e.pos.z, time).h;
        smoke.emit({ x: e.pos.x - fx * L * 0.5 + sx * 4, y: wy + 0.6, z: e.pos.z - fz * L * 0.5 + sz * 4, vx: sx * 2, vy: 0, vz: sz * 2, drag: 0.2, life: 14, size: 7, grow: 4, color: FOAM, alpha: 0.5 });
        // mũi tàu: sóng tách hai bên
        smoke.emit({ x: e.pos.x + fx * L * 0.48 + sx * 3, y: wy + 0.8, z: e.pos.z + fz * L * 0.48 + sz * 3, vx: sx * 6, vy: 0.5, vz: sz * 6, drag: 0.6, life: 5, size: 4, grow: 5, color: FOAM, alpha: 0.55 });
      }
    }
  }

  /** Luồng phụt của F-35B quét mặt đất: bụi và hơi nóng toả tròn dưới bụng máy bay. */
  const DUST = [0.62, 0.58, 0.52];
  function vtolDust(p, ground, dt) {
    const h = p.pos.y - ground;
    if (p.fan < 0.2 || h > 55) return;
    const k = p.fan * (1 - h / 55);
    const n = Math.min(12, Math.round(k * 160 * dt) + (rnd() < k ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const sp = 18 + rnd() * 26;
      smoke.emit({ x: p.pos.x + Math.sin(a) * 3, y: ground + 0.8, z: p.pos.z + Math.cos(a) * 3, vx: Math.sin(a) * sp, vy: 1 + rnd() * 3, vz: Math.cos(a) * sp, drag: 1.4, life: 1.4 + rnd() * 1.4, size: 3 + rnd() * 3, grow: 9, color: DUST, alpha: 0.42 * k });
    }
    // lửa phụt chạm mặt bê tông khi còn sát đất
    if (h < 14 && rnd() < k) fire.emit({ x: p.pos.x + (rnd() - 0.5) * 2, y: ground + 0.5, z: p.pos.z + 7.5 + (rnd() - 0.5) * 2, vx: (rnd() - 0.5) * 30, vz: (rnd() - 0.5) * 30, drag: 3, life: 0.25, size: 2.5, grow: 6, fire: true, alpha: 0.5 * k });
  }

  function setFlames(list, power, mat) {
    mat.uniforms.uPower.value = power;
    let len = 0;
    for (const { f, glow, r, glowK = 1, flameK = 1 } of list) {
      f.scale.y = (1.6 + power * 6) * flameK * (0.94 + rnd() * 0.12);
      const shimmer = 1 + mat.uniforms.uWarm.value * 0.045 * Math.sin(U.uTime.value * 29 + r * 13);
      glow.scale.setScalar(r * (1.0 + power * 1.5) * glowK * shimmer);
      len = f.scale.y;
      mat.uniforms.uSpace.value = r * 2 * 1.3;
    }
    mat.uniforms.uLen.value = len;
  }

  // ---------- màn hạ cánh: tàu sân bay phe ta và đèn PAPI cạnh đường băng ----------
  let navy = null;
  function navyCarrier() {
    if (navy) return navy;
    navy = Mo.shipModel('carrier');
    // Bốn sợi cáp hãm vắt ngang boong chéo (vuông góc với hướng hạ cánh), cột đỡ hai đầu.
    const cable = new THREE.MeshStandardMaterial({ color: '#2b2e31', roughness: 0.5, metalness: 0.7 });
    const ax = Math.sin(DECK.angle);
    const az = -Math.cos(DECK.angle);
    for (const d of DECK.wires) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 26, 6), cable);
      w.rotation.set(0, -DECK.angle, Math.PI / 2, 'YXZ');
      w.position.set(DECK.lx + ax * d, DECK.top + 0.12, DECK.lz + az * d);
      navy.add(w);
    }
    // Đường tâm boong chéo: vạch trắng đứt quãng.
    const paint = new THREE.MeshBasicMaterial({ color: '#d8dcdf' });
    for (let d = 4; d < DECK.len; d += 9) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 4.5), paint);
      m.rotation.set(-Math.PI / 2, -DECK.angle, 0, 'YXZ');
      m.position.set(DECK.lx + ax * d, DECK.top + 0.05, DECK.lz + az * d);
      navy.add(m);
    }
    return navy;
  }
  const papi = new THREE.Group();
  {
    const box = new THREE.BoxGeometry(1.4, 1, 1);
    const boxMat = new THREE.MeshStandardMaterial({ color: '#3a3e42', roughness: 0.7 });
    // Bên trái theo hướng hạ cánh (+z) là phía +x; đèn ngoài cùng ứng với góc thấp nhất.
    for (let i = 0; i < 4; i++) {
      const x = RUNWAY.halfW + 10 + i * 9;
      const b = new THREE.Mesh(box, boxMat);
      b.position.set(x, RUNWAY.y + 0.4, RUNWAY.z + RUNWAY.aim);
      papi.add(b);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.position.set(x, RUNWAY.y + 1.1, RUNWAY.z + RUNWAY.aim - 0.6);
      s.userData.th = [3.5, 3.17, 2.83, 2.5][i];
      papi.add(s);
    }
    papi.visible = false;
    scene.add(papi);
  }
  const PAPI_RED = new THREE.Color(4, 0.25, 0.15);
  const PAPI_WHITE = new THREE.Color(3.2, 3.2, 3);
  function landingScene(g) {
    const L = g.landing;
    if (L?.preset) setPreset(L.preset);
    const ship = L?.ship;
    if (ship) {
      const n = navyCarrier();
      if (!n.parent) scene.add(n);
      const S = guidance(L, g.player.pos).S;
      n.position.set(ship.x, S.y - DECK.top, ship.z);
      n.rotation.set(0, -ship.yaw, 0);
    } else if (navy?.parent) scene.remove(navy);
    papi.visible = L?.kind === 'runway';
    if (papi.visible) {
      // Màu mỗi đèn theo góc nhìn từ camera xuống điểm chạm, như đèn PAPI thật.
      const d = Math.hypot(camera.position.x - RUNWAY.x, camera.position.z - (RUNWAY.z + RUNWAY.aim));
      const ang = (Math.atan2(camera.position.y - RUNWAY.y, d) * 180) / Math.PI;
      const size = Math.max(2.5, d * 0.006);
      for (const s of papi.children) {
        if (!s.isSprite) continue;
        s.material.color.copy(ang > s.userData.th ? PAPI_WHITE : PAPI_RED);
        s.scale.setScalar(size);
      }
    }
  }

  let frameDt = 0;
  function render(g, dt) {
    frameDt = dt;
    if (g !== current) {
      for (const o of objects.values()) scene.remove(o);
      objects.clear();
      smoke.clear();
      fire.clear();
      delayed.length = 0;
      for (const t of trails) t.clear();
      rockets.length = 0;
      for (const w of falling) scene.remove(w.o);
      falling.length = 0;
      // trận ở bản đồ khác bản đồ đang dựng: dựng lại đất liền trước
      if (g.map && g.map !== landMap) setMap(g.map);
      city.reset();
      nuke.reset();
      bomb.visible = false;
      current = g;
      setPreset(g.weather?.sky ?? g.story?.m.preset ?? PRESET_NAMES[Math.floor(rnd() * PRESET_NAMES.length)], g.weather);
    }
    time += dt;
    U.uTime.value = time;
    for (let i = delayed.length - 1; i >= 0; i--) {
      if (time >= delayed[i].at) fx(delayed.splice(i, 1)[0].e);
    }
    const p = g.player;
    setPlayer(g.spec.id);
    placePlane(playerModel, p, g.t);
    playerModel.visible = !g.over;
    updateChute(g);
    overlayOn = false;
    // Bật đốt sau (sau khi đã tắt ít nhất ~1 giây): nhiên liệu phun vào luồng khí nóng bén lửa cùng lúc, ngọn lửa
    // loé dài ra một nhịp rồi ổn định, và một xung áp suất toả ra từ miệng phụt (vòng không khí méo, xem ringFx).
    if (p.boosting && !g.over) {
      if (!burnWas && burnOffT > 1) {
        lightT = 0;
        shake = Math.max(shake, 0.5);
      }
      burnWas = true;
    } else {
      if (burnWas) burnOffT = 0;
      burnWas = false;
      burnOffT += dt;
    }
    lightT += dt;
    const puff = p.boosting ? 0.45 * Math.exp(-lightT * 8) : 0;
    setFlames(flames, p.boosting ? 1 + puff : 0.25 + (p.fan ?? 0) * 0.55, playerFlame);
    // bật buồng đốt: khí phụt nóng hơn hẳn (~1700°C so với ~600°C) nên rung mạnh gấp ba và luồng dài hơn;
    // nóng lên / nguội đi trong khoảng nửa giây chứ không bật tắt đột ngột
    const hzT = g.over ? 0 : p.boosting ? 1.15 : 0.35;
    hazeK += (hzT - hazeK) * Math.min(1, dt * (hzT > hazeK ? 5 : 2.5));
    // Nhoè tốc độ ở mép màn hình khi tăng tốc (tắt trong cảnh dàn dựng).
    const fast = !g.cine && !g.over && p.boosting ? Math.min(1, Math.max(0, (p.speed - g.spec.stats.cruise) / (g.spec.stats.max - g.spec.stats.cruise + 1))) : 0;
    speedBlur += (fast - speedBlur) * Math.min(1, dt * 3);
    if (post) post.speed = speedBlur * 0.7;
    if (g.cine) vtolDust(p, padY, dt);

    landingScene(g);
    alive.clear();
    builds = 0;
    sync(g.enemies, makeEnemy, (o, e) => (e.ground ? placeGround(o, e, g.t) : e.ship ? floatShip(o, e, 0) : placePlane(o, e, g.t)), alive);
    shipFx(g, dt);
    rocketFx(dt);
    wreckFx(dt);
    battleFx(g, dt);
    // Đồng đội: sơn phe ta, có lửa động cơ.
    sync(g.allies, (a) => {
      const m = Mo.aircraftModel(a.type, AIRCRAFT[a.type]?.color ?? '#555');
      m.userData.flames = addFlames(m, allyFlame);
      return m;
    }, (o, a) => placePlane(o, a, g.t), alive);
    allyFlame.uniforms.uPower.value = 0.4;
    // Vật phẩm: quả cầu sáng màu theo loại và vòng xoay quanh.
    sync(g.pickups, makePickup, (o, it) => {
      o.position.set(it.pos.x, it.pos.y + Math.sin(it.t * 2.2) * 2, it.pos.z);
      o.userData.ring.rotation.set(it.t * 1.3, it.t * 2.1, 0);
      // mờ dần và nhấp nháy trong 4 giây cuối đời của vật phẩm (tiếp tế sống lâu hơn vật phẩm thường)
      const life = it.life ?? 30;
      const fade = Math.max(0, Math.min(1, (life - it.t) / 3)) * (it.t > life - 4 ? 0.5 + 0.5 * Math.sin(it.t * 18) : 1);
      const pulse = it.supply ? 0.75 + 0.25 * Math.sin(it.t * 5) : 1;
      o.userData.glow.material.opacity = fade * pulse;
      o.userData.ring.material.opacity = fade * 0.9;
      if (o.userData.crate) {
        // dù đung đưa nhẹ, cột sáng nhấp nháy; khói cam bốc lên và trôi theo gió
        o.userData.crate.rotation.set(Math.sin(it.t * 1.3) * 0.08, it.t * 0.2, Math.sin(it.t * 1.7) * 0.08);
        o.userData.chute.rotation.y = it.t * 0.2;
        o.userData.beam.material.opacity = 0.45 * fade * pulse;
        // pháo khói đánh dấu bãi thả: cột khói cam đặc bốc cao ~250 m, loe rộng dần, thấy từ vài km
        if (fade > 0 && rnd() < dt * 14) {
          smoke.emit({ x: o.position.x + (rnd() - 0.5) * 4, y: o.position.y - 2, z: o.position.z + (rnd() - 0.5) * 4, vx: 3 + rnd() * 4, vy: 26 + rnd() * 10, vz: (rnd() - 0.5) * 4, drag: 0.1, life: 14, size: 14, grow: 22, color: SUPPLY_SMOKE, alpha: 0.85 * fade });
        }
      }
    }, alive);
    // Xác tàu: nghiêng dần, chìm xuống, cháy và bốc khói.
    sync(g.wrecks, (w) => (w.ground ? Mo.groundModel(w.type, true) : Mo.shipModel(w.type)), (o, w) => {
      if (w.ground) {
        // xác mục tiêu mặt đất: cháy âm ỉ, cột khói đen bốc cao
        o.position.set(w.pos.x, w.pos.y - (GROUND[w.type]?.aim ?? 0), w.pos.z);
        o.rotation.y = -w.yaw;
        if (rnd() < dt * 10) {
          const r = (w.len ?? 10) * 0.5;
          const x = w.pos.x + (rnd() - 0.5) * r;
          const z = w.pos.z + (rnd() - 0.5) * r;
          smoke.emit({ x, y: w.pos.y, z, vx: (rnd() - 0.5) * 2, vy: 8 + rnd() * 5, vz: (rnd() - 0.5) * 2, drag: 0.3, life: 8 + rnd() * 3, size: 8 + rnd() * 6, grow: 12, color: DARK_SMOKE, alpha: 0.7 });
          if (w.t < 12) fire.emit({ x, y: w.pos.y, z, vy: 5, life: 0.6, size: 6, grow: 6, fire: true, alpha: 0.7 });
        }
        return;
      }
      const aimY = w.type === 'carrier' ? 12 : 8;
      // xác tàu vẫn bị sóng xô trong lúc nghiêng dần và chìm
      floatShip(o, w, Math.min(0.35, w.t * 0.03));
      o.position.y -= Math.max(0, w.t - 1) ** 1.6 * 0.9;
      o.rotation.x -= Math.min(0.12, w.t * 0.012);
      if (rnd() < dt * 14 && w.t < 13) {
        const f = rnd() - 0.5;
        const x = w.pos.x + Math.sin(w.yaw) * f * w.len;
        const z = w.pos.z - Math.cos(w.yaw) * f * w.len;
        const y = Math.max(2, o.position.y - aimY + 14);
        smoke.emit({ x, y, z, vx: (rnd() - 0.5) * 3, vy: 7 + rnd() * 5, vz: (rnd() - 0.5) * 3, drag: 0.3, life: 7 + rnd() * 3, size: 12 + rnd() * 8, grow: 14, color: DARK_SMOKE, alpha: 0.7 });
        fire.emit({ x, y, z, vy: 6, life: 0.7, size: 10, grow: 8, fire: true, alpha: 0.7 });
      }
    }, alive);
    sync(g.missiles, (m) => Mo.missileModel(m.enemy), (o, m) => {
      o.position.set(m.pos.x, m.pos.y, m.pos.z);
      o.lookAt(m.pos.x - m.dir.x, m.pos.y - m.dir.y, m.pos.z - m.dir.z);
    }, alive);
    for (const [k, o] of objects) {
      if (!alive.has(k)) {
        objects.delete(k);
        // máy bay vừa bị bắn hạ (không phải bay thoát) thì để xác rơi tiếp
        if (k.hp <= 0 && !k.gone && k.yaw != null && !k.ground && !k.ship && k.kind !== 'cruise' && falling.length < 12) addWreck(o, k);
        else scene.remove(o);
      }
    }

    // Khói tên lửa, mồi nhiệt, khói máy bay hỏng, vệt hơi đầu cánh khi rẽ gắt.
    emitT -= dt;
    if (emitT <= 0 && dt > 0) {
      emitT = 0.025;
      for (const m of g.missiles) {
        smoke.emit({ x: m.pos.x, y: m.pos.y, z: m.pos.z, vx: (rnd() - 0.5) * 3, vy: (rnd() - 0.5) * 3, vz: (rnd() - 0.5) * 3, life: 2.2, size: 2.2, grow: 5, color: [0.92, 0.92, 0.94], alpha: 0.6 });
        fire.emit({ x: m.pos.x, y: m.pos.y, z: m.pos.z, life: 0.12, size: 2.6, fire: true, heat: 1.2 });
      }
      for (const f of g.flares) {
        fire.emit({ x: f.pos.x, y: f.pos.y, z: f.pos.z, life: 0.5, size: 6, grow: 3, fire: true, heat: 1.8 });
        smoke.emit({ x: f.pos.x, y: f.pos.y, z: f.pos.z, life: 1.8, size: 2, grow: 4, color: [0.95, 0.95, 0.95], alpha: 0.5 });
      }
      for (const e of g.enemies) {
        if (e.maxHp && e.hp < e.maxHp * 0.5) {
          smoke.emit({ x: e.pos.x, y: e.pos.y, z: e.pos.z, life: 2, size: 3, grow: 7, color: DARK_SMOKE, alpha: 0.65 });
          if (e.hp < e.maxHp * 0.25) fire.emit({ x: e.pos.x, y: e.pos.y, z: e.pos.z, life: 0.25, size: 3.5, fire: true });
        }
      }
      if (!g.over && p.hp < p.maxHp * 0.35) {
        smoke.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, life: 1.6, size: 2, grow: 6, color: DARK_SMOKE, alpha: 0.5 });
      }
    }
    // vệt hơi đầu cánh khi lượn gắt (nghiêng cánh lớn hoặc kéo cần mạnh)
    const pull = Math.max((Math.abs(p.bank) - 0.75) / 0.5, (Math.abs(p.pitch) - 0.5) / 0.4);
    // hơi nước chỉ ngưng tụ khi không khí đủ ẩm: trời mưa, mây dày, bình minh và bay thấp trên biển thì vệt dày và
    // xuất hiện sớm; trời quang khô, bay cao thì mỏng, phải lượn gắt hơn mới thấy
    const W = g.weather;
    const hum = Math.min(1.1, (W ? 0.45 + W.cover * 0.25 + W.rain * 0.35 + (W.sky === 'dawn' ? 0.1 : 0) : 0.6) * Math.max(0.45, Math.min(1.15, 1.15 - p.pos.y / 4500)));
    vapor += ((g.over ? 0 : Math.max(0, Math.min(1, pull * (0.45 + hum * 0.75)))) - vapor) * Math.min(1, dt * 6);
    // mây hơi nước phủ lưng cánh: chỉ khi kéo thật gắt (vệt đầu cánh xuất hiện sớm hơn)
    const vm = playerModel.userData.vapor;
    if (vm) {
      const k = Math.max(0, Math.min(1, (vapor - 0.45) / 0.45));
      vm.visible = k > 0.01;
      vm.material.uniforms.uK.value = k * k * (3 - 2 * k);
      vm.material.uniforms.uT.value = g.t;
    }
    // nón hơi nước: chỉ khi tăng lực sát tốc độ tối đa (gần vận tốc âm) trong không khí ẩm, bay thấp
    const cone = playerModel.userData.cone;
    if (cone) {
      const top = g.spec.stats.max;
      const fast = Math.max(0, Math.min(1, (p.speed - top * 0.93) / (top * 0.06)));
      const want = g.over || g.cine ? 0 : fast * Math.max(0, Math.min(1, (hum - 0.5) * 2.2));
      // chập chờn: áp suất dao động quanh ngưỡng ngưng tụ nên chuông loé lên tắt xuống liên tục
      const flutter = 0.7 + 0.3 * Math.sin(g.t * 23) * Math.sin(g.t * 7.3);
      coneK += (want * flutter - coneK) * Math.min(1, dt * 10);
      cone.visible = coneK > 0.02 && view !== 'cockpit';
      coneMat.uniforms.uK.value = coneK;
      coneMat.uniforms.uT.value = g.t;
    }
    if (dt > 0) {
      playerModel.updateMatrixWorld();
      playerModel.userData.tips.forEach((t, i) => trails[i].push(tipW.copy(t).applyMatrix4(playerModel.matrixWorld), vapor));
    }
    smoke.update(dt, camera);
    fire.update(dt, camera);
    boom.intensity *= Math.exp(-dt * 9);

    // Vệt đạn: đầu sáng, đuôi mờ.
    const pos = tracerGeo.attributes.position.array;
    let n = 0;
    for (const tr of g.tracers.slice(-MAX_TR)) {
      const k = n * 6;
      pos[k] = tr.from.x;
      pos[k + 1] = tr.from.y;
      pos[k + 2] = tr.from.z;
      pos[k + 3] = tr.to.x;
      pos[k + 4] = tr.to.y;
      pos[k + 5] = tr.to.z;
      const c = tr.enemy ? [4, 0.9, 0.6] : [4, 3, 1.2];
      tracerColors.set(c.map((x) => x * 0.3), k);
      tracerColors.set(c, k + 3);
      n++;
    }
    tracerGeo.setDrawRange(0, n * 2);
    tracerGeo.attributes.position.needsUpdate = true;
    tracerGeo.attributes.color.needsUpdate = true;

    updateNukeFx(g, dt);
    const inside = view === 'cockpit' && !g.over;
    // mặt phẳng cắt gần: trong buồng lái cần sát mắt (0,5 m); các góc nhìn khác để 2 m cho độ sâu chính xác hơn
    // 4 lần ở xa, nếu không mép bờ đảo và mặt biển cách vài km giành nhau hiện (nhấp nháy)
    camera.near = inside ? 0.5 : 2;
    for (const m of playerModel.children) if (m.userData.part === 'pilot' || m.userData.part === 'visor' || m.userData.part === 'hud') m.visible = !inside || !!g.cine || !!kc;
    const wasChase = chaseOn;
    chaseOn = false;
    if (g.cine) {
      cineCamera(g, dt);
      finishFrame();
      return;
    }
    // Mở màn nhiệm vụ chiến dịch: camera lượn từ trước mũi ra sau đuôi rồi nhập vào góc bám đuôi.
    if (g.story && !g.over && g.t - g.playT < INTRO_S && !inside) {
      introCamera(g, (g.t - g.playT) / INTRO_S);
      finishFrame();
      return;
    }
    if (post && kc?.kind !== 'reveal') post.setDof(0, 100);
    if (kc) {
      // cảnh bom / vụ nổ tính theo thời gian game (khớp với hiệu ứng, đúng cả khi tạm dừng hay máy chậm)
      const k = kc.t0 != null ? ((time - kc.t0) * 1000) / SCENE_MS[kc.kind] : (performance.now() - kc.start) / SCENE_MS[kc.kind];
      if (k >= 1 || g.over || (kc.kind === 'missileCam' && kc.endAt && performance.now() > kc.endAt)) kc = null;
      else {
        if (kc.kind === 'kill') killCamera(k);
        else sceneCamera(g, k);
        finishFrame();
        return;
      }
    }
    if (inside) {
      cockpitCamera(g, dt);
      finishFrame();
      return;
    }
    // Camera bám đuôi: phía sau, hơi cao, nghiêng theo cánh một nửa cho cảm giác lượn mà không chóng mặt.
    // Lúc hạ cánh mũi ngóc cao hơn đường bay một góc tấn: camera bám theo đường bay để luôn thấy đường băng / boong.
    const Lg = g.landing;
    const v = Lg && Lg.phase === 'air' && Lg.gam != null ? forwardOf(p.yaw, Lg.gam) : fwdOf(p);
    const fwd = new THREE.Vector3(v.x, v.y, v.z);
    // Làm mượt khoảng lệch so với máy bay chứ không làm mượt vị trí tuyệt đối: máy bay bay hàng trăm m/s nên nếu
    // camera đuổi theo vị trí, độ trễ (≈ vận tốc × dt / 2) đổi theo từng khung hình và máy bay giật trên màn hình.
    const pp = tmp2.set(p.pos.x, p.pos.y, p.pos.z);
    // Khoảng lùi gồm cả phần tụt theo tốc độ (≈ vận tốc / 7) mà cách cũ tạo ra, để khung hình giữ như trước.
    // chaseZoom: người chơi thu phóng (nhỏ hơn 1 là kéo camera lại gần máy bay)
    // Dù hãm bung sau đuôi: lùi xa và nâng cao camera để thấy cả tán dù (nếu không tán dù trùm lên camera).
    const chuteK = Lg?.chute?.state === 'open' ? Lg.chute.k : 0;
    const wantOff = tmp.copy(fwd).multiplyScalar((-21 - p.speed * 0.173) * chaseZoom * (1 + 0.9 * chuteK)).addScaledVector(Y5, Math.sqrt(chaseZoom) * (1 + 1.6 * chuteK));
    if (!wasChase) camOff.subVectors(camPos, pp);
    if (g.t < 0.1 || dt === 0) camOff.copy(wantOff);
    else camOff.lerp(wantOff, 1 - Math.exp(-dt * 7));
    chaseOn = true;
    camPos.copy(pp).add(camOff);
    camera.position.copy(camPos);
    if (shake > 0.01) {
      shake *= Math.exp(-dt * 5);
      const t = g.t * 37;
      camera.position.x += Math.sin(t * 1.3) * shake;
      camera.position.y += Math.sin(t * 1.7 + 1) * shake * 0.8;
      camera.position.z += Math.sin(t * 1.1 + 2) * shake;
    }
    const right = fwd.clone().cross(Y).normalize();
    const b = p.bank * 0.5;
    up.set(0, 1, 0).multiplyScalar(Math.cos(b)).addScaledVector(right, Math.sin(b));
    camera.up.copy(up);
    camera.lookAt(p.pos.x + v.x * 60, p.pos.y + v.y * 60 + 3, p.pos.z + v.z * 60);
    buffet(g, 0.7);
    // bật đốt sau: lực đẩy tăng vọt, góc nhìn nở ra một nhịp như bị đạp vào lưng ghế
    camera.fov = 62 + (p.speed - g.spec.stats.cruise) * 0.08 + 2.5 * Math.exp(-lightT * 5);
    camera.updateProjectionMatrix();

    finishFrame();
  }

  /**
   * Camera điện ảnh cho cảnh cất/hạ cánh thẳng đứng: quay chậm quanh máy bay từ thấp,
   * lùi xa dần khi máy bay tăng tốc; cuối cảnh cất cánh trượt về vị trí bám đuôi để nối mượt.
   */
  function cineCamera(g, dt) {
    const p = g.player;
    const c = g.cine;
    const take = c.kind === 'takeoff';
    const a = (take ? 2.4 : 0.9) + c.t * 0.16;
    const dist = 26 + p.speed * 0.12;
    const want = tmp.set(p.pos.x + Math.sin(a) * dist, Math.max(padY + 2.5, p.pos.y + (take ? 2 : 6)), p.pos.z + Math.cos(a) * dist);
    if (take) {
      // 2 giây cuối: trộn dần sang camera bám đuôi
      const k = Math.max(0, Math.min(1, (c.t - 10) / 2));
      const v = fwdOf(p);
      const chase = new THREE.Vector3(p.pos.x - v.x * (21 + p.speed * 0.03), p.pos.y - v.y * 21 + 5, p.pos.z - v.z * (21 + p.speed * 0.03));
      want.lerp(chase, k * k);
    }
    camPos.lerp(want, dt === 0 || c.t < 0.05 ? 1 : 1 - Math.exp(-dt * 4));
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(p.pos.x, p.pos.y + 0.5, p.pos.z);
    camera.fov = 50;
    camera.updateProjectionMatrix();
  }
  const padY = padGround();

  const lookPt = new THREE.Vector3();
  const side = new THREE.Vector3();
  /** Các phân cảnh không chiến: đặt camera theo vị trí sống của máy bay / tên lửa. */
  function sceneCamera(g, k) {
    const p = g.player;
    const v = fwdOf(p);
    const f = new THREE.Vector3(v.x, v.y, v.z);
    side.copy(f).cross(Y).normalize();
    camera.up.set(0, 1, 0);
    if (kc.kind === 'bombCam') {
      // bám theo quả bom đang rơi, nhìn chếch xuống thành phố bên dưới
      const b = kc.ref;
      if (!b) return;
      const c = b.to;
      const dx = b.pos.x - b.from.x;
      const dz = b.pos.z - b.from.z;
      const hl = Math.hypot(dx, dz) || 1;
      const bx = dx / hl;
      const bz = dz / hl;
      camera.position.set(b.pos.x - bx * 22 - bz * 12 * kc.side, b.pos.y + 9, b.pos.z - bz * 22 + bx * 12 * kc.side);
      lookPt.set(b.pos.x, b.pos.y, b.pos.z).lerp(tmp.set(c.x, c.y - 400, c.z), 0.12);
      camera.lookAt(lookPt);
      camera.fov = 60;
      return;
    }
    if (kc.kind === 'reveal') return revealCamera(k);
    if (kc.kind === 'nukeCam') {
      // nhìn từ xa về đám mây hình nấm, lùi và nâng dần; sóng xung kích tới thì máy quay rung
      const c = kc.pos;
      if (!kc.dir) {
        const dx = p.pos.x - c.x;
        const dz = p.pos.z - c.z;
        const l = Math.hypot(dx, dz) || 1;
        kc.dir = { x: dx / l, z: dz / l };
      }
      const a = time - kc.t0;
      const D = 3600 + a * 80;
      const ang = a * 0.012;
      const ux = kc.dir.x * Math.cos(ang) - kc.dir.z * Math.sin(ang);
      const uz = kc.dir.x * Math.sin(ang) + kc.dir.z * Math.cos(ang);
      camera.position.set(c.x + ux * D, kc.gy + 320 + a * 25, c.z + uz * D);
      const hit = a - 3600 / 700;
      if (hit > 0) {
        const s = 6 * Math.exp(-hit * 1.5);
        camera.position.x += Math.sin(a * 41) * s;
        camera.position.y += Math.sin(a * 53 + 1) * s;
      }
      lookPt.copy(nuke.center).lerp(tmp.set(c.x, kc.gy, c.z), 0.35);
      camera.lookAt(lookPt);
      camera.fov = 52;
      return;
    }
    if (kc.kind === 'nearMiss') {
      // Bên cạnh và hơi trước máy bay, nhìn về phía tên lửa đang lướt qua.
      const m = kc.ref;
      camera.position.set(p.pos.x, p.pos.y, p.pos.z).addScaledVector(side, kc.side * 16).addScaledVector(f, 10).add(tmp.set(0, 4, 0));
      lookPt.set(p.pos.x, p.pos.y, p.pos.z);
      if (m && m.life > 0) lookPt.lerp(tmp.set(m.pos.x, m.pos.y, m.pos.z), 0.5);
      camera.lookAt(lookPt);
      camera.fov = 58;
    } else if (kc.kind === 'missileCam') {
      // Sau lưng tên lửa, nhìn về mục tiêu; tên lửa nổ thì giữ máy quay thêm một nhịp.
      const m = kc.ref;
      const T = kc.target;
      if (m.life > 0) {
        camera.position.set(m.pos.x - m.dir.x * 5.5, m.pos.y - m.dir.y * 5.5 + 1.1, m.pos.z - m.dir.z * 5.5);
        kc.last = camera.position.clone();
      } else {
        kc.endAt ??= performance.now() + 700;
        camera.position.copy(kc.last ?? camera.position);
      }
      // nhìn chếch về mục tiêu nhưng vẫn giữ tên lửa trong khung (nửa dưới màn hình)
      lookPt.set(T.pos.x, T.pos.y, T.pos.z);
      if (m.life > 0) lookPt.lerp(tmp.set(m.pos.x + m.dir.x * 60, m.pos.y + m.dir.y * 60 + 6, m.pos.z + m.dir.z * 60), 0.5);
      camera.lookAt(lookPt);
      camera.fov = 55;
    } else if (kc.kind === 'merge') {
      // Máy quay đứng yên ở điểm giao đầu, nhìn ngang, lia theo máy bay người chơi.
      if (!kc.at) {
        const e = kc.ref;
        kc.at = new THREE.Vector3((p.pos.x + e.pos.x) / 2, (p.pos.y + e.pos.y) / 2, (p.pos.z + e.pos.z) / 2).addScaledVector(side, 70).add(tmp.set(0, 12, 0));
      }
      camera.position.copy(kc.at);
      const e = kc.ref;
      lookPt.set(p.pos.x, p.pos.y, p.pos.z);
      if (e.hp > 0) lookPt.lerp(tmp.set(e.pos.x, e.pos.y, e.pos.z), 0.5);
      camera.lookAt(lookPt);
      camera.fov = 45;
    }
    camPos.copy(camera.position);
    camera.updateProjectionMatrix();
  }

  /**
   * Giới thiệu mục tiêu nhiệm vụ (quay chậm, kiểu phim): máy bay thì hai cú máy cắt cứng -
   * (1) ống tele trước mũi, thấp, chủ thể lừ lừ tiến về ống kính, cả đội hình nén lại trong khung;
   * (2) máy quay bay song song bên sườn, hơi sau, trượt dần lên ngang mũi. Mục tiêu trên mặt đất / biển:
   * (1) máy quay thấp sát mặt đất dịch dần vào; (2) cần cẩu nâng cao lượn vòng. Nền nhoè theo ống kính (DoF),
   * rung tay nhẹ, bóng đổ dời về chủ thể.
   */
  function revealCamera(k) {
    const e = kc.ref;
    if (!e?.pos) return;
    const S = kc.size;
    const P = tmp3.set(e.pos.x, e.pos.y, e.pos.z);
    const air = !e.ground && !e.ship;
    const jitter = (a) => Math.sin(time * 1.7 + a) * 0.6 + Math.sin(time * 3.1 + a * 2) * 0.4;
    const hand = S * 0.012;
    let fov;
    if (air) {
      const v = fwdOf(e);
      const f = tmp2.set(v.x, v.y, v.z);
      side.copy(f).cross(Y).normalize();
      if (k < 0.46) {
        const u = k / 0.46;
        camera.position.copy(P).addScaledVector(f, S * (6.5 - u * 1.6)).addScaledVector(side, S * 1.3 * kc.side).add(tmp.set(0, S * (-0.45 + u * 0.3), 0));
        lookPt.copy(P).addScaledVector(f, S * 0.25);
        fov = 22 + u * 3;
      } else {
        const u = (k - 0.46) / 0.54;
        const e2 = u * u * (3 - 2 * u);
        camera.position.copy(P).addScaledVector(side, S * 2.1 * kc.side).addScaledVector(f, S * (-0.9 + e2 * 1.5)).add(tmp.set(0, S * 0.32, 0));
        lookPt.copy(P).addScaledVector(f, S * (0.2 + e2 * 0.5));
        fov = 34;
      }
    } else {
      const lowD = (u) => (e.ship ? S * (3.4 - u * 1.2) : Math.max(S * 2.4, 75) * (1 - u * 0.3)), highD = e.ship ? S * 2.2 : Math.max(S * 1.5, 48), lowH = e.ship ? Math.max(8, S * 0.18) : Math.max(30, S * 0.4);
      const highY = (u) => P.y + (e.ship ? S * (0.55 + u * 0.45) : Math.max(S * 2, 65) * (1 + u * 0.3));
      if (kc.a0 == null) {
        // Chọn hướng quay để đồi núi không che mục tiêu ở cả hai cú máy.
        const a0 = Math.atan2(camera.position.x - P.x, camera.position.z - P.z);
        const clear = (a, D, y) => {
          const cx = P.x + Math.sin(a) * D, cz = P.z + Math.cos(a) * D;
          const cy = Math.max(y, Math.max(groundHeight(cx, cz), 0) + lowH);
          for (let i = 0; i < 24; i++) {
            const t = i / 24, gy = groundHeight(cx + (P.x - cx) * t, cz + (P.z - cz) * t);
            if (gy > cy + (P.y + S * 0.1 - cy) * t - 4) return false;
          }
          return true;
        };
        kc.a0 = a0;
        for (let i = 0; i < 24; i++) {
          const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12);
          if (clear(a, lowD(0), e.ship ? 0 : P.y + Math.max(S * 1.6, 52)) && clear(a + 0.15, lowD(1), e.ship ? 0 : P.y + Math.max(S * 1.6, 52) * 0.7) && clear(a + 1.4, highD, highY(0)) && clear(a + 1.8, highD, highY(1))) { kc.a0 = a; break; }
        }
      }
      if (k < 0.5) {
        const u = k / 0.5;
        const a = kc.a0 + u * 0.15;
        const D = lowD(u);
        camera.position.set(P.x + Math.sin(a) * D, 0, P.z + Math.cos(a) * D);
        const gy = Math.max(groundHeight(camera.position.x, camera.position.z), 0);
        // Tàu: máy quay sát mặt sóng. Mục tiêu trên bộ: drone hạ dần, cao hơn ngọn cây.
        camera.position.y = e.ship ? gy + lowH : Math.max(P.y + Math.max(S * 1.6, 52) * (1 - u * 0.3), gy + lowH);
        lookPt.copy(P).add(tmp.set(0, S * 0.12, 0));
        fov = 30;
      } else {
        const u = (k - 0.5) / 0.5;
        const a = kc.a0 + 1.4 + u * 0.4;
        camera.position.set(P.x + Math.sin(a) * highD, highY(u), P.z + Math.cos(a) * highD);
        camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z) + lowH);
        lookPt.copy(P);
        fov = 40;
      }
    }
    camera.position.x += jitter(0) * hand;
    camera.position.y += jitter(2) * hand;
    camera.position.z += jitter(4) * hand;
    camera.up.set(0, 1, 0);
    camera.lookAt(lookPt);
    camera.fov = fov;
    camPos.copy(camera.position);
    camera.updateProjectionMatrix();
    post?.setDof(air ? 0.9 : 0.55, camera.position.distanceTo(P));
  }

  /** Quay chậm quanh điểm nổ của mục tiêu lớn (trùm, tàu), rồi trả về góc nhìn cũ. */
  function killCamera(k) {
    const D = Math.max(45, Math.min(260, kc.size * 3.5));
    const a = kc.a0 + k * 0.7;
    const e = 1 - (1 - k) ** 3;
    camera.position.set(kc.pos.x + Math.sin(a) * D * (1.15 - e * 0.25), kc.pos.y + D * 0.3, kc.pos.z + Math.cos(a) * D * (1.15 - e * 0.25));
    camPos.copy(camera.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(kc.pos);
    camera.fov = 55;
    camera.updateProjectionMatrix();
  }

  /**
   * Trong buồng lái: mắt phi công gắn theo máy bay (nghiêng cùng cánh), đầu hơi ngoảnh vào hướng lượn,
   * bị ép xuống khi kéo G lớn và rung khi trúng đạn hoặc bắn pháo. Buồng lái vẽ đè ở lớp riêng.
   */
  function cockpitCamera(g, dt) {
    const p = g.player;
    playerModel.updateMatrixWorld();
    const eye = playerModel.userData.eye;
    eyeW.copy(eye).applyMatrix4(playerModel.matrixWorld);
    cock.group.position.copy(eyeW);
    cock.group.quaternion.copy(playerModel.quaternion);
    const k = Math.min(1, dt * 3);
    // Hạ cánh: cúi nhìn qua mũi máy bay xuống đường băng / boong tàu (đích nằm ngay dưới mũi).
    // Mũi ngóc theo góc tấn nên cúi thêm chừng ấy (một phần) để thấy đích.
    const down = g.landing && g.landing.phase !== 'done' ? -0.13 - (g.landing.phase === 'air' ? (g.landing.aoa ?? 0) * 0.6 : 0) : 0;
    // Màn hình rộng mà thấp (điện thoại cầm ngang ~2,2:1): ngẩng nhìn lên vài độ, như phi công nhìn hơi cao hơn mũi,
    // để táp-lô không chiếm nửa màn hình. Tâm ngắm, kính HUD và cảnh cùng dịch theo nên vẫn khớp nhau.
    const up = THREE.MathUtils.degToRad(Math.min(7, Math.max(0, (camera.aspect - 1.5) * 8)));
    lookPitch += (down + up - lookPitch) * k;
    headE.set(lookPitch, 0, 0);
    head.setFromEuler(headE);
    camera.quaternion.copy(playerModel.quaternion).multiply(head);
    // rung khi bắn pháo
    const buzz = p.firing ? 0.004 : 0;
    const t = g.t * 37;
    camera.position.copy(eye).add(tmp.set(Math.sin(t * 2.3) * buzz, Math.sin(t * 1.9) * buzz, 0)).applyMatrix4(playerModel.matrixWorld);
    if (shake > 0.01) {
      shake *= Math.exp(-dt * 5);
      camera.rotateX(Math.sin(t * 1.7) * shake * 0.012);
      camera.rotateZ(Math.sin(t * 1.3) * shake * 0.012);
    }
    buffet(g, 1);
    camPos.copy(camera.position);
    camera.fov = 70 + (p.speed - g.spec.stats.cruise) * 0.05 + 1.5 * Math.exp(-lightT * 5);
    camera.updateProjectionMatrix();
    cockCam.position.copy(camera.position);
    cockCam.quaternion.copy(camera.quaternion);
    cockCam.fov = camera.fov;
    cockCam.aspect = camera.aspect;
    cockCam.updateProjectionMatrix();
    cockSun.color.copy(sun.color);
    cockSun.intensity = sun.intensity * 0.85;
    cockSun.position.copy(eyeW).addScaledVector(U.uSunDir.value, 5);
    cockSun.target.position.copy(eyeW);
    cockHemi.color.copy(hemi.color);
    cockHemi.groundColor.copy(hemi.groundColor);
    cock.update(g, dt);
    overlayOn = true;
  }

  /**
   * Đèn hàng hải trên máy bay lúc trời giông tối: quầng sáng giữ cỡ tối thiểu trên màn hình nên thấy được từ xa,
   * đèn đỏ của địch chớp như đèn chống va chạm. Ban ngày trả về cỡ gốc.
   */
  const navTmp = new THREE.Vector3();
  function navLights(dark) {
    const blink = Math.sin(time * 6.5) > 0.2 ? 1 : 0.35;
    for (const o of objects.values()) {
      // mô hình có thể nằm trong nhóm bọc ngoài: gom đèn một lần rồi nhớ lại
      if (!o.userData.navLs) {
        const arr = [];
        o.traverse((c) => c.userData?.lights && arr.push(...c.userData.lights));
        o.userData.navLs = arr;
      }
      const ls = o.userData.navLs;
      for (const l of ls) {
        l.userData.base ??= l.scale.x;
        if (!dark) {
          l.scale.setScalar(l.userData.base);
          continue;
        }
        const d = l.getWorldPosition(navTmp).distanceTo(camera.position);
        const enemyBeacon = l.userData.base > 2;
        l.scale.setScalar(Math.max(l.userData.base * 2.2, d * 0.012) * (enemyBeacon ? blink : 1));
      }
    }
  }

  const sunP = new THREE.Vector3();
  // Trận mới: máy bay địch, tên lửa, thời tiết... cần shader chưa có ở màn chọn máy bay. Biên dịch song song
  // (KHR_parallel_shader_compile) trong lúc vẫn giữ khung hình cũ trên màn hình, thay vì biên dịch đồng bộ ngay
  // trong khung hình đầu và đứng hình 0,2-1 giây. main.js dừng đồng hồ trận trong lúc này.
  let warmedFor = null;
  let warming = false;
  let warmStage = 0; // 1: đang biên dịch song song, 2: biên dịch xong, chờ vẽ ngầm một khung
  function warmUp() {
    if (warmedFor !== current) {
      warmedFor = current;
      warming = true;
      warmStage = 1;
      const g = current;
      const next = () => {
        if (warmedFor === g) warmStage = 2;
      };
      // biên dịch cho đúng đích sẽ vẽ: vẽ vào khung đệm HDR thì không ánh xạ tông màu ở shader vật liệu,
      // vẽ thẳng ra màn hình thì có; hai đích là hai biến thể shader khác nhau
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(target());
      const job = renderer.compileAsync(scene, camera);
      renderer.setRenderTarget(prevRT);
      // không bao giờ chờ quá 4 giây (trình duyệt không có biên dịch song song vẫn xong ngay trong lệnh gọi)
      Promise.race([job, new Promise((r) => setTimeout(r, 4000))]).then(next, next);
      return true;
    }
    if (warmStage === 2) {
      // Nhiều driver (Metal qua ANGLE, một số GPU điện thoại) chỉ dựng xong đường ống vẽ ở lần vẽ thật đầu tiên:
      // vẽ ngầm một khung vào khung đệm (không hiện ra) trong lúc màn hình còn báo "chuẩn bị cất cánh".
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(target());
      renderer.render(scene, camera);
      renderer.setRenderTarget(prevRT);
      warmStage = 0;
      warming = false;
      return true;
    }
    return warming;
  }
  const target = () => (tier >= 1 && post ? post.sceneTarget : null);

  const shFocus = new THREE.Vector3();
  function finishFrame() {
    renderer.info.reset();
    sky.mesh.position.copy(camera.position);
    ocean.follow(camera.position);
    clouds.update(camera.position);
    const wx = current?.weather;
    rain.update(camera.position, frameDt, wx?.rain ?? 0, wx ? { x: Math.cos(wx.windDir) * wx.wind, z: Math.sin(wx.windDir) * wx.wind } : { x: 0, z: 0 });
    navLights((wx?.dim ?? 0) > 0.5);
    // bóng đổ chỉ cần quanh máy bay người chơi
    const rv = kc?.kind === 'reveal' && kc.ref?.pos;
    const focus = rv ? shFocus.set(rv.x, rv.y, rv.z) : playerModel ? playerModel.position : camera.position;
    // phân cảnh giới thiệu mục tiêu: ô bóng nới theo cỡ chủ thể (oanh tạc cơ, tàu sân bay) rồi trả lại
    const half = rv ? Math.max(16, kc.size * 0.75) : 16;
    if (sun.shadow.camera.right !== half) {
      Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, far: Math.max(200, half * 4) });
      sun.shadow.camera.updateProjectionMatrix();
    }
    sun.target.position.copy(focus);
    shadowReceivers(focus);
    sun.position.copy(focus).addScaledVector(U.uSunDir.value, 100);
    for (const t of trails) t.update(camera, smoke.uLight.value);
    trees.userData.lod(camera.position);
    if (post) {
      sunP.copy(camera.position).addScaledVector(U.uSunDir.value, 5000).project(camera);
      const on = sunP.z < 1 ? Math.max(0, 1 - Math.max(Math.abs(sunP.x), Math.abs(sunP.y)) / 1.15) : 0;
      post.setSun((sunP.x + 1) / 2, (sunP.y + 1) / 2, Math.min(1, on * 2), U.uSunColor.value);
      hazeFx();
      ringFx();
    }
    // sau mọi thay đổi trong khung (đèn hàng hải bật khi trời xấu đổi số đèn, tức là đổi cả shader)
    if (warmUp()) return;
    const overlay = overlayOn ? cockpitOverlay : null;
    if (tier >= 1 && post) post.render(scene, camera, time, overlay);
    else {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      if (overlay) drawOverlay(renderer, overlay);
    }
  }

  /** Màn hình chính: máy bay đang chọn bay chậm trên tầng mây giữa trưa (thấy rõ màu sơn), camera quay vòng quanh. */
  let hangarLast = null;
  /**
   * Camera màn chọn máy bay. Kiểm thử: cố định góc bằng `angle` (?debug → __sg.world.hangarView.angle = rad).
   * Người chơi kéo để xoay: `drag(dx, dy, now)` (px, ms), thả tay thì `release(now)` giữ quán tính;
   * ngừng tay vài giây thì tự quay tiếp.
   */
  const hangarView = {
    angle: null, dist: 1.6, spin: 0, tilt: 0.35, vel: 0, held: false, idleT: 99, lastMove: 0,
    drag(dx, dy, now) {
      const k = 0.008;
      const dt = Math.max(0.008, Math.min(0.1, (now - this.lastMove) / 1000));
      this.spin -= dx * k;
      this.tilt = Math.max(-0.5, Math.min(1.6, this.tilt + dy * 0.006));
      // vận tốc góc làm mượt qua vài sự kiện, để thả tay thì máy bay quay tiếp theo đà
      this.vel += (-dx * k / dt - this.vel) * 0.5;
      this.lastMove = now;
      this.held = true;
      this.idleT = 0;
    },
    release(now) {
      this.held = false;
      // dừng tay rồi mới nhấc lên thì không có đà
      this.vel = now - this.lastMove > 80 ? 0 : Math.max(-6, Math.min(6, this.vel));
    },
  };
  function renderHangar(type, t) {
    overlayOn = false;
    for (const c of chutes) c.visible = false;
    if (post) post.speed = 0;
    kc = null;
    if (current) {
      for (const o of objects.values()) scene.remove(o);
      objects.clear();
      for (const w of falling) scene.remove(w.o);
      falling.length = 0;
      current = null;
    }
    setPreset('noon');
    const dt = hangarLast === null ? 0 : Math.max(0, Math.min(0.1, t - hangarLast));
    hangarLast = t;
    time += dt;
    U.uTime.value = time;
    setPlayer(type);
    const pos = { x: 0, y: 2300, z: -t * 60 };
    // cánh cụp xoè chậm rãi trong nhà chứa cho thấy cơ cấu
    placePlane(playerModel, { pos, yaw: 0, pitch: 0.05, bank: Math.sin(t * 0.6) * 0.25, swing: 0.5 - 0.5 * Math.cos(t * 0.5) }, t);
    playerModel.visible = true;
    for (const m of playerModel.children) if (m.userData.part === 'pilot' || m.userData.part === 'visor' || m.userData.part === 'hud') m.visible = true;
    setFlames(flames, 0.55 + 0.45 * Math.max(0, Math.sin(t * 0.4)), playerFlame);
    const L = AIRCRAFT[type].length;
    const hv = hangarView;
    if (!hv.held) {
      // quán tính sau khi thả tay, tắt dần; ngừng tay 4 giây thì tự quay chậm trở lại
      hv.spin += hv.vel * dt;
      hv.vel *= Math.exp(-dt * 3);
      hv.idleT += dt;
      hv.spin += dt * 0.25 * Math.min(1, Math.max(0, (hv.idleT - 4) / 2));
    }
    const a = hv.angle ?? hv.spin;
    // tilt: tang góc nhìn từ trên xuống (âm = nhìn từ dưới bụng lên); khoảng cách giữ nguyên khi đổi góc
    const el = Math.atan(hv.tilt);
    const D = L * hv.dist * Math.hypot(1, 0.35);
    const h = D * Math.cos(el);
    camera.position.set(pos.x + Math.sin(a) * h, pos.y + D * Math.sin(el), pos.z + Math.cos(a) * h);
    camera.up.set(0, 1, 0);
    // Nhìn lệch sang phải để máy bay nằm ở nửa trái màn hình (bảng thông tin ở nửa phải).
    const right = new THREE.Vector3().subVectors(new THREE.Vector3(pos.x, pos.y, pos.z), camera.position).cross(Y).normalize();
    camera.lookAt(pos.x + right.x * L * 0.55, pos.y, pos.z + right.z * L * 0.55);
    camera.fov = 50;
    camera.updateProjectionMatrix();
    smoke.update(dt, camera);
    fire.update(dt, camera);
    finishFrame();
  }

  /** Bom đang rơi, vụ nổ, thành phố sụp theo sóng xung kích, lửa âm ỉ trong đống đổ nát. */
  function updateNukeFx(g, dt) {
    const n = g.nuke;
    bomb.visible = !!n && !n.done;
    if (bomb.visible) {
      bomb.position.set(n.pos.x, n.pos.y, n.pos.z);
      for (const o of bomb.userData.chute) o.visible = n.chute;
      bomb.rotation.z = Math.sin(time * 1.3) * 0.06;
    }
    nuke.update(time);
    // sét: loé sáng cả bầu trời trong tích tắc, nháy hai ba lần
    boltK = Math.max(0, boltK - dt * 3.2);
    const flick = boltK > 0 ? boltK * (0.6 + 0.4 * Math.sin(time * 60)) : 0;
    bolt.material.opacity = flick;
    bolt.visible = boltK > 0;
    hemi.intensity = hemiBase + nuke.flash * 6 + flick * 2.2;
    const fell = city.update(time);
    if (fell) {
      for (const b of fell) {
        if (rnd() < 0.5) fire.emit({ x: b.x, y: b.y + b.h * b.left, z: b.z, life: 0.8 + rnd(), size: 14 + rnd() * 10, grow: 20, fire: true, heat: 1 });
        smoke.emit({ x: b.x, y: b.y + 10, z: b.z, vx: (rnd() - 0.5) * 30, vy: 6 + rnd() * 6, vz: (rnd() - 0.5) * 30, drag: 0.6, life: 8 + rnd() * 6, size: 25, grow: 14, color: DIRT, alpha: 0.6 });
      }
    }
    // đống đổ nát cháy âm ỉ, khói đen bốc thành cột
    if (nuke.active && dt > 0 && rnd() < dt * 18) {
      const b = city.ruin();
      if (b) {
        fire.emit({ x: b.x, y: b.y + b.h * b.left + 2, z: b.z, life: 0.5 + rnd() * 0.5, size: 8 + rnd() * 6, grow: 10, fire: true, heat: 0.9 });
        smoke.emit({ x: b.x, y: b.y + b.h * b.left + 6, z: b.z, vx: (rnd() - 0.5) * 4, vy: 10 + rnd() * 8, vz: (rnd() - 0.5) * 4, drag: 0.2, life: 10 + rnd() * 6, size: 14, grow: 9, color: DARK_SMOKE, alpha: 0.7 });
      }
    }
  }

  /** Cảnh mở màn: góc quay từ chếch trước (60°) vòng ra sau (180°), lại gần dần và khớp đúng vị trí bám đuôi lúc kết thúc. */
  function introCamera(g, k) {
    const p = g.player;
    const v = fwdOf(p);
    const fwd = tmp.set(v.x, v.y, v.z);
    const right = tmp3.copy(fwd).cross(Y).normalize();
    const e = k * k * (3 - 2 * k);
    const a = THREE.MathUtils.degToRad(60 + 120 * e);
    const dist = THREE.MathUtils.lerp(38, 21 + p.speed * 0.173, e);
    const pp = tmp2.set(p.pos.x, p.pos.y, p.pos.z);
    camera.position.copy(pp).addScaledVector(fwd, Math.cos(a) * dist).addScaledVector(right, Math.sin(a) * dist * 0.9);
    camera.position.y += THREE.MathUtils.lerp(-2, Y5.y, e);
    camera.up.set(0, 1, 0);
    const ahead = THREE.MathUtils.lerp(0, 60, e);
    camera.lookAt(p.pos.x + v.x * ahead, p.pos.y + v.y * ahead + 3 * e, p.pos.z + v.z * ahead);
    camPos.copy(camera.position);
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
    W = w;
    H = h;
    applySize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /** Đổi bản đồ: logic (islands.js) và đất liền, vùng nước nông, màu trời nước cùng đổi theo. */
  function setMap(id) {
    setLogicMap(id);
    if (landMap === MAP) return;
    buildLand();
    ocean.setIslands(islandInfo);
    trees.userData.setDensity?.(treeDensity);
    preset = null;
    if (lastPreset) setPreset(...lastPreset);
  }

  function stats() {
    const r = renderer.info.render;
    return { calls: r.calls, triangles: r.triangles, tier, scale, hdr: !!post?.hdr, preset, particles: smoke.count + fire.count, clouds: clouds.count };
  }

  sharpenTextures(scene);
  // Máy cảm ứng bắt đầu ở tier 1 để khỏi tốn khử răng cưa nhiều mẫu.
  setQuality(matchMedia('(pointer: coarse)').matches ? 1 : 2);

  /** Bắt đầu cảnh quay cận khi hạ mục tiêu lớn (main.js gọi theo sự kiện kill có boss). */
  function killCam(pos, size = 20) {
    const off = tmp.set(camera.position.x - pos.x, 0, camera.position.z - pos.z);
    kc = { kind: 'kill', pos: new THREE.Vector3(pos.x, pos.y, pos.z), size, start: performance.now(), a0: Math.atan2(off.x, off.z) };
  }
  /** Bắt đầu phân cảnh: kind 'nearMiss' | 'missileCam' | 'merge', ref là tên lửa hoặc máy bay địch. */
  function startScene(kind, ref, target) {
    if (kc && (kc.kind === 'kill' || kc.kind === 'bombCam' || kc.kind === 'nukeCam' || kc.kind === 'reveal')) return false;
    kc = { kind, ref, target, start: performance.now(), side: Math.random() < 0.5 ? -1 : 1 };
    if (kind === 'reveal') kc.size = target;
    return true;
  }
  /** Bỏ qua phân cảnh đang chạy (người chơi chạm màn hình). */
  function endScene() {
    if (kc?.kind === 'reveal') kc = null;
  }

  return {
    render, renderHangar, hangarView, fx, project, resize, setQuality, setScale, stats, setPreset, killCam, scene: startScene, endScene,
    get tier() { return tier; },
    get playerModel() { return playerModel; },
    get view() { return view; },
    setView(v) { view = v === 'cockpit' ? 'cockpit' : 'chase'; },
    get chaseZoom() { return chaseZoom; },
    set chaseZoom(z) { chaseZoom = Math.max(0.5, Math.min(2.4, z)); },
    get killCamOn() { return !!kc; },
    get lost() { return lost; },
    /** đang biên dịch shader cho trận mới: chưa vẽ, main.js chưa chạy đồng hồ trận */
    get warming() { return warming; },
    set onContextLost(f) { api.onContextLost = f; },
    set onContextRestored(f) { api.onContextRestored = f; },
    /** Camera ở phía nào của máy bay người chơi: 1 = ngay trước mũi, -1 = ngay sau đuôi (cho âm thanh động cơ). */
    get earFront() {
      if (!playerModel || view === 'cockpit') return 0;
      earV.set(0, 0, -1).applyQuaternion(playerModel.quaternion);
      earW.copy(camera.position).sub(playerModel.position);
      const d = earW.length();
      return d > 1e-3 ? earV.dot(earW) / d : 0;
    },
    get sceneKind() { return kc?.kind ?? null; },
    /** Độ chói của chớp sáng hạt nhân 0..1 (main.js vẽ lớp trắng phủ màn hình). */
    get flash() { return nuke.flash; },
    get islands() { return islands; },
    setMap,
    get map() { return landMap; },
    /** Chỉ để đo đạc (?debug): truy cập các thành phần cảnh. */
    get dbg() { return { scene, post, clouds, renderer, camera, trees, ocean, sky, city, rain, objects, playerModel, smoke, fire, U, TU: TERRAIN_U }; },
  };
}

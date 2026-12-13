// Thư viện dựng hình cho máy bay: thân theo mặt cắt (loft), cánh có biên dạng thật (airfoil),
// miệng phụt có cánh điều chỉnh. Toàn bộ dựng bằng code, đơn vị mét, mũi về -z.

import * as THREE from '../../vendor/three/three.module.js';

/** Nội suy Catmull-Rom một giá trị qua 4 điểm. */
function cr(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Lật chiều tam giác nếu khối kín đang có pháp tuyến hướng vào trong (thể tích có dấu âm). */
function orientOutward(positions, index) {
  let vol = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(positions, index[i] * 3);
    b.fromArray(positions, index[i + 1] * 3);
    c.fromArray(positions, index[i + 2] * 3);
    vol += a.dot(b.clone().cross(c));
  }
  if (vol < 0) {
    for (let i = 0; i < index.length; i += 3) {
      const t = index[i + 1];
      index[i + 1] = index[i + 2];
      index[i + 2] = t;
    }
  }
}

function build(positions, index, { orient = true } = {}) {
  if (orient) orientOutward(positions, index);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * Thân theo mặt cắt. Mỗi trạm: [z, nửa rộng, cao phía trên, sâu phía dưới, y tâm, số mũ n].
 * Mặt cắt là siêu elip: n = 2 tròn/elip, n < 2 thoi (gờ sắc), n > 2 vuông vức.
 * Giữa các trạm được nội suy mượt. capStart/capEnd: bịt đầu/đuôi (để hở cho cửa hút gió, miệng phụt).
 * petals: số cánh điều chỉnh của miệng phụt (gợn bán kính theo góc).
 */
// Độ mịn hình: máy bay phe ta (nhìn gần suốt trận) dựng mịn hơn 1,5 lần, máy bay địch ở xa giữ mức thường.
let DETAIL = 1;
export function setDetail(k) { DETAIL = k; }

export function loft(stations, { seg: seg0 = 32, sub: sub0 = 4, capStart = true, capEnd = true, petals = 0, petalAmp = 0.04 } = {}) {
  const seg = Math.round(seg0 * DETAIL);
  const sub = Math.max(1, Math.round(sub0 * (sub0 > 1 ? DETAIL : 1)));
  // ch (0..1): gờ sắc hai bên (chine) như mũi máy bay tàng hình: mép ngang thành cạnh, mặt trên / dưới vẫn cong
  // Mặt cắt không đối xứng (cửa hút gió): nIn độ vuông riêng của nửa x âm (phía sát thân khi pod đặt ở x dương),
  // sk nghiêng chéo (x lệch theo độ cao: miệng hình bình hành / hình thang kiểu caret), rk vát xiên miệng khi nhìn
  // ngang (z lệch theo độ cao, âm = mép trên chìa ra trước).
  const S = stations.map(([z, w, ht = w, hb = ht, y = 0, n = 2, ch = 0, nIn = n, sk = 0, rk = 0]) => [z, w, ht, hb, y, n, ch, nIn, sk, rk]);
  const rings = [];
  for (let i = 0; i < S.length - 1; i++) {
    const p0 = S[Math.max(0, i - 1)];
    const p1 = S[i];
    const p2 = S[i + 1];
    const p3 = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) {
      const t = k / sub;
      rings.push(p1.map((_, j) => (j >= 5 ? p1[j] + (p2[j] - p1[j]) * t : cr(p0[j], p1[j], p2[j], p3[j], t))));
    }
  }
  rings.push(S[S.length - 1]);
  const pos = [];
  const idx = [];
  for (const [z, w, ht, hb, y, n, ch, nIn, sk, rk] of rings) {
    for (let j = 0; j < seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const k = petals ? 1 + petalAmp * (0.5 - 0.5 * Math.cos(th * petals)) : 1;
      const e = 2 / Math.max(0.5, c < 0 ? nIn : n);
      // y = sin² ở mép ngang: độ lõm theo x tỉ lệ bậc nhất với y -> cạnh sắc; gần đỉnh vẫn tròn
      const ey = e + (2 - e) * ch;
      const px = Math.sign(c) * Math.pow(Math.abs(c), e) * Math.max(w, 0.004) * k;
      const py = Math.sign(s) * Math.pow(Math.abs(s), ey) * Math.max(s >= 0 ? ht : hb, 0.004) * k;
      pos.push(px + sk * py, y + py, z + rk * py);
    }
  }
  const R = rings.length;
  for (let i = 0; i < R - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j;
      const b = i * seg + ((j + 1) % seg);
      const c = (i + 1) * seg + j;
      const d = (i + 1) * seg + ((j + 1) % seg);
      idx.push(a, b, c, b, d, c);
    }
  }
  const cap = (ring, flip) => {
    const [z, , , , y] = rings[ring];
    const center = pos.length / 3;
    pos.push(0, y, z);
    for (let j = 0; j < seg; j++) {
      const a = ring * seg + j;
      const b = ring * seg + ((j + 1) % seg);
      if (flip) idx.push(center, a, b);
      else idx.push(center, b, a);
    }
  };
  if (capStart) cap(0, false);
  if (capEnd) cap(R - 1, true);
  // Thân hở một đầu thì không tính được thể tích kín: thứ tự vòng đã đúng chiều hướng ra ngoài.
  return build(pos, idx, { orient: false });
}

/** Độ dày nửa biên dạng NACA 00xx đối xứng tại vị trí u (0 = mép trước, 1 = mép sau). */
export const naca = (u, t) => 5 * t * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);

/**
 * Cánh (hoặc đuôi) có biên dạng thật. sections: [[x sải, z mép trước, z mép sau, y, tỉ lệ dày]], từ gốc ra ngọn.
 * Trả về hình nửa phải; mirror = true thì gộp thêm nửa trái đối xứng.
 */
export function wing(sections, { mirror = true, chord = 12 } = {}) {
  // số đoạn dây cung phải chia hết cho 3 để bản lề cánh lái (75% dây cung) trùng một vòng đỉnh
  const N = Math.round((chord * DETAIL) / 3) * 3 || chord;
  const ring = [];
  for (let k = 0; k <= N; k++) ring.push([(1 - Math.cos((Math.PI * k) / N)) / 2, 1]);
  for (let k = N - 1; k >= 1; k--) ring.push([(1 - Math.cos((Math.PI * k) / N)) / 2, -1]);
  const M = ring.length;
  const make = (sx) => {
    const pos = [];
    const idx = [];
    for (const [x, le, te, y, t] of sections) {
      const c = te - le;
      for (const [u, side] of ring) pos.push(sx * x, y + side * naca(u, t) * c, le + u * c);
    }
    for (let i = 0; i < sections.length - 1; i++) {
      for (let j = 0; j < M; j++) {
        const a = i * M + j;
        const b = i * M + ((j + 1) % M);
        const c2 = (i + 1) * M + j;
        const d = (i + 1) * M + ((j + 1) % M);
        idx.push(a, b, c2, b, d, c2);
      }
    }
    for (const s of [0, sections.length - 1]) {
      const center = pos.length / 3;
      const [x, le, te, y] = sections[s];
      pos.push(sx * x, y, (le + te) / 2);
      for (let j = 0; j < M; j++) idx.push(center, s * M + j, s * M + ((j + 1) % M));
    }
    return build(pos, idx);
  };
  const right = make(1);
  return mirror ? mergeGeos([right, make(-1)]) : right;
}

/**
 * Đuôi đứng: sections [[h chiều cao, z mép trước, z mép sau, tỉ lệ dày]]. h âm = phần chân cắm vào thân.
 * Đặt tại (x, y), nghiêng ra ngoài `cant` rad. mirror: thêm chiếc đối xứng ở -x.
 */
export function fin(sections, { x = 0, y = 0, cant = 0, mirror = false, tag = null } = {}) {
  const g = wing(sections.map(([h, le, te, t]) => [h, le, te, 0, t]), { mirror: false });
  tag?.(g); // gắn thông số theo toạ độ cánh (trước khi dựng đứng)
  g.rotateZ(Math.PI / 2); // trục sải (x) → trục đứng (y)
  g.rotateZ(-cant);
  g.translate(x, y, 0);
  if (!mirror) return g;
  const m = g.clone();
  m.scale(-1, 1, 1);
  flipWinding(m);
  return mergeGeos([g, m]);
}

export function flipWinding(g) {
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) {
    const t = ix[i + 1];
    ix[i + 1] = ix[i + 2];
    ix[i + 2] = t;
  }
  g.computeVertexNormals();
  return g;
}

/** Gộp nhiều hình có chỉ số thành một (giữ pháp tuyến). */
export function mergeGeos(list) {
  const withColor = list.every((g) => g.attributes.color);
  // ctl: thông số cánh lái theo đỉnh (models.js), hình không có thì điền 0
  const withCtl = list.some((g) => g.attributes.ctl);
  const ctl = [];
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  let off = 0;
  for (const g of list) {
    for (const v of g.attributes.position.array) pos.push(v);
    for (const v of g.attributes.normal.array) nor.push(v);
    if (withColor) for (const v of g.attributes.color.array) col.push(v);
    if (withCtl) {
      if (g.attributes.ctl) for (const v of g.attributes.ctl.array) ctl.push(v);
      else for (let i = 0; i < g.attributes.position.count * 4; i++) ctl.push(0);
    }
    if (g.index) for (const i of g.index.array) idx.push(i + off);
    else for (let i = 0; i < g.attributes.position.count; i++) idx.push(i + off);
    off += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (withColor) out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (withCtl) out.setAttribute('ctl', new THREE.Float32BufferAttribute(ctl, 4));
  out.setIndex(idx);
  return out;
}

/** Bản sao đối xứng qua mặt phẳng x = 0. */
export function mirrorX(g) {
  const m = g.clone();
  m.scale(-1, 1, 1);
  return flipWinding(m);
}

/**
 * Miệng phụt tròn: ống loe có cánh điều chỉnh, màu nhiệt (đồng → xanh tím ở mép). Trả về {shell, inner}.
 * shell dùng vật liệu kim loại có màu theo đỉnh; inner là lòng tối và đĩa phát sáng.
 */
export function roundNozzle(x, y, z, r, len, petals = 16) {
  const shell = loft([[z, r * 1.02], [z + len * 0.5, r * 0.97], [z + len, r * 0.88]], { capStart: false, capEnd: false, sub: 2, petals, petalAmp: 0.05, seg: petals ? petals * 4 : 40 });
  if (petals) {
    // mép sau răng cưa: mỗi cánh điều chỉnh nhô ra ở giữa, khe giữa hai cánh lùi vào (nhìn từ camera bám đuôi rõ nhất)
    const p = shell.attributes.position;
    for (let i = 0; i < p.count; i++) {
      if (Math.abs(p.getZ(i) - (z + len)) > 1e-4) continue;
      const th = Math.atan2(p.getY(i), p.getX(i));
      p.setZ(i, z + len * (0.9 + 0.12 * (0.5 - 0.5 * Math.cos(th * petals))));
    }
    shell.computeVertexNormals();
  }
  shell.translate(x, y, 0);
  heatTint(shell, z, z + len);
  const inner = loft([[z + len * 0.2, r * 0.9], [z + len * 0.9, r * 0.8]], { capStart: true, capEnd: false, sub: 1, seg: 24 });
  inner.translate(x, y, 0);
  return { shell, inner };
}

/** Miệng phụt dẹt (kiểu F-22): khối gần chữ nhật, mép trên dưới vát. */
export function flatNozzle(x, y, z, w, h, len) {
  const shell = loft([[z, w, h, h, 0, 5], [z + len * 0.6, w * 0.98, h * 0.85, h * 0.85, 0, 6], [z + len, w * 0.95, h * 0.55, h * 0.55, 0, 8]], { capStart: false, capEnd: false, sub: 2, seg: 40 });
  shell.translate(x, y, 0);
  heatTint(shell, z, z + len);
  const inner = loft([[z + len * 0.2, w * 0.88, h * 0.75, h * 0.75, 0, 5], [z + len * 0.9, w * 0.85, h * 0.45, h * 0.45, 0, 8]], { capStart: true, capEnd: false, sub: 1, seg: 24 });
  inner.translate(x, y, 0);
  return { shell, inner };
}

/** Vòi phụt đa giác bo góc: cánh titan mảnh, vòng chuyển tiếp và ống lót đồng dạng bên trong. */
export function polygonNozzle(x, y, z, w, h, len, integrated = false) {
  const petalsN = 12;
  const roundness = 2.8;
  const exponent = 2 / roundness;
  // Vòi phụt hội tụ: gốc bằng đúng miệng bầu động cơ (w, h), thu hẹp dần về miệng xả như cánh phụt thật
  // khi bay hành trình; không loe ra thành ống hộp.
  const profile = (t) => {
    const k = THREE.MathUtils.smoothstep(t, 0.2, 1);
    return [w * (1 - 0.17 * k), h * (1 - 0.1 * k)];
  };
  const station = (t, scale = 1) => {
    const [rw, rh] = profile(t);
    return [z + len * t, rw * scale, rh * scale, rh * scale, 0, roundness];
  };
  const shell = loft([station(0), station(0.3), station(0.65), station(1)],
    { capStart: false, capEnd: false, sub: 1, seg: 24, petals: petalsN, petalAmp: 0.025 });
  const faceted = shell.toNonIndexed();
  faceted.computeVertexNormals();
  faceted.translate(x, y, 0);
  heatTint(faceted, z, z + len, integrated ? '#ffffff' : '#3d4b55');
  const inner = loft([station(0.08, 0.93), station(0.98, 0.93)], { capStart: true, capEnd: false, sub: 1, seg: 24 });
  inner.translate(x, y, 0);
  // Vòng chuyển tiếp nối biên dạng tròn của bầu động cơ với họng bát giác của vòi xả.
  const rimPos = [];
  const rimIndex = [];
  const point = (i, count) => {
    const th = (i / count) * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    return [x + Math.sign(c) * Math.pow(Math.abs(c), exponent) * w * 1.018,
      y + Math.sign(s) * Math.pow(Math.abs(s), exponent) * h * 1.018, z];
  };
  const rimSteps = 48;
  const rimPerPetal = rimSteps / petalsN;
  for (let i = 0; i < rimSteps; i++) rimPos.push(...point(i, rimSteps));
  for (let i = 0; i < petalsN; i++) rimPos.push(...point(i, petalsN));
  for (let side = 0; side < petalsN; side++) {
    const start = side * rimPerPetal, innerStart = rimSteps + side, innerEnd = rimSteps + ((side + 1) % petalsN);
    for (let i = 0; i < rimPerPetal; i++) {
      // Đỉnh cuối vòng quay về đỉnh 0 (không phải đỉnh 40 của vòng trong): nếu không, đỉnh 0 chỉ thuộc tam giác suy biến, pháp tuyến bằng 0.
      const a = start + i, b = (start + i + 1) % rimSteps;
      rimIndex.push(innerStart, a, b);
    }
    rimIndex.push(innerStart, (start + rimPerPetal) % rimSteps, innerEnd);
  }
  const rim = new THREE.BufferGeometry();
  rim.setAttribute('position', new THREE.Float32BufferAttribute(rimPos, 3));
  rim.setIndex(rimIndex);
  rim.computeVertexNormals();
  const rimColor = new THREE.Color(integrated ? '#dbe1e4' : '#65717a');
  const rimColors = new Float32Array(rimPos.length);
  for (let i = 0; i < rimColors.length; i += 3) rimColors.set([rimColor.r, rimColor.g, rimColor.b], i);
  rim.setAttribute('color', new THREE.BufferAttribute(rimColors, 3));

  // Mười hai cánh phụt mảnh ôm theo tiết diện bo góc, khe nhỏ để thấy từng lá kim loại khi nhìn gần.
  const surfacePoint = (angle, t, scale = 1) => {
    const [rw, rh] = profile(t);
    const c = Math.cos(angle), s = Math.sin(angle);
    const serration = t > 0.96 ? 0.018 * Math.cos(angle * petalsN) : 0;
    return [x + Math.sign(c) * Math.pow(Math.abs(c), exponent) * rw * scale,
      y + Math.sign(s) * Math.pow(Math.abs(s), exponent) * rh * scale,
      z + len * t + serration];
  };
  const petalPos = [];
  const petalColor = [];
  const angles = [0.12, 0.38, 0.66, 0.94];
  const writePetalTri = (a, b, c, base, heat) => {
    petalPos.push(...a, ...b, ...c);
    for (const p of [a, b, c]) {
      const t = THREE.MathUtils.clamp((p[2] - z) / len, 0, 1);
      const warm = THREE.MathUtils.smoothstep(t, 0.45, 0.98);
      const color = base.clone().lerp(heat, warm);
      petalColor.push(color.r, color.g, color.b);
    }
  };
  const metals = [new THREE.Color('#c0c7ca'), new THREE.Color('#7f8a8f')];
  const heatColors = [new THREE.Color('#74604f'), new THREE.Color('#56636e')];
  for (let i = 0; i < petalsN; i++) {
    const a0 = (i / petalsN) * Math.PI * 2 + 0.025;
    const a1 = ((i + 1) / petalsN) * Math.PI * 2 - 0.025;
    const base = metals[i % 2], heat = heatColors[i % 2];
    for (let row = 0; row < angles.length - 1; row++) {
      const t0 = angles[row], t1 = angles[row + 1] + (row === angles.length - 2 ? (i % 2 ? -0.02 : 0.02) : 0);
      const p00 = surfacePoint(a0, t0, 1.008), p01 = surfacePoint(a1, t0, 1.008);
      const p10 = surfacePoint(a0, t1, 1.008), p11 = surfacePoint(a1, t1, 1.008);
      writePetalTri(p00, p10, p01, base, heat);
      writePetalTri(p01, p10, p11, base, heat);
    }
  }
  const petals = new THREE.BufferGeometry();
  petals.setAttribute('position', new THREE.Float32BufferAttribute(petalPos, 3));
  petals.setAttribute('color', new THREE.Float32BufferAttribute(petalColor, 3));
  petals.computeVertexNormals();

  // Gân chấp hành nổi trên từng cánh, bắt sáng dọc theo chiều mở của vòi phụt.
  const railPos = [], railColor = [];
  for (let i = 0; i < petalsN; i++) {
    const a = ((i + 0.5) / petalsN) * Math.PI * 2;
    const c0 = surfacePoint(a - 0.014, 0.66, 1.022), c1 = surfacePoint(a + 0.014, 0.66, 1.022);
    const c2 = surfacePoint(a - 0.014, 0.92, 1.022), c3 = surfacePoint(a + 0.014, 0.92, 1.022);
    railPos.push(...c0, ...c2, ...c1, ...c1, ...c2, ...c3);
    const color = new THREE.Color(i % 2 ? '#819096' : '#a99b87');
    for (let k = 0; k < 6; k++) railColor.push(color.r, color.g, color.b);
  }
  const rails = new THREE.BufferGeometry();
  rails.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
  rails.setAttribute('color', new THREE.Float32BufferAttribute(railColor, 3));
  rails.computeVertexNormals();

  // Hai vòng đai giữ cánh phụt và các gân hướng tâm chia đều quanh vành.
  const bandPos = [];
  const bandIndex = [];
  for (const t of [0.16, 0.22, 0.84, 0.9]) {
    const start = bandPos.length / 3;
    const count = 64;
    for (const dt of [-0.012, 0.012]) {
      for (let i = 0; i < count; i++) bandPos.push(...surfacePoint((i / count) * Math.PI * 2, t + dt, 1.025));
    }
    for (let i = 0; i < count; i++) {
      const a = start + i, b = start + ((i + 1) % count), c = start + count + i, d = start + count + ((i + 1) % count);
      bandIndex.push(a, b, c, b, d, c);
    }
  }
  const bands = new THREE.BufferGeometry();
  bands.setAttribute('position', new THREE.Float32BufferAttribute(bandPos, 3));
  bands.setIndex(bandIndex);
  bands.computeVertexNormals();
  heatTint(bands, z, z + len, integrated ? '#b8c0c4' : '#59636b');

  // Vòng giữ lửa nằm sâu trong họng, tạo lớp chiều sâu kim loại khi nhìn vào miệng xả.
  const throatPos = [];
  const throatIndex = [];
  const throatSteps = 48;
  for (const t of [0.48, 0.535]) {
    for (let i = 0; i < throatSteps; i++) throatPos.push(...surfacePoint((i / throatSteps) * Math.PI * 2, t, 0.69));
  }
  // Chỉ nối vòng đầu với vòng sau. Trước đây vòng sau cũng nối tới một vòng thứ ba không có: chỉ số vượt mảng,
  // pháp tuyến NaN, GPU điện thoại vẽ thành mảng đen lẫn đốm trắng chói (bloom) ở đuôi V-61.
  for (let i = 0; i < throatSteps; i++) {
    const a = i, b = (i + 1) % throatSteps;
    throatIndex.push(a, b, throatSteps + i, b, throatSteps + b, throatSteps + i);
  }
  const throat = new THREE.BufferGeometry();
  throat.setAttribute('position', new THREE.Float32BufferAttribute(throatPos, 3));
  throat.setIndex(throatIndex);
  throat.computeVertexNormals();
  heatTint(throat, z, z + len, integrated ? '#7f8588' : '#50575d');

  // Rãnh tối mảnh giữa các cánh phụt làm lộ đường ghép cơ khí, không biến miệng xả thành khối trơn.
  const seamPos = [];
  const seamRows = [0.18, 0.34, 0.52, 0.7, 0.86, 0.96];
  for (let i = 0; i < petalsN; i++) {
    const angle = (i / petalsN) * Math.PI * 2;
    for (let j = 0; j < seamRows.length - 1; j++) {
      const a = surfacePoint(angle - 0.022, seamRows[j], 1.026);
      const b = surfacePoint(angle + 0.022, seamRows[j], 1.026);
      const c = surfacePoint(angle - 0.022, seamRows[j + 1], 1.026);
      const d = surfacePoint(angle + 0.022, seamRows[j + 1], 1.026);
      seamPos.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  }
  const seams = new THREE.BufferGeometry();
  seams.setAttribute('position', new THREE.Float32BufferAttribute(seamPos, 3));
  seams.computeVertexNormals();
  return { shell: faceted, inner, rim, petals, rails, bands, seams, throat };
}

/** Tô màu theo đỉnh cho kim loại nóng: titan xám → nâu đồng → xanh tím ở miệng. */
function heatTint(g, z0, z1, start = '#6f6c68') {
  const p = g.attributes.position;
  const col = [];
  const a = new THREE.Color(start);
  const b = new THREE.Color('#7a5a3c');
  const c = new THREE.Color('#3e4660');
  const t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = (p.getZ(i) - z0) / (z1 - z0);
    if (k < 0.5) t.copy(a).lerp(b, k * 2);
    else t.copy(b).lerp(c, (k - 0.5) * 2);
    col.push(t.r, t.g, t.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}

/** Tên lửa không đối không chung chung (không mô phỏng loại cụ thể): thân, mũi tròn, cánh chữ thập. */
export function missileGeo(len = 2.9, r = 0.065) {
  const body = loft([[-len / 2, 0.004], [-len / 2 + r * 1.2, r * 0.75], [-len / 2 + r * 4, r], [len / 2 - 0.1, r], [len / 2, r * 0.8]], { seg: 12, sub: 3, capEnd: true });
  const parts = [body];
  for (const [zc, span, chord] of [[len / 2 - 0.25, r * 3.2, 0.35], [-len * 0.15, r * 2.6, 0.3]]) {
    for (let k = 0; k < 4; k++) {
      const f = wing([[r * 0.5, zc - chord / 2, zc + chord / 2, 0, 0.06], [span, zc, zc + chord / 2, 0, 0.06]], { mirror: false, chord: 4 });
      f.rotateZ(Math.PI / 4 + (k * Math.PI) / 2);
      parts.push(f);
    }
  }
  const g = mergeGeos(parts);
  // Màu theo quy ước sơn đạn: chụp đầu dò hồng ngoại tối, vạch vàng ở đầu nổ, vạch nâu ở động cơ, cánh xám nhạt.
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const C = (h) => new THREE.Color(h);
  const white = C('#e8eaec');
  const seeker = C('#2c3034');
  const yellow = C('#d6ae22');
  const brown = C('#6e5130');
  const finC = C('#c3c8cc');
  const z0 = -len / 2;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i) - z0;
    const rr = Math.hypot(pos.getX(i), pos.getY(i));
    let c = white;
    if (rr > r * 1.08) c = finC;
    else if (z < r * 1.6) c = seeker;
    else if (z > len * 0.2 && z < len * 0.2 + r * 0.9) c = yellow;
    else if (z > len * 0.42 && z < len * 0.42 + r * 0.9) c = brown;
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

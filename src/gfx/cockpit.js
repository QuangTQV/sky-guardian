// Buồng lái nhìn từ ghế phi công: bảng đồng hồ, hai màn hình đa năng (radar và trạng thái) vẽ bằng canvas,
// kính HUD, khung kính chắn gió. Dựng chung cho mọi máy bay (giản lược, không theo buồng lái thật nào).
//
// Toạ độ: gốc ở mắt phi công, nhìn về -z, y lên. Vẽ thành một lớp riêng sau cảnh chính (xoá độ sâu)
// để vỏ máy bay hay mây không cắt xuyên qua buồng lái; ánh nắng đồng bộ với cảnh chính.

import * as THREE from '../../vendor/three/three.module.js';
import { mergeGeos } from './shapes.js';

const MFD_PX = 256;

function roundedPanel(w, h, r, depth) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 4 });
}

/** Mặt bảng đồng hồ: hình thang bo góc, mép trên rộng hơn (ôm theo thân máy bay). */
function panelFace() {
  const s = new THREE.Shape();
  s.moveTo(-0.34, -0.2);
  s.lineTo(0.34, -0.2);
  s.quadraticCurveTo(0.44, -0.2, 0.47, -0.1);
  s.lineTo(0.5, 0.1);
  s.quadraticCurveTo(0.5, 0.15, 0.45, 0.15);
  s.lineTo(-0.45, 0.15);
  s.quadraticCurveTo(-0.5, 0.15, -0.5, 0.1);
  s.lineTo(-0.47, -0.1);
  s.quadraticCurveTo(-0.44, -0.2, -0.34, -0.2);
  return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 6 });
}

function box(w, h, d, x, y, z, rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  return g.translate(x, y, z);
}

// ---------- hoạ tiết vẽ bằng canvas ----------

function rng(seed) {
  let v = seed;
  return () => ((v = (v * 16807) % 2147483647) / 2147483647);
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTex(c, { srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Sơn mờ có hạt: nền cho mặt bảng, bệ điều khiển (xám than như buồng lái tiêm kích thật). */
function grain(ctx, w, h, base, seed, k = 0.05) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < w * h * 0.04; i++) {
    ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * k})`;
    ctx.fillRect(r() * w, r() * h, 1 + r(), 1 + r());
  }
}

/** Tấm ốp có đường viền chìm và bốn con vít ở góc. */
function plate(ctx, x, y, w, h) {
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
  for (const [sx, sy] of [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]]) {
    ctx.fillStyle = '#8b939b';
    ctx.beginPath();
    ctx.arc(sx, sy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#30353a';
    ctx.beginPath();
    ctx.moveTo(sx - 2, sy);
    ctx.lineTo(sx + 2, sy);
    ctx.stroke();
  }
}

/** Công tắc gạt nhìn từ trên xuống, nhãn trắng phía trên. */
function toggle(ctx, x, y, label, up = true) {
  ctx.fillStyle = '#1b1e22';
  ctx.beginPath();
  ctx.arc(x, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9ced3';
  ctx.beginPath();
  ctx.arc(x, y + (up ? -5 : 5), 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8ecef';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y - 16);
}

function knob(ctx, x, y, r, label) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
  g.addColorStop(0, '#5c636b');
  g.addColorStop(1, '#16181b');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8ecef';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + r * 0.7, y - r * 0.7);
  ctx.stroke();
  ctx.fillStyle = '#e8ecef';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r + 13);
}

const CAUTIONS = ['ENG', 'HYD', 'GEN', 'FUEL', 'OXY', 'ECS', 'CANOPY', 'BRAKE'];

/** Mặt bảng đồng hồ: tấm ốp, nhãn, công tắc, núm xoay (vùng hai màn hình để trống vì có khung che). */
function panelTexture() {
  const W = 1024;
  const H = 360;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  grain(ctx, W, H, '#3d434a', 3, 0.06);
  // toạ độ canvas: x 0..1024 ứng với -0.5..0.5 m, y 0..360 ứng với 0.15..-0.2 m
  plate(ctx, 14, 20, 158, 300);
  plate(ctx, 852, 20, 158, 300);
  plate(ctx, 420, 30, 184, 290);
  // bên trái: bảng đèn cảnh báo 2 × 4 (vẽ tắt; đèn sáng là lưới riêng phía trên)
  ctx.fillStyle = '#e8ecef';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CAUTION', 93, 44);
  CAUTIONS.forEach((t, i) => {
    const x = 30 + (i % 2) * 64;
    const y = 58 + Math.floor(i / 2) * 34;
    ctx.fillStyle = '#16120a';
    ctx.fillRect(x, y, 58, 26);
    ctx.fillStyle = '#4a3c18';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(t, x + 29, y + 17);
  });
  toggle(ctx, 50, 250, 'MASTER');
  toggle(ctx, 93, 250, 'ARM', false);
  toggle(ctx, 136, 250, 'LIGHTS');
  // bên phải: công tắc và núm
  toggle(ctx, 885, 70, 'RDR');
  toggle(ctx, 930, 70, 'IFF');
  toggle(ctx, 975, 70, 'ECM', false);
  knob(ctx, 900, 160, 18, 'HUD BRT');
  knob(ctx, 965, 160, 18, 'VOL');
  toggle(ctx, 885, 250, 'GEAR', false);
  toggle(ctx, 930, 250, 'HOOK', false);
  toggle(ctx, 975, 250, 'FLAP');
  // giữa: chữ cho hai đồng hồ dự phòng (mặt đồng hồ là lưới riêng có kim chạy)
  ctx.fillStyle = '#e8ecef';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('STBY', 512, 50);
  // dải sọc vàng đen quanh tay kéo bung dù phanh (chỉ trang trí)
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#d4a017' : '#141414';
    ctx.fillRect(440 + i * 14.4, 300, 14.4, 10);
  }
  const t = canvasTex(c);
  // UV mặt trước của ExtrudeGeometry là toạ độ hình (x, y) theo mét.
  t.repeat.set(1, 1 / 0.35);
  t.offset.set(0.5, 0.2 / 0.35);
  return t;
}

/** Bệ điều khiển hai bên: các khối công tắc, núm, nhãn. */
function consoleTexture(seed) {
  const W = 256;
  const H = 768;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  grain(ctx, W, H, '#353a40', seed, 0.07);
  const r = rng(seed + 9);
  let y = 12;
  const labels = ['COMM', 'NAV', 'ENG', 'FUEL', 'EXT LT', 'OXY', 'ANTI-ICE', 'DEFOG'];
  let i = 0;
  while (y < H - 60) {
    const h = 70 + Math.floor(r() * 50);
    plate(ctx, 10, y, W - 20, h);
    ctx.fillStyle = '#e8ecef';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(labels[i++ % labels.length], 20, y + 22);
    const n = 2 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const x = 40 + k * ((W - 70) / Math.max(1, n - 1));
      if (r() < 0.6) toggle(ctx, x, y + h - 22, '', r() < 0.5);
      else knob(ctx, x, y + h - 30, 12, '');
    }
    y += h + 8;
  }
  return canvasTex(c);
}

/** Vải chống loá trên nắp che: xám đen mịn, đường chỉ khâu ở mép. */
function fabricTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  grain(ctx, 256, 256, '#26292d', 5, 0.08);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.lineTo(256, 18);
  ctx.stroke();
  const t = canvasTex(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Kính HUD: trong suốt ở giữa, ánh xanh lục và phản chiếu nhẹ ở mép như lớp phủ thật. */
function combinerTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(160,255,200,0.22)');
  g.addColorStop(0.5, 'rgba(120,255,180,0.06)');
  g.addColorStop(1, 'rgba(160,255,200,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const d = ctx.createLinearGradient(0, 0, 128, 128);
  d.addColorStop(0.3, 'rgba(255,255,255,0)');
  d.addColorStop(0.42, 'rgba(255,255,255,0.18)');
  d.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = d;
  ctx.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}

/** Mặt đồng hồ tròn dự phòng (vẽ lại kim mỗi lần cập nhật). */
function dial(ctx, S, value, max, label, unit) {
  const cx = S / 2;
  const cy = S / 2;
  const R = S * 0.46;
  ctx.fillStyle = '#0b0c0d';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8ecef';
  for (let i = 0; i <= 50; i++) {
    const a = -Math.PI * 0.75 + (i / 50) * Math.PI * 1.5;
    const big = i % 5 === 0;
    ctx.lineWidth = big ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R * (big ? 0.72 : 0.8), cy + Math.sin(a) * R * (big ? 0.72 : 0.8));
    ctx.lineTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8ecef';
  ctx.font = `bold ${S * 0.11}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, cx, cy - R * 0.3);
  ctx.font = `bold ${S * 0.13}px monospace`;
  ctx.fillText(unit, cx, cy + R * 0.45);
  const a = -Math.PI * 0.75 + Math.max(0, Math.min(1, value / max)) * Math.PI * 1.5;
  ctx.strokeStyle = '#f5f7f8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * R * 0.15, cy - Math.sin(a) * R * 0.15);
  ctx.lineTo(cx + Math.cos(a) * R * 0.82, cy + Math.sin(a) * R * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#9aa2a9';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.08, 0, Math.PI * 2);
  ctx.fill();
  // kính phủ mặt đồng hồ
  const gl = ctx.createLinearGradient(0, 0, S, S);
  gl.addColorStop(0.2, 'rgba(255,255,255,0.10)');
  gl.addColorStop(0.45, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
}

export function createCockpit() {
  const group = new THREE.Group();
  const panelTex = panelTexture();
  const dark = new THREE.MeshStandardMaterial({ color: '#3a3f46', roughness: 0.85, metalness: 0.1 });
  const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.7, metalness: 0.12 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#4a5058', roughness: 0.45, metalness: 0.5 });
  const metal = new THREE.MeshStandardMaterial({ color: '#8d959c', roughness: 0.3, metalness: 0.85 });
  const yellow = new THREE.MeshStandardMaterial({ color: '#c9a21f', roughness: 0.55, metalness: 0.1 });
  const fabric = new THREE.MeshStandardMaterial({ map: fabricTexture(), roughness: 0.95, metalness: 0 });
  const grip = new THREE.MeshStandardMaterial({ color: '#1d2023', roughness: 0.75, metalness: 0.05 });

  // Bảng đồng hồ nghiêng ra sau 18°, nắp che nắng phía trên.
  const tilt = -0.32;
  const face = panelFace();
  face.rotateX(tilt);
  face.translate(0, -0.44, -0.78);
  const shield = new THREE.CylinderGeometry(0.06, 0.06, 0.96, 16, 1, false, 0, Math.PI);
  shield.rotateZ(Math.PI / 2);
  shield.rotateY(Math.PI);
  shield.scale(1, 0.7, 2.2);
  shield.translate(0, -0.28, -0.73);
  // Bảng điều khiển phía trước dưới HUD (bàn phím số), hai bệ hai bên, tay ga, cần lái.
  const ufc = roundedPanel(0.13, 0.05, 0.008, 0.035);
  ufc.rotateX(tilt + Math.PI / 2 - 0.2);
  ufc.translate(0, -0.315, -0.695);
  group.add(new THREE.Mesh(mergeGeos([face]), panelMat));
  group.add(new THREE.Mesh(shield, fabric));
  group.add(new THREE.Mesh(ufc, dark));
  // phím bấm trên bảng phía trước: lưới 3 × 4 phím có ánh xanh
  const keys = [];
  for (let i = 0; i < 12; i++) {
    const k = box(0.02, 0.008, 0.012, -0.042 + (i % 4) * 0.028, 0.03, -0.012 + Math.floor(i / 4) * 0.012);
    k.rotateX(tilt - 0.2);
    k.translate(0, -0.315, -0.695);
    keys.push(k);
  }
  group.add(new THREE.Mesh(mergeGeos(keys), new THREE.MeshStandardMaterial({ color: '#2e3338', emissive: '#103018', roughness: 0.6 })));

  for (const side of [-1, 1]) {
    const con = new THREE.BoxGeometry(0.17, 0.08, 0.78);
    con.translate(side * 0.36, -0.6, -0.15);
    const cm = new THREE.MeshStandardMaterial({ color: '#4a5058', roughness: 0.75, metalness: 0.1 });
    const top = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.76), new THREE.MeshStandardMaterial({ map: consoleTexture(side > 0 ? 17 : 29), roughness: 0.7, metalness: 0.12 }));
    top.rotation.x = -Math.PI / 2;
    top.position.set(side * 0.36, -0.559, -0.15);
    group.add(new THREE.Mesh(con, cm), top);
  }
  // Tay ga bên trái: thanh trượt và tay nắm có nút, cần lái giữa hai chân có tay nắm vuốt và cò.
  const thrBase = box(0.05, 0.02, 0.16, -0.36, -0.55, -0.2);
  const thrArm = new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8).rotateX(0.35).translate(-0.36, -0.5, -0.22);
  const thrGrip = new THREE.SphereGeometry(0.035, 12, 8).scale(0.9, 1.1, 1.4).translate(-0.36, -0.45, -0.24);
  const stickShaft = new THREE.CylinderGeometry(0.014, 0.02, 0.26, 10).translate(0, -0.66, -0.42);
  const stickGrip = new THREE.CylinderGeometry(0.022, 0.026, 0.11, 12).rotateX(-0.25).translate(0, -0.49, -0.43);
  const stickTop = new THREE.SphereGeometry(0.024, 12, 8).translate(0, -0.43, -0.445);
  const boot = new THREE.CylinderGeometry(0.03, 0.06, 0.06, 12).translate(0, -0.79, -0.42);
  group.add(new THREE.Mesh(mergeGeos([thrBase]), metal));
  group.add(new THREE.Mesh(mergeGeos([thrArm, stickShaft]), metal));
  group.add(new THREE.Mesh(mergeGeos([thrGrip, stickGrip, stickTop, boot]), grip));
  const trig = box(0.008, 0.03, 0.012, 0, -0.47, -0.465);
  const hat = new THREE.CylinderGeometry(0.006, 0.006, 0.012, 8).rotateX(Math.PI / 2).translate(0.012, -0.42, -0.46);
  group.add(new THREE.Mesh(mergeGeos([trig, hat]), new THREE.MeshStandardMaterial({ color: '#8a1c1c', roughness: 0.5 })));

  // Hai màn hình đa năng: khung có nút bấm, mặt màn hình là canvas.
  const screens = [];
  const bezels = [];
  for (const side of [-1, 1]) {
    const x = side * 0.2;
    const b = roundedPanel(0.21, 0.21, 0.015, 0.015);
    b.rotateX(tilt);
    b.translate(x, -0.43, -0.735);
    bezels.push(b);
    for (let i = 0; i < 5; i++) {
      for (const [dx, dy] of [[-0.118, 0], [0.118, 0], [0, -0.118], [0, 0.118]]) {
        const t = -0.07 + i * 0.035;
        const btn = box(dx ? 0.016 : 0.022, dy ? 0.016 : 0.022, 0.012, dx || t, dy || t, 0);
        btn.rotateX(tilt);
        btn.translate(x, -0.43, -0.72);
        bezels.push(btn);
      }
    }
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = MFD_PX;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.15, 1.15, 1.15), toneMapped: false }));
    scr.rotation.x = tilt;
    scr.position.set(x, -0.43, -0.706);
    group.add(scr);
    // lớp kính phủ màn hình: phản chiếu nhẹ
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.18), new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.08, metalness: 1, transparent: true, opacity: 0.18, depthWrite: false }));
    gl.rotation.x = tilt;
    gl.position.set(x, -0.43 + 0.001, -0.703);
    group.add(gl);
    screens.push({ canvas, ctx: canvas.getContext('2d'), tex });
  }
  group.add(new THREE.Mesh(mergeGeos(bezels), frameMat));

  // Hai đồng hồ tròn dự phòng giữa hai màn hình: tốc độ và độ cao, kim chạy thật.
  const dials = [];
  for (const [i, y] of [[0, -0.375], [1, -0.475]]) {
    const S = 128;
    const canvas = makeCanvas(S, S);
    const tex = canvasTex(canvas);
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.036, 28), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85) }));
    m.rotation.x = tilt;
    m.position.set(0, y, -0.735 + (y + 0.43) * Math.tan(-tilt) + 0.028);
    group.add(m);
    const rim = new THREE.TorusGeometry(0.038, 0.005, 6, 28).rotateX(tilt).translate(m.position.x, m.position.y, m.position.z);
    bezels.push(rim);
    group.add(new THREE.Mesh(rim, frameMat));
    dials.push({ canvas, ctx: canvas.getContext('2d'), tex, i });
  }

  // "Lông mày" trên nắp che hai bên HUD (như F-16): mỗi bên bốn đèn cảnh báo có nhãn, sáng khi có chuyện.
  // Đèn MASTER CAUTION ở đầu dãy bên trái nhấp nháy khi bị khoá, có tên lửa bám hay hư hại nặng.
  const cautionLamps = [];
  let master = null;
  for (const side of [-1, 1]) {
    const c = makeCanvas(256, 64);
    const ctx = c.getContext('2d');
    grain(ctx, 256, 64, '#1e2125', side > 0 ? 41 : 43, 0.08);
    const names = side < 0 ? ['MASTER', ...CAUTIONS.slice(0, 3)] : CAUTIONS.slice(3, 7);
    names.forEach((t, i) => {
      ctx.fillStyle = '#120f08';
      ctx.fillRect(6 + i * 62, 10, 56, 44);
      ctx.fillStyle = t === 'MASTER' ? '#4a1a10' : '#4a3c18';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t, 34 + i * 62, 37);
    });
    const brow = new THREE.Group();
    brow.position.set(side * 0.19, -0.212, -0.665);
    brow.rotation.x = -0.35;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.03), dark);
    const faceM = new THREE.Mesh(new THREE.PlaneGeometry(0.146, 0.036), new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.5 }));
    faceM.position.z = 0.0155;
    brow.add(body, faceM);
    names.forEach((t, i) => {
      const lit = new THREE.Mesh(
        new THREE.PlaneGeometry(0.031, 0.025),
        new THREE.MeshBasicMaterial({ color: t === 'MASTER' ? new THREE.Color(4, 0.6, 0.2) : new THREE.Color(3, 1.8, 0.25), toneMapped: false }),
      );
      lit.position.set(-0.073 + (34 + i * 62) / 256 * 0.146, 0, 0.0165);
      lit.visible = false;
      brow.add(lit);
      if (t === 'MASTER') master = lit;
      else cautionLamps.push(lit);
    });
    group.add(brow);
  }

  // Kính HUD: khung đỡ, tấm kính có lớp phủ ánh xanh và vệt phản chiếu.
  // Cụm kính HUD giữ nguyên chỗ (khớp với tâm ngắm), phần còn lại của buồng lái được hạ thấp (xem cuối hàm):
  // hai chân đỡ kéo dài xuống tận nóc táp-lô.
  const hudParts = new Set();
  const posts = [box(0.012, 0.26, 0.012, -0.08, -0.29, -0.66), box(0.012, 0.26, 0.012, 0.08, -0.29, -0.66)];
  const hudBase = roundedPanel(0.19, 0.06, 0.012, 0.03);
  hudBase.rotateX(Math.PI / 2);
  hudBase.translate(0, -0.235, -0.66);
  const hudMount = new THREE.Mesh(mergeGeos([hudBase, ...posts]), frameMat);
  hudParts.add(hudMount);
  group.add(hudMount);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.14),
    new THREE.MeshBasicMaterial({ map: combinerTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  glass.position.set(0, -0.15, -0.66);
  glass.rotation.x = -0.35;
  hudParts.add(glass);
  group.add(glass);
  const hudFrame = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.172, 0.142));
  const hf = new THREE.LineSegments(hudFrame, new THREE.LineBasicMaterial({ color: '#202428' }));
  hf.position.copy(glass.position);
  hf.rotation.copy(glass.rotation);
  hudParts.add(hf);
  group.add(hf);

  // Khung kính chắn gió (cung phía trước), hai thanh ray kính dọc thân, ba gương chiếu hậu trên cung kính,
  // tay kéo thoát hiểm sọc vàng đen giữa hai chân.
  // Khung mảnh, vòm rộng và cao: đỉnh vòm nằm trên mép trên màn hình, hai chân vòm ở gần mép trái phải,
  // giữa tầm nhìn để trống (đi kèm kính chắn gió liền khối kiểu vòm bọt).
  const BOW_R = 1.25;
  const BOW_Y = -0.5;
  const bow = new THREE.TorusGeometry(BOW_R, 0.016, 10, 64, Math.PI);
  bow.translate(0, BOW_Y, -1.15);
  const rails = [-1, 1].map((sd) => new THREE.CylinderGeometry(0.022, 0.022, 1.9, 10).rotateX(Math.PI / 2).translate(sd * 0.62, -0.4, -0.25));
  group.add(new THREE.Mesh(mergeGeos([bow, ...rails]), frameMat));
  // Gương: không có ảnh phản chiếu thật, vẽ dải trời sáng phía trên, biển tối phía dưới cho ra mặt gương.
  const mc = makeCanvas(64, 32);
  const mctx = mc.getContext('2d');
  const mg = mctx.createLinearGradient(0, 0, 0, 32);
  mg.addColorStop(0, '#c9dcef');
  mg.addColorStop(0.55, '#8fb1d0');
  mg.addColorStop(0.62, '#2f5878');
  mg.addColorStop(1, '#1d3c58');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 64, 32);
  const mirrorMat = new THREE.MeshBasicMaterial({ map: canvasTex(mc), color: new THREE.Color(0.8, 0.8, 0.8) });
  for (const a of [-0.55, 0, 0.55]) {
    const x = Math.sin(a) * BOW_R;
    const y = BOW_Y + Math.cos(a) * BOW_R - 0.05;
    const mm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.01), mirrorMat);
    mm.position.set(x, y, -1.12);
    mm.rotation.set(0.25, 0, -a * 0.9);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.052, 0.012), frameMat);
    back.position.set(x, y, -1.13);
    back.rotation.copy(mm.rotation);
    group.add(mm, back);
  }
  const handle = new THREE.TorusGeometry(0.05, 0.01, 6, 12, Math.PI).rotateX(Math.PI / 2).translate(0, -0.58, -0.36);
  group.add(new THREE.Mesh(handle, yellow));

  // Hạ táp-lô, màn hình, cần lái xuống thấp hơn tầm mắt thật một chút: trên điện thoại cầm ngang (màn rộng mà thấp)
  // táp-lô ở đúng độ cao thật chiếm gần nửa màn hình. Màn hình đa chức năng chỉ còn ló mép trên, tầm nhìn phía trước
  // thoáng. Cụm kính HUD giữ chỗ cũ để vẫn bao quanh tâm ngắm.
  for (const o of group.children) o.position.y += hudParts.has(o) ? 0.07 : -0.04;
  group.traverse((o) => (o.frustumCulled = false));

  function updateLamps(g) {
    const p = g.player;
    const blink = Math.floor(g.t * 3) % 2 === 0;
    const lowHp = p.hp < p.maxHp * 0.35;
    // ENG, HYD, GEN | FUEL, OXY, ECS, CANOPY
    const on = [lowHp && p.hp < p.maxHp * 0.2, lowHp, false, (p.boost ?? 1) < 0.1, false, false, false];
    cautionLamps.forEach((l, i) => (l.visible = on[i]));
    master.visible = (g.warn.missile || g.warn.locked || lowHp) && blink;
  }

  // ---------- màn hình ----------
  const GREEN = '#5dff9a';
  const DIM = 'rgba(93,255,154,0.35)';

  function radar(ctx, g) {
    const S = MFD_PX;
    ctx.fillStyle = '#04110a';
    ctx.fillRect(0, 0, S, S);
    const cx = S / 2;
    const cy = S * 0.84;
    const R = S * 0.72;
    const range = 4000;
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 2;
    for (const k of [1 / 3, 2 / 3, 1]) {
      ctx.beginPath();
      ctx.arc(cx, cy, R * k, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(Math.PI * 1.2) * R, cy + Math.sin(Math.PI * 1.2) * R);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(Math.PI * 1.8) * R, cy + Math.sin(Math.PI * 1.8) * R);
    ctx.stroke();
    // quét radar
    const sweep = Math.PI * 1.2 + ((g.t * 0.8) % 1) * Math.PI * 0.6;
    ctx.strokeStyle = GREEN;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R);
    ctx.stroke();
    const p = g.player;
    const c = Math.cos(p.yaw);
    const s = Math.sin(p.yaw);
    const dot = (o, color, size) => {
      const dx = o.pos.x - p.pos.x;
      const dz = o.pos.z - p.pos.z;
      // trục phải / trước của máy bay trên mặt phẳng ngang
      const right = dx * c + dz * s;
      const fwd = dx * s - dz * c;
      const d = Math.hypot(right, fwd);
      if (d > range || fwd < -200) return;
      const x = cx + (right / range) * R;
      const y = cy - (fwd / range) * R;
      ctx.fillStyle = color;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    };
    for (const e of g.enemies) dot(e, e === p.lock.target && p.lock.locked ? '#ff5a4a' : '#ffd25a', e.ship || e.kind === 'bomber' ? 12 : 8);
    for (const a of g.allies) dot(a, '#4ad6ff', 8);
    for (const m of g.missiles) if (m.enemy) dot(m, '#ff3b30', 5);
    ctx.fillStyle = GREEN;
    ctx.font = 'bold 20px monospace';
    ctx.fillText('RDR', 10, 26);
    ctx.textAlign = 'right';
    ctx.fillText(`${range / 1000}KM`, S - 10, 26);
    ctx.textAlign = 'left';
    if (g.warn.missile && Math.floor(g.t * 4) % 2) {
      ctx.fillStyle = '#ff3b30';
      ctx.fillText('MSL', 10, S - 14);
    }
  }

  function status(ctx, g) {
    const S = MFD_PX;
    const p = g.player;
    ctx.fillStyle = '#04110a';
    ctx.fillRect(0, 0, S, S);
    // chân trời nhân tạo
    const cx = S / 2;
    const cy = S * 0.36;
    const r = S * 0.27;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-p.bank);
    const off = (p.pitch / (Math.PI / 2)) * r * 2.2;
    ctx.fillStyle = '#1d5fa8';
    ctx.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
    ctx.fillStyle = '#6b4a23';
    ctx.fillRect(-r * 2, off, r * 4, r * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 2, off);
    ctx.lineTo(r * 2, off);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#ffd25a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 40, cy);
    ctx.lineTo(cx - 12, cy);
    ctx.lineTo(cx, cy + 10);
    ctx.lineTo(cx + 12, cy);
    ctx.lineTo(cx + 40, cy);
    ctx.stroke();
    // các thanh trạng thái
    const bar = (y, label, k, color) => {
      ctx.fillStyle = GREEN;
      ctx.font = 'bold 18px monospace';
      ctx.fillText(label, 12, y + 14);
      ctx.strokeStyle = DIM;
      ctx.strokeRect(70, y, S - 84, 16);
      ctx.fillStyle = color;
      ctx.fillRect(72, y + 2, (S - 88) * Math.max(0, Math.min(1, k)), 12);
    };
    bar(S * 0.68, 'HP', p.hp / p.maxHp, p.hp < p.maxHp * 0.35 ? '#ff5a4a' : GREEN);
    bar(S * 0.77, 'BST', p.boost, '#4ad6ff');
    ctx.fillStyle = GREEN;
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`MSL ${p.missiles}  FLR ∞`, 12, S * 0.93);
    ctx.textAlign = 'right';
    ctx.fillText(`${(p.gl ?? 1).toFixed(1)}G`, S - 12, 26);
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(p.speed * 3.6)}`, 10, 26);
  }

  let mfdT = 0;
  return {
    group,
    /** Vẽ lại màn hình khoảng 10 lần mỗi giây (rẻ hơn mỗi khung hình). */
    update(g, dt) {
      mfdT -= dt;
      if (mfdT > 0) return;
      mfdT = 0.1;
      radar(screens[0].ctx, g);
      status(screens[1].ctx, g);
      for (const s of screens) s.tex.needsUpdate = true;
      const p = g.player;
      dial(dials[0].ctx, 128, p.speed * 3.6, 1500, 'IAS', `${Math.round(p.speed * 3.6)}`);
      dial(dials[1].ctx, 128, p.pos.y % 1000, 1000, 'ALT', `${Math.round(p.pos.y)}`);
      for (const d of dials) d.tex.needsUpdate = true;
      updateLamps(g);
    },
  };
}

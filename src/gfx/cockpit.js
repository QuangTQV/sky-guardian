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

export function createCockpit() {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#3a3f46', roughness: 0.85, metalness: 0.1 });
  const panelMat = new THREE.MeshStandardMaterial({ color: '#59616b', roughness: 0.65, metalness: 0.15 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#4a5058', roughness: 0.45, metalness: 0.5 });
  const yellow = new THREE.MeshStandardMaterial({ color: '#b8961e', roughness: 0.6, metalness: 0.1 });

  // Bảng đồng hồ nghiêng ra sau 18°, nắp che nắng phía trên.
  const tilt = -0.32;
  const face = panelFace();
  face.rotateX(tilt);
  face.translate(0, -0.44, -0.78);
  const shield = new THREE.CylinderGeometry(0.06, 0.06, 0.96, 12, 1, false, 0, Math.PI);
  shield.rotateZ(Math.PI / 2);
  shield.rotateY(Math.PI);
  shield.scale(1, 0.7, 2.2);
  shield.translate(0, -0.28, -0.73);
  // Bảng điều khiển phía trước dưới HUD và các bệ hai bên.
  const ufc = box(0.2, 0.08, 0.1, 0, -0.3, -0.66, tilt);
  const consoles = [box(0.16, 0.08, 0.75, -0.36, -0.6, -0.15), box(0.16, 0.08, 0.75, 0.36, -0.6, -0.15)];
  const throttle = box(0.04, 0.12, 0.05, -0.35, -0.52, -0.2, 0.3);
  const stick = new THREE.CylinderGeometry(0.018, 0.022, 0.3, 8).translate(0, -0.6, -0.42);
  group.add(new THREE.Mesh(mergeGeos([face]), panelMat));
  group.add(new THREE.Mesh(mergeGeos([shield, ufc, ...consoles, throttle, stick]), dark));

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
    screens.push({ canvas, ctx: canvas.getContext('2d'), tex });
  }
  group.add(new THREE.Mesh(mergeGeos(bezels), frameMat));

  // Kính HUD: hai chân đỡ và tấm kính xanh nhạt nghiêng.
  const posts = [box(0.012, 0.12, 0.012, -0.075, -0.22, -0.66), box(0.012, 0.12, 0.012, 0.075, -0.22, -0.66)];
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.16, 0.13),
    new THREE.MeshBasicMaterial({ color: '#7fffb0', transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }),
  );
  glass.position.set(0, -0.15, -0.66);
  glass.rotation.x = -0.35;
  group.add(glass);

  // Khung kính chắn gió (cung phía trước) và hai thanh ray kính dọc thân, sọc vàng tay kéo thoát hiểm phía dưới.
  const bow = new THREE.TorusGeometry(0.95, 0.018, 8, 48, Math.PI);
  bow.scale(1, 0.85, 1);
  bow.translate(0, -0.3, -1.15);
  const rails = [-1, 1].map((sd) => new THREE.CylinderGeometry(0.028, 0.028, 1.9, 8).rotateX(Math.PI / 2).translate(sd * 0.6, -0.31, -0.25));
  group.add(new THREE.Mesh(mergeGeos([bow, ...rails, ...posts]), frameMat));
  const handle = new THREE.TorusGeometry(0.05, 0.01, 6, 12, Math.PI).rotateX(Math.PI / 2).translate(0, -0.58, -0.36);
  group.add(new THREE.Mesh(handle, yellow));

  // Nâng cả buồng lái lên một chút để màn hình nằm trọn trong khung hình điện thoại cầm ngang.
  group.traverse((o) => {
    o.frustumCulled = false;
    if (o.isMesh) o.position.y += 0.07;
  });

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
    ctx.fillText(`MSL ${p.missiles}  FLR ${p.flares}`, 12, S * 0.93);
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
    },
  };
}

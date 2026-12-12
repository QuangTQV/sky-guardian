// HUD vẽ trên lớp canvas 2D phủ lên cảnh 3D, theo px CSS (w × h), kiểu kính ngắm trên buồng lái.

import { INTRO_S, MISSIONS } from './campaign.js';
import { ACE_NAMES, ARENA_R, ENEMY_LOCK, MODS, PERKS, RESUPPLY, STREAK_WINDOW, fwdOf, radarRange, spotted } from './game.js';
import { ESCORTEES } from './war.js';
import { DEG, add, forwardOf, scale } from './math.js';
import { MANEUVERS } from './maneuvers.js';
import { t } from './i18n.js';
import { AERO, SINK, guidance } from './landing.js';
import { clockTo, objectives } from './objectives.js';
import { hudStyle, hudUnits, machOf } from './hudstyle.js';

const FEAT_NAMES = {
  headOn: 'ĐỐI ĐẦU',
  close: 'ÁP SÁT',
  long: 'TẦM XA',
  low: 'TẦM THẤP',
  clutch: 'THOÁT HIỂM',
  first: 'MỞ MÀN',
};

const GREEN = '#7dffb4';
const RED = '#ff4d4d';
const GOLD = '#ffd54a';
const ALLY = '#5eead4';
const PICK = { repair: ['#4ade80', '+'], missile: ['#fbbf24', 'TL'], overdrive: ['#60a5fa', '⚡'] };
const enemyColor = (e) => (e.boss ? GOLD : e.kind === 'drone' || e.kind === 'cruise' ? '#ffb24d' : RED);
const LABEL = {
  drone: 'UAV', bomber: 'OANH TẠC', awacs: '★ CẢNH BÁO SỚM', carrier: '★ TÀU SÂN BAY', destroyer: 'KHU TRỤC', cruise: 'TL HÀNH TRÌNH',
  sam: 'TL PHÒNG KHÔNG', radar: 'RADAR', aaa: 'PHÁO PK', depot: 'KHO NHIÊN LIỆU', hangar: 'NHÀ CHỨA MB', command: '★ SỞ CHỈ HUY',
  tank: 'XE TĂNG', arty: 'PHÁO TỰ HÀNH', truck: 'XE TẢI', tel: '★ BỆ PHÓNG',
};
const enemyLabel = (e) => (e.ace ? `★ ${t(e.callsign)}` : LABEL[e.kind] ? t(LABEL[e.kind]) : e.name.split(' ')[0]);
/** Độ lớn khung đánh dấu theo cỡ mục tiêu. */
const MARK = { bomber: 16000, awacs: 20000, carrier: 60000, destroyer: 35000, cruise: 5000, sam: 12000, radar: 14000, aaa: 9000, depot: 22000, hangar: 26000, command: 30000, tank: 7000, arty: 8000 };
const FONT = 'system-ui, -apple-system, sans-serif';

export function drawHud(ctx, g, { w, h, project, stick, mode, hint, view, scene, keys }) {
  ctx.clearRect(0, 0, w, h);
  if (!g) return;
  const p = g.player;
  const k = Math.min(w, h) / 400; // tỉ lệ chữ theo màn hình
  ctx.lineCap = 'round';
  ctx.textBaseline = 'middle';
  // Bóng tối nhẹ sau mọi nét vẽ để đọc được cả trên nền trời sáng.
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 4;

  // Bị trúng đạn: viền đỏ loé.
  const hitAge = g.lastHitT != null ? g.t - g.lastHitT : 9;
  if (hitAge < 0.4) {
    const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8);
    v.addColorStop(0, 'rgba(255,0,0,0)');
    v.addColorStop(1, `rgba(255,0,0,${0.45 * (1 - hitAge / 0.4)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }
  if (g.over) return;
  if (g.cine) return drawCine(ctx, g, w, h, k);
  if (g.landing) return drawLanding(ctx, g, w, h, k, project, keys, mode, stick);
  // Mở màn nhiệm vụ chiến dịch: ẩn HUD, chỉ có viền đen điện ảnh và thẻ tên nhiệm vụ.
  if (g.story && !g.over && g.t - g.playT < INTRO_S) return drawIntro(ctx, g, w, h, k);
  if (scene === 'reveal' && g.reveal?.start) return drawReveal(ctx, g, w, h, k, project);
  if (scene) return drawScene(ctx, g, w, h, k, scene);
  const HS = hudStyle(g.spec.id);
  if (view === 'cockpit') {
    drawCanopyRain(ctx, g, w, h, k);
    drawLadder(ctx, g, w, h, k, project, HS);
  }

  // Tâm ngắm: nơi mũi máy bay chỉ tới ở cự ly 600 m. Kiểu theo máy bay: HUD điện tử hoặc kính ngắm quang học cũ.
  const aim = project(add(p.pos, scale(fwdOf(p), 600)), w, h);
  ctx.strokeStyle = p.firing ? '#ffe27a' : HS.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (HS.reticle === 'sight') {
    // vòng chấm sáng của kính ngắm tính lượng đón, chấm giữa (pipper)
    ctx.arc(aim.x, aim.y, 22 * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rr = i % 3 === 0 ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.arc(aim.x + Math.cos(a) * 15 * k, aim.y + Math.sin(a) * 15 * k, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.arc(aim.x, aim.y, 16 * k, 0, Math.PI * 2);
    ctx.moveTo(aim.x - 26 * k, aim.y);
    ctx.lineTo(aim.x - 18 * k, aim.y);
    ctx.moveTo(aim.x + 18 * k, aim.y);
    ctx.lineTo(aim.x + 26 * k, aim.y);
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillRect(aim.x - 1.5, aim.y - 1.5, 3, 3);
  }

  // Dấu X báo đạn vừa trúng địch.
  const hm = g.t - g.hitMarkT;
  if (hm < 0.15) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.moveTo(aim.x + sx * 7 * k, aim.y + sy * 7 * k);
      ctx.lineTo(aim.x + sx * 13 * k, aim.y + sy * 13 * k);
    }
    ctx.stroke();
  }
  // Chữ HẠ GỤC bật lên rồi mờ dần.
  const ka = g.t - g.killT;
  if (ka < 1) {
    const pop = 1 + Math.max(0, 0.15 - ka) * 3;
    ctx.globalAlpha = Math.min(1, (1 - ka) * 2.5);
    ctx.textAlign = 'center';
    ctx.font = `900 ${22 * k * pop}px ${FONT}`;
    ctx.fillStyle = g.killMult > 1 ? GOLD : '#fff';
    ctx.fillText(g.killMult > 1 ? `${t('HẠ GỤC')} x${g.killMult}` : t('HẠ GỤC'), aim.x, aim.y + 48 * k);
    ctx.globalAlpha = 1;
  }
  // Chiến công kèm theo (đối đầu, áp sát, tầm thấp…): từng dòng trượt vào lần lượt, ở lâu hơn chữ HẠ GỤC.
  const feats = g.killFeats ?? [];
  if (ka < 2.4 && feats.length) {
    ctx.textAlign = 'center';
    ctx.font = `800 ${13 * k}px ${FONT}`;
    feats.forEach((f, i) => {
      const a = ka - 0.12 - i * 0.14;
      if (a < 0) return;
      ctx.globalAlpha = Math.min(1, a * 6, (2.4 - ka) * 2.5);
      const y = aim.y + (70 + i * 18) * k;
      const x = aim.x + Math.max(0, 0.12 - a) * 300 * k;
      const text = `${t(FEAT_NAMES[f.id])}  +${f.pts}`;
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = GOLD;
      ctx.fillText(text, x, y);
    });
    ctx.globalAlpha = 1;
  }

  // Tốc độ và độ cao hai bên tâm ngắm, theo đơn vị của máy bay (NATO: knot / feet; Nga, Trung Quốc: km/h / mét).
  drawReadouts(ctx, p, aim, k, HS);

  // Nhiệm vụ của đợt: việc cần làm, thứ cần bảo vệ, mục tiêu chính.
  const obj = objectives(g);
  // Mục tiêu chính là máy bay tàng hình chưa bị phát hiện: không chỉ hướng, không đánh dấu (chỉ báo trong bảng nhiệm vụ).
  if (obj.primary && !spotted(obj.primary, g)) {
    obj.ghost = obj.primary;
    obj.primary = null;
  }
  const pulse = 0.5 + 0.5 * Math.sin(g.t * 6);
  // Đánh dấu địch.
  const v = fwdOf(p);
  // Nhãn chồng nhau (cụm mục tiêu mặt đất) thì chỉ giữ nhãn quan trọng nhất: mục tiêu chính, đang khoá, rồi gần trước.
  const dist2 = (e) => (e.pos.x - p.pos.x) ** 2 + (e.pos.z - p.pos.z) ** 2;
  const rank = (e) => (e === obj.primary ? 0 : e === p.lock.target ? 1 : 2);
  // bệ phóng đang ẩn nấp: chưa ai thấy nên không có khung đánh dấu
  // địch tàng hình chưa vào tầm radar hay tầm mắt: không có khung, không có mũi tên chỉ hướng
  const order = g.enemies.filter((e) => !e.hidden && spotted(e, g)).sort((a, b) => rank(a) - rank(b) || dist2(a) - dist2(b));
  const taken = [];
  const free = (x, y, wd, ht) => {
    if (taken.some((r) => x < r[0] + r[2] && x + wd > r[0] && y < r[1] + r[3] && y + ht > r[1])) return false;
    taken.push([x, y, wd, ht]);
    return true;
  };
  for (const e of order) {
    const s = project(e.pos, w, h);
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z);
    const on = !s.behind && s.x > 0 && s.x < w && s.y > 0 && s.y < h;
    const lockT = p.lock.target === e;
    const col = enemyColor(e);
    if (!on) {
      // mục tiêu chính vẽ riêng (mũi tên lớn có khoảng cách) ở cuối
      if (e !== obj.primary) edgeArrow(ctx, s, w, h, col, k);
      continue;
    }
    const r = Math.max(10 * k, Math.min((e.ship ? 70 : 40) * k, (MARK[e.kind] ?? 9000) / d));
    if (e === obj.primary) {
      // mục tiêu chính: vòng vàng nhấp nháy và nhãn MỤC TIÊU phía trên
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.5 + 0.5 * pulse;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + (10 + pulse * 6) * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (!(lockT && p.lock.locked) && !e.man) {
        ctx.fillStyle = GOLD;
        ctx.font = `900 ${11 * k}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(t('▼ MỤC TIÊU'), s.x, s.y - r - 22 * k);
      }
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    bracket(ctx, s.x, s.y, r);
    ctx.font = `600 ${10.5 * k}px ${FONT}`;
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    if (e.ace) ctx.font = `800 ${11.5 * k}px ${FONT}`;
    const label = `${enemyLabel(e)} ${(d / 1000).toFixed(1)} km`;
    const lw = ctx.measureText(label).width;
    if (free(s.x - lw / 2, s.y + r + 1 * k, lw, 12 * k)) ctx.fillText(label, s.x, s.y + r + 10 * k);
    // Đang thao diễn: tên thao diễn phía trên khung.
    if (e.man) {
      ctx.font = `800 ${11 * k}px ${FONT}`;
      ctx.fillStyle = GOLD;
      ctx.fillText(t(MANEUVERS[e.man.id].name).toUpperCase(), s.x, s.y - r - 9 * k);
    }
    if (e.hitT != null && g.t - e.hitT < 0.15) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    }
    if (lockT) {
      if (p.lock.locked) {
        ctx.strokeStyle = RED;
        ctx.lineWidth = 2.5;
        diamond(ctx, s.x, s.y, r + 8 * k);
        ctx.fillStyle = RED;
        ctx.font = `800 ${11 * k}px ${FONT}`;
        ctx.fillText(t(e.ground ? 'KHOÁ · KHÔNG ĐỐI ĐẤT' : 'KHOÁ'), s.x, s.y - r - 14 * k);
      } else {
        // Vòng thu nhỏ dần trong lúc đang khoá.
        const prog = Math.min(1, p.lock.t / (p.lock.need ?? 1));
        ctx.strokeStyle = '#ffe27a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 8 * k + (1 - prog) * 50 * k, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  // Thứ cần bảo vệ (căn cứ, đầu cầu quân ta): thoi xanh có thanh máu; ngoài màn hình thì mũi tên xanh kèm khoảng cách.
  for (const pr of obj.protect) {
    const s = project(pr.pos, w, h);
    const d = Math.hypot(pr.pos.x - p.pos.x, pr.pos.z - p.pos.z);
    const off = s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h;
    if (off) {
      const at = edgeArrow(ctx, s, w, h, '#38bdf8', k, true);
      edgeLabel(ctx, at, w, h, k, '#7dd3fc', `🛡 ${(d / 1000).toFixed(1)} km`);
      continue;
    }
    if (pr.label === 'QUÂN TA') continue; // đầu cầu đã có dấu riêng bên dưới
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    diamond(ctx, s.x, s.y, 11 * k);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(s.x - 22 * k, s.y + 16 * k, 44 * k, 3.5 * k);
    ctx.fillStyle = pr.f > 0.5 ? '#38bdf8' : pr.f > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(s.x - 22 * k, s.y + 16 * k, 44 * k * pr.f, 3.5 * k);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `700 ${10 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`🛡 ${t(pr.label)} ${(d / 1000).toFixed(1)} km`, s.x, s.y + 30 * k);
  }
  // Khu mục tiêu của nhiệm vụ (đảo địch): hình thoi và khoảng cách, chỉ hướng ở mép màn hình.
  if (g.op && !(g.op.kind === 'escort' && g.op.bombed)) {
    const s = project({ x: g.op.x, y: 60, z: g.op.z }, w, h);
    const d = Math.hypot(g.op.x - p.pos.x, g.op.z - p.pos.z);
    if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) edgeArrow(ctx, s, w, h, GOLD, k);
    else if (d > 1200) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1.5;
      diamond(ctx, s.x, s.y, 12 * k);
      ctx.fillStyle = GOLD;
      ctx.font = `700 ${10 * k}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(t('KHU MỤC TIÊU {d} km', { d: (d / 1000).toFixed(1) }), s.x, s.y + 24 * k);
    }
  }
  // Yểm trợ mặt đất: đầu cầu quân ta (thoi xanh ngọc, thanh trụ vững) và khói đỏ đánh dấu mục tiêu.
  const op = g.op;
  if (op?.kind === 'cas' && !op.over) {
    const s = project({ x: op.fx, y: op.fy + 6, z: op.fz }, w, h);
    const d = Math.hypot(op.fx - p.pos.x, op.fz - p.pos.z);
    if (!(s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) && d < 6000) {
      const f = op.hold / 100;
      ctx.strokeStyle = ALLY;
      ctx.lineWidth = 2;
      diamond(ctx, s.x, s.y, 10 * k);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(s.x - 22 * k, s.y + 15 * k, 44 * k, 3.5 * k);
      ctx.fillStyle = f > 0.5 ? '#4ade80' : f > 0.25 ? '#facc15' : '#ef4444';
      ctx.fillRect(s.x - 22 * k, s.y + 15 * k, 44 * k * f, 3.5 * k);
      ctx.fillStyle = ALLY;
      ctx.font = `700 ${10 * k}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(t('QUÂN TA'), s.x, s.y + 29 * k);
    }
    if (op.mark && g.t - op.mark.at < 10) {
      const m = project({ x: op.mark.x, y: op.mark.y + 18, z: op.mark.z }, w, h);
      if (!(m.behind || m.x < 0 || m.x > w || m.y < 0 || m.y > h)) {
        ctx.fillStyle = '#ff6b5a';
        ctx.font = `800 ${10 * k}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(t('▼ KHÓI ĐỎ'), m.x, m.y);
      }
    }
  }
  // Đồng đội: khung tròn xanh ngọc và tên. Oanh tạc cơ cần bảo vệ: có thanh máu, chỉ hướng khi ngoài màn hình.
  for (const a of g.allies) {
    const s = project(a.pos, w, h);
    const off = s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h;
    if (a.kind === 'escortee') {
      if (off) {
        edgeArrow(ctx, s, w, h, ALLY, k);
        continue;
      }
      const f = Math.max(0, a.hp / a.maxHp);
      ctx.strokeStyle = a.hitT != null && g.t - a.hitT < 0.3 ? RED : ALLY;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 14 * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(s.x - 20 * k, s.y + 18 * k, 40 * k, 3.5 * k);
      ctx.fillStyle = f > 0.5 ? '#4ade80' : f > 0.25 ? '#facc15' : '#ef4444';
      ctx.fillRect(s.x - 20 * k, s.y + 18 * k, 40 * k * f, 3.5 * k);
      ctx.fillStyle = ALLY;
      ctx.font = `700 ${10 * k}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${t(a.name)} · ${ESCORTEES[a.type]?.name ?? ''}`, s.x, s.y + 32 * k);
      continue;
    }
    if (off) continue;
    ctx.strokeStyle = ALLY;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9 * k, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = ALLY;
    ctx.font = `600 ${10 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(t(a.name), s.x, s.y + 19 * k);
  }
  // Vật phẩm: hình thoi màu theo loại, chỉ hướng ở mép nếu ngoài màn hình.
  for (const it of g.pickups) {
    const s = project(it.pos, w, h);
    const [col, sym] = PICK[it.kind];
    if (it.supply) {
      drawSupply(ctx, g, it, s, w, h, k);
      continue;
    }
    if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) {
      if (Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z) < 2500) edgeArrow(ctx, s, w, h, col, k);
      continue;
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    diamond(ctx, s.x, s.y, 10 * k);
    ctx.fillStyle = col;
    ctx.font = `800 ${9 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(sym, s.x, s.y + 0.5);
  }

  // Tên lửa địch đang bám.
  for (const m of g.missiles) {
    if (!m.enemy) continue;
    const s = project(m.pos, w, h);
    if (s.behind) {
      edgeArrow(ctx, s, w, h, RED, k, true);
      continue;
    }
    ctx.strokeStyle = RED;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 8 * k);
    ctx.lineTo(s.x + 7 * k, s.y + 6 * k);
    ctx.lineTo(s.x - 7 * k, s.y + 6 * k);
    ctx.closePath();
    ctx.stroke();
  }

  drawTopBar(ctx, g, w, k);
  drawObjectives(ctx, g, obj, k);
  drawRadar(ctx, g, w - 62 * k, 108 * k, 50 * k, obj);

  // Mục tiêu chính ngoài màn hình (vẽ sau bảng để không bị che): mũi tên vàng lớn nhấp nháy kèm tên, hướng đồng hồ và khoảng cách.
  const pe = obj.primary;
  if (pe) {
    const s = project(pe.pos, w, h);
    if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) {
      // tên và hướng đồng hồ đã có trong bảng nhiệm vụ: cạnh mũi tên chỉ ghi khoảng cách cho gọn
      const d = Math.hypot(pe.pos.x - p.pos.x, pe.pos.z - p.pos.z);
      ctx.globalAlpha = 0.65 + 0.35 * pulse;
      const at = edgeArrow(ctx, s, w, h, GOLD, k * 1.5, true);
      ctx.globalAlpha = 1;
      edgeLabel(ctx, at, w, h, k, GOLD, `★ ${(d / 1000).toFixed(1)} km`);
    }
  }


  // Cảnh báo.
  const blink = Math.floor(g.t * 4) % 2 === 0;
  const warns = [];
  if (g.warn.samMissile) warns.push(t('TÊN LỬA PHÒNG KHÔNG! BAY THẤP, NẤP SAU NÚI'));
  else if (g.warn.missile) warns.push(t('TÊN LỬA ĐANG BÁM! THẢ MỒI NHIỆT'));
  else if (g.warn.sam) warns.push(t('RADAR PHÒNG KHÔNG KHOÁ! XUỐNG DƯỚI 70 M HOẶC NẤP SAU NÚI'));
  else if (g.warn.locked) warns.push(t('BỊ RADAR KHOÁ! RẼ GẮT ĐỂ THOÁT'));
  if (g.warn.low) warns.push(t('ĐỘ CAO THẤP, KÉO LÊN!'));
  if (g.warn.out) warns.push(t('NGOÀI VÙNG TÁC CHIẾN, ĐANG QUAY VỀ'));
  ctx.textAlign = 'center';
  warns.forEach((txt, i) => {
    if (!blink && i === 0 && (g.warn.missile || g.warn.locked || g.warn.sam)) return;
    ctx.font = `800 ${15 * k}px ${FONT}`;
    ctx.fillStyle = RED;
    ctx.fillText(txt, w / 2, h * 0.24 + i * 22 * k);
  });

  // Thông báo.
  ctx.font = `600 ${13 * k}px ${FONT}`;
  const colors = { bad: 'rgba(185,28,28,0.85)', good: 'rgba(21,128,61,0.85)', warn: 'rgba(194,65,12,0.85)', info: 'rgba(15,23,42,0.75)' };
  g.toasts.forEach((tt, i) => {
    const tw = ctx.measureText(tt.text).width + 26;
    const y = h * 0.34 + warns.length * 22 * k + i * 30 * k;
    ctx.globalAlpha = Math.min(1, (tt.until - g.t) * 3);
    ctx.fillStyle = colors[tt.kind] ?? colors.info;
    ctx.beginPath();
    ctx.roundRect(w / 2 - tw / 2, y - 12 * k, tw, 24 * k, 12 * k);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(t(tt.text, tt.params), w / 2, y);
    ctx.globalAlpha = 1;
  });

  drawRadio(ctx, g, w, h, k);

  // Cần lái ảo.
  if (mode === 'touch' && stick.id != null) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.x0, stick.y0, 60, 0, Math.PI * 2);
    ctx.stroke();
    const dx = Math.max(-60, Math.min(60, stick.x - stick.x0));
    const dy = Math.max(-60, Math.min(60, stick.y - stick.y0));
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(stick.x0 + dx, stick.y0 + dy, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hướng dẫn từng bước (lần chơi đầu): hiện sau 1,2 giây bay cho người chơi kịp nhìn cảnh, giữ tới khi làm được.
  const ht = g.t - g.playT;
  if (hint && ht > 1.2 && !g.cine) {
    ctx.globalAlpha = Math.min(1, (ht - 1.2) * 3);
    const [a, b] = hint.lines.map((x) => (x ? t(x) : ''));
    const tag = hint.ok ? '✓' : hint.total ? t('Hướng dẫn {i}/{n}', { i: hint.step, n: hint.total }) : '';
    ctx.font = `700 ${14 * k}px ${FONT}`;
    const wa = ctx.measureText(a).width;
    ctx.font = `${12 * k}px ${FONT}`;
    const bw = Math.min(w - 28, Math.max(300 * k, wa + 40 * k, ctx.measureText(b).width + 40 * k));
    const bh = (b ? 62 : 44) * k;
    const x0 = w / 2 - bw / 2;
    // thấp dưới tâm (không che mục tiêu ở giữa), ngay trên khung bộ đàm
    const y0 = Math.min(h * 0.66, h - 74 * k - bh);
    const warn = hint.lines[0] === 'Tên lửa địch đang bám!';
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    ctx.strokeStyle = hint.ok ? '#4ade80' : warn ? '#f87171' : 'rgba(250,204,21,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x0, y0, bw, bh, 12 * k);
    ctx.fill();
    ctx.stroke();
    if (tag) {
      ctx.font = `800 ${10 * k}px ${FONT}`;
      const tw = ctx.measureText(tag).width + 14 * k;
      ctx.fillStyle = hint.ok ? '#4ade80' : '#facc15';
      ctx.beginPath();
      ctx.roundRect(w / 2 - tw / 2, y0 - 9 * k, tw, 17 * k, 8 * k);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(tag, w / 2, y0 + 3.5 * k);
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `700 ${14 * k}px ${FONT}`;
    ctx.fillText(a, w / 2, y0 + (b ? 26 : 27) * k, bw - 20 * k);
    if (b) {
      ctx.font = `${12 * k}px ${FONT}`;
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(b, w / 2, y0 + 46 * k, bw - 20 * k);
    }
    ctx.globalAlpha = 1;
  }
}

/** Phụ đề bộ đàm: tên người nói và câu thoại, góc dưới bên trái, chữ hiện dần như đang nói. */
function drawRadio(ctx, g, w, h, k) {
  const r = g.radio;
  if (!r || g.t > r.until) return;
  const age = g.t - r.at;
  const alpha = Math.min(1, age * 5, (r.until - g.t) * 2.5);
  const text = t(r.text);
  const shown = text.slice(0, Math.ceil(age * 45));
  const enemy = ACE_NAMES.includes(r.who);
  ctx.globalAlpha = alpha;
  ctx.font = `600 ${12 * k}px ${FONT}`;
  const tw = Math.min(w * 0.5, Math.max(ctx.measureText(text).width, 120) + 24);
  const x = 14;
  const y = h - 66 * k;
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(8,14,26,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, tw, 44 * k, 8);
  ctx.fill();
  ctx.fillStyle = enemy ? '#f87171' : r.who === 'Chỉ huy' ? '#fde68a' : ALLY; // so khoá gốc (chưa dịch)
  ctx.fillRect(x, y, 3, 44 * k);
  ctx.shadowBlur = 4;
  ctx.textAlign = 'left';
  ctx.font = `800 ${10.5 * k}px ${FONT}`;
  ctx.fillText(`📻 ${t(r.who).toUpperCase()}`, x + 12, y + 13 * k);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = `600 ${12 * k}px ${FONT}`;
  ctx.fillText(shown, x + 12, y + 31 * k, tw - 20);
  ctx.globalAlpha = 1;
}

/** Khung điện ảnh cho cảnh cất/hạ cánh thẳng đứng: hai dải đen, tên máy bay, giai đoạn, độ cao. */
function drawCine(ctx, g, w, h, k) {
  const bar = h * 0.1;
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);
  ctx.shadowBlur = 4;
  const x = 28 * k;
  const y = h - bar - 46 * k;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${17 * k}px ${FONT}`;
  ctx.fillText(g.spec.name, x, y);
  ctx.fillStyle = GOLD;
  ctx.font = `700 ${12 * k}px ${FONT}`;
  ctx.fillText(t(g.cine.kind === 'land' ? 'HẠ CÁNH THẲNG ĐỨNG' : 'CẤT CÁNH THẲNG ĐỨNG'), x, y + 20 * k);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `${11.5 * k}px ${FONT}`;
  const agl = Math.max(0, Math.round(g.player.pos.y - 20));
  ctx.fillText(`${t(g.cine.phase ?? '')} · ${agl} m · ${Math.round(g.player.speed * 3.6)} km/h`, x, y + 38 * k);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `600 ${11 * k}px ${FONT}`;
  ctx.fillText(t('Chạm màn hình để bỏ qua ›'), w - 24 * k, h - bar / 2);
  ctx.textAlign = 'center';
  ctx.font = `600 ${13 * k}px ${FONT}`;
  g.toasts.forEach((tt, i) => {
    ctx.globalAlpha = Math.min(1, (tt.until - g.t) * 3);
    ctx.fillStyle = '#fff';
    ctx.fillText(t(tt.text, tt.params), w / 2, bar + 26 * k + i * 22 * k);
    ctx.globalAlpha = 1;
  });
}

function drawTopBar(ctx, g, w, k) {
  const p = g.player;
  // Máu
  const bw = 150 * k;
  ctx.fillStyle = 'rgba(10,15,30,0.6)';
  ctx.beginPath();
  ctx.roundRect(12, 10, bw + 16, 52 * k, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(20, 18, bw, 8 * k);
  const hp = p.hp / p.maxHp;
  ctx.fillStyle = hp > 0.5 ? '#4ade80' : hp > 0.25 ? '#facc15' : '#ef4444';
  ctx.fillRect(20, 18, bw * hp, 8 * k);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(20, 18 + 12 * k, bw, 4 * k);
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(20, 18 + 12 * k, bw * p.boost, 4 * k);
  ctx.font = `700 ${11 * k}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(g.gunsOnly ? t('Chỉ dùng pháo   Mồi nhiệt ∞') : t('Tên lửa {n}   Mồi nhiệt ∞', { n: p.missiles }), 20, 18 + 28 * k);
  // Máy bay tàng hình vừa mở khoang vũ khí: đang lộ trên radar địch.
  if (p.stealth && p.bayUntil > g.t) {
    ctx.fillStyle = '#fb923c';
    ctx.fillText(t('MỞ KHOANG · LỘ RADAR'), 20, 18 + 42 * k);
  } else if (p.stealth >= 0.5) {
    // Cho người chơi thấy tàng hình đang có tác dụng: bao nhiêu tiêm kích nhắm vào mình đang mất dấu.
    const lost = g.enemies.filter((e) => e.mind && (e.target ?? p) === p && g.t - e.mind.seenAt > 1.5).length;
    ctx.fillStyle = '#86efac';
    ctx.fillText(lost ? t('TÀNG HÌNH · {n} địch mất dấu', { n: lost }) : t('TÀNG HÌNH'), 20, 18 + 42 * k);
  }
  // Nâng cấp đã có (biểu tượng + cấp) và pháo quá tải còn bao lâu.
  const icons = Object.entries(g.perks).filter(([, l]) => l > 0).map(([id, l]) => PERKS[id].icon + (l > 1 ? l : '')).join(' ');
  if (icons) {
    ctx.font = `${11 * k}px ${FONT}`;
    ctx.fillText(icons, 20, 18 + 52 * k);
  }
  if (g.t < p.overUntil) {
    ctx.fillStyle = '#60a5fa';
    ctx.font = `800 ${11 * k}px ${FONT}`;
    ctx.fillText(t('⚡ PHÁO QUÁ TẢI {s}s', { s: Math.ceil(p.overUntil - g.t) }), 20, 18 + (icons ? 68 : 52) * k);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f8fafc';
  ctx.font = `800 ${20 * k}px ${FONT}`;
  ctx.fillText(String(g.score), w / 2, 22 * k);
  ctx.font = `600 ${11 * k}px ${FONT}`;
  ctx.fillStyle = '#cbd5e1';
  const MISSION = { intercept: 'Đánh chặn', ace: 'Át chủ bài', dogfight: 'Không chiến', awacs: 'Săn cảnh báo sớm', carrier: 'Săn tàu sân bay', escort: 'Hộ tống', sead: 'Chế áp phòng không', strike: 'Tấn công mặt đất', cas: 'Yểm trợ mặt đất', salvo: 'Mưa tên lửa', dash: 'Bóng ma tầng cao', holdout: 'Trụ vững', duel: 'Đấu dao găm', convoy: 'Chặn đoàn xe', hunt: 'Săn bệ phóng' };
  const op = g.op;
  const extra = op?.kind === 'escort'
    ? t(' · Oanh tạc cơ {n}/{total}', { n: op.total - op.lost, total: op.total }) + (op.bombed ? t(' · ĐÃ THẢ BOM, VỀ CĂN CỨ') : '')
    : op?.kind === 'cas' && !op.over
      ? t(' · Quân ta trụ vững {n}%', { n: Math.round(op.hold) })
      : op?.kind === 'holdout' && !op.over
        ? t(' · Còn {s} giây', { s: Math.max(0, Math.ceil(op.end - g.t)) })
        : '';
  ctx.fillText(t('Đợt {wave} · {mission} · Còn {n} địch', { wave: g.wave || 1, mission: MISSION[g.mission] ?? '', n: g.enemies.length }) + extra + (g.mod ? t(' · Thử thách ngày: {name}', { name: MODS[g.mod].name }) : ''), w / 2, 42 * k);
  // Thử thách phụ của đợt: tiến độ, đạt (xanh), hỏng (xám).
  const b = g.bonus;
  if (b) {
    const bt = t(b.text);
    let txt = `🎯 ${bt}`;
    if (b.done) txt = `✓ ${bt}`;
    else if (b.failed) txt = `✗ ${bt}`;
    else if (b.id === 'fast') txt += t(' · còn {s}s', { s: Math.max(0, Math.ceil(b.limit - (g.t - b.start))) });
    else if (b.need > 1) txt += ` (${b.n}/${b.need})`;
    ctx.font = `700 ${11 * k}px ${FONT}`;
    ctx.fillStyle = b.done ? '#4ade80' : b.failed ? 'rgba(203,213,225,0.55)' : GOLD;
    ctx.fillText(txt, w / 2, 58 * k);
  }

  // Chuỗi liên hoàn: hệ số nhân và vạch thời gian còn lại.
  if (g.streak.n >= 1 && g.t < g.streak.until) {
    const mult = Math.min(5, g.streak.n + 1);
    const left = (g.streak.until - g.t) / STREAK_WINDOW;
    ctx.fillStyle = GOLD;
    ctx.textAlign = 'left';
    ctx.font = `800 ${20 * k}px ${FONT}`;
    const x = w / 2 + ctx.measureText(String(g.score)).width / 2 + 10 * k;
    ctx.font = `900 ${14 * k}px ${FONT}`;
    ctx.fillText(`x${mult}`, x, 22 * k);
    ctx.fillRect(x, 31 * k, 26 * k * left, 2.5 * k);
  }

  // Máu căn cứ khi có nhiệm vụ đánh chặn hoặc căn cứ đã bị đánh.
  // dưới dòng thử thách phụ (nếu có) để không đè chữ
  let barY = (g.bonus ? 68 : 54) * k;
  const showBase = g.mission === 'intercept' || g.base.hp < g.base.max;
  if (showBase) {
    const bx = w / 2 - 80 * k;
    const by = barY;
    const f = Math.max(0, g.base.hp / g.base.max);
    ctx.fillStyle = 'rgba(10,15,30,0.6)';
    ctx.beginPath();
    ctx.roundRect(bx - 6, by - 4, 160 * k + 12, 22 * k, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(bx, by + 10 * k, 160 * k, 5 * k);
    ctx.fillStyle = f > 0.5 ? '#38bdf8' : f > 0.25 ? '#facc15' : '#ef4444';
    ctx.fillRect(bx, by + 10 * k, 160 * k * f, 5 * k);
    ctx.font = `700 ${10 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(t('Căn cứ {p}%', { p: Math.round(f * 100) }), w / 2, by + 3 * k);
    barY += 26 * k;
  }
  // Thanh máu mục tiêu chính: tàu sân bay, máy bay cảnh báo sớm, át chủ bài.
  const boss = g.enemies.find((e) => e.boss && !e.hidden);
  if (boss) {
    const bx = w / 2 - 80 * k;
    const f = Math.max(0, boss.hp / boss.maxHp);
    ctx.fillStyle = 'rgba(40,25,5,0.6)';
    ctx.beginPath();
    ctx.roundRect(bx - 6, barY - 4, 160 * k + 12, 22 * k, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(bx, barY + 10 * k, 160 * k, 5 * k);
    ctx.fillStyle = GOLD;
    ctx.fillRect(bx, barY + 10 * k, 160 * k * f, 5 * k);
    ctx.font = `700 ${10 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde68a';
    const tag = boss.kind === 'awacs' && boss.state === 'flee' ? t(' · ĐANG THÁO CHẠY') : '';
    ctx.fillText(`${t(boss.ace ? boss.callsign : boss.name)}${tag}`, w / 2, barY + 3 * k);
  }
}

/** Radar xoay theo hướng bay: mũi máy bay luôn chỉ lên trên. */
/**
 * Bảng nhiệm vụ góc trên bên trái (dưới ô máu): ⚔ việc cần đánh, 🛡 thứ cần bảo vệ (✓ khi xong), mẹo ngắn,
 * dòng cuối chỉ hướng mục tiêu chính theo mặt đồng hồ.
 */
function drawObjectives(ctx, g, obj, k) {
  const p = g.player;
  const rows = obj.lines.map((l) => {
    const icon = l.done ? '✓' : l.kind === 'attack' ? '⚔' : l.kind === 'protect' ? '🛡' : '💡';
    const col = l.done ? '#4ade80' : l.kind === 'attack' ? '#fde68a' : l.kind === 'protect' ? '#7dd3fc' : '#cbd5e1';
    return { txt: `${icon} ${t(l.text, l.params ?? undefined)}`, col, tip: l.kind === 'tip', done: l.done };
  });
  if (obj.primary) {
    const { clock, d } = clockTo(p, obj.primary.pos);
    rows.push({ txt: t('➤ {name}: hướng {c} giờ · {dist} km', { name: enemyLabel(obj.primary), c: clock, dist: (d / 1000).toFixed(1) }), col: GOLD, bold: true });
  } else if (obj.ghost) {
    rows.push({ txt: t('➤ {name}: tàng hình, radar chưa bắt được', { name: enemyLabel(obj.ghost) }), col: '#94a3b8', bold: true });
  }
  // Tiếp tế tên lửa: đếm ngược tới lúc thả, rồi chỉ hướng tới kiện hàng (nhấp nháy cho dễ để ý).
  const sup = g.pickups.find((it) => it.supply);
  if (sup) {
    const { clock, d } = clockTo(p, sup.pos);
    rows.push({ txt: t('➤ Tiếp tế tên lửa: hướng {c} giờ · {dist} km', { c: clock, dist: (d / 1000).toFixed(1) }), col: '#fbbf24', bold: true });
  } else if (g.supplyAt != null && !g.over) {
    rows.push({ txt: t('⏳ Tiếp tế tên lửa sẽ thả sau {s} giây', { s: Math.max(1, Math.ceil(g.supplyAt - g.t)) }), col: '#fbbf24' });
  }
  if (!rows.length) return;
  // dòng dài (thường là mẹo) xuống dòng thay vì bị cắt, giữ trong 284 đơn vị
  const maxW = 284 * k;
  const fontOf = (r) => `${r.bold ? 800 : r.tip ? 500 : 700} ${(r.tip ? 9.5 : 10.5) * k}px ${FONT}`;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    ctx.font = fontOf(r);
    if (ctx.measureText(r.txt).width <= maxW) continue;
    const words = r.txt.split(' ');
    let line = '';
    let j = 0;
    while (j < words.length && ctx.measureText(`${line} ${words[j]}`.trim()).width <= maxW) line = `${line} ${words[j++]}`.trim();
    if (!line || j >= words.length) continue;
    rows.splice(i + 1, 0, { ...r, txt: `   ${words.slice(j).join(' ')}` });
    r.txt = line;
  }
  const x = 12;
  // ngay dưới dòng cuối của ô máu (dòng lộ radar, biểu tượng nâng cấp, pháo quá tải có thể có hoặc không)
  const icons = Object.values(g.perks).some((l) => l > 0);
  const over = g.t < p.overUntil;
  let last = p.stealth >= 0.5 || (p.stealth && p.bayUntil > g.t) ? 42 : 28;
  if (icons) last = 52;
  if (over) last = icons ? 68 : 52;
  const y0 = 18 + (last + 22) * k;
  const lh = 15 * k;
  ctx.textAlign = 'left';
  let wMax = 0;
  for (const r of rows) {
    ctx.font = fontOf(r);
    wMax = Math.max(wMax, ctx.measureText(r.txt).width);
  }
  ctx.fillStyle = 'rgba(10,15,30,0.55)';
  ctx.beginPath();
  ctx.roundRect(x, y0 - 10 * k, Math.min(wMax + 16 * k, 300 * k), rows.length * lh + 8 * k, 8);
  ctx.fill();
  rows.forEach((r, i) => {
    ctx.font = fontOf(r);
    ctx.fillStyle = r.col;
    ctx.globalAlpha = r.done ? 0.75 : 1;
    let txt = r.txt;
    // cắt bớt dòng quá dài trên màn hình hẹp
    while (ctx.measureText(txt).width > 284 * k && txt.length > 8) txt = txt.slice(0, -2);
    if (txt !== r.txt) txt = `${txt.trimEnd()}…`;
    ctx.fillText(txt, x + 8 * k, y0 + i * lh);
    ctx.globalAlpha = 1;
  });
}

/** Nhãn cạnh mũi tên mép màn hình, đẩy vào trong để không tràn khỏi màn hình. */
function edgeLabel(ctx, at, w, h, k, col, txt) {
  ctx.font = `800 ${10.5 * k}px ${FONT}`;
  const tw = ctx.measureText(txt).width;
  const x = Math.max(8 + tw / 2, Math.min(w - 8 - tw / 2, at.x - Math.cos(at.a) * 28 * k));
  const y = Math.max(14 * k, Math.min(h - 14 * k, at.y - Math.sin(at.a) * 24 * k));
  ctx.fillStyle = 'rgba(10,15,30,0.6)';
  ctx.beginPath();
  ctx.roundRect(x - tw / 2 - 6, y - 9 * k, tw + 12, 18 * k, 6);
  ctx.fill();
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  ctx.fillText(txt, x, y);
}

function drawRadar(ctx, g, cx, cy, r, obj) {
  const p = g.player;
  const range = 5000;
  ctx.fillStyle = 'rgba(10,25,20,0.6)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,180,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const dot = (x, z, col, size) => {
    const dx = x - p.pos.x;
    const dz = z - p.pos.z;
    // xoay để hướng bay thành "lên trên"
    let rx = dx * c + dz * s;
    let ry = dz * c - dx * s;
    const dd = Math.hypot(rx, ry);
    if (dd > range) {
      rx *= range / dd;
      ry *= range / dd;
    }
    ctx.fillStyle = col;
    ctx.fillRect(cx + (rx / range) * r - size / 2, cy + (ry / range) * r - size / 2, size, size);
  };
  // vùng tác chiến
  ctx.strokeStyle = 'rgba(125,255,180,0.25)';
  ctx.beginPath();
  for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.2) {
    const x = Math.sin(a) * ARENA_R - p.pos.x;
    const z = -Math.cos(a) * ARENA_R - p.pos.z;
    let rx = (x * c + z * s) / range;
    let ry = (z * c - x * s) / range;
    const dd = Math.hypot(rx, ry);
    if (dd > 1) {
      rx /= dd;
      ry /= dd;
    }
    a === 0 ? ctx.moveTo(cx + rx * r, cy + ry * r) : ctx.lineTo(cx + rx * r, cy + ry * r);
  }
  ctx.stroke();
  dot(0, 0, '#38bdf8', 8);
  drawRwr(ctx, g, cx, cy, r);
  const DOT = { bomber: 8, awacs: 8, carrier: 11, destroyer: 8, cruise: 4, command: 8, hangar: 7, depot: 7 };
  // Địch tàng hình chỉ hiện khi đã vào tầm radar (F-22 phải tới rất gần).
  for (const e of g.enemies) {
    if (e.hidden || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > radarRange(e, g)) continue;
    dot(e.pos.x, e.pos.z, enemyColor(e), e.ace ? 8 : DOT[e.kind] ?? 5);
  }
  for (const m of g.missiles) if (m.enemy) dot(m.pos.x, m.pos.z, '#fff', 3);
  for (const a of g.allies) dot(a.pos.x, a.pos.z, ALLY, a.kind === 'escortee' ? 8 : 5);
  if (g.op?.kind === 'cas' && !g.op.over) dot(g.op.fx, g.op.fz, ALLY, 8);
  for (const it of g.pickups) {
    // kiện tiếp tế: chấm to nhấp nháy, kẹp ở mép radar khi ở xa
    if (it.supply) Math.floor(g.t * 4) % 2 === 0 && dot(it.pos.x, it.pos.z, PICK.missile[0], 9);
    else dot(it.pos.x, it.pos.z, PICK[it.kind][0], 4);
  }
  // mục tiêu chính: chấm vàng lớn nhấp nháy (vẫn hiện ở mép khi ngoài tầm radar)
  if (obj?.primary && Math.floor(g.t * 3) % 2 === 0) dot(obj.primary.pos.x, obj.primary.pos.z, GOLD, 10);
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 4, cy + 4);
  ctx.lineTo(cx - 4, cy + 4);
  ctx.fill();
}

/**
 * Máy thu cảnh báo radar (RWR) trên viền radar: mỗi radar địch đang nhắm vào mình là một ký hiệu ở đúng hướng
 * (số hiệu máy bay như "35" cho Su-35, "S" cho tên lửa phòng không). Đang bị khoá: khung thoi đỏ nhấp nháy.
 * Tên lửa đang lao tới: chữ "M" đỏ. Như RWR thật, chỉ cho hướng, không cho khoảng cách.
 */
function drawRwr(ctx, g, cx, cy, r) {
  const p = g.player;
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const blink = Math.floor(g.t * 5) % 2 === 0;
  const at = (pos, rr) => {
    const dx = pos.x - p.pos.x;
    const dz = pos.z - p.pos.z;
    const rx = dx * c + dz * s;
    const ry = dz * c - dx * s;
    const d = Math.hypot(rx, ry) || 1;
    return [cx + (rx / d) * rr, cy + (ry / d) * rr];
  };
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.max(8, r * 0.19)}px ${FONT}`;
  for (const e of g.enemies) {
    if (e.target !== p || !(e.hp > 0) || e.gone || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 9000) continue;
    const [x, y] = at(e.pos, r * 0.8);
    const sym = e.ground ? 'S' : (e.name?.match(/(\d+)/)?.[1] ?? 'U').slice(0, 2);
    const locked = (e.lockT ?? 0) > ENEMY_LOCK.warn;
    ctx.fillStyle = locked ? RED : '#ffe27a';
    ctx.fillText(sym, x, y);
    if (locked && blink) {
      const q = r * 0.17;
      ctx.strokeStyle = RED;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y - q);
      ctx.lineTo(x + q, y);
      ctx.lineTo(x, y + q);
      ctx.lineTo(x - q, y);
      ctx.closePath();
      ctx.stroke();
    }
  }
  for (const m of g.missiles) {
    if (!m.enemy || m.target !== p) continue;
    const [x, y] = at(m.pos, r * 0.62);
    ctx.fillStyle = blink ? RED : '#fff';
    ctx.fillText('M', x, y);
  }
  ctx.restore();
}

function bracket(ctx, x, y, r) {
  const L = r * 0.45;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.moveTo(x + sx * r, y + sy * (r - L));
    ctx.lineTo(x + sx * r, y + sy * r);
    ctx.lineTo(x + sx * (r - L), y + sy * r);
  }
  ctx.stroke();
}

function diamond(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.stroke();
}

/** Mũi tên ở mép màn hình chỉ về phía địch nằm ngoài tầm nhìn. */
function edgeArrow(ctx, s, w, h, col, k, big = false) {
  const cx = w / 2;
  const cy = h / 2;
  let dx = s.x - cx;
  let dy = s.y - cy;
  // Ở sau lưng: mũi tên nằm nửa dưới đúng bên trái/phải, không chạy lên góc trên (chỗ bảng nhiệm vụ).
  if (s.behind) dy = Math.abs(dy) + h * 0.25;
  const a = Math.atan2(dy, dx);
  const rx = w / 2 - 30 * k;
  const ry = h / 2 - 30 * k;
  const t = 1 / Math.max(Math.abs(Math.cos(a)) / rx, Math.abs(Math.sin(a)) / ry);
  const x = cx + Math.cos(a) * t;
  // Mép dưới có hộp radio và nút bấm: không để mũi tên đè lên chữ.
  const y = Math.min(cy + Math.sin(a) * t, h - 84 * k);
  const size = (big ? 13 : 9) * k;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, size * 0.7);
  ctx.lineTo(-size * 0.7, -size * 0.7);
  ctx.fill();
  ctx.restore();
  return { x, y, a };
}


/**
 * Kiện tiếp tế tên lửa: khung vàng lớn nhấp nháy, nhãn và khoảng cách. Ngoài màn hình thì luôn có mũi tên lớn
 * ở mép (không giới hạn tầm như vật phẩm thường) kèm nhãn, để người chơi biết quay về hướng nào.
 */
function drawSupply(ctx, g, it, s, w, h, k) {
  const p = g.player;
  const d = Math.hypot(it.pos.x - p.pos.x, it.pos.y - p.pos.y, it.pos.z - p.pos.z);
  const col = '#fbbf24';
  const blink = 0.6 + 0.4 * Math.sin(g.t * 8);
  const dist = d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(1)} km`;
  ctx.save();
  ctx.globalAlpha = blink;
  ctx.font = `800 ${10 * k}px ${FONT}`;
  ctx.textAlign = 'center';
  if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) {
    const a = edgeArrow(ctx, s, w, h, col, k * 1.4, true);
    // nhãn lùi vào phía trong màn hình so với mũi tên
    const lx = a.x - Math.cos(a.a) * 58 * k;
    const ly = a.y - Math.sin(a.a) * 30 * k;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.fillStyle = col;
    for (const [txt, y] of [[t('TIẾP TẾ'), ly], [dist, ly + 12 * k]]) {
      ctx.strokeText(txt, lx, y);
      ctx.fillText(txt, lx, y);
    }
    ctx.restore();
    return;
  }
  // khung ngắm bốn góc co lại khi tới gần, bên trong là hình thoi
  const r = Math.max(14, Math.min(34, 9000 / Math.max(d, 1))) * k;
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.5;
  const c = r * 0.45;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.beginPath();
    ctx.moveTo(s.x + sx * r, s.y + sy * (r - c));
    ctx.lineTo(s.x + sx * r, s.y + sy * r);
    ctx.lineTo(s.x + sx * (r - c), s.y + sy * r);
    ctx.stroke();
  }
  ctx.lineWidth = 2;
  diamond(ctx, s.x, s.y, 8 * k);
  // một dòng phía trên khung: phía dưới thường là máy bay của người chơi (kiện hàng nằm trên đường bay)
  const label = `${t('TIẾP TẾ +{n} TL', { n: RESUPPLY.n })} · ${dist}`;
  ctx.globalAlpha = 1;
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(label, s.x, s.y - r - 7 * k);
  ctx.fillStyle = col;
  ctx.fillText(label, s.x, s.y - r - 7 * k);
  ctx.restore();
}

/** Tốc độ (trái) và độ cao (phải) cạnh tâm ngắm; kiểu 'box' đóng khung như HUD phương Tây, kèm số Mach. */
function drawReadouts(ctx, p, aim, k, HS) {
  const u = hudUnits(HS, p.speed, p.pos.y);
  ctx.save();
  ctx.font = `700 ${13 * k}px ${FONT}`;
  ctx.fillStyle = HS.color;
  ctx.strokeStyle = HS.color;
  ctx.lineWidth = 1.5;
  const unit = (txt, x, align) => {
    ctx.font = `600 ${8.5 * k}px ${FONT}`;
    ctx.textAlign = align;
    ctx.fillText(txt, x, aim.y + 13 * k);
    ctx.font = `700 ${13 * k}px ${FONT}`;
  };
  const sx = aim.x - 46 * k;
  const ax = aim.x + 46 * k;
  if (HS.frame === 'box') {
    const bw = 44 * k;
    const bh = 17 * k;
    ctx.strokeRect(sx - bw, aim.y - bh / 2, bw, bh);
    ctx.strokeRect(ax, aim.y - bh / 2, bw + 6 * k, bh);
    ctx.textAlign = 'right';
    ctx.fillText(String(u.spd), sx - 4 * k, aim.y);
    ctx.fillText(String(u.alt), ax + bw + 2 * k, aim.y);
    unit(u.spdUnit, sx, 'right');
    unit(u.altUnit, ax + bw + 6 * k, 'right');
  } else {
    ctx.textAlign = 'right';
    ctx.fillText(String(u.spd), sx, aim.y);
    ctx.textAlign = 'left';
    ctx.fillText(String(u.alt), ax, aim.y);
    unit(u.spdUnit, sx, 'right');
    unit(u.altUnit, ax, 'left');
  }
  if (HS.mach) {
    ctx.font = `600 ${9.5 * k}px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`M ${machOf(p.speed, p.pos.y).toFixed(2)}`, sx, aim.y - 17 * k);
  }
  ctx.restore();
}

/**
 * Mưa trên kính buồng lái: giọt nước bị luồng gió thổi tạt từ giữa kính ra mép (bay càng nhanh vệt càng dài).
 * Vị trí giọt sinh từ chỉ số + thời gian nên không cần lưu trạng thái.
 */
function drawCanopyRain(ctx, g, w, h, k) {
  const wet = g.weather?.rain ?? 0;
  if (wet <= 0) return;
  const n = Math.round(40 * wet);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(210,225,240,0.28)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const seed = Math.sin(i * 91.7) * 43758.5;
    const r = seed - Math.floor(seed);
    const life = 0.55 + r * 0.4;
    const ph = ((g.t + r * 7) / life) % 1;
    const a = r * Math.PI * 2 + i;
    const d0 = 0.08 + ph * 0.62;
    const x = w / 2 + Math.cos(a) * d0 * w * 0.55;
    const y = h * 0.45 + Math.sin(a) * d0 * h * 0.6;
    const L = (6 + ph * 22) * k;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * HUD kiểu kính ngắm trong buồng lái: đường chân trời và thang độ cao mũi mỗi 10°, nghiêng theo cánh,
 * kèm số G. Vạch chiếu từ hướng thật trong không gian nên khớp cả khi đầu phi công ngoảnh.
 */
function drawLadder(ctx, g, w, h, k, project, HS) {
  const p = g.player;
  ctx.save();
  ctx.strokeStyle = HS.color;
  ctx.fillStyle = HS.color;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 1.5;
  ctx.font = `600 ${9 * k}px ${FONT}`;
  ctx.textAlign = 'left';
  const D = 2000;
  const at = (yaw, pitch) => project(add(p.pos, scale(forwardOf(yaw, pitch), D)), w, h);
  const c = at(p.yaw, p.pitch);
  for (let deg = -60; deg <= 60; deg += 10) {
    const th = (deg * Math.PI) / 180;
    if (Math.abs(th - p.pitch) > 0.45) continue;
    const half = deg === 0 ? 0.2 : 0.07;
    const a = at(p.yaw - half, th);
    const b = at(p.yaw + half, th);
    if (a.behind || b.behind) continue;
    // chừa chỗ cho tâm ngắm, tốc độ, độ cao
    if (deg && !c.behind && Math.abs((a.y + b.y) / 2 - c.y) < 22 * k) continue;
    const gap = deg === 0 ? 0 : 0.35;
    ctx.setLineDash(deg < 0 ? [6 * k, 4 * k] : []);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + (b.x - a.x) * (0.5 - gap / 2), a.y + (b.y - a.y) * (0.5 - gap / 2));
    ctx.moveTo(a.x + (b.x - a.x) * (0.5 + gap / 2), a.y + (b.y - a.y) * (0.5 + gap / 2));
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    if (deg) ctx.fillText(String(deg), b.x + 4 * k, b.y);
  }
  ctx.setLineDash([]);
  // số G dưới đồng hồ tốc độ
  if (!c.behind) {
    ctx.font = `700 ${11 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = (p.gl ?? 1) > 6 ? '#ffd54a' : HS.color;
    ctx.fillText(`${(p.gl ?? 1).toFixed(1)} G`, c.x, c.y + 34 * k);
  }
  // thước hướng bay trên đỉnh HUD (kính ngắm quang học đời cũ không có): số 2 chữ số = độ / 10, như 09 = 090°
  if (HS.reticle !== 'sight') {
    const hdg = (((p.yaw * 180) / Math.PI) % 360 + 360) % 360;
    const cx = w / 2;
    const y = h * 0.24;
    const span = 34;
    const px = (w * 0.32) / span;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = HS.color;
    ctx.strokeStyle = HS.color;
    ctx.lineWidth = 1.5;
    ctx.font = `600 ${9 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.beginPath();
    for (let d = Math.ceil((hdg - span / 2) / 5) * 5; d <= hdg + span / 2; d += 5) {
      const x = cx + (d - hdg) * px;
      const big = d % 10 === 0;
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - (big ? 7 : 4) * k);
      if (big) ctx.fillText(String((((d % 360) + 360) % 360) / 10).padStart(2, '0'), x, y - 14 * k);
    }
    ctx.moveTo(cx - 5 * k, y + 8 * k);
    ctx.lineTo(cx, y + 2 * k);
    ctx.lineTo(cx + 5 * k, y + 8 * k);
    ctx.stroke();
    ctx.fillText(String(Math.round(hdg) % 360).padStart(3, '0'), cx, y + 16 * k);
  }
  ctx.restore();
}

const SCENE_LABEL = { nearMiss: 'NÉ SÁT NÚT!', missileCam: 'TÊN LỬA ĐANG LAO TỚI MỤC TIÊU', merge: 'GIAO ĐẦU!', kill: 'MỤC TIÊU BỊ HẠ', bombCam: 'BOM ĐANG RƠI', nukeCam: '' };

/**
 * Giới thiệu mục tiêu nhiệm vụ kiểu phim: viền đen trượt vào, khung ngắm góc bám chủ thể, khối tên ở góc trái dưới
 * (dòng nhỏ "MỤC TIÊU NHIỆM VỤ", tên lớn gõ dần từng chữ, gạch vàng mọc dài, dòng phụ mờ dần hiện), gợi ý bỏ qua.
 */
function drawReveal(ctx, g, w, h, k, project) {
  const R = g.reveal;
  const T = (performance.now() - R.start) / 1000;
  const D = 6.2;
  const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
  const inOut = Math.min(ease(T / 0.5), ease((D - T) / 0.45));
  const bar = h * 0.115 * inOut;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);
  // khung ngắm bốn góc quanh chủ thể, thu dần vào rồi đứng yên, chớp nhẹ
  const P = R.target?.pos && project(R.target.pos);
  if (P && !P.behind && T > 0.35) {
    const a = ease((T - 0.35) / 0.6);
    const s = (70 - 28 * a) * k;
    const L = 12 * k;
    ctx.globalAlpha = inOut * (0.75 + 0.25 * Math.sin(T * 9));
    ctx.strokeStyle = R.enemy ? '#ff6b5a' : '#7dffb4';
    ctx.lineWidth = 1.6 * k;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(P.x + sx * s, P.y + sy * (s - L));
      ctx.lineTo(P.x + sx * s, P.y + sy * s);
      ctx.lineTo(P.x + sx * (s - L), P.y + sy * s);
      ctx.stroke();
    }
    ctx.font = `700 ${9 * k}px ${FONT}`;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.textAlign = 'left';
    ctx.fillText(t(R.enemy ? 'MỤC TIÊU' : 'PHE TA'), P.x + s + 6 * k, P.y - s + 5 * k);
    ctx.globalAlpha = 1;
  }
  // khối tên góc trái dưới
  const x0 = w * 0.06;
  const yBase = h - bar - 18 * k;
  const a1 = ease((T - 0.6) / 0.5) * inOut;
  ctx.textAlign = 'left';
  ctx.globalAlpha = a1;
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${9.5 * k}px ${FONT}`;
  ctx.fillText(t(R.enemy ? 'MỤC TIÊU NHIỆM VỤ' : 'NHIỆM VỤ'), x0 + (1 - a1) * -20 * k, yBase - 52 * k);
  const title = t(R.title[0], { ...R.title[1], c: t(R.title[1].c ?? '') });
  const n = Math.floor(Math.max(0, T - 0.8) * 26);
  ctx.globalAlpha = inOut;
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${22 * k}px ${FONT}`;
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 8 * k;
  ctx.fillText(title.slice(0, n), x0, yBase - 30 * k);
  ctx.shadowBlur = 0;
  const lw = Math.min(1, ease((T - 1.1) / 0.8)) * Math.min(w * 0.42, ctx.measureText(title).width + 30 * k);
  ctx.fillStyle = GOLD;
  ctx.fillRect(x0, yBase - 15 * k, lw, 2 * k);
  ctx.globalAlpha = ease((T - 1.7) / 0.6) * inOut;
  ctx.fillStyle = 'rgba(230,236,245,0.92)';
  ctx.font = `600 ${11 * k}px ${FONT}`;
  ctx.fillText(t(R.sub[0], R.sub[1]), x0, yBase - 2 * k);
  // gợi ý bỏ qua
  ctx.globalAlpha = 0.55 * inOut;
  ctx.textAlign = 'right';
  ctx.font = `600 ${9 * k}px ${FONT}`;
  ctx.fillText(t('Chạm để bỏ qua'), w - w * 0.04, h - bar / 2);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** Phân cảnh không chiến: viền đen điện ảnh, tên phân cảnh, thông báo và bộ đàm. */
function drawScene(ctx, g, w, h, k, scene) {
  const bar = h * 0.08;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = GOLD;
  ctx.font = `900 ${15 * k}px ${FONT}`;
  ctx.fillText(t(SCENE_LABEL[scene] ?? ''), w / 2, h - bar / 2);
  ctx.font = `600 ${12 * k}px ${FONT}`;
  g.toasts.slice(-2).forEach((tt, i) => {
    ctx.globalAlpha = Math.min(1, (tt.until - g.t) * 3);
    ctx.fillStyle = '#fff';
    ctx.fillText(t(tt.text, tt.params), w / 2, bar + 20 * k + i * 20 * k);
  });
  ctx.globalAlpha = 1;
}

// ---------- màn hạ cánh ----------

const LAND_HINT = {
  touch: ['Giữ GA + / GA − để chỉnh ga, bấm CÀNG để thả càng', 'Bám đèn: 2 trắng 2 đỏ là đúng góc trượt. Chạm đất xong giảm ga hết là tự phanh'],
  keys: ['Shift tăng ga · F hoặc Ctrl giảm ga · G hoặc Space thả càng', 'Bám đèn: 2 trắng 2 đỏ là đúng góc trượt. Chạm đất xong giảm ga hết là tự phanh'],
};
const CARRIER_HINT = 'Tàu sân bay: không nâng mũi lúc chạm, giữ quả cầu cam ngang vạch xanh để móc sợi cáp số 3';

/**
 * Đồng hồ hạ cánh: vạch đường bay, lệch góc trượt / lệch tâm (như ILS), PAPI hoặc đèn quang học tàu sân bay,
 * tốc độ (xanh khi đúng tốc độ tiếp cận), độ cao trên mặt hạ cánh, tốc độ chìm, ga, càng, khoảng cách.
 */
function drawLanding(ctx, g, w, h, k, project, keys, mode, stick) {
  const L = g.landing;
  const p = g.player;
  const G = guidance(L, p.pos);
  const blink = Math.floor(g.t * 4) % 2 === 0;
  const air = L.phase === 'air';
  const cx = w / 2;
  const cy = h * 0.46;
  const col = GREEN;
  ctx.lineWidth = 2;
  ctx.strokeStyle = col;
  ctx.fillStyle = col;

  // Vạch đường bay: nơi máy bay thật sự đang bay tới (theo véc-tơ vận tốc, kể cả gió và góc tấn), không phải nơi mũi
  // đang chỉ. Mũi ngóc lên còn vạch nằm dưới: đúng như HUD thật khi tiếp cận.
  const vel = air && L.vel ? L.vel : null;
  const vl = vel ? Math.hypot(vel.x, vel.y, vel.z) || 1 : 1;
  const fp = project(add(p.pos, vel ? scale(vel, 600 / vl) : scale(fwdOf(p), 600)), w, h);
  if (!fp.behind) {
    ctx.beginPath();
    ctx.arc(fp.x, fp.y, 7 * k, 0, Math.PI * 2);
    ctx.moveTo(fp.x - 18 * k, fp.y);
    ctx.lineTo(fp.x - 7 * k, fp.y);
    ctx.moveTo(fp.x + 7 * k, fp.y);
    ctx.lineTo(fp.x + 18 * k, fp.y);
    ctx.moveTo(fp.x, fp.y - 7 * k);
    ctx.lineTo(fp.x, fp.y - 13 * k);
    ctx.stroke();
  }
  // Điểm chạm mục tiêu trên mặt đất / boong.
  const aimW = { x: G.S.x + Math.sin(G.S.h) * (G.dist + G.along), y: G.S.y, z: G.S.z - Math.cos(G.S.h) * (G.dist + G.along) };
  const ap = project(aimW, w, h);
  if (air && !ap.behind && G.dist > 60) {
    ctx.strokeStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(ap.x - 10 * k, ap.y);
    ctx.lineTo(ap.x, ap.y + 6 * k);
    ctx.lineTo(ap.x + 10 * k, ap.y);
    ctx.stroke();
  }

  if (air) {
    // Lệch góc trượt (thang dọc bên phải) và lệch tâm (thang ngang bên dưới): hình thoi trôi theo hướng cần bay tới.
    const R = 70 * k;
    const gx = cx + 120 * k;
    // Thang lệch tâm ở sát đáy màn hình để không che máy bay (camera bám đuôi đặt máy bay dưới tâm).
    const ly = h - 34 * k;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(gx, cy + (i * R) / 2, i ? 2.5 : 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + (i * R) / 2, ly, i ? 2.5 : 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(gx - 9 * k, cy - 1, 18 * k, 2);
    ctx.fillRect(cx - 1, ly - 9 * k, 2, 18 * k);
    // Cao hơn góc trượt thì hình thoi nằm dưới (phải xuống), lệch phải thì hình thoi nằm bên trái (phải sang trái).
    const gsY = cy + Math.max(-1, Math.min(1, G.gsDev / 1.0)) * R;
    const locX = cx - Math.max(-1, Math.min(1, G.locDev / 2.5)) * R;
    ctx.fillStyle = '#f0abfc';
    diamond(ctx, gx, gsY, 7 * k);
    ctx.fill();
    diamond(ctx, locX, ly, 7 * k);
    ctx.fill();
    ctx.font = `700 ${9 * k}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(t('GÓC TRƯỢT'), gx, cy - R - 10 * k);
    ctx.fillText(t(L.kind === 'carrier' ? 'TÂM BOONG' : 'TÂM ĐƯỜNG BĂNG'), cx, ly - 16 * k);
  }

  // Tốc độ (trái) và độ cao trên mặt hạ cánh, tốc độ chìm (phải).
  // Tốc độ tiếp cận là tốc độ so với không khí (không trừ tốc độ tàu).
  const vErr = (p.speed - L.vApp) / L.vApp;
  const onSpeed = Math.abs(vErr) < 0.06;
  ctx.font = `800 ${15 * k}px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillStyle = L.stall ? RED : onSpeed ? GREEN : GOLD;
  ctx.fillText(`${Math.round(p.speed * 3.6)} km/h`, cx - 70 * k, cy);
  ctx.font = `700 ${10 * k}px ${FONT}`;
  ctx.fillText(air ? (vErr < -0.06 ? t('▲ CHẬM: TĂNG GA') : vErr > 0.06 ? t('▼ NHANH: GIẢM GA') : t('● ĐÚNG TỐC ĐỘ')) : '', cx - 70 * k, cy + 17 * k);
  // Chỉ báo góc tấn (như đèn chỉ báo cạnh HUD thật): ▽ góc tấn cao = chậm, ● đúng, △ góc tấn thấp = nhanh.
  if (air && L.aoa != null) {
    const a = L.aoa / DEG;
    const on = Math.abs(a - AERO.aoa / DEG) < 1;
    const slow = a > AERO.aoa / DEG;
    ctx.fillStyle = L.stall ? RED : on ? GREEN : GOLD;
    ctx.fillText(`${on ? '●' : slow ? '▽' : '△'} ${t('GÓC TẤN {a}°', { a: a.toFixed(1) })}`, cx - 70 * k, cy + 32 * k);
  }
  ctx.textAlign = 'left';
  ctx.font = `800 ${15 * k}px ${FONT}`;
  ctx.fillStyle = GREEN;
  const agl = Math.max(0, G.height - 1.8);
  ctx.fillText(`${agl < 100 ? agl.toFixed(1) : Math.round(agl)} m`, cx + 140 * k, cy);
  ctx.font = `700 ${11 * k}px ${FONT}`;
  const sink = L.sink;
  const hardSink = sink > (L.kind === 'carrier' ? SINK.hurtCarrier : SINK.hurtRunway);
  ctx.fillStyle = hardSink && agl < 60 ? RED : GREEN;
  ctx.fillText(t('Chìm {v} m/s', { v: sink.toFixed(1) }), cx + 140 * k, cy + 17 * k);

  // PAPI (đường băng) hoặc đèn quang học "quả cầu" (tàu sân bay), giữa trên.
  if (air && G.dist > -50) {
    const top = h * 0.14;
    if (L.kind === 'runway') {
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(8,14,26,0.6)';
      ctx.beginPath();
      ctx.roundRect(cx - 62 * k, top - 14 * k, 124 * k, 40 * k, 8);
      ctx.fill();
      for (let i = 0; i < 4; i++) {
        // Đèn ngoài cùng bên trái trắng trước tiên khi cao dần (như PAPI thật nhìn từ buồng lái).
        const white = i < G.white;
        ctx.fillStyle = white ? '#f8fafc' : '#ef4444';
        ctx.beginPath();
        ctx.arc(cx - 39 * k + i * 26 * k, top, 8 * k, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 4;
      ctx.font = `700 ${9 * k}px ${FONT}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText(G.white > 2 ? t('CAO') : G.white < 2 ? t('THẤP') : t('ĐÚNG GÓC TRƯỢT'), cx, top + 18 * k);
    } else {
      // Ống kính Fresnel: hai dải đèn xanh ngang, quả cầu cam lên xuống theo độ lệch góc trượt.
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(8,14,26,0.6)';
      ctx.beginPath();
      ctx.roundRect(cx - 70 * k, top - 34 * k, 140 * k, 74 * k, 8);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) ctx.fillRect(cx + sx * (24 + i * 10) * k - 3 * k, top - 2 * k, 6 * k, 4 * k);
      const dev = Math.max(-1.3, Math.min(1.3, G.gsDev / 0.75));
      const low = dev < -0.9;
      ctx.fillStyle = low ? '#ef4444' : '#fb923c';
      ctx.beginPath();
      ctx.arc(cx, top - dev * 20 * k, 8 * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 4;
      ctx.font = `700 ${9 * k}px ${FONT}`;
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText(Math.abs(dev) < 0.25 ? t('GIỮA QUẢ CẦU') : dev > 0 ? t('CAO') : low ? t('RẤT THẤP!') : t('THẤP'), cx, top + 32 * k);
    }
  }

  // Bảng dưới: ga, càng, khoảng cách, lượt.
  const by = h - 74 * k;
  const bx = 18 * k;
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(8,14,26,0.65)';
  ctx.beginPath();
  ctx.roundRect(bx, by - 8 * k, 168 * k, 70 * k, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(bx + 12 * k, by, 14 * k, 54 * k);
  ctx.fillStyle = p.thr > 0.85 ? GOLD : GREEN;
  ctx.fillRect(bx + 12 * k, by + 54 * k * (1 - p.thr), 14 * k, 54 * k * p.thr);
  // Lực đẩy thật (vạch trắng) đuổi theo cần ga chậm vài giây: động cơ phản lực cần thời gian tăng tốc.
  if (L.thrust != null) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(bx + 8 * k, by + 54 * k * (1 - L.thrust) - 1, 22 * k, 2);
  }
  ctx.shadowBlur = 4;
  ctx.textAlign = 'left';
  ctx.font = `800 ${11 * k}px ${FONT}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(t('GA {p}%', { p: Math.round(p.thr * 100) }), bx + 34 * k, by + 6 * k);
  const gearTxt = p.gear >= 0.99 ? (L.kind === 'carrier' ? t('CÀNG + MÓC: ĐÃ THẢ') : t('CÀNG: ĐÃ THẢ')) : p.gear > 0.01 ? t('CÀNG: ĐANG CHUYỂN') : t('CÀNG: ĐANG THU');
  const needGear = p.gear < 0.99 && G.dist < 2500 && air;
  // Lăn trên đường băng: dòng càng đổi thành trạng thái dù hãm (máy bay có dù).
  const C = L.chute;
  const chuteTxt = !g.spec.chute || L.kind !== 'runway' || air ? null : !C ? t('DÙ HÃM: SẴN SÀNG') : C.state === 'open' ? t('DÙ HÃM: ĐÃ BUNG') : C.state === 'torn' ? t('DÙ HÃM: RÁCH') : t('DÙ HÃM: ĐÃ CẮT');
  ctx.fillStyle = p.gear >= 0.99 ? GREEN : needGear ? (blink ? RED : '#fff') : GOLD;
  if (chuteTxt) ctx.fillStyle = C?.state === 'torn' ? RED : C ? GREEN : GOLD;
  ctx.fillText(chuteTxt ?? gearTxt, bx + 34 * k, by + 24 * k);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 ${10.5 * k}px ${FONT}`;
  const km = Math.max(0, G.dist) / 1000;
  ctx.fillText(t('Còn {d} km · Lượt {n}/3', { d: km.toFixed(1), n: L.tries }), bx + 34 * k, by + 42 * k);

  // Cảnh báo.
  const warns = [];
  if (L.stall && air) warns.push(t('THẤT TỐC! TĂNG GA, HẠ MŨI'));
  else if (air && vErr > 0.25) warns.push(t('QUÁ NHANH!'));
  if (needGear && G.dist < 1500) warns.push(t('THẢ CÀNG!'));
  if (air && hardSink && agl < 40) warns.push(t('CHÌM QUÁ NHANH, KÉO LÊN!'));
  if (L.phase === 'roll' && !L.braking) warns.push(t('GIẢM GA HẾT ĐỂ PHANH'));
  else if (L.phase === 'roll' && p.pitch > 1 * DEG && p.speed > L.vApp * 0.5) warns.push(t('HẠ MŨI ĐỂ PHANH ĂN HƠN'));
  if (L.phase === 'bolter' && p.thr < 0.95) warns.push(t('TĂNG GA HẾT!'));
  if (L.phase === 'roll' && chuteTxt && !C && p.speed > L.vApp * 0.4) warns.push(t(keys ? 'BẤM G ĐỂ BUNG DÙ HÃM' : 'BẤM DÙ HÃM ĐỂ BUNG DÙ'));
  ctx.textAlign = 'center';
  warns.forEach((txt, i) => {
    if (!blink && i === 0) return;
    ctx.font = `800 ${15 * k}px ${FONT}`;
    ctx.fillStyle = RED;
    ctx.fillText(txt, cx, h * 0.27 + i * 22 * k);
  });

  // Thông báo.
  ctx.font = `600 ${13 * k}px ${FONT}`;
  const colors = { bad: 'rgba(185,28,28,0.85)', good: 'rgba(21,128,61,0.85)', warn: 'rgba(194,65,12,0.85)', info: 'rgba(15,23,42,0.75)' };
  g.toasts.forEach((tt, i) => {
    const text = t(tt.text, tt.params);
    const tw = ctx.measureText(text).width + 26;
    const y = h * 0.36 + warns.length * 22 * k + i * 30 * k;
    ctx.globalAlpha = Math.min(1, (tt.until - g.t) * 3);
    ctx.fillStyle = colors[tt.kind] ?? colors.info;
    ctx.beginPath();
    ctx.roundRect(cx - tw / 2, y - 12 * k, tw, 24 * k, 12 * k);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(text, cx, y);
    ctx.globalAlpha = 1;
  });

  // Kết quả: xếp loại lớn, điểm, chi tiết.
  if (L.phase === 'done' && L.result) {
    const r = L.result;
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(8,14,26,0.78)';
    ctx.beginPath();
    ctx.roundRect(cx - 160 * k, h * 0.5, 320 * k, 104 * k, 14);
    ctx.fill();
    ctx.shadowBlur = 4;
    ctx.fillStyle = r.grade === 'XUẤT SẮC' ? GOLD : r.grade === 'NGUY HIỂM' ? '#fca5a5' : GREEN;
    ctx.font = `900 ${24 * k}px ${FONT}`;
    ctx.fillText(t(r.grade), cx, h * 0.5 + 26 * k);
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${14 * k}px ${FONT}`;
    ctx.fillText(`+${r.points}`, cx, h * 0.5 + 52 * k);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `600 ${11 * k}px ${FONT}`;
    const where = r.kind === 'carrier' ? t('Móc cáp số {n}', { n: r.wire }) : t('Chạm cách ngưỡng {d} m', { d: Math.round(r.along) });
    ctx.fillText(`${where} · ${t('chìm {v} m/s', { v: (r.sink ?? 0).toFixed(1) })} · ${t('lệch tâm {c} m', { c: Math.abs(r.cross ?? 0).toFixed(1) })}`, cx, h * 0.5 + 78 * k);
  }

  // Cần lái ảo.
  if (mode === 'touch' && stick.id != null) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(stick.x0, stick.y0, 60, 0, Math.PI * 2);
    ctx.stroke();
    const dx = Math.max(-60, Math.min(60, stick.x - stick.x0));
    const dy = Math.max(-60, Math.min(60, stick.y - stick.y0));
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(stick.x0 + dx, stick.y0 + dy, 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gợi ý điều khiển trong vài giây đầu mỗi lượt tiếp cận.
  const ht = g.t - g.playT;
  if (ht < 7 && air) {
    const hint = LAND_HINT[keys ? 'keys' : 'touch'];
    const second = L.kind === 'carrier' ? CARRIER_HINT : hint[1];
    // Góc trên bên trái (màn hạ cánh không có thanh máu / radar ở đó).
    const bw = Math.min(w * 0.38, 420 * k);
    const x0 = 14 * k;
    const y0 = 14 * k;
    ctx.globalAlpha = Math.min(1, (7 - ht) / 1.5);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.beginPath();
    ctx.roundRect(x0, y0, bw, 50 * k, 10 * k);
    ctx.fill();
    ctx.shadowBlur = 4;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.font = `700 ${11.5 * k}px ${FONT}`;
    ctx.fillText(t(hint[0]), x0 + 10 * k, y0 + 17 * k, bw - 20 * k);
    ctx.font = `${10 * k}px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(t(second), x0 + 10 * k, y0 + 35 * k, bw - 20 * k);
    ctx.globalAlpha = 1;
  }
}

/** Thẻ tên nhiệm vụ: viền đen trên dưới trượt vào, chữ hiện dần ở góc dưới trái rồi mờ đi. */
function drawIntro(ctx, g, w, h, k) {
  const tt = g.t - g.playT;
  const bars = Math.min(1, tt * 3, (INTRO_S - tt) * 2.5);
  const bh = h * 0.12 * bars;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, bh);
  ctx.fillRect(0, h - bh, w, bh);
  const a = Math.max(0, Math.min(1, (tt - 0.5) * 2, (INTRO_S - 0.4 - tt) * 2));
  if (a <= 0) return;
  const m = g.story.m;
  const x = w * 0.07;
  const y = h * 0.66;
  ctx.globalAlpha = a;
  ctx.textAlign = 'left';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = GOLD;
  ctx.font = `800 ${12 * k}px ${FONT}`;
  ctx.fillText(t('NHIỆM VỤ {n}', { n: MISSIONS.indexOf(m) + 1 }), x, y);
  ctx.fillRect(x, y + 8 * k, Math.min(w * 0.3, 160 * k) * Math.min(1, (tt - 0.5) * 1.5), 2 * k);
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${30 * k}px ${FONT}`;
  ctx.fillText(t(m.name).toUpperCase(), x, y + 42 * k, w * 0.86);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 ${13 * k}px ${FONT}`;
  ctx.fillText(t(m.place), x, y + 64 * k, w * 0.86);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

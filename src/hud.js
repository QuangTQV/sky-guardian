// HUD vẽ trên lớp canvas 2D phủ lên cảnh 3D, theo px CSS (w × h), kiểu kính ngắm trên buồng lái.

import { ACE_NAMES, ARENA_R, MODS, PERKS, STREAK_WINDOW, fwdOf, radarRange } from './game.js';
import { add, forwardOf, scale } from './math.js';
import { MANEUVERS } from './maneuvers.js';
import { t } from './i18n.js';

const GREEN = '#7dffb4';
const RED = '#ff4d4d';
const GOLD = '#ffd54a';
const ALLY = '#5eead4';
const PICK = { repair: ['#4ade80', '+'], missile: ['#fbbf24', 'TL'], overdrive: ['#60a5fa', '⚡'] };
const enemyColor = (e) => (e.boss ? GOLD : e.kind === 'drone' || e.kind === 'cruise' ? '#ffb24d' : RED);
const LABEL = { drone: 'UAV', bomber: 'OANH TẠC', awacs: '★ CẢNH BÁO SỚM', carrier: '★ TÀU SÂN BAY', destroyer: 'KHU TRỤC', cruise: 'TL HÀNH TRÌNH' };
const enemyLabel = (e) => (e.ace ? `★ ${t(e.callsign)}` : LABEL[e.kind] ? t(LABEL[e.kind]) : e.name.split(' ')[0]);
/** Độ lớn khung đánh dấu theo cỡ mục tiêu. */
const MARK = { bomber: 16000, awacs: 20000, carrier: 60000, destroyer: 35000, cruise: 5000 };
const FONT = 'system-ui, -apple-system, sans-serif';

export function drawHud(ctx, g, { w, h, project, stick, mode, hint, view, scene }) {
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
  if (scene) return drawScene(ctx, g, w, h, k, scene);
  drawGForce(ctx, p.gl ?? 1, w, h);
  if (view === 'cockpit') drawLadder(ctx, g, w, h, k, project);

  // Tâm ngắm: nơi mũi máy bay chỉ tới ở cự ly 600 m.
  const aim = project(add(p.pos, scale(fwdOf(p), 600)), w, h);
  ctx.strokeStyle = p.firing ? '#ffe27a' : GREEN;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(aim.x, aim.y, 16 * k, 0, Math.PI * 2);
  ctx.moveTo(aim.x - 26 * k, aim.y);
  ctx.lineTo(aim.x - 18 * k, aim.y);
  ctx.moveTo(aim.x + 18 * k, aim.y);
  ctx.lineTo(aim.x + 26 * k, aim.y);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fillRect(aim.x - 1.5, aim.y - 1.5, 3, 3);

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

  // Tốc độ và độ cao hai bên tâm ngắm.
  ctx.font = `700 ${13 * k}px ${FONT}`;
  ctx.fillStyle = GREEN;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(p.speed * 3.6)} km/h`, aim.x - 46 * k, aim.y);
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(p.pos.y)} m`, aim.x + 46 * k, aim.y);

  // Đánh dấu địch.
  const v = fwdOf(p);
  for (const e of g.enemies) {
    const s = project(e.pos, w, h);
    const d = Math.hypot(e.pos.x - p.pos.x, e.pos.y - p.pos.y, e.pos.z - p.pos.z);
    const on = !s.behind && s.x > 0 && s.x < w && s.y > 0 && s.y < h;
    const lockT = p.lock.target === e;
    const col = enemyColor(e);
    if (!on) {
      edgeArrow(ctx, s, w, h, col, k);
      continue;
    }
    const r = Math.max(10 * k, Math.min((e.ship ? 70 : 40) * k, (MARK[e.kind] ?? 9000) / d));
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    bracket(ctx, s.x, s.y, r);
    ctx.font = `600 ${10.5 * k}px ${FONT}`;
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    if (e.ace) ctx.font = `800 ${11.5 * k}px ${FONT}`;
    ctx.fillText(`${enemyLabel(e)} ${(d / 1000).toFixed(1)} km`, s.x, s.y + r + 10 * k);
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
        ctx.fillText(t('KHOÁ'), s.x, s.y - r - 14 * k);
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
  // Đồng đội: khung tròn xanh ngọc và tên.
  for (const a of g.allies) {
    const s = project(a.pos, w, h);
    if (s.behind || s.x < 0 || s.x > w || s.y < 0 || s.y > h) continue;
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
  drawRadar(ctx, g, w - 62 * k, 108 * k, 50 * k);

  // Cảnh báo.
  const blink = Math.floor(g.t * 4) % 2 === 0;
  const warns = [];
  if (g.warn.missile) warns.push(t('TÊN LỬA ĐANG BÁM! THẢ MỒI NHIỆT'));
  else if (g.warn.locked) warns.push(t('BỊ RADAR KHOÁ! RẼ GẮT ĐỂ THOÁT'));
  if (g.warn.low) warns.push(t('ĐỘ CAO THẤP, KÉO LÊN!'));
  if (g.warn.out) warns.push(t('NGOÀI VÙNG TÁC CHIẾN, ĐANG QUAY VỀ'));
  ctx.textAlign = 'center';
  warns.forEach((txt, i) => {
    if (!blink && i === 0 && (g.warn.missile || g.warn.locked)) return;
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

  const ht = g.t - g.playT;
  if (hint && ht < 6) {
    ctx.globalAlpha = Math.min(1, (6 - ht) / 1.5);
    ctx.fillStyle = 'rgba(15,23,42,0.8)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - 190 * k, h * 0.62, 380 * k, 58 * k, 12 * k);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `700 ${14 * k}px ${FONT}`;
    ctx.fillText(t(hint[0]), w / 2, h * 0.62 + 20 * k);
    ctx.font = `${12 * k}px ${FONT}`;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(t(hint[1]), w / 2, h * 0.62 + 40 * k);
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
  ctx.fillText(t('Tên lửa {n}   Mồi nhiệt ∞', { n: p.missiles }), 20, 18 + 28 * k);
  // Máy bay tàng hình vừa mở khoang vũ khí: đang lộ trên radar địch.
  if (p.stealth && p.bayUntil > g.t) {
    ctx.fillStyle = '#fb923c';
    ctx.fillText(t('MỞ KHOANG · LỘ RADAR'), 20, 18 + 42 * k);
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
  const MISSION = { intercept: 'Đánh chặn', ace: 'Át chủ bài', dogfight: 'Không chiến', awacs: 'Săn cảnh báo sớm', carrier: 'Săn tàu sân bay' };
  ctx.fillText(t('Đợt {wave} · {mission} · Còn {n} địch', { wave: g.wave || 1, mission: MISSION[g.mission] ?? '', n: g.enemies.length }) + (g.mod ? t(' · Thử thách ngày: {name}', { name: MODS[g.mod].name }) : ''), w / 2, 42 * k);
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
  let barY = 54 * k;
  const showBase = g.mission === 'intercept' || g.base.hp < g.base.max;
  if (showBase) {
    const bx = w / 2 - 80 * k;
    const by = 54 * k;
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
  const boss = g.enemies.find((e) => e.boss);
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
function drawRadar(ctx, g, cx, cy, r) {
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
  const DOT = { bomber: 8, awacs: 8, carrier: 11, destroyer: 8, cruise: 4 };
  // Địch tàng hình chỉ hiện khi đã vào tầm radar (F-22 phải tới rất gần).
  for (const e of g.enemies) {
    if (Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > radarRange(e, g)) continue;
    dot(e.pos.x, e.pos.z, enemyColor(e), e.ace ? 8 : DOT[e.kind] ?? 5);
  }
  for (const m of g.missiles) if (m.enemy) dot(m.pos.x, m.pos.z, '#fff', 3);
  for (const a of g.allies) dot(a.pos.x, a.pos.z, ALLY, 5);
  for (const it of g.pickups) dot(it.pos.x, it.pos.z, PICK[it.kind][0], 4);
  ctx.fillStyle = GREEN;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 4, cy + 4);
  ctx.lineTo(cx - 4, cy + 4);
  ctx.fill();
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
  if (s.behind && Math.hypot(dx, dy) < 1) dy = 1;
  const a = Math.atan2(dy, dx);
  const rx = w / 2 - 30 * k;
  const ry = h / 2 - 30 * k;
  const t = 1 / Math.max(Math.abs(Math.cos(a)) / rx, Math.abs(Math.sin(a)) / ry);
  const x = cx + Math.cos(a) * t;
  const y = cy + Math.sin(a) * t;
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
}


/** Kéo G lớn: mép màn hình tối dần (thiếu máu lên não), bắt đầu từ khoảng 5 G. */
function drawGForce(ctx, gl, w, h) {
  const a = Math.min(0.8, (gl - 5) / 4.5);
  if (a <= 0) return;
  const v = ctx.createRadialGradient(w / 2, h / 2, h * (0.55 - a * 0.25), w / 2, h / 2, Math.hypot(w, h) * 0.55);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/**
 * HUD kiểu kính ngắm trong buồng lái: đường chân trời và thang độ cao mũi mỗi 10°, nghiêng theo cánh,
 * kèm số G. Vạch chiếu từ hướng thật trong không gian nên khớp cả khi đầu phi công ngoảnh.
 */
function drawLadder(ctx, g, w, h, k, project) {
  const p = g.player;
  ctx.save();
  ctx.strokeStyle = 'rgba(125,255,180,0.75)';
  ctx.fillStyle = 'rgba(125,255,180,0.85)';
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
    ctx.fillStyle = (p.gl ?? 1) > 6 ? '#ffd54a' : 'rgba(125,255,180,0.85)';
    ctx.fillText(`${(p.gl ?? 1).toFixed(1)} G`, c.x, c.y + 34 * k);
  }
  ctx.restore();
}

const SCENE_LABEL = { nearMiss: 'NÉ SÁT NÚT!', missileCam: 'TÊN LỬA ĐANG LAO TỚI MỤC TIÊU', merge: 'GIAO ĐẦU!', kill: 'MỤC TIÊU BỊ HẠ' };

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

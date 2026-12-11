// Nhiệm vụ của đợt đang chơi, viết thành việc cụ thể: cần đánh gì, cần bảo vệ gì, kèm tiến độ và một mẹo ngắn;
// chọn mục tiêu chính để HUD đánh dấu nổi bật và chỉ hướng. Hàm thuần (không vẽ), chữ đi qua t() ở hud.js.

/** Căn cứ phe ta (đảo ở gốc toạ độ). */
export const BASE_POS = { x: 0, y: 40, z: 0 };

import { HUNT, dashEta } from './ops.js';

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const nearest = (list, from) => list.reduce((b, e) => (!b || dist2(e.pos, from) < dist2(b.pos, from) ? e : b), null);

/**
 * Trả về { lines, primary, protect }:
 * lines: [{ kind: 'attack' | 'protect' | 'tip', text, params, done }]
 * primary: địch cần đánh trước tiên (để đánh dấu "MỤC TIÊU"), hoặc null
 * protect: [{ pos, label, f }] thứ cần bảo vệ (căn cứ, đầu cầu quân ta); oanh tạc cơ phe ta HUD tự vẽ
 */
export function objectives(g) {
  const p = g.player;
  const live = g.enemies.filter((e) => e.hp > 0 && !e.gone && !e.hidden);
  const all = g.enemies.filter((e) => e.hp > 0 && !e.gone);
  const of = (...kinds) => live.filter((e) => kinds.includes(e.kind));
  const lines = [];
  const protect = [];
  const attack = (text, params, done = false) => lines.push({ kind: 'attack', text, params, done });
  const guard = (text, params) => lines.push({ kind: 'protect', text, params });
  const tip = (text, params) => lines.push({ kind: 'tip', text, params });
  const baseF = Math.max(0, g.base.hp / g.base.max);
  const op = g.op;
  let primary = null;
  // Giữa hai đợt (địch chưa tới): đừng báo "còn 0" như thể đã xong việc.
  if (g.nextWaveAt != null && !live.length) {
    tip('Đợt mới sắp tới · bay thử cho quen tay');
    if (baseF < 0.999) protect.push({ pos: BASE_POS, label: 'CĂN CỨ', f: baseF });
    return { lines, primary, protect };
  }

  switch (g.mission) {
    case 'intercept': {
      const bombers = of('bomber');
      attack('Chặn oanh tạc cơ trước khi tới căn cứ · còn {n}', { n: bombers.length }, !bombers.length);
      guard('Bảo vệ căn cứ · {p}%', { p: Math.round(baseF * 100) });
      tip('Mỗi oanh tạc cơ lọt tới căn cứ làm căn cứ mất 34% máu');
      primary = nearest(bombers, BASE_POS) ?? nearest(live, p.pos);
      break;
    }
    case 'escort': {
      const ours = g.allies.filter((a) => a.kind === 'escortee');
      guard(op?.bombed ? 'Hộ tống oanh tạc cơ phe ta về căn cứ · còn {n}/{total}' : 'Hộ tống oanh tạc cơ phe ta tới đảo địch · còn {n}/{total}', { n: ours.length, total: op?.total ?? ours.length });
      attack('Hạ tiêm kích địch lao vào oanh tạc cơ · còn {n}', { n: live.length }, !live.length);
      tip('Địch ưu tiên đánh oanh tạc cơ: bay sát bên cạnh chúng');
      const near = (e) => Math.min(...ours.map((a) => dist2(e.pos, a.pos)), Infinity);
      primary = live.reduce((b, e) => (!b || near(e) < near(b) ? e : b), null);
      break;
    }
    case 'sead': {
      const radar = of('radar');
      const sams = of('sam');
      attack('Phá radar cảnh giới', null, !radar.length);
      attack('Phá bệ tên lửa phòng không · còn {n}', { n: sams.length }, !sams.length);
      tip('Bay dưới 70 m hoặc nấp sau núi để radar mất dấu');
      primary = radar[0] ?? nearest(sams, p.pos) ?? nearest(of('aaa'), p.pos) ?? nearest(live, p.pos);
      break;
    }
    case 'awacs': {
      const aw = of('awacs');
      attack('Bắn hạ máy bay cảnh báo sớm trước khi nó thoát', null, !aw.length);
      tip('Nó tháo chạy khi thấy bạn: giữ tăng tốc để đuổi kịp');
      primary = aw[0] ?? nearest(live, p.pos);
      break;
    }
    case 'strike': {
      const cmd = of('command');
      const rest = of('depot', 'hangar');
      attack('Phá sở chỉ huy (mục tiêu chính)', null, !cmd.length);
      attack('Phá kho nhiên liệu và nhà chứa máy bay · còn {n}', { n: rest.length }, !rest.length);
      tip('Khoá mục tiêu mặt đất rồi phóng tên lửa, pháo yếu với bê tông');
      primary = cmd[0] ?? nearest(rest, p.pos) ?? nearest(live, p.pos);
      break;
    }
    case 'cas': {
      const armor = of('tank', 'arty');
      if (op?.kind === 'cas' && !op.over) {
        const front = { x: op.fx, z: op.fz };
        guard('Giữ đầu cầu quân ta · trụ vững {p}%', { p: Math.round(op.hold) });
        protect.push({ pos: { x: op.fx, y: op.fy + 6, z: op.fz }, label: 'QUÂN TA', f: op.hold / 100 });
        primary = nearest(of('tank'), front) ?? nearest(of('arty'), front);
      }
      attack('Diệt xe tăng và pháo tự hành · còn {n}', { n: armor.length }, !armor.length);
      tip('Khói đỏ đánh dấu xe tăng dẫn đầu');
      primary ??= nearest(armor, p.pos) ?? nearest(live, p.pos);
      break;
    }
    case 'ace': {
      const ace = live.find((e) => e.ace);
      attack('Bắn hạ át chủ bài "{name}"', { name: ace?.callsign ?? '' }, !ace);
      tip('Át chủ bài né giỏi: chờ KHOÁ rồi mới phóng, thả mồi nhiệt sớm');
      primary = ace ?? nearest(live, p.pos);
      break;
    }
    case 'carrier': {
      const cv = of('carrier');
      const dd = of('destroyer');
      attack('Đánh chìm tàu sân bay', null, !cv.length);
      attack('Đánh chìm khu trục hạm · còn {n}', { n: dd.length }, !dd.length);
      tip('Dùng tên lửa (pháo gần như không xuyên vỏ tàu); bay sát mặt biển để tránh tên lửa');
      primary = cv[0] ?? nearest(dd, p.pos) ?? nearest(live, p.pos);
      break;
    }
    case 'salvo': {
      const cm = of('cruise');
      attack('Bắn hạ tên lửa hành trình · đang bay {n} · còn {k} loạt', { n: cm.length, k: Math.max(0, op?.left ?? 0) }, !cm.length && !(op?.left > 0));
      guard('Bảo vệ căn cứ · {p}%', { p: Math.round(baseF * 100) });
      tip('Tên lửa bay sát mặt sóng: hạ thấp, dùng pháo cho nhanh, chặn quả gần căn cứ nhất trước');
      primary = nearest(cm, BASE_POS) ?? nearest(live, p.pos);
      break;
    }
    case 'dash': {
      const r = live.find((e) => e.dash);
      attack('Hạ máy bay trinh sát trước khi nó thoát · còn {n} chiếc', { n: (op?.left ?? 0) + (r ? 1 : 0) }, !r && !(op?.left > 0));
      if (r) tip('Nó nhanh hơn bạn: bay chặn đầu, phóng trực diện · thoát sau {s} giây', { s: dashEta(r) });
      else tip('Chiếc tiếp theo sắp vượt biên giới: lấy độ cao, chờ ở giữa vùng trời');
      primary = r ?? nearest(live, p.pos);
      break;
    }
    case 'holdout': {
      const left = op?.kind === 'holdout' ? Math.max(0, Math.ceil(op.end - g.t)) : 0;
      guard('Trụ vững thêm {s} giây', { s: left });
      attack('Hạ máy bay địch · đang có {n}', { n: live.length }, false);
      tip('Ưu tiên oanh tạc cơ: chúng nhắm thẳng vào căn cứ');
      primary = nearest(of('bomber'), BASE_POS) ?? nearest(live, p.pos);
      break;
    }
    case 'duel': {
      const ace = live.find((e) => e.ace);
      attack('Hạ "{name}" chỉ bằng pháo', { name: ace?.callsign ?? '' }, !ace);
      tip('Không ai có tên lửa: giữ tốc độ quanh tốc độ rẽ tốt nhất, đừng để hắn vào sau đuôi');
      primary = ace ?? nearest(live, p.pos);
      break;
    }
    case 'convoy': {
      const cv = of('truck', 'tank').filter((e) => e.convoy);
      attack('Diệt đoàn xe trước khi tới cảng · còn {n} xe', { n: cv.length }, !cv.length);
      if (op?.kind === 'convoy') guard('Xe lọt tới cảng: {n}/{a} (quá {a} là thất bại)', { n: op.escaped, a: op.allow });
      tip('Khung MỤC TIÊU là xe gần cảng nhất · pháo đủ xuyên xe tải');
      // xe gần cảng nhất (đi xa nhất trên tuyến) là mối nguy lớn nhất
      const dest = op?.dest ?? p.pos;
      primary = cv.reduce((b, e) => (!b || e.wp > b.wp || (e.wp === b.wp && dist2(e.pos, dest) < dist2(b.pos, dest)) ? e : b), null) ?? nearest(live, p.pos);
      break;
    }
    case 'hunt': {
      const tels = all.filter((e) => e.kind === 'tel');
      const seen = tels.filter((e) => !e.hidden);
      attack('Săn bệ phóng tên lửa đạn đạo · còn {n} (đang lộ {m})', { n: tels.length, m: seen.length }, !tels.length);
      guard('Bảo vệ căn cứ · {p}%', { p: Math.round(baseF * 100) });
      const inbound = op?.kind === 'hunt' ? op.inbound : [];
      if (inbound.length) tip('Tên lửa đạn đạo đang bay tới: trúng căn cứ sau {s} giây', { s: Math.max(0, Math.ceil(inbound[0] - g.t)) });
      else tip('Bệ phóng ẩn mình, chỉ lộ khi dựng tên lửa. Bay dưới {h} m quét các đảo để tìm sớm', { h: HUNT.spotAgl });
      primary = nearest(seen.filter((e) => e.phase === 'erect'), p.pos) ?? nearest(seen, p.pos) ?? nearest(live, p.pos);
      break;
    }
    default: {
      attack('Bắn hạ máy bay địch · còn {n}', { n: live.length }, !live.length);
      tip('Giữ địch trong vòng ngắm: pháo tự bắn, đợi KHOÁ rồi phóng tên lửa');
      primary = nearest(live, p.pos);
    }
  }
  // Căn cứ luôn cần bảo vệ khi đang bị đánh (tên lửa hành trình, oanh tạc cơ lọt lưới).
  if (['intercept', 'salvo', 'hunt'].includes(g.mission) || baseF < 1) {
    if (!['intercept', 'salvo', 'hunt'].includes(g.mission)) guard('Bảo vệ căn cứ · {p}%', { p: Math.round(baseF * 100) });
    protect.push({ pos: BASE_POS, label: 'CĂN CỨ', f: baseF });
  }
  return { lines, primary, protect };
}

/** Hướng theo mặt đồng hồ (12 giờ = thẳng phía trước mũi) và khoảng cách ngang tới điểm pos. */
export function clockTo(p, pos) {
  const dx = pos.x - p.pos.x;
  const dz = pos.z - p.pos.z;
  // hướng bay: yaw = 0 nhìn về −z, quay phải khi yaw tăng (như radar trong hud.js)
  const fwd = dx * Math.sin(p.yaw) - dz * Math.cos(p.yaw);
  const right = dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw);
  const ang = Math.atan2(right, fwd);
  let clock = Math.round((ang / (Math.PI * 2)) * 12);
  if (clock <= 0) clock += 12;
  return { clock, d: Math.hypot(dx, dz) };
}

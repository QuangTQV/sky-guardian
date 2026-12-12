// Phi công địch "như người thật": mỗi tiêm kích địch có một người lái với tính cách, tầm nhìn, phản xạ và tay cần riêng.
// Thuần logic (không DOM, không Three.js), ngẫu nhiên đi qua g.rng nên test lặp lại được.
//
// Khác với AI "nhìn xuyên tường" cũ, người lái ở đây:
// - chỉ biết vị trí đối thủ khi thấy được: phía trước mũi, hoặc lúc ngoái lại kiểm tra sau đuôi (check six),
//   hoặc khi bị bắn / bị khoá radar (máy cảnh báo radar). Lọt ra sau đuôi mà nó chưa ngoái lại là đánh lén được.
// - phản ứng trễ: hình ảnh trong đầu chỉ cập nhật mỗi `react` giây, giữa hai lần thì đoán theo hướng bay cũ,
//   nên người chơi đổi hướng đột ngột là nó chậm nửa nhịp.
// - tay cần có độ trễ và rung (tân binh hay đánh lái quá tay, ve vẩy), không bẻ lái tức thì như máy.
// - đánh theo bài bản không chiến (BFM): bám đuôi thì chọn đón đầu / ngắm thẳng / bám trễ tuỳ cự ly và tốc độ áp sát,
//   sắp vượt lên thì giảm ga và vọt lên cao (high yo-yo); bị bám đuôi thì bẻ gắt về phía kẻ bám (break turn) và
//   đảo chiều khi đối thủ vượt lên (cắt kéo); đối đầu thì chọn chiều rẽ về phía đuôi đối thủ, dư tốc độ thì dùng độ cao.
// - phối hợp: khi một tên đã bám đuôi bạn, tên khác vòng sang sườn để kẹp gọng kìm.
// - có thần kinh: máu thấp thì kẻ nhát bỏ chạy về thấp, một lúc sau quay lại; kẻ liều thì đánh tới cùng.
// - bóp cò theo loạt ngắn, xác suất trúng theo sai số ngắm, cự ly và việc mục tiêu đang rẽ gắt.
// - có thể sai: tân binh mải bám mục tiêu (target fixation) có thể lao xuống biển, đâm núi khi bạn lượn sát đất.

import { DEG, add, angleBetween, clamp, cross, dot, forwardOf, len, norm, scale, sub, v3, wrapAngle, yawPitchOf } from './math.js';
import { groundHeight } from './islands.js';

/**
 * Kiểu phi công. skill 0..1: độ chính xác tay cần, ngắm bắn, quản lý tốc độ, tần suất ngoái lại.
 * react: giây trễ giữa hai lần cập nhật hình ảnh đối thủ. aggr: độ hăng (áp sát, đối đầu, kiên trì).
 * nerve: gan (thấp thì bỏ chạy khi trúng đạn). eye: hệ số tầm mắt. six: giây giữa hai lần ngoái lại.
 */
export const STYLES = {
  // tân binh / liều mạng / thận trọng / lão luyện / át chủ bài
  rookie: { skill: 0.3, react: 0.6, aggr: 0.55, nerve: 0.35, eye: 0.75, six: 6 },
  hothead: { skill: 0.55, react: 0.4, aggr: 0.95, nerve: 0.9, eye: 0.9, six: 5 },
  cautious: { skill: 0.6, react: 0.38, aggr: 0.35, nerve: 0.3, eye: 1, six: 2.6 },
  veteran: { skill: 0.8, react: 0.28, aggr: 0.7, nerve: 0.7, eye: 1.1, six: 2.4 },
  ace: { skill: 1, react: 0.18, aggr: 0.85, nerve: 1, eye: 1.25, six: 1.6 },
};

/** Hằng số nhận biết và chiến thuật. */
export const PILOT = {
  eyeR: 3600, // tầm mắt / radar phía trước (m)
  frontCone: 110 * DEG, // nửa góc nhìn thấy không cần ngoái lại
  sixR: 2600, // ngoái lại thấy được trong cự ly này
  glance: 0.7, // thời gian một lần ngoái lại (giây)
  feel: 450, // gần thế này thì kiểu gì cũng biết
  forget: 7, // mất dấu quá lâu: chuyển sang tìm kiếm
  gci: 9, // giây sau khi mất dấu, đài chỉ huy mặt đất báo lại vị trí (có máy bay cảnh báo sớm thì nhanh hơn)
  // Mục tiêu tàng hình (mức s 0..1): radar trên máy bay chỉ thấy trong eyeR·(1 − stealthEye·s), nhưng mắt thường vẫn
  // thấy trong eyeVis; đài chỉ huy báo chậm gấp (1 + gciStealth·s) và lệch tới gciErr·s mét.
  eyeVis: 1100,
  stealthEye: 0.75,
  gciStealth: 2.5,
  gciErr: 1500,
  bugoutHp: 0.35, // máu dưới mức này thì kẻ nhát có thể bỏ chạy
  gunR: 750, // tầm pháo hiệu quả
};

/** Chọn kiểu phi công theo đợt: đầu trận nhiều tân binh, càng về sau càng nhiều tay lão luyện. */
export function pickStyle(g, wave, ace) {
  if (ace) return 'ace';
  const lvl = clamp(wave / 10, 0, 1);
  const w = { rookie: 1.2 - lvl, hothead: 0.6, cautious: 0.6, veteran: 0.15 + lvl * 1.1 };
  let r = g.rng() * Object.values(w).reduce((a, b) => a + b, 0);
  for (const [k, v] of Object.entries(w)) if ((r -= v) <= 0) return k;
  return 'veteran';
}

/** Gắn người lái cho một tiêm kích. Đài chỉ huy đã dẫn đường nên lúc xuất phát nó biết bạn ở đâu. */
export function makePilot(g, e, style) {
  const S = STYLES[style];
  // Mỗi người một khác dù cùng kiểu: lệch ±10%.
  const jit = (v) => v * (0.9 + g.rng() * 0.2);
  e.mind = {
    style,
    skill: clamp(jit(S.skill), 0, 1),
    react: jit(S.react),
    aggr: clamp(jit(S.aggr), 0, 1),
    nerve: S.nerve,
    eye: S.eye,
    six: jit(S.six),
    sixT: g.rng() * S.six,
    glanceT: 0,
    seen: null,
    seenAt: -99,
    lookT: 0,
    mode: 'neutral',
    thinkT: 0,
    sx: 0,
    sy: 0,
    nx: 0,
    ny: 0,
    side: g.rng() < 0.5 ? -1 : 1,
    burstT: 0,
    pauseT: 0,
    jinkT: 0,
    bugT: 0,
    bugged: false,
    lostT: 0,
  };
  return e.mind;
}

const velOf = (o) => (o.vel ? o.vel : o.yaw != null ? scale(forwardOf(o.yaw, o.pitch ?? 0), o.speed ?? 0) : v3());
const fwd = (o) => forwardOf(o.yaw, o.pitch);
/** Véc-tơ bên phải (nằm ngang) của máy bay. */
const rightOf = (o) => v3(Math.cos(o.yaw), 0, Math.sin(o.yaw));

/** Đối thủ có nằm trong tầm nhìn không (không tính ngoái lại). */
function canSee(e, T, m, d, alerted, stealth) {
  if (d < PILOT.feel) return true;
  const ata = angleBetween(fwd(e), sub(T.pos, e.pos));
  const radar = PILOT.eyeR * (1 - PILOT.stealthEye * stealth);
  const eyeR = Math.max(PILOT.eyeVis, radar) * m.eye * (alerted ? 1.3 : 1);
  if (ata < PILOT.frontCone && d < eyeR) return true;
  // Đang ngoái lại: thấy được phía sau ở cự ly vừa phải (mục tiêu tàng hình thì radar đuôi không giúp, phải gần hơn).
  return m.glanceT > 0 && d < PILOT.sixR * m.eye * (1 - 0.5 * stealth);
}

/**
 * Nhận biết: cập nhật hình ảnh đối thủ trong đầu phi công (trễ theo `react`), ngoái lại kiểm tra sau đuôi.
 * `alerts.awacs`: có máy bay cảnh báo sớm dẫn đường; `alerts.rwr`: đang bị khoá radar hoặc bị bắn;
 * `alerts.stealth`: mức tàng hình hiện tại của đối thủ (stealthOf, đã tính khoang vũ khí đang mở).
 * Trả về hình ảnh { pos, vel, fresh } hoặc null nếu đã mất dấu hoàn toàn.
 */
export function perceive(g, e, T, dt, alerts = {}) {
  const m = e.mind;
  const d = len(sub(T.pos, e.pos));
  const stealth = alerts.stealth ?? 0;
  // Đài chỉ huy báo vị trí: đối thủ tàng hình thì báo lệch (radar mặt đất chỉ bắt được chập chờn).
  const report = () => {
    if (!stealth) return { pos: { ...T.pos }, vel: velOf(T), at: g.t };
    const err = PILOT.gciErr * stealth * Math.sqrt(g.rng());
    const a = g.rng() * Math.PI * 2;
    return { pos: { x: T.pos.x + Math.cos(a) * err, y: T.pos.y + (g.rng() - 0.5) * err * 0.3, z: T.pos.z + Math.sin(a) * err }, vel: velOf(T), at: g.t };
  };
  // Đổi mục tiêu (hay vừa xuất phát): đài chỉ huy chỉ cho vị trí ban đầu.
  if (m.seenOf !== T) {
    m.seenOf = T;
    m.seen = report();
    m.seenAt = g.t;
    m.lostT = 0;
  }
  m.sixT -= dt;
  m.glanceT -= dt;
  if (m.sixT <= 0) {
    m.sixT = m.six * (0.7 + g.rng() * 0.6);
    m.glanceT = PILOT.glance;
  }
  // Bị bắn trúng hay nghe máy cảnh báo radar: giật mình ngoái lại ngay.
  const hit = e.hitT != null && g.t - e.hitT < 0.1;
  if ((hit || alerts.rwr) && m.glanceT <= 0) m.glanceT = PILOT.glance;
  const visible = canSee(e, T, m, d, alerts.rwr || hit, stealth);
  m.lookT -= dt;
  if (visible) {
    // Mắt người không cập nhật liên tục: chỉ "chụp" lại mỗi react giây, lần đầu thấy lại thì cần thêm chút để nhận ra.
    if (g.t - m.seenAt > 1.5) m.lookT = Math.max(m.lookT, m.react);
    else if (m.lookT <= 0) {
      m.lookT = m.react * (0.8 + g.rng() * 0.4);
      m.seen = { pos: { ...T.pos }, vel: velOf(T), at: g.t };
    }
    m.seenAt = g.t;
    m.lostT = 0;
  } else {
    m.lostT += dt;
    // Đài chỉ huy (hay máy bay cảnh báo sớm) báo lại vị trí sau một lúc.
    if (m.lostT > (alerts.awacs ? PILOT.gci * 0.3 : PILOT.gci) * (1 + PILOT.gciStealth * stealth)) {
      m.seen = report();
      m.lostT = 0;
    }
  }
  if (!m.seen) return null;
  const age = g.t - m.seen.at;
  if (age > PILOT.forget) return { pos: m.seen.pos, vel: v3(), fresh: false, lost: true, age };
  // Đoán vị trí theo hướng bay lúc thấy lần cuối.
  return { pos: add(m.seen.pos, scale(m.seen.vel, Math.min(age, 3))), vel: m.seen.vel, fresh: g.t - m.seenAt < 0.05, lost: false, age };
}

/** Hình học không chiến từ góc nhìn của e với hình ảnh đối thủ P. */
function geometry(e, P) {
  const los = sub(P.pos, e.pos);
  const d = len(los);
  const V = P.vel;
  const vs = len(V);
  const tdir = vs > 1 ? scale(V, 1 / vs) : fwd(e);
  const ata = angleBetween(fwd(e), los); // mũi mình lệch khỏi đối thủ
  const aa = angleBetween(scale(tdir, -1), scale(los, -1)); // góc phương vị: 0 = mình ngay sau đuôi nó
  const threat = angleBetween(tdir, scale(los, -1)); // mũi nó lệch khỏi mình: nhỏ = nó đang chĩa vào mình
  const closure = dot(sub(velOf(e), V), scale(los, 1 / (d || 1))); // tốc độ áp sát (m/s)
  return { los, d, V, vs, tdir, ata, aa, threat, closure };
}

/**
 * Quyết định chiến thuật (mỗi nhịp "nghĩ") và tay cần (mỗi khung).
 * `ctx`: { wingmanOn: đã có đồng bọn bám đuôi mục tiêu, missile: tên lửa đang lao tới (hoặc null), arenaR: bán kính vùng tác chiến }.
 * Trả về { x, y, boost, throttle (hệ số tốc độ hành trình), mode }.
 */
export function pilotFly(g, e, T, P, dt, ctx = {}) {
  const m = e.mind;
  const hpK = e.hp / (e.maxHp || e.hp || 1);
  m.thinkT -= dt;
  m.bugT -= dt;
  m.jinkT -= dt;
  const G = P ? geometry(e, P) : null;

  if (m.thinkT <= 0 && G) {
    m.thinkT = m.react * (0.6 + g.rng() * 0.5);
    const prev = m.mode;
    // Trúng đạn nặng: kẻ nhát bỏ chạy (một lần), kẻ gan thì đánh tiếp.
    if (!m.bugged && hpK < PILOT.bugoutHp && g.rng() > m.nerve) {
      m.bugged = true;
      m.bugT = 7 + g.rng() * 6;
      m.mode = 'bugout';
    } else if (m.mode === 'bugout' && m.bugT > 0) {
      // vẫn đang chạy
    } else if (ctx.missile && g.rng() < 0.4 + m.skill * 0.6) {
      m.mode = 'missileDef';
    } else if (ctx.rwr && G.d < 1900 && G.threat < 100 * DEG) {
      // RWR báo bị khoá: bẻ gắt trước khi tên lửa rời ray, thay vì bay thẳng chờ trúng.
      if (prev !== 'defense') m.side = Math.sign(dot(rightOf(e), G.los)) || m.side;
      m.mode = 'defense';
    } else if (P.lost) {
      m.mode = 'search';
    } else if (G.threat < 40 * DEG && G.aa > 110 * DEG && G.d < 1600) {
      // Bị bám đuôi. Tân binh hoảng thì có khi bẻ sai chiều (quay lưng lại kẻ bám).
      if (prev !== 'defense') {
        const toward = Math.sign(dot(rightOf(e), G.los)) || 1;
        m.side = g.rng() < 0.25 * (1 - m.skill) ? -toward : toward;
        m.jinkT = 1.2 + g.rng() * 1.5;
      }
      m.mode = 'defense';
    } else if (e.speed < e.stats.cruise * 0.68 && G.d > 700 && G.threat > 45 * DEG && m.aggr < 0.9) {
      // Tốc độ thấp và chưa bị ép sát: kéo dài đường bay để hồi năng lượng trước lượt công kích kế tiếp.
      m.mode = 'extend';
      m.extT = g.t + 2.5 + (1 - m.skill) * 1.5;
    } else if (G.aa < 75 * DEG && G.ata < 100 * DEG) {
      m.mode = 'offense';
    } else if (m.mode === 'extend' && m.extT > g.t) {
      // tiếp tục bay xa lấy khoảng cách
    } else if (prev === 'neutral' && G.d < 260 && G.closure > 0 && m.aggr < 0.6) {
      // Vừa giao đầu: kẻ thận trọng bay thẳng lấy khoảng cách rồi mới quay lại (hai vòng tròn).
      m.mode = 'extend';
      m.extT = g.t + 1.6 + g.rng() * 1.4;
    } else if (ctx.wingmanOn && G.d > 1200 && m.style !== 'ace') {
      m.mode = 'bracket';
    } else m.mode = 'neutral';
    if (m.mode === 'neutral' && prev !== 'neutral') {
      // Một vòng tròn (rẽ về phía đối thủ) nếu hăng, hai vòng tròn (rẽ về phía đuôi đối thủ) nếu thận trọng.
      const sideT = Math.sign(dot(rightOf(e), G.los)) || 1;
      m.side = m.aggr > 0.6 ? sideT : -sideT;
    }
  }

  const v = fwd(e);
  const r = e.speed / e.stats.cruise;
  let want = v;
  let pull = null; // bẻ lái tối đa về phía m.side (bỏ qua want)
  let boost = false;
  let throttle = 1;

  switch (G ? m.mode : 'search') {
    case 'offense': {
      // Chọn kiểu bám: đón đầu khi còn xa (cắt góc), ngắm thẳng khi vào tầm pháo, bám trễ khi áp sát quá nhanh.
      const lagNeeded = G.d < 600 && G.closure > 35;
      let aim;
      if (G.d < 380 && G.closure > 25 && G.ata > 20 * DEG && m.skill > 0.45) {
        // Sắp vượt lên: vọt lên cao (high yo-yo) và giảm ga.
        aim = add(P.pos, v3(0, 220 + G.d * 0.4, 0));
        throttle = 0.8;
      } else if (lagNeeded) {
        aim = sub(P.pos, scale(G.V, 0.6 + m.skill * 0.6));
        throttle = 0.88;
      } else if (G.d < PILOT.gunR) {
        // Trong tầm pháo: ngắm hơi vượt trước theo tay nghề.
        aim = add(P.pos, scale(G.V, (G.d / 900) * m.skill));
      } else {
        aim = add(P.pos, scale(G.V, clamp(G.d / 700, 0, 1.5) * (0.4 + 0.6 * m.skill)));
        boost = G.d > 1500 || r < 0.95;
      }
      // Bám đuôi mà tốc độ cao hơn nhiều: bớt ga để khỏi vượt (tay lão luyện mới nhớ).
      if (G.d < 900 && G.closure > 60 && m.skill > 0.5) throttle = Math.min(throttle, 0.85);
      want = sub(aim, e.pos);
      break;
    }
    case 'defense': {
      // Bẻ gắt về phía kẻ bám đuôi để nó vượt lên; đôi khi đảo chiều (lắc tránh đạn) khi nó vào tầm pháo.
      if (G.d < 800 && m.jinkT <= 0 && m.skill > 0.4) {
        m.side = -m.side;
        m.jinkT = 1 + g.rng() * (2.2 - m.skill);
      }
      pull = m.side;
      // Hết tốc độ thì chúc mũi xuống lấy lại năng lượng (xoắn ốc), còn tốc độ thì bật tăng lực.
      boost = true;
      if (r < 0.8) {
        want = forwardOf(e.yaw + m.side * 1.2, -0.35);
        pull = null;
      }
      break;
    }
    case 'missileDef': {
      // Đặt tên lửa ở hướng 3 hoặc 9 giờ (bay vuông góc) và hạ thấp để radar tên lửa lẫn mặt đất.
      const mm = ctx.missile;
      const toM = mm ? sub(mm.pos, e.pos) : scale(v, -1);
      const lat = norm(cross(toM, v3(0, 1, 0)));
      const sgn = dot(lat, v) >= 0 ? 1 : -1;
      want = add(scale(lat, sgn), v3(0, -0.25, 0));
      boost = true;
      break;
    }
    case 'bugout': {
      // Bỏ chạy: quay lưng, bổ nhào xuống thấp, bật tăng lực.
      const away = G ? scale(norm(G.los), -1) : v;
      want = add(v3(away.x, 0, away.z), v3(0, e.pos.y > 400 ? -0.3 : 0, 0));
      boost = true;
      if (m.bugT <= 0) m.mode = 'neutral';
      break;
    }
    case 'extend':
      want = add(v, v3(0, 0.05, 0));
      boost = true;
      break;
    case 'bracket': {
      // Vòng sang sườn mục tiêu để kẹp gọng kìm với đồng bọn đang bám đuôi.
      const tr = v3(-G.tdir.z, 0, G.tdir.x);
      want = sub(add(add(P.pos, scale(tr, m.side * 1000)), scale(G.tdir, 400)), e.pos);
      boost = true;
      break;
    }
    case 'search': {
      // Mất dấu: lượn vòng quanh nơi thấy lần cuối, ngóc mũi ngó quanh.
      if (P) want = sub(P.pos, e.pos);
      else want = forwardOf(e.yaw + m.side * 0.8, 0.05);
      if (G && G.d < 900) want = forwardOf(e.yaw + m.side * 0.9, 0.08);
      break;
    }
    default: {
      // Đối đầu / giằng co: rẽ theo chiều đã chọn; dư tốc độ thì kéo lên dùng độ cao, thiếu thì chúc xuống.
      if (G.ata > 70 * DEG) {
        want = forwardOf(e.yaw + m.side * 1.3, r > 1.15 ? 0.35 : r < 0.85 ? -0.2 : 0.05);
        if (r > 1.1 && m.skill > 0.6) pull = m.side;
      } else want = sub(add(P.pos, scale(G.V, clamp(G.d / 900, 0, 1) * m.skill)), e.pos);
      boost = (G.d > 2000 && G.ata < 90 * DEG) || r < 0.85;
    }
  }

  // Tân binh mải bám mục tiêu bay thấp có thể lao theo xuống (target fixation): chỉ nhìn đất muộn hơn.
  const fixated = (m.mode === 'offense' || m.mode === 'neutral') && m.skill < 0.45 && G && G.d < 1200;
  // Mục tiêu sát đất: thỉnh thoảng mải nhìn mục tiêu mà quên nhìn đất một lúc.
  m.lapseT = (m.lapseT ?? 0) - dt;
  if (fixated && P.pos.y - Math.max(0, groundHeight(P.pos.x, P.pos.z)) < 150 && m.lapseT < -2 && g.rng() < (1 - m.skill) * 0.5 * dt) {
    m.lapseT = 1.2 + g.rng() * 1.3;
  }
  const lapse = fixated && m.lapseT > 0;
  const margin = lapse ? 8 : fixated ? 60 : 160 + m.skill * 120;
  const look = fixated ? 1.4 : 3;
  const ahead = add(e.pos, scale(v, e.speed * look));
  const ahead2 = add(e.pos, scale(v, e.speed * look * 0.5));
  const top = Math.max(0, groundHeight(e.pos.x, e.pos.z), groundHeight(ahead.x, ahead.z), groundHeight(ahead2.x, ahead2.z));
  // Đang lơ đễnh thì vẫn bám mục tiêu (kể cả khi đã sát mặt biển) cho tới khi hết lúc lơ đễnh.
  if (lapse && G.d < 500) want = sub(P.pos, e.pos);
  const aglLow = e.pos.y - top < margin || (!fixated && e.pos.y < 260);
  if (aglLow) {
    pull = null;
    want = add(norm(want), v3(0, 1.3, 0));
  }
  // Không bay ra khỏi vùng tác chiến.
  if (ctx.arenaR && Math.hypot(e.pos.x, e.pos.z) > ctx.arenaR) {
    pull = null;
    want = add(norm(want), norm(v3(-e.pos.x, 0, -e.pos.z)));
  }

  // Tay cần mong muốn.
  let tx;
  let ty;
  if (pull != null) {
    tx = pull;
    ty = 1;
  } else {
    const w = yawPitchOf(want);
    const gain = 1.8 + m.skill * 0.8;
    tx = clamp(wrapAngle(w.yaw - e.yaw) * gain, -1, 1);
    ty = clamp((w.pitch - e.pitch) * 3, -1, 1);
  }
  // Tay người: trễ (tân binh chậm và hay quá tay), rung nhẹ trôi dần.
  const slew = 3 + m.skill * 9;
  const k = Math.min(1, dt * slew);
  m.nx = clamp(m.nx + (g.rng() - 0.5) * dt * 3 - m.nx * dt * 0.8, -1, 1);
  m.ny = clamp(m.ny + (g.rng() - 0.5) * dt * 3 - m.ny * dt * 0.8, -1, 1);
  const shake = (1 - m.skill) * 0.22;
  m.sx += (tx - m.sx) * k;
  m.sy += (ty - m.sy) * k;
  return {
    x: clamp(m.sx + m.nx * shake, -1, 1),
    y: clamp(m.sy + m.ny * shake * 0.6, -1, 1),
    boost,
    throttle,
    mode: m.mode,
    want,
  };
}

/**
 * Cò súng: bắn theo loạt ngắn khi giải pháp ngắm đủ tốt. Trả về xác suất trúng của viên này, -1 nếu không bóp cò.
 * Tân binh nóng vội bóp cò sớm, xa và lệch; tay giỏi chờ chắc ăn.
 */
export function gunTrigger(g, e, T, dt, accuracy) {
  const m = e.mind;
  m.burstT -= dt;
  m.pauseT -= dt;
  const to = sub(T.pos, e.pos);
  const d = len(to);
  const ang = angleBetween(fwd(e), to);
  const cone = (3 + (1 - m.skill) * 5) * DEG;
  const range = PILOT.gunR * (1.35 - m.skill * 0.35);
  if (m.burstT <= 0) {
    if (m.pauseT > 0 || ang > cone || d > range) return -1;
    // Bắt đầu một loạt mới.
    m.burstT = 0.35 + g.rng() * 0.6 + m.aggr * 0.3;
    m.pauseT = m.burstT + 0.3 + g.rng() * 0.7;
  }
  if (ang > cone * 1.6 || d > range * 1.1) {
    m.burstT = 0;
    return -1;
  }
  const aimK = clamp(1.15 - ang / (7 * DEG), 0, 1);
  const rangeK = clamp(1.3 - d / 900, 0.2, 1);
  // Mục tiêu đang rẽ gắt (nghiêng nhiều và kéo cần) thì khó trúng hơn.
  const jink = Math.abs(T.bank ?? 0) > 50 * DEG && Math.abs(T.pitchRate ?? 0) > 0.15 ? 0.7 : 1;
  return clamp(accuracy * 1.5 * aimK * rangeK * jink * (0.75 + m.skill * 0.4), 0, 0.9);
}

/**
 * Phi công có nên phóng tên lửa khi đã khoá không. Tân binh phóng bừa; tay giỏi không phí tên lửa vào mục tiêu
 * đang bỏ chạy ở gần tầm tối đa (tên lửa hết sức trước khi đuổi kịp) hay đang bay ngang ở xa (dễ né).
 */
export function goodShot(e, T, P, range) {
  const m = e.mind;
  if (!P || P.lost) return false;
  if (m.skill < 0.45) return true;
  const G = geometry(e, P);
  if (G.aa < 60 * DEG && G.d > range * (0.95 - m.skill * 0.25)) return false;
  return !(G.aa > 70 * DEG && G.aa < 110 * DEG && G.d > 1800);
}

/** Chế độ hiện tại có đang dồn sức phòng thủ không (để game.js biết không ngắm bắn). */
export const busyDefending = (e) => e.mind && (e.mind.mode === 'missileDef' || e.mind.mode === 'bugout');

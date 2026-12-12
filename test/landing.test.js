// Màn hạ cánh: vật lý tiếp cận, chạm đất, móc cáp, trượt cáp, và đường tiếp cận không vướng núi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, step } from '../src/game.js';
import { AIRCRAFT } from '../src/aircraft.js';
import { CARRIER_AT, DECK, RUNWAY, guidance, gradeLanding, relOf } from '../src/landing.js';
import { groundHeight } from '../src/islands.js';
import { DEG, wrapAngle } from '../src/math.js';

const DT = 1 / 60;

/**
 * Lái tự động như một phi công giỏi: bám tâm đường băng, bám góc trượt, giữ tốc độ tiếp cận,
 * thả càng từ xa, (đường băng) nâng mũi giảm tốc độ chìm ngay trước khi chạm rồi giảm ga để phanh.
 * opts cho phép cố tình làm sai để kiểm tra các kiểu rơi.
 */
function autopilot(g, opts = {}) {
  const L = g.landing;
  const p = g.player;
  const G = guidance(L, p.pos);
  const input = { stickX: 0, stickY: 0, boost: false, down: false, fire: false, gear: false };
  if (L.phase === 'air') {
    if (!opts.noGear && p.gearCmd === 0 && G.dist < 3600) input.gear = true;
    // Hướng: chỉnh về tâm (lệch phải thì rẽ trái), bù gió ngang bằng tích phân độ lệch (góc cua chéo).
    L.apI = Math.max(-0.2, Math.min(0.2, (L.apI ?? 0) + G.cross * 0.00002));
    // Tốc độ trôi ngang so với tâm (boong chéo của tàu đang chạy cũng trôi ngang): chỉnh sớm trước khi lệch xa.
    const crossRate = L.apCross == null ? 0 : (G.cross - L.apCross) * 60;
    L.apCross = G.cross;
    const want = wrapAngle(G.S.h - Math.max(-0.35, Math.min(0.35, G.cross * 0.004 + crossRate * 0.012)) - L.apI + (opts.yawBias ?? 0));
    const err = wrapAngle(want - p.yaw);
    const bankWant = Math.max(-25, Math.min(25, err / DEG * 3)) * DEG;
    input.stickX = Math.max(-1, Math.min(1, (bankWant - p.bank) / (12 * DEG) + bankWant / (35 * DEG)));
    // Góc đường bay: theo góc trượt chuẩn, sửa lệch đường trượt. Mũi ngóc cao hơn đường bay một góc tấn,
    // nên muốn đổi đường bay thì xoay mũi đúng chừng ấy cộng góc tấn hiện tại.
    const gs = (L.kind === 'carrier' ? DECK.gs : RUNWAY.gs);
    // Tích phân độ lệch: tàu chạy ra xa nên đường bay so với không khí phải thoải hơn góc trượt một chút.
    L.apG = Math.max(-1.5, Math.min(1.5, (L.apG ?? 0) + G.gsDev * DT * 0.5));
    // Sát đuôi tàu thì góc lệch phóng đại (lệch 1 m ở 30 m đã là 2°): chỉnh theo độ lệch chiều cao, không chúi mũi tìm boong.
    const dev = L.kind === 'carrier' ? G.gsDev * Math.min(1, Math.max(0, G.dist) / 300) : G.gsDev;
    let gamWant = -gs - (dev * 3 + L.apG) * DEG + (opts.pitchBias ?? 0);
    // Gần tàu không bao giờ chúi dốc hơn góc trượt quá 1° (cao thì chấp nhận trượt cáp, còn hơn gãy càng).
    if (L.kind === 'carrier' && G.dist < 400) gamWant = Math.max(gamWant, -gs - 1 * DEG);
    const h = G.height - 1.8;
    // Nâng mũi (flare) ngay trên đường băng để chạm nhẹ.
    if (L.kind === 'runway' && h < 6 && G.along > -50 && !opts.noFlare) gamWant = -0.9 * DEG;
    // Cố tình lái sai từ một điểm trên đường tiếp cận (để kiểm tra các kiểu rơi / trượt cáp).
    if (opts.forcePitch != null && G.along > (opts.forceAfter ?? -300)) gamWant = opts.forcePitch;
    const pitchWant = gamWant + L.aoa + (gamWant - L.gam) * 1.5;
    input.stickY = Math.max(-1, Math.min(1, (pitchWant - p.pitch) / (3 * DEG)));
    const vErr = L.vApp * (opts.speedK ?? 1) - p.speed;
    if (vErr > 1) input.boost = true;
    if (vErr < -1) input.down = true;
  } else if (L.phase === 'roll') {
    input.down = !opts.noBrake;
    // Không giảm ga sau khi chạm: giữ ga như lúc tiếp cận (ga về hết là phanh tự động).
    if (opts.noBrake && p.thr < 0.4) input.boost = true;
    if (opts.chute && !L.chute) input.gear = true;
    const err = wrapAngle(G.S.h - Math.max(-0.2, Math.min(0.2, G.cross * 0.02)) - p.yaw);
    input.stickX = Math.max(-1, Math.min(1, err / (3 * DEG)));
  }
  else if (L.phase === 'bolter') input.boost = true;
  return input;
}

function fly(g, opts, maxT = 140) {
  for (let i = 0; i < maxT / DT && g.landing && !g.over; i++) {
    const before = g.landing;
    step(g, autopilot(g, opts), DT);
    if (g.landing !== before) break;
  }
  return g;
}

test('lái tốt thì hạ cánh được xuống đường băng, có điểm và xếp loại', () => {
  const g = createGame({ plane: 'f16', seed: 3, mode: 'landing', level: 0 });
  assert.equal(g.landing.kind, 'runway');
  fly(g);
  const r = g.lastLanding;
  assert.ok(r && !r.crashed, JSON.stringify(r));
  assert.ok(r.points > 0 && g.score >= r.points);
  assert.ok(['XUẤT SẮC', 'TỐT'].includes(r.grade), r.grade);
  assert.ok(r.sink < 3, `sink ${r.sink}`);
  // Xong màn 1 thì sang màn 2 (gió ngang).
  assert.equal(g.landing?.level, 1);
});

test('màn gió ngang vẫn hạ được nếu bù gió và về tâm', () => {
  const g = createGame({ plane: 'gripen', seed: 11, mode: 'landing', level: 1 });
  fly(g);
  assert.ok(g.lastLanding && !g.lastLanding.crashed, JSON.stringify(g.lastLanding));
});

test('quên thả càng thì hạ cánh bằng bụng và rơi', () => {
  const g = createGame({ plane: 'f16', seed: 3, mode: 'landing', level: 0 });
  fly(g, { noGear: true });
  assert.ok(g.over);
  assert.equal(g.overReason, 'landCrash');
  assert.match(g.lastLanding.why, /càng/);
});

test('không nâng mũi lúc chạm (lao xuống dốc) thì chạm quá mạnh', () => {
  const g = createGame({ plane: 'f16', seed: 3, mode: 'landing', level: 0 });
  fly(g, { noFlare: true, forcePitch: -6 * DEG, forceAfter: -350 });
  assert.ok(g.over);
  assert.ok(g.lastLanding.crashed);
});

test('không giảm ga sau khi chạm thì lao ra khỏi cuối đường băng', () => {
  const g = createGame({ plane: 'f16', seed: 3, mode: 'landing', level: 0 });
  fly(g, { noBrake: true, speedK: 1.25 });
  assert.ok(g.over);
  assert.match(g.lastLanding.why, /đường băng/);
});

test('máy bay hải quân móc cáp trên tàu sân bay', () => {
  const g = createGame({ plane: 'fa18e', seed: 5, mode: 'landing', level: 2 });
  assert.equal(g.landing.kind, 'carrier');
  fly(g);
  const r = g.lastLanding;
  assert.ok(r && !r.crashed, JSON.stringify(r));
  assert.ok(r.wire >= 1 && r.wire <= 4, `wire ${r.wire}`);
});

test('chạm boong quá xa thì trượt cáp, tăng ga cất lên và được tiếp cận lại', () => {
  const g = createGame({ plane: 'fa18e', seed: 5, mode: 'landing', level: 2 });
  // Bám góc trượt cao hơn (nhắm quá xa) để chạm sau sợi cáp cuối.
  for (let i = 0; i < 140 / DT && !g.over; i++) {
    const L = g.landing;
    const inp = autopilot(g, { forcePitch: -2 * DEG, forceAfter: -30 });
    step(g, inp, DT);
    if (L.bolter) break;
  }
  assert.ok(g.landing.bolter, 'phải trượt cáp');
  fly(g, {}, 20);
  assert.ok(!g.over, g.lastLanding?.why);
  assert.equal(g.landing.tries, 2);
});

test('máy bay không phải hải quân được đổi sang F/A-18E khi tới màn tàu sân bay', () => {
  const g = createGame({ plane: 'f16', seed: 11, mode: 'landing', level: 1 });
  fly(g);
  assert.equal(g.landing?.kind, 'carrier');
  assert.equal(g.spec.id, 'fa18e');
});

test('chiến dịch: sau đợt 3 và chọn nâng cấp thì phải về hạ cánh', async () => {
  const { choosePerk } = await import('../src/game.js');
  const g = createGame({ plane: 'f16', seed: 1 });
  g.wave = 3;
  g.nextWaveAt = null;
  g.enemies = [];
  step(g, {}, DT);
  assert.ok(g.choice);
  choosePerk(g, g.choice.options[0]);
  assert.equal(g.landing?.kind, 'runway');
  assert.ok(g.landing.campaign);
  fly(g);
  assert.equal(g.landing, null);
  assert.ok(!g.over);
  assert.equal(g.player.hp, g.player.maxHp);
  assert.ok(g.nextWaveAt > g.t);
});

test('đường trượt tới đường băng và tàu sân bay không vướng núi', () => {
  for (const [S, gs, h] of [
    [{ x: RUNWAY.x, z: RUNWAY.z, y: RUNWAY.y }, RUNWAY.gs, RUNWAY.h],
    [{ x: CARRIER_AT.x - 0.5, z: CARRIER_AT.z + DECK.lz, y: 18 }, DECK.gs, DECK.angle],
  ]) {
    const f = { x: Math.sin(h), z: -Math.cos(h) };
    for (let d = 200; d < 4600; d += 20) {
      for (let off = -300; off <= 300; off += 30) {
        const x = S.x - f.x * d + f.z * off * -1;
        const z = S.z - f.z * d + f.x * off;
        assert.ok(groundHeight(x, z) < S.y + Math.tan(gs) * d - 10, `vướng địa hình ở (${Math.round(x)}, ${Math.round(z)})`);
      }
    }
  }
});

test('chấm điểm: chạm đúng điểm, êm, giữa tâm là xuất sắc; móc sợi 3 tốt hơn sợi 1', () => {
  assert.equal(gradeLanding('runway', { along: 300, sink: 1.2, cross: 0.5, bank: 1, speed: 72 }, 72).grade, 'XUẤT SẮC');
  assert.equal(gradeLanding('runway', { along: 800, sink: 3.5, cross: 12, bank: 6, speed: 85 }, 72).grade, 'NGUY HIỂM');
  const w3 = gradeLanding('carrier', { wire: 3, sink: 4, cross: 1, bank: 1, speed: 70 }, 72).pen;
  const w1 = gradeLanding('carrier', { wire: 1, sink: 4, cross: 1, bank: 1, speed: 70 }, 72).pen;
  assert.ok(w3 < w1);
  // relOf: ngưỡng đường băng là along 0.
  const g = createGame({ plane: 'f16', seed: 1, mode: 'landing' });
  assert.ok(Math.abs(relOf(g.landing, { x: 0, y: 30, z: RUNWAY.z }).along) < 1e-6);
});

/** Bay tới lúc dừng hẳn trên đường băng (chưa sang màn kế), trả về landing và quãng lăn từ điểm chạm. */
function rollStop(plane, opts) {
  const g = createGame({ plane, seed: 3, mode: 'landing', level: 0 });
  const L = g.landing;
  for (let i = 0; i < 140 / DT && !g.over && L.phase !== 'done'; i++) step(g, autopilot(g, opts), DT);
  return { g, L, roll: relOf(L, g.player.pos).along - (L.td?.along ?? 0) };
}

test('dù hãm: máy bay có dù bung sau khi chạm thì dừng ngắn hơn, chậm lại thì cắt dù', () => {
  const plain = rollStop('su27', {});
  const chute = rollStop('su27', { chute: true });
  assert.equal(chute.L.phase, 'done', JSON.stringify(chute.L.result));
  assert.ok(chute.L.chute, 'đã bung dù');
  assert.equal(chute.L.chute.state, 'off', 'chậm lại thì cắt dù');
  assert.ok(chute.roll < plain.roll * 0.85, `có dù ${chute.roll.toFixed(0)} m, không dù ${plain.roll.toFixed(0)} m`);
  assert.equal(AIRCRAFT.su27.chute, 2);
});

test('dù hãm: bung khi còn quá nhanh thì rách; máy bay không có dù thì bấm không có gì', () => {
  const fast = rollStop('mig21', { chute: true, speedK: 1.4 });
  assert.equal(fast.L.chute?.state, 'torn');
  const f16 = rollStop('f16', { chute: true });
  assert.equal(f16.L.chute, null);
  assert.equal(f16.L.phase, 'done');
});

test('lăn: ga về hết rồi thả nút thì vẫn phanh tự động và dừng kịp', () => {
  const g = createGame({ plane: 'f16', seed: 3, mode: 'landing', level: 0 });
  const L = g.landing;
  for (let i = 0; i < 140 / DT && !g.over && L.phase !== 'done'; i++) {
    const inp = L.phase === 'roll' ? { down: g.player.thr > 0, stickY: 0, stickX: 0 } : autopilot(g, {});
    step(g, inp, DT);
  }
  assert.equal(L.phase, 'done', L.result?.why);
  assert.ok(relOf(L, g.player.pos).along < RUNWAY.len - 150);
});

test('lăn: giữ giảm ga mà cần lái hơi kéo (điện thoại hơi ngửa) vẫn hạ mũi, phanh và dừng kịp', () => {
  for (const sy of [0.3, 0.6, 1]) {
    const g = createGame({ plane: 'f16', seed: 3, mode: 'landing', level: 0 });
    const L = g.landing;
    for (let i = 0; i < 140 / DT && !g.over && L.phase !== 'done'; i++) {
      const inp = L.phase === 'roll' ? { down: true, stickY: sy, stickX: 0 } : autopilot(g, {});
      step(g, inp, DT);
    }
    assert.equal(L.phase, 'done', `cần ${sy}: ${L.result?.why}`);
    assert.ok(relOf(L, g.player.pos).along < RUNWAY.len - 150, `cần ${sy}: dừng quá sát cuối đường băng`);
  }
});

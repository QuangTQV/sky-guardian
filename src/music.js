// Nhạc nền tổng hợp bằng WebAudio, không dùng file: bản nhạc gốc cung Rê thứ, 132 nhịp/phút.
//
// Nhạc thích ứng theo độ căng của trận (0..1), gồm bốn lớp chơi cùng một vòng hoà âm 8 ô nhịp
// (Rê thứ – Si giáng – Fa – Đô – Rê thứ – Si giáng – Son thứ – La trưởng):
//   nền (pad dây tổng hợp)  : luôn có, mở bộ lọc sáng dần khi căng
//   bass (móc 8 nốt / ô)    : khi có địch trên trời
//   trống (kick, snare, hat, trống taiko đầu vòng): khi giao chiến
//   arpeggio (16 nốt / ô, có tiếng vọng): lúc gay cấn nhất (tên lửa bám, át chủ bài)
// Ngoài ra có câu nhạc ngắn (stinger) khi bắt đầu đợt, dọn sạch đợt, hạ át chủ bài và kết thúc ván.
// Nhà chứa máy bay: chỉ nền và arpeggio nhẹ, nhịp chậm hơn một nửa.

const BPM = 132;
const STEP = 60 / BPM / 4; // một nốt móc kép
const AHEAD = 0.2; // xếp lịch trước 0,2 s để khung hình giật không làm lỡ nhịp
// Vòng hoà âm: [nốt gốc MIDI, trưởng/thứ]
const PROG = [
  [50, 'm'], [46, 'M'], [41, 'M'], [48, 'M'],
  [50, 'm'], [46, 'M'], [43, 'm'], [45, 'M'],
];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const triad = (root, q) => [root, root + (q === 'm' ? 3 : 4), root + 7];

/** Độ căng của trận 0..1 từ trạng thái game (thuần, để test). */
export function intensityOf(g) {
  if (!g || g.over) return 0;
  const p = g.player;
  const live = g.enemies.filter((e) => e.hp > 0 && !e.gone);
  if (!live.length) return 0.2;
  let k = 0.45;
  const near = live.filter((e) => Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < 2500).length;
  k += Math.min(0.25, near * 0.1);
  if (g.warn?.missile || g.warn?.samMissile) k += 0.35;
  if (live.some((e) => e.ace || e.boss)) k += 0.2;
  if (p.hp < p.maxHp * 0.3) k += 0.1;
  return Math.min(1, k);
}

/** Mức của từng lớp theo độ căng (thuần, để test). */
export function layerLevels(k, menu = false) {
  if (menu) return { pad: 0.8, bass: 0, drums: 0, arp: 0.35 };
  const ramp = (a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
  return { pad: 0.55 + 0.45 * (1 - ramp(0.6, 1)), bass: ramp(0.3, 0.45), drums: ramp(0.45, 0.6), arp: ramp(0.7, 0.9) };
}

export function createMusic(ctx, out, verb) {
  const g = (v = 0) => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const bus = g(0.3);
  bus.connect(out);
  const send = g(0.35);
  bus.connect(send).connect(verb);
  // bộ lọc chung: căng thì sáng, êm thì tối
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2200;
  tone.connect(bus);
  const L = { pad: g(), bass: g(), drums: g(), arp: g() };
  for (const n of Object.values(L)) n.connect(tone);
  const stingG = g(0.9);
  stingG.connect(bus);
  // tiếng vọng cho arpeggio: trễ nốt đen chấm (3 móc kép) có hồi tiếp
  const dly = ctx.createDelay(1);
  dly.delayTime.value = STEP * 3;
  const fb = g(0.32);
  const dlyLp = ctx.createBiquadFilter();
  dlyLp.type = 'lowpass';
  dlyLp.frequency.value = 2400;
  L.arp.connect(dly);
  dly.connect(dlyLp).connect(fb).connect(dly);
  dlyLp.connect(g(0.5)).connect(tone);

  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  // ---------- nhạc cụ ----------
  function env(gain, t, a, peak, d, sus = 0) {
    gain.setValueAtTime(0, t);
    gain.linearRampToValueAtTime(peak, t + a);
    gain.setTargetAtTime(sus, t + a, d);
  }
  function osc(type, f, t, stop, dest, detune = 0) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(stop);
    return o;
  }
  function noise(t, dur, dest) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.connect(dest);
    s.start(t, Math.random() * 0.5, dur + 0.05);
    return s;
  }
  function pad(notes, t, dur, bright) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(500 + bright * 1600, t);
    f.frequency.linearRampToValueAtTime(800 + bright * 2400, t + dur * 0.5);
    f.Q.value = 0.7;
    const a = g();
    env(a.gain, t, dur * 0.25, 0.11, dur * 0.3, 0.08);
    a.gain.setTargetAtTime(0, t + dur * 0.92, 0.25);
    f.connect(a).connect(L.pad);
    for (const m of notes) for (const d of [-9, 8]) osc('sawtooth', hz(m), t, t + dur + 1.2, f, d);
  }
  function bass(m, t, len, accent) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 6;
    f.frequency.setValueAtTime(300, t);
    f.frequency.linearRampToValueAtTime(accent ? 1500 : 1000, t + 0.012);
    f.frequency.setTargetAtTime(260, t + 0.015, 0.07);
    const a = g();
    env(a.gain, t, 0.005, accent ? 0.5 : 0.38, len * 0.6);
    f.connect(a).connect(L.bass);
    osc('sawtooth', hz(m), t, t + len + 0.3, f);
    osc('square', hz(m - 12), t, t + len + 0.3, f);
  }
  function kick(t, v = 1) {
    const a = g();
    env(a.gain, t, 0.002, 0.7 * v, 0.12);
    a.connect(L.drums);
    const o = osc('sine', 150, t, t + 0.5, a);
    o.frequency.setValueAtTime(155, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  }
  function snare(t, v = 1) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1900;
    bp.Q.value = 0.8;
    const a = g();
    env(a.gain, t, 0.001, 0.4 * v, 0.06);
    bp.connect(a).connect(L.drums);
    noise(t, 0.25, bp);
    const b = g();
    env(b.gain, t, 0.001, 0.3 * v, 0.04);
    b.connect(L.drums);
    const o = osc('triangle', 200, t, t + 0.2, b);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
  }
  function hat(t, open = false, v = 1) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7500;
    const a = g();
    env(a.gain, t, 0.001, 0.13 * v, open ? 0.09 : 0.018);
    hp.connect(a).connect(L.drums);
    noise(t, open ? 0.35 : 0.08, hp);
  }
  function tom(t, f0) {
    const a = g();
    env(a.gain, t, 0.002, 0.5, 0.12);
    a.connect(L.drums);
    const o = osc('sine', f0, t, t + 0.5, a);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.55, t + 0.25);
  }
  /** Trống taiko trầm đầu vòng: nghe "hoành tráng" kiểu nhạc phim. */
  function boom(t, dest = L.drums, v = 1) {
    const a = g();
    env(a.gain, t, 0.003, 0.75 * v, 0.35);
    a.connect(dest);
    const o = osc('sine', 90, t, t + 1.5, a);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 400;
    const b = g();
    env(b.gain, t, 0.002, 0.35 * v, 0.08);
    lp.connect(b).connect(dest);
    noise(t, 0.3, lp);
  }
  function arp(m, t, v = 1) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 3200;
    const a = g();
    env(a.gain, t, 0.003, 0.06 * v, 0.05);
    f.connect(a).connect(L.arp);
    osc('square', hz(m), t, t + 0.3, f);
    osc('triangle', hz(m + 12), t, t + 0.3, f);
  }
  /** Hợp âm kèn đồng tổng hợp: bộ lọc mở ra như thổi mạnh. */
  function brass(notes, t, dur, v = 1) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 1.5;
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(3000, t + 0.08);
    f.frequency.setTargetAtTime(1200, t + 0.1, dur * 0.4);
    const a = g();
    env(a.gain, t, 0.03, 0.11 * v, dur * 0.5, 0.06 * v);
    a.gain.setTargetAtTime(0, t + dur, 0.15);
    f.connect(a).connect(stingG);
    for (const m of notes) for (const d of [-6, 6]) osc('sawtooth', hz(m), t, t + dur + 1, f, d);
  }

  // ---------- bộ xếp lịch ----------
  let step = 0; // móc kép thứ mấy kể từ đầu
  let next = 0; // thời điểm nốt kế tiếp
  let mode = 'menu';
  let level = 0.2;
  let on = true;
  let want = layerLevels(0.2, true);
  let hushUntil = 0;

  function play(s, t) {
    const menu = mode === 'menu';
    // nhà chứa: chậm một nửa (mỗi bước nhạc = 2 móc kép)
    const bar = Math.floor(s / 16);
    const i = s % 16;
    const [root, q] = PROG[bar % PROG.length];
    const chord = triad(root, q);
    const bright = Math.min(1, level);
    if (i === 0 && want.pad > 0.01) pad([chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[0] + 24], t, STEP * 16 * (menu ? 2 : 1), menu ? 0.3 : bright);
    if (want.bass > 0.01) {
      // móc đơn có nhấn, nốt 7 và 15 nhảy quãng tám cho có hơi thở
      if (i % 2 === 0) bass(i === 6 || i === 14 ? root + 12 : root, t, STEP * 1.6, i === 0 || i === 8);
    }
    if (want.drums > 0.01) {
      const hot = level > 0.8;
      if (i === 0 && bar % 4 === 0) boom(t);
      if (i === 0 || i === 6 || i === 8 || (hot && i === 11)) kick(t, i === 0 ? 1 : 0.85);
      if (i === 4 || i === 12) snare(t);
      if (hot ? true : i % 2 === 0) hat(t, i === 14, i % 4 === 2 ? 1 : 0.6);
      // dồn trống cuối vòng 8 ô
      if (bar % 8 === 7 && i >= 12) tom(t, [220, 180, 150, 120][i - 12]);
    }
    if (want.arp > 0.01) {
      const up = [chord[0] + 24, chord[1] + 24, chord[2] + 24, chord[0] + 36];
      const pat = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 1, 2];
      if (!menu || i % 2 === 0) arp(up[pat[i]], t, menu ? 0.6 : 1);
    }
  }

  return {
    /** Gọi mỗi khung hình. m: 'menu' | 'play' | 'over'; k: độ căng 0..1. */
    update(m, k, dt) {
      mode = m;
      level += (k - level) * Math.min(1, dt * 0.8);
      want = m === 'over' ? { pad: 0.6, bass: 0, drums: 0, arp: 0 } : layerLevels(level, m === 'menu');
      const now = ctx.currentTime;
      const hush = now < hushUntil;
      for (const [name, node] of Object.entries(L)) node.gain.setTargetAtTime(on && !hush ? want[name] : 0, now, hush ? 0.1 : 0.8);
      tone.frequency.setTargetAtTime(m === 'menu' ? 1400 : 1500 + level * 3500, now, 0.5);
      if (!on) return;
      if (next < now - 0.3 || next > now + 2) next = now + 0.05;
      const dur = m === 'menu' ? STEP * 2 : STEP;
      while (next < now + AHEAD) {
        play(step, next);
        step++;
        next += dur;
      }
    },
    /** Câu nhạc ngắn: 'wave' | 'clear' | 'ace' | 'over'. */
    sting(kind) {
      if (!on) return;
      const t = ctx.currentTime + 0.02;
      if (kind === 'wave') {
        boom(t, stingG, 1);
        brass([50, 57, 62], t, 0.9);
        brass([50, 57, 62, 65], t + STEP * 3, 1.1, 0.9);
      } else if (kind === 'clear') {
        // Rê thứ → Rê trưởng: cảm giác chiến thắng
        brass([46, 53, 58, 62], t, 0.35, 0.8);
        brass([48, 55, 60, 64], t + STEP * 3, 0.35, 0.85);
        brass([50, 57, 62, 66, 69], t + STEP * 6, 1.6);
        boom(t + STEP * 6, stingG, 0.7);
      } else if (kind === 'ace') {
        boom(t, stingG, 1);
        brass([45, 52, 57, 61, 64], t, 1.4, 1.1);
      } else if (kind === 'nuke') {
        // tắt nhạc vài giây cho tiếng nổ chiếm trọn, rồi hợp âm trầm u ám
        for (const node of Object.values(L)) {
          node.gain.cancelScheduledValues(t);
          node.gain.setTargetAtTime(0, t, 0.05);
        }
        hushUntil = ctx.currentTime + 8;
        brass([38, 45, 50, 53], t + 2.5, 5, 0.9);
        brass([37, 44, 49, 52], t + 7, 5, 0.8);
      } else if (kind === 'over') {
        brass([50, 53, 57], t, 0.6, 0.8);
        brass([46, 50, 53], t + 0.55, 0.6, 0.7);
        brass([43, 46, 50, 55], t + 1.1, 2.2, 0.7);
      }
    },
    setOn(v) {
      on = v;
      if (!v) for (const node of Object.values(L)) node.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
    },
  };
}

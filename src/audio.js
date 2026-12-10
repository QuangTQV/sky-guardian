// Âm thanh tổng hợp bằng WebAudio, không dùng file: động cơ phản lực, pháo, tên lửa, nổ,
// tiếng bíp khoá mục tiêu và còi báo tên lửa địch. Gọi unlock() trong sự kiện bấm của người dùng.

const MUTE_KEY = 'sky-guardian:muted';

export function createAudio() {
  let ctx = null;
  let master, bus, noiseBuf;
  let jet = null;
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  let running = false;
  let beepT = 0;

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    bus = ctx.createGain();
    bus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Động cơ: tiếng ồn qua lọc (gió + lửa) cộng một tông trầm.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.value = 70;
    const humG = ctx.createGain();
    humG.gain.value = 0.08;
    const out = ctx.createGain();
    out.gain.value = 0;
    src.connect(lp).connect(out);
    hum.connect(humG).connect(lp);
    out.connect(bus);
    src.start();
    hum.start();
    jet = { lp, hum, out };
    return true;
  }

  function tone(freq, { dur = 0.12, type = 'square', vol = 0.15, at = 0, slide = 0 } = {}) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise({ dur = 0.3, vol = 0.4, freq = 800, type = 'lowpass', at = 0, sweep = 0 } = {}) {
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  let gunT = 0;
  let hitT = 0;
  const SFX = {
    gun() {
      // gộp loạt đạn: tối đa một tiếng mỗi 0,06 s
      if (ctx.currentTime - gunT < 0.06) return;
      gunT = ctx.currentTime;
      noise({ dur: 0.06, vol: 0.35, freq: 1800, type: 'bandpass' });
      tone(90, { dur: 0.05, vol: 0.12, type: 'square' });
    },
    enemyGun() {
      noise({ dur: 0.05, vol: 0.12, freq: 1200, type: 'bandpass' });
    },
    missile(e) {
      noise({ dur: 1.2, vol: e.enemy ? 0.15 : 0.4, freq: 3000, type: 'bandpass', sweep: -2400 });
    },
    explode(e) {
      noise({ dur: e.big ? 1.6 : 0.8, vol: e.big ? 0.9 : 0.5, freq: 900, sweep: -800 });
      tone(55, { dur: 0.8, vol: 0.5, type: 'sine', slide: -25 });
    },
    hit() {
      noise({ dur: 0.15, vol: 0.5, freq: 2500, type: 'highpass' });
      tone(160, { dur: 0.12, vol: 0.2, type: 'square', slide: -60 });
    },
    flare() {
      noise({ dur: 0.35, vol: 0.25, freq: 4000, type: 'highpass' });
    },
    locked() {
      tone(1320, { dur: 0.35, vol: 0.12, type: 'square' });
    },
    wave() {
      [440, 554, 659].forEach((f, i) => tone(f, { dur: 0.18, vol: 0.12, type: 'triangle', at: i * 0.12 }));
    },
    wave_clear() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, { dur: 0.22, vol: 0.14, type: 'triangle', at: i * 0.1 }));
    },
    pickup() {
      [880, 1320].forEach((f, i) => tone(f, { dur: 0.1, vol: 0.1, type: 'triangle', at: i * 0.06 }));
    },
    perk() {
      [523, 784, 1047].forEach((f, i) => tone(f, { dur: 0.16, vol: 0.12, type: 'triangle', at: i * 0.08 }));
    },
    radio() {
      noise({ dur: 0.12, vol: 0.06, freq: 2500, type: 'bandpass' });
    },
    flak() {
      noise({ dur: 0.25, vol: 0.18, freq: 600, sweep: -300 });
    },
    launch() {
      noise({ dur: 1.4, vol: 0.12, freq: 1500, type: 'bandpass', sweep: -900 });
    },
    enemyHit() {
      // tiếng "tách" khi đạn trúng địch, gộp tối đa mỗi 0,07 s
      if (ctx.currentTime - hitT < 0.07) return;
      hitT = ctx.currentTime;
      tone(2400, { dur: 0.03, vol: 0.06, type: 'square' });
    },
    kill(e) {
      const base = 660 * (1 + Math.min(4, (e.mult ?? 1) - 1) * 0.12);
      [base, base * 1.5].forEach((f, i) => tone(f, { dur: 0.12, vol: 0.12, type: 'triangle', at: i * 0.08 }));
    },
    // Giao đầu, né sát nút: tiếng rít lướt qua (Doppler).
    merge() {
      noise({ dur: 0.9, vol: 0.55, freq: 2600, type: 'bandpass', sweep: -2200 });
      tone(320, { dur: 0.7, vol: 0.12, type: 'sawtooth', slide: -180 });
    },
    nearMiss() {
      noise({ dur: 0.7, vol: 0.5, freq: 3600, type: 'bandpass', sweep: -3000 });
    },
    lockWarn() {
      [600, 900].forEach((f, i) => tone(f, { dur: 0.09, vol: 0.12, type: 'square', at: i * 0.1 }));
    },
    maneuver(e) {
      if (e.player) noise({ dur: 1.1, vol: 0.22, freq: 700, type: 'bandpass', sweep: 600 });
    },
    dodge() {
      tone(500, { dur: 0.25, vol: 0.1, type: 'triangle', slide: 700 });
    },
    baseWarn() {
      [700, 520, 700, 520].forEach((f, i) => tone(f, { dur: 0.16, vol: 0.12, type: 'sawtooth', at: i * 0.18 }));
    },
    baseHit() {
      noise({ dur: 2, vol: 0.8, freq: 500, sweep: -400 });
      tone(40, { dur: 1.2, vol: 0.6, type: 'sine', slide: -15 });
    },
    over() {
      [392, 330, 262].forEach((f, i) => tone(f, { dur: 0.4, vol: 0.15, type: 'triangle', at: i * 0.25 }));
    },
  };

  return {
    get muted() {
      return muted;
    },
    unlock() {
      if (!ctx && !init()) return;
      if (ctx.state === 'suspended') ctx.resume();
      running = true;
    },
    setMuted(m) {
      muted = m;
      localStorage.setItem(MUTE_KEY, m ? '1' : '0');
      if (ctx) master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.05);
    },
    pause() {
      running = false;
      if (ctx?.state === 'running') ctx.suspend();
    },
    resume() {
      if (!ctx) return;
      running = true;
      ctx.resume();
    },
    /** Mỗi khung hình: tiếng động cơ theo tốc độ; bíp khoá mục tiêu; còi báo tên lửa địch. */
    update(g, dt) {
      if (!ctx || !running) return;
      const now = ctx.currentTime;
      const playing = g && !g.over;
      const p = g?.player;
      // F-35B bay treo: tốc độ gần 0 nhưng động cơ và quạt nâng chạy gần hết công suất.
      const k = playing ? Math.max((p.speed - g.spec.stats.cruise * 0.55) / g.spec.stats.max, (p.fan ?? 0) * 0.75) : 0;
      jet.out.gain.setTargetAtTime(playing ? 0.18 + k * 0.25 + (p.boosting ? 0.12 : 0) : 0, now, 0.15);
      jet.lp.frequency.setTargetAtTime(400 + k * 900 + (playing && p.boosting ? 900 : 0), now, 0.15);
      jet.hum.frequency.setTargetAtTime(60 + k * 60, now, 0.2);
      if (!playing) return;
      beepT -= dt;
      if (g.warn.missile) {
        if (beepT <= 0) {
          beepT = 0.16;
          tone(1000, { dur: 0.08, vol: 0.14, type: 'square' });
        }
      } else if (g.warn.locked) {
        // Cảnh báo bị radar khoá: bíp đôi chậm hơn còi tên lửa.
        if (beepT <= 0) {
          beepT = 0.45;
          tone(620, { dur: 0.07, vol: 0.1, type: 'square' });
          tone(620, { dur: 0.07, vol: 0.1, type: 'square', at: 0.1 });
        }
      } else if (p.lock.target && !p.lock.locked && beepT <= 0) {
        beepT = 0.22;
        tone(880, { dur: 0.05, vol: 0.07, type: 'square' });
      }
    },
    fx(e) {
      if (ctx && running) SFX[e.type]?.(e);
    },
  };
}

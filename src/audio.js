// Âm thanh tổng hợp bằng WebAudio, không dùng file. Gọi unlock() trong sự kiện bấm của người dùng.
//
// Lớp liên tục (chạy suốt, chỉnh âm lượng mỗi khung hình):
//   động cơ = tiếng gầm trầm (nhiễu nâu) + luồng phụt (nhiễu hồng) + tiếng hú tua-bin (sóng sin) + buồng đốt tăng lực
//   (tiếng lách tách và rền thấp); vòng tua đuổi theo cần ga có độ trễ như động cơ thật.
//   gió theo tốc độ, rung khung khi kéo G lớn; trong buồng lái tiếng ngoài bị kính chặn bớt âm cao, thêm tiếng thở
//   qua mặt nạ dưỡng khí và tiếng xì của bộ quần áo chống G.
//   pháo: một vòng đệm 100 phát/giây (pháo nòng xoay) mở đóng theo sự kiện `gun`.
//   hai giọng máy bay bay ngang qua (gần nhất) và một giọng tên lửa lao tới, có Doppler và trái phải.
// Tiếng một lần có vị trí (nổ, pháo cao xạ, phóng tên lửa) nhỏ dần và tối dần theo khoảng cách, tới trễ theo tốc độ âm
// thanh, có tiếng vang ngoài trời (phản xạ mặt biển, núi) tạo bằng đáp ứng xung sinh sẵn.

import { clamp, forwardOf } from './math.js';
import { createMusic, intensityOf } from './music.js';
import { CALLOUTS, createCallouts } from './callouts.js';

const MUTE_KEY = 'sky-guardian:muted';
const MUSIC_KEY = 'sky-guardian:music';
const SOUND = 343; // m/s
const LEVEL = 0.85;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function createAudio() {
  let ctx = null;
  let master, bus, verb;
  let B = null; // bộ đệm sinh sẵn
  let V = null; // các lớp liên tục
  let muted = localStorage.getItem(MUTE_KEY) === '1';
  let musicOn = localStorage.getItem(MUSIC_KEY) !== '0';
  let music = null;
  let liveBefore = 0;
  let running = false;
  let spoke = false;
  let beepT = 0;
  let breathT = 1;
  let breathIn = true;
  let thr = 0.5;
  let ab = 0;
  let burnOn = false;
  let burnOff = 9;
  let inside = false;
  let warbleHi = false;
  const painters = new Set();
  const callouts = createCallouts();
  let calloutG = null;
  let speechVoice = null;
  // người nghe (máy bay người chơi), cập nhật mỗi khung hình
  const L = { x: 0, y: 0, z: 0, rx: 1, rz: 0, yaw: 0, pitch: 0, bank: 0, vx: 0, vy: 0, vz: 0 };

  // ---------- bộ đệm ----------

  function buffers(sr) {
    const make = (sec, ch = 1) => ctx.createBuffer(ch, Math.floor(sr * sec), sr);
    const white = make(2);
    const pink = make(2);
    const brown = make(2);
    const w = white.getChannelData(0);
    const pk = pink.getChannelData(0);
    const br = brown.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < w.length; i++) {
      const x = Math.random() * 2 - 1;
      w[i] = x;
      // nhiễu hồng (bộ lọc Paul Kellet), nhiễu nâu (tích phân rò)
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
      pk[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
      b6 = x * 0.115926;
      last = (last + 0.02 * x) / 1.02;
      br[i] = last * 3.5;
    }
    // tiếng lách tách của buồng đốt tăng lực: xung ngẫu nhiên thưa, biên độ lệch nhiều
    const crack = make(2);
    const c = crack.getChannelData(0);
    for (let i = 0; i < c.length; i++) {
      if (Math.random() < 0.0016) {
        const a = Math.pow(Math.random(), 2.2) * (Math.random() < 0.5 ? -1 : 1);
        const len = Math.floor(sr * (0.0015 + Math.random() * 0.006));
        for (let k = 0; k < len && i + k < c.length; k++) c[i + k] += a * Math.exp(-k / (len * 0.3)) * (Math.random() * 2 - 1);
      }
    }
    // pháo nòng xoay 6000 phát/phút: 100 xung mỗi giây, mỗi xung = tiếng nổ đanh + cú đạp trầm
    const gun = make(1);
    const gd = gun.getChannelData(0);
    for (let n = 0; n < 100; n++) {
      const s0 = Math.floor((n / 100) * gd.length + (Math.random() - 0.5) * sr * 0.0008);
      const a = 0.75 + Math.random() * 0.25;
      for (let k = 0; k < sr * 0.009; k++) {
        const i = s0 + k;
        if (i < 0 || i >= gd.length) continue;
        const t = k / sr;
        gd[i] += a * ((Math.random() * 2 - 1) * Math.exp(-t / 0.0011) * 0.8 + Math.sin(2 * Math.PI * 140 * t) * Math.exp(-t / 0.004));
      }
    }
    // đáp ứng xung ngoài trời: vài phản xạ sớm rồi đuôi vang tối dần
    const ir = make(3, 2);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let y = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / sr;
        const a = 0.55 * Math.exp(-t * 1.6) + 0.04;
        y += a * ((Math.random() * 2 - 1) - y);
        d[i] = y * Math.exp(-t * 2.1) * Math.min(1, t / 0.02);
      }
      for (let r = 0; r < 7; r++) {
        const i = Math.floor(sr * (0.03 + Math.random() * 0.3));
        d[i] += (Math.random() < 0.5 ? -1 : 1) * (0.5 - r * 0.05);
      }
    }
    return { sr, white, pink, brown, crack, gun, ir };
  }

  // ---------- nút tiện dụng ----------

  const gainN = (v = 0) => {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
  };
  const filt = (type, f, Q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = Q;
    return b;
  };
  const loop = (buf, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(0, Math.random() * buf.duration);
    return s;
  };
  const panN = () => (ctx.createStereoPanner ? ctx.createStereoPanner() : gainN(1));
  const set = (param, v, tau = 0.08) => param.setTargetAtTime(v, ctx.currentTime, tau);

  function init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    B = buffers(ctx.sampleRate);
    master = gainN(muted ? 0 : LEVEL);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;
    master.connect(comp).connect(ctx.destination);
    bus = gainN(1);
    bus.connect(master);
    verb = ctx.createConvolver();
    verb.buffer = B.ir;
    verb.connect(gainN(0.55)).connect(master);
    music = createMusic(ctx, master, verb);
    music.setOn(musicOn);

    // động cơ: mọi lớp đi qua bộ lọc "kính buồng lái"
    const cabin = filt('lowpass', 16000, 0.5);
    cabin.connect(bus);
    const engVerb = gainN(0.06);
    cabin.connect(engVerb).connect(verb);
    const layer = (src, f, v = 0) => {
      const g = gainN(v);
      src.connect(f).connect(g).connect(cabin);
      return { f, g };
    };
    const rumble = layer(loop(B.brown), filt('lowpass', 160));
    // Dải rền thân máy bay: lấp khoảng trống giữa tiếng rung trầm và tiếng phụt cao,
    // để động cơ phản lực có khối lượng thay vì chỉ nghe như tiếng nhiễu.
    const growl = layer(loop(B.pink, 0.82), filt('bandpass', 260, 0.9));
    const roar = layer(loop(B.pink), filt('bandpass', 700, 0.6));
    // Tiếng khí bị nén qua cửa hút: dải nhiễu hẹp đổi theo vòng tua, thêm chất gió rít vào tiếng hú sin.
    const intake = layer(loop(B.pink, 0.93), filt('bandpass', 1500, 1.15));
    const burnCrack = layer(loop(B.crack), filt('bandpass', 1400, 0.5));
    const burnLow = layer(loop(B.brown, 0.7), filt('lowpass', 90));
    // tiếng hú tua-bin: hai sin lệch nhau tạo phách + một hoạ âm dưới
    const whineG = gainN(0);
    const whineF = [1, 1.007, 0.5].map((m, i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sine';
      o.frequency.value = 2000 * m;
      const g = gainN(i === 2 ? 0.4 : 1);
      o.connect(g).connect(whineG);
      o.start();
      return { o, m };
    });
    whineG.connect(filt('highpass', 700)).connect(bus);
    // gió (không qua kính: trong buồng lái tiếng gió lùa quanh kính còn to hơn)
    const wind = { f: filt('bandpass', 600, 0.8), g: gainN(0) };
    loop(B.white).connect(wind.f).connect(wind.g).connect(bus);
    const buffet = { g: gainN(0) };
    loop(B.brown, 0.5).connect(filt('lowpass', 70)).connect(buffet.g).connect(bus);
    // pháo
    const gun = { f: filt('lowpass', 7000, 0.4), g: gainN(0) };
    loop(B.gun).connect(gun.f).connect(gun.g).connect(bus);
    // giọng có vị trí: máy bay bay ngang qua ×2, tên lửa lao tới
    const voice = (buf, type, f, Q) => {
      const v = { f: filt(type, f, Q), g: gainN(0), p: panN() };
      loop(buf).connect(v.f).connect(v.g).connect(v.p).connect(bus);
      return v;
    };
    const fly = [voice(B.pink, 'bandpass', 600, 0.9), voice(B.pink, 'bandpass', 600, 0.9)];
    const inbound = voice(B.white, 'bandpass', 1600, 3);
    // mưa: tiếng rào rào ngoài trời; trong buồng lái là tiếng hạt nước lộp độp gõ lên kính
    const rain = { g: gainN(0) };
    loop(B.pink, 1.3).connect(filt('highpass', 900)).connect(filt('lowpass', 6500)).connect(rain.g).connect(bus);
    const patter = { g: gainN(0) };
    loop(B.crack, 2.2).connect(filt('bandpass', 2600, 0.7)).connect(patter.g).connect(bus);
    V = { cabin, rumble, growl, roar, intake, burnCrack, burnLow, whineG, whineF, wind, buffet, gun, fly, inbound, rain, patter };
    return true;
  }

  // ---------- tiếng một lần ----------

  /** Vị trí nguồn → độ to, độ trễ, độ tối, trái phải, lượng vang. Không có vị trí = ngay bên người nghe. */
  function spot(pos, delay = 0) {
    if (!pos) return { at: delay, vol: 1, lp: 20000, pan: 0, send: 0.12, d: 0, x: L.x, y: L.y, z: L.z };
    const dx = pos.x - L.x;
    const dy = pos.y - L.y;
    const dz = pos.z - L.z;
    const d = Math.hypot(dx, dy, dz);
    const h = Math.hypot(dx, dz) || 1;
    return {
      at: delay + Math.min(d / SOUND, 2.5),
      vol: 1 / (1 + d / 110),
      lp: Math.max(380, 20000 * Math.exp(-d / 1500)),
      pan: Math.max(-0.9, Math.min(0.9, ((dx * L.rx + dz * L.rz) / h) * Math.min(1, d / 30))),
      send: 0.15 + Math.min(0.75, d / 2500),
      d,
      x: pos.x,
      y: pos.y,
      z: pos.z,
    };
  }

  /** Điểm vào cho tiếng một lần: lọc theo khoảng cách → định vị HRTF 3D → loa, kèm nhánh vang. */
  function out(s) {
    const lp = filt('lowpass', s.lp, 0.5);
    const g = gainN(s.vol);
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 1;
    p.maxDistance = 100000;
    p.rolloffFactor = 0; // âm lượng đã suy giảm theo khoảng cách trong spot(); giữ riêng định vị 3D.
    const tAt = ctx.currentTime + s.at;
    if (p.positionX) {
      p.positionX.setValueAtTime(s.x, tAt);
      p.positionY.setValueAtTime(s.y, tAt);
      p.positionZ.setValueAtTime(s.z, tAt);
    } else p.setPosition(s.x, s.y, s.z);
    lp.connect(g).connect(p).connect(bus);
    const send = gainN(s.send);
    g.connect(send).connect(verb);
    const t = ctx.currentTime + s.at + 6;
    setTimeout(() => [lp, g, p, send].forEach((n) => n.disconnect()), (t - ctx.currentTime) * 1000);
    return lp;
  }

  function env(g, t, vol, attack, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function tone(freq, { dur = 0.12, type = 'square', vol = 0.15, at = 0, slide = 0, attack = 0.008, to = bus } = {}) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = gainN(0);
    env(g, t, vol, attack, dur);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function noise({ buf = 'white', dur = 0.3, vol = 0.4, freq = 800, Q = 0.7, type = 'lowpass', at = 0, sweep = 0, attack = 0.004, to = bus } = {}) {
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = B[buf];
    const f = filt(type, freq, Q);
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(30, freq + sweep), t + dur);
    const g = gainN(0);
    env(g, t, vol, attack, dur);
    src.connect(f).connect(g).connect(to);
    src.start(t, Math.random() * (B[buf].duration - dur - 0.1 > 0 ? B[buf].duration - dur - 0.1 : 0));
    src.stop(t + dur + 0.05);
  }

  /** Vụ nổ: tiếng nứt đanh (chỉ nghe rõ khi gần) + khối nổ + cú dội hạ âm + đuôi rền + mảnh vỡ lách tách. */
  function blast(pos, big, delay = 0, scale = 1) {
    const s = spot(pos, delay);
    const to = out(s);
    const k = (big ? 1.25 : 0.85) * scale;
    noise({ dur: 0.1, vol: 0.9 * k, freq: 2200, type: 'highpass', at: s.at, to });
    noise({ buf: 'brown', dur: big ? 2.6 : 1.5, vol: 1.6 * k, freq: 1100, sweep: -980, at: s.at, attack: 0.006, to });
    tone(big ? 46 : 60, { dur: big ? 1.5 : 1, vol: 0.9 * k, type: 'sine', slide: -26, at: s.at, attack: 0.01, to });
    noise({ buf: 'brown', dur: big ? 4.5 : 2.8, vol: 0.5 * k, freq: 240, at: s.at + 0.12, attack: 0.35, to });
    if (s.d < 900) noise({ buf: 'crack', dur: 1.4, vol: 0.9 * k, freq: 2400, type: 'bandpass', at: s.at + 0.05, attack: 0.02, to });
  }

  let gunHot = false;
  let gunTimer = 0;
  let hitT = 0;
  const SFX = {
    gun() {
      // giữ cổng pháo mở 0,1 s sau mỗi phát; loạt bắn liền thành tiếng rền liên tục
      const now = ctx.currentTime;
      const g = V.gun.g.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(inside ? 0.45 : 0.6, now, 0.008);
      g.setTargetAtTime(0, now + 0.1, 0.03);
      if (!gunHot) tone(95, { dur: 0.12, vol: 0.35, type: 'sine', slide: -30 });
      gunHot = true;
      clearTimeout(gunTimer);
      gunTimer = setTimeout(() => (gunHot = false), 160);
    },
    enemyGun(e) {
      const s = spot(e.pos);
      const src = ctx.createBufferSource();
      src.buffer = B.gun;
      src.playbackRate.value = 0.6; // pháo cỡ lớn bắn chậm hơn
      const f = filt('bandpass', 900, 0.6);
      const g = gainN(0.8);
      src.connect(f).connect(g).connect(out(s));
      const t = ctx.currentTime + s.at;
      src.start(t, Math.random() * 0.5);
      src.stop(t + 0.3);
    },
    missile(e) {
      if (e.enemy && !e.sam) {
        // tên lửa địch rời bệ: nghe xa, chủ yếu báo bằng còi cảnh báo
        noise({ dur: 1.4, vol: 0.12, freq: 1800, type: 'bandpass', sweep: -1200 });
        return;
      }
      if (e.sam) return; // tiếng phóng ở sự kiện launch (có vị trí)
      const v = e.ally ? 0.35 : 1;
      // tiếng nhả khoá giá treo, rồi động cơ tên lửa gầm lên và xa dần (tụt tông)
      tone(150, { dur: 0.07, vol: 0.45 * v, type: 'square', slide: -90 });
      noise({ dur: 0.06, vol: 0.5 * v, freq: 900, type: 'bandpass' });
      noise({ dur: 2.4, vol: 0.7 * v, freq: 2600, Q: 0.8, type: 'bandpass', sweep: -2100, at: 0.06, attack: 0.04 });
      noise({ buf: 'brown', dur: 1.6, vol: 0.9 * v, freq: 600, sweep: -450, at: 0.06, attack: 0.03 });
      noise({ buf: 'crack', dur: 1.2, vol: 0.5 * v, freq: 3000, type: 'bandpass', at: 0.08, attack: 0.02 });
    },
    launch(e) {
      const s = spot(e.pos);
      const to = out(s);
      noise({ buf: 'brown', dur: 3.2, vol: 1.4, freq: 700, sweep: -400, at: s.at, attack: 0.05, to });
      noise({ dur: 2.6, vol: 0.6, freq: 1600, type: 'bandpass', sweep: -900, at: s.at, attack: 0.05, to });
    },
    explode(e) {
      blast(e.pos, e.big, e.delay ?? 0, e.small ? 0.5 : 1);
    },
    // vụ nổ hạt nhân: ánh sáng tới ngay, tiếng tới trễ theo khoảng cách (tối đa 9 giây) rồi rền rất lâu
    nuke(e) {
      const s = spot(e.pos);
      const d = Math.hypot(e.pos.x - L.x, e.pos.y - L.y, e.pos.z - L.z);
      s.at = Math.min(d / SOUND, 9);
      s.vol = 1;
      s.lp = 9000;
      // chuỗi riêng (out() tự ngắt sau 6 giây, quá ngắn cho tiếng rền này)
      const to = filt('lowpass', 9000, 0.5);
      const gn = gainN(1);
      const send = gainN(0.6);
      to.connect(gn).connect(bus);
      gn.connect(send).connect(verb);
      setTimeout(() => [to, gn, send].forEach((n) => n.disconnect()), (s.at + 18) * 1000);
      noise({ dur: 0.25, vol: 1.6, freq: 900, type: 'highpass', at: s.at, to });
      noise({ buf: 'brown', dur: 9, vol: 2.6, freq: 420, sweep: -340, at: s.at, attack: 0.01, to });
      tone(34, { dur: 7, vol: 1.6, type: 'sine', slide: -16, at: s.at, attack: 0.02, to });
      tone(52, { dur: 3, vol: 0.9, type: 'triangle', slide: -30, at: s.at, to });
      // tiếng rền vọng lại từ núi, biển
      for (let i = 1; i <= 4; i++) noise({ buf: 'brown', dur: 3, vol: 1.2 / i, freq: 300, sweep: -200, at: s.at + i * 1.4, attack: 0.3, to });
    },
    // pháo xe tăng, pháo tự hành: tiếng nổ đanh đầu nòng + tiếng dội
    cannon(e) {
      const s = spot(e.pos);
      const to = out(s);
      const k = e.big ? 1.3 : 1;
      noise({ dur: 0.08, vol: 1.1 * k, freq: 1500, type: 'highpass', at: s.at, to });
      noise({ buf: 'brown', dur: 1.1 * k, vol: 1.4 * k, freq: 700, sweep: -560, at: s.at, attack: 0.004, to });
      tone(70, { dur: 0.6, vol: 0.7 * k, type: 'sine', slide: -30, at: s.at, to });
    },
    // pháo binh trên mặt trận xa: chỉ còn tiếng ùng trầm và tiếng vang kéo dài
    front(e) {
      const s = spot(e.pos);
      const to = out(s);
      const k = (e.big ? 1.6 : 1) * 2.2;
      noise({ buf: 'brown', dur: 2.2, vol: 1.2 * k, freq: 260, sweep: -180, at: s.at, attack: 0.02, to });
      tone(42, { dur: 1.4, vol: 0.8 * k, type: 'sine', slide: -14, at: s.at, attack: 0.02, to });
    },
    flak(e) {
      const s = spot(e.pos);
      const to = out(s);
      noise({ dur: 0.06, vol: 0.9, freq: 1800, type: 'highpass', at: s.at, to });
      noise({ buf: 'brown', dur: 0.8, vol: 1.1, freq: 600, sweep: -380, at: s.at, to });
      tone(72, { dur: 0.45, vol: 0.5, type: 'sine', slide: -30, at: s.at, to });
    },
    hit(e) {
      // đạn xuyên vỏ: va đập kim loại có cộng hưởng không hoà âm + cú thịch + mảnh vụn
      const k = Math.min(1.3, 0.6 + (e.amount ?? 10) / 25);
      noise({ dur: 0.1, vol: 0.8 * k, freq: 2800, Q: 1.4, type: 'bandpass' });
      [430, 1170, 1990, 2810].forEach((f, i) => tone(f, { dur: 0.35 - i * 0.05, vol: 0.06 * k, type: 'sine', attack: 0.002 }));
      tone(90, { dur: 0.18, vol: 0.55 * k, type: 'sine', slide: -40 });
      noise({ buf: 'crack', dur: 0.4, vol: 0.6 * k, freq: 3500, type: 'bandpass', at: 0.02 });
    },
    flare(e) {
      if (e.enemy) return;
      // mồi nhiệt phóng từng cặp: tiếng bụp của ống phóng + xì cháy
      for (let i = 0; i < 2; i++) {
        tone(210, { dur: 0.07, vol: 0.4, type: 'sine', slide: -130, at: i * 0.12 });
        noise({ dur: 0.05, vol: 0.35, freq: 1200, type: 'bandpass', at: i * 0.12 });
        noise({ dur: 0.6, vol: 0.14, freq: 3000, type: 'highpass', at: i * 0.12 + 0.03, attack: 0.03 });
      }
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
      // Bộ đàm: tiếng mở sóng, nền nhiễu hẹp và tiếng đóng sóng cuối câu.
      tone(1180, { dur: 0.018, vol: 0.045, type: 'square' });
      noise({ dur: 0.11, vol: 0.045, freq: 2100, Q: 1.6, type: 'bandpass', at: 0.02, attack: 0.004 });
      noise({ dur: 0.045, vol: 0.035, freq: 1700, Q: 1.8, type: 'bandpass', at: 0.16, attack: 0.003 });
      tone(820, { dur: 0.025, vol: 0.025, type: 'square', at: 0.16 });
    },
    enemyHit() {
      // tiếng "tách" khi đạn trúng địch, gộp tối đa mỗi 0,07 s
      if (ctx.currentTime - hitT < 0.07) return;
      hitT = ctx.currentTime;
      noise({ dur: 0.03, vol: 0.12, freq: 3800, Q: 1.5, type: 'bandpass' });
      tone(2400, { dur: 0.025, vol: 0.035, type: 'square' });
    },
    kill(e) {
      const base = 660 * (1 + Math.min(4, (e.mult ?? 1) - 1) * 0.12);
      [base, base * 1.5].forEach((f, i) => tone(f, { dur: 0.12, vol: 0.1, type: 'triangle', at: 0.15 + i * 0.08 }));
      // mỗi chiến công kèm theo một tiếng chuông cao, ngân theo nhịp dòng chữ trượt vào
      for (let i = 0; i < (e.feats ?? 0); i++) tone(base * 2 * (1 + i * 0.25), { dur: 0.18, vol: 0.06, type: 'sine', at: 0.32 + i * 0.14 });
    },
    // Giao đầu: máy bay địch vụt qua, tiếng gầm quét từ trước ra sau, tụt tông (Doppler).
    merge(e) {
      const s = spot(e.enemy?.pos);
      const p = panN();
      if (p.pan) {
        const t = ctx.currentTime;
        const side = s.pan >= 0 ? 1 : -1;
        p.pan.setValueAtTime(side * 0.2, t);
        p.pan.linearRampToValueAtTime(side * 0.9, t + 0.5);
        p.pan.linearRampToValueAtTime(side * 0.3, t + 1.3);
      }
      p.connect(bus);
      noise({ buf: 'pink', dur: 1.3, vol: 1.2, freq: 1900, Q: 0.8, type: 'bandpass', sweep: -1500, attack: 0.12, to: p });
      noise({ buf: 'brown', dur: 1.2, vol: 0.9, freq: 400, sweep: -250, attack: 0.1, to: p });
      tone(2600, { dur: 1, vol: 0.04, type: 'sine', slide: -1300, attack: 0.1, to: p });
      setTimeout(() => p.disconnect(), 2000);
    },
    nearMiss() {
      // tên lửa sượt qua: tiếng rít tụt tông rồi tiếng nổ chậm phía sau đã có ở explode
      noise({ dur: 0.8, vol: 0.7, freq: 3400, Q: 1.5, type: 'bandpass', sweep: -2800, attack: 0.05 });
      tone(1900, { dur: 0.7, vol: 0.05, type: 'sawtooth', slide: -1000, attack: 0.05 });
    },
    lockWarn() {
      [600, 900].forEach((f, i) => tone(f, { dur: 0.09, vol: 0.12, type: 'square', at: i * 0.1 }));
    },
    maneuver(e) {
      if (!e.player) return;
      // khung máy bay rung khi thao diễn gắt + gió rít
      noise({ buf: 'brown', dur: 1.3, vol: 0.7, freq: 120, attack: 0.2 });
      noise({ dur: 1.2, vol: 0.18, freq: 900, type: 'bandpass', sweep: 900, attack: 0.15 });
    },
    dodge() {
      tone(500, { dur: 0.25, vol: 0.1, type: 'triangle', slide: 700 });
    },
    baseWarn() {
      [700, 520, 700, 520].forEach((f, i) => tone(f, { dur: 0.16, vol: 0.12, type: 'sawtooth', at: i * 0.18 }));
    },
    baseHit() {
      blast(null, true, 0.4, 0.7);
    },
    gear(e) {
      // bơm thuỷ lực chạy rồi càng khoá vào vị trí
      noise({ buf: 'pink', dur: 2.2, vol: 0.12, freq: 380, Q: 1.2, type: 'bandpass', attack: 0.3 });
      tone(e.down ? 210 : 240, { dur: 2.1, vol: 0.03, type: 'sawtooth', slide: 40, attack: 0.3 });
      tone(80, { dur: 0.14, vol: 0.45, type: 'sine', at: 2.2 });
      noise({ dur: 0.08, vol: 0.4, freq: 900, type: 'bandpass', at: 2.2 });
    },
    chute(e) {
      // dù bung: tiếng vải phần phật rồi một cú giật khi dù phồng (rách thì chỉ có tiếng xé)
      noise({ buf: 'pink', dur: e.torn ? 0.5 : 0.9, vol: 0.35, freq: e.torn ? 1800 : 700, Q: 0.8, type: 'bandpass', attack: 0.05 });
      if (!e.torn) tone(60, { dur: 0.35, vol: 0.5, type: 'sine', slide: -20, at: 0.75 });
    },
    touchdown(e) {
      // lốp miết đường băng + cú thịch theo tốc độ chìm
      const k = Math.max(0.4, Math.min(1.3, (e.sink ?? 2) / 3));
      noise({ dur: 0.4, vol: 0.5 * k, freq: 2200, Q: 2, type: 'bandpass' });
      tone(1700, { dur: 0.25, vol: 0.05 * k, type: 'triangle', slide: -300 });
      tone(70, { dur: 0.3, vol: 0.6 * k, type: 'sine', slide: -25 });
    },
    trap() {
      // móc đuôi bắt cáp hãm: tiếng kim loại nặng + cáp rít
      noise({ buf: 'brown', dur: 2, vol: 0.9, freq: 300 });
      tone(55, { dur: 1.2, vol: 0.6, type: 'sine', slide: -20 });
      [310, 770].forEach((f) => tone(f, { dur: 0.5, vol: 0.06, type: 'sine', attack: 0.002 }));
      noise({ dur: 1.6, vol: 0.12, freq: 1300, Q: 3, type: 'bandpass', sweep: -700, at: 0.05 });
    },
    over() {
      [392, 330, 262].forEach((f, i) => tone(f, { dur: 0.4, vol: 0.15, type: 'triangle', at: 0.6 + i * 0.25 }));
    },
    lightning(e) {
      // sấm: tới trễ theo khoảng cách (tối đa 8 s), gần thì có tiếng xé trời đanh, xa chỉ còn tiếng rền
      const s = spot(e.pos);
      s.at = Math.min(e.d / SOUND, 8);
      s.vol = 1.6 / (1 + e.d / 1500);
      s.lp = Math.max(500, 9000 * Math.exp(-e.d / 2500));
      const to = out(s);
      if (e.d < 3500) noise({ dur: 0.35, vol: 1.2, freq: 1800, type: 'highpass', at: s.at, to });
      noise({ buf: 'brown', dur: 5.5, vol: 1.8, freq: 380, sweep: -250, at: s.at + 0.05, attack: 0.25, to });
      noise({ buf: 'brown', dur: 3.5, vol: 1.0, freq: 160, at: s.at + 0.9, attack: 0.6, to });
      tone(38, { dur: 2.5, vol: 0.6, type: 'sine', slide: -10, at: s.at + 0.1, attack: 0.2, to });
    },
  };

  /** Giọng cảnh báo: đọc tiếng Anh bằng giọng tổng hợp của trình duyệt, ưu tiên giọng nữ (như trên tiêm kích). */
  function speak(key) {
    const S = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
    if (!S || muted) return;
    if (!speechVoice) {
      const vs = S.getVoices().filter((v) => /^en/i.test(v.lang));
      speechVoice = vs.find((v) => /samantha|zira|karen|female|google us english|aria|jenny/i.test(v.name)) ?? vs[0] ?? null;
    }
    const u = new SpeechSynthesisUtterance(CALLOUTS[key].text);
    if (speechVoice) u.voice = speechVoice;
    u.lang = speechVoice?.lang ?? 'en-US';
    u.rate = 1.15;
    u.pitch = 1.05;
    u.volume = 0.95;
    // câu khẩn cấp hơn cắt ngang câu đang đọc
    S.cancel();
    SFX.radio();
    S.speak(u);
  }

  // ---------- mỗi khung hình ----------

  /** Hệ số Doppler cho nguồn ở pos với vận tốc v (người nghe là máy bay người chơi). */
  function doppler(pos, v, d) {
    const nx = (pos.x - L.x) / d;
    const ny = (pos.y - L.y) / d;
    const nz = (pos.z - L.z) / d;
    const towardL = L.vx * nx + L.vy * ny + L.vz * nz; // người nghe lao về phía nguồn
    const awayS = v.x * nx + v.y * ny + v.z * nz; // nguồn chạy xa người nghe
    return Math.max(0.5, Math.min(2, (SOUND + towardL) / (SOUND + awayS)));
  }

  function voiceAt(vc, src, baseF, loud) {
    if (!src) return set(vc.g.gain, 0, 0.15);
    const d = Math.max(1, Math.hypot(src.pos.x - L.x, src.pos.y - L.y, src.pos.z - L.z));
    const s = spot(src.pos);
    const fwd = forwardOf(src.yaw ?? 0, src.pitch ?? 0);
    const dir = src.dir ?? fwd;
    const v = { x: dir.x * src.speed, y: dir.y * src.speed, z: dir.z * src.speed };
    set(vc.g.gain, loud / (1 + Math.pow(d / 70, 1.5)), 0.06);
    set(vc.f.frequency, baseF * doppler(src.pos, v, d), 0.06);
    if (vc.p.pan) set(vc.p.pan, s.pan, 0.06);
  }

  function silence() {
    for (const k of ['rumble', 'growl', 'roar', 'intake', 'burnCrack', 'burnLow', 'wind', 'buffet', 'inbound', 'rain', 'patter']) set(V[k].g.gain, 0, 0.2);
    set(V.whineG.gain, 0, 0.2);
    for (const f of V.fly) set(f.g.gain, 0, 0.2);
  }

  return {
    get muted() {
      return muted;
    },
    get musicOn() {
      return musicOn;
    },
    setMusic(v) {
      musicOn = v;
      localStorage.setItem(MUSIC_KEY, v ? '1' : '0');
      music?.setOn(v);
    },
    /** Gọi lúc máy rảnh ở màn chọn máy bay: sinh sẵn tiếng nhiễu / tiếng pháo / bộ vang, để lần bấm đầu không bị khựng. */
    prepare() {
      // Dựng sẵn cả bộ âm thanh (mở thiết bị âm thanh tốn ~100 ms): trình duyệt giữ nó ở trạng thái tạm dừng,
      // lần chạm đầu tiên chỉ cần bật lên, không còn khựng ngay lúc bấm BAY.
      if (ctx) return;
      try {
        init();
      } catch {
        ctx = null;
      }
    },
    unlock() {
      // iOS chỉ cho đọc giọng nói sau một lần gọi trong sự kiện bấm của người dùng
      if (!spoke && typeof speechSynthesis !== 'undefined') speechSynthesis.speak(new SpeechSynthesisUtterance(''));
      spoke = true;
      if (!ctx && !init()) return;
      if (ctx.state === 'suspended') ctx.resume();
      running = true;
    },
    setMuted(m) {
      muted = m;
      localStorage.setItem(MUTE_KEY, m ? '1' : '0');
      if (ctx) master.gain.setTargetAtTime(m ? 0 : LEVEL, ctx.currentTime, 0.05);
    },
    pause() {
      running = false;
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
      if (ctx?.state === 'running') ctx.suspend();
    },
    resume() {
      if (!ctx) return;
      running = true;
      ctx.resume();
    },
    /** Mỗi khung hình. opts.view: 'cockpit' | 'chase'. */
    update(g, dt, opts = {}) {
      if (!ctx || !running) return;
      // nhạc: nhà chứa và luyện hạ cánh êm, đang đánh thì theo độ căng; dọn sạch đợt thì có câu nhạc chiến thắng
      music.update(!g || g.landing || g.mode === 'landing' ? 'menu' : g.over ? 'over' : 'play', intensityOf(g), dt);
      if (g && !g.over && !g.landing) {
        let live = 0;
        for (const e of g.enemies) if (e.hp > 0 && !e.gone) live++;
        if (liveBefore > 0 && live === 0) music.sting('clear');
        liveBefore = live;
      } else liveBefore = 0;
      const playing = g && !g.over;
      if (!playing) return silence();
      const p = g.player;
      inside = opts.view === 'cockpit';
      const f = forwardOf(p.yaw, p.pitch);
      Object.assign(L, { x: p.pos.x, y: p.pos.y, z: p.pos.z, rx: Math.cos(p.yaw), rz: Math.sin(p.yaw), yaw: p.yaw, pitch: p.pitch, bank: p.bank, vx: f.x * p.speed, vy: f.y * p.speed, vz: f.z * p.speed });
      const ear = ctx.listener;
      const right = { x: Math.cos(p.yaw), y: 0, z: Math.sin(p.yaw) };
      const upBase = { x: -Math.sin(p.yaw) * Math.sin(p.pitch), y: Math.cos(p.pitch), z: Math.cos(p.yaw) * Math.sin(p.pitch) };
      const up = { x: upBase.x * Math.cos(p.bank) - right.x * Math.sin(p.bank), y: upBase.y * Math.cos(p.bank) - right.y * Math.sin(p.bank), z: upBase.z * Math.cos(p.bank) - right.z * Math.sin(p.bank) };
      if (ear.positionX) {
        set(ear.positionX, p.pos.x, 0.035); set(ear.positionY, p.pos.y, 0.035); set(ear.positionZ, p.pos.z, 0.035);
        set(ear.forwardX, f.x, 0.035); set(ear.forwardY, f.y, 0.035); set(ear.forwardZ, f.z, 0.035);
        set(ear.upX, up.x, 0.035); set(ear.upY, up.y, 0.035); set(ear.upZ, up.z, 0.035);
      } else {
        ear.setPosition(p.pos.x, p.pos.y, p.pos.z);
        ear.setOrientation(f.x, f.y, f.z, up.x, up.y, up.z);
      }

      // cần ga → vòng tua (tăng chậm hơn giảm một chút, như tua-bin có quán tính); buồng đốt tăng lực bắt lửa trễ
      const st = g.spec.stats;
      const spd = clamp01(p.speed / st.max);
      const want = p.boosting ? 1 : Math.max(0.42 + spd * 0.45, (p.fan ?? 0) * 0.95);
      thr += (want - thr) * Math.min(1, dt * (want > thr ? 1.1 : 1.6));
      ab += ((p.boosting ? 1 : 0) - ab) * Math.min(1, dt * (p.boosting ? 3 : 5));
      // buồng đốt tăng lực bén lửa (sau khi đã tắt ~1 giây): một tiếng "bụp" trầm dội vào thân, rồi tiếng gầm mới lên
      if (p.boosting && !burnOn && burnOff > 1) {
        const k = inside ? 0.8 : 1;
        tone(48, { dur: 0.45, vol: 0.55 * k, type: 'sine', slide: -14, attack: 0.012 });
        noise({ buf: 'brown', dur: 0.55, vol: 0.9 * k, freq: 520, sweep: -380, attack: 0.01 });
        noise({ buf: 'pink', dur: 0.18, vol: 0.25 * k, freq: 1800, type: 'bandpass', Q: 0.8, attack: 0.004 });
      }
      if (p.boosting) burnOff = 0;
      else burnOff += dt;
      burnOn = p.boosting;
      const gl = p.gl ?? 1;
      const pull = clamp01((gl - 4.5) / 4);

      // Kính và thân máy bay làm dịu âm cao, nhưng vẫn để tiếng tua-bin còn rõ trong buồng lái.
      set(V.cabin.frequency, inside ? 2800 : 16000, 0.15);
      // Nghe từ bên ngoài, tiếng động cơ đổi theo hướng: phía trước là tiếng hú của quạt nén ở cửa hút gió
      // (vài kHz, chói), phía sau là tiếng gầm của luồng phụt (mạnh nhất lệch ~40° sau đuôi, trầm và lách tách
      // khi bật đốt sau). Rền tần số thấp lan đều mọi hướng.
      const fr = inside ? 0 : clamp(opts.front ?? -0.9, -1, 1);
      const front = Math.max(0, fr);
      const rear = clamp01(1 - Math.abs(fr + 0.77) * 1.3);
      const jet = inside ? 1 : 0.5 + rear * 0.65;
      set(V.rumble.g.gain, 0.3 + thr * 0.35 + ab * 0.5);
      set(V.growl.g.gain, (0.11 + thr * 0.14 + ab * 0.17) * jet);
      set(V.growl.f.frequency, 180 + thr * 150 + ab * 120);
      set(V.roar.g.gain, (0.08 + thr * 0.22 + ab * 0.28) * jet);
      set(V.roar.f.frequency, (350 + thr * 850 + ab * 450) * (1 - rear * 0.18));
      const spoolFlutter = 0.94 + Math.sin(ctx.currentTime * (8 + thr * 10)) * 0.025 + Math.sin(ctx.currentTime * 17.3) * 0.015;
      set(V.intake.g.gain, (inside ? 0.025 : 0.018 + front * 0.105) * (0.35 + thr * 0.65) * spoolFlutter);
      set(V.intake.f.frequency, 1050 + thr * 1050 + ab * 420 + front * 420);
      set(V.burnCrack.g.gain, ab * (inside ? 0.6 : 1.1 * (0.35 + rear * 0.75)));
      set(V.burnLow.g.gain, ab * 0.8);
      for (const w of V.whineF) set(w.o.frequency, (1300 + thr * 2900) * w.m, 0.12);
      set(V.whineG.gain, (inside ? 0.016 : 0.009 * (0.6 + front * 2.2)) * (0.3 + thr));
      const turb = p.turb ?? 0;
      set(V.wind.g.gain, (inside ? 0.22 : 0.12) * spd * spd + (p.gear ?? 0) * 0.06 + pull * 0.12 + turb * 0.08);
      set(V.wind.f.frequency, 380 + spd * 1500 + pull * 400 + turb * 300);
      set(V.buffet.g.gain, pull * (0.5 + spd) * 0.9 + (p.gear ?? 0) * 0.15 * spd + turb * 0.5);
      const wet = g.weather?.rain ?? 0;
      set(V.rain.g.gain, wet * (inside ? 0.05 : 0.14), 0.4);
      set(V.patter.g.gain, inside ? wet * (0.25 + spd * 0.35) : 0, 0.4);
      if (!gunHot) set(V.gun.f.frequency, inside ? 1800 : 7000, 0.05);

      // thở qua mặt nạ (chỉ trong buồng lái), nhịp đều
      breathT -= dt;
      if (inside && breathT <= 0) {
        const period = 3.6;
        const dur = period * (breathIn ? 0.38 : 0.45);
        noise({ dur, vol: breathIn ? 0.03 : 0.025, freq: breathIn ? 1400 : 800, Q: 0.9, type: 'bandpass', attack: dur * 0.4 });
        breathT = breathIn ? period * 0.42 : period * 0.58;
        breathIn = !breathIn;
      }

      // giọng cảnh báo
      if (g !== calloutG) {
        callouts.reset();
        calloutG = g;
      }
      if (!g.landing && !g.cine) {
        const say = callouts.step(g, ctx.currentTime);
        if (say) speak(say);
      }

      // máy bay quanh mình: hai chiếc gần nhất (không tính mục tiêu mặt đất, tàu)
      const near = [];
      for (const list of [g.enemies, g.allies]) {
        for (const e of list ?? []) {
          if (e.ground || e.ship || e.gone || !(e.hp > 0) || !e.speed) continue;
          const d = Math.hypot(e.pos.x - L.x, e.pos.y - L.y, e.pos.z - L.z);
          if (d < 1800) near.push([d, e]);
        }
      }
      near.sort((a, b) => a[0] - b[0]);
      V.fly.forEach((vc, i) => {
        const e = near[i]?.[1];
        voiceAt(vc, e, e && (e.kind === 'bomber' || e.kind === 'awacs' || e.kind === 'escortee') ? 320 : 650, 0.9);
      });
      // tên lửa đang lao về phía mình: tiếng rít cao dần (Doppler) khi tới gần
      let mis = null;
      let md = 1500;
      for (const m of g.missiles ?? []) {
        if (!m.atPlayer) continue;
        const d = Math.hypot(m.pos.x - L.x, m.pos.y - L.y, m.pos.z - L.z);
        if (d < md) (md = d), (mis = m);
      }
      voiceAt(V.inbound, mis, 1500, 0.7);

      // máy thu cảnh báo radar (RWR): radar địch mới quét trúng mình thì kêu "tít tít" ngắn một lần
      for (const e of g.enemies) {
        const on = e.target === p && e.hp > 0 && !e.gone && Math.hypot(e.pos.x - L.x, e.pos.z - L.z) < 9000;
        if (on && !painters.has(e)) {
          painters.add(e);
          [0, 0.07, 0.14].forEach((a) => tone(2400, { dur: 0.035, vol: 0.05, type: 'square', at: a }));
        } else if (!on) painters.delete(e);
      }
      // còi cảnh báo: tên lửa đang lao tới = tiếng réo hai tông xen kẽ rất nhanh
      beepT -= dt;
      if (g.warn.missile) {
        if (beepT <= 0) {
          beepT = 0.085;
          warbleHi = !warbleHi;
          tone(warbleHi ? 1350 : 950, { dur: 0.075, vol: 0.12, type: 'square', attack: 0.003 });
        }
      } else if (g.warn.locked) {
        // bị radar khoá: bíp đôi chậm hơn còi tên lửa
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
      if (!ctx || !running) return;
      if (e.type === 'wave') music.sting('wave');
      else if (e.type === 'kill' && e.ace) music.sting('ace');
      else if (e.type === 'over') music.sting('over');
      else if (e.type === 'nuke') music.sting('nuke');
      SFX[e.type]?.(e);
    },
  };
}

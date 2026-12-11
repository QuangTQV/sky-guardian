// Thời tiết và thời điểm trong ngày của một trận (thuần logic: không DOM, không Three.js, ngẫu nhiên qua g.rng).
//
// Thời điểm (sky) quyết định bầu trời, ánh sáng; thời tiết (weather) chồng lên: lượng mây, sương, mưa, gió giật, sét.
// game.js dùng gió giật để xô máy bay người chơi và lên lịch sét; world.js vẽ; audio.js phát tiếng mưa, sấm.

/** Các thời điểm trong ngày (khớp tên preset bầu trời ở gfx/sky.js). */
export const SKIES = ['dawn', 'noon', 'sunset'];

/**
 * Các kiểu thời tiết.
 * cover: lượng mây (0..1; trên 0,5 là trời u ám, dựng nhiều đám mây hơn), fog: nhân độ dày sương, dim: làm tối nắng và xám trời (0..1),
 * rain: độ dày mưa (0..1), gust: độ mạnh gió giật (0..1), wind: gió nền m/s, lightning: có sét.
 */
export const WEATHER = {
  clear: { name: 'Trời quang', cover: 0.42, fog: 1, dim: 0, rain: 0, gust: 0.1, wind: 4, lightning: false },
  cloudy: { name: 'Nhiều mây', cover: 1, fog: 1.6, dim: 0.35, rain: 0, gust: 0.35, wind: 9, lightning: false },
  rain: { name: 'Mưa', cover: 1, fog: 2.6, dim: 0.55, rain: 0.6, gust: 0.55, wind: 12, lightning: false },
  storm: { name: 'Giông bão', cover: 1, fog: 3.4, dim: 0.75, rain: 1, gust: 1, wind: 18, lightning: true },
};

/** Tỉ lệ gặp mỗi kiểu ở chế độ chơi tự do (cộng lại bằng 1). */
const ODDS = [['clear', 0.45], ['cloudy', 0.25], ['rain', 0.18], ['storm', 0.12]];

/** Chọn thời tiết ngẫu nhiên theo tỉ lệ. */
export function pickWeather(rng, odds = ODDS) {
  let x = rng();
  for (const [k, p] of odds) {
    if (x < p) return k;
    x -= p;
  }
  return 'clear';
}

/** Chọn thời điểm ngẫu nhiên. Không có cảnh đêm: tối quá thì khó nhìn máy bay. */
export function pickSky(rng) {
  return SKIES[Math.floor(rng() * SKIES.length)];
}

/**
 * Trạng thái thời tiết của trận: { sky, kind, ...thông số, windDir, ph (pha nhiễu gió), nextBolt }.
 * story: nhiệm vụ chiến dịch (có thể ghi preset, weather); không có thì chọn ngẫu nhiên.
 * odds: tỉ lệ các kiểu thời tiết của bản đồ (maps.js), bỏ trống là tỉ lệ chung.
 */
export function createWeather(rng, story = null, odds = null) {
  const sky = story?.preset ?? pickSky(rng);
  const kind = story ? story.weather ?? 'clear' : pickWeather(rng, odds ?? ODDS);
  const w = WEATHER[kind];
  return {
    sky,
    kind,
    ...w,
    windDir: rng() * Math.PI * 2,
    ph: [rng() * 100, rng() * 100, rng() * 100, rng() * 100],
    nextBolt: w.lightning ? 4 + rng() * 6 : Infinity,
    // dãy ngẫu nhiên riêng: thời tiết không làm xê dịch diễn biến trận của cùng một seed
    rng,
  };
}

/**
 * Gió giật tại thời điểm t: { roll, pitch, lift } trong khoảng -1..1 nhân độ mạnh.
 * Tổng vài sóng sin lệch pha, tần số không chia hết cho nhau: êm lúc lâu rồi bất chợt xóc mạnh, không lặp lại rõ.
 */
export function gustAt(W, t) {
  const [a, b, c, d] = W.ph;
  // đường bao: lúc lặng lúc dữ (chu kỳ ~20 s)
  const env = 0.35 + 0.65 * Math.min(1, Math.max(0, Math.sin(t * 0.31 + a) * 0.6 + Math.sin(t * 0.13 + b) * 0.6));
  const k = W.gust * env;
  return {
    roll: k * (Math.sin(t * 1.7 + a) * 0.6 + Math.sin(t * 4.3 + c) * 0.3 + Math.sin(t * 9.1 + d) * 0.1),
    pitch: k * (Math.sin(t * 2.1 + b) * 0.55 + Math.sin(t * 5.3 + d) * 0.3 + Math.sin(t * 11.7 + a) * 0.15),
    lift: k * (Math.sin(t * 0.9 + c) * 0.6 + Math.sin(t * 3.7 + a) * 0.4),
  };
}

/**
 * Mỗi bước mô phỏng: lên lịch sét (sự kiện 'lightning' ở một điểm ngẫu nhiên quanh người chơi, 1,5–9 km).
 */
export function updateWeather(g) {
  const W = g.weather;
  if (!W || !W.lightning || g.t < W.nextBolt) return;
  const r = W.rng;
  W.nextBolt = g.t + 5 + r() * 12;
  const a = r() * Math.PI * 2;
  const d = 1500 + r() * 7500;
  const p = g.player.pos;
  g.events.push({ type: 'lightning', pos: { x: p.x + Math.cos(a) * d, y: 1400 + r() * 600, z: p.z + Math.sin(a) * d }, d });
}

// Nhiệm vụ hằng ngày: mỗi ngày 3 nhiệm vụ (dễ, vừa, khó) chọn theo ngày, giống nhau cho mọi người.
// Tiến độ cộng dồn qua các ván trong ngày; xong nhiệm vụ nào được thưởng điểm kinh nghiệm ngay.
// Hàm thuần, phần đọc/ghi localStorage nằm ở main.js.

/**
 * stat: chỉ số lấy từ kết quả ván (runStats). max: tính theo ván tốt nhất trong ngày, không cộng dồn.
 * tier: 0 dễ, 1 vừa, 2 khó. Chữ hiển thị đi qua t() ở main.js ({n} là chỉ tiêu).
 */
export const CONTRACTS = [
  { id: 'kills12', stat: 'kills', n: 12, tier: 0, text: 'Hạ {n} mục tiêu' },
  { id: 'gun4', stat: 'gun', n: 4, tier: 0, text: 'Hạ {n} mục tiêu bằng pháo' },
  { id: 'wave4', stat: 'wave', n: 4, max: true, tier: 0, text: 'Sống tới đợt {n} trong một ván' },
  { id: 'dodge2', stat: 'dodges', n: 2, tier: 0, text: 'Né {n} tên lửa địch' },
  { id: 'missile5', stat: 'missile', n: 5, tier: 0, text: 'Hạ {n} mục tiêu bằng tên lửa' },
  { id: 'kills30', stat: 'kills', n: 30, tier: 1, text: 'Hạ {n} mục tiêu' },
  { id: 'gun10', stat: 'gun', n: 10, tier: 1, text: 'Hạ {n} mục tiêu bằng pháo' },
  { id: 'low5', stat: 'low', n: 5, tier: 1, text: 'Hạ {n} mục tiêu khi bay thấp dưới 200 m' },
  { id: 'streak3', stat: 'streak', n: 3, max: true, tier: 1, text: 'Đạt liên hoàn x{n}' },
  { id: 'bonus2', stat: 'bonus', n: 2, tier: 1, text: 'Hoàn thành {n} thử thách phụ' },
  { id: 'ground4', stat: 'ground', n: 4, tier: 1, text: 'Phá {n} mục tiêu mặt đất hoặc tàu' },
  { id: 'land1', stat: 'landings', n: 1, tier: 1, text: 'Hạ cánh an toàn {n} lần trong chiến dịch' },
  { id: 'ace1', stat: 'ace', n: 1, tier: 2, text: 'Hạ {n} át chủ bài' },
  { id: 'wave8', stat: 'wave', n: 8, max: true, tier: 2, text: 'Sống tới đợt {n} trong một ván' },
  { id: 'streak5', stat: 'streak', n: 5, max: true, tier: 2, text: 'Đạt liên hoàn x{n}' },
  { id: 'dodge6', stat: 'dodges', n: 6, tier: 2, text: 'Né {n} tên lửa địch' },
  { id: 'kills60', stat: 'kills', n: 60, tier: 2, text: 'Hạ {n} mục tiêu' },
];

/** Điểm kinh nghiệm thưởng theo độ khó. */
export const REWARD = [1000, 2000, 3500];

function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** Ba nhiệm vụ của ngày `day` (chuỗi YYYY-MM-DD): một dễ, một vừa, một khó. */
export function contractsFor(day) {
  return [0, 1, 2].map((tier) => {
    const pool = CONTRACTS.filter((c) => c.tier === tier);
    return pool[hash(`${day}:${tier}`) % pool.length];
  });
}

/** Trạng thái lưu của ngày (bỏ trạng thái ngày cũ). */
export function freshState(state, day) {
  return state?.day === day ? state : { day, prog: {}, done: [] };
}

/**
 * Cộng một ván vào nhiệm vụ trong ngày. runStats: { kills, gun, missile, low, ace, ground, dodges, wave, streak, bonus, landings }.
 * Trả về trạng thái mới, danh sách nhiệm vụ vừa xong và tổng điểm thưởng.
 */
export function applyRun(state, day, runStats) {
  const s = freshState(state, day);
  const prog = { ...s.prog };
  const done = [...s.done];
  const finished = [];
  let xp = 0;
  for (const c of contractsFor(day)) {
    if (done.includes(c.id)) continue;
    const v = runStats[c.stat] ?? 0;
    prog[c.id] = c.max ? Math.max(prog[c.id] ?? 0, v) : (prog[c.id] ?? 0) + v;
    if (prog[c.id] >= c.n) {
      done.push(c.id);
      finished.push(c);
      xp += REWARD[c.tier];
    }
  }
  return { state: { day, prog, done }, finished, xp };
}

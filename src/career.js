// Hồ sơ phi công lưu qua các ván: điểm kinh nghiệm (bằng tổng điểm các ván) quy ra quân hàm.
// Hàm thuần, phần đọc/ghi localStorage nằm ở main.js.

export const RANKS = [
  { name: 'Học viên', xp: 0 },
  { name: 'Thiếu uý', xp: 2000 },
  { name: 'Trung uý', xp: 6000 },
  { name: 'Thượng uý', xp: 15000 },
  { name: 'Đại uý', xp: 30000 },
  { name: 'Thiếu tá', xp: 60000 },
  { name: 'Trung tá', xp: 100000 },
  { name: 'Thượng tá', xp: 160000 },
  { name: 'Đại tá', xp: 250000 },
];

/** Quân hàm ứng với số điểm kinh nghiệm, kèm quân hàm kế tiếp và tiến độ (0..1). */
export function rankOf(xp) {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1].xp) i++;
  const next = RANKS[i + 1] ?? null;
  const progress = next ? (xp - RANKS[i].xp) / (next.xp - RANKS[i].xp) : 1;
  return { index: i, name: RANKS[i].name, next, progress };
}

/** Cộng kết quả một ván vào hồ sơ; trả về hồ sơ mới và quân hàm trước/sau để báo thăng cấp. */
export function addRun(career, { score, kills, wave }) {
  const before = rankOf(career.xp);
  const c = {
    xp: career.xp + score,
    kills: career.kills + kills,
    games: career.games + 1,
    bestWave: Math.max(career.bestWave, wave),
  };
  return { career: c, before, after: rankOf(c.xp) };
}

export const EMPTY_CAREER = { xp: 0, kills: 0, games: 0, bestWave: 0 };

// ---------- mở khoá máy bay theo quân hàm ----------
// Mỗi quân hàm mở thêm vài máy bay, đi từ thế hệ cũ tới mới: luôn có một chiếc kế tiếp để phấn đấu.
export const UNLOCKS = [
  ['f5e', 'mig21', 'jf17', 'f16'],
  ['gripen', 'j10c'],
  ['mig29', 'mirage2000', 'fa18e'],
  ['f14', 'f15c', 'su27'],
  ['su30', 'mig31', 'typhoon', 'rafale'],
  ['kf21', 'su34', 'su35'],
  ['f117', 'f35', 'f35b'],
  ['j20', 'su57', 'su47'],
  ['f22'],
];

/** Chỉ số quân hàm cần để lái máy bay id (không có trong bảng thì mở sẵn). */
export function unlockRank(id) {
  const i = UNLOCKS.findIndex((l) => l.includes(id));
  return i < 0 ? 0 : i;
}

export const isUnlocked = (id, xp) => rankOf(xp).index >= unlockRank(id);

/** Đợt mở khoá kế tiếp: { rank, xp còn thiếu, ids } hoặc null khi đã mở hết. */
export function nextUnlock(xp) {
  const r = rankOf(xp);
  const i = r.index + 1;
  if (i >= UNLOCKS.length) return null;
  return { rank: RANKS[i], need: RANKS[i].xp - xp, ids: UNLOCKS[i], progress: r.progress };
}

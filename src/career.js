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


/**
 * Xếp hạng sau trận (kiểu game hành động): S / A / B / C / D từ số đợt, độ chính xác, số tên lửa né được,
 * liên hoàn tốt nhất và thử thách phụ. Trả { grade, pts, next: điểm còn thiếu để lên hạng trên (0 nếu đã S) }.
 */
export const GRADES = [['S', 110], ['A', 80], ['B', 55], ['C', 30], ['D', 0]];
export function gradeOf({ wave = 0, acc = 0, dodges = 0, streak = 0, bonus = 0 }) {
  const pts = Math.round(wave * 10 + acc * 0.3 + Math.min(dodges, 10) * 2 + Math.min(streak, 10) * 2 + bonus * 5);
  const i = GRADES.findIndex(([, min]) => pts >= min);
  return { grade: GRADES[i][0], pts, next: i > 0 ? GRADES[i - 1][1] - pts : 0 };
}

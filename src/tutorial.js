// Hướng dẫn lần chơi đầu: từng bước một, bước sau chỉ hiện khi người chơi đã làm được bước trước
// (lái thử → bắn trúng bằng pháo → khoá rồi phóng tên lửa). Riêng bước mồi nhiệt chen vào lúc tên lửa địch
// bám lần đầu. Không có màn hướng dẫn riêng: học ngay trong đợt 1 (UAV bay chậm, không bắn trả).

export const TUTORIAL_KEY = 'sky-guardian:tutorial';

/** Nội dung từng bước theo cách điều khiển: 'touch' (cần lái ảo, có thể kèm con quay) hoặc 'keys'. */
export const STEPS = [
  {
    id: 'steer',
    touch: ['Kéo nửa trái màn hình để lái', 'Thử lượn sang trái rồi sang phải'],
    gyro: ['Nghiêng máy như vô lăng để lái', 'Kéo nửa trái màn hình cũng lái được'],
    keys: ['Mũi tên hoặc WASD để lái', 'Thử lượn sang trái rồi sang phải'],
  },
  {
    id: 'gun',
    touch: ['Lái cho địch lọt vào vòng ngắm xanh', 'Pháo tự bắn, không cần bấm gì. Theo mũi tên vàng để tìm địch'],
    keys: ['Lái cho địch lọt vào vòng ngắm xanh', 'Pháo tự bắn, không cần bấm gì. Theo mũi tên vàng để tìm địch'],
  },
  {
    id: 'lock',
    touch: ['Giữ địch trước mũi tới khi hiện KHOÁ', 'Rồi bấm nút TÊN LỬA (đỏ, góc phải)'],
    keys: ['Giữ địch trước mũi tới khi hiện KHOÁ', 'Rồi bấm Space để phóng tên lửa'],
  },
];
export const FLARE_STEP = {
  id: 'flare',
  touch: ['Tên lửa địch đang bám!', 'Bấm MỒI NHIỆT để đánh lừa nó'],
  keys: ['Tên lửa địch đang bám!', 'Bấm F để thả mồi nhiệt'],
};

export function createTutorial(done = false) {
  return { i: done ? STEPS.length : 0, steer: 0, flare: done ? 'done' : 'wait', okAt: -1, finished: done };
}

/**
 * Cập nhật sau mỗi khung: stickX là độ lái ngang (-1..1), events là sự kiện game của khung này,
 * warn là tên lửa địch đang bám, locked là đang khoá mục tiêu. Trả true đúng khung vừa xong hết các bước chính.
 */
export function updateTutorial(tu, { stickX = 0, events = [], warn = false, locked = false, t = 0, dt = 0 }) {
  if (tu.flare === 'wait' && warn) tu.flare = 'show';
  if (tu.flare === 'show' && events.some((e) => e.type === 'flare' && !e.enemy)) {
    tu.flare = 'done';
    tu.okAt = t;
  }
  if (tu.i >= STEPS.length) return false;
  const id = STEPS[tu.i].id;
  let ok = false;
  if (id === 'steer') {
    if (Math.abs(stickX) > 0.35) tu.steer += dt;
    ok = tu.steer > 0.9;
  } else if (id === 'gun') ok = events.some((e) => e.type === 'enemyHit' && e.by === 'gun');
  else if (id === 'lock') ok = events.some((e) => (e.type === 'missile' && !e.enemy && locked) || (e.type === 'kill' && e.by === 'missile'));
  if (!ok) return false;
  tu.i++;
  tu.okAt = t;
  if (tu.i < STEPS.length) return false;
  tu.finished = true;
  return true;
}

/** Dòng chữ cần hiện lúc này (null nếu không có): { lines, step, total, ok } — ok = vừa làm đúng (hiện dấu ✓). */
export function tutorialHint(tu, scheme, t) {
  const pick = (s) => s[scheme] ?? s.touch;
  if (tu.flare === 'show') return { lines: pick(FLARE_STEP), step: 0, total: 0, ok: false };
  if (tu.i >= STEPS.length) return t - tu.okAt < 2.5 && tu.okAt >= 0 ? { lines: ['Giỏi lắm! Giờ hạ hết địch trong đợt', ''], step: 0, total: 0, ok: true } : null;
  return { lines: pick(STEPS[tu.i]), step: tu.i + 1, total: STEPS.length, ok: t - tu.okAt < 1 && tu.okAt >= 0 };
}

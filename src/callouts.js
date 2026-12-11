// Giọng cảnh báo trong buồng lái (kiểu hệ thống cảnh báo bằng giọng nói trên tiêm kích hiện đại, nói tiếng Anh như
// máy bay thật): "Pull up" khi sắp đâm đất / biển, "Missile" khi có tên lửa mới lao tới, "Warning" khi máy bay hỏng
// nặng. Thuần logic: quyết định câu nào, lúc nào (có thời gian chờ để không nói dồn); audio.js đọc bằng giọng tổng hợp
// của trình duyệt.

/** Câu nói và thời gian tối thiểu giữa hai lần nói (giây). Ưu tiên: số nhỏ nói trước, được cắt ngang câu thấp hơn. */
export const CALLOUTS = {
  pullUp: { text: 'Pull up. Pull up.', every: 2.2, prio: 0 },
  missile: { text: 'Missile. Missile.', every: 3.5, prio: 1 },
  warning: { text: 'Warning. Warning.', every: 12, prio: 2 },
};

export function createCallouts() {
  const last = {};
  let missiles = 0;
  let damaged = false;
  return {
    /**
     * Mỗi khung (đang bay, không hạ cánh): trả về khoá câu cần nói ngay (CALLOUTS) hoặc null.
     * now: giây (đồng hồ bất kỳ, tăng dần).
     */
    step(g, now) {
      const p = g.player;
      const ready = (k) => !(now - (last[k] ?? -1e9) < CALLOUTS[k].every);
      let say = null;
      // tên lửa đang nhắm vào mình: chỉ báo khi số lượng tăng (quả mới), không lải nhải theo một quả
      const n = g.missiles.filter((m) => m.enemy && m.target === p).length;
      const fresh = n > missiles;
      missiles = n;
      const hurt = p.hp / p.maxHp < 0.3;
      const newHurt = hurt && !damaged;
      damaged = hurt;
      if (g.warn.low && ready('pullUp')) say = 'pullUp';
      else if (fresh && ready('missile')) say = 'missile';
      else if (newHurt && ready('warning')) say = 'warning';
      if (say) last[say] = now;
      return say;
    },
    reset() {
      for (const k of Object.keys(last)) delete last[k];
      missiles = 0;
      damaged = false;
    },
  };
}

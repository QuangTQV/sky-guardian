/**
 * Điều nhịp khung hình: đo tần số quét màn hình và giới hạn FPS khi người chơi chọn mức thấp hơn màn hình.
 * Trình duyệt gọi khung hình đúng theo tần số quét; mức chọn cao hơn màn hình thì vẽ mọi khung (nhanh nhất có thể).
 */
export function createPacer() {
  const p = {
    /** Tần số quét đo được (Hz): số lần gọi khung hình mỗi giây, lấy giá trị lớn nhất từng thấy. */
    hz: 0,
    /** Giới hạn FPS, 0 = không giới hạn. */
    cap: 0,
    n: 0,
    t0: 0,
    nextAt: 0,
    /** Gọi ở mỗi lần trình duyệt gọi khung hình; trả false nếu nên bỏ qua khung này. */
    tick(now, visible = true) {
      if (now - p.t0 >= 1000) {
        if (visible && p.t0) p.hz = Math.max(p.hz, Math.round((p.n * 1000) / (now - p.t0)));
        p.n = 0;
        p.t0 = now;
      }
      p.n++;
      if (!p.cap || p.hz <= p.cap + 3) return true;
      const iv = 1000 / p.cap;
      if (now < p.nextAt - 1) return false;
      p.nextAt += iv;
      if (now - p.nextAt > iv) p.nextAt = now;
      return true;
    },
    /** FPS mà bộ chỉnh đồ hoạ nhắm tới: mức đã chọn (Tự động = 60), không quá tần số quét màn hình. */
    target() {
      return Math.min(p.cap || 60, p.hz ? Math.max(60, p.hz) : 60);
    },
  };
  return p;
}

// Điều khiển: cần lái ảo trên màn hình chạm và bàn phím luôn dùng được. Con quay hồi chuyển (nghiêng máy) là công tắc
// bật thêm: độ nghiêng được CỘNG vào cần lái / phím (như PUBG), không thay thế, nên vẫn kéo cần để rẽ gắt được.
// main.js đọc state mỗi khung hình: { stickX, stickY, boost, fire, flare }.
// Màn hạ cánh dùng thêm: down (giữ nút mồi nhiệt / F / Ctrl để giảm ga) và gear (phím G thả/thu càng).

export const SENSITIVITY = { low: 35, mid: 25, high: 17 };
const SENS_KEY = 'sky-guardian:sensitivity';
const INVERT_KEY = 'sky-guardian:invert';
const GYRO_KEY = 'sky-guardian:gyro';
const DEADZONE = 2;
// Trục lên xuống: vùng chết hơi rộng hơn trục lăn để tay run không làm mũi nhấp nhô.
const PITCH_DEADZONE = 3;
// Lọc theo thời gian thay vì theo từng mẫu: cảm biến chạy 30 hay 120 Hz đều cho cảm giác gần như nhau.
const FILTER_TAU = 0.05;
const STICK_PX = 60;
const r2d = 180 / Math.PI;

/**
 * Hướng trọng lực trong hệ toạ độ màn hình (x sang phải, y lên trên, z hướng ra khỏi màn hình),
 * tính từ beta/gamma của cảm biến và góc xoay màn hình (dọc 0°, ngang 90° hoặc -90°).
 */
export function screenGravity(beta, gamma, screenAngle) {
  const b = beta / r2d;
  const g = gamma / r2d;
  // trong hệ toạ độ của máy (cầm dọc)
  const x = Math.cos(b) * Math.sin(g);
  const y = -Math.sin(b);
  const z = -Math.cos(b) * Math.cos(g);
  const a = screenAngle / r2d;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a), z };
}

/**
 * Góc lái (độ), hai trục tách hẳn nhau:
 * - roll: xoay máy như vô lăng = quay quanh trục vuông góc màn hình = góc của trọng lực trong mặt phẳng màn hình.
 * - pitch: ngả màn hình ra sau / dựng lên = góc giữa trọng lực và mặt phẳng màn hình. Xoay vô lăng không đổi góc này.
 * (Trước đây pitch = atan2(-z, -y): đang rẽ 45° thì tự đọc thành chúi mũi ~10°, đúng lúc cần kéo lên để vòng;
 * roll = asin(x) thì chỉ được ~2/3 góc xoay thật khi cầm ngửa 45°.)
 */
export function tiltAngles(beta, gamma, screenAngle) {
  const s = screenGravity(beta, gamma, screenAngle);
  const inPlane = Math.hypot(s.x, s.y);
  return {
    roll: Math.atan2(s.x, -s.y) * r2d,
    pitch: Math.atan2(-s.z, inPlane) * r2d,
    // gần nằm phẳng (màn hình ngửa lên trời) thì hướng trọng lực trong mặt màn hình không còn đáng tin
    rollSure: Math.min(1, inPlane / 0.35),
  };
}

const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);

export function createInput() {
  const state = { stickX: 0, stickY: 0, boost: false, fire: false, flare: false, evade: false, down: false, gear: false, mode: 'touch' };
  let base = { roll: 0, pitch: 0 };
  let filt = { roll: 0, pitch: 0 };
  let hasData = false;
  let lastSampleTime = null;
  const recent = [];
  let lastAngle = null;
  let maxDeg = SENSITIVITY[localStorage.getItem(SENS_KEY)] ?? SENSITIVITY.mid;
  let invert = localStorage.getItem(INVERT_KEY) === '1';
  let gyro = localStorage.getItem(GYRO_KEY) === '1';
  // lấy tư thế giữa ngay khi có số liệu cảm biến đầu tiên của ván (không cần đếm ngược)
  let pendingCal = false;
  let calSince = null;
  /** phần lái do nghiêng máy và phần lái do cần ảo / phím (đã làm mượt), cộng lại thành stick */
  const tilt = { x: 0, y: 0 };
  const man = { x: 0, y: 0 };
  const keys = new Set();
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };

  // Sau vùng chết: đường cong mượt, bắt đầu nhẹ để dễ chỉnh tinh rồi mạnh dần ra mép.
  const shape = (deg, range = maxDeg, dz = DEADZONE) => {
    const m = Math.min(1, Math.max(0, Math.abs(deg) - dz) / (range - dz));
    return Math.sign(deg) * m * m * (3 - 2 * m);
  };
  // Cổ tay gập lên xuống thường kém thoải mái hơn xoay máy, nên cần góc rộng hơn để đạt hết cần.
  const PITCH_RANGE = 0.9;

  window.addEventListener('deviceorientation', (e) => {
    if (e.beta == null || e.gamma == null) return;
    const ang = screenAngle();
    // Màn hình vừa xoay (vào toàn màn hình, khoá ngang, lật 90° ↔ 270°): mẫu cũ tính theo góc khác, bỏ hết và
    // lấy lại tư thế giữa từ mẫu mới, nếu không tư thế giữa lệch hẳn 45-90° và máy bay lái sai hướng.
    if (ang !== lastAngle) {
      lastAngle = ang;
      recent.length = 0;
      filt = { roll: 0, pitch: 0 };
      lastSampleTime = null;
      tilt.x = tilt.y = 0;
      if (gyro) pendingCal = true;
    }
    const a = tiltAngles(e.beta, e.gamma, ang);
    hasData = true;
    recent.push(a);
    if (recent.length > 12) recent.shift();
    if (!gyro) return;
    const now = Number.isFinite(e.timeStamp) ? e.timeStamp : null;
    if (pendingCal) {
      // Chưa lấy tư thế giữa: tạm không lái bằng nghiêng máy. Đợi tay cầm yên (vừa chạm nút BAY, vừa vào toàn
      // màn hình thì tay còn đang đưa máy về tư thế chơi), lấy tư thế giữa lệch là máy bay ngóc / chúi suốt ván.
      if (calSince == null) calSince = now;
      if (recent.length < 6) return;
      const last = recent.slice(-6);
      const spread = (k) => Math.max(...last.map((v) => v[k])) - Math.min(...last.map((v) => v[k]));
      const waited = now != null && calSince != null ? now - calSince : 0;
      if (Math.max(spread('roll'), spread('pitch')) > 3 && waited < 1500) return;
      calibrate(last);
    }
    let dr = a.roll - base.roll;
    if (dr > 180) dr -= 360;
    else if (dr < -180) dr += 360;
    // Không tự dời tư thế giữa: giữ nghiêng bao lâu thì máy bay giữ lệnh bấy lâu (tự dời làm máy bay "tự trôi" về
    // ngang trong lúc người chơi vẫn đang nghiêng). Lệch tư thế thì bấm "Đặt lại tư thế giữa".
    const dp = a.pitch - base.pitch;
    const sampleTime = Number.isFinite(e.timeStamp) ? e.timeStamp : null;
    const sampleDt = sampleTime != null && lastSampleTime != null
      ? Math.max(1 / 240, Math.min(0.1, (sampleTime - lastSampleTime) / 1000))
      : 1 / 60;
    lastSampleTime = sampleTime;
    const alpha = 1 - Math.exp(-sampleDt / FILTER_TAU);
    filt.roll += (dr * a.rollSure - filt.roll) * alpha;
    filt.pitch += (dp - filt.pitch) * alpha;
    tilt.x = shape(filt.roll);
    // Mặc định: nghiêng mép trên về phía mình (kéo tay cầm) thì ngóc mũi lên, đẩy mép trên ra xa thì chúi xuống.
    tilt.y = shape(-filt.pitch, maxDeg * PITCH_RANGE, PITCH_DEADZONE) * (invert ? -1 : 1);
  });

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') {
      state.fire = true;
      e.preventDefault();
    }
    if (e.code === 'KeyF' || e.code === 'KeyE') state.flare = true;
    if (e.code === 'KeyQ') state.evade = true;
    if (e.code === 'KeyG') state.gear = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  function keyStick() {
    const l = keys.has('ArrowLeft') || keys.has('KeyA');
    const r = keys.has('ArrowRight') || keys.has('KeyD');
    const u = keys.has('ArrowUp') || keys.has('KeyW');
    const d = keys.has('ArrowDown') || keys.has('KeyS');
    const down = keys.has('KeyF') || keys.has('KeyE') || keys.has('ControlLeft') || keys.has('ControlRight');
    return { x: (r ? 1 : 0) - (l ? 1 : 0), y: ((u ? 1 : 0) - (d ? 1 : 0)) * (invert ? -1 : 1), boost: keys.has('ShiftLeft') || keys.has('ShiftRight'), down };
  }

  function calibrate(samples = recent) {
    if (!samples.length) return;
    base = {
      roll: samples.reduce((s, a) => s + a.roll, 0) / samples.length,
      pitch: samples.reduce((s, a) => s + a.pitch, 0) / samples.length,
    };
    calSince = null;
    filt = { roll: 0, pitch: 0 };
    lastSampleTime = null;
    tilt.x = tilt.y = 0;
    pendingCal = false;
  }
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));

  return {
    state,
    /** Gọi mỗi khung hình trước khi đọc state: gộp bàn phím, cần lái ảo và con quay (nếu bật). */
    poll(dt) {
      const k = keyStick();
      let tx = k.x;
      let ty = k.y;
      if (stick.id != null) {
        tx = clamp1((stick.x - stick.x0) / STICK_PX);
        ty = clamp1(-(stick.y - stick.y0) / STICK_PX) * (invert ? -1 : 1);
      }
      // Phím bấm thì tăng dần cho mượt, cần lái ảo thì bám ngay.
      const kk = stick.id != null ? 1 : 1 - Math.exp(-dt * 8);
      man.x += (tx - man.x) * kk;
      man.y += (ty - man.y) * kk;
      const g = gyro ? tilt : { x: 0, y: 0 };
      state.stickX = clamp1(man.x + g.x);
      state.stickY = clamp1(man.y + g.y);
      // Khi bay: nghiêng máy lên xuống đặt GÓC mũi (thả về tư thế giữa là bay ngang), không phải tốc độ ngóc;
      // trước đây lệch vài độ là máy bay ngóc mãi. game.js đọc riêng hai phần này.
      state.manY = man.y;
      state.tiltPitch = gyro && !pendingCal ? g.y : null;
      if (k.boost) state.boost = true;
      state.down = k.down || downHeld.size > 0;
    },
    /** Sau mỗi khung hình: nút bắn tên lửa / mồi nhiệt chỉ dùng một lần. */
    consume() {
      state.fire = false;
      state.flare = false;
      state.evade = false;
      state.gear = false;
      if (!keyStick().boost && !boostHeld.size) state.boost = false;
    },
    /** Lấy tư thế hiện tại làm giữa; chưa có số liệu cảm biến thì làm ngay khi có. */
    calibrate() {
      // chỉ dùng mẫu đo SAU lúc gọi: mẫu cũ có thể đo lúc màn hình còn đang xoay / đang vào toàn màn hình
      recent.length = 0;
      pendingCal = true;
      calSince = null;
    },
    getGyro: () => gyro,
    setGyro(v) {
      gyro = v;
      tilt.x = tilt.y = 0;
      localStorage.setItem(GYRO_KEY, v ? '1' : '0');
      if (v) pendingCal = true;
    },
    hasTiltData: () => hasData,
    getSensitivity: () => Object.keys(SENSITIVITY).find((k) => SENSITIVITY[k] === maxDeg) ?? 'mid',
    setSensitivity(level) {
      maxDeg = SENSITIVITY[level] ?? SENSITIVITY.mid;
      localStorage.setItem(SENS_KEY, level);
    },
    getInvert: () => invert,
    setInvert(v) {
      invert = v;
      localStorage.setItem(INVERT_KEY, v ? '1' : '0');
    },
    setMode(m) {
      state.mode = m;
      state.stickX = state.stickY = 0;
    },
    reset() {
      Object.assign(state, { stickX: 0, stickY: 0, boost: false, fire: false, flare: false, down: false, gear: false });
      man.x = man.y = 0;
      stick.id = null;
      boostHeld.clear();
      downHeld.clear();
    },
    stick,
  };
}

const boostHeld = new Set();
/** Ngón tay đang giữ nút mồi nhiệt (màn hạ cánh: giữ để giảm ga). */
const downHeld = new Set();

/**
 * Gắn thao tác chạm. Nửa trái màn hình: cần lái ảo (chạm đâu, tâm cần ở đó). Bên phải: các nút.
 */
export function bindTouch(surface, buttons, input) {
  const s = input.state;
  const st = input.stick;
  surface.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    const rect = surface.getBoundingClientRect();
    if (e.clientX > rect.left + rect.width * 0.55 || st.id != null) return;
    e.preventDefault();
    Object.assign(st, { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
  });
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerId !== st.id) return;
    st.x = e.clientX;
    st.y = e.clientY;
  });
  const end = (e) => {
    if (e.pointerId === st.id) st.id = null;
    boostHeld.delete(e.pointerId);
    downHeld.delete(e.pointerId);
    if (!boostHeld.size) s.boost = false;
    if (!downHeld.size) s.down = false;
  };
  for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, end);

  buttons.fire.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    s.fire = true;
  });
  buttons.flare.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    s.flare = true;
    downHeld.add(e.pointerId);
    s.down = true;
  });
  buttons.boost.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    boostHeld.add(e.pointerId);
    s.boost = true;
  });
}

/** iPhone bắt người dùng bấm cho phép cảm biến; Android có sẵn (cần HTTPS). */
export async function requestTiltPermission() {
  const DOE = window.DeviceOrientationEvent;
  if (!DOE) return false;
  if (typeof DOE.requestPermission === 'function') {
    try {
      return (await DOE.requestPermission()) !== 'denied';
    } catch {
      return false;
    }
  }
  return true;
}

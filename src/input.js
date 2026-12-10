// Điều khiển: nghiêng máy (cầm ngang như tay cầm), cần lái ảo trên màn hình chạm, và bàn phím.
// main.js đọc state mỗi khung hình: { stickX, stickY, boost, fire, flare }.
// Màn hạ cánh dùng thêm: down (giữ nút mồi nhiệt / F / Ctrl để giảm ga) và gear (phím G thả/thu càng).

export const SENSITIVITY = { low: 35, mid: 25, high: 17 };
const SENS_KEY = 'sky-guardian:sensitivity';
const INVERT_KEY = 'sky-guardian:invert';
const DEADZONE = 2;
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

/** Góc lái (độ): roll như xoay vô lăng, pitch như kéo tay cầm về phía mình. */
export function tiltAngles(beta, gamma, screenAngle) {
  const s = screenGravity(beta, gamma, screenAngle);
  return {
    roll: Math.asin(Math.max(-1, Math.min(1, s.x))) * r2d,
    pitch: Math.atan2(-s.z, -s.y) * r2d,
  };
}

const screenAngle = () => (screen.orientation?.angle ?? window.orientation ?? 0);

export function createInput() {
  const state = { stickX: 0, stickY: 0, boost: false, fire: false, flare: false, evade: false, down: false, gear: false, mode: 'touch' };
  let base = { roll: 0, pitch: 0 };
  let filt = { roll: 0, pitch: 0 };
  let hasData = false;
  const recent = [];
  let maxDeg = SENSITIVITY[localStorage.getItem(SENS_KEY)] ?? SENSITIVITY.mid;
  let invert = localStorage.getItem(INVERT_KEY) === '1';
  const keys = new Set();
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };

  const shape = (deg) => {
    const m = Math.max(0, Math.abs(deg) - DEADZONE);
    return Math.max(-1, Math.min(1, (Math.sign(deg) * m) / (maxDeg - DEADZONE)));
  };

  window.addEventListener('deviceorientation', (e) => {
    if (e.beta == null || e.gamma == null) return;
    const a = tiltAngles(e.beta, e.gamma, screenAngle());
    hasData = true;
    recent.push(a);
    if (recent.length > 12) recent.shift();
    if (state.mode !== 'tilt') return;
    filt.roll += (a.roll - base.roll - filt.roll) * 0.5;
    filt.pitch += (a.pitch - base.pitch - filt.pitch) * 0.5;
    state.stickX = shape(filt.roll);
    // Mặc định: nghiêng mép trên về phía mình (kéo tay cầm) thì ngóc mũi lên.
    state.stickY = shape(-filt.pitch) * (invert ? -1 : 1);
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

  return {
    state,
    /** Gọi mỗi khung hình trước khi đọc state: gộp bàn phím, cần lái ảo. */
    poll(dt) {
      const k = keyStick();
      if (state.mode === 'touch') {
        let tx = k.x;
        let ty = k.y;
        if (stick.id != null) {
          tx = Math.max(-1, Math.min(1, (stick.x - stick.x0) / STICK_PX));
          ty = Math.max(-1, Math.min(1, -(stick.y - stick.y0) / STICK_PX)) * (invert ? -1 : 1);
        }
        // Phím bấm thì tăng dần cho mượt, cần lái ảo thì bám ngay.
        const kk = stick.id != null ? 1 : 1 - Math.exp(-dt * 8);
        state.stickX += (tx - state.stickX) * kk;
        state.stickY += (ty - state.stickY) * kk;
      } else if (k.x || k.y) {
        state.stickX = k.x;
        state.stickY = k.y;
      }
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
    calibrate() {
      if (!recent.length) return;
      base = {
        roll: recent.reduce((s, a) => s + a.roll, 0) / recent.length,
        pitch: recent.reduce((s, a) => s + a.pitch, 0) / recent.length,
      };
      filt = { roll: 0, pitch: 0 };
      state.stickX = state.stickY = 0;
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
 * Chế độ nghiêng máy không dùng cần lái ảo.
 */
export function bindTouch(surface, buttons, input) {
  const s = input.state;
  const st = input.stick;
  surface.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || s.mode !== 'touch') return;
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

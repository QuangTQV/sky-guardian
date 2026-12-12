// Ghép logic, hiển thị, điều khiển, âm thanh và các màn hình.

import { INTRO_S, MISSIONS, STORY_KEY, nextMission, saveStars, starText, starsFor, totalStars } from './campaign.js';
import { createPacer } from './pacing.js';
import { TUTORIAL_KEY, createTutorial, tutorialHint, updateTutorial } from './tutorial.js';
import { MODS, PERKS, choosePerk, continueRun, createGame, step } from './game.js';
import { EMPTY_CAREER, addRun, rankOf, gradeOf, GRADES } from './career.js';
import { REWARD, applyRun, contractsFor, freshState } from './contracts.js';
import { createWorld } from './world.js';
import { prepareAircraft } from './models.js';
import { setMap } from './islands.js';
import { MAPS, MAP_ORDER, mapOf } from './maps.js';
import { drawHud } from './hud.js';
import { createAudio } from './audio.js';
import { bindTouch, createInput, requestTiltPermission } from './input.js';
import { AIRCRAFT, AIRCRAFT_ORDER } from './aircraft.js';
import { LANGS, getLang, setLang, t } from './i18n.js';
import { LEVELS, NAVY_PLANE, carrierCapable } from './landing.js';

const BEST_KEY = 'sky-guardian:best';
const PLANE_KEY = 'sky-guardian:plane';
const CAREER_KEY = 'sky-guardian:career';
const CONTRACTS_KEY = 'sky-guardian:contracts';
const VIEW_KEY = 'sky-guardian:view';
const KEYS_KEY = 'sky-guardian:keys';
const GRADE_KEY = 'sky-guardian:bestGrade';
const DAILY_KEY = 'sky-guardian:daily';
const LANG_KEY = 'sky-guardian:lang';
const LAND_BEST_KEY = 'sky-guardian:landBest';

// ---------- ngôn ngữ: mặc định theo trình duyệt, nhớ lựa chọn ----------
setLang(localStorage.getItem(LANG_KEY) ?? (/^vi\b/i.test(navigator.language ?? '') ? 'vi' : 'en'));
// Chữ tĩnh trong index.html: giữ bản gốc tiếng Việt của từng nút chữ và thuộc tính, dịch lại mỗi lần đổi ngôn ngữ.
const htmlOrig = new WeakMap();
const ATTRS = ['aria-label', 'title'];
function applyHtml() {
  const lang = getLang();
  document.documentElement.lang = lang;
  document.title = t('Sky Guardian – Bảo vệ bầu trời');
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.closest('script, [data-dyn]')) continue;
    if (!htmlOrig.has(n)) htmlOrig.set(n, n.nodeValue);
    const orig = htmlOrig.get(n);
    const m = orig.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (m[2]) n.nodeValue = m[1] + t(m[2]) + m[3];
  }
  for (const el of document.querySelectorAll('[aria-label], [title]')) {
    for (const a of ATTRS) {
      if (!el.hasAttribute(a) || (a === 'title' && el.hasAttribute('data-dyn'))) continue;
      const k = `data-orig-${a}`;
      if (!el.hasAttribute(k)) el.setAttribute(k, el.getAttribute(a));
      el.setAttribute(a, t(el.getAttribute(k)));
    }
  }
}
applyHtml();

// ---------- thử thách hằng ngày: cùng hạt giống và biến thể cho mọi người trong ngày ----------
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dailySpec() {
  const day = today();
  let h = 2166136261;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const ids = Object.keys(MODS);
  return { day, seed: h, mod: ids[h % ids.length] };
}
const getDaily = () => {
  try {
    const d = JSON.parse(localStorage.getItem(DAILY_KEY) ?? '{}');
    return d.day === today() ? d : { day: today(), best: 0 };
  } catch {
    return { day: today(), best: 0 };
  }
};
let daily = false;
const getCareer = () => {
  try {
    return { ...EMPTY_CAREER, ...JSON.parse(localStorage.getItem(CAREER_KEY) ?? '{}') };
  } catch {
    return { ...EMPTY_CAREER };
  }
};
const getContracts = () => {
  try {
    return freshState(JSON.parse(localStorage.getItem(CONTRACTS_KEY) ?? 'null'), today());
  } catch {
    return freshState(null, today());
  }
};
const $ = (id) => document.getElementById(id);
const touchDevice = matchMedia('(pointer: coarse)').matches;
// Có cảm biến nghiêng thì mới hiện công tắc con quay hồi chuyển.
const hasGyro = touchDevice && 'DeviceOrientationEvent' in window;
document.body.classList.toggle('touch', hasGyro);

// Bản đồ chơi tự do / luyện hạ cánh (chiến dịch luôn ở Lam Hải, thử thách ngày đổi bản đồ theo ngày).
// Chọn trước khi dựng thế giới để khỏi dựng đất liền hai lần lúc mở game.
const MAP_KEY = 'sky-guardian:map';
let mapPick = MAPS[localStorage.getItem(MAP_KEY)] ? localStorage.getItem(MAP_KEY) : 'lamhai';
setMap(mapPick);
const world = createWorld($('game'));
const hudCanvas = $('hud');
const hud = hudCanvas.getContext('2d');
let W = 0;
let H = 0;
const input = createInput();
bindTouch($('frame'), { fire: $('fireBtn'), flare: $('flareBtn'), boost: $('boostBtn') }, input);
world.setView(localStorage.getItem(VIEW_KEY) ?? 'chase');
function toggleView() {
  world.setView(world.view === 'cockpit' ? 'chase' : 'cockpit');
  localStorage.setItem(VIEW_KEY, world.view);
  syncView();
}
// Bảng phím đóng sẵn (hướng dẫn từng bước đã dạy phím, góc màn hình có nhắc "H: xem phím"); mở bằng H.
let keysOpen = localStorage.getItem(KEYS_KEY) === '1';
function syncKeys() {
  const flying = running && !paused && !perkShown;
  $('keyHelp').classList.toggle('hidden', !flying || !keysOpen);
  $('keyChip').classList.toggle('hidden', !flying || keysOpen);
}
function syncView() {
  $('viewBtn').setAttribute('aria-pressed', String(world.view === 'cockpit'));
  $('viewBtn').title = t(world.view === 'cockpit' ? 'Đang trong buồng lái' : 'Đang bám đuôi');
}
syncView();
$('viewBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  toggleView();
  syncZoomBtns();
});

// ---------- thu phóng máy bay: camera bám đuôi khi bay, camera nhà chứa ở màn chọn máy bay ----------
const ZOOM_KEY = 'sky-guardian:zoom';
const HZOOM_KEY = 'sky-guardian:hangarZoom';
world.chaseZoom = Number(localStorage.getItem(ZOOM_KEY)) || 1;
world.hangarView.dist = Math.max(0.85, Math.min(3.2, Number(localStorage.getItem(HZOOM_KEY)) || world.hangarView.dist));
/** dir > 0: phóng to (camera lại gần), dir < 0: thu nhỏ; số lẻ cho chuột lăn / chụm hai ngón. */
function zoomBy(dir) {
  if (game && !game.over) {
    world.chaseZoom *= 1.2 ** -dir;
    localStorage.setItem(ZOOM_KEY, world.chaseZoom.toFixed(3));
  } else if (!game) {
    world.hangarView.dist = Math.max(0.85, Math.min(3.2, world.hangarView.dist * 1.15 ** -dir));
    localStorage.setItem(HZOOM_KEY, world.hangarView.dist.toFixed(3));
  }
}
function syncZoomBtns(on = running) {
  const show = on && world.view !== 'cockpit';
  $('zoomInBtn').classList.toggle('hidden', !show);
  $('zoomOutBtn').classList.toggle('hidden', !show);
}
for (const [id, dir] of [['zoomInBtn', 1], ['zoomOutBtn', -1]]) {
  $(id).addEventListener('click', (e) => {
    e.stopPropagation();
    zoomBy(dir);
  });
}
for (const b of document.querySelectorAll('[data-zoom]')) b.addEventListener('click', () => zoomBy(Number(b.dataset.zoom)));
// chuột lăn: trên cảnh 3D (không phải trên bảng chữ cuộn được)
const onScene = (el) => el === $('game') || el === $('hud') || el?.id === 'start';
addEventListener('wheel', (e) => {
  if (!onScene(e.target)) return;
  e.preventDefault();
  zoomBy(-Math.sign(e.deltaY) * Math.min(1, Math.abs(e.deltaY) / 100));
}, { passive: false });
// chụm / dang hai ngón ở màn chọn máy bay
let pinch = null;
addEventListener('touchmove', (e) => {
  if (game || e.touches.length !== 2 || !onScene(e.target)) return (pinch = null);
  const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  if (pinch) zoomBy(Math.log(d / pinch) / Math.log(1.15));
  pinch = d;
}, { passive: true });
addEventListener('touchend', () => (pinch = null));
// kéo một ngón / chuột trên cảnh ở màn chọn máy bay: ngang xoay quanh máy bay, dọc đổi góc nhìn trên / dưới
const spinPtrs = new Map();
addEventListener('pointerdown', (e) => {
  if (game || !onScene(e.target) || (e.pointerType === 'mouse' && e.button !== 0)) return;
  spinPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const hv = world.hangarView;
  hv.vel = 0;
  hv.held = true;
  hv.idleT = 0;
  hv.lastMove = e.timeStamp;
});
addEventListener('pointermove', (e) => {
  const s = spinPtrs.get(e.pointerId);
  if (!s) return;
  // hai ngón là đang chụm để thu phóng, không xoay
  // Cảm ứng: vuốt dọc dành cho cuộn trang nên chỉ xoay ngang; chuột thì kéo dọc để đổi góc nhìn trên / dưới.
  const dy = e.pointerType === 'touch' ? 0 : e.clientY - s.y;
  if (spinPtrs.size === 1 && !game) world.hangarView.drag(e.clientX - s.x, dy, e.timeStamp);
  s.x = e.clientX;
  s.y = e.clientY;
});
const spinEnd = (e) => {
  if (!spinPtrs.delete(e.pointerId)) return;
  if (spinPtrs.size === 0) world.hangarView.release(e.timeStamp);
};
addEventListener('pointerup', spinEnd);
addEventListener('pointercancel', spinEnd);
const audio = createAudio();
window.addEventListener('pointerdown', () => audio.unlock(), { capture: true });
// sinh sẵn âm thanh khi trình duyệt rảnh (sau khi màn chọn máy bay đã hiện)
(window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => audio.prepare(), { timeout: 3000 });
// Bóng che khuất của từng loại máy bay địch: tính sẵn khi máy rảnh (mỗi lượt rảnh một loại, phần lớn xong ngay ở màn
// chọn máy bay), kẻo loại mới xuất hiện lần đầu giữa trận thì khựng. Kết quả được lưu vào máy, lần sau không phải tính.
{
  const queue = [...AIRCRAFT_ORDER, 'drone', 'bomber', 'awacs'];
  const idle = window.requestIdleCallback ?? ((f) => setTimeout(() => f({ didTimeout: true, timeRemaining: () => 0 }), 200));
  const next = (dl) => {
    // giữa trận chỉ làm khi khung hình còn dư nhiều thời gian; ở màn chọn máy bay thì cứ làm
    while (queue.length && (!running || dl.timeRemaining() > 12)) {
      if (prepareAircraft(queue.shift())) break;
    }
    if (queue.length) idle(next);
  };
  setTimeout(() => idle(next), 1500);
}
window.addEventListener('keydown', () => audio.unlock(), { capture: true });

let game = null;
let mode = 'touch';
let tutorial = createTutorial(true);
/** Nhiệm vụ chiến dịch đang chơi (chỉ số MISSIONS) hoặc null khi chơi vô tận. */
let storyIdx = null;
const getStory = () => {
  try {
    return JSON.parse(localStorage.getItem(STORY_KEY)) ?? { stars: {} };
  } catch {
    return { stars: {} };
  }
};
let running = false;
let paused = false;
let last = performance.now();
let planeIdx = Math.max(0, AIRCRAFT_ORDER.indexOf(localStorage.getItem(PLANE_KEY)));
let factIdx = 0;
let hangarT = 0;

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  world.resize(W, H);
  // HUD vẽ lại mỗi khung: điện thoại 2x đã đủ nét chữ, đỡ một lớp toàn màn hình rất lớn phải vẽ và ghép
  const dpr = Math.min(window.devicePixelRatio || 1, touchDevice ? 2 : 2.5);
  hudCanvas.width = Math.round(W * dpr);
  hudCanvas.height = Math.round(H * dpr);
  hud.setTransform(dpr, 0, 0, dpr, 0, 0);
}
// Xoay máy: Android / iPhone báo kích thước cũ trong lúc xoay, nên đo lại thêm vài lần sau khi xoay xong.
let resizeTimers = [];
function resizeSoon() {
  resize();
  for (const t of resizeTimers) clearTimeout(t);
  resizeTimers = [120, 350, 800].map((ms) => setTimeout(resize, ms));
}
window.addEventListener('resize', resizeSoon);
window.addEventListener('orientationchange', resizeSoon);
screen.orientation?.addEventListener?.('change', resizeSoon);
window.visualViewport?.addEventListener('resize', resizeSoon);
document.addEventListener('fullscreenchange', resizeSoon);
resize();

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('hidden', s.id !== id);
}

// ---------- nhà chứa máy bay ----------
const getBest = () => Number(localStorage.getItem(BEST_KEY) ?? 0);
const planeId = () => AIRCRAFT_ORDER[planeIdx];

const STEALTH_LEVEL = (s) => (s >= 0.9 ? 'Tàng hình rất tốt' : s >= 0.7 ? 'Tàng hình tốt' : s >= 0.5 ? 'Tàng hình khá' : 'Tàng hình hạn chế');
/** Ba nhiệm vụ hôm nay kèm tiến độ, mỗi dòng một phần tử. */
function renderContracts(el) {
  const st = getContracts();
  el.replaceChildren(
    ...contractsFor(st.day).map((c) => {
      const done = st.done.includes(c.id);
      const v = Math.min(c.n, st.prog[c.id] ?? 0);
      const li = document.createElement('li');
      li.className = done ? 'done' : '';
      li.textContent = `${done ? '✅' : '◻️'} ${t(c.text, { n: c.n })}` + (done ? '' : ` · ${v}/${c.n}`) + ` · +${REWARD[c.tier]}`;
      return li;
    }),
  );
}
const rankLine = (r, xp) =>
  t('Quân hàm: {rank}', { rank: r.name }) + (r.next ? t(' · còn {n} điểm tới {rank}', { n: r.next.xp - xp, rank: r.next.name }) : '');

function renderCard() {
  const a = AIRCRAFT[planeId()];
  $('planeName').textContent = a.name;
  // Tiếng Anh viết số thập phân bằng dấu chấm (Mach 1,6 → Mach 1.6).
  const num = (v) => (getLang() === 'en' ? v.replace(/(\d),(\d)/g, '$1.$2') : v);
  const top = num(a.topSpeed);
  $('planeMeta').textContent = t('{origin} · {maker} · bay lần đầu {year} · {role} · tối đa {top}', { origin: a.origin, maker: a.maker, year: String(a.firstFlight), role: a.role, top }) + (a.stealth ? (a.rcs ? t(' · {level} (RCS ước tính {rcs})', { level: STEALTH_LEVEL(a.stealth), rcs: num(a.rcs) }) : t(' · {level}', { level: STEALTH_LEVEL(a.stealth) })) : '') + (a.noGun ? t(' · Không có pháo, chỉ dùng tên lửa') : '');
  const all = AIRCRAFT_ORDER.map((id) => AIRCRAFT[id].stats);
  const rel = (k) => a.stats[k] / Math.max(...all.map((s) => s[k]));
  const rows = [
    ['Tốc độ', rel('max')],
    ['Cơ động', rel('turn')],
    ['Độ bền', rel('hp')],
    ['Tên lửa', rel('missiles')],
    ['Tàng hình', a.stealth ?? 0],
  ];
  $('planeStats').replaceChildren(
    ...rows.flatMap(([label, v]) => {
      const l = document.createElement('span');
      l.textContent = t(label);
      const bar = document.createElement('div');
      bar.className = 'bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.round(v * 100)}%`;
      bar.append(fill);
      return [l, bar];
    }),
  );
  $('planeFact').textContent = t(a.facts[factIdx % a.facts.length]);
  localStorage.setItem(PLANE_KEY, planeId());
  renderContracts($('contracts'));
  const best = getBest();
  $('bestStart').textContent = best ? t('Điểm cao nhất: {n}', { n: best }) : '';
  const c = getCareer();
  const r = rankOf(c.xp);
  const ds = dailySpec();
  const db = getDaily();
  $('dailyBtn').setAttribute('aria-pressed', String(daily));
  $('dailyBtn').textContent = t('📅 Thử thách hôm nay: {v}', { v: daily ? 'Bật' : 'Tắt' });
  $('dailyInfo').textContent = daily
    ? t('{name}: {desc} · cùng một trận cho mọi người trong ngày', { name: MODS[ds.mod].name, desc: MODS[ds.mod].desc }) + (db.best ? t(' · điểm cao hôm nay {n}', { n: db.best }) : '')
    : '';
  $('rankStart').textContent = rankLine(r, c.xp) + (c.games ? t(' · {games} ván, hạ {kills} máy bay', { games: c.games, kills: c.kills }) : '');
  $('rankBar').style.width = `${Math.round(r.progress * 100)}%`;
  const sp = getStory();
  $('storyBtn').textContent = t('🎖️ Chiến dịch · {s}/{max} ★', { s: totalStars(sp), max: MISSIONS.length * 3 });
}

// ---------- chiến dịch ----------
const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
function showStory() {
  const sp = getStory();
  const next = nextMission(sp);
  $('storyTotal').textContent = t('{s}/{max} ★ · mỗi nhiệm vụ 3 sao: hoàn thành và hai thử thách', { s: totalStars(sp), max: MISSIONS.length * 3 });
  $('storyList').replaceChildren(
    ...MISSIONS.flatMap((m, i) => {
      const b = document.createElement('button');
      const n = sp.stars?.[m.id] ?? 0;
      b.className = 'mission' + (i === next ? ' next' : '') + (n ? ' done' : '');
      b.innerHTML = `<small></small><b></b><span></span>`;
      b.children[0].textContent = t('Nhiệm vụ {n}', { n: i + 1 });
      b.children[1].textContent = t(m.name);
      b.children[2].textContent = starStr(n);
      b.addEventListener('click', () => showBrief(i));
      // đầu mỗi chương: dòng tiêu đề chương chiếm hết bề ngang lưới
      return m.chapter ? [Object.assign(document.createElement('h3'), { className: 'chapter', textContent: t(m.chapter) }), b] : [b];
    }),
  );
  show('story');
}
function showBrief(i) {
  const m = MISSIONS[i];
  const n = getStory().stars?.[m.id] ?? 0;
  $('briefNo').textContent = t('Nhiệm vụ {n}/{total}', { n: i + 1, total: MISSIONS.length }) + (n ? ` · ${starStr(n)}` : '');
  $('briefName').textContent = t(m.name);
  $('briefPlace').textContent = t(m.place);
  $('briefText').textContent = t(m.brief);
  $('briefGoals').replaceChildren(...m.goals.map((x) => Object.assign(document.createElement('li'), { textContent: `⚔ ${t(x)}` })));
  $('briefStars').replaceChildren(
    ...[['Hoàn thành nhiệm vụ', {}], ...m.stars.map(starText)].map(([k, p]) => Object.assign(document.createElement('li'), { textContent: `★ ${t(k, p)}` })),
  );
  $('briefGo').onclick = () => {
    storyIdx = i;
    trainLevel = null;
    play();
  };
  show('brief');
}
renderCard();
setInterval(() => {
  factIdx++;
  if (!running) $('planeFact').textContent = t(AIRCRAFT[planeId()].facts[factIdx % AIRCRAFT[planeId()].facts.length]);
}, 5000);
$('prevPlane').addEventListener('click', () => {
  planeIdx = (planeIdx + AIRCRAFT_ORDER.length - 1) % AIRCRAFT_ORDER.length;
  renderCard();
});
$('nextPlane').addEventListener('click', () => {
  planeIdx = (planeIdx + 1) % AIRCRAFT_ORDER.length;
  renderCard();
});

// ---------- ván chơi ----------
function start(selected = 'touch') {
  pendingReveal = null;
  mode = selected;
  input.setMode(mode);
  input.reset();
  if (input.getGyro()) input.calibrate();
  // Lần đầu chơi (hoặc bấm "xem lại hướng dẫn"): hướng dẫn từng bước ngay trong đợt 1.
  tutorial = createTutorial(trainLevel != null || localStorage.getItem(TUTORIAL_KEY) === '1');
  const ds = dailySpec();
  if (trainLevel != null) {
    // Màn tàu sân bay cần máy bay hải quân: tự đổi sang F/A-18E nếu máy bay đang chọn không hạ được trên tàu.
    const navy = LEVELS[trainLevel].kind === 'carrier' && !carrierCapable(AIRCRAFT[planeId()]);
    game = createGame({ plane: navy ? NAVY_PLANE : planeId(), mode: 'landing', level: trainLevel, map: mapPick });
  } else if (storyIdx != null) game = createGame({ plane: planeId(), story: storyIdx, map: MISSIONS[storyIdx].map ?? 'lamhai' });
  else game = daily ? createGame({ plane: planeId(), seed: ds.seed, mod: ds.mod, map: MAP_ORDER[ds.seed % MAP_ORDER.length] }) : createGame({ plane: planeId(), map: mapPick });
  landUi = null;
  perkShown = false;
  running = true;
  paused = false;
  show(null);
  $('pauseBtn').classList.remove('hidden');
  $('viewBtn').classList.remove('hidden');
  syncZoomBtns();
  $('controls').classList.remove('hidden');
  last = performance.now();
  // thời tiết xấu: báo ngay đầu trận để người chơi hiểu vì sao trời tối, máy bay bị xô
  const wx = game.weather;
  if (wx && game.mode !== 'landing' && (wx.kind !== 'clear' || game.map !== 'lamhai')) {
    // bản đồ (ngoài Lam Hải quen thuộc) và thời tiết xấu: báo ngay đầu trận
    const M = mapOf(game.map);
    const parts = [game.map !== 'lamhai' ? `${M.icon} ${t(M.name)}` : null, wx.kind !== 'clear' ? t(wx.name) : null, wx.gust >= 0.5 ? t('gió giật') : null].filter(Boolean);
    game.toasts.push({ text: '{w}', params: { w: parts.join(' · ') }, kind: 'info', until: game.t + (game.story ? 10 : 6) });
  }
}


// Giữ khung hình mượt: đo mỗi giây; chậm thì giảm độ phân giải trước, hết mức mới tắt bớt hiệu ứng.
// Không bao giờ tăng lại đúng mức vừa phải bỏ, để khỏi dao động lên xuống.
const quality = { scale: 1, cap: 1, frames: 0, time: 0, good: 0 };
// Ô FPS: ?fps hiện bản chi tiết cho người làm game; người chơi bật "Hiện FPS" trong Cài đặt thì hiện bản gọn.
const fpsDev = new URLSearchParams(location.search).has('fps');
const SHOWFPS_KEY = 'sky-guardian:showfps';
let showFps = fpsDev || localStorage.getItem(SHOWFPS_KEY) === '1';
const fpsBox = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fps' }));
fpsBox.classList.toggle('hidden', !showFps);

// ?quality=0|1|2|3 khoá mức chất lượng (tắt tự điều chỉnh).
const fixedTier = new URLSearchParams(location.search).get('quality');
if (fixedTier !== null) world.setQuality(Math.max(0, Math.min(3, Number(fixedTier) || 0)));

// Cài đặt đồ hoạ: Tự động (máy tính bắt đầu ở Siêu nét rồi tự hạ nếu chậm), hoặc khoá một mức.
// Siêu nét vẽ ở độ phân giải gấp 1,5 lần màn hình rồi thu nhỏ (siêu lấy mẫu) cho mép thật mịn.
const GFX_KEY = 'sky-guardian:gfx';
const GFX = { auto: 'Tự động', ultra: 'Siêu nét', high: 'Cao', low: 'Tiết kiệm' };
const coarse = matchMedia('(pointer: coarse)').matches;
let gfx = GFX[localStorage.getItem(GFX_KEY)] ? localStorage.getItem(GFX_KEY) : 'auto';
/** Mức đang chạy thật (Tự động có thể tự hạ): tên hiển thị theo tier. */
const TIER_NAME = ['Rất nhẹ', 'Tiết kiệm', 'Cao', 'Siêu nét'];
const GFX_NOTE = {
  auto: 'Máy tính bắt đầu ở Siêu nét, điện thoại ở Tiết kiệm; game tự hạ khi chậm và tự nâng lại khi dư sức, để luôn mượt.',
  low: 'Nhẹ nhất: bóng đổ và ánh loá cơ bản, không khử răng cưa nhiều mẫu, không tia nắng, vẽ ở 80% độ phân giải. Hợp máy yếu, đỡ nóng và hao pin.',
  high: 'Khử răng cưa, bóng đổ nét, tia nắng xuyên mây, vẽ đúng độ phân giải màn hình.',
  ultra: 'Như Cao, thêm bóng đổ rất nét, làm nét ảnh mạnh hơn và vẽ ở 150% độ phân giải rồi thu nhỏ cho mép thật mịn. Cần máy mạnh.',
};
// Độ phân giải vẽ cảnh so với màn hình. Tự động: bộ chỉnh tự tăng giảm. Chọn tay thì giữ cố định (chỉ mức đồ hoạ còn tự hạ).
const RES_KEY = 'sky-guardian:res';
const RES_OPTS = ['auto', '0.6', '0.75', '1', '1.25', '1.5'];
let res = RES_OPTS.includes(localStorage.getItem(RES_KEY)) ? localStorage.getItem(RES_KEY) : 'auto';
function applyGfx() {
  if (fixedTier !== null) return;
  const set = (tier, scale, cap) => {
    world.setQuality(tier);
    quality.scale = scale;
    quality.cap = cap;
    quality.good = 0;
    world.setScale(scale);
  };
  if (gfx === 'ultra') set(3, 1.5, 1.5);
  else if (gfx === 'high') set(2, 1, 1);
  else if (gfx === 'low') set(1, 0.8, 0.8);
  else if (coarse) {
    // Điện thoại: giữ khoảng 1 triệu điểm ảnh (màn 2400×1080 ở mật độ 2x là 1,4 triệu). Mắt khó thấy khác trên màn
    // nhỏ mật độ cao (bộ làm nét bù lại), nhưng GPU bớt ~30% việc, đỡ nóng máy và hao pin khi chơi lâu.
    // theo kích thước màn hình (không đổi khi xoay, không phụ thuộc thanh địa chỉ đang hiện hay ẩn)
    const px = Math.min(screen.width * screen.height, innerWidth * innerHeight * 1.3) * Math.min(devicePixelRatio || 1, 2) ** 2;
    const s = Math.min(1, Math.max(0.7, Math.sqrt(1.0e6 / px)));
    set(1, s, s);
  }
  else set(3, 1.25, 1.5);
  if (res !== 'auto') set(world.tier, Number(res), Number(res));
}
applyGfx();

// Tốc độ khung hình: Tự động = chạy theo tần số quét màn hình, ưu tiên đồ hoạ (chỉ hạ đồ hoạ khi dưới 60). Chọn 90 / 120 / 144 / 165 / 185 thì
// game giới hạn ở mức đó (nếu màn hình quét nhanh hơn) và tự hạ đồ hoạ khi chưa đạt. Trình duyệt không vẽ nhanh hơn
// tần số quét của màn hình, nên mức chọn cao hơn màn hình chỉ có nghĩa là "nhanh nhất màn hình cho phép".
const FPS_KEY = 'sky-guardian:fps';
const FPS_OPTS = ['auto', '60', '90', '120', '144', '165', '185'];
let fpsPick = FPS_OPTS.includes(localStorage.getItem(FPS_KEY)) ? localStorage.getItem(FPS_KEY) : 'auto';
// Điện thoại / máy tính bảng ở Tự động: giữ 60 FPS dù màn hình quét 120 Hz. Vẽ 120 khung khiến máy nóng nhanh, chip
// tự hạ xung rồi bộ chỉnh phải hạ đồ hoạ; 60 FPS ổn định cho hình đẹp hơn và đỡ hao pin. Muốn 90/120 thì chọn tay.
const fpsCap = () => (fpsPick === 'auto' ? (coarse ? 60 : 0) : Number(fpsPick));
const pacer = createPacer();
pacer.cap = fpsCap();

function tuneQuality(raw) {
  if (document.hidden || raw > 0.25) return;
  quality.frames++;
  // Một khung khựng lẻ (dựng mô hình mới, trình duyệt dọn bộ nhớ) chỉ tính tối đa bằng hai khung bình thường: nếu không,
  // một cú khựng 0,3 giây đủ kéo trung bình cả giây vượt ngưỡng, bộ chỉnh hạ độ phân giải rồi vài giây sau nâng lại,
  // mỗi lần đổi lại thêm một cú khựng và hình lúc nét lúc mờ. Máy chậm thật thì khung nào cũng chậm, vẫn bị hạ như cũ.
  quality.time += Math.min(raw, 2 / pacer.target());
  if (quality.time < 1) return;
  const ms = (quality.time / quality.frames) * 1000;
  if (showFps) {
    const s = world.stats();
    fpsBox.textContent = fpsDev
      ? `${Math.round(1000 / ms)} FPS (mục tiêu ${Math.round(pacer.target())}, màn hình ${pacer.hz} Hz) · tier ${s.tier} · ${Math.round(s.scale * 100)}% · ${s.calls} draw calls · ${Math.round(s.triangles / 1000)}k tris`
      : `${Math.round(1000 / ms)} FPS · ${t('màn hình {hz} Hz', { hz: pacer.hz })} · ${t(TIER_NAME[s.tier])} · ${Math.round(s.scale * 100)}%`;
  }
  quality.frames = 0;
  quality.time = 0;
  if (fixedTier !== null || gfx !== 'auto') return;
  if (res !== 'auto') {
    // độ phân giải người chơi chọn: giữ nguyên, chỉ hạ mức hiệu ứng khi quá chậm
    if (ms > (1000 / pacer.target()) * 1.14 && world.tier > 0) world.setQuality(world.tier - 1);
    return;
  }
  // Ngân sách mỗi khung theo FPS mục tiêu (60 → 16,7 ms; 120 → 8,3 ms): chậm hơn 14% thì hạ, nhanh dư thì nâng lại.
  const budget = 1000 / pacer.target();
  if (ms > budget * 1.14) {
    quality.good = 0;
    // Siêu nét: hạ siêu lấy mẫu về 1 trước, rồi bỏ mức Siêu nét, sau đó mới giảm độ phân giải.
    if (world.tier >= 3 && quality.scale <= 1) {
      world.setQuality(2);
      quality.cap = 1;
    } else if (world.tier >= 3) {
      quality.cap = Math.max(1, quality.scale - 0.1);
      quality.scale = Math.max(1, quality.scale - 0.25);
      world.setScale(quality.scale);
    } else if (quality.scale > 0.65) {
      quality.cap = quality.scale - 0.05;
      quality.scale = Math.max(0.6, quality.scale - 0.15);
      world.setScale(quality.scale);
    } else if (world.tier > 0) {
      world.setQuality(world.tier - 1);
      quality.scale = quality.cap = 0.85;
      world.setScale(quality.scale);
    }
  } else if (ms < budget * 1.056 && quality.scale < quality.cap) {
    if (++quality.good >= 3) {
      quality.good = 0;
      quality.scale = Math.min(quality.cap, quality.scale + 0.1);
      world.setScale(quality.scale);
    }
  } else quality.good = 0;
}

let slowUntil = 0;
// ---------- luyện hạ cánh ----------
/** Màn luyện hạ cánh đang chọn (chỉ số LEVELS) hoặc null khi chơi chiến dịch. */
let trainLevel = null;
function showLandSel() {
  const navyName = AIRCRAFT[NAVY_PLANE].name;
  const own = carrierCapable(AIRCRAFT[planeId()]);
  $('landLevels').replaceChildren(
    ...LEVELS.map((L, i) => {
      const b = document.createElement('button');
      b.className = i === 0 ? 'btn primary' : 'btn';
      b.textContent = `${i + 1}. ${t(L.name)}` + (L.kind === 'carrier' && !own ? ` (${navyName})` : '');
      b.addEventListener('click', () => {
        trainLevel = i;
        storyIdx = null;
        play();
      });
      return b;
    }),
  );
  show('landSel');
}
// Màn hạ cánh: nút chạm đổi vai trò (tăng ga, giảm ga, thả càng).
let landUi = null;
const BTN_HTML = new Map();
function syncLandButtons() {
  const L = game?.landing;
  // Lăn trên đường băng với máy bay có dù hãm: nút càng thành nút bung dù.
  const role = !L ? false : L.phase === 'roll' && game.spec.chute && !L.chute ? 'chute' : 'land';
  if (role === landUi) return;
  landUi = role;
  const map = { boostBtn: 'GA +', flareBtn: 'GA −', fireBtn: role === 'chute' ? 'DÙ HÃM' : 'CÀNG' };
  for (const [id, label] of Object.entries(map)) {
    const b = $(id);
    if (!BTN_HTML.has(id)) BTN_HTML.set(id, b.innerHTML);
    if (role) b.textContent = t(label);
    else b.innerHTML = BTN_HTML.get(id);
  }
}
// ---------- chọn nâng cấp giữa các đợt ----------
let perkShown = false;
function showPerks() {
  perkShown = true;
  input.reset();
  $('perkTitle').textContent = t('Hoàn thành đợt {wave} · Chọn nâng cấp', { wave: game.wave });
  $('perkCards').classList.toggle('four', game.choice.options.length > 3);
  $('perkCards').replaceChildren(
    ...game.choice.options.map((id, i) => {
      const P = PERKS[id];
      const b = document.createElement('button');
      b.className = 'perk-card';
      const cur = game.perks[id] ?? 0;
      b.innerHTML = `<span class="icon"></span><b></b><small></small><span class="lvl"></span>`;
      b.querySelector('.icon').textContent = P.icon;
      b.querySelector('b').textContent = `${i + 1}. ${t(P.name)}`;
      b.querySelector('small').textContent = t(P.desc);
      b.querySelector('.lvl').textContent = P.max > 1 ? t('Cấp {n}/{max}', { n: cur + 1, max: P.max }) : t('Một lần');
      b.addEventListener('click', () => pickPerk(id));
      return b;
    }),
  );
  $('controls').classList.add('hidden');
  show('perk');
}
function pickPerk(id) {
  if (!game?.choice || !choosePerk(game, id)) return;
  perkShown = false;
  show(null);
  $('controls').classList.remove('hidden');
  handleEvents();
  last = performance.now();
}
addEventListener('keydown', (e) => {
  if (!perkShown || !game?.choice) return;
  const i = Number(e.key) - 1;
  if (i >= 0 && i < game.choice.options.length) pickPerk(game.choice.options[i]);
});
// Chạm hoặc bấm phím bất kỳ để bỏ qua cảnh cất/hạ cánh (trừ khi bấm vào nút như tạm dừng).
const skipCine = (e) => {
  if (running && !paused && !perkShown && game?.cine && !e.target?.closest?.('button')) game.cine.skip = true;
  // chạm (không phải vào nút) để bỏ qua phân cảnh giới thiệu mục tiêu
  if (running && !paused && world.sceneKind === 'reveal' && !e.target?.closest?.('button')) {
    world.endScene();
    slowUntil = 0;
  }
};
addEventListener('pointerdown', skipCine);
addEventListener('keydown', skipCine);
// Trình duyệt thu hồi GPU (điện thoại thiếu bộ nhớ, chuyển ứng dụng lâu, đổi card đồ hoạ): tạm dừng trận để không
// bị bắn hạ khi màn hình đen; Three.js tự dựng lại mọi thứ khi GPU được trả. Quá 5 giây chưa trả thì mời tải lại.
let glLostTimer = 0;
world.onContextLost = () => {
  pause();
  clearTimeout(glLostTimer);
  glLostTimer = setTimeout(() => $('glLost').classList.remove('hidden'), 5000);
};
world.onContextRestored = () => {
  clearTimeout(glLostTimer);
  $('glLost').classList.add('hidden');
  applyGfx();
};
$('glReload').addEventListener('click', () => location.reload());

// Cài như ứng dụng (PWA): service worker lưu game để chơi offline (trên máy chạy thử chỉ bật khi thêm ?sw).
// Chrome / Edge báo có thể cài thì hiện nút "Cài lên máy"; iPhone, iPad không có hộp cài nên nút chỉ cách thêm vào
// màn hình chính. Đã mở dạng ứng dụng thì ẩn nút.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || new URLSearchParams(location.search).has('sw'))) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
const installBtn = $('installBtn');
const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone === true;
const appleTouch = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installEvt = null;
if (appleTouch && !standalone) installBtn.classList.remove('hidden');
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvt = e;
  installBtn.classList.remove('hidden');
});
addEventListener('appinstalled', () => {
  installEvt = null;
  installBtn.classList.add('hidden');
});
installBtn.addEventListener('click', async () => {
  if (installEvt) {
    installEvt.prompt();
    const { outcome } = await installEvt.userChoice.catch(() => ({}));
    installEvt = null;
    if (outcome === 'accepted') installBtn.classList.add('hidden');
  } else if (appleTouch) {
    alert(t('Trên iPhone / iPad: bấm nút Chia sẻ của Safari rồi chọn "Thêm vào MH chính". Game sẽ mở toàn màn hình và chơi được khi mất mạng.'));
  }
});

let settleUntil = 0;
let menuNextAt = 0;
const warmMsg = $('warmMsg');
function loop(now) {
  // Giới hạn FPS khi mức chọn thấp hơn tần số quét: bỏ qua khung này, đợi lượt sau.
  if (!pacer.tick(now, !document.hidden)) {
    requestAnimationFrame(loop);
    return;
  }
  // Điện thoại ở màn chọn máy bay / tạm dừng: 30 khung mỗi giây là đủ (cảnh quay chậm), đỡ nóng máy lúc ngồi chọn.
  if (touchDevice && (!game || paused)) {
    if (now < menuNextAt) {
      requestAnimationFrame(loop);
      return;
    }
    menuNextAt = Math.max(menuNextAt + 1000 / 30, now - 1000 / 30);
  }
  const raw = (now - last) / 1000;
  const dtReal = Math.min(raw, 0.05);
  last = now;
  // vài khung đầu trận (biên dịch shader, nạp hình lên GPU) chậm bất thường: không tính vào bộ tự chỉnh đồ hoạ,
  // kẻo vừa vào trận đã bị hạ độ phân giải
  if (world.warming) settleUntil = now + 1500;
  warmMsg.classList.toggle('hidden', !(game && world.warming));
  // chỉ đo khi đang bay (menu trên điện thoại cố ý chạy 30 khung)
  if (now >= settleUntil && game && !paused) tuneQuality(raw);
  // Chậm thời gian một chút sau cú hạ đẹp (tên lửa, át chủ bài, chiếc cuối đợt).
  const dt = now < slowUntil ? dtReal * 0.35 : dtReal;
  // trận vừa tạo, shader còn đang biên dịch: chưa chạy đồng hồ trận
  if (running && !paused && !world.warming) {
    input.poll(dtReal);
    step(game, input.state, dt);
    if (!tutorial.finished || tutorial.flare === 'show') {
      const p = game.player;
      if (updateTutorial(tutorial, { stickX: input.state.stickX, events: game.events, warn: !!game.warn.missile, locked: !!p.lock?.locked, t: game.t, dt })) localStorage.setItem(TUTORIAL_KEY, '1');
    }
    input.consume();
    syncLandButtons();
    handleEvents();
    if (game.choice && !perkShown) showPerks();
    if (game.over) {
      running = false;
      $('controls').classList.add('hidden');
      setTimeout(gameOver, 1400);
    }
  }
  if (world.lost) {
    // chờ GPU được trả, không vẽ
  } else if (game) {
    world.render(game, world.warming ? 0 : running && !paused ? dt : game.over ? dt : 0);
  } else {
    hangarT += dtReal;
    world.renderHangar(planeId(), hangarT);
  }
  drawHud(hud, game, { w: W, h: H, project: world.project, stick: input.stick, mode, hint: game ? tutorialHint(tutorial, !touchDevice ? 'keys' : input.getGyro() ? 'gyro' : 'touch', game.t) : null, keys: !touchDevice, view: world.killCamOn ? 'chase' : world.view, scene: world.sceneKind });
  // chớp sáng vụ nổ hạt nhân: phủ trắng cả màn hình rồi tắt dần
  if (game && world.flash > 0.01) {
    hud.save();
    hud.globalAlpha = Math.min(1, world.flash);
    hud.fillStyle = '#fffaf0';
    hud.fillRect(0, 0, W, H);
    hud.restore();
  }
  audio.update(running && !paused ? game : null, dtReal, { view: world.killCamOn ? 'chase' : world.view, front: world.earFront });
  syncKeys();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

let pendingReveal = null;
/** Phân cảnh giới thiệu mục tiêu: quay chậm (thời gian game còn ~1/3) suốt 6,2 giây. */
function tryReveal() {
  if (!pendingReveal || !game || game.over) return (pendingReveal = null);
  if (game.cine || (game.story && game.t - game.playT < INTRO_S) || world.killCamOn) return;
  const e = pendingReveal;
  pendingReveal = null;
  if (e.target.hp <= 0 || !world.scene('reveal', e.target, e.size)) return;
  game.reveal.start = performance.now();
  slowUntil = performance.now() + 6200;
}
function handleEvents() {
  tryReveal();
  for (const e of game.events) {
    world.fx(e);
    audio.fx(e);
    if (e.type === 'kill' && e.slow) slowUntil = performance.now() + 650;
    // Hạ trùm hay tàu: quay cận cảnh vụ nổ (bỏ qua nếu đang bị tên lửa bám, để người chơi kịp né).
    if (e.type === 'kill' && e.boss && !e.by.startsWith('ally') && !game.warn.missile) {
      world.killCam(e.pos, e.size);
      slowUntil = performance.now() + 1500;
    }
    // Phân cảnh không chiến (camera ngắn + chậm thời gian).
    if (e.type === 'nearMiss' && world.scene('nearMiss', e.missile)) slowUntil = performance.now() + 1000;
    if (e.type === 'merge' && world.scene('merge', e.enemy)) slowUntil = performance.now() + 900;
    if (e.type === 'missileCam' && world.scene('missileCam', e.missile, e.target)) slowUntil = performance.now() + 900;
    // giới thiệu mục tiêu nhiệm vụ: đợi cảnh mở màn chiến dịch / cất cánh xong mới chiếu
    if (e.type === 'reveal') pendingReveal = e;
    if (e.type === 'lockWarn') navigator.vibrate?.(25);
    if (e.type === 'nearMiss') navigator.vibrate?.([30, 30, 30]);
    if (e.type === 'hit') navigator.vibrate?.(60);
    else if (e.type === 'baseHit') navigator.vibrate?.([100, 50, 100]);
    else if (e.type === 'pickup') navigator.vibrate?.(30);
    else if (e.type === 'explode' && e.big) navigator.vibrate?.(120);
    else if (e.type === 'missile' && e.enemy) navigator.vibrate?.([60, 40, 60]);
  }
  game.events.length = 0;
}

const TIPS = [
  'Rẽ gắt kết hợp thả mồi nhiệt là cách né tên lửa hiệu quả nhất. Mồi nhiệt không giới hạn, cứ thả khi nghe còi báo.',
  'Tăng tốc để đuổi kịp địch, thả tăng tốc để rẽ vòng hẹp hơn.',
  'Tiêm kích địch hay vòng ra sau lưng bạn: xem mũi tên đỏ ở mép màn hình và radar.',
  'Tên lửa chỉ dẫn đường khi đã KHOÁ mục tiêu. Bắn khi chưa khoá thì tên lửa bay thẳng.',
  'Bay quá thấp rất nguy hiểm: thả cần thì mũi máy bay tự về ngang.',
  'Núi chắn được tên lửa: lượn sát sườn đồi để tên lửa địch đâm vào núi.',
  'Đợt đánh chặn: ưu tiên oanh tạc cơ (chấm đỏ lớn trên radar) trước khi chúng tới căn cứ.',
  'Tiếp cận oanh tạc cơ từ bên sườn hoặc phía trước để tránh xạ thủ đuôi.',
  'Hạ địch liên tiếp trong 7 giây để nhân điểm tới x5.',
  'Né được tên lửa địch (để nó hụt) được cộng điểm thưởng.',
  'Địch bị hạ hay rơi vật phẩm phát sáng: bay qua để nhặt sửa chữa, tên lửa hoặc pháo quá tải.',
  'Nâng cấp "Đồng đội yểm trợ" cho thêm một tiêm kích phe ta; đồng đội bị hạ sẽ được bổ sung ở đợt sau.',
  'Kết hợp "Loạt kép" với "Khoang tên lửa mở rộng" để hạ hai mục tiêu một lúc.',
  'Săn tàu sân bay: bay sát mặt biển (dưới 120 m) thì pháo phòng không bắn tản mát và tàu không phóng được tên lửa.',
  'Pháo gần như không xuyên được vỏ tàu: dùng tên lửa, mỗi quả gây sát thương gấp ba lên tàu.',
  'Máy bay cảnh báo sớm thấy bạn là tháo chạy: giữ tăng tốc để đuổi kịp rồi khoá tên lửa.',
  'Tiêm kích hộ tống bay đội hình cho tới khi bạn tới gần: tấn công từ xa bằng tên lửa để chúng không kịp phản ứng.',
  'Nghe bíp đôi và thấy "BỊ RADAR KHOÁ": rẽ gắt cho địch mất vòng ngắm trước khi nó kịp phóng tên lửa.',
  'Thả mồi nhiệt khi tên lửa địch tới gần thì máy bay tự lăn thùng né (Su-35, Su-57 làm rắn hổ mang). Trên máy tính bấm Q.',
  'Địch thả "lá vàng rơi" hay "rắn hổ mang" là để bạn lao vượt lên trước: thả tăng tốc, giữ khoảng cách rồi bắn.',
  'Địch lộn Immelmann là sắp quay đầu giao đầu với bạn: chuẩn bị pháo.',
];

const OVER_TITLE = {
  base: 'Căn cứ bị phá huỷ',
  crash: 'Máy bay bị rơi',
  shot: 'Máy bay bị bắn hạ',
  landCrash: 'Hạ cánh thất bại',
  fuel: 'Hết nhiên liệu',
  trainDone: 'Hoàn thành khoá luyện hạ cánh',
};

function gameOver() {
  $('pauseBtn').classList.add('hidden');
  $('viewBtn').classList.add('hidden');
  syncZoomBtns(false);
  const training = game.mode === 'landing';
  for (const el of document.querySelectorAll('[data-camp]')) el.classList.toggle('hidden', training);
  for (const el of document.querySelectorAll('[data-train]')) el.classList.toggle('hidden', !training);
  if (training) {
    $('continueBtn').classList.add('hidden');
    return trainingOver();
  }
  const score = game.score;
  // Thử thách hằng ngày có bảng điểm riêng trong ngày.
  const dailyRun = !!game.mod;
  const db = getDaily();
  const best = dailyRun ? db.best : getBest();
  const isBest = score > best;
  if (isBest && dailyRun) localStorage.setItem(DAILY_KEY, JSON.stringify({ day: db.day, best: score }));
  else if (isBest) localStorage.setItem(BEST_KEY, String(score));
  $('overTitle').textContent = t(isBest ? 'Kỷ lục mới!' : OVER_TITLE[game.overReason] ?? 'Hết nhiệm vụ');
  const acc = game.shots ? Math.round((game.hits / game.shots) * 100) : 0;
  $('overExtra').textContent = t('Liên hoàn tốt nhất x{streak} · Bắn trúng {acc}% · Né {dodges} tên lửa · Thử thách phụ {bonus}', { streak: game.bestStreak, acc, dodges: game.dodges, bonus: game.bonusDone }) + (game.landings ? t(' · Hạ cánh {n} lần', { n: game.landings }) : '') + (game.lastLanding?.crashed ? ` · ${t(game.lastLanding.why)}` : '');
  // Xếp hạng S–D, nhớ hạng tốt nhất; chưa S thì nói còn thiếu bao nhiêu để có lý do bay lại.
  const gr = gradeOf({ wave: game.wave, acc, dodges: game.dodges, streak: game.bestStreak, bonus: game.bonusDone });
  const ORDER = GRADES.map(([n]) => n);
  const prevG = localStorage.getItem(GRADE_KEY);
  const newBestG = !prevG || ORDER.indexOf(gr.grade) < ORDER.indexOf(prevG);
  if (newBestG) localStorage.setItem(GRADE_KEY, gr.grade);
  const ge = $('overGrade');
  ge.textContent = gr.grade;
  ge.className = `grade g-${gr.grade}`;
  void ge.offsetWidth; // chạy lại hiệu ứng bật ra
  ge.classList.add('pop');
  $('overGradeInfo').textContent = (newBestG && prevG ? t('Hạng tốt nhất mới!') + ' · ' : '') + (gr.next ? t('Còn {n} điểm hạng nữa lên {g}', { n: gr.next, g: ORDER[ORDER.indexOf(gr.grade) - 1] }) : t('Hạng cao nhất!'));
  // Chiến dịch: 3 sao thay cho hạng S–D, nút nhiệm vụ tiếp / thử lại / về danh sách nhiệm vụ.
  const st = game.story;
  $('overGradeWrap').classList.toggle('hidden', !!st);
  $('overStory').classList.toggle('hidden', !st);
  $('nextMissionBtn').classList.add('hidden');
  $('againBtn').textContent = t(st ? 'Thử lại' : 'Bay lại');
  // thua giữa chừng: chơi tiếp từ đầu đợt vừa thua thay vì bay lại từ đầu
  const canGoOn = !game.story?.won && game.overReason !== 'victory';
  $('continueBtn').classList.toggle('hidden', !canGoOn);
  $('homeBtn').textContent = t(st ? 'Danh sách nhiệm vụ' : 'Đổi máy bay');
  if (st) {
    const p = game.player;
    const res = {
      time: st.time, hp: Math.round((p.hp / p.maxHp) * 100), acc, dodges: game.dodges, base: Math.round((game.base.hp / game.base.max) * 100),
      gun: game.tally.gun, missile: game.tally.missile, low: game.tally.low, ground: game.tally.ground, lost: st.lost, hold: st.hold,
    };
    const stars = starsFor(st.m, res, st.won);
    localStorage.setItem(STORY_KEY, JSON.stringify(saveStars(getStory(), st.m.id, stars)));
    $('overTitle').textContent = t(st.won ? 'Hoàn thành nhiệm vụ!' : 'Nhiệm vụ thất bại');
    $('overStars').replaceChildren(
      ...stars.map((on, i) => {
        const el = Object.assign(document.createElement('span'), { textContent: '★', className: on ? 'on' : '' });
        el.style.animationDelay = `${0.35 + i * 0.35}s`;
        return el;
      }),
    );
    $('overStarList').replaceChildren(
      ...[['Hoàn thành nhiệm vụ', {}], ...st.m.stars.map(starText)].map(([k, pr], i) => Object.assign(document.createElement('li'), { textContent: `${stars[i] ? '✅' : '⬜'} ${t(k, pr)}`, className: stars[i] ? 'done' : '' })),
    );
    const nx = st.i + 1;
    if (st.won && nx < MISSIONS.length) {
      const nb = $('nextMissionBtn');
      nb.classList.remove('hidden');
      nb.textContent = t('Nhiệm vụ tiếp ▶');
      nb.onclick = () => showBrief(nx);
      $('againBtn').classList.remove('primary');
    } else $('againBtn').classList.add('primary');
  } else $('againBtn').classList.add('primary');
  if (canGoOn) $('againBtn').classList.remove('primary');
  $('overScore').textContent = score;
  $('overWave').textContent = game.wave;
  $('overKills').textContent = game.kills;
  $('overBest').textContent = isBest ? (dailyRun ? t('Điểm cao nhất của thử thách hôm nay!') : '') : t(dailyRun ? 'Điểm cao hôm nay: {n}' : 'Điểm cao nhất: {n}', { n: best });
  // nhiệm vụ hằng ngày: cộng ván này, nhiệm vụ nào xong thì thưởng thêm điểm kinh nghiệm
  const ty = game.tally;
  // Đã chơi tiếp sau lần thua trước: chỉ cộng phần làm thêm từ lần đó, không tính trùng.
  const now = {
    kills: game.kills, gun: ty.gun, missile: ty.missile, low: ty.low, ace: ty.ace, ground: ty.ground,
    dodges: game.dodges, bonus: game.bonusDone, landings: game.landings ?? 0, score,
  };
  const was = game.counted ?? {};
  const fresh = Object.fromEntries(Object.entries(now).map(([k, v]) => [k, Math.max(0, v - (was[k] ?? 0))]));
  game.counted = { ...now, score: Math.max(score, was.score ?? 0) };
  const cr = applyRun(getContracts(), today(), { ...fresh, wave: game.wave, streak: game.bestStreak });
  localStorage.setItem(CONTRACTS_KEY, JSON.stringify(cr.state));
  const run = addRun(getCareer(), { score: fresh.score + cr.xp, kills: fresh.kills, wave: game.wave });
  localStorage.setItem(CAREER_KEY, JSON.stringify(run.career));
  const r = run.after;
  $('overRank').textContent = r.index > run.before.index
    ? t('🎖️ Thăng cấp: {rank}!', { rank: r.name })
    : rankLine(r, run.career.xp);
  $('overContracts').replaceChildren(
    ...cr.finished.map((c) => Object.assign(document.createElement('li'), { textContent: t('✅ Xong nhiệm vụ: {text} · +{xp} điểm kinh nghiệm', { text: t(c.text, { n: c.n }), xp: REWARD[c.tier] }) })),
  );
  // thanh tiến độ tới quân hàm kế tiếp (đầy khi vừa thăng cấp)
  const up = r.index > run.before.index;
  $('overUnlockBar').style.width = `${Math.round((up ? 1 : r.progress) * 100)}%`;
  $('overUnlockWrap').classList.toggle('hidden', !up && !r.next);
  $('overTip').textContent = game.story?.won && game.story.m.epilogue ? t(game.story.m.epilogue) : t('Mẹo: {tip}', { tip: TIPS[Math.floor(Math.random() * TIPS.length)] });
  show('over');
}

/** Kết thúc luyện hạ cánh: điểm riêng (không tính kỷ lục chiến dịch hay quân hàm). */
function trainingOver() {
  const score = game.score;
  const best = Number(localStorage.getItem(LAND_BEST_KEY) ?? 0);
  const isBest = score > best;
  if (isBest) localStorage.setItem(LAND_BEST_KEY, String(score));
  $('overTitle').textContent = t(isBest && score > 0 ? 'Kỷ lục mới!' : OVER_TITLE[game.overReason] ?? 'Hết nhiệm vụ');
  $('overScore').textContent = score;
  $('overLand').textContent = game.landings ?? 0;
  const r = game.lastLanding;
  $('overExtra').textContent = r?.crashed ? t(r.why) : r ? t('Lần cuối: {grade}', { grade: t(r.grade) }) : '';
  $('overBest').textContent = isBest ? '' : t('Điểm cao nhất: {n}', { n: best });
  $('overRank').textContent = '';
  $('overTip').textContent = t('Mẹo: {tip}', { tip: LAND_TIPS[Math.floor(Math.random() * LAND_TIPS.length)] });
  show('over');
}

const LAND_TIPS = [
  'Mũi luôn ngóc cao hơn đường bay một góc tấn (khoảng 8°): xem vạch đường bay trên HUD chứ đừng nhìn mũi. Chậm thì tăng ga, cao thì hạ mũi một chút.',
  'Thả càng sớm, từ khoảng 3 km: càng thả ra thì máy bay chậm lại, cần thêm chút ga.',
  'Gió ngang đẩy máy bay lệch tâm: quay mũi chếch về phía gió một chút để bay thẳng theo đường băng.',
  'Đường băng: dưới 6 m thì nâng mũi nhẹ (flare), máy bay sẽ lướt trên đệm khí rồi chạm êm. Chạm xong giảm ga hết là tự phanh, hạ mũi thì phanh ăn hơn.',
  'Tàu sân bay: không nâng mũi lúc chạm, cứ giữ góc trượt tới boong để móc hãm bắt cáp.',
  'Trượt cáp thì tăng ga hết ngay: hết boong mà chưa đủ tốc độ là rơi xuống biển.',
  'Bốn đèn PAPI: 2 trắng 2 đỏ là đúng góc trượt; toàn đỏ là quá thấp, toàn trắng là quá cao.',
  'Động cơ phản lực tăng lực đẩy chậm vài giây (vạch trắng cạnh thanh ga): thêm ga sớm, đừng đợi tới lúc đã thấp.',
  'Tàu sân bay: vài trăm mét sau đuôi tàu có luồng khí giáng xuống làm máy bay chìm bất ngờ, chuẩn bị thêm ga.',
  'LSO hô BAY VÒNG LẠI là phải bay vòng: cố đáp khi quá thấp hay lệch tâm là đâm vào đuôi tàu.',
];

/**
 * Điện thoại Android, iPad: bấm BAY thì vào toàn màn hình (ẩn thanh địa chỉ, thanh điều hướng) và khoá xoay ngang.
 * Phải gọi ngay trong sự kiện bấm. iPhone không cho trang web toàn màn hình (trừ khi cài lên màn hình chính).
 */
function enterFullscreen(force = true) {
  if (!touchDevice || document.fullscreenElement || document.webkitFullscreenElement) return;
  // đã mở dạng ứng dụng cài trên máy thì chỉ xin lại khi cửa sổ bị hụt so với màn hình
  if (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !windowShort()) return;
  if (!force && !windowShort()) return;
  const el = document.documentElement;
  const req = el.requestFullscreen ? (o) => el.requestFullscreen(o) : el.webkitRequestFullscreen ? () => el.webkitRequestFullscreen() : null;
  if (!req) return;
  try {
    Promise.resolve(req({ navigationUI: 'hide' }))
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => {});
  } catch {
    // trình duyệt từ chối: chơi tiếp trong cửa sổ thường
  }
}
/**
 * Cửa sổ thấp hơn màn hình (Android sau khi xoay máy có lúc hiện lại thanh trạng thái rồi giữ luôn chỗ của nó,
 * thành dải đen phía trên). So cạnh ngắn của cửa sổ với cạnh ngắn của màn hình (đơn vị px CSS).
 */
function windowShort() {
  const short = Math.min(screen.width, screen.height);
  return short - Math.min(innerWidth, innerHeight) > 8;
}
// lần chạm kế tiếp sau khi cửa sổ bị hụt: xin lại toàn màn hình (chỉ được xin trong lúc người dùng chạm)
addEventListener('pointerdown', () => enterFullscreen(false), { capture: true, passive: true });

/** Nút BAY: bật con quay thì xin quyền cảm biến (iPhone cần bấm cho phép), không được thì tắt con quay và bay tiếp. */
async function play() {
  // xin quyền cảm biến TRƯỚC khi vào toàn màn hình: cả hai đều cần lượt bấm của người dùng (iPad / iPhone)
  const perm = hasGyro && input.getGyro() ? requestTiltPermission() : null;
  enterFullscreen();
  if (perm && !(await perm)) {
    input.setGyro(false);
    syncSettings();
    alert(t('Không đọc được con quay hồi chuyển (chưa cho phép hoặc trang không chạy HTTPS). Đã tắt, bạn lái bằng cần lái ảo.'));
  }
  start('touch');
}

function pause() {
  if (!running || paused) return;
  paused = true;
  input.reset();
  audio.pause();
  show('pause');
}

function resume() {
  paused = false;
  audio.resume();
  show(perkShown ? 'perk' : null);
  last = performance.now();
}

function home() {
  trainLevel = null;
  running = false;
  paused = false;
  game = null;
  audio.resume();
  $('pauseBtn').classList.add('hidden');
  $('viewBtn').classList.add('hidden');
  syncZoomBtns(false);
  $('controls').classList.add('hidden');
  renderCard();
  show('start');
}

// ---------- cài đặt ----------
/** Nút chọn bản đồ ở nhà chứa: đổi là dựng lại đất liền ngay (nền nhà chứa đổi theo). */
function syncMaps() {
  const box = $('mapPick');
  if (!box.children.length) {
    for (const id of MAP_ORDER) {
      const b = document.createElement('button');
      b.dataset.map = id;
      b.addEventListener('click', () => {
        mapPick = id;
        localStorage.setItem(MAP_KEY, id);
        world.setMap(id);
        syncMaps();
      });
      box.appendChild(b);
    }
  }
  for (const b of box.children) {
    const M = MAPS[b.dataset.map];
    b.textContent = `${M.icon} ${t(M.short)}`;
    b.title = t(M.name);
    b.setAttribute('aria-pressed', String(b.dataset.map === mapPick));
  }
  $('mapInfo').textContent = `${t(mapOf(mapPick).name)}: ${t(mapOf(mapPick).desc)}`;
}
syncMaps();

function syncSettings() {
  const level = input.getSensitivity();
  for (const b of document.querySelectorAll('[data-sens]')) b.setAttribute('aria-pressed', String(b.dataset.sens === level));
  for (const b of document.querySelectorAll('[data-invert]')) {
    b.setAttribute('aria-pressed', String(input.getInvert()));
    b.textContent = t('Đảo lên/xuống: {v}', { v: input.getInvert() ? 'Bật' : 'Tắt' });
  }
  for (const b of document.querySelectorAll('[data-gfx]')) b.textContent = t('Đồ hoạ: {v}', { v: t(GFX[gfx]) });
  for (const b of document.querySelectorAll('[data-gfxv]')) b.setAttribute('aria-pressed', String(b.dataset.gfxv === gfx));
  for (const b of document.querySelectorAll('[data-res]')) b.setAttribute('aria-pressed', String(b.dataset.res === res));
  for (const b of document.querySelectorAll('[data-fpsv]')) b.setAttribute('aria-pressed', String(b.dataset.fpsv === fpsPick));
  $('gfxNote').textContent = t(GFX_NOTE[gfx]);
  // Trình duyệt chỉ gọi vẽ theo tần số quét hệ điều hành cấp cho nó; nhiều điện thoại (máy chơi game 144-185 Hz cũng
  // vậy) chỉ cho trình duyệt 60 Hz, trang web không xin thêm được. Báo rõ để người chơi khỏi tưởng game giới hạn.
  const want = fpsPick === 'auto' ? 0 : Number(fpsPick);
  $('fpsNote').textContent = want > 60 && pacer.hz && pacer.hz < want - 5
    ? t('Trình duyệt đang chỉ cho {hz} Hz nên game chạy tối đa {hz} FPS. Điện thoại thường giới hạn trình duyệt ở 60 Hz: đặt tần số quét màn hình cố định ở mức cao nhất (không để Tự động / Thích ứng), tắt Tiết kiệm pin; máy chơi game (ROG, RedMagic…) thì thêm Chrome vào ứng dụng chơi game và chọn tần số quét cao.', { hz: pacer.hz })
    : '';
  for (const b of document.querySelectorAll('[data-showfps]')) {
    b.setAttribute('aria-pressed', String(showFps));
    b.textContent = t('Hiện FPS: {v}', { v: t(showFps ? 'Bật' : 'Tắt') });
  }
  for (const b of document.querySelectorAll('[data-fps]')) b.textContent = t('FPS: {v}', { v: fpsPick === 'auto' ? t('Tự động') : fpsPick });
  for (const b of document.querySelectorAll('[data-lang]')) b.textContent = `🌐 ${LANGS[getLang()]}`;
  $('recenterBtn').textContent = t('Đặt lại tư thế giữa');
  for (const b of document.querySelectorAll('[data-gyro]')) {
    b.setAttribute('aria-pressed', String(input.getGyro()));
    b.textContent = t('🎯 Con quay hồi chuyển: {v}', { v: input.getGyro() ? 'Bật' : 'Tắt' });
  }
  document.body.classList.toggle('gyro', hasGyro && input.getGyro());
  for (const b of document.querySelectorAll('[data-music]')) {
    b.setAttribute('aria-pressed', String(audio.musicOn));
    b.textContent = t('🎵 Nhạc: {v}', { v: audio.musicOn ? 'Bật' : 'Tắt' });
  }
  for (const b of document.querySelectorAll('[data-sound]')) {
    b.setAttribute('aria-pressed', String(!audio.muted));
    b.textContent = t('Âm thanh: {v}', { v: audio.muted ? 'Tắt' : 'Bật' });
  }
}
for (const b of document.querySelectorAll('[data-sens]')) b.addEventListener('click', () => (input.setSensitivity(b.dataset.sens), syncSettings()));
for (const b of document.querySelectorAll('[data-invert]')) b.addEventListener('click', () => (input.setInvert(!input.getInvert()), syncSettings()));
for (const b of document.querySelectorAll('[data-music]')) b.addEventListener('click', () => (audio.setMusic(!audio.musicOn), syncSettings()));
for (const b of document.querySelectorAll('[data-sound]')) b.addEventListener('click', () => (audio.setMuted(!audio.muted), syncSettings()));
for (const b of document.querySelectorAll('[data-gfxv]')) {
  b.addEventListener('click', () => {
    gfx = b.dataset.gfxv;
    localStorage.setItem(GFX_KEY, gfx);
    applyGfx();
    syncSettings();
  });
}
for (const b of document.querySelectorAll('[data-res]')) {
  b.addEventListener('click', () => {
    res = b.dataset.res;
    localStorage.setItem(RES_KEY, res);
    applyGfx();
    syncSettings();
  });
}
for (const b of document.querySelectorAll('[data-fpsv]')) {
  b.addEventListener('click', () => {
    fpsPick = b.dataset.fpsv;
    localStorage.setItem(FPS_KEY, fpsPick);
    pacer.cap = fpsCap();
    quality.good = 0;
    syncSettings();
  });
}
for (const b of document.querySelectorAll('[data-showfps]')) {
  b.addEventListener('click', () => {
    showFps = !showFps;
    localStorage.setItem(SHOWFPS_KEY, showFps ? '1' : '0');
    fpsBox.classList.toggle('hidden', !showFps);
    syncSettings();
  });
}
for (const b of document.querySelectorAll('[data-gfx]')) {
  b.addEventListener('click', () => {
    const ids = Object.keys(GFX);
    gfx = ids[(ids.indexOf(gfx) + 1) % ids.length];
    localStorage.setItem(GFX_KEY, gfx);
    applyGfx();
    syncSettings();
  });
}
for (const b of document.querySelectorAll('[data-fps]')) {
  b.addEventListener('click', () => {
    fpsPick = FPS_OPTS[(FPS_OPTS.indexOf(fpsPick) + 1) % FPS_OPTS.length];
    localStorage.setItem(FPS_KEY, fpsPick);
    pacer.cap = fpsCap();
    quality.good = 0;
    syncSettings();
  });
}
// Đổi ngôn ngữ: dịch lại chữ tĩnh, thẻ máy bay và các nút cài đặt ngay tại chỗ.
for (const b of document.querySelectorAll('[data-lang]')) {
  b.addEventListener('click', () => {
    const ids = Object.keys(LANGS);
    setLang(ids[(ids.indexOf(getLang()) + 1) % ids.length]);
    localStorage.setItem(LANG_KEY, getLang());
    applyHtml();
    renderCard();
    syncSettings();
    syncMaps();
    syncView();
  });
}
syncSettings();

$('recenterBtn').addEventListener('click', () => {
  input.calibrate();
  $('recenterBtn').textContent = t('Đã lấy tư thế hiện tại làm giữa');
  setTimeout(() => ($('recenterBtn').textContent = t('Đặt lại tư thế giữa')), 1500);
});
for (const b of document.querySelectorAll('[data-gyro]')) {
  b.addEventListener('click', async () => {
    const on = !input.getGyro();
    // iPhone chỉ cho xin quyền cảm biến trong lúc người dùng bấm
    if (on && !(await requestTiltPermission())) {
      alert(t('Không đọc được con quay hồi chuyển (chưa cho phép hoặc trang không chạy HTTPS). Đã tắt, bạn lái bằng cần lái ảo.'));
      return;
    }
    input.setGyro(on);
    syncSettings();
  });
}
$('settingsBtn').addEventListener('click', () => (syncSettings(), show('settings')));
$('settingsBack').addEventListener('click', () => (renderCard(), show('start')));
$('tutorialBtn').addEventListener('click', () => {
  localStorage.removeItem(TUTORIAL_KEY);
  $('tutorialBtn').textContent = t('✅ Ván sau sẽ có hướng dẫn');
});
$('dailyBtn').addEventListener('click', () => {
  daily = !daily;
  renderCard();
});
$('playBtn').addEventListener('click', () => {
  trainLevel = null;
  storyIdx = null;
  play();
});
$('landBtn').addEventListener('click', showLandSel);
$('landBack').addEventListener('click', () => show('start'));
$('pauseBtn').addEventListener('click', pause);
$('resumeBtn').addEventListener('click', resume);
$('quitBtn').addEventListener('click', home);
$('againBtn').addEventListener('click', play);
$('continueBtn').addEventListener('click', () => {
  if (!game || !continueRun(game)) return;
  enterFullscreen();
  input.reset();
  if (input.getGyro()) input.calibrate();
  perkShown = false;
  running = true;
  paused = false;
  show(null);
  $('pauseBtn').classList.remove('hidden');
  $('viewBtn').classList.remove('hidden');
  syncZoomBtns();
  $('controls').classList.remove('hidden');
  last = performance.now();
});
$('homeBtn').addEventListener('click', () => {
  const wasStory = storyIdx != null;
  home();
  if (wasStory) showStory();
});
$('storyBtn').addEventListener('click', showStory);
$('storyBack').addEventListener('click', () => (storyIdx = null, show('start')));
$('briefBack').addEventListener('click', showStory);
document.addEventListener('visibilitychange', () => document.hidden && pause());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') paused ? resume() : pause();
  if ((e.code === 'KeyV' || e.code === 'KeyC') && running && !paused) toggleView();
  if (e.code === 'KeyH' || e.key === '?') {
    keysOpen = !keysOpen;
    localStorage.setItem(KEYS_KEY, keysOpen ? '1' : '0');
  }
  if (!running && !game && e.code === 'ArrowRight') $('nextPlane').click();
  if (!running && !game && e.code === 'ArrowLeft') $('prevPlane').click();
});

// Máy tính: ẩn các nút chạm.
if (!touchDevice) $('controls').style.display = 'none';

// ?debug: cho script kiểm thử truy cập trạng thái game.
if (new URLSearchParams(location.search).has('debug')) window.__sg = { get game() { return game; }, start, world };

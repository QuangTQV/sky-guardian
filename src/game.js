// Toàn bộ logic game: bay, bắn, tên lửa, AI địch, các đợt tấn công. Không đụng DOM hay Three.js,
// để test được bằng `node --test`. Đơn vị: mét, giây, radian.

import { MISSIONS } from './campaign.js';
import { AIRCRAFT, AIRCRAFT_ORDER } from './aircraft.js';
import {
  DEG, add, angleBetween, clamp, dist, dot, forwardOf, len, makeRng, norm, rotateToward, scale, sub, v3, wrapAngle, yawPitchOf,
} from './math.js';
import { MANEUVERS, startManeuver, stepManeuver } from './maneuvers.js';
import { busyDefending, goodShot, gunTrigger, makePilot, perceive, pickStyle, pilotFly } from './pilot.js';
import { CITY, MAP, groundHeight, setMap } from './islands.js';
import { mapOf } from './maps.js';
import { createWeather, gustAt, updateWeather } from './weather.js';
import { CINE, vtolPose } from './vtol.js';
import { LEVELS, carrierCapable, startLanding, updateLanding } from './landing.js';
import {
  ESCORTEES, GROUND, GROUND_ARMOR, SAM, WAR_LINES, escorteeDown, groundDestroyed, groundUnit, guideSam, opBusy, updateNuke,
  startCas, startEscort, startSead, startStrike, updateCasOp, updateEscortOp, updateEscortee, updateFront, updateGround,
} from './war.js';
import { duelAce, startConvoy, startDash, startDuel, startHoldout, startHunt, startSalvo, updateDash, updateOps } from './ops.js';

/** Bán kính vùng tác chiến tính từ căn cứ (gốc toạ độ). */
export const ARENA_R = 4500;
/** Thấp hơn độ cao này là chạm mặt biển. */
export const CRASH_Y = 12;
export const MAX_BANK = 80 * DEG;
const MAX_PITCH = 75 * DEG;
const PITCH_HOLD = 55 * DEG;
const CEILING = 4000;

const GUN = { range: 900, rate: 0.07, fireCone: 6 * DEG, hitAssist: 2.2 * DEG, size: 10 };
const LOCK = { cone: 24 * DEG, range: 3200, time: 1.0 };
const MISSILE = { speed: 430, life: 10, hitR: 16, turnPlayer: 60 * DEG, turnEnemy: 34 * DEG, dmgPlayer: 100, dmgEnemy: 40 };
/** Mồi nhiệt không giới hạn số lượng, chỉ cần nghỉ giữa hai lần thả (giây) và có xác suất đánh lừa tên lửa. */
const FLARE = { gap: 0.8, decoy: 0.8 };
const BOOST_DRAIN = 0.2;
const BOOST_REGEN = 0.12;

/** Điểm xuất phát trên đảo thành phố cho các nhiệm vụ đô thị; cao hơn nóc nhà cao nhất một khoảng an toàn. */
function cityStart(urban = true) {
  if (!urban) return { pos: v3(0, 900, 600), yaw: 0 };
  return {
    pos: v3(CITY.x, groundHeight(CITY.x, CITY.z) + 380, CITY.z),
    yaw: yawPitchOf(v3(-CITY.x, 0, -CITY.z)).yaw,
  };
}

const DRONE = { speed: 110, turn: 18, hp: 25, score: 100 };
const FIGHTER_SCORE = 300;
/** Oanh tạc cơ (phe địch hư cấu): chậm, bền, bay thẳng tới căn cứ, có xạ thủ đuôi. */
const BOMBER = { speed: 150, turn: 9, hp: 160, score: 500, bombRange: 380, baseDamage: 34 };
const ACE = { hpK: 2.5, score: 1500, flareChance: 0.65 };
/** Biệt danh hư cấu của phi công át chủ bài phe địch. */
export const ACE_NAMES = ['Bão Thép', 'Diều Hâu Đen', 'Sói Xám', 'Rắn Lục', 'Sấm Sét'];
/** Hạ địch liên tiếp trong khoảng này (giây) thì tăng hệ số điểm, tối đa x5. */
export const STREAK_WINDOW = 7;
const DODGE_BONUS = 150;
/** Địch phải giữ người chơi trong vòng ngắm chừng này giây (khoá radar) mới phóng được tên lửa. */
export const ENEMY_LOCK = { normal: 1.6, ace: 1.1, warn: 0.25 };
/**
 * Tàng hình theo mức 0..1 (aircraft.js `stealth`), xếp theo diện tích phản xạ radar ước tính:
 * F-22 (1) > F-35 (0,75) > Su-57 (0,35); máy bay thường là 0. Mỗi hệ số là phần bị giảm/tăng ở mức 1:
 * `launch` tầm địch phóng tên lửa, `lock` thời gian địch khoá thêm, `spot` tầm máy bay cảnh báo sớm thấy,
 * `radar` tầm hiện trên radar / khoá của người chơi khi địch tàng hình, `seeker` phần tốc độ bẻ lái tên lửa bị giảm
 * khi đuổi mục tiêu tàng hình (radar đầu dò bám kém). Ngoài tầm radar, địch tàng hình chỉ hiện trên HUD khi
 * đã trong tầm mắt `eye` m hoặc vừa trúng đạn. Mở khoang vũ khí để phóng tên lửa thì lộ diện (cả hai phe):
 * mức tàng hình còn `bayK` trong `bay` giây. Phía địch nhận biết người chơi tàng hình thế nào: xem `PILOT` ở pilot.js.
 */
export const STEALTH = { launch: 0.6, lock: 1.2, spot: 0.55, radar: 0.65, lockTime: 1.0, bay: 1.5, bayK: 0.4, radarRange: 5000, seeker: 0.3, eye: 1500 };
/** Mức tàng hình hiện tại của một máy bay (người chơi, đồng đội hay địch). */
export function stealthOf(o, g) {
  const s = o.stealth ?? 0;
  return g && o.bayUntil > g.t ? s * STEALTH.bayK : s;
}
/** Tầm radar phe ta thấy được một địch (tàng hình thì phải tới gần mới hiện). */
export const radarRange = (e, g) => STEALTH.radarRange * (1 - STEALTH.radar * stealthOf(e, g));
/** Phe ta đã phát hiện địch này chưa (HUD chỉ đánh dấu, chỉ hướng địch đã phát hiện). Máy bay thường luôn thấy. */
export function spotted(e, g) {
  if (!e.stealth) return true;
  const d = dist(e.pos, g.player.pos);
  return d < Math.max(radarRange(e, g), STEALTH.eye) || (e.hitT != null && g.t - e.hitT < 4);
}
/** Thao diễn né của người chơi: thả mồi nhiệt khi tên lửa địch ở gần (hoặc phím Q), nghỉ giữa hai lần. */
const EVADE = { range: 1200, cooldown: 5 };
/** Khoảng nghỉ tối thiểu giữa hai phân cảnh camera (giây trận). */
const SCENE_GAP = { missileCam: 18, merge: 14 };
/** Máy bay cảnh báo sớm (hư cấu): bay vòng tuần tra xa căn cứ, thấy người chơi thì tháo chạy. */
const AWACS = { speed: 140, flee: 185, hp: 140, score: 1500, orbitR: 1300, alt: 2600, spotR: 3600, callEvery: 22 };
/** Cụm tàu hư cấu: tàu sân bay phóng tiêm kích, khu trục hạm có pháo phòng không, tên lửa phòng không và tên lửa hành trình. */
const SHIP = {
  carrier: { name: 'Tàu sân bay', hp: 1400, score: 3000, speed: 9, size: 70, aimY: 12, launchEvery: 26 },
  destroyer: { name: 'Khu trục hạm', hp: 500, score: 1200, speed: 9, size: 35, aimY: 8, cruiseEvery: 30 },
};
/** Vỏ thép: pháo ít tác dụng, tên lửa gây sát thương gấp ba. */
const ARMOR = { gun: 0.4, missile: 3 };
const FLAK = { range: 2600, rate: 0.5, dmg: 7, blast: 30, low: 120 };
const CRUISE = { speed: 230, hp: 12, score: 250, alt: 35, baseDamage: 12 };
/**
 * Độ mạnh các nâng cấp (mỗi cấp): pháo +25% sát thương, giáp +15% máu tối đa, mỗi lần hạ địch hồi 4% máu,
 * tự sửa chữa sau `delay` giây không trúng đạn hồi `rate` máu tối đa mỗi giây, chỉ tới mức trần `cap[cấp]`.
 */
export const PERK_K = { gun: 0.25, armor: 0.15, vamp: 0.04, regen: { delay: 6, rate: 0.008, cap: [0, 0.6, 0.75] } };
/** Nâng cấp chọn sau mỗi đợt (mỗi ván một bộ khác nhau). max: số lần chọn tối đa. */
export const PERKS = {
  missiles: { name: 'Khoang tên lửa mở rộng', desc: '+2 tên lửa mang theo', max: 3, icon: '🚀' },
  lock: { name: 'Radar nâng cấp', desc: 'Khoá nhanh hơn 30%, tầm khoá xa hơn 25%', max: 2, icon: '📡' },
  gun: { name: 'Đạn xuyên giáp', desc: 'Pháo +25% sát thương', max: 3, icon: '🎯' },
  armor: { name: 'Giáp gia cường', desc: '+15% máu tối đa', max: 3, icon: '🛡️' },
  flares: { name: 'Mồi nhiệt cải tiến', desc: 'Đánh lừa tên lửa chắc hơn (+8%) và thả nhanh hơn', max: 2, icon: '✨' },
  salvo: { name: 'Loạt kép', desc: 'Mỗi lần phóng bắn thêm một quả miễn phí vào mục tiêu thứ hai', max: 1, icon: '💥' },
  wingman: { name: 'Đồng đội yểm trợ', desc: 'Một tiêm kích phe ta bay cùng và tự đánh địch', max: 2, icon: '🤝' },
  regen: { name: 'Tự sửa chữa', desc: 'Không trúng đạn 6 giây thì từ từ hồi máu, tới 60% máu (cấp 2: 75%)', max: 2, icon: '🔧' },
  engine: { name: 'Động cơ cải tiến', desc: 'Tăng tốc lâu hơn 60%, tốc độ tối đa +8%', max: 2, icon: '🔥' },
  vamp: { name: 'Chiến lợi phẩm', desc: 'Mỗi lần hạ địch hồi 4% máu', max: 2, icon: '❤️' },
  magnet: { name: 'Thu hồi tầm xa', desc: 'Nhặt vật phẩm từ xa gấp 3, địch rơi đồ nhiều hơn', max: 1, icon: '🧲' },
};
/** Vật phẩm rơi khi hạ địch: bay qua để nhặt. */
export const PICKUPS = {
  repair: { name: 'Sửa chữa', weight: 35 },
  missile: { name: '+2 tên lửa', weight: 30 },
  overdrive: { name: 'Pháo quá tải 10 giây', weight: 20 },
};
const PICKUP = { life: 30, r: 45, pull: 170 };
/** Tiếp tế tên lửa: còn ≤ low quả thì sau delay giây thả một kiện +n quả ngay phía trước; hai lần thả cách nhau ≥ gap giây. */
export const RESUPPLY = { low: 1, delay: 6, gap: 20, n: 4, ahead: 900, life: 60, pull: 1.8, r: 1.7 };
const DROP = { drone: 0.15, fighter: 0.3, bomber: 0.6, awacs: 1, carrier: 1, destroyer: 1, cruise: 0.1 };
const ALLY_NAMES = ['Đại Bàng 2', 'Chim Ưng 3'];
/** Câu bộ đàm (phụ đề). Tên đài và biệt danh đều hư cấu. */
const LINES = {
  dogfight: ['Có máy bay lạ vào vùng trời, chặn chúng lại!', 'Radar báo nhiều mục tiêu, sẵn sàng giao chiến.', 'Chúng lại tới. Bảo vệ bầu trời!'],
  intercept: ['Tổ bay oanh tạc đang nhắm vào căn cứ! Chặn chúng bằng mọi giá!', 'Oanh tạc cơ có hộ tống. Đánh nhanh trước khi chúng tới căn cứ!'],
  awacs: ['Máy bay cảnh báo sớm đang dẫn đường cho địch. Hạ nó, chúng sẽ mù!', 'Mục tiêu ưu tiên: máy bay radar. Nó sẽ chạy khi thấy bạn.'],
  ace: ['Cẩn thận, đó là phi công giỏi nhất của chúng.', 'Át chủ bài của địch vừa cất cánh. Đừng để nó bám đuôi!'],
  carrier: ['Cụm tàu sân bay đã lộ diện. Bay thấp, dùng tên lửa!', 'Đánh chìm tàu sân bay, chúng sẽ hết chỗ cất cánh!'],
  streak: ['Liên hoàn đẹp lắm!', 'Tuyệt vời, tiếp tục!', 'Bầu trời là của bạn!', 'Không ai cản nổi bạn hôm nay!'],
  lowHp: ['Máy bay hư hại nặng! Né đi, chờ hết đợt để sửa chữa.', 'Bạn đang bốc khói! Tìm vật phẩm sửa chữa!'],
  baseHit: ['Căn cứ trúng đòn! Đừng để chúng lọt thêm nữa!'],
  aceSpawn: ['Ta đã chờ ngươi lâu rồi.', 'Bầu trời này không đủ chỗ cho hai ta.', 'Ngươi sẽ là chiến tích tiếp theo của ta.'],
  aceHurt: ['Khá lắm... nhưng chưa đủ đâu!', 'Không thể nào! Ngươi là ai?'],
  allyJoin: ['Đã vào đội hình, sẵn sàng yểm trợ!', 'Có tôi bên cánh, cứ yên tâm!'],
  allyKill: ['Hạ một tên!', 'Trúng rồi!', 'Một tên nữa rơi!'],
  allyDown: ['Tôi trúng đạn! Phải nhảy dù!', 'Mất động cơ! Tôi rời đội hình!'],
  awacsFlee: ['Nó đang tháo chạy! Đuổi theo ngay!'],
  carrierSunk: ['Tàu sân bay địch đã chìm! Làm tốt lắm!'],
  leaf: ['Nó đang thả lá vàng rơi! Đừng vượt lên trước nó!', 'Lá vàng rơi! Giảm tốc, giữ khoảng cách!'],
  cobra: ['Rắn hổ mang! Nó cố cho bạn lao qua mặt!', 'Nó dựng mũi đứng hình rắn hổ mang, giảm tốc ngay!'],
  split: ['Nó lật ngửa bổ nhào Split-S, bám theo xuống dưới!'],
  immel: ['Nó lộn Immelmann quay đầu lại kìa, chuẩn bị giao đầu!'],
  bracket: ['Hai tên đang kẹp gọng kìm, một tên vòng sang sườn bạn!', 'Coi chừng, tên thứ hai đang vòng ra cánh để kẹp bạn!'],
  bugout: ['Nó trúng đạn rồi bỏ chạy kìa! Đuổi theo hoặc để nó đi.', 'Một tên đang tháo lui, bổ nhào xuống thấp!'],
  sneak: ['Nó chưa thấy bạn đâu, đánh lén từ sau đuôi!', 'Bạn đang ở điểm mù của nó, bắn đi!'],
  lure: ['Nó mải bám theo nên đâm luôn xuống! Đẹp lắm!'],
  bonus: ['Đúng như mong đợi. Bộ chỉ huy ghi nhận!', 'Pha xử lý đẹp, đã ghi vào hồ sơ!', 'Xuất sắc, nhận thêm phần thưởng!'],
};
const CMD = 'Chỉ huy';

/**
 * Thử thách phụ mỗi đợt: hoàn thành thì được thưởng điểm và thêm một thẻ nâng cấp để chọn.
 * kind 'count': đạt `need` lần trong đợt; 'keep': giữ điều kiện tới hết đợt (vi phạm là hỏng).
 */
export const BONUS = {
  gun: { kind: 'count', need: 3, text: 'Hạ {n} địch bằng pháo' },
  streak: { kind: 'count', need: 3, text: 'Đạt liên hoàn x{n}' },
  low: { kind: 'count', need: 2, text: 'Hạ {n} địch khi bay dưới 200 m' },
  noHit: { kind: 'keep', text: 'Không trúng đòn cả đợt' },
  noMissile: { kind: 'keep', text: 'Hết đợt mà không bắn tên lửa' },
  fast: { kind: 'keep', text: 'Hết đợt trong {n} giây' },
};
const BONUS_FOR = {
  dogfight: ['gun', 'streak', 'low', 'noHit', 'noMissile', 'fast'],
  intercept: ['gun', 'noHit', 'fast', 'low'],
  awacs: ['noHit', 'fast', 'gun'],
  ace: ['noHit', 'gun', 'noMissile'],
  carrier: ['noHit', 'low'],
  escort: ['noHit', 'gun', 'streak'],
  sead: ['noHit', 'low'],
  strike: ['noHit', 'low', 'gun'],
  cas: ['noHit', 'low', 'gun'],
};
/** Biến thể của thử thách hằng ngày (cùng một biến thể cho mọi người chơi trong ngày). */
export const MODS = {
  glass: { name: 'Vỏ mỏng', desc: 'Máy bay chỉ còn 60% độ bền' },
  swarm: { name: 'Bầy đàn', desc: 'Mỗi đợt thêm 50% UAV và tiêm kích' },
  elite: { name: 'Tinh nhuệ', desc: 'Phi công địch giỏi như ở đợt sau' },
};

/** Số đợt trong một vòng nhiệm vụ. */
export const MISSION_CYCLE = 9;

/** Cứ chừng này đợt thì phải về hạ cánh tiếp đạn (chiến dịch). */
export const LAND_EVERY = 3;

export function createGame({ plane = 'f16', seed = Date.now(), cine = true, perks = true, mod = null, mode = 'campaign', level = 0, landings = true, story = null, map = null } = {}) {
  // bản đồ: chọn trước khi dựng trận (va chạm, đảo địch, chỗ đặt mục tiêu đều đọc từ bộ đảo đang chọn)
  if (map || (story != null && MISSIONS[story]?.map)) setMap(map ?? MISSIONS[story].map);
  const spec = AIRCRAFT[plane] ?? AIRCRAFT.f16;
  const s = spec.stats;
  const g = {
    rng: makeRng(seed),
    t: 0,
    spec,
    player: {
      pos: v3(0, 900, 600),
      yaw: 0,
      pitch: 0,
      bank: 0,
      speed: s.cruise,
      hp: s.hp,
      maxHp: s.hp,
      missiles: s.missiles,
      maxMissiles: s.missiles,
      overUntil: -1,
      /** Lúc được thả mồi nhiệt tiếp (không giới hạn số lượng). */
      flareT: 0,
      boost: 1,
      boosting: false,
      gunCd: 0,
      missileCd: 0,
      stealth: spec.stealth ?? 0,
      bayUntil: 0,
      lock: { target: null, t: 0, locked: false },
      firing: false,
      stovl: 0,
      gear: 0,
      fan: 0,
      /** Thao diễn đang chạy (maneuvers.js) và lúc được thao diễn tiếp. */
      man: null,
      manCd: 0,
      pose: null,
    },
    enemies: [],
    missiles: [],
    flares: [],
    tracers: [],
    nextId: 1,
    wave: 0,
    nextWaveAt: 2,
    score: 0,
    kills: 0,
    // hạ của chính người chơi theo loại (nhiệm vụ hằng ngày, xem contracts.js)
    tally: { gun: 0, missile: 0, low: 0, ace: 0, ground: 0 },
    toasts: [],
    /** Sự kiện một lần cho lớp hiển thị và âm thanh; main.js đọc rồi xoá. */
    events: [],
    warn: { missile: false, low: false, out: false, locked: false },
    over: false,
    /** Căn cứ trên đảo ở gốc toạ độ: oanh tạc cơ lọt tới thì mất máu, hết máu là thua. */
    base: { hp: 100, max: 100 },
    mission: 'dogfight',
    /** Nhiệm vụ mặt đất / hộ tống của đợt (war.js): { kind, x, z, R, ... } hoặc null. */
    op: null,
    streak: { n: 0, until: 0 },
    bestStreak: 0,
    shots: 0,
    hits: 0,
    dodges: 0,
    hitMarkT: -9,
    killT: -9,
    killMult: 1,
    killFeats: [],
    overReason: null,
    /** Cảnh dàn dựng đang chạy (F-35B cất/hạ cánh thẳng đứng): { kind, t, skip }. */
    cine: null,
    /** Xác tàu đang chìm (chỉ để hiển thị và nổ phụ). */
    wrecks: [],
    /** Đồng đội AI (từ nâng cấp), vật phẩm rơi, câu bộ đàm đang hiện. */
    allies: [],
    pickups: [],
    radio: null,
    /** Nâng cấp đã chọn { id: cấp } và lựa chọn đang chờ người chơi ({ options }) — game dừng khi đang chọn. */
    perks: {},
    perksOn: perks,
    choice: null,
    pendingLand: false,
    /** Màn hạ cánh đang chạy (landing.js) và cờ chờ hạ cánh sau khi chọn nâng cấp. */
    landing: null,
    pendingTrap: false,
    landingsOn: landings,
    /** 'campaign' (đánh theo đợt) hoặc 'landing' (luyện hạ cánh, 4 màn). */
    mode: mode === 'landing' ? 'landing' : 'campaign',
    /** Chỉ số bay của người chơi sau nâng cấp. */
    pstats: { ...s },
    /** Thời điểm người chơi bắt đầu tự lái (sau cảnh cất cánh). */
    playT: 0,
    /** Thử thách phụ của đợt hiện tại: { id, need, n, done, failed, start, limit }. */
    bonus: null,
    bonusDone: 0,
    /** Biến thể thử thách hằng ngày (MODS) hoặc null. */
    mod: MODS[mod] ? mod : null,
  };
  if (g.mod === 'glass') g.player.hp = g.player.maxHp = Math.round(s.hp * 0.6);
  if (g.mode === 'landing') {
    g.nextWaveAt = null;
    g.perksOn = false;
    const lv = Math.max(0, Math.min(LEVELS.length - 1, level));
    startLanding(g, LEVELS[lv].kind, { level: lv });
    return g;
  }
  // Nhiệm vụ chiến dịch (campaign.js): đợt thiết kế sẵn, không phải tự hạ cánh giữa chừng; địch tới sau cảnh mở màn.
  if (story != null && MISSIONS[story]) {
    g.story = { i: story, m: MISSIONS[story], won: false, time: 0, lost: 0, hold: 100 };
    g.landingsOn = false;
    g.nextWaveAt = g.story.m.city ? 1 : 5;
    if (g.story.m.city) Object.assign(g.player, cityStart());
  }
  /** Thời điểm trong ngày, mây, mưa, gió giật, sét (weather.js). */
  g.map = MAP;
  g.weather = createWeather(makeRng((seed * 7 + 13) >>> 0), g.story?.m ?? null, mapOf(MAP).weather);
  /** Câu bộ đàm hẹn giờ: [{ at, who, text }] */
  g.radioQ = [];
  g.revealOn = cine;
  if (spec.stovl && cine && !g.story?.m.city) startCine(g, 'takeoff');
  if (spec.noGun) toast(g, 'Không có pháo: chỉ dùng tên lửa', 'info');
  return g;
}

// ---------- cảnh cất / hạ cánh thẳng đứng ----------

function startCine(g, kind) {
  g.cine = { kind, t: 0, skip: false };
  g.nextWaveAt = null;
  g.missiles = [];
  g.flares = [];
  g.tracers = [];
  g.player.lock = { target: null, t: 0, locked: false };
  g.player.firing = false;
  applyPose(g);
  if (kind === 'land') toast(g, 'Về căn cứ hạ cánh thẳng đứng, tiếp đạn', 'good');
}

function applyPose(g) {
  const p = g.player;
  const q = vtolPose(g.cine.kind, g.cine.t, g.spec.stats.cruise);
  p.pos = { ...q.pos };
  p.yaw = q.yaw;
  p.pitch = q.pitch;
  p.bank = q.bank;
  p.speed = q.speed;
  p.stovl = q.stovl;
  p.gear = q.gear;
  p.fan = q.fan;
  g.cine.phase = q.phase;
}

function updateCine(g, dt) {
  const c = g.cine;
  c.t += c.skip ? 99 : dt;
  c.skip = false;
  g.warn = { missile: false, low: false, out: false };
  if (c.t < CINE[c.kind]) return applyPose(g);
  if (c.kind === 'land') {
    // Đứng trên sân đỗ: hồi đầy máu, nạp đủ tên lửa, rồi cất cánh lại.
    const p = g.player;
    p.hp = p.maxHp;
    p.missiles = p.maxMissiles;
    p.boost = 1;
    toast(g, 'Đã tiếp đạn, hồi đầy máu', 'good');
    startCine(g, 'takeoff');
    return;
  }
  c.t = CINE.takeoff;
  applyPose(g);
  const p = g.player;
  p.speed = Math.max(p.speed, g.spec.stats.cruise * 0.8);
  p.stovl = p.gear = p.fan = 0;
  g.cine = null;
  g.playT = g.t;
  g.nextWaveAt = g.t + 2;
}

/** Các hàm nội bộ cho war.js dùng (tránh xuất từng hàm lẻ). */
export const warApi = () => ({ toast, radio, damagePlayer, steerToward, terrainSafe, formationFly, hitBase });

const rand = (g, lo, hi) => lo + g.rng() * (hi - lo);
const pick = (g, arr) => arr[Math.floor(g.rng() * arr.length)];

/** Thông báo ngắn. text là câu tiếng Việt gốc (khoá dịch), params điền vào {tên}; HUD dịch lúc vẽ (i18n.js). */
function toast(g, text, kind = 'info', params) {
  g.toasts.push({ text, params, kind, until: g.t + 2.4 });
  if (g.toasts.length > 3) g.toasts.shift();
}

export const fwdOf = (o) => forwardOf(o.yaw, o.pitch);

/**
 * Một bước mô phỏng.
 * input: { stickX, stickY: -1..1 (phải / ngóc lên là dương), boost: bool, fire: bool (một lần), flare: bool (một lần) }
 */
export function step(g, input, dtRaw) {
  if (g.over || g.choice) return g;
  const dt = Math.min(dtRaw, 0.05);
  g.t += dt;
  g.toasts = g.toasts.filter((t) => t.until > g.t);
  if (g.cine) {
    updateCine(g, dt);
    return g;
  }
  if (g.landing) {
    updateLanding(g, input, dt);
    return g;
  }
  updatePlayer(g, input, dt);
  updateWeather(g);
  updateLock(g, dt);
  updateGun(g, dt);
  if (input.fire) fireMissile(g);
  if (input.flare) dropFlares(g);
  if (input.evade) playerEvade(g, true);
  for (const e of g.enemies) updateEnemy(g, e, dt);
  updateEscortOp(g);
  updateNuke(g);
  updateCasOp(g, dt);
  updateOps(g, dt);
  updateFront(g);
  const wasLocked = g.warn.locked;
  g.warn.locked = g.enemies.some((e) => e.target === g.player && (e.lockT ?? 0) > ENEMY_LOCK.warn);
  g.warn.sam = g.enemies.some((e) => e.kind === 'sam' && e.target === g.player && e.lockT > ENEMY_LOCK.warn);
  if (g.warn.locked && !wasLocked) g.events.push({ type: 'lockWarn' });
  updateMissiles(g, dt);
  updateFlares(g, dt);
  g.tracers = g.tracers.filter((tr) => (tr.life -= dt) > 0);
  g.enemies = g.enemies.filter((e) => e.hp > 0 && !e.gone);
  updateWrecks(g, dt);
  for (const a of g.allies) updateAlly(g, a, dt);
  g.allies = g.allies.filter((a) => a.hp > 0 && !a.gone);
  updatePickups(g, dt);
  updateResupply(g);
  updatePerkEffects(g, dt);
  updateWaves(g);
  return g;
}

// ---------- người chơi ----------

/**
 * Mô hình bay: nghiêng cánh để rẽ, kéo cần để lên xuống, máy bay luôn "ngoan" nhưng có quán tính và năng lượng như thật:
 * - lăn và ngóc có quán tính: tốc độ quay tăng dần (~0,07 giây) chứ không bật ngay, máy bay có "khối lượng".
 * - tốc độ góc (corner speed): rẽ gắt nhất quanh 1,1 lần tốc độ hành trình. Chậm hơn thì cánh không đủ lực nâng,
 *   nhanh hơn thì bị giới hạn G của khung (vòng rẽ rộng ra) - phải giữ năng lượng, không phải cứ bật tăng tốc là rẽ gắt.
 * - rẽ gắt tốn năng lượng: lực cản cảm ứng tăng theo bình phương tải, giữ vòng rẽ gắt thì tốc độ tụt dần;
 *   động cơ kéo lại về tốc độ hành trình / tối đa. Leo lên đổi tốc độ lấy độ cao, chúi xuống thì ngược lại (g = 9,81).
 */
const CORNER = 1.1;
/** Phần kéo cần chuyển thành rẽ khi đang nghiêng cánh (phần còn lại là vòng rẽ tự có theo góc nghiêng). */
const PULL_YAW = 0.6;
function fly(o, stats, stickX, stickY, boost, dt) {
  const targetBank = clamp(stickX, -1, 1) * MAX_BANK;
  const rollMax = stats.roll * DEG;
  const wantP = clamp((targetBank - o.bank) * 10, -rollMax, rollMax);
  o.rollRate = (o.rollRate ?? 0) + (wantP - (o.rollRate ?? 0)) * Math.min(1, dt * 14);
  o.bank = clamp(o.bank + o.rollRate * dt, -MAX_BANK * 1.05, MAX_BANK * 1.05);
  const r = o.speed / stats.cruise;
  const speedK = r < CORNER ? clamp(r, 0.6, CORNER) : CORNER * (CORNER / r) ** 0.8;
  const yawK = Math.sin(o.bank) / Math.sin(MAX_BANK);
  o.yaw = wrapAngle(o.yaw + stats.turn * DEG * yawK * speedK * dt);
  const sy = clamp(stickY, -1, 1);
  // Kéo cần = xoay mũi về phía bụng phi công (quanh trục cánh). Cánh ngang thì là ngóc mũi; đang nghiêng thì phần lớn
  // thành siết vòng rẽ (như tiêm kích thật: nghiêng cánh rồi kéo cần để rẽ gắt), nghiêng 90° thì kéo là rẽ hẳn.
  const neutral = Math.abs(sy) < 0.05;
  const wantQ = neutral ? 0 : sy * stats.turn * 0.9 * DEG * Math.min(1, speedK + 0.15);
  o.pitchRate = (o.pitchRate ?? 0) + (wantQ - (o.pitchRate ?? 0)) * Math.min(1, dt * 11);
  // Thả cần thì mũi tự về ngang từ từ, người mới chơi không bị chúi xuống biển.
  o.levelRate = (o.levelRate ?? 0) + ((neutral ? -o.pitch * 0.6 : 0) - (o.levelRate ?? 0)) * Math.min(1, dt * 11);
  const cb = Math.cos(o.bank);
  o.pitch = clamp(o.pitch + (o.pitchRate * cb + o.levelRate) * dt, -MAX_PITCH, MAX_PITCH);
  o.yaw = wrapAngle(o.yaw + o.pitchRate * Math.sin(o.bank) * PULL_YAW * dt / Math.max(0.35, Math.cos(o.pitch)));
  // tải tương đối (0 bay thẳng, ~1 rẽ / kéo hết cần): lực cản cảm ứng theo bình phương
  const load = Math.min(1.4, Math.hypot(yawK * speedK, (o.pitchRate / (Math.max(stats.turn, 1) * DEG)) * 1.1));
  const target = boost ? stats.max : stats.cruise;
  o.speed += ((target - o.speed) * 0.7 - load * load * 24 - Math.sin(o.pitch) * 9.81) * dt;
  o.speed = clamp(o.speed, stats.cruise * 0.55, stats.max * 1.08);
  o.pos = add(o.pos, scale(fwdOf(o), o.speed * dt));
}

function updatePlayer(g, input, dt) {
  const p = g.player;
  const s = g.pstats;
  const wantBoost = !!input.boost && p.boost > 0.02;
  p.boosting = wantBoost;
  p.boost = clamp(p.boost + (wantBoost ? -BOOST_DRAIN / (1 + 0.6 * lv(g, 'engine')) : BOOST_REGEN) * dt, 0, 1);

  let stickX = input.stickX ?? 0;
  let stickY = input.stickY ?? 0;
  if (input.tiltPitch != null) {
    // Con quay: độ nghiêng máy = góc mũi muốn giữ (tối đa ±55°), máy bay tự về góc đó; cần ảo vẫn cộng thêm để vòng gắt.
    // Càng nghiêng cánh, ngả máy càng thành kéo cần thật (siết vòng rẽ, thả về giữa là rẽ đều không leo không chúi);
    // cánh ngang thì vẫn là đặt góc mũi, không tự trôi.
    const tp = clamp(input.tiltPitch, -1, 1);
    const want = tp * PITCH_HOLD;
    const k = Math.sin(p.bank) ** 2;
    stickY = clamp((input.manY ?? 0) + clamp((want - p.pitch) / (10 * DEG), -1, 1) * (1 - k) + tp * k, -1, 1);
  }
  // Ra khỏi vùng tác chiến: tự lái vòng về căn cứ.
  const horiz = Math.hypot(p.pos.x, p.pos.z);
  g.warn.out = horiz > ARENA_R;
  if (horiz > ARENA_R) {
    const home = yawPitchOf(v3(-p.pos.x, 0, -p.pos.z)).yaw;
    const err = wrapAngle(home - p.yaw);
    const k = clamp((horiz - ARENA_R) / 600, 0.3, 1);
    stickX = stickX * (1 - k) + clamp(err * 2, -1, 1) * k;
  }
  if (p.pos.y > CEILING) stickY = Math.min(stickY, -0.4);
  const v0 = fwdOf(p);
  if (p.man) {
    p.boosting = false;
    stepManeuver(p, dt);
    // Trong lúc thao diễn, tên lửa địch ở gần có thể mất dấu (mỗi quả xét một lần).
    const M = MANEUVERS[p.man?.id];
    if (M) {
      for (const m of g.missiles) {
        if (m.enemy && m.target === p && !p.man.evaded.has(m) && dist(m.pos, p.pos) < 900) {
          p.man.evaded.add(m);
          if (g.rng() < M.evade) m.target = null;
        }
      }
    }
  } else {
    fly(p, s, stickX, stickY, wantBoost, dt);
    // gió giật xô cánh, hất mũi, nâng hạ máy bay; người chơi phải giữ cần (p.turb cho camera rung, tiếng gió)
    const W = g.weather;
    if (W && W.gust > 0 && dt > 0) {
      const q = gustAt(W, g.t);
      p.bank = clamp(p.bank + q.roll * 0.9 * dt, -MAX_BANK, MAX_BANK);
      p.pitch = clamp(p.pitch + q.pitch * 0.22 * dt, -MAX_PITCH, MAX_PITCH);
      p.pos.y += q.lift * 9 * dt;
      p.turb = Math.min(1, Math.hypot(q.roll, q.pitch, q.lift));
    }
  }

  const v = fwdOf(p);
  // Lực G (chỉ để hiển thị): tốc độ quay của véc-tơ vận tốc, quy về thang 1–9 G cho cảm giác.
  if (dt > 0) {
    const turn = Math.acos(clamp(v0.x * v.x + v0.y * v.y + v0.z * v.z, -1, 1)) / dt;
    const want = clamp(1 + (turn * p.speed) / 9.81 * 0.3, 1, 9.5);
    p.gl = (p.gl ?? 1) + (want - (p.gl ?? 1)) * Math.min(1, dt * 4);
  }
  // Địa hình: nhìn trước 2,5 giây để cảnh báo kéo lên trước khi đâm núi.
  const gh = groundHeight(p.pos.x, p.pos.z);
  const ahead = add(p.pos, scale(v, p.speed * 2.5));
  const ghA = groundHeight(ahead.x, ahead.z);
  g.warn.low = (p.pos.y < 100 && v.y < -0.08) || (ghA > 20 && ahead.y < ghA + 40) || (gh > 20 && p.pos.y < gh + 50);
  if (p.pos.y < Math.max(CRASH_Y, gh + 4)) {
    p.hp = 0;
    g.events.push({ type: 'explode', pos: { ...p.pos }, big: true });
    toast(g, gh > CRASH_Y ? 'Đâm vào núi!' : 'Rơi xuống biển!', 'bad');
    g.overReason = 'crash';
    gameOver(g);
  }
}

function damagePlayer(g, amount) {
  const p = g.player;
  if (g.over) return;
  p.hp = Math.max(0, p.hp - amount);
  g.lastHitT = g.t;
  bonusFail(g, 'noHit');
  g.events.push({ type: 'hit', amount });
  if (p.hp < p.maxHp * 0.3 && p.hp > 0 && !g.lowSaid) {
    g.lowSaid = true;
    radio(g, CMD, pick(g, LINES.lowHp), 2);
  }
  if (p.hp <= 0) {
    g.events.push({ type: 'explode', pos: { ...p.pos }, big: true });
    g.overReason = 'shot';
    gameOver(g);
  }
}

function gameOver(g) {
  if (g.over) return;
  g.over = true;
  g.events.push({ type: 'over' });
}

/**
 * Chơi tiếp sau khi thua: hồi sinh trên căn cứ (đầy máu, đầy tên lửa), căn cứ bị phá thì sửa lại một nửa,
 * đánh lại từ đầu đợt vừa thua; điểm quay về mốc đầu đợt đó. Không áp dụng cho màn luyện hạ cánh hay nhiệm vụ đã thắng.
 */
export function continueRun(g) {
  if (!g.over || g.mode === 'landing' || g.story?.won || g.overReason === 'victory') return false;
  const p = g.player;
  const s = g.pstats;
  g.over = false;
  g.overReason = null;
  g.continues = (g.continues ?? 0) + 1;
  if (g.waveScore != null) g.score = g.waveScore;
  g.enemies = [];
  g.allies = [];
  g.missiles = [];
  g.flares = [];
  g.tracers = [];
  g.pickups = [];
  g.op = null;
  g.choice = null;
  g.cine = null;
  g.landing = null;
  g.pendingLand = false;
  g.pendingTrap = false;
  g.escortBroke = false;
  g.base.hp = Math.max(g.base.hp, Math.round(g.base.max * 0.5));
  Object.assign(p, {
    ...cityStart(g.story?.m.city), pitch: 0, bank: 0, rollRate: 0, pitchRate: 0, levelRate: 0, speed: s.cruise,
    hp: p.maxHp, missiles: p.maxMissiles, boost: 1, boosting: false, man: null, manCd: 0, firing: false,
    lock: { target: null, t: 0, locked: false },
  });
  g.lowSaid = false;
  g.supplyAt = null;
  g.wave = Math.max(0, g.wave - 1);
  g.nextWaveAt = g.t + (g.story?.m.city ? 1 : 3);
  toast(g, 'Chơi tiếp: đánh lại đợt {wave}', 'good', { wave: g.wave + 1 });
  g.events.push({ type: 'continue' });
  return true;
}

// ---------- vũ khí người chơi ----------

/** Mục tiêu gần tâm ngắm nhất trong một hình nón phía trước. */
function bestTarget(g, from, dir, cone, range, radar = false) {
  let best = null;
  let bestAng = cone;
  for (const e of g.enemies) {
    // bệ phóng đang ẩn nấp dưới lưới nguỵ trang: không khoá, không ngắm được cho tới khi lộ diện
    if (e.hidden) continue;
    const to = sub(e.pos, from);
    const d = len(to);
    // Khoá radar: địch tàng hình chỉ khoá được ở cự ly gần hơn.
    if (d > (radar ? range * (1 - STEALTH.radar * stealthOf(e, g)) : range)) continue;
    const a = angleBetween(dir, to);
    if (a < bestAng) {
      bestAng = a;
      best = e;
    }
  }
  return best ? { e: best, ang: bestAng } : null;
}

function updateLock(g, dt) {
  const p = g.player;
  const L = p.lock;
  const c = bestTarget(g, p.pos, fwdOf(p), LOCK.cone, LOCK.range * (1 + 0.25 * lv(g, 'lock')), true);
  if (!c) {
    L.target = null;
    L.t = 0;
    L.locked = false;
    return;
  }
  if (L.target !== c.e) {
    L.target = c.e;
    L.t = 0;
    L.locked = false;
  }
  // Máy bay tàng hình của địch khó khoá hơn, F-22 khó nhất.
  L.need = LOCK.time * (1 + STEALTH.lockTime * stealthOf(c.e, g)) * (1 - 0.3 * lv(g, 'lock'));
  L.t += dt;
  if (!L.locked && L.t >= L.need) {
    L.locked = true;
    g.events.push({ type: 'locked' });
  }
}

/** Pháo tự bắn khi có mục tiêu gần tâm ngắm (điện thoại không đủ tay để vừa lái vừa giữ cò). */
function updateGun(g, dt) {
  const p = g.player;
  p.gunCd -= dt;
  const v = fwdOf(p);
  // Máy bay không có pháo (J-20) chỉ dùng tên lửa.
  const c = g.spec.noGun ? null : bestTarget(g, p.pos, v, GUN.fireCone, GUN.range);
  p.firing = !!c;
  if (!c || p.gunCd > 0) return;
  const over = g.t < p.overUntil;
  p.gunCd = over ? GUN.rate / 1.6 : GUN.rate;
  const d = dist(c.e.pos, p.pos);
  const hit = c.ang < GUN.hitAssist + Math.atan((c.e.size ?? GUN.size) / d);
  const to = hit ? { ...c.e.pos } : add(p.pos, scale(v, GUN.range));
  g.tracers.push({ from: add(p.pos, scale(v, 12)), to, life: 0.09, enemy: false });
  g.events.push({ type: 'gun' });
  g.shots += 1;
  if (hit) {
    g.hits += 1;
    damageEnemy(g, c.e, g.spec.stats.gun * (1 + PERK_K.gun * lv(g, 'gun')) * (over ? 2 : 1), 'gun');
  }
}

function fireMissile(g) {
  const p = g.player;
  if (g.gunsOnly) {
    if (p.missileCd <= g.t) toast(g, 'Đấu dao găm: chỉ được dùng pháo', 'info');
    p.missileCd = g.t + 1.5;
    return;
  }
  if (p.missiles <= 0 || p.missileCd > g.t) {
    if (p.missiles <= 0) toast(g, 'Hết tên lửa', 'info');
    return;
  }
  p.missiles -= 1;
  p.missileCd = g.t + 0.6;
  // Mở khoang vũ khí: máy bay tàng hình lộ trên radar địch một lúc.
  if (p.stealth) p.bayUntil = g.t + STEALTH.bay;
  bonusFail(g, 'noMissile');
  const v = fwdOf(p);
  g.missiles.push({
    id: g.nextId++,
    enemy: false,
    pos: add(p.pos, add(scale(v, 8), v3(0, -2, 0))),
    dir: v,
    speed: p.speed,
    target: p.lock.locked ? p.lock.target : null,
    life: MISSILE.life,
  });
  g.events.push({ type: 'missile', enemy: false });
  if (!p.lock.locked) toast(g, 'Chưa khoá mục tiêu, tên lửa bay thẳng', 'info');
  // Loạt kép: thêm một quả miễn phí vào mục tiêu khác gần tâm ngắm nhất
  if (lv(g, 'salvo')) {
    let second = null;
    let best = 35 * DEG;
    for (const e of g.enemies) {
      if (e === p.lock.target || dist(e.pos, p.pos) > 3500) continue;
      const a = angleBetween(v, sub(e.pos, p.pos));
      if (a < best) {
        best = a;
        second = e;
      }
    }
    if (second) g.missiles.push({ id: g.nextId++, enemy: false, pos: add(p.pos, add(scale(v, 8), v3(0, -3, 0))), dir: v, speed: p.speed, target: second, life: MISSILE.life });
  }
}

function dropFlares(g) {
  const p = g.player;
  if (g.t < p.flareT) return;
  const L = lv(g, 'flares');
  p.flareT = g.t + FLARE.gap / (1 + 0.5 * L);
  const v = fwdOf(p);
  const made = [];
  for (let i = 0; i < 3; i++) {
    const f = {
      pos: add(p.pos, scale(v, -10)),
      vel: add(scale(v, p.speed * 0.5), v3(rand(g, -40, 40), rand(g, -30, 10), rand(g, -40, 40))),
      life: 2.8,
    };
    g.flares.push(f);
    made.push(f);
  }
  g.events.push({ type: 'flare' });
  playerEvade(g, false);
  // Tên lửa địch đang bám có khả năng cao bị mồi nhiệt đánh lừa.
  for (const m of g.missiles) {
    // Tên lửa phòng không dẫn bằng radar: mồi nhiễu (thả cùng mồi nhiệt) ít tác dụng hơn.
    if (m.enemy && m.target === p && dist(m.pos, p.pos) < 2500 && g.rng() < (FLARE.decoy + 0.08 * L) * (m.sam ? SAM.decoyK : 1)) {
      m.target = pick(g, made);
    }
  }
}

/**
 * Thao diễn né của người chơi: lăn thùng (hoặc rắn hổ mang với máy bay có động cơ đổi hướng phụt).
 * Thả mồi nhiệt chỉ kích hoạt khi có tên lửa địch ở gần; phím Q thì luôn kích hoạt (nếu hết thời gian nghỉ).
 */
function playerEvade(g, forced) {
  const p = g.player;
  if (p.man || g.t < p.manCd || g.cine) return false;
  const near = g.missiles.some((m) => m.enemy && m.target === p && dist(m.pos, p.pos) < EVADE.range);
  if (!near && !forced) return false;
  if (p.pos.y - groundHeight(p.pos.x, p.pos.z) < 120) return false;
  const id = g.spec.supermaneuver ? 'cobra' : 'roll';
  startManeuver(p, id, Math.sign(p.bank) || (g.rng() < 0.5 ? -1 : 1));
  p.manCd = g.t + EVADE.cooldown;
  toast(g, '{name}!', 'good', { name: MANEUVERS[id].name });
  g.events.push({ type: 'maneuver', id, player: true });
  return true;
}

/** Địch chọn thao diễn phù hợp độ cao; trả về true nếu bắt đầu. */
function enemyManeuver(g, e, id) {
  const agl = e.pos.y - groundHeight(e.pos.x, e.pos.z);
  if ((id === 'split' && agl < 900) || (id === 'leaf' && agl < 650) || agl < 300) return false;
  startManeuver(e, id, g.rng() < 0.5 ? -1 : 1);
  e.state = 'attack';
  e.stateT = 0;
  // Tên lửa của người chơi đang bám ở gần có thể mất dấu.
  for (const m of g.missiles) {
    if (!m.enemy && m.target === e && dist(m.pos, e.pos) < 1500 && g.rng() < MANEUVERS[id].evade) m.target = null;
  }
  g.events.push({ type: 'maneuver', id, pos: { ...e.pos } });
  if (LINES[id] && !g.saidMan?.[id]) {
    g.saidMan = { ...g.saidMan, [id]: true };
    radio(g, g.allies[0]?.name ?? CMD, pick(g, LINES[id]), 1);
  }
  return true;
}

// Chiến công khi hạ máy bay: thưởng điểm và hiện dưới chữ HẠ GỤC, để mỗi pha hạ có cái riêng đáng nhớ.
export const FEATS = {
  headOn: { pts: 250, dot: -0.8, r: 900 }, // đối đầu bằng pháo: hai mũi hướng vào nhau
  close: { pts: 150, r: 160 }, // áp sát bằng pháo
  long: { pts: 200, r: 2600 }, // tên lửa tầm xa
  low: { pts: 150, agl: 120 }, // bay sát đất / mặt biển
  clutch: { pts: 200, hp: 0.25 }, // máu dưới 25%
  first: { pts: 100 }, // hạ đầu tiên của trận
};
export function featsOf(g, e, by) {
  if (e.ground || e.ship || by.startsWith('ally')) return [];
  const p = g.player;
  const d = dist(p.pos, e.pos);
  const out = [];
  if (by === 'gun' && e.yaw != null && d < FEATS.headOn.r && dot(fwdOf(p), fwdOf(e)) < FEATS.headOn.dot) out.push({ id: 'headOn', pts: FEATS.headOn.pts });
  else if (by === 'gun' && d < FEATS.close.r) out.push({ id: 'close', pts: FEATS.close.pts });
  if (by === 'missile' && d > FEATS.long.r) out.push({ id: 'long', pts: FEATS.long.pts });
  if (p.pos.y - Math.max(0, groundHeight(p.pos.x, p.pos.z)) < FEATS.low.agl) out.push({ id: 'low', pts: FEATS.low.pts });
  if (p.hp > 0 && p.hp < p.maxHp * FEATS.clutch.hp) out.push({ id: 'clutch', pts: FEATS.clutch.pts });
  if (g.kills === 0) out.push({ id: 'first', pts: FEATS.first.pts });
  return out;
}

function enemyScore(e) {
  if (e.score) return e.score;
  if (e.ace) return ACE.score;
  if (e.kind === 'drone') return DRONE.score;
  if (e.kind === 'bomber') return BOMBER.score;
  return FIGHTER_SCORE;
}

/** Gây sát thương cho địch hoặc đồng đội (dùng trong test và công cụ kiểm thử). */
export function applyDamage(g, o, amount, by = 'gun') {
  if (o.ally) damageAlly(g, o, amount);
  else damageEnemy(g, o, amount, by);
}

function damageEnemy(g, e, amount, by) {
  if (e.hp <= 0) return;
  const byAlly = by.startsWith('ally');
  if (e.ship || e.ground) amount *= (e.ground ? GROUND_ARMOR : ARMOR)[byAlly ? by.slice(4).toLowerCase() : by] ?? 1;
  e.hp -= amount;
  e.hitT = g.t;
  if (!byAlly) g.hitMarkT = g.t;
  g.events.push({ type: 'enemyHit', by });
  if (e.ace && !e.hurtSaid && e.hp < e.maxHp * 0.4 && e.hp > 0) {
    e.hurtSaid = true;
    radio(g, e.callsign, pick(g, LINES.aceHurt), 2);
  }
  if (e.hp > 0) return;
  dropPickup(g, e);
  if (byAlly) {
    // Đồng đội hạ: được điểm gốc, không tính liên hoàn.
    const pts = enemyScore(e);
    g.score += pts;
    g.kills += 1;
    toast(g, 'Đồng đội hạ {label} +{pts}', 'good', { label: e.kind === 'drone' ? 'UAV' : e.ace ? e.callsign : e.name, pts });
    g.events.push({ type: 'explode', pos: { ...e.pos }, big: e.kind !== 'drone', by });
    g.events.push({ type: 'kill', by, mult: 1, ace: !!e.ace, slow: false });
    const a = g.allies.find((o) => o.target === e);
    if (a) radio(g, a.name, pick(g, LINES.allyKill));
    if (e.ship) g.wrecks.push({ id: g.nextId++, type: e.type, pos: { ...e.pos }, yaw: e.yaw, t: 0, boomT: 0, len: e.size * 1.8 });
    if (e.ground) groundDestroyed(g, e);
    if (g.player.lock.target === e) g.player.lock = { target: null, t: 0, locked: false };
    return;
  }
  const vamp = lv(g, 'vamp');
  if (vamp) g.player.hp = Math.min(g.player.maxHp, g.player.hp + g.player.maxHp * PERK_K.vamp * vamp);
  // Liên hoàn: hạ tiếp trong STREAK_WINDOW giây thì hệ số điểm tăng (tối đa x5).
  const s = g.streak;
  s.n = g.t < s.until ? s.n + 1 : 1;
  s.until = g.t + STREAK_WINDOW;
  g.bestStreak = Math.max(g.bestStreak, s.n);
  const mult = Math.min(5, s.n);
  if (s.n >= 3 && s.n <= 5) radio(g, CMD, pick(g, LINES.streak));
  if (by === 'gun') bonusCount(g, 'gun');
  const feats = featsOf(g, e, by);
  g.killFeats = feats;
  for (const f of feats) g.score += f.pts;
  const ty = g.tally;
  if (by === 'terrain') radio(g, g.allies[0]?.name ?? CMD, pick(g, LINES.lure), 2);
  else ty[by === 'gun' ? 'gun' : 'missile'] += 1;
  if (g.player.pos.y < 200) ty.low += 1;
  if (e.ace) ty.ace += 1;
  if (e.ground || e.ship) ty.ground += 1;
  if (g.player.pos.y < 200) bonusCount(g, 'low');
  if (g.bonus?.id === 'streak') bonusCount(g, 'streak', s.n);
  const pts = enemyScore(e) * mult;
  g.score += pts;
  g.kills += 1;
  g.killT = g.t;
  g.killMult = mult;
  const label = e.kind === 'drone' ? 'UAV' : e.ace ? e.callsign : e.name;
  if (e.ship) g.wrecks.push({ id: g.nextId++, type: e.type, pos: { ...e.pos }, yaw: e.yaw, t: 0, boomT: 0, len: e.size * 1.8 });
  if (e.ground) groundDestroyed(g, e);
  toast(g, mult > 1 ? 'Hạ {label} +{pts} (liên hoàn x{mult})' : 'Hạ {label} +{pts}', 'good', { label, pts, mult });
  g.events.push({ type: 'explode', pos: { ...e.pos }, big: e.kind !== 'drone', by });
  const last = g.enemies.every((o) => o === e || o.hp <= 0 || o.gone);
  // Chậm thời gian một chút cho những pha đáng xem: hạ bằng tên lửa, hạ trùm, hạ chiếc cuối của đợt.
  g.events.push({ type: 'kill', by, mult, ace: !!e.ace, slow: by === 'missile' || e.ace || e.boss || last, pos: { ...e.pos }, boss: !!(e.boss || e.ship), size: e.size ?? 12, feats: feats.length });
  if (e.ace) toast(g, 'Đã hạ át chủ bài "{callsign}"!', 'good', { callsign: e.callsign });
  if (e.kind === 'carrier') {
    toast(g, 'Tàu sân bay địch đang chìm!', 'good');
    radio(g, CMD, pick(g, LINES.carrierSunk), 2);
  }
  if (e.kind === 'awacs') toast(g, 'Đã hạ máy bay cảnh báo sớm! Địch mất "mắt"', 'good');
  if (g.player.lock.target === e) g.player.lock = { target: null, t: 0, locked: false };
}

// ---------- tên lửa và mồi nhiệt ----------

function updateMissiles(g, dt) {
  const p = g.player;
  for (const m of g.missiles) {
    if (m.sam) guideSam(g, m, dt);
    else m.speed = Math.min(MISSILE.speed, m.speed + 300 * dt);
    const tgt = m.target;
    const alive = tgt && (tgt === p ? !g.over : tgt.life != null ? tgt.life > 0 : tgt.hp > 0);
    if (alive) {
      // Ngắm vượt trước một chút theo hướng bay của mục tiêu.
      const d = dist(tgt.pos, m.pos);
      const lead = tgt.vel ? scale(tgt.vel, Math.min(1, d / m.speed)) : tgt.yaw != null ? scale(fwdOf(tgt), tgt.speed * Math.min(1, d / m.speed)) : v3();
      // Mục tiêu tàng hình: đầu dò bám kém, tên lửa bẻ lái chậm hơn nên dễ trượt khi mục tiêu rẽ gắt.
      const seeker = 1 - STEALTH.seeker * stealthOf(tgt, g);
      m.dir = rotateToward(m.dir, sub(add(tgt.pos, lead), m.pos), (m.sam ? SAM.turn : m.enemy ? MISSILE.turnEnemy : MISSILE.turnPlayer) * seeker * dt);
      // Máy bay địch thả mồi nhiệt khi tên lửa của người chơi tới gần.
      if (!m.enemy && (tgt.kind === 'fighter' || tgt.kind === 'awacs') && !m.checked && d < 900) {
        m.checked = true;
        if (g.rng() < (tgt.flareChance ?? (tgt.mind ? 0.12 + 0.4 * tgt.mind.skill : 0.3))) {
          const f = { pos: { ...tgt.pos }, vel: scale(fwdOf(tgt), tgt.speed * 0.4), life: 2.5 };
          g.flares.push(f);
          g.events.push({ type: 'flare', enemy: true });
          if (g.rng() < 0.6) m.target = f;
        }
      }
    }
    m.pos = add(m.pos, scale(m.dir, m.speed * dt));
    m.life -= dt;
    if (alive && dist(m.pos, tgt.pos) < MISSILE.hitR) {
      m.life = 0;
      if (tgt === p) {
        m.hitPlayer = true;
        damagePlayer(g, m.dmg ?? MISSILE.dmgEnemy);
        g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
        toast(g, 'Trúng tên lửa!', 'bad');
      } else if (tgt.ally) {
        damageAlly(g, tgt, MISSILE.dmgEnemy * 1.5);
        g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
      } else if (tgt.hp != null) damageEnemy(g, tgt, MISSILE.dmgPlayer, m.ally ? 'allyMissile' : 'missile');
      else g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
    }
    // Chạm biển hoặc núi thì nổ: lượn sát núi để cắt đuôi tên lửa địch.
    if (m.life > 0 && m.pos.y < groundHeight(m.pos.x, m.pos.z)) {
      m.life = 0;
      if (m.pos.y > 1) g.events.push({ type: 'explode', pos: { ...m.pos }, big: false });
    }
  }
  for (const m of g.missiles) {
    // Né sát nút: tên lửa địch đã mất dấu lướt qua trong vòng 90 m.
    if (m.atPlayer && m.target !== p && !m.nearDone && !g.over) {
      const d = dist(m.pos, p.pos);
      if (m.minD == null || d <= m.minD) m.minD = d;
      else if (m.minD < 90) {
        m.nearDone = true;
        toast(g, 'Né sát nút!', 'good');
        g.events.push({ type: 'nearMiss', missile: m });
      } else if (d > m.minD + 200) m.nearDone = true;
    }
    // Tên lửa của người chơi sắp trúng tiêm kích hay oanh tạc cơ: phân cảnh bám theo tên lửa (thỉnh thoảng).
    const tg = m.target;
    if (!m.enemy && !m.ally && !m.camDone && tg?.hp > 0 && (tg.kind === 'fighter' || tg.kind === 'bomber' || tg.kind === 'awacs') && m.life > 0) {
      if (dist(m.pos, tg.pos) < m.speed * 0.9) {
        m.camDone = true;
        if (!g.warn.missile && g.t > (g.missileCamAt ?? -99) + SCENE_GAP.missileCam && g.rng() < 0.6) {
          g.missileCamAt = g.t;
          g.events.push({ type: 'missileCam', missile: m, target: tg });
        }
      }
    }
    if (m.life <= 0 && m.atPlayer && !m.hitPlayer && !g.over) {
      g.dodges += 1;
      g.score += DODGE_BONUS;
      toast(g, 'Né tên lửa +{pts}', 'good', { pts: DODGE_BONUS });
      g.events.push({ type: 'dodge' });
    }
  }
  g.missiles = g.missiles.filter((m) => m.life > 0);
  g.warn.missile = g.missiles.some((m) => m.enemy && m.target === p);
  g.warn.samMissile = g.missiles.some((m) => m.sam && m.target === p);
}

function updateFlares(g, dt) {
  for (const f of g.flares) {
    f.vel = add(scale(f.vel, 1 - 0.8 * dt), v3(0, -25 * dt, 0));
    f.pos = add(f.pos, scale(f.vel, dt));
    f.life -= dt;
  }
  g.flares = g.flares.filter((f) => f.life > 0);
}

// ---------- địch ----------

/** Độ khó tăng dần theo đợt. */
function skill(wave) {
  return {
    turn: clamp(0.7 + wave * 0.05, 0.7, 1),
    accuracy: clamp(0.2 + wave * 0.05, 0.2, 0.55),
    missiles: wave >= 3,
  };
}

export function spawnEnemy(g, kind, props = {}) {
  const p = g.player;
  const bearing = rand(g, 0, Math.PI * 2);
  const urban = !!g.story?.m.city;
  const r = urban ? rand(g, 160, 420) : rand(g, 2400, 3400);
  const originX = urban ? CITY.x : p.pos.x;
  const originZ = urban ? CITY.z : p.pos.z;
  const x = originX + Math.sin(bearing) * r;
  const z = originZ - Math.cos(bearing) * r;
  const pos = v3(x, urban ? groundHeight(x, z) + rand(g, 250, 600) : rand(g, 500, 1500), z);
  // Giữ trong vùng tác chiến.
  const h = Math.hypot(pos.x, pos.z);
  if (h > ARENA_R - 300) {
    pos.x *= (ARENA_R - 300) / h;
    pos.z *= (ARENA_R - 300) / h;
  }
  const face = yawPitchOf(sub(p.pos, pos));
  const base = { id: g.nextId++, kind, pos, yaw: face.yaw, pitch: 0, bank: 0, gunCd: 0, missileCd: rand(g, 6, 10), state: 'attack', stateT: 0 };
  let e;
  if (kind === 'bomber') {
    // Xuất phát ở mép vùng tác chiến, bay thẳng về căn cứ ở gốc toạ độ.
    const a = rand(g, 0, Math.PI * 2);
    const bpos = v3(Math.sin(a) * (ARENA_R - 200), rand(g, 1400, 1900), -Math.cos(a) * (ARENA_R - 200));
    e = {
      ...base, pos: bpos, yaw: yawPitchOf(v3(-bpos.x, 0, -bpos.z)).yaw,
      type: 'bomber', name: 'Oanh tạc cơ', speed: BOMBER.speed, hp: BOMBER.hp,
      stats: { cruise: BOMBER.speed, max: BOMBER.speed, turn: BOMBER.turn, roll: 25 },
      skill: { accuracy: 0.18 }, state: 'run', warned: 0,
    };
  } else if (kind === 'awacs') {
    // Vòng tuần tra quanh một điểm xa căn cứ, trên cao.
    const a = rand(g, 0, Math.PI * 2);
    const center = v3(Math.sin(a) * 3000, AWACS.alt, -Math.cos(a) * 3000);
    e = {
      ...base, pos: add(center, v3(AWACS.orbitR, 0, 0)), yaw: Math.PI, type: 'awacs', name: 'Máy bay cảnh báo sớm',
      speed: AWACS.speed, hp: AWACS.hp, score: AWACS.score, boss: true, center, state: 'orbit', callT: AWACS.callEvery,
      stats: { cruise: AWACS.speed, max: AWACS.speed, turn: 10, roll: 30 }, flareChance: 0.45, size: 18,
    };
  } else if (kind === 'carrier' || kind === 'destroyer') {
    const S = SHIP[kind];
    e = {
      ...base, type: kind, name: S.name, ship: true, speed: S.speed, hp: S.hp, score: S.score, size: S.size,
      stats: { cruise: S.speed, max: S.speed, turn: 2, roll: 5 }, state: 'sail', flakT: rand(g, 0, 1),
      missileCd: rand(g, 4, 8), launchT: 6, cruiseT: rand(g, 12, 20), boss: kind === 'carrier',
    };
  } else if (kind === 'cruise') {
    e = {
      ...base, type: 'cruise', name: 'Tên lửa hành trình', speed: CRUISE.speed, hp: CRUISE.hp, score: CRUISE.score, size: 6,
      stats: { cruise: CRUISE.speed, max: CRUISE.speed, turn: 30, roll: 120 }, state: 'run',
    };
  } else if (GROUND[kind]) {
    e = groundUnit(g, base, kind);
  } else if (kind === 'drone') {
    e = { ...base, type: 'drone', name: 'UAV', speed: DRONE.speed, hp: DRONE.hp, stats: { cruise: DRONE.speed, max: DRONE.speed, turn: DRONE.turn, roll: 60 }, waypoint: null };
  } else {
    const spec = AIRCRAFT[pick(g, AIRCRAFT_ORDER)];
    const sk = skill(g.wave + (g.mod === 'elite' ? 4 : 0));
    const st = spec.stats;
    e = {
      ...base,
      type: spec.id,
      name: spec.name,
      speed: st.cruise,
      hp: Math.round(st.hp * 0.6),
      stats: { ...st, turn: st.turn * sk.turn * 0.85 },
      stealth: spec.stealth ?? 0,
      noGun: !!spec.noGun,
      skill: sk,
    };
  }
  Object.assign(e, props);
  e.maxHp ??= e.hp;
  g.enemies.push(e);
  return e;
}

/** Lái máy bay về một hướng mong muốn bằng cùng mô hình bay với người chơi. */
function steerToward(o, dir, dt, boost = false, stats = o.stats) {
  const want = yawPitchOf(dir);
  const yawErr = wrapAngle(want.yaw - o.yaw);
  const stickX = clamp(yawErr * 2.2, -1, 1);
  const stickY = clamp((want.pitch - o.pitch) * 3, -1, 1);
  fly(o, stats, stickX, stickY, boost, dt);
}

// ---------- đội hình ----------

/** Vị trí ô trong đội hình theo hệ trục của máy bay dẫn đầu: x sang phải, y lên, z ra sau. */
export function slotPos(lead, slot) {
  const f = forwardOf(lead.yaw, 0);
  const r = v3(Math.cos(lead.yaw), 0, Math.sin(lead.yaw));
  return add(add(lead.pos, scale(r, slot.x)), add(v3(0, slot.y, 0), scale(f, -slot.z)));
}

/** Giữ chỗ trong đội hình: chỉnh tốc độ để đuổi kịp ô, lái về điểm phía trước ô. */
function formationFly(e, lead, dt) {
  const P = slotPos(lead, e.slot);
  const lf = fwdOf(lead);
  const err = sub(P, e.pos);
  const along = err.x * lf.x + err.y * lf.y + err.z * lf.z;
  const want = clamp(lead.speed + along * 0.4, lead.speed * 0.75, lead.speed * 1.6);
  e.speed = want;
  const aim = add(P, scale(lf, Math.max(80, lead.speed * 1.5)));
  steerToward(e, sub(aim, e.pos), dt, false, { ...e.stats, cruise: want, max: want, turn: Math.max(e.stats.turn, 25) });
}

/** Tiêm kích hộ tống tách đội khi người chơi tới gần, khi bị bắn hoặc khi máy bay được hộ tống bị hạ. */
function escortBreaks(g, e) {
  const p = g.player;
  const L = e.lead;
  const gone = !L || L.hp <= 0 || L.gone;
  const near = dist(p.pos, e.pos) < 2600 || (!gone && dist(p.pos, L.pos) < 2800);
  const hurt = e.hitT != null || (!gone && L.hitT != null);
  if (!(gone || near || hurt)) return false;
  e.state = 'attack';
  e.lead = null;
  if (!g.escortBroke) {
    g.escortBroke = true;
    toast(g, 'Tiêm kích hộ tống tách đội, lao vào bạn!', 'bad');
  }
  return true;
}

/** Né núi: nếu phía trước thấp hơn đỉnh địa hình + khoảng an toàn thì kéo lên. */
function terrainSafe(e, want, margin) {
  const ahead = add(e.pos, scale(fwdOf(e), e.speed * 3));
  const top = Math.max(groundHeight(e.pos.x, e.pos.z), groundHeight(ahead.x, ahead.z));
  return e.pos.y < top + margin ? add(norm(want), v3(0, 1.2, 0)) : want;
}

function updateBomber(g, e, dt) {
  const p = g.player;
  const hd = Math.hypot(e.pos.x, e.pos.z);
  if (e.state === 'run') {
    const L = e.lead;
    if (L && L.hp > 0 && !L.gone && L.state === 'run') formationFly(e, L, dt);
    else steerToward(e, terrainSafe(e, v3(-e.pos.x, 0, -e.pos.z), 400), dt);
    for (const km of [2, 1]) {
      if (hd < km * 1000 + BOMBER.bombRange && e.warned < 3 - km) {
        e.warned = 3 - km;
        toast(g, 'Oanh tạc cơ còn {km} km tới căn cứ!', 'bad', { km });
        g.events.push({ type: 'baseWarn' });
      }
    }
    if (hd < BOMBER.bombRange) {
      // Thả bom: căn cứ mất máu, rồi quay đầu rút lui.
      e.state = 'egress';
      hitBase(g, BOMBER.baseDamage, 4, 'Căn cứ trúng bom!');
    }
  } else {
    steerToward(e, terrainSafe(e, v3(e.pos.x, 0, e.pos.z), 400), dt);
    if (hd > ARENA_R + 300) e.gone = true; // đã thoát
  }
  // Xạ thủ đuôi bắn khi người chơi bám phía sau.
  const toP = sub(p.pos, e.pos);
  const d = len(toP);
  const back = scale(fwdOf(e), -1);
  e.gunCd -= dt;
  if (d < 700 && angleBetween(back, toP) < 50 * DEG && e.gunCd <= 0 && !g.over) {
    e.gunCd = 0.15;
    const hit = g.rng() < e.skill.accuracy;
    g.tracers.push({ from: add(e.pos, scale(back, 15)), to: hit ? { ...p.pos } : add(e.pos, scale(norm(toP), 700)), life: 0.09, enemy: true });
    g.events.push({ type: 'enemyGun', pos: { ...e.pos } });
    if (hit) damagePlayer(g, 2);
  }
}

function hitBase(g, dmg, booms, msg) {
  g.base.hp = Math.max(0, g.base.hp - dmg);
  for (let i = 0; i < booms; i++) g.events.push({ type: 'explode', pos: v3(rand(g, -150, 300), 30, rand(g, -400, 400)), big: true });
  g.events.push({ type: 'baseHit' });
  toast(g, '{msg} Còn {hp}%', 'bad', { msg, hp: g.base.hp });
  radio(g, CMD, pick(g, LINES.baseHit), 1);
  if (g.base.hp <= 0) {
    toast(g, 'Căn cứ bị phá huỷ!', 'bad');
    g.overReason = 'base';
    gameOver(g);
  }
}

function updateAwacs(g, e, dt) {
  const p = g.player;
  const d = dist(p.pos, e.pos);
  if (e.state === 'orbit') {
    const rel = v3(e.pos.x - e.center.x, 0, e.pos.z - e.center.z);
    const r = Math.max(1, len(rel));
    const tang = v3(-rel.z / r, 0, rel.x / r);
    const want = add(tang, scale(rel, clamp((AWACS.orbitR - r) / 500, -1, 1) / r));
    want.y = clamp((AWACS.alt - e.pos.y) / 800, -0.3, 0.3);
    steerToward(e, terrainSafe(e, want, 300), dt);
    // Còn sống thì gọi thêm tiêm kích tới.
    e.callT -= dt;
    if (e.callT <= 0) {
      e.callT = AWACS.callEvery;
      if (g.enemies.filter((o) => o.kind === 'fighter').length < 4) {
        spawnEnemy(g, 'fighter');
        toast(g, 'Máy bay cảnh báo sớm gọi thêm tiêm kích!', 'warn');
      }
    }
    if (d < AWACS.spotR * (1 - STEALTH.spot * stealthOf(p, g)) || e.hitT != null) {
      e.state = 'flee';
      toast(g, 'Máy bay cảnh báo sớm phát hiện bạn, đang tháo chạy!', 'warn');
      radio(g, CMD, pick(g, LINES.awacsFlee), 1);
    }
    return;
  }
  // Tháo chạy: quay lưng lại người chơi, hạ thấp dần, chạy hết tốc lực ra khỏi vùng tác chiến.
  const away = v3(e.pos.x - p.pos.x, 0, e.pos.z - p.pos.z);
  const out = v3(e.pos.x, 0, e.pos.z);
  const want = add(norm(away), scale(norm(out), 0.6));
  want.y = e.pos.y > 900 ? -0.12 : 0;
  steerToward(e, terrainSafe(e, want, 300), dt, true, { ...e.stats, cruise: AWACS.flee, max: AWACS.flee });
  if (Math.hypot(e.pos.x, e.pos.z) > ARENA_R + 400) {
    e.gone = true;
    toast(g, 'Máy bay cảnh báo sớm đã thoát!', 'bad');
  }
}

/** Đường biển thoáng cho cụm tàu: không có đảo trong một hành lang dài 2,4 km, rộng ±400 m. */
function findSeaLane(g) {
  for (let i = 0; i < 80; i++) {
    const a = rand(g, 0, Math.PI * 2);
    const r = rand(g, 2400, 3700);
    const pos = v3(Math.sin(a) * r, 0, -Math.cos(a) * r);
    const yaw = wrapAngle(a + Math.PI / 2 + rand(g, -0.6, 0.6) + (g.rng() < 0.5 ? Math.PI : 0));
    const f = forwardOf(yaw, 0);
    const rt = v3(Math.cos(yaw), 0, Math.sin(yaw));
    let ok = true;
    for (let k = -300; k <= 2400 && ok; k += 100) {
      for (const side of [-400, 0, 400]) {
        const q = add(add(pos, scale(f, k)), scale(rt, side));
        if (groundHeight(q.x, q.z) > 0.5 || Math.hypot(q.x, q.z) > ARENA_R - 200) {
          ok = false;
          break;
        }
      }
    }
    if (ok) return { pos, yaw };
  }
  return { pos: v3(0, 0, -(ARENA_R - 900)), yaw: Math.PI / 2 };
}

function spawnCarrierGroup(g, destroyers) {
  const lane = findSeaLane(g);
  const mk = (kind, x, z) => {
    const S = SHIP[kind];
    const pos = slotPos({ pos: lane.pos, yaw: lane.yaw }, { x, y: 0, z });
    pos.y = S.aimY;
    return spawnEnemy(g, kind, { pos, yaw: lane.yaw });
  };
  const carrier = mk('carrier', 0, 0);
  const slots = [[-320, -380], [320, -380], [0, 450]];
  for (let i = 0; i < destroyers; i++) mk('destroyer', ...slots[i % slots.length]);
  return carrier;
}

function updateShip(g, e, dt) {
  const p = g.player;
  // Hải trình: đi thẳng, gặp đảo phía trước hoặc sắp ra khỏi vùng tác chiến thì bẻ lái từ từ.
  const f = forwardOf(e.yaw, 0);
  const ahead = add(e.pos, scale(f, 700));
  if (groundHeight(ahead.x, ahead.z) > 0.5 || Math.hypot(ahead.x, ahead.z) > ARENA_R - 300) e.yaw = wrapAngle(e.yaw + 0.06 * dt);
  e.pos = add(e.pos, scale(f, e.speed * dt));
  e.pitch = 0;
  e.bank = Math.sin(g.t * 0.5 + e.id) * 0.012;
  if (g.over) return;
  const toP = sub(p.pos, e.pos);
  const d = len(toP);
  // Bay sát mặt biển: radar điều khiển hoả lực khó bắt, pháo bắn tản mát, không phóng được tên lửa phòng không.
  const low = p.pos.y < FLAK.low;
  e.flakT -= dt;
  if (d < FLAK.range && e.flakT <= 0) {
    e.flakT = FLAK.rate * (e.kind === 'carrier' ? 1.5 : 1);
    const spread = (low ? 150 : 45) + d * 0.03;
    const at = add(p.pos, scale(fwdOf(p), p.speed * 0.5 * g.rng()));
    const burst = add(at, v3(rand(g, -spread, spread), rand(g, -spread, spread) * 0.6, rand(g, -spread, spread)));
    if (burst.y < 5) burst.y = 5 + g.rng() * 20;
    g.tracers.push({ from: add(e.pos, v3(0, 10, 0)), to: burst, life: 0.08, enemy: true });
    g.events.push({ type: 'flak', pos: burst });
    if (dist(burst, p.pos) < FLAK.blast) damagePlayer(g, FLAK.dmg);
  }
  if (e.kind === 'destroyer') {
    e.missileCd -= dt;
    const inAir = g.missiles.filter((m) => m.enemy).length;
    if (!low && d < 5000 && d > 800 && e.missileCd <= 0 && inAir < 2) {
      e.missileCd = rand(g, 9, 14);
      const dir = norm(add(norm(toP), v3(0, 1.5, 0)));
      g.missiles.push({ id: g.nextId++, enemy: true, pos: add(e.pos, v3(0, 12, 0)), dir, speed: 60, target: p, life: 12, atPlayer: true });
      g.events.push({ type: 'missile', enemy: true });
      toast(g, 'Tên lửa phòng không từ tàu! Bay sát mặt biển để tránh radar', 'bad');
    }
    e.cruiseT -= dt;
    if (e.cruiseT <= 0) {
      e.cruiseT = SHIP.destroyer.cruiseEvery;
      const c = spawnEnemy(g, 'cruise', { pos: add(e.pos, v3(0, 25, 0)), yaw: yawPitchOf(v3(-e.pos.x, 0, -e.pos.z)).yaw, pitch: 0.4 });
      c.speed = 120;
      toast(g, 'Khu trục hạm phóng tên lửa hành trình vào căn cứ!', 'bad');
      g.events.push({ type: 'baseWarn' });
    }
  } else {
    // Tàu sân bay phóng tiêm kích từ đường băng chéo.
    e.launchT -= dt;
    if (e.launchT <= 0) {
      e.launchT = SHIP.carrier.launchEvery;
      if (g.enemies.filter((o) => o.fromCarrier).length < 2 + Math.floor(g.wave / MISSION_CYCLE)) {
        const pos = add(add(e.pos, scale(f, -60)), v3(0, 6, 0));
        const fi = spawnEnemy(g, 'fighter', { pos, yaw: e.yaw, pitch: 0.2, fromCarrier: true, state: 'extend', stateT: 5 });
        fi.speed = fi.stats.cruise * 0.8;
        toast(g, 'Tàu sân bay phóng tiêm kích!', 'warn');
        g.events.push({ type: 'launch', pos: { ...pos } });
      }
    }
  }
}

function updateCruise(g, e, dt) {
  const toB = v3(-e.pos.x, 0, -e.pos.z);
  const hd = len(toB);
  // Bay bám địa hình ở độ cao thấp để khó bị phát hiện.
  const f = norm(toB);
  let top = groundHeight(e.pos.x, e.pos.z);
  for (const k of [200, 400]) top = Math.max(top, groundHeight(e.pos.x + f.x * k, e.pos.z + f.z * k));
  const want = add(f, v3(0, clamp((top + CRUISE.alt - e.pos.y) / 150, -0.5, 0.8), 0));
  e.speed = Math.min(CRUISE.speed, e.speed + 60 * dt);
  steerToward(e, want, dt, false, { ...e.stats, cruise: e.speed, max: e.speed });
  if (hd < 150) {
    e.gone = true;
    g.events.push({ type: 'explode', pos: { ...e.pos }, big: true });
    hitBase(g, CRUISE.baseDamage, 2, 'Tên lửa hành trình đánh trúng căn cứ!');
  }
}

function updateWrecks(g, dt) {
  for (const w of g.wrecks) {
    w.t += dt;
    w.boomT -= dt;
    if (w.t < 6 && w.boomT <= 0) {
      // nổ phụ dọc thân tàu đang chìm
      w.boomT = 0.5 + g.rng() * 0.6;
      const f = forwardOf(w.yaw, 0);
      g.events.push({ type: 'explode', pos: add(w.pos, add(scale(f, rand(g, -0.4, 0.4) * w.len), v3(0, rand(g, 0, 12), 0))), big: g.rng() < 0.5 });
    }
  }
  g.wrecks = g.wrecks.filter((w) => w.t < 16);
}

function updateEnemy(g, e, dt) {
  const p = g.player;
  if (e.kind === 'bomber') return updateBomber(g, e, dt);
  if (e.ship) return updateShip(g, e, dt);
  if (e.kind === 'awacs') return updateAwacs(g, e, dt);
  if (e.kind === 'cruise') return updateCruise(g, e, dt);
  if (e.dash) return updateDash(g, e, dt);
  if (e.ground) return updateGround(g, e, dt);
  if (e.state === 'escort' && !escortBreaks(g, e)) return formationFly(e, e.lead, dt);
  if (e.kind === 'drone') {
    // UAV bay tuần tra giữa các điểm ngẫu nhiên, không tấn công.
    if (!e.waypoint || dist(e.waypoint, e.pos) < 250) {
      const a = rand(g, 0, Math.PI * 2);
      const r = rand(g, 500, ARENA_R - 800);
      e.waypoint = v3(Math.sin(a) * r, rand(g, 400, 1300), -Math.cos(a) * r);
    }
    steerToward(e, terrainSafe(e, sub(e.waypoint, e.pos), 150), dt);
    return;
  }

  // Đang thao diễn: bay theo kịch bản, không bắn.
  if (e.man) {
    stepManeuver(e, dt);
    return;
  }
  const mind = e.mind ?? makePilot(g, e, pickStyle(g, g.wave + (g.mod === 'elite' ? 4 : 0), e.ace));
  // Tên lửa của người chơi lao tới: lăn thùng, Split-S hoặc (át chủ bài) rắn hổ mang. Mỗi quả xét một lần;
  // tay càng giỏi càng hay thao diễn đúng lúc.
  let incoming = null;
  for (const m of g.missiles) {
    if (m.enemy || m.ally || m.target !== e) continue;
    const dm = dist(m.pos, e.pos);
    if (dm < 2500 * (0.5 + 0.5 * mind.skill) && (!incoming || dm < dist(incoming.pos, e.pos))) incoming = m;
    if (m.seenBy || dm > 1300) continue;
    m.seenBy = e.id;
    const r = g.rng();
    const k = mind.skill;
    const id = e.ace ? (r < 0.5 ? 'cobra' : r < 0.8 ? 'roll' : 'split') : r < 0.2 + 0.3 * k ? 'roll' : r < 0.2 + 0.5 * k ? 'split' : null;
    if (id && enemyManeuver(g, e, id)) return;
  }

  // Mục tiêu: thường là người chơi, đôi khi quay sang đồng đội.
  e.retargetT = (e.retargetT ?? 0) - dt;
  if (e.retargetT <= 0 || (e.target && e.target !== p && (e.target.hp <= 0 || e.target.gone))) {
    e.retargetT = rand(g, 8, 14);
    // Có oanh tạc cơ phe ta trên trời: địch ưu tiên lao vào chúng.
    const prey = g.allies.filter((a) => a.kind === 'escortee' && a.hp > 0 && !a.gone);
    const wing = g.allies.filter((a) => a.kind === 'ally');
    e.target = prey.length && g.rng() < 0.6 ? pick(g, prey) : wing.length && g.rng() < 0.35 ? pick(g, wing) : p;
  }
  const T = e.target ?? p;
  const toP = sub(T.pos, e.pos);
  const d = len(toP);
  const v = fwdOf(e);

  // Người lái chỉ biết những gì nó thấy: phía trước mũi, lúc ngoái lại, hoặc khi máy cảnh báo radar kêu.
  const awacs = g.enemies.some((o) => o.kind === 'awacs' && o.hp > 0);
  const rwr = T === p && p.lock.target === e && (p.lock.locked || mind.skill > 0.7);
  const P = perceive(g, e, T, dt, { awacs, rwr, stealth: stealthOf(T, g) });
  const wingmanOn = g.enemies.some((o) => o !== e && o.target === T && o.mind?.mode === 'offense');
  const prevMode = mind.mode;
  const c = pilotFly(g, e, T, P, dt, { wingmanOn, missile: incoming, rwr, arenaR: ARENA_R });
  // Bay xa xong: đôi khi lộn Immelmann để quay đầu tấn công lại.
  if (prevMode === 'extend' && c.mode !== 'extend' && g.rng() < 0.35 && enemyManeuver(g, e, 'immel')) return;
  // Bị bám đuôi ở cự ly gần: đôi khi giảm tốc đột ngột (lá vàng rơi, rắn hổ mang) cho kẻ bám đuôi vượt lên.
  if (c.mode === 'defense' && T === p && d < 900 && g.rng() < (e.ace ? 0.5 : 0.12 * mind.skill) * dt) {
    if (enemyManeuver(g, e, e.ace && g.rng() < 0.55 ? 'cobra' : 'leaf')) return;
  }
  if (c.mode !== prevMode) pilotRadio(g, e, c.mode);
  const throttled = c.throttle < 1;
  fly(e, throttled ? { ...e.stats, cruise: e.stats.cruise * c.throttle } : e.stats, c.x, c.y, c.boost && !throttled, dt);
  e.state = 'attack';
  // Lao xuống biển hay đâm núi (tân binh mải bám theo bạn khi bạn lượn sát đất).
  if (e.pos.y < Math.max(CRASH_Y, groundHeight(e.pos.x, e.pos.z) + 4)) {
    damageEnemy(g, e, e.hp + 1, 'terrain');
    return;
  }
  // Đánh lén: người chơi ở sau đuôi một tên chưa thấy mình.
  if (T === p && !g.saidMan?.sneak && d < 1500 && P && g.t - mind.seenAt > 2 && angleBetween(scale(v, -1), toP) < 50 * DEG) {
    g.saidMan = { ...g.saidMan, sneak: true };
    radio(g, g.allies[0]?.name ?? CMD, pick(g, LINES.sneak), 1);
  }
  // Giao đầu: lướt qua nhau ở cự ly rất gần, ngược chiều.
  if (T === p && d < 160 && dot(v, fwdOf(p)) < -0.6 && g.t > (g.mergeAt ?? -99) + SCENE_GAP.merge) {
    g.mergeAt = g.t;
    g.events.push({ type: 'merge', enemy: e });
  }

  // Pháo: bắn theo loạt ngắn, xác suất trúng theo sai số ngắm, cự ly và việc mục tiêu đang rẽ gắt.
  e.gunCd -= dt;
  if (!e.noGun && e.gunCd <= 0 && !g.over) {
    // Phi công chỉ bắn theo vị trí đã quan sát/ước lượng; mất dấu hoặc trí nhớ cũ thì không được ngắm bằng tọa độ thật.
    const sight = P && !P.lost && P.age < 1.25 ? { ...T, pos: P.pos, vel: P.vel } : null;
    const hitP = sight ? gunTrigger(g, e, sight, dt, e.skill.accuracy) : -1;
    if (hitP >= 0) {
      e.gunCd = 0.12;
      const hit = g.rng() < hitP;
      g.tracers.push({ from: add(e.pos, scale(v, 10)), to: hit ? { ...sight.pos } : add(e.pos, scale(fwdOf(e), 700)), life: 0.09, enemy: true });
      g.events.push({ type: 'enemyGun', pos: { ...e.pos } });
      if (hit) (T === p ? damagePlayer(g, 3) : damageAlly(g, T, 3));
    }
  }
  // Tên lửa (từ đợt 3), mỗi lúc trên trời tối đa 2 quả bám người chơi.
  e.missileCd -= dt;
  const inAir = g.missiles.filter((m) => m.enemy).length;
  const sightTo = P && !P.lost ? sub(P.pos, e.pos) : null;
  const sightD = sightTo ? len(sightTo) : Infinity;
  const ang = sightTo ? angleBetween(fwdOf(e), sightTo) : Infinity;
  // Mục tiêu tàng hình: địch chỉ phóng tên lửa được ở cự ly gần hơn và khoá lâu hơn (F-22 gần nhất, lâu nhất).
  // Máy bay cảnh báo sớm còn sống thì dẫn đường cho địch: tầm phóng xa hơn.
  const sT = stealthOf(T, g);
  const range = 2600 * (1 - STEALTH.launch * sT) * (awacs ? 1.35 : 1);
  const lockNeed = (e.ace ? ENEMY_LOCK.ace : ENEMY_LOCK.normal) * (1 + STEALTH.lock * sT);
  // Khoá radar: phải giữ mục tiêu trong vòng ngắm đủ lâu; người chơi rẽ gắt ra khỏi vòng là mất khoá.
  // Người lái phải đang thấy mục tiêu, và tay giỏi chờ góc bắn tốt (sau đuôi hoặc cự ly gần) mới phóng.
  const tracking = P && !P.lost && P.age < 1.5;
  const canShoot = e.skill.missiles && tracking && sightD < range && e.missileCd <= 0 && inAir < 2 && !g.over && !busyDefending(e);
  if (canShoot && ang < 15 * DEG && sightD > 600) e.lockT = (e.lockT ?? 0) + dt;
  else e.lockT = Math.max(0, (e.lockT ?? 0) - dt * 2);
  if (canShoot && ang < 15 * DEG && sightD > 600 && e.lockT >= lockNeed && goodShot(e, T, P, range)) {
    e.lockT = 0;
    e.missileCd = e.ace ? rand(g, 6, 9) : rand(g, 10, 16);
    if (e.stealth) e.bayUntil = g.t + STEALTH.bay; // địch tàng hình mở khoang: lộ trên radar phe ta
    const dir = fwdOf(e);
    g.missiles.push({ id: g.nextId++, enemy: true, pos: add(e.pos, scale(dir, 8)), dir, speed: e.speed, target: T, life: MISSILE.life, atPlayer: T === p });
    g.events.push({ type: 'missile', enemy: true });
    if (T === p) toast(g, 'Tên lửa địch! Thả mồi nhiệt hoặc rẽ gắt', 'bad');
  }
}

/** Đồng đội bình luận khi địch đổi chiến thuật (mỗi kiểu một lần trong trận). */
function pilotRadio(g, e, mode) {
  const key = mode === 'bracket' ? 'bracket' : mode === 'bugout' ? 'bugout' : null;
  if (!key || g.saidMan?.[key]) return;
  g.saidMan = { ...g.saidMan, [key]: true };
  radio(g, g.allies[0]?.name ?? CMD, pick(g, LINES[key]), 1);
}

// ---------- các đợt tấn công ----------

/**
 * Nhiệm vụ theo đợt, lặp mỗi MISSION_CYCLE đợt:
 * 1–2 không chiến, 3 đánh chặn tổ bay oanh tạc cơ có hộ tống, 4 săn máy bay cảnh báo sớm,
 * 5 át chủ bài, 6 săn cụm tàu sân bay. Mỗi vòng sau đông địch hơn.
 */
export function waveSpec(n) {
  const c = ((n - 1) % MISSION_CYCLE) + 1;
  const round = Math.floor((n - 1) / MISSION_CYCLE);
  const w = { type: 'dogfight', drones: 0, fighters: 0, bombers: 0, escorts: 0, ace: 0, awacs: 0, carrier: 0, destroyers: 0, sams: 0, targets: 0, tanks: 0, arty: 0, escort: null, round };
  if (c === 1) return { ...w, drones: 4, fighters: Math.min(6, round * 2) };
  if (c === 2) return { ...w, drones: 2, fighters: Math.min(6, 1 + round * 2) };
  if (c === 3) return { ...w, type: 'intercept', bombers: 2 + round, escorts: 2 + round };
  // Hộ tống: vòng chẵn B-1B, vòng lẻ B-2.
  if (c === 4) return { ...w, type: 'escort', escort: round % 2 ? 'b2' : 'b1b', fighters: Math.min(6, 2 + round) };
  if (c === 5) return { ...w, type: 'sead', sams: Math.min(5, 2 + round), fighters: Math.min(3, round) };
  if (c === 6) return { ...w, type: 'awacs', awacs: 1, escorts: 2 + round, drones: 1 };
  // Vòng chẵn tấn công mặt đất, vòng lẻ yểm trợ quân ta chống thiết giáp.
  if (c === 7 && round % 2) return { ...w, type: 'cas', tanks: Math.min(8, 4 + round), arty: Math.min(3, 1 + Math.floor(round / 2)), sams: Math.min(2, Math.floor(round / 2)), fighters: Math.min(3, round - 1) };
  if (c === 7) return { ...w, type: 'strike', targets: Math.min(7, 5 + round), sams: Math.min(3, 1 + round), fighters: Math.min(3, round) };
  if (c === 8) return { ...w, type: 'ace', drones: 2, fighters: round, ace: 1 };
  return { ...w, type: 'carrier', carrier: 1, destroyers: Math.min(3, 2 + round), fighters: 1 + round };
}

/** Tổ bay: chiếc dẫn đầu, các chiếc cùng loại bám theo, tiêm kích hộ tống ở hai bên và phía trên. */
function spawnFormation(g, lead, followers, escorts) {
  const BSLOT = [[-90, 0, 110], [90, 0, 110], [0, 0, 220], [-180, 0, 220], [180, 0, 220]];
  for (let i = 0; i < followers; i++) {
    const [x, y, z] = BSLOT[i % BSLOT.length];
    const slot = { x, y, z };
    spawnEnemy(g, lead.kind, { pos: slotPos(lead, slot), yaw: lead.yaw, lead, slot });
  }
  const ESLOT = [[-260, 60, -80], [260, 60, -80], [0, 180, 160], [-380, 120, 200], [380, 120, 200]];
  for (let i = 0; i < escorts; i++) {
    const [x, y, z] = ESLOT[i % ESLOT.length];
    const slot = { x, y, z };
    spawnEnemy(g, 'fighter', { pos: slotPos(lead, slot), yaw: lead.yaw, lead, slot, state: 'escort' });
  }
}

function spawnAce(g, w = {}) {
  const spec = AIRCRAFT[w.aceType] ?? AIRCRAFT[pick(g, ['su57', 'f22', 'su35', 'rafale', 'j20', 'typhoon', 'f15c', 'su27', 'fa18e', 'kf21'])];
  const callsign = w.callsign ?? pick(g, ACE_NAMES);
  const st = spec.stats;
  return spawnEnemy(g, 'fighter', {
    type: spec.id,
    name: `${spec.name} "${callsign}"`,
    callsign,
    ace: true,
    boss: true,
    hp: Math.round(st.hp * 0.6 * ACE.hpK),
    stats: { ...st, turn: st.turn * 1.02 },
    stealth: spec.stealth ?? 0,
    noGun: !!spec.noGun,
    skill: { turn: 1.02, accuracy: 0.5, missiles: true },
    flareChance: ACE.flareChance,
  });
}

/** Đợt thứ n của nhiệm vụ chiến dịch: trường không ghi thì bằng 0 như waveSpec. */
function storyWave(g, n) {
  const base = { type: 'dogfight', drones: 0, fighters: 0, bombers: 0, escorts: 0, ace: 0, awacs: 0, carrier: 0, destroyers: 0, sams: 0, targets: 0, tanks: 0, arty: 0, escort: null, round: 0 };
  return { ...base, ...g.story.m.waves[n - 1] };
}

/**
 * Phân cảnh giới thiệu mục tiêu nhiệm vụ (quay chậm, world.js dựng camera, hud.js chữ): chọn chủ thể theo loại
 * nhiệm vụ - oanh tạc cơ dẫn đầu, máy bay cảnh báo sớm, tàu sân bay, át chủ bài, trạm radar, sở chỉ huy, xe tăng
 * dẫn đầu, oanh tạc cơ phe ta cần hộ tống. Không chiến thường thì không có.
 */
function revealTarget(g, w, ace) {
  if (!g.revealOn) return;
  const find = (k) => g.enemies.find((e) => e.kind === k);
  const R = {
    intercept: () => [find('bomber'), 34, 'TỔ BAY OANH TẠC CƠ ĐỊCH', ['{b} oanh tạc cơ · {e} tiêm kích hộ tống', { b: w.bombers, e: w.escorts }]],
    awacs: () => [find('awacs'), 44, 'MÁY BAY CẢNH BÁO SỚM', ['Hạ nó trước khi nó tháo chạy', {}]],
    carrier: () => [find('carrier'), 260, 'CỤM TÀU SÂN BAY', ['1 tàu sân bay · {d} khu trục hạm', { d: w.destroyers }]],
    ace: () => [ace, 20, 'ÁT CHỦ BÀI "{c}"', ['{plane} · phi công giỏi nhất của địch', { plane: AIRCRAFT[ace?.type]?.name ?? '' }]],
    sead: () => [find('radar'), 30, 'TRẠM RADAR PHÒNG KHÔNG', ['Radar dẫn đường cho {n} bệ tên lửa', { n: w.sams }]],
    strike: () => [find('command'), 50, 'SỞ CHỈ HUY ĐỊCH', ['Cùng kho nhiên liệu và nhà chứa máy bay', {}]],
    cas: () => [find('tank'), 16, 'ĐOÀN THIẾT GIÁP ĐỊCH', ['{t} xe tăng · {a} pháo tự hành', { t: w.tanks, a: w.arty }]],
    escort: () => [g.allies.find((a) => a.kind === 'escortee'), 40, 'HỘ TỐNG {name}', ['Đưa cả hai chiếc tới mục tiêu và về nhà', {}]],
    salvo: () => [find('cruise'), 10, 'MƯA TÊN LỬA HÀNH TRÌNH', ['{s} loạt · mỗi loạt {n} quả, bay sát mặt sóng', { s: w.salvos ?? 3, n: w.per ?? 4 }]],
    dash: () => [g.enemies.find((e) => e.dash), 22, 'BÓNG MA TẦNG CAO', ['Trinh sát tốc độ Mach 2,8 · không đuổi kịp, phải chặn đầu', {}]],
    duel: () => [ace, 20, 'ĐẤU DAO GĂM: "{c}"', ['Không tên lửa · chỉ pháo · một chọi một', {}]],
    convoy: () => [find('truck'), 16, 'ĐOÀN XE TIẾP TẾ ĐỊCH', ['{n} xe đang chạy về cảng', { n: g.enemies.filter((e) => e.convoy).length }]],
  }[w.type]?.();
  if (!R?.[0]) return;
  const [target, size, title, sub] = R;
  const tp = { c: ace?.callsign ?? '', name: ESCORTEES[w.escort]?.name ?? '' };
  g.reveal = { target, size, title: [title, tp], sub, enemy: !target.ally };
  g.events.push({ type: 'reveal', target, size });
}

function updateWaves(g) {
  if (g.over) return;
  while (g.radioQ.length && g.t >= g.radioQ[0].at) {
    const r = g.radioQ.shift();
    radio(g, r.who, r.text, 2);
  }
  if (g.nextWaveAt == null && g.enemies.length === 0 && !opBusy(g)) {
    // Hết địch: thưởng điểm, hồi một phần máu, nạp lại tên lửa. Hộ tống thất bại thì không có thưởng.
    const p = g.player;
    const failed = !!g.op?.failed;
    const bonus = failed ? 0 : 200 * g.wave;
    g.score += bonus;
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3);
    p.missiles = p.maxMissiles;
    g.lowSaid = false;
    if (failed) toast(g, 'Kết thúc đợt {wave}', 'info', { wave: g.wave });
    else toast(g, 'Hoàn thành đợt {wave} +{bonus}', 'good', { wave: g.wave, bonus });
    const extra = bonusFinish(g);
    g.events.push({ type: 'wave_clear', wave: g.wave });
    if (g.story) {
      // ghi lại kết quả nhiệm vụ phụ cho điều kiện sao
      if (g.op?.kind === 'escort') g.story.lost += g.op.lost ?? 0;
      if (g.op?.kind === 'cas') g.story.hold = Math.min(g.story.hold, Math.round(g.op.hold));
      // Hộ tống / giữ đầu cầu thất bại là thua nhiệm vụ; xong đợt cuối là thắng.
      if (failed) {
        g.overReason = 'opFail';
        gameOver(g);
        return;
      }
      if (g.wave >= g.story.m.waves.length) {
        g.story.won = true;
        g.story.time = Math.round(g.t - g.playT);
        g.overReason = 'victory';
        g.over = true;
        g.events.push({ type: 'victory' });
        radio(g, CMD, 'Nhiệm vụ hoàn thành. Về căn cứ thôi.', 3);
        return;
      }
    }
    g.nextWaveAt = g.t + 4;
    // F-35B về căn cứ hạ cánh thẳng đứng sau mỗi nhiệm vụ đánh chặn hoặc hạ át chủ bài (sau khi chọn nâng cấp).
    g.pendingLand = !!g.spec.stovl && g.mission !== 'dogfight';
    // Máy bay khác: cứ LAND_EVERY đợt phải tự hạ cánh về tiếp đạn (đường băng, hoặc tàu sân bay nếu là máy bay hải quân).
    g.pendingTrap = g.landingsOn && !g.spec.stovl && g.wave > 0 && g.wave % LAND_EVERY === 0;
    const options = g.perksOn && g.wave > 0 ? rollPerks(g, extra ? 4 : 3) : [];
    if (options.length) g.choice = { options };
    else afterChoice(g);
  }
  if (g.nextWaveAt != null && g.t >= g.nextWaveAt) {
    g.nextWaveAt = null;
    g.wave += 1;
    // điểm lúc vào đợt: chơi tiếp sau khi thua thì quay về mốc này
    g.waveScore = g.score;
    const w = g.story ? storyWave(g, g.wave) : waveSpec(g.wave);
    g.mission = w.type;
    const more = g.mod === 'swarm' ? 1.5 : 1;
    for (let i = 0; i < Math.round(w.drones * more); i++) spawnEnemy(g, 'drone');
    for (let i = 0; i < Math.round(w.fighters * more); i++) spawnEnemy(g, 'fighter');
    g.escortBroke = false;
    g.op = null;
    g.gunsOnly = false;
    if (w.escort) startEscort(g, w);
    if (w.type === 'salvo') startSalvo(g, w);
    if (w.type === 'dash') startDash(g, w);
    if (w.type === 'holdout') startHoldout(g, w);
    if (w.type === 'duel') startDuel(g, w);
    if (w.type === 'convoy') startConvoy(g, w);
    if (w.type === 'hunt') startHunt(g, w);
    if (w.type === 'sead') startSead(g, w);
    if (w.type === 'strike') startStrike(g, w);
    if (w.type === 'cas') startCas(g, w);
    if (w.bombers) spawnFormation(g, spawnEnemy(g, 'bomber'), w.bombers - 1, w.escorts);
    if (w.awacs) spawnFormation(g, spawnEnemy(g, 'awacs'), 0, w.escorts);
    if (w.carrier) spawnCarrierGroup(g, w.destroyers);
    let ace = null;
    if (w.ace) ace = spawnAce(g, w);
    if (w.type === 'duel') duelAce(g, ace);
    if (w.type === 'intercept') toast(g, 'Đợt {wave} – ĐÁNH CHẶN: tổ bay {bombers} oanh tạc cơ, {escorts} tiêm kích hộ tống đang tới căn cứ!', 'warn', { wave: g.wave, bombers: w.bombers, escorts: w.escorts });
    else if (w.type === 'awacs') toast(g, 'Đợt {wave} – SĂN MÁY BAY CẢNH BÁO SỚM: hạ nó trước khi nó tháo chạy!', 'warn', { wave: g.wave });
    else if (w.type === 'carrier') toast(g, 'Đợt {wave} – SĂN TÀU SÂN BAY: đánh chìm cụm tàu địch. Bay sát mặt biển để tránh pháo!', 'warn', { wave: g.wave });
    else if (w.type === 'ace') toast(g, 'Đợt {wave} – ÁT CHỦ BÀI "{callsign}" xuất hiện!', 'warn', { wave: g.wave, callsign: ace.callsign });
    else if (w.type === 'escort') toast(g, 'Đợt {wave} – HỘ TỐNG: đưa 2 oanh tạc cơ {name} tới mục tiêu và về căn cứ an toàn!', 'warn', { wave: g.wave, name: ESCORTEES[w.escort].name });
    else if (w.type === 'sead') toast(g, 'Đợt {wave} – CHẾ ÁP PHÒNG KHÔNG: phá radar và {n} bệ tên lửa trên đảo địch!', 'warn', { wave: g.wave, n: w.sams });
    else if (w.type === 'strike') toast(g, 'Đợt {wave} – TẤN CÔNG MẶT ĐẤT: phá sở chỉ huy, kho nhiên liệu và nhà chứa máy bay!', 'warn', { wave: g.wave });
    else if (w.type === 'cas') toast(g, 'Đợt {wave} – YỂM TRỢ MẶT ĐẤT: diệt {n} xe tăng và pháo địch trước khi chúng tràn qua đầu cầu quân ta!', 'warn', { wave: g.wave, n: w.tanks });
    else if (w.type === 'salvo') toast(g, 'Đợt {wave} – MƯA TÊN LỬA: {s} loạt tên lửa hành trình nhắm vào căn cứ!', 'warn', { wave: g.wave, s: w.salvos ?? 3 });
    else if (w.type === 'dash') toast(g, 'Đợt {wave} – BÓNG MA TẦNG CAO: hạ máy bay trinh sát trước khi nó thoát!', 'warn', { wave: g.wave });
    else if (w.type === 'holdout') toast(g, 'Đợt {wave} – TRỤ VỮNG {s} GIÂY: giữ trời cho tới khi hết giờ!', 'warn', { wave: g.wave, s: w.hold ?? 90 });
    else if (w.type === 'duel') toast(g, 'Đợt {wave} – ĐẤU DAO GĂM: chỉ dùng pháo!', 'warn', { wave: g.wave });
    else if (w.type === 'convoy') toast(g, 'Đợt {wave} – CHẶN ĐOÀN XE: diệt đoàn xe tiếp tế trước khi tới cảng!', 'warn', { wave: g.wave });
    else if (w.type === 'hunt') toast(g, 'Đợt {wave} – SĂN BỆ PHÓNG: tìm và diệt bệ phóng tên lửa đạn đạo!', 'warn', { wave: g.wave });
    // chiến dịch: thoại theo cốt truyện thay cho câu ngẫu nhiên
    if (w.radio) for (const [who, text, d] of w.radio) g.radioQ.push({ at: g.t + d, who, text });
    else radio(g, CMD, pick(g, LINES[w.type] ?? WAR_LINES[w.type]));
    if (ace && !w.radio) g.aceTauntAt = g.t + 4.5;
    else if (w.type === 'dogfight' || w.type === 'intercept' || w.type === 'awacs' || w.type === 'carrier') toast(g, w.fighters ? 'Đợt {wave}: {fighters} tiêm kích, {drones} UAV' : 'Đợt {wave}: {drones} UAV', 'warn', { wave: g.wave, fighters: w.fighters, drones: w.drones });
    g.events.push({ type: 'wave', wave: g.wave, mission: w.type });
    revealTarget(g, w, ace);
    ensureAllies(g);
    bonusStart(g);
  }
  const b = g.bonus;
  if (b && b.id === 'fast' && !b.done && !b.failed && g.t - b.start > b.limit) bonusFail(g, 'fast');
  if (g.aceTauntAt && g.t >= g.aceTauntAt) {
    g.aceTauntAt = null;
    const ace = g.enemies.find((e) => e.ace);
    if (ace) radio(g, ace.callsign, pick(g, LINES.aceSpawn), 1);
  }
}

// ---------- thử thách phụ ----------

/** Chọn thử thách phụ cho đợt vừa bắt đầu (từ đợt 2, để đợt đầu chỉ làm quen). */
function bonusStart(g) {
  g.bonus = null;
  if (g.wave < 2) return;
  const pool = (BONUS_FOR[g.mission] ?? BONUS_FOR.dogfight).filter((b) => !(g.spec.noGun && (b === 'gun' || b === 'noMissile')));
  const id = pool[Math.floor(g.rng() * pool.length)];
  const B = BONUS[id];
  const foes = g.enemies.filter((e) => !e.ship && e.kind !== 'cruise').length;
  const need = id === 'gun' ? Math.max(1, Math.min(B.need, foes - 1)) : id === 'low' ? Math.min(B.need, Math.max(1, foes)) : B.need;
  const limit = id === 'fast' ? 40 + foes * 9 : 0;
  g.bonus = { id, need, n: 0, done: false, failed: false, start: g.t, limit, text: { k: B.text, p: { n: id === 'fast' ? limit : need } } };
}

/** Thử thách loại đếm: tăng tiến độ (hoặc đặt bằng `value`), đủ thì hoàn thành ngay. */
function bonusCount(g, id, value) {
  const b = g.bonus;
  if (!b || b.id !== id || b.done || b.failed) return;
  b.n = value != null ? Math.max(b.n, value) : b.n + 1;
  if (b.n >= b.need) bonusWin(g);
}

function bonusFail(g, id) {
  const b = g.bonus;
  if (!b || b.id !== id || b.done || b.failed) return;
  b.failed = true;
  toast(g, 'Thử thách phụ thất bại: {text}', 'info', { text: b.text });
}

function bonusWin(g) {
  const b = g.bonus;
  b.done = true;
  g.bonusDone += 1;
  const pts = 150 * g.wave;
  g.score += pts;
  toast(g, g.perksOn ? 'Hoàn thành thử thách phụ +{pts} · thêm 1 thẻ nâng cấp' : 'Hoàn thành thử thách phụ +{pts}', 'good', { pts });
  g.events.push({ type: 'bonus' });
  radio(g, CMD, pick(g, LINES.bonus));
}

/** Hết đợt: thử thách loại "giữ" chưa hỏng thì hoàn thành. Trả về true nếu đợt này hoàn thành thử thách. */
function bonusFinish(g) {
  const b = g.bonus;
  if (!b) return false;
  // nhiệm vụ thất bại (hộ tống mất hết oanh tạc cơ, đầu cầu thất thủ): thử thách "giữ tới hết đợt" không được tính
  if (g.op?.failed) return false;
  if (!b.done && !b.failed && BONUS[b.id].kind === 'keep') bonusWin(g);
  return b.done;
}

// ---------- nâng cấp ----------

const lv = (g, id) => g.perks[id] ?? 0;

/** Ba nâng cấp ngẫu nhiên chưa đạt cấp tối đa (bỏ đồng đội nếu đã đủ). */
export function rollPerks(g, n = 3) {
  const pool = Object.keys(PERKS).filter((id) => lv(g, id) < PERKS[id].max && !(id === 'gun' && g.spec.noGun));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(g.rng() * pool.length), 1)[0]);
  return out;
}

/** Người chơi chọn một nâng cấp (từ main.js). Áp dụng ngay rồi tiếp tục trận. */
export function choosePerk(g, id) {
  if (!g.choice || !g.choice.options.includes(id)) return false;
  g.choice = null;
  g.perks[id] = lv(g, id) + 1;
  const p = g.player;
  const s = g.spec.stats;
  const L = lv(g, id);
  if (id === 'missiles') {
    p.maxMissiles = s.missiles + 2 * L;
    p.missiles = p.maxMissiles;
  } else if (id === 'armor') {
    // Máu tối đa tăng; máu hiện có chỉ cộng thêm đúng phần tăng (không hồi đầy như trước).
    const before = p.maxHp;
    p.maxHp = Math.round(s.hp * (g.mod === 'glass' ? 0.6 : 1) * (1 + PERK_K.armor * L));
    p.hp = Math.min(p.maxHp, p.hp + (p.maxHp - before));
  } else if (id === 'engine') {
    g.pstats = { ...s, max: s.max * (1 + 0.08 * L) };
  } else if (id === 'wingman') ensureAllies(g);
  toast(g, PERKS[id].max > 1 ? 'Nâng cấp: {name} (cấp {L})' : 'Nâng cấp: {name}', 'good', { name: PERKS[id].name, L });
  g.events.push({ type: 'perk', id });
  afterChoice(g);
  return true;
}

/** Sau khi chọn nâng cấp: về căn cứ hạ cánh nếu tới lượt. */
function afterChoice(g) {
  if (g.pendingLand) {
    g.pendingLand = false;
    startCine(g, 'land');
  } else if (g.pendingTrap) {
    g.pendingTrap = false;
    const kind = g.mission === 'carrier' && carrierCapable(g.spec) ? 'carrier' : 'runway';
    // Càng về sau càng khó: gió ngang, giật cơn, lệch hướng lúc bắt đầu.
    const level = kind === 'carrier' ? (g.wave >= 12 ? 3 : 2) : g.wave >= 9 ? 1 : 0;
    startLanding(g, kind, { level, campaign: true });
  }
}

function updatePerkEffects(g, dt) {
  const p = g.player;
  const regen = lv(g, 'regen');
  const R = PERK_K.regen;
  // Hồi chậm và chỉ tới một mức trần: vá tạm giữa trận chứ không thay được vật phẩm sửa chữa hay hồi máu cuối đợt.
  const cap = p.maxHp * R.cap[regen];
  if (regen && g.t - (g.lastHitT ?? -99) > R.delay && p.hp < cap) p.hp = Math.min(cap, p.hp + p.maxHp * R.rate * regen * dt);
}

// ---------- đồng đội ----------

/** Giữ đủ số đồng đội theo cấp nâng cấp; đồng đội bị hạ sẽ được bổ sung ở đợt sau. */
function ensureAllies(g) {
  const want = lv(g, 'wingman');
  const p = g.player;
  const pool = AIRCRAFT_ORDER.filter((id) => !AIRCRAFT[id].stovl);
  for (let i = g.allies.filter((a) => a.kind === 'ally').length; i < want; i++) {
    const name = ALLY_NAMES.find((n) => !g.allies.some((a) => a.name === n)) ?? ALLY_NAMES[0];
    const spec = AIRCRAFT[pick(g, pool)];
    const idx = ALLY_NAMES.indexOf(name);
    // ngang cánh, hơi lệch về trước để camera bám đuôi luôn thấy đồng đội
    const slot = { x: idx ? 60 : -60, y: 6, z: -25 };
    const hp = Math.round(spec.stats.hp * 0.9);
    const a = {
      id: g.nextId++, ally: true, kind: 'ally', type: spec.id, name, pos: slotPos(p, slot), yaw: p.yaw, pitch: 0, bank: 0,
      speed: p.speed, hp, maxHp: hp, stats: { ...spec.stats }, gunCd: 0, missileCd: rand(g, 6, 10), slot, target: null,
    };
    g.allies.push(a);
    radio(g, name, pick(g, LINES.allyJoin));
  }
}

function damageAlly(g, a, amount) {
  if (a.hp <= 0) return;
  a.hp -= amount;
  a.hitT = g.t;
  if (a.hp > 0) return;
  g.events.push({ type: 'explode', pos: { ...a.pos }, big: true });
  toast(g, '{name} bị bắn hạ!', 'bad', { name: a.name });
  if (a.kind === 'escortee') escorteeDown(g, a);
  else radio(g, a.name, pick(g, LINES.allyDown), 1);
}

function updateAlly(g, a, dt) {
  if (a.kind === 'escortee') return updateEscortee(g, a, dt);
  const p = g.player;
  if (!a.target || a.target.hp <= 0 || a.target.gone || !g.enemies.includes(a.target)) {
    // địch gần đồng đội nhất, trong phạm vi 5 km quanh người chơi
    let best = null;
    let bd = Infinity;
    for (const e of g.enemies) {
      if (dist(e.pos, p.pos) > 5000) continue;
      const d = dist(e.pos, a.pos) * (e.ship || e.ground ? 1.6 : 1);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    a.target = best;
  }
  const t = a.target;
  if (!t) {
    formationFly(a, p, dt);
    return;
  }
  const toT = sub(t.pos, a.pos);
  const d = len(toT);
  const v = fwdOf(a);
  let want = t.ship || t.ground ? sub(add(t.pos, v3(0, Math.min(400, d * 0.25), 0)), a.pos) : sub(add(t.pos, scale(fwdOf(t), (t.speed ?? 0) * clamp(d / 700, 0, 1.5))), a.pos);
  if (d < 180 && !t.ship && !t.ground) want = v;
  if (a.pos.y < 200) want = add(norm(want), v3(0, 0.9, 0));
  want = terrainSafe(a, want, 250);
  if (Math.hypot(a.pos.x, a.pos.z) > ARENA_R) want = add(norm(want), norm(v3(-a.pos.x, 0, -a.pos.z)));
  steerToward(a, want, dt, d > 1500);
  const ang = angleBetween(v, toT);
  a.gunCd -= dt;
  if (ang < 5 * DEG && d < 800 && a.gunCd <= 0) {
    a.gunCd = 0.1;
    const hit = g.rng() < 0.45;
    g.tracers.push({ from: add(a.pos, scale(v, 10)), to: hit ? { ...t.pos } : add(a.pos, scale(v, 800)), life: 0.09, enemy: false });
    if (hit) damageEnemy(g, t, 6, 'allyGun');
  }
  a.missileCd -= dt;
  if (ang < 15 * DEG && d > 500 && d < 2800 && a.missileCd <= 0) {
    a.missileCd = rand(g, 10, 15);
    g.missiles.push({ id: g.nextId++, enemy: false, ally: true, pos: add(a.pos, scale(v, 8)), dir: v, speed: a.speed, target: t, life: MISSILE.life });
    g.events.push({ type: 'missile', enemy: false, ally: true });
  }
}

// ---------- vật phẩm ----------

function dropPickup(g, e) {
  let chance = e.ace ? 1 : DROP[e.kind] ?? 0.3;
  if (lv(g, 'magnet')) chance = Math.min(1, chance * 1.5);
  if (g.rng() >= chance) return;
  // máu thấp thì hay rơi đồ sửa chữa hơn
  const p = g.player;
  const w = { ...Object.fromEntries(Object.entries(PICKUPS).map(([k, v]) => [k, v.weight])) };
  if (p.hp < p.maxHp * 0.5) w.repair *= 2;
  if (p.missiles < 2) w.missile *= 2;
  // Không có pháo thì pháo quá tải vô dụng: đổi phần đó sang tên lửa.
  if (g.spec.noGun) {
    w.missile += w.overdrive;
    w.overdrive = 0;
  }
  let r = g.rng() * Object.values(w).reduce((a, b) => a + b, 0);
  let kind = 'repair';
  for (const [k, v] of Object.entries(w)) {
    if ((r -= v) < 0) {
      kind = k;
      break;
    }
  }
  const pos = { ...e.pos };
  pos.y = Math.max(pos.y, groundHeight(pos.x, pos.z) + 80);
  g.pickups.push({ id: g.nextId++, kind, pos, t: 0 });
}

function updatePickups(g, dt) {
  const p = g.player;
  const k = lv(g, 'magnet') ? 3 : 1;
  for (const it of g.pickups) {
    it.t += dt;
    const to = sub(p.pos, it.pos);
    const d = len(to);
    // kiện tiếp tế dù to, dễ thấy: vùng hút rộng hơn để bay lướt qua là nhặt được
    const big = it.supply ? RESUPPLY.pull : 1;
    if (d < PICKUP.pull * k * big) it.pos = add(it.pos, scale(norm(to), Math.min(d, (140 + p.speed) * dt)));
    if (d < PICKUP.r * k * (it.supply ? RESUPPLY.r : 1)) {
      it.t = Infinity;
      if (it.kind === 'repair') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.35);
      else if (it.kind === 'missile') p.missiles = Math.min(p.maxMissiles, p.missiles + (it.supply ? RESUPPLY.n : 2));
      else p.overUntil = g.t + 10;
      toast(g, 'Nhặt: {name}', 'good', { name: it.supply ? 'Tiếp tế +4 tên lửa' : PICKUPS[it.kind].name });
      g.events.push({ type: 'pickup', kind: it.kind });
    }
  }
  g.pickups = g.pickups.filter((it) => it.t < (it.life ?? PICKUP.life));
}

/**
 * Tiếp tế tên lửa: sắp hết tên lửa thì chỉ huy gọi tiếp tế, kiện hàng thả ngay trên đường bay phía trước (vật phẩm
 * vàng, hút về khi tới gần). Không phải ngồi chờ hết đợt hay chỉ trông vào pháo.
 */
function updateResupply(g) {
  const p = g.player;
  if (g.over || g.gunsOnly || !p.maxMissiles || p.missiles > RESUPPLY.low || g.pickups.some((it) => it.supply)) {
    g.supplyAt = null;
    return;
  }
  if (g.supplyAt == null) g.supplyAt = Math.max(g.t + RESUPPLY.delay, (g.supplyLast ?? -1e9) + RESUPPLY.gap);
  if (g.t < g.supplyAt) return;
  const f = fwdOf(p);
  const h = Math.hypot(f.x, f.z) || 1;
  const pos = { x: p.pos.x + (f.x / h) * RESUPPLY.ahead, y: 0, z: p.pos.z + (f.z / h) * RESUPPLY.ahead };
  pos.y = Math.max(p.pos.y, groundHeight(pos.x, pos.z) + 120);
  g.pickups.push({ id: g.nextId++, kind: 'missile', supply: true, life: RESUPPLY.life, pos, t: 0 });
  g.supplyLast = g.t;
  g.supplyAt = null;
  radio(g, CMD, 'Tiếp tế tên lửa đã thả phía trước, theo khói cam và mũi tên vàng mà bay qua để nhặt.', 1);
}

// ---------- bộ đàm ----------

/** Câu bộ đàm hiện thành phụ đề; câu ưu tiên cao không bị câu thường đè. */
function radio(g, who, text, prio = 0) {
  if (g.radio && g.t < g.radio.until && prio < g.radio.prio) return;
  g.radio = { who, text, until: g.t + 3.8, prio, at: g.t };
  g.events.push({ type: 'radio' });
}

// Kiểu HUD theo từng máy bay: đơn vị đo, cách đóng khung số liệu, kiểu tâm ngắm, màu.
//
// Số liệu thật (công khai): tiêm kích Mỹ và châu Âu thuộc NATO hiển thị tốc độ theo knot, độ cao theo feet;
// máy bay Liên Xô / Nga và Trung Quốc dùng km/h và mét; Không quân Thuỵ Điển dùng hệ mét. Pakistan dùng knot, feet.
// F-5E và MiG-21bis có kính ngắm quang học tính lượng đón (vòng tròn chấm sáng phản chiếu trên kính), chưa phải
// HUD điện tử đầy đủ. F-35 không có HUD trên kính: số liệu chiếu trong kính mũ bay (HMDS).

/** Kiểu HUD: units, frame ('box' số trong khung | 'plain' số trần), reticle ('modern' | 'sight'), mach, color. */
export const HUD_STYLES = {
  nato: { units: 'imperial', frame: 'box', reticle: 'modern', mach: true, color: '#7dffb4' },
  eastern: { units: 'metric', frame: 'plain', reticle: 'modern', mach: true, color: '#7dffb4' },
  sightImp: { units: 'imperial', frame: 'plain', reticle: 'sight', mach: false, color: '#ffbf5a' },
  sightMet: { units: 'metric', frame: 'plain', reticle: 'sight', mach: false, color: '#ffbf5a' },
  hmd: { units: 'imperial', frame: 'box', reticle: 'modern', mach: true, color: '#8dffc8', hmd: true },
  sweden: { units: 'metric', frame: 'box', reticle: 'modern', mach: true, color: '#7dffb4' },
};

const BY_PLANE = {
  f5e: 'sightImp', mig21: 'sightMet',
  f16: 'nato', fa18e: 'nato', f15c: 'nato', f14: 'nato', f117: 'nato', f22: 'nato', kf21: 'nato', jf17: 'nato',
  mirage2000: 'nato', rafale: 'nato', typhoon: 'nato',
  f35: 'hmd', f35b: 'hmd',
  gripen: 'sweden',
  su27: 'eastern', mig29: 'eastern', mig31: 'eastern', su34: 'eastern', su47: 'eastern', su30: 'eastern', su35: 'eastern',
  su57: 'eastern', j10c: 'eastern', j20: 'eastern',
};

/** Kiểu HUD của một máy bay (theo id trong aircraft.js); máy bay lạ dùng kiểu NATO. */
export function hudStyle(id) {
  return HUD_STYLES[BY_PLANE[id] ?? 'nato'];
}

const KT = 1.943844; // m/s → knot
const FT = 3.28084; // m → feet

/** Tốc độ (m/s) và độ cao (m) đổi theo đơn vị của kiểu HUD: { spd, spdUnit, alt, altUnit }. */
export function hudUnits(style, speed, alt) {
  if (style.units === 'imperial') {
    return { spd: Math.round(speed * KT), spdUnit: 'kt', alt: Math.round((alt * FT) / 10) * 10, altUnit: 'ft' };
  }
  return { spd: Math.round(speed * 3.6), spdUnit: 'km/h', alt: Math.round(alt), altUnit: 'm' };
}

/** Số Mach gần đúng theo độ cao (khí quyển chuẩn: tốc độ âm thanh giảm ~4 m/s mỗi km tới 11 km). */
export function machOf(speed, alt) {
  const a = 340.3 - Math.min(11, Math.max(0, alt / 1000)) * 4.05;
  return speed / a;
}

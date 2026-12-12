// Sơn vỏ máy bay theo kiểu sơn thật của từng loại (màu xấp xỉ chuẩn FS 595 công khai), tính trong shader
// theo toạ độ của chính máy bay nên không cần UV:
//   - vết ngụy trang mảng lớn, mép sắc (trộn giá trị nhiễu của 3 hình chiếu chứ không trộn màu)
//   - bụng sơn sáng hơn lưng, đường phân cách chạy dọc sườn thân
//   - sơn mờ (không phủ bóng: sơn quân sự gần như không bóng), trừ MiG-21 vỏ nhôm trần; máy bay tàng hình có lớp phủ
//     hơi bóng
//   - phong hoá: mỗi tấm lệch tông, vài tấm sơn dặm mới, vệt bẩn kéo về sau từ đường ghép, mảng bám bẩn, độ nhám
//     loang lổ (vết tay, vết lau) để vệt phản chiếu vỡ ra như sơn thật
//   - chi tiết tấm vỏ, rãnh ghép, đinh tán từ hoạ tiết dùng chung; vệt bẩn dọc thân, muội khói gần miệng phụt
// Không vẽ phù hiệu, cờ hay số hiệu thật.

import * as THREE from '../../vendor/three/three.module.js';
import { panelDetail, panelNormal } from './textures.js';

/** pattern: 0 một màu, 1 hai tông, 2 ba tông, 3 ô vuông số. spine: nửa bề rộng (m) dải sống lưng sẫm. */
export const LIVERY = {
  // F-16: xám trung bình (FS 36270), sống lưng và gốc cánh xám sẫm (FS 36118), bụng xám nhạt (FS 36375)
  f16: { pattern: 0, c: ['#7f868b', '#5a6166'], under: '#a6acb0', spine: 1.1, rough: 0.55 },
  // F-5E: hai tông xám kiểu ngụy trang trên không
  f5e: { pattern: 1, c: ['#8b9298', '#6c747a'], under: '#b4b9bc', scale: 2.2, rough: 0.55 },
  // MiG-21bis: nhôm trần, mỗi tấm một tông
  mig21: { pattern: 0, c: ['#b7bdc2'], under: '#b7bdc2', metal: 0.85, rough: 0.3, panelTone: 1.6 },
  // Su-30MK2: ba tông xanh xám
  su30: { pattern: 2, c: ['#8ea2b2', '#687f92', '#b4c1cb'], under: '#c3ccd2', scale: 2.8, rough: 0.5 },
  // Su-35S: hai tông xanh xám, bụng xanh nhạt
  su35: { pattern: 1, c: ['#91a3b1', '#617587'], under: '#b6c3cc', scale: 3, rough: 0.5 },
  // Rafale: xám xanh sẫm một màu
  rafale: { pattern: 0, c: ['#6d757c'], under: '#7a8288', rough: 0.5 },
  // F-22: hai tông xám sẫm kiểu "ghost", mép mềm; lớp phủ có ánh bạc kim loại dưới nắng, loang nhẹ, đường mép tấm
  // trét vật liệu hấp thụ radar sáng hơn (mảnh hơn F-35)
  f22: { pattern: 1, c: ['#6f767b', '#5d6469'], under: '#6a7075', scale: 3.6, metal: 0.4, rough: 0.48, soft: 1, ram: 0.4, tape: 0.5, weather: 0.3 },
  // V-61 Hải Lưu (giả tưởng): xám titan pha lam, bụng sáng hơn và mép cánh phủ vật liệu hấp thụ sóng.
  hailuu: { pattern: 1, c: ['#707b82', '#505b63'], under: '#899398', scale: 3.6, metal: 0.28, rough: 0.52, soft: 1, ram: 0.8, tape: 0.5, weather: 0.18, accent: '#a4b0b5' },
  // F-35: xám sẫm một màu (FS 36170), lớp phủ hấp thụ radar
  // lớp phủ có hạt kim loại: rất mờ nhưng hơi ánh kim dưới nắng (không bóng kiểu nhựa); băng che mép tấm răng cưa
  f35: { pattern: 0, c: ['#5a6064'], under: '#5f6468', rough: 0.6, metal: 0.3, ram: 1, tape: 1 },
  f35b: { pattern: 0, c: ['#5a6064'], under: '#5f6468', rough: 0.6, metal: 0.3, ram: 1, tape: 1 },
  // Su-57: ngụy trang ô vuông số xanh xám
  su57: { pattern: 3, c: ['#8695a1', '#5d6c78', '#aeb9c2', '#47545f'], under: '#a9b4bd', scale: 3, rough: 0.5 },
  // Gripen C: xám trung bình một màu, sống lưng sẫm hơn
  gripen: { pattern: 0, c: ['#7f878d', '#676e74'], under: '#9aa1a6', spine: 0.7, rough: 0.55 },
  // J-10C: xám nhạt pha xanh, bụng sáng
  j10c: { pattern: 0, c: ['#7c858d'], under: '#a2aab0', rough: 0.55 },
  // MiG-29: hai tông xám
  mig29: { pattern: 1, c: ['#a3acb3', '#7c868e'], under: '#c4cad0', scale: 2.8, rough: 0.5 },
  // MiG-31: xám nhạt hai tông kiểu Không quân Nga
  mig31: { pattern: 1, c: ['#9aa3a9', '#848e95'], under: '#b0b8bd', scale: 4, rough: 0.55, soft: 1 },
  // Mirage 2000-5: xám xanh hai tông ưu thế trên không
  mirage2000: { pattern: 1, c: ['#8693a0', '#717e8b'], under: '#a3adb7', scale: 3, rough: 0.55, soft: 1 },
  // Su-34: xám xanh hai tông kiểu mới, bụng xanh nhạt
  su34: { pattern: 1, c: ['#6d7d8c', '#8a99a6'], under: '#a9b6c0', scale: 4.5, rough: 0.55, soft: 1 },
  // F-117: đen mờ, lớp phủ hấp thụ radar loang mảng, vẽ phẳng từng mặt gãy
  f117: { pattern: 0, c: ['#26292d'], under: '#26292d', rough: 0.55, ram: 1, flat: true },
  // Su-47: xám xanh đậm loang kiểu mẫu thử nghiệm
  su47: { pattern: 1, c: ['#3c4650', '#5a646e'], under: '#4b545d', scale: 3, rough: 0.55, soft: 1 },
  // F-14D: sơn chiến thuật hải quân, lưng xám tối hơn bụng
  f14: { pattern: 0, c: ['#717a82'], under: '#8f989f', rough: 0.55 },
  // F-15C: hai tông xám "Mod Eagle", mép mềm
  f15c: { pattern: 1, c: ['#8b949b', '#6f787f'], under: '#8b949b', scale: 3.4, rough: 0.55, soft: 1 },
  // Typhoon: xám nhạt một màu
  typhoon: { pattern: 0, c: ['#8a9197'], under: '#959ca1', rough: 0.55 },
  // J-20: xám sẫm một màu, lớp phủ hấp thụ radar
  j20: { pattern: 1, c: ['#5d6369', '#4e5459'], under: '#62686e', scale: 3.4, metal: 0.35, rough: 0.5, soft: 1, ram: 0.5, tape: 0.45, weather: 0.35 },
  // Su-27: ba tông xanh da trời kiểu Nga
  su27: { pattern: 2, c: ['#9fb3c6', '#7a93ab', '#c1ced9'], under: '#d0d8de', scale: 2.8, rough: 0.5 },
  // F/A-18E: hai tông xám chiến thuật của hải quân, mép mềm
  fa18e: { pattern: 1, c: ['#8c9399', '#737a80'], under: '#a5abaf', scale: 3.2, rough: 0.55, soft: 1 },
  // JF-17: hai tông xám
  jf17: { pattern: 1, c: ['#8f979c', '#727a80'], under: '#b0b6ba', scale: 2.4, rough: 0.55 },
  // KF-21: xám sẫm một màu
  kf21: { pattern: 0, c: ['#6f777d'], under: '#7d8489', rough: 0.58, coat: 0.15 },
  // Phe địch hư cấu: xám than hai tông, mép đuôi đỏ
  enemy: { pattern: 1, c: ['#4a4f55', '#373c41'], under: '#61666b', scale: 2.6, rough: 0.5, accent: '#8f2621' },
  drone: { pattern: 0, c: ['#bfc3c7'], under: '#c9cdd0', rough: 0.55 },
  // B-2: xám sẫm một màu, lớp phủ hấp thụ radar
  b2: { pattern: 0, c: ['#4a5056'], under: '#4e545a', rough: 0.62, coat: 0.12 },
  // B-1B: xám sẫm một màu (gunship gray)
  b1b: { pattern: 0, c: ['#50565b'], under: '#575d62', rough: 0.55 },
};

const GLSL = /* glsl */ `
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uUnder;
uniform vec3 uAccent;
uniform float uPattern;
uniform float uScale;
uniform float uSoft;
uniform float uSpine;
uniform float uRear;
uniform float uTipY;
uniform float uPanelTone;
uniform float uPanelK;
uniform float uWeather;
uniform float uRam;
uniform float uTape;
float lvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lvNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lvHash(i), lvHash(i + vec2(1.0, 0.0)), f.x), mix(lvHash(i + vec2(0.0, 1.0)), lvHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float lvFbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  for (int k = 0; k < 4; k++) { s += a * lvNoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}
// vết ngụy trang: nhiễu bị bẻ cong (domain warp) cho mép mềm mại tự nhiên
float lvCamo(vec2 q, float off) {
  vec2 w = q + 0.9 * vec2(lvFbm(q * 0.55 + off), lvFbm(q * 0.55 - off + 5.2));
  return lvFbm(w + off);
}
float lvTri(vec3 q, vec3 w, float off) {
  return lvCamo(q.zy, off) * w.x + lvCamo(q.xz, off) * w.y + lvCamo(q.xy, off) * w.z;
}
uniform vec4 uCan;
uniform vec4 uIntk;
uniform vec4 uWalk;
uniform float uMarks;
float lvBox(vec2 q, vec2 b) {
  vec2 d = abs(q) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float lvHash2(vec2 q) { return fract(sin(dot(q, vec2(41.3, 289.1))) * 15731.7); }
// Dòng chữ chỉ dẫn nhỏ (không đọc được, chỉ là vệt chữ): các vạch ngắn xếp hàng trong một khung.
float lvText(vec2 q, vec2 size) {
  if (abs(q.x) > size.x || abs(q.y) > size.y) return 0.0;
  vec2 g = vec2(q.x * 26.0, q.y * 30.0);
  vec2 c = floor(g);
  vec2 f = fract(g);
  float on = step(0.3, lvHash2(c)) * step(0.5, fract(c.y * 0.5));
  return on * step(f.x, 0.62) * step(0.2, f.y) * step(f.y, 0.85);
}
// Ký hiệu chuẩn trên vỏ: mũi tên cứu hộ vàng viền đen cạnh buồng lái, tam giác đỏ nguy hiểm sau miệng hút gió,
// đường viền khu được bước chân trên cánh, dòng chữ chỉ dẫn. Không có phù hiệu hay số hiệu thật.
vec3 lvMarks(vec3 col, vec3 p, vec3 n) {
  if (uMarks < 0.5) return col;
  float side = step(0.6, abs(n.x)) * step(0.0, n.x * sign(p.x));
  vec2 q = vec2(p.z - (uCan.x + 0.25), p.y - (uCan.z - 0.24));
  float bar = lvBox(q + vec2(0.0, 0.07), vec2(0.03, 0.08));
  vec2 h = q - vec2(0.0, 0.03);
  float tri = max(abs(h.x) * 0.89 + h.y * 0.45 - 0.045, -h.y);
  float arrow = min(bar, tri);
  float near = step(abs(abs(p.x) - uCan.w), 0.35);
  col = mix(col, vec3(0.015), side * near * (1.0 - smoothstep(0.0, 0.005, arrow - 0.014)));
  col = mix(col, vec3(0.8, 0.5, 0.03), side * near * (1.0 - smoothstep(0.0, 0.005, arrow)));
  col = mix(col, vec3(0.04), side * near * 0.8 * lvText(q - vec2(0.42, 0.0), vec2(0.2, 0.05)));
  col = mix(col, vec3(0.04), side * near * 0.8 * lvText(q - vec2(0.36, -0.16), vec2(0.14, 0.03)));
  if (uIntk.w > 0.0) {
    vec2 r = vec2(p.z - (uIntk.z + 0.55), p.y - uIntk.y);
    float outer = uIntk.x > 0.1 ? step(0.0, abs(p.x) - uIntk.x) : 1.0;
    float t = max(abs(r.x) * 0.87 - r.y * 0.5, r.y) - 0.07;
    float s2 = side * outer * step(abs(r.y), 0.25);
    col = mix(col, vec3(0.92), s2 * (1.0 - smoothstep(0.0, 0.005, t - 0.02)));
    col = mix(col, vec3(0.6, 0.04, 0.03), s2 * (1.0 - smoothstep(0.0, 0.005, t)));
    col = mix(col, vec3(0.04), s2 * 0.75 * lvText(r - vec2(0.32, 0.0), vec2(0.16, 0.035)));
  }
  if (uWalk.w > -50.0) {
    float ax = abs(p.x);
    vec2 c = vec2(ax - (uWalk.x + 0.75), p.z - (uWalk.y + uWalk.z) * 0.5);
    vec2 hb = vec2(0.55, (uWalk.z - uWalk.y) * 0.28);
    float d = abs(lvBox(c, hb));
    float top = step(0.75, n.y) * step(abs(p.y - uWalk.w), 0.35);
    col = mix(col, col * 0.35, top * (1.0 - smoothstep(0.012, 0.022, d)));
    col = mix(col, vec3(0.05), top * 0.7 * lvText(c - vec2(0.0, -hb.y - 0.12), vec2(0.18, 0.04)));
  }
  return col;
}
// Đường ghép tấm vỏ theo cấu trúc máy bay thật, tính trên một mặt phẳng chiếu: q.x chạy dọc thân (z),
// q.y theo phương còn lại. Các hàng tấm (theo q.y) lệch nhau như gạch xây, đường khung ngang bị bỏ ngẫu nhiên nên
// tấm dài ngắn khác nhau; một số tấm có nắp kiểm tra nhỏ; đinh tán chạy dọc hai bên đường ghép.
// Độ rộng tính bằng mét và khử răng cưa bằng fwidth; nhìn xa (một ô nhỏ hơn vài điểm ảnh) thì mờ dần.
// Trả về (độ sâu rãnh 0..1, đinh tán 0..1, mã ngẫu nhiên của tấm 0..1, vị trí dọc trong tấm 0 mép trước → 1 mép sau).
vec4 lvPanel(vec2 q, vec2 size, float seed) {
  vec2 s = q / size;
  float row = floor(s.y);
  s.x += lvHash(vec2(row, seed)) * 0.73;
  vec2 c = floor(s);
  vec2 f = fract(s);
  vec2 fw = max(fwidth(s), vec2(1e-5));
  vec2 wid = 0.006 / size;
  vec2 e = min(f, 1.0 - f);
  float lRow = 1.0 - smoothstep(wid.y, wid.y + fw.y * 1.5, e.y);
  float keep = step(0.3, lvHash(c + seed));
  float lFrame = keep * (1.0 - smoothstep(wid.x, wid.x + fw.x * 1.5, e.x));
  // nắp kiểm tra: khung chữ nhật nhỏ giữa tấm
  float hatch = step(0.88, lvHash(c * 1.7 + seed + 4.0));
  vec2 hc = (abs(f - 0.5) - vec2(0.2, 0.22)) * size;
  float hd = abs(max(hc.x, hc.y));
  float lHatch = hatch * (1.0 - smoothstep(0.008, 0.008 + max(fw.x * size.x, fw.y * size.y) * 1.5, hd));
  // đinh tán: chấm nhỏ cách 12 cm, lùi 3 cm khỏi đường ghép dọc
  float dRow = e.y * size.y;
  float along = (fract(q.x / 0.12) - 0.5) * 0.12;
  float riv = (1.0 - smoothstep(0.006, 0.011, length(vec2(along, dRow - 0.035))));
  float fade = 1.0 - smoothstep(0.12, 0.35, max(fw.x, fw.y));
  float rivFade = 1.0 - smoothstep(0.02, 0.05, max(fw.x * size.x, fw.y * size.y));
  return vec4(max(max(lRow, lFrame), lHatch * 0.7) * fade, riv * rivFade, lvHash(c * 3.1 + seed * 0.37), f.x);
}
// Băng che mép tấm (máy bay tàng hình kiểu F-35): mỗi nắp, cửa được dán / trét vật liệu hấp thụ radar dọc mép, mép
// ngoài cắt răng cưa để sóng radar không dội về một hướng. Nhìn ngoài đời là các dải sáng hơn, hơi bóng hơn lớp phủ
// chính, viền zic zắc. Cùng lưới tấm với lvPanel; trả về độ phủ 0..1.
float lvTape(vec2 q, vec2 size, float seed) {
  vec2 s = q / size;
  float row = floor(s.y);
  s.x += lvHash(vec2(row, seed)) * 0.73;
  vec2 c = floor(s);
  vec2 f = fract(s);
  vec2 dm = min(f, 1.0 - f) * size;                  // khoảng cách (m) tới mép tấm theo hai phương
  float has = step(0.62, lvHash(c * 2.3 + seed + 1.0)); // chỉ các nắp, cửa (khoảng 1/3 số tấm) có băng
  float keep = step(0.3, lvHash(c + seed));          // đường khung ngang có thật (khớp lvPanel)
  // răng cưa: bề rộng băng dao động 3-8 cm theo hình tam giác, bước 14 cm
  float zx = abs(fract(q.x / 0.14) - 0.5) * 2.0;
  float zy = abs(fract(q.y / 0.14) - 0.5) * 2.0;
  float bRow = 0.03 + 0.05 * zx;
  float bCol = 0.03 + 0.05 * zy;
  float aa = max(fwidth(dm.y), 1e-4) * 1.5;
  float tRow = 1.0 - smoothstep(bRow, bRow + aa, dm.y);
  float tCol = keep * (1.0 - smoothstep(bCol, bCol + aa, dm.x));
  // xa quá (răng cưa nhỏ hơn điểm ảnh) thì mờ dần thành dải mảnh nhạt
  float fade = 1.0 - smoothstep(0.02, 0.08, max(fwidth(q.x), fwidth(q.y)));
  return has * max(tRow, tCol) * mix(0.35, 1.0, fade);
}
float lvTapes(vec3 p, vec3 w) {
  return lvTape(p.zy, vec2(2.1, 0.75), 1.0) * w.x + lvTape(p.zx, vec2(1.8, 1.1), 7.0) * w.y + lvTape(p.yx, vec2(0.7, 0.9), 13.0) * w.z;
}
vec4 lvPanels(vec3 p, vec3 w) {
  return lvPanel(p.zy, vec2(2.1, 0.75), 1.0) * w.x + lvPanel(p.zx, vec2(1.8, 1.1), 7.0) * w.y + lvPanel(p.yx, vec2(0.7, 0.9), 13.0) * w.z;
}
vec3 liveryColor(vec3 p, vec3 n, vec3 w) {
  vec3 q = p / uScale;
  float e = mix(0.012, 0.05, uSoft);
  vec3 col = uC0;
  if (uPattern > 0.5 && uPattern < 1.5) {
    col = mix(uC0, uC1, smoothstep(0.5 - e, 0.5 + e, lvTri(q, w, 0.0)));
  } else if (uPattern > 1.5 && uPattern < 2.5) {
    col = mix(uC0, uC1, smoothstep(0.47 - e, 0.47 + e, lvTri(q, w, 0.0)));
    col = mix(col, uC2, smoothstep(0.56 - e, 0.56 + e, lvTri(q, w, 9.0)));
  } else if (uPattern > 2.5) {
    // ô số ~uScale/12 (25 cm): mảng loang lớn lượng tử hoá thành ô, mép mảng răng cưa lởm chởm như mẫu sơn số thật
    vec3 c = (floor(q * 12.0) + 0.5) / 12.0;
    float jit = (lvHash(c.xy * 37.0 + c.z * 11.0) - 0.5) * 0.09;
    float a = lvTri(c, w, 0.0) + jit;
    float b = lvTri(c, w, 4.0) + jit * 0.8;
    col = a < 0.43 ? uC1 : (a > 0.6 ? uC2 : uC0);
    if (b > 0.62) col = uC3;
  }
  if (uSpine > 0.0) col = mix(col, uC1, smoothstep(uSpine, uSpine * 0.5, abs(p.x)) * smoothstep(0.25, 0.7, n.y));
  // bụng sáng màu, đường phân cách dọc sườn; đuôi đứng phía trên không đổi
  float under = smoothstep(0.0, -0.22, n.y) * (1.0 - smoothstep(0.3, 0.8, p.y));
  col = mix(col, uUnder, under);
  if (uTipY > 0.0 && p.y > uTipY && abs(n.x) > 0.25) col = uAccent;
  // vệt bẩn dọc thân theo luồng gió, muội khói phía đuôi
  col *= 0.95 + 0.08 * lvNoise(vec2(p.x * 3.0, p.z * 0.25) + 11.0);
  float soot = smoothstep(uRear - 3.0, uRear + 0.2, p.z);
  col *= 1.0 - soot * (0.3 + 0.3 * lvNoise(vec2(p.x * 6.0 + p.y * 6.0, p.z * 0.5)));
  return lvMarks(col, p, n);
}`;

const TILE = 5;
const cache = new Map();

/**
 * Vật liệu sơn cho một máy bay. key riêng cho từng loại (và phe) vì muội khói, mép đuôi đỏ phụ thuộc kích thước.
 * opts: rear (z bắt đầu miệng phụt), tipY (độ cao bắt đầu sơn mép đuôi, 0 = không),
 * own: vật liệu riêng không dùng chung (máy bay ta: góc cánh lái uCtl khác nhau từng chiếc).
 */
export function liveryMaterial(key, liv, { rear = 99, tipY = 0, marks = null, own = false } = {}) {
  if (!own && cache.has(key)) return cache.get(key);
  const col = (h) => new THREE.Color(h ?? liv.c[0]);
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', map: panelDetail(), normalMap: panelNormal(), normalScale: new THREE.Vector2(0.14, 0.14),
    // sơn quân sự mờ: nhám hơn giá trị trong bảng một chút, không phủ bóng (trừ lớp phủ tàng hình)
    metalness: liv.metal ?? 0.04, roughness: Math.min(0.9, (liv.rough ?? 0.55) + (liv.metal > 0.5 ? 0 : 0.12)),
    clearcoat: liv.coat ?? 0, clearcoatRoughness: 0.4, envMapIntensity: 1.0, vertexColors: true,
    // máy bay mặt gãy (F-117): mỗi tam giác một pháp tuyến, cạnh giữa các mặt hiện rõ
    flatShading: !!liv.flat,
  });
  const U = {
    uC0: { value: col(liv.c[0]) }, uC1: { value: col(liv.c[1]) }, uC2: { value: col(liv.c[2]) }, uC3: { value: col(liv.c[3]) },
    uUnder: { value: col(liv.under) }, uAccent: { value: col(liv.accent ?? '#000') },
    uPattern: { value: liv.pattern ?? 0 }, uScale: { value: liv.scale ?? 3 }, uSoft: { value: liv.soft ?? 0 },
    uSpine: { value: liv.spine ?? 0 }, uRear: { value: rear }, uTipY: { value: liv.accent ? tipY : 0 },
    uPanelTone: { value: liv.panelTone ?? 1 },
    // lớp phủ hấp thụ radar (máy bay tàng hình) che bớt đường ghép tấm
    uPanelK: { value: liv.coat || liv.ram ? 0.45 : 1 }, uRam: { value: liv.ram ?? 0 }, uTape: { value: liv.tape ?? 0 }, uTile: { value: 1 / TILE },
    // mức phong hoá: vỏ kim loại trần và lớp phủ tàng hình được bảo dưỡng kỹ thì nhẹ hơn
    uWeather: { value: liv.weather ?? (liv.metal > 0.5 ? 0.5 : liv.coat ? 0.6 : liv.ram ? 0.8 : 1) },
    uMarks: { value: marks ? 1 : 0 },
    // góc cánh lái (rad): x cánh liệng, y lái độ cao, z bánh lái đứng; xem controlSurfaces() ở models.js
    uCtl: { value: new THREE.Vector3() },
    uCan: { value: new THREE.Vector4(...(marks?.can ?? [0, 0, 0, 0])) },
    uIntk: { value: new THREE.Vector4(...(marks?.intk ?? [0, 0, 0, -1])) },
    uWalk: { value: new THREE.Vector4(...(marks?.walk ?? [0, 0, 0, -99])) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 ctl;\nuniform vec3 uCtl;\nvarying vec3 vTriPos;\nvarying vec3 vTriN;\nvarying vec3 vAx;\nvarying vec3 vAy;\nvarying vec3 vAz;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  // bẻ phần sau bản lề (góc nhỏ: dời theo tang góc)
  transformed.y -= ctl.w * (ctl.x * uCtl.x + ctl.y * uCtl.y);
  transformed.x += ctl.w * ctl.z * uCtl.z;
  vTriPos = position;
  vTriN = normal;
  vAx = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
  vAy = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));
  vAz = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTile;\nvarying vec3 vTriPos;\nvarying vec3 vTriN;\nvarying vec3 vAx;\nvarying vec3 vAy;\nvarying vec3 vAz;\n${GLSL}`)
      .replace('#include <map_fragment>', `
  vec3 triN = normalize(vTriN);
  vec3 triW = pow(abs(triN), vec3(4.0));
  triW /= dot(triW, vec3(1.0));
  vec2 uvX = vTriPos.zy * uTile;
  vec2 uvY = vTriPos.xz * uTile;
  vec2 uvZ = vTriPos.xy * uTile;
  vec4 lvDet = texture2D(map, uvX) * triW.x + texture2D(map, uvY) * triW.y + texture2D(map, uvZ) * triW.z;
  // độ lệch tông giữa các tấm vỏ (kênh xanh lá), rãnh ghép và đinh tán (kênh đỏ)
  vec4 lvPg = lvPanels(vTriPos, triW);
  // mỗi tấm lệch tông nhẹ; tấm có mã > 0,85 là tấm sơn dặm (đậm hoặc nhạt hơn rõ)
  float lvPatch = step(0.85, lvPg.z);
  float lvTone = 1.0 + (lvDet.g - 0.5) * 0.12 * uPanelTone + (lvPg.z - 0.5) * 0.045 * uWeather
    + lvPatch * (fract(lvPg.z * 7.31) - 0.45) * 0.16 * uWeather;
  float lvGroove = mix(1.0, lvDet.r, 0.25) * (1.0 - 0.28 * uPanelK * lvPg.x) * (1.0 + 0.08 * uPanelK * lvPg.y);
  // vệt bẩn kéo về sau (+z) từ mép trước mỗi tấm theo luồng gió, sọc mảnh theo phương ngang
  float lvSn = lvNoise(vec2((vTriPos.x + vTriPos.y) * 16.0, vTriPos.z * 0.7));
  float lvStreak = exp(-lvPg.w * 3.5) * smoothstep(0.4, 0.85, lvSn) * (1.0 - lvPatch);
  // mảng bám bẩn lớn (dầu, khói, bụi đường băng), nhiều hơn ở bụng
  float lvGrime = smoothstep(0.5, 0.85, lvFbm(vTriPos.xz * 0.45 + vTriPos.y * 0.3 + 3.7)) * (0.7 + 0.5 * smoothstep(0.2, -0.6, triN.y));
  vec3 lvDirt = mix(vec3(1.0), vec3(0.8, 0.77, 0.72), clamp(lvStreak * 0.55 + lvGrime * 0.45, 0.0, 1.0) * uWeather);
  diffuseColor.rgb *= liveryColor(vTriPos, triN, triW) * lvGroove * lvTone * lvDirt;
  // lớp phủ hấp thụ radar (F-35): mờ, loang từng mảng đậm nhạt vì mỗi lần sửa dùng mẻ vật liệu khác nhau
  // hai thang loang: mảng lớn (mẻ sơn khác nhau) và vết dặm nhỏ
  float lvRam = uRam * (lvFbm(vTriPos.zx * 0.35 + vTriPos.y * 0.2 + 21.0) - 0.5 + (lvFbm(vTriPos.zx * 1.6 + vTriPos.y * 1.1 + 5.0) - 0.5) * 0.4);
  float lvRamP = uRam * (lvPg.z - 0.5);
  float lvTp = uTape > 0.0 ? lvTapes(vTriPos, triW) * uTape : 0.0;
  diffuseColor.rgb *= (1.0 + lvRam * 1.45 + lvRamP * 0.3) * (1.0 + lvTp * 0.32);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  // độ nhám loang lổ: vết tay, vết lau, chỗ mòn; bẩn thì nhám hơn, tấm sơn dặm mới thì mịn hơn
  float lvSmudge = lvFbm(vec2(vTriPos.x * 1.7 + vTriPos.y * 2.3, vTriPos.z * 1.9) + 9.0) - 0.5;
  roughnessFactor = clamp(roughnessFactor + (1.0 - lvDet.r) * 0.15 + lvPg.x * 0.25 * uPanelK - lvPg.y * 0.1 * uPanelK + (lvDet.g - 0.5) * 0.1
    + (lvSmudge * 0.28 + lvGrime * 0.1 + lvStreak * 0.06 - lvPatch * 0.1) * uWeather
    + lvRam * 1.0 - lvRamP * 0.16 - lvTp * 0.3, 0.05, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
  {
    vec3 tX = texture2D(normalMap, uvX).xyz * 2.0 - 1.0;
    vec3 tY = texture2D(normalMap, uvY).xyz * 2.0 - 1.0;
    vec3 tZ = texture2D(normalMap, uvZ).xyz * 2.0 - 1.0;
    tX.xy *= normalScale; tY.xy *= normalScale; tZ.xy *= normalScale;
    tX = vec3(tX.xy + triN.zy, triN.x);
    tY = vec3(tY.xy + triN.xz, triN.y);
    tZ = vec3(tZ.xy + triN.xy, triN.z);
    vec3 nObj = normalize(tX.zyx * triW.x + tY.xzy * triW.y + tZ.xyz * triW.z);
    normal = normalize(mat3(vAx, vAy, vAz) * nObj) * faceDirection;
  }`);
  };
  m.customProgramCacheKey = () => 'livery';
  m.userData.ctl = U.uCtl.value; // world.js ghi góc cánh lái vào đây
  if (!own) cache.set(key, m);
  return m;
}

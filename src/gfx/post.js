// Hậu kỳ: vẽ cảnh vào bộ đệm HDR, tách vùng sáng, làm mờ 3 cấp (bloom), rồi ghép lại với
// tone mapping ACES, chỉnh bão hoà, vignette, chuyển sRGB và dither chống sọc màu.

import * as THREE from '../../vendor/three/three.module.js';

const quadVert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const brightFrag = /* glsl */ `
uniform sampler2D tIn;
uniform float uThreshold;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  // lấy 4 điểm để giảm nhấp nháy của chấm sáng nhỏ khi thu nhỏ một nửa
  vec3 c = texture2D(tIn, vUv + uTexel * vec2(-0.5, -0.5)).rgb + texture2D(tIn, vUv + uTexel * vec2(0.5, -0.5)).rgb
         + texture2D(tIn, vUv + uTexel * vec2(-0.5, 0.5)).rgb + texture2D(tIn, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float knee = uThreshold * 0.5;
  float soft = clamp(l - uThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float w = max(soft, l - uThreshold) / max(l, 1e-4);
  gl_FragColor = vec4(min(c * w, vec3(30.0)), 1.0);
}`;

const blurFrag = /* glsl */ `
uniform sampler2D tIn;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  // Gauss 9 điểm gói vào 5 lần lấy mẫu nhờ lọc tuyến tính
  vec3 c = texture2D(tIn, vUv).rgb * 0.2270270270;
  c += texture2D(tIn, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tIn, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(tIn, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(tIn, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

// Tia nắng xuyên mây (god rays): từ mỗi điểm đi dần về phía mặt trời, cộng các điểm trời rất sáng
// (mây, đảo, máy bay che thì tối) rồi giảm dần theo khoảng cách. Vẽ ở 1/4 độ phân giải.
const raysFrag = /* glsl */ `
uniform sampler2D tIn;
uniform vec2 uSun;
uniform float uThreshold;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  const int N = 36;
  vec2 d = (uSun - vUv) / float(N) * 0.95;
  vec2 uv = vUv + d * hash(gl_FragCoord.xy);
  float decay = 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < N; i++) {
    vec3 c = texture2D(tIn, uv).rgb;
    float l = max(c.r, max(c.g, c.b));
    acc += c * smoothstep(uThreshold, uThreshold * 2.5, l) * decay;
    decay *= 0.955;
    uv += d;
  }
  gl_FragColor = vec4(acc / float(N), 1.0);
}`;

const copyFrag = /* glsl */ `
uniform sampler2D tIn;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(tIn, vUv).rgb, 1.0); }`;

const compFrag = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tB0;
uniform sampler2D tB1;
uniform sampler2D tB2;
uniform float uBloom;
uniform float uExposure;
uniform float uSat;
uniform float uVig;
uniform float uTime;
uniform vec2 uTexel;
uniform float uFxaa;
uniform vec2 uSun;
uniform float uSunOn;
uniform vec3 uSunCol;
uniform float uAspect;
uniform sampler2D tRays;
uniform float uRays;
uniform float uSharp;
uniform float uSpeed;
uniform vec3 uLift;
uniform vec3 uGain;
// sóng nhiệt sau ống phụt: đoạn từ miệng phụt (A) tới cuối luồng nóng (B) trên màn hình, bề rộng ở miệng, độ mạnh
uniform vec2 uHazeA;
uniform vec2 uHazeB;
uniform vec2 uHazeA2;
uniform vec2 uHazeB2;
uniform float uHazeN;
uniform float uHazeW;
uniform float uHazeK;
uniform sampler2D tDepth;
uniform float uHazeD;
// xung áp suất lúc bật đốt sau: tâm (màn hình 0..1), bán kính và bề dày (theo chiều cao màn hình), độ mạnh, cự ly tâm
uniform vec4 uRing;
// Độ sâu trường ảnh cho phân cảnh điện ảnh: độ mạnh 0..1, khoảng lấy nét (m). Chỉ làm nhoè phần XA hơn chủ thể
// (nền biển, đảo, mây), như ống tele khẩu lớn; chủ thể và vật gần giữ nét.
uniform float uDof;
uniform float uFocus;
uniform float uRingW;
uniform float uRingD;
uniform float uNear;
uniform float uFar;
varying vec2 vUv;

float lumT(vec3 c) { c = c / (1.0 + c); return dot(c, vec3(0.299, 0.587, 0.114)); }
// FXAA: làm mịn mép răng cưa theo hướng cạnh, áp lên ảnh HDR (độ sáng tính sau khi nén).
vec3 fxaa(vec2 uv) {
  vec3 m = texture2D(tScene, uv).rgb;
  vec3 nw = texture2D(tScene, uv + vec2(-1.0, -1.0) * uTexel).rgb;
  vec3 ne = texture2D(tScene, uv + vec2(1.0, -1.0) * uTexel).rgb;
  vec3 sw = texture2D(tScene, uv + vec2(-1.0, 1.0) * uTexel).rgb;
  vec3 se = texture2D(tScene, uv + vec2(1.0, 1.0) * uTexel).rgb;
  float lM = lumT(m), lNW = lumT(nw), lNE = lumT(ne), lSW = lumT(sw), lSE = lumT(se);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture2D(tScene, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tScene, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tScene, uv - dir * 0.5).rgb + texture2D(tScene, uv + dir * 0.5).rgb);
  float lB = lumT(b);
  return (lB < lMin || lB > lMax) ? a : b;
}
vec3 ghost(vec2 uv, vec2 p, float r, vec3 col) {
  float d = length((uv - p) * vec2(uAspect, 1.0));
  return col * smoothstep(r, r * 0.8, d) * (0.45 + 0.55 * smoothstep(r * 0.3, r, d));
}

vec3 ppFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 ppAces(vec3 color) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  color = IN * (color / 0.6);
  color = ppFit(color);
  return clamp(OUT * color, 0.0, 1.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// Làm nét thích ứng (kiểu CAS): kéo điểm giữa xa khỏi trung bình 4 điểm quanh, yếu đi ở vùng đã nhiều tương phản,
// kẹp trong khoảng min/max lân cận để không sinh viền sáng.
vec3 sharpen(vec3 c, vec2 uv) {
  vec3 a = texture2D(tScene, uv + vec2(0.0, -uTexel.y)).rgb;
  vec3 b = texture2D(tScene, uv + vec2(-uTexel.x, 0.0)).rgb;
  vec3 d = texture2D(tScene, uv + vec2(uTexel.x, 0.0)).rgb;
  vec3 e = texture2D(tScene, uv + vec2(0.0, uTexel.y)).rgb;
  vec3 mn = min(c, min(min(a, b), min(d, e)));
  vec3 mx = max(c, max(max(a, b), max(d, e)));
  float lmn = lumT(mn), lmx = lumT(mx);
  float amp = clamp(min(lmn, 1.0 - lmx) / max(lmx, 1e-3), 0.0, 1.0);
  vec3 s = c + (c * 4.0 - (a + b + d + e)) * 0.25 * uSharp * sqrt(amp) * 2.0;
  return clamp(s, mn, mx);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Khoảng cách tới camera của điểm ảnh (từ bộ đệm độ sâu phối cảnh).
float sceneDist(vec2 uv) {
  float z = texture2D(tDepth, uv).x * 2.0 - 1.0;
  return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear));
}
// Chỉ thứ nằm sau luồng khí nóng mới bị khúc xạ: điểm ảnh gần hơn miệng phụt (thân, cánh đuôi của chính máy bay)
// giữ nguyên, kể cả khi điểm lấy mẫu lệch rơi vào máy bay (tránh kéo màu thân ra nền).
float hazeMask(vec2 uv) {
  // cả chiếc máy bay (cánh, đuôi nằm trước miệng phụt tới ~20 m, tức xa camera hơn) đều được loại ra
  return smoothstep(uHazeD + 22.0, uHazeD + 40.0, sceneDist(uv));
}
// Nhiễu giá trị kèm đạo hàm giải tích (nội suy bậc 5 nên đạo hàm liên tục, không lộ lưới ô).
float hash2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 dnoise(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash2(i), b = hash2(i + vec2(1.0, 0.0)), c = hash2(i + vec2(0.0, 1.0)), d = hash2(i + vec2(1.0, 1.0));
  float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
// Một luồng khí nóng sau một miệng phụt, mô phỏng khúc xạ thật: không khí nóng loãng hơn nên chiết suất thấp hơn,
// tia sáng bị bẻ theo GRADIENT của trường nhiệt độ rối (không phải dịch ngẫu nhiên) -> gợn kiểu thấu kính, nét mảnh.
// Trường nhiệt: 4 lớp xoáy, mỗi lớp xoay một góc (giấu lưới), trôi theo luồng, lớp nhỏ trôi nhanh hơn; cả trường còn
// bị uốn bởi một lớp xoáy lớn biến đổi theo thời gian nên xoáy sôi, đổi hình liên tục chứ không trượt như ảnh cuộn.
// Luồng loe dần, nguội dần; xoáy to dần theo quãng đường. Trả về độ lệch lấy mẫu; shim = nhiệt độ (sáng/tối rất nhẹ).
vec2 plume(vec2 uv, vec2 A, vec2 B, inout float shim) {
  vec2 asp = vec2(uAspect, 1.0);
  vec2 d = (B - A) * asp;
  float L = max(length(d), 1e-3);
  vec2 dir = d / L;
  vec2 p = (uv - A) * asp;
  float along = dot(p, dir);
  float t = clamp(along / L, 0.0, 1.0);
  float w = uHazeW * (1.2 + t * 4.0);
  float side = dot(p, vec2(-dir.y, dir.x));
  // lõi nóng hơn mép; đoạn đầu sát miệng phụt mạnh nhất rồi nguội theo hàm mũ
  float m = exp(-side * side / (w * w)) * exp(-t * 1.2) * smoothstep(-uHazeW, uHazeW * 0.5, along);
  if (m < 0.015) return vec2(0.0);
  float s = max(uHazeW, 0.003);
  // toạ độ theo luồng (đơn vị = bề rộng miệng phụt), kéo dài theo hướng phụt; xoáy càng xa càng to
  vec2 q = vec2(along, side) / s / (1.0 + t * 2.5) * vec2(0.65, 1.0);
  // thời gian quấn vòng (nhiễu ngẫu nhiên nên lúc quấn không thấy gì) để toạ độ không lớn tới mức mất độ chính xác
  float tm = mod(uTime, 600.0);
  float flow = tm * (1.0 - 0.45 * t);
  // uốn miền: xoáy lớn tự biến đổi -> các xoáy nhỏ sôi, méo, sinh và tan
  vec2 wq = q * 0.35;
  q += vec2(dnoise(wq + vec2(-tm * 2.6, tm * 0.8)).x, dnoise(wq + vec2(7.1 - tm * 2.6, 3.3 - tm * 0.9)).x) * 1.1 - 0.55;
  vec2 g = vec2(0.0);
  float T = 0.0;
  mat2 R = mat2(1.0, 0.0, 0.0, 1.0);
  const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);
  float f = 1.7;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    // biên độ đạo hàm giảm chậm theo lớp: vẫn thấy rõ gợn mảnh như sợi tóc của không khí nóng
    float wgt = 1.0 - fi * 0.18;
    vec3 nd = dnoise(R * (q * f - vec2(flow * (9.0 + fi * 7.0), 0.0)) + fi * 13.7);
    T += (nd.x - 0.5) * wgt / f;
    g += (nd.yz * R) * wgt;
    R = R * ROT;
    f *= 2.05;
  }
  vec2 off = (dir * g.x + vec2(-dir.y, dir.x) * g.y) * s * 0.28 * m * uHazeK;
  // Khí nóng thật chỉ bẻ ảnh vài điểm ảnh. Camera ở sát (cảnh mở màn, góc ngắm cận) thì miệng phụt chiếm cả mảng màn
  // hình, độ lệch tỉ lệ theo bề rộng đó lấy mẫu tận đèn hàng hải, lửa phụt cách xa -> đốm xanh đỏ lấm tấm. Chặn trên.
  float ol = length(off);
  float cap = 0.0032 * uHazeK;
  if (ol > cap) off *= cap / ol;
  shim -= T * m * uHazeK * 0.04;
  return off / asp;
}

void main() {
  vec2 hz = vec2(0.0);
  float shim = 0.0;
  if (uHazeK > 0.001) {
    hz = plume(vUv, uHazeA, uHazeB, shim);
    if (uHazeN > 1.5) hz += plume(vUv, uHazeA2, uHazeB2, shim);
  }
  if (uRing.w > 0.00005) {
    vec2 dr = (vUv - uRing.xy) * vec2(uAspect, 1.0);
    float r = length(dr);
    float x = (r - uRing.z) / uRingW;
    if (abs(x) < 3.0 && r > 1e-4) {
      // mặt trước bị nén (chiết suất cao hơn) đẩy ảnh ra ngoài, vùng loãng phía sau kéo vào: đạo hàm của hình chuông
      float prof = -x * exp(-x * x) * 1.6;
      // chỉ cảnh ở xa hơn máy bay bị méo (giống luồng khí nóng): thân, cánh của chính máy bay giữ nguyên
      float m = smoothstep(uRingD + 22.0, uRingD + 40.0, sceneDist(vUv));
      hz += (dr / r) * prof * uRing.w * m / vec2(uAspect, 1.0);
      shim += prof * uRing.w * m * 6.0;
    }
  }
  vec3 c;
  bool hazed = false;
  if (dot(hz, hz) > 1e-12) {
    float hm = hazeMask(vUv);
    hz *= hm * hazeMask(vUv + hz);
    // không khí gần như không tán sắc nên không tách màu; hai mẫu lệch khác nhau trộn lại làm nền hơi mờ, run run
    // như mắt thấy qua khí nóng (gợn đổi nhanh hơn một khung hình)
    c = texture2D(tScene, vUv + hz).rgb * 0.75 + texture2D(tScene, vUv + hz * 1.3).rgb * 0.25;
    c *= 1.0 + shim * hm;
    hazed = dot(hz, hz) > 1e-12;
  } else c = uFxaa > 0.5 ? fxaa(vUv) : texture2D(tScene, vUv).rgb;
  // Không làm nét vùng khí nóng: bộ làm nét so điểm ảnh đã bị khúc xạ với các điểm quanh nó CHƯA khúc xạ, chênh lệch
  // bị khuếch đại thành đốm nhiễu tím / xanh lốm đốm sau ống phụt.
  if (uSharp > 0.001 && !hazed) c = sharpen(c, vUv);
  if (uDof > 0.001) {
    float coc = smoothstep(uFocus * 1.25, uFocus * 3.5, sceneDist(vUv)) * uDof;
    if (coc > 0.02) {
      // đĩa 16 mẫu xoắn ốc góc vàng; mẫu rơi vào chủ thể (gần hơn) không được kéo vào nền -> viền chủ thể sạch
      vec3 acc = c;
      float wsum = 1.0;
      float R = coc * 0.011;
      for (int i = 0; i < 16; i++) {
        float fi = float(i) + 0.5;
        float a = fi * 2.39996;
        vec2 o = vec2(cos(a), sin(a)) * sqrt(fi / 16.0) * R * vec2(1.0 / uAspect, 1.0);
        float w = step(uFocus * 1.15, sceneDist(vUv + o));
        acc += texture2D(tScene, vUv + o).rgb * w;
        wsum += w;
      }
      c = acc / wsum;
    }
  }
  // Tăng tốc: nhoè hướng tâm ở mép màn hình, lệch màu nhẹ (cảm giác tốc độ).
  if (uSpeed > 0.01) {
    vec2 dir = (vUv - 0.5);
    float edge = smoothstep(0.12, 0.5, length(dir * vec2(uAspect, 1.0)) / uAspect * 1.2);
    // giữa màn hình không nhoè: bỏ qua 6 lần lấy mẫu (kết quả như nhau)
    if (edge * uSpeed > 0.002) {
      vec3 acc = c;
      for (int i = 1; i <= 6; i++) acc += texture2D(tScene, vUv - dir * float(i) * 0.012 * uSpeed).rgb;
      c = mix(c, acc / 7.0, edge * uSpeed);
    }
  }
  // Lệch màu ống kính rất nhẹ ở góc màn hình.
  vec2 cq = vUv - 0.5;
  float ca = dot(cq, cq) * 0.012;
  // độ lệch dưới 1/4 điểm ảnh (gần hết vùng giữa màn hình) thì không thấy được: bỏ qua 2 lần lấy mẫu
  if (length(cq * ca / uTexel) > 0.25) {
    c.r = mix(c.r, texture2D(tScene, vUv - cq * ca).r, 0.6);
    c.b = mix(c.b, texture2D(tScene, vUv + cq * ca).b, 0.6);
  }
  if (uRays > 0.001) c += texture2D(tRays, vUv).rgb * uRays;
  vec3 b = texture2D(tB0, vUv).rgb * 0.45 + texture2D(tB1, vUv).rgb * 0.7 + texture2D(tB2, vUv).rgb * 1.0;
  c += b * uBloom;
  // loá ống kính: chỉ khi mặt trời lộ ra (đo độ sáng bloom tại vị trí mặt trời, bị mây/đảo che thì tắt)
  if (uSunOn > 0.001) {
    float vis = clamp(dot(texture2D(tB2, uSun).rgb, vec3(0.333)) * 0.5, 0.0, 1.0) * uSunOn;
    vec2 toC = vec2(0.5) - uSun;
    vec3 fl = ghost(vUv, uSun + toC * 0.45, 0.035, vec3(1.0, 0.8, 0.5) * 0.3)
            + ghost(vUv, uSun + toC * 0.75, 0.018, vec3(0.6, 0.9, 1.0) * 0.4)
            + ghost(vUv, uSun + toC * 1.25, 0.07, vec3(0.5, 0.7, 1.0) * 0.12)
            + ghost(vUv, uSun + toC * 1.55, 0.028, vec3(1.0, 0.6, 0.9) * 0.22)
            + ghost(vUv, uSun + toC * 2.1, 0.13, vec3(0.6, 1.0, 0.7) * 0.07);
    vec2 q = (vUv - uSun) * vec2(uAspect, 1.0);
    float dq = length(q);
    fl += vec3(0.9, 0.7, 1.0) * exp(-pow((dq - 0.3) / 0.018, 2.0)) * 0.05;
    fl += vec3(0.8, 0.85, 1.0) * exp(-abs(q.y) * 90.0) * exp(-abs(q.x) * 2.2) * 0.35;
    c += fl * vis * uSunCol;
  }
  c = ppAces(c * uExposure);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, uSat), 0.0);
  // Chỉnh màu kiểu phim: vùng tối hơi ngả màu "lift", vùng sáng nhân "gain" (theo thời điểm trong ngày).
  c = c * uGain + uLift * (1.0 - c);
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVig * dot(q, q) * 1.5;
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export function createPost(renderer) {
  const gl = renderer.getContext();
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0;

  const rt = (w, h, depth = false, samples = 0) =>
    new THREE.WebGLRenderTarget(w, h, {
      type, depthBuffer: depth, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      // cảnh chính giữ độ sâu thành hoạ tiết: sóng nhiệt chỉ làm méo phần nằm sau luồng khí nóng
      // (chỉ thêm khoá khi cần: three báo lỗi nếu truyền depthTexture: undefined)
      ...(depth ? { depthTexture: new THREE.DepthTexture(w, h) } : {}),
    });
  let samples = 0;
  let sceneRT = rt(4, 4, true);
  const levels = [0, 1, 2].map(() => ({ a: rt(4, 4), b: rt(4, 4) }));
  const raysRT = rt(4, 4);
  const raysTmp = rt(4, 4);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const qscene = new THREE.Scene();
  qscene.add(quad);
  const shader = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const bright = shader(brightFrag, { tIn: { value: null }, uThreshold: { value: hdr ? 1.1 : 0.85 }, uTexel: { value: new THREE.Vector2() } });
  const blur = shader(blurFrag, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
  const copy = shader(copyFrag, { tIn: { value: null } });
  const rays = shader(raysFrag, { tIn: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uThreshold: { value: hdr ? 1.6 : 0.9 } });
  const comp = shader(compFrag, {
    tScene: { value: null },
    tB0: { value: levels[0].a.texture },
    tB1: { value: levels[1].a.texture },
    tB2: { value: levels[2].a.texture },
    uBloom: { value: 0.4 },
    uExposure: { value: 1 },
    uSat: { value: 1.12 },
    uVig: { value: 0.55 },
    uTime: { value: 0 },
    uTexel: { value: new THREE.Vector2(1, 1) },
    uFxaa: { value: 1 },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uSunOn: { value: 0 },
    uSunCol: { value: new THREE.Color(1, 1, 1) },
    uAspect: { value: 1 },
    tRays: { value: raysRT.texture },
    uRays: { value: 0 },
    uSharp: { value: 0.35 },
    uSpeed: { value: 0 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(1, 1, 1) },
    uHazeA: { value: new THREE.Vector2() },
    uHazeB: { value: new THREE.Vector2() },
    uHazeA2: { value: new THREE.Vector2() },
    uHazeB2: { value: new THREE.Vector2() },
    uHazeN: { value: 1 },
    uHazeW: { value: 0.01 },
    uHazeK: { value: 0 },
    tDepth: { value: null },
    uHazeD: { value: 0 },
    uRing: { value: new THREE.Vector4() },
    uDof: { value: 0 },
    uFocus: { value: 100 },
    uRingW: { value: 0.01 },
    uRingD: { value: 0 },
    uNear: { value: 0.5 },
    uFar: { value: 20000 },
  });
  let raysOn = false;

  function pass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(qscene, camera);
  }

  let W = 4;
  let H = 4;
  function setSize(w, h) {
    W = Math.max(4, Math.round(w));
    H = Math.max(4, Math.round(h));
    sceneRT.setSize(W, H);
    comp.uniforms.uTexel.value.set(1 / W, 1 / H);
    comp.uniforms.uAspect.value = W / H;
    levels.forEach((l, i) => {
      const d = 2 ** (i + 1);
      l.a.setSize(Math.max(2, Math.round(W / d)), Math.max(2, Math.round(H / d)));
      l.b.setSize(l.a.width, l.a.height);
    });
    raysRT.setSize(Math.max(2, Math.round(W / 4)), Math.max(2, Math.round(H / 4)));
    raysTmp.setSize(raysRT.width, raysRT.height);
  }

  function setMSAA(on) {
    const want = on ? Math.min(4, maxSamples) : 0;
    if (want === samples) return;
    samples = want;
    comp.uniforms.uFxaa.value = want ? 0 : 1;
    sceneRT.depthTexture?.dispose();
    sceneRT.dispose();
    sceneRT = rt(W, H, true, samples);
  }

  function blurLevel(l) {
    blur.uniforms.tIn.value = l.a.texture;
    blur.uniforms.uDir.value.set(1 / l.a.width, 0);
    pass(blur, l.b);
    blur.uniforms.tIn.value = l.b.texture;
    blur.uniforms.uDir.value.set(0, 1 / l.a.height);
    pass(blur, l.a);
  }

  /** overlay: { scene, camera } vẽ đè sau khi xoá độ sâu (buồng lái), vẫn đi qua bloom và tone mapping. */
  function render(scene, cam, time, overlay) {
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, cam);
    if (overlay) drawOverlay(renderer, overlay);
    bright.uniforms.tIn.value = sceneRT.texture;
    bright.uniforms.uTexel.value.set(1 / W, 1 / H);
    pass(bright, levels[0].a);
    blurLevel(levels[0]);
    for (let i = 1; i < levels.length; i++) {
      copy.uniforms.tIn.value = levels[i - 1].a.texture;
      pass(copy, levels[i].a);
      blurLevel(levels[i]);
    }
    // tia nắng: chỉ khi bật và mặt trời ở trong hoặc gần khung hình
    const sunOn = comp.uniforms.uSunOn.value;
    if (raysOn && sunOn > 0.02) {
      rays.uniforms.tIn.value = sceneRT.texture;
      rays.uniforms.uSun.value.copy(comp.uniforms.uSun.value);
      pass(rays, raysRT);
      // làm mờ hai chiều để hết hạt nhiễu do lấy mẫu lệch ngẫu nhiên
      blur.uniforms.tIn.value = raysRT.texture;
      blur.uniforms.uDir.value.set(1.5 / raysRT.width, 0);
      pass(blur, raysTmp);
      blur.uniforms.tIn.value = raysTmp.texture;
      blur.uniforms.uDir.value.set(0, 1.5 / raysRT.height);
      pass(blur, raysRT);
      comp.uniforms.uRays.value = 0.45 * sunOn;
    } else comp.uniforms.uRays.value = 0;
    comp.uniforms.tScene.value = sceneRT.texture;
    comp.uniforms.tDepth.value = sceneRT.depthTexture;
    comp.uniforms.uNear.value = cam.near;
    comp.uniforms.uFar.value = cam.far;
    comp.uniforms.uTime.value = time;
    pass(comp, null);
  }

  return {
    render,
    /** khung đệm vẽ cảnh (HDR): biên dịch sẵn shader phải nhắm đúng đích này, vì đích khác cho biến thể shader khác */
    get sceneTarget() { return sceneRT; },
    setSize,
    setMSAA,
    hdr,
    set exposure(v) { comp.uniforms.uExposure.value = v; },
    set bloom(v) { comp.uniforms.uBloom.value = v; },
    /** Tia nắng xuyên mây (tốn thêm một lượt 1/4 độ phân giải). */
    set rays(on) { raysOn = on; },
    /** Độ làm nét 0..1. */
    set sharp(v) { comp.uniforms.uSharp.value = v; },
    /** Nhoè tốc độ 0..1 (khi tăng tốc). */
    set speed(v) { comp.uniforms.uSpeed.value = v; },
    /** Độ sâu trường ảnh (phân cảnh điện ảnh): độ mạnh 0..1 và khoảng lấy nét (m). */
    setDof(k, focus) {
      comp.uniforms.uDof.value = k;
      comp.uniforms.uFocus.value = focus;
    },
    /** Chỉnh màu: lift (màu vùng tối), gain (nhân vùng sáng). */
    setGrade(lift, gain) {
      comp.uniforms.uLift.value.set(...lift);
      comp.uniforms.uGain.value.set(...gain);
    },
    /**
     * Sóng nhiệt: miệng phụt (ax, ay) và cuối luồng (bx, by) trên màn hình (0..1), bề rộng ở miệng (theo chiều cao
     * màn hình), độ mạnh, khoảng cách từ camera tới miệng phụt (m; gần hơn thế thì không méo).
     */
    setHaze(ax, ay, bx, by, w, k, d = 0, second = null) {
      comp.uniforms.uHazeD.value = d;
      // luồng thứ hai (máy bay hai động cơ): [ax, ay, bx, by]
      comp.uniforms.uHazeN.value = second ? 2 : 1;
      if (second) {
        comp.uniforms.uHazeA2.value.set(second[0], second[1]);
        comp.uniforms.uHazeB2.value.set(second[2], second[3]);
      }
      const u = comp.uniforms;
      u.uHazeA.value.set(ax, ay);
      u.uHazeB.value.set(bx, by);
      u.uHazeW.value = w;
      u.uHazeK.value = k;
    },
    /** Xung áp suất lúc bật đốt sau: tâm (0..1), bán kính, bề dày (theo chiều cao màn hình), độ mạnh, cự ly tâm (m). */
    setRing(x, y, r, w, k, d = 0) {
      comp.uniforms.uRing.value.set(x, y, r, k);
      comp.uniforms.uRingW.value = w;
      comp.uniforms.uRingD.value = d;
    },
    /** Vị trí mặt trời trên màn hình (0..1), độ hiện (0 = ngoài màn hình) và màu nắng. */
    setSun(x, y, on, color) {
      comp.uniforms.uSun.value.set(x, y);
      comp.uniforms.uSunOn.value = on;
      comp.uniforms.uSunCol.value.copy(color);
    },
  };
}

/** Vẽ một cảnh lên đè khung hình hiện tại: giữ màu, xoá độ sâu. */
export function drawOverlay(renderer, { scene, camera }) {
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  renderer.clearDepth();
  renderer.render(scene, camera);
  renderer.autoClear = auto;
}

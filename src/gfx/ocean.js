// Mặt biển bằng shader: ba lớp sóng trượt, phản chiếu trời theo góc nhìn (Fresnel), mặt trời lấp lánh,
// nước nông màu ngọc quanh đảo, sương xa khớp với sương của cảnh.

import * as THREE from '../../vendor/three/three.module.js';
import { oceanNormal } from './textures.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from './clouds.js';
import { noiseTexture } from './terrain.js';

const MAX_ISLANDS = 12;

const vert = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const frag = /* glsl */ `
uniform sampler2D uNormal;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec4 uIslands[${MAX_ISLANDS}];
uniform sampler2D uNoise;
varying vec3 vWorld;
${CLOUD_SHADOW_GLSL}

vec3 wave(vec2 uv) {
  vec3 t = texture2D(uNormal, uv).xyz * 2.0 - 1.0;
  return vec3(t.x, t.z, t.y); // pháp tuyến hoạ tiết (z hướng lên) đổi sang thế giới (y hướng lên)
}

void main() {
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  vec2 p = vWorld.xz;

  // bốn lớp xoay lệch nhau để không lộ sọc theo một hướng. Mỗi lớp mờ dần khi một điểm ảnh phủ quá nhiều
  // bước sóng của lớp đó (đo bằng fwidth): hết sọc và lấm tấm ở xa hay khi nhìn là là mặt biển.
  vec2 p2 = mat2(0.80, 0.60, -0.60, 0.80) * p;
  vec2 p3 = mat2(0.34, -0.94, 0.94, 0.34) * p;
  vec2 p4 = mat2(-0.71, 0.70, -0.70, -0.71) * p;
  float fw = length(fwidth(p));
  float w1 = 1.0 - smoothstep(0.04, 0.3, fw / 260.0);
  float w2 = 1.0 - smoothstep(0.04, 0.3, fw / 95.0);
  float w3 = 1.0 - smoothstep(0.04, 0.3, fw / 33.0);
  float w4 = 1.0 - smoothstep(0.04, 0.3, fw / 9.0);
  // Chống lặp vân: uốn toạ độ mỗi lớp theo nhiễu tần thấp (vệt sóng cong, không còn hàng thẳng lặp lại)
  // và cho biên độ từng lớp mạnh yếu theo vùng.
  vec2 warp = vec2(texture2D(uNoise, p / 1300.0).r, texture2D(uNoise, p / 1300.0 + vec2(0.37, 0.61)).r) - 0.5;
#ifdef LITE
  // bản nhẹ cho điện thoại (mức Tiết kiệm): lớp uốn thứ hai và biên độ theo vùng suy ra từ lớp uốn chính,
  // bớt 4 lần đọc hoạ tiết trên mỗi điểm ảnh của cả mặt biển
  vec2 warp2 = vec2(warp.y, -warp.x) * 0.8;
  float a3 = 0.9 + warp.x * 0.9;
  float a4 = 0.9 - warp.y * 1.1;
#else
  vec2 warp2 = vec2(texture2D(uNoise, p / 420.0 + vec2(0.13, 0.29)).r, texture2D(uNoise, p / 420.0 + vec2(0.71, 0.05)).r) - 0.5;
  float a3 = mix(0.45, 1.35, texture2D(uNoise, p / 610.0 + vec2(0.5, 0.2)).r);
  float a4 = mix(0.35, 1.45, texture2D(uNoise, p / 230.0 + vec2(0.1, 0.8)).r);
#endif
  vec3 n = wave(p / 260.0 + warp * 0.35 + vec2(uTime * 0.008, uTime * 0.005)) * w1
         + wave(p2 / 95.0 + warp * 0.8 + warp2 * 0.25 + vec2(-uTime * 0.011, uTime * 0.014)) * 0.8 * w2
         + wave(p3 / 33.0 + warp * 1.6 + warp2 * 0.7 + vec2(uTime * 0.019, -uTime * 0.016)) * 0.55 * w3 * a3
         + wave(p4 / 9.0 + warp2 * 2.2 + vec2(-uTime * 0.03, -uTime * 0.025)) * 0.3 * w4 * a4;
  float detail = clamp(w1 * 0.4 + w2 * 0.35 + w3 * 0.25, 0.08, 1.0);
  // Vùng gió mạnh/yếu trôi chậm trên mặt biển: sóng lăn tăn nhiều ít khác nhau, phá vẻ đều đặn.
  float gust = texture2D(uNoise, p / 5200.0 + vec2(uTime * 0.0012, uTime * 0.0007)).r;
#ifdef LITE
  gust = smoothstep(0.25, 0.75, gust * 0.7 + (warp.x + 0.5) * 0.3);
#else
  gust = smoothstep(0.25, 0.75, gust * 0.7 + texture2D(uNoise, p / 1700.0 - vec2(uTime * 0.002, 0.0)).r * 0.3);
#endif
  n.xz *= mix(0.55, 1.35, gust);
  // các lớp mờ hết (rất xa) thì mặt biển phẳng, không chia cho 0
  n.y = max(n.y, 0.6 * (w1 + w2 * 0.8 + w3 * 0.55 + w4 * 0.3) + 1.0);
  n.xz *= 0.9;
  n = normalize(n);

  // nước nông quanh đảo
  float shallow = 0.0;
  for (int i = 0; i < ${MAX_ISLANDS}; i++) {
    vec4 isl = uIslands[i];
    if (isl.z <= 0.0) continue;
    float d = length(p - isl.xy) - isl.z;
    shallow = max(shallow, 1.0 - smoothstep(-isl.z * 0.25, isl.z * 0.3 + 40.0, d));
  }

  float ndv = max(dot(n, V), 0.0);
  float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
  vec3 R = reflect(-V, n);
  R.y = abs(R.y);
  float rs = max(dot(R, uSunDir), 0.0);
  vec3 sky = mix(uHorizon * (1.0 + 0.3 * pow(rs, 3.0)), uTop, pow(R.y, 0.45));
  sky += uSunColor * pow(rs, 40.0) * 0.6;

  float sunUp = clamp(uSunDir.y * 2.0, 0.25, 1.0);
  float cs = cloudShadow(vWorld);
  sunUp *= 1.0 - cs * 0.55;
  vec3 body = mix(uDeep, uShallow, shallow * 0.85) * sunUp;
  // ánh sáng tán xạ dưới mặt nước ở sườn sóng
  body += uShallow * 0.06 * max(n.y - 0.9, 0.0) * 10.0 * sunUp;
  vec3 col = mix(body, sky, fres * (1.0 - shallow * 0.35));

  // Sóng bạc đầu: đốm bọt trắng trôi theo gió ở vùng gió mạnh, mờ dần khi ở xa (khỏi lấm tấm).
  // Toạ độ kéo dài theo hướng gió (trục x của p2): bọt thành vệt dài, không thành đốm tròn.
  float fN = texture2D(uNoise, vec2(p2.x / 120.0, p2.y / 42.0) + warp2 * 0.5 + vec2(uTime * 0.006, -uTime * 0.004)).r;
  float fN2 = texture2D(uNoise, vec2(p2.x / 30.0, p2.y / 9.0) + vec2(-uTime * 0.02, uTime * 0.015)).r;
  // Hai lớp nhiễu độc lập nhân nhau: chỉ chỗ cả hai cùng cao mới có bọt, nên đốm nhỏ và thưa.
  float foam = smoothstep(0.56, 0.74, fN) * smoothstep(0.5, 0.85, fN2) * w4;
  foam *= smoothstep(0.45, 0.95, gust) * (1.0 - shallow);
  col = mix(col, vec3(0.92, 0.95, 0.97) * (0.55 + 0.45 * sunUp) * (1.0 - cs * 0.4), foam * 0.5);
  // Viền bọt sóng vỗ bờ: một dải trắng mảnh dao động theo thời gian ngay ngoài mép cát.
  float shoreBand = smoothstep(0.86, 0.93, shallow) * (1.0 - smoothstep(0.96, 1.0, shallow));
  float surf = 0.5 + 0.5 * sin(shallow * 60.0 - uTime * 1.6 + fN * 6.0);
  col = mix(col, vec3(0.95, 0.97, 0.98) * (0.6 + 0.4 * sunUp), shoreBand * smoothstep(0.55, 0.9, surf) * 0.55 * w3);

  // lấp lánh mặt trời (rất sáng để bloom bắt); xa thì nhoè thành vệt sáng rộng thay vì lấm tấm
  float sharpK = mix(60.0, 900.0, detail);
  float spec = pow(rs, sharpK) * mix(6.0, 60.0, detail) + pow(rs, 120.0) * 1.2;
  col += uSunColor * spec * (1.0 - cs);


  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, fogF);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createOcean(U, islands) {
  const list = islands.slice(0, MAX_ISLANDS).map((i) => new THREE.Vector4(i.x, i.z, i.r, 0));
  while (list.length < MAX_ISLANDS) list.push(new THREE.Vector4(0, 0, 0, 0));
  const uniforms = {
    ...U,
    uNormal: { value: oceanNormal() },
    uDeep: { value: new THREE.Color('#0b3b5e') },
    uShallow: { value: new THREE.Color('#2fc0c0') },
    uIslands: { value: list },
    uNoise: { value: noiseTexture() },
    ...CLOUD_SHADOW,
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, fog: false });
  const SIZE = 40000;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE, 1, 1), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return {
    mesh,
    /** Đổi bản đồ: vùng nước nông quanh các đảo mới. */
    setIslands(islands) {
      for (let i = 0; i < MAX_ISLANDS; i++) {
        const it = islands[i];
        list[i].set(it?.x ?? 0, it?.z ?? 0, it?.r ?? 0, 0);
      }
    },
    /** Bản nhẹ cho điện thoại (mức Tiết kiệm trở xuống): bớt lần đọc hoạ tiết, nhìn gần như cũ. */
    setLite(on) {
      if (!!mat.defines.LITE === on) return;
      if (on) mat.defines.LITE = 1;
      else delete mat.defines.LITE;
      mat.needsUpdate = true;
    },
    setColors(deep, shallow) {

      uniforms.uDeep.value.set(deep);
      uniforms.uShallow.value.set(shallow);
    },
    follow(cam) {
      mesh.position.set(cam.x, 0, cam.z);
    },
  };
}

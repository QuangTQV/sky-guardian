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

void main() {
  vec3 c = uFxaa > 0.5 ? fxaa(vUv) : texture2D(tScene, vUv).rgb;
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
    new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: depth, samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  let samples = 0;
  let sceneRT = rt(4, 4, true);
  const levels = [0, 1, 2].map(() => ({ a: rt(4, 4), b: rt(4, 4) }));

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
  });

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
  }

  function setMSAA(on) {
    const want = on ? Math.min(4, maxSamples) : 0;
    if (want === samples) return;
    samples = want;
    comp.uniforms.uFxaa.value = want ? 0 : 1;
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
    comp.uniforms.tScene.value = sceneRT.texture;
    comp.uniforms.uTime.value = time;
    pass(comp, null);
  }

  return {
    render,
    setSize,
    setMSAA,
    hdr,
    set exposure(v) { comp.uniforms.uExposure.value = v; },
    set bloom(v) { comp.uniforms.uBloom.value = v; },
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

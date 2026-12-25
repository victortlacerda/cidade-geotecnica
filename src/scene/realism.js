import * as THREE from 'three';
import { LOTS } from '../config.js';

// ---------------------------------------------------------------------------
// Camada de realismo: tudo que é visual e vale para a cidade inteira fica aqui.
//  1) detalhe de superfície procedural (cor, rugosidade e relevo) aplicado aos materiais existentes, sem arquivos de imagem;
//  2) ajuste de material por cor (pintura de máquina, aço, borracha, vidro);
//  3) céu e luz ambiente (o mesmo céu aparece no fundo e nos reflexos);
//  4) imagem final: oclusão de ambiente, brilho das luzes, tons e vinheta.
// ---------------------------------------------------------------------------
const lerp = (a, b, t) => a + (b - a) * t;
export const uTime = { value: 0 }, uGlow = { value: 0 }, uWet = { value: 0 };
export const uRefl = { value: null }, uReflOn = { value: 0 }, uReflM = { value: new THREE.Matrix4() };

// ---------- texturas de ruído que se repetem sem emenda (geradas uma vez)
function rand(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function toTexture(h, extra, N, strength) {
  // R, G: inclinação do relevo; B: altura; A: canal extra
  const d = new Uint8Array(N * N * 4), at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, c = (v) => Math.max(0, Math.min(255, Math.round(v)));
    d[i] = c(127.5 + (at(x + 1, y) - at(x - 1, y)) * strength); d[i + 1] = c(127.5 + (at(x, y + 1) - at(x, y - 1)) * strength);
    d[i + 2] = c(at(x, y) * 255); d[i + 3] = c(extra[y * N + x] * 255);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function fbmTexture(N = 256) {
  const h = new Float32Array(N * N), e = new Float32Array(N * N), R = rand(11); let amp = 0.5, tot = 0;
  for (let f = 4; f <= 128; f *= 2) {
    const g = Float32Array.from({ length: f * f }, R), k = f / N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x * k, v = y * k, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const G = (p, q) => g[(q % f) * f + (p % f)];
      h[y * N + x] += amp * lerp(lerp(G(i, j), G(i + 1, j), a), lerp(G(i, j + 1), G(i + 1, j + 1), a), b);
    }
    tot += amp; amp *= 0.55;
  }
  let lo = 9, hi = -9; for (let i = 0; i < h.length; i++) { h[i] /= tot; lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  for (let i = 0; i < h.length; i++) { h[i] = (h[i] - lo) / (hi - lo); e[i] = R(); }
  return toTexture(h, e, N, 620);
}
function cellTexture(N = 256, C = 14) {
  const R = rand(29), px = Float32Array.from({ length: C * C }, R), py = Float32Array.from({ length: C * C }, R), id = Float32Array.from({ length: C * C }, R);
  const h = new Float32Array(N * N), e = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * C, v = (y / N) * C, i = Math.floor(u), j = Math.floor(v); let f1 = 9, f2 = 9, c = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = ((j + b + C) % C) * C + ((i + a + C) % C), d = Math.hypot(i + a + px[k] - u, j + b + py[k] - v);
      if (d < f1) { f2 = f1; f1 = d; c = id[k]; } else if (d < f2) f2 = d;
    }
    h[y * N + x] = Math.min(1, (f2 - f1) * 2.6); e[y * N + x] = c;
  }
  return toTexture(h, e, N, 260);
}
let TEX = null;
const tex = () => (TEX ??= { uFbm: { value: fbmTexture() }, uCell: { value: cellTexture() }, uTime, uGlow, uWet, uRefl, uReflOn, uReflM, uLots: { value: Array.from({ length: 14 }, (_, i) => { const r = LOTS[i]; return r ? new THREE.Vector4(r.x0, r.x1, r.z0, r.z1) : new THREE.Vector4(1, 0, 1, 0); }) } });

// ---------- detalhe por tipo de superfície
const PARS = `
varying vec3 vDP; varying vec3 vDN;
#ifdef DK_STRATA
varying float vLayer;
#endif
uniform sampler2D uFbm; uniform sampler2D uCell; uniform float uTime; uniform vec4 uLots[14];
#ifdef DK_KIT
varying vec4 vKP; float kR = 0.5;
#endif
uniform float uGlow, uWet, uReflOn; uniform sampler2D uRefl; uniform mat4 uReflM;
vec2 dSlope = vec2(0.0); float dRough = 0.0; vec2 dUV, dUx, dUy;
void dPlane() {
  vec3 n = abs(vDN), px = dFdx(vDP), py = dFdy(vDP);
  if (n.y > 0.62) { dUV = vDP.xz; dUx = px.xz; dUy = py.xz; } else if (n.x > n.z) { dUV = vDP.zy; dUx = px.zy; dUy = py.zy; } else { dUV = vDP.xy; dUx = px.xy; dUy = py.xy; }
}
vec4 dF(float s, vec2 o) { return textureGrad(uFbm, dUV * s + o, dUx * s, dUy * s); }
vec4 dC(vec2 s, vec2 o) { return textureGrad(uCell, dUV * s + o, dUx * s, dUy * s); }
vec2 sl(vec4 t) { return t.xy * 2.0 - 1.0; }
float sdS(vec2 p, vec2 a, vec2 b) { vec2 u = b - a, v = p - a; return length(v - u * clamp(dot(v, u) / dot(u, u), 0.0, 1.0)); }
vec3 dirtGround(vec3 base, float g, out float rough) {
  // solo compactado com pedrisco, manchas e tufos de grama; g = quanto a cor original já era verde
  vec4 a = dF(0.021, vec2(0.0)), b = dF(0.13, vec2(0.3)), f = dF(0.9, vec2(0.7)), st = dC(vec2(0.42), vec2(0.0));
  vec3 soil = base * (0.62 + 0.42 * a.b + 0.34 * (b.b - 0.5) + 0.22 * (f.b - 0.5));
  float peb = smoothstep(0.72, 0.95, st.a) * smoothstep(0.25, 0.6, st.b); soil = mix(soil, base * (1.05 + 0.3 * f.b), peb * 0.55);
  float t = clamp(g + smoothstep(0.50, 0.86, a.b * 0.75 + b.b * 0.35) * 0.95, 0.0, 1.0); t = smoothstep(0.22, 0.92, t + (f.b - 0.5) * 0.9 + (b.b - 0.5) * 0.35);
  vec3 gr = mix(vec3(0.050, 0.078, 0.022), vec3(0.165, 0.195, 0.066), clamp(0.25 * a.b + 0.45 * b.b + 0.5 * f.b, 0.0, 1.0)); gr = mix(gr, vec3(0.25, 0.215, 0.105), smoothstep(0.55, 0.9, b.b) * 0.5);
  dSlope += sl(f) * mix(0.10, 0.34, t) + sl(b) * 0.10 + sl(st) * 0.05 * peb; rough = 0.0; return mix(soil, gr, t);
}
`;
const COLOR = {
  generic: `
    vec4 a = dF(0.11, vec2(0.1)), b = dF(0.75, vec2(0.6)); float gr = a.b * 0.6 + b.b * 0.4;
    diffuseColor.rgb *= 0.86 + 0.28 * gr + 0.10 * (b.a - 0.5); dRough = (gr - 0.5) * 0.35; dSlope = sl(b) * 0.045;`,
  overlay: `
    vec4 b = dF(0.8, vec2(0.6)); diffuseColor.rgb *= 0.9 + 0.2 * b.b;`,
  paint: `
    vec4 a = dF(0.17, vec2(0.2)), b = dF(1.1, vec2(0.5)); float d = smoothstep(0.5, 0.85, a.b * 0.7 + b.b * 0.4) * (0.35 + 0.35 * step(0.6, vDN.y));
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.92 + 0.12 * b.b), vec3(0.20, 0.145, 0.09), d * 0.62); dRough = d * 0.5; dSlope = sl(b) * 0.018;`,
  concrete: `
    vec4 a = dF(0.07, vec2(0.0)), b = dF(0.55, vec2(0.2)), c = dF(2.6, vec2(0.4));
    float run = abs(vDN.y) < 0.5 ? textureGrad(uFbm, dUV * vec2(0.6, 0.03), dUx * vec2(0.6, 0.03), dUy * vec2(0.6, 0.03)).b : 0.5;
    diffuseColor.rgb *= 0.74 + 0.22 * a.b + 0.16 * b.b + 0.16 * run - 0.10 * smoothstep(0.75, 0.95, c.b); dRough = (b.b - 0.5) * 0.2; dSlope = sl(b) * 0.05 + sl(c) * 0.05;`,
  asphalt: `
    vec4 a = dF(0.045, vec2(0.0)), b = dF(0.4, vec2(0.3)), c = dF(3.4, vec2(0.0)); vec4 k = dC(vec2(0.018), vec2(0.4));
    diffuseColor.rgb = vec3(0.082, 0.084, 0.088) * (0.72 + 0.55 * a.b + 0.22 * b.b + 0.42 * (c.a - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045), smoothstep(0.80, 0.82, k.a) * 0.45);
    diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.035, k.b)) * step(0.45, a.b); dRough = -0.08 + 0.2 * (b.b - 0.5); dSlope = sl(c) * 0.10;`,
  terrain: `
    float g0 = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 14.0, 0.0, 1.0), r0 = 0.0, wk = 0.0; vec2 w = vDP.xz;
    for (int i = 0; i < 14; i++) { vec4 r = uLots[i]; float e = min(min(w.x - r.x, r.y - w.x), min(w.y - r.z, r.w - w.y)); if (e > 0.0) wk = max(wk, 1.0 - smoothstep(2.2, 2.3, e)); }
    wk *= step(abs(vDP.y), 0.35) * step(0.8, vDN.y);
    vec3 base = vDP.y > -0.6 ? mix(vec3(0.40, 0.305, 0.205), diffuseColor.rgb * vec3(0.8, 0.72, 0.6), 0.25) : diffuseColor.rgb * 0.8;
    float sand = step(2.0, w.y) * smoothstep(131.6, 132.6, w.x), hr = step(w.y, -97.0);
    vec3 gd = dirtGround(base, vDP.y > -0.6 ? (hr > 0.5 ? max(g0, smoothstep(0.2, 1.6, vDP.y) * 0.8) : g0) : 0.0, r0);
    if (sand > 0.0) { vec4 s1 = dF(0.05, vec2(0.0)), s2 = dF(1.3, vec2(0.4)); float wt = smoothstep(-0.75, -1.05, vDP.y + (s1.b - 0.5) * 0.4); gd = mix(gd, vec3(0.63, 0.51, 0.34) * (0.82 + 0.22 * s1.b + 0.14 * s2.b) * mix(1.0, 0.52, wt), sand); dSlope = mix(dSlope, sl(s2) * 0.10 + sl(s1) * 0.14, sand); }
    // encosta íngreme da serra e do costão: rocha aparente
    { vec4 r1 = dF(0.06, vec2(0.2)), r2 = dC(vec2(0.13), vec2(0.4)); float rk = hr * smoothstep(0.80, 0.62, vDN.y + (r1.b - 0.5) * 0.22) * step(-1.6, vDP.y); vec4 r3 = dF(0.35, vec2(0.6)); gd = mix(gd, vec3(0.255, 0.225, 0.185) * (0.45 + 0.65 * r1.b + 0.35 * r3.b) * (0.94 + 0.08 * r2.b), rk * 0.9); dSlope += rk * (sl(r1) * 0.35 + sl(r3) * 0.22); }
    vec2 jt = abs(fract(w / 1.5) - 0.5); float jn = smoothstep(0.470, 0.488, max(jt.x, jt.y)); vec4 pv = dF(0.3, vec2(0.0)); float tile = textureGrad(uFbm, floor(w / 1.5) * 0.37, vec2(0.0), vec2(0.0)).a;
    vec3 cc = vec3(0.42, 0.405, 0.375) * (0.74 + 0.30 * pv.b + 0.16 * tile) * (1.0 - 0.45 * jn); dSlope *= 1.0 - wk; diffuseColor.rgb = mix(gd, cc, wk);`,
  profile: `
    float g0 = clamp((diffuseColor.g - max(diffuseColor.r, diffuseColor.b)) * 14.0, 0.0, 1.0), r0; diffuseColor.rgb = dirtGround(diffuseColor.rgb * 0.95, g0, r0);`,
  soilcut: `
    float tw = abs(vDN.y) < 0.55 ? 1.0 : 0.0; vec2 tq = dUV * vec2(3.6, 1.0) + vec2(dF(0.12, vec2(0.7)).b * 0.8, 0.0); float tooth = sin(tq.x * 6.2831), pass1 = fract(dUV.y * 0.62 + dF(0.09, vec2(0.2)).b * 1.4);
    vec4 a = dF(0.10, vec2(0.1)), b = dF(0.7, vec2(0.6)), k = dC(vec2(0.22), vec2(0.2));
    diffuseColor.rgb *= 0.70 + 0.36 * a.b + 0.26 * b.b + 0.12 * (b.a - 0.5); diffuseColor.rgb *= 1.0 + 0.28 * smoothstep(0.82, 0.95, k.a) * smoothstep(0.3, 0.6, k.b); dSlope = sl(b) * 0.16 + sl(a) * 0.08; diffuseColor.rgb *= 1.0 - tw * (0.07 * (0.5 + 0.5 * tooth) + 0.16 * smoothstep(0.10, 0.0, pass1)); dSlope += tw * vec2(cos(tq.x * 6.2831) * 0.12, smoothstep(0.12, 0.0, pass1) * 0.25);`,
  strata: `
    int L = int(vLayer + 0.5); vec4 a = dF(0.055, vec2(0.0)), b = dF(0.42, vec2(0.3)), f = dF(2.2, vec2(0.1)); vec3 c = diffuseColor.rgb; float lum = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(lum), c, 0.88); float y = dUV.y;
    if (L == 0) { vec4 k = dC(vec2(0.30), vec2(0.0)); c *= 0.55 + 0.5 * a.b + 0.35 * b.b; float rt = smoothstep(0.62, 0.7, textureGrad(uFbm, dUV * vec2(1.1, 0.16), dUx * vec2(1.1, 0.16), dUy * vec2(1.1, 0.16)).b); c = mix(c, vec3(0.05, 0.03, 0.018), rt * 0.45); c = mix(c, vec3(0.42, 0.38, 0.32), smoothstep(0.88, 0.94, k.a) * smoothstep(0.3, 0.5, k.b) * 0.7); dSlope = sl(b) * 0.25 + sl(k) * 0.08; }
    else if (L == 1) { vec4 k = dC(vec2(0.10, 0.15), vec2(0.0) + sl(b) * 0.01); c *= 0.66 + 0.42 * a.b + 0.22 * b.b; c = mix(c, vec3(0.52, 0.36, 0.22), smoothstep(0.62, 0.85, a.b * 0.6 + b.b * 0.5) * 0.35); c *= 1.0 - 0.38 * (1.0 - smoothstep(0.0, 0.10, k.b)); dSlope = sl(b) * 0.12 + sl(k) * 0.10; }
    else if (L == 2 || L == 4) { float bd = sin((y + dUV.x * 0.16) * 7.0 + a.b * 9.0) * 0.5 + 0.5; c *= 0.74 + 0.20 * a.b + 0.14 * bd + 0.30 * (f.a - 0.3) * 0.6; c = mix(c, c * vec3(0.72, 0.58, 0.44), smoothstep(0.66, 0.8, b.b) * 0.4); dSlope = sl(f) * 0.14 + vec2(0.0, (bd - 0.5) * 0.10); if (L == 4) { c *= 0.80; dRough = -0.38; } }
    else if (L == 3) { c *= 0.70 + 0.35 * b.b; dRough = -0.70; dSlope = sl(textureGrad(uFbm, dUV * 0.3 + vec2(uTime * 0.02, 0.0), dUx * 0.3, dUy * 0.3)) * 0.12; }
    else if (L == 5) { float ln = sin(y * 22.0 + a.b * 14.0) * 0.5 + 0.5, l2 = sin(y * 6.3 + a.b * 7.0) * 0.5 + 0.5; c *= 0.70 + 0.20 * a.b + 0.13 * ln + 0.18 * l2; dSlope = sl(b) * 0.08 + vec2(0.0, (ln - 0.5) * 0.16); dRough = -0.12; }
    else if (L == 6) { vec4 k = dC(vec2(0.045, 0.062), sl(a) * 0.02); float rk = smoothstep(0.10, 0.34, k.b + (b.b - 0.5) * 0.25); c = mix(vec3(0.27, 0.21, 0.15) * (0.7 + 0.6 * b.b), c * (0.55 + 0.5 * k.a + 0.3 * b.b), rk); dSlope = sl(k) * 0.40 + sl(b) * 0.16; }
    else { vec4 k = dC(vec2(0.022, 0.034), sl(a) * 0.02), k2 = dC(vec2(0.09, 0.05), vec2(0.5)); c *= 0.60 + 0.40 * k.a + 0.28 * b.b + 0.14 * k2.a; c *= 1.0 - 0.60 * (1.0 - smoothstep(0.0, 0.045, k.b)); c *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.05, k2.b)); dSlope = sl(k) * 0.30 + sl(b) * 0.20 + sl(k2) * 0.10; dRough = -0.15; }
    diffuseColor.rgb = c;`,
  kit: `
    vec4 a = dF(0.17, vec2(0.2)), b = dF(1.1, vec2(0.5)), c = dF(0.07, vec2(0.0)); float gls = 1.0 - step(0.1, vKP.z), pnt = step(vKP.z, 0.5) * step(vKP.w, 0.3) * (1.0 - gls);
    float d = smoothstep(0.5, 0.85, a.b * 0.7 + b.b * 0.4) * (0.30 + 0.35 * step(0.6, vDN.y)) * (1.0 - gls) * (1.0 - vKP.x);
    vec3 p1 = mix(diffuseColor.rgb * (0.92 + 0.12 * b.b), vec3(0.20, 0.145, 0.09), d * 0.6), p2 = diffuseColor.rgb * (0.74 + 0.22 * c.b + 0.16 * a.b + 0.16 * b.b + 0.08 * (b.a - 0.5));
    diffuseColor.rgb = gls > 0.5 ? diffuseColor.rgb : mix(p2, p1, pnt); kR = vKP.z + mix((b.b - 0.5) * 0.2, d * 0.45, pnt) * (1.0 - gls); dSlope = sl(b) * mix(0.045, 0.015, pnt) * (1.0 - gls);`,
  water: `
    vec2 w = vDP.xz; vec4 a = texture2D(uFbm, w * 0.035 + vec2(uTime * 0.010, uTime * 0.004)), b = texture2D(uFbm, w * 0.12 - vec2(uTime * 0.016, -uTime * 0.010)), c = texture2D(uFbm, w * 0.42 + vec2(uTime * 0.03, uTime * 0.02));
    float sea = smoothstep(108.0, 118.0, w.x), sx = w.x - 147.5 - 3.5 * sin(w.y * 0.07), bch = step(2.0, w.y);
    float sh = smoothstep(4.6, 1.2, min(w.y + 85.0, -71.0 - w.y)) * (1.0 - sea); sh = max(sh, bch * smoothstep(17.0, 0.0, sx));
    diffuseColor.rgb = mix(vec3(0.020, 0.075, 0.085), vec3(0.085, 0.150, 0.115), clamp(a.b * 0.55 + sh * 0.65, 0.0, 1.0)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.010, 0.070, 0.105), vec3(0.07, 0.27, 0.27), clamp(sh + 0.25 * a.b, 0.0, 1.0)), sea); diffuseColor.a = mix(0.96, 0.78, sh); dSlope = sl(a) * 0.05 + sl(b) * 0.075 + sl(c) * 0.055; dSlope += sea * (sl(texture2D(uFbm, w * 0.017 + vec2(-uTime * 0.006, 0.0))) * 0.12 + sl(b) * 0.05);
    // espuma: nas margens, em volta dos pilares da ponte e da ensecadeira, com esteira rio abaixo
    float fm = smoothstep(0.55, 0.0, min(w.y + 83.6, -72.4 - w.y)) * 0.55 * step(w.x, 110.0); for (int i = 0; i < 4; i++) { vec2 pc = vec2(i < 2 ? 78.3 : 83.7, (i == 0 || i == 2) ? -74.8 : -81.2), dq = w - pc; fm = max(fm, smoothstep(0.55, 0.0, abs(length(dq) - 0.75))); fm = max(fm, step(0.0, dq.x) * smoothstep(5.0, 0.0, dq.x) * smoothstep(0.5 + dq.x * 0.16, 0.0, abs(dq.y)) * 0.7); }
    vec2 bq = abs(w - vec2(95.0, -78.0)) - vec2(5.1, 3.1); fm = max(fm, smoothstep(0.5, 0.0, abs(max(bq.x, bq.y)))); 
    // mar: ondas que quebram na praia, espuma no costão, no molhe e na ponta do cais
    float ph = fract(sx * 0.105 + uTime * 0.075 + a.b * 0.5), wv = bch * smoothstep(26.0, 6.0, sx) * (smoothstep(0.86, 0.97, ph) * smoothstep(1.0, 0.985, ph) + 0.55 * smoothstep(0.55, 0.95, ph) * smoothstep(0.62, 0.8, c.b)); wv = max(wv, bch * smoothstep(1.9 + 1.2 * sin(uTime * 0.7 + w.y * 0.12), 0.0, sx));
    float dk = 99.0; vec2 q0 = vec2(143.0, -114.0), q1 = vec2(176.0, -110.0), q2 = vec2(199.0, -88.0), q3 = vec2(205.0, -60.0); dk = min(dk, sdS(w, q0, q1)); dk = min(dk, sdS(w, q1, q2)); dk = min(dk, sdS(w, q2, q3));
    fm = max(fm, max(wv, 0.9 * smoothstep(7.0, 4.2, dk))); fm = max(fm, step(w.y, -106.0) * smoothstep(2.8, 0.0, abs(w.x - 147.6 - 7.0 * sin(w.y * 0.09) - 4.0 * sin(w.y * 0.21 + 1.0))) * 0.9);
    fm *= smoothstep(0.42, 0.72, b.b * 0.5 + c.b * 0.6 + wv * 0.25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.66), fm * 0.8); diffuseColor.a = max(diffuseColor.a, fm * 0.9); if (uWet > 0.01) dSlope += sl(texture2D(uFbm, w * 1.7 + vec2(uTime * 0.7, -uTime * 0.6))) * 0.25 * uWet; dRough = fm * 0.6;`,
  leaf: `
    vec4 a = texture2D(uFbm, vDP.xz * 0.03); diffuseColor.rgb *= 0.78 + 0.5 * a.b;`,
};
// chuva: superfícies molhadas escurecem e brilham; poças nas partes baixas
const WETK = new Set(['terrain', 'profile', 'asphalt', 'concrete', 'generic', 'kit', 'paint']);
const WET = `if (uWet > 0.001) { float upf = smoothstep(0.75, 0.95, vDN.y), pd = 0.0;
  #if defined(DK_TERRAIN) || defined(DK_ASPHALT)
  pd = upf * smoothstep(0.50, 0.40, dF(0.055, vec2(0.35)).b + (dF(0.4, vec2(0.0)).b - 0.5) * 0.18) * smoothstep(0.35, 1.0, uWet);
  #endif
  diffuseColor.rgb *= mix(1.0, mix(0.80, 0.56, upf), uWet); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45, pd); dRough = mix(dRough - 0.38 * uWet * upf, -0.88, pd);
  #ifdef DK_KIT
  kR = mix(kR, max(0.08, kR - 0.4), uWet * upf);
  #endif
  vec2 rp = dUV * 1.6, ri = floor(rp); float rn = fract(sin(dot(ri, vec2(12.9, 78.2))) * 43758.5), ra = fract(uTime * 1.1 + rn), rd = length(fract(rp) - 0.5); dSlope = mix(dSlope, (fract(rp) - 0.5) * sin((rd - ra * 0.5) * 60.0) * smoothstep(0.08, 0.0, abs(rd - ra * 0.5)) * (1.0 - ra) * 3.0, pd); }`;
const WORLD_SPACE = new Set(['terrain', 'profile', 'soilcut', 'strata', 'water', 'asphalt', 'overlay', 'leaf', 'concrete']);

export function detail(m, kind) {
  if (!m || !m.isMeshStandardMaterial || m.userData.detail) return m;
  m.userData.detail = kind;
  const prev = m.onBeforeCompile, prevKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : prev.toString();
  m.onBeforeCompile = (sh, r) => {
    prev.call(m, sh, r); Object.assign(sh.uniforms, tex());
    const D = `#define DK_${kind.toUpperCase()}\n`;
    const pos = WORLD_SPACE.has(kind)
      ? `vec4 dw = vec4(transformed, 1.0); vDN = objectNormal;\n#ifdef USE_INSTANCING\n dw = instanceMatrix * dw; vDN = mat3(instanceMatrix) * vDN;\n#endif\n vDP = (modelMatrix * dw).xyz; vDN = normalize(mat3(modelMatrix) * vDN + 1e-5);`
      : `vec3 ds = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vDP = transformed * ds; vDN = normalize(objectNormal + 1e-5);`;
    const wind = kind === 'leaf' ? `#ifdef USE_INSTANCING\n { vec3 ip = instanceMatrix[3].xyz; float wv = sin(uTime * 1.3 + ip.x * 0.12 + ip.z * 0.09) * 0.6 + sin(uTime * 2.7 + ip.x + position.y * 1.7) * 0.4; transformed.x += wv * 0.035 * max(position.y - 1.0, 0.0); transformed.z += wv * 0.022 * max(position.y - 1.0, 0.0); }\n#endif\n` : '';
    sh.vertexShader = D + sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vDP; varying vec3 vDN; uniform float uTime;\n#ifdef DK_STRATA\nattribute float layer; varying float vLayer;\n#endif\n#ifdef DK_KIT\nattribute vec4 kp; varying vec4 vKP;\n#endif`)
      .replace('#include <color_vertex>', kind === 'kit' ? `vColor = color; vKP = kp;\n#ifdef USE_INSTANCING_COLOR\n vColor *= kp.x > 0.75 ? instanceColor.xyz : vec3(1.0);\n#endif\n${m.onBeforeCompile !== prev && prev.toString().includes('iv') ? 'if (kp.x > 0.25 && kp.x < 0.75) vColor *= vec3(iv.z, iv.z * mix(0.86, 1.0, iv.z), iv.z * mix(0.74, 1.0, iv.z));' : ''}` : '#include <color_vertex>')
      .replace('#include <project_vertex>', `${wind}${pos}\n#ifdef DK_STRATA\nvLayer = layer;\n#endif\n#include <project_vertex>`);
    if (kind === 'leaf') sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.55, 0.62, 0.18) * directionalLights[0].color * 0.075;\n#endif');
    sh.fragmentShader = D + sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ dPlane(); ${COLOR[kind]} ${WETK.has(kind) ? WET : ''} }`)
      .replace('#include <opaque_fragment>', kind === 'water' ? `if (uReflOn > 0.5) { vec4 rc = uReflM * vec4(vDP, 1.0); vec2 ru = rc.xy / rc.w + dSlope * 0.16; vec3 rf = texture2D(uRefl, clamp(ru, 0.002, 0.998)).rgb; float fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0); outgoingLight = mix(outgoingLight, rf, clamp(fr * 1.15 + 0.10, 0.0, 0.85)); }\n#include <opaque_fragment>` : '#include <opaque_fragment>')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${kind === 'kit' ? 'roughnessFactor = clamp(kR, 0.05, 1.0);' : 'roughnessFactor = clamp(roughnessFactor + dRough, 0.05, 1.0);'}`)
      .replace('#include <metalnessmap_fragment>', kind === 'kit' ? 'float metalnessFactor = vKP.w;' : '#include <metalnessmap_fragment>')
      .replace('#include <emissivemap_fragment>', kind === 'kit' ? '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vKP.y * (0.12 + uGlow * 5.0);' : '#include <emissivemap_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 R1 = cross(sy, normal), R2 = cross(normal, sx); float dt = dot(sx, R1) * faceDirection;
          vec2 dH = vec2(dot(dSlope, dUx), dot(dSlope, dUy)); vec3 gd = sign(dt) * (dH.x * R1 + dH.y * R2); normal = normalize(abs(dt) * normal - gd); }`);
  };
  m.customProgramCacheKey = () => `det-${kind}|${prevKey}`;
  m.needsUpdate = true;
  return m;
}

// ---------- escolhe o tipo e as propriedades físicas a partir do que o material já é
const hsl = { h: 0, s: 0, l: 0 };
export function applyDetail(scene) {
  const seen = new Set();
  scene.traverse((o) => {
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
      if (seen.has(m) || !m.isMeshStandardMaterial || m.userData.detail || m.userData.plain) continue;
      seen.add(m);
      if (m.color.getHex() === 0x6f9c50 && !m.vertexColors) { detail(m, 'profile'); continue; }
      if (m.userData.noClip) { detail(m, m.vertexColors ? 'soilcut' : 'overlay'); continue; }
      if (m.vertexColors) { detail(m, 'soilcut'); continue; }
      m.color.getHSL(hsl, THREE.SRGBColorSpace); const { h, s, l } = hsl, hex = m.color.getHex();
      if (hex === 0x86b8d8) { m.color.set(0x35505f); m.roughness = 0.07; m.metalness = 0.25; m.envMapIntensity = 1.5; detail(m, 'overlay'); }
      else if (s > 0.62 && l > 0.3 && l < 0.7 && (h < 0.17 || h > 0.5)) { m.roughness = Math.min(m.roughness, 0.44); detail(m, 'paint'); }       // pintura de máquina
      else if (l < 0.22) { m.roughness = 0.78; detail(m, 'generic'); }                                                              // borracha e peças escuras
      else if (s < 0.16 && l < 0.58) { m.metalness = Math.max(m.metalness, 0.45); m.roughness = 0.5; detail(m, 'generic'); }           // aço
      else if (s < 0.28 && l >= 0.58) detail(m, 'concrete');
      else detail(m, 'generic');
    }
  });
}

// ---------- céu: fundo e luz ambiente
const SKY_FS = `
varying vec3 vD; uniform vec3 uZen, uHor, uGnd, uSunC, uSunD; uniform float uNight, uClouds, uEnv; uniform sampler2D uFbm; uniform float uTime;
void main() {
  vec3 d = normalize(vD); float y = d.y; vec3 c = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.48)); c = mix(c, mix(uHor, uGnd, uEnv), smoothstep(0.0, uEnv > 0.5 ? -0.12 : -0.9, y) * (uEnv > 0.5 ? 1.0 : 0.55));
  if (uEnv > 0.5) c = mix(vec3(dot(c, vec3(0.25, 0.6, 0.15))), c, 0.28) * vec3(1.05, 1.0, 0.93);   // luz ambiente menos azul que o céu visto
  float s = max(dot(d, uSunD), 0.0); c += uSunC * (pow(s, 6.0) * 0.12 + pow(s, 60.0) * 0.35 + (uEnv > 0.5 ? pow(s, 900.0) * 3.0 : 0.0)) * step(-0.05, y);
  if (y > 0.015) { vec2 p = d.xz / (y + 0.16) * 0.09 + uTime * 0.0006; float n = texture2D(uFbm, p).b * 0.65 + texture2D(uFbm, p * 2.7 + 0.3).b * 0.35; float k = smoothstep(0.50, 0.78, n) * smoothstep(0.015, 0.16, y); c = mix(c, mix(uHor * 1.25, vec3(1.0) * max(uHor.r, 0.05) * 1.25, 0.6), k * uClouds); }
  if (uNight > 0.01 && y > 0.05 && uEnv < 0.5) { vec2 g = d.xz / (y + 0.35) * 90.0; vec2 q = floor(g); float r = fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); c += step(0.985, r) * smoothstep(0.35, 0.0, length(fract(g) - 0.5)) * uNight * 0.7; }
  gl_FragColor = vec4(c, 1.0);
  if (uEnv < 0.5) {
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
}`;
const SK = {
  day: { zen: 0x2f6fb8, hor: 0xcfdfea, gnd: 0x7d7058, sun: 0xfff0d8, ev: 0.62, clouds: 0.85 },
  dusk: { zen: 0x40508c, hor: 0xf2a878, gnd: 0x5a4a4a, sun: 0xff8a40, ev: 0.55, clouds: 0.7 },
  night: { zen: 0x070b18, hor: 0x1a2440, gnd: 0x0c0f16, sun: 0x8fa8ff, ev: 0.55, clouds: 0.25 },
};
export function createSky(engine) {
  const { scene, renderer, camera } = engine;
  const U = { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uSunC: { value: new THREE.Color() }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uNight: { value: 0 }, uClouds: { value: 1 }, uEnv: { value: 0 }, uFbm: tex().uFbm, uTime };
  const mk = (env) => new THREE.ShaderMaterial({ uniforms: { ...U, uEnv: { value: env } }, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SKY_FS });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), mk(0)); dome.material.userData.noClip = true; dome.renderOrder = -1000; dome.frustumCulled = false; scene.add(dome);
  dome.onBeforeRender = () => {}; engine.onUpdate((dt, t) => { uTime.value = t; dome.position.copy(camera.position); });
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), mk(1)));
  const pm = new THREE.PMREMGenerator(renderer); let rt = null, lastP = -9;
  const A = new THREE.Color(), B = new THREE.Color();
  let rain = 0, lastR = 0, last = null;
  const GREY = new THREE.Color(), set = (p, sunDir) => {
    last = [p, sunDir];
    const [a, b, f] = p < 0.5 ? [SK.day, SK.dusk, p / 0.5] : [SK.dusk, SK.night, (p - 0.5) / 0.5];
    for (const [u, k] of [['uZen', 'zen'], ['uHor', 'hor'], ['uGnd', 'gnd'], ['uSunC', 'sun']]) U[u].value.copy(A.set(a[k])).lerp(B.set(b[k]), f);
    U.uSunD.value.copy(sunDir); U.uNight.value = Math.max(0, (p - 0.6) / 0.4); U.uClouds.value = lerp(a.clouds, b.clouds, f); scene.environmentIntensity = lerp(a.ev, b.ev, f);
    if (rain > 0) { const g = 0.62 * lerp(1, 0.06, U.uNight.value) * (p > 0.4 && p < 0.7 ? 0.6 : 1); GREY.setRGB(g * 0.92, g * 0.97, g * 1.03); U.uZen.value.lerp(GREY.clone().multiplyScalar(0.62), rain * 0.92); U.uHor.value.lerp(GREY, rain * 0.9); U.uSunC.value.multiplyScalar(1 - rain * 0.95); U.uClouds.value *= 1 - rain * 0.6; }
    scene.fog.color.copy(U.uHor.value); scene.fog.near = lerp(560, 170, rain); scene.fog.far = lerp(1300, 800, rain);
    if (Math.abs(rain - lastR) > 0.12 || (rain !== lastR && (rain === 0 || rain === 1))) { lastR = rain; lastP = -9; }
    if (Math.abs(p - lastP) > 0.06 || (p !== lastP && (p === 0 || p === 1))) { lastP = p; const n = pm.fromScene(envScene, 0, 0.1, 100); scene.environment = n.texture; rt?.dispose(); rt = n; }
  };
  return { set, dome, setRain(k) { rain = k; if (last) set(...last); } };
}

// ---------- imagem final
const FSQ_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }';
export function createPipeline(engine) {
  const { renderer, scene, camera } = engine;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(tri); quad.frustumCulled = false;
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(quad, cam); };
  const sm = (fs, u, defs = {}) => new THREE.ShaderMaterial({ vertexShader: FSQ_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, defines: defs });
  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const u8 = { depthBuffer: false }; const ao = new THREE.WebGLRenderTarget(4, 4, u8), ao2 = new THREE.WebGLRenderTarget(4, 4, u8), b1 = new THREE.WebGLRenderTarget(4, 4, opt), b2 = new THREE.WebGLRenderTarget(4, 4, opt);
  const cu = { tD: { value: main.depthTexture }, uPI: { value: camera.projectionMatrixInverse }, uP: { value: camera.projectionMatrix }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2(camera.near, camera.far) } };
  const aoM = sm(`varying vec2 vUv; uniform sampler2D tD; uniform mat4 uPI, uP; uniform vec2 uRes;
    vec3 vp(vec2 u) { vec4 p = uPI * vec4(vec3(u, texture2D(tD, u).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
    void main() {
      float d0 = texture2D(tD, vUv).x; if (d0 > 0.99999) { gl_FragColor = vec4(1.0); return; }
      vec3 p = vp(vUv); vec2 px = 1.0 / uRes; vec3 r = vp(vUv + vec2(px.x, 0.0)) - p, l = p - vp(vUv - vec2(px.x, 0.0)), t = vp(vUv + vec2(0.0, px.y)) - p, b = p - vp(vUv - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float dist = -p.z, R = clamp(dist * 0.055, 0.7, 7.0); vec2 sr = vec2(uP[0][0], uP[1][1]) * R / dist * 0.5; float ang = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), occ = 0.0;
      for (int i = 0; i < N; i++) { float f = (float(i) + 0.5) / float(N), a = ang + float(i) * 2.39996; vec2 u = vUv + vec2(cos(a), sin(a)) * sr * sqrt(f); vec3 v = vp(u) - p; float dd = dot(v, v), c = dot(n, v) * inversesqrt(dd + 1e-6); occ += max(c - 0.10, 0.0) * smoothstep(1.0, 0.25, dd / (R * R * 1.6)); }
      gl_FragColor = vec4(clamp(1.0 - occ / float(N) * 2.3, 0.0, 1.0)); }`, cu, { N: 14 });
  const blur = (dir) => sm(`varying vec2 vUv; uniform sampler2D tA, tD; uniform vec2 uRes, uNF; float lz(vec2 u) { float d = texture2D(tD, u).x; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
    void main() { float z = lz(vUv), s = 0.0, w = 0.0; for (int i = -3; i <= 3; i++) { vec2 u = vUv + vec2(${dir}) * float(i) / uRes; float k = exp(-float(i * i) * 0.12) * exp(-abs(lz(u) - z) * 14.0 / z); s += texture2D(tA, u).x * k; w += k; } gl_FragColor = vec4(s / w); }`, { tA: { value: null }, tD: cu.tD, uRes: cu.uRes, uNF: cu.uNF });
  const bx = blur('1.0, 0.0'), by = blur('0.0, 1.0');
  const br = sm('varying vec2 vUv; uniform sampler2D tC; uniform vec2 uT; void main(){ vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += min(texture2D(tC, vUv + (vec2(i & 1, i >> 1) - 0.5) * uT).rgb, vec3(8.0)); c *= 0.25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(1.0, 1.9, l), 1.0); }', { tC: { value: main.texture }, uT: { value: new THREE.Vector2() } });
  const gs = sm('varying vec2 vUv; uniform sampler2D tC; uniform vec2 uDir; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) * 0.045); s += texture2D(tC, vUv + uDir * float(i)).rgb * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }', { tC: { value: null }, uDir: { value: new THREE.Vector2() } });
  const out = sm(`varying vec2 vUv; uniform sampler2D tC, tA, tB, tD; uniform float uAO, uBloom, uDof, uFoc; uniform vec2 uPx, uNF;
    float coc(vec2 u) { float z = uNF.x * uNF.y / (uNF.y - texture2D(tD, u).x * (uNF.y - uNF.x)); return clamp(abs(z - uFoc) / max(z, 1.0) * 1.6 - 0.28, 0.0, 1.0); }
    void main() { vec3 c = texture2D(tC, vUv).rgb; if (uDof > 0.02) { float k = coc(vUv) * uDof; vec3 s = c; float w = 1.0; for (int i = 0; i < 22; i++) { float f = sqrt((float(i) + 0.5) / 22.0), an = float(i) * 2.39996; vec2 u = vUv + vec2(cos(an), sin(an)) * f * k * 11.0 * uPx; float q = 0.15 + coc(u) * uDof; s += min(texture2D(tC, u).rgb, vec3(6.0)) * q; w += q; } c = mix(c, s / w, smoothstep(0.0, 0.12, k)); } float a = mix(1.0, texture2D(tA, vUv).x, uAO * (1.0 - 0.5 * uDof)); c *= mix(vec3(a), pow(vec3(a), vec3(0.85, 0.95, 1.05)), 0.6); c += texture2D(tB, vUv).rgb * uBloom;
      vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * 0.32; gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      gl_FragColor.rgb = clamp(mix(vec3(dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722))), gl_FragColor.rgb, 1.06), 0.0, 1.0);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; }`, { tC: { value: main.texture }, tA: { value: ao2.texture }, tB: { value: b1.texture }, tD: cu.tD, uNF: cu.uNF, uDof: { value: 0 }, uFoc: { value: 100 }, uPx: { value: new THREE.Vector2() }, uAO: { value: 0.9 }, uBloom: { value: 0.55 } });
  const v = new THREE.Vector2();
  // reflexo do entorno na água: a cena espelhada no nível do rio, em baixa resolução e só quando o rio aparece de perto
  const WY = -1.3, rCam = new THREE.PerspectiveCamera(), rRT = new THREE.WebGLRenderTarget(640, 384, { type: THREE.HalfFloatType }), S = new THREE.Matrix4().makeScale(1, -1, 1), rPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -WY - 0.02), rBox = new THREE.Box3(new THREE.Vector3(-115, -1.5, -84), new THREE.Vector3(215, -1.1, -72)), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), B = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); let water, n = 0; uRefl.value = rRT.texture;
  function reflect() {
    water ??= scene.getObjectByName('river-water'); const cut = pipe.section?.root.visible; pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pv); const near = rBox.distanceToPoint(camera.position) < 150;
    if (cut || !near || !water || !fr.intersectsBox(rBox) || camera.position.y < 0) { uReflOn.value = 0; return; } uReflOn.value = 1; if (n++ % 2) return;
    rCam.projectionMatrix.copy(camera.projectionMatrix); rCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); const m = camera.matrixWorld.clone().premultiply(S); m.elements[13] += 2 * WY; m.multiply(S); rCam.matrixAutoUpdate = false; rCam.matrix.copy(m); rCam.matrixWorld.copy(m); rCam.matrixWorldAutoUpdate = false; rCam.matrixWorldInverse.copy(m).invert();
    uReflM.value.copy(B).multiply(rCam.projectionMatrix).multiply(rCam.matrixWorldInverse); const au = renderer.shadowMap.autoUpdate, cp = renderer.clippingPlanes; renderer.shadowMap.autoUpdate = false; renderer.clippingPlanes = [rPlane]; water.visible = false; uReflOn.value = 0; renderer.setRenderTarget(rRT); renderer.render(scene, rCam); uReflOn.value = 1; water.visible = true; renderer.shadowMap.autoUpdate = au; renderer.clippingPlanes = cp;
  }
  const pipe = { section: null, dof: 0,
    render() {
      renderer.getDrawingBufferSize(v);
      if (main.width !== v.x || main.height !== v.y) { main.setSize(v.x, v.y); const w = v.x >> 1, h = v.y >> 1; ao.setSize(w, h); ao2.setSize(w, h); b1.setSize(v.x >> 2, v.y >> 2); b2.setSize(v.x >> 2, v.y >> 2); cu.uRes.value.set(w, h); br.uniforms.uT.value.set(2 / v.x, 2 / v.y); }
      camera.updateMatrixWorld(); reflect(); renderer.setRenderTarget(main); renderer.render(scene, camera);
      pipe.dofK = (pipe.dofK ?? 0) + (pipe.dof - (pipe.dofK ?? 0)) * 0.06; out.uniforms.uDof.value = pipe.dofK; out.uniforms.uFoc.value = pipe.focus ?? 100; out.uniforms.uPx.value.set(1 / v.x, 1 / v.y);
      pass(aoM, ao); bx.uniforms.tA.value = ao.texture; pass(bx, ao2); by.uniforms.tA.value = ao2.texture; pass(by, ao);
      out.uniforms.tA.value = ao.texture;
      pass(br, b1); gs.uniforms.tC.value = b1.texture; gs.uniforms.uDir.value.set(4 / v.x, 0); pass(gs, b2); gs.uniforms.tC.value = b2.texture; gs.uniforms.uDir.value.set(0, 4 / v.y); pass(gs, b1);
      pass(out, null);
    },
  };
  return pipe;
}

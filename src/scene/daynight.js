import * as THREE from 'three';
import { WORLD } from '../config.js';
import { createSky, uGlow } from './realism.js';

const K = {
  day: { sky: 0xdde8ee, hemiSky: 0xcfe6ff, hemiGround: 0xd9cbb4, hemiI: 0.22, sun: 0xffecd0, sunI: 4.3, az: 48, el: 46, exp: 0.92, glow: 0 },
  dusk: { sky: 0xf1c8a8, hemiSky: 0xf3b9a0, hemiGround: 0x9a8a9a, hemiI: 0.25, sun: 0xff9a55, sunI: 3.0, az: 280, el: 11, exp: 1.0, glow: 0.55 },
  night: { sky: 0x151b2b, hemiSky: 0x4b5d93, hemiGround: 0x232733, hemiI: 0.55, sun: 0x9db5ff, sunI: 0.85, az: 215, el: 48, exp: 1.25, glow: 1 },
};
const col = (h) => new THREE.Color(h);
function mix(a, b, t) {
  const o = {};
  for (const k of Object.keys(a)) {
    if (['sky', 'hemiSky', 'hemiGround', 'sun'].includes(k)) o[k] = col(a[k]).lerp(col(b[k]), t);
    else o[k] = a[k] + (b[k] - a[k]) * t;
  }
  return o;
}
const dir = (az, el) => {
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
};

export function createDayNight(engine) {
  const { scene, renderer } = engine;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  const sc = sun.shadow.camera;
  sc.left = -225; sc.right = 225; sc.top = 225; sc.bottom = -225; sc.near = 10; sc.far = 1000;
  const WC = (WORLD.z0 + WORLD.z1) / 2; sun.target.position.set(50, 0, WC);
  // a sombra acompanha a câmera: de perto, a mesma textura cobre uma área menor e fica nítida
  const sunDir = new THREE.Vector3(0, 1, 0), ctr = new THREE.Vector3(), rx = new THREE.Vector3(), uy = new THREE.Vector3(), fw = new THREE.Vector3();
  let controls = null;
  engine.gfx.onChange((l) => { const s = l === 'alta' ? 4096 : 2048; if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); sun.shadow.map?.dispose(); sun.shadow.map = null; } });
  function fitShadow() {
    let R = 225; ctr.set(50, 0, WC);
    if (controls) { const c = controls.cur; R = Math.min(225, Math.max(26, c.dist * 0.95)); if (R < 220) { const k = Math.min(1, (225 - R) / 40), a = c.dist * 0.22 * k; ctr.set(c.tx - Math.sin(c.yaw) * a, c.ty * k, c.tz - Math.cos(c.yaw) * a); } }
    const px = (2 * R) / sun.shadow.mapSize.x; rx.set(0, 1, 0).cross(sunDir).normalize(); uy.copy(sunDir).cross(rx);
    const sx = Math.round(ctr.dot(rx) / px) * px, sy = Math.round(ctr.dot(uy) / px) * px, sz = ctr.dot(sunDir);
    ctr.copy(rx).multiplyScalar(sx).addScaledVector(uy, sy).addScaledVector(sunDir, sz);
    sun.target.position.copy(ctr); sun.position.copy(ctr).addScaledVector(sunDir, 420);
    if (sc.right !== R) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.updateProjectionMatrix(); }
    sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.05 + px * 1.6; void fw;
  }
  scene.add(hemi, sun, sun.target);
  scene.fog = new THREE.Fog(0xdde8ee, 420, 900);
  const sky = createSky(engine);

  const state = { phase: 0, target: 0, glow: 0, listeners: [] };
  const hemiCol = new THREE.Color(), hemiGnd = new THREE.Color(), WARM = new THREE.Color(0xffe6c4); let hemiBase = 0, lastSun = 0;
  function apply(p) {
    const k = p < 0.5 ? mix(K.day, K.dusk, p / 0.5) : mix(K.dusk, K.night, (p - 0.5) / 0.5);
    hemiCol.copy(k.hemiSky); hemiGnd.copy(k.hemiGround); hemiBase = k.hemiI; hemi.color.copy(hemiCol); hemi.groundColor.copy(hemiGnd); hemi.intensity = hemiBase;
    sun.color.copy(k.sun); sun.intensity = lastSun = k.sunI;
    const a = p < 0.5 ? dir(K.day.az, K.day.el).lerp(dir(K.dusk.az, K.dusk.el), p / 0.5)
      : dir(K.dusk.az, K.dusk.el).lerp(dir(K.night.az, K.night.el), (p - 0.5) / 0.5);
    a.normalize();
    sunDir.copy(a); fitShadow(); sky.set(p, a);
    renderer.toneMappingExposure = k.exp;
    state.glow = k.glow;
    for (const l of state.listeners) l(k.glow, p);
  }
  apply(0);
  let rainK = 0, sunBase = 0; engine.rainLight = (k) => { rainK = k; sky.setRain(k); };
  let section = null, work = 0;   // 'luz de obra': com o corte aberto à noite, a luz geral sobe para as camadas ficarem legíveis
  engine.onUpdate((dt) => {
    fitShadow();
    sunBase = lastSun; sun.intensity = sunBase * (1 - rainK * 0.82); sun.shadow.intensity = 1 - rainK * 0.55; uGlow.value = Math.max(state.glow, rainK * 0.25);
    work += ((section?.root.visible ? state.glow : 0) - work) * Math.min(1, dt * 3); hemi.intensity = hemiBase + work * 2.6 + rainK * 0.5 * (1 - state.glow); hemi.color.copy(hemiCol).lerp(WARM, work * 0.8); hemi.groundColor.copy(hemiGnd).lerp(WARM, work * 0.5);
    const diff = state.target - state.phase;
    if (Math.abs(diff) > 0.0005) {
      state.phase += Math.sign(diff) * Math.min(Math.abs(diff), dt / 3.2);
      apply(state.phase);
    }
  });
  return {
    state,
    onChange: (fn) => { state.listeners.push(fn); fn(state.glow, state.phase); },
    setSection: (s) => { section = s; },
    setControls: (c) => { controls = c; },
    setNight: (n) => { state.target = n ? 1 : 0; },
    isNight: () => state.target === 1,
  };
}

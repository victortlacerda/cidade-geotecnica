import * as THREE from 'three';
import { EMITTERS } from '../kit/kit.js';
import { uGlow, uTime, uWet } from './realism.js';

// ---------------------------------------------------------------------------
// Efeitos: poeira, fumaça e vapor das máquinas; chuva; sons do canteiro (sintetizados, desligados no início).
// ---------------------------------------------------------------------------
export function createParticles(engine) {
  const N = 700, pos = new Float32Array(N * 3), dat = new Float32Array(N * 4), life = new Float32Array(N), max = new Float32Array(N).fill(1), vel = new Float32Array(N * 3), sz = new Float32Array(N), kind = new Uint8Array(N); let head = 0;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 4).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uGlow, uH: { value: 600 } }, vertexShader: 'attribute vec4 dat; varying vec4 vD; uniform float uH; void main(){ vD = dat; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(dat.x * uH * projectionMatrix[1][1] / max(-p.z, 0.1), 260.0); }',
    fragmentShader: `varying vec4 vD; uniform float uGlow; void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0, a = atan(q.y, q.x) + vD.w * 9.0; float e = smoothstep(1.0, 0.15, r + 0.16 * sin(a * 3.0) + 0.10 * sin(a * 7.0 + 1.0)); vec3 c = mix(vec3(0.46, 0.36, 0.25), mix(vec3(0.11), vec3(0.85), step(1.5, vD.z)), step(0.5, vD.z)); gl_FragColor = vec4(c * mix(1.0, 0.14, uGlow), e * vD.y);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }); mat.userData.noClip = true;
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 20; engine.scene.add(pts);
  const w = new THREE.Vector3(), cam = engine.camera; let cursor = 0; const size = new THREE.Vector2();
  const spawn = (p, k, s, up, L) => { const i = head; head = (head + 1) % N; const r = () => Math.random() - 0.5; pos.set([p.x + r() * s, p.y + r() * 0.2, p.z + r() * s], i * 3); vel.set([r() * 0.5 + 0.25, up * (0.8 + Math.random() * 0.4), r() * 0.5], i * 3); life[i] = max[i] = L * (0.7 + Math.random() * 0.6); sz[i] = s; kind[i] = k; dat[i * 4 + 2] = k; dat[i * 4 + 3] = Math.random(); };
  engine.onUpdate((dt) => {
    engine.renderer.getDrawingBufferSize(size); mat.uniforms.uH.value = size.y / 2; const n = Math.min(EMITTERS.length, 40), wet = uWet.value;
    for (let j = 0; j < n; j++) {
      const e = EMITTERS[cursor = (cursor + 1) % EMITTERS.length]; let on = true; for (let p = e.obj; p; p = p.parent) if (!p.visible) { on = false; break; } if (!on) { e.last = null; continue; }
      w.copy(e.p).applyMatrix4(e.obj.matrixWorld); if (w.distanceToSquared(cam.position) > 130 * 130) { e.last = null; continue; }
      const now = uTime.value, d = e.last ? Math.max(0.001, now - e.t) : 0; const v = d ? Math.hypot(w.x - e.last.x, w.z - e.last.z) / d : 0; (e.last ??= new THREE.Vector3()).copy(w); e.t = now; if (!d || d > 1) continue; const pr = Math.min(1, d * 7);
      if (e.kind === 'wheel') { if (v > 0.6 && v < 40 && wet < 0.4 && w.y < 12 && Math.random() < pr * Math.min(1, v / 3)) spawn(w, 0, 1.3 * e.k, 0.45, 2.4); }
      else if (e.kind === 'smoke') { if (Math.random() < pr * 0.55) spawn(w, 1, 0.34 * e.k, 1.5, 1.5); } else if (Math.random() < pr) spawn(w, 2, 0.9 * e.k, 0.9, 1.9);
    }
    for (let i = 0; i < N; i++) { if (life[i] <= 0) { dat[i * 4 + 1] = 0; continue; } life[i] -= dt; const u = 1 - Math.max(0, life[i]) / max[i]; for (let a = 0; a < 3; a++) pos[i * 3 + a] += vel[i * 3 + a] * dt; vel[i * 3 + 1] *= 1 - 0.5 * dt; dat[i * 4] = sz[i] * (1 + u * 2.6); dat[i * 4 + 1] = (kind[i] === 0 ? 0.30 : kind[i] === 1 ? 0.34 : 0.20) * Math.min(1, u * 7) * (1 - u); }
    g.attributes.position.needsUpdate = g.attributes.dat.needsUpdate = true;
  });
}

export function createRain(engine, controls) {
  const N = 5200, p = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(e, 1));
  const U = { uTime, uC: { value: new THREE.Vector3() }, uS: { value: 40 }, uA: { value: 0 }, uGlow };
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: 'attribute float end; uniform float uTime, uS; uniform vec3 uC; varying float vA; void main(){ vec3 b = vec3(uS, uS * 0.8, uS); vec3 q = position * b; q.y -= uTime * (22.0 + position.x * 8.0); q.x += uTime * 2.0; q = mod(q - uC, b) + uC - b * vec3(0.5, 0.35, 0.5); q.y += end * 0.022 * uS; q.x -= end * 0.002 * uS; vA = end; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }', fragmentShader: 'varying float vA; uniform float uA, uGlow; void main(){ gl_FragColor = vec4(mix(vec3(0.80, 0.86, 0.92), vec3(0.35, 0.40, 0.52), uGlow), uA * (0.12 + 0.30 * vA)); }' })); m.material.userData.noClip = true; m.frustumCulled = false; m.renderOrder = 30; m.visible = false; engine.scene.add(m);
  const st = { on: false, k: 0, listeners: [] };
  engine.onUpdate((dt) => { const d = (st.on ? 1 : 0) - st.k; if (Math.abs(d) > 0.001) { st.k += Math.sign(d) * Math.min(Math.abs(d), dt * 0.45); st.listeners.forEach((f) => f(st.k)); } uWet.value = st.k; U.uA.value = st.k; m.visible = st.k > 0.02; const c = controls.cur; U.uS.value = Math.min(150, Math.max(34, c.dist * 0.9)); U.uC.value.lerpVectors(engine.camera.position, new THREE.Vector3(c.tx, c.ty, c.tz), 0.45); });
  return st;
}

export function createSound(engine, controls, dn, rain) {
  let A = null, on = false; const T = new THREE.Vector3();
  function build() {
    const c = new (window.AudioContext || window.webkitAudioContext)(), out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
    const nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = (type, f, q, gain) => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = gain; s.connect(b).connect(g).connect(out); s.start(Math.random()); return g; };
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 43; const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 170; const eg = c.createGain(); eg.gain.value = 0; const lfo = c.createOscillator(); lfo.frequency.value = 0.4; const lg = c.createGain(); lg.gain.value = 5; lfo.connect(lg).connect(o.frequency); o.connect(lf).connect(eg).connect(out); o.start(); lfo.start();
    return { c, out, nb, engine: eg, rumble: noise('lowpass', 210, 0.6, 0), water: noise('bandpass', 720, 0.5, 0), rain: noise('highpass', 2600, 0.4, 0), wind: noise('bandpass', 330, 0.7, 0.02) };
  }
  const ping = (f, L, vol, type = 'triangle', to = f) => { const { c, out } = A, o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + L); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + L); o.connect(g).connect(out); o.start(t); o.stop(t + L + 0.05); };
  let next = 0, beep = 0;
  engine.onUpdate((dt, t) => {
    if (!A || !on) return; const c = controls.cur, near = Math.max(0, 1 - c.dist / 190), n = A.c.currentTime, set = (g, v) => g.gain.setTargetAtTime(v, n, 0.4); T.set(c.tx, 0, c.tz); const riv = Math.max(0, 1 - Math.abs(c.tz + 78) / 34), night = dn.isNight();
    set(A.engine, 0.075 * near * (night ? 0.35 : 1)); set(A.rumble, 0.09 * near * (night ? 0.4 : 1)); set(A.water, 0.05 * riv * (0.3 + near)); set(A.rain, 0.085 * rain.k);
    if (t > next) { next = t + 0.6 + Math.random() * 2.6; const r = Math.random(); if (night) ping(4100 + Math.random() * 300, 0.07, 0.012, 'sine'); else if (r < 0.45 && rain.k < 0.3) { const f = 2300 + Math.random() * 1500; ping(f, 0.13, 0.018, 'sine', f * 1.35); } else if (r < 0.8) ping(520 + Math.random() * 240, 0.16, 0.03 * near + 0.001, 'triangle', 300); else beep = 4; }
    if (beep > 0 && t % 0.9 < dt) { beep--; ping(1080, 0.3, 0.012 * near + 0.0005, 'square'); }
  });
  return { set(v) { on = v; if (v && !A) A = build(); if (A) { A.c.resume(); A.out.gain.setTargetAtTime(v ? 0.9 : 0, A.c.currentTime, 0.25); } }, get on() { return on; } };
}

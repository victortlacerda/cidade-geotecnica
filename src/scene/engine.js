import * as THREE from 'three';
import { createPipeline } from './realism.js';

export function createEngine(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.info.autoReset = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 2, 1400);
  const updaters = [];
  const clock = new THREE.Clock();
  let running = true;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // qualidade gráfica: 'alta' (sombra 4096, oclusão de ambiente e brilho) ou 'leve' (desenho direto na tela)
  const gfx = { level: 'alta', listeners: [], pipe: null, auto: true, slow: 0, section: null, dof: 0, focus: 100 };
  function setGfx(level, auto = false) {
    gfx.level = level; gfx.auto = auto; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, level === 'alta' ? 1.75 : 1.25)); resize();
    if (!auto) try { localStorage.setItem('gfx', level); } catch { /* sem armazenamento */ }
    gfx.listeners.forEach((f) => f(level));
  }
  gfx.set = setGfx; gfx.onChange = (f) => { gfx.listeners.push(f); f(gfx.level); };
  { let pref = new URLSearchParams(location.search).get('gfx'); if (!pref) try { pref = localStorage.getItem('gfx'); } catch { /* idem */ }
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    if (pref === 'alta' || pref === 'leve') setGfx(pref, false); else setGfx(phone ? 'leve' : 'alta', true); }

  const stats = { frames: 0, last: performance.now(), fps: 0 };
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    const t = clock.elapsedTime;
    for (const u of updaters) u(dt, t);
    renderer.info.reset();
    if (gfx.level === 'alta') { gfx.pipe ??= createPipeline({ renderer, scene, camera }); gfx.pipe.section = gfx.section; gfx.pipe.dof = gfx.dof; gfx.pipe.focus = gfx.focus; gfx.pipe.render(); } else { renderer.setRenderTarget(null); renderer.render(scene, camera); }
    stats.frames++;
    const now = performance.now();
    if (now - stats.last > 1000) { stats.fps = stats.frames * 1000 / (now - stats.last); stats.frames = 0; stats.last = now;
      // no automático, cai para 'leve' se ficar 4 s seguidos abaixo de 24 quadros por segundo
      if (gfx.auto && gfx.level === 'alta' && !document.hidden) { gfx.slow = stats.fps < 24 ? gfx.slow + 1 : 0; if (gfx.slow >= 4) setGfx('leve', true); } }
    requestAnimationFrame(frame);
  }
  return {
    renderer, scene, camera, stats, resize, gfx,
    onUpdate: (fn) => updaters.push(fn),
    start: () => requestAnimationFrame(frame),
  };
}

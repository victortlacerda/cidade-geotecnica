import * as THREE from 'three';
import { box, mat } from './primitives.js';
import { COL } from '../config.js';
import { cached, emitter, P } from './kit.js';

const Y = COL.yellow, D = 0x2b2d31, S = 0x7d8288, WHITE = 0xf2eee6;
const group = (...o) => { const g = new THREE.Group(); o.forEach((x) => g.add(x)); return g; };

// cilindro hidráulico entre dois pontos do plano x-y do grupo pai (camisa pintada + haste cromada)
function ram(parent, z, r, color) {
  const a = cached(`ram-a${r}${color}`, (k) => k.cyl(r, 1, color, 0, 0.5, 0, 'y', P.paint, 10)), b = cached(`ram-b${r}`, (k) => k.cyl(r * 0.55, 1, 0xd5d9de, 0, 0.5, 0, 'y', [0, 0, 0.12, 0.9], 8)); parent.add(a, b);
  return (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), an = Math.atan2(-(x1 - x0), y1 - y0); a.position.set(x0, y0, z); b.position.set(x0, y0, z); a.rotation.z = b.rotation.z = an; a.scale.y = L * 0.58; b.scale.y = L; };
}
const rot = (o, x, y) => { const c = Math.cos(o.rotation.z), s = Math.sin(o.rotation.z); return [o.position.x + x * c - y * s, o.position.y + x * s + y * c]; };

export function excavator(scale = 1) {
  const g = group(cached('ex-base', (k) => { k.track(5.2, 1.05, 1.0, 1.5).track(5.2, 1.05, 1.0, -1.5); k.box(3.2, 0.4, 2.2, D, 0, 0.72, 0, P.dark).cyl(1.05, 0.3, S, 0, 0.98, 0, 'y', P.steel, 20); }));
  const turret = new THREE.Group(); turret.position.y = 1.0; g.add(turret);
  turret.add(cached('ex-tur', (k) => {
    k.prof([[-2.1, 0.12], [1.35, 0.12], [1.35, 0.75], [0.3, 0.95], [0.3, 1.3], [-1.3, 1.42], [-2.1, 1.25]], 2.9, Y); k.prof([[-2.5, 0.2], [-1.85, 0.1], [-1.85, 1.3], [-2.4, 1.2]], 2.7, 0x3a3d42, 0, 0, 0, P.dark, 0.12);
    k.cab(1.55, 1.75, 1.25, 0.55, 1.75, 0.78, Y); for (let i = 0; i < 7; i++) k.box(0.05, 0.42, 0.7, 0x1b1c1f, -1.55 + i * 0.13, 0.85, 1.46, P.dark);
    k.cyl(0.09, 0.6, 0x4b4e54, -1.2, 1.7, -0.9, 'y', P.steel).bar([-0.6, 1.4, 1.35], [-0.6, 1.95, 1.35], 0.05, S, P.steel).bar([-1.9, 1.35, 1.35], [-1.9, 1.95, 1.35], 0.05, S, P.steel).bar([-1.9, 1.95, 1.35], [-0.6, 1.95, 1.35], 0.05, S, P.steel); k.lamps(1.38, 0.55, 1.1);
    k.hose([[0.9, 0.9, -0.35], [1.5, 1.9, -0.3], [2.3, 1.9, -0.35]], 0.05).hose([[0.9, 0.9, -0.85], [1.5, 2.0, -0.9], [2.3, 1.9, -0.85]], 0.05);
  }));
  const boom = new THREE.Group(); boom.position.set(1.6, 1.0, -0.6); turret.add(boom);
  boom.add(cached('ex-boom', (k) => { k.prof([[-0.25, -0.2], [0.2, -0.32], [1.9, 0.18], [4.3, -0.22], [4.55, 0.02], [4.3, 0.24], [2.1, 0.95], [1.5, 0.92], [-0.2, 0.25]], 0.6, Y, 0, 0, 0, P.paint, 0.07); k.cyl(0.2, 0.75, S, 0, 0, 0, 'z').cyl(0.18, 0.75, S, 4.4, 0, 0, 'z'); k.hose([[0.3, 0.35, 0.34], [1.7, 1.0, 0.34], [4.0, 0.35, 0.34]], 0.045); }));
  const stick = new THREE.Group(); stick.position.set(4.4, 0, 0); boom.add(stick);
  stick.add(cached('ex-stick', (k) => { k.prof([[-0.75, 0.1], [-0.6, 0.42], [0.5, 0.36], [3.2, 0.14], [3.25, -0.12], [0.3, -0.24]], 0.46, Y); k.cyl(0.14, 0.6, S, 3.2, 0, 0, 'z'); }));
  const bucket = new THREE.Group(); bucket.position.set(3.2, 0, 0); stick.add(bucket);
  bucket.add(cached('ex-bkt', (k) => { k.prof([[-0.15, 0.18], [0.35, 0.22], [0.85, 0.0], [1.08, -0.45], [0.98, -0.85], [0.8, -0.8], [0.82, -0.45], [0.6, -0.1], [0.1, -0.1], [-0.15, -0.15]], 1.4, 0x3b3e44, 0, 0, 0, P.steel); for (const z of [-0.68, 0.68]) k.prof([[0, 0.1], [0.8, 0.0], [1.0, -0.45], [0.9, -0.85], [0.1, -0.35]], 0.06, 0x4a4d53, 0, 0, z, P.steel, 0.01); for (let i = -2; i <= 2; i++) k.box(0.1, 0.34, 0.14, 0xb0b4ba, 0.86, -0.98, i * 0.32, P.steel, 0, 0, 0.25); }));
  const r1 = ram(turret, -0.22, 0.13, Y), r1b = ram(turret, -0.98, 0.13, Y), r2 = ram(boom, 0, 0.12, Y), r3 = ram(stick, 0, 0.1, Y);
  g.scale.setScalar(scale); emitter(turret, 'smoke', [-1.2, 2.05, -0.9], scale);
  const ph = Math.random() * 6;
  const update = (t) => {
    turret.rotation.y = Math.sin(t * 0.45 + ph) * 0.9;
    boom.rotation.z = 0.55 + 0.22 * Math.sin(t * 1.05 + ph);
    stick.rotation.z = -1.25 + 0.45 * Math.sin(t * 1.05 + ph + 1.2);
    bucket.rotation.z = -0.7 + 0.5 * Math.sin(t * 1.05 + ph + 2.2);
    const b = rot(boom, 1.8, 0.2), s = rot(stick, -0.65, 0.3), k = rot(bucket, 0.25, 0.3); r1(1.2, 0.35, ...b); r1b(1.2, 0.35, ...b); r2(1.75, 1.0, ...s); r3(0.35, 0.5, ...k);
  };
  update(0); return { group: g, update };
}

function truckCab(k, x, color) {
  k.prof([[x - 0.95, 1.15], [x + 0.92, 1.15], [x + 0.95, 2.0], [x + 0.72, 2.95], [x - 0.95, 3.0]], 2.45, color, 0, 0, 0, P.paint, 0.09);
  k.box(0.06, 0.78, 2.15, 0x18242c, x + 0.86, 2.45, 0, P.glass, 0, 0, 0.235); for (const z of [-1, 1]) { k.box(0.95, 0.68, 0.04, 0x18242c, x - 0.02, 2.45, z * 1.225, P.glass); k.box(0.1, 0.5, 0.26, D, x + 0.85, 2.35, z * 1.42, P.dark); k.box(0.7, 0.12, 0.3, D, x, 0.95, z * 1.15, P.dark); }
  k.box(0.08, 0.42, 1.5, 0x26282c, x + 0.95, 1.5, 0, P.dark).box(0.22, 0.32, 2.5, 0x3a3d42, x + 0.98, 1.0, 0, P.dark); k.lamps(x + 1.0, 1.3, 1.0, 0.15); k.cyl(0.08, 1.5, S, x - 1.12, 2.45, 1.05, 'y', P.steel);
  k.box(0.7, 0.14, 0.14, 0xffa02a, x - 0.2, 3.07, 0, P.light);
}
export function dumpTruck(color = Y) {
  const g = group(cached('dt-base', (k) => {
    for (const z of [-0.5, 0.5]) k.box(6.0, 0.28, 0.16, D, 0, 1.15, z, P.dark); truckCab(k, 2.4, WHITE);
    k.cyl(0.32, 0.9, S, 1.0, 0.85, 1.05, 'x', P.steel, 12).box(0.9, 0.5, 0.5, D, 1.0, 0.85, -1.05, P.dark); for (const x of [-2, -0.6, 2.3]) for (const z of [1.1, -1.1]) k.wheel(0.75, 0.46, x, 0.75, z);
    for (const z of [1.1, -1.1]) k.box(2.9, 0.06, 0.52, D, -1.3, 1.62, z, P.dark); k.box(0.06, 0.16, 2.3, 0xc0271c, -2.98, 1.1, 0, P.light);
  }));
  const bed = new THREE.Group(); bed.position.set(-2.8, 1.5, 0); g.add(bed);
  bed.add(cached(`dt-bed${color}`, (k) => {
    k.box(4.1, 0.14, 2.5, color, 2.1, 0.2, 0); for (const z of [-1.3, 1.3]) { k.box(4.2, 1.2, 0.1, color, 2.1, 0.8, z); for (let i = 0; i < 6; i++) k.box(0.12, 1.15, 0.12, color, 0.3 + i * 0.74, 0.78, z * 1.05); k.box(4.3, 0.12, 0.18, color, 2.1, 1.42, z); }
    k.box(0.1, 1.45, 2.6, color, 4.2, 0.92, 0).box(0.1, 1.05, 2.5, color, 0.02, 0.75, 0).box(1.0, 0.1, 2.5, color, 4.6, 1.72, 0);
    const h = new THREE.SphereGeometry(1, 12, 6, 0, 6.3, 0, 1.57); h.scale(2.0, 0.55, 1.22); k.add(h, 0x8a6a48, P.conc, 2.1, 1.0, 0); k.box(4.0, 0.8, 2.45, 0x8a6a48, 2.1, 0.65, 0, P.conc);
  }));
  g.userData.bed = bed; emitter(g, 'wheel', [-2.6, 0.3, 0]); emitter(g, 'smoke', [1.28, 3.3, 1.05], 0.7); return g;
}

export function mixerTruck() {
  const g = group(cached('mx-base', (k) => {
    for (const z of [-0.5, 0.5]) k.box(6.2, 0.28, 0.16, D, 0, 1.1, z, P.dark); truckCab(k, 2.5, WHITE); for (const x of [-2, -0.6, 2.4]) for (const z of [1.05, -1.05]) k.wheel(0.72, 0.44, x, 0.72, z);
    k.box(0.3, 1.6, 1.6, S, 1.2, 1.95, 0, P.steel).box(0.3, 1.9, 1.4, S, -2.6, 2.2, 0, P.steel).cyl(0.35, 0.8, WHITE, 1.0, 1.75, 1.0, 'x'); k.prof([[-3.5, 3.6], [-2.7, 3.9], [-2.7, 3.3], [-3.2, 3.0]], 1.2, S, 0, 0, 0, P.steel); k.bar([-3.2, 3.1, 0], [-3.7, 1.7, 0.3], 0.35, S, P.steel); k.box(0.06, 0.16, 2.2, 0xc0271c, -3.05, 1.05, 0, P.light);
  }));
  const drum = new THREE.Group(); drum.position.set(-0.6, 2.7, 0); drum.rotation.z = -0.2; g.add(drum);
  const body = cached('mx-drum', (k) => {
    const pts = [[0.01, 2.05], [0.75, 2.0], [1.35, 1.0], [1.4, -0.1], [1.0, -1.5], [0.62, -2.2], [0.5, -2.2]].map(([r, y]) => new THREE.Vector2(r, y)).reverse(), l = new THREE.LatheGeometry(pts, 22); k.add(l, COL.orange, P.paint, 0, 0, 0, 0, 0, -Math.PI / 2);
    for (let i = 0; i < 40; i++) { const u = i / 40, x = -1.6 + u * 3.2, r = x < -0.1 ? 1.0 + (x + 1.6) * 0.27 : x < 1 ? 1.4 : 1.4 - (x - 1) * 0.6, a = u * 12; k.box(0.24, 0.06, 0.36, 0xf4f1ea, x, Math.cos(a) * r, Math.sin(a) * r, P.paint, a); }
  }); drum.add(body); g.userData.drum = drum; g.userData.spin = body; emitter(g, 'wheel', [-2.6, 0.3, 0], 0.7); return g;
}

function lattice(k, a, b, w, h, step, c, t = 0.12) {
  // treliça ao longo de x, com banzo superior no meio (seção triangular)
  for (const z of [-w / 2, w / 2]) k.bar([a, 0, z], [b, 0, z], t * 1.3, c); k.bar([a, h, 0], [b, h, 0], t * 1.3, c);
  const n = Math.round(Math.abs(b - a) / step), d = (b - a) / n; for (let i = 0; i < n; i++) { const x = a + i * d; for (const z of [-w / 2, w / 2]) k.bar([x, 0, z], [x + d / 2, h, 0], t * 0.7, c).bar([x + d / 2, h, 0], [x + d, 0, z], t * 0.7, c); k.bar([x, 0, -w / 2], [x, 0, w / 2], t * 0.7, c); }
}
export function towerCrane(h = 28) {
  const g = group(cached(`tc-mast${h}`, (k) => {
    for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) k.box(0.2, h, 0.2, Y, x, h / 2, z); let s = 1;
    for (let y = 0.6; y < h - 1; y += 1.7, s = -s) { for (const q of [-0.7, 0.7]) { k.bar([-0.7, y, q], [0.7, y, q], 0.1, Y).bar([q, y, -0.7], [q, y, 0.7], 0.1, Y).bar([-0.7 * s, y, q], [0.7 * s, y + 1.7, q], 0.08, Y).bar([q, y, -0.7 * s], [q, y + 1.7, 0.7 * s], 0.08, Y); } }
    k.box(4.4, 0.7, 4.4, 0xa9a49a, 0, 0.35, 0, P.conc); for (let y = 1; y < h - 1; y += 0.4) k.bar([-0.35, y, -0.5], [0.35, y, -0.5], 0.04, S, P.steel);
  }));
  const slew = new THREE.Group(); slew.position.y = h; g.add(slew);
  slew.add(cached('tc-slew', (k) => {
    k.cyl(1.05, 0.5, S, 0, 0.1, 0, 'y', P.steel, 18).box(1.7, 1.0, 1.7, Y, 0, 0.7, 0); k.cab(1.5, 1.7, 1.3, 1.5, 0.5, 0.95, Y); const n = k.g.length; lattice(k, 0.8, 19, 1.0, 0.95, 1.5, Y); lattice(k, -0.8, -10, 1.2, 0.5, 1.5, Y); for (let i = n; i < k.g.length; i++) k.g[i].translate(0, 1.35, 0);
    for (let i = 0; i < 3; i++) k.box(0.65, 2.2, 1.5, 0x85827b, -9.6 + i * 0.8, 0.6, 0, P.conc); k.box(1.4, 0.9, 1.0, S, -6.6, 1.95, 0, P.steel); for (const z of [-0.35, 0.35]) k.bar([-0.4, 1.3, z], [0, 4.6, 0], 0.14, Y).bar([0.5, 1.3, z], [0, 4.6, 0], 0.14, Y); k.bar([0, 4.6, 0], [15, 2.35, 0], 0.07, D, P.steel).bar([0, 4.6, 0], [8, 2.35, 0], 0.07, D, P.steel).bar([0, 4.6, 0], [-8.5, 1.9, 0], 0.09, D, P.steel); k.sph(0.16, 0xff3020, 0, 4.75, 0, P.light).sph(0.14, 0xff3020, 19, 2.4, 0, P.light);
  }));
  const trolley = new THREE.Group(); trolley.position.set(10, 1.1, 0); slew.add(trolley); trolley.add(cached('tc-trol', (k) => { k.box(1.1, 0.18, 1.1, D, 0, 0.1, 0, P.dark); for (const x of [-0.4, 0.4]) k.cyl(0.18, 1.2, S, x, 0.1, 0, 'z'); }));
  const line = group(box(0.05, 1, 0.05, D, -0.2, 0, 0), box(0.05, 1, 0.05, D, 0.2, 0, 0)); trolley.add(line);
  const hook = new THREE.Group(); trolley.add(hook); hook.add(cached('tc-hook', (k) => { k.box(0.6, 0.6, 0.4, Y, 0, 0, 0).cyl(0.24, 0.46, S, 0, 0, 0, 'z'); const t = new THREE.TorusGeometry(0.2, 0.06, 6, 12, 4.4); k.add(t, S, P.steel, 0, -0.5, 0); for (const x of [-1, 1]) k.bar([0, -0.6, 0], [x, -1.6, 0], 0.05, D, P.steel); for (let i = 0; i < 9; i++) k.cyl(0.07, 3.4, 0x8a5a3c, 0, -1.72 + (i % 3) * 0.13, -0.4 + i * 0.1, 'x', P.steel, 6); k.box(0.1, 0.5, 1.0, S, 1, -1.65, 0, P.steel).box(0.1, 0.5, 1.0, S, -1, -1.65, 0, P.steel); }));
  const ph = Math.random() * 6;
  return { group: g, update(t) {
    slew.rotation.y = Math.sin(t * 0.12 + ph) * 1.3; trolley.position.x = 11 + 5 * Math.sin(t * 0.3 + ph);
    const drop = 6 + 4 * (0.5 + 0.5 * Math.sin(t * 0.5 + ph)); line.scale.y = drop; line.position.y = -drop / 2 - 0.2; hook.position.y = -drop - 0.3;
  } };
}

export function roller() {
  const g = group(cached('roller', (k) => {
    k.prof([[-2.2, 1.5], [0.4, 1.5], [0.4, 2.4], [-0.6, 2.6], [-2.2, 2.45]], 2.0, Y, 0, 0, 0, P.paint, 0.08).box(2.0, 0.35, 0.3, Y, 1.9, 1.5, 1.45).box(2.0, 0.35, 0.3, Y, 1.9, 1.5, -1.45).box(0.4, 0.5, 3.1, Y, 0.85, 1.5, 0).box(0.35, 0.45, 3.1, Y, 3.1, 1.3, 0);
    k.cyl(1.15, 2.6, 0xa4a8ae, 1.95, 1.15, 0, 'z', P.steel, 28).cyl(0.35, 2.72, D, 1.95, 1.15, 0, 'z', P.dark); k.wheel(1.1, 0.75, -1.55, 1.1, 1.0, Y).wheel(1.1, 0.75, -1.55, 1.1, -1.0, Y);
    k.cab(1.5, 1.6, 1.7, -0.2, 3.0, 0, Y); k.cyl(0.08, 0.7, S, -1.7, 2.85, 0.6, 'y', P.steel); k.lamps(0.62, 2.3, 0.8); for (let i = 0; i < 6; i++) k.box(0.06, 0.5, 1.2, 0x1b1c1f, -2.24, 1.7 + i * 0.12, 0, P.dark, 0, 0, 1.2); k.box(0.3, 0.12, 0.12, 0xffa02a, -0.2, 3.95, 0, P.light);
  })); emitter(g, 'smoke', [-1.7, 3.3, 0.6], 0.7); emitter(g, 'wheel', [-2.2, 0.3, 0], 0.5); return g;
}

export function paver() {
  const g = group(cached('paver', (k) => {
    k.track(4.4, 0.95, 0.5, 1.35).track(4.4, 0.95, 0.5, -1.35); k.box(3.6, 0.9, 2.6, Y, -0.1, 1.35, 0); for (const z of [-1, 1]) k.prof([[1.6, 0.6], [3.4, 0.6], [3.5, 1.7], [1.6, 1.9]], 0.12, Y, 0, 0, z * 1.75).box(1.9, 0.1, 1.7, Y, 2.5, 1.05, z * 0.9, P.paint, z * 0.45); k.box(1.5, 0.35, 2.4, 0x202022, 2.5, 1.35, 0, P.conc);
    k.box(0.9, 0.5, 4.6, 0x3a3d42, -3.0, 0.45, 0, P.steel).box(0.7, 0.35, 4.7, Y, -3.0, 0.85, 0); for (const z of [-1.5, 1.5]) k.box(2.4, 0.2, 0.2, Y, -1.8, 0.9, z); for (let i = 0; i < 12; i++) k.box(0.2, 0.3, 0.06, S, -2.35, 0.4, -2 + i * 0.36, P.steel, 0.5); k.cyl(0.16, 4.2, S, -2.35, 0.4, 0, 'z');
    for (const x of [-1.6, 0.6]) for (const z of [-1.2, 1.2]) k.box(0.08, 1.7, 0.08, D, x, 2.6, z, P.dark); k.box(2.7, 0.12, 2.8, WHITE, -0.5, 3.5, 0).box(0.5, 0.6, 1.4, D, 0.2, 2.1, 0, P.dark).box(0.6, 0.25, 0.6, 0x1f2023, -0.9, 2.1, 0.7, P.cloth).box(0.6, 0.25, 0.6, 0x1f2023, -0.9, 2.1, -0.7, P.cloth); k.cyl(0.1, 0.8, S, 1.2, 2.2, 0.9, 'y', P.steel);
  })); emitter(g, 'steam', [-2.4, 0.5, 0]); return g;
}

export function pilingRig() {
  const mastH = 20, g = group(cached('rig', (k) => {
    k.track(5.4, 1.1, 0.95, 1.85).track(5.4, 1.1, 0.95, -1.85); k.box(3.0, 0.45, 3.0, D, 0, 0.75, 0, P.dark).cyl(1.2, 0.3, S, -0.3, 1.05, 0, 'y', P.steel, 18); k.prof([[-3.1, 1.2], [1.2, 1.2], [1.2, 2.0], [0.3, 2.5], [-3.1, 2.65]], 2.9, Y); k.box(0.7, 1.4, 2.7, 0x3a3d42, -3.3, 1.9, 0, P.dark); k.cab(1.4, 1.7, 1.25, 0.7, 2.6, 0.95, Y);
    for (const x of [2.05, 2.75]) for (const z of [-0.36, 0.36]) k.box(0.14, mastH, 0.14, Y, x, mastH / 2 + 0.8, z); let s = 1; for (let y = 1.2; y < mastH; y += 1.3, s = -s) { for (const z of [-0.36, 0.36]) k.bar([2.4 - 0.35 * s, y, z], [2.4 + 0.35 * s, y + 1.3, z], 0.08, Y); k.bar([2.05, y, -0.36 * s], [2.05, y + 1.3, 0.36 * s], 0.08, Y); }
    for (const z of [-0.5, 0.5]) k.bar([-0.8, 2.4, z], [2.05, mastH - 6, z * 0.5], 0.22, Y).bar([-0.2, 1.8, z], [2.05, 6.5, z * 0.5], 0.17, S, P.steel); k.box(1.8, 0.5, 1.0, D, 2.7, mastH + 1, 0, P.dark).cyl(0.4, 0.3, S, 3.2, mastH + 1.3, 0, 'z', P.steel, 14).cyl(0.35, 0.9, S, -0.9, 2.75, -0.7, 'z', P.steel, 14); k.bar([3.2, mastH + 1.6, 0], [-0.9, 3.0, -0.4], 0.05, D, P.steel); k.hose([[1.2, 2.3, -0.8], [1.9, 6, -0.7], [2.1, 13, -0.6]], 0.07); k.sph(0.16, 0xff3020, 2.7, mastH + 1.45, 0, P.light); k.cyl(0.1, 0.7, S, -2.4, 2.95, 0.9, 'y', P.steel);
  }));
  const aug = new THREE.Group(); aug.position.set(3.2, 0, 0); g.add(aug);
  aug.add(cached('rig-aug', (k) => {
    k.cyl(0.2, 17, S, 0, 8.5, 0, 'y', P.steel, 10); const pos = [], idx = [], N = 220; for (let i = 0; i <= N; i++) { const a = i * 0.42, y = 0.2 + (i / N) * 14.5; pos.push(Math.cos(a) * 0.18, y, Math.sin(a) * 0.18, Math.cos(a) * 0.62, y - 0.04, Math.sin(a) * 0.62); if (i < N) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2, q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); h.setIndex(idx); k.add(h, 0x85888d, P.steel); k.box(1.0, 1.1, 0.9, Y, 0, 17.2, 0).cyl(0.3, 0.6, D, 0, 18.0, 0, 'y', P.dark);
  }));
  emitter(g, 'smoke', [-2.4, 3.4, 0.9]); const ph = Math.random() * 6;
  return { group: g, update(t) { const p = 0.5 + 0.5 * Math.sin(t * 0.35 + ph); aug.position.y = 3 + p * 1.0 - 2.5 + (1 - p) * 3.5; aug.rotation.y = t * 4; } };
}

export function tripodRig() {
  const g = group(cached('tripod', (k) => { for (const a of [0, 2.1, 4.2]) { k.bar([Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], [0, 6.2, 0], 0.13, S, P.steel, true).cyl(0.2, 0.08, D, Math.cos(a) * 2.6, 0.04, Math.sin(a) * 2.6); } for (let i = 0; i < 3; i++) { const a = [0, 2.1, 4.2][i], b = [2.1, 4.2, 6.28][i]; k.bar([Math.cos(a) * 1.7, 2.1, Math.sin(a) * 1.7], [Math.cos(b) * 1.7, 2.1, Math.sin(b) * 1.7], 0.07, S, P.steel, true); } k.cyl(0.22, 0.22, Y, 0, 6.2, 0, 'z', P.steel, 14).cyl(0.05, 6, S, 0, 3, 0, 'y', P.steel, 8).box(0.9, 0.55, 0.6, Y, -2.2, 0.35, 1.4).cyl(0.2, 0.7, S, -2.2, 0.8, 1.4, 'z', P.steel); }));
  const hammer = cached('tri-ham', (k) => k.cyl(0.26, 0.6, 0x3f4248, 0, 0, 0, 'y', P.steel, 14).cyl(0.3, 0.12, Y, 0, 0.2, 0, 'y', P.paint, 14)); hammer.position.y = 2; g.add(hammer);
  const rope = box(0.03, 1, 0.03, D, 0, 4.5, 0); g.add(rope); const ph = Math.random() * 6;
  return { group: g, update(t) { const y = 1.6 + Math.max(0, 0.5 + 0.5 * Math.sin(t * 3.0 + ph)) * 2.2; hammer.position.y = y; rope.scale.y = 6.1 - y; rope.position.y = y + (6.1 - y) / 2; } };
}

export function gantry() {
  const R = 0xc9402a, g = group(cached('gantry', (k) => {
    for (const x of [-7, 7]) { for (const z of [-2.2, 2.2]) k.bar([x + Math.sign(x) * 0.3, 0.8, z * 1.15], [x, 11, z], 0.6, R); k.box(0.6, 0.5, 6.2, R, x + Math.sign(x) * 0.3, 0.65, 0).bar([x, 5, -2.4], [x, 5, 2.4], 0.3, R); for (const z of [-2.7, 2.7]) k.cyl(0.35, 0.4, S, x + Math.sign(x) * 0.3, 0.35, z, 'x', P.steel, 14); }
    for (const z of [-2.2, 2.2]) { k.box(16, 0.16, 0.7, R, 0, 11.5, z).box(16, 0.16, 0.7, R, 0, 10.6, z).box(16, 0.9, 0.12, R, 0, 11.05, z); for (let i = 0; i < 15; i++) k.box(0.08, 0.85, 0.5, R, -7 + i, 11.05, z); } for (let i = 0; i < 40; i++) k.box(0.4, 0.92, 0.02, i % 2 ? 0xf2b705 : 0x1b1c1f, -7.8 + i * 0.4, 11.05, 2.28); k.cab(1.3, 1.6, 1.3, 6.0, 9.4, 2.9, WHITE);
  }));
  const tr = new THREE.Group(); tr.position.y = 10.2; g.add(tr); tr.add(cached('gan-tr', (k) => k.box(1.8, 0.3, 5.0, Y, 0, 0, 0).box(1.2, 0.7, 1.4, Y, 0, 0.45, 0).cyl(0.35, 1.2, S, 0, 0.45, 1.3, 'x', P.steel, 14)));
  const line = group(box(0.05, 1, 0.05, D, -0.2, 0, 0), box(0.05, 1, 0.05, D, 0.2, 0, 0)); tr.add(line);
  const hook = new THREE.Group(); tr.add(hook); hook.add(cached('gan-hk', (k) => { k.box(0.9, 0.6, 0.6, Y, 0, 0, 0); for (const x of [-0.7, 0.7]) k.bar([0, -0.3, 0], [x, -1, 0], 0.05, D, P.steel); k.box(1.7, 0.9, 1.4, 0xbab6ad, 0, -1.4, 0, P.conc); }));
  const ph = Math.random() * 6;
  return { group: g, update(t) { tr.position.x = 5 * Math.sin(t * 0.25 + ph); const drop = 3 + 3.5 * (0.5 + 0.5 * Math.sin(t * 0.55 + ph)); line.scale.y = drop; line.position.y = -drop / 2; hook.position.y = -drop; } };
}

export function dozer() {
  const g = group(cached('dozer', (k) => {
    k.track(4.0, 1.15, 0.75, 1.15).track(4.0, 1.15, 0.75, -1.15); k.prof([[-1.7, 0.7], [1.6, 0.7], [1.6, 1.75], [0.2, 1.95], [-1.7, 1.75]], 1.5, Y); k.cab(1.35, 1.5, 1.5, -0.75, 2.6, 0, Y); k.cyl(0.09, 0.9, S, 0.9, 2.3, 0.3, 'y', P.steel); for (let i = 0; i < 5; i++) k.box(0.05, 0.1, 1.2, 0x1b1c1f, 1.66, 0.9 + i * 0.17, 0, P.dark);
    k.prof([[2.35, 0.08], [2.62, 0.1], [2.42, 0.75], [2.62, 1.5], [2.5, 1.52], [2.26, 0.8]], 3.8, 0x55585e, 0, 0, 0, P.steel, 0.03); for (const z of [-1.35, 1.35]) k.bar([-0.2, 0.55, z * 1.18], [2.35, 0.55, z * 1.18], 0.24, Y).bar([1.3, 1.5, z * 0.45], [2.35, 1.1, z * 0.5], 0.13, 0xd5d9de, P.steel, true); for (const z of [-0.6, 0, 0.6]) k.bar([-2.0, 1.1, z], [-2.45, 0.1, z], 0.14, 0x55585e, P.steel); k.box(0.35, 0.35, 1.7, Y, -2.0, 1.1, 0); k.lamps(1.68, 1.85, 0.55);
  })); g.scale.setScalar(0.9); emitter(g, 'smoke', [0.9, 2.9, 0.3], 0.8); emitter(g, 'wheel', [0, 0.3, 0], 0.6); return g;
}

export function trafficCones(parent, pts) {
  const m = new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 0.9, 12), mat(COL.orange), pts.length), mx = new THREE.Matrix4();
  pts.forEach(([x, y, z], i) => { mx.makeTranslation(x, y + 0.45, z); m.setMatrixAt(i, mx); }); m.castShadow = true; parent.add(m);
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { detail } from '../scene/realism.js';

// ---------------------------------------------------------------------------
// Construtor de peças: junta dezenas de formas numa malha só. A cor vai no vértice e o atributo kp guarda
// (tinta da instância, luz própria à noite, rugosidade, metal). Tudo usa um único material.
// ---------------------------------------------------------------------------
export const P = { paint: [0, 0, 0.42, 0], steel: [0, 0, 0.4, 0.65], dark: [0, 0, 0.72, 0.15], rubber: [0, 0, 0.93, 0], glass: [0, 0, 0.06, 0.2], conc: [0, 0, 0.88, 0], cloth: [0, 0, 0.9, 0], light: [0, 1, 0.3, 0], tint: [1, 0, 0.36, 0], tintCloth: [1, 0, 0.88, 0], skin: [0.5, 0, 0.7, 0] };
const mats = {};
export function kitMaterial(side = THREE.FrontSide) {
  return (mats[side] ??= detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side }), 'kit'));
}
const C = new THREE.Color(), M4 = new THREE.Matrix4(), E = new THREE.Euler(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export function paintGeo(g, color, prop, limb) {
  if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count, c = new Float32Array(n * 3), p = new Float32Array(n * 4); C.set(color);
  for (let i = 0; i < n; i++) { c.set([C.r, C.g, C.b], i * 3); p.set(prop, i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('kp', new THREE.BufferAttribute(p, 4));
  if (limb !== undefined) g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(n).fill(limb), 1));
  g.clearGroups(); return g;
}
export class Kit {
  constructor() { this.g = []; this.limb = undefined; }
  add(g, color, prop = P.paint, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (rx || ry || rz) g.applyMatrix4(M4.makeRotationFromEuler(E.set(rx, ry, rz)));
    g.translate(x, y, z); this.g.push(paintGeo(g, color, prop, this.limb)); return this;
  }
  box(w, h, d, color, x, y, z, prop = P.paint, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, prop, x, y, z, rx, ry, rz); }
  // cilindro com eixo x, y ou z
  cyl(r, h, color, x, y, z, axis = 'y', prop = P.steel, seg = 12, r2 = r) { return this.add(new THREE.CylinderGeometry(r2, r, h, seg), color, prop, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? -Math.PI / 2 : 0); }
  sph(r, color, x, y, z, prop = P.paint, sy = 1, seg = 10) { const g = new THREE.SphereGeometry(r, seg, Math.max(5, seg - 3)); g.scale(1, sy, 1); return this.add(g, color, prop, x, y, z); }
  // perfil lateral (pontos x,y) com espessura em z e quinas chanfradas
  prof(pts, w, color, x = 0, y = 0, z = 0, prop = P.paint, bev = 0.05) {
    const s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, w - 2 * bev), bevelEnabled: bev > 0, bevelSize: bev * 0.8, bevelThickness: bev, bevelOffset: -bev * 0.8, bevelSegments: 1, curveSegments: 6 });
    g.translate(0, 0, -(w - 2 * bev) / 2); return this.add(g, color, prop, x, y, z);
  }
  bar(a, b, t, color, prop = P.paint, round = false) {
    V.set(...a); V2.set(...b); const L = V.distanceTo(V2), g = round ? new THREE.CylinderGeometry(t / 2, t / 2, L, 7) : new THREE.BoxGeometry(t, L, t);
    g.applyMatrix4(M4.makeRotationFromQuaternion(Q.setFromUnitVectors(UP, V2.clone().sub(V).normalize()))); return this.add(g, color, prop, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  hose(pts, t, color = 0x17181b) { const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))); return this.add(new THREE.TubeGeometry(c, 10, t, 5), color, P.rubber); }
  wheel(r, w, x, y, z, hub = 0xd8d5cc) {
    const s = Math.sign(z) || 1; this.cyl(r, w, 0x1d1e21, x, y, z, 'z', P.rubber, 18); this.cyl(r * 0.56, w * 0.12, hub, x, y, z + s * w * 0.48, 'z', P.steel, 12); this.cyl(r * 0.2, w * 0.2, 0x55585e, x, y, z + s * w * 0.52, 'z', P.steel, 8);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; this.box(r * 0.16, r * 0.1, w * 1.02, 0x141517, x + Math.cos(a) * r, y + Math.sin(a) * r, z, P.rubber, 0, 0, a + Math.PI / 2); } return this;
  }
  // esteira: miolo, roletes e sapatas em volta
  track(L, h, w, z, y0 = 0.05) {
    const r = h / 2, y = y0 + r, S = L - h; this.box(S, h * 0.78, w * 0.62, 0x24262a, 0, y, z, P.dark);
    for (const x of [-S / 2, S / 2]) this.cyl(r * 0.84, w * 0.7, 0x34373c, x, y, z, 'z', P.steel, 12);
    for (let i = 0; i < 5; i++) this.cyl(h * 0.16, w * 0.72, 0x55585e, -S / 2 + (S * (i + 0.5)) / 5, y0 + h * 0.2, z, 'z', P.steel, 8);
    const per = 2 * S + Math.PI * h, n = Math.round(per / 0.3); for (let i = 0; i < n; i++) {
      let s = (i / n) * per, x, yy, a; if (s < S) { x = -S / 2 + s; yy = y + r; a = 0; } else if ((s -= S) < Math.PI * r) { a = -s / r; x = S / 2 + Math.sin(-a) * r; yy = y + Math.cos(a) * r; } else if ((s -= Math.PI * r) < S) { x = S / 2 - s; yy = y - r; a = 0; } else { s -= S; a = -s / r; x = -S / 2 - Math.sin(-a) * r; yy = y - Math.cos(a) * r; }
      this.box(0.25, 0.09, w, 0x3a3d42, x, yy, z, P.steel, 0, 0, a);
    } return this;
  }
  cab(w, h, d, x, y, z, color) {
    // cabine: vidro escuro, colunas, teto e retrovisor
    this.box(w * 0.94, h * 0.9, d * 0.94, 0x1c2a33, x, y, z, P.glass); this.box(w * 1.02, h * 0.1, d * 1.04, color, x, y + h * 0.5, z); this.box(w, h * 0.3, d, color, x, y - h * 0.36, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(0.1, h, 0.1, color, x + sx * w * 0.47, y, z + sz * d * 0.47);
    return this.box(0.06, 0.34, 0.2, 0x202226, x + w * 0.56, y + h * 0.16, z + d * 0.62, P.dark);
  }
  lamps(x, y, z, r = 0.12) { for (const s of [-1, 1]) this.cyl(r, 0.08, 0xfff3cf, x, y, z * s, 'x', P.light, 10); return this; }
  geo() { return mergeGeometries(this.g); }
  mesh(side) { return kitMesh(this.geo(), side); }
}
export function kitMesh(g, side) { const m = new THREE.Mesh(g, kitMaterial(side)); m.castShadow = m.receiveShadow = true; return m; }
const cache = new Map();
export function cached(key, build) { if (!cache.has(key)) { const k = new Kit(); build(k); cache.set(key, k.geo()); } return kitMesh(cache.get(key)); }

// fontes de poeira e fumaça, lidas pelo sistema de partículas
export const EMITTERS = [];
export const emitter = (obj, kind, p, k = 1) => EMITTERS.push({ obj, kind, p: new THREE.Vector3(...p), k, last: null });

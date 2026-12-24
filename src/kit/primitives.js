import * as THREE from 'three';

const cache = new Map();
export function mat(hex, o = {}) {
  const k = hex + '|' + (o.r ?? '') + (o.e ?? '') + (o.t ? 't' : '');
  if (!cache.has(k)) {
    cache.set(k, new THREE.MeshStandardMaterial({
      color: hex, roughness: o.r ?? 0.85, metalness: 0,
      emissive: o.e ?? 0x000000, transparent: !!o.t, opacity: o.t ?? 1,
    }));
  }
  return cache.get(k);
}
function fin(m, x, y, z, shadow = true) {
  m.position.set(x, y, z);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
// caixa com quinas chanfradas: a aresta pega um filete de luz, como em peça real (44 triângulos, mesmos atributos da BoxGeometry)
export function chamferBox(w, h, d) {
  const mn = Math.min(w, h, d); if (mn < 0.2) return new THREE.BoxGeometry(w, h, d);
  const c = Math.min(0.09, mn * 0.12), a = [w / 2, h / 2, d / 2], b = a.map((v) => v - c), P = [], N = [], T = [], I = [];
  const poly = (pts, n) => { const o = P.length / 3; const [p0, p1, p2] = pts, e1 = p1.map((v, i) => v - p0[i]), e2 = p2.map((v, i) => v - p0[i]), cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) pts.reverse(); const l = Math.hypot(...n); for (const p of pts) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); T.push(p[0] / w + 0.5, p[1] / h + 0.5); } for (let i = 1; i < pts.length - 1; i++) I.push(o, o + i, o + i + 1); };
  const pt = (ax, s) => { const v = [s[0] * b[0], s[1] * b[1], s[2] * b[2]]; v[ax] = s[ax] * a[ax]; return v; };
  for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3;
    for (const s of [-1, 1]) { const n = [0, 0, 0]; n[ax] = s; poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[ax] = s; q[u] = i; q[v] = j; return pt(ax, q); }), n); }
    for (const i of [-1, 1]) for (const j of [-1, 1]) { const n = [0, 0, 0]; n[u] = i; n[v] = j; const q = (k) => { const r = [0, 0, 0]; r[ax] = k; r[u] = i; r[v] = j; return r; }; poly([pt(u, q(-1)), pt(u, q(1)), pt(v, q(1)), pt(v, q(-1))], n); } }
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) { const q = [i, j, k]; poly([pt(0, q), pt(1, q), pt(2, q)], q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g;
}
export const box = (w, h, d, c, x = 0, y = 0, z = 0) => fin(new THREE.Mesh(chamferBox(w, h, d), mat(c)), x, y, z);
export const cyl = (rt, rb, h, c, x = 0, y = 0, z = 0, seg = 14) => fin(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c)), x, y, z);
export const sph = (r, c, x = 0, y = 0, z = 0, seg = 12) => fin(new THREE.Mesh(new THREE.SphereGeometry(r, seg, seg - 3), mat(c)), x, y, z);
export const cone = (r, h, c, x = 0, y = 0, z = 0, seg = 8) => fin(new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(c)), x, y, z);
export function grp(...kids) { const g = new THREE.Group(); kids.forEach((k) => g.add(k)); return g; }
export function wheel(r, w, x, y, z) {
  const m = cyl(r, r, w, 0x2b2d31, x, y, z, 12);
  m.rotation.x = Math.PI / 2;
  return m;
}
// segmento de x0,z0 a x1,z1 (barra fina)
export function bar(x0, y0, z0, x1, y1, z1, t, c) {
  const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(t, len, t), mat(c));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

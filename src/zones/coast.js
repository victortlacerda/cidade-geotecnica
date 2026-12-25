import * as THREE from 'three';
import { COAST, RIVER, BREAKWATER, COL, rng } from '../config.js';
import { H } from '../scene/terrain.js';
import { Kit, P, kitMesh, kitMaterial, paintGeo, emitter } from '../kit/kit.js';
import { follower } from '../kit/paths.js';
import { makeCar } from '../life/life.js';
import { detail } from '../scene/realism.js';
import * as M from '../kit/machines.js';

// ---------------------------------------------------------------------------
// Zona K e paisagem natural: rodovia litorânea com viaduto e ponte estaiada na foz, túnel rodoviário, porto com
// portêineres e navio, praia com calçadão, molhe com farol e estrada de terra da serra.
// ---------------------------------------------------------------------------
const HX = COAST.hx, W = 0xe9e5da, CC = 0xc4bfb3, ST = 0x8a8f96, WL = RIVER.water;
const sst = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const deckY = (z) => 0.16 + (COAST.deck - 0.16) * sst((COAST.rampA - z) / (COAST.rampA - COAST.rampB));

// faixa varrida ao longo da rodovia: perfil [dx, dy] em relação ao greide
function sweep(prof, za, zb, step, close) {
  const pos = [], id = [], n = prof.length, N = Math.max(1, Math.round(Math.abs(zb - za) / step)), m = close ? n : n - 1;
  for (let i = 0; i < N; i++) { const z = [za + (zb - za) * i / N, za + (zb - za) * (i + 1) / N], y = z.map(deckY); for (let k = 0; k < m; k++) { const a = prof[k], b = prof[(k + 1) % n], o = pos.length / 3; pos.push(HX + a[0], y[0] + a[1], z[0], HX + b[0], y[0] + b[1], z[0], HX + a[0], y[1] + a[1], z[1], HX + b[0], y[1] + b[1], z[1]); id.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(id); g.computeVertexNormals(); return g;
}

export function buildCoast(ctx) {
  const { add, upd, people } = ctx, R = rng(515), root = new THREE.Group(); root.name = 'coast'; add(root);
  const D2 = THREE.DoubleSide, kit = (f, side) => { const k = new Kit(); f(k); const m = kitMesh(k.geo(), side); root.add(m); return m; };
  const asph = detail(new THREE.MeshStandardMaterial({ color: COL.road, roughness: 0.92, side: D2 }), 'asphalt'), conc = detail(new THREE.MeshStandardMaterial({ color: 0xb9b4a8, roughness: 0.9 }), 'concrete');
  const flat = (w, h, d, x, y, z, m = asph) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.receiveShadow = true; root.add(o); return o; };

  // ===== rodovia e viaduto
  { const o = new THREE.Mesh(sweep([[-5, 0.02], [5, 0.02]], 70, COAST.end - 3, 2, false), asph); o.receiveShadow = true; root.add(o); }
  kit((k) => {
    k.add(sweep([[-5.9, 0], [-5.9, -0.45], [-3.2, -1.5], [3.2, -1.5], [5.9, -0.45], [5.9, 0]], 70, COAST.end, 2, true), CC, P.conc);
    for (const s of [-1, 1]) k.add(sweep([[s * 5.0, 0], [s * 5.12, 0.8], [s * 5.4, 0.8], [s * 5.5, 0]], 70, COAST.end, 2, false), W, P.conc);
    k.add(sweep([[-0.28, 0], [-0.12, 0.7], [0.12, 0.7], [0.28, 0]], 50, COAST.end, 2, false), W, P.conc);
    for (let z = 68; z > COAST.end; z -= 5) for (const x of [-2.6, 2.6]) k.add(sweep([[x - 0.1, 0.045], [x + 0.1, 0.045]], z, z - 2.4, 1.2, false), 0xf4f1ea, P.conc);
    // pilares do viaduto: fuste e travessa em forma de T
    for (const z of [22, 8, -8, -22, -34, -122, -133]) { const y = deckY(z) - 1.5, h = H(HX, z); if (y - h < 1.2) continue; k.box(2.2, y - h + 1.6, 1.5, CC, HX, (y + h - 0.8 - 0.8) / 2, z, P.conc).prof([[-1.1, -1.4], [1.1, -1.4], [3.6, 0], [-3.6, 0]], 1.5, CC, HX, y, z, P.conc, 0.03); }
    for (let z = 60; z > -148; z -= 13) for (const s of [-1, 1]) { const y = deckY(z); k.cyl(0.09, 5.4, ST, HX + s * 5.3, y + 3.3, z, 'y', P.steel, 6, 0.06).box(1.5, 0.08, 0.1, ST, HX + s * 4.6, y + 6, z, P.steel).box(0.7, 0.12, 0.26, 0xfff3cf, HX + s * 4.1, y + 5.94, z, P.light); }
  }, D2);
  // ===== ponte estaiada: dois mastros em A, estais em leque nos dois planos
  kit((k) => {
    for (const zt of COAST.towers) {
      const g = Math.min(H(HX, zt), 0), top = 42;
      k.box(21, 2.4, 9, CC, HX, Math.max(g, WL) + 0.5, zt, P.conc);
      for (const s of [-1, 1]) {
        k.bar([HX + s * 8.4, g - 1, zt], [HX + s * 7.2, 9, zt], 2.3, CC, P.conc).bar([HX + s * 7.2, 8.6, zt], [HX + s * 1.5, 29, zt], 1.9, CC, P.conc).bar([HX + s * 0.75, 28, zt], [HX + s * 0.75, top, zt], 1.5, CC, P.conc);
        for (let i = 0; i < 8; i++) for (const d of [-1, 1]) k.bar([HX + s * 1.2, 30 + i * 1.5, zt + d * 0.6], [HX + s * 5.5, COAST.deck + 0.3, zt + d * (3.6 + i * 3.05)], 0.17, 0xf2efe6, P.steel, true);
      }
      k.box(14.6, 1.6, 2, CC, HX, COAST.deck - 2.2, zt, P.conc).box(4, 1.4, 1.9, CC, HX, 28.4, zt, P.conc).cyl(0.18, 0.5, 0xff3b2a, HX, top + 0.3, zt, 'y', P.light, 8);
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; k.sph(0.6 + R() * 0.6, 0x7d7a73, HX + Math.cos(a) * 11.5, Math.max(g, WL - 0.4), zt + Math.sin(a) * 6, P.conc, 0.7, 6); }
    }
  });
  // túnel rodoviário na serra
  kit((k) => { const z = COAST.end, y = COAST.deck; k.box(20, 3.4, 1.4, CC, HX, y + 8.2, z - 0.5, P.conc); for (const s of [-1, 1]) k.box(4.4, 8, 1.4, CC, HX + s * 7.8, y + 3, z - 0.5, P.conc).box(1.2, 5, 9, CC, HX + s * 9.6, y + 1.6, z + 4, P.conc); k.box(11.4, 6.6, 0.4, 0x0c0d0f, HX, y + 3.3, z - 0.9, P.dark); for (const s of [-1, 1]) k.box(0.3, 0.2, 0.3, 0xfff3cf, HX + s * 3, y + 5.8, z + 0.3, P.light); });
  // trânsito
  { const up = [], dn = []; for (let z = 68; z >= COAST.end - 1; z -= 6) { up.push([HX + 2.5, deckY(z) + 0.02, z]); dn.unshift([HX - 2.5, deckY(z) + 0.02, z]); } const path = [...up, ...dn], cs = [0xe9a23b, 0x6fa3c7, 0xf0ede6, 0xc86a5a, 0x4d5560, 0x7ea58a, 0xd9d4c8];
    cs.forEach((c) => { const m = makeCar(c); root.add(m); upd(follower(m, path, 11, { yOff: 0.02 })); }); const t = M.dumpTruck(0x34507a); t.scale.setScalar(0.85); root.add(t); upd(follower(t, path, 9, { yOff: 0.05 }));
    // estrada da margem do rio, do lado de lá
    for (const c of [0xb98fb3, 0xe9a23b, 0xf0ede6]) { const m = makeCar(c); root.add(m); upd(follower(m, [[-48, 0.12, -95.6], [104, 0.12, -95.6], [106, 0.12, -92.6], [-48, 0.12, -92.6]], 8, { yOff: 0.02 })); } }
  // ligações: rua da frente com a rodovia, rua do meio com o porto (por baixo do viaduto), retorno no fim da estrada do rio
  flat(6, 0.12, 6, 114, 0.07, 62); flat(20, 0.12, 7, 121, 0.05, -1.5); { const c = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.12, 28), asph); c.position.set(106, 0.05, -95.5); c.receiveShadow = true; root.add(c); }

  // ===== porto
  const Q = COAST.quay, z0 = COAST.pz0, z1 = COAST.pz1, zc = (z0 + z1) / 2, L = z1 - z0;
  flat(Q - 128, 0.16, L, (Q + 128) / 2, 0.06, zc, conc);
  kit((k) => {
    // cortina do cais, viga de coroamento, defensas e cabeços
    k.box(1, 9.4, L, 0x6f665a, Q + 0.1, -4.4, zc, P.conc).box(2, 1.3, L + 1, CC, Q - 0.3, -0.15, zc, P.conc); for (let z = z0 + 0.4; z < z1; z += 0.8) k.box(0.22, 8.6, 0.36, 0x59534b, Q + 0.68, -4.9, z, P.steel);
    k.box(Q - 113, 6.4, 1, 0x8d877b, (Q + 113) / 2, -2.9, z0 - 0.4, P.conc).box(Q - 138, 7, 1.6, 0x8d877b, (Q + 138) / 2, -3.2, z1 + 0.4, P.conc);
    for (let z = z0 + 4; z < z1; z += 6) k.box(0.7, 2.2, 1.1, 0x17181b, Q + 1.05, -0.9, z, P.rubber).cyl(0.22, 0.6, 0x2b2d31, Q - 0.6, 0.75, z + 3, 'y', P.steel, 10).cyl(0.34, 0.16, 0x2b2d31, Q - 0.6, 1.05, z + 3, 'y', P.steel, 10);
    for (const x of [147.5, 157.5]) k.box(0.16, 0.12, L - 3, 0x55585e, x, 0.2, zc, P.steel);
    // armazém, portaria e cerca
    k.box(15, 6.2, 17, 0xd8d5cc, 137, 3.2, -14.5).box(15.8, 0.3, 17.8, 0x3f6f8f, 137, 6.4, -14.5); for (let i = 0; i < 6; i++) k.box(15.2, 0.35, 0.3, 0x3f6f8f, 137, 6.6, -22 + i * 3); for (let i = 0; i < 3; i++) k.box(0.12, 4.2, 3.6, 0x44515c, 144.6, 2.2, -20 + i * 5.4); k.box(3, 2.8, 2.4, W, 131, 1.5, -3.8, P.conc).box(8, 0.35, 4, 0xf2b705, 129.5, 4.6, -1).cyl(0.14, 4.6, ST, 133, 2.3, -1).cyl(0.14, 4.6, ST, 126.6, 2.3, -4.4);
    for (let z = z0 + 2; z < -5; z += 2.5) k.box(0.08, 2.2, 0.08, ST, 128.3, 1.1, z, P.steel).box(0.04, 0.05, 2.5, ST, 128.3, 2.1, z + 1.25, P.steel).box(0.04, 0.05, 2.5, ST, 128.3, 1.2, z + 1.25, P.steel);
    for (const z of [-50, -27]) { k.cyl(0.22, 16, ST, 146, 8, z, 'y', P.steel, 8, 0.12); for (let i = 0; i < 4; i++) k.box(0.5, 0.35, 0.5, 0xfff3cf, 146 + (i % 2 ? 0.5 : -0.5), 16, z + (i > 1 ? 0.5 : -0.5), P.light); }
  });
  // contêineres
  const CTC = [0xb5452f, 0x2f6a94, 0x3b7a55, 0xd08a2c, 0x7a7f86, 0xd9d4c8, 0x6a3f63], ctn = (k, x, y, z, c, alongX) => { const w = alongX ? 6 : 2.4, d = alongX ? 2.4 : 6; k.box(w, 2.5, d, c, x, y + 1.26, z); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) alongX ? k.box(0.16, 2.2, 0.06, c, x - 2.6 + i * 0.86, y + 1.26, z + s * 1.21) : k.box(0.06, 2.2, 0.16, c, x + s * 1.21, y + 1.26, z - 2.6 + i * 0.86); };
  kit((k) => { for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) { if (a === 3) continue; const n = 1 + Math.floor(R() * 4); for (let h = 0; h < n; h++) ctn(k, 131.6 + a * 2.7, 0.14 + h * 2.52, -56.5 + b * 7, CTC[Math.floor(R() * 7)], false); } });
  const cranes = [];
  for (const [i, z] of [-47, -20].entries()) {
    const g = new THREE.Group(), k = new Kit(), B = 0x2f6fa8; // portêiner: pórtico, lança sobre o navio, cabine e estais
    for (const x of [147.5, 157.5]) { for (const s of [-1, 1]) k.box(0.9, 19, 0.9, B, x, 9.8, s * 5).box(1.3, 0.9, 2.4, 0x2b2d31, x, 0.7, s * 5, P.dark); k.box(0.8, 0.9, 10, B, x, 5.5, 0).box(0.8, 0.9, 10, B, x, 19, 0); }
    for (const s of [-1, 1]) k.box(10, 0.8, 0.7, B, 152.5, 11, s * 5).bar([147.5, 11, s * 5], [157.5, 19, s * 5], 0.45, B).box(42, 1.2, 0.6, B, 160, 19.8, s * 1.8).bar([157.5, 19, s * 4], [157.5, 29, 0], 0.6, B).bar([157.5, 29, 0], [177, 20.4, s * 1.8], 0.2, W, P.steel, true).bar([157.5, 29, 0], [168, 20.4, s * 1.8], 0.2, W, P.steel, true).bar([157.5, 29, 0], [141, 20.4, s * 1.8], 0.2, W, P.steel, true);
    k.box(6, 2.6, 4, W, 145, 21.6, 0).cyl(0.12, 0.4, 0xff3b2a, 157.5, 29.4, 0, 'y', P.light, 8); for (let x = 141; x <= 180; x += 4.3) k.box(0.3, 0.3, 3.6, B, x, 20.3, 0);
    const m = kitMesh(k.geo()); g.add(m); const tr = new THREE.Group(), kt = new Kit(); kt.box(2.6, 0.9, 3.4, 0xf2b705, 0, 19, 0).box(1.6, 1.8, 1.6, W, 2, 17.8, 0).box(1.4, 1, 1.4, 0x1c2a33, 2.15, 17.6, 0, P.glass); tr.add(kitMesh(kt.geo())); const ld = new THREE.Group(), kl = new Kit(); kl.box(2.4, 0.3, 6, 0xf2b705, 0, 2.7, 0); ctn(kl, 0, 0, 0, CTC[i * 2], false); ld.add(kitMesh(kl.geo())); tr.add(ld); const rp = new Kit(); for (const x of [-0.9, 0.9]) for (const zz of [-1.6, 1.6]) rp.box(0.05, 1, 0.05, 0x222222, x, 0.5, zz, P.dark); const ropes = kitMesh(rp.geo()); tr.add(ropes); g.add(tr); g.position.z = z; root.add(g); cranes.push({ tr, ld, ropes, o: i * 9 });
  }
  upd((dt, t) => cranes.forEach((c) => { const p = ((t + c.o) % 20) / 20, s = (a, b) => sst((p - a) / (b - a)), out = s(0.18, 0.42) - s(0.68, 0.92); c.tr.position.x = 152.5 + 15.5 * out; const y = 0.4 + 13 * (s(0, 0.18) - s(0.42, 0.56) * 0.75 + s(0.56, 0.68) * 0.75 - s(0.92, 1)); c.ld.position.y = y; c.ropes.position.y = y + 2.8; c.ropes.scale.y = 18.6 - y - 2.8; }));
  { const g = M.gantry(); g.group.scale.setScalar(0.95); g.group.position.set(136, 0.1, -29); root.add(g.group); upd((d, t) => g.update(t + 4)); const tk = M.dumpTruck(0xd9d4c8); tk.scale.setScalar(0.85); root.add(tk); upd(follower(tk, [[151, 0.16, -5], [151, 0.16, -57], [154, 0.16, -57], [154, 0.16, -5]], 5)); }

  // ===== navios e barcos
  const hull = (Lh, B, y0, y1, bow, fl = 0.1) => { const s = new THREE.Shape(), b = B / 2; s.moveTo(-Lh / 2, -b * 0.86); s.lineTo(-Lh / 2, b * 0.86); s.quadraticCurveTo(-Lh / 2 + 3, b, -Lh / 2 + 6, b); s.lineTo(Lh / 2 - bow, b); s.quadraticCurveTo(Lh / 2 - bow * 0.3, b * 0.75, Lh / 2, 0); s.quadraticCurveTo(Lh / 2 - bow * 0.3, -b * 0.75, Lh / 2 - bow, -b); s.lineTo(-Lh / 2 + 6, -b); s.quadraticCurveTo(-Lh / 2 + 3, -b, -Lh / 2, -b * 0.86); const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false, curveSegments: 10 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = p.getZ(i) / (y1 - y0), k = 1 - fl * (1 - f); p.setXY(i, p.getX(i) * (1 - fl * 0.35 * (1 - f)), p.getY(i) * k); } g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); g.computeVertexNormals(); return g; };
  const float = (m, x, z, ry, a = 0.05) => { const g = new THREE.Group(); g.add(m); g.position.set(x, WL, z); g.rotation.y = ry; root.add(g); const ph = R() * 6; upd((dt, t) => { g.position.y = WL + Math.sin(t * 0.8 + ph) * a; m.rotation.x = Math.sin(t * 0.6 + ph) * a * 0.12; }); return g; };
  { const k = new Kit(); k.add(hull(64, 12, -4.2, 0.4, 13, 0.25), 0x8f2f24, P.paint).add(hull(66, 12.4, 0.4, 5, 14, 0.03), 0x1f3550, P.paint).add(hull(65, 11.6, 4.9, 5.15, 14, 0), 0x6f5a4a, P.conc); k.box(7, 11, 10.6, W, -25, 10.4, 0).box(8, 0.4, 12.4, W, -25, 13.4, 0).box(5, 2.2, 11.8, W, -24, 16.6, 0).box(0.3, 1.1, 11, 0x17222a, -21.4, 16.8, 0, P.glass).cyl(1.2, 5, 0x1f3550, -29.4, 13.6, 0, 'y', P.paint, 14).cyl(0.14, 5, ST, -24, 20, 0).cyl(0.14, 6, ST, 27, 8, 0); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(0.1, 0.7, 1, 0x17222a, -21.4, 7 + i * 2.6, s * 3, P.glass);
    for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) { const n = 1 + Math.floor(R() * 3); for (let h = 0; h < n; h++) ctn(k, -16.5 + a * 6.5, 5.15 + h * 2.52, -3.9 + b * 2.6, CTC[Math.floor(R() * 7)], true); } const m = kitMesh(k.geo()); float(m, Q + 8.4, -30, Math.PI / 2, 0.06).name = 'k-ship'; emitter(m, 'smoke', new THREE.Vector3(-29.4, 16.4, 0), 3); }
  const boat = (c, sail) => { const k = new Kit(); k.add(hull(sail ? 6.5 : 9, sail ? 2.1 : 3.2, -0.5, sail ? 0.7 : 1.1, 3, 0.3), c, P.paint); if (sail) { k.cyl(0.06, 8, ST, 0.4, 4.6, 0); const t = (pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; }; k.add(t([0.3, 1.3, 0, -2.9, 1.3, 0.5, 0.3, 8.4, 0]), 0xf6f3ea, P.cloth).add(t([0.6, 7.6, 0, 3, 0.9, 0.3, 0.6, 1.2, 0]), 0xf6f3ea, P.cloth); } else k.box(2.6, 1.9, 2.2, W, -1, 2, 0).box(2.7, 0.6, 2.25, 0x17222a, -0.9, 2.3, 0, P.glass).cyl(0.3, 1.4, 0x2b2d31, -2.8, 2, 0).cyl(0.05, 2.4, ST, -1, 4, 0); return kitMesh(k.geo(), D2); };
  for (const [x, z, a, c, s] of [[182, 22, 0.6, 0xf0ede6, 1], [196, 48, 2.2, 0x2f6a94, 1], [172, 56, -0.7, 0xf0ede6, 1], [186, -72, 2.9, 0xb5452f, 0], [168, 34, 1.4, 0x3b7a55, 0]]) { const g = float(boat(c, s), x, z, a, 0.09); if (!s && z < 0) upd((d, t) => { g.position.x = 188 + Math.cos(t * 0.05) * 7; g.position.z = -50 + Math.sin(t * 0.05) * 22; g.rotation.y = -t * 0.05 - Math.PI / 2; }); }
  kit((k) => { for (const [x, z, c] of [[176, -66, 0xc0301f], [190, -40, 0x2f8a4a], [178, 6, 0xc0301f]]) k.cyl(0.8, 1.2, c, x, WL + 0.4, z, 'y', P.paint, 12).cyl(0.14, 2.4, c, x, WL + 2, z).sph(0.24, 0xff5a3a, x, WL + 3.3, z, P.light); });

  // ===== praia: calçadão, coqueiros, guarda-sóis, quiosques, posto salva-vidas
  const zb0 = 5, zb1 = 69.5, inst = (geo, L2, side, col) => { const m = new THREE.InstancedMesh(geo, kitMaterial(side), L2.length), M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(); L2.forEach(([x, y, z, sc, ry = 0, cl], i) => { m.setMatrixAt(i, M4.compose(p.set(x, y, z), q.setFromEuler(e.set(0, ry, 0)), s.setScalar(sc))); m.setColorAt(i, c.set(cl ?? (col ? col[i % col.length] : 0xffffff))); }); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
  { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.fillStyle = '#d9d4c6'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#3f3d3a'; for (const o of [0, 64]) { c.beginPath(); for (let y = 0; y <= 128; y += 4) c.lineTo(o + 16 + 14 * Math.sin(y / 128 * 6.283), y); for (let y = 128; y >= 0; y -= 4) c.lineTo(o + 44 + 14 * Math.sin(y / 128 * 6.283), y); c.fill(); } const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.4, 18); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const mt = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); mt.userData.plain = true; const o = new THREE.Mesh(new THREE.PlaneGeometry(4, zb1 - zb0), mt); o.rotation.x = -Math.PI / 2; o.position.set(130.2, 0.32, (zb0 + zb1) / 2); o.receiveShadow = true; root.add(o); }
  kit((k) => {
    k.box(4.4, 1.2, zb1 - zb0, CC, 130.2, -0.3, (zb0 + zb1) / 2, P.conc).box(1.8, 0.1, zb1 - zb0, 0x9c4a38, 127, 0.1, (zb0 + zb1) / 2, P.conc);
    for (let z = zb0 + 4; z < zb1; z += 9) k.box(0.5, 0.45, 1.8, 0x9a7a50, 128.7, 0.55, z, P.conc);
    for (const z of [14, 36, 58]) { k.cyl(2.3, 0.2, 0xa98556, 135, 0.55, z, 'y', P.conc, 16).cyl(1.3, 1.2, 0xb98f5a, 135, 1.2, z, 'y', P.conc, 14).cyl(3, 1.5, 0x9c8347, 135, 3.4, z, 'y', P.cloth, 14, 0.2); for (let i = 0; i < 6; i++) k.cyl(0.07, 2.6, 0x7a5a34, 135 + Math.cos(i * 1.047) * 2.2, 1.8, z + Math.sin(i * 1.047) * 2.2, 'y', P.conc, 6); }
    const lx = 141, lz = 25; for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar([lx + a * 1.3, -0.7, lz + b * 1.3], [lx + a, 2.4, lz + b], 0.16, W); k.box(2.6, 0.14, 2.6, W, lx, 2.4, lz).box(2, 1.7, 2, 0xc0392b, lx, 3.3, lz).box(2.06, 0.7, 1.5, 0x17222a, lx, 3.5, lz, P.glass).box(2.8, 0.14, 2.8, W, lx, 4.25, lz).cyl(0.04, 2, ST, lx, 5.2, lz).box(0.9, 0.5, 0.04, 0xf2b705, lx + 0.45, 5.9, lz, P.cloth);
    for (const z of [44, 50]) k.cyl(0.07, 2.6, W, 138.5, 1, z); for (let i = 0; i < 5; i++) k.box(0.03, 0.03, 6, W, 138.5, 1.5 + i * 0.18, 47, P.cloth);
  });
  { const k = new Kit(), pts = [[0, 0], [0.12, 1.6], [0.35, 3.2], [0.7, 4.7], [1.1, 6]]; pts.slice(1).forEach((p, i) => k.bar([pts[i][0], pts[i][1], 0], [p[0], p[1], 0], 0.3 - i * 0.035, 0x7d6a52, P.conc, true));
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + 0.2, c = Math.cos(a), s = Math.sin(a), dr = 0.7 + (i % 3) * 0.35, pos = [], id = [], n = 6; for (let j = 0; j <= n; j++) { const f = j / n, r = 2.9 * f, y = 6 + 0.9 * Math.sin(f * 2.2) - dr * 1.9 * f * f, w = 0.5 * Math.sin(Math.PI * Math.min(1, 0.14 + f * 0.86)) + 0.03; pos.push(1.1 + c * r - s * w, y - 0.22, s * r + c * w, 1.1 + c * r, y, s * r, 1.1 + c * r + s * w, y - 0.22, s * r - c * w); if (j < n) { const o = j * 3; id.push(o, o + 1, o + 3, o + 1, o + 4, o + 3, o + 1, o + 2, o + 4, o + 2, o + 5, o + 4); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(id); g.computeVertexNormals(); k.add(g, i % 2 ? 0x55742c : 0x6a8836, P.cloth); }
    for (let i = 0; i < 4; i++) k.sph(0.17, 0x6b4a26, 1.1 + Math.cos(i * 1.6) * 0.25, 5.8, Math.sin(i * 1.6) * 0.25, P.conc, 1, 6);
    const L2 = []; for (let z = zb0 + 2; z < zb1; z += 5.6) L2.push([128 + R() * 0.3, 0.1, z, 0.85 + R() * 0.35, R() * 6.28]); for (let i = 0; i < 16; i++) { const x = 133.5 + R() * 5, z = zb0 + R() * (zb1 - zb0); L2.push([x, H(x, z) - 0.1, z, 0.75 + R() * 0.45, R() * 6.28]); } inst(k.geo(), L2, D2); }
  { const k = new Kit(); k.cyl(0.04, 2.3, 0xe8e4da, 0, 1.1, 0, 'y', P.steel, 6); const c = new THREE.ConeGeometry(1.25, 0.55, 8, 1, true); k.add(c, 0xffffff, P.tint, 0, 2.2, 0); k.box(0.6, 0.06, 1.4, 0xffffff, 0.9, 0.3, 0.2, P.tint).box(0.6, 0.06, 0.7, 0xffffff, 0.9, 0.55, -0.7, P.tint, 0.8); const L2 = []; for (let i = 0; i < 46; i++) { const z = zb0 + 3 + R() * (zb1 - zb0 - 6), x = 138.5 + R() * 6; if (Math.hypot(x - 141, z - 25) < 3 || (z > 42 && z < 52 && x < 142)) continue; L2.push([x, H(x, z), z, 0.9 + R() * 0.2, R() * 6.28]); } inst(k.geo(), L2, D2, [0xd8453a, 0xf2b705, 0x2f8fb8, 0xf4f1ea, 0x3f9a6a, 0xe8742c]); }
  for (let i = 0; i < 14; i++) { const x = 137 + R() * 8.5, z = zb0 + 4 + R() * 56; people.push({ x, z, x2: x + (R() - 0.5) * 3, z2: z + (R() - 0.5) * 14, kind: 'walk' }); }
  for (let i = 0; i < 7; i++) people.push({ x: 129.6 + R() * 1.6, z: 8 + i * 8.5, x2: 129.6 + R() * 1.6, z2: 14 + i * 8, kind: 'walk', y: 0.32 }); for (let i = 0; i < 4; i++) people.push({ x: 149.6, z: -54 + i * 13, x2: 155, z2: -50 + i * 13, kind: 'work' });

  // ===== molhe de enrocamento, farol e pedras do costão
  { const g = new THREE.IcosahedronGeometry(1, 0); paintGeo(g, 0xffffff, [1, 0, 0.88, 0]); g.computeVertexNormals(); const L2 = [], RC = [0x8d8a83, 0x77736b, 0x9b958a, 0x6b6a66]; for (let i = 0; i < BREAKWATER.length - 1; i++) { const [a, b] = [BREAKWATER[i], BREAKWATER[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (let k = 0; k < l * 6; k++) { const f = R(), o = (R() + R() - 1) * 6, x = a[0] + (b[0] - a[0]) * f + nx * o, z = a[1] + (b[1] - a[1]) * f + nz * o; L2.push([x, H(x, z) + 0.05, z, 0.55 + R() * 0.6, R() * 6.28, RC[Math.floor(R() * 4)]]); } }
    for (let t = 0, n = 0; t < 5000 && n < 170; t++) { const x = 118 + R() * 42, z = -203 + R() * 92, h = H(x, z); if (h < 1.6 && h > -2.2) { L2.push([x, h, z, 0.5 + R() * 1.3, R() * 6.28, RC[Math.floor(R() * 4)]]); n++; } } inst(g, L2, THREE.FrontSide);
    const [fx, fz] = BREAKWATER[3]; kit((k) => { k.cyl(3.2, 1.6, CC, fx, 1.4, fz, 'y', P.conc, 18); for (let i = 0; i < 5; i++) k.cyl(1.5 - i * 0.12, 2.2, i % 2 ? 0xc0392b : W, fx, 3.3 + i * 2.2, fz, 'y', P.paint, 18, 1.38 - i * 0.12); k.cyl(1.5, 0.25, 0x2b2d31, fx, 13.4, fz, 'y', P.steel, 18).cyl(0.7, 1.5, 0xfff3cf, fx, 14.2, fz, 'y', P.light, 14).cyl(1.1, 0.9, 0xc0392b, fx, 15.4, fz, 'y', P.paint, 14, 0.1); }); }

  // ===== estrada de terra que sobe a serra entre as zonas F e H, até a torre de telecomunicações
  const RD = [[-1.5, -97], [-1.5, -112], [-1.6, -126], [-1.8, -140], [-1.8, -147]];
  // o traçado sobe com rampa constante de 14%, acompanhando a encosta, com curvas de retorno nas pontas
  { let [x, z] = RD[4], dir = 1, hx = 0, hz = -1; for (let i = 0; i < 90 && H(x, z) < 17; i++) { const gx = (H(x + 2.5, z) - H(x - 2.5, z)) / 5, gz = (H(x, z + 2.5) - H(x, z - 2.5)) / 5, g = Math.hypot(gx, gz) || 1e-3, s = Math.min(1, 0.14 / g), c = Math.sqrt(1 - s * s) * dir, ux = gx / g, uz = gz / g; let tx = ux * s - uz * c, tz = uz * s + ux * c; if (g < 0.05) { tx = 0.5 * dir; tz = -0.86; } hx = hx * 0.55 + tx * 0.45; hz = hz * 0.55 + tz * 0.45; const l = Math.hypot(hx, hz); x += hx / l * 3; z += hz / l * 3; if (x > 40 && dir > 0) dir = -1; if (x < -44 && dir < 0) dir = 1; if (i % 2) RD.push([x, z]); } }
  const pt = new THREE.CatmullRomCurve3(RD.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(260);
  { const pos = [], nor = [], uv = [], cl = [], id = []; pt.forEach((p, i) => { const a = pt[Math.max(0, i - 1)], b = pt[Math.min(260, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; for (let k = 0; k <= 4; k++) { const o = (k / 4 - 0.5) * 4.4, x = p.x + nx * o, z = p.z + nz * o; pos.push(x, Math.max(H(x, z), H(p.x, p.z) - 0.3) + 0.12, z); nor.push(0, 1, 0); cl.push(0.66, 0.50, 0.33); } if (i < 260) for (let k = 0; k < 4; k++) { const o = i * 5 + k; id.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); } }); void uv; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(id); const m = new THREE.Mesh(g, detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: D2 }), 'profile')); m.receiveShadow = true; root.add(m); }
  { const [x, z] = RD[RD.length - 1], y = H(x, z); kit((k) => { for (let i = 0; i < 6; i++) { const w = 1.6 - i * 0.24, v = 1.6 - (i + 1) * 0.24; for (const a of [-1, 1]) for (const b of [-1, 1]) k.bar([x + a * w, y + i * 3 - 0.4, z + b * w], [x + a * v, y + i * 3 + 3, z + b * v], 0.14, i % 2 ? W : 0xc0392b); for (const s of [-1, 1]) k.bar([x - w, y + i * 3, z + s * w], [x + v, y + i * 3 + 3, z + s * v], 0.08, ST, P.steel).bar([x + s * w, y + i * 3, z - w], [x + s * v, y + i * 3 + 3, z + v], 0.08, ST, P.steel); } k.cyl(0.6, 0.3, W, x + 0.9, y + 15, z, 'x', P.paint, 14).cyl(0.5, 0.3, W, x, y + 13, z + 1, 'z', P.paint, 14).cyl(0.12, 0.4, 0xff3b2a, x, y + 18.3, z, 'y', P.light, 8).box(2.4, 2, 2, W, x + 3.4, H(x + 3.4, z) + 0.9, z, P.conc); }); }
  { const tk = M.dumpTruck(); tk.scale.setScalar(0.8); root.add(tk); upd(follower(tk, RD, 3.2, { loop: false, yOff: 0.15, hFn: (x, z) => H(x, z) })); }
  return { near: (x, z) => z < -94 && pt.some((p) => Math.abs(p.x - x) < 4.2 && Math.abs(p.z - z) < 4.2) };
}

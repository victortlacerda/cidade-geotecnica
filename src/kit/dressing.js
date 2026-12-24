import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, P, kitMesh, paintGeo } from './kit.js';
import { ZONE_RECT, RIVER, BRIDGE, COFFER, TUNNEL, rng, REMOTE_DZ } from '../config.js';
import { H } from '../scene/terrain.js';

// ---------------------------------------------------------------------------
// Ambientação: canteiros (tapume, vergalhões, paletes, contêiner...), margens do rio, marcas de pneu
// e a junção dos objetos fixos numa malha por trecho da cidade.
// ---------------------------------------------------------------------------
const S = 0x7d8288, W = 0xe9e5da;
const PROPS = [
  [5.6, 1.4, (k) => { for (let i = 0; i < 26; i++) k.cyl(0.035, 5.4, 0x8a5236, 0, 0.2 + Math.floor(i / 9) * 0.07, -0.32 + (i % 9) * 0.08, 'x', P.steel, 5); for (const x of [-2, 0, 2]) k.box(0.14, 0.16, 1.1, 0x8a6a44, x, 0.08, 0, P.conc).box(0.05, 0.24, 0.75, 0x55585e, x + 0.3, 0.27, 0, P.steel); }],
  [3.0, 1.6, (k) => { for (const x of [-0.8, 0.8]) { for (let i = 0; i < 3; i++) k.box(1.3, 0.05, 0.14, 0x9a7a50, x, 0.14, -0.5 + i * 0.5, P.conc); for (let i = 0; i < 3; i++) k.box(0.1, 0.12, 1.2, 0x8a6a44, x - 0.55 + i * 0.55, 0.06, 0, P.conc); for (let l = 0; l < 5; l++) for (let i = 0; i < 4; i++) k.box(0.58, 0.15, 0.52, l % 2 ? 0xb9b5ab : 0xc9c5ba, x + (i % 2 ? 0.31 : -0.31), 0.25 + l * 0.15, (i > 1 ? 0.28 : -0.28), P.conc, 0, (i + l) * 0.03); } }],
  [3.2, 1.5, (k) => { for (const x of [-0.85, 0.85]) { k.box(1.35, 0.12, 1.2, 0x8a6a44, x, 0.06, 0, P.conc); for (let l = 0; l < 6; l++) for (let i = 0; i < 5; i++) k.box(0.24, 0.17, 1.1, [0xa9543a, 0xb8603f, 0x9c4c34][(i + l) % 3], x - 0.52 + i * 0.26, 0.21 + l * 0.18, 0, P.conc); } }],
  [6.3, 2.8, (k) => { const c = 0x2c6e8f; k.box(6.0, 2.5, 2.4, c, 0, 1.4, 0); for (let i = 0; i < 24; i++) for (const z of [-1.22, 1.22]) k.box(0.12, 2.3, 0.05, c, -2.88 + i * 0.25, 1.4, z); k.box(0.95, 2.0, 0.08, W, -1.9, 1.2, 1.25).box(1.3, 0.8, 0.09, 0x1b2a33, 0.6, 1.6, 1.25, P.glass).box(1.4, 0.06, 0.16, W, 0.6, 1.16, 1.27).box(0.8, 0.55, 0.4, W, 2.2, 1.9, 1.4).box(6.1, 0.12, 2.5, W, 0, 2.7, 0); for (const x of [-2.8, 2.8]) k.box(0.3, 0.16, 2.3, 0x55585e, x, 0.08, 0, P.conc); }],
  [2.6, 1.3, (k) => { for (const x of [-0.62, 0.62]) { k.box(1.05, 2.1, 1.05, 0x2f78a8, x, 1.1, 0).box(0.8, 1.75, 0.05, 0xdfe6ea, x, 1.02, 0.54).box(1.12, 0.12, 1.12, W, x, 2.2, 0).cyl(0.05, 0.5, S, x + 0.4, 2.4, -0.4); } }],
  [4.4, 1.3, (k) => { for (let l = 0; l < 4; l++) for (let i = 0; i < 5; i++) k.box(4.2, 0.07, 0.2, [0xb08a58, 0xa47e4e, 0xbd9763][(i * 2 + l) % 3], (i % 2) * 0.08, 0.16 + l * 0.09, -0.44 + i * 0.22, P.conc); for (const x of [-1.5, 1.5]) k.box(0.12, 0.12, 1.2, 0x8a6a44, x, 0.06, 0, P.conc); }],
  [4.4, 1.8, (k) => { for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const g = new THREE.CylinderGeometry(0.24, 0.24, 4.2, 14, 1, true); k.add(g, 0xc9c4b8, P.conc, 0, 0.24 + r * 0.42, -0.72 + i * 0.48 + r * 0.24, 0, 0, Math.PI / 2); const q = new THREE.TorusGeometry(0.21, 0.035, 6, 14); for (const x of [-2.1, 2.1]) k.add(q.clone(), 0xaaa599, P.conc, x, 0.24 + r * 0.42, -0.72 + i * 0.48 + r * 0.24, 0, Math.PI / 2, 0); } }],
  [2.2, 1.2, (k) => { k.box(1.9, 1.1, 0.95, 0xe0a020, 0, 0.75, 0).box(1.7, 0.16, 0.85, 0x2b2d31, 0, 0.14, 0, P.dark); for (let i = 0; i < 6; i++) k.box(0.05, 0.6, 0.02, 0x1b1c1f, -0.6 + i * 0.1, 0.8, 0.49, P.dark); k.cyl(0.05, 0.4, S, 0.6, 1.45, 0).box(0.3, 0.25, 0.03, 0x2b2d31, 0.55, 0.95, 0.49, P.dark); }],
  [2.4, 0.4, (k) => { for (const x of [-0.95, 0.95]) k.box(0.09, 2.3, 0.09, 0x8a6a44, x, 1.15, 0, P.conc); k.box(2.2, 1.2, 0.05, 0xf2b705, 0, 1.7, 0.06).box(2.05, 0.32, 0.03, 0x1b1c1f, 0, 2.05, 0.09).box(1.7, 0.08, 0.03, 0x1b1c1f, 0, 1.68, 0.09).box(1.4, 0.08, 0.03, 0x1b1c1f, 0, 1.5, 0.09).box(1.55, 0.08, 0.03, 0x1b1c1f, 0, 1.32, 0.09); }],
  [2.6, 1.6, (k) => { for (let i = 0; i < 5; i++) k.cyl(0.28, 0.85, [0x2f6fa8, 0xb03a2a, 0x2f6fa8, 0x3a3d42, 0xb03a2a][i], -0.7 + (i % 3) * 0.62, 0.43, i > 2 ? 0.5 : -0.12, 'y', P.paint, 14); }],
];
const CONSTR = { A: 7, B: 6, C: 15, D: 10, E: 4, F: 5, G: 5, H: 5, I: 4, J: 7 };

export function buildDressing(root, tracks, trees) {
  // obstáculos: caixas dos objetos que já existem, caminhos de caminhão, pessoas e árvores
  root.updateMatrixWorld(true); const obs = [], b = new THREE.Box3();
  root.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; b.setFromObject(o); if (b.isEmpty() || b.max.x - b.min.x > 60) return; obs.push([b.min.x, b.max.x, b.min.z, b.max.z]); });
  for (const { pts } of tracks) for (let i = 0; i < pts.length - 1; i++) { const [a, c] = [pts[i], pts[i + 1]], n = Math.ceil(Math.hypot(a[0] - c[0], a[1] - c[1]) / 2); for (let j = 0; j <= n; j++) { const x = a[0] + (c[0] - a[0]) * j / n, z = a[1] + (c[1] - a[1]) * j / n; obs.push([x - 2, x + 2, z - 2, z + 2]); } }
  for (const [x, z] of trees) obs.push([x - 1.1, x + 1.1, z - 1.1, z + 1.1]);
  const free = (x0, x1, z0, z1) => !obs.some((o) => x0 < o[1] && x1 > o[0] && z0 < o[3] && z1 > o[2]);
  const flat = (x, z, w, d) => { const h = H(x, z); return Math.abs(h) < 0.25 && [[-w, -d], [w, -d], [-w, d], [w, d]].every(([a, c]) => Math.abs(H(x + a / 2, z + c / 2) - h) < 0.12); };
  const R = rng(404), groups = [];
  for (const [id, n] of Object.entries(CONSTR)) {
    const r = ZONE_RECT[id], k = new Kit(), z0 = id === 'J' ? -150 : r.z0; let made = 0;
    for (let t = 0; t < 900 && made < n; t++) {
      const pi = (made * 3 + Math.floor(R() * 3)) % PROPS.length, [w, d, f] = PROPS[pi], turn = R() < 0.5, ww = turn ? d : w, dd = turn ? w : d, edge = R() < 0.75, m = 3.6;
      let x = r.x0 + m + ww / 2 + R() * (r.x1 - r.x0 - 2 * m - ww), z = z0 + m + dd / 2 + R() * ((id === 'J' ? -98 : r.z1) - z0 - 2 * m - dd); if (edge) { if (R() < 0.5) x = R() < 0.5 ? r.x0 + m + ww / 2 : r.x1 - m - ww / 2; else z = R() < 0.5 ? z0 + m + dd / 2 : (id === 'J' ? -98 : r.z1) - m - dd / 2; }
      if (id === 'E' && x > -12) continue; const pad = 0.6; if (!free(x - ww / 2 - pad, x + ww / 2 + pad, z - dd / 2 - pad, z + dd / 2 + pad) || !flat(x, z, ww, dd)) continue;
      const i0 = k.g.length; f(k); const ry = (turn ? Math.PI / 2 : 0) + (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.08; for (let i = i0; i < k.g.length; i++) { k.g[i].rotateY(ry); k.g[i].translate(x, H(x, z), z); }
      obs.push([x - ww / 2 - 0.3, x + ww / 2 + 0.3, z - dd / 2 - 0.3, z + dd / 2 + 0.3]); made++;
    }
    // tapume metálico ao longo do lote, por dentro da calçada, com aberturas onde já há algo
    if ('ABCDG'.includes(id)) {
      const inset = 2.75, fence = (x, z, along) => { if (!free(x - (along ? 1.05 : 0.15), x + (along ? 1.05 : 0.15), z - (along ? 0.15 : 1.05), z + (along ? 0.15 : 1.05)) || !flat(x, z, along ? 2 : 0.3, along ? 0.3 : 2)) return; const i0 = k.g.length; k.box(1.98, 1.95, 0.05, 0xdfe2e0, 0, 1.05, 0, [0, 0, 0.55, 0.15]).box(1.98, 0.34, 0.056, 0xf2b705, 0, 1.75, 0); for (let i = 0; i < 9; i++) k.box(0.06, 1.95, 0.09, 0xcfd3d1, -0.9 + i * 0.225, 1.05, 0, [0, 0, 0.55, 0.15]); k.box(0.09, 2.15, 0.09, S, -1, 1.07, -0.06, P.steel); for (let i = i0; i < k.g.length; i++) { if (!along) k.g[i].rotateY(Math.PI / 2); k.g[i].translate(x, H(x, z), z); } };
      const gate = r.x0 + (r.x1 - r.x0) * 0.7; for (let x = r.x0 + inset + 1; x < r.x1 - inset; x += 2) if (Math.abs(x - gate) > 4.5) fence(x, r.z0 + inset, true); for (let z = r.z0 + inset + 1; z < r.z1 - inset; z += 2) if (z < r.z0 + (r.z1 - r.z0) * 0.62) fence(r.x0 + inset, z, false);
    }
    if (!k.g.length) continue; const m = kitMesh(k.geo()); m.name = `dress-${id}`; m.userData.rect = r; root.add(m); groups.push(m);
  }
  // andaime e tela na estrutura do prédio da Zona C
  { const k = new Kit(), x = -35.4, z0 = 26.5; for (let f = 0; f < 5; f++) { for (let i = 0; i < 7; i++) { const z = z0 + i * 2.5; for (const dx of [-1.1, 0]) k.bar([x + dx, f * 2.1, z], [x + dx, f * 2.1 + 2.1, z], 0.07, 0x9aa0a6, P.steel); k.bar([x - 1.1, f * 2.1 + 2.0, z], [x, f * 2.1 + 2.0, z], 0.06, 0x9aa0a6, P.steel); if (i < 6) { k.box(1.05, 0.06, 2.4, 0xa9834f, x - 0.55, f * 2.1 + 2.05, z + 1.25, P.conc); k.bar([x - 1.1, f * 2.1 + 3.0, z], [x - 1.1, f * 2.1 + 3.0, z + 2.5], 0.05, 0xe8742c); if ((i + f) % 2) k.bar([x - 1.1, f * 2.1, z], [x - 1.1, f * 2.1 + 2.1, z + 2.5], 0.05, 0x9aa0a6, P.steel); } } } const m = kitMesh(k.geo()); m.name = 'dress-andaime'; m.userData.rect = { x0: -37, x1: -35, z0: 26, z1: 42 }; root.add(m); groups.push(m); }
  return groups;
}

// margens: pedras, capim e juncos
export function buildBanks(root) {
  const R = rng(77), rock = new THREE.IcosahedronGeometry(1, 1), pa = rock.attributes.position; for (let i = 0; i < pa.count; i++) { const s = 0.78 + 0.32 * Math.abs(Math.sin(pa.getX(i) * 5.1 + pa.getY(i) * 7.7 + pa.getZ(i) * 3.3)); pa.setXYZ(i, pa.getX(i) * s, pa.getY(i) * s * 0.66, pa.getZ(i) * s); } rock.computeVertexNormals(); paintGeo(rock, 0xffffff, [1, 0, 0.86, 0]);
  const blades = []; for (let i = 0; i < 13; i++) { const h = 0.7 + R() * 0.9, g = new THREE.BufferGeometry(), a = R() * 6.28, x = (R() - 0.5) * 0.7, z = (R() - 0.5) * 0.7, w = 0.035, c = Math.cos(a), s = Math.sin(a), l = 0.35 * R(); g.setAttribute('position', new THREE.Float32BufferAttribute([x - c * w, 0, z - s * w, x + c * w, 0, z + s * w, x + s * l * 0.4 + c * w * 0.7, h * 0.6, z - c * l * 0.4 + s * w * 0.7, x + s * l * 0.4 - c * w * 0.7, h * 0.6, z - c * l * 0.4 - s * w * 0.7, x + s * l, h, z - c * l], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4]); blades.push(paintGeo(g, 0xffffff, [1, 0, 0.85, 0])); }
  const reed = mergeGeometries(blades), rs = [], gs = [], bad = (x, z) => Math.abs(x - BRIDGE.x) < 7 || (x > COFFER.x0 - 3 && x < COFFER.x1 + 5) || (Math.abs(x - TUNNEL.x - 4) < 3);
  for (let x = -113; x < 113; x += 0.42) for (const s of [-1, 1]) { const zb = s > 0 ? RIVER.z1 : RIVER.z0; if (R() < 0.62) { const z = zb - s * (1.0 + R() * 2.4); if (!bad(x, z)) rs.push([x + R(), z, 0.12 + R() * R() * 0.6]); } if (R() < 0.75) { const z = zb - s * (R() * 1.9 - 0.9), xx = x + R(); if (!bad(xx, z)) gs.push([xx, z, 0.55 + R() * 0.75]); } }
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();
  const mk = (geo, L, side, col, squash) => { const base = kitMesh(geo, side), m = new THREE.InstancedMesh(geo, base.material, L.length); L.forEach(([x, z, s], i) => { m.setMatrixAt(i, M.compose(p.set(x, H(x, z) + (squash ? s * 0.12 : -0.03), z), q.setFromEuler(e.set(squash ? R() * 0.6 : 0, R() * 6.28, squash ? R() * 0.6 : 0)), sc.set(s, s, s))); m.setColorAt(i, c.set(col[Math.floor(R() * col.length)])); }); m.castShadow = squash; m.receiveShadow = true; root.add(m); };
  mk(rock, rs, THREE.FrontSide, [0x8d8a83, 0x77736b, 0xa39c8e, 0x6b6a66], true); mk(reed, gs, THREE.DoubleSide, [0x6d7f35, 0x86903f, 0x55702f, 0xa39a55], false);
  void REMOTE_DZ;
}

// marcas de pneu no chão de terra, ao longo dos caminhos dos caminhões
export function buildTracks(root, tracks) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const c = cv.getContext('2d'); for (const x of [6, 42]) { c.fillStyle = 'rgba(38,26,15,.42)'; c.fillRect(x, 0, 16, 128); c.fillStyle = 'rgba(20,13,7,.6)'; for (let y = 0; y < 128; y += 11) { c.save(); c.translate(x + 8, y); c.rotate(0.5); c.fillRect(-8, 0, 7, 4); c.rotate(-1); c.fillRect(1, 0, 7, 4); c.restore(); } }
  const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const mt = new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: 0.75, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); mt.userData.plain = true;
  for (const { pts, w, group } of tracks) { const pos = [], uv = [], nor = [], idx = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 1)), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l, o = pos.length / 3; for (let j = 0; j <= n; j++) { const f = j / n, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; for (const s of [-1, 1]) { const xx = x - dz * s * w / 2, zz = z + dx * s * w / 2; pos.push(xx, H(xx, zz) + 0.035, zz); nor.push(0, 1, 0); uv.push(s > 0 ? 1 : 0, (L + l * f) / 2.4); } if (j < n) { const q = o + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } L += l; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const m = new THREE.Mesh(g, mt); m.receiveShadow = true; m.renderOrder = 1; (group || root).add(m); }
}

// junta tudo que não se mexe: roda as animações em vários instantes, vê o que ficou parado e agrupa por trecho
const hsl = { h: 0, s: 0, l: 0 };
function lookOf(m) {
  if (m.color.getHex() === 0x86b8d8) return [0x35505f, 0.06, 0.2]; m.color.getHSL(hsl, THREE.SRGBColorSpace); const { h, s, l } = hsl; let r = Math.max(m.roughness, 0.55), me = m.metalness;
  if (s > 0.62 && l > 0.3 && l < 0.7 && (h < 0.17 || h > 0.5)) r = 0.44; else if (l < 0.22) r = 0.78; else if (s < 0.16 && l < 0.58) { me = 0.45; r = 0.52; } else r = Math.max(0.85, r); return [m.color.getHex(), r, me];
}
export function mergeStatic(root, updaters) {
  const snap = new Map(), moving = new Set(); root.traverse((o) => { o.updateMatrix(); snap.set(o, [o.matrix.toArray(), o.visible]); });
  for (const t of [0.4, 2.9, 7.7, 19.3, 41]) { updaters.forEach((f) => f(0.5, t)); root.traverse((o) => { const s = snap.get(o); if (!s) { moving.add(o); return; } o.updateMatrix(); if (o.visible !== s[1] || o.matrix.elements.some((v, i) => Math.abs(v - s[0][i]) > 1e-5)) moving.add(o); }); }
  root.updateMatrixWorld(true); const bins = new Map(), gone = []; let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o === root) return; const m = o.material; if (Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || m.map || m.alphaTest || m.emissive.getHex() || m.userData.plain || m.userData.noClip || o.name || o.children.length || o.renderOrder || o.customDepthMaterial) return;
    const kit = m.userData.detail === 'kit'; if (!kit && (m.userData.detail || m.vertexColors || Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile') || m.flatShading)) return;
    let c = null; for (let p = o; p && p !== root; p = p.parent) { if (moving.has(p) || !p.visible) return; if (!c && p !== o && p.name) c = p; } c ??= root;
    const rel = new THREE.Matrix4().copy(c.matrixWorld).invert().multiply(o.matrixWorld), g = o.geometry.clone(); if (!g.attributes.normal) g.computeVertexNormals();
    if (!kit) { const [hex, r, me] = lookOf(m); paintGeo(g, hex, [0, 0, r, me]); } g.applyMatrix4(rel); if (rel.determinant() < 0) return;
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.clearGroups(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'kp'].includes(k)) g.deleteAttribute(k); for (const k of ['color', 'kp']) if (g.attributes[k].array.constructor !== Float32Array) return;
    g.computeBoundingSphere(); const s = g.boundingSphere.center, key = [c.uuid, m.side, o.castShadow, Math.floor((s.x + 120) / 60), Math.floor((s.z + 170) / 60)].join('|');
    if (!bins.has(key)) bins.set(key, { c, side: m.side, cast: o.castShadow, gs: [] }); bins.get(key).gs.push(g); gone.push(o); n++;
  });
  gone.forEach((o) => o.removeFromParent()); for (const { c, side, cast, gs } of bins.values()) { const m = kitMesh(mergeGeometries(gs), side); m.castShadow = cast; c.add(m); }
  return { merged: n, into: bins.size };
}

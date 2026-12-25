import * as THREE from 'three';
import { detail, uTime } from '../scene/realism.js';
import { Kit, P, kitMaterial } from '../kit/kit.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ROADS, ROADS_REMOTE, LOOP_MERGE, rng } from '../config.js';
import { H } from '../scene/terrain.js';

// ---------- trânsito: laços ao redor de cada quadra, mão direita ----------
function roundedLoop(x0, x1, z0, z1, r, lane) {
  // sentido anti-horário na tela (x cresce para a direita, z para baixo)
  const pts = [];
  const corner = (cx, cz, a0) => {
    for (let i = 0; i <= 8; i++) { const a = a0 + (i / 8) * (Math.PI / 2); pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  };
  // percurso: topo da esquerda para a direita? definimos horário na tela e usamos offset à direita
  corner(x0 + r, z0 + r, Math.PI);          // canto sup-esq → sobe para sup
  corner(x1 - r, z0 + r, -Math.PI / 2);     // canto sup-dir
  corner(x1 - r, z1 - r, 0);                // canto inf-dir
  corner(x0 + r, z1 - r, Math.PI / 2);      // canto inf-esq
  // densifica e calcula tangentes
  const dense = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.2));
    for (let j = 0; j < n; j++) dense.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
  }
  const out = [], len = [0];
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i], b = dense[(i + 1) % dense.length], c = dense[(i - 1 + dense.length) % dense.length];
    const tx = b[0] - c[0], tz = b[1] - c[1], tl = Math.hypot(tx, tz) || 1;
    const dx = tx / tl, dz = tz / tl;
    out.push({ x: a[0] + -dz * lane, z: a[1] + dx * lane, h: Math.atan2(-dz, dx) });
    len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { pts: out, len, total: len[len.length - 1] };
}

function carGeometry() {
  const k = new Kit(), W = 0xffffff, D = 0x1b1c1f;
  k.prof([[-2.0, 0.42], [2.0, 0.42], [2.05, 0.75], [1.75, 0.98], [0.95, 1.08], [-1.55, 1.12], [-2.0, 1.05]], 1.8, W, 0, 0, 0, P.tint, 0.1); k.prof([[-1.5, 1.08], [1.0, 1.05], [0.35, 1.58], [-0.95, 1.6]], 1.5, 0x17222a, 0, 0, 0, P.glass, 0.08); k.prof([[-0.98, 1.56], [0.38, 1.54], [0.3, 1.63], [-0.9, 1.65]], 1.36, W, 0, 0, 0, P.tint, 0.03);
  for (const z of [-0.76, 0.76]) k.bar([-0.28, 1.08, z], [-0.3, 1.58, z * 0.92], 0.07, W, P.tint); for (const x of [-1.25, 1.25]) for (const z of [0.82, -0.82]) { k.cyl(0.36, 0.22, D, x, 0.36, z, 'z', P.rubber, 14); k.cyl(0.21, 0.24, 0xb9bdc3, x, 0.36, z, 'z', P.steel, 10); }
  for (const z of [-0.62, 0.62]) k.box(0.1, 0.13, 0.34, 0xfff3cf, 1.98, 0.76, z, P.light).box(0.08, 0.13, 0.34, 0xc0201a, -2.0, 0.86, z, P.light); k.box(0.12, 0.16, 1.7, D, 2.0, 0.46, 0, P.dark).box(0.12, 0.16, 1.7, D, -1.98, 0.46, 0, P.dark).box(0.03, 0.12, 0.45, 0xe8e8e4, 2.07, 0.55, 0, P.conc);
  return k.geo();
}

// carro avulso, para trajetos próprios
export function makeCar(color) { const m = new THREE.InstancedMesh(carGeometry(), kitMaterial(), 1); m.setMatrixAt(0, new THREE.Matrix4()); m.setColorAt(0, new THREE.Color(color)); m.castShadow = m.receiveShadow = true; const g = new THREE.Group(); g.add(m); return g; }

export function createTraffic(engine) {
  const loops = [];
  for (const RG of [ROADS, ROADS_REMOTE]) {
    const xs = RG.vx, zs = RG.hz;
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      // quadras que foram juntadas (C e D ampliadas) ganham um laço só, em volta da quadra inteira
      if (RG === ROADS && LOOP_MERGE.some((m) => xs[i] >= m.x0 && xs[i + 1] <= m.x1 && zs[j] >= m.z0 && zs[j + 1] <= m.z1)) continue;
      loops.push(roundedLoop(xs[i], xs[i + 1], zs[j], zs[j + 1], 7, 1.9));
    }
  }
  for (const m of LOOP_MERGE) loops.push(roundedLoop(m.x0, m.x1, m.z0, m.z1, 7, 1.9));
  const R = rng(11);
  const palette = [0xe9a23b, 0x6fa3c7, 0xd9d4c8, 0xc86a5a, 0x7ea58a, 0xf0ede6, 0x4d5560, 0xb98fb3];
  const cars = [];
  loops.forEach((lp, li) => {
    const n = 3 + Math.floor(R() * 3);
    const speed = 7 + R() * 3;
    for (let k = 0; k < n; k++) cars.push({ lp, s: (k / n) * lp.total + R() * 6, v: speed, c: palette[Math.floor(R() * palette.length)] });
  });
  const mesh = new THREE.InstancedMesh(carGeometry(), kitMaterial(), cars.length);
  mesh.castShadow = true; mesh.receiveShadow = true;
  cars.forEach((c, i) => mesh.setColorAt(i, new THREE.Color(c.c)));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  function at(lp, sPos) {
    const L = lp.total; sPos = ((sPos % L) + L) % L;
    // busca binária
    let lo = 0, hi = lp.len.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lp.len[mid] <= sPos) lo = mid; else hi = mid - 1; }
    const a = lp.pts[lo], b = lp.pts[(lo + 1) % lp.pts.length];
    const f = (sPos - lp.len[lo]) / Math.max(0.0001, lp.len[lo + 1] - lp.len[lo]);
    let dh = b.h - a.h; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, h: a.h + dh * f };
  }
  engine.onUpdate((dt) => {
    cars.forEach((c, i) => {
      c.s += c.v * dt;
      const r = at(c.lp, c.s);
      p.set(r.x, 0.12, r.z); q.setFromAxisAngle(up, r.h);
      m.compose(p, q, s); mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return mesh;
}

// ---------- pessoas ----------
// pessoa com pernas e braços que andam (o movimento é feito no shader: limb 1/2 = pernas, 3/4 = braços)
function personGeometry(work) {
  const k = new Kit(), W = 0xffffff, pant = work ? 0x2f3b4d : 0x3c4654, boot = work ? 0x2a211a : 0x2b2b2e;
  [[1, -0.11], [2, 0.11]].forEach(([l, x]) => { k.limb = l; k.cyl(0.075, 0.8, pant, x, 0.48, 0, 'y', P.cloth, 8, 0.1).box(0.12, 0.1, 0.28, boot, x, 0.06, 0.05, P.rubber); });
  k.limb = 0; const t = new THREE.CylinderGeometry(0.22, 0.18, 0.56, 10); t.scale(1, 1, 0.7); k.add(t, W, P.tintCloth, 0, 1.17, 0); k.sph(0.215, W, 0, 1.43, 0, P.tintCloth, 0.42, 8).cyl(0.06, 0.12, 0xd9ab84, 0, 1.54, 0, 'y', P.skin, 7).sph(0.125, 0xd9ab84, 0, 1.68, 0.01, P.skin, 1.12, 9);
  if (work) { for (const y of [1.06, 1.22]) { const r = new THREE.CylinderGeometry(0.216, 0.21, 0.05, 10); r.scale(1, 1, 0.72); k.add(r, 0xe9f0d2, [0, 0.3, 0.3, 0.2], 0, y, 0); } k.add(new THREE.SphereGeometry(0.155, 10, 5, 0, 6.3, 0, 1.6), 0xf4f1ea, P.paint, 0, 1.71, 0); k.cyl(0.175, 0.02, 0xf4f1ea, 0, 1.71, 0.03, 'y', P.paint, 10); } else k.add(new THREE.SphereGeometry(0.137, 9, 5, 0, 6.3, 0, 1.75), 0x2a1d15, P.cloth, 0, 1.7, -0.015);
  [[3, -0.25], [4, 0.25]].forEach(([l, x]) => { k.limb = l; k.bar([x, 1.42, 0], [x * 1.12, 1.14, 0], 0.1, W, P.tintCloth, true).bar([x * 1.12, 1.14, 0], [x * 1.08, 0.9, 0.08], 0.08, work ? W : 0xd9ab84, work ? P.tintCloth : P.skin, true).sph(0.05, work ? 0x3a3d42 : 0xd9ab84, x * 1.08, 0.86, 0.09, P.skin, 1, 6); });
  return k.geo();
}
const WALK = `{ float L = floor(limb + 0.5); if (L > 0.5) { float sg = (L == 1.0 || L == 4.0) ? 1.0 : -1.0, leg = step(L, 2.5), py = leg > 0.5 ? 0.86 : 1.42; float an = sin(uTime * (5.0 + iv.y * 2.5) + iv.x) * sg * (leg > 0.5 ? 0.55 : 0.45) * iv.y; if (leg < 0.5) an -= (1.0 - iv.y) * (0.7 + 0.35 * sin(uTime * 2.2 + iv.x + L)) * iv.w; float c = cos(an), s = sin(an); vec3 q = transformed; q.y -= py; transformed = vec3(q.x, q.y * c - q.z * s + py, q.y * s + q.z * c); } }`;
export function createPeople(engine, spots) {
  // spots: [{x,z,x2,z2,kind:'walk'|'work'}]
  const R = rng(5), shirt = [0x6fa3c7, 0xb0483a, 0x5f8a6c, 0xd8b45a, 0x8f6b8c, 0x3a4350, 0xe8e4da], vest = [0xf2a005, 0xe8601c, 0x9fc22a], g = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(1.12, 1.12, 1.12);
  const sets = ['work', 'walk'].map((kind) => {
    const list = spots.filter((s) => (s.kind === 'work') === (kind === 'work')), geo = personGeometry(kind === 'work'), iv = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4); geo.setAttribute('iv', iv);
    const patch = (sh) => { sh.uniforms.uTime = uTime; sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${WALK}`).replace('#include <common>', `#include <common>\nattribute float limb; attribute vec4 iv;${sh.vertexShader.includes('uniform float uTime') ? '' : ' uniform float uTime;'}`); };
    const mt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }); mt.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${WALK}`).replace('#include <common>', '#include <common>\nattribute float limb; attribute vec4 iv;'); }; detail(mt, 'kit');
    const mesh = new THREE.InstancedMesh(geo, mt, list.length); mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); mesh.customDepthMaterial.onBeforeCompile = patch; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    list.forEach((s, i) => { mesh.setColorAt(i, new THREE.Color(kind === 'work' ? vest[Math.floor(R() * 3)] : shirt[Math.floor(R() * shirt.length)])); s.ph = R() * 10; s.sp = 0.8 + R() * 0.8; s.dir = R() * 6.28; iv.setXYZW(i, s.ph, 0, R() < 0.5 ? 0.45 + R() * 0.4 : 1, kind === 'work' ? 1 : 0.15); });
    g.add(mesh); return { list, mesh, iv };
  });
  engine.onUpdate((dt, t) => {
    for (const { list, mesh, iv } of sets) {
      list.forEach((s, i) => {
        let x = s.x, z = s.z, w = 0;
        if (s.x2 !== undefined) {
          const dx = s.x2 - s.x, dz = s.z2 - s.z, L = Math.hypot(dx, dz) || 1, a = (t * s.sp * 1.4) / L * 3 + s.ph, u = (Math.sin(a) + 1) / 2, v = Math.cos(a); x += dx * u; z += dz * u; w = Math.min(1, Math.abs(v) * 1.8);
          if (Math.abs(v) > 0.12) { const h = Math.atan2(dx * Math.sign(v), dz * Math.sign(v)); let d = h - s.dir; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; s.dir += d * Math.min(1, dt * 5); }
        }
        p.set(x, s.y ?? H(x, z), z); m.compose(p, q.setFromAxisAngle(up, s.dir), sc); mesh.setMatrixAt(i, m); iv.setY(i, w);
      });
      mesh.instanceMatrix.needsUpdate = true; iv.needsUpdate = true;
    }
  });
  return g;
}

// ---------- árvores ----------
// tufo de folhas desenhado em canvas
function leafTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), R = rng(17);
  for (let i = 0; i < 230; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * 100, t = i / 230, l = 17 + t * 21 + R() * 9; x.save(); x.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); x.rotate(R() * 6.283);
    x.fillStyle = `hsl(${82 + R() * 26}, ${38 + R() * 18}%, ${l}%)`; x.beginPath(); x.ellipse(0, 0, 13 + R() * 8, 5 + R() * 3.5, 0, 0, 6.3); x.fill();
    x.strokeStyle = `hsla(75, 45%, ${l + 12}%, .5)`; x.lineWidth = 1; x.beginPath(); x.moveTo(-12, 0); x.lineTo(12, 0); x.stroke(); x.restore();
  }
  const im = x.getImageData(0, 0, S, S); for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 8) { im.data[i] = 46; im.data[i + 1] = 66; im.data[i + 2] = 24; } x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let parts = null;
function treeParts() {
  if (parts) return parts;
  const trunk = new THREE.CylinderGeometry(0.18, 0.26, 1.6, 6); trunk.translate(0, 0.8, 0);
  // copa: miolo escuro + tufos de folhas (planos recortados com a normal apontando para fora, para a luz ficar macia)
  const BL = [[0, 2.7, 0, 1.45], [0.75, 3.1, 0.35, 0.95], [-0.7, 3.2, -0.3, 1.0], [0.15, 3.95, 0.1, 1.05], [-0.25, 2.6, 0.85, 0.85], [0.3, 2.7, -0.85, 0.85]];
  const core = mergeGeometries(BL.map(([x, y, z, r]) => { const g = new THREE.IcosahedronGeometry(r * 0.55, 0); g.translate(x, y, z); return g; }));
  const RL = rng(91), cards = [], C0 = new THREE.Vector3(0, 2.9, 0), eu = new THREE.Euler(), v = new THREE.Vector3();
  for (const [bx, by, bz, r] of BL) for (let k = 0, n = Math.round(r * 11); k < n; k++) {
    const th = Math.acos(1 - 2 * (k + 0.5) / n), ph = k * 2.39996 + RL(), g = new THREE.PlaneGeometry(1.15, 1.15), c = new THREE.Vector3(bx + Math.sin(th) * Math.cos(ph) * r * 0.86, by + Math.cos(th) * r * 0.82, bz + Math.sin(th) * Math.sin(ph) * r * 0.86);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(eu.set(RL() * 6.28, RL() * 6.28, RL() * 6.28))); g.translate(c.x, c.y, c.z);
    const no = g.attributes.normal, po = g.attributes.position, cl = new Float32Array(12);
    for (let i = 0; i < 4; i++) { v.fromBufferAttribute(po, i).sub(C0); const d = Math.min(1, v.length() / 2.1), sh = (0.42 + 0.58 * d) * (0.72 + 0.28 * Math.min(1, Math.max(0, (v.y + 1.4) / 2.6))); cl.set([sh, sh, sh], i * 3); v.y += 0.35; v.normalize(); no.setXYZ(i, v.x, v.y, v.z); }
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); cards.push(g);
  }
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x5d4633, roughness: 1 });
  const leafM = detail(new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.78, vertexColors: true, envMapIntensity: 0.8 }), 'leaf');
  const lite = cards.filter((_, i) => i % 3 === 0).map((g) => { const c = g.clone(), p = c.attributes.position, m = [0, 0, 0]; for (let i = 0; i < 4; i++) { m[0] += p.getX(i) / 4; m[1] += p.getY(i) / 4; m[2] += p.getZ(i) / 4; } for (let i = 0; i < 4; i++) p.setXYZ(i, m[0] + (p.getX(i) - m[0]) * 1.55, m[1] + (p.getY(i) - m[1]) * 1.55, m[2] + (p.getZ(i) - m[2]) * 1.55); return c; });
  parts = { trunk, core, lite: mergeGeometries(lite), cards: mergeGeometries(cards), trunkM, leafM, coreM: detail(new THREE.MeshStandardMaterial({ color: 0x2c4419, roughness: 1 }), 'leaf') };
  return parts;
}
// árvore avulsa (usada dentro dos cortes)
export function makeTree(s = 1) {
  const P = treeParts(), g = new THREE.Group(); for (const [ge, m] of [[P.trunk, P.trunkM], [P.core, P.coreM], [P.cards, P.leafM]]) { const o = new THREE.Mesh(ge, m); o.castShadow = o.receiveShadow = true; g.add(o); } g.scale.setScalar(s); return g;
}
export function createTrees(positions0, seed = 3, lite = false) {
  const R = rng(seed);
  const positions = positions0.filter(([x, z]) => !(x > -47.5 && x < -5 && z > -59 && z < -5) && !(x > 2 && x < 51 && z > -59 && z < -5));   // morro da zona F: as obras de terra refazem o perfil do terreno
  const P = treeParts(), n = positions.length, tg = new THREE.InstancedMesh(P.trunk, P.trunkM, n), cg = new THREE.InstancedMesh(lite ? P.lite : P.cards, P.leafM, n), kg = new THREE.InstancedMesh(P.core, P.coreM, n);
  tg.castShadow = cg.castShadow = true; cg.receiveShadow = true;
  const greens = [0xffffff, 0xe6f0c8, 0xd2e6c4, 0xfff2c0, 0xc8dcc0];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  positions.forEach(([x, z], i) => {
    const s = 0.75 + R() * 0.6;
    p.set(x, H(x, z) - 0.05, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28); sc.set(s, s * (0.9 + R() * 0.3), s);
    m.compose(p, q, sc); tg.setMatrixAt(i, m); cg.setMatrixAt(i, m); kg.setMatrixAt(i, m);
    cg.setColorAt(i, new THREE.Color(greens[Math.floor(R() * greens.length)]));
  });
  const g = new THREE.Group(); g.add(tg, cg, kg);
  return g;
}

import * as THREE from 'three';
import { detail } from '../scene/realism.js';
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
  const body = new THREE.BoxGeometry(4.0, 1.0, 1.9); body.translate(0, 0.8, 0);
  const cab = new THREE.BoxGeometry(2.1, 0.8, 1.7); cab.translate(-0.2, 1.6, 0);
  const wl = [];
  for (const x of [-1.3, 1.3]) for (const z of [0.95, -0.95]) { const w = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 8); w.rotateX(Math.PI / 2); w.translate(x, 0.42, z); wl.push(w); }
  // cor por vértice: carroceria branca (tingida pela instância), rodas escuras
  const parts = [body, cab, ...wl].map((g) => g.index ? g.toNonIndexed() : g);
  const cols = [];
  parts.forEach((g, i) => { const c = i < 2 ? [1, 1, 1] : [0.14, 0.14, 0.16]; for (let k = 0; k < g.attributes.position.count; k++) cols.push(...c); });
  const m = mergeGeometries(parts);
  m.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return m;
}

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
  const mesh = new THREE.InstancedMesh(carGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.7, vertexColors: true }), cars.length);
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
export function createPeople(engine, spots) {
  // spots: [{x,z,x2,z2,kind:'walk'|'work'}]
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.34, 0.9, 3, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), spots.length);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), spots.length);
  body.castShadow = head.castShadow = true;
  const R = rng(5);
  const shirt = [0x6fa3c7, 0xc86a5a, 0x7ea58a, 0xe9c46a, 0xb98fb3, 0x4d5560, 0xf0ede6];
  spots.forEach((s, i) => {
    body.setColorAt(i, new THREE.Color(s.kind === 'work' ? (R() < 0.5 ? 0xf2b705 : 0xe8742c) : shirt[Math.floor(R() * shirt.length)]));
    head.setColorAt(i, new THREE.Color(s.kind === 'work' ? 0xf4f1ea : [0xe8c4a0, 0xc99a74, 0x9a6b4a][Math.floor(R() * 3)]));
    s.ph = R() * 10; s.sp = 0.8 + R() * 0.8;
  });
  const m = new THREE.Matrix4();
  engine.onUpdate((dt, t) => {
    spots.forEach((s, i) => {
      let x = s.x, z = s.z, bob = 0;
      if (s.x2 !== undefined) {
        const L = Math.hypot(s.x2 - s.x, s.z2 - s.z) || 1;
        const u = (Math.sin((t * s.sp * 1.4) / L * 3 + s.ph) + 1) / 2;
        x = s.x + (s.x2 - s.x) * u; z = s.z + (s.z2 - s.z) * u;
        bob = Math.abs(Math.sin(t * 6 + s.ph)) * 0.08;
      } else bob = Math.abs(Math.sin(t * 1.5 + s.ph)) * 0.03;
      const y = (s.y ?? H(x, z)) + bob;
      m.makeTranslation(x, y + 0.95, z); body.setMatrixAt(i, m);
      m.makeTranslation(x, y + 1.9, z); head.setMatrixAt(i, m);
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
  });
  const g = new THREE.Group(); g.add(body, head);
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
  const core = mergeGeometries(BL.map(([x, y, z, r]) => { const g = new THREE.IcosahedronGeometry(r * 0.62, 1); g.translate(x, y, z); return g; }));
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
  parts = { trunk, core, cards: mergeGeometries(cards), trunkM, leafM, coreM: detail(new THREE.MeshStandardMaterial({ color: 0x3a5226, roughness: 1 }), 'leaf') };
  return parts;
}
// árvore avulsa (usada dentro dos cortes)
export function makeTree(s = 1) {
  const P = treeParts(), g = new THREE.Group(); for (const [ge, m] of [[P.trunk, P.trunkM], [P.core, P.coreM], [P.cards, P.leafM]]) { const o = new THREE.Mesh(ge, m); o.castShadow = o.receiveShadow = true; g.add(o); } g.scale.setScalar(s); return g;
}
export function createTrees(positions0, seed = 3) {
  const R = rng(seed);
  const positions = positions0.filter(([x, z]) => !(x > -47.5 && x < -5 && z > -59 && z < -5) && !(x > 2 && x < 51 && z > -59 && z < -5));   // morro da zona F: as obras de terra refazem o perfil do terreno
  const P = treeParts(), n = positions.length, tg = new THREE.InstancedMesh(P.trunk, P.trunkM, n), cg = new THREE.InstancedMesh(P.cards, P.leafM, n), kg = new THREE.InstancedMesh(P.core, P.coreM, n);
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

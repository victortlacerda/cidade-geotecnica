import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { COL } from '../config.js';
import { Kit, P, kitMesh } from './kit.js';

// fachada: cor, luz das janelas, rugosidade/metal (vidro reflete) e relevo (caixilho e peitoril)
function facadeTextures() {
  const S = 128, N = 4, W = S * N; let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cs = Array.from({ length: 4 }, () => { const c = document.createElement('canvas'); c.width = c.height = W; return c; }), [ca, ce, cr, cb] = cs.map((c) => c.getContext('2d'));
  const R4 = (c, f, x, y, w, h) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
  R4(ca, '#efebe3', 0, 0, W, W); R4(ce, '#000', 0, 0, W, W); R4(cr, 'rgb(0,232,0)', 0, 0, W, W); R4(cb, '#a0a0a0', 0, 0, W, W);
  for (let i = 0; i < 2600; i++) R4(ca, `rgba(${r() < 0.5 ? '90,80,66' : '255,255,255'},${0.02 + r() * 0.05})`, r() * W, r() * W, 1 + r() * 5, 1 + r() * 9);
  for (let j = 0; j < N; j++) {
    R4(ca, 'rgba(70,62,52,.30)', 0, j * S, W, 3); R4(cb, '#5a5a5a', 0, j * S, W, 3);                               // junta de laje
    for (let i = 0; i < N; i++) {
      const x = i * S + 24, y = j * S + 26, w = S - 48, h = S - 58, k = r();
      for (let q = 0; q < 5; q++) R4(ca, `rgba(74,64,52,${0.05 + r() * 0.09})`, x - 4 + r() * (w + 6), y + h + 8, 2 + r() * 4, 10 + r() * 22);   // escorridos
      R4(ca, 'rgba(40,36,30,.35)', x - 5, y - 6, w + 10, h + 10); R4(cb, '#8a8a8a', x - 5, y - 6, w + 10, h + 10);
      R4(ca, '#d9d6cf', x - 3, y - 3, w + 6, h + 6); R4(cb, '#707070', x - 3, y - 3, w + 6, h + 6); R4(cr, 'rgb(0,110,90)', x - 3, y - 3, w + 6, h + 6);
      const g = ca.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#5f7f92'); g.addColorStop(0.5, '#2c4150'); g.addColorStop(1, '#1b2933'); ca.fillStyle = g; ca.fillRect(x, y, w, h); R4(cb, '#202020', x, y, w, h); R4(cr, 'rgb(0,18,70)', x, y, w, h);
      if (k > 0.45) { const cw = w * (0.2 + r() * 0.3); R4(ca, 'rgba(226,218,202,.62)', x, y, cw, h); if (k > 0.7) R4(ca, 'rgba(226,218,202,.62)', x + w - cw, y, cw, h); }   // cortina
      R4(ca, 'rgba(0,0,0,.38)', x, y, w, 7);                                                                             // sombra da verga
      R4(ca, '#cfccc5', x + w / 2 - 2, y, 4, h); R4(cb, '#707070', x + w / 2 - 2, y, 4, h); R4(cr, 'rgb(0,110,90)', x + w / 2 - 2, y, 4, h);
      R4(ca, '#f5f2ec', x - 8, y + h + 3, w + 16, 6); R4(ca, 'rgba(50,44,36,.42)', x - 8, y + h + 9, w + 16, 3); R4(cb, '#ffffff', x - 8, y + h + 3, w + 16, 6);       // peitoril
      if (r() < 0.28) { R4(ca, '#dcdad4', x + w - 26, y + h + 14, 28, 15); R4(ca, '#8b8b88', x + w - 23, y + h + 17, 13, 9); R4(ca, 'rgba(40,36,30,.4)', x + w - 26, y + h + 29, 28, 3); R4(cb, '#fff', x + w - 26, y + h + 14, 28, 15); }   // ar-condicionado
      if (r() < 0.5) { const e = ce.createLinearGradient(0, y, 0, y + h); const c = r() < 0.6 ? ['#ffd9a0', '#c98a45'] : ['#e8f0ff', '#8ea6c4']; e.addColorStop(0, c[0]); e.addColorStop(1, c[1]); ce.fillStyle = e; ce.fillRect(x, y, w / 2 - 2, h); ce.fillRect(x + w / 2 + 2, y, w / 2 - 2, h); }
    }
  }
  const mk = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: mk(cs[0], true), emi: mk(cs[1], true), rm: mk(cs[2]), bump: mk(cs[3]) };
}

// caixa com UVs proporcionais ao tamanho (janelas com tamanho constante)
function facadeBox(w, h, d, x, y, z, tint) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const floorH = 3.1, winW = 3.4;
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      uv.setXY(i, uv.getX(i) * (sizes[f][0] / winW / 4), uv.getY(i) * (sizes[f][1] / floorH / 4));
    }
  }
  // remover tampa/base da textura de fachada: usaremos telhado separado
  g.translate(x, y + h / 2, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  const c = new THREE.Color(tint);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function roofSlab(w, d, y, x, z, tint) {
  const g = new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.5);
  g.translate(x, y + 0.17, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  const c = new THREE.Color(tint);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export function createBuildings(engine) {
  const tex = facadeTextures();
  const facadeMat = new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.emi, emissive: 0xffffff, emissiveIntensity: 0, roughness: 1, metalness: 1, roughnessMap: tex.rm, metalnessMap: tex.rm, bumpMap: tex.bump, bumpScale: 2.2, envMapIntensity: 1.3, vertexColors: true });
  facadeMat.userData.plain = true;
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, vertexColors: true });
  const wallGeos = [], roofGeos = [], K = new Kit();
  const tints = [0xf0e9dc, 0xd9c3a4, 0xc9cdd0, 0xc98f6e, 0xefe6d2, 0xb9b3a8, 0xdcd3c2];
  let k = 0;
  return {
    facadeMat,
    add(x, y, z, w, h, d) {
      const tint = tints[k++ % tints.length];
      wallGeos.push(facadeBox(w, h, d, x, y, z, tint));
      roofGeos.push(roofSlab(w, d, y + h, x, z, 0xb5afa4));
      // platibanda, sacadas, térreo comercial, caixa d'água, antena e condensadoras
      const top = y + h + 0.35, n = k, W = 0xd9d5cb, cx = (i, L) => -L / 2 + 3.4 * (i + 0.5);
      for (const s of [-1, 1]) { K.box(w + 0.5, 0.6, 0.18, W, x, top + 0.3, z + s * (d / 2 + 0.16), P.conc).box(0.18, 0.6, d + 0.5, W, x + s * (w / 2 + 0.16), top + 0.3, z, P.conc); }
      const fl = Math.floor(h / 3.1), rail = n % 2 ? 0x2a3942 : 0x3a3d42;
      for (let f = 1; f < fl; f++) for (let i = 0; i < Math.floor(w / 3.4); i++) if ((i + n) % 2 === 0 || n % 3 === 0) { const bx = x + cx(i, w), by = y + f * 3.1, bz = z + d / 2; K.box(2.7, 0.14, 1.15, W, bx, by + 0.02, bz + 0.57, P.conc).box(2.7, 0.85, 0.05, rail, bx, by + 0.52, bz + 1.12, n % 2 ? P.glass : P.steel).box(2.76, 0.07, 0.09, 0x8a8f96, bx, by + 0.98, bz + 1.12, P.steel); for (const s of [-1, 1]) K.box(0.05, 0.85, 1.1, rail, bx + s * 1.34, by + 0.52, bz + 0.57, n % 2 ? P.glass : P.steel); if ((i + f + n) % 3 === 0) K.cyl(0.16, 0.3, 0xa9543a, bx - 0.9, by + 0.24, bz + 0.85, 'y', P.conc, 8).sph(0.28, 0x4d6b2c, bx - 0.9, by + 0.56, bz + 0.85, P.cloth, 1, 7); }
      if (h > 7.5) { const aw = [0xb0483a, 0x2f6f5a, 0x2f5f8f, 0xc98a2b][n % 4]; K.box(w - 0.5, 2.3, 0.1, 0x16222a, x, y + 1.2, z + d / 2 + 0.04, P.glass).box(w - 0.4, 0.5, 0.16, aw, x, y + 2.62, z + d / 2 + 0.08).box(w - 0.4, 0.07, 1.2, aw, x, y + 2.3, z + d / 2 + 0.6, P.paint, 0.28); for (let i = 0; i <= Math.floor(w / 1.7); i++) K.box(0.1, 2.35, 0.14, 0xb9b5ab, x - w / 2 + 0.3 + i * 1.7, y + 1.2, z + d / 2 + 0.06, P.steel); }
      K.cyl(0.62, 1.15, n % 2 ? 0x3f7fae : 0xa9a59b, x - w * 0.24, top + 0.95, z + d * 0.18, 'y', P.paint, 16, 0.52).cyl(0.56, 0.12, 0x6f8ea3, x - w * 0.24, top + 1.56, z + d * 0.18, 'y', P.paint, 16).box(1.4, 0.38, 1.4, W, x - w * 0.24, top + 0.19, z + d * 0.18, P.conc);
      const ax = x + w * 0.3, az = z + d * 0.28; K.cyl(0.035, 2.4, 0x9aa0a6, ax, top + 1.2, az, 'y', P.steel, 5); for (let i = 0; i < 4; i++) K.box(0.9 - i * 0.14, 0.03, 0.03, 0x9aa0a6, ax, top + 1.6 + i * 0.22, az, P.steel); for (let i = 0; i < 2; i++) K.box(0.8, 0.6, 0.4, 0xd5d3cc, x - w * 0.1 + i, top + 0.32, z - d * 0.28).cyl(0.22, 0.05, 0x3a3d42, x - w * 0.1 + i, top + 0.32, z - d * 0.28 + 0.21, 'z', P.dark, 12);
      if (h > 9) roofGeos.push(roofSlab(w * 0.35, d * 0.35, y + h + 0.35, x + w * 0.15, z - d * 0.1, 0xa39d92));
    },
    // casa com telhado de duas águas
    addHouse(x, y, z, w, d, rot = 0, roofColor = 0xc4684a) {
      const h = 3.6;
      const walls = facadeBox(w, h, d, 0, 0, 0, 0xf6f1e6);
      const roof = new THREE.BufferGeometry();
      // telhado: prisma triangular
      const hw = w / 2 + 0.4, hd = d / 2 + 0.4, rh = 2.2;
      const P = [[-hw, h, -hd], [hw, h, -hd], [hw, h, hd], [-hw, h, hd], [-hw, h + rh, 0], [hw, h + rh, 0]];
      const tri = [[0, 4, 3], [1, 2, 5], [0, 1, 5, 4], [3, 4, 5, 2]];
      const pos = [];
      const push = (a, b, c) => { for (const i of [a, b, c]) pos.push(...P[i]); };
      push(0, 3, 4); push(1, 5, 2);
      push(0, 4, 5); push(0, 5, 1);
      push(3, 2, 5); push(3, 5, 4);
      roof.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const c = new THREE.Color(roofColor), colArr = [];
      for (let i = 0; i < pos.length / 3; i++) colArr.push(c.r, c.g, c.b);
      roof.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      roof.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      roof.computeVertexNormals();
      const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, y, z);
      walls.applyMatrix4(m); roof.applyMatrix4(m);
      wallGeos.push(walls); roofGeos.push(roof);
    },
    finish() {
      const group = new THREE.Group();
      if (wallGeos.length) {
        const w = new THREE.Mesh(mergeGeometries(wallGeos.map((g) => g.index ? g.toNonIndexed() : g)), facadeMat);
        w.castShadow = w.receiveShadow = true; group.add(w);
        const r = new THREE.Mesh(mergeGeometries(roofGeos.map((g) => g.index ? g.toNonIndexed() : g)), roofMat);
        r.castShadow = r.receiveShadow = true; group.add(r);
        if (K.g.length) group.add(kitMesh(K.geo()));
      }
      return group;
    },
  };
}

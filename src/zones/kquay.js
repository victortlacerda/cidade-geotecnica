import * as THREE from 'three';
import { RIVER, COAST } from '../config.js';
import { H, terrainHoles } from '../scene/terrain.js';
import { detail } from '../scene/realism.js';
import * as M from '../kit/machines.js';
import { Kit, P, kitMesh } from '../kit/kit.js';
import { ease, clamp01, win, noclip, person } from './fund.js';

// ---------------------------------------------------------------------------
// K1 — Cais em cortina de estacas-prancha: ampliação do cais do porto no sentido da praia. A seção é o plano z = FZ,
// perpendicular ao cais (x cresce para o mar). Cortina cravada, parede de ancoragem, aterro até o tirante, tirantes,
// aterro final com viga de coroamento, dragagem e operação com o diagrama de empuxos. Valores de exemplo, não são de projeto.
// ---------------------------------------------------------------------------
const FZ = 6.5, ZB = 2.6, XW = COAST.quay, XA = 142.5, X0 = 129, X1 = 190, WL = RIVER.water, TOP = 0.12, YT = -1.1, DR = -8.8;   // cortina, ancoragem, tirante e fundo dragado
const HX0 = 139, HX1 = 186, PF = FZ + 0.03;
// pré-dimensionamento didático por apoio livre: areia φ = 30°, 18 e 10 kN/m³, sobrecarga de 20 kPa, água igual dos dois lados, FS 1,5 no passivo
const KA = 1 / 3, KP = 3, Q = 20, FS = 1.5, sig = (y) => Q + 18 * (TOP - Math.max(y, WL)) + 10 * Math.max(0, WL - y), pa = (y) => KA * sig(y), pp = (y) => (y < DR ? (KP / FS) * 10 * (DR - y) : 0);
const calc = (() => { const run = (d) => { let A = 0, Pp = 0, m = 0; const n = 400, y1 = DR - d, h = (TOP - y1) / n; for (let i = 0; i < n; i++) { const y = TOP - (i + 0.5) * h, a = pa(y) * h, p = pp(y) * h; A += a; Pp += p; m += (a - p) * (YT - y); } return { A, Pp, m }; }; let lo = 0.5, hi = 14; for (let i = 0; i < 50; i++) { const c = (lo + hi) / 2; run(c).m > 0 ? (lo = c) : (hi = c); } const r = run(hi); return { d: hi, T: r.A - r.Pp, Pa: r.A }; })();
const FICHA = Math.ceil(calc.d * 1.2 * 2) / 2, TIP = DR - FICHA, ST = 2.4, FT = Math.round(calc.T * ST / 10) * 10;
const fmt = (v, n = 1) => v.toFixed(n).replace('.', ',');
export const K1_CAM = { tx: 164, ty: -4.6, tz: FZ, yaw: 0.16, pitch: 0.13, dist: 60 };
export const K1_MCAM = { tx: 157, ty: -5, tz: FZ, yaw: 0.16, pitch: 0.2, dist: 96 };
export const K1 = { box: { x0: X0, x1: X1, z0: FZ, z1: 90, face: 'z0' } };
const T_F1 = 24, T_TR = 46, T_F2 = 62, T_DG = 82, T_OP = 102, END = 128;
export const K1_STARTS = [0, T_F1, T_TR, T_F2, T_DG, T_OP];
export const K1_STEPS = [
  { t: 'Cravação da cortina', d: `O cais existente será ampliado. Um guindaste sobre balsa crava, com martelo vibratório, estacas-prancha de aço que se encaixam umas nas outras e formam uma parede contínua. A ponta vai até ${fmt(-TIP)} m, porque o fundo na frente ainda será aprofundado. Se o solo for duro, usa-se martelo de impacto ou pré-furo.` },
  { t: 'Parede de ancoragem e primeiro aterro', d: `Sozinha, a cortina se deslocaria muito no topo. Por isso ela será presa por tirantes a uma parede de ancoragem, cravada ${fmt(XW - XA)} m atrás, fora da cunha de solo que a cortina mobiliza. Entre as duas, o aterro de areia sobe só até a altura do tirante.` },
  { t: 'Tirantes', d: `Barras de aço de alta resistência ligam a cortina à parede de ancoragem, uma a cada ${fmt(ST)} m (exemplo). Uma viga metálica horizontal, a longarina, distribui a força entre as estacas-prancha. Um esticador tira a folga antes do aterro final. No mar, tudo recebe proteção contra corrosão.` },
  { t: 'Aterro final e viga de coroamento', d: 'O aterro é completado em camadas compactadas, sem máquina pesada em cima dos tirantes enquanto a cobertura é pequena. Uma viga de concreto armado une o topo das estacas-prancha e recebe as defensas, que amortecem o navio, e os cabeços, onde ele é amarrado. Depois vem o pavimento.' },
  { t: 'Dragagem na frente', d: `Só com os tirantes trabalhando a draga aprofunda o fundo, em camadas, até ${fmt(-DR)} m. É a etapa crítica: ao tirar solo da frente, a cortina perde apoio e se inclina para o mar, e a força no tirante cresce. Medem-se o deslocamento do topo e a carga nos tirantes a cada camada.` },
  { t: 'Cais em operação', d: `Atrás, o solo e a sobrecarga empurram (empuxo ativo). Na frente, o solo abaixo da dragagem segura (empuxo passivo) e o tirante completa o equilíbrio. Com areia de φ = 30° e ${Q} kPa de sobrecarga, a conta simplificada dá ${Math.round(calc.T)} kN por metro no tirante e ficha de ${fmt(calc.d)} m; adotou-se ${fmt(FICHA)} m. Faltam no exemplo o desnível de água da maré e a força do navio nos cabeços.` },
];
export const K1_LABELS = [
  { k: 'balsa', t: 'Balsa com guindaste' }, { k: 'vib', t: 'Martelo vibratório' }, { k: 'sp', t: 'Cortina de estacas-prancha' }, { k: 'fundo', t: 'Fundo natural' }, { k: 'anc', t: 'Parede de ancoragem' }, { k: 'at1', t: 'Aterro de areia' },
  { k: 'tir', t: 'Tirante' }, { k: 'long', t: 'Longarina' }, { k: 'est', t: 'Esticador' }, { k: 'coro', t: 'Viga de coroamento' }, { k: 'def', t: 'Defensa' }, { k: 'pav', t: 'Pavimento' }, { k: 'clam', t: 'Caçamba da draga' }, { k: 'drag', t: 'Fundo dragado' },
  { k: 'desl', t: 'Deslocamento para o mar (ampliado)' }, { k: 'pa', t: 'Empuxo ativo' }, { k: 'pp', t: 'Empuxo passivo' }, { k: 'ft', t: 'Força no tirante' }, { k: 'cunha', t: 'Cunha ativa e cunha da ancoragem' }, { k: 'solo', t: 'Camadas do solo', fixed: [0, 0] },
];

export function createK1(engine, section) {
  const root = new THREE.Group(); root.visible = false;
  const nat = (x) => H(x, FZ), dredge = (x, q) => (x < XW ? nat(x) : Math.min(nat(x), Math.max(DR + (nat(XW) - DR) * (1 - q), -99)));
  // peças planas na face (x, y), cada uma num plano levemente à frente da anterior
  const rect = (c, dz, em = 0, op) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), noclip(c, { r: 0.6, e: em, op, dw: op === undefined })); m.position.z = PF + dz; m.renderOrder = 6 + Math.round(dz * 100); m.visible = false; root.add(m); return m; };
  const setR = (m, xa, xb, ya, yb) => { m.visible = xb - xa > 0.005 && yb - ya > 0.005; if (!m.visible) return; m.position.x = (xa + xb) / 2; m.position.y = (ya + yb) / 2; m.rotation.z = 0; m.scale.set(xb - xa, yb - ya, 1); };
  const line = (m, xa, ya, xb, yb, th) => { const l = Math.hypot(xb - xa, yb - ya); m.visible = l > 0.01; m.position.x = (xa + xb) / 2; m.position.y = (ya + yb) / 2; m.rotation.z = Math.atan2(yb - ya, xb - xa); m.scale.set(Math.max(0.01, l), th, 1); };
  const poly = (material, dz, ro) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), material); m.position.z = PF + dz; m.renderOrder = ro; m.frustumCulled = false; root.add(m); return m; };
  // faixa vertical entre lo(x) e hi(x)
  const strip = (m, xa, xb, lo, hi) => { const n = Math.max(2, Math.round((xb - xa) / 0.25)), p = [], id = [], no = []; let any = false; for (let i = 0; i <= n; i++) { const x = xa + (xb - xa) * i / n, a = lo(x), b = Math.max(a, hi(x)); if (b - a > 0.01) any = true; p.push(x, a, 0, x, b, 0); no.push(0, 0, 1, 0, 0, 1); if (i < n) { const o = i * 2; id.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } } m.visible = any; const g = m.geometry; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(no, 3)); g.setIndex(id); };
  const wm = noclip(0x3d8fb8, { r: 0.25, e: 0x0b3246, op: 0.72, dw: false }), fm = detail(noclip(0xd9bd82, { r: 1, e: 0x2a2010 }), 'soilcut');
  const waterF = poly(wm, 0.001, 5), waterB = poly(wm, 0.001, 5), fill = poly(fm, 0.004, 6);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(64, 1), noclip(0x1f6f93, { r: 0.3, e: 0x082838 })); side.rotation.y = -Math.PI / 2; side.position.set(X1 + 0.02, (WL + DR) / 2, FZ + 32); side.scale.y = WL - DR + 0.4; root.add(side);
  // terreno atrás da face: faixa de 4 m entre o cais existente e o plano do corte
  const NX = 95, tg = new THREE.PlaneGeometry(1, 1, NX - 1, 1), gx = (i) => HX0 + (HX1 - HX0) * i / (NX - 1), tcol = new Float32Array(NX * 6); tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  const tm = detail(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), 'profile'), tmesh = new THREE.Mesh(tg, tm); tmesh.receiveShadow = true; tmesh.frustumCulled = false; root.add(tmesh);
  // cortina, ancoragem, tirantes e viga
  const kg = (f, par = root) => { const k = new Kit(); f(k); const m = kitMesh(k.geo(), THREE.DoubleSide); par.add(m); return m; };
  const LP = TOP - TIP, spF = rect(0x7c3f2a, 0.03, 0x1c0a04), spL = rect(0xb86a48, 0.034, 0x2a1006), anF = rect(0x7c3f2a, 0.03, 0x1c0a04), tie = rect(0xe8ecf0, 0.05, 0x333333), nut = [rect(0x2b2f36, 0.055), rect(0x2b2f36, 0.055)], wal = [rect(0xf2b705, 0.045, 0x3a2a00), rect(0xf2b705, 0.045, 0x3a2a00)], turn = rect(0x2f78c4, 0.056, 0x0a2a55);
  const beam = rect(0xcfcabf, 0.06, 0x222222), pav = rect(0x4a4d52, 0.04), sub = rect(0xb5aea0, 0.038), fend = rect(0x17181b, 0.05);
  const corr = (len, n = 6, w = 0.66) => (k) => { for (let i = 0; i < n; i++) k.box(0.1, len, w * 0.62, i % 2 ? 0x8a4a32 : 0x74392a, i % 2 ? 0.17 : -0.17, len / 2, i * w, P.steel).box(0.36, len, 0.09, 0x74392a, 0, len / 2, i * w + w / 2, P.steel); };
  const piles = Array.from({ length: 6 }, (_, i) => { const m = kg(corr(LP, 1)); m.position.set(XW, 0, ZB + 0.3 + i * 0.66); m.castShadow = true; return m; }), anc = kg(corr(3.4)); anc.position.set(XA, 0, ZB + 0.3);
  const ties = kg((k) => { for (const z of [ZB + 0.9, ZB + 0.9 + ST]) k.bar([XA - 0.4, YT, z], [XW + 0.35, YT, z], 0.12, 0xd9dde2, P.steel, true); k.box(0.28, 0.4, 3.9, 0xf2b705, XW - 0.4, YT, ZB + 1.9).box(0.28, 0.4, 3.9, 0xf2b705, XA - 0.35, YT, ZB + 1.9); });
  const deck = kg((k) => k.box(1.9, 1.3, 4.2, 0xc4bfb3, XW - 0.2, TOP - 0.55, ZB + 1.85, P.conc).box(HX1 - HX1 + XW - 139 - 1, 0.24, 4.2, 0x8f8c85, (139 + XW - 1) / 2, TOP - 0.06, ZB + 1.85, P.conc).box(0.7, 2.2, 1.1, 0x17181b, XW + 1.05, -0.9, ZB + 2, P.rubber).cyl(0.22, 0.6, 0x2b2d31, XW - 0.5, TOP + 0.4, ZB + 1, 'y', P.steel, 10).cyl(0.34, 0.16, 0x2b2d31, XW - 0.5, TOP + 0.7, ZB + 1, 'y', P.steel, 10));
  const cont = kg((k) => { for (const [x, y, c] of [[144, 0, 0xb5452f], [147, 0, 0x2f6a94], [144.1, 2.52, 0x3b7a55], [150, 0, 0xd08a2c]]) { k.box(2.4, 2.5, 3.6, c, x, TOP + 1.26 + y, ZB + 1.9); for (let i = 0; i < 8; i++) k.box(0.12, 2.3, 0.06, c, x - 1.05 + i * 0.3, TOP + 1.26 + y, ZB + 3.72); } });
  // balsa com guindaste de esteira: serve para cravar e para dragar
  const barge = new THREE.Group(); root.add(barge); kg((k) => { k.box(17, 1.9, 8, 0x4a4238, 0, 0.25, 0, P.steel).box(17.2, 0.2, 8.2, 0x6f665a, 0, 1.25, 0, P.conc); for (const x of [-7.6, 7.6]) k.cyl(0.35, 13, 0x8a8f96, x, 0, -3.4, 'y', P.steel, 12); for (const z of [-1.2, 1.2]) { const i0 = k.g.length; k.track(4.6, 0.95, 0.8, z, 1.35); for (let i = i0; i < k.g.length; i++) k.g[i].translate(2.4, 0, 0); } }, barge);
  const JX = -7.6, JY = 17.5; kg((k) => { k.box(3.8, 1.6, 2.6, 0xf2b705, 3.2, 3.2, 0).box(1.2, 1.5, 2.6, 0x3a3d42, 5.2, 3.2, 0, P.dark).cab(1.3, 1.5, 1.1, 1.5, 3.4, 1.3, 0xf2b705); for (const y of [-0.35, 0.35]) for (const z of [-0.35, 0.35]) k.bar([1.6, 3 + y, z], [JX, JY + y * 0.4, z * 0.4], 0.11, 0xf2b705); for (let i = 0; i < 14; i++) { const f = i / 14, g = (i + 1) / 14, s = i % 2 ? 1 : -1, X = (q) => 1.6 + (JX - 1.6) * q, Y = (q) => 3 + (JY - 3) * q; for (const z of [-0.35, 0.35]) k.bar([X(f), Y(f) - 0.35 * s * (1 - f * 0.6), z * (1 - f * 0.6)], [X(g), Y(g) + 0.35 * s * (1 - g * 0.6), z * (1 - g * 0.6)], 0.06, 0xf2b705); } k.bar([4.8, 4, 0], [3.4, 8, 0], 0.16, 0x3a3d42).bar([3.4, 8, 0], [JX, JY, 0], 0.06, 0x2b2d31, P.steel, true).bar([4.9, 4, 0], [3.4, 8, 0], 0.08, 0x2b2d31, P.steel, true); }, barge);
  const rope = kg((k) => k.box(0.07, 1, 0.07, 0x1b1c1f, 0, 0.5, 0, P.dark)), vib = kg((k) => k.box(0.9, 1.5, 0.8, 0xe8742c, 0, 1.2, 0).box(0.5, 0.5, 0.5, 0x3a3d42, 0, 0.25, 0, P.steel).cyl(0.2, 0.5, 0x8a8f96, 0, 2.2, 0)), clam = new THREE.Group(); root.add(clam); const jaws = [-1, 1].map((s) => kg((k) => k.prof([[0, 0.9], [s * 0.95, 0.5], [s * 0.85, -0.4], [0, -0.75]], 1.5, 0x55585e, 0, 0, 0, P.steel, 0.03), clam)); kg((k) => k.box(0.5, 0.9, 0.5, 0xf2b705, 0, 1.3, 0), clam); const load = kg((k) => k.sph(0.7, 0xa88a5a, 0, 0.35, 0, P.conc, 0.5, 8), clam);
  const scow = new THREE.Group(); root.add(scow); kg((k) => k.box(9, 1.6, 0.4, 0x7a3b2e, 0, 0.4, 2).box(9, 1.6, 0.4, 0x7a3b2e, 0, 0.4, -2).box(0.4, 1.6, 4, 0x7a3b2e, 4.4, 0.4, 0).box(0.4, 1.6, 4, 0x7a3b2e, -4.4, 0.4, 0).box(9, 0.4, 4, 0x55585e, 0, -0.3, 0, P.steel), scow); const heap = kg((k) => k.sph(3.6, 0xa88a5a, 0, 0, 0, P.conc, 0.4, 14), scow); heap.scale.set(1, 1, 0.5);
  const tk = M.dumpTruck(0x34507a), dz = M.dozer(); tk.scale.setScalar(0.72); const dzg = dz.group || dz; dzg.scale.setScalar(0.75); root.add(tk, dzg); const men = [person(0xe8742c, 0xf2b705), person(0xf4f4f0, 0xffffff)]; men.forEach((p) => root.add(p.group));
  // forças: setas dos diagramas (comprimento proporcional à pressão) e linhas das cunhas
  const PS = 0.075, NA = 11, act = Array.from({ length: NA }, () => [rect(0xff8a3a, 0.07, 0x7a2a00), rect(0xff8a3a, 0.07, 0x7a2a00), rect(0xff8a3a, 0.07, 0x7a2a00)]), pas = Array.from({ length: 6 }, () => [rect(0x67c2ff, 0.07, 0x0a4a7a), rect(0x67c2ff, 0.07, 0x0a4a7a), rect(0x67c2ff, 0.07, 0x0a4a7a)]), fT = [rect(0x7be08a, 0.08, 0x1a6a2a), rect(0x7be08a, 0.08, 0x1a6a2a), rect(0x7be08a, 0.08, 0x1a6a2a)], qa = Array.from({ length: 9 }, () => [rect(0xfff1a8, 0.07, 0x6a5000), rect(0xfff1a8, 0.07, 0x6a5000), rect(0xfff1a8, 0.07, 0x6a5000)]);
  const arrow = (a, xa, ya, xb, yb, th = 0.11) => { const l = Math.hypot(xb - xa, yb - ya), an = Math.atan2(yb - ya, xb - xa), h = Math.min(0.55, l * 0.5); line(a[0], xa, ya, xb, yb, th); [2.55, -2.55].forEach((d, i) => line(a[i + 1], xb, yb, xb + h * Math.cos(an + d), yb + h * Math.sin(an + d), th)); }, off = (L) => L.forEach((a) => a.forEach((m) => (m.visible = false)));
  const dash = (n) => Array.from({ length: n }, () => rect(0xffffff, 0.065, 0x666666)), w1 = dash(22), w2 = dash(12), T60 = Math.tan(Math.PI / 3), T30 = Math.tan(Math.PI / 6), setD = (L, xa, ya, xb, yb, on) => L.forEach((m, i) => { m.visible = false; if (on) { const n = L.length, a = i / n, b = (i + 0.6) / n; line(m, xa + (xb - xa) * a, ya + (yb - ya) * a, xa + (xb - xa) * b, ya + (yb - ya) * b, 0.09); } });
  const ghost = dash(16);

  const st = { active: false, speed: 1, paused: false, tc: 0, hold: 0, step: 0, progress: 0, note: '' }, anchors = Object.fromEntries(K1_LABELS.map((l) => [l.k, new THREE.Vector3()])), S = { l: null, key: '', dq: -1 };
  const hidden = ['k-ship'];
  function update(dt, tAbs) {
    if (!st.active) return; const kd = st.paused ? 0 : dt * st.speed;
    if (st.hold > 0 && st.tc < END - 0.05) st.hold = 0; if (st.hold > 0) { st.hold -= kd; if (st.hold <= 0) st.tc = 0; } else st.tc += kd; if (st.tc >= END && st.hold <= 0) { st.tc = END - 0.001; st.hold = 3.5; }
    const t = st.tc; let note = '', label = null; terrainHoles[0].set(HX0, HX1, ZB - 0.1, FZ + 0.6);
    const f1 = ease(win(t, T_F1 + 9, T_TR - 1)), f2 = ease(win(t, T_F2 + 1, T_F2 + 9)), dg = win(t, T_DG + 2, T_OP - 2), top = f2 > 0 ? YT - 0.25 + (TOP - YT + 0.25) * f2 : null;
    // o aterro avança da terra para o mar e depois sobe por igual
    const fillTop = (x) => { if (x > XW || (f1 <= 0 && f2 <= 0)) return -99; if (top !== null && f2 > 0) return Math.max(top, YT - 0.25); const lv = YT - 0.25, fr = 141 + (XW + 6 - 141) * f1; return Math.min(lv, lv - (x - fr) * 0.62); };
    const defl = 0.55 * ease(dg), key = [Math.round(f1 * 60), Math.round(f2 * 40), Math.round(dg * 60)].join();
    if (key !== S.key) {
      S.key = key; const bed = (x) => dredge(x, dg), gt = (x) => Math.max(bed(x), Math.min(fillTop(x), Math.max(TOP, nat(x))));
      strip(fill, 134, XW, nat, (x) => Math.max(nat(x), fillTop(x))); strip(waterF, XW, X1, bed, () => WL); strip(waterB, 145, XW, gt, () => WL);
      const pp0 = tg.attributes.position, A = new THREE.Color(0xcdb07a), B = new THREE.Color(0xdcc188); for (let i = 0; i < NX; i++) { const x = gx(i), y = gt(x), c = fillTop(x) > nat(x) ? B : A; for (const [r, z] of [[0, ZB - 0.1], [1, FZ]]) { pp0.setXYZ(r * NX + i, x, y, z); const o = (r * NX + i) * 3; tcol[o] = c.r; tcol[o + 1] = c.g; tcol[o + 2] = c.b; } } pp0.needsUpdate = tg.attributes.color.needsUpdate = true; tg.computeVertexNormals();
      const dq = Math.round(dg * 60); if (dq !== S.dq) { S.dq = dq; section.setSurface((x, z) => Math.min(H(x, z), dredge(x, dg))); section.rebuildFace(); }
    }
    // cravação: cada estaca de trás para a face, a última fica no plano do corte
    const pt = 3 + 19 * 0, per = 18 / 6; let tipF = TIP, cur = -1; void pt; piles.forEach((m, i) => { const q = ease(win(t, 3 + i * per, 3 + (i + 1) * per)); m.visible = t > 3 + i * per; m.position.y = TIP + (1 - q) * (-TIP + 1.2); m.position.x = XW; m.rotation.z = -defl / LP; if (m.visible && q < 1) cur = i; if (i === 5) tipF = m.position.y; });
    const onF = t > 3 + 5 * per; spF.visible = spL.visible = false; if (onF) { setR(spF, XW - 0.2, XW + 0.2, tipF, tipF + LP); setR(spL, XW - 0.04, XW + 0.04, tipF, tipF + LP); for (const m of [spF, spL]) { m.rotation.z = -defl / LP; m.position.x += defl * 0.5; } } piles.forEach((m) => { if (defl) m.position.x = XW; });
    const qa1 = ease(win(t, T_F1 + 1, T_F1 + 8)), ay = -3.9 + (1 - qa1) * 4.6; anc.visible = t > T_F1 + 1; anc.position.y = ay; anF.visible = false; if (anc.visible) setR(anF, XA - 0.18, XA + 0.18, ay, ay + 3.4);
    // tirantes
    const qt = ease(win(t, T_TR + 4, T_TR + 10)), ql = t > T_TR + 1; wal.forEach((m, i) => { m.visible = false; if (ql) setR(m, (i ? XA - 0.5 : XW - 0.46), (i ? XA - 0.2 : XW - 0.2), YT - 0.25, YT + 0.25); }); tie.visible = false; if (qt > 0) line(tie, XA - 0.7, YT, XA - 0.7 + (XW - XA + 1.1 + defl * 0.9) * qt, YT, 0.15); nut.forEach((m, i) => { m.visible = false; if (qt > 0.99) setR(m, (i ? XA - 0.85 : XW + 0.22 + defl * 0.9), (i ? XA - 0.55 : XW + 0.5 + defl * 0.9), YT - 0.2, YT + 0.2); }); turn.visible = false; if (qt > 0.6) setR(turn, 151.9, 153.1, YT - 0.17, YT + 0.17); ties.visible = qt > 0.99;
    const qb = ease(win(t, T_F2 + 10, T_F2 + 14)), qp = ease(win(t, T_F2 + 14, T_F2 + 18)); deck.visible = qb > 0.98; beam.visible = pav.visible = sub.visible = fend.visible = false; if (qb > 0) setR(beam, XW - 1.1 + defl, XW + 0.75 + defl, TOP - 1.2, TOP - 1.2 + 1.32 * qb); if (qp > 0) { setR(sub, 139, 139 + (XW - 1.1 - 139) * qp, TOP - 0.42, TOP - 0.14); setR(pav, 139, 139 + (XW - 1.1 - 139) * qp, TOP - 0.14, TOP + 0.06); } if (qb > 0.98) setR(fend, XW + 0.75 + defl, XW + 1.4 + defl, -1.9, 0.1);
    // balsa: crava, sai de cena e volta para dragar
    const drive = t < T_F1, drd = t >= T_DG && t < T_OP; barge.visible = drive || drd; const bx = drive ? XW + 7.6 : XW + 8.6 + 7.5 * dg; barge.position.set(bx, WL + 0.1 + 0.05 * Math.sin(tAbs), ZB - 3.2); barge.rotation.y = -0.42; const c0 = Math.cos(0.42), s0 = Math.sin(0.42); const jx = bx + JX * c0, jz = ZB - 3.2 - JX * s0 * 1.0, jy = barge.position.y + JY;
    vib.visible = drive && cur >= 0; if (vib.visible) { const m = piles[cur], y = m.position.y + LP; vib.position.set(XW + 0.02 * Math.sin(tAbs * 60), y, m.position.z); }
    clam.visible = drd; let bY = 0; if (drd) { const p = (tAbs * 0.16) % 1, cx = XW + 2 + 11 * ((dg * 4) % 1), y0 = dredge(cx, dg), dn = p < 0.4 ? ease(p / 0.4) : p < 0.5 ? 1 : 1 - ease((p - 0.5) / 0.5); bY = 5 + (y0 + 0.5 - 5) * dn; clam.position.set(cx, bY, FZ - 1); const op = p < 0.42 ? 0.55 : 0.05; jaws[0].rotation.z = -op; jaws[1].rotation.z = op; load.visible = p > 0.48; }
    rope.visible = vib.visible || drd; if (rope.visible) { const e = drd ? [clam.position.x, bY + 1.6, clam.position.z] : [XW, vib.position.y + 2.3, vib.position.z]; const a = new THREE.Vector3(jx, jy, jz), b = new THREE.Vector3(...e), d = a.clone().sub(b); rope.position.copy(b); rope.scale.y = d.length(); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); }
    scow.visible = drd; scow.position.set(XW + 24, WL - 0.2 - 0.3 * dg, ZB - 2); heap.scale.y = Math.max(0.05, dg);
    // máquinas de terra
    const f = t >= T_F1 + 8 && t < T_TR, g2 = t >= T_F2 && t < T_F2 + 10; tk.visible = f || g2; const fx = Math.min(XW - 7, 141 + (XW + 6 - 141) * f1 - 5), py = Math.max(0.1, 0); if (tk.visible) { const x = (g2 ? 150 : Math.max(140, fx)) - 5 + 1.6 * Math.sin(tAbs * 0.4), y = g2 ? Math.max(nat(x), top ?? YT) : Math.max(nat(x), Math.min(fillTop(x), py)); tk.position.set(x, y, ZB + 1.2); tk.rotation.y = Math.PI; if (tk.userData.bed) tk.userData.bed.rotation.z = -0.5 - 0.35 * Math.sin(tAbs * 0.7); }
    dzg.visible = f || g2; if (dzg.visible) { const x = (g2 ? 153.5 : Math.max(143.5, fx + 1.5)) + 1.4 * Math.sin(tAbs * 0.5); dzg.position.set(x, Math.max(nat(x), g2 ? top ?? YT : fillTop(x)), ZB + 2.6); }
    men[0].group.visible = t >= T_TR && t < T_F2 + 1 || qb > 0; men[0].group.position.set(qb > 0 ? XW - 3 : 151, Math.max(nat(151), qb > 0 ? TOP : YT - 0.25), FZ - 0.9); men[0].group.rotation.y = Math.PI * 0.6; if (men[0].arm) men[0].arm.rotation.x = -0.7 + 0.4 * Math.sin(tAbs * 2.2); men[1].group.visible = true; men[1].group.position.set(136.5, H(136.5, FZ - 1), FZ - 1); men[1].group.rotation.y = Math.PI / 2;
    // operação: navio encosta, sobrecarga, empuxos e tirante
    const op = t >= T_OP, qs = ease(win(t, T_OP, T_OP + 6)); const ship = engine.scene.getObjectByName('k-ship'); if (ship) ship.visible = op; cont.visible = t > T_OP + 1; const kq = ease(win(t, T_OP + 2, T_OP + 5)), ka = ease(win(t, T_OP + 5, T_OP + 9)), kp = ease(win(t, T_OP + 9, T_OP + 13)), kt = ease(win(t, T_OP + 13, T_OP + 16)), kc = t > T_OP + 18; void qs;
    off(act); off(pas); off(qa); off([fT]); if (kq > 0) qa.forEach((a, i) => arrow(a, 141.5 + i * 2.05, TOP + 1.7, 141.5 + i * 2.05, TOP + 1.7 - 1.45 * kq, 0.09)); if (ka > 0) act.forEach((a, i) => { const y = TOP - 1.7 - i * (TOP - 1.9 - TIP) / (NA - 1), l = pa(y) * PS * ka; arrow(a, XW - 0.35 - l, y, XW - 0.3, y); }); if (kp > 0) pas.forEach((a, i) => { const y = DR - 0.7 - i * (DR - 0.9 - TIP) / 5, l = Math.min(9, pp(y) * PS * 0.62) * kp; arrow(a, XW + 0.85 + l, y, XW + 0.8 - 0.3 * (1 - (DR - y) / FICHA), y); }); if (kt > 0) arrow(fT, XW - 1.2, YT, XW - 1.2 - 6.5 * kt, YT, 0.3);
    setD(w1, XW, TIP, XW - (TOP - TIP) / T60, TOP, kc); setD(w2, XA, -3.9, XA + (TOP + 3.9) / T30, TOP, kc); setD(ghost, XW, TOP + 0.6, XW, TIP, defl > 0.05 && t < T_OP + 2);
    // textos
    const nT = Math.round(calc.T);
    if (t < 3) { note = 'Guindaste sobre balsa posicionado ao lado do cais existente'; label = 'balsa'; } else if (t < T_F1) { note = cur >= 0 ? `Estaca-prancha ${cur + 1} de 6 · ponta a ${fmt(-Math.min(0, piles[cur].position.y))} m de ${fmt(-TIP)} m` : 'Cortina cravada; o fundo na frente ainda é o natural'; label = cur >= 0 ? (cur < 3 ? 'vib' : 'sp') : 'fundo'; }
    else if (t < T_F1 + 9) { note = `Parede de ancoragem a ${fmt(XW - XA)} m da cortina`; label = 'anc'; } else if (t < T_TR) { note = 'Aterro de areia avança da terra para o mar, até a altura do tirante'; label = 'at1'; }
    else if (t < T_TR + 4) { note = 'Longarinas distribuem a força entre as estacas'; label = 'long'; } else if (t < T_F2) { note = qt < 1 ? 'Colocando os tirantes' : 'Esticador ajustado para tirar a folga'; label = qt < 1 ? 'tir' : 'est'; }
    else if (t < T_F2 + 10) { note = 'Aterro final em camadas, com cuidado sobre os tirantes'; label = 'at1'; } else if (t < T_DG) { note = qp > 0 ? 'Pavimento, defensas e cabeços' : 'Concretagem da viga de coroamento'; label = qp > 0.9 ? 'def' : qp > 0 ? 'pav' : 'coro'; }
    else if (t < T_OP) { note = `Fundo na frente a ${fmt(-dredge(XW + 1, dg))} m de ${fmt(-DR)} m · deslocamento do topo ${Math.round(45 * ease(dg))} mm (exemplo)`; label = dg < 0.45 ? 'clam' : dg < 0.8 ? 'desl' : 'drag'; }
    else if (t < T_OP + 5) { note = `Navio atracado e sobrecarga de ${Q} kPa no pátio`; label = 'pav'; } else if (t < T_OP + 9) { note = `Empuxo ativo total de ${Math.round(calc.Pa)} kN por metro de cais`; label = 'pa'; } else if (t < T_OP + 13) { note = `Empuxo passivo na ficha de ${fmt(FICHA)} m, com fator de segurança ${fmt(FS)}`; label = 'pp'; } else if (t < T_OP + 18) { note = `Tirante: ${nT} kN/m, ou cerca de ${FT} kN em cada um, a cada ${fmt(ST)} m`; label = 'ft'; } else { note = 'A ancoragem fica fora da cunha ativa: as duas cunhas não se cruzam'; label = 'cunha'; }
    S.l = label; let step = 0; K1_STARTS.forEach((s, i) => { if (t >= s) step = i; }); st.step = step; st.progress = win(t, K1_STARTS[step], K1_STARTS[step + 1] ?? END); st.note = note;
    const a = anchors, z = PF + 0.05; a.balsa.set(bx, 2.5, ZB); a.vib.set(XW, vib.position.y + 1, vib.position.z); a.sp.set(XW, -4, z); a.fundo.set(166, nat(166), z); a.anc.set(XA, -2, z); a.at1.set(152, Math.max(nat(152) + 0.2, -1.6), z); a.tir.set(149, YT, z); a.long.set(XW - 0.35, YT, z); a.est.set(152.5, YT, z); a.coro.set(XW, TOP - 0.4, z); a.def.set(XW + 1.1, -0.9, z); a.pav.set(150, TOP, z); a.clam.set(clam.position.x, clam.position.y, FZ); a.drag.set(XW + 5, DR, z); a.desl.set(XW + defl, TOP, z); a.pa.set(XW - 2.4, -7, z); a.pp.set(XW + 3, TIP + 1.6, z); a.ft.set(XW - 5, YT, z); a.cunha.set(XW - (TOP - TIP) / T60 * 0.7, TIP + (TOP - TIP) * 0.7, z); a.solo.set(146, -10.4, z);
  }
  void clamp01;
  return { group: root, state: st, anchors, update, labelVis: (k) => k === 'solo' || S.l === k,
    enter() { st.active = true; root.visible = true; st.tc = 0; st.hold = 0; S.key = ''; S.dq = -1; hidden.forEach((n) => { const o = engine.scene.getObjectByName(n); if (o) o.visible = false; }); },
    exit() { st.active = false; root.visible = false; terrainHoles.forEach((h) => h.set(0, 0, 0, 0)); hidden.forEach((n) => { const o = engine.scene.getObjectByName(n); if (o) o.visible = true; }); } };
}

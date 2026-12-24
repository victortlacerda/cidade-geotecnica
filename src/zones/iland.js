import * as THREE from 'three';
import * as M from '../kit/machines.js';
import { createProfile, col, ease, clamp01, win, mat, noclip } from './fprofile.js';
import { makeDozer } from './eroad4.js';
import { H as HT } from '../scene/terrain.js';

// ---------------------------------------------------------------------------
// I1 — Aterro sanitário. Seção em x = X1I, pelo meio do aterro (canto esquerdo da área afastada, ao lado da saída do túnel).
// Escava-se a célula, impermeabiliza-se o fundo (argila compactada, geomembrana, geotêxtil e camada drenante com os tubos
// de chorume), o lixo é disposto em camadas compactadas com cobertura diária, os drenos de gás sobem junto, o chorume vai
// para a lagoa, e no fim vêm a cobertura final e o monitoramento da água subterrânea. Valores de exemplo, não são de projeto.
// ---------------------------------------------------------------------------
export const X1I = -71;
const XEI = -59, HOLE_I = [X1I - 0.5, XEI + 0.5, -152.5, -99.5];
export const GEO_I = { x1: X1I, xe: XEI, hole: HOLE_I };
export const I_BOX = { x0: -125, x1: X1I, z0: -152, z1: -100 };
export const I1_CAM = { tx: X1I, ty: -2.4, tz: -124, yaw: -1.3, pitch: 0.14, dist: 52 };
export const I1_MCAM = { tx: X1I, ty: -2.6, tz: -134, yaw: -1.3, pitch: 0.22, dist: 86 };
// geometria da célula (z ao longo da seção)
const ZE0 = -146, ZE1 = -128, ZM = (ZE0 + ZE1) / 2, EB = -3.6, SL = 2;                     // bordas da cava, fundo e talude 1:2
const T_CL = 0.6, T_GM = 0.18, T_GT = 0.1, T_DR = 0.5;                                 // argila, geomembrana (ampliada), geotêxtil, drenagem
const LIFT = [0.68, 3.68], COVD = 0.4, FC = 0.6, FS = 0.25;                              // topo das camadas de lixo; cobertura diária e final
const NA = -9.7, ZL0 = -124.5, ZL1 = -118.5, LB = -1.6;                                  // nível d'água; lagoa de chorume
const ZW = [-150.5, -116.2], GD = [-140, -134];                                          // poços de monitoramento; drenos de gás
const fmt = (v, n = 1) => v.toFixed(n).replace('.', ',');
const pit = (z) => Math.max(EB, Math.min(0, Math.max(-(z - ZE0) / SL, -(ZE1 - z) / SL)));           // fundo escavado (0 fora da cava)
const mound = (z, h) => Math.min(h, (z - ZE0) / SL, (ZE1 - z) / SL);                     // topo de uma camada, com talude 1:2 nas bordas
const T_EX0 = 3, T_EX1 = 16, T_LN0 = 18, T_CLY = 25, T_GMB = 30, T_DRN = 37, T_LN1 = 41, T_W0 = 43, T_W1 = 64, T_W2 = 84, T_LCH = 86, T_LCH1 = 100, T_FC0 = 102, T_FC1 = 120, T_MO0 = 122, END = 148;
export const I1_STARTS = [0, T_LN0, T_W0, T_LCH, T_FC0, T_MO0];
const DIST = EB - T_CL - NA;
export const I1_STEPS = [
  { t: 'Escavação da célula', d: `O aterro sanitário guarda o lixo de uma cidade sem contaminar o solo, a água e o ar. Primeiro se escava a célula, uma cava de ${fmt(-EB)} m com taludes 1:2. O fundo fica bem acima do lençol freático: aqui sobram ${fmt(DIST)} m entre a base da impermeabilização e o nível d'água, e a norma brasileira (NBR 13896) pede pelo menos 1,5 m.` },
  { t: 'Impermeabilização de fundo', d: `O fundo e os taludes recebem, de baixo para cima: ${fmt(T_CL)} m de argila compactada em camadas, com permeabilidade da ordem de 10⁻⁹ m/s; a geomembrana de polietileno (PEAD, 2 mm), soldada em faixas e ancorada numa vala no topo do talude; um geotêxtil que protege a manta dos pedregulhos; e ${fmt(T_DR)} m de brita, a camada drenante, com tubos perfurados que recolhem o chorume.` },
  { t: 'Disposição em camadas', d: `Os caminhões descarregam o lixo na frente de trabalho, o trator espalha em camadas finas e o compactador passa várias vezes. No fim de cada dia o lixo é coberto com ${fmt(COVD)} m de solo (cobertura diária), contra urubus, ratos, odor e água de chuva. As camadas sobem até ${fmt(LIFT[1] + COVD)} m acima do terreno, com taludes 1:2. Os drenos de gás, colunas de brita com tubo perfurado, sobem junto com o lixo.` },
  { t: 'Chorume e gás', d: 'A água da chuva e a umidade do lixo atravessam as camadas e viram chorume, um líquido escuro e contaminante. Ele escorre até a camada drenante, entra nos tubos perfurados e segue por gravidade até a lagoa de chorume, também impermeabilizada, de onde vai para tratamento. A decomposição do lixo gera biogás (metano e CO₂), que sobe pelos drenos e é queimado no flare ou aproveitado para energia.' },
  { t: 'Cobertura final', d: `Quando a célula atinge a altura de projeto, recebe a cobertura final: ${fmt(FC)} m de argila compactada, que reduz a entrada de chuva, e ${fmt(FS)} m de solo vegetal com grama, contra a erosão. Canaletas no pé dos taludes levam a água de chuva para fora, longe do chorume.` },
  { t: 'Monitoramento', d: `O aterro é monitorado por décadas. Poços de monitoramento, um a montante e outro a jusante do aterro no sentido do fluxo da água subterrânea, descem até abaixo do nível d'água (${fmt(-NA)} m) com filtro na ponta. Amostras de água comparam os dois lados: se o poço de jusante mostrar contaminação que o de montante não tem, há vazamento. Também se medem os recalques do maciço, o nível de chorume e a vazão de gás.` },
];
export const I1_LABELS = [
  { k: 'esc', t: 'Escavadeira' }, { k: 'cava', t: 'Célula escavada' }, { k: 'argila', t: 'Argila compactada' }, { k: 'manta', t: 'Geomembrana (PEAD)' }, { k: 'anc', t: 'Vala de ancoragem da manta' },
  { k: 'dren', t: 'Camada drenante e tubos de chorume' }, { k: 'cam', t: 'Caminhão de lixo' }, { k: 'trator', t: 'Trator de esteira' }, { k: 'comp', t: 'Rolo compactador' }, { k: 'cobd', t: 'Cobertura diária' },
  { k: 'gas', t: 'Dreno de gás' }, { k: 'chor', t: 'Chorume' }, { k: 'lagoa', t: 'Lagoa de chorume' }, { k: 'flare', t: 'Queimador de biogás (flare)' }, { k: 'cobf', t: 'Cobertura final' },
  { k: 'poco', t: 'Poço de monitoramento' }, { k: 'na', t: 'Nível d\'água' }, { k: 'solo', t: 'Camadas do solo', fixed: [0, 0] },
];
export const I1 = { box: I_BOX };

export function createI1(engine, section) {
  return createProfile(engine, section, {
    key: 'I1', labels: I1_LABELS, starts: I1_STARTS, END, yb: -14, geo: GEO_I, zo: -94, hide: 'i-land',
    build(H) {
      const { root, place, X1, XP, person } = H;
      const C = { clay: col(0xd2683a), gm: col(0x0e0f12), gt: col(0xf2efe8), dr: col(0xaab6c2), w1: col(0x5b5f57), w2: col(0x6c6a5a), cov: col(0xc9a46a), fc: col(0xd2683a), fs: col(0x5e4630), lagM: col(0x0e0f12), lagL: col(0x3d2f18) };
      const mk = (th, color, ro, em, dx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, th, 1), noclip(color, { r: 0.6, e: em ?? 0x000000 })); m.renderOrder = ro; m.visible = false; m.userData.dx = dx; root.add(m); return m; };
      const vbar = (m, z, y0, y1) => { m.rotation.set(-Math.PI / 2, 0, 0); m.position.set(XP - (m.userData.dx || 0), (y0 + y1) / 2, z); m.scale.z = Math.max(0.001, Math.abs(y1 - y0)); };
      const hbar = (m, z0, z1, y) => { m.rotation.set(0, 0, 0); m.position.set(XP - (m.userData.dx || 0), y, (z0 + z1) / 2); m.scale.z = Math.max(0.001, Math.abs(z1 - z0)); };
      const sbar = (m, za, ya, zb, yb) => { m.position.set(XP - (m.userData.dx || 0), (ya + yb) / 2, (za + zb) / 2); m.rotation.set(-Math.atan2(yb - ya, zb - za), 0, 0); m.scale.z = Math.max(0.001, Math.hypot(zb - za, yb - ya)); };
      // camadas no tempo t (frente de avanço ao longo de z)
      const exc = (t) => ease(win(t, T_EX0, T_EX1));
      const front = (t, a, b) => ZE0 - 1 + (ZE1 - ZE0 + 2) * clamp01((t - a) / (b - a));     // posição da frente de trabalho
      const liftTop = (z, t, i) => { const [a, b] = i ? [T_W1, T_W2] : [T_W0, T_W1]; if (t < a || z > front(t, a, b)) return null; return mound(z, LIFT[i]); };
      // drenos de gás: tubos que sobem com o lixo; gotas de chorume; tubo para a lagoa; poços; setas do gás
      const gas = GD.map(() => ({ g: mk(0.7, 0x9aa0a6, 9, 0x222222, 0.01), p: mk(0.18, 0x2b2e33, 10, 0, 0.012), cap: mk(0.5, 0x3a3e45, 10, 0, 0.012) }));
      const drops = Array.from({ length: 14 }, () => mk(0.22, 0x5a4220, 12, 0x2a1a00, 0.02));
      const pipes = Array.from({ length: 5 }, () => mk(0.22, 0x2f78c4, 11, 0x0a2a55, 0.016));
      const outP = mk(0.22, 0x2f78c4, 11, 0x0a2a55, 0.016), outP2 = mk(0.22, 0x2f78c4, 11, 0x0a2a55, 0.016);
      const wells = ZW.map(() => ({ c: mk(0.3, 0xe8e6e0, 10, 0x222222, 0.012), f: mk(0.32, 0x2f78c4, 11, 0x0a2a55, 0.014), top: mk(0.45, 0x5a5e66, 10, 0, 0.012) }));
      const naL = mk(0.06, 0x9fd2ff, 12, 0x0a3a66, 0.022), arrows = Array.from({ length: 4 }, () => mk(0.08, 0xffe6a0, 12, 0x553300, 0.024));
      const anch = mk(0.4, 0x16181c, 10, 0, 0.012), anch2 = mk(0.4, 0x16181c, 10, 0, 0.012);
      // 3D: escavadeira, caminhões, trator, compactador, flare, canaletas
      const ex = M.excavator(0.8); ex.group.visible = false; root.add(ex.group);
      const tk = M.dumpTruck(0x2f9c5a); tk.scale.setScalar(0.8); tk.visible = false; root.add(tk);
      const dz = makeDozer(); dz.visible = false; root.add(dz);
      const rl = M.roller(); rl.scale.setScalar(0.8); rl.visible = false; root.add(rl);
      const flare = new THREE.Group(); { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 4, 8), mat(0x5a5e66)); p.position.y = 2; flare.add(p); const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffa13a, emissive: 0xff7a1a, emissiveIntensity: 1.5 })); f.position.y = 4.3; f.name = 'fl'; flare.add(f); }
      flare.position.set(X1 + 4, 0, ZL1 + 1.5); flare.visible = false; root.add(flare);
      // parede do fundo da cava (em x = XE), para a célula aparecer como buraco
      const ps = new THREE.Shape(); ps.moveTo(ZE0, 0); for (let z = ZE0; z <= ZE1 + 1e-6; z += 0.5) ps.lineTo(z, pit(z)); ps.lineTo(ZE1, 0); ps.lineTo(ZE0, 0);
      const backW = new THREE.Mesh(new THREE.ShapeGeometry(ps), mat(0x7a5a3a, { r: 1 })); backW.material.side = THREE.DoubleSide; backW.rotation.y = -Math.PI / 2; backW.position.x = H.XE - 0.05; backW.visible = false; root.add(backW);
      const topo = person(0x2f6fd0, 0xffffff); topo.group.visible = false; root.add(topo.group);
      const tech = person(0x2f9c5a, 0xf2b705); tech.group.visible = false; root.add(tech.group);
      const S = { ft: ZE0, top: 0, wTop: 0, dropZ: ZM, dropY: 0 };
      // topo atual do lixo (para drenos e máquinas)
      const wasteTop = (z, t) => { let y = null; for (let i = 0; i < 2; i++) { const v = liftTop(z, t, i); if (v !== null) y = v + (t > (i ? T_W2 : T_W1) - 0.5 || z < front(t, ...(i ? [T_W1, T_W2] : [T_W0, T_W1])) - 3 ? COVD : 0); } return y; };
      return {
        column(z, t, o) {
          const e = exc(t), base = pit(z) * e; let top = base, b = 0;
          const band = (lo, hi, c) => { if (hi - lo > 0.005 && b < 10) { o.lo[b] = lo; o.hi[b] = hi; o.c[b].copy(c); b++; } return Math.max(lo, hi); };
          const inPit = z > ZE0 - 1.4 && z < ZE1 + 1.4;
          if (inPit && t >= T_LN0) {
            const a = (lo, th, t0, t1) => lo + th * ease(win(t, t0, t1));
            top = band(top, a(top, T_CL, T_LN0, T_CLY), C.clay);
            if (t >= T_CLY) top = band(top, a(top, T_GM, T_CLY, T_GMB), C.gm);
            if (t >= T_GMB) top = band(top, a(top, T_GT, T_GMB, T_GMB + 3), C.gt);
            if (t >= T_GMB + 3 && z > ZE0 + 0.6 && z < ZE1 - 0.6) top = band(top, a(top, T_DR, T_GMB + 3, T_DRN), C.dr);
          }
          // lixo e cobertura diária, camada por camada
          for (let i = 0; i < 2; i++) {
            const v = liftTop(z, t, i); if (v === null || v <= top + 0.01) continue;
            const [a, bb] = i ? [T_W1, T_W2] : [T_W0, T_W1], done = t > bb - 0.5 || z < front(t, a, bb) - 3;
            top = band(top, v, i ? C.w2 : C.w1); if (done) top = band(top, v + COVD, C.cov);
          }
          // cobertura final
          if (t >= T_FC0 && z > ZE0 - 1 && z < ZE1 + 1) { const f = ease(win(t, T_FC0, T_FC0 + 10)), g = ease(win(t, T_FC0 + 9, T_FC1)); const fz = front(t, T_FC0, T_FC0 + 10); if (z < fz) top = band(top, top + FC * f, C.fc); if (t >= T_FC0 + 9 && z < front(t, T_FC0 + 9, T_FC1)) top = band(top, top + FS * g, C.fs); }
          // lagoa de chorume
          if (z > ZL0 && z < ZL1 && t >= T_LN0) { const d = Math.max(LB, Math.min(0, Math.max(-(z - ZL0) / 1.2, -(ZL1 - z) / 1.2))); band(d - 0.12, d, C.lagM); if (t >= T_LCH) band(d, Math.max(d, -0.45 * ease(win(t, T_LCH, T_LCH1)) + LB * (1 - ease(win(t, T_LCH, T_LCH1)))), C.lagL); top = Math.min(0, d - 0); }
          o.top = top;
          const grass = t >= T_FC1 - 4 && z > ZE0 - 1 && z < ZE1 + 1 && top > 0.2;
          o.topC.set(grass ? 0x6f9c50 : top > 0.05 ? (t >= T_FC0 ? 0xb0683f : 0x8f8368) : top < -0.05 ? 0x4e3a26 : 0x6f9c50);
        },
        update(c) {
          const { t, tAbs } = c; let note = '', label = null;
          const e = exc(t);
          // a face do corte acompanha a cava (para ela aparecer vazia)
          if (t < 0.3) S.ek = -1;
          const ek = Math.round(e * 20) + (t >= T_LN0 ? 100 : 0); if (ek !== S.ek) { S.ek = ek; H.section.setSurface((x, z) => Math.min(HT(x, z), pit(z) * e, z > ZL0 && z < ZL1 && t >= T_LN0 ? Math.max(LB - 0.12, Math.min(0, Math.max(-(z - ZL0) / 1.2, -(ZL1 - z) / 1.2))) : 0)); H.section.rebuildFace(); }
          backW.visible = e > 0.01; backW.scale.y = Math.max(0.001, e);
          // máquinas
          ex.group.visible = t < T_EX1 + 1; if (ex.group.visible) { place(ex.group, X1 + 5, ZM - 6 + 12 * win(t, T_EX0, T_EX1), -Math.PI / 2, 0); ex.update(tAbs * 1.3); }
          const wOn = t >= T_W0 && t < T_W2; const i = t < T_W1 ? 0 : 1, fr = wOn ? front(t, ...(i ? [T_W1, T_W2] : [T_W0, T_W1])) : ZE0; S.ft = fr;
          tk.visible = (t >= T_EX0 && t < T_EX1) || wOn; if (tk.visible) { const ph = (tAbs * 0.25) % 1, zz = wOn ? Math.min(ZE1 - 2, fr + 2.5) : ZE1 + 3; place(tk, X1 + 8 + 2 * Math.sin(ph * 6.28), zz, Math.PI / 2, 0); if (tk.userData.bed) tk.userData.bed.rotation.z = wOn && ph > 0.5 && ph < 0.8 ? 0.6 * Math.sin((ph - 0.5) / 0.3 * Math.PI) : 0; }
          dz.visible = wOn; if (wOn) place(dz, X1 + 4.5, Math.max(ZE0 + 1, fr - 2 + Math.sin(tAbs * 0.9) * 1.2), Math.PI / 2, 0);
          rl.visible = (t >= T_LN0 && t < T_CLY) || wOn || (t >= T_FC0 && t < T_FC0 + 10); if (rl.visible) { const zz = wOn ? Math.max(ZE0 + 1, fr - 5) + 2 * Math.sin(tAbs * 0.6) : ZM + 6 * Math.sin(tAbs * 0.35); place(rl, X1 + 6.5, zz, Math.PI / 2, 0); }
          // geomembrana ancorada na vala do topo do talude
          anch.visible = anch2.visible = t >= T_CLY + 1; if (anch.visible) { vbar(anch, ZE0 - 1.6, -0.7, 0.02); vbar(anch2, ZE1 + 1.6, -0.7, 0.02); }
          // tubos de chorume na camada drenante (pontos) e tubo de saída até a lagoa
          pipes.forEach((m, k) => { const z = ZE0 + 4 + k * 2.5, y = pit(z) + T_CL + T_GM + T_GT + 0.2; const on = t >= T_DRN - 2 && z < ZE1 - 3; m.visible = on; if (on) hbar(m, z - 0.18, z + 0.18, y); });
          const yo = EB + T_CL + T_GM + T_GT + 0.2; outP.visible = outP2.visible = t >= T_DRN; if (outP.visible) { sbar(outP, ZE1 - 6, yo, ZE1 + 2, -1.0); sbar(outP2, ZE1 + 2, -1.0, ZL0 + 0.6, LB + 0.6); }
          // drenos de gás: sobem com o lixo
          GD.forEach((z, k) => { const g = gas[k], wt = wasteTop(z, t), base = pit(z) + T_CL + T_GM + T_GT; const on = t >= T_W0 + 2 && wt !== null; const topY = on ? (t >= T_FC1 ? mound(z, LIFT[1]) + COVD + FC + FS + 1.2 : wt + 0.8) : base;
            g.g.visible = g.p.visible = g.cap.visible = on; if (on) { vbar(g.g, z, base, topY - 0.6); vbar(g.p, z, base + 0.2, topY); vbar(g.cap, z, topY, topY + 0.25); } });
          // gotas de chorume descendo pelo lixo até a drenagem e seguindo pelo tubo
          const lOn = t >= T_W0 + 6 && t < T_FC1 + 6;
          drops.forEach((m, k) => { m.visible = lOn; if (!lOn) return; const z = ZE0 + 3 + ((k * 1.37) % (ZE1 - ZE0 - 6)), wt = wasteTop(z, t) ?? 0, by = pit(z) + T_CL + T_GM + T_GT + 0.25, ph = ((tAbs * 0.22 + k * 0.173) % 1); if (wt < by + 0.6) { m.visible = false; return; } const y = wt - (wt - by) * ph; vbar(m, z, y - 0.2, y + 0.05); });
          // setas do biogás subindo pelos drenos
          arrows.forEach((m, k) => { const z = GD[k % 2], wt = wasteTop(z, t); const on = t >= T_LCH && wt !== null && t < T_MO0; m.visible = on; if (!on) return; const ph = (tAbs * 0.5 + k * 0.5) % 1, y = pit(z) + 1 + (wt + 0.6 - pit(z) - 1) * ph; sbar(m, z, y, z + 0.2, y + 0.4); });
          flare.visible = t >= T_LCH + 4; if (flare.visible) { flare.position.y = 0; const f = flare.getObjectByName('fl'); f.scale.setScalar(0.8 + 0.25 * Math.sin(tAbs * 9) * Math.sin(tAbs * 3.3)); }
          // monitoramento: poços com filtro abaixo do nível d'água
          wells.forEach((w, k) => { const on = t >= T_MO0 + k * 3, d = NA - 2.3 * ease(win(t, T_MO0 + k * 3, T_MO0 + k * 3 + 6)), z = ZW[k]; w.c.visible = w.top.visible = on; w.f.visible = on && t > T_MO0 + k * 3 + 4; if (on) { vbar(w.c, z, Math.min(d + 1.5, 0), 0.9); vbar(w.top, z, 0.6, 1.0); } if (w.f.visible) vbar(w.f, z, NA - 2.3, NA + 0.6); });
          naL.visible = t >= T_MO0 + 2; if (naL.visible) hbar(naL, ZW[0] - 1.5, ZW[1] + 1.5, NA + 0.02);
          topo.group.visible = t < T_EX0 + 3; topo.group.position.set(X1 + 3, 0, ZE0 - 3); topo.group.rotation.y = -Math.PI / 2; topo.upper.rotation.x = 0.4;
          tech.group.visible = t >= T_MO0; if (tech.group.visible) { tech.group.position.set(X1 + 1.6, 0, ZW[1] + 1.2); tech.group.rotation.y = -Math.PI / 2; tech.upper.rotation.x = 0.4 + 0.15 * Math.sin(tAbs * 2); }
          // legenda
          if (t < T_EX0) { note = 'Terreno preparado; o fundo ficará bem acima do lençol freático'; label = 'na'; }
          else if (t < T_EX1 + 1) { note = `Escavando a célula · fundo a ${fmt(-pit(ZM) * e)} m de ${fmt(-EB)} m`; label = t < T_EX0 + 6 ? 'esc' : 'cava'; }
          else if (t < T_CLY) { note = `Argila compactada em camadas · ${fmt(T_CL)} m, permeabilidade ~10⁻⁹ m/s`; label = 'argila'; }
          else if (t < T_GMB) { note = 'Geomembrana de PEAD 2 mm, soldada e ancorada no topo do talude'; label = t < T_GMB - 2.5 ? 'manta' : 'anc'; }
          else if (t < T_LN1) { note = `Geotêxtil de proteção e ${fmt(T_DR)} m de brita com tubos de chorume`; label = 'dren'; }
          else if (t < T_W2) { const lt = LIFT[i] + COVD; note = `${i + 1}ª camada de lixo · frente em ${fmt(fr - ZE0, 0)} m de ${ZE1 - ZE0} m · topo +${fmt(lt)} m`; const ph = (t - T_W0) % 10; label = ph < 2.5 ? 'cam' : ph < 5 ? 'trator' : ph < 7.5 ? 'comp' : t > T_W0 + 10 ? 'gas' : 'cobd'; }
          else if (t < T_LCH) { note = 'Lixo disposto em duas camadas, com cobertura diária entre elas'; label = 'cobd'; }
          else if (t < T_LCH1) { note = 'Chorume desce até a drenagem e vai para a lagoa; o biogás sobe pelos drenos'; label = t < T_LCH + 5 ? 'chor' : t < T_LCH + 10 ? 'lagoa' : 'flare'; }
          else if (t < T_FC0) { note = 'Célula na altura de projeto'; label = 'gas'; }
          else if (t < T_FC1) { note = `Cobertura final: ${fmt(FC)} m de argila e ${fmt(FS)} m de solo com grama`; label = 'cobf'; }
          else if (t < T_MO0) { note = 'Aterro encerrado e coberto'; label = 'cobf'; }
          else { note = `Poços de monitoramento a montante e a jusante, com filtro abaixo do nível d'água (${fmt(-NA)} m)`; label = t < T_MO0 + 12 ? 'poco' : 'na'; }
          c.note = note; c.label = label; S.wTop = wasteTop(ZM, t) ?? 0;
        },
        idle: () => 'Aterro sanitário',
        anchors(a, t) {
          a.esc.set(ex.group.position.x, ex.group.position.y + 4.2, ex.group.position.z); a.cava.set(XP, EB * exc(t) + 0.4, ZM + 2);
          a.argila.set(XP, EB + 0.3, ZM - 3); a.manta.set(XP, pit(ZE0 + 3) + T_CL + 0.06, ZE0 + 3.2); a.anc.set(XP, -0.3, ZE1 + 1.6); a.dren.set(XP, EB + T_CL + 0.35, ZM + 2.5);
          a.cam.set(tk.position.x, tk.position.y + 3.2, tk.position.z); a.trator.set(dz.position.x, dz.position.y + 2.6, dz.position.z); a.comp.set(rl.position.x, rl.position.y + 2.4, rl.position.z);
          a.cobd.set(XP, LIFT[0] + COVD / 2, ZM - 3); a.gas.set(XP, Math.max(0.5, S.wTop - 0.5), GD[1]); a.chor.set(XP, EB + T_CL + 0.6, ZE1 - 5); a.lagoa.set(XP, LB + 0.6, (ZL0 + ZL1) / 2); a.flare.set(flare.position.x, 5.2, flare.position.z);
          a.cobf.set(XP, mound(ZM - 3, LIFT[1]) + COVD + FC, ZM - 3); a.poco.set(XP, -5, ZW[1]); a.na.set(XP, NA + 0.05, ZE0 - 1); a.solo.set(X1, -16, ZM);
        },
        vis: {
          esc: (t) => t >= T_EX0 && t < T_EX0 + 6, cava: (t) => t >= T_EX0 + 6 && t < T_LN0, argila: (t) => t >= T_LN0 && t < T_CLY, manta: (t) => t >= T_CLY && t < T_GMB - 2.5, anc: (t) => t >= T_GMB - 2.5 && t < T_GMB,
          dren: (t) => t >= T_GMB && t < T_W0, cam: (t) => t >= T_W0 && t < T_W2 && ((t - T_W0) % 10) < 2.5, trator: (t) => t >= T_W0 && t < T_W2 && ((t - T_W0) % 10) >= 2.5 && ((t - T_W0) % 10) < 5,
          comp: (t) => t >= T_W0 && t < T_W2 && ((t - T_W0) % 10) >= 5 && ((t - T_W0) % 10) < 7.5, cobd: (t) => (t >= T_W0 && t < T_W0 + 10 && ((t - T_W0) % 10) >= 7.5) || (t >= T_W2 && t < T_LCH),
          gas: (t) => (t >= T_W0 + 10 && t < T_W2 && ((t - T_W0) % 10) >= 7.5) || (t >= T_LCH1 && t < T_FC0), chor: (t) => t >= T_LCH && t < T_LCH + 5, lagoa: (t) => t >= T_LCH + 5 && t < T_LCH + 10, flare: (t) => t >= T_LCH + 10 && t < T_LCH1,
          cobf: (t) => t >= T_FC0 && t < T_MO0, poco: (t) => t >= T_MO0 && t < T_MO0 + 12, na: (t) => t < T_EX0 || t >= T_MO0 + 12,
        },
      };
    },
  });
}

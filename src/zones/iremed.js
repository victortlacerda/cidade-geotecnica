import * as THREE from 'three';
import * as M from '../kit/machines.js';
import { Kit, P, kitMesh } from '../kit/kit.js';
import { createProfile, col, ease, clamp01, win, mat, noclip } from './fprofile.js';
import { textPanel } from './gspt.js';
import { H as HT } from '../scene/terrain.js';
import { GEO_I, I_BOX, X1I } from './iland.js';

// ---------------------------------------------------------------------------
// I2 — Remediação de área contaminada. Mesma seção da I1 (x = X1I): um posto antigo com tanque furado. A gasolina desce,
// flutua no nível d'água e se dissolve; a pluma segue o fluxo da água subterrânea para o rio (z crescente).
// Investigação, remoção da fonte, barreira reativa, bombeio com extração de vapores e monitoramento. Valores de exemplo.
// ---------------------------------------------------------------------------
export const I2_CAM = { tx: X1I, ty: -6.2, tz: -116.5, yaw: -1.35, pitch: 0.13, dist: 60 };
export const I2_MCAM = { tx: X1I, ty: -5, tz: -128, yaw: -1.35, pitch: 0.2, dist: 88 };
const NA = -9.7, ZT = -142, YT = -2.35, RT = 1.15, PZ0 = -146.8, PZ1 = -137.2, PD = -4.2;       // nível d'água, tanque, cava de remoção
const ZPM = [-149.5, -136.5, -122, -104.5], ZPB = -130, ZSV = [-141, -133], ZBR = -109, YBR = -13.2;  // poços, vapores e barreira
const T_LK = 4, T_I = 24, T_S = 44, T_B = 66, T_P = 84, T_M = 110, END = 136;
const fmt = (v, n = 1) => v.toFixed(n).replace('.', ',');
export const I2_STARTS = [0, T_I, T_S, T_B, T_P, T_M];
export const I2_STEPS = [
  { t: 'Vazamento e pluma', d: 'Um tanque enterrado de um posto antigo corrói e vaza gasolina por anos. O produto desce pelo solo, deixa um resíduo preso nos poros e, por ser mais leve que a água, flutua sobre o nível d\'água: é a fase livre. Parte dele se dissolve (benzeno, tolueno, etilbenzeno e xilenos) e forma a pluma, que viaja com a água subterrânea em direção ao rio.' },
  { t: 'Investigação', d: 'A investigação vai da avaliação preliminar (histórico da área) à confirmatória e à detalhada, que delimita a pluma. Poços de monitoramento medem o nível d\'água, a espessura de fase livre e a concentração na água. Um poço fica a montante, como referência limpa. Com esses dados se faz a avaliação de risco à saúde e se definem as metas de remediação.' },
  { t: 'Remoção da fonte', d: `Enquanto a fonte existir, a pluma se renova. O posto é desativado, o tanque é esvaziado e retirado, e o solo mais contaminado é escavado (aqui, até ${fmt(-PD)} m) e levado para tratamento ou destinação licenciada. A cava é reaterrada com solo limpo. O que ficou abaixo dela será tratado no próprio local.` },
  { t: 'Barreira reativa', d: 'Antes de limpar o miolo, impede-se que a pluma chegue ao rio. Uma trincheira atravessa a areia saturada e se encaixa no silte, menos permeável. Ela é preenchida com areia e carvão ativado: a água passa e o contaminante fica retido. Para não desviar o fluxo, o recheio precisa ser mais permeável que o solo ao redor.' },
  { t: 'Bombeio e extração de vapores', d: 'O poço de bombeio rebaixa o nível d\'água, puxa a pluma para si e recolhe a fase livre. A água passa por separador água e óleo, torre de aeração e filtros de carvão ativado. Acima do nível d\'água, poços de vapor sugam o ar do solo e carregam a parte volátil do resíduo; funcionam melhor na areia do que na argila.' },
  { t: 'Monitoramento e encerramento', d: 'Com o bombeio desligado, a concentração costuma subir um pouco, porque o contaminante preso nos grãos volta para a água: é o rebote. Por isso as campanhas continuam. A área só é considerada reabilitada depois de várias campanhas seguidas abaixo da meta. Para o benzeno, a referência usada aqui é 5 µg/L na água subterrânea (CONAMA 420/2009).' },
];
export const I2_LABELS = [
  { k: 'tanque', t: 'Tanque enterrado com furo' }, { k: 'resid', t: 'Resíduo preso no solo' }, { k: 'livre', t: 'Fase livre (flutua na água)' }, { k: 'pluma', t: 'Pluma dissolvida' }, { k: 'fluxo', t: 'Fluxo da água para o rio' },
  { k: 'sonda', t: 'Sonda de perfuração' }, { k: 'pm', t: 'Poço de monitoramento' }, { k: 'mont', t: 'Poço a montante (referência)' }, { k: 'esc', t: 'Escavadeira' }, { k: 'cava', t: 'Solo contaminado removido' }, { k: 'reat', t: 'Reaterro com solo limpo' },
  { k: 'trinch', t: 'Trincheira da barreira' }, { k: 'barr', t: 'Barreira com carvão ativado' }, { k: 'bomb', t: 'Poço de bombeio' }, { k: 'cone', t: 'Cone de rebaixamento' }, { k: 'vap', t: 'Extração de vapores' }, { k: 'eta', t: 'Estação de tratamento' },
  { k: 'graf', t: 'Benzeno na água x tempo' }, { k: 'jus', t: 'Poço depois da barreira' }, { k: 'solo', t: 'Camadas do solo', fixed: [0, 0] },
];
export const I2 = { box: I_BOX };
const pit = (z) => Math.max(PD, Math.min(0, Math.max(-(z - PZ0), -(PZ1 - z))));                  // cava com taludes 1:1
// benzeno no poço da pluma (µg/L): queda com o bombeio, rebote ao desligar (mês 24), atenuação até a meta
const lg = (m) => (m <= 24 ? 3.62 - 2.5 * (m / 24) ** 0.85 : m <= 29 ? 1.12 + 0.42 * ease((m - 24) / 5) : 1.54 - 1.16 * ease((m - 29) / 17)), benz = (m) => 10 ** lg(m);
const month = (t) => (t < T_P + 3 ? 0 : t < T_M ? 24 * (t - T_P - 3) / (T_M - T_P - 3) : Math.min(48, 24 + 24 * (t - T_M) / 20));
const RAMP = [[0, 255, 226, 92], [0.35, 250, 160, 50], [0.65, 222, 72, 40], [0.88, 150, 24, 60], [1, 92, 14, 70]];
const shade = (c, out) => { let i = 1; while (i < RAMP.length - 1 && RAMP[i][0] < c) i++; const a = RAMP[i - 1], b = RAMP[i], q = clamp01((c - a[0]) / (b[0] - a[0])); for (let k = 0; k < 3; k++) out[k] = a[k + 1] + (b[k + 1] - a[k + 1]) * q; return out; };

export function createI2(engine, section) {
  return createProfile(engine, section, {
    key: 'I2', labels: I2_LABELS, starts: I2_STARTS, END, yb: -14, geo: GEO_I, zo: -94, hide: 'i-land',
    build(H) {
      const { root, place, X1, XP, person } = H;
      const mk = (th, color, em, dx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, th, 1), noclip(color, { r: 0.6, e: em ?? 0 })); m.renderOrder = 9; m.visible = false; m.userData.dx = dx; root.add(m); return m; };
      const vbar = (m, z, y0, y1) => { m.rotation.set(-Math.PI / 2, 0, 0); m.position.set(XP - m.userData.dx, (y0 + y1) / 2, z); m.scale.z = Math.max(0.001, Math.abs(y1 - y0)); };
      const sbar = (m, za, ya, zb, yb) => { m.position.set(XP - m.userData.dx, (ya + yb) / 2, (za + zb) / 2); m.rotation.set(-Math.atan2(yb - ya, zb - za), 0, 0); m.scale.z = Math.max(0.001, Math.hypot(zb - za, yb - ya)); };
      const add = (o) => { o.visible = false; root.add(o); return o; };
      // rebaixamento do nível d'água pelo bombeio
      let sPump = 0; const na = (z) => NA - 1.25 * sPump / (1 + (Math.abs(z - ZPB) / 3.2) ** 1.5);
      // --- mapa de concentração na face do corte (z -152 a -100, y 0 a -14)
      const GX = 312, GY = 84, plume = textPanel(52, 14, GX, GY, X1 - 0.032, -7, -126); plume.mesh.renderOrder = 4; const img = plume.g.createImageData(GX, GY), rgb = [0, 0, 0]; let lastK = -1;
      const exc = (t) => ease(win(t, T_S + 4, T_S + 11)), fill = (t) => ease(win(t, T_S + 14, T_S + 21));
      const drawPlume = (t) => {
        const k = Math.floor(t * 6); if (k === lastK) return; lastK = k;
        const yd = -3.3 - 6.6 * ease(win(t, T_LK + 1, T_LK + 8)), lens = ease(win(t, T_LK + 7, T_I)) * (1 - ease(win(t, T_P + 4, T_P + 19))), res = ease(win(t, T_LK, T_LK + 2)) * (1 - 0.96 * ease(win(t, T_P + 4, T_M - 2))) * (1 - ease(win(t, T_M, T_M + 14)));
        const F = ZT + 3 + 19 * win(t, T_LK + 9, T_I) + 9.5 * win(t, T_I, T_B + 12), m = month(t), dis = win(t, T_LK + 8, T_LK + 13) * clamp01((lg(m) - 0.55) / 3.07), ex = exc(t), D = img.data;
        for (let j = 0; j < GY; j++) { const y = -(j + 0.5) * 14 / GY; for (let i = 0; i < GX; i++) {
          const z = -152 + (i + 0.5) * 52 / GX, o = (j * GX + i) * 4, w = na(z); let c = 0;
          if (t > T_LK && !(ex > 0.01 && y > pit(z) * ex - 0.02)) {
            const wob = 0.35 * Math.sin(y * 2.1 + 1) + 0.2 * Math.sin(y * 5.3), wd = 0.75 + 0.16 * (-y - 3), rz = (z - ZT - wob) / wd;
            if (y < -2.6 && y > w) c = 0.72 * res * Math.exp(-rz * rz) * clamp01((y - yd) / 0.6);
            if (lens > 0.01) { const a = (z - ZT - 2.5) / (2 + 5.5 * lens), h = 0.62 * Math.sqrt(Math.max(0, 1 - a * a)) * lens; if (y > w - 0.12 && y < w + h) c = Math.max(c, 0.98); }
            if (dis > 0 && y <= w) {
              const s = clamp01((z - ZT + 5) / (F - ZT + 5)), th = 0.7 + 2.5 * Math.sin(Math.PI * Math.min(1, 0.22 + s * 0.68)), v = 1 - (w - y) / th;
              if (z > ZT - 5 && z < F && v > 0) { let q = 0.9 * dis * Math.min(1, v * 1.7) * Math.min(1, (z - ZT + 5) / 3) * Math.min(1, (F - z) / 3.5) * (1 - 0.55 * s); if (z > ZBR && t > T_B + 7) q = 0; c = Math.max(c, q); }
            }
          }
          shade(c, rgb); D[o] = rgb[0]; D[o + 1] = rgb[1]; D[o + 2] = rgb[2]; D[o + 3] = 255 * Math.min(0.9, clamp01((c - 0.02) / 0.25));
        } }
        plume.g.putImageData(img, 0, 0); plume.tx.needsUpdate = true;
      };
      root.add(plume.mesh); drawPlume(0);
      // --- gráfico do benzeno (escala log) com a meta e a escala de cores da pluma
      const PX = 44, CW = 20, CH = 6.4, chart = textPanel(CW, CH, CW * PX, CH * PX, X1 - 0.07, -17.4, -127.5), G = chart.g; let lastQ = -1; root.add(chart.mesh);
      const drawChart = (m) => {
        const q = Math.floor(m * 3); if (q === lastQ) return; lastQ = q; const W = CW * PX, h = CH * PX, x0 = 92, x1 = W - 170, y0 = h - 40, y1 = 44, X = (v) => x0 + (x1 - x0) * v / 48, Y = (l) => y0 - (y0 - y1) * l / 4;
        G.clearRect(0, 0, W, h); G.fillStyle = 'rgba(20,24,30,.86)'; G.beginPath(); G.roundRect(0, 0, W, h, 14); G.fill(); G.fillStyle = '#fff'; G.font = '600 20px Arial'; G.textAlign = 'left'; G.fillText('Benzeno no poço da pluma (µg/L, exemplo)', 20, 28); G.lineWidth = 1; G.font = '600 17px Arial';
        for (let l = 0; l <= 4; l++) { G.strokeStyle = 'rgba(255,255,255,.2)'; G.beginPath(); G.moveTo(x0, Y(l)); G.lineTo(x1, Y(l)); G.stroke(); G.textAlign = 'right'; G.fillText((10 ** l).toLocaleString('pt-BR'), x0 - 8, Y(l) + 6); }
        G.textAlign = 'center'; for (let v = 0; v <= 48; v += 12) G.fillText(v ? `${v} meses` : 'início', X(v), h - 14);
        G.strokeStyle = '#7be08a'; G.lineWidth = 3; G.setLineDash([10, 7]); G.beginPath(); G.moveTo(x0, Y(Math.log10(5))); G.lineTo(x1, Y(Math.log10(5))); G.stroke(); G.setLineDash([]); G.fillStyle = '#7be08a'; G.textAlign = 'left'; G.fillText('meta 5', x0 + 8, Y(Math.log10(5)) - 7);
        if (m >= 24) { G.strokeStyle = 'rgba(255,255,255,.55)'; G.lineWidth = 2; G.beginPath(); G.moveTo(X(24), y1); G.lineTo(X(24), y0); G.stroke(); G.fillStyle = '#fff'; G.fillText('bombeio desligado', X(24) + 8, y1 + 16); }
        G.strokeStyle = '#ffb03a'; G.lineWidth = 4; G.beginPath(); for (let v = 0; v <= m + 0.01; v += 0.5) v ? G.lineTo(X(v), Y(lg(v))) : G.moveTo(X(v), Y(lg(v))); G.stroke(); G.fillStyle = '#ffb03a'; G.beginPath(); G.arc(X(m), Y(lg(m)), 7, 0, 7); G.fill();
        const lx = W - 132; G.fillStyle = '#fff'; G.fillText('na seção', lx, 60); [[1, 'fase livre'], [0.68, 'alta'], [0.35, 'média'], [0.05, 'baixa']].forEach(([c, n], i) => { shade(c, rgb); G.fillStyle = `rgb(${rgb.map(Math.round)})`; G.fillRect(lx, 76 + i * 34, 24, 22); G.fillStyle = '#fff'; G.fillText(n, lx + 32, 93 + i * 34); }); chart.tx.needsUpdate = true;
      };
      drawChart(0);
      // --- peças na seção
      const disc = (r, c, dx) => { const g = new THREE.CircleGeometry(r, 32); g.rotateY(-Math.PI / 2); const m = new THREE.Mesh(g, noclip(c, { r: 0.6, e: 0 })); m.position.x = XP - dx; m.renderOrder = 9; return m; };
      const tank = add(new THREE.Group()); { const a = disc(RT, 0x3d434b, 0), b = disc(RT - 0.12, 0xaab0b6, 0.006); tank.add(a, b); const f = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 1.7), noclip(0xc87a2a, { r: 0.4, e: 0x3a1c00 })); f.position.set(XP - 0.012, -0.42, 0); f.name = 'gas'; const h = disc(0.16, 0x5a1408, 0.016); h.position.set(XP - 0.018, -RT + 0.08, 0.15); tank.add(f, h); tank.position.set(0, YT, ZT); }
      const feed = mk(0.14, 0x3d434b, 0, 0.002), drops = Array.from({ length: 7 }, () => mk(0.16, 0xe0852a, 0x4a2200, 0.02));
      const wl = Array.from({ length: 40 }, () => mk(0.09, 0x8fd0ff, 0x1a5a90, 0.018)), flow = Array.from({ length: 6 }, () => [mk(0.1, 0xe8f6ff, 0x3a6a90, 0.03), mk(0.1, 0xe8f6ff, 0x3a6a90, 0.03), mk(0.1, 0xe8f6ff, 0x3a6a90, 0.03)]);
      const well = (c, w = 0.3) => ({ c: mk(w, c, 0x1c1c1c, 0.008), f: mk(w + 0.04, 0x2f78c4, 0x0a2a55, 0.012), top: mk(w + 0.22, 0x5a5e66, 0, 0.01) }), pm = ZPM.map(() => well(0xe8e6e0)), pb = well(0xc9d2da, 0.5), sv = ZSV.map(() => well(0xf0c24a));
      const setW = (w, z, on, k, bot, f0, f1, top = 0.8) => { w.c.visible = on; w.top.visible = on && k > 0.95; w.f.visible = on && k > 0.95; if (!on) return; vbar(w.c, z, bot * k, top); vbar(w.top, z, top - 0.35, top + 0.1); vbar(w.f, z, f0, f1); };
      const up = Array.from({ length: 5 }, () => mk(0.24, 0x3aa0ff, 0x0a3a77, 0.02)), va = Array.from({ length: 8 }, () => mk(0.14, 0xfff1a8, 0x6a5000, 0.02)), vin = Array.from({ length: 8 }, () => mk(0.09, 0xfff1a8, 0x6a5000, 0.02));
      const tr = mk(1.1, 0x2a1e14, 0, 0.002), br = mk(1.1, 0x26282c, 0x050505, 0.006), dots = Array.from({ length: 16 }, (_, i) => { const m = mk(0.14, 0xd9c08a, 0x221a08, 0.01); m.userData.k = i; return m; }), brCap = mk(1.1, 0xc97a4f, 0, 0.008);
      // --- objetos em 3D
      const kg = (f) => { const k = new Kit(); f(k); return add(kitMesh(k.geo())); }, W = 0xe9e5da;
      const posto = kg((k) => { k.box(9, 0.12, 9.5, 0xa9a59b, 0, 0.06, 0, P.conc).box(7.4, 0.55, 6.4, W, 0, 4.4, 0).box(7.46, 0.2, 6.46, 0x2f6f5a, 0, 4.4, 0); for (const x of [-2.4, 2.4]) k.cyl(0.16, 4.2, 0x8a8f96, x, 2.1, 0).box(0.8, 0.2, 2.6, W, x, 0.2, 0, P.conc).box(0.55, 1.5, 0.9, 0x2f6f5a, x, 1.05, 0.5).box(0.57, 0.4, 0.7, 0x1c2a33, x, 1.45, 0.5, P.glass).hose([[x, 1.3, 1], [x, 0.7, 1.35], [x, 1.1, 1.1]], 0.05); k.box(3.2, 2.6, 3, W, 3, 1.3, -6.2, P.conc).box(0.1, 1.2, 2, 0x1c2a33, 1.36, 1.4, -6.2, P.glass).box(3.4, 0.2, 3.2, 0x2f6f5a, 3, 2.7, -6.2); });
      posto.position.set(X1 + 5.6, 0, ZT + 0.5);
      const tk3 = kg((k) => { k.cyl(RT, 5, 0x5a5048, 0, 0, 0, 'x', P.steel, 22); for (const x of [-1.8, 0, 1.8]) k.cyl(RT + 0.03, 0.14, 0x7a4a30, x, 0, 0, 'x', P.steel, 22); });
      const eta = kg((k) => { k.box(3.4, 0.2, 8.4, 0xa9a59b, 0, 0.1, 0, P.conc).box(1.7, 1.5, 2.6, 0x2f6fa8, 0, 1.0, -2.6).box(1.5, 0.08, 2.4, 0x1c2a33, 0, 1.78, -2.6, P.glass).cyl(0.55, 4.6, 0xd5d9dc, 0, 2.5, 0.1, 'y', P.paint, 18).cyl(0.3, 0.7, 0x8a8f96, 0, 5.1, 0.1); for (const z of [1.8, 3.2]) k.cyl(0.52, 2.0, 0x3a3e45, 0, 1.3, z, 'y', P.paint, 16).sph(0.52, 0x3a3e45, 0, 2.3, z, P.paint, 0.5, 14); k.bar([-0.9, 0.6, -1.4], [-0.9, 0.6, 3.6], 0.14, 0x2f78c4, P.steel, true).bar([0, 1.7, -1.3], [0, 4.2, -0.5], 0.12, 0x2f78c4, P.steel, true); });
      eta.position.set(X1 + 4.2, 0, -121.5);
      const pipe = kg((k) => { k.bar([0.5, 0.3, ZPB], [2.6, 0.3, -124.8], 0.16, 0x2f78c4, P.steel, true); for (const z of ZSV) k.bar([0.5, 0.42, z], [2.9, 0.42, -125], 0.12, 0xf0c24a, P.steel, true); }); pipe.position.x = X1;
      const ex = M.excavator(0.85), rig = M.tripodRig(), tk = M.dumpTruck(0x5b7fa6); add(ex.group); add(rig.group); add(tk); tk.scale.setScalar(0.8);
      const ps = new THREE.Shape(); ps.moveTo(PZ0, 0); for (let z = PZ0; z <= PZ1 + 1e-6; z += 0.2) ps.lineTo(z, pit(z)); ps.lineTo(PZ0, 0);
      const backW = new THREE.Mesh(new THREE.ShapeGeometry(ps), mat(0x8a4a30, { r: 1 })); backW.material.side = THREE.DoubleSide; backW.rotation.y = -Math.PI / 2; backW.position.x = H.XE - 0.05; add(backW);
      const tec = person(0xf4f4f0, 0xffffff), op = person(0xe8742c, 0xf2b705); add(tec.group); add(op.group);
      const CL = col(0xb98a5a), S = { ek: -1, zr: ZPM[0] };
      return {
        column(z, t, o) {
          const e = exc(t), base = pit(z) * e, f = fill(t); let top = base; if (f > 0.001 && base < -0.01) { top = base * (1 - f); o.lo[0] = base; o.hi[0] = top; o.c[0].copy(CL); }
          o.top = top; o.topC.set(z > PZ0 - 1 && z < PZ1 + 1 && t > T_S + 4 && t < T_M + 6 ? (f > 0.5 ? 0xb98a5a : 0x8a5a3c) : 0x6f9c50);
        },
        update(c) {
          const { t, tAbs } = c; let note = '', label = null; const e = exc(t), m = month(t);
          sPump = ease(win(t, T_P + 3, T_P + 9)) * (1 - ease(win(t, T_M, T_M + 4)));
          if (t < 0.3) S.ek = -1; const ek = Math.round(e * 20); if (ek !== S.ek) { S.ek = ek; H.section.setSurface((x, z) => Math.min(HT(x, z), pit(z) * e)); H.section.rebuildFace(); }
          plume.mesh.visible = true; drawPlume(t); chart.mesh.visible = t >= T_P; if (chart.mesh.visible) drawChart(m);
          // posto, tanque e vazamento
          const dem = ease(win(t, T_S + 1, T_S + 4)), lift = ease(win(t, T_S + 8, T_S + 12)); posto.visible = dem < 1; posto.scale.y = Math.max(0.01, 1 - dem);
          tank.visible = t < T_S + 8; const gas = tank.getObjectByName('gas'), lv = 1 - 0.65 * win(t, T_LK, T_I) - 0.35 * win(t, T_S, T_S + 3); gas.scale.y = Math.max(0.01, lv); gas.position.y = -0.87 + 0.45 * lv;
          feed.visible = t < T_S + 4; if (feed.visible) vbar(feed, ZT - 0.5, YT + RT - 0.1, 0.05); tk3.visible = t >= T_S + 8 && t < T_S + 14; if (tk3.visible) tk3.position.set(X1 + 4.5, YT + 5.2 * lift, ZT);
          drops.forEach((d, i) => { d.visible = t > T_LK && t < T_S; if (!d.visible) return; const ph = (tAbs * 0.28 + i / 7) % 1, y1 = Math.max(NA + 0.3, -3.5 - 6.6 * ease(win(t, T_LK + 1, T_LK + 8))), y = -3.5 + (y1 + 3.5) * ph, z = ZT + 0.35 * Math.sin(y * 2.1 + 1) + 0.2 * Math.sin(y * 5.3 + i); vbar(d, z, y - 0.13, y + 0.13); });
          // nível d'água e setas do fluxo
          wl.forEach((b, i) => { const z0 = -152 + i * 1.3; b.visible = true; sbar(b, z0, na(z0), z0 + 1.32, na(z0 + 1.32)); });
          flow.forEach((a, i) => { const ph = (tAbs * 0.05 + i / 6) % 1; let z = -150 + 48 * ph, d = 1; if (sPump > 0.5) { const s = i % 2 ? 1 : -1; if (i < 4) { z = ZPB + s * (11 - 9.5 * ((tAbs * 0.12 + i / 4) % 1)); d = -s; } } const y = -11.1; a.forEach((b) => (b.visible = true)); sbar(a[0], z - 0.55, y, z + 0.55, y); sbar(a[1], z + d * 0.55, y, z + d * 0.2, y + 0.28); sbar(a[2], z + d * 0.55, y, z + d * 0.2, y - 0.28); });
          // poços de monitoramento
          const pw = (t - T_I) / 3.6; pm.forEach((w, i) => setW(w, ZPM[i], t >= T_I + i * 3.6, ease(clamp01(pw - i) * 1.4), -12.4, -12.4, NA + 0.7));
          const ri = Math.max(0, Math.min(3, Math.floor(pw))); rig.group.visible = t >= T_I && t < T_I + 15; if (rig.group.visible) { place(rig.group, X1 + 1.8, ZPM[ri], -Math.PI / 2); rig.update(tAbs); } S.zr = ZPM[ri];
          const sampling = (t >= T_I + 15 && t < T_S) || t >= T_M + 4, si = t < T_S ? Math.min(3, Math.floor((t - T_I - 15) / 1.3)) : 1 + Math.floor((t - T_M - 4) / 4) % 3;
          tec.group.visible = sampling || t < T_I; tec.group.position.set(X1 + 1.5, 0, sampling ? ZPM[si] + 0.8 : -133); tec.group.rotation.y = sampling ? Math.PI : -Math.PI / 2; tec.upper.rotation.x = sampling ? 0.45 + 0.1 * Math.sin(tAbs * 2) : 0.1;
          // remoção da fonte e barreira
          const tc = win(t, T_B, T_B + 7), fc = ease(win(t, T_B + 7, T_B + 14)), exS = t >= T_S + 1 && t < T_S + 21, exB = t >= T_B && t < T_B + 15; ex.group.visible = exS || exB; if (ex.group.visible) { place(ex.group, X1 + 3.4, exS ? PZ1 + 4.6 : ZBR + 4.8, Math.PI / 2); ex.update(tAbs * 1.3); }
          tk.visible = (t >= T_S + 4 && t < T_S + 21) || (t >= T_B + 1 && t < T_B + 14); if (tk.visible) place(tk, X1 + 8.6, (exS ? PZ1 + 5 : ZBR + 4) + 1.2 * Math.sin(tAbs * 0.3), Math.PI / 2);
          backW.visible = e > 0.01 && fill(t) < 0.99; backW.scale.y = Math.max(0.001, e);
          tr.visible = t >= T_B && fc < 1; if (tr.visible) vbar(tr, ZBR, YBR * tc, 0.02); br.visible = fc > 0; const yt = YBR + (YBR * -1 - 7.6) * fc; if (br.visible) vbar(br, ZBR, YBR, yt);
          dots.forEach((d, i) => { const y = YBR + 0.3 + i * 0.33, z = ZBR + (((i * 0.618) % 1) - 0.5) * 0.8; d.visible = fc > 0 && y < yt; if (d.visible) vbar(d, z, y - 0.07, y + 0.07); }); brCap.visible = t > T_B + 13; if (brCap.visible) vbar(brCap, ZBR, -7.6, 0.02);
          op.group.visible = exS || exB || (t >= T_P && t < T_M); op.group.position.set(X1 + 1.6, 0, exS ? PZ1 + 1.6 : exB ? ZBR - 2.4 : -126.6); op.group.rotation.y = -Math.PI / 2; op.arm && (op.arm.rotation.x = -0.6 + 0.4 * Math.sin(tAbs * 1.7));
          // bombeio, vapores e tratamento
          const kp = ease(win(t, T_P, T_P + 3)); setW(pb, ZPB, t >= T_P, kp, -11.8, -11.8, -9.9, 0.9); sv.forEach((w, i) => setW(w, ZSV[i], t >= T_P, kp, -9.2, -9.2, i ? -7.2 : -5.2, 0.7)); eta.visible = pipe.visible = t >= T_P + 1;
          const run = t >= T_P + 4 && t < T_M; up.forEach((b, i) => { b.visible = run; if (run) { const y = -11.6 + 12.2 * ((tAbs * 0.35 + i / 5) % 1); vbar(b, ZPB, y - 0.3, y + 0.3); } });
          va.forEach((b, i) => { b.visible = run; if (run) { const y = -8.8 + 9.3 * ((tAbs * 0.45 + i / 4) % 1); vbar(b, ZSV[i % 2], y - 0.2, y + 0.2); } }); vin.forEach((b, i) => { b.visible = run; if (run) { const s = i % 4 < 2 ? 1 : -1, z = ZSV[i % 2] + s * (3.2 - 2.9 * ((tAbs * 0.3 + i / 8) % 1)); sbar(b, z - 0.25, -8.4 + (i > 3 ? 0.7 : 0), z + 0.25, -8.4 + (i > 3 ? 0.7 : 0)); } });
          // legenda
          if (t < T_LK) { note = 'Posto antigo com tanque enterrado, sem controle de vazamento'; label = 'tanque'; }
          else if (t < T_LK + 8) { note = 'A gasolina vaza e desce, deixando resíduo preso nos poros'; label = t < T_LK + 3 ? 'tanque' : 'resid'; }
          else if (t < T_LK + 13) { note = 'Mais leve que a água, a fase livre se espalha sobre o nível d\'água'; label = 'livre'; }
          else if (t < T_I) { note = 'Parte se dissolve e a pluma avança com o fluxo, em direção ao rio'; label = t < T_I - 3.5 ? 'pluma' : 'fluxo'; }
          else if (t < T_I + 15) { note = ['Poço a montante: referência sem contaminação', 'Poço perto da fonte: encontra fase livre', 'Poço no meio da pluma', 'Poço a jusante, antes do rio'][ri]; label = ri === 0 && pw > 0.6 ? 'mont' : pw % 1 > 0.55 ? 'pm' : 'sonda'; }
          else if (t < T_S) { note = 'Amostras de água de cada poço vão para o laboratório'; label = 'pm'; }
          else if (t < T_S + 8) { note = t < T_S + 4 ? 'Posto desativado e tanque esvaziado' : `Escavando o solo contaminado · ${fmt(-PD * e)} m de ${fmt(-PD)} m`; label = t < T_S + 4 ? 'tanque' : 'esc'; }
          else if (t < T_S + 14) { note = 'Tanque retirado; o solo segue para destinação licenciada'; label = 'cava'; }
          else if (t < T_B) { note = 'Cava reaterrada com solo limpo, compactado em camadas'; label = 'reat'; }
          else if (t < T_B + 7) { note = `Trincheira até o silte · ${fmt(-YBR * tc)} m de ${fmt(-YBR)} m`; label = 'trinch'; }
          else if (t < T_P) { note = t < T_B + 14 ? 'Preenchendo com areia e carvão ativado' : 'A água passa e o contaminante fica retido na barreira'; label = 'barr'; }
          else if (t < T_M) { note = t < T_P + 4 ? 'Instalando poço de bombeio, poços de vapor e estação de tratamento' : `Mês ${Math.round(m)} · benzeno ${Math.round(benz(m)).toLocaleString('pt-BR')} µg/L · nível rebaixado ${fmt(1.25 * sPump)} m no poço`; const q = t - T_P; label = q < 6 ? 'bomb' : q < 11 ? 'cone' : q < 16 ? 'vap' : q < 21 ? 'eta' : 'graf'; }
          else { const b = benz(m), s = b < 10 ? fmt(b) : String(Math.round(b)); note = m < 29 ? `Bombeio desligado: rebote para ${s} µg/L` : b > 5 ? `Mês ${Math.round(m)} · benzeno ${s} µg/L, ainda acima da meta` : `Mês ${Math.round(m)} · benzeno ${s} µg/L, abaixo da meta de 5 µg/L`; label = t < T_M + 12 ? 'graf' : t < T_M + 18 ? 'jus' : 'graf'; }
          c.note = note; c.label = label; S.l = label;
        },
        idle: () => 'Remediação de área contaminada',
        anchors(a, t) {
          a.tanque.set(XP, YT + 0.3, ZT); a.resid.set(XP, -6, ZT + 0.4); a.livre.set(XP, NA + 0.35, ZT + 4); a.pluma.set(XP, NA - 1.5, -130); a.fluxo.set(XP, -11.1, -114); a.sonda.set(X1 + 1.8, 4, S.zr); a.pm.set(XP, -5, t < T_I + 15 ? S.zr : ZPM[2]); a.mont.set(XP, -5, ZPM[0]);
          a.esc.set(ex.group.position.x, 3.6, ex.group.position.z); a.cava.set(XP, PD + 0.3, ZT); a.reat.set(XP, -2.4, ZT); a.trinch.set(XP, -5, ZBR); a.barr.set(XP, -10.6, ZBR); a.bomb.set(XP, -4, ZPB); a.cone.set(XP, na(ZPB + 1), ZPB + 1); a.vap.set(XP, -6.5, ZSV[0]); a.eta.set(X1 + 4.2, 5.4, -121.4);
          a.graf.set(XP, -14.4, -121); a.jus.set(XP, -6, ZPM[3]); a.solo.set(X1, -13.6, -148);
        },
        vis: Object.fromEntries(I2_LABELS.filter((l) => l.k !== 'solo').map((l) => [l.k, () => S.l === l.k])),
      };
    },
  });
}

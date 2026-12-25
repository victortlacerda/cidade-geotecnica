import * as THREE from 'three';
import * as M from '../kit/machines.js';
import { Kit, P, kitMesh } from '../kit/kit.js';
import { createProfile, col, ease, clamp01, win, noclip } from './fprofile.js';
import { textPanel } from './gspt.js';
import { GEO_I, I_BOX, X1I } from './iland.js';

// ---------------------------------------------------------------------------
// I3 — Poço de monitoramento da água subterrânea, visto de perto na mesma seção da I1 (x = X1I). Perfuração com trado oco,
// tubo e filtro, pré-filtro, selo e cimentação, desenvolvimento, medição do nível e do sentido do fluxo, e amostragem em
// baixa vazão. As larguras do furo e do tubo são ampliadas para dar leitura. Valores de exemplo, não são de projeto.
// ---------------------------------------------------------------------------
export const I3_CAM = { tx: X1I, ty: -5.4, tz: -122.6, yaw: -1.4, pitch: 0.1, dist: 38 };
export const I3_MCAM = { tx: X1I, ty: -6, tz: -126, yaw: -1.4, pitch: 0.14, dist: 66 };
const ZW = -126, NA = -9.7, BOT = -12.9, F0 = -12.5, F1 = -8.9, PF = -8.2, SB = -7.0, CI = -0.5;   // fundo do furo, filtro, topo do pré-filtro, do selo e da calda
const T_TB = 20, T_AN = 36, T_DV = 62, T_NV = 78, T_AM = 100, END = 126;
const fmt = (v, n = 1) => v.toFixed(n).replace('.', ',');
// nível em três poços (coordenadas em m, cotas em m): o plano que passa por eles dá o gradiente e o sentido do fluxo
const PW = [['PM-1', 0, 0, 90.6], ['PM-2', 40, 0, 90.3], ['PM-3', 10, 30, 90.41]];
const GA = (PW[1][3] - PW[0][3]) / 40, GB = (PW[2][3] - PW[0][3] - GA * 10) / 30, GI = Math.hypot(GA, GB), K = 2e-5, NE = 0.2, VEL = K * GI / NE * 3.15576e7;
export const I3_STARTS = [0, T_TB, T_AN, T_DV, T_NV, T_AM];
export const I3_STEPS = [
  { t: 'Perfuração com trado oco', d: `O trado oco é um tubo com hélice por fora. Ele perfura a seco, sem lama que contamine a água, e o próprio tubo segura a parede do furo. Aqui vai até ${fmt(-BOT)} m, passando do nível d'água. O solo que sobe é descrito camada por camada. Na animação, as larguras do furo e do tubo estão ampliadas.` },
  { t: 'Tubo e filtro', d: `O tubo de PVC desce por dentro do trado, com tampa no fundo. O trecho de baixo é o filtro, com ranhuras finas por onde a água entra (de ${fmt(-F1)} a ${fmt(-F0)} m). O filtro passa um pouco acima do nível d'água para o poço captar também produtos que flutuam, como a gasolina, e acompanhar a variação do nível.` },
  { t: 'Pré-filtro, selo e cimentação', d: `Conforme o trado sobe, o espaço em volta do tubo é preenchido de baixo para cima: areia selecionada (pré-filtro) até ${fmt(-PF)} m, que segura o solo fino; bentonita (selo) até ${fmt(-SB)} m, que incha e veda; e calda de cimento com bentonita até perto da superfície. Sem o selo, a água da superfície desceria pelo furo e falsearia o resultado.` },
  { t: 'Acabamento e desenvolvimento', d: 'No topo entram a laje de concreto e a tampa com cadeado. Depois o poço é desenvolvido: a água é agitada e bombeada até sair limpa, para tirar os finos que a perfuração deixou no pré-filtro. Só depois de alguns dias, com a água em equilíbrio, o poço pode ser usado.' },
  { t: 'Nível d\'água e sentido do fluxo', d: `O medidor elétrico apita quando toca a água, e a profundidade é descontada da cota do topo do tubo. Com três poços ou mais, fora de uma mesma linha, traça-se o mapa do nível. A água corre da cota maior para a menor. Neste exemplo o gradiente é ${fmt(GI * 100, 2)}% e a velocidade, cerca de ${Math.round(VEL)} m por ano (K = 2·10⁻⁵ m/s, porosidade efetiva de 20%).` },
  { t: 'Amostragem em baixa vazão', d: 'Uma bomba pequena retira a água devagar, na altura do filtro, sem rebaixar o nível nem levantar finos. Medem-se pH, condutividade, oxigênio e turbidez até as leituras ficarem estáveis: sinal de que a água vem do solo, e não do que estava parado no tubo. Então os frascos são cheios, guardados em gelo e enviados ao laboratório com a ficha de custódia.' },
];
export const I3_LABELS = [
  { k: 'sonda', t: 'Perfuratriz' }, { k: 'trado', t: 'Trado oco' }, { k: 'tubo', t: 'Tubo de PVC' }, { k: 'filtro', t: 'Filtro ranhurado' }, { k: 'pre', t: 'Pré-filtro de areia' }, { k: 'selo', t: 'Selo de bentonita' }, { k: 'calda', t: 'Calda de cimento' },
  { k: 'tampa', t: 'Laje e tampa com cadeado' }, { k: 'agua', t: 'Água turva saindo do poço' }, { k: 'med', t: 'Medidor de nível' }, { k: 'na', t: 'Nível d\'água' }, { k: 'mapa', t: 'Mapa do nível com três poços' }, { k: 'bomba', t: 'Bomba de baixa vazão' }, { k: 'frasco', t: 'Frascos para o laboratório' },
  { k: 'fluxo', t: 'Entrada de água pelo filtro' }, { k: 'solo', t: 'Camadas do solo', fixed: [0, 0] },
];
export const I3 = { box: I_BOX };

export function createI3(engine, section) {
  return createProfile(engine, section, {
    key: 'I3', labels: I3_LABELS, starts: I3_STARTS, END, yb: -14, geo: GEO_I, zo: -94, hide: 'i-land',
    build(H) {
      const { root, place, X1, XP, person } = H;
      const rect = (w, c, dx, em = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1, w), noclip(c, { r: 0.7, e: em })); m.renderOrder = 8; m.visible = false; m.position.x = XP - dx; m.position.z = ZW; root.add(m); return m; };
      const setY = (m, a, b, z = ZW) => { m.visible = b - a > 0.01; if (!m.visible) return; m.position.y = (a + b) / 2; m.position.z = z; m.scale.y = b - a; };
      // furo e materiais (larguras ampliadas): furo 1,3 m, tubo 0,46 m
      const hole = rect(1.3, 0x4a3626, 0), sand = rect(1.3, 0xe9d9a6, 0.004), bent = rect(1.3, 0x5e6b52, 0.005), grout = rect(1.3, 0x9b9a95, 0.006), wat = rect(1.28, 0x3a8fd0, 0.003, 0x0a2a4a);
      const pvc = [rect(0.08, 0xf2efe8, 0.014, 0x222222), rect(0.08, 0xf2efe8, 0.014, 0x222222)], bore = rect(0.32, 0x565c66, 0.012), wIn = rect(0.32, 0x4aa3e6, 0.016, 0x0d3a66), foot = rect(0.48, 0xd8d4ca, 0.015), rib = Array.from({ length: 24 }, () => [rect(0.1, 0x2f78c4, 0.018, 0x0a2a55), rect(0.1, 0x2f78c4, 0.018, 0x0a2a55)]);
      const stem = [rect(0.12, 0xc9d0d8, 0.02, 0x3a3e44), rect(0.12, 0xc9d0d8, 0.02, 0x3a3e44)], fl = Array.from({ length: 40 }, () => { const m = rect(1.24, 0xdfe5ea, 0.018, 0x44484e); m.scale.y = 0.12; return m; });
      const grains = Array.from({ length: 26 }, (_, i) => { const m = rect(0.1, 0xffffff, 0.022); m.scale.y = 0.1; m.userData.i = i; return m; }), inflow = Array.from({ length: 12 }, () => { const m = rect(0.42, 0xbfe4ff, 0.024, 0x2a6a9a); m.scale.y = 0.09; return m; });
      const wl = rect(52, 0x8fd0ff, 0.002, 0x1a5a90), rope = rect(0.05, 0xf2b705, 0.026, 0x3a2a00), probe = rect(0.18, 0xe04a2a, 0.028, 0x3a0a00), pump = rect(0.24, 0xd9dde2, 0.028, 0x222222), hose = rect(0.09, 0x67c2ff, 0.027, 0x103a5a), slab = rect(2.4, 0xc9c4b8, 0.01), cas = rect(0.8, 0xe0a020, 0.009), cap = rect(0.92, 0x2f6f5a, 0.024);
      // objetos em 3D
      const kg = (f, x, z, ry = 0) => { const k = new Kit(); f(k); const m = kitMesh(k.geo()); m.visible = false; m.position.set(X1 + x, 0, z); m.rotation.y = ry; root.add(m); return m; };
      const rigG = kg((k) => { for (const z of [-0.9, 0.9]) { const i0 = k.g.length; k.track(3.6, 0.75, 0.55, z); for (let i = i0; i < k.g.length; i++) k.g[i].translate(2.2, 0, 0); } k.box(3.4, 0.5, 1.6, 0x3a3d42, 2.2, 0.95, 0, P.dark).box(1.7, 1.2, 1.5, 0xf2b705, 3, 1.75, 0).box(0.35, 7.2, 0.5, 0xf2b705, 0.62, 4.0, 0).bar([0.7, 5.6, 0], [2.6, 1.5, 0], 0.16, 0x8a8f96, P.steel, true).box(0.7, 0.2, 0.7, 0x8a8f96, 0.5, 7.7, 0, P.steel).box(0.6, 0.9, 0.3, 0x2b2d31, 1.6, 1.8, 0.95, P.dark); for (const z of [-1, 1]) k.box(0.2, 1.0, 0.2, 0x8a8f96, 0.7, 0.5, z * 0.8, P.steel).box(0.6, 0.1, 0.6, 0x55585e, 0.7, 0.05, z * 0.8, P.steel); }, 0.1, ZW);
      const head = kg((k) => k.box(0.9, 0.8, 0.9, 0x55585e, 0, 0, 0, P.steel).cyl(0.3, 0.6, 0x8a8f96, 0, -0.6, 0, 'y', P.steel, 12), 0.35, ZW);
      const pile = kg((k) => { for (let i = 0; i < 14; i++) k.sph(0.25 + 0.2 * ((i * 0.37) % 1), [0xa8683f, 0xc9a25a, 0x8a5a3c][i % 3], 1.4 + ((i * 0.618) % 1) * 1.4, 0.15, 1.8 + ((i * 0.75) % 1) * 1.6, P.conc, 0.6, 6); }, 0, ZW);
      const bags = kg((k) => { for (let i = 0; i < 9; i++) k.box(0.8, 0.22, 0.5, [0xe8ddc0, 0xcfc8b4, 0xb9b5ab][Math.floor(i / 3)], 2, 0.13 + (i % 3) * 0.23, -2.4 - Math.floor(i / 3) * 0.7, P.cloth); }, 0, ZW);
      const table = kg((k) => { k.box(0.9, 0.06, 2.2, 0xe9e5da, 1.7, 0.95, 2.4).box(0.7, 0.5, 0.9, 0x2f6fa8, 1.7, 0.27, 3.9).box(0.72, 0.1, 0.92, 0xf4f1ea, 1.7, 0.56, 3.9).box(0.35, 0.3, 0.45, 0xf2b705, 1.7, 1.13, 1.7); for (const z of [1.45, 3.35]) for (const x of [1.35, 2.05]) k.box(0.05, 0.95, 0.05, 0x8a8f96, x, 0.47, z, P.steel); for (let i = 0; i < 4; i++) k.cyl(0.08, 0.26, i % 2 ? 0x8a5a24 : 0xdfeaf0, 1.55, 1.11, 2.3 + i * 0.26, 'y', P.glass, 10).cyl(0.05, 0.07, 0x2b2d31, 1.55, 1.27, 2.3 + i * 0.26, 'y', P.dark, 8); }, 0, ZW);
      const drum = kg((k) => k.cyl(0.42, 1.0, 0x2f6fa8, 1.6, 0.5, 2.6, 'y', P.paint, 18).hose([[0, 0.9, 0], [0.7, 1.5, 1.2], [1.5, 1.3, 2.4]], 0.05), 0, ZW);
      const op = person(0xe8742c, 0xf2b705), tec = person(0xf4f4f0, 0xffffff); for (const p of [op, tec]) { p.group.visible = false; root.add(p.group); }
      const tree = [[X1 + 7, -142], [X1 + 8, -136], [X1 + 7.5, -108], [X1 + 9, -115]]; tree.forEach(([x, z]) => H.tree(x, z, 0, 1)); void place; void M;
      // painel: mapa do nível (etapa 5) e leituras de campo (etapas 4 e 6)
      const PX = 44, W = 15.4, HH = 8.6, pan = textPanel(W * 0.74, HH * 0.74, W * PX, HH * PX, X1 - 0.08, -5.2, ZW - 7.6), G = pan.g, CW = W * PX, CH = HH * PX; root.add(pan.mesh); let lastP = '';
      const frame = (t) => { G.clearRect(0, 0, CW, CH); G.fillStyle = 'rgba(20,24,30,.88)'; G.beginPath(); G.roundRect(0, 0, CW, CH, 16); G.fill(); G.fillStyle = '#fff'; G.textAlign = 'left'; G.font = '600 23px Arial'; G.fillText(t, 20, 34); };
      const drawMap = (q) => {
        frame('Nível d\'água em planta (exemplo)'); const s = 6, ox = 80, oy = 300, X = (x) => ox + x * s, Y = (y) => oy - y * s; G.save(); G.beginPath(); G.rect(20, 50, 385, 305); G.clip();
        if (q > 0.3) { G.font = '600 17px Arial'; for (let h = 90.0; h < 90.9; h += 0.1) { G.strokeStyle = 'rgba(120,195,255,.8)'; G.lineWidth = 2; G.beginPath(); const p = (x) => (h - PW[0][3] - GA * x) / GB; G.moveTo(X(-20), Y(p(-20))); G.lineTo(X(70), Y(p(70))); G.stroke(); const yl = 41, xl = (h - PW[0][3] - GB * yl) / GA; G.fillStyle = '#9fd2ff'; G.fillText(fmt(h, 1), X(xl) + 5, Y(yl) + 8); } }
        G.restore(); PW.forEach(([n, x, y, h], i) => { if (q * 6 < i) return; G.fillStyle = '#ffb03a'; G.beginPath(); G.arc(X(x), Y(y), 9, 0, 7); G.fill(); G.fillStyle = '#fff'; G.font = '600 18px Arial'; G.fillText(n, X(x) + 13, Y(y) - 4); G.fillText(`${fmt(h, 2)} m`, X(x) + 13, Y(y) + 17); });
        if (q > 0.55) { const ux = -GA / GI, uy = -GB / GI, L = 118 * ease((q - 0.55) / 0.2), x0 = X(12), y0 = Y(12), x1 = x0 + ux * L, y1 = y0 - uy * L, a = Math.atan2(y1 - y0, x1 - x0); G.strokeStyle = '#7be08a'; G.lineWidth = 6; G.beginPath(); G.moveTo(x0, y0); G.lineTo(x1, y1); G.stroke(); G.fillStyle = '#7be08a'; G.beginPath(); G.moveTo(x1 + 18 * Math.cos(a), y1 + 18 * Math.sin(a)); G.lineTo(x1 + 11 * Math.cos(a + 2.2), y1 + 11 * Math.sin(a + 2.2)); G.lineTo(x1 + 11 * Math.cos(a - 2.2), y1 + 11 * Math.sin(a - 2.2)); G.fill(); }
        G.font = '600 20px Arial'; [['Gradiente', `i = ${fmt(GI * 100, 2)}%`], ['Permeabilidade', 'K = 2·10⁻⁵ m/s'], ['Porosidade efetiva', '20%'], ['Velocidade (K·i/n)', `${Math.round(VEL)} m por ano`]].forEach(([a, b], i) => { if (q < 0.6 + i * 0.08) return; G.fillStyle = '#c9d2da'; G.fillText(a, 430, 90 + i * 66); G.fillStyle = i === 3 ? '#7be08a' : '#fff'; G.fillText(b, 430, 115 + i * 66); });
      };
      // leituras de campo: aproximam-se do valor estável com constantes de tempo próprias
      const RD = [['pH', 6.4, -0.9, 0.16, 2, '#7be08a'], ['Condutividade (µS/cm)', 410, 190, 0.2, 0, '#ffb03a'], ['Oxigênio (mg/L)', 1.2, 3.1, 0.22, 1, '#67c2ff'], ['Turbidez (NTU)', 6, 74, 0.17, 0, '#d9a5ff']], val = ([, a, b, c], q) => a + b * Math.exp(-q / c);
      const drawRead = (q) => { frame('Leituras durante a purga (exemplo)'); RD.forEach((r, i) => { const y = 62 + i * 76, x0 = 280, w = 370; G.fillStyle = '#c9d2da'; G.font = '600 18px Arial'; G.fillText(r[0], 20, y + 20); G.fillStyle = '#fff'; G.font = '700 26px Arial'; G.fillText(fmt(val(r, q), r[4]), 20, y + 50); G.strokeStyle = 'rgba(255,255,255,.25)'; G.lineWidth = 1; G.strokeRect(x0, y, w, 58); G.strokeStyle = r[5]; G.lineWidth = 4; G.beginPath(); for (let k = 0; k <= 60 * q; k++) { const v = Math.exp(-k / 60 / r[3]), yy = r[2] > 0 ? y + 50 - v * 42 : y + 8 + v * 42; k ? G.lineTo(x0 + w * k / 60, yy) : G.moveTo(x0, yy); } G.stroke(); }); G.font = '600 17px Arial'; G.fillStyle = q > 0.8 ? '#7be08a' : '#c9d2da'; G.fillText(q > 0.8 ? 'Leituras estáveis: pode coletar' : 'Aguardando estabilizar', 280, CH - 8); };
      const S = { l: null }, cClear = col(0x8fd0ff), cMud = col(0x7a5a30);
      return {
        column(z, t, o) { o.top = 0; o.topC.set(0x6f9c50); },
        update(c) {
          const { t, tAbs } = c; let note = '', label = null;
          const dr = ease(win(t, 3, T_TB - 1)), yT = BOT * dr, ins = ease(win(t, T_TB + 1, T_TB + 11)), lev = BOT + (CI - BOT) * win(t, T_AN + 1, T_DV - 3), pull = t < T_AN ? BOT : Math.min(0.9, lev + 0.7), stemOn = t > 2 && t < T_DV - 3;
          wl.visible = true; wl.position.y = NA; wl.scale.y = 0.07;
          setY(hole, yT, 0); setY(wat, BOT, t > T_TB ? NA : BOT); if (t < T_TB) setY(wat, Math.max(yT, BOT), Math.max(yT, NA) === yT ? yT : NA);
          // trado oco: tubo externo com hélice, sobe junto com o preenchimento
          const bt = t < T_AN ? yT : pull; stem.forEach((m, i) => { m.visible = false; if (stemOn) setY(m, bt, 1.6, ZW + (i ? 0.33 : -0.33)); }); fl.forEach((m, i) => { const sp = 0.6, y = bt + ((i * sp + (t < T_AN && dr < 1 && dr > 0 ? tAbs * 0.5 : 0)) % (40 * sp)); m.visible = stemOn && y < 0.6 && y > bt; m.position.y = y; m.rotation.x = 0.2; m.material.opacity = 1; });
          rigG.visible = t < T_DV - 1; head.visible = rigG.visible; head.position.y = t < T_AN ? 6.9 - 4.4 * ((dr * 4) % 1) * (dr < 1 ? 1 : 0) : 6.9; pile.visible = t > 5 && t < T_DV; pile.scale.setScalar(Math.max(0.01, ease(win(t, 5, T_TB)))); bags.visible = t > T_TB && t < T_DV;
          // tubo, filtro e tampa de fundo
          const y0 = F0 - 0.1 + (1 - ins) * 13.5, on = t > T_TB + 1; pvc.forEach((m, i) => { m.visible = false; if (on) setY(m, y0, 0.75 + (1 - ins) * 7, ZW + (i ? 0.2 : -0.2)); }); bore.visible = false; if (on) setY(bore, y0, 0.7); foot.visible = false; if (on) setY(foot, y0 - 0.16, y0); rib.forEach(([a, b], i) => { const y = y0 + 0.15 + i * (F1 - F0 - 0.1) / 24; for (const [m, s] of [[a, -1], [b, 1]]) { m.visible = on; m.position.y = y; m.position.z = ZW + s * 0.2; m.scale.y = 0.06; } });
          wIn.visible = false; if (ins > 0.99) setY(wIn, F0, NA); const cl = ease(win(t, T_DV + 4, T_NV - 2)); wIn.material.color.copy(cMud).lerp(cClear, t < T_DV ? 0.15 : cl);
          // preenchimento do anular
          setY(sand, BOT, Math.min(lev, PF)); setY(bent, PF, Math.min(lev, SB)); setY(grout, SB, lev); if (t < T_AN + 1) [sand, bent, grout].forEach((m) => (m.visible = false));
          const falling = t > T_AN + 1 && t < T_DV - 3, gc = lev < PF ? 0xf3e3ae : lev < SB ? 0x77866a : 0xb5b4af; grains.forEach((m, i) => { const y = 0.6 - ((tAbs * 4 + i * 0.77) % 14); m.visible = falling && y > lev; m.position.y = y; m.position.z = ZW + (i % 2 ? 0.27 : -0.27); m.material.color.set(gc); });
          const fin = t > T_DV - 2; slab.visible = cas.visible = cap.visible = false; if (fin) { setY(slab, -0.35, 0.14); setY(cas, 0.14, 0.95); setY(cap, 0.95, 1.08, ZW + (t > T_DV + 1 && t < END - 2 ? 0.95 : 0)); }
          // desenvolvimento, nível e amostragem
          const dev = t > T_DV + 2 && t < T_NV - 1, lv = t > T_NV + 1 && t < T_NV + 9, am = t > T_AM + 1 && t < END - 2; const ys = dev ? F0 + 1.6 + 0.9 * Math.sin(tAbs * 1.6) : -10.9; pump.visible = hose.visible = false; if (dev || am) { setY(pump, ys - 0.45, ys + 0.45); setY(hose, ys + 0.45, 1.3); }
          rope.visible = probe.visible = false; if (lv) { const y = 0.5 + (NA - 0.5) * ease(win(t, T_NV + 1, T_NV + 6)); setY(rope, y, 1.3); setY(probe, y, y + 0.5); }
          const inOn = dev || am || (t > T_NV && t < T_AM); inflow.forEach((m, i) => { const ph = (tAbs * (dev ? 0.8 : 0.35) + i * 0.29) % 1, s = i % 2 ? 1 : -1, y = NA - 0.25 - Math.floor(i / 2) * 0.42; m.visible = inOn; m.position.y = y; m.position.z = ZW + s * (2.6 - 2.2 * ph); m.material.color.copy(cMud).lerp(cClear, dev ? 0.25 + 0.75 * cl : 1); });
          drum.visible = dev || (t > T_DV && t < T_NV); table.visible = t >= T_AM;
          op.group.visible = t < T_NV; op.group.position.set(X1 + 1.3, 0, ZW - 2); op.group.rotation.y = 0.5; if (op.arm) op.arm.rotation.x = -0.6 + 0.25 * Math.sin(tAbs * 2); tec.group.visible = t >= T_DV; tec.group.position.set(X1 + 1.2, 0, ZW + 1.4); tec.group.rotation.y = Math.PI; tec.upper.rotation.x = 0.3 + 0.08 * Math.sin(tAbs * 1.5);
          const kind = dev ? 'r' : t > T_NV + 6 && t < T_AM ? 'm' : t >= T_AM + 1 ? 'r' : ''; pan.mesh.visible = !!kind && kind !== '' && !(dev); if (pan.mesh.visible) { const q = kind === 'm' ? win(t, T_NV + 6, T_AM - 4) : win(t, T_AM + 1, T_AM + 15), key = kind + Math.round(q * 90); if (key !== lastP) { lastP = key; kind === 'm' ? drawMap(q) : drawRead(q); pan.tx.needsUpdate = true; } }
          if (t < 3) { note = 'Perfuratriz posicionada no ponto do poço'; label = 'sonda'; } else if (t < T_TB) { note = `Trado oco a ${fmt(-yT)} m de ${fmt(-BOT)} m${yT < NA ? ' · abaixo do nível d\'água' : ''}`; label = 'trado'; }
          else if (t < T_AN) { note = ins < 1 ? 'Descendo o tubo de PVC por dentro do trado' : 'Tubo no lugar, centralizado, com o filtro na altura do nível d\'água'; label = ins < 0.95 ? 'tubo' : 'filtro'; }
          else if (t < T_DV - 3) { note = lev < PF ? 'Areia do pré-filtro em volta do filtro' : lev < SB ? 'Selo de bentonita: incha e veda o espaço' : `Calda de cimento subindo · ${fmt(-lev)} m`; label = lev < PF ? 'pre' : lev < SB ? 'selo' : 'calda'; }
          else if (t < T_DV + 2) { note = 'Laje de concreto e tampa com cadeado'; label = 'tampa'; } else if (t < T_NV) { note = `Desenvolvimento · turbidez ${Math.round(480 * Math.exp(-4.4 * cl) + 4)} NTU (exemplo)`; label = cl < 0.7 ? 'agua' : 'fluxo'; }
          else if (t < T_NV + 9) { note = t < T_NV + 6 ? 'Medidor elétrico descendo até tocar a água' : `Nível a ${fmt(-NA)} m de profundidade`; label = t < T_NV + 6 ? 'med' : 'na'; } else if (t < T_AM) { note = 'Com três poços se conhece o sentido do fluxo'; label = 'mapa'; }
          else if (t < T_AM + 15) { note = 'Purga em baixa vazão, com o nível quase parado'; label = 'bomba'; } else { note = 'Amostra coletada, conservada em gelo e identificada'; label = 'frasco'; }
          c.note = note; c.label = label; S.l = label; S.bt = bt; S.y0 = y0; S.ys = ys;
        },
        idle: () => 'Poço de monitoramento',
        anchors(a, t) {
          a.sonda.set(X1 + 0.8, 6, ZW); a.trado.set(XP, Math.max(-5, (S.bt || 0) + 0.8), ZW + 0.6); a.tubo.set(XP, -3.5, ZW + 0.2); a.filtro.set(XP, -10.6, ZW + 0.25); a.pre.set(XP, -11.4, ZW + 0.6); a.selo.set(XP, (PF + SB) / 2, ZW + 0.6); a.calda.set(XP, -4, ZW + 0.6); a.tampa.set(XP, 0.9, ZW + 0.4); a.agua.set(X1 + 1.6, 1.1, ZW + 2.6);
          a.med.set(XP, -4.5, ZW); a.na.set(XP, NA, ZW + 3); a.mapa.set(XP, -2.1, ZW - 7.6); a.bomba.set(XP, -10.9, ZW); a.frasco.set(X1 + 1.6, 1.3, ZW + 2.7); a.fluxo.set(XP, -10.4, ZW + 1.8); a.solo.set(X1, -13.5, -140); void t;
        },
        vis: Object.fromEntries(I3_LABELS.filter((l) => l.k !== 'solo').map((l) => [l.k, () => S.l === l.k])),
      };
    },
  });
}

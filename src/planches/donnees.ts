// Dessins repris de ton simulateur (mêmes coordonnées, mêmes couleurs, mêmes textes).
import type { Contact, Forme, Planche, Point } from './types.ts'

export function T(x: number, y: number, text: string, fill?: string, size?: number, anchor?: 'start' | 'middle' | 'end', weight?: number): Forme {
  return { type: 'text', x, y, text, style: { fill: fill || '#cbd5e1', fontSize: size || 12, anchor: anchor || 'start', fontWeight: weight || 600 } }
}
export function fuse(x: number, y: number, h: number): Forme[] {
  return [
    { type: 'rect', x: x - 5, y, width: 10, height: h, style: { fill: '#0f172a', stroke: '#cbd5e1', strokeWidth: 2 } },
    { type: 'line', x1: x, y1: y, x2: x, y2: y + h, style: { stroke: '#cbd5e1', strokeWidth: 1.4 } },
  ]
}
export function ground(x: number, y: number): Forme[] {
  return [9, 6, 3].map((d, i): Forme => ({ type: 'line', x1: x - d, y1: y + 5 * i, x2: x + d, y2: y + 5 * i, style: { stroke: '#94a3b8', strokeWidth: 2 } }))
}
export function dashed(x1: number, y1: number, x2: number, y2: number, col?: string): Forme {
  return { type: 'line', x1, y1, x2, y2, style: { stroke: col || '#64748b', strokeWidth: 1.4, dash: '5 4' } }
}

function inverterSchema(): Planche {
  let shapes: Forme[] = [];
  const under: Forme[] = [];
  // titres + séparations
  under.push(T(270, 134, 'CIRCUIT DE PUISSANCE (3 x 380 V ~)', '#64748b', 11, 'middle', 700));
  under.push(T(614, 134, 'TRANSFO T1', '#64748b', 11, 'middle', 700));
  under.push(T(980, 134, 'CIRCUIT DE COMMANDE & SIGNALISATION', '#64748b', 11, 'middle', 700));
  under.push({ type: 'line', x1: 520, y1: 142, x2: 520, y2: 850, style: { stroke: '#1e293b', dash: '4 4' } });
  under.push({ type: 'line', x1: 700, y1: 142, x2: 700, y2: 850, style: { stroke: '#1e293b', dash: '4 4' } });
  under.push(dashed(170, 285, 632, 285));
  under.push(dashed(205, 470, 420, 470));
  under.forEach(function (s: Forme) { s.layer = 'under'; });

  shapes = shapes.concat(under);
  shapes.push({ type: 'polygon', points: [[300, 462], [322, 462], [311, 481]], style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.6 }, when: 'LOCK', whenStyle: { fill: '#334155', stroke: '#cbd5e1' } });
  shapes = shapes.concat(fuse(597, 375, 24), fuse(632, 375, 24), fuse(597, 585, 26), fuse(632, 585, 26));
  shapes.push({ type: 'line', x1: 602, y1: 387, x2: 627, y2: 387, style: { stroke: '#64748b', strokeWidth: 1.4, dash: '3 3' } });
  shapes.push({ type: 'line', x1: 602, y1: 598, x2: 627, y2: 598, style: { stroke: '#64748b', strokeWidth: 1.4, dash: '3 3' } });
  // transformateur
  shapes.push({ type: 'circle', cx: 614, cy: 470, r: 24, style: { fill: 'none', stroke: '#cbd5e1', strokeWidth: 2.2 } });
  shapes.push({ type: 'circle', cx: 614, cy: 508, r: 24, style: { fill: 'none', stroke: '#cbd5e1', strokeWidth: 2.2 } });
  shapes.push({ type: 'polyline', points: [[590, 508], [575, 508], [575, 540]], style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.8 } });
  shapes = shapes.concat(ground(575, 540));
  // relais thermique F1 (puissance)
  shapes.push({ type: 'rect', x: 190, y: 618, width: 105, height: 49, rx: 5, style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.5, dash: '5 3' }, when: 'F1', whenStyle: { stroke: '#f97316', dash: 'none', fill: 'rgba(249,115,22,0.14)' } });
  [198, 236, 271].forEach(function (x: number) {
    shapes.push({ type: 'rect', x: x, y: 630, width: 14, height: 24, style: { fill: 'none', stroke: '#cbd5e1', strokeWidth: 1.8 } });
  });
  // moteur : terre
  shapes.push({ type: 'polyline', points: [[211, 800], [195, 800], [195, 813]], style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.8 } });
  shapes = shapes.concat(ground(195, 813));

  // étiquettes
  shapes.push(T(243, 166, '3 x 380 V ~', '#f8fafc', 13, 'middle', 700));
  shapes.push(T(205, 184, 'Ph1', '#94a3b8', 11, 'middle'));
  shapes.push(T(243, 184, 'Ph2', '#94a3b8', 11, 'middle'));
  shapes.push(T(278, 184, 'Ph3', '#94a3b8', 11, 'middle'));
  shapes.push(T(165, 288, 'Q1', '#e2e8f0', 13, 'end', 700));
  shapes.push(T(168, 474, 'KM1', '#38bdf8', 13, 'end', 700));
  shapes.push(T(440, 474, 'KM2', '#fbbf24', 13, 'start', 700));
  shapes.push(T(318, 648, 'F1', '#fb923c', 13, 'start', 700));
  shapes.push(T(195, 738, 'U', '#94a3b8', 11, 'end'));
  shapes.push(T(233, 738, 'V', '#94a3b8', 11, 'end'));
  shapes.push(T(288, 738, 'W', '#94a3b8', 11, 'start'));
  shapes.push(T(562, 392, 'F2', '#cbd5e1', 12, 'end', 700));
  shapes.push(T(562, 603, 'F3', '#cbd5e1', 12, 'end', 700));
  shapes.push(T(655, 492, 'T1', '#f8fafc', 14, 'start', 700));
  shapes.push(T(828, 282, 'F1', '#fb923c', 13, 'start', 700));
  shapes.push(T(796, 256, '95', '#94a3b8', 10, 'end'));
  shapes.push(T(796, 298, '96', '#94a3b8', 10, 'end'));
  shapes.push(T(1104, 282, 'F1', '#fb923c', 13, 'start', 700));
  shapes.push(T(1078, 256, '97', '#94a3b8', 10, 'end'));
  shapes.push(T(1078, 298, '98', '#94a3b8', 10, 'end'));
  shapes.push(T(778, 374, 'S1', '#f87171', 13, 'end', 700));
  shapes.push(T(778, 474, 'S2', '#f87171', 13, 'end', 700));
  shapes.push(T(778, 574, 'S3', '#4ade80', 13, 'end', 700));
  shapes.push(T(826, 574, 'KM1', '#38bdf8', 12, 'start', 700));
  shapes.push(T(920, 574, 'S4', '#fbbf24', 13, 'end', 700));
  shapes.push(T(966, 574, 'KM2', '#fbbf24', 12, 'start', 700));
  shapes.push(T(826, 660, 'KM2', '#fbbf24', 12, 'start', 700));
  shapes.push(T(968, 660, 'KM1', '#38bdf8', 12, 'start', 700));
  shapes.push(T(784, 730, 'A1', '#94a3b8', 10, 'end'));
  shapes.push(T(784, 742, 'A2', '#94a3b8', 10, 'end'));
  shapes.push(T(808, 790, 'KM1', '#38bdf8', 13, 'middle', 700));
  shapes.push(T(950, 790, 'KM2', '#fbbf24', 13, 'middle', 700));
  shapes.push(T(1090, 790, 'H1', '#fdba74', 13, 'middle', 700));
  shapes.push(T(1165, 790, 'H2', '#86efac', 13, 'middle', 700));
  shapes.push(T(1090, 810, 'défaut', '#64748b', 10, 'middle', 500));
  shapes.push(T(1165, 810, 'tension', '#64748b', 10, 'middle', 500));

  const wires: Planche['wires'] = [];
  function W(net: string, pts: Point[]) { wires.push({ net: net, pts: pts }); }
  W('up1', [[205, 190], [205, 270]]);
  W('up2', [[243, 190], [243, 270]]); W('up2', [[243, 220], [632, 220], [632, 270]]);
  W('up3', [[278, 190], [278, 270]]); W('up3', [[278, 238], [597, 238], [597, 270]]);
  W('dn1', [[205, 300], [205, 440]]); W('dn1', [[205, 413], [345, 413], [345, 440]]);
  W('dn2', [[243, 300], [243, 440]]); W('dn2', [[243, 378], [385, 378], [385, 440]]);
  W('dn3', [[278, 300], [278, 440]]); W('dn3', [[278, 341], [420, 341], [420, 440]]);
  W('mU', [[205, 500], [205, 601]]); W('mU', [[420, 500], [420, 601], [205, 601]]); W('mU', [[205, 601], [205, 750], [225, 774]]);
  W('mV', [[243, 500], [243, 563]]); W('mV', [[385, 500], [385, 563], [243, 563]]); W('mV', [[243, 563], [243, 768]]);
  W('mW', [[278, 500], [278, 525]]); W('mW', [[345, 500], [345, 525], [278, 525]]); W('mW', [[278, 525], [278, 750], [261, 774]]);
  W('p3', [[597, 300], [597, 375]]); W('p3', [[597, 399], [597, 454]]);
  W('p2', [[632, 300], [632, 375]]); W('p2', [[632, 399], [632, 454]]);
  W('com', [[597, 526], [597, 585]]); W('com', [[597, 611], [597, 768], [808, 768]]);
  W('com', [[808, 744], [808, 768]]); W('com', [[808, 768], [1165, 768]]);
  W('com', [[950, 744], [950, 768]]); W('com', [[1090, 744], [1090, 768]]); W('com', [[1165, 744], [1165, 768]]);
  W('ctrl', [[632, 526], [632, 585]]); W('ctrl', [[632, 611], [632, 672], [738, 672], [738, 157], [1165, 157]]);
  W('ctrl', [[808, 157], [808, 250]]); W('ctrl', [[1090, 157], [1090, 250]]); W('ctrl', [[1165, 157], [1165, 716]]);
  W('n1', [[808, 300], [808, 355]]);
  W('n2', [[808, 385], [808, 455]]);
  W('n3', [[808, 485], [808, 525]]); W('n3', [[808, 525], [1020, 525]]);
  W('n3', [[808, 525], [808, 548]]); W('n3', [[880, 525], [880, 548]]);
  W('n3', [[950, 525], [950, 548]]); W('n3', [[1020, 525], [1020, 548]]);
  W('n4', [[880, 592], [880, 600], [808, 600]]); W('n4', [[808, 592], [808, 640]]);
  W('k1c', [[808, 672], [808, 718]]);
  W('n5', [[1020, 592], [1020, 600], [950, 600]]); W('n5', [[950, 592], [950, 640]]);
  W('k2c', [[950, 672], [950, 718]]);
  W('h1a', [[1090, 300], [1090, 716]]);

  const contacts: Contact[] = [];
  function C(x: number, y1: number, y2: number, a: string, b: string, closed: string, nc?: boolean, push?: string) {
    const c: Contact = { x: x, y1: y1, y2: y2, a: a, b: b, closed: closed };
    if (nc) c.nc = true;
    if (push) c.push = push;
    contacts.push(c);
  }
  C(205, 270, 300, 'up1', 'dn1', 'Q1'); C(243, 270, 300, 'up2', 'dn2', 'Q1'); C(278, 270, 300, 'up3', 'dn3', 'Q1');
  C(597, 270, 300, 'up3', 'p3', 'Q1'); C(632, 270, 300, 'up2', 'p2', 'Q1');
  C(205, 440, 500, 'dn1', 'mU', 'KM1'); C(243, 440, 500, 'dn2', 'mV', 'KM1'); C(278, 440, 500, 'dn3', 'mW', 'KM1');
  C(345, 440, 500, 'dn1', 'mW', 'KM2'); C(385, 440, 500, 'dn2', 'mV', 'KM2'); C(420, 440, 500, 'dn3', 'mU', 'KM2');
  C(808, 250, 300, 'ctrl', 'n1', '!F1', true, '#fb923c');
  C(808, 355, 385, 'n1', 'n2', '!S1', true, '#f87171');
  C(808, 455, 485, 'n2', 'n3', '!S2', true, '#f87171');
  C(808, 548, 592, 'n3', 'n4', 'S3', false, '#4ade80');
  C(880, 548, 592, 'n3', 'n4', 'KM1');
  C(808, 640, 672, 'n4', 'k1c', '!KM2 || !LOCK', true);
  C(950, 548, 592, 'n3', 'n5', 'S4', false, '#fbbf24');
  C(1020, 548, 592, 'n3', 'n5', 'KM2');
  C(950, 640, 672, 'n5', 'k2c', '!KM1 || !LOCK', true);
  C(1090, 250, 300, 'ctrl', 'h1a', 'F1');

  return {
        id: 'inverseur-km1-km2',
    name: 'Inverseur de sens KM1/KM2 (T1, F1, H1/H2)',
    title: 'Inversion de sens • T1 • F1',
    description: 'Maintenez (ou cliquez) S3 / S4 pour démarrer KM1 / KM2, S1 / S2 pour arrêter, F1 pour simuler un défaut thermique.',
    hint: 'S1, S2 = arrêt (NF) • S3 = marche KM1 • S4 = marche KM2 • KM2 permute L1 ↔ L3',
    viewBox: [100, 115, 1150, 745],
    legend: [
      { color: '#ef4444', label: 'Phase L1 (rouge)' }, { color: '#a0522d', label: 'Phase L2 (marron)' }, { color: '#d4d4d8', label: 'Phase L3 (gris)' },
      { color: '#06b6d4', label: 'Commande sous tension' }, { color: '#22c55e', label: 'Courant dans bobine / voyant' }, { color: '#f97316', label: 'Défaut / court-circuit' }
    ],
    notes: [
      'Q1 coupe la puissance et, par deux contacts auxiliaires couplés, l\'alimentation de T1 (prise sur Ph2 et Ph3, protégée par F2 / F3).',
      'KM1 : sens direct (U-V-W = L1-L2-L3). KM2 : L1 et L3 permutés, donc sens inverse.',
      'S1 et S2 sont deux boutons d\'arrêt NF en série avec le contact NF 95-96 de F1.',
      'S3 lance KM1, S4 lance KM2, avec auto-maintien. Les contacts NF croisés interdisent l\'inversion directe : il faut passer par l\'arrêt.',
      'H1 s\'allume via le contact 97-98 de F1 (défaut thermique). H2 est branché directement sur la commande (présence de tension).'
    ],
    sources: [
      { id: 'L1', net: 'up1', color: '#ef4444', phase: 1, label: 'L1' },
      { id: 'L2', net: 'up2', color: '#a0522d', phase: 2, label: 'L2' },
      { id: 'L3', net: 'up3', color: '#d4d4d8', phase: 3, label: 'L3' },
      { id: 'CMD', net: 'ctrl', color: '#06b6d4', carryColor: '#22c55e', when: 'T1', label: 'Commande' },
      { id: 'RET', net: 'com', color: '#06b6d4', carryColor: '#22c55e', when: 'T1', label: 'Commande (retour)' }
    ],
    wires: wires,
    dots: [[243, 220], [278, 238], [205, 413], [243, 378], [278, 341], [205, 601], [243, 563], [278, 525],
           [808, 157], [1090, 157], [1165, 157], [808, 525], [880, 525], [950, 525], [808, 600], [950, 600],
           [808, 768], [950, 768], [1090, 768]],
    contacts: contacts,
    loads: [
      { id: 'T1', a: 'p2', b: 'p3' },
      { id: 'KM1', a: 'k1c', b: 'com', draw: { kind: 'coil', x: 790, y: 718, w: 36, h: 26, color: '#38bdf8', onFill: '#065f46', onStroke: '#4ade80', label: 'KM1' },
        logOn: 'KM1 enclenché (sens horaire, auto-maintien par KM1).', logOff: 'KM1 déclenché.' },
      { id: 'KM2', a: 'k2c', b: 'com', draw: { kind: 'coil', x: 932, y: 718, w: 36, h: 26, color: '#fbbf24', onFill: '#78350f', onStroke: '#fbbf24', label: 'KM2' },
        logOn: 'KM2 enclenché (sens anti-horaire, auto-maintien par KM2).', logOff: 'KM2 déclenché.' },
      { id: 'H1', a: 'h1a', b: 'com', draw: { kind: 'lamp', cx: 1090, cy: 730, color: '#f97316' } },
      { id: 'H2', a: 'ctrl', b: 'com', draw: { kind: 'lamp', cx: 1165, cy: 730, color: '#22c55e' } }
    ],
    motors: [
      { id: 'M3', cx: 243, cy: 800, r: 32, u: 'mU', v: 'mV', w: 'mW', label: 'M3~',
        labels: { fwd: 'SENS HORAIRE (KM1)', rev: 'SENS ANTI-HORAIRE (KM2)', stop: 'ARRÊT (0 tr/min)', short: 'COURT-CIRCUIT KM1 + KM2' } }
    ],
    inputs: [
      { id: 'Q1', kind: 'toggle', default: true, tone: 'main', place: 'header', label: 'Q1', onLabel: 'Q1 Fermé (380V)', offLabel: 'Q1 Ouvert (0V)',
        hits: [[150, 258, 190, 52]], logOn: 'Q1 fermé : puissance et transformateur T1 sous tension.', logOff: 'Q1 ouvert : puissance et commande hors tension.' },
      { id: 'LOCK', kind: 'toggle', default: true, tone: 'lock', place: 'header', label: 'Verrouillage', onLabel: 'Verrouillage KM1/KM2 actif', offLabel: 'Verrouillage KM1/KM2 désactivé',
        logOn: 'Verrouillage KM1/KM2 activé (contacts NF croisés).', logOff: 'Verrouillage désactivé : KM1 et KM2 peuvent s\'enclencher ensemble.' },
      { id: 'S1', kind: 'hold', tone: 'stop', label: 'Arrêt S1', hits: [[748, 350, 90, 40]], logOn: 'Bouton d\'arrêt S1 actionné.' },
      { id: 'S2', kind: 'hold', tone: 'stop', label: 'Arrêt S2', hits: [[748, 450, 90, 40]], logOn: 'Bouton d\'arrêt S2 actionné.' },
      { id: 'S3', kind: 'hold', tone: 'start', label: 'Marche S3 (KM1)', hits: [[752, 543, 82, 54]], logOn: 'Bouton marche S3 (KM1) actionné.',
        warnIf: { when: 'KM2 && LOCK', msg: 'S3 sans effet : KM2 enclenché ouvre le contact NF de KM1 (passer par l\'arrêt).' } },
      { id: 'S4', kind: 'hold', tone: 'start2', label: 'Marche S4 (KM2)', hits: [[896, 543, 68, 54]], logOn: 'Bouton marche S4 (KM2) actionné.',
        warnIf: { when: 'KM1 && LOCK', msg: 'S4 sans effet : KM1 enclenché ouvre le contact NF de KM2 (passer par l\'arrêt).' } },
      { id: 'F1', kind: 'toggle', tone: 'fault', place: 'toolbar', label: 'Défaut F1', hits: [[770, 245, 110, 60], [185, 612, 150, 60], [1060, 245, 90, 60]],
        logOn: 'F1 déclenché : contact 95-96 ouvert (bobines coupées), contact 97-98 fermé (H1 allumé).', logOff: 'F1 réarmé : état normal rétabli.' }
    ],
    shapes: shapes,
    tips: [],
  };
}

function directSchema(): Planche {
  let shapes: Forme[] = [];
  const back: Forme[] = [];
  back.push(T(150, 36, 'PUISSANCE 3 x 400 V ~', '#64748b', 11, 'middle', 700));
  back.push(T(580, 36, 'COMMANDE & SIGNALISATION (L3 / N)', '#64748b', 11, 'middle', 700));
  back.push({ type: 'line', x1: 300, y1: 62, x2: 300, y2: 550, style: { stroke: '#1e293b', dash: '4 4' } });
  back.push(dashed(80, 125, 200, 125));
  back.push(dashed(100, 230, 200, 230));
  back.forEach(function (s: Forme) { s.layer = 'under'; });
  shapes = shapes.concat(back);

  shapes.push({ type: 'rect', x: 85, y: 286, width: 130, height: 50, rx: 5, style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.5, dash: '5 3' }, when: 'F1', whenStyle: { stroke: '#f97316', dash: 'none', fill: 'rgba(249,115,22,0.14)' } });
  [93, 143, 193].forEach(function (x: number) {
    shapes.push({ type: 'rect', x: x, y: 298, width: 14, height: 26, style: { fill: 'none', stroke: '#cbd5e1', strokeWidth: 1.8 } });
  });
  shapes = shapes.concat(ground(105, 435));
  shapes.push({ type: 'polyline', points: [[118, 430], [105, 430], [105, 435]], style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.6 } });

  shapes.push(T(100, 54, 'L1', '#ef4444', 12, 'middle', 700));
  shapes.push(T(150, 54, 'L2', '#a0522d', 12, 'middle', 700));
  shapes.push(T(200, 54, 'L3', '#d4d4d8', 12, 'middle', 700));
  shapes.push(T(70, 130, 'Q1', '#e2e8f0', 13, 'end', 700));
  shapes.push(T(70, 235, 'KM1', '#38bdf8', 13, 'end', 700));
  shapes.push(T(230, 316, 'F1', '#fb923c', 13, 'start', 700));
  shapes.push(T(440, 125, 'Q1', '#e2e8f0', 13, 'start', 700));
  shapes.push(T(408, 113, '13', '#94a3b8', 10, 'end'));
  shapes.push(T(408, 138, '14', '#94a3b8', 10, 'end'));
  shapes.push(T(440, 175, 'F1', '#fb923c', 13, 'start', 700));
  shapes.push(T(408, 163, '95', '#94a3b8', 10, 'end'));
  shapes.push(T(408, 191, '96', '#94a3b8', 10, 'end'));
  shapes.push(T(640, 175, 'F1', '#fb923c', 13, 'start', 700));
  shapes.push(T(608, 163, '97', '#94a3b8', 10, 'end'));
  shapes.push(T(608, 191, '98', '#94a3b8', 10, 'end'));
  shapes.push(T(388, 226, 'S0', '#f87171', 13, 'end', 700));
  shapes.push(T(388, 276, 'S1', '#f87171', 13, 'end', 700));
  shapes.push(T(388, 351, 'S2', '#4ade80', 13, 'end', 700));
  shapes.push(T(518, 351, 'KM1', '#38bdf8', 12, 'start', 700));
  shapes.push(T(460, 438, 'KM1', '#38bdf8', 13, 'start', 700));
  shapes.push(T(642, 434, 'H1', '#fdba74', 13, 'start', 700));
  shapes.push(T(742, 434, 'H2', '#86efac', 13, 'start', 700));
  shapes.push(T(642, 448, 'défaut', '#64748b', 10, 'start', 500));
  shapes.push(T(742, 448, 'tension', '#64748b', 10, 'start', 500));
  shapes.push(T(760, 508, 'N', '#a78bfa', 12, 'start', 700));

  const W: Planche['wires'] = [];
  function w(net: string, pts: Point[]) { W.push({ net: net, pts: pts }); }
  w('up1', [[100, 60], [100, 110]]);
  w('up2', [[150, 60], [150, 110]]);
  w('up3', [[200, 60], [200, 110]]); w('up3', [[200, 85], [720, 85]]);
  w('dn1', [[100, 140], [100, 200]]); w('dn2', [[150, 140], [150, 200]]); w('dn3', [[200, 140], [200, 200]]);
  w('mU', [[100, 260], [100, 380], [132, 404]]);
  w('mV', [[150, 260], [150, 398]]);
  w('mW', [[200, 260], [200, 380], [168, 404]]);
  w('up3', [[420, 85], [420, 105]]); w('up3', [[620, 85], [620, 155]]); w('up3', [[720, 85], [720, 416]]);
  w('q', [[420, 135], [420, 155]]);
  w('c1', [[420, 185], [420, 205]]);
  w('c0', [[420, 235], [420, 255]]);
  w('c2', [[420, 285], [420, 305]]); w('c2', [[420, 305], [500, 305], [500, 325]]); w('c2', [[420, 305], [420, 325]]);
  w('c3', [[420, 365], [420, 420]]); w('c3', [[500, 365], [500, 380], [420, 380]]);
  w('n0', [[420, 446], [420, 490], [760, 490]]);
  w('n0', [[620, 444], [620, 490]]); w('n0', [[720, 444], [720, 490]]);
  w('h1a', [[620, 185], [620, 416]]);

  const C: Contact[] = [];
  function c(x: number, y1: number, y2: number, a: string, b: string, closed: string, nc?: boolean, push?: string) {
    const o: Contact = { x: x, y1: y1, y2: y2, a: a, b: b, closed: closed };
    if (nc) o.nc = true; if (push) o.push = push; C.push(o);
  }
  c(100, 110, 140, 'up1', 'dn1', 'Q1'); c(150, 110, 140, 'up2', 'dn2', 'Q1'); c(200, 110, 140, 'up3', 'dn3', 'Q1');
  c(100, 200, 260, 'dn1', 'mU', 'KM1'); c(150, 200, 260, 'dn2', 'mV', 'KM1'); c(200, 200, 260, 'dn3', 'mW', 'KM1');
  c(420, 105, 135, 'up3', 'q', 'Q1');
  c(420, 155, 185, 'q', 'c1', '!F1', true, '#fb923c');
  c(420, 205, 235, 'c1', 'c0', '!S0', true, '#f87171');
  c(420, 255, 285, 'c0', 'c2', '!S1', true, '#f87171');
  c(420, 325, 365, 'c2', 'c3', 'S2', false, '#4ade80');
  c(500, 325, 365, 'c2', 'c3', 'KM1');
  c(620, 155, 185, 'up3', 'h1a', 'F1');

  return {
        id: 'demarrage-direct',
    name: 'Démarrage direct 1 sens (Q1, KM1, F1)',
    title: 'Démarrage direct • commande L3/N',
    description: 'Cliquez S2 pour démarrer KM1, S1 ou S0 pour arrêter, F1 pour simuler un défaut thermique. Commande alimentée par L3 et le neutre.',
    hint: 'S0 = arrêt d’urgence • S1 = arrêt (NF) • S2 = marche (NO) • KM1 = auto-maintien • commande L3 / N',
    viewBox: [40, 20, 800, 560],
    legend: [
      { color: '#ef4444', label: 'Phase L1 (rouge)' }, { color: '#a0522d', label: 'Phase L2 (marron)' }, { color: '#d4d4d8', label: 'Phase L3 (gris)' },
      { color: '#a78bfa', label: 'Neutre' }, { color: '#22c55e', label: 'Courant dans bobine / voyant' }, { color: '#f97316', label: 'Défaut / court-circuit' }
    ],
    notes: [
      'Schéma de démarrage direct, un seul sens de marche : KM1 relie le moteur directement aux trois phases.',
      'La commande est alimentée par L3 et le neutre. Le contact auxiliaire de Q1 la coupe : refermer Q1 ne redémarre pas le moteur.',
      'S0 (arrêt d\'urgence), S1 (arrêt) et le contact NF 95-96 de F1 sont en série. S2 (marche) est shunté par le contact d\'auto-maintien de KM1.',
      'H1 = défaut thermique (contact 97-98 de F1). H2 = présence tension : branché sur L3 en amont de Q1, il reste allumé Q1 ouvert.',
      'Sur une vraie machine, l\'arrêt d\'urgence suit l\'analyse de risques. Avant toute intervention : consignation et VAT (NF C 18-510) par une personne habilitée.',
      'Pour comparer avec l\'inverseur, choisissez l\'autre schéma dans la liste en haut : l\'état de chaque schéma est conservé.'
    ],
    sources: [
      { id: 'L1', net: 'up1', color: '#ef4444', phase: 1, label: 'L1' },
      { id: 'L2', net: 'up2', color: '#a0522d', phase: 2, label: 'L2' },
      { id: 'L3', net: 'up3', color: '#d4d4d8', phase: 3, label: 'L3' },
      { id: 'N', net: 'n0', color: '#a78bfa', label: 'Neutre' }
    ],
    wires: W,
    dots: [[200, 85], [420, 85], [420, 305], [420, 380], [620, 490], [720, 85], [720, 490]],
    contacts: C,
    loads: [
      { id: 'KM1', a: 'c3', b: 'n0', draw: { kind: 'coil', x: 402, y: 420, w: 36, h: 26, color: '#38bdf8', onFill: '#065f46', onStroke: '#4ade80', label: 'KM1' },
        logOn: 'KM1 enclenché (auto-maintien).', logOff: 'KM1 déclenché.' },
      { id: 'H1', a: 'h1a', b: 'n0', draw: { kind: 'lamp', cx: 620, cy: 430, color: '#f97316' } },
      { id: 'H2', a: 'up3', b: 'n0', draw: { kind: 'lamp', cx: 720, cy: 430, color: '#22c55e' } }
    ],
    motors: [
      { id: 'M3', cx: 150, cy: 430, r: 32, u: 'mU', v: 'mV', w: 'mW', label: 'M3~',
        labels: { fwd: 'EN MARCHE (sens horaire)', rev: 'EN MARCHE (sens inverse)', stop: 'ARRÊT (0 tr/min)', short: 'COURT-CIRCUIT' } }
    ],
    inputs: [
      { id: 'Q1', kind: 'toggle', default: true, tone: 'main', place: 'header', label: 'Q1', onLabel: 'Q1 Fermé (400V)', offLabel: 'Q1 Ouvert (0V)',
        hits: [[60, 100, 170, 50], [372, 101, 98, 38]], logOn: 'Q1 fermé : puissance sous tension.', logOff: 'Q1 ouvert : puissance et commande de KM1 coupées.' },
      { id: 'S0', kind: 'hold', verrouille: true, tone: 'stop', label: 'Arrêt d’urgence S0', hits: [[372, 200, 98, 40]], logOn: 'Arrêt d’urgence S0 enfoncé.', logOff: 'S0 déverrouillé.' },
      { id: 'S1', kind: 'hold', tone: 'stop', label: 'Arrêt S1', hits: [[372, 250, 98, 40]], logOn: 'Bouton d\'arrêt S1 actionné.' },
      { id: 'S2', kind: 'hold', tone: 'start', label: 'Marche S2', hits: [[372, 321, 98, 48]], logOn: 'Bouton marche S2 actionné.' },
      { id: 'F1', kind: 'toggle', tone: 'fault', place: 'toolbar', label: 'Défaut F1', hits: [[85, 286, 130, 50], [372, 150, 98, 42], [572, 150, 98, 42]],
        logOn: 'F1 déclenché : contact 95-96 ouvert (KM1 coupé), contact 97-98 fermé (H1 allumé).', logOff: 'F1 réarmé : état normal rétabli.' }
    ],
    shapes: shapes,
    tips: [],
  };
}
export const inverseur = inverterSchema()
export const direct = directSchema()

function nm(sc: Planche, group: 'inputs' | 'loads' | 'motors', id: string, name: string, desc: string) { const o = (sc[group] as { id: string; name?: string; desc?: string }[]).find((x) => x.id === id)!; o.name = name; o.desc = desc; }
function nmContact(sc: Planche, x: number, y1: number, name: string, desc: string) { const o = sc.contacts.find((k) => k.x === x && k.y1 === y1)!; o.name = name; o.desc = desc; }
(function (sc: Planche) {
  nm(sc, 'inputs', 'Q1', 'Q1 — Sectionneur général', 'Coupe la puissance et, par ses contacts auxiliaires, l\'alimentation du transformateur T1.');
  nm(sc, 'inputs', 'S1', 'S1 — Bouton d\'arrêt (NF)', 'Ouvre le circuit de commande : coupe KM1 et KM2.');
  nm(sc, 'inputs', 'S2', 'S2 — Bouton d\'arrêt (NF)', 'Deuxième arrêt, en série avec S1.');
  nm(sc, 'inputs', 'S3', 'S3 — Bouton marche sens horaire', 'Enclenche KM1 (avec auto-maintien).');
  nm(sc, 'inputs', 'S4', 'S4 — Bouton marche sens anti-horaire', 'Enclenche KM2 (avec auto-maintien).');
  nm(sc, 'inputs', 'F1', 'F1 — Relais thermique', 'Protège le moteur. Déclenché : ouvre 95-96 (coupe la commande) et ferme 97-98 (allume H1).');
  nm(sc, 'loads', 'KM1', 'KM1 — Bobine du contacteur KM1', 'Sens horaire : U-V-W = L1-L2-L3.');
  nm(sc, 'loads', 'KM2', 'KM2 — Bobine du contacteur KM2', 'Sens anti-horaire : L1 et L3 permutées.');
  nm(sc, 'loads', 'H1', 'H1 — Voyant de défaut thermique', 'S\'allume quand F1 a déclenché.');
  nm(sc, 'loads', 'H2', 'H2 — Voyant de présence tension', 'Allumé dès que la commande est sous tension.');
  nm(sc, 'motors', 'M3', 'M3~ — Moteur asynchrone triphasé', 'Change de sens quand deux phases sont permutées.');
  nmContact(sc, 880, 548, 'KM1 — Contact d\'auto-maintien', 'Garde KM1 enclenché après relâchement de S3.');
  nmContact(sc, 1020, 548, 'KM2 — Contact d\'auto-maintien', 'Garde KM2 enclenché après relâchement de S4.');
  nmContact(sc, 808, 640, 'KM2 — Contact NF de verrouillage', 'Empêche KM1 de s\'enclencher si KM2 est enclenché.');
  nmContact(sc, 950, 640, 'KM1 — Contact NF de verrouillage', 'Empêche KM2 de s\'enclencher si KM1 est enclenché.');
  sc.tips = [
    { x: 570, y: 445, w: 90, h: 110, title: 'T1 — Transformateur', text: 'Alimenté par Ph2 et Ph3, il fournit la tension du circuit de commande.', ref: 'T1' },
    { x: 560, y: 370, w: 100, h: 32, title: 'F2 — Fusibles du primaire de T1', text: 'Protègent le primaire du transformateur.' },
    { x: 560, y: 582, w: 100, h: 32, title: 'F3 — Fusibles du secondaire de T1', text: 'Protègent le circuit de commande.' },
    { x: 188, y: 438, w: 105, h: 64, title: 'KM1 — Contacts de puissance', text: 'Alimentent le moteur en sens direct (L1-L2-L3).', ref: 'KM1' },
    { x: 325, y: 438, w: 112, h: 64, title: 'KM2 — Contacts de puissance', text: 'Alimentent le moteur avec L1 et L3 permutées (sens inverse).', ref: 'KM2' },
    { x: 296, y: 456, w: 30, h: 30, title: 'Verrouillage mécanique', text: 'Empêche KM1 et KM2 de se fermer en même temps.', ref: 'LOCK' },
    { x: 188, y: 616, w: 110, h: 53, title: 'F1 — Relais thermique (puissance)', text: 'Surveille le courant du moteur.', ref: 'F1' }
  ];
})(inverseur);
(function (sc: Planche) {
  nm(sc, 'inputs', 'Q1', 'Q1 — Sectionneur général', 'Coupe la puissance et, par son contact auxiliaire, la commande de KM1.');
  nm(sc, 'inputs', 'S0', 'S0 — Arrêt d\'urgence (NF)', 'Coupe la commande. Reste enfoncé jusqu\'au déverrouillage.');
  nm(sc, 'inputs', 'S1', 'S1 — Bouton d\'arrêt (NF)', 'Ouvre le circuit de commande et coupe KM1.');
  nm(sc, 'inputs', 'S2', 'S2 — Bouton marche (NO)', 'Enclenche KM1 (avec auto-maintien).');
  nm(sc, 'inputs', 'F1', 'F1 — Relais thermique', 'Protège le moteur. Déclenché : ouvre 95-96 (coupe KM1) et ferme 97-98 (allume H1).');
  nm(sc, 'loads', 'KM1', 'KM1 — Bobine du contacteur', 'Relie le moteur aux trois phases.');
  nm(sc, 'loads', 'H1', 'H1 — Voyant de défaut thermique', 'S\'allume quand F1 a déclenché.');
  nm(sc, 'loads', 'H2', 'H2 — Voyant de présence tension', 'Indique que l\'installation est sous tension, même Q1 ouvert.');
  nm(sc, 'motors', 'M3', 'M3~ — Moteur asynchrone triphasé', 'Un seul sens de marche.');
  nmContact(sc, 500, 325, 'KM1 — Contact d\'auto-maintien', 'En parallèle sur S2 : garde KM1 enclenché.');
  sc.tips = [
    { x: 85, y: 196, w: 130, h: 68, title: 'KM1 — Contacts de puissance', text: 'Alimentent le moteur en direct.', ref: 'KM1' }
  ];
})(direct);
// Deux écarts voulus par rapport à l'original, pour la sécurité :
// le verrouillage KM1/KM2 est affiché mais ne se désactive pas, et S1 (coup-de-poing) reste enfoncé.
const entree = (id: string) => inverseur.inputs.find((i) => i.id === id)!
entree('LOCK').fixe = true
entree('S1').verrouille = true
entree('S1').logOff = 'S1 déverrouillé.'

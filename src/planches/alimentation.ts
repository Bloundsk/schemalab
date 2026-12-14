// Alimentation 24 V (carte électronique), dessinée à la main dans le style des planches.
import { fuse, ground, T } from './donnees.ts'
import type { Forme, Planche, Point } from './types.ts'

function dessin(): Planche {
  const trait = { stroke: '#cbd5e1', strokeWidth: 2.2 }
  const boite = (x: number, y: number, width: number, height: number): Forme => ({ type: 'rect', x, y, width, height, rx: 4, style: { fill: '#0f172a', ...trait } })
  /** Condensateur entre le fil du haut et la masse. */
  const condo = (x: number, polarise: boolean): Forme[] => [
    { type: 'rect', x: x - 9, y: 232, width: 18, height: 16, style: { fill: '#0b1120', stroke: 'none' } },
    { type: 'line', x1: x - 14, y1: 233, x2: x + 14, y2: 233, style: trait },
    { type: 'line', x1: x - 14, y1: 247, x2: x + 14, y2: 247, style: trait },
    ...(polarise ? [T(x + 18, 228, '+', '#fca5a5', 13)] : []),
  ]
  const shapes: Forme[] = [
    { ...T(190, 70, 'ENTRÉE ET PROTECTIONS', '#64748b', 11, 'middle', 700), layer: 'under' },
    { ...T(465, 70, 'RÉGULATION', '#64748b', 11, 'middle', 700), layer: 'under' },
    { ...T(680, 70, 'SORTIE 24 V ET TÉMOIN', '#64748b', 11, 'middle', 700), layer: 'under' },
    { type: 'line', x1: 310, y1: 80, x2: 310, y2: 380, style: { stroke: '#1e293b', dash: '4 4' }, layer: 'under' },
    { type: 'line', x1: 535, y1: 80, x2: 535, y2: 380, style: { stroke: '#1e293b', dash: '4 4' }, layer: 'under' },
    // connecteurs
    boite(50, 232, 34, 116), T(67, 254, '+', '#f8fafc', 16, 'middle'), T(67, 336, '−', '#f8fafc', 16, 'middle'),
    boite(796, 132, 34, 216), T(813, 156, '+', '#f8fafc', 16, 'middle'), T(813, 336, '−', '#f8fafc', 16, 'middle'),
    // fusible sur le montant
    ...fuse(170, 180, 40),
    // diode série
    { type: 'rect', x: 230, y: 141, width: 30, height: 18, style: { fill: '#0b1120', stroke: 'none' } },
    { type: 'polygon', points: [[232, 138], [232, 162], [256, 150]], style: { fill: '#0f172a', ...trait } },
    { type: 'line', x1: 256, y1: 138, x2: 256, y2: 162, style: trait },
    ...condo(350, true), ...condo(580, false),
    // régulateur
    boite(425, 124, 80, 52), T(465, 155, '7824', '#f8fafc', 14, 'middle', 700),
    // résistance du témoin
    boite(671, 180, 18, 48),
    ...ground(465, 334),

    T(67, 222, 'J1 — 30 V', '#e2e8f0', 12, 'middle', 700),
    T(813, 122, 'J2 — 24 V', '#e2e8f0', 12, 'middle', 700),
    T(148, 204, 'F1', '#fb923c', 13, 'end', 700),
    T(244, 126, 'D1', '#e2e8f0', 13, 'middle', 700),
    T(330, 244, 'C1', '#e2e8f0', 12, 'end', 700),
    T(465, 116, 'U1', '#38bdf8', 13, 'middle', 700),
    T(560, 244, 'C2', '#e2e8f0', 12, 'end', 700),
    T(699, 202, 'R1', '#e2e8f0', 13, 'start', 700), T(699, 218, '2,2 kΩ', '#94a3b8', 10),
    T(700, 284, 'D2 (LED)', '#86efac', 12, 'start', 700),
  ]
  const wires: Planche['wires'] = []
  const W = (net: string, ...pts: Point[]) => { wires.push({ net, pts }) }
  W('e', [84, 250], [170, 250], [170, 240])
  W('a', [170, 160], [170, 150], [425, 150]); W('a', [350, 150], [350, 233]); W('gnd', [350, 247], [350, 330])
  W('s', [505, 150], [796, 150]); W('s', [580, 150], [580, 233]); W('gnd', [580, 247], [580, 330])
  W('s', [680, 150], [680, 266]); W('gnd', [680, 294], [680, 330])
  W('gnd', [84, 330], [796, 330]); W('gnd', [465, 176], [465, 330])

  return {
    id: 'alimentation-24v',
    name: 'Alimentation 24 V',
    description: 'J1 met la carte sous tension ou la coupe ; les deux boutons orange simulent un fusible grillé et des fils d’entrée inversés.',
    hint: 'J1 = entrée 30 V • F1 = fusible • D1 = détrompeur • U1 = régulateur 24 V • D2 = témoin',
    viewBox: [30, 50, 830, 345],
    legend: [{ color: '#ef4444', label: '30 V (entrée)' }, { color: '#22c55e', label: '24 V régulé' }, { color: '#a78bfa', label: 'Masse (0 V)' }, { color: '#f97316', label: 'Défaut' }],
    notes: [
      'F1 protège la carte, D1 la protège d’une inversion des fils d’entrée.',
      'C1 lisse la tension d’entrée, U1 la ramène à 24 V, C2 stabilise la sortie.',
      'La LED D2 et sa résistance R1 (environ 10 mA) signalent la présence du 24 V.',
      'Avant de toucher la carte : couper l’alimentation et décharger les condensateurs C1 et C2, puis vérifier 0 V au voltmètre.',
    ],
    sources: [
      { id: 'V30', net: 'e', color: '#ef4444', when: 'J1 && !INV', label: '30 V' },
      { id: 'GND', net: 'gnd', color: '#a78bfa', when: 'J1', label: 'Masse' },
      { id: 'V24', net: 's', color: '#22c55e', when: 'U1', label: '24 V' },
    ],
    wires,
    dots: [[350, 150], [350, 330], [465, 330], [580, 150], [580, 330], [680, 150], [680, 330]],
    contacts: [{ x: 170, y1: 160, y2: 240, a: 'a', b: 'e', closed: '!GRILLE' }],
    loads: [
      { id: 'U1', a: 'a', b: 'gnd', logOn: 'U1 alimenté : 24 V en sortie.', logOff: 'U1 n’est plus alimenté : plus de 24 V.' },
      { id: 'D2', a: 's', b: 'gnd', draw: { kind: 'lamp', cx: 680, cy: 280, color: '#22c55e' }, name: 'D2 — LED témoin', desc: 'Allumée quand le 24 V est présent.' },
    ],
    motors: [],
    inputs: [
      { id: 'J1', kind: 'toggle', default: true, tone: 'main', place: 'header', label: 'J1', onLabel: 'J1 alimenté (30 V)', offLabel: 'J1 coupé', hits: [[50, 232, 34, 116]], logOn: 'Entrée J1 sous tension.', logOff: 'Entrée J1 coupée.', name: 'J1 — Entrée 30 V', desc: 'Alimentation de la carte.' },
      { id: 'GRILLE', kind: 'toggle', tone: 'fault', place: 'toolbar', label: 'Fusible F1 grillé', hits: [[148, 164, 44, 72]], logOn: 'F1 grillé : la carte n’est plus alimentée.', logOff: 'F1 remplacé.', name: 'F1 — Fusible', desc: 'Protège la carte contre les courts-circuits.' },
      { id: 'INV', kind: 'toggle', tone: 'fault', place: 'toolbar', label: 'Entrée inversée', logOn: 'Fils d’entrée inversés : D1 bloque, la carte est protégée.', logOff: 'Polarité remise à l’endroit.' },
    ],
    etats: [
      { when: 'GRILLE', texte: 'Fusible F1 grillé', ton: 'defaut' },
      { when: 'INV && J1', texte: 'Polarité inversée : D1 bloque', ton: 'defaut' },
      { when: '!J1', texte: 'Coupée — condensateurs à décharger', ton: 'coupe' },
      { texte: '24 V présent', ton: 'marche' },
    ],
    voyants: [
      { titre: 'Entrée J1', when: 'J1 && !INV', oui: '30 V', non: 'Pas de tension utile' },
      { titre: 'Fusible F1', when: 'GRILLE', oui: 'GRILLÉ', non: 'BON', mauvais: true },
      { titre: 'Sortie J2', when: 'U1', oui: '24 V', non: '0 V' },
      { titre: 'Témoin D2', when: 'D2', oui: 'Allumé', non: 'Éteint' },
    ],
    shapes,
    tips: [
      { x: 228, y: 136, w: 32, h: 28, title: 'D1 — Diode de protection', text: 'Ne laisse passer le courant que dans un sens : des fils inversés ne détruisent pas la carte.' },
      { x: 334, y: 222, w: 32, h: 38, title: 'C1 — Condensateur de filtrage (polarisé)', text: 'Lisse la tension. Il peut rester chargé après coupure.' },
      { x: 425, y: 124, w: 80, h: 52, title: 'U1 — Régulateur 7824', text: 'Donne 24 V stables à partir des 30 V d’entrée.', ref: 'U1' },
      { x: 564, y: 224, w: 32, h: 32, title: 'C2 — Condensateur de sortie', text: 'Stabilise le 24 V.' },
      { x: 669, y: 178, w: 22, h: 52, title: 'R1 — Résistance 2,2 kΩ', text: 'Limite le courant de la LED à environ 10 mA.' },
    ],
  }
}

export const planche = dessin()

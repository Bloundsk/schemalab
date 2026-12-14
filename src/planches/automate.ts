// Commande 24 V avec automate, dessinée à la main. Le programme est celui du schéma (mêmes équations).
import { fuse, T } from './donnees.ts'
import type { Contact, Forme, Planche, Point } from './types.ts'

function dessin(): Planche {
  const boite = (x: number, y: number, width: number, height: number): Forme => ({ type: 'rect', x, y, width, height, rx: 6, style: { fill: '#0f172a', stroke: '#cbd5e1', strokeWidth: 2.2 } })
  const entrees = [['I1', 280], ['I2', 370], ['I3', 460], ['I4', 550]] as const
  const sorties = [['Q1', 340], ['Q2', 460], ['Q3', 580]] as const
  const shapes: Forme[] = [
    { ...T(105, 70, 'ALIMENTATION 24 V', '#64748b', 11, 'middle', 700), layer: 'under' },
    { ...T(600, 70, 'COMMANDE 24 V PAR AUTOMATE', '#64748b', 11, 'middle', 700), layer: 'under' },
    { type: 'line', x1: 215, y1: 80, x2: 215, y2: 620, style: { stroke: '#1e293b', dash: '4 4' }, layer: 'under' },
    boite(65, 260, 80, 64),
    { type: 'line', x1: 65, y1: 324, x2: 145, y2: 260, style: { stroke: '#cbd5e1', strokeWidth: 1.6 } },
    T(81, 280, '~', '#f8fafc', 16, 'middle', 700), T(130, 316, '=', '#f8fafc', 16, 'middle', 700),
    ...fuse(85, 180, 30), ...fuse(175, 150, 30),
    T(68, 200, 'F2', '#cbd5e1', 12, 'end', 700), T(188, 170, 'F1', '#cbd5e1', 12, 'start', 700),
    T(55, 296, 'T1', '#f8fafc', 14, 'end', 700),
    T(85, 110, 'L1', '#ef4444', 12, 'middle', 700), T(125, 110, 'N', '#a78bfa', 12, 'middle', 700),
    // automate
    boite(245, 290, 520, 150),
    T(505, 334, 'K1 — AUTOMATE', '#38bdf8', 14, 'middle', 700),
    T(505, 358, 'Q1 = (I3 ou Q1) et I2 et I1', '#cbd5e1', 12, 'middle'),
    T(505, 376, 'Q2 = Q1', '#cbd5e1', 12, 'middle'),
    T(505, 394, 'Q3 = Q1 sans pièce (pas I4) pendant 3 s', '#cbd5e1', 12, 'middle'),
    ...entrees.map(([nom, x]) => T(x, 308, nom, '#f8fafc', 12, 'middle', 700)),
    ...sorties.map(([nom, x]) => T(x, 430, nom, '#f8fafc', 12, 'middle', 700)),
    T(720, 308, 'L+ sorties', '#94a3b8', 10, 'middle'),
    T(244, 196, 'S1', '#f87171', 13, 'end', 700), T(334, 196, 'S2', '#f87171', 13, 'end', 700),
    T(424, 196, 'S3', '#4ade80', 13, 'end', 700), T(528, 196, 'B1', '#e2e8f0', 13, 'end', 700),
    T(844, 196, 'S1', '#f87171', 13, 'end', 700), T(895, 244, 'coupe les sorties', '#64748b', 10),
    T(348, 580, 'moteur', '#64748b', 10, 'start', 500), T(468, 580, 'P1 en marche', '#86efac', 10, 'start', 500), T(588, 580, 'P2 défaut', '#fdba74', 10, 'start', 500),
    T(912, 124, '+24 V', '#94a3b8', 11), T(912, 598, '0 V', '#94a3b8', 11),
  ]
  const wires: Planche['wires'] = []
  const W = (net: string, ...pts: Point[]) => { wires.push({ net, pts }) }
  W('l', [85, 118], [85, 260]); W('n', [125, 118], [125, 260])
  W('p24', [105, 260], [105, 235], [175, 235], [175, 120], [900, 120])
  W('m', [105, 324], [105, 610], [900, 610])
  for (const [, x] of entrees) W('p24', [x, 120], [x, 165])
  W('p24', [880, 120], [880, 165])
  entrees.forEach(([nom, x]) => W(nom.toLowerCase(), [x, 225], [x, 290]))
  W('ls', [880, 225], [880, 260], [720, 260], [720, 290])
  W('q1', [340, 440], [340, 520]); W('q2', [460, 440], [460, 521]); W('q3', [580, 440], [580, 521])
  W('m', [245, 420], [225, 420], [225, 610])
  W('m', [340, 546], [340, 610]); W('m', [460, 549], [460, 610]); W('m', [580, 549], [580, 610])

  const C: Contact[] = [
    { x: 280, y1: 165, y2: 225, a: 'p24', b: 'i1', closed: '!S1', nc: true, push: '#f87171' },
    { x: 370, y1: 165, y2: 225, a: 'p24', b: 'i2', closed: '!S2', nc: true, push: '#f87171' },
    { x: 460, y1: 165, y2: 225, a: 'p24', b: 'i3', closed: 'S3', push: '#4ade80' },
    { x: 550, y1: 165, y2: 225, a: 'p24', b: 'i4', closed: 'B1' },
    { x: 880, y1: 165, y2: 225, a: 'p24', b: 'ls', closed: '!S1', nc: true, push: '#f87171' },
    // Le programme, et les sorties à relais de l'automate (dans son boîtier, non dessinés).
    { x: 0, y1: 0, y2: 0, a: 'p24', b: 'v1', closed: '(I3 || VQ1) && I2 && I1', cache: true },
    { x: 0, y1: 0, y2: 0, a: 'p24', b: 'v3', closed: 'VQ1 && !I4', cache: true },
    { x: 0, y1: 0, y2: 0, a: 'ls', b: 'q1', closed: 'VQ1', cache: true },
    { x: 0, y1: 0, y2: 0, a: 'ls', b: 'q2', closed: 'VQ1', cache: true },
    { x: 0, y1: 0, y2: 0, a: 'ls', b: 'q3', closed: 'TDEF', cache: true },
  ]
  const entree = (id: string, a: string) => ({ id, a, b: 'm' })

  return {
    id: 'commande-automate',
    name: 'Commande 24 V avec automate',
    description: 'S3 démarre, S2 arrête, S1 est l’arrêt d’urgence. B1 simule la présence d’une pièce : sans pièce pendant 3 s, le voyant défaut s’allume.',
    hint: 'I1 = arrêt d’urgence (information) • I2 = arrêt • I3 = marche • I4 = pièce • Q1 = contacteur • Q2 / Q3 = voyants',
    viewBox: [20, 55, 1010, 600],
    legend: [{ color: '#06b6d4', label: '24 V présent' }, { color: '#22c55e', label: 'Courant dans entrée / bobine / voyant' }, { color: '#a78bfa', label: 'Neutre' }, { color: '#f97316', label: 'Défaut' }],
    notes: [
      'Les boutons et le capteur arrivent sur les entrées I ; l’automate commande le contacteur et les voyants par les sorties Q.',
      'L’arrêt d’urgence S1 a deux contacts : l’un informe l’automate (I1), l’autre coupe l’alimentation des sorties sans passer par le programme. On ne le contourne jamais.',
      'Après un arrêt, rien ne repart sans appuyer sur S3.',
      'F2 protège le primaire de l’alimentation T1, F1 le 24 V. Le circuit de puissance du moteur n’est pas représenté ici.',
      'Avant toute intervention : consignation et VAT (NF C 18-510) par une personne habilitée.',
    ],
    sources: [
      { id: 'L', net: 'l', color: '#ef4444', label: 'L1' },
      { id: 'N', net: 'n', color: '#a78bfa', label: 'N' },
      { id: 'P24', net: 'p24', color: '#06b6d4', carryColor: '#22c55e', when: 'T1', label: '24 V' },
      { id: 'M', net: 'm', color: '#06b6d4', carryColor: '#22c55e', when: 'T1', label: '0 V' },
    ],
    wires,
    dots: [[175, 120], [280, 120], [370, 120], [460, 120], [550, 120], [880, 120], [225, 610], [340, 610], [460, 610], [580, 610]],
    contacts: C,
    loads: [
      { id: 'T1', a: 'l', b: 'n' },
      entree('I1', 'i1'), entree('I2', 'i2'), entree('I3', 'i3'), entree('I4', 'i4'),
      { ...entree('VQ1', 'v1'), logOn: 'Programme : sortie Q1 activée.', logOff: 'Programme : sortie Q1 désactivée.' },
      { ...entree('DEF', 'v3') },
      { id: 'K2', a: 'q1', b: 'm', draw: { kind: 'coil', x: 322, y: 520, w: 36, h: 26, color: '#38bdf8', onFill: '#065f46', onStroke: '#4ade80', label: 'K2' }, name: 'K2 — Bobine du contacteur moteur', desc: 'Commandée par la sortie Q1.', logOn: 'K2 enclenché : moteur en marche.', logOff: 'K2 déclenché.' },
      { id: 'P1', a: 'q2', b: 'm', draw: { kind: 'lamp', cx: 460, cy: 535, color: '#22c55e' }, name: 'P1 — Voyant « en marche »', desc: 'Commandé par Q2.' },
      { id: 'P2', a: 'q3', b: 'm', draw: { kind: 'lamp', cx: 580, cy: 535, color: '#f97316' }, name: 'P2 — Voyant « défaut »', desc: 'Commandé par Q3.' },
    ],
    tempos: [{ id: 'TDEF', de: 'DEF', ms: 3000, log: 'Aucune pièce depuis 3 s : défaut (Q3).' }],
    motors: [],
    inputs: [
      { id: 'S1', kind: 'hold', verrouille: true, tone: 'stop', label: 'Arrêt d’urgence S1', hits: [[238, 172, 66, 44], [838, 172, 66, 44]], logOn: 'Arrêt d’urgence S1 enfoncé : sorties coupées.', logOff: 'S1 déverrouillé.', name: 'S1 — Arrêt d’urgence (2 contacts NF)', desc: 'Informe l’automate et coupe l’alimentation des sorties.' },
      { id: 'S2', kind: 'hold', tone: 'stop', label: 'Arrêt S2', hits: [[328, 172, 66, 44]], logOn: 'Bouton d’arrêt S2 actionné.', name: 'S2 — Arrêt (NF)', desc: 'Arrêt normal.' },
      { id: 'S3', kind: 'hold', tone: 'start', label: 'Marche S3', hits: [[418, 172, 66, 44]], logOn: 'Bouton marche S3 actionné.', name: 'S3 — Marche (NO)', desc: 'Demande le démarrage.' },
      { id: 'B1', kind: 'toggle', tone: 'start2', place: 'toolbar', label: 'Pièce B1', onLabel: 'Pièce présente', offLabel: 'Pas de pièce', hits: [[508, 172, 66, 44]], logOn: 'B1 détecte une pièce.', logOff: 'B1 ne détecte plus de pièce.', name: 'B1 — Capteur inductif', desc: 'Présence d’une pièce.' },
    ],
    etats: [
      { when: 'S1', texte: 'Arrêt d’urgence S1 enfoncé', ton: 'defaut' },
      { when: 'P2', texte: 'Défaut : pas de pièce', ton: 'defaut' },
      { when: 'K2', texte: 'Moteur en marche', ton: 'marche' },
      { texte: 'À l’arrêt', ton: 'attente' },
    ],
    voyants: [
      { titre: 'Contacteur K2', when: 'K2', oui: 'Enclenché', non: 'Au repos' },
      { titre: 'Arrêts (I1 et I2)', when: 'I1 && I2', oui: 'Arrêts au repos', non: 'Un arrêt est actionné' },
      { titre: 'Pièce (I4)', when: 'I4', oui: 'Présente', non: 'Absente' },
      { titre: 'Voyant défaut P2', when: 'P2', oui: 'Allumé', non: 'Éteint', mauvais: true },
    ],
    shapes,
    tips: [
      { x: 65, y: 260, w: 80, h: 64, title: 'T1 — Alimentation 24 V', text: 'Fournit la tension de commande.', ref: 'T1' },
      { x: 250, y: 320, w: 510, h: 90, title: 'K1 — Automate', text: 'Lit les entrées, applique son programme, écrit les sorties.' },
    ],
  }
}

export const planche = dessin()

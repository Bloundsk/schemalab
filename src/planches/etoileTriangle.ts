// Étoile-triangle dessiné à la main avec les mêmes éléments, couleurs et dispositions que tes planches.
import { dashed, fuse, ground, T } from './donnees.ts'
import type { Contact, Forme, Planche, Point } from './types.ts'

function dessin(): Planche {
  const fond: Forme[] = [
    T(285, 134, 'CIRCUIT DE PUISSANCE (3 x 400 V ~)', '#64748b', 11, 'middle', 700),
    T(614, 134, 'ALIMENTATION 24 V', '#64748b', 11, 'middle', 700),
    T(960, 134, 'CIRCUIT DE COMMANDE (24 V)', '#64748b', 11, 'middle', 700),
    { type: 'line', x1: 520, y1: 142, x2: 520, y2: 850, style: { stroke: '#1e293b', dash: '4 4' } },
    { type: 'line', x1: 700, y1: 142, x2: 700, y2: 850, style: { stroke: '#1e293b', dash: '4 4' } },
    dashed(215, 285, 323, 285), dashed(215, 355, 323, 355), dashed(215, 450, 323, 450), dashed(215, 790, 323, 790), dashed(377, 570, 463, 570),
  ]
  fond.forEach((f) => { f.layer = 'under' })

  const boite = (x: number, y: number, l: number, h: number, quand: string): Forme =>
    ({ type: 'rect', x, y, width: l, height: h, rx: 5, style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.5, dash: '5 3' }, when: quand, whenStyle: { stroke: '#f97316', dash: 'none', fill: 'rgba(249,115,22,0.14)' } })
  /** Petit arc d'un contact temporisé. */
  const tempo = (y: number, x: number): Forme[] => [
    { type: 'line', x1: x - 4, y1: y, x2: x - 18, y2: y, style: { stroke: '#38bdf8', strokeWidth: 1.6, dash: '3 2' } },
    { type: 'polyline', points: [[x - 24, y - 8], [x - 19, y - 4], [x - 18, y], [x - 19, y + 4], [x - 24, y + 8]], style: { stroke: '#38bdf8', strokeWidth: 2.2 } },
  ]

  const shapes: Forme[] = [
    ...fond,
    // relais thermique F1 (puissance)
    boite(230, 610, 115, 36, 'F1'),
    ...[243, 281, 316].map((x): Forme => ({ type: 'rect', x, y: 617, width: 14, height: 22, style: { fill: 'none', stroke: '#cbd5e1', strokeWidth: 1.8 } })),
    // alimentation 24 V
    { type: 'rect', x: 578, y: 430, width: 74, height: 60, rx: 4, style: { fill: '#0f172a', stroke: '#cbd5e1', strokeWidth: 2.2 } },
    { type: 'line', x1: 578, y1: 490, x2: 652, y2: 430, style: { stroke: '#cbd5e1', strokeWidth: 1.6 } },
    T(592, 450, '~', '#f8fafc', 16, 'middle', 700),
    T(638, 482, '=', '#f8fafc', 16, 'middle', 700),
    ...fuse(597, 515, 26),
    ...fuse(597, 360, 26),
    T(565, 378, 'F3', '#cbd5e1', 12, 'end', 700),
    T(218, 648, '17 A', '#94a3b8', 10, 'end'),
    boite(770, 176, 100, 40, '!Q2'),
    T(828, 201, 'Q2', '#fb923c', 13, 'start', 700),
    T(796, 188, '13', '#94a3b8', 10, 'end'), T(796, 210, '14', '#94a3b8', 10, 'end'),
    // étoile : point neutre
    { type: 'line', x1: 250, y1: 815, x2: 323, y2: 815, style: { stroke: '#cbd5e1', strokeWidth: 3 } },
    // moteur : terre
    { type: 'polyline', points: [[320, 690], [345, 690], [345, 702]], style: { fill: 'none', stroke: '#64748b', strokeWidth: 1.8 } },
    ...ground(345, 702),

    T(285, 166, '3 x 400 V ~', '#f8fafc', 13, 'middle', 700),
    T(250, 184, 'Ph1', '#94a3b8', 11, 'middle'),
    T(288, 184, 'Ph2', '#94a3b8', 11, 'middle'),
    T(323, 184, 'Ph3', '#94a3b8', 11, 'middle'),
    T(358, 184, 'N', '#a78bfa', 11, 'middle'),
    T(205, 289, 'Q1', '#e2e8f0', 13, 'end', 700),
    T(205, 359, 'Q2', '#fb923c', 13, 'end', 700),
    T(205, 454, 'K1', '#38bdf8', 13, 'end', 700),
    T(478, 574, 'K3', '#fbbf24', 13, 'start', 700),
    T(205, 794, 'K2', '#38bdf8', 13, 'end', 700),
    T(218, 632, 'F1', '#fb923c', 13, 'end', 700),
    T(246, 666, 'U1', '#94a3b8', 10, 'end'),
    T(330, 666, 'W1', '#94a3b8', 10, 'start'),
    T(244, 728, 'W2', '#94a3b8', 10, 'end'),
    T(330, 724, 'V2', '#94a3b8', 10, 'start'),
    T(565, 465, 'T1', '#f8fafc', 14, 'end', 700),
    T(565, 532, 'F2', '#cbd5e1', 12, 'end', 700),
    T(618, 502, '+', '#94a3b8', 11, 'end'),
    T(640, 502, '−', '#94a3b8', 11, 'start'),

    T(828, 249, 'F1', '#fb923c', 13, 'start', 700),
    T(796, 236, '95', '#94a3b8', 10, 'end'), T(796, 260, '96', '#94a3b8', 10, 'end'),
    T(778, 311, 'S1', '#f87171', 13, 'end', 700),
    T(778, 389, 'S2', '#f87171', 13, 'end', 700),
    T(778, 466, 'S3', '#4ade80', 13, 'end', 700),
    T(882, 466, 'K1', '#38bdf8', 12, 'start', 700),
    T(1022, 584, 'K4', '#38bdf8', 12, 'start', 700), ...tempo(580, 1000),
    T(1112, 584, 'K4', '#38bdf8', 12, 'start', 700), ...tempo(580, 1100),
    T(1012, 654, 'K3', '#fbbf24', 12, 'start', 700),
    T(1112, 654, 'K2', '#38bdf8', 12, 'start', 700),
    T(808, 790, 'ligne', '#64748b', 10, 'middle', 500),
    T(900, 790, 'tempo 8 s', '#64748b', 10, 'middle', 500),
    T(1000, 790, 'étoile', '#64748b', 10, 'middle', 500),
    T(1100, 790, 'triangle', '#64748b', 10, 'middle', 500),
  ]

  const wires: Planche['wires'] = []
  const W = (net: string, ...pts: Point[]) => { wires.push({ net, pts }) }
  W('up1', [250, 190], [250, 270]); W('up2', [288, 190], [288, 270]); W('up3', [323, 190], [323, 270])
  W('n', [358, 190], [358, 240], [632, 240], [632, 430])
  W('q1', [250, 300], [250, 340]); W('q2', [288, 300], [288, 340]); W('q3', [323, 300], [323, 340])
  W('q1', [250, 318], [597, 318], [597, 360]); W('q1', [597, 386], [597, 430])
  W('d1', [250, 370], [250, 420]); W('d2', [288, 370], [288, 420]); W('d3', [323, 370], [323, 420])
  W('m1', [250, 480], [250, 650], [270, 668]); W('m2', [288, 480], [288, 658]); W('m3', [323, 480], [323, 650], [306, 668])
  W('m1', [250, 500], [390, 500], [390, 540]); W('m2', [288, 510], [428, 510], [428, 540]); W('m3', [323, 520], [463, 520], [463, 540])
  W('w2', [270, 712], [250, 732], [250, 765]); W('u2', [288, 722], [288, 765]); W('v2', [306, 712], [323, 732], [323, 765])
  W('w2', [390, 600], [390, 752], [250, 752]); W('u2', [428, 600], [428, 743], [288, 743]); W('v2', [463, 600], [463, 734], [323, 734])
  W('et', [250, 815], [323, 815])
  W('pos', [597, 490], [597, 515]); W('pos', [597, 541], [597, 600], [738, 600], [738, 157], [808, 157])
  W('pos', [808, 157], [808, 180])
  W('c0', [808, 212], [808, 228])
  W('c1', [808, 262], [808, 290])
  W('c2', [808, 322], [808, 368])
  W('c3', [808, 400], [808, 440]); W('c3', [808, 420], [870, 420], [870, 440])
  W('c4', [808, 484], [808, 718]); W('c4', [870, 484], [870, 505], [808, 505])
  W('c4', [808, 525], [1100, 525]); W('c4', [900, 525], [900, 718]); W('c4', [1000, 525], [1000, 560]); W('c4', [1100, 525], [1100, 560])
  W('e1', [1000, 600], [1000, 630]); W('k2', [1000, 670], [1000, 718])
  W('t1', [1100, 600], [1100, 630]); W('k3', [1100, 670], [1100, 718])
  W('neg', [632, 490], [632, 768], [1100, 768])
  for (const x of [808, 900, 1000, 1100]) W('neg', [x, 744], [x, 768])

  const contacts: Contact[] = []
  const C = (x: number, y1: number, y2: number, a: string, b: string, closed: string, nc?: boolean, push?: string, name?: string, desc?: string) =>
    contacts.push({ x, y1, y2, a, b, closed, ...(nc && { nc }), ...(push && { push }), ...(name && { name, desc }) })
  C(250, 270, 300, 'up1', 'q1', 'Q1'); C(288, 270, 300, 'up2', 'q2', 'Q1'); C(323, 270, 300, 'up3', 'q3', 'Q1')
  C(250, 340, 370, 'q1', 'd1', 'Q2'); C(288, 340, 370, 'q2', 'd2', 'Q2'); C(323, 340, 370, 'q3', 'd3', 'Q2')
  C(250, 420, 480, 'd1', 'm1', 'K1'); C(288, 420, 480, 'd2', 'm2', 'K1'); C(323, 420, 480, 'd3', 'm3', 'K1')
  C(390, 540, 600, 'm1', 'w2', 'K3'); C(428, 540, 600, 'm2', 'u2', 'K3'); C(463, 540, 600, 'm3', 'v2', 'K3')
  C(250, 765, 815, 'w2', 'et', 'K2'); C(288, 765, 815, 'u2', 'et', 'K2'); C(323, 765, 815, 'v2', 'et', 'K2')
  C(808, 180, 212, 'pos', 'c0', 'Q2', false, undefined, 'Q2 — Contact auxiliaire du disjoncteur', 'Coupe la commande quand Q2 s’ouvre : pas de redémarrage seul au réarmement.')
  C(808, 228, 262, 'c0', 'c1', '!F1', true, '#fb923c')
  C(808, 290, 322, 'c1', 'c2', '!S1', true, '#f87171')
  C(808, 368, 400, 'c2', 'c3', '!S2', true, '#f87171')
  C(808, 440, 484, 'c3', 'c4', 'S3', false, '#4ade80')
  C(870, 440, 484, 'c3', 'c4', 'K1', false, undefined, 'K1 — Contact d’auto-maintien', 'Garde K1 enclenché après relâchement de S3.')
  C(1000, 560, 600, 'c4', 'e1', '!K4T', true, undefined, 'K4 — Contact temporisé NF', 'S’ouvre au bout de 8 s : fin du couplage étoile.')
  C(1100, 560, 600, 'c4', 't1', 'K4T', false, undefined, 'K4 — Contact temporisé NO', 'Se ferme au bout de 8 s : passage en triangle.')
  C(1000, 630, 670, 'e1', 'k2', '!K3', true, undefined, 'K3 — Contact NF de verrouillage', 'Empêche l’étoile si le triangle est enclenché.')
  C(1100, 630, 670, 't1', 'k3', '!K2', true, undefined, 'K2 — Contact NF de verrouillage', 'Empêche le triangle si l’étoile est enclenchée.')

  const bobine = (id: string, x: number, a: string, couleur: string, desc: string, logOn: string) => ({
    id, a, b: 'neg', logOn, logOff: `${id} déclenché.`, name: `${id} — Bobine`, desc,
    draw: { kind: 'coil' as const, x: x - 18, y: 718, w: 36, h: 26, color: couleur, onFill: '#065f46', onStroke: '#4ade80', label: id },
  })

  const pastilleZone = (x: number, y: number, w: number, h: number, title: string, text: string, ref?: string) => ({ x, y, w, h, title, text, ref })

  return {
    id: 'etoile-triangle',
    name: 'Démarrage étoile-triangle',
    title: 'Étoile puis triangle au bout de 8 s',
    description: 'Cliquez S3 pour démarrer : le moteur part en étoile puis passe en triangle au bout de 8 s. S1 / S2 arrêtent, F1 simule un défaut thermique.',
    hint: 'S1 = arrêt d’urgence • S2 = arrêt (NF) • S3 = marche • K1 = ligne • K2 = étoile • K3 = triangle',
    viewBox: [95, 115, 1065, 735],
    legend: [
      { color: '#ef4444', label: 'Phase L1 (rouge)' }, { color: '#a0522d', label: 'Phase L2 (marron)' }, { color: '#d4d4d8', label: 'Phase L3 (gris)' },
      { color: '#a78bfa', label: 'Neutre' }, { color: '#06b6d4', label: 'Commande sous tension' }, { color: '#22c55e', label: 'Courant dans bobine' }, { color: '#f97316', label: 'Défaut / court-circuit' },
    ],
    notes: [
      'K1 (ligne) et K2 (étoile) démarrent le moteur ; au bout de 8 s, la temporisation K4 coupe K2 puis K3 couple le moteur en triangle.',
      'K2 et K3 sont verrouillés par leurs contacts NF croisés : les deux ensemble mettraient les trois phases en court-circuit.',
      'L’alimentation T1 donne le 24 V de la commande : F3 protège son primaire, F2 sa sortie.',
      'Le contact auxiliaire de Q2 coupe la commande : après un déclenchement, il faut réarmer puis rappuyer sur S3.',
      'F1 est sur les enroulements : réglage 0,58 × le courant du moteur (environ 17 A pour 29 A). Le moteur doit être prévu pour 400 V en triangle (plaque 400/690 V).',
      'Sur une vraie machine, on ajoute en général un verrouillage mécanique entre K2 et K3, en plus des contacts électriques.',
      'S3 (marche) est shunté par le contact d’auto-maintien de K1. S1, S2 et le contact 95-96 de F1 sont en série : un seul suffit à tout couper.',
      'Exemple simplifié. Sur une vraie machine, l’arrêt d’urgence suit l’analyse de risques. Avant toute intervention : consignation et VAT (NF C 18-510) par une personne habilitée.',
    ],
    sources: [
      { id: 'L1', net: 'up1', color: '#ef4444', phase: 1, label: 'L1' },
      { id: 'L2', net: 'up2', color: '#a0522d', phase: 2, label: 'L2' },
      { id: 'L3', net: 'up3', color: '#d4d4d8', phase: 3, label: 'L3' },
      { id: 'N', net: 'n', color: '#a78bfa', label: 'Neutre' },
      { id: 'CMD', net: 'pos', color: '#06b6d4', carryColor: '#22c55e', when: 'T1', label: '24 V' },
      { id: 'RET', net: 'neg', color: '#06b6d4', carryColor: '#22c55e', when: 'T1', label: '0 V' },
    ],
    wires,
    dots: [[250, 318], [250, 500], [288, 510], [323, 520], [250, 752], [288, 743], [323, 734], [288, 815], [808, 420], [808, 505], [808, 525], [900, 525], [1000, 525], [808, 768], [900, 768], [1000, 768]],
    contacts,
    loads: [
      { id: 'T1', a: 'q1', b: 'n' },
      bobine('K1', 808, 'c4', '#38bdf8', 'Contacteur de ligne.', 'K1 enclenché (ligne, avec auto-maintien).'),
      bobine('K4', 900, 'c4', '#38bdf8', 'Temporisation : ses contacts basculent au bout de 8 s.', 'K4 : temporisation de 8 s lancée.'),
      bobine('K2', 1000, 'k2', '#38bdf8', 'Contacteur étoile.', 'K2 enclenché : moteur couplé en étoile.'),
      bobine('K3', 1100, 'k3', '#fbbf24', 'Contacteur triangle.', 'K3 enclenché : moteur couplé en triangle.'),
    ],
    tempos: [{ id: 'K4T', de: 'K4', ms: 8000, log: 'K4 : 8 s écoulées, passage de l’étoile au triangle.' }],
    motors: [
      { id: 'M1', cx: 288, cy: 690, r: 32, u: 'm1', v: 'm2', w: 'm3', u2: 'u2', v2: 'v2', w2: 'w2', label: 'M1', name: 'M1 — Moteur triphasé à 6 bornes', desc: 'Couplé en étoile au démarrage, puis en triangle.',
        labels: { fwd: 'EN MARCHE', rev: 'SENS INVERSE', stop: 'ARRÊT', short: 'COURT-CIRCUIT' } },
    ],
    inputs: [
      { id: 'Q1', kind: 'toggle', default: true, tone: 'main', place: 'header', label: 'Q1', onLabel: 'Q1 Fermé (400V)', offLabel: 'Q1 Ouvert (0V)', hits: [[215, 260, 135, 50]],
        logOn: 'Q1 fermé : sous tension.', logOff: 'Q1 ouvert : puissance et commande hors tension.', name: 'Q1 — Sectionneur général', desc: 'Coupe la puissance et l’alimentation de la commande.' },
      { id: 'Q2', kind: 'toggle', default: true, tone: 'main', place: 'header', label: 'Q2', onLabel: 'Q2 Enclenché', offLabel: 'Q2 Ouvert', hits: [[215, 330, 135, 50]],
        logOn: 'Q2 enclenché.', logOff: 'Q2 ouvert : moteur hors tension.', name: 'Q2 — Disjoncteur moteur', desc: 'Protège le départ moteur.' },
      { id: 'S1', kind: 'hold', verrouille: true, tone: 'stop', label: 'Arrêt d’urgence S1', hits: [[748, 286, 90, 40]], logOn: 'Arrêt d’urgence S1 enfoncé.', logOff: 'S1 déverrouillé.', name: 'S1 — Arrêt d’urgence (NF)', desc: 'Coupe toute la commande. Reste enfoncé jusqu’au déverrouillage.' },
      { id: 'S2', kind: 'hold', tone: 'stop', label: 'Arrêt S2', hits: [[748, 364, 90, 40]], logOn: 'Bouton d’arrêt S2 actionné.', name: 'S2 — Bouton d’arrêt (NF)', desc: 'Arrêt normal du moteur.' },
      { id: 'S3', kind: 'hold', tone: 'start', label: 'Marche S3', hits: [[752, 438, 82, 50]], logOn: 'Bouton marche S3 actionné.', name: 'S3 — Bouton marche (NO)', desc: 'Lance le démarrage étoile-triangle.' },
      { id: 'F1', kind: 'toggle', tone: 'fault', place: 'toolbar', label: 'Défaut F1', hits: [[230, 610, 115, 36], [770, 222, 100, 46]],
        logOn: 'F1 déclenché : contact 95-96 ouvert, toute la commande est coupée.', logOff: 'F1 réarmé : état normal rétabli.', name: 'F1 — Relais thermique', desc: 'Protège le moteur. Déclenché : ouvre 95-96.' },
    ],
    shapes,
    tips: [
      pastilleZone(578, 430, 74, 60, 'T1 — Alimentation 24 V', 'Fournit la tension du circuit de commande.', 'T1'),
      pastilleZone(560, 515, 100, 26, 'F2 — Fusible 24 V', 'Protège le circuit de commande.'),
      pastilleZone(560, 360, 100, 26, 'F3 — Fusible primaire', 'Protège l’alimentation T1, branchée en amont de Q2.'),
      pastilleZone(238, 418, 100, 64, 'K1 — Contacts de ligne', 'Alimentent le moteur.', 'K1'),
      pastilleZone(378, 538, 100, 64, 'K3 — Contacts triangle', 'Couplent les enroulements en triangle.', 'K3'),
      pastilleZone(238, 763, 100, 56, 'K2 — Contacts étoile', 'Réunissent les fins d’enroulements.', 'K2'),
    ],
  }
}

export const planche = dessin()

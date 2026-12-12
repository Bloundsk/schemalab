// Où poser chaque pièce dans la scène 3D. Fonction pure : sert à l'affichage et aux tests.
//  - carte électronique : même disposition que le schéma, posée sur une plaque ;
//  - hydraulique : même disposition que le schéma, sur un châssis ;
//  - électrique : armoire simplifiée, appareils rangés par famille sur des rails DIN.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { nomDe } from '../simulation/index.ts'
import { formeDe, zoneArmoire, type Forme, type Zone } from './formes.ts'

export type Vue = 'carte' | 'hydraulique' | 'armoire'

export interface Piece {
  id: string
  type: string
  nom: string
  forme: Forme
  /** Centre de la pièce. */
  pos: [number, number, number]
  /** Rotation autour de la verticale (radians). */
  tourne: number
  zone: Zone | 'plan'
  /** Hauteur supplémentaire de l'étiquette (0, 1, 2…) pour que deux étiquettes voisines ne se recouvrent pas. */
  niveauEtiquette: number
}

export interface Rail { x: number; y: number; l: number; z: number }

export interface Disposition {
  vue: Vue
  pieces: Piece[]
  /** Plaque ou fond sur lequel tout est posé : centre et taille. */
  support: { pos: [number, number, number]; t: [number, number, number]; couleur: string }
  rails: Rail[]
  /** Pièces du schéma qu'on ne dessine pas (contacts auxiliaires…). */
  cachees: string[]
  /** Largeur utile, pour cadrer la caméra. */
  etendue: number
}

const ECHELLE = 1 / 40
const MARGE = 0.35

/** Domaines pour lesquels une vue 3D existe. */
export const a3d = (doc: SchemaDoc) => doc.domaine !== 'automate' && doc.composants.length > 0

function surPlan(doc: SchemaDoc, vue: 'carte' | 'hydraulique'): Disposition {
  // Le schéma est posé sur le plan : x du schéma → x, y du schéma → z. Les pièces d'une même carte ne se chevauchent pas
  // car le schéma les espace déjà ; on écarte seulement celles qui se toucheraient.
  const pieces: Piece[] = doc.composants.map((c) => {
    const f = formeDe(c.type)
    const vertical = c.rotation === 90 || c.rotation === 270
    const [l, h, p] = f.t
    const dx = (vertical ? p : l) / 2
    return {
      id: c.id,
      type: c.type,
      nom: nomDe(c),
      forme: f,
      pos: [c.x * ECHELLE * 1.6 + dx, h / 2 + 0.05, c.y * ECHELLE * 1.6],
      tourne: (-c.rotation * Math.PI) / 180,
      zone: 'plan' as const,
      niveauEtiquette: 0,
    }
  })
  const xs = pieces.map((p) => p.pos[0])
  const zs = pieces.map((p) => p.pos[2])
  const mx = Math.min(...xs) - 1.5
  const Mx = Math.max(...xs) + 1.5
  const mz = Math.min(...zs) - 1.5
  const Mz = Math.max(...zs) + 1.5
  return {
    vue,
    pieces,
    support: { pos: [(mx + Mx) / 2, -0.05, (mz + Mz) / 2], t: [Mx - mx, 0.1, Mz - mz], couleur: vue === 'carte' ? '#14532d' : '#57534e' },
    rails: [],
    cachees: [],
    etendue: Math.max(Mx - mx, Mz - mz),
  }
}

const LARGEUR_RAIL = 11

function armoire(doc: SchemaDoc): Disposition {
  const parZone = new Map<Zone, Composant[]>()
  const cachees: string[] = []
  for (const c of doc.composants) {
    const z = zoneArmoire(c.type)
    if (!z) cachees.push(c.id)
    else parZone.set(z, [...(parZone.get(z) ?? []), c])
  }
  const pieces: Piece[] = []
  const rails: Rail[] = []
  const poser = (c: Composant, zone: Zone, x: number, y: number, z: number): Piece => {
    const f = formeDe(c.type)
    const p: Piece = { id: c.id, type: c.type, nom: nomDe(c), forme: f, pos: [x + f.t[0] / 2, y + f.t[1] / 2, z], tourne: 0, zone, niveauEtiquette: 0 }
    pieces.push(p)
    return p
  }

  // Rails DIN : les appareils sont rangés de gauche à droite, on passe à un nouveau rail quand il est plein.
  const rangeRails: Zone[] = ['rail-protection', 'rail-commande', 'rail-alim']
  let niveau = 0
  const HAUT_RAIL = 3.4
  for (const zone of rangeRails) {
    let x = 0.5
    let courant: Rail | null = null
    for (const c of parZone.get(zone) ?? []) {
      const f = formeDe(c.type)
      if (!courant || x + f.t[0] > LARGEUR_RAIL) {
        courant = { x: 0, y: -niveau * HAUT_RAIL, l: LARGEUR_RAIL, z: 0 }
        rails.push(courant)
        niveau++
        x = 0.5
      }
      poser(c, zone, x, courant.y, 0.3 + f.t[2] / 2)
      x += f.t[0] + MARGE
    }
  }
  const basArmoire = -niveau * HAUT_RAIL - 0.5
  // Pupitre : une rangée de boutons et voyants sur la porte, à droite de l'armoire.
  let ligne = 0
  let col = 0
  for (const c of parZone.get('pupitre') ?? []) {
    poser(c, 'pupitre', LARGEUR_RAIL + 2.2 + col * 1.5, -ligne * 1.6 - 0.5, 0.3)
    col++
    if (col === 3) {
      col = 0
      ligne++
    }
  }
  // Terrain (moteurs, capteurs) : au sol, devant l'armoire.
  let xt = 0.5
  for (const c of parZone.get('terrain') ?? []) {
    const f = formeDe(c.type)
    const p = poser(c, 'terrain', xt, basArmoire - 0.8 - f.t[1], 3.5)
    p.pos[1] = basArmoire - 0.8 - f.t[1] / 2
    xt += f.t[0] + 0.8
  }
  const largeur = Math.max(LARGEUR_RAIL + 7, xt)
  const hauteur = Math.max(-basArmoire + 4, 8)
  return {
    vue: 'armoire',
    pieces,
    support: { pos: [largeur / 2 - 0.5, basArmoire / 2 + 1.2, -0.15], t: [largeur + 1, -basArmoire + 3.4, 0.3], couleur: '#d1d5db' },
    rails,
    cachees,
    etendue: Math.max(largeur, hauteur),
  }
}

/** Écarte les étiquettes de pièces voisines : chacune monte d'un cran de plus que les voisines déjà placées. */
export function ecarterEtiquettes(pieces: Piece[], distance = 1.6, niveaux = 4): void {
  pieces.forEach((p, i) => {
    const pris = new Set<number>()
    for (let j = 0; j < i; j++) {
      const q = pieces[j]!
      if (Math.hypot(p.pos[0] - q.pos[0], p.pos[1] - q.pos[1], p.pos[2] - q.pos[2]) < distance) pris.add(q.niveauEtiquette)
    }
    let n = 0
    while (pris.has(n) && n < niveaux - 1) n++
    p.niveauEtiquette = n
  })
}

export function disposer(doc: SchemaDoc): Disposition | null {
  if (!a3d(doc)) return null
  const dispo = doc.domaine === 'electrique' ? armoire(doc) : surPlan(doc, doc.domaine === 'hydraulique' ? 'hydraulique' : 'carte')
  ecarterEtiquettes(dispo.pieces)
  return dispo
}

/** Boîte englobante d'une pièce (x, y, z) pour les tests de chevauchement. */
export function boite(p: Piece): { min: [number, number, number]; max: [number, number, number] } {
  const [l, h, d] = p.forme.t
  const vertical = Math.abs(Math.round((p.tourne / Math.PI) * 2)) % 2 === 1
  const dx = (vertical ? d : l) / 2
  const dz = (vertical ? l : d) / 2
  return { min: [p.pos[0] - dx, p.pos[1] - h / 2, p.pos[2] - dz], max: [p.pos[0] + dx, p.pos[1] + h / 2, p.pos[2] + dz] }
}

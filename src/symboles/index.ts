import type { Composant, Domaine } from '../model/schemaDoc.ts'
import type { Broche, Cote, Proprietes, Symbole } from './commun.tsx'
import { electriques } from './electrique.tsx'
import { electroniques } from './electronique.tsx'
import { hydrauliques } from './hydraulique.tsx'

export type { Broche, Cote, Proprietes, Symbole }

export const symboles: Symbole[] = [...electriques, ...hydrauliques, ...electroniques]
const parType = new Map(symboles.map((s) => [s.type, s]))

export const trouverSymbole = (type: string) => parType.get(type)
export const symbolesDe = (domaine: Domaine) => symboles.filter((s) => s.domaine === domaine)

export function proprietesParDefaut(s: Symbole): Proprietes {
  return Object.fromEntries(s.proprietes.map((p) => [p.cle, p.defaut]))
}

const SUIVANT: Record<Cote, Cote> = { haut: 'droite', droite: 'bas', bas: 'gauche', gauche: 'haut' }

/** Taille et points de raccordement après rotation (sens des aiguilles d'une montre). */
export function geometrie(s: Symbole, proprietes: Proprietes, rotation: Composant['rotation']) {
  let { l, h } = s.taille(proprietes)
  let broches = s.broches(proprietes)
  for (let angle = 0; angle < rotation; angle += 90) {
    const hauteur = h
    broches = broches.map((b) => ({ id: b.id, x: hauteur - b.y, y: b.x, cote: SUIVANT[b.cote] }))
    ;[l, h] = [h, l]
  }
  return { l, h, broches }
}

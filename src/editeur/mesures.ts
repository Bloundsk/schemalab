import type { Composant } from '../model/schemaDoc.ts'
import { geometrie, trouverSymbole, type Broche } from '../symboles/index.ts'

/** Taille et points de raccordement ; une simple case si le symbole est inconnu de cette version. */
export function mesures(c: Composant): { l: number; h: number; broches: Broche[] } {
  const s = trouverSymbole(c.type)
  if (s) return geometrie(s, c.proprietes, c.rotation)
  const broches = c.broches.map((b, i): Broche => ({ id: b.id, x: 0, y: 20 + i * 20, cote: 'gauche' }))
  return { l: 60, h: Math.max(40, c.broches.length * 20 + 20), broches }
}

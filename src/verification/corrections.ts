// Corrections proposées. Chacune renvoie un nouveau schéma ; l'éditeur l'applique seulement si la personne accepte (et peut l'annuler).
import { ajouterComposant, creerComposant, prochainRepere, relier } from '../model/operations.ts'
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { mesures } from '../editeur/mesures.ts'
import { proprietesParDefaut, trouverSymbole } from '../symboles/index.ts'

/** Un endroit libre à droite du schéma, pour poser un nouveau symbole sans rien recouvrir. */
export function emplacementLibre(doc: SchemaDoc): { x: number; y: number } {
  if (doc.composants.length === 0) return { x: 100, y: 100 }
  const droite = Math.max(...doc.composants.map((c) => c.x + mesures(c).l))
  const haut = Math.min(...doc.composants.map((c) => c.y))
  const deja = doc.composants.filter((c) => c.x >= droite + 40).length
  return { x: droite + 80, y: haut + deja * 100 }
}

/** Pose un symbole à côté du schéma ; renvoie le nouveau schéma et le composant posé. */
export function poser(doc: SchemaDoc, type: string, proprietes?: Record<string, string>): { doc: SchemaDoc; composant: Composant } {
  const s = trouverSymbole(type)!
  const { x, y } = emplacementLibre(doc)
  const base = creerComposant(doc, type, x, y)
  const props = { ...proprietesParDefaut(s), ...proprietes }
  const composant = { ...base, proprietes: props, broches: s.broches(props).map((b) => ({ id: b.id, nom: b.id })) }
  return { doc: ajouterComposant(doc, composant), composant }
}

/** Remplace un symbole par un autre en gardant ses liaisons (les broches sont renommées selon `renommage`). */
export function changerType(doc: SchemaDoc, id: string, type: string, renommage: Record<string, string>): SchemaDoc {
  const s = trouverSymbole(type)
  if (!s) return doc
  const composants = doc.composants.map((c) => {
    if (c.id !== id) return c
    const props = { ...proprietesParDefaut(s), ...Object.fromEntries(Object.entries(c.proprietes).filter(([k]) => k in proprietesParDefaut(s) && c.proprietes[k])) }
    return { ...c, type, symbole: type, proprietes: props, broches: s.broches(props).map((b) => ({ id: b.id, nom: b.id })) }
  })
  const renommer = (bout: { composant: string; broche: string }) => (bout.composant === id ? { ...bout, broche: renommage[bout.broche] ?? bout.broche } : bout)
  return { ...doc, composants, liaisons: doc.liaisons.map((l) => ({ ...l, de: renommer(l.de), vers: renommer(l.vers) })) }
}

/** Échange deux broches d'un composant dans toutes ses liaisons (condensateur monté à l'envers…). */
export function echangerBroches(doc: SchemaDoc, id: string, a: string, b: string): SchemaDoc {
  const echanger = (bout: { composant: string; broche: string }) => (bout.composant === id ? { ...bout, broche: bout.broche === a ? b : bout.broche === b ? a : bout.broche } : bout)
  return { ...doc, liaisons: doc.liaisons.map((l) => ({ ...l, de: echanger(l.de), vers: echanger(l.vers) })) }
}

/** Pose une terre et la relie à la broche PE du composant. */
export function ajouterTerre(doc: SchemaDoc, id: string): SchemaDoc {
  const { doc: avec, composant } = poser(doc, 'terre')
  return relier(avec, { composant: id, broche: 'PE' }, { composant: composant.id, broche: 'PE' })
}

/** Pose un composant à relier à une broche existante. Les autres broches restent libres : la personne finit le câblage. */
export function poserEtRelier(doc: SchemaDoc, type: string, brocheNeuve: string, id: string, broche: string, proprietes?: Record<string, string>): SchemaDoc {
  const { doc: avec, composant } = poser(doc, type, proprietes)
  return relier(avec, { composant: composant.id, broche: brocheNeuve }, { composant: id, broche })
}

export function attribuerRepere(doc: SchemaDoc, id: string): SchemaDoc {
  const c = doc.composants.find((x) => x.id === id)
  const s = c && trouverSymbole(c.type)
  if (!c || !s?.prefixe) return doc
  return { ...doc, composants: doc.composants.map((x) => (x.id === id ? { ...x, repere: prochainRepere(doc, s.prefixe) } : x)) }
}

// Modifications d'un schéma. Chaque fonction renvoie un nouveau schéma, sans toucher à l'ancien.
import { proprietesParDefaut, trouverSymbole, type Symbole } from '../symboles/index.ts'
import type { Composant, Liaison, Nature, SchemaDoc } from './schemaDoc.ts'

export const GRILLE = 10
export const aimanter = (v: number) => Math.round(v / GRILLE) * GRILLE

const nouvelId = () => crypto.randomUUID()

/** Prochain repère libre : -Q1, -Q2… */
export function prochainRepere(doc: SchemaDoc, prefixe: string): string {
  if (!prefixe) return ''
  const motif = new RegExp(`^-${prefixe}(\\d+)$`)
  const numeros = doc.composants.map((c) => Number(motif.exec(c.repere)?.[1] ?? 0))
  return `-${prefixe}${Math.max(0, ...numeros) + 1}`
}

function repereInitial(doc: SchemaDoc, s: Symbole): string {
  if (s.suitBobine) {
    const bobine = doc.composants.findLast((c) => c.type.startsWith('bobine') && c.repere.startsWith(`-${s.prefixe}`))
    if (bobine) return bobine.repere
  }
  return prochainRepere(doc, s.prefixe)
}

export function creerComposant(doc: SchemaDoc, type: string, x: number, y: number): Composant {
  const s = trouverSymbole(type)
  if (!s) throw new Error(`Symbole inconnu : ${type}`)
  const proprietes = proprietesParDefaut(s)
  return {
    id: nouvelId(),
    type,
    symbole: type,
    repere: repereInitial(doc, s),
    x: aimanter(x),
    y: aimanter(y),
    rotation: 0,
    proprietes,
    broches: s.broches(proprietes).map((b) => ({ id: b.id, nom: b.id })),
    confiance: 1,
  }
}

export function ajouterComposant(doc: SchemaDoc, composant: Composant): SchemaDoc {
  return { ...doc, composants: [...doc.composants, composant] }
}

export function deplacer(doc: SchemaDoc, positions: Map<string, { x: number; y: number }>): SchemaDoc {
  let change = false
  const bouges = new Set<string>()
  const composants = doc.composants.map((c) => {
    const p = positions.get(c.id)
    if (!p || (aimanter(p.x) === c.x && aimanter(p.y) === c.y)) return c
    change = true
    bouges.add(c.id)
    return { ...c, x: aimanter(p.x), y: aimanter(p.y) }
  })
  return change ? { ...doc, composants, liaisons: oublierTraces(doc.liaisons, bouges) } : doc
}

/** Modifie repère, rotation ou propriétés. Les liaisons vers une broche disparue sont retirées. */
export function modifierComposant(
  doc: SchemaDoc,
  id: string,
  changement: Partial<Pick<Composant, 'repere' | 'rotation' | 'proprietes'>>,
): SchemaDoc {
  const composants = doc.composants.map((c) => {
    if (c.id !== id) return c
    const modifie = { ...c, ...changement }
    const s = trouverSymbole(c.type)
    if (s && changement.proprietes) modifie.broches = s.broches(modifie.proprietes).map((b) => ({ id: b.id, nom: b.id }))
    return modifie
  })
  const restantes = new Set(composants.find((c) => c.id === id)?.broches.map((b) => b.id))
  const liaisons = doc.liaisons.filter((l) =>
    [l.de, l.vers].every((bout) => bout.composant !== id || restantes.has(bout.broche)),
  )
  return { ...doc, composants, liaisons }
}

/** Quart de tour dans le sens des aiguilles d'une montre. */
/** Retire le tracé des fils attachés à ces composants. */
export function oublierTraces(liaisons: Liaison[], composants: Set<string>): Liaison[] {
  return liaisons.map((l) => {
    if (!l.trace || (!composants.has(l.de.composant) && !composants.has(l.vers.composant))) return l
    const { trace: _, ...reste } = l
    return reste
  })
}

export function tourner(doc: SchemaDoc, id: string): SchemaDoc {
  const c = doc.composants.find((c) => c.id === id)
  if (!c) return doc
  const tourne = modifierComposant(doc, id, { rotation: ((c.rotation + 90) % 360) as Composant['rotation'] })
  return { ...tourne, liaisons: oublierTraces(tourne.liaisons, new Set([id])) }
}

export function supprimer(doc: SchemaDoc, id: string): SchemaDoc {
  return {
    ...doc,
    composants: doc.composants.filter((c) => c.id !== id),
    liaisons: doc.liaisons.filter((l) => l.id !== id && l.de.composant !== id && l.vers.composant !== id),
  }
}

export function natureParDefaut(doc: SchemaDoc): Nature {
  return doc.domaine === 'hydraulique' ? 'pression' : doc.domaine === 'electronique' ? 'piste' : 'fil'
}

const memeBout = (a: Liaison['de'], b: Liaison['de']) => a.composant === b.composant && a.broche === b.broche

/** Ajoute une liaison, sauf si elle relie un point à lui-même ou existe déjà. */
export function relier(doc: SchemaDoc, de: Liaison['de'], vers: Liaison['de'], nature = natureParDefaut(doc)): SchemaDoc {
  if (memeBout(de, vers)) return doc
  const existe = doc.liaisons.some(
    (l) => (memeBout(l.de, de) && memeBout(l.vers, vers)) || (memeBout(l.de, vers) && memeBout(l.vers, de)),
  )
  if (existe) return doc
  return { ...doc, liaisons: [...doc.liaisons, { id: nouvelId(), de, vers, nature, confiance: 1 }] }
}

export function changerNature(doc: SchemaDoc, id: string, nature: Nature): SchemaDoc {
  return { ...doc, liaisons: doc.liaisons.map((l) => (l.id === id ? { ...l, nature } : l)) }
}

// Modifications d'un programme : fonctions pures, testables, qui renvoient un nouveau programme.
import { nouvelId, type Bloc, type Element, type EntreeSortie, type Etape, type Programme, type Reseau, type SortieLadder, type Transition, type TypeBloc } from '../model/programme.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'

const premier = (prog: Programme, sens: EntreeSortie['sens']) => prog.entreesSorties.find((x) => x.sens === sens)?.adresse ?? (sens === 'entree' ? 'I1' : 'Q1')

/** Toutes les variables qu'un contact ou une bobine peut utiliser (pour les listes de suggestions). */
export function variablesConnues(prog: Programme): string[] {
  const noms = new Set(prog.entreesSorties.map((x) => x.adresse))
  const dansSerie = (els: Element[]) => {
    for (const e of els) {
      if (e.t === 'contact') noms.add(e.variable)
      else e.branches.forEach(dansSerie)
    }
  }
  for (const r of prog.reseaux) {
    dansSerie(r.logique)
    for (const s of r.sorties) {
      noms.add(s.variable)
      if (s.t === 'compteur') dansSerie(s.reset)
    }
  }
  for (const b of prog.blocs) if (b.variable) noms.add(b.variable)
  for (const s of prog.etapes) s.actions.forEach((a) => noms.add(a))
  return [...noms].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }))
}

/** Premier nom libre d'une famille : M1, M2… (ou T1, C1). */
export function nomLibre(prog: Programme, lettre: string): string {
  const pris = new Set(variablesConnues(prog))
  for (let i = 1; ; i++) if (!pris.has(`${lettre}${i}`) && !pris.has(`${lettre}0.${i - 1}`)) return `${lettre}${i}`
}

// --- Table des entrées/sorties ---
export function ajouterES(prog: Programme, sens: EntreeSortie['sens']): Programme {
  const lettre = sens === 'entree' ? 'I' : 'Q'
  const adresses = new Set(prog.entreesSorties.map((x) => x.adresse))
  const n = prog.entreesSorties.filter((x) => x.sens === sens).length
  let adresse = prog.modele === 'siemens' ? `${lettre}${Math.floor(n / 8)}.${n % 8}` : `${lettre}${n + 1}`
  for (let i = n + 1; adresses.has(adresse); i++) adresse = `${lettre}${i}`
  return { ...prog, entreesSorties: [...prog.entreesSorties, { adresse, sens }] }
}
export function modifierES(prog: Programme, index: number, patch: Partial<EntreeSortie>): Programme {
  return { ...prog, entreesSorties: prog.entreesSorties.map((x, i) => (i === index ? { ...x, ...patch } : x)) }
}
export function supprimerES(prog: Programme, index: number): Programme {
  return { ...prog, entreesSorties: prog.entreesSorties.filter((_, i) => i !== index) }
}

/** Relie, dans l'ordre, les entrées et sorties de la table aux bornes des cartes d'automate du schéma. */
export function lierAuto(prog: Programme, doc: SchemaDoc): Programme {
  const bornes = (type: string, lettre: string) =>
    doc.composants
      .filter((c) => c.type === type)
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .flatMap((c) => c.broches.filter((b) => b.id.startsWith(lettre)).sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true })).map((b) => ({ composant: c.id, broche: b.id })))
  const e = bornes('automate-entrees', 'I')
  const s = bornes('automate-sorties', 'Q')
  let ie = 0
  let is = 0
  return { ...prog, entreesSorties: prog.entreesSorties.map((x) => ({ ...x, borne: x.sens === 'entree' ? e[ie++] : s[is++] })) }
}

/** Repère du composant câblé sur une borne de carte (information affichée dans la table). */
export function repereBranche(doc: SchemaDoc, borne: { composant: string; broche: string } | undefined): string {
  if (!borne) return ''
  const reperes = new Set<string>()
  for (const l of doc.liaisons) {
    const autre = l.de.composant === borne.composant && l.de.broche === borne.broche ? l.vers : l.vers.composant === borne.composant && l.vers.broche === borne.broche ? l.de : null
    const c = autre && doc.composants.find((x) => x.id === autre.composant)
    if (c?.repere) reperes.add(c.repere)
  }
  return [...reperes].join(', ')
}

// --- Ladder ---
function transformer(els: Element[], fn: (e: Element) => Element[] | null): Element[] {
  return els.flatMap((e) => {
    const r = fn(e)
    if (r) return r
    if (e.t === 'parallele') {
      const branches = e.branches.map((b) => transformer(b, fn)).filter((b) => b.length > 0)
      if (branches.length === 0) return []
      if (branches.length === 1) return branches[0]!
      return [{ ...e, branches }]
    }
    return [e]
  })
}
const surReseau = (prog: Programme, id: string, f: (r: Reseau) => Reseau): Programme => ({ ...prog, reseaux: prog.reseaux.map((r) => (r.id === id ? f(r) : r)) })
const contactVers = (variable: string): Element => ({ id: nouvelId('c'), t: 'contact', variable })

export function ajouterReseau(prog: Programme): Programme {
  const r: Reseau = { id: nouvelId('r'), logique: [contactVers(premier(prog, 'entree'))], sorties: [{ id: nouvelId('s'), t: 'bobine', variable: premier(prog, 'sortie') }] }
  return { ...prog, reseaux: [...prog.reseaux, r] }
}
export const supprimerReseau = (prog: Programme, id: string): Programme => ({ ...prog, reseaux: prog.reseaux.filter((r) => r.id !== id) })
export function deplacerReseau(prog: Programme, id: string, sens: -1 | 1): Programme {
  const i = prog.reseaux.findIndex((r) => r.id === id)
  const j = i + sens
  if (i < 0 || j < 0 || j >= prog.reseaux.length) return prog
  const liste = [...prog.reseaux]
  ;[liste[i], liste[j]] = [liste[j]!, liste[i]!]
  return { ...prog, reseaux: liste }
}
export const commenterReseau = (prog: Programme, id: string, commentaire: string): Programme => surReseau(prog, id, (r) => ({ ...r, commentaire: commentaire || undefined }))

/** Ajoute un contact en série après `apresId` (ou en fin de réseau). */
export function ajouterContact(prog: Programme, reseauId: string, apresId: string | null, variable: string): Programme {
  const nouveau = contactVers(variable)
  return surReseau(prog, reseauId, (r) => ({ ...r, logique: apresId ? transformer(r.logique, (e) => (e.id === apresId ? [e, nouveau] : null)) : [...r.logique, nouveau] }))
}
/** Met un contact en parallèle avec un nouveau contact (ou ajoute une branche à un parallèle). */
export function mettreEnParallele(prog: Programme, reseauId: string, elementId: string, variable: string): Programme {
  const nouveau = contactVers(variable)
  return surReseau(prog, reseauId, (r) => ({
    ...r,
    logique: transformer(r.logique, (e) =>
      e.id !== elementId ? null : e.t === 'parallele' ? [{ ...e, branches: [...e.branches, [nouveau]] }] : [{ id: nouvelId('p'), t: 'parallele', branches: [[e], [nouveau]] }],
    ),
  }))
}
export const supprimerElement = (prog: Programme, reseauId: string, id: string): Programme =>
  surReseau(prog, reseauId, (r) => ({ ...r, logique: transformer(r.logique, (e) => (e.id === id ? [] : null)) }))
export const modifierContact = (prog: Programme, reseauId: string, id: string, patch: { variable?: string; nf?: boolean; front?: 'montant' | 'descendant' | undefined }): Programme =>
  surReseau(prog, reseauId, (r) => ({ ...r, logique: transformer(r.logique, (e) => (e.id === id && e.t === 'contact' ? [{ ...e, ...patch }] : null)) }))

export function ajouterSortie(prog: Programme, reseauId: string, genre: SortieLadder['t']): Programme {
  const s: SortieLadder =
    genre === 'bobine'
      ? { id: nouvelId('s'), t: 'bobine', variable: premier(prog, 'sortie') }
      : genre === 'tempo'
        ? { id: nouvelId('s'), t: 'tempo', variable: nomLibre(prog, 'T'), type: 'TON', delai: 1000 }
        : { id: nouvelId('s'), t: 'compteur', variable: nomLibre(prog, 'C'), preset: 3, reset: [contactVers(premier(prog, 'entree'))] }
  return surReseau(prog, reseauId, (r) => (r.sorties.length >= 6 ? r : { ...r, sorties: [...r.sorties, s] }))
}
export const modifierSortie = (prog: Programme, reseauId: string, id: string, patch: Record<string, unknown>): Programme =>
  surReseau(prog, reseauId, (r) => ({ ...r, sorties: r.sorties.map((s) => (s.id === id ? ({ ...s, ...patch } as SortieLadder) : s)) }))
export const supprimerSortie = (prog: Programme, reseauId: string, id: string): Programme =>
  surReseau(prog, reseauId, (r) => (r.sorties.length <= 1 ? r : { ...r, sorties: r.sorties.filter((s) => s.id !== id) }))

// --- FBD ---
export const NB_ENTREES: Record<TypeBloc, number> = { ENTREE: 0, CONSTANTE: 0, SORTIE: 1, NON: 1, FRONT: 1, TON: 1, TOF: 1, COMPARE: 1, ET: 2, OU: 2, XOU: 2, CTU: 2, RS: 2, SR: 2 }
export const NOMS_BLOCS: Record<TypeBloc, string> = {
  ENTREE: 'Entrée (lit une variable)',
  SORTIE: 'Sortie (écrit une variable)',
  CONSTANTE: 'Constante 0 ou 1',
  ET: 'ET',
  OU: 'OU',
  XOU: 'OU exclusif',
  NON: 'NON',
  FRONT: 'Front montant',
  TON: 'Temporisation au travail (TON)',
  TOF: 'Temporisation au repos (TOF)',
  CTU: 'Compteur (entrées : compter, remise à zéro)',
  RS: 'Bascule RS (arrêt prioritaire ; entrées : Set, Reset)',
  SR: 'Bascule SR (marche prioritaire ; entrées : Set, Reset)',
  COMPARE: 'Comparateur (sur un compteur)',
}
export function ajouterBloc(prog: Programme, type: TypeBloc): Programme {
  const b: Bloc = { id: nouvelId('b'), type, entrees: Array.from({ length: NB_ENTREES[type] }, () => null) }
  if (type === 'ENTREE') b.variable = premier(prog, 'entree')
  if (type === 'SORTIE') b.variable = premier(prog, 'sortie')
  if (type === 'CONSTANTE') b.valeur = 1
  if (type === 'TON' || type === 'TOF') b.delai = 1000
  if (type === 'CTU') b.preset = 3
  if (type === 'COMPARE') (b.op = '>=', (b.valeur = 1))
  return { ...prog, blocs: [...prog.blocs, b] }
}
export const supprimerBloc = (prog: Programme, id: string): Programme => ({
  ...prog,
  blocs: prog.blocs.filter((b) => b.id !== id).map((b) => ({ ...b, entrees: b.entrees.map((e) => (e === id ? null : e)) })),
})
export const modifierBloc = (prog: Programme, id: string, patch: Partial<Bloc>): Programme => ({ ...prog, blocs: prog.blocs.map((b) => (b.id === id ? { ...b, ...patch } : b)) })
export function relierBloc(prog: Programme, id: string, index: number, source: string | null): Programme {
  return { ...prog, blocs: prog.blocs.map((b) => (b.id === id ? { ...b, entrees: b.entrees.map((e, i) => (i === index ? source : e)) } : b)) }
}
/** Nombre d'entrées d'une porte ET, OU ou OU exclusif (2 à 4). */
export function nombreEntrees(prog: Programme, id: string, n: number): Programme {
  return {
    ...prog,
    blocs: prog.blocs.map((b) => (b.id === id ? { ...b, entrees: Array.from({ length: n }, (_, i) => b.entrees[i] ?? null) } : b)),
  }
}

// --- Grafcet ---
export function ajouterEtape(prog: Programme): Programme {
  const numero = prog.etapes.reduce((m, e) => Math.max(m, e.numero), -1) + 1
  const e: Etape = { id: nouvelId('e'), numero, initiale: prog.etapes.length === 0 ? true : undefined, actions: [] }
  const derniere = prog.etapes.at(-1)
  const t: Transition[] = derniere ? [{ id: nouvelId('t'), de: [derniere.id], vers: [e.id], condition: premier(prog, 'entree') }] : []
  return { ...prog, etapes: [...prog.etapes, e], transitions: [...prog.transitions, ...t] }
}
export const modifierEtape = (prog: Programme, id: string, patch: Partial<Etape>): Programme => ({
  ...prog,
  etapes: prog.etapes.map((e) => (e.id === id ? { ...e, ...patch } : patch.initiale && e.id !== id ? { ...e, initiale: undefined } : e)),
})
export const supprimerEtape = (prog: Programme, id: string): Programme => ({
  ...prog,
  etapes: prog.etapes.filter((e) => e.id !== id),
  transitions: prog.transitions.filter((t) => !t.de.includes(id) && !t.vers.includes(id)),
})
export function ajouterTransition(prog: Programme): Programme {
  const a = prog.etapes.at(-1)
  const b = prog.etapes[0]
  if (!a || !b) return prog
  return { ...prog, transitions: [...prog.transitions, { id: nouvelId('t'), de: [a.id], vers: [b.id], condition: premier(prog, 'entree') }] }
}
export const modifierTransition = (prog: Programme, id: string, patch: Partial<Transition>): Programme => ({ ...prog, transitions: prog.transitions.map((t) => (t.id === id ? { ...t, ...patch } : t)) })
export const supprimerTransition = (prog: Programme, id: string): Programme => ({ ...prog, transitions: prog.transitions.filter((t) => t.id !== id) })

/** « 1, 2 » → identifiants des étapes numéro 1 et 2 (les numéros inconnus sont ignorés). */
export const idsDepuisNumeros = (prog: Programme, texte: string): string[] =>
  texte.split(/[,;\s]+/).flatMap((n) => (n ? [prog.etapes.find((e) => e.numero === Number(n))?.id ?? []].flat() : []))
export const numerosDepuisIds = (prog: Programme, ids: string[]): string => ids.map((i) => prog.etapes.find((e) => e.id === i)?.numero ?? '?').join(', ')

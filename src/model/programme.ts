// Programme d'automate : Ladder, FBD ou Grafcet, avec la table des entrées/sorties.
// Ce fichier décrit le format (zod) ; l'exécution est dans src/automate.
import { z } from 'zod'

export const LANGAGES = ['ladder', 'fbd', 'grafcet'] as const
export type Langage = (typeof LANGAGES)[number]
export const NOMS_LANGAGES: Record<Langage, string> = {
  ladder: 'Ladder (schéma à contacts)',
  fbd: 'FBD (blocs fonctionnels)',
  grafcet: 'Grafcet (étapes et transitions)',
}

export const MODELES = ['crouzet', 'siemens'] as const
export type Modele = (typeof MODELES)[number]
export const NOMS_MODELES: Record<Modele, string> = {
  crouzet: 'Gabarit « type Crouzet » (I1, Q1, M1)',
  siemens: 'Gabarit « type Siemens » (I0.0, Q0.0, M0.0)',
}

const id = z.string().min(1).max(64)
const texte = z.string().max(200)
/** Nom d'une entrée, sortie, mémoire, temporisation ou compteur : I1, Q1, M1, T1, C1, I0.0… */
export const nomVariable = z.string().regex(/^[A-Za-z_%][A-Za-z0-9_.%]*$/, 'Nom invalide').max(32)
const duree = z.number().int().min(0).max(86_400_000)

// --- Ladder ---
export type Contact = { id: string; t: 'contact'; variable: string; nf?: boolean; front?: 'montant' | 'descendant' }
export type Parallele = { id: string; t: 'parallele'; branches: Element[][] }
export type Element = Contact | Parallele

const contact = z.object({
  id,
  t: z.literal('contact'),
  variable: nomVariable,
  nf: z.boolean().optional(),
  front: z.enum(['montant', 'descendant']).optional(),
})
const element: z.ZodType<Element> = z.lazy(() =>
  z.union([contact, z.object({ id, t: z.literal('parallele'), branches: z.array(z.array(element).max(20)).min(2).max(8) })]),
)

const sortieLadder = z.union([
  z.object({ id, t: z.literal('bobine'), variable: nomVariable, mode: z.enum(['normal', 'nf', 'set', 'reset']).optional() }),
  z.object({ id, t: z.literal('tempo'), variable: nomVariable, type: z.enum(['TON', 'TOF']), delai: duree }),
  z.object({ id, t: z.literal('compteur'), variable: nomVariable, preset: z.number().int().min(1).max(32767), reset: z.array(element).max(20) }),
])
export type SortieLadder = z.infer<typeof sortieLadder>

const reseau = z.object({ id, commentaire: texte.optional(), logique: z.array(element).max(20), sorties: z.array(sortieLadder).min(1).max(6) })
export type Reseau = z.infer<typeof reseau>

// --- FBD ---
export const TYPES_BLOC = ['ENTREE', 'SORTIE', 'CONSTANTE', 'ET', 'OU', 'XOU', 'NON', 'FRONT', 'TON', 'TOF', 'CTU', 'RS', 'SR', 'COMPARE'] as const
export type TypeBloc = (typeof TYPES_BLOC)[number]
export const OPERATEURS = ['>', '>=', '=', '<=', '<'] as const

const bloc = z.object({
  id,
  type: z.enum(TYPES_BLOC),
  variable: nomVariable.optional(),
  valeur: z.number().int().min(0).max(32767).optional(),
  delai: duree.optional(),
  preset: z.number().int().min(1).max(32767).optional(),
  op: z.enum(OPERATEURS).optional(),
  /** Pour chaque entrée du bloc : l'identifiant du bloc dont on prend la sortie, ou null si rien n'est relié. */
  entrees: z.array(id.nullable()).max(8),
  commentaire: texte.optional(),
})
export type Bloc = z.infer<typeof bloc>

// --- Grafcet ---
const etape = z.object({ id, numero: z.number().int().min(0).max(999), nom: texte.optional(), initiale: z.boolean().optional(), actions: z.array(nomVariable).max(20) })
const transition = z.object({ id, de: z.array(id).min(1).max(8), vers: z.array(id).min(1).max(8), condition: z.string().max(200), commentaire: texte.optional() })
export type Etape = z.infer<typeof etape>
export type Transition = z.infer<typeof transition>

// --- Table des entrées/sorties ---
const entreeSortie = z.object({
  adresse: nomVariable,
  sens: z.enum(['entree', 'sortie']),
  /** Repère du composant relié dans le schéma électrique (information). */
  repere: z.string().max(32).optional(),
  commentaire: texte.optional(),
  /** Borne de la carte d'automate du schéma électrique à laquelle cette adresse correspond. */
  borne: z.object({ composant: id, broche: id }).optional(),
})
export type EntreeSortie = z.infer<typeof entreeSortie>

export const programme = z.object({
  langage: z.enum(LANGAGES),
  modele: z.enum(MODELES).default('crouzet'),
  entreesSorties: z.array(entreeSortie).max(500),
  reseaux: z.array(reseau).max(500).default([]),
  blocs: z.array(bloc).max(500).default([]),
  etapes: z.array(etape).max(200).default([]),
  transitions: z.array(transition).max(400).default([]),
})
export type Programme = z.infer<typeof programme>

// --- Fabriques ---
export function adresseES(modele: Modele, sens: 'entree' | 'sortie', i: number): string {
  const lettre = sens === 'entree' ? 'I' : 'Q'
  return modele === 'siemens' ? `${lettre}${Math.floor(i / 8)}.${i % 8}` : `${lettre}${i + 1}`
}
export const adresseMemoire = (modele: Modele, i: number) => (modele === 'siemens' ? `M0.${i}` : `M${i + 1}`)

export function programmeVide(langage: Langage, modele: Modele, nbEntrees: number, nbSorties: number): Programme {
  const es: EntreeSortie[] = [
    ...Array.from({ length: nbEntrees }, (_, i): EntreeSortie => ({ adresse: adresseES(modele, 'entree', i), sens: 'entree' })),
    ...Array.from({ length: nbSorties }, (_, i): EntreeSortie => ({ adresse: adresseES(modele, 'sortie', i), sens: 'sortie' })),
  ]
  return { langage, modele, entreesSorties: es, reseaux: [], blocs: [], etapes: [], transitions: [] }
}

let compteur = 0
/** Identifiant court et unique dans une session. */
export const nouvelId = (prefixe: string) => `${prefixe}${Date.now().toString(36)}${(compteur++).toString(36)}`

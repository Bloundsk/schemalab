import type { SchemaDoc } from '../model/schemaDoc.ts'

export const GRAVITES = ['critique', 'avertissement', 'conseil'] as const
export type Gravite = (typeof GRAVITES)[number]
export const NOMS_GRAVITES: Record<Gravite, string> = { critique: 'Critique', avertissement: 'Avertissement', conseil: 'Conseil' }

/** Une correction que la personne accepte ou refuse : elle ne s'applique jamais toute seule. */
export interface Correction {
  libelle: string
  appliquer: (doc: SchemaDoc) => SchemaDoc
}

export interface Probleme {
  /** Stable d'une vérification à l'autre : sert à ignorer un problème. */
  id: string
  regle: string
  gravite: Gravite
  titre: string
  detail: string
  /** Composants et liaisons à surligner. */
  elements: string[]
  correction?: Correction
  origine: 'regles' | 'claude'
}

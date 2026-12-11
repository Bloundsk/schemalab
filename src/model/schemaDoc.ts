// Format pivot de l'appli. Toute évolution = nouveau numéro de version + migration dans `lireSchemaDoc`.
import { z } from 'zod'

export const VERSION_SCHEMA = 1

export const DOMAINES = ['electrique', 'hydraulique', 'electronique', 'automate'] as const
export const NOMS_DOMAINES: Record<Domaine, string> = {
  electrique: 'Électrique',
  hydraulique: 'Hydraulique',
  electronique: 'Électronique',
  automate: 'Automate',
}
export const NATURES = ['fil', 'piste', 'pression', 'retour', 'pilotage'] as const

const id = z.string().min(1).max(64)
const texte = z.string().max(200)
const coordonnee = z.number().finite()
/** 1 = sûr. Servira à signaler les éléments douteux après un import. */
const confiance = z.number().min(0).max(1).default(1)

const composant = z.object({
  id,
  type: z.string().min(1).max(64),
  symbole: z.string().max(64),
  repere: z.string().max(32),
  x: coordonnee,
  y: coordonnee,
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0),
  proprietes: z.record(z.string(), texte).default({}),
  broches: z.array(z.object({ id, nom: texte })).max(200),
  confiance,
})

const extremite = z.object({ composant: id, broche: id })

const liaison = z.object({
  id,
  de: extremite,
  vers: extremite,
  nature: z.enum(NATURES),
  confiance,
})

const entreeSortie = z.object({
  adresse: z.string().max(32),
  sens: z.enum(['entree', 'sortie']),
  /** Repère du composant relié dans le schéma électrique. */
  repere: z.string().max(32).optional(),
  commentaire: texte.optional(),
})

// Le contenu des réseaux sera précisé en phase 3 (nouvelle version du format).
const programme = z.object({
  langage: z.enum(['ladder', 'fbd', 'grafcet']),
  entreesSorties: z.array(entreeSortie).max(500),
  reseaux: z.array(z.unknown()).max(500),
})

const annotation = z.object({ id, texte: z.string().max(1000), x: coordonnee, y: coordonnee, confiance })

export const schemaDoc = z
  .object({
    version: z.literal(VERSION_SCHEMA),
    domaine: z.enum(DOMAINES),
    composants: z.array(composant).max(1000),
    liaisons: z.array(liaison).max(3000),
    programme: programme.nullable().default(null),
    annotations: z.array(annotation).max(500).default([]),
  })
  .superRefine((doc, ctx) => {
    const broches = new Map(doc.composants.map((c) => [c.id, new Set(c.broches.map((b) => b.id))]))
    if (broches.size !== doc.composants.length) ctx.addIssue({ code: 'custom', message: 'Deux composants ont le même identifiant.' })
    if (new Set(doc.liaisons.map((l) => l.id)).size !== doc.liaisons.length)
      ctx.addIssue({ code: 'custom', message: 'Deux liaisons ont le même identifiant.' })
    for (const l of doc.liaisons) {
      for (const bout of [l.de, l.vers]) {
        if (!broches.get(bout.composant)?.has(bout.broche))
          ctx.addIssue({ code: 'custom', message: `La liaison ${l.id} part d'un point qui n'existe pas.` })
      }
    }
  })

export type SchemaDoc = z.infer<typeof schemaDoc>
export type Composant = SchemaDoc['composants'][number]
export type Liaison = SchemaDoc['liaisons'][number]
export type Annotation = SchemaDoc['annotations'][number]
export type Domaine = (typeof DOMAINES)[number]
export type Nature = (typeof NATURES)[number]

export function schemaVide(domaine: Domaine): SchemaDoc {
  return { version: VERSION_SCHEMA, domaine, composants: [], liaisons: [], programme: null, annotations: [] }
}

export class VersionTropRecente extends Error {
  constructor() {
    super('Ce schéma vient d’une version plus récente de l’appli. Mettez l’appli à jour.')
  }
}

/** Seule porte d'entrée pour un schéma venant d'ailleurs (serveur, fichier) : migre puis valide. */
export function lireSchemaDoc(donnees: unknown): SchemaDoc {
  const version = (donnees as { version?: unknown } | null)?.version
  if (typeof version === 'number' && version > VERSION_SCHEMA) throw new VersionTropRecente()
  // Version 1 : première version, aucune migration à appliquer pour l'instant.
  return schemaDoc.parse(donnees)
}

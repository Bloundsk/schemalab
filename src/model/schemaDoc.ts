// Format pivot de l'appli. Toute évolution = nouveau numéro de version + migration dans `lireSchemaDoc`.
import { z } from 'zod'
import { programme } from './programme.ts'

export const VERSION_SCHEMA = 3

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
  /** Points de passage du fil, pour le dessiner comme sur le plan. Absent : tracé automatique. */
  trace: z.array(z.tuple([coordonnee, coordonnee])).max(40).optional(),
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
  return schemaDoc.parse(migrer(donnees))
}

/**
 * Version 1 → 2 : le programme d'automate prend sa forme définitive (réseaux, blocs, étapes).
 * Version 2 → 3 : les liaisons peuvent avoir un tracé (rien à convertir).
 */
function migrer(donnees: unknown): unknown {
  const d = versV2(donnees) as { version?: unknown } | null
  return d && typeof d === 'object' && d.version === 2 ? { ...d, version: 3 } : d
}

function versV2(donnees: unknown): unknown {
  const doc = donnees as { version?: unknown; programme?: { langage?: unknown; entreesSorties?: unknown } | null } | null
  if (!doc || typeof doc !== 'object' || doc.version !== 1) return donnees
  const ancien = doc.programme
  return {
    ...doc,
    version: 2,
    programme: ancien ? { langage: ancien.langage, modele: 'crouzet', entreesSorties: ancien.entreesSorties ?? [] } : null,
  }
}

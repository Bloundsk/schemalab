// Format de la réponse attendue de Claude. L'appli ne l'envoie nulle part : elle le demande dans les consignes du colis,
// puis valide ce que l'utilisateur recolle. Rien n'est enregistré sans sa vérification.
import { z } from 'zod'
import { DOMAINES, NATURES } from '../model/schemaDoc.ts'

export const FORMAT_IMPORT = 'schemalab-import'
export const CONTENUS = ['schema', 'carte', 'programme'] as const
export type Contenu = (typeof CONTENUS)[number]
export const NOMS_CONTENUS: Record<Contenu, string> = {
  schema: 'Schéma (électrique ou hydraulique)',
  carte: 'Carte électronique ou schéma électronique',
  programme: 'Programme d’automate',
}

/** Zone de l'image où se trouve l'élément, en proportion de la page (0 = bord gauche/haut, 1 = bord droit/bas). */
export const zone = z.object({
  page: z.coerce.number().int().min(1).max(50).default(1),
  x: z.coerce.number().min(0).max(1),
  y: z.coerce.number().min(0).max(1),
  l: z.coerce.number().min(0).max(1).default(0.05),
  h: z.coerce.number().min(0).max(1).default(0.05),
})
export type Zone = z.infer<typeof zone>

const texte = (max: number) => z.coerce.string().max(max)
const confiance = z.coerce.number().min(0).max(1).default(0.5)

export const composantImporte = z.object({
  id: texte(64).min(1),
  type: texte(64),
  repere: texte(32).default(''),
  proprietes: z.record(z.string(), texte(200)).default({}),
  confiance,
  zone: zone.optional(),
  remarque: texte(300).optional(),
})

const bout = z.object({ composant: texte(64).min(1), broche: texte(64).min(1) })
export const liaisonImportee = z.object({
  de: bout,
  vers: bout,
  nature: z.enum(NATURES).optional(),
  confiance,
})

export const defautImporte = z.object({
  description: texte(300).min(1),
  emplacement: texte(100).optional(),
  zone: zone.optional(),
})

export const reponseImport = z.object({
  format: z.literal(FORMAT_IMPORT).optional(),
  contenu: z.enum(CONTENUS).default('schema'),
  domaine: z.enum(DOMAINES),
  titre: texte(200).optional(),
  composants: z.array(composantImporte).max(1000).default([]),
  liaisons: z.array(liaisonImportee).max(3000).default([]),
  /** Programme d'automate, au format de l'appli : validé à part pour donner des messages précis. */
  programme: z.unknown().optional(),
  defauts: z.array(defautImporte).max(200).default([]),
  remarques: z.array(texte(500)).max(50).default([]),
})
export type ReponseImport = z.infer<typeof reponseImport>

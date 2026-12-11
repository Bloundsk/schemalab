import { z } from 'zod'
import { lireSchemaDoc, type SchemaDoc } from '../model/schemaDoc.ts'
import type { BaseLocale, Projet } from './db.ts'

export interface ContenuProjet {
  nom: string
  machine: string
  doc: SchemaDoc
}

export async function creerProjet(base: BaseLocale, proprietaire: string, contenu: ContenuProjet): Promise<string> {
  const id = crypto.randomUUID()
  await base.projets.add({
    ...contenu,
    id,
    proprietaire,
    modifieLe: new Date().toISOString(),
    revision: 0,
    enAttente: 1,
    supprime: false,
    conflitAvec: null,
  })
  return id
}

export async function modifierProjet(
  base: BaseLocale,
  id: string,
  changement: Partial<Pick<Projet, 'nom' | 'machine' | 'doc' | 'supprime' | 'conflitAvec'>>,
): Promise<void> {
  await base.projets.update(id, { ...changement, modifieLe: new Date().toISOString(), enAttente: 1 })
}

/** Après un conflit : on garde une des deux versions, l'autre est supprimée. */
export async function garderVersion(base: BaseLocale, gardee: string, ecartee: string): Promise<void> {
  const projet = await base.projets.get(gardee)
  if (!projet) return
  await modifierProjet(base, ecartee, { supprime: true, conflitAvec: null })
  await modifierProjet(base, gardee, { nom: projet.nom.replace(SUFFIXE_CONFLIT, ''), conflitAvec: null })
}

export const SUFFIXE_CONFLIT = ' (autre version)'

const fichier = z.object({ format: z.literal('schemalab'), nom: z.string().min(1).max(200), machine: z.string().max(200), doc: z.unknown() })

export function exporterProjet({ nom, machine, doc }: ContenuProjet): string {
  return JSON.stringify({ format: 'schemalab', nom, machine, doc }, null, 2)
}

/** Lance une erreur avec un message lisible si le fichier ne convient pas. */
export function importerProjet(texte: string): ContenuProjet {
  let lu
  try {
    lu = fichier.parse(JSON.parse(texte))
  } catch {
    throw new Error('Ce fichier n’est pas un projet SchémaLab.')
  }
  try {
    return { nom: lu.nom, machine: lu.machine, doc: lireSchemaDoc(lu.doc) }
  } catch (erreur) {
    throw erreur instanceof z.ZodError ? new Error('Ce fichier est abîmé : le schéma ne peut pas être lu.') : erreur
  }
}

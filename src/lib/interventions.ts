// Interventions de dépannage : enregistrées sur l'appareil, par compte. Aucune donnée ne part vers un serveur.
import type { BaseLocale } from './db.ts'
import type { Intervention, Niveau } from '../depannage/types.ts'

export async function creerIntervention(
  base: BaseLocale,
  d: { compte: string; projetId: string; projetNom: string; machine: string; niveau: Niveau; symptome: string; symptomeId: string; intervenant: string },
): Promise<Intervention> {
  const i: Intervention = {
    id: crypto.randomUUID(),
    ...d,
    creeLe: new Date().toISOString(),
    termineLe: null,
    etape: 'consignation',
    consignation: [],
    reponses: [],
    constats: [],
    cause: '',
    action: '',
    notes: '',
    origine: 'appli',
  }
  await base.interventions.add(i)
  return i
}

export const majIntervention = (base: BaseLocale, id: string, patch: Partial<Intervention>) => base.interventions.update(id, patch)
export const supprimerIntervention = (base: BaseLocale, id: string) => base.interventions.delete(id)

export const interventionsDuProjet = (base: BaseLocale, compte: string, projetId: string) =>
  base.interventions.where('[compte+projetId]').equals([compte, projetId]).toArray().then((l) => l.sort((a, b) => b.creeLe.localeCompare(a.creeLe)))

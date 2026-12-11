import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Droit } from './db.ts'
import type { Distant, ProjetDistant } from './sync.ts'

const ligne = z.object({
  id: z.string(),
  proprietaire: z.string(),
  nom: z.string(),
  machine: z.string(),
  doc: z.unknown(),
  modifie_le: z.string(),
  revision: z.number(),
  supprime: z.boolean(),
  conflit_avec: z.string().nullable(),
})

function versLigne({ modifieLe, conflitAvec, ...p }: ProjetDistant) {
  return { ...p, modifie_le: modifieLe, conflit_avec: conflitAvec }
}

const droitDe = z.array(z.object({ projet: z.string(), droit: z.enum(['lecture', 'ecriture']) }))

export function distantSupabase(client: SupabaseClient, moi: string): Distant {
  const table = () => client.from('projets')
  return {
    async inventaire() {
      const [projets, partages] = await Promise.all([
        table().select('id, revision'),
        client.from('partages').select('projet, droit').eq('membre', moi),
      ])
      if (projets.error) throw projets.error
      if (partages.error) throw partages.error
      const droits = new Map<string, Droit>(droitDe.parse(partages.data).map((p) => [p.projet, p.droit]))
      return z
        .array(ligne.pick({ id: true, revision: true }))
        .parse(projets.data)
        .map((p) => ({ ...p, droit: droits.get(p.id) }))
    },
    async lire(ids) {
      const { data, error } = await table().select('*').in('id', ids)
      if (error) throw error
      return z
        .array(ligne)
        .parse(data)
        .map(({ modifie_le, conflit_avec, doc, ...p }) => ({ ...p, doc, modifieLe: modifie_le, conflitAvec: conflit_avec }))
    },
    async creer(projet) {
      const { error } = await table().insert(versLigne(projet))
      if (error?.code === '23505') return false // identifiant déjà présent
      if (error) throw error
      return true
    },
    async remplacer(projet, revisionAttendue) {
      const { data, error } = await table().update(versLigne(projet)).eq('id', projet.id).eq('revision', revisionAttendue).select('id')
      if (error) throw error
      return data.length > 0
    },
  }
}

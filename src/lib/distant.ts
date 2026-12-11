import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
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

export function distantSupabase(client: SupabaseClient): Distant {
  const table = () => client.from('projets')
  return {
    async inventaire() {
      const { data, error } = await table().select('id, revision')
      if (error) throw error
      return z.array(ligne.pick({ id: true, revision: true })).parse(data)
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

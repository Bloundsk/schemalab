import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Distant } from './sync.ts'

const ligne = z.object({ id: z.string(), proprietaire: z.string(), texte: z.string(), cree_le: z.string() })

export function distantSupabase(client: SupabaseClient): Distant {
  return {
    async envoyer(notes) {
      const { error } = await client.from('notes').upsert(
        notes.map((n) => ({ id: n.id, proprietaire: n.proprietaire, texte: n.texte, cree_le: n.creeLe })),
        { onConflict: 'id', ignoreDuplicates: true },
      )
      if (error) throw error
    },
    async recevoir() {
      const { data, error } = await client.from('notes').select('id, proprietaire, texte, cree_le')
      if (error) throw error
      return z.array(ligne).parse(data).map(({ cree_le, ...n }) => ({ ...n, creeLe: cree_le }))
    },
  }
}

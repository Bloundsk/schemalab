import type { BaseLocale, Note } from './db.ts'

export interface Distant {
  /** Envoie des notes ; une note déjà présente est ignorée. */
  envoyer(notes: Omit<Note, 'enAttente'>[]): Promise<void>
  recevoir(): Promise<Omit<Note, 'enAttente'>[]>
}

/** Envoie ce qui attend, puis récupère ce qui vient des autres appareils. */
export async function synchroniser(base: BaseLocale, distant: Distant, proprietaire: string): Promise<void> {
  const enAttente = await base.notes.where('[proprietaire+enAttente]').equals([proprietaire, 1]).toArray()
  if (enAttente.length > 0) {
    await distant.envoyer(enAttente.map(({ enAttente: _, ...note }) => note))
    await base.notes.bulkPut(enAttente.map((note) => ({ ...note, enAttente: 0 as const })))
  }
  const recues = await distant.recevoir()
  await base.notes.bulkPut(recues.map((note) => ({ ...note, enAttente: 0 as const })))
}

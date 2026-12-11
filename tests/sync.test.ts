import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BaseLocale, type Note } from '../src/lib/db.ts'
import { synchroniser, type Distant } from '../src/lib/sync.ts'

function serveur() {
  const notes = new Map<string, Omit<Note, 'enAttente'>>()
  const distant: Distant = {
    async envoyer(liste) {
      for (const n of liste) if (!notes.has(n.id)) notes.set(n.id, n)
    },
    async recevoir() {
      return [...notes.values()]
    },
  }
  return distant
}

const note = (id: string): Note => ({ id, proprietaire: 'moi', texte: id, creeLe: '2026-12-11T00:00:00Z', enAttente: 1 })

describe('synchronisation', () => {
  it('fait passer une note du PC au téléphone', async () => {
    const distant = serveur()
    const pc = new BaseLocale('pc')
    const telephone = new BaseLocale('telephone')
    await pc.notes.add(note('a'))
    await synchroniser(pc, distant, 'moi')
    await synchroniser(telephone, distant, 'moi')
    expect((await telephone.notes.get('a'))?.texte).toBe('a')
    expect((await pc.notes.get('a'))?.enAttente).toBe(0)
  })
  it('garde la note en attente si le réseau échoue', async () => {
    const pc = new BaseLocale('pc-hors-ligne')
    await pc.notes.add(note('b'))
    const panne: Distant = {
      envoyer: async () => {
        throw new Error('hors ligne')
      },
      recevoir: async () => [],
    }
    await expect(synchroniser(pc, panne, 'moi')).rejects.toThrow()
    expect((await pc.notes.get('b'))?.enAttente).toBe(1)
  })
})

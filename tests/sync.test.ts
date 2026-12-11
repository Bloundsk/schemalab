import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BaseLocale } from '../src/lib/db.ts'
import { creerProjet, modifierProjet } from '../src/lib/projets.ts'
import { synchroniser, type Distant, type ProjetDistant } from '../src/lib/sync.ts'
import { schemaVide } from '../src/model/schemaDoc.ts'

/** Faux serveur : mêmes règles que la vraie table (identifiant unique, version attendue). */
function serveur() {
  const projets = new Map<string, ProjetDistant>()
  const distant: Distant = {
    async inventaire() {
      return [...projets.values()].map(({ id, revision }) => ({ id, revision }))
    },
    async lire(ids) {
      return ids.flatMap((id) => (projets.has(id) ? [structuredClone(projets.get(id)!)] : []))
    },
    async creer(p) {
      if (projets.has(p.id)) return false
      projets.set(p.id, structuredClone(p))
      return true
    },
    async remplacer(p, attendue) {
      if (projets.get(p.id)?.revision !== attendue) return false
      projets.set(p.id, structuredClone(p))
      return true
    },
  }
  return { projets, distant }
}

const contenu = (nom: string) => ({ nom, machine: 'Presse', doc: schemaVide('electrique') })
const appareil = (nom: string) => new BaseLocale(`${nom}-${Math.random()}`)

describe('synchronisation des projets', () => {
  it('fait passer un projet du PC au téléphone', async () => {
    const { distant } = serveur()
    const pc = appareil('pc')
    const tel = appareil('tel')
    const id = await creerProjet(pc, 'moi', contenu('A'))
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi')
    expect((await tel.projets.get(id))?.nom).toBe('A')
    expect(await pc.projets.get(id)).toMatchObject({ enAttente: 0, revision: 1 })
  })

  it('transmet une modification, puis une suppression', async () => {
    const { distant } = serveur()
    const pc = appareil('pc')
    const tel = appareil('tel')
    const id = await creerProjet(pc, 'moi', contenu('A'))
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi')
    await modifierProjet(pc, id, { nom: 'B' })
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi')
    expect((await tel.projets.get(id))?.nom).toBe('B')
    await modifierProjet(pc, id, { supprime: true })
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi')
    expect((await tel.projets.get(id))?.supprime).toBe(true)
  })

  it('garde le projet en attente si le réseau échoue', async () => {
    const pc = appareil('pc')
    const id = await creerProjet(pc, 'moi', contenu('A'))
    const panne: Distant = {
      inventaire: async () => [],
      lire: async () => [],
      creer: async () => {
        throw new Error('hors ligne')
      },
      remplacer: async () => false,
    }
    await expect(synchroniser(pc, panne, 'moi')).rejects.toThrow()
    expect((await pc.projets.get(id))?.enAttente).toBe(1)
  })

  it('ne perd rien quand deux appareils modifient le même projet', async () => {
    const { distant } = serveur()
    const pc = appareil('pc')
    const tel = appareil('tel')
    const id = await creerProjet(pc, 'moi', contenu('Original'))
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi')
    await modifierProjet(pc, id, { nom: 'Version PC' })
    await modifierProjet(tel, id, { nom: 'Version téléphone' })
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi') // conflit
    await synchroniser(tel, distant, 'moi') // envoie la copie
    await synchroniser(pc, distant, 'moi')

    for (const appareilTest of [pc, tel]) {
      const noms = (await appareilTest.projets.toArray()).filter((p) => !p.supprime).map((p) => p.nom).sort()
      expect(noms).toEqual(['Version PC', 'Version téléphone (autre version)'])
    }
    const copie = (await tel.projets.toArray()).find((p) => p.conflitAvec)
    expect(copie?.conflitAvec).toBe(id)
  })

  it('une réponse perdue après un envoi réussi ne crée pas de conflit', async () => {
    const { distant, projets } = serveur()
    const pc = appareil('pc')
    const id = await creerProjet(pc, 'moi', contenu('A'))
    // Le serveur a bien reçu le projet, mais le PC ne le sait pas.
    const [local] = await pc.projets.toArray()
    const { enAttente: _, recuLe: __, ...envoi } = local!
    projets.set(id, { ...envoi, revision: 1 })
    await synchroniser(pc, distant, 'moi')
    expect(await pc.projets.count()).toBe(1)
    expect(await pc.projets.get(id)).toMatchObject({ enAttente: 0, revision: 1 })
  })

  it('une suppression ne l’emporte pas sur une modification faite ailleurs', async () => {
    const { distant } = serveur()
    const pc = appareil('pc')
    const tel = appareil('tel')
    const id = await creerProjet(pc, 'moi', contenu('A'))
    await synchroniser(pc, distant, 'moi')
    await synchroniser(tel, distant, 'moi')
    await modifierProjet(tel, id, { nom: 'Modifié' })
    await synchroniser(tel, distant, 'moi')
    await modifierProjet(pc, id, { supprime: true })
    await synchroniser(pc, distant, 'moi')
    expect(await pc.projets.get(id)).toMatchObject({ nom: 'Modifié', supprime: false })
  })

  it('ne touche pas à un projet venu d’une version plus récente de l’appli', async () => {
    const { distant, projets } = serveur()
    const pc = appareil('pc')
    projets.set('00000000-0000-0000-0000-000000000001', {
      id: '00000000-0000-0000-0000-000000000001',
      proprietaire: 'moi',
      nom: 'Futur',
      machine: '',
      doc: { version: 99 },
      modifieLe: '2027-01-01T00:00:00Z',
      revision: 3,
      supprime: false,
      conflitAvec: null,
    })
    const { illisibles } = await synchroniser(pc, distant, 'moi')
    expect(illisibles).toBe(1)
    expect(await pc.projets.count()).toBe(0)
  })
})

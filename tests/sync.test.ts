import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BaseLocale } from '../src/lib/db.ts'
import { creerProjet, garderVersion, modifierProjet } from '../src/lib/projets.ts'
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

/** Faux serveur à plusieurs comptes : chacun voit ses projets et ceux partagés avec lui. */
function serveurPartage() {
  const projets = new Map<string, ProjetDistant>()
  const partages = new Map<string, 'lecture' | 'ecriture'>() // clé : `${projet}|${membre}`
  const droit = (id: string, membre: string) => partages.get(`${id}|${membre}`)
  const voit = (id: string, membre: string) => projets.get(id)?.proprietaire === membre || droit(id, membre) !== undefined
  const pour = (membre: string): Distant => ({
    async inventaire() {
      return [...projets.values()].filter((p) => voit(p.id, membre)).map(({ id, revision }) => ({ id, revision, droit: droit(id, membre) }))
    },
    async lire(ids) {
      return ids.flatMap((id) => (voit(id, membre) ? [structuredClone(projets.get(id)!)] : []))
    },
    async creer(p) {
      if (projets.has(p.id)) return false
      projets.set(p.id, structuredClone(p))
      return true
    },
    async remplacer(p, attendue) {
      const actuel = projets.get(p.id)
      const peut = actuel?.proprietaire === membre || droit(p.id, membre) === 'ecriture'
      if (!actuel || !peut || actuel.revision !== attendue) return false
      projets.set(p.id, structuredClone({ ...p, proprietaire: actuel.proprietaire }))
      return true
    },
  })
  return { projets, partages, pour }
}

describe('projets partagés', () => {
  it('un projet partagé arrive chez l’autre membre, avec son droit', async () => {
    const s = serveurPartage()
    const pcPaul = appareil('paul')
    const telLea = appareil('lea')
    const id = await creerProjet(pcPaul, 'paul', contenu('Presse'))
    await synchroniser(pcPaul, s.pour('paul'), 'paul')
    await synchroniser(telLea, s.pour('lea'), 'lea')
    expect(await telLea.projets.count()).toBe(0)
    s.partages.set(`${id}|lea`, 'lecture')
    await synchroniser(telLea, s.pour('lea'), 'lea')
    expect(await telLea.projets.get(id)).toMatchObject({ nom: 'Presse', proprietaire: 'paul', compte: 'lea', droit: 'lecture', enAttente: 0 })
  })

  it('une modification du propriétaire arrive chez le membre, et réciproquement', async () => {
    const s = serveurPartage()
    const paul = appareil('paul')
    const lea = appareil('lea')
    const id = await creerProjet(paul, 'paul', contenu('A'))
    s.partages.set(`${id}|lea`, 'ecriture')
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    await modifierProjet(lea, id, { nom: 'B' })
    await synchroniser(lea, s.pour('lea'), 'lea')
    await synchroniser(paul, s.pour('paul'), 'paul')
    expect((await paul.projets.get(id))?.nom).toBe('B')
    expect(s.projets.get(id)?.proprietaire).toBe('paul')
    await modifierProjet(paul, id, { nom: 'C' })
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    expect((await lea.projets.get(id))?.nom).toBe('C')
  })

  it('le passage de lecture à modification est repris sans retélécharger', async () => {
    const s = serveurPartage()
    const paul = appareil('paul')
    const lea = appareil('lea')
    const id = await creerProjet(paul, 'paul', contenu('A'))
    s.partages.set(`${id}|lea`, 'lecture')
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    const avant = (await lea.projets.get(id))?.recuLe
    s.partages.set(`${id}|lea`, 'ecriture')
    await synchroniser(lea, s.pour('lea'), 'lea')
    expect(await lea.projets.get(id)).toMatchObject({ droit: 'ecriture', recuLe: avant })
  })

  it('deux membres modifient en même temps : les deux versions sont gardées chez le second, qui reste propriétaire de sa copie', async () => {
    const s = serveurPartage()
    const paul = appareil('paul')
    const lea = appareil('lea')
    const id = await creerProjet(paul, 'paul', contenu('A'))
    s.partages.set(`${id}|lea`, 'ecriture')
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    await modifierProjet(paul, id, { nom: 'Version Paul' })
    await modifierProjet(lea, id, { nom: 'Version Léa' })
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    const chezLea = await lea.projets.toArray()
    expect(chezLea.map((p) => p.nom).sort()).toEqual(['Version Léa (autre version)', 'Version Paul'])
    const copie = chezLea.find((p) => p.nom.endsWith('(autre version)'))!
    expect(copie).toMatchObject({ proprietaire: 'lea', droit: undefined, conflitAvec: id })
    await synchroniser(lea, s.pour('lea'), 'lea')
    expect(s.projets.get(copie.id)?.proprietaire).toBe('lea')
    // Garder la version de Léa : le projet partagé reçoit son contenu, la copie disparaît.
    await garderVersion(lea, copie.id, id)
    await synchroniser(lea, s.pour('lea'), 'lea')
    await synchroniser(paul, s.pour('paul'), 'paul')
    expect(await paul.projets.get(id)).toMatchObject({ nom: 'Version Léa', supprime: false, conflitAvec: null })
    expect((await lea.projets.get(copie.id))?.supprime).toBe(true)
  })

  it('un accès retiré fait disparaître le projet de l’appareil', async () => {
    const s = serveurPartage()
    const paul = appareil('paul')
    const lea = appareil('lea')
    const id = await creerProjet(paul, 'paul', contenu('A'))
    s.partages.set(`${id}|lea`, 'lecture')
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    expect(await lea.projets.count()).toBe(1)
    s.partages.delete(`${id}|lea`)
    await synchroniser(lea, s.pour('lea'), 'lea')
    expect(await lea.projets.count()).toBe(0)
  })

  it('accès retiré pendant qu’on modifiait : le travail est gardé dans une copie personnelle', async () => {
    const s = serveurPartage()
    const paul = appareil('paul')
    const lea = appareil('lea')
    const id = await creerProjet(paul, 'paul', contenu('A'))
    s.partages.set(`${id}|lea`, 'ecriture')
    await synchroniser(paul, s.pour('paul'), 'paul')
    await synchroniser(lea, s.pour('lea'), 'lea')
    await modifierProjet(lea, id, { nom: 'Mon travail' })
    s.partages.delete(`${id}|lea`)
    await synchroniser(lea, s.pour('lea'), 'lea')
    const reste = await lea.projets.toArray()
    expect(reste).toHaveLength(1)
    expect(reste[0]).toMatchObject({ nom: 'Mon travail (copie)', proprietaire: 'lea', droit: undefined })
    await synchroniser(lea, s.pour('lea'), 'lea')
    expect(s.projets.get(reste[0]!.id)?.proprietaire).toBe('lea')
  })

  it('deux comptes sur le même appareil ne voient pas les projets l’un de l’autre', async () => {
    const s = serveurPartage()
    const appareilCommun = appareil('commun')
    await creerProjet(appareilCommun, 'paul', contenu('Privé de Paul'))
    await synchroniser(appareilCommun, s.pour('paul'), 'paul')
    await synchroniser(appareilCommun, s.pour('lea'), 'lea')
    expect(await appareilCommun.projets.where('compte').equals('lea').count()).toBe(0)
    expect(await appareilCommun.projets.where('compte').equals('paul').count()).toBe(1)
  })
})

describe('mise à jour de la base de l’appareil', () => {
  it('les projets déjà enregistrés reçoivent leur compte', async () => {
    const { default: Dexie } = await import('dexie')
    const nom = `ancienne-${Math.random()}`
    const ancienne = new Dexie(nom)
    ancienne.version(1).stores({ notes: 'id', moi: 'cle' })
    ancienne.version(2).stores({ projets: 'id, proprietaire, [proprietaire+enAttente]' })
    await ancienne.table('projets').add({ id: 'p1', proprietaire: 'moi', nom: 'Ancien', machine: '', doc: schemaVide('electrique'), modifieLe: 'x', revision: 1, enAttente: 0, supprime: false, conflitAvec: null })
    ancienne.close()
    const nouvelle = new BaseLocale(nom)
    expect(await nouvelle.projets.where('compte').equals('moi').count()).toBe(1)
  })
})

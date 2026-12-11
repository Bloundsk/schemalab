import { describe, expect, it } from 'vitest'
import { gererMembre, type Depot, type ProfilAdmin } from '../supabase/functions/gerer-membre/logique.ts'

const ADMIN = '00000000-0000-0000-0000-00000000000a'
const AUTRE_ADMIN = '00000000-0000-0000-0000-00000000000b'
const PAUL = '00000000-0000-0000-0000-00000000000c'
const LEA = '00000000-0000-0000-0000-00000000000d'

function monde() {
  const profils = new Map<string, ProfilAdmin & { doit_changer_mdp: boolean }>(
    (
      [
        [ADMIN, 'admin', true],
        [AUTRE_ADMIN, 'admin', true],
        [PAUL, 'membre', true],
        [LEA, 'membre', false],
      ] as const
    ).map(([id, role, actif]) => [id, { id, email: `${id.slice(-1)}@x.fr`, role, actif, doit_changer_mdp: false }]),
  )
  const bannis = new Set<string>()
  const mdp = new Map<string, string>()
  const depot: Depot = {
    async profil(id) {
      return profils.get(id) ?? null
    },
    async majProfil(id, champs) {
      Object.assign(profils.get(id)!, champs)
      return true
    },
    async bloquer(id, bloque) {
      if (bloque) bannis.add(id)
      else bannis.delete(id)
      return true
    },
    async changerMotDePasse(id, m) {
      mdp.set(id, m)
      return true
    },
  }
  return { profils, bannis, mdp, depot }
}
const hasard = () => 'Abcd-Efgh-Jkmn'

describe('administration des membres', () => {
  it('refuse sans connexion, ou à un membre, ou à un administrateur désactivé', async () => {
    const m = monde()
    expect((await gererMembre(null, { action: 'desactiver', cible: PAUL }, m.depot, hasard)).statut).toBe(401)
    expect((await gererMembre(PAUL, { action: 'desactiver', cible: LEA }, m.depot, hasard)).statut).toBe(403)
    expect((await gererMembre('00000000-0000-0000-0000-0000000000ff', { action: 'desactiver', cible: LEA }, m.depot, hasard)).statut).toBe(403)
    m.profils.get(AUTRE_ADMIN)!.actif = false
    expect((await gererMembre(AUTRE_ADMIN, { action: 'desactiver', cible: PAUL }, m.depot, hasard)).statut).toBe(403)
    expect(m.profils.get(PAUL)!.actif).toBe(true)
  })
  it('refuse les demandes mal formées', async () => {
    const m = monde()
    for (const entree of [null, {}, { action: 'supprimer', cible: PAUL }, { action: 'desactiver' }, { action: 'desactiver', cible: 'x' }]) {
      expect((await gererMembre(ADMIN, entree, m.depot, hasard)).statut).toBe(400)
    }
    expect((await gererMembre(ADMIN, { action: 'desactiver', cible: '00000000-0000-0000-0000-0000000000ee' }, m.depot, hasard)).statut).toBe(404)
  })
  it('désactive un compte et le empêche de se reconnecter, puis le réactive', async () => {
    const m = monde()
    expect((await gererMembre(ADMIN, { action: 'desactiver', cible: PAUL }, m.depot, hasard)).statut).toBe(200)
    expect(m.profils.get(PAUL)!.actif).toBe(false)
    expect(m.bannis.has(PAUL)).toBe(true)
    expect((await gererMembre(ADMIN, { action: 'reactiver', cible: PAUL }, m.depot, hasard)).statut).toBe(200)
    expect(m.profils.get(PAUL)!.actif).toBe(true)
    expect(m.bannis.has(PAUL)).toBe(false)
  })
  it('un administrateur ne peut agir ni sur lui-même, ni en laissant la maison sans administrateur', async () => {
    const m = monde()
    for (const action of ['desactiver', 'retrograder', 'reinitialiser'])
      expect((await gererMembre(ADMIN, { action, cible: ADMIN }, m.depot, hasard)).statut).toBe(409)
    expect(m.profils.get(ADMIN)).toMatchObject({ role: 'admin', actif: true })
  })
  it('nomme et retire un administrateur', async () => {
    const m = monde()
    await gererMembre(ADMIN, { action: 'promouvoir', cible: PAUL }, m.depot, hasard)
    expect(m.profils.get(PAUL)!.role).toBe('admin')
    // Le nouvel administrateur peut agir à son tour.
    expect((await gererMembre(PAUL, { action: 'retrograder', cible: AUTRE_ADMIN }, m.depot, hasard)).statut).toBe(200)
    expect(m.profils.get(AUTRE_ADMIN)!.role).toBe('membre')
  })
  it('réinitialise un mot de passe : provisoire rendu une fois, changement obligatoire ensuite', async () => {
    const m = monde()
    const r = await gererMembre(ADMIN, { action: 'reinitialiser', cible: PAUL }, m.depot, hasard)
    expect(r).toEqual({ statut: 200, corps: { ok: true, motDePasse: 'Abcd-Efgh-Jkmn' } })
    expect(m.mdp.get(PAUL)).toBe('Abcd-Efgh-Jkmn')
    expect(m.profils.get(PAUL)!.doit_changer_mdp).toBe(true)
  })
  it('annule le blocage si la mise à jour du profil échoue', async () => {
    const m = monde()
    m.depot.majProfil = async () => false
    expect((await gererMembre(ADMIN, { action: 'desactiver', cible: PAUL }, m.depot, hasard)).statut).toBe(500)
    expect(m.bannis.has(PAUL)).toBe(false)
  })
})

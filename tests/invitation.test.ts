import { describe, expect, it, vi } from 'vitest'
import { accepterInvitation, hacher, type Depot } from '../supabase/functions/accepter-invitation/logique.ts'
import { lienInvitation, lireJeton, nouveauJeton } from '../src/lib/jeton.ts'

const demande = { jeton: nouveauJeton(), email: ' Paul@Exemple.fr ', motDePasse: 'motdepasse-solide' }

function depot(modifs: Partial<Depot> = {}): Depot {
  return {
    reserver: vi.fn(async () => ({ id: 'inv1', role: 'membre' as const })),
    liberer: vi.fn(async () => {}),
    creerCompte: vi.fn(async () => ({ id: 'u1' })),
    creerProfil: vi.fn(async () => true),
    supprimerCompte: vi.fn(async () => {}),
    ...modifs,
  }
}

describe('lien d’invitation', () => {
  it('se relit depuis le lien', () => {
    const jeton = nouveauJeton()
    const lien = lienInvitation('https://x.github.io/schemalab/#ancien', jeton)
    expect(lireJeton(new URL(lien).hash)).toBe(jeton)
  })
  it('ignore un fragment quelconque', () => {
    expect(lireJeton('#invitation=abc')).toBeNull()
    expect(lireJeton('')).toBeNull()
  })
})

describe('acceptation', () => {
  it('crée le compte avec le rôle de l’invitation', async () => {
    const d = depot()
    expect((await accepterInvitation(demande, d)).statut).toBe(200)
    expect(d.reserver).toHaveBeenCalledWith(await hacher(demande.jeton))
    expect(d.creerProfil).toHaveBeenCalledWith('u1', 'paul@exemple.fr', 'membre')
  })
  it('ne crée rien sans invitation valide', async () => {
    const d = depot({ reserver: async () => null })
    expect((await accepterInvitation(demande, d)).statut).toBe(403)
    expect(d.creerCompte).not.toHaveBeenCalled()
  })
  it.each([
    null,
    { ...demande, jeton: 'faux' },
    { ...demande, email: 'pas-une-adresse' },
    { ...demande, motDePasse: 'court' },
  ])('refuse une demande incorrecte sans consommer l’invitation', async (entree) => {
    const d = depot()
    expect((await accepterInvitation(entree, d)).statut).toBe(400)
    expect(d.reserver).not.toHaveBeenCalled()
  })
  it('rend l’invitation si l’adresse a déjà un compte', async () => {
    const d = depot({ creerCompte: async () => ({ erreur: 'existe' }) })
    expect((await accepterInvitation(demande, d)).statut).toBe(409)
    expect(d.liberer).toHaveBeenCalledWith('inv1')
  })
  it('annule tout si le profil échoue', async () => {
    const d = depot({ creerProfil: async () => false })
    expect((await accepterInvitation(demande, d)).statut).toBe(500)
    expect(d.supprimerCompte).toHaveBeenCalledWith('u1')
    expect(d.liberer).toHaveBeenCalledWith('inv1')
  })
})

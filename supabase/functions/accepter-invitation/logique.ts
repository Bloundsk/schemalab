// Règles d'acceptation d'une invitation, séparées de Supabase pour pouvoir les tester.

export type Role = 'admin' | 'membre'

export interface Depot {
  /** Marque l'invitation comme utilisée, seulement si elle est valide. Opération atomique. */
  reserver(jetonHash: string): Promise<{ id: string; role: Role } | null>
  liberer(invitationId: string): Promise<void>
  creerCompte(email: string, motDePasse: string): Promise<{ id: string } | { erreur: 'existe' | 'autre' }>
  creerProfil(id: string, email: string, role: Role): Promise<boolean>
  supprimerCompte(id: string): Promise<void>
}

export interface Reponse {
  statut: number
  corps: { ok: true } | { erreur: string }
}

export const LONGUEUR_MIN_MOT_DE_PASSE = 10

export async function hacher(jeton: string): Promise<string> {
  const octets = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(jeton))
  return Array.from(new Uint8Array(octets), (o) => o.toString(16).padStart(2, '0')).join('')
}

const refus = (statut: number, erreur: string): Reponse => ({ statut, corps: { erreur } })

export async function accepterInvitation(entree: unknown, depot: Depot): Promise<Reponse> {
  const { jeton, email, motDePasse } = (entree ?? {}) as Record<string, unknown>
  if (typeof jeton !== 'string' || !/^[0-9a-f]{64}$/.test(jeton)) {
    return refus(400, 'Lien d’invitation incorrect.')
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return refus(400, 'Adresse e-mail incorrecte.')
  }
  if (typeof motDePasse !== 'string' || motDePasse.length < LONGUEUR_MIN_MOT_DE_PASSE || motDePasse.length > 72) {
    return refus(400, `Le mot de passe doit contenir entre ${LONGUEUR_MIN_MOT_DE_PASSE} et 72 caractères.`)
  }
  const adresse = email.trim().toLowerCase()

  const invitation = await depot.reserver(await hacher(jeton))
  if (!invitation) return refus(403, 'Cette invitation est expirée ou déjà utilisée.')

  const compte = await depot.creerCompte(adresse, motDePasse)
  if ('erreur' in compte) {
    await depot.liberer(invitation.id)
    return compte.erreur === 'existe'
      ? refus(409, 'Un compte existe déjà avec cette adresse e-mail.')
      : refus(500, 'Le compte n’a pas pu être créé. Réessayez.')
  }

  if (!(await depot.creerProfil(compte.id, adresse, invitation.role))) {
    await depot.supprimerCompte(compte.id)
    await depot.liberer(invitation.id)
    return refus(500, 'Le compte n’a pas pu être créé. Réessayez.')
  }
  return { statut: 200, corps: { ok: true } }
}

// Règles de l'administration des membres, séparées de Supabase pour pouvoir les tester.

export type Role = 'admin' | 'membre'
export type Action = 'desactiver' | 'reactiver' | 'promouvoir' | 'retrograder' | 'reinitialiser'

export const ACTIONS: readonly Action[] = ['desactiver', 'reactiver', 'promouvoir', 'retrograder', 'reinitialiser']
export const LONGUEUR_MOT_DE_PASSE_PROVISOIRE = 14

export interface ProfilAdmin {
  id: string
  email: string
  role: Role
  actif: boolean
}

export interface Depot {
  profil(id: string): Promise<ProfilAdmin | null>
  /** Change l'état du compte dans la table des membres. */
  majProfil(id: string, champs: Partial<{ actif: boolean; role: Role; doit_changer_mdp: boolean }>): Promise<boolean>
  /** Empêche (ou autorise de nouveau) toute connexion du compte. */
  bloquer(id: string, bloque: boolean): Promise<boolean>
  changerMotDePasse(id: string, motDePasse: string): Promise<boolean>
}

export interface Reponse {
  statut: number
  corps: { ok: true; motDePasse?: string } | { erreur: string }
}

const refus = (statut: number, erreur: string): Reponse => ({ statut, corps: { erreur } })
const identifiant = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * `appelant` est l'identifiant vérifié du compte qui fait la demande (null si le jeton est invalide).
 * `motDePasseProvisoire` fabrique un mot de passe au hasard.
 */
export async function gererMembre(
  appelant: string | null,
  entree: unknown,
  depot: Depot,
  motDePasseProvisoire: () => string,
): Promise<Reponse> {
  if (!appelant) return refus(401, 'Connexion requise.')
  const moi = await depot.profil(appelant)
  if (!moi || !moi.actif || moi.role !== 'admin') return refus(403, 'Réservé aux administrateurs.')

  const { action, cible } = (entree ?? {}) as Record<string, unknown>
  if (typeof action !== 'string' || !(ACTIONS as readonly string[]).includes(action)) return refus(400, 'Action inconnue.')
  if (typeof cible !== 'string' || !identifiant.test(cible)) return refus(400, 'Membre incorrect.')
  // On ne peut pas se couper soi-même : il resterait peut-être plus aucun administrateur.
  if (cible === appelant) return refus(409, 'Vous ne pouvez pas faire cela sur votre propre compte.')

  const membre = await depot.profil(cible)
  if (!membre) return refus(404, 'Membre introuvable.')
  const echec = refus(500, 'L’opération a échoué. Réessayez.')

  switch (action as Action) {
    case 'desactiver': {
      if (!(await depot.bloquer(cible, true))) return echec
      if (!(await depot.majProfil(cible, { actif: false }))) {
        await depot.bloquer(cible, false)
        return echec
      }
      return { statut: 200, corps: { ok: true } }
    }
    case 'reactiver': {
      if (!(await depot.majProfil(cible, { actif: true }))) return echec
      if (!(await depot.bloquer(cible, false))) {
        await depot.majProfil(cible, { actif: false })
        return echec
      }
      return { statut: 200, corps: { ok: true } }
    }
    case 'promouvoir':
    case 'retrograder': {
      const role: Role = action === 'promouvoir' ? 'admin' : 'membre'
      if (membre.role === role) return { statut: 200, corps: { ok: true } }
      return (await depot.majProfil(cible, { role })) ? { statut: 200, corps: { ok: true } } : echec
    }
    case 'reinitialiser': {
      const motDePasse = motDePasseProvisoire()
      if (!(await depot.changerMotDePasse(cible, motDePasse))) return echec
      if (!(await depot.majProfil(cible, { doit_changer_mdp: true }))) return echec
      return { statut: 200, corps: { ok: true, motDePasse } }
    }
  }
}

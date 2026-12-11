import { base } from './db.ts'
import { supabase } from './supabase.ts'

/** Renvoie un message d'erreur, ou null si tout va bien. */
export async function ouvrirSession(email: string, motDePasse: string): Promise<string | null> {
  if (!supabase) return 'L’appli n’est pas encore reliée au serveur.'
  if (!navigator.onLine) return 'La première connexion nécessite le réseau.'
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
  if (error) return 'E-mail ou mot de passe incorrect, ou serveur injoignable.'
  const profil = await supabase.from('profils').select('email, role, actif, niveau, doit_changer_mdp').eq('id', data.user.id).maybeSingle()
  if (profil.error || !profil.data?.actif) {
    await supabase.auth.signOut({ scope: 'local' })
    return 'Ce compte n’est pas actif. Contactez l’administrateur.'
  }
  await base.moi.put({ cle: 'moi', id: data.user.id, email: profil.data.email, role: profil.data.role, niveau: profil.data.niveau, doitChangerMdp: profil.data.doit_changer_mdp })
  return null
}

export async function fermerSession(): Promise<void> {
  await base.moi.delete('moi')
  await supabase?.auth.signOut({ scope: 'local' })
}

/**
 * Reprend les infos du compte (rôle, niveau, compte désactivé…) quand le réseau est là.
 * Renvoie false si le compte est désactivé : il est déconnecté, ses projets restent sur l'appareil mais ne sont plus affichés.
 */
export async function rafraichirProfil(id: string): Promise<boolean> {
  if (!supabase) return true
  const { data, error } = await supabase.from('profils').select('email, role, actif, niveau, doit_changer_mdp').eq('id', id).maybeSingle()
  if (error) return true
  if (!data?.actif) {
    await fermerSession()
    return false
  }
  await base.moi.update('moi', { email: data.email, role: data.role, niveau: data.niveau, doitChangerMdp: data.doit_changer_mdp })
  return true
}

/** Après un mot de passe provisoire : le membre choisit le sien. Renvoie un message d'erreur, ou null. */
export async function changerMotDePasse(nouveau: string): Promise<string | null> {
  if (!supabase || !navigator.onLine) return 'Il faut le réseau pour changer de mot de passe.'
  if (nouveau.length < 10 || nouveau.length > 72) return 'Le mot de passe doit contenir entre 10 et 72 caractères.'
  const { error } = await supabase.auth.updateUser({ password: nouveau })
  if (error) return 'Le mot de passe n’a pas pu être changé. Choisissez-en un autre.'
  const fin = await supabase.rpc('mot_de_passe_change')
  if (fin.error) return 'Le mot de passe est changé, mais le serveur ne l’a pas noté. Réessayez.'
  await base.moi.update('moi', { doitChangerMdp: false })
  return null
}

import { base } from './db.ts'
import { supabase } from './supabase.ts'

/** Renvoie un message d'erreur, ou null si tout va bien. */
export async function ouvrirSession(email: string, motDePasse: string): Promise<string | null> {
  if (!supabase) return 'L’appli n’est pas encore reliée au serveur.'
  if (!navigator.onLine) return 'La première connexion nécessite le réseau.'
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: motDePasse })
  if (error) return 'E-mail ou mot de passe incorrect, ou serveur injoignable.'
  const profil = await supabase.from('profils').select('email, role, actif').eq('id', data.user.id).maybeSingle()
  if (profil.error || !profil.data?.actif) {
    await supabase.auth.signOut({ scope: 'local' })
    return 'Ce compte n’est pas actif. Contactez l’administrateur.'
  }
  await base.moi.put({ cle: 'moi', id: data.user.id, email: profil.data.email, role: profil.data.role })
  return null
}

export async function fermerSession(): Promise<void> {
  await base.moi.delete('moi')
  await supabase?.auth.signOut({ scope: 'local' })
}

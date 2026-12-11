// Tout ce qui parle au serveur pour le partage et l'administration. Demande le réseau.
import { z } from 'zod'
import { base, type Droit } from './db.ts'
import { supabase } from './supabase.ts'

export const MESSAGE_RESEAU = 'Cette action demande le réseau. Réessayez quand vous êtes connecté.'

function client() {
  if (!supabase || !navigator.onLine) throw new Error(MESSAGE_RESEAU)
  return supabase
}

const membre = z.object({ id: z.string(), email: z.string(), actif: z.boolean() })
export type Membre = z.infer<typeof membre>

/** Tous les membres (adresse e-mail seulement). */
export async function annuaire(): Promise<Membre[]> {
  const { data, error } = await client().rpc('annuaire')
  if (error) throw error
  return z.array(membre).parse(data)
}

const partage = z.object({ membre: z.string(), droit: z.enum(['lecture', 'ecriture']) })
export type Partage = z.infer<typeof partage>

export async function partagesDe(projet: string): Promise<Partage[]> {
  const { data, error } = await client().from('partages').select('membre, droit').eq('projet', projet)
  if (error) throw error
  return z.array(partage).parse(data)
}

export async function partager(projet: string, personne: string, droit: Droit): Promise<void> {
  const { error } = await client().from('partages').upsert({ projet, membre: personne, droit }, { onConflict: 'projet,membre' })
  if (error) throw error
}

/** Le propriétaire retire quelqu'un, ou un membre quitte un projet partagé avec lui. */
export async function retirerPartage(projet: string, personne: string): Promise<void> {
  const { error } = await client().from('partages').delete().eq('projet', projet).eq('membre', personne)
  if (error) throw error
}

const ligneHistorique = z.object({
  id: z.number(),
  auteur: z.string().nullable(),
  le: z.string(),
  action: z.enum(['creation', 'modification', 'suppression']),
})
export type LigneHistorique = z.infer<typeof ligneHistorique>

export async function historiqueDe(projet: string): Promise<LigneHistorique[]> {
  const { data, error } = await client().from('historique').select('id, auteur, le, action').eq('projet', projet).order('id', { ascending: false }).limit(50)
  if (error) throw error
  return z.array(ligneHistorique).parse(data)
}

const profil = z.object({
  id: z.string(),
  email: z.string(),
  role: z.enum(['admin', 'membre']),
  actif: z.boolean(),
  cree_le: z.string(),
})
export type MembreAdmin = z.infer<typeof profil>

/** Réservé aux administrateurs (les autres ne reçoivent que leur propre ligne). */
export async function listerMembres(): Promise<MembreAdmin[]> {
  const { data, error } = await client().from('profils').select('id, email, role, actif, cree_le').order('cree_le')
  if (error) throw error
  return z.array(profil).parse(data)
}

export type ActionMembre = 'desactiver' | 'reactiver' | 'promouvoir' | 'retrograder' | 'reinitialiser'

/** Renvoie le mot de passe provisoire pour « reinitialiser », sinon undefined. */
export async function agirSurMembre(action: ActionMembre, cible: string): Promise<string | undefined> {
  const { data, error } = await client().functions.invoke('gerer-membre', { body: { action, cible } })
  if (error) {
    // Le serveur répond par un message en français quand il refuse.
    const reponse = (error as { context?: Response }).context
    const corps = reponse ? ((await reponse.json().catch(() => null)) as { erreur?: string } | null) : null
    throw new Error(corps?.erreur ?? 'L’opération a échoué. Réessayez.')
  }
  return typeof data?.motDePasse === 'string' ? data.motDePasse : undefined
}

/** Nom lisible d'un membre à partir de l'annuaire. */
export const nomDe = (id: string | null, membres: Membre[], moi: string) =>
  id === moi ? 'Vous' : membres.find((m) => m.id === id)?.email ?? 'Un ancien membre'

export async function enregistrerNiveau(niveau: 'decouverte' | 'pro'): Promise<void> {
  await base.moi.update('moi', { niveau })
  if (supabase && navigator.onLine) {
    const { error } = await supabase.rpc('choisir_niveau', { n: niveau })
    if (error) throw error
  }
}

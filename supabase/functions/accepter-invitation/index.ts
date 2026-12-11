// Edge Function : seul endroit où la clé secrète est utilisée.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { accepterInvitation, type Depot } from './logique.ts'

const cles = Deno.env.get('SUPABASE_SECRET_KEYS')
const cleSecrete: string = cles ? JSON.parse(cles)['default'] : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(Deno.env.get('SUPABASE_URL')!, cleSecrete, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const depot: Depot = {
  async reserver(jetonHash) {
    const maintenant = new Date().toISOString()
    const { data, error } = await admin
      .from('invitations')
      .update({ utilise_le: maintenant })
      .eq('jeton_hash', jetonHash)
      .is('utilise_le', null)
      .gt('expire_le', maintenant)
      .select('id, role')
      .maybeSingle()
    if (error) throw error
    return data
  },
  async liberer(id) {
    await admin.from('invitations').update({ utilise_le: null }).eq('id', id)
  },
  async creerCompte(email, motDePasse) {
    const { data, error } = await admin.auth.admin.createUser({ email, password: motDePasse, email_confirm: true })
    if (error || !data.user) return { erreur: error?.code === 'email_exists' ? 'existe' : 'autre' }
    return { id: data.user.id }
  },
  async creerProfil(id, email, role) {
    const { error } = await admin.from('profils').insert({ id, email, role })
    return !error
  },
  async supprimerCompte(id) {
    await admin.auth.admin.deleteUser(id)
  },
}

const entetes = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (requete) => {
  if (requete.method === 'OPTIONS') return new Response(null, { headers: entetes })
  if (requete.method !== 'POST') return Response.json({ erreur: 'Méthode refusée.' }, { status: 405, headers: entetes })
  try {
    const { statut, corps } = await accepterInvitation(await requete.json(), depot)
    return Response.json(corps, { status: statut, headers: entetes })
  } catch (erreur) {
    console.error(erreur)
    return Response.json({ erreur: 'Erreur du serveur. Réessayez.' }, { status: 500, headers: entetes })
  }
})

// Edge Function : administration des membres. La clé secrète n'est utilisée qu'ici.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { gererMembre, LONGUEUR_MOT_DE_PASSE_PROVISOIRE, type Depot } from './logique.ts'

const cles = Deno.env.get('SUPABASE_SECRET_KEYS')
const cleSecrete: string = cles ? JSON.parse(cles)['default'] : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const admin = createClient(Deno.env.get('SUPABASE_URL')!, cleSecrete, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const depot: Depot = {
  async profil(id) {
    const { data } = await admin.from('profils').select('id, email, role, actif').eq('id', id).maybeSingle()
    return data
  },
  async majProfil(id, champs) {
    const { error } = await admin.from('profils').update(champs).eq('id', id)
    return !error
  },
  async bloquer(id, bloque) {
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: bloque ? '876000h' : 'none' })
    return !error
  },
  async changerMotDePasse(id, motDePasse) {
    const { error } = await admin.auth.admin.updateUserById(id, { password: motDePasse })
    return !error
  },
}

// Sans caractères qui se ressemblent (0/O, 1/l/I), par groupes de 4 pour être facile à recopier.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
function motDePasseProvisoire(): string {
  const octets = crypto.getRandomValues(new Uint8Array(LONGUEUR_MOT_DE_PASSE_PROVISOIRE * 4))
  const limite = 256 - (256 % ALPHABET.length) // évite de favoriser certains caractères
  const caracteres: string[] = []
  for (const o of octets) {
    if (o < limite && caracteres.length < LONGUEUR_MOT_DE_PASSE_PROVISOIRE) caracteres.push(ALPHABET[o % ALPHABET.length]!)
  }
  return caracteres.join('').replace(/(.{4})(?=.)/g, '$1-')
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
    const jeton = (requete.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    // Le jeton de connexion est vérifié par le serveur d'authentification, pas simplement lu.
    const { data } = jeton ? await admin.auth.getUser(jeton) : { data: { user: null } }
    const { statut, corps } = await gererMembre(data.user?.id ?? null, await requete.json(), depot, motDePasseProvisoire)
    return Response.json(corps, { status: statut, headers: entetes })
  } catch (erreur) {
    console.error(erreur)
    return Response.json({ erreur: 'Erreur du serveur. Réessayez.' }, { status: 500, headers: entetes })
  }
})

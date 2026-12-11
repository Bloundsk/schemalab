import { liveQuery } from 'dexie'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { base, type Moi, type Note } from '../lib/db.ts'
import { distantSupabase } from '../lib/distant.ts'
import { hacher } from '../../supabase/functions/accepter-invitation/logique.ts'
import { lienInvitation, nouveauJeton } from '../lib/jeton.ts'
import { envoyerAClaude, imageDeTest } from '../lib/partage.ts'
import { fermerSession } from '../lib/session.ts'
import { supabase } from '../lib/supabase.ts'
import { synchroniser } from '../lib/sync.ts'

type Etat = 'à jour' | 'en cours' | 'en attente' | 'hors connexion'

export function Accueil({ moi }: { moi: Moi }) {
  const [notes, setNotes] = useState<Note[]>([])
  const [texte, setTexte] = useState('')
  const [etat, setEtat] = useState<Etat>('en cours')

  useEffect(() => {
    const abonnement = liveQuery(() => base.notes.where('proprietaire').equals(moi.id).sortBy('creeLe')).subscribe(setNotes)
    return () => abonnement.unsubscribe()
  }, [moi.id])

  const lancerSync = useCallback(async () => {
    if (!navigator.onLine || !supabase) return setEtat('hors connexion')
    setEtat('en cours')
    try {
      const { data, error } = await supabase.auth.getSession()
      // Session terminée côté serveur : il faut se reconnecter. Les notes restent sur l'appareil.
      if (!data.session && !error) return void (await fermerSession())
      await synchroniser(base, distantSupabase(supabase), moi.id)
      setEtat('à jour')
    } catch (erreur) {
      console.error(erreur)
      setEtat('en attente')
    }
  }, [moi.id])

  useEffect(() => {
    void lancerSync()
    const relancer = () => void lancerSync()
    const minuterie = setInterval(relancer, 30_000)
    window.addEventListener('online', relancer)
    window.addEventListener('offline', relancer)
    document.addEventListener('visibilitychange', relancer)
    return () => {
      clearInterval(minuterie)
      window.removeEventListener('online', relancer)
      window.removeEventListener('offline', relancer)
      document.removeEventListener('visibilitychange', relancer)
    }
  }, [lancerSync])

  async function ajouter(e: FormEvent) {
    e.preventDefault()
    if (!texte.trim()) return
    await base.notes.add({ id: crypto.randomUUID(), proprietaire: moi.id, texte: texte.trim(), creeLe: new Date().toISOString(), enAttente: 1 })
    setTexte('')
    void lancerSync()
  }

  const nbEnAttente = notes.filter((n) => n.enAttente).length

  return (
    <>
      <section className="carte">
        <h2>Test de synchronisation</h2>
        <p className="aide">
          État : <strong>{etat}</strong>
          {nbEnAttente > 0 && ` — ${nbEnAttente} à envoyer`}
        </p>
        <form className="ligne" onSubmit={ajouter}>
          <input aria-label="Nouvelle note" placeholder="Écrivez une note" maxLength={2000} value={texte} onChange={(e) => setTexte(e.target.value)} />
          <button>Ajouter</button>
        </form>
        <ul>
          {notes.map((n) => (
            <li key={n.id}>
              {n.texte} {n.enAttente ? <em>(en attente)</em> : null}
            </li>
          ))}
        </ul>
      </section>
      <TestPartage />
      {moi.role === 'admin' && <Inviter />}
      <p className="aide">Connecté : {moi.email}</p>
      <button className="discret" onClick={() => void fermerSession()}>Se déconnecter</button>
    </>
  )
}

function TestPartage() {
  const [image, setImage] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  useEffect(() => {
    imageDeTest().then(setImage, () => setMessage('Image de test indisponible.'))
  }, [])
  return (
    <section className="carte">
      <h2>Test d’envoi vers Claude</h2>
      <p className="aide">Rien n’est envoyé automatiquement : c’est vous qui choisissez de partager.</p>
      <button disabled={!image} onClick={() => image && void envoyerAClaude(image).then(setMessage)}>
        Envoyer une image à Claude
      </button>
      {message && <p role="status">{message}</p>}
    </section>
  )
}

function Inviter() {
  const [lien, setLien] = useState('')
  const [message, setMessage] = useState('')

  async function creer() {
    setLien('')
    setMessage('')
    if (!supabase || !navigator.onLine) return setMessage('Il faut le réseau pour créer une invitation.')
    const jeton = nouveauJeton()
    const { error } = await supabase.from('invitations').insert({ jeton_hash: await hacher(jeton), role: 'membre' })
    if (error) return setMessage('L’invitation n’a pas pu être créée.')
    setLien(lienInvitation(location.href, jeton))
  }

  return (
    <section className="carte">
      <h2>Inviter quelqu’un</h2>
      <button onClick={() => void creer()}>Créer un lien d’invitation</button>
      {lien && (
        <>
          <p className="aide">Valable 7 jours, une seule fois. Envoyez-le à une seule personne.</p>
          <input aria-label="Lien d’invitation" readOnly value={lien} onFocus={(e) => e.target.select()} />
          <button onClick={() => void navigator.clipboard.writeText(lien).then(() => setMessage('Lien copié.'))}>Copier le lien</button>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  )
}

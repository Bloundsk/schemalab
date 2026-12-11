import { FunctionsHttpError } from '@supabase/supabase-js'
import { useState, type FormEvent } from 'react'
import { LONGUEUR_MIN_MOT_DE_PASSE } from '../../supabase/functions/accepter-invitation/logique.ts'
import { fermerSession, ouvrirSession } from '../lib/session.ts'
import { supabase } from '../lib/supabase.ts'

export function Invitation({ jeton, terminer }: { jeton: string; terminer: () => void }) {
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function valider(e: FormEvent) {
    e.preventDefault()
    if (motDePasse !== confirmation) return setErreur('Les deux mots de passe sont différents.')
    if (!supabase) return setErreur('L’appli n’est pas encore reliée au serveur.')
    setEnCours(true)
    setErreur('')
    const { error } = await supabase.functions.invoke('accepter-invitation', { body: { jeton, email, motDePasse } })
    if (error) {
      let message = 'Serveur injoignable. Vérifiez le réseau.'
      if (error instanceof FunctionsHttpError) {
        message = (await error.context.json().catch(() => null))?.erreur ?? message
      }
      setErreur(message)
      setEnCours(false)
      return
    }
    await fermerSession()
    const echec = await ouvrirSession(email, motDePasse)
    setEnCours(false)
    if (echec) setErreur(echec)
    else terminer()
  }

  return (
    <form className="carte" onSubmit={valider}>
      <h2>Bienvenue ! Créez votre compte</h2>
      <label>
        Votre adresse e-mail
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Choisissez un mot de passe ({LONGUEUR_MIN_MOT_DE_PASSE} caractères minimum)
        <input type="password" autoComplete="new-password" required minLength={LONGUEUR_MIN_MOT_DE_PASSE} value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
      </label>
      <label>
        Retapez le mot de passe
        <input type="password" autoComplete="new-password" required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
      </label>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <button disabled={enCours}>Créer mon compte</button>
      <button type="button" className="discret" onClick={terminer}>J’ai déjà un compte</button>
    </form>
  )
}

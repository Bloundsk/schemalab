import { useState, type FormEvent } from 'react'
import { ouvrirEcran } from '../lib/route.ts'
import { ouvrirSession } from '../lib/session.ts'

export function Connexion() {
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function valider(e: FormEvent) {
    e.preventDefault()
    setEnCours(true)
    setErreur((await ouvrirSession(email, motDePasse)) ?? '')
    setEnCours(false)
  }

  return (
    <form className="carte" onSubmit={valider}>
      <h2>Connexion</h2>
      <label>
        Adresse e-mail
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Mot de passe
        <input type="password" autoComplete="current-password" required value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
      </label>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <button disabled={enCours}>Se connecter</button>
      <p className="aide">Pas de compte ? Demandez un lien d’invitation à l’administrateur.</p>
      <button type="button" className="discret" onClick={() => ouvrirEcran('guide')}>Guide d’installation</button>
    </form>
  )
}

import { useState, type FormEvent } from 'react'
import { BandeauMiseAJour } from '../BandeauMiseAJour.tsx'
import { changerMotDePasse, fermerSession } from '../lib/session.ts'

/** Affiché tant que le membre utilise un mot de passe provisoire donné par l'administrateur. */
export function NouveauMotDePasse() {
  const [un, setUn] = useState('')
  const [deux, setDeux] = useState('')
  const [erreur, setErreur] = useState('')
  const [enCours, setEnCours] = useState(false)

  async function valider(e: FormEvent) {
    e.preventDefault()
    if (un !== deux) return setErreur('Les deux mots de passe ne sont pas identiques.')
    setEnCours(true)
    setErreur((await changerMotDePasse(un)) ?? '')
    setEnCours(false)
  }

  return (
    <>
      <BandeauMiseAJour />
      <main>
        <h1>SchémaLab</h1>
        <form className="carte" onSubmit={(e) => void valider(e)}>
          <h2>Choisissez votre mot de passe</h2>
          <p className="aide">Vous utilisez un mot de passe provisoire. Choisissez le vôtre (10 caractères au moins) pour continuer.</p>
          <label>
            Nouveau mot de passe
            <input type="password" autoComplete="new-password" required minLength={10} maxLength={72} value={un} onChange={(e) => setUn(e.target.value)} />
          </label>
          <label>
            Encore une fois
            <input type="password" autoComplete="new-password" required minLength={10} maxLength={72} value={deux} onChange={(e) => setDeux(e.target.value)} />
          </label>
          {erreur && <p className="erreur" role="alert">{erreur}</p>}
          <button disabled={enCours}>Enregistrer</button>
          <button type="button" className="discret" onClick={() => void fermerSession()}>Se déconnecter</button>
        </form>
      </main>
    </>
  )
}

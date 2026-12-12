// Réglages : niveau, thème, taille du texte, voix. Le thème, le texte et la voix restent sur l'appareil.
import { useState } from 'react'
import type { Moi } from '../lib/db.ts'
import { enregistrerNiveau } from '../lib/partage.ts'
import { choisirTexte, choisirTheme, lireTexte, lireTheme, type Texte, type Theme } from '../lib/reglages.ts'
import { quitterEcran, ouvrirEcran } from '../lib/route.ts'
import { choisirVoix, voixChoisie, voixDisponible } from '../lib/voix.ts'

export default function Reglages({ moi }: { moi: Moi }) {
  const [erreur, setErreur] = useState('')
  const [theme, setTheme] = useState<Theme>(lireTheme)
  const [texte, setTexte] = useState<Texte>(lireTexte)
  const [voix, setVoix] = useState(voixChoisie)
  const niveau = moi.niveau ?? 'decouverte'

  async function choisir(n: 'decouverte' | 'pro') {
    setErreur('')
    try {
      await enregistrerNiveau(n)
    } catch {
      setErreur('Le niveau est noté sur cet appareil ; il sera envoyé au serveur plus tard.')
    }
  }

  return (
    <main>
      <div className="ligne entre">
        <h1>Réglages</h1>
        <button className="discret" onClick={quitterEcran}>← Retour</button>
      </div>

      <fieldset className="carte niveau">
        <legend>Mon niveau</legend>
        <label className="case">
          <input type="radio" name="niveau" checked={niveau === 'decouverte'} onChange={() => void choisir('decouverte')} />
          <span>Découverte : explications simples, et une personne habilitée pour toute intervention</span>
        </label>
        <label className="case">
          <input type="radio" name="niveau" checked={niveau === 'pro'} onChange={() => void choisir('pro')} />
          <span>Pro : vocabulaire de métier, tests guidés et rapports d’intervention</span>
        </label>
        {erreur && <p className="aide">{erreur}</p>}
      </fieldset>

      <fieldset className="carte niveau">
        <legend>Thème</legend>
        {([['auto', 'Automatique (comme l’appareil)'], ['clair', 'Clair'], ['sombre', 'Sombre']] as const).map(([valeur, nom]) => (
          <label key={valeur} className="case">
            <input type="radio" name="theme" checked={theme === valeur} onChange={() => { choisirTheme(valeur); setTheme(valeur) }} />
            <span>{nom}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="carte niveau">
        <legend>Taille du texte et des boutons</legend>
        {([['normal', 'Normale'], ['grand', 'Grande (utile avec des gants)']] as const).map(([valeur, nom]) => (
          <label key={valeur} className="case">
            <input type="radio" name="texte" checked={texte === valeur} onChange={() => { choisirTexte(valeur); setTexte(valeur) }} />
            <span>{nom}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="carte niveau">
        <legend>Voix de la visite guidée</legend>
        <label className="case">
          <input type="checkbox" checked={voix} onChange={(e) => { choisirVoix(e.target.checked); setVoix(e.target.checked) }} />
          <span>Lire la visite guidée à voix haute</span>
        </label>
        {!voixDisponible() && <p className="aide">Cet appareil n’a pas de voix de synthèse : le texte reste affiché.</p>}
      </fieldset>

      <section className="carte">
        <h2>Aide</h2>
        <div className="ligne">
          <button className="discret" onClick={() => ouvrirEcran('aide')}>Ouvrir l’aide</button>
          <button className="discret" onClick={() => ouvrirEcran('guide')}>Guide d’installation</button>
        </div>
      </section>
    </main>
  )
}

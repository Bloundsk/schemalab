import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { BandeauMiseAJour } from './BandeauMiseAJour.tsx'
import { Accueil } from './ecrans/Accueil.tsx'
import { Connexion } from './ecrans/Connexion.tsx'
import { Invitation } from './ecrans/Invitation.tsx'
import { base, type Moi } from './lib/db.ts'
import { lireJeton } from './lib/jeton.ts'
import { supabase } from './lib/supabase.ts'

export function App() {
  const [moi, setMoi] = useState<Moi | null | undefined>(undefined)
  const [jeton, setJeton] = useState(() => lireJeton(location.hash))

  useEffect(() => {
    const abonnement = liveQuery(async () => (await base.moi.get('moi')) ?? null).subscribe(setMoi)
    const lire = () => setJeton(lireJeton(location.hash))
    window.addEventListener('hashchange', lire)
    return () => {
      abonnement.unsubscribe()
      window.removeEventListener('hashchange', lire)
    }
  }, [])

  function oublierInvitation() {
    history.replaceState(null, '', location.pathname)
    setJeton(null)
  }

  return (
    <>
      <BandeauMiseAJour />
      <main>
        <h1>SchémaLab</h1>
        {!supabase && <p className="erreur">Version d’essai : le serveur n’est pas encore configuré.</p>}
        {jeton ? (
          <Invitation jeton={jeton} terminer={oublierInvitation} />
        ) : moi === undefined ? (
          <p>Chargement…</p>
        ) : moi ? (
          <Accueil moi={moi} />
        ) : (
          <Connexion />
        )}
        <footer className="aide">Version du {__VERSION__}</footer>
      </main>
    </>
  )
}

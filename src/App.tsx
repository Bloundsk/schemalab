import { liveQuery } from 'dexie'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BandeauMiseAJour } from './BandeauMiseAJour.tsx'
import { Connexion } from './ecrans/Connexion.tsx'
import { Marque } from './ecrans/EnTete.tsx'
import { Espace } from './ecrans/Espace.tsx'
import { Invitation } from './ecrans/Invitation.tsx'
import { NouveauMotDePasse } from './ecrans/NouveauMotDePasse.tsx'
import { base, type Moi } from './lib/db.ts'
import { lireJeton } from './lib/jeton.ts'
import { lireEcran } from './lib/route.ts'
import { supabase } from './lib/supabase.ts'

const Guide = lazy(() => import('./ecrans/Guide.tsx'))
const Aide = lazy(() => import('./ecrans/Aide.tsx'))

export function App() {
  const [moi, setMoi] = useState<Moi | null | undefined>(undefined)
  const [jeton, setJeton] = useState(() => lireJeton(location.hash))
  const [ecran, setEcran] = useState(lireEcran)

  useEffect(() => {
    const abonnement = liveQuery(async () => (await base.moi.get('moi')) ?? null).subscribe(setMoi)
    const lire = () => {
      setJeton(lireJeton(location.hash))
      setEcran(lireEcran())
    }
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

  if (moi?.doitChangerMdp && !jeton) return <NouveauMotDePasse />
  if (moi && !jeton) return <Espace key={moi.id} moi={moi} />
  // Sans compte, on peut quand même lire le guide d'installation et l'aide.
  if (!jeton && (ecran === 'guide' || ecran === 'aide'))
    return (
      <Suspense fallback={<main><p>Chargement…</p></main>}>
        {ecran === 'guide' ? <Guide /> : <Aide />}
      </Suspense>
    )

  return (
    <>
      <BandeauMiseAJour />
      <main className="acces">
        <Marque sous={jeton ? 'SchémaLab — créez votre accès' : 'SchémaLab — connectez-vous pour continuer'} />
        {!supabase && <p className="erreur">Version d’essai : le serveur n’est pas encore configuré.</p>}
        {jeton ? <Invitation jeton={jeton} terminer={oublierInvitation} /> : moi === undefined ? <p>Chargement…</p> : <Connexion />}
        <footer className="aide">Version du {__VERSION__}</footer>
      </main>
    </>
  )
}

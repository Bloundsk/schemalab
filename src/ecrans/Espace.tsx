// Tout ce qu'on voit une fois connecté : la liste des projets, ou un schéma ouvert.
import { liveQuery } from 'dexie'
import { lazy, Suspense, useEffect, useState } from 'react'
import { BandeauMiseAJour } from '../BandeauMiseAJour.tsx'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { lireEcran, lireImport, lireRoute } from '../lib/route.ts'
import { useSynchro } from '../lib/useSynchro.ts'
import { Bibliotheque } from './Bibliotheque.tsx'

// Écrans moins courants : chargés seulement quand on les ouvre.
const Editeur = lazy(() => import('../editeur/Editeur.tsx').then((m) => ({ default: m.Editeur })))
const Import = lazy(() => import('./Import.tsx').then((m) => ({ default: m.Import })))
const Aide = lazy(() => import('./Aide.tsx'))
const Reglages = lazy(() => import('./Reglages.tsx'))
const Guide = lazy(() => import('./Guide.tsx'))

export function Espace({ moi }: { moi: Moi }) {
  const etat = useSynchro(moi.id)
  const [projets, setProjets] = useState<Projet[]>()
  const [ouvert, setOuvert] = useState(lireRoute)
  const [enImport, setEnImport] = useState(lireImport)
  const [ecran, setEcran] = useState(lireEcran)

  useEffect(() => {
    const abonnement = liveQuery(() => base.projets.where('compte').equals(moi.id).toArray()).subscribe((liste) =>
      setProjets(liste.filter((p) => !p.supprime)),
    )
    const lire = () => {
      setOuvert(lireRoute())
      setEnImport(lireImport())
      setEcran(lireEcran())
    }
    window.addEventListener('hashchange', lire)
    return () => {
      abonnement.unsubscribe()
      window.removeEventListener('hashchange', lire)
    }
  }, [moi.id])

  const projet = projets?.find((p) => p.id === ouvert)

  if (ecran) {
    return (
      <>
        <BandeauMiseAJour />
        <Suspense fallback={<main><p>Chargement…</p></main>}>
          {ecran === 'aide' ? <Aide /> : ecran === 'guide' ? <Guide /> : <Reglages moi={moi} />}
        </Suspense>
      </>
    )
  }

  if (projet && projets) {
    return (
      <div className="plein">
        <BandeauMiseAJour />
        {/* Une version reçue d'un autre appareil recharge l'éditeur. */}
        <Suspense fallback={<main><p role="status">Chargement de l’éditeur…</p></main>}>
          <Editeur key={`${projet.id}:${projet.recuLe ?? ''}`} projet={projet} projets={projets} etat={etat} moi={moi} />
        </Suspense>
      </div>
    )
  }

  if (enImport) {
    return (
      <>
        <BandeauMiseAJour />
        <main>
          <Suspense fallback={<p>Chargement…</p>}>
            <Import moi={moi} />
          </Suspense>
        </main>
      </>
    )
  }

  return (
    <>
      <BandeauMiseAJour />
      <main>
        <h1>SchémaLab</h1>
        {projets ? <Bibliotheque moi={moi} projets={projets} etat={etat} /> : <p>Chargement…</p>}
        <footer className="aide">Version du {__VERSION__}</footer>
      </main>
    </>
  )
}

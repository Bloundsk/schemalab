// Tout ce qu'on voit une fois connecté : la liste des projets, ou un schéma ouvert.
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { BandeauMiseAJour } from '../BandeauMiseAJour.tsx'
import { Editeur } from '../editeur/Editeur.tsx'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { lireImport, lireRoute } from '../lib/route.ts'
import { useSynchro } from '../lib/useSynchro.ts'
import { Bibliotheque } from './Bibliotheque.tsx'
import { Import } from './Import.tsx'

export function Espace({ moi }: { moi: Moi }) {
  const etat = useSynchro(moi.id)
  const [projets, setProjets] = useState<Projet[]>()
  const [ouvert, setOuvert] = useState(lireRoute)
  const [enImport, setEnImport] = useState(lireImport)

  useEffect(() => {
    const abonnement = liveQuery(() => base.projets.where('compte').equals(moi.id).toArray()).subscribe((liste) =>
      setProjets(liste.filter((p) => !p.supprime)),
    )
    const lire = () => {
      setOuvert(lireRoute())
      setEnImport(lireImport())
    }
    window.addEventListener('hashchange', lire)
    return () => {
      abonnement.unsubscribe()
      window.removeEventListener('hashchange', lire)
    }
  }, [moi.id])

  const projet = projets?.find((p) => p.id === ouvert)

  if (projet && projets) {
    return (
      <div className="plein">
        <BandeauMiseAJour />
        {/* Une version reçue d'un autre appareil recharge l'éditeur. */}
        <Editeur key={`${projet.id}:${projet.recuLe ?? ''}`} projet={projet} projets={projets} etat={etat} moi={moi} />
      </div>
    )
  }

  if (enImport) {
    return (
      <>
        <BandeauMiseAJour />
        <main>
          <Import moi={moi} />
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

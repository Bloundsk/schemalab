import { useEffect, useState } from 'react'
import type { Moi, Projet } from '../lib/db.ts'
import { annuaire, historiqueDe, nomDe, type LigneHistorique, type Membre } from '../lib/partage.ts'

const ACTIONS = { creation: 'a créé le projet', modification: 'a modifié le projet', suppression: 'a supprimé le projet' } as const

const quand = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

/** Qui a modifié quoi, et quand. */
export function Historique({ projet, moi, fermer }: { projet: Projet; moi: Moi; fermer: () => void }) {
  const [lignes, setLignes] = useState<LigneHistorique[]>()
  const [membres, setMembres] = useState<Membre[]>([])
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    Promise.all([historiqueDe(projet.id), annuaire()])
      .then(([h, m]) => {
        setLignes(h)
        setMembres(m)
      })
      .catch((e) => setErreur(e instanceof Error ? e.message : 'Historique indisponible.'))
  }, [projet.id])

  return (
    <section className="carte" aria-label={`Historique de ${projet.nom}`}>
      <h3>Historique de « {projet.nom} »</h3>
      {erreur && <p className="aide">{erreur}</p>}
      {!lignes && !erreur && <p className="aide">Chargement…</p>}
      {lignes?.length === 0 && <p className="aide">Rien à afficher : le projet n’a pas encore été envoyé au serveur.</p>}
      <ul className="historique">
        {lignes?.map((l) => (
          <li key={l.id}>
            <strong>{nomDe(l.auteur, membres, moi.id)}</strong> {ACTIONS[l.action]} <span className="aide">· {quand(l.le)}</span>
          </li>
        ))}
      </ul>
      <p className="aide">Les modifications faites à moins de 10 minutes d’intervalle par la même personne sont regroupées.</p>
      <button className="discret" onClick={fermer}>Fermer</button>
    </section>
  )
}

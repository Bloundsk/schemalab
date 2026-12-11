import { useCallback, useEffect, useState } from 'react'
import type { Droit, Moi, Projet } from '../lib/db.ts'
import { annuaire, nomDe, partager, partagesDe, retirerPartage, type Membre, type Partage } from '../lib/partage.ts'

const NOMS_DROITS: Record<Droit, string> = { lecture: 'Lecture seule', ecriture: 'Peut modifier' }

/** Réservé au propriétaire : avec qui partager ce projet, et avec quel droit. */
export function Partager({ projet, moi, fermer }: { projet: Projet; moi: Moi; fermer: () => void }) {
  const [membres, setMembres] = useState<Membre[]>()
  const [partages, setPartages] = useState<Partage[]>([])
  const [choix, setChoix] = useState('')
  const [droit, setDroit] = useState<Droit>('lecture')
  const [message, setMessage] = useState('')

  const charger = useCallback(async () => {
    try {
      const [m, p] = await Promise.all([annuaire(), partagesDe(projet.id)])
      setMembres(m)
      setPartages(p)
      setMessage('')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Impossible de charger le partage.')
    }
  }, [projet.id])

  useEffect(() => {
    void charger()
  }, [charger])

  async function agir(action: () => Promise<void>, fait?: string) {
    try {
      await action()
      await charger()
      if (fait) setMessage(fait)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Le partage a échoué.')
    }
  }

  const dejaPartages = new Set(partages.map((p) => p.membre))
  const possibles = (membres ?? []).filter((m) => m.actif && m.id !== moi.id && !dejaPartages.has(m.id))

  return (
    <section className="carte partage" aria-label={`Partage de ${projet.nom}`}>
      <h3>Partager « {projet.nom} »</h3>
      {!membres ? (
        <p className="aide">{message || 'Chargement…'}</p>
      ) : (
        <>
          <p className="aide">Le projet reste privé tant que vous ne le partagez pas. Retirer l’accès le fait disparaître chez la personne, avec une copie si elle l’avait modifié.</p>
          {partages.length === 0 && <p className="aide">Partagé avec personne.</p>}
          {partages.map((p) => (
            <div key={p.membre} className="ligne">
              <span>{nomDe(p.membre, membres, moi.id)}</span>
              <select aria-label={`Droit de ${nomDe(p.membre, membres, moi.id)}`} value={p.droit} onChange={(e) => void agir(() => partager(projet.id, p.membre, e.target.value as Droit))}>
                {(Object.keys(NOMS_DROITS) as Droit[]).map((d) => (
                  <option key={d} value={d}>{NOMS_DROITS[d]}</option>
                ))}
              </select>
              <button className="discret danger" onClick={() => void agir(() => retirerPartage(projet.id, p.membre), 'Accès retiré.')}>Retirer</button>
            </div>
          ))}
          {possibles.length > 0 ? (
            <form
              className="ligne"
              onSubmit={(e) => {
                e.preventDefault()
                if (choix) void agir(() => partager(projet.id, choix, droit), 'Projet partagé.').then(() => setChoix(''))
              }}
            >
              <select aria-label="Membre" value={choix} onChange={(e) => setChoix(e.target.value)}>
                <option value="">Choisir un membre…</option>
                {possibles.map((m) => (
                  <option key={m.id} value={m.id}>{m.email}</option>
                ))}
              </select>
              <select aria-label="Droit à donner" value={droit} onChange={(e) => setDroit(e.target.value as Droit)}>
                {(Object.keys(NOMS_DROITS) as Droit[]).map((d) => (
                  <option key={d} value={d}>{NOMS_DROITS[d]}</option>
                ))}
              </select>
              <button disabled={!choix}>Partager</button>
            </form>
          ) : (
            <p className="aide">Aucun autre membre avec qui partager pour l’instant.</p>
          )}
        </>
      )}
      {message && membres && <p role="status">{message}</p>}
      <button className="discret" onClick={fermer}>Fermer</button>
    </section>
  )
}

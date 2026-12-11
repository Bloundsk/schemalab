import { useCallback, useEffect, useState } from 'react'
import type { Moi } from '../lib/db.ts'
import { agirSurMembre, listerMembres, type ActionMembre, type MembreAdmin } from '../lib/partage.ts'

const jour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR')

/** Réservé à l'administrateur : voir les membres, les désactiver, nommer un administrateur, réinitialiser un mot de passe. */
export function Membres({ moi }: { moi: Moi }) {
  const [membres, setMembres] = useState<MembreAdmin[]>()
  const [message, setMessage] = useState('')
  const [provisoire, setProvisoire] = useState<{ email: string; motDePasse: string }>()
  const [ouvert, setOuvert] = useState(false)

  const charger = useCallback(async () => {
    try {
      setMembres(await listerMembres())
      setMessage('')
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Liste indisponible.')
    }
  }, [])

  useEffect(() => {
    if (ouvert) void charger()
  }, [ouvert, charger])

  async function agir(m: MembreAdmin, action: ActionMembre, question?: string) {
    if (question && !confirm(question)) return
    try {
      const motDePasse = await agirSurMembre(action, m.id)
      setProvisoire(motDePasse ? { email: m.email, motDePasse } : undefined)
      await charger()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'L’opération a échoué.')
    }
  }

  return (
    <section className="carte">
      <h2>Membres</h2>
      {!ouvert ? (
        <button onClick={() => setOuvert(true)}>Voir les membres</button>
      ) : (
        <>
          {message && <p role="alert" className="erreur">{message}</p>}
          {!membres && !message && <p className="aide">Chargement…</p>}
          {membres?.map((m) => (
            <div key={m.id} className="membre">
              <div>
                <strong>{m.email}</strong>
                <span className="aide">
                  {' '}· {m.role === 'admin' ? 'administrateur' : 'membre'} · depuis le {jour(m.cree_le)} · {m.actif ? 'actif' : 'désactivé'}
                  {m.id === moi.id ? ' · c’est vous' : ''}
                </span>
              </div>
              {m.id !== moi.id && (
                <div className="actions">
                  {m.actif ? (
                    <button className="discret danger" onClick={() => void agir(m, 'desactiver', `Désactiver ${m.email} ? Cette personne ne pourra plus se connecter ni voir de projet.`)}>Désactiver</button>
                  ) : (
                    <button className="discret" onClick={() => void agir(m, 'reactiver')}>Réactiver</button>
                  )}
                  {m.role === 'membre' ? (
                    <button className="discret" onClick={() => void agir(m, 'promouvoir', `Nommer ${m.email} administrateur ? Cette personne pourra tout gérer, comme vous.`)}>Nommer administrateur</button>
                  ) : (
                    <button className="discret" onClick={() => void agir(m, 'retrograder', `Retirer le rôle d’administrateur à ${m.email} ?`)}>Retirer administrateur</button>
                  )}
                  <button className="discret" onClick={() => void agir(m, 'reinitialiser', `Réinitialiser le mot de passe de ${m.email} ? L’ancien mot de passe ne marchera plus.`)}>Nouveau mot de passe</button>
                </div>
              )}
            </div>
          ))}
          {provisoire && (
            <div className="alerte" role="status">
              <p>
                Mot de passe provisoire pour <strong>{provisoire.email}</strong> — il ne sera plus affiché :
              </p>
              <input aria-label="Mot de passe provisoire" readOnly value={provisoire.motDePasse} onFocus={(e) => e.target.select()} />
              <button onClick={() => void navigator.clipboard.writeText(provisoire.motDePasse)}>Copier</button>
              <p className="aide">Transmettez-le à la personne de vive voix ou par un message privé. Elle devra en choisir un autre à sa première connexion.</p>
            </div>
          )}
          <button className="discret" onClick={() => void charger()}>Actualiser</button>
        </>
      )}
    </section>
  )
}

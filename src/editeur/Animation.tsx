// Éléments d'écran du mode Animer : mention de sécurité, commandes, fiche d'un composant, journal et visite guidée.
import { useReactFlow } from '@xyflow/react'
import { useEffect, useMemo, useState } from 'react'
import { choisirVoix, lire, arreter, voixChoisie, voixDisponible } from '../lib/voix.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { trouverSymbole } from '../symboles/index.ts'
import { explicationDe } from '../simulation/explications.ts'
import { interaction, MENTION, nomDe, type Sim } from '../simulation/index.ts'
import { creerVisite } from '../simulation/visite.ts'
import { mesures } from './mesures.ts'

/** Mention obligatoire, toujours visible pendant l'animation. */
export function Mention({ automate }: { automate?: boolean }) {
  return (
    <p className="mention" role="note">
      {MENTION}
      {automate ? (
        <small>Un arrêt d’urgence ou une sécurité se câble toujours en dehors du programme : on ne le contourne, ne le force et ne le shunte jamais.</small>
      ) : (
        <small>Fils rouges : + ou pression · bleus : 0 V ou retour · orange : alternatif. Les billes montrent le sens de circulation.</small>
      )}
    </p>
  )
}

interface CommandesProps {
  sim: Sim
  lecture: boolean
  surLecture: (actif: boolean) => void
  evenementSuivant: () => void
  remettre: () => void
  visiteOuverte: boolean
  surVisite?: () => void
  /** Présent si un programme d'automate tourne : avance le temps d'une seconde. */
  avancerTemps?: () => void
}

export function Commandes({ sim, lecture, surLecture, evenementSuivant, remettre, visiteOuverte, surVisite, avancerTemps }: CommandesProps) {
  return (
    <>
      <div className="commandes ligne">
        <button className="discret" aria-pressed={!lecture} onClick={() => surLecture(!lecture)}>{lecture ? 'Pause' : 'Lecture'}</button>
        <button className="discret" disabled={sim.prochain === null} onClick={evenementSuivant} title={sim.automate ? 'Exécute un seul cycle d’automate' : 'Saute jusqu’à la prochaine temporisation ou la fin de course d’un vérin'}>{sim.automate ? 'Un cycle' : 'Étape suivante'}</button>
        {avancerTemps && <button className="discret" onClick={avancerTemps} title="Fait tourner l’automate pendant une seconde">+ 1 s</button>}
        <button className="discret" onClick={remettre}>Remettre à zéro</button>
        {surVisite && <button className="discret" aria-pressed={visiteOuverte} onClick={surVisite}>Visite guidée</button>}
      </div>
      {sim.alertes.map((a) => (
        <p key={a} className="alerte" role="alert">{a}</p>
      ))}
    </>
  )
}

interface FicheProps {
  doc: SchemaDoc
  sim: Sim
  id: string
  agir: (id: string, phase: 'bas' | 'haut') => void
  fermer: () => void
}

/** Fiche d'un composant touché pendant l'animation : rôle, état, et quoi faire. */
export function FicheAnimation({ doc, sim, id, agir, fermer }: FicheProps) {
  const c = doc.composants.find((x) => x.id === id)
  if (!c) return null
  const nom = trouverSymbole(c.type)?.nom ?? c.type
  const regle = interaction(c)
  const e = explicationDe(c.type)
  const etat = sim.composants[id]
  return (
    <section className="visite-carte" aria-label={`Fiche de ${nomDe(c)}`}>
      <div className="ligne entre">
        <h3>{nom}{c.repere ? ` ${c.repere}` : ''}</h3>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
      <p>{e.analogie} {e.role}</p>
      {etat?.texte && <p><strong>État : {etat.texte}</strong></p>}
      {regle && (
        <p className="aide">
          {regle.genre === 'bouton' ? 'Touchez et maintenez le symbole pour appuyer.' : `Touchez le symbole : ${regle.invite.toLowerCase()}.`}
        </p>
      )}
      {regle && regle.genre !== 'bouton' && <button className="discret" onClick={() => agir(id, 'haut')}>{regle.invite}</button>}
      {voixDisponible() && <button className="discret" onClick={() => lire(`${nom}. ${e.analogie} ${e.role}`)}>Écouter</button>}
    </section>
  )
}

export function Journal({ journal }: { journal: string[] }) {
  return (
    <details>
      <summary>{journal[0] ?? 'Rien ne s’est encore passé : touchez un élément entouré en orange.'}</summary>
      <ul className="journal" aria-live="polite">
        {journal.map((p, i) => (
          <li key={`${i}-${p}`}>{p}</li>
        ))}
      </ul>
    </details>
  )
}

interface VisiteProps {
  doc: SchemaDoc
  etapeCourante: (composant: string | null) => void
  fermer: () => void
}

/** Visite guidée : parcours de la source aux récepteurs, avec lecture à voix haute facultative. */
export function Visite({ doc, etapeCourante, fermer }: VisiteProps) {
  const etapes = useMemo(() => creerVisite(doc), [doc])
  const [i, setI] = useState(0)
  const [voix, setVoix] = useState(voixChoisie)
  const { setCenter, getZoom } = useReactFlow()
  const etape = etapes[i]!

  useEffect(() => {
    etapeCourante(etape.composant)
    const c = etape.composant ? doc.composants.find((x) => x.id === etape.composant) : null
    if (c) {
      const { l, h } = mesures(c)
      void setCenter(c.x + l / 2, c.y + h / 2, { zoom: Math.max(getZoom(), 0.9), duration: 400 })
    }
    if (voix) lire(etape.texte)
    else arreter()
    // La lecture ne doit repartir que si l'étape ou le réglage de voix change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, voix])

  useEffect(
    () => () => {
      arreter()
      etapeCourante(null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  return (
    <section className="visite-carte" aria-label="Visite guidée">
      <div className="ligne entre">
        <span className="rang">Étape {i + 1} sur {etapes.length}</span>
        <button className="discret" onClick={fermer}>Quitter la visite</button>
      </div>
      <h3>{etape.titre}</h3>
      <p>{etape.texte}</p>
      <div className="ligne">
        <button className="discret" disabled={i === 0} onClick={() => setI(i - 1)}>Précédent</button>
        <button onClick={() => (i === etapes.length - 1 ? fermer() : setI(i + 1))}>{i === etapes.length - 1 ? 'Terminer' : 'Suivant'}</button>
        {voixDisponible() && <button className="discret" onClick={() => lire(etape.texte)}>Relire</button>}
      </div>
      {voixDisponible() ? (
        <label className="ligne">
          <input
            type="checkbox"
            style={{ width: 'auto' }}
            checked={voix}
            onChange={(e) => {
              choisirVoix(e.target.checked)
              setVoix(e.target.checked)
            }}
          />
          Lire à voix haute
        </label>
      ) : (
        <p className="aide">Lecture à voix haute indisponible sur cet appareil : le texte reste affiché.</p>
      )}
    </section>
  )
}

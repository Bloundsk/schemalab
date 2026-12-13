// Écran d'animation façon pupitre : gros boutons de commande, état des appareils, journal et explications.
import type { PointerEvent, KeyboardEvent } from 'react'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import type { Sim } from '../simulation/index.ts'
import { cartes, commandes, etatGeneral, type Commande } from '../simulation/tableau.ts'
import type { Phase } from './Noeud.tsx'

export function Pupitre({ doc, sim, agir }: { doc: SchemaDoc; sim: Sim; agir: (id: string, phase: Phase) => void }) {
  const etat = etatGeneral(doc, sim)
  return (
    <div className="pupitre" role="group" aria-label="Pupitre de commande">
      <span className={`pastille-etat ${etat.ton}`} role="status" aria-label="État général">{etat.texte}</span>
      {commandes(doc, sim).map((c) => (
        <button key={c.id} className={`commande ${c.couleur} ${c.actif ? 'enclenche' : ''}`} aria-pressed={c.actif} {...gestes(c, agir)}>
          {c.libelle}
        </button>
      ))}
    </div>
  )
}

/** Un bouton poussoir agit tant qu'on appuie (doigt, souris ou clavier) ; les autres changent au clic. */
function gestes(c: Commande, agir: (id: string, phase: Phase) => void) {
  if (!c.maintenu) return { onClick: () => agir(c.id, 'haut') }
  const touche = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter'
  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture?.(e.pointerId)
      agir(c.id, 'bas')
    },
    onPointerUp: () => agir(c.id, 'haut'),
    onPointerCancel: () => agir(c.id, 'annule'),
    onKeyDown: (e: KeyboardEvent) => {
      if (touche(e) && !e.repeat) agir(c.id, 'bas')
    },
    onKeyUp: (e: KeyboardEvent) => {
      if (touche(e)) agir(c.id, 'haut')
    },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  }
}

interface TableauProps {
  doc: SchemaDoc
  sim: Sim
  journal: string[]
  choisir: (id: string) => void
}

export function Tableau({ doc, sim, journal, choisir }: TableauProps) {
  return (
    <aside className="tableau" aria-label="Tableau de bord">
      <section className="bloc" aria-label="État des composants">
        <h2>État des composants</h2>
        <div className="etats">
          {cartes(doc, sim).map((c) => (
            <button key={c.id} className={`etat ${c.ton}`} onClick={() => choisir(c.id)}>
              <span className="etat-repere">{c.repere}</span>
              <span>{c.texte}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="bloc" aria-label="Journal d’événements">
        <h2>Journal d’événements</h2>
        {journal.length === 0 ? (
          <p className="aide">Rien ne s’est encore passé : touchez un bouton, ou un élément entouré en orange.</p>
        ) : (
          <ul className="journal" aria-live="polite">
            {journal.map((p, i) => (
              <li key={`${journal.length - i}`}>{p}</li>
            ))}
          </ul>
        )}
      </section>
      {doc.annotations.length > 0 && (
        <details className="bloc">
          <summary>Fonctionnement du schéma</summary>
          <ul>
            {doc.annotations.map((a) => (
              <li key={a.id}>{a.texte}</li>
            ))}
          </ul>
        </details>
      )}
    </aside>
  )
}

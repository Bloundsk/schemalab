// L'écran « simulateur » d'un schéma électrique dessiné à la main.
import { useState } from 'react'
import { Dessin, gestesDe } from './Dessin.tsx'
import { Habillage, type ProjetOuvert } from './Habillage.tsx'
import { cartes, lire, pastille } from './moteur.ts'
import type { Planche } from './types.ts'
import { usePlanche } from './usePlanche.ts'

export function EcranPlanche({ planche: p, ...ouvert }: ProjetOuvert & { planche: Planche }) {
  const sim = usePlanche(p)
  const [flux, setFlux] = useState(true)
  const lecture = lire(p, sim.etat)

  const boutons = (place: 'header' | 'toolbar') =>
    p.inputs
      .filter((e) => (e.place ?? (e.kind === 'hold' ? 'toolbar' : 'header')) === place)
      .map((e) => {
        const actif = !!sim.etat[e.id]
        const texte = e.kind === 'toggle' ? ((actif ? e.onLabel : e.offLabel) ?? e.label) : e.label
        const classe = `sim-btn ${e.tone} ${actif ? 'actif' : 'inactif'} ${actif && (e.kind === 'hold' || e.verrouille) ? 'enfonce' : ''}`
        const titre = e.name ? `${e.name}${e.desc ? ` : ${e.desc}` : ''}` : undefined
        // Une sécurité s'affiche comme les autres, mais ce n'est pas un bouton.
        if (e.fixe) return <span key={e.id} className={`${classe} fixe`} title="Le verrouillage reste toujours actif : on ne le désactive pas.">{texte}</span>
        return (
          <button key={e.id} type="button" className={classe} title={titre} aria-pressed={e.kind === 'toggle' || e.verrouille ? actif : undefined} {...gestesDe(e, sim)}>
            {texte}
          </button>
        )
      })

  return (
    <Habillage
      {...ouvert}
      vue={{
        nom: p.name, description: p.description, conseil: p.hint, legende: p.legend, notes: p.notes,
        statut: pastille(p, sim.etat, lecture),
        boutonsTete: boutons('header'),
        boutonsPlan: boutons('toolbar'),
        dessin: <Dessin planche={p} etat={sim.etat} flux={flux} gestes={sim} />,
        cartes: cartes(p, sim.etat, lecture),
        journal: sim.journal, effacer: sim.effacer, reinitialiser: sim.reinitialiser,
        flux, basculerFlux: () => setFlux(!flux),
      }}
    />
  )
}

// L'écran « simulateur » d'un circuit hydraulique : commandes, curseurs, dessin et mesures.
import { useState } from 'react'
import { Habillage, type ProjetOuvert } from '../Habillage.tsx'
import { cartes, pastille } from './cartes.ts'
import { DessinHydro } from './DessinHydro.tsx'
import type { PlancheHydro } from './types.ts'
import { useHydro } from './useHydro.ts'

export function EcranHydro({ planche: p, ...ouvert }: ProjetOuvert & { planche: PlancheHydro }) {
  const sim = useHydro(p)
  const [flux, setFlux] = useState(true)

  const commandes = p.inputs.map((e) => {
    if (e.kind === 'range') {
      const valeur = sim.etat[e.id] as number
      return (
        <label key={e.id} className="sim-curseur">
          <span>{e.label}</span>
          <input type="range" min={e.min} max={e.max} step={e.step} value={valeur} aria-label={e.label} onChange={(x) => sim.regler(e.id, +x.target.value)} />
          <span className="mono">{valeur} {e.unit}</span>
        </label>
      )
    }
    const actif = !!sim.etat[e.id]
    return (
      <button key={e.id} type="button" className={`sim-btn ${e.tone} ${actif ? 'actif' : 'inactif'}`} title={e.name ? `${e.name}${e.desc ? ` : ${e.desc}` : ''}` : undefined} aria-pressed={actif} onClick={() => sim.basculer(e)}>
        {(actif ? e.onLabel : e.offLabel) ?? e.label}
      </button>
    )
  })

  return (
    <Habillage
      {...ouvert}
      vue={{
        nom: p.name, description: p.description, conseil: p.hint, legende: p.legend, notes: p.notes,
        statut: pastille(sim.calcul),
        boutonsPlan: commandes,
        dessin: <DessinHydro planche={p} etat={sim.etat} calcul={sim.calcul} flux={flux} gestes={sim} />,
        cartes: cartes(p, sim.etat, sim.calcul),
        alertes: sim.calcul.alertes.map((a) => ({ ton: a.ton, texte: a.texte })),
        journal: sim.journal, effacer: sim.effacer, reinitialiser: sim.reinitialiser,
        flux, basculerFlux: () => setFlux(!flux),
      }}
    />
  )
}

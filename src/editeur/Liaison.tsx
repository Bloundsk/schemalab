import { BaseEdge, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react'
import type { FluxLiaison } from '../simulation/types.ts'

export type LiaisonArete = Edge<{ flux?: FluxLiaison; trace?: [number, number][] }, 'liaison'>

/** Couleur d'affichage d'un fil animé : rouge (+ / pression), bleu (0 V / retour), orange (alternatif). */
export const couleurDe = (t: FluxLiaison['teinte']) => (t === 'pos' || t === 'pression' ? 'rouge' : t === 'neg' || t === 'retour' ? 'bleu' : t === 'ac' ? 'orange' : '')

/** Fil du schéma. Pendant l'animation, des billes le parcourent dans le sens du courant ou de l'huile. */
export function Liaison({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, data, interactionWidth }: EdgeProps<LiaisonArete>) {
  const trace = data?.trace
  const [auto] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, borderRadius: 0, offset: 10 })
  // Fil dessiné comme sur le plan quand il a un tracé ; sinon tracé automatique.
  const chemin = trace ? `M${sourceX} ${sourceY} ${trace.map(([x, y]) => `L${x} ${y}`).join(' ')} L${targetX} ${targetY}` : auto
  const flux = data?.flux
  return (
    <>
      <BaseEdge path={chemin} interactionWidth={interactionWidth} />
      {flux?.etat === 'courant' && <path d={chemin} fill="none" className={`billes ${flux.sens < 0 ? 'inverse' : ''}`} />}
    </>
  )
}

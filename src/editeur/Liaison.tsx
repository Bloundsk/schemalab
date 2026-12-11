import { BaseEdge, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react'
import type { FluxLiaison } from '../simulation/types.ts'

export type LiaisonArete = Edge<{ flux?: FluxLiaison }, 'liaison'>

/** Couleur d'affichage d'un fil animé : rouge (+ / pression), bleu (0 V / retour), orange (alternatif). */
export const couleurDe = (t: FluxLiaison['teinte']) => (t === 'pos' || t === 'pression' ? 'rouge' : t === 'neg' || t === 'retour' ? 'bleu' : t === 'ac' ? 'orange' : '')

/** Fil du schéma. Pendant l'animation, des billes le parcourent dans le sens du courant ou de l'huile. */
export function Liaison({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, data, interactionWidth }: EdgeProps<LiaisonArete>) {
  const [chemin] = getSmoothStepPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition, borderRadius: 0, offset: 10 })
  const flux = data?.flux
  return (
    <>
      <BaseEdge path={chemin} interactionWidth={interactionWidth} />
      {flux?.etat === 'courant' && <path d={chemin} fill="none" className={`billes ${flux.sens < 0 ? 'inverse' : ''}`} />}
    </>
  )
}

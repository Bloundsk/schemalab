import { Handle, Position, useUpdateNodeInternals, type Node, type NodeProps } from '@xyflow/react'
import { useEffect } from 'react'
import type { Composant } from '../model/schemaDoc.ts'
import type { EtatComposant } from '../simulation/types.ts'
import { trouverSymbole, type Cote } from '../symboles/index.ts'
import { mesures } from './mesures.ts'

export type Phase = 'bas' | 'haut' | 'annule'

export interface DonneesNoeud extends Record<string, unknown> {
  composant: Composant
  /** État animé (animation) ; absent en mode dessin. */
  anim?: EtatComposant
  /** Présent si on peut agir dessus pendant l'animation. */
  agir?: (phase: Phase) => void
  /** Étape courante de la visite guidée. */
  visite?: boolean
}

export type NoeudComposant = Node<DonneesNoeud, 'composant'>

const POSITIONS: Record<Cote, Position> = { haut: Position.Top, bas: Position.Bottom, gauche: Position.Left, droite: Position.Right }

export function Dessin({ composant: c, anim }: { composant: Composant; anim?: EtatComposant }) {
  const s = trouverSymbole(c.type)
  const { l, h } = mesures(c)
  const droit = s?.taille(c.proprietes) ?? { l, h }
  const rotations = {
    0: '',
    90: `translate(${droit.h} 0) rotate(90)`,
    180: `translate(${droit.l} ${droit.h}) rotate(180)`,
    270: `translate(0 ${droit.l}) rotate(270)`,
  }
  return (
    <svg width={l} height={h} viewBox={`0 0 ${l} ${h}`} overflow="visible" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
      {s ? (
        <g transform={rotations[c.rotation]}>{s.dessin(c.proprietes, anim)}</g>
      ) : (
        <>
          <rect x={5} y={5} width={l - 10} height={h - 10} />
          <text x={l / 2} y={h / 2} textAnchor="middle" fill="currentColor" stroke="none">?</text>
        </>
      )}
    </svg>
  )
}

export function Noeud({ id, data }: NodeProps<NoeudComposant>) {
  const c = data.composant
  const { l, h, broches } = mesures(c)
  const actualiser = useUpdateNodeInternals()
  const forme = broches.map((b) => `${b.id}:${b.x},${b.y}`).join()
  useEffect(() => actualiser(id), [id, forme, actualiser])

  const nom = trouverSymbole(c.type)?.nom ?? c.type
  const valeur = c.proprietes.valeur
  // Étiquette à gauche des petits symboles verticaux, à droite des symboles larges.
  const place = l <= 40 && h > l ? 'a-gauche' : h < l && h <= 40 ? 'au-dessus' : 'a-droite'
  return (
    <div
      className={`composant ${place} ${data.anim?.actif ? 'actif' : ''} ${data.agir ? 'touchable nopan' : ''}`}
      style={{ width: l, height: h }}
      title={nom}
      onPointerDown={data.agir && (() => data.agir!('bas'))}
      onPointerUp={data.agir && (() => data.agir!('haut'))}
      onPointerCancel={data.agir && (() => data.agir!('annule'))}
    >
      <Dessin composant={c} anim={data.anim} />
      <div className="etiquette">
        {c.repere && <strong>{c.repere}</strong>}
        {valeur && <span>{valeur}</span>}
        {data.anim?.texte && <em>{data.anim.texte}</em>}
      </div>
      {broches.map((b) => (
        <Handle
          key={b.id}
          id={b.id}
          type="source"
          position={POSITIONS[b.cote]}
          style={{ left: b.x, top: b.y, right: 'auto', bottom: 'auto', transform: 'translate(-50%, -50%)' }}
          aria-label={`${c.repere || nom} borne ${b.id}`}
        />
      ))}
    </div>
  )
}

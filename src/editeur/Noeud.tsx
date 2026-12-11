import { Handle, Position, useUpdateNodeInternals, type Node, type NodeProps } from '@xyflow/react'
import { useEffect } from 'react'
import type { Composant } from '../model/schemaDoc.ts'
import { trouverSymbole, type Cote } from '../symboles/index.ts'
import { mesures } from './mesures.ts'

export type NoeudComposant = Node<{ composant: Composant }, 'composant'>

const POSITIONS: Record<Cote, Position> = { haut: Position.Top, bas: Position.Bottom, gauche: Position.Left, droite: Position.Right }

export function Dessin({ composant: c }: { composant: Composant }) {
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
        <g transform={rotations[c.rotation]}>{s.dessin(c.proprietes)}</g>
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
    <div className={`composant ${place}`} style={{ width: l, height: h }} title={nom}>
      <Dessin composant={c} />
      <div className="etiquette">
        {c.repere && <strong>{c.repere}</strong>}
        {valeur && <span>{valeur}</span>}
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

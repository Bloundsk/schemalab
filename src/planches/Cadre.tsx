// Le cadre d'un dessin : grille, zoom, déplacement au doigt ou à la souris, bulles d'explication.
import { useCallback, useEffect, useRef, useState, type PointerEvent as PointeurReact, type ReactNode } from 'react'

interface Bulle { titre: string; texte?: string; etat?: string; x: number; y: number }

/** À poser sur une forme pour qu'elle affiche sa bulle au survol. */
export type BulleSur = (titre: string, texte?: string, etat?: string) => {
  onPointerMove: (e: PointeurReact) => void
  onPointerOut: () => void
}

export function Cadre({ viewBox, children }: { viewBox: [number, number, number, number]; children: (bulleSur: BulleSur) => ReactNode }) {
  const [bx, by, bl, bh] = viewBox
  const [vue, setVue] = useState<[number, number, number, number]>(viewBox)
  const [bulle, setBulle] = useState<Bulle | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const doigts = useRef(new Map<number, { x: number; y: number }>())
  const echelle = bl / vue[2]

  // La vue reste dans le dessin, entre 100 % et 600 %.
  const borner = useCallback((x: number, y: number, l: number): [number, number, number, number] => {
    const large = Math.min(bl, Math.max(bl / 6, l))
    const haut = (large * bh) / bl
    return [Math.min(bx + bl - large, Math.max(bx, x)), Math.min(by + bh - haut, Math.max(by, y)), large, haut]
  }, [bx, by, bl, bh])

  const zoomer = useCallback((facteur: number, client?: { x: number; y: number }) => {
    const m = svg.current?.getScreenCTM()
    setVue(([x, y, l, h]) => {
      const centre = client && m ? new DOMPoint(client.x, client.y).matrixTransform(m.inverse()) : { x: x + l / 2, y: y + h / 2 }
      const nouvelle = Math.min(bl, Math.max(bl / 6, l / facteur))
      return borner(centre.x - ((centre.x - x) * nouvelle) / l, centre.y - ((centre.y - y) * nouvelle) / l, nouvelle)
    })
  }, [bl, borner])

  // La molette zoome sans faire défiler la page (écouteur non passif, impossible avec onWheel).
  useEffect(() => {
    const cible = svg.current
    if (!cible) return
    const molette = (e: WheelEvent) => {
      e.preventDefault()
      zoomer(Math.exp(-(e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY) * 0.0018), { x: e.clientX, y: e.clientY })
    }
    cible.addEventListener('wheel', molette, { passive: false })
    return () => cible.removeEventListener('wheel', molette)
  }, [zoomer])

  function glisser(e: PointeurReact) {
    const avant = doigts.current.get(e.pointerId)
    if (!avant) return
    const autres = [...doigts.current].filter(([id]) => id !== e.pointerId)
    doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const autre = autres[0]?.[1]
    if (autre) {
      const [d0, d1] = [Math.hypot(avant.x - autre.x, avant.y - autre.y), Math.hypot(e.clientX - autre.x, e.clientY - autre.y)]
      if (d0 > 0) zoomer(d1 / d0, { x: (e.clientX + autre.x) / 2, y: (e.clientY + autre.y) / 2 })
      return
    }
    const k = 1 / (svg.current?.getScreenCTM()?.a ?? 1)
    setVue(([x, y, l]) => borner(x - (e.clientX - avant.x) * k, y - (e.clientY - avant.y) * k, l))
  }

  const bulleSur: BulleSur = (titre, texte, etat) => ({
    onPointerMove: (e) => setBulle({ titre, texte, etat, x: e.clientX, y: e.clientY }),
    onPointerOut: () => setBulle(null),
  })

  return (
    <div className="sim-dessin">
      <svg
        ref={svg}
        viewBox={vue.join(' ')}
        className={echelle > 1.01 ? 'agrandi' : ''}
        role="group"
        aria-label="Schéma interactif"
        onPointerDown={(e) => {
          if ((e.target as Element).closest('.hotspot')) return
          doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={glisser}
        onPointerUp={(e) => doigts.current.delete(e.pointerId)}
        onPointerCancel={(e) => doigts.current.delete(e.pointerId)}
        onDoubleClick={(e) => { if (!(e.target as Element).closest('.hotspot')) setVue(viewBox) }}
      >
        <defs>
          <pattern id="grille-technique" width={20} height={20} patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth={0.5} opacity={0.45} />
          </pattern>
          <filter id="halo-voyant" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation={5} result="flou" />
            <feMerge>
              <feMergeNode in="flou" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <rect x={bx} y={by} width={bl} height={bh} fill="url(#grille-technique)" />
        {children(bulleSur)}
      </svg>
      <div className="sim-zoom" title="Molette : zoom • glisser : déplacer • double-clic : ajuster">
        <button type="button" aria-label="Dézoomer" onClick={() => zoomer(1 / 1.4)}>−</button>
        <span className="mono">{Math.round(echelle * 100)} %</span>
        <button type="button" aria-label="Zoomer" onClick={() => zoomer(1.4)}>+</button>
        <button type="button" className="ajuster" onClick={() => setVue(viewBox)}>Ajuster</button>
      </div>
      {bulle && (
        <div className="sim-bulle" role="tooltip" style={{ left: Math.min(bulle.x + 14, window.innerWidth - 300), top: bulle.y + 16 }}>
          <strong>{bulle.titre}</strong>
          {bulle.texte && <div>{bulle.texte}</div>}
          {bulle.etat && <div className="etat mono">État : {bulle.etat}</div>}
        </div>
      )}
    </div>
  )
}

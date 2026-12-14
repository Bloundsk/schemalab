// Le dessin animé d'une planche : grille, fils, contacts, bobines, voyants, moteur, zones à toucher, bulles et zoom.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as PointeurReact } from 'react'
import { evaluer, lire, type Etat, type Lecture } from './moteur.ts'
import type { Entree, Forme, Planche, Point, Style } from './types.ts'

export interface Gestes { appuyer: (e: Entree) => void; relacher: (e: Entree) => void; basculer: (e: Entree) => void }

/** Mêmes gestes pour un bouton et pour une zone du dessin : maintien, ou bascule au clic. */
export function gestesDe(e: Entree, g: Gestes) {
  if (e.fixe) return {}
  const touche = (k: KeyboardEvent) => k.key === ' ' || k.key === 'Enter'
  if (e.kind === 'hold' && !e.verrouille) {
    return {
      onPointerDown: (p: PointeurReact) => { p.preventDefault(); g.appuyer(e) },
      onPointerUp: () => g.relacher(e),
      onPointerLeave: () => g.relacher(e),
      onPointerCancel: () => g.relacher(e),
      onKeyDown: (k: KeyboardEvent) => { if (touche(k)) { k.preventDefault(); if (!k.repeat) g.appuyer(e) } },
      onKeyUp: (k: KeyboardEvent) => { if (touche(k)) { k.preventDefault(); g.relacher(e) } },
      onContextMenu: (m: { preventDefault: () => void }) => m.preventDefault(),
    }
  }
  return {
    onClick: () => g.basculer(e),
    onKeyDown: (k: KeyboardEvent) => { if (touche(k)) { k.preventDefault(); if (!k.repeat) g.basculer(e) } },
  }
}

interface Bulle { titre: string; texte?: string; etat?: string; x: number; y: number }

export function texteEtat(p: Planche, etat: Etat, l: Lecture, ref?: string): string {
  if (!ref) return ''
  const charge = p.loads.find((c) => c.id === ref)
  const actif = !!etat[ref]
  if (charge) return charge.draw?.kind === 'coil' ? (actif ? 'Enclenché' : 'Au repos') : charge.draw?.kind === 'lamp' ? (actif ? 'Allumé' : 'Éteint') : actif ? 'Sous tension' : 'Hors tension'
  const moteur = p.motors.find((m) => m.id === ref)
  if (moteur) return moteur.labels[l.moteurs[ref]!]
  const entree = p.inputs.find((i) => i.id === ref)
  if (!entree) return ''
  if (entree.kind === 'hold') return entree.verrouille ? (actif ? 'Enfoncé' : 'Déverrouillé') : actif ? 'Actionné' : 'Au repos'
  if (entree.tone === 'fault') return actif ? 'Déclenché' : 'Normal'
  return actif ? 'Fermé / actif' : 'Ouvert / inactif'
}

const attributs = (s: Style) => ({
  stroke: s.stroke,
  fill: s.fill,
  strokeWidth: s.strokeWidth,
  strokeDasharray: s.dash,
  opacity: s.opacity,
  fontSize: s.fontSize,
  fontWeight: s.fontWeight,
  textAnchor: s.anchor,
})
const points = (pts: Point[]) => pts.map((p) => p.join(',')).join(' ')

function FormeSvg({ forme: f, etat }: { forme: Forme; etat: Etat }) {
  const base: Style = { ...f.style }
  if (f.type === 'text') base.fill ??= '#cbd5e1'
  else { base.stroke ??= '#cbd5e1'; base.fill ??= 'none' }
  const a = attributs(f.when && evaluer(f.when, etat) ? { ...base, ...f.whenStyle } : base)
  switch (f.type) {
    case 'line': return <line x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} {...a} />
    case 'rect': return <rect x={f.x} y={f.y} width={f.width} height={f.height} rx={f.rx ?? 0} {...a} />
    case 'circle': return <circle cx={f.cx} cy={f.cy} r={f.r} {...a} />
    case 'polyline': return <polyline points={points(f.points)} strokeLinejoin="round" {...a} />
    case 'polygon': return <polygon points={points(f.points)} strokeLinejoin="round" {...a} />
    case 'text': return <text x={f.x} y={f.y} className="mono" {...a}>{f.text}</text>
  }
}

interface Props { planche: Planche; etat: Etat; flux: boolean; gestes: Gestes }

export function Dessin({ planche: p, etat, flux, gestes }: Props) {
  const [bx, by, bl, bh] = p.viewBox
  const [vue, setVue] = useState<[number, number, number, number]>(p.viewBox)
  const [bulle, setBulle] = useState<Bulle | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const doigts = useRef(new Map<number, { x: number; y: number }>())
  const lecture = lire(p, etat)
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

  const bulleSur = (titre: string, texte?: string, ref?: string) => ({
    onPointerMove: (e: PointeurReact) => setBulle({ titre, texte, etat: texteEtat(p, etat, lecture, ref), x: e.clientX, y: e.clientY }),
    onPointerOut: () => setBulle(null),
  })
  const zone = (x: number, y: number, l: number, h: number, titre: string, texte?: string, ref?: string) => (
    <rect key={`${titre}${x},${y}`} x={x} y={y} width={l} height={h} rx={6} fill="rgba(0,0,0,0)" {...bulleSur(titre, texte, ref)} />
  )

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
        onDoubleClick={(e) => { if (!(e.target as Element).closest('.hotspot')) setVue(p.viewBox) }}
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
        <g>{p.shapes.map((f, i) => f.layer === 'under' && <FormeSvg key={i} forme={f} etat={etat} />)}</g>
        <g>
          {p.wires.map((w, i) => {
            const f = lecture.fil(w.net)
            return (
              <polyline
                key={i}
                data-net={w.net}
                points={points(w.pts)}
                fill="none"
                strokeLinejoin="round"
                strokeLinecap="round"
                stroke={f.couleur}
                strokeWidth={f.sousTension ? 2.8 : 2}
                className={flux && f.anime ? (f.puissance ? 'flux-puissance' : 'flux-commande') : undefined}
              />
            )
          })}
        </g>
        <g>
          {p.dots.map((d) => <circle key={d.join()} cx={d[0]} cy={d[1]} r={3.5} fill="#94a3b8" />)}
          {p.contacts.map((c, i) => {
            const ferme = evaluer(c.closed, etat)
            const fil = lecture.fil(c.a)
            const milieu = (c.y1 + c.y2) / 2
            return (
              <g key={i}>
                <circle cx={c.x} cy={c.y1} r={2.8} fill="#cbd5e1" />
                <circle cx={c.x} cy={c.y2} r={2.8} fill="#cbd5e1" />
                {c.nc && <line x1={c.x} y1={c.y1 + 8} x2={c.x + 8} y2={c.y1 + 8} stroke="#cbd5e1" strokeWidth={2} />}
                {c.push && (
                  <>
                    <line x1={c.x - 3} y1={milieu} x2={c.x - 22} y2={milieu} stroke={c.push} strokeWidth={1.6} strokeDasharray="3 2" />
                    <line x1={c.x - 22} y1={milieu - 6} x2={c.x - 22} y2={milieu + 6} stroke={c.push} strokeWidth={2.4} />
                  </>
                )}
                <line x1={c.x} y1={c.y2} x2={ferme ? c.x : c.x - 13} y2={ferme ? c.y1 : c.y1 + 9} strokeWidth={3} strokeLinecap="round" stroke={ferme && fil.sousTension ? fil.couleur : '#94a3b8'} />
              </g>
            )
          })}
          {p.loads.map((c) => {
            const d = c.draw
            const actif = !!etat[c.id]
            if (d?.kind === 'coil') {
              return (
                <g key={c.id} data-charge={c.id} data-actif={actif}>
                  <rect x={d.x} y={d.y} width={d.w} height={d.h} rx={4} fill={actif ? d.onFill : '#0f172a'} stroke={actif ? d.onStroke : d.color} strokeWidth={actif ? 3 : 2} />
                  <text x={d.x + d.w / 2} y={d.y + d.h / 2 + 4} fill="#e2e8f0" fontSize={12} fontWeight={700} textAnchor="middle" className="mono">{d.label}</text>
                </g>
              )
            }
            if (d?.kind === 'lamp') {
              return (
                <g key={c.id} data-charge={c.id} data-actif={actif}>
                  <circle cx={d.cx} cy={d.cy} r={14} fill={actif ? d.color : '#0f172a'} stroke={d.color} strokeWidth={2.2} filter={actif ? 'url(#halo-voyant)' : undefined} />
                  <path d={`M${d.cx - 10} ${d.cy - 10}l20 20M${d.cx + 10} ${d.cy - 10}l-20 20`} stroke={d.color} strokeWidth={1.8} />
                </g>
              )
            }
            return null
          })}
          {p.motors.map((m) => {
            const s = lecture.moteurs[m.id]!
            const { cx, cy, r } = m
            return (
              <g key={m.id}>
                <circle cx={cx} cy={cy} r={r} fill="#0f172a" strokeWidth={3} stroke={s === 'fwd' ? '#22c55e' : s === 'rev' ? '#f59e0b' : s === 'short' ? '#ef4444' : '#64748b'} />
                <g className={s === 'fwd' ? 'rotor horaire' : s === 'rev' ? 'rotor antihoraire' : 'rotor'}>
                  <circle cx={cx} cy={cy} r={r * 0.65} fill="none" stroke="#334155" strokeWidth={1.4} strokeDasharray="4 4" />
                  <line x1={cx - r * 0.53} y1={cy} x2={cx + r * 0.53} y2={cy} stroke="#94a3b8" strokeWidth={1.8} />
                  <line x1={cx} y1={cy - r * 0.53} x2={cx} y2={cy + r * 0.53} stroke="#94a3b8" strokeWidth={1.8} />
                  <polygon points={`${cx + r * 0.6},${cy} ${cx + r * 0.4},${cy - 5} ${cx + r * 0.4},${cy + 5}`} fill="#38bdf8" />
                </g>
              </g>
            )
          })}
        </g>
        <g>
          {p.shapes.map((f, i) => f.layer !== 'under' && <FormeSvg key={i} forme={f} etat={etat} />)}
          {p.motors.map((m) => {
            const s = lecture.moteurs[m.id]!
            return (
              <g key={m.id}>
                <text x={m.cx} y={m.cy + 5} fill="#ffffff" fontSize={14} fontWeight={700} textAnchor="middle" className="mono">{m.label}</text>
                <text x={m.cx} y={m.cy + m.r + 20} fill={s === 'fwd' ? '#4ade80' : s === 'rev' ? '#fbbf24' : s === 'short' ? '#f87171' : '#94a3b8'} fontSize={11} fontWeight={600} textAnchor="middle" className="mono">{m.labels[s]}</text>
              </g>
            )
          })}
        </g>
        <g>
          {p.tips.map((t) => zone(t.x, t.y, t.w, t.h, t.title, t.text, t.ref))}
          {p.loads.map((c) => c.name && c.draw && (c.draw.kind === 'coil'
            ? zone(c.draw.x - 6, c.draw.y - 6, c.draw.w + 12, c.draw.h + 12, c.name, c.desc, c.id)
            : zone(c.draw.cx - 18, c.draw.cy - 18, 36, 36, c.name, c.desc, c.id)))}
          {p.motors.map((m) => m.name && zone(m.cx - m.r - 6, m.cy - m.r - 6, 2 * m.r + 12, 2 * m.r + 12, m.name, m.desc, m.id))}
          {p.contacts.map((c) => c.name && zone(c.x - 26, c.y1 - 6, 42, c.y2 - c.y1 + 12, c.name, c.desc))}
        </g>
        <g>
          {p.inputs.flatMap((e) =>
            (e.hits ?? []).map(([x, y, l, h]) => (
              <g key={`${e.id}${x},${y}`} className="hotspot" tabIndex={e.fixe ? -1 : 0} role="button" aria-label={e.label} {...gestesDe(e, gestes)}>
                <rect x={x} y={y} width={l} height={h} rx={6} className="zone-touche" {...bulleSur(e.name ?? e.label, e.desc, e.id)} />
              </g>
            )),
          )}
        </g>
      </svg>
      <div className="sim-zoom" title="Molette : zoom • glisser : déplacer • double-clic : ajuster">
        <button type="button" aria-label="Dézoomer" onClick={() => zoomer(1 / 1.4)}>−</button>
        <span className="mono">{Math.round(echelle * 100)} %</span>
        <button type="button" aria-label="Zoomer" onClick={() => zoomer(1.4)}>+</button>
        <button type="button" className="ajuster" onClick={() => setVue(p.viewBox)}>Ajuster</button>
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

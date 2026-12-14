// Le dessin animé d'un circuit hydraulique : tuyauteries colorées par la pression, appareils, vérin et moteur.
import type { ReactNode } from 'react'
import { Cadre, type BulleSur } from '../Cadre.tsx'
import { gestesDe, type Gestes } from '../Dessin.tsx'
import type { Entree } from '../types.ts'
import { cadre, couleur, nomDe, orifice, positionRepos, REPOS, traits, type Calcul, type EtatH } from './moteur.ts'
import type { Orifice, Piece, PlancheHydro } from './types.ts'

const C = { trait: '#cbd5e1', fond: '#0b1220', eteint: '#64748b', actif: '#facc15', alerte: '#f97316', liquide: '#38bdf8' }

function Texte({ x, y, ancre = 'middle', taille = 11, children }: { x: number; y: number; ancre?: 'start' | 'middle' | 'end'; taille?: number; children: string }) {
  return <text x={x} y={y} fill="#94a3b8" stroke="none" fontSize={taille} fontWeight={600} textAnchor={ancre} className="mono">{children}</text>
}

/** Position de l'appareil et sa rotation. */
const place = (q: Piece) => `translate(${q.x} ${q.y}) rotate(${q.rot ?? 0})`

interface Vue { p: PlancheHydro; q: Piece; etat: EtatH; c: Calcul }
const pressionSur = (c: Calcul, net: string) => Math.max(0, c.pression[c.net(net)] ?? 0)

function Reservoir({ q }: Vue) {
  return (
    <>
      <g transform={place(q)}>
        <path d="M-16 0 V18 H16 V0" />
        <rect x={-14} y={9} width={28} height={8} fill="#0e7490" stroke="none" opacity={0.5} />
      </g>
      <Texte x={q.x} y={q.y + 34}>{q.id}</Texte>
    </>
  )
}

function Pompe({ q, c }: Vue) {
  const teinte = c.pompes.some((x) => x.id === q.id && x.marche) ? C.liquide : C.trait
  return (
    <>
      <g transform={place(q)}>
        <circle r={20} fill={C.fond} stroke={teinte} />
        <polygon points="-10,8 10,8 0,-12" fill={teinte} stroke={teinte} />
        <line x1={-20} y1={0} x2={-34} y2={0} />
      </g>
      <Texte x={q.x + 36} y={q.y + 4} ancre="start">{q.id}</Texte>
    </>
  )
}

function Limiteur({ q, c }: Vue) {
  const teinte = c.limiteurs[q.id] ? C.alerte : C.trait
  return (
    <>
      <g transform={place(q)}>
        <rect x={-14} y={-15} width={28} height={30} fill={C.fond} stroke={teinte} />
        <path d="M0 11 V-7" stroke={teinte} />
        <polygon points="-4,-3 0,-9 4,-3" fill={teinte} stroke={teinte} />
        <path d="M14 0 h4 l3 -5 l6 10 l6 -10 l3 5 h4 M40 -8 V8" />
      </g>
      <Texte x={q.x + 44} y={q.y + 28} ancre="start">{q.id}</Texte>
    </>
  )
}

function Etrangleur({ q }: Vue) {
  return (
    <>
      <g transform={place(q)}>
        <path d="M-9 -12 Q-1 0 -9 12 M9 -12 Q1 0 9 12 M-18 0 H-5 M5 0 H18" />
        <line x1={-12} y1={14} x2={12} y2={-14} />
        <polygon points="12,-14 4,-10 8,-5" fill={C.trait} />
      </g>
      <Texte x={q.x} y={q.y - 20}>{q.id}</Texte>
    </>
  )
}

function Filtre({ q }: Vue) {
  return (
    <>
      <g transform={place(q)}>
        <polygon points="-12,0 0,-12 12,0 0,12" fill={C.fond} />
        <path d="M-18 0 H-12 M12 0 H18" />
        <line x1={0} y1={-12} x2={0} y2={12} strokeDasharray="3 3" />
      </g>
      <Texte x={q.x + 20} y={q.y - 14} ancre="start">{q.id}</Texte>
    </>
  )
}

function Manometre({ p, q, c }: Vue) {
  const v = pressionSur(c, q.net!)
  const angle = -135 + 270 * Math.min(1, v / (q.max ?? p.pmax))
  const gauche = q.rot === 180
  return (
    <>
      <g transform={place(q)}>
        <circle r={14} fill={C.fond} />
        <line className="aiguille" x1={0} y1={0} x2={0} y2={-10} stroke={C.alerte} transform={`rotate(${angle})`} />
        <circle r={2} fill={C.trait} stroke="none" />
      </g>
      <Texte x={gauche ? q.x - 20 : q.x + 20} y={q.y + 4} ancre={gauche ? 'end' : 'start'}>{`${Math.round(v)} bar`}</Texte>
    </>
  )
}

function Moteur({ q, etat, c }: Vue) {
  const r = q.r ?? 30
  return (
    <>
      <g transform={place(q)}>
        <circle r={r} fill={C.fond} stroke={c.regime[q.id] ? C.liquide : C.trait} />
        <polygon points="-10,-14 10,-14 0,4" fill={C.trait} />
        <line x1={r} y1={0} x2={r + 14} y2={0} />
        <g data-rotor={q.id} transform={`rotate(${(etat[`ang_${q.id}`] as number) || 0})`}>
          <path d={`M${-r * 0.7} 0 H${r * 0.7} M0 ${-r * 0.7} V${r * 0.7}`} stroke={C.eteint} opacity={0.8} />
          <circle cx={0} cy={-r * 0.7} r={3.5} fill="#f59e0b" stroke="none" />
        </g>
      </g>
      <Texte x={q.x} y={q.y - r - 8}>{q.id}</Texte>
    </>
  )
}

function Verin({ p, q, etat, c }: Vue) {
  const [x, y, l, h, course] = [q.x, q.y, q.w!, q.h!, q.stroke!]
  const milieu = y + h / 2
  const sortie = (etat[`pos_${q.id}`] as number) || 0
  const px = x + 6 + (sortie / course) * (l - 12)
  const [pa, pb] = [pressionSur(c, q.a!), pressionSur(c, q.b!)]
  return (
    <>
      <rect x={x + 2} y={y + 2} width={Math.max(0, px - 3 - (x + 2))} height={h - 4} stroke="none" fill={couleur(pa, p.pmax)} opacity={pa > 0.3 ? 0.55 : 0.12} />
      <rect x={px + 3} y={y + 2} width={Math.max(0, x + l - 2 - (px + 3))} height={h - 4} stroke="none" fill={couleur(pb, p.pmax)} opacity={pb > 0.3 ? 0.55 : 0.12} />
      <rect x={px} y={milieu - 3} width={l + 24} height={6} fill="#94a3b8" stroke="#475569" strokeWidth={1} />
      <rect x={x} y={y} width={l} height={h} />
      <rect data-piston={q.id} x={px - 3} y={y + 1} width={6} height={h - 2} fill="#94a3b8" stroke={C.trait} strokeWidth={1} />
      <rect x={px + l + 24} y={milieu - 14} width={26} height={28} fill="#334155" strokeWidth={1.5} />
      <Texte x={x + l / 2} y={y - 8}>{`course ${Math.round(sortie)} / ${course} mm`}</Texte>
      <Texte x={x - 6} y={milieu + 4} ancre="end">{q.id}</Texte>
    </>
  )
}

function Distributeur({ p, q, c }: Vue) {
  const s = q.s ?? 60
  const positions = q.positions!
  const n = positions.length
  const repos = positionRepos(q)
  const active = c.cases[q.id] ?? repos
  return (
    <>
      <g className="tiroir" style={{ transform: `translate(${(repos - active) * s}px, 0px)` }} data-case={active}>
        {positions.map((pos, j) => {
          const bx = q.x + j * s
          const points: Record<Orifice, [number, number]> = { A: [bx + s * 0.25, q.y], B: [bx + s * 0.75, q.y], P: [bx + s * 0.25, q.y + s], T: [bx + s * 0.75, q.y + s] }
          return (
            <g key={j}>
              <rect x={bx} y={q.y} width={s} height={s} fill={C.fond} stroke={j === active ? C.actif : C.eteint} strokeWidth={j === active ? 3 : 2} />
              {pos.links.map(([de, vers]) => {
                const f = points[de]
                let teinte = C.eteint
                if (j === active) {
                  const t = couleur(pressionSur(c, q.ports![de]), p.pmax)
                  teinte = t === REPOS ? '#94a3b8' : t
                }
                const largeur = j === active ? 2.6 : 1.6
                if (!vers) {
                  const dy = f[1] === q.y ? s * 0.28 : -s * 0.28
                  return <path key={de} d={`M${f[0]} ${f[1]}v${dy}M${f[0] - s * 0.1} ${f[1] + dy}h${s * 0.2}`} stroke={teinte} strokeWidth={largeur} />
                }
                const t = points[vers]
                const haut = f[1] === q.y
                const d = haut ? s * 0.3 : -s * 0.3
                const pts: [number, number][] = haut === (t[1] === q.y) ? [f, [f[0], f[1] + d], [t[0], t[1] + d], t] : [f, t]
                const avant = pts[pts.length - 2]!
                const bout = pts[pts.length - 1]!
                const angle = Math.atan2(bout[1] - avant[1], bout[0] - avant[0])
                const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
                const [cx, cy] = [bout[0] - 8 * cos, bout[1] - 8 * sin]
                return (
                  <g key={de} stroke={teinte} strokeWidth={largeur}>
                    <polyline points={pts.map((a) => a.join(',')).join(' ')} />
                    <polygon points={`${bout.join(',')} ${cx - 4 * sin},${cy + 4 * cos} ${cx + 4 * sin},${cy - 4 * cos}`} fill={teinte} />
                  </g>
                )
              })}
            </g>
          )
        })}
        {[0, n - 1].map((j) => {
          const pos = positions[j]!
          const gauche = j === 0
          const bx = gauche ? q.x : q.x + n * s
          const sens = gauche ? -1 : 1
          if (!pos.when) return <path key={j} d={`M${bx} ${q.y + s / 2} l${sens * 4} -6 l${sens * 6} 12 l${sens * 6} -12 l${sens * 6} 12 l${sens * 2} -6`} stroke={C.eteint} />
          const rx = gauche ? bx - 24 : bx
          return (
            <g key={j}>
              <rect x={rx} y={q.y + s * 0.2} width={24} height={s * 0.6} fill={C.fond} stroke={j === active ? C.actif : C.trait} />
              <line x1={rx + 2} y1={q.y + s * 0.8 - 2} x2={rx + 22} y2={q.y + s * 0.2 + 2} stroke={C.eteint} strokeWidth={1.5} />
              {pos.label && <Texte x={rx + 12} y={q.y + s + 14}>{pos.label}</Texte>}
            </g>
          )
        })}
      </g>
      <rect x={q.x + repos * s - 1} y={q.y - 1} width={s + 2} height={s + 2} stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1} opacity={0.7} />
      {(['A', 'B', 'P', 'T'] as const).map((k) => {
        const [ox, oy] = orifice(q, k)
        return <Texte key={k} x={ox} y={k === 'A' || k === 'B' ? oy - 6 : oy + 14} taille={10}>{k}</Texte>
      })}
      <Texte x={q.x + (n * s) / 2} y={q.y + s + 34}>{q.id}</Texte>
    </>
  )
}

function Clapet({ q }: Vue) {
  return (
    <>
      <g transform={place(q)}>
        <rect x={-10} y={-11} width={20} height={22} fill={C.fond} stroke="none" />
        <path d="M-18 0 H-7 M9 0 H18 M9 -10 L1 0 L9 10" />
        <circle cx={-1} cy={0} r={6} fill={C.fond} />
      </g>
      <Texte x={q.x + 18} y={q.y + 4} ancre="start">{q.id}</Texte>
    </>
  )
}

function Accumulateur({ p, q, etat }: Vue) {
  const stock = (etat[`acc_${q.id}`] as number) || 0
  const huile = Math.min(1, stock / p.pmax) * 28
  return (
    <>
      <g transform={place(q)}>
        <rect x={-13} y={-24} width={26} height={40} rx={13} fill={C.fond} />
        <rect x={-10} y={14 - huile} width={20} height={huile} rx={4} fill={couleur(stock, p.pmax)} stroke="none" opacity={0.7} />
        <line x1={-12} y1={14 - huile - 1} x2={12} y2={14 - huile - 1} />
        <path d="M0 16 V22" />
      </g>
      <Texte x={q.x + 20} y={q.y - 10} ancre="start">{q.id}</Texte>
    </>
  )
}

function Robinet({ q, etat }: Vue) {
  const ouvert = !!etat[q.run!]
  const teinte = ouvert ? C.alerte : C.trait
  return (
    <>
      <g transform={place(q)}>
        <rect x={-13} y={-10} width={26} height={20} fill={C.fond} stroke="none" />
        <path d="M-18 0 H-12 M12 0 H18" />
        <polygon points="-12,-9 -12,9 0,0" fill={ouvert ? 'none' : C.eteint} stroke={teinte} />
        <polygon points="12,-9 12,9 0,0" fill={ouvert ? 'none' : C.eteint} stroke={teinte} />
      </g>
      <Texte x={q.x + 16} y={q.y + 4} ancre="start">{`${q.id} ${ouvert ? 'ouvert' : 'fermé'}`}</Texte>
    </>
  )
}

const DESSINS: Record<Piece['type'], (v: Vue) => ReactNode> = {
  tank: Reservoir, pump: Pompe, relief: Limiteur, throttle: Etrangleur, filter: Filtre, gauge: Manometre, hmotor: Moteur, cyl: Verin, dcv: Distributeur, check: Clapet, accu: Accumulateur, valve: Robinet,
}

interface Props { planche: PlancheHydro; etat: EtatH; calcul: Calcul; flux: boolean; gestes: Gestes }

export function DessinHydro({ planche: p, etat, calcul: c, flux, gestes }: Props) {
  const fils = traits(p, c, flux)
  const contenu = (bulleSur: BulleSur) => (
    <>
      <g>
        {p.wires.map((w, i) => {
          const f = fils[i]!
          return (
            <polyline
              key={i}
              data-net={w.net}
              points={w.pts.map((a) => a.join(',')).join(' ')}
              fill="none"
              strokeLinejoin="round"
              strokeLinecap="round"
              stroke={f.couleur}
              strokeWidth={f.largeur}
              className={f.coule ? `flux-hydro${f.inverse ? ' inverse' : ''}` : undefined}
            />
          )
        })}
      </g>
      {p.dots.map((d) => <circle key={d.join()} cx={d[0]} cy={d[1]} r={3.5} fill="#94a3b8" />)}
      <g stroke={C.trait} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round">
        {p.parts.map((q) => {
          const Appareil = DESSINS[q.type]
          return (
            <g key={q.id} data-piece={q.id}>
              <Appareil p={p} q={q} etat={etat} c={c} />
            </g>
          )
        })}
      </g>
      <g>
        {p.parts.map((q) => {
          const [x, y, l, h] = cadre(q)
          return <rect key={q.id} x={x} y={y} width={l} height={h} rx={6} fill="rgba(0,0,0,0)" {...bulleSur(nomDe(q), q.desc, c.infos[q.id])} />
        })}
      </g>
      <g>
        {p.inputs.filter((e): e is Entree => e.kind !== 'range').flatMap((e) =>
          (e.hits ?? []).map(([x, y, l, h]) => (
            <g key={`${e.id}${x},${y}`} className="hotspot" tabIndex={0} role="button" aria-label={e.label} {...gestesDe(e, gestes)}>
              <rect x={x} y={y} width={l} height={h} rx={6} className="zone-touche" {...bulleSur(e.name ?? e.label, e.desc, etat[e.id] ? 'Actionné' : 'Au repos')} />
            </g>
          )),
        )}
      </g>
    </>
  )
  return <Cadre viewBox={p.viewBox}>{contenu}</Cadre>
}

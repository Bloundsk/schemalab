// Dessine n'importe quel schéma à la façon des planches : fils colorés, courant en tirets, zones à toucher, bulles.
// La place des appareils vient du schéma lui-même.
import { getSmoothStepPath, Position } from '@xyflow/react'
import type { KeyboardEvent } from 'react'
import { mesures } from '../../editeur/mesures.ts'
import type { Phase } from '../../editeur/Noeud.tsx'
import type { Composant, Liaison, SchemaDoc } from '../../model/schemaDoc.ts'
import { explicationDe } from '../../simulation/explications.ts'
import { interaction, type Sim } from '../../simulation/index.ts'
import type { FluxLiaison } from '../../simulation/types.ts'
import { trouverSymbole, type Cote } from '../../symboles/index.ts'
import { Cadre, type BulleSur } from '../Cadre.tsx'

const POSITIONS: Record<Cote, Position> = { haut: Position.Top, bas: Position.Bottom, gauche: Position.Left, droite: Position.Right }
const PHASES = { 1: '#ef4444', 2: '#a0522d', 3: '#d4d4d8' }
const TEINTES = { pos: '#22c55e', ac: '#22c55e', neg: '#a78bfa', pression: '#ef4444', retour: '#38bdf8' }
const REPOS = '#475569'

export const LEGENDE = [
  { color: PHASES[1], label: 'Phase L1 (rouge)' },
  { color: PHASES[2], label: 'Phase L2 (marron)' },
  { color: PHASES[3], label: 'Phase L3 (gris)' },
  { color: TEINTES.pos, label: 'Commande sous tension' },
  { color: TEINTES.neg, label: '0 V / neutre' },
  { color: REPOS, label: 'Hors tension' },
]

const couleurFil = (f: FluxLiaison | undefined) => (!f || f.etat === 'repos' ? REPOS : f.phase ? PHASES[f.phase] : f.teinte ? TEINTES[f.teinte] : REPOS)

/** Couleur du repère selon le rôle de l'appareil, comme sur les planches. */
function couleurRepere(c: Composant) {
  if (c.type === 'bp-nf' || c.type === 'arret-urgence') return '#fb7185'
  if (c.type === 'bp-no') return '#34d399'
  if (c.type.includes('thermique') || c.type.startsWith('disjoncteur') || c.type.startsWith('fusible')) return '#fb923c'
  if (/bobine|contact|relais/.test(c.type)) return '#38bdf8'
  return '#e2e8f0'
}

interface Geometrie { c: Composant; l: number; h: number; broches: Map<string, { x: number; y: number; cote: Cote }> }

function geometries(doc: SchemaDoc): Map<string, Geometrie> {
  return new Map(doc.composants.map((c) => {
    const { l, h, broches } = mesures(c)
    return [c.id, { c, l, h, broches: new Map(broches.map((b) => [b.id, { x: c.x + b.x, y: c.y + b.y, cote: b.cote }])) }]
  }))
}

function chemin(l: Liaison, g: Map<string, Geometrie>): string | null {
  const de = g.get(l.de.composant)?.broches.get(l.de.broche)
  const vers = g.get(l.vers.composant)?.broches.get(l.vers.broche)
  if (!de || !vers) return null
  if (l.trace) return `M${de.x} ${de.y} ${l.trace.map(([x, y]) => `L${x} ${y}`).join(' ')} L${vers.x} ${vers.y}`
  return getSmoothStepPath({ sourceX: de.x, sourceY: de.y, sourcePosition: POSITIONS[de.cote], targetX: vers.x, targetY: vers.y, targetPosition: POSITIONS[vers.cote], borderRadius: 0, offset: 10 })[0]
}

/** Rectangle qui contient tout le dessin, avec la place des étiquettes. */
function cadrage(g: Map<string, Geometrie>, doc: SchemaDoc): [number, number, number, number] {
  const xs: number[] = []
  const ys: number[] = []
  for (const { c, l, h } of g.values()) { xs.push(c.x - 70, c.x + l + 70); ys.push(c.y - 20, c.y + h + 20) }
  for (const li of doc.liaisons) for (const [x, y] of li.trace ?? []) { xs.push(x - 10, x + 10); ys.push(y - 10, y + 10) }
  if (!xs.length) return [0, 0, 400, 300]
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  // Marge en bas : la barre de zoom ne doit rien cacher.
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y + 90]
}

const rotation = (c: Composant, l: number, h: number) => ({ 0: '', 90: `translate(${h} 0) rotate(90)`, 180: `translate(${l} ${h}) rotate(180)`, 270: `translate(0 ${l}) rotate(270)` })[c.rotation]

interface Props { doc: SchemaDoc; sim: Sim; flux: boolean; agir: (id: string, phase: Phase) => void }

export function DessinDoc({ doc, sim, flux, agir }: Props) {
  const g = geometries(doc)
  // Un point de dérivation là où plusieurs fils partent de la même borne.
  const departs = new Map<string, number>()
  for (const l of doc.liaisons) for (const b of [l.de, l.vers]) departs.set(`${b.composant}|${b.broche}`, (departs.get(`${b.composant}|${b.broche}`) ?? 0) + 1)

  const contenu = (bulleSur: BulleSur) => (
    <>
      <g>
        {doc.liaisons.map((l) => {
          const d = chemin(l, g)
          if (!d) return null
          const f = sim.liaisons[l.id]
          const circule = flux && f?.etat === 'courant'
          return (
            <path
              key={l.id}
              data-fil={l.id}
              d={d}
              fill="none"
              stroke={couleurFil(f)}
              strokeWidth={f && f.etat !== 'repos' ? 2.8 : 2}
              strokeLinejoin="round"
              strokeLinecap="round"
              className={circule ? `${f.phase ? 'flux-puissance' : 'flux-commande'}${f.sens < 0 ? ' inverse' : ''}` : undefined}
            />
          )
        })}
      </g>
      {[...departs].filter(([, n]) => n > 1).map(([cle]) => {
        const [id, broche] = cle.split('|')
        const p = g.get(id!)?.broches.get(broche!)
        return p && <circle key={cle} cx={p.x} cy={p.y} r={3.5} fill="#94a3b8" />
      })}
      {[...g.values()].map(({ c, l, h, broches }) => {
        const symbole = trouverSymbole(c.type)
        const anim = sim.composants[c.id]
        const droit = symbole?.taille(c.proprietes) ?? { l, h }
        const teinte = anim?.actif ? '#4ade80' : '#cbd5e1'
        // Étiquette à gauche des petits symboles verticaux, à droite des symboles larges.
        const gauche = l <= 40 && h > l
        const x = gauche ? c.x - 6 : c.x + l + 6
        return (
          <g key={c.id} data-appareil={c.repere} data-actif={!!anim?.actif}>
            <g className="composant" transform={`translate(${c.x} ${c.y})`} color={teinte} fill="none" stroke="currentColor" strokeWidth={2}>
              <g transform={rotation(c, droit.l, droit.h)}>
                {symbole ? symbole.dessin(c.proprietes, anim) : <rect x={5} y={5} width={l - 10} height={h - 10} />}
              </g>
            </g>
            {[...broches.values()].map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={2.8} fill="#cbd5e1" />)}
            <text x={x} y={c.y + h / 2 - 2} textAnchor={gauche ? 'end' : 'start'} className="mono" fontSize={11} fontWeight={700} fill={couleurRepere(c)}>{c.repere}</text>
            {(anim?.texte || c.proprietes.valeur) && (
              <text x={x} y={c.y + h / 2 + 11} textAnchor={gauche ? 'end' : 'start'} className="mono" fontSize={9} fill={anim?.texte ? '#4ade80' : '#94a3b8'}>{anim?.texte || c.proprietes.valeur}</text>
            )}
          </g>
        )
      })}
      <g>
        {[...g.values()].map(({ c, l, h }) => {
          const regle = interaction(c)
          const nom = `${c.repere} — ${trouverSymbole(c.type)?.nom ?? c.type}`.replace(/^ — /, '')
          const etat = regle ? (sim.commandes[c.id] ?? regle.etats[0]) : sim.composants[c.id]?.actif ? 'actif' : undefined
          const bulle = bulleSur(nom, explicationDe(c.type)?.role, etat)
          if (!regle) return <rect key={c.id} x={c.x - 4} y={c.y} width={l + 8} height={h} rx={6} fill="rgba(0,0,0,0)" {...bulle} />
          const touche = (k: KeyboardEvent) => k.key === ' ' || k.key === 'Enter'
          const gestes = regle.genre === 'bouton'
            ? {
                onPointerDown: () => agir(c.id, 'bas'),
                onPointerUp: () => agir(c.id, 'haut'),
                onPointerCancel: () => agir(c.id, 'annule'),
                onKeyDown: (k: KeyboardEvent) => { if (touche(k) && !k.repeat) { k.preventDefault(); agir(c.id, 'bas') } },
                onKeyUp: (k: KeyboardEvent) => { if (touche(k)) { k.preventDefault(); agir(c.id, 'haut') } },
              }
            : {
                onClick: () => agir(c.id, 'haut'),
                onKeyDown: (k: KeyboardEvent) => { if (touche(k) && !k.repeat) { k.preventDefault(); agir(c.id, 'haut') } },
              }
          return (
            <g key={c.id} className="hotspot" role="button" tabIndex={0} aria-label={nom} {...gestes}>
              <rect x={c.x - 8} y={c.y + 4} width={l + 16} height={h - 8} rx={6} className="zone-touche" {...bulle} />
            </g>
          )
        })}
      </g>
    </>
  )

  return <Cadre viewBox={cadrage(g, doc)}>{contenu}</Cadre>
}

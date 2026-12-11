import type { ReactNode } from 'react'
import type { Domaine } from '../model/schemaDoc.ts'
import type { EtatComposant } from '../simulation/types.ts'

/** Aspect du composant pendant l'animation (contact fermé, vérin sorti…). */
export type Anim = EtatComposant | undefined

export type Cote = 'haut' | 'bas' | 'gauche' | 'droite'

/** Point de raccordement (broche ou orifice), en pixels dans le symbole non tourné. */
export interface Broche {
  id: string
  x: number
  y: number
  cote: Cote
}

export interface ChampPropriete {
  cle: string
  libelle: string
  defaut: string
  choix?: string[]
}

export type Proprietes = Record<string, string>

export interface Symbole {
  type: string
  nom: string
  domaine: Domaine
  /** Code de repère (-Q1, -K1…). Vide : pas de repère (terre, masse). */
  prefixe: string
  /** Un contact reprend le repère de la dernière bobine posée. */
  suitBobine?: boolean
  proprietes: ChampPropriete[]
  taille(p: Proprietes): { l: number; h: number }
  broches(p: Proprietes): Broche[]
  dessin(p: Proprietes, a?: Anim): ReactNode
}

interface Options {
  proprietes?: ChampPropriete[]
  suitBobine?: boolean
}

export function fabrique(domaine: Domaine) {
  return function symbole(
    type: string,
    nom: string,
    prefixe: string,
    [l, h]: [number, number],
    broches: Broche[],
    dessin: ReactNode | ((p: Proprietes, a?: Anim) => ReactNode),
    options: Options = {},
  ): Symbole {
    return {
      type,
      nom,
      domaine,
      prefixe,
      suitBobine: options.suitBobine,
      proprietes: options.proprietes ?? [],
      taille: () => ({ l, h }),
      broches: () => broches,
      dessin: typeof dessin === 'function' ? dessin : () => dessin,
    }
  }
}

export const haut = (id: string, x: number): Broche => ({ id, x, y: 0, cote: 'haut' })
export const bas = (id: string, x: number, h: number): Broche => ({ id, x, y: h, cote: 'bas' })
export const gauche = (id: string, y: number): Broche => ({ id, x: 0, y, cote: 'gauche' })
export const droite = (id: string, y: number, l: number): Broche => ({ id, x: l, y, cote: 'droite' })

/** Trait de dessin. */
export const P = ({ d, pointille }: { d: string; pointille?: boolean }) => (
  <path d={d} strokeDasharray={pointille ? '4 3' : undefined} />
)
/** Surface pleine (flèches, triangles). */
export const Plein = ({ d }: { d: string }) => <path d={d} fill="currentColor" />
export const T = ({ x, y, children, taille = 9, ancre = 'middle' }: { x: number; y: number; children: ReactNode; taille?: number; ancre?: 'start' | 'middle' | 'end' }) => (
  <text x={x} y={y} fontSize={taille} textAnchor={ancre} fill="currentColor" stroke="none">
    {children}
  </text>
)

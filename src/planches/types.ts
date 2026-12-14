// Une « planche » : un schéma dessiné à la main, au pixel près, avec ce qu'il faut pour l'animer.
// Format repris du simulateur d'origine.
export type Point = [number, number]

export interface Style {
  stroke?: string
  fill?: string
  strokeWidth?: number
  dash?: string
  opacity?: number
  fontSize?: number
  fontWeight?: number
  anchor?: 'start' | 'middle' | 'end'
}

export type Forme = { style?: Style; when?: string; whenStyle?: Style; layer?: 'under' } & (
  | { type: 'line'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'rect'; x: number; y: number; width: number; height: number; rx?: number }
  | { type: 'circle'; cx: number; cy: number; r: number }
  | { type: 'polyline' | 'polygon'; points: Point[] }
  | { type: 'text'; x: number; y: number; text: string }
)

export interface Contact { x: number; y1: number; y2: number; a: string; b: string; closed: string; /** Liaison logique, non dessinée. */ cache?: boolean; nc?: boolean; push?: string; name?: string; desc?: string }

export interface Charge {
  id: string
  a: string
  b: string
  draw?: { kind: 'coil'; x: number; y: number; w: number; h: number; color: string; onFill: string; onStroke: string; label: string } | { kind: 'lamp'; cx: number; cy: number; color: string }
  logOn?: string
  logOff?: string
  name?: string
  desc?: string
}

export interface Moteur { id: string; cx: number; cy: number; r: number; u: string; v: string; w: string; /** Moteur à 6 bornes : il ne tourne que couplé en étoile ou en triangle. */ u2?: string; v2?: string; w2?: string; label: string; labels: { fwd: string; rev: string; stop: string; short: string }; name?: string; desc?: string }

export type Ton = 'stop' | 'start' | 'start2' | 'fault' | 'main' | 'lock'

export interface Entree {
  id: string
  /** hold : actionné tant qu'on appuie ; toggle : change à chaque clic. */
  kind: 'hold' | 'toggle'
  tone: Ton
  label: string
  place?: 'header' | 'toolbar'
  default?: boolean
  onLabel?: string
  offLabel?: string
  hits?: [number, number, number, number][]
  logOn?: string
  logOff?: string
  warnIf?: { when: string; msg: string }
  /** Coup-de-poing : reste enfoncé jusqu'au clic suivant (déverrouillage). */
  verrouille?: boolean
  /** Toujours actif : affiché, mais impossible à désactiver (sécurité). */
  fixe?: boolean
  name?: string
  desc?: string
}

export interface Planche {
  id: string
  name: string
  title?: string
  description: string
  hint: string
  viewBox: [number, number, number, number]
  legend: { color: string; label: string }[]
  notes: string[]
  sources: { id: string; net: string; color: string; carryColor?: string; phase?: number; when?: string; label: string }[]
  wires: { net: string; pts: Point[] }[]
  dots: Point[]
  contacts: Contact[]
  loads: Charge[]
  motors: Moteur[]
  /** Temporisations : « id » devient vrai quand « de » est resté alimenté pendant « ms ». */
  tempos?: { id: string; de: string; ms: number; log: string }[]
  /** Texte de la pastille : la première ligne dont la condition est vraie (sans condition : toujours). */
  etats?: { when?: string; texte: string; ton: 'defaut' | 'marche' | 'coupe' | 'attente' }[]
  /** Cartes « État des composants » propres à ce schéma. */
  voyants?: { titre: string; when: string; oui: string; non: string; mauvais?: boolean }[]
  inputs: Entree[]
  shapes: Forme[]
  tips: { x: number; y: number; w: number; h: number; title: string; text: string; ref?: string }[]
}

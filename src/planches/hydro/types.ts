// Planches hydrauliques : appareils placés au pixel, tuyauteries, curseurs. Format repris du simulateur d'origine.
import type { Entree, Point } from '../types.ts'

export type TypePiece = 'tank' | 'pump' | 'relief' | 'throttle' | 'filter' | 'gauge' | 'hmotor' | 'cyl' | 'dcv' | 'check' | 'accu' | 'valve'

export interface Case { name: string; when?: string; label?: string; default?: boolean; links: [Orifice, Orifice | null][] }
export type Orifice = 'P' | 'T' | 'A' | 'B'

export interface Piece {
  id: string
  type: TypePiece
  x: number
  y: number
  name: string
  desc: string
  rot?: number
  r?: number
  w?: number
  h?: number
  s?: number
  net?: string
  in?: string
  out?: string
  a?: string
  b?: string
  flow?: string
  run?: string
  setting?: string
  /** Tarage fixe d'un limiteur, sans curseur. */
  tare?: number
  opening?: string
  max?: number
  bore?: number
  rod?: number
  stroke?: number
  load?: string
  loadRet?: number
  init?: number
  disp?: number
  ports?: Record<Orifice, string>
  positions?: Case[]
}

export interface Curseur { id: string; kind: 'range'; min: number; max: number; step: number; default: number; unit: string; label: string }

export interface PlancheHydro {
  id: string
  name: string
  description: string
  hint: string
  viewBox: [number, number, number, number]
  pmax: number
  parts: Piece[]
  wires: { net: string; pts: Point[] }[]
  dots: Point[]
  inputs: (Entree | Curseur)[]
  legend: { color: string; label: string }[]
  notes: string[]
}

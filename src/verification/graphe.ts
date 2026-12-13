// Connexions d'un schéma : fils, et traversée des appareils qui laissent passer le courant (ou le fluide).
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'

export type Paires = [string, string][]
export type Passant = (c: Composant) => Paires

const POLES: Paires = [['1', '2'], ['3', '4'], ['5', '6']]
const DEUX_BROCHES: Record<string, [string, string]> = {
  fusible: ['1', '2'],
  'fusible-carte': ['1', '2'],
  borne: ['1', '2'],
  'bp-no': ['13', '14'],
  'bp-nf': ['11', '12'],
  'arret-urgence': ['11', '12'],
  selecteur: ['13', '14'],
  'contact-no': ['13', '14'],
  'contact-nf': ['21', '22'],
  'contact-thermique': ['95', '96'],
  'contact-thermique-no': ['97', '98'],
  'contact-tempo': ['17', '18'],
  'contact-tempo-nf': ['55', '56'],
  'fin-de-course': ['13', '14'],
  'module-securite': ['13', '14'],
}
const TRIPOLAIRES = new Set(['sectionneur', 'disjoncteur', 'disjoncteur-moteur', 'contacts-puissance', 'relais-thermique'])
/** Éléments toujours « fermés » : un fusible ou une borne ne coupent pas. */
const TOUJOURS_FERMES = new Set(['fusible', 'fusible-carte', 'borne'])

/** Appareils électriques qui laissent (peut-être) passer le courant d'une broche à l'autre. */
export const passantElec: Passant = (c) => {
  if (TRIPOLAIRES.has(c.type)) return POLES
  if (c.type === 'differentiel') return [['1', '2'], ['N', "N'"]]
  const p = DEUX_BROCHES[c.type]
  return p ? [p] : []
}

/** Seulement ce qui ne coupe jamais : sert à trouver les vrais courts-circuits. */
export const passantFixe: Passant = (c) => (TOUJOURS_FERMES.has(c.type) ? passantElec(c) : [])
export const aucun: Passant = () => []

const PASSANT_HYDRO = new Set(['filtre', 'robinet', 'clapet', 'regulateur-debit'])
export const passantHydro: Passant = (c) => (PASSANT_HYDRO.has(c.type) ? (c.type === 'clapet' || c.type === 'regulateur-debit' ? [['B', 'A']] : [['A', 'B']]) : [])

export const cle = (id: string, broche: string) => `${id}:${broche}`

export class Graphe {
  private adj = new Map<string, string[]>()
  private parId: Map<string, Composant>

  constructor(
    readonly doc: SchemaDoc,
    passant: Passant,
    /** Appareils à ne pas traverser (protections, contacts à couper…). */
    bloque: (c: Composant) => boolean = () => false,
  ) {
    this.parId = new Map(doc.composants.map((c) => [c.id, c]))
    const lier = (a: string, b: string) => {
      this.adj.set(a, [...(this.adj.get(a) ?? []), b])
      this.adj.set(b, [...(this.adj.get(b) ?? []), a])
    }
    for (const l of doc.liaisons) lier(cle(l.de.composant, l.de.broche), cle(l.vers.composant, l.vers.broche))
    for (const c of doc.composants) {
      if (bloque(c)) continue
      for (const [a, b] of passant(c)) lier(cle(c.id, a), cle(c.id, b))
    }
  }

  composant(noeud: string): Composant | undefined {
    return this.parId.get(noeud.slice(0, noeud.indexOf(':')))
  }

  broche(noeud: string): string {
    return noeud.slice(noeud.indexOf(':') + 1)
  }

  /** Tout ce qui est relié aux points de départ (départs compris). */
  atteint(departs: Iterable<string>): Set<string> {
    const vus = new Set<string>(departs)
    const file = [...vus]
    for (let i = 0; i < file.length; i++) {
      for (const v of this.adj.get(file[i]!) ?? []) {
        if (!vus.has(v)) {
          vus.add(v)
          file.push(v)
        }
      }
    }
    return vus
  }

  /** Plus court chemin (liste de broches) entre un des départs et un des arrivées ; null s'il n'y en a pas. */
  chemin(departs: Iterable<string>, arrivees: Set<string>): string[] | null {
    const pere = new Map<string, string | null>()
    const file: string[] = []
    for (const d of departs) {
      pere.set(d, null)
      file.push(d)
    }
    for (let i = 0; i < file.length; i++) {
      const n = file[i]!
      if (arrivees.has(n)) {
        const res: string[] = []
        for (let x: string | null | undefined = n; x != null; x = pere.get(x)) res.push(x)
        return res.reverse()
      }
      for (const v of this.adj.get(n) ?? []) {
        if (!pere.has(v)) {
          pere.set(v, n)
          file.push(v)
        }
      }
    }
    return null
  }

  /** Une broche est-elle reliée à au moins une autre ? */
  relie(noeud: string): boolean {
    return (this.adj.get(noeud)?.length ?? 0) > 0
  }
}

/** Y a-t-il parmi ces points de raccordement une broche d'un composant qui répond au test ? */
export function contient(g: Graphe, noeuds: Set<string>, test: (c: Composant, broche: string) => boolean): Composant[] {
  const trouves = new Map<string, Composant>()
  for (const n of noeuds) {
    const c = g.composant(n)
    if (c && test(c, g.broche(n))) trouves.set(c.id, c)
  }
  return [...trouves.values()]
}

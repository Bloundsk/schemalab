import type { EtatProgramme } from '../automate/executer.ts'

/** Ce que l'utilisateur a réglé en touchant les éléments (id du composant → état choisi). */
export type Commandes = Record<string, string>

/** Aspect d'un composant pendant l'animation. */
export interface EtatComposant {
  /** Contact fermé (conduit) */
  ferme?: boolean
  /** Bobine alimentée, voyant allumé, moteur qui tourne… */
  actif?: boolean
  /** Position d'un vérin : 0 = rentré, 1 = sorti */
  position?: number
  /** Petit texte affiché à côté du composant */
  texte?: string
  /** Moteur triphasé : sens de rotation, selon l'ordre des phases. */
  sens?: 'horaire' | 'inverse'
}

export interface FluxLiaison {
  /** courant = ça circule ; vivant = sous tension / sous pression sans circulation ; repos = rien */
  etat: 'courant' | 'vivant' | 'repos'
  teinte: 'pos' | 'neg' | 'ac' | 'pression' | 'retour' | null
  /** 1 : de la borne « de » vers la borne « vers » ; -1 : l'inverse */
  sens: 1 | -1
  /** Numéro de phase (L1, L2, L3) quand le fil n'en porte qu'une. */
  phase?: 1 | 2 | 3
}

export interface ResultatSim {
  composants: Record<string, EtatComposant>
  liaisons: Record<string, FluxLiaison>
  alertes: string[]
  /** Temps (ms) avant le prochain changement tout seul (minuterie, fin de course d'un vérin). */
  prochain: number | null
}

/** Programme d'automate en cours d'exécution (schéma électrique relié, ou automate seul). */
export interface SimAutomate {
  etat: EtatProgramme
  /** Entrées vues par le programme, par adresse. */
  entrees: Record<string, boolean>
  /** Sorties écrites par le programme, par adresse. */
  sorties: Record<string, boolean>
}

export interface Sim extends ResultatSim {
  automate?: SimAutomate
  commandes: Commandes
  /** Temps écoulé (ms) pour chaque temporisation alimentée. */
  minuteurs: Record<string, number>
  /** Bobines alimentées (id du composant). */
  excites: Record<string, boolean>
  /** Position des vérins (0..1) */
  positions: Record<string, number>
  /** Accumulateurs chargés */
  charges: Record<string, boolean>
  /** Phrases décrivant ce qui vient de changer. */
  phrases: string[]
}

/** Durée d'une temporisation écrite comme « 8 s », « 500 ms », « 2 min ». */
export function dureeMs(texte: string | undefined, defaut = 5000): number {
  const m = /(\d+(?:[.,]\d+)?)\s*(ms|min|s)?/i.exec(texte ?? '')
  if (!m) return defaut
  const v = parseFloat(m[1]!.replace(',', '.'))
  const unite = (m[2] ?? 's').toLowerCase()
  return Math.round(unite === 'ms' ? v : unite === 'min' ? v * 60_000 : v * 1000)
}

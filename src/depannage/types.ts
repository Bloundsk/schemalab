// Dépannage guidé : données d'une intervention, gardées sur l'appareil.
export type Niveau = 'decouverte' | 'pro'
export type Energie = 'electrique' | 'hydraulique' | 'electronique' | 'mecanique'
export type Resultat = 'conforme' | 'non-conforme' | 'impossible'

/** Réponse à un test du diagnostic (j = numéro du test). */
export interface Reponse {
  j: number
  r: Resultat
  /** Valeur lue, si la personne a voulu la noter. */
  valeur?: string
  le: string
}

export type Etape = 'consignation' | 'diagnostic' | 'conclusion' | 'termine'

export interface Intervention {
  id: string
  /** Compte qui garde cette intervention sur l'appareil. */
  compte: string
  projetId: string
  projetNom: string
  machine: string
  creeLe: string
  termineLe: string | null
  niveau: Niveau
  /** Phrase de la panne, ex. « Le moteur -M1 ne démarre pas ». */
  symptome: string
  symptomeId: string
  etape: Etape
  /** Consignation : numéros des étapes cochées. */
  consignation: number[]
  reponses: Reponse[]
  /** Observations cochées en mode Découverte (numéros). */
  constats: number[]
  cause: string
  action: string
  notes: string
  intervenant: string
  /** « claude » si la conclusion vient d'une réponse collée de Claude (validée par la personne). */
  origine: 'appli' | 'claude'
}

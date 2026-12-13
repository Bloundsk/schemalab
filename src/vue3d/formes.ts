// Formes 3D volontairement simples (boîtes, cylindres) : elles aident à comprendre, elles ne remplacent pas un plan d'implantation.
export type Genre = 'boite' | 'cylindre' | 'moteur' | 'verin' | 'pompe' | 'led' | 'reservoir' | 'accumulateur'

export interface Forme {
  genre: Genre
  /** Largeur, hauteur, profondeur (unités de la scène : 1 ≈ 40 px du schéma, ≈ 4 cm en armoire). */
  t: [number, number, number]
  couleur: string
}

const BOITE_MODULE: Forme = { genre: 'boite', t: [0.9, 1.5, 0.8], couleur: '#9ca3af' }

const FORMES: Record<string, Forme> = {
  masse: { genre: 'cylindre', t: [0.5, 0.08, 0.5], couleur: '#9ca3af' },
  terre: { genre: 'cylindre', t: [0.5, 0.08, 0.5], couleur: '#16a34a' },
  // Armoire
  sectionneur: { genre: 'boite', t: [1.4, 1.6, 0.9], couleur: '#facc15' },
  disjoncteur: { genre: 'boite', t: [1.2, 1.5, 0.8], couleur: '#6b7280' },
  'disjoncteur-moteur': { genre: 'boite', t: [1.0, 1.5, 0.8], couleur: '#4b5563' },
  differentiel: { genre: 'boite', t: [1.0, 1.5, 0.8], couleur: '#9ca3af' },
  fusible: { genre: 'cylindre', t: [0.35, 0.9, 0.35], couleur: '#d6d3d1' },
  'relais-thermique': { genre: 'boite', t: [1.1, 1.2, 0.8], couleur: '#2563eb' },
  'bobine-contacteur': { genre: 'boite', t: [1.3, 1.8, 1.0], couleur: '#374151' },
  relais: { genre: 'boite', t: [0.7, 1.2, 0.8], couleur: '#0ea5e9' },
  'bobine-tempo': { genre: 'boite', t: [0.8, 1.3, 0.8], couleur: '#7c3aed' },
  'module-securite': { genre: 'boite', t: [1.1, 1.6, 0.9], couleur: '#eab308' },
  'alimentation-24v': { genre: 'boite', t: [1.6, 1.8, 1.0], couleur: '#16a34a' },
  transformateur: { genre: 'boite', t: [1.6, 1.6, 1.1], couleur: '#78716c' },
  variateur: { genre: 'boite', t: [1.8, 2.4, 1.1], couleur: '#1d4ed8' },
  'automate-entrees': { genre: 'boite', t: [1.1, 2.0, 0.9], couleur: '#0f766e' },
  'automate-sorties': { genre: 'boite', t: [1.1, 2.0, 0.9], couleur: '#115e59' },
  borne: { genre: 'boite', t: [0.45, 1.0, 0.6], couleur: '#a8a29e' },
  reseau: { genre: 'boite', t: [1.6, 0.9, 0.8], couleur: '#dc2626' },
  // Pupitre (porte)
  'bp-no': { genre: 'cylindre', t: [0.7, 0.35, 0.7], couleur: '#16a34a' },
  'bp-nf': { genre: 'cylindre', t: [0.7, 0.35, 0.7], couleur: '#dc2626' },
  'arret-urgence': { genre: 'cylindre', t: [1.0, 0.5, 1.0], couleur: '#dc2626' },
  selecteur: { genre: 'cylindre', t: [0.7, 0.4, 0.7], couleur: '#111827' },
  voyant: { genre: 'led', t: [0.7, 0.3, 0.7], couleur: '#f59e0b' },
  // Terrain
  moteur: { genre: 'moteur', t: [1.6, 1.2, 1.2], couleur: '#2563eb' },
  'moteur-6-bornes': { genre: 'moteur', t: [1.8, 1.3, 1.3], couleur: '#1d4ed8' },
  'fin-de-course': { genre: 'boite', t: [0.6, 0.6, 0.6], couleur: '#f97316' },
  'capteur-inductif': { genre: 'cylindre', t: [0.35, 1.0, 0.35], couleur: '#a3a3a3' },
  'capteur-photo': { genre: 'boite', t: [0.5, 0.5, 0.8], couleur: '#a3a3a3' },
  connecteur: { genre: 'boite', t: [0.6, 0.4, 0.5], couleur: '#a8a29e' },
  // Hydraulique
  pompe: { genre: 'pompe', t: [1.6, 1.4, 1.4], couleur: '#0369a1' },
  'moteur-hydraulique': { genre: 'moteur', t: [1.4, 1.1, 1.1], couleur: '#0369a1' },
  'verin-double': { genre: 'verin', t: [3.4, 0.6, 0.6], couleur: '#475569' },
  'verin-simple': { genre: 'verin', t: [3.0, 0.55, 0.55], couleur: '#475569' },
  reservoir: { genre: 'reservoir', t: [2.0, 1.2, 1.6], couleur: '#78716c' },
  accumulateur: { genre: 'accumulateur', t: [0.8, 1.6, 0.8], couleur: '#ca8a04' },
  'limiteur-pression': { genre: 'boite', t: [0.8, 0.9, 0.8], couleur: '#b91c1c' },
  'reducteur-pression': { genre: 'boite', t: [0.8, 0.9, 0.8], couleur: '#c2410c' },
  filtre: { genre: 'cylindre', t: [0.7, 1.2, 0.7], couleur: '#65a30d' },
  robinet: { genre: 'boite', t: [0.7, 0.7, 0.7], couleur: '#dc2626' },
  clapet: { genre: 'cylindre', t: [0.5, 0.8, 0.5], couleur: '#7c3aed' },
  'clapet-pilote': { genre: 'cylindre', t: [0.6, 0.9, 0.6], couleur: '#7c3aed' },
  'regulateur-debit': { genre: 'boite', t: [0.7, 0.8, 0.7], couleur: '#0891b2' },
  manometre: { genre: 'cylindre', t: [0.6, 0.3, 0.6], couleur: '#e5e7eb' },
  pressostat: { genre: 'boite', t: [0.7, 0.8, 0.7], couleur: '#a3a3a3' },
  'distributeur-42-manuel': { genre: 'boite', t: [1.8, 0.8, 1.0], couleur: '#0f766e' },
  'distributeur-42-electrique': { genre: 'boite', t: [2.0, 0.8, 1.0], couleur: '#0f766e' },
  'distributeur-43-manuel': { genre: 'boite', t: [2.2, 0.8, 1.0], couleur: '#0f766e' },
  'distributeur-43-electrique': { genre: 'boite', t: [2.6, 0.8, 1.0], couleur: '#0f766e' },
  // Électronique (composants posés sur la carte)
  resistance: { genre: 'cylindre', t: [0.9, 0.22, 0.22], couleur: '#d4a373' },
  condensateur: { genre: 'cylindre', t: [0.5, 0.6, 0.5], couleur: '#facc15' },
  'condensateur-polarise': { genre: 'cylindre', t: [0.6, 1.0, 0.6], couleur: '#1e3a8a' },
  bobine: { genre: 'cylindre', t: [0.7, 0.6, 0.7], couleur: '#b45309' },
  diode: { genre: 'cylindre', t: [0.8, 0.22, 0.22], couleur: '#111827' },
  zener: { genre: 'cylindre', t: [0.8, 0.22, 0.22], couleur: '#111827' },
  led: { genre: 'led', t: [0.5, 0.45, 0.5], couleur: '#ef4444' },
  npn: { genre: 'boite', t: [0.6, 0.5, 0.4], couleur: '#111827' },
  pnp: { genre: 'boite', t: [0.6, 0.5, 0.4], couleur: '#111827' },
  mosfet: { genre: 'boite', t: [0.8, 0.9, 0.35], couleur: '#111827' },
  regulateur: { genre: 'boite', t: [1.0, 1.1, 0.4], couleur: '#111827' },
  optocoupleur: { genre: 'boite', t: [1.1, 0.4, 0.8], couleur: '#111827' },
  'relais-carte': { genre: 'boite', t: [1.2, 1.0, 0.9], couleur: '#2563eb' },
  quartz: { genre: 'boite', t: [0.6, 0.35, 0.3], couleur: '#d4d4d8' },
  'fusible-carte': { genre: 'cylindre', t: [0.8, 0.3, 0.3], couleur: '#d6d3d1' },
  'circuit-integre': { genre: 'boite', t: [1.4, 0.3, 0.8], couleur: '#111827' },
}

export const formeDe = (type: string): Forme => FORMES[type] ?? BOITE_MODULE

/** Appareils qui ne sont qu'un contact ou un repère : ils font partie d'un autre appareil, on ne les dessine pas en armoire. */
export const INVISIBLES_ARMOIRE = new Set(['contacts-puissance', 'contact-no', 'contact-nf', 'contact-tempo', 'contact-tempo-nf', 'contact-thermique', 'contact-thermique-no', 'terre', 'masse'])

export type Zone = 'rail-protection' | 'rail-commande' | 'rail-alim' | 'pupitre' | 'terrain'

export function zoneArmoire(type: string): Zone | null {
  if (INVISIBLES_ARMOIRE.has(type)) return null
  if (['sectionneur', 'disjoncteur', 'disjoncteur-moteur', 'differentiel', 'fusible', 'relais-thermique'].includes(type)) return 'rail-protection'
  if (['bobine-contacteur', 'relais', 'bobine-tempo', 'module-securite'].includes(type)) return 'rail-commande'
  if (['bp-no', 'bp-nf', 'arret-urgence', 'selecteur', 'voyant'].includes(type)) return 'pupitre'
  if (['moteur', 'moteur-6-bornes', 'fin-de-course', 'capteur-inductif', 'capteur-photo', 'connecteur'].includes(type)) return 'terrain'
  return 'rail-alim'
}

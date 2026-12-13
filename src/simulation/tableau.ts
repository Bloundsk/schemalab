// Tableau de bord de l'animation : état général, boutons de commande et état de chaque appareil.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { interaction, nomDe, type Sim } from './index.ts'

export type Ton = 'repos' | 'marche' | 'defaut'
export interface Etat { texte: string; ton: Ton }

/** La pastille en haut de l'écran : ce qui se passe, en quelques mots. Le plus grave d'abord. */
export function etatGeneral(doc: SchemaDoc, sim: Sim): Etat {
  if (sim.alertes.some((a) => a.startsWith('Court-circuit'))) return { texte: 'Court-circuit', ton: 'defaut' }
  const commande = (type: string, etat: string) => doc.composants.find((c) => c.type === type && sim.commandes[c.id] === etat)
  const thermique = commande('relais-thermique', 'declenche')
  if (thermique) return { texte: `Défaut thermique ${thermique.repere}`.trim(), ton: 'defaut' }
  const urgence = commande('arret-urgence', 'enfonce')
  if (urgence) return { texte: 'Arrêt d’urgence enfoncé', ton: 'defaut' }
  const actifs = (types: string[]) => doc.composants.filter((c) => types.includes(c.type) && sim.composants[c.id]?.actif)
  const moteurs = actifs(['moteur', 'moteur-6-bornes', 'moteur-hydraulique'])
  if (moteurs.length) {
    const m = moteurs[0]!
    const detail = sim.composants[m.id]?.texte
    return { texte: `${nomDe(m)} en marche${detail ? ` : ${detail}` : ''}`, ton: 'marche' }
  }
  const verin = doc.composants.find((c) => c.type.startsWith('verin') && ['sort', 'rentre'].includes(sim.composants[c.id]?.texte ?? ''))
  if (verin) return { texte: `${nomDe(verin)} ${sim.composants[verin.id]!.texte}`, ton: 'marche' }
  if (actifs(['bobine-contacteur', 'relais', 'relais-carte', 'led', 'pompe']).length) return { texte: 'En fonctionnement', ton: 'marche' }
  return { texte: 'À l’arrêt', ton: 'repos' }
}

export type Couleur = 'arret' | 'marche' | 'marche2' | 'defaut' | 'principal' | 'autre'

export interface Commande {
  id: string
  repere: string
  /** Texte du bouton. */
  libelle: string
  couleur: Couleur
  /** bouton : actionné tant qu'on appuie ; les autres changent à chaque clic. */
  maintenu: boolean
  actif: boolean
}

const FONCTIONS: Record<string, string> = {
  'arret-urgence': 'Urgence',
  'relais-thermique': 'Défaut',
  selecteur: 'Sélecteur',
  sectionneur: 'Sectionneur',
  disjoncteur: 'Disjoncteur',
  'disjoncteur-moteur': 'Disjoncteur',
}

/** Un bouton de commande par appareil que l'on peut manœuvrer, dans l'ordre de lecture du plan. */
export function commandes(doc: SchemaDoc, sim: Sim): Commande[] {
  const vus = new Set<string>()
  let marches = 0
  return doc.composants.flatMap((c): Commande[] => {
    const regle = interaction(c)
    if (!regle) return []
    const cle = c.repere ? `${c.type}:${c.repere}` : c.id
    if (vus.has(cle)) return []
    vus.add(cle)
    const couleur: Couleur =
      c.type === 'bp-nf' || c.type === 'arret-urgence' ? 'arret'
      : c.type === 'bp-no' ? (marches++ ? 'marche2' : 'marche')
      : c.type === 'relais-thermique' ? 'defaut'
      : ['sectionneur', 'disjoncteur', 'disjoncteur-moteur'].includes(c.type) ? 'principal'
      : 'autre'
    const etat = sim.commandes[c.id] ?? regle.etats[0]!
    const fonction = c.type === 'bp-no' || c.type === 'bp-nf' ? c.proprietes.valeur : FONCTIONS[c.type]
    return [{
      id: c.id,
      repere: c.repere,
      libelle: [c.repere || nomDe(c), fonction].filter(Boolean).join(' · '),
      couleur,
      maintenu: regle.genre === 'bouton',
      actif: etat !== regle.etats[0],
    }]
  })
}

export interface Carte extends Etat {
  id: string
  repere: string
}

function etatDe(c: Composant, sim: Sim): Etat | null {
  const e = sim.composants[c.id] ?? {}
  const cmd = sim.commandes[c.id]
  const oui = (actif: boolean | undefined, si: string, sinon: string): Etat => ({ texte: actif ? si : sinon, ton: actif ? 'marche' : 'repos' })
  switch (c.type) {
    case 'moteur': case 'moteur-6-bornes': case 'moteur-hydraulique': return oui(e.actif, e.texte ?? 'Tourne', 'Arrêté')
    case 'bobine-contacteur': case 'relais': case 'relais-carte': case 'bobine-tempo': case 'module-securite': return oui(e.actif, 'Enclenché', 'Au repos')
    case 'voyant': case 'led': return oui(e.actif, 'Allumé', 'Éteint')
    case 'pompe': return oui(e.actif, 'En marche', 'Arrêtée')
    case 'verin-double': case 'verin-simple': return { texte: e.texte ?? (e.position === 1 ? 'Sorti' : 'Rentré'), ton: e.position ? 'marche' : 'repos' }
    case 'sectionneur': case 'disjoncteur': case 'disjoncteur-moteur': return cmd === 'ouvert' ? { texte: 'Ouvert', ton: 'repos' } : { texte: 'Fermé', ton: 'marche' }
    case 'relais-thermique': return cmd === 'declenche' ? { texte: 'Déclenché', ton: 'defaut' } : { texte: 'Normal', ton: 'repos' }
    case 'arret-urgence': return cmd === 'enfonce' ? { texte: 'Enfoncé', ton: 'defaut' } : { texte: 'Déverrouillé', ton: 'repos' }
    case 'alimentation-24v': return oui(e.actif, 'Sous tension', 'Hors tension')
    default: return null
  }
}

/** Une carte par appareil qui a un état (un seul par repère et par nature). */
export function cartes(doc: SchemaDoc, sim: Sim): Carte[] {
  const vues = new Set<string>()
  return doc.composants.flatMap((c): Carte[] => {
    const etat = etatDe(c, sim)
    if (!etat) return []
    const cle = c.repere ? `${c.type}:${c.repere}` : c.id
    if (vues.has(cle)) return []
    vues.add(cle)
    return [{ id: c.id, repere: c.repere || nomDe(c), ...etat }]
  })
}

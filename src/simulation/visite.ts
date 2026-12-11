// Visite guidée générée à partir du schéma lui-même, sans IA : de la source jusqu'aux récepteurs.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { trouverSymbole } from '../symboles/index.ts'
import { explicationDe } from './explications.ts'

export interface EtapeVisite {
  /** Composant à surligner ; null pour les étapes d'introduction et de conclusion. */
  composant: string | null
  titre: string
  texte: string
}

const MASQUES = new Set(['terre', 'masse', 'borne'])

const nomSymbole = (c: Composant) => trouverSymbole(c.type)?.nom ?? c.type

function pointsDeDepart(doc: SchemaDoc): Composant[] {
  const par = (...types: string[]) => doc.composants.filter((c) => types.includes(c.type))
  if (doc.domaine === 'hydraulique') {
    // On commence au réservoir qui alimente la pompe, comme l'huile.
    const pompe = par('pompe')[0]
    if (pompe) {
      const voisins = new Map<string, string[]>()
      for (const l of doc.liaisons) {
        voisins.set(l.de.composant, [...(voisins.get(l.de.composant) ?? []), l.vers.composant])
        voisins.set(l.vers.composant, [...(voisins.get(l.vers.composant) ?? []), l.de.composant])
      }
      const aspiration = doc.liaisons.filter((l) => (l.de.composant === pompe.id && l.de.broche === 'S') || (l.vers.composant === pompe.id && l.vers.broche === 'S'))
      const premier: string | undefined = aspiration.map((l) => (l.de.composant === pompe.id ? l.vers.composant : l.de.composant))[0]
      const chaine: Composant[] = []
      const vus = new Set([pompe.id])
      let courant: string | undefined = premier
      while (courant && !vus.has(courant)) {
        vus.add(courant)
        const c = doc.composants.find((x) => x.id === courant)
        if (!c) break
        chaine.unshift(c)
        courant = c.type === 'reservoir' ? undefined : (voisins.get(courant) ?? []).find((v) => !vus.has(v))
      }
      return [...chaine, pompe]
    }
  }
  const sources = par('reseau', 'alimentation-24v', 'transformateur')
  const connecteur = par('connecteur').filter((c) => c.proprietes.role === 'Entrée' || c.proprietes.valeur?.startsWith('Entrée'))
  return (sources.length ? sources : connecteur.length ? connecteur : doc.composants.slice(0, 1)).slice(0, 1)
}

/** Ordre de visite : en largeur depuis la source, composants masqués exclus. */
export function ordreDeVisite(doc: SchemaDoc): Composant[] {
  const voisins = new Map<string, string[]>()
  for (const l of doc.liaisons) {
    voisins.set(l.de.composant, [...(voisins.get(l.de.composant) ?? []), l.vers.composant])
    voisins.set(l.vers.composant, [...(voisins.get(l.vers.composant) ?? []), l.de.composant])
  }
  const parId = new Map(doc.composants.map((c) => [c.id, c]))
  const ordre: Composant[] = []
  const vus = new Set<string>()
  const file: string[] = []
  const visiter = (c: Composant) => {
    if (vus.has(c.id)) return
    vus.add(c.id)
    file.push(c.id)
  }
  const departs = pointsDeDepart(doc)
  departs.forEach(visiter)
  // Les points de départ (réservoir → pompe…) sont visités dans l'ordre donné.
  for (const d of departs) ordre.push(d)
  for (let i = 0; i < file.length; i++) {
    const suivants = (voisins.get(file[i]!) ?? [])
      .map((id) => parId.get(id)!)
      .filter((c) => c && !vus.has(c.id))
      .sort((a, b) => a.y - b.y || a.x - b.x)
    for (const c of suivants) {
      visiter(c)
      ordre.push(c)
    }
  }
  // Composants isolés : à la fin, dans l'ordre de lecture.
  for (const c of [...doc.composants].sort((a, b) => a.y - b.y || a.x - b.x)) if (!vus.has(c.id)) ordre.push(c)
  return ordre.filter((c) => !MASQUES.has(c.type))
}

const INTRO_DOMAINE = {
  electrique: 'Ce schéma est électrique. L’énergie part de la source, traverse des protections, des commandes, puis arrive aux récepteurs : moteurs, bobines, voyants.',
  hydraulique: 'Ce schéma est hydraulique. L’huile part du réservoir, la pompe la met sous pression, des distributeurs l’aiguillent, et elle fait travailler les vérins avant de revenir au réservoir.',
  electronique: 'Ce schéma est électronique. Le courant entre par un connecteur, traverse des composants qui le protègent et le stabilisent, puis alimente la charge.',
  automate: 'Ce schéma concerne un automate.',
} as const

export function creerVisite(doc: SchemaDoc): EtapeVisite[] {
  const etapes: EtapeVisite[] = [
    {
      composant: null,
      titre: 'Avant de commencer',
      texte:
        `${INTRO_DOMAINE[doc.domaine]} Cette visite explique le schéma, elle ne remplace pas une formation. ` +
        'Avant toute intervention réelle sur une machine : consignation de toutes les énergies, vérification d’absence de tension, et travail par une personne habilitée. En cas de doute, demandez à une personne habilitée.',
    },
  ]
  for (const c of ordreDeVisite(doc)) {
    const e = explicationDe(c.type)
    const valeur = c.proprietes.valeur ? ` Valeur indiquée : ${c.proprietes.valeur}.` : ''
    const nom = nomSymbole(c)
    etapes.push({
      composant: c.id,
      titre: c.repere ? `${nom} ${c.repere}` : nom,
      texte: `${nom}${c.repere ? `, repère ${c.repere}` : ''}. ${e.analogie} ${e.role}${valeur}`,
    })
  }
  etapes.push({
    composant: null,
    titre: 'Fin de la visite',
    texte:
      'Vous avez parcouru le schéma de la source jusqu’aux récepteurs. Essayez maintenant : touchez les éléments entourés en orange, et regardez le courant ou l’huile circuler.',
  })
  return etapes
}

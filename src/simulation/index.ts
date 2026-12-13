import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { trouverSymbole } from '../symboles/index.ts'
import { DUREE_COURSE, simulerHydro } from './hydraulique.ts'
import { estBobine, estSource, simulerElec } from './electrique.ts'
import { cycle, etatInitial, PERIODE_CYCLE_MS, type EtatProgramme } from '../automate/executer.ts'
import type { Programme } from '../model/programme.ts'
import { dureeMs, type Sim, type SimAutomate } from './types.ts'

export type { Sim } from './types.ts'

export const MENTION = 'Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel.'

export interface Interaction {
  genre: 'bouton' | 'bascule' | 'cycle'
  /** Le premier est l'état de repos / par défaut. */
  etats: string[]
  /** Court texte qui dit quoi faire. */
  invite: string
}

/** Ce qu'on peut toucher dans l'animation ; null si le composant n'est pas manipulable. */
export function interaction(c: Composant): Interaction | null {
  switch (c.type) {
    case 'bp-no': case 'bp-nf': return { genre: 'bouton', etats: ['repos', 'appuye'], invite: 'Maintenez appuyé' }
    case 'arret-urgence': return { genre: 'bascule', etats: ['repos', 'enfonce'], invite: 'Enfoncer / déverrouiller' }
    case 'selecteur': return { genre: 'bascule', etats: ['position1', 'position2'], invite: 'Changer de position' }
    case 'fin-de-course': return { genre: 'bascule', etats: ['repos', 'actionne'], invite: 'Actionner / relâcher' }
    case 'capteur-inductif': case 'capteur-photo': return { genre: 'bascule', etats: ['repos', 'detecte'], invite: 'Présenter / retirer un objet' }
    case 'sectionneur': case 'disjoncteur': case 'disjoncteur-moteur': return { genre: 'bascule', etats: ['ferme', 'ouvert'], invite: 'Ouvrir / fermer' }
    case 'relais-thermique': return { genre: 'bascule', etats: ['repos', 'declenche'], invite: 'Simuler une surcharge' }
    case 'connecteur': return estSource(c) ? { genre: 'bascule', etats: ['marche', 'coupe'], invite: 'Couper / rétablir l’alimentation' } : null
    case 'pompe': return { genre: 'bascule', etats: ['marche', 'arret'], invite: 'Arrêter / démarrer' }
    case 'robinet': return { genre: 'bascule', etats: ['ferme', 'ouvert'], invite: 'Ouvrir / fermer' }
    case 'distributeur-42-manuel': case 'distributeur-42-electrique': return { genre: 'bascule', etats: ['repos', 'actionne'], invite: 'Actionner / relâcher' }
    case 'distributeur-43-manuel': case 'distributeur-43-electrique': return { genre: 'cycle', etats: ['repos', 'gauche', 'droite'], invite: 'Repos → gauche → droite' }
    default: return null
  }
}

/** Tout ce qui définit une situation, avant calcul. */
type Base = Pick<Sim, 'commandes' | 'minuteurs' | 'excites' | 'positions' | 'charges'> & { automate?: Pick<SimAutomate, 'etat'> }

/** Préfixe des commandes qui actionnent une entrée d'automate seul (sans schéma électrique) : « E:I1 ». */
export const PREFIXE_ENTREE = 'E:'

const cleBorne = (e: { borne?: { composant: string; broche: string } }) => (e.borne ? `${e.borne.composant}:${e.borne.broche}` : null)

function sorties(prog: Programme, etat: EtatProgramme): Record<string, boolean> {
  return Object.fromEntries(prog.entreesSorties.filter((x) => x.sens === 'sortie').map((x) => [x.adresse, !!etat.vars[x.adresse]]))
}

function resoudre(doc: SchemaDoc, base: Base): Sim {
  let minuteurs = base.minuteurs
  if (doc.domaine === 'hydraulique') {
    const r = simulerHydro(doc, { commandes: base.commandes, positions: base.positions, charges: base.charges })
    const restants = doc.composants
      .filter((c) => r.mouvements[c.id])
      .map((c) => {
        const p = base.positions[c.id] ?? 0
        return (r.mouvements[c.id] === 1 ? 1 - p : p) * DUREE_COURSE
      })
      .filter((t) => t > 0)
    return {
      ...base,
      automate: undefined,
      charges: r.charges,
      composants: r.composants,
      liaisons: r.liaisons,
      alertes: r.alertes,
      prochain: restants.length ? Math.min(...restants) : null,
      phrases: [],
    }
  }
  if (doc.domaine === 'electrique' || doc.domaine === 'electronique') {
    const prog = doc.programme
    const etatProg = prog ? (base.automate?.etat ?? etatInitial(prog)) : null
    const sortiesAuto = prog && etatProg ? Object.fromEntries(prog.entreesSorties.flatMap((x) => (x.sens === 'sortie' && cleBorne(x) && etatProg.vars[x.adresse] ? [[cleBorne(x)!, true]] : []))) : undefined
    let r = simulerElec(doc, { commandes: base.commandes, excites: base.excites, minuteurs, sortiesAuto })
    // Une temporisation coupée repart de zéro, et ses contacts reviennent aussitôt.
    for (let tour = 0; tour < 5; tour++) {
      const remis = { ...minuteurs }
      let change = false
      for (const c of doc.composants) {
        if (c.type === 'bobine-tempo' && !r.excites[c.id] && (remis[c.id] ?? 0) !== 0) (remis[c.id] = 0, (change = true))
      }
      if (!change) break
      minuteurs = remis
      r = simulerElec(doc, { commandes: base.commandes, excites: r.excites, minuteurs, sortiesAuto })
    }
    const automate = prog && etatProg ? { etat: etatProg, entrees: Object.fromEntries(prog.entreesSorties.flatMap((x) => (x.sens === 'entree' && cleBorne(x) ? [[x.adresse, !!r.entreesAuto[cleBorne(x)!]]] : []))), sorties: sorties(prog, etatProg) } : undefined
    return {
      ...base,
      minuteurs,
      excites: r.excites,
      composants: r.composants,
      liaisons: r.liaisons,
      alertes: [...r.alertes, ...(etatProg?.alertes ?? [])],
      prochain: prog ? Math.min(PERIODE_CYCLE_MS, ...r.restants) : r.restants.length ? Math.min(...r.restants) : null,
      phrases: [],
      automate,
    }
  }
  if (doc.domaine === 'automate' && doc.programme) {
    const prog = doc.programme
    const etat = base.automate?.etat ?? etatInitial(prog)
    const entrees = Object.fromEntries(prog.entreesSorties.filter((x) => x.sens === 'entree').map((x) => [x.adresse, base.commandes[PREFIXE_ENTREE + x.adresse] === 'on']))
    return { ...base, composants: {}, liaisons: {}, alertes: etat.alertes, prochain: PERIODE_CYCLE_MS, phrases: [], automate: { etat, entrees, sorties: sorties(prog, etat) } }
  }
  return { ...base, automate: undefined, composants: {}, liaisons: {}, alertes: [], prochain: null, phrases: [] }
}

export function creerSim(doc: SchemaDoc): Sim {
  return resoudre(doc, { commandes: {}, minuteurs: {}, excites: {}, positions: {}, charges: {}, automate: doc.programme ? { etat: etatInitial(doc.programme) } : undefined })
}

const baseDe = (s: Sim): Base => ({ commandes: s.commandes, minuteurs: s.minuteurs, excites: s.excites, positions: s.positions, charges: s.charges, automate: s.automate ? { etat: s.automate.etat } : undefined })

/** L'utilisateur touche un composant. */
export function changer(sim: Sim, doc: SchemaDoc, id: string, etat: string): Sim {
  if (id.startsWith(PREFIXE_ENTREE)) {
    if (sim.commandes[id] === etat) return sim
    const suivant = resoudre(doc, { ...baseDe(sim), commandes: { ...sim.commandes, [id]: etat } })
    const entree = doc.programme?.entreesSorties.find((x) => x.adresse === id.slice(PREFIXE_ENTREE.length))
    return { ...suivant, phrases: [`Vous ${etat === 'on' ? 'activez' : 'désactivez'} l’entrée ${entree?.adresse ?? id}${entree?.commentaire ? ` (${entree.commentaire})` : ''}.`] }
  }
  const c = doc.composants.find((x) => x.id === id)
  if (!c || sim.commandes[id] === etat) return sim
  // Un arrêt d'urgence a plusieurs contacts : ils bougent ensemble.
  const memes = c.type === 'arret-urgence' && c.repere ? doc.composants.filter((x) => x.type === c.type && x.repere === c.repere).map((x) => x.id) : [id]
  const commandes = { ...sim.commandes, ...Object.fromEntries(memes.map((m) => [m, etat])) }
  const suivant = resoudre(doc, { ...baseDe(sim), commandes })
  return { ...suivant, phrases: [phraseCommande(c, etat), ...decrire(sim, suivant, doc)] }
}

/** Fait avancer le temps ; s'arrête sur chaque événement (fin de temporisation, butée d'un vérin) pour bien l'enchaîner. */
export function avancer(sim: Sim, doc: SchemaDoc, ms: number): Sim {
  let courant = sim
  const phrases: string[] = []
  let reste = ms
  for (let tour = 0; tour < 100 && reste > 0 && courant.prochain !== null; tour++) {
    const pas = Math.min(reste, Math.max(courant.prochain, 1))
    reste -= pas
    const base = baseDe(courant)
    const minuteurs = { ...base.minuteurs }
    for (const c of doc.composants) if (c.type === 'bobine-tempo' && courant.excites[c.id]) minuteurs[c.id] = (minuteurs[c.id] ?? 0) + pas
    const positions = { ...base.positions }
    if (doc.domaine === 'hydraulique') {
      const mouv = simulerHydro(doc, { commandes: base.commandes, positions: base.positions, charges: base.charges }).mouvements
      for (const c of doc.composants) {
        if (!mouv[c.id] || c.type === 'moteur-hydraulique') continue
        const p = (positions[c.id] ?? 0) + (mouv[c.id]! * pas) / DUREE_COURSE
        positions[c.id] = Math.abs(p - 1) < 1e-6 ? 1 : Math.abs(p) < 1e-6 ? 0 : Math.min(1, Math.max(0, p))
      }
    }
    let suivant = resoudre(doc, { ...base, minuteurs, positions })
    if (doc.programme && suivant.automate) {
      // Un cycle d'automate : il lit les entrées telles que le schéma les présente, puis commande les sorties.
      const etat = cycle(doc.programme, suivant.automate.etat, suivant.automate.entrees, pas)
      suivant = resoudre(doc, { ...baseDe(suivant), automate: { etat } })
    }
    phrases.push(...decrire(courant, suivant, doc))
    courant = suivant
  }
  return courant === sim ? sim : { ...courant, phrases }
}

/** Avance jusqu'au prochain événement (null : rien ne bouge). */
export function prochainEvenement(sim: Sim, doc: SchemaDoc): Sim {
  return sim.prochain === null ? sim : avancer(sim, doc, sim.prochain)
}

export function remettreAZero(doc: SchemaDoc): Sim {
  return creerSim(doc)
}

export const nomDe = (c: Composant) => c.repere || (trouverSymbole(c.type)?.nom ?? c.type).toLowerCase()

function phraseCommande(c: Composant, etat: string): string {
  const n = nomDe(c)
  const libelle = c.proprietes.valeur ? ` (${c.proprietes.valeur})` : ''
  switch (etat) {
    case 'appuye': return `Vous appuyez sur ${n}${libelle}.`
    case 'repos': return c.type === 'bp-no' || c.type === 'bp-nf' ? `Vous relâchez ${n}${libelle}.` : `Vous remettez ${n} au repos.`
    case 'enfonce': return `Vous enfoncez l’arrêt d’urgence ${n}.`
    case 'position1': case 'position2': return `Vous tournez le sélecteur ${n}.`
    case 'actionne': return `Vous actionnez ${n}.`
    case 'detecte': return `Un objet est présenté devant ${n}.`
    case 'ferme': return `Vous fermez ${n}.`
    case 'ouvert': return `Vous ouvrez ${n}.`
    case 'declenche': return `Vous simulez une surcharge : ${n} se déclenche.`
    case 'marche': return `Vous démarrez ${n}.`
    case 'arret': return `Vous arrêtez ${n}.`
    case 'coupe': return `Vous coupez l’alimentation de ${n}.`
    case 'gauche': return `Vous commandez ${n} à gauche.`
    case 'droite': return `Vous commandez ${n} à droite.`
    default: return `Vous agissez sur ${n}.`
  }
}

/** Phrases qui racontent ce qui a changé entre deux situations. */
export function decrire(avant: Sim, apres: Sim, doc: SchemaDoc): string[] {
  const phrases: string[] = []
  for (const c of doc.composants) {
    const a = avant.composants[c.id] ?? {}
    const b = apres.composants[c.id] ?? {}
    const n = nomDe(c)
    const bascule = !!a.actif !== !!b.actif
    switch (c.type) {
      case 'bobine-contacteur': case 'relais': case 'relais-carte':
        if (bascule) phrases.push(b.actif ? `La bobine ${n} est alimentée : ses contacts changent d’état.` : `La bobine ${n} n’est plus alimentée : ses contacts reviennent au repos.`)
        break
      case 'module-securite':
        if (bascule) phrases.push(b.actif ? `Le module de sécurité ${n} est alimenté : ses contacts se ferment.` : `Le module de sécurité ${n} retombe : ses contacts s’ouvrent.`)
        break
      case 'bobine-tempo':
        if (bascule) phrases.push(b.actif ? `La temporisation ${n} démarre (${c.proprietes.valeur ?? dureeMs(undefined) / 1000 + ' s'}).` : `La temporisation ${n} est coupée et revient à zéro.`)
        else if (b.texte === 'terminée' && a.texte !== 'terminée') phrases.push(`La temporisation ${n} est écoulée : son contact change d’état.`)
        break
      case 'voyant': case 'led':
        if (bascule) phrases.push(b.actif ? `${c.type === 'led' ? 'La LED' : 'Le voyant'} ${n} s’allume.` : `${c.type === 'led' ? 'La LED' : 'Le voyant'} ${n} s’éteint.`)
        break
      case 'moteur': case 'moteur-6-bornes':
        if (bascule) phrases.push(b.actif ? `Le moteur ${n} démarre${b.texte ? ` en ${b.texte}` : ''}.` : `Le moteur ${n} s’arrête.`)
        else if (b.actif && a.texte !== b.texte && b.texte) phrases.push(`Le moteur ${n} ${b.sens ? 'tourne maintenant en' : 'passe en'} ${b.texte}.`)
        break
      case 'alimentation-24v':
        if (bascule) phrases.push(b.actif ? `L’alimentation ${n} délivre sa tension.` : `L’alimentation ${n} n’est plus alimentée.`)
        break
      case 'pompe':
        if (bascule) phrases.push(b.actif ? `La pompe ${n} met l’huile en circulation.` : `La pompe ${n} s’arrête.`)
        break
      case 'verin-double': case 'verin-simple':
        if (a.texte !== b.texte) {
          if (b.texte === 'sort') phrases.push(`Le vérin ${n} sort.`)
          else if (b.texte === 'rentre') phrases.push(`Le vérin ${n} rentre.`)
          else if (a.texte === 'sort' || a.texte === 'rentre') phrases.push(`Le vérin ${n} est arrivé en bout de course.`)
        }
        break
      case 'moteur-hydraulique':
        if (bascule) phrases.push(b.actif ? `Le moteur hydraulique ${n} tourne.` : `Le moteur hydraulique ${n} s’arrête.`)
        break
      case 'limiteur-pression':
        if (bascule) phrases.push(b.actif ? `Le limiteur ${n} s’ouvre : l’huile retourne au réservoir et la pression est limitée.` : `Le limiteur ${n} se referme.`)
        break
      case 'accumulateur':
        if (bascule) phrases.push(b.actif ? `L’accumulateur ${n} se charge : il garde de la pression.` : `L’accumulateur ${n} est vidé.`)
        break
      case 'distributeur-42-manuel': case 'distributeur-42-electrique': case 'distributeur-43-manuel': case 'distributeur-43-electrique':
        if (a.texte !== b.texte && b.texte) phrases.push(`Le distributeur ${n} passe en position « ${b.texte} ».`)
        break
    }
  }
  if (doc.programme && avant.automate && apres.automate) {
    const prog = doc.programme
    for (const x of prog.entreesSorties) {
      if (x.sens !== 'sortie') continue
      const a = !!avant.automate.sorties[x.adresse]
      const b = !!apres.automate.sorties[x.adresse]
      if (a !== b) phrases.push(`L’automate ${b ? 'active' : 'coupe'} la sortie ${x.adresse}${x.commentaire ? ` (${x.commentaire})` : x.repere ? ` (${x.repere})` : ''}.`)
    }
    for (const s of prog.etapes) {
      const a = !!avant.automate.etat.etapes[s.id]?.active
      const b = !!apres.automate.etat.etapes[s.id]?.active
      if (a !== b) phrases.push(`Grafcet : l’étape ${s.numero}${s.nom ? ` (${s.nom})` : ''} ${b ? 'devient active' : 'se désactive'}.`)
    }
  }
  for (const al of apres.alertes) if (!avant.alertes.includes(al)) phrases.push(`⚠ ${al}`)
  return phrases
}

export { estBobine }

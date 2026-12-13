// Diagnostic local, sans IA : à partir du schéma (et du programme), on dresse la liste des causes possibles
// et UN test à la fois, choisi pour éliminer le plus de causes possible.
//  - circuit électrique ou hydraulique : on suit le chemin entre la source et le récepteur et on cherche
//    où la tension (ou la pression) disparaît (recherche par moitiés) ;
//  - sortie d'automate : on vérifie les voyants d'entrée un par un, puis la sortie.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import type { Element, Programme } from '../model/programme.ts'
import { Graphe, aucun, cle, passantElec, passantHydro, type Passant } from '../verification/graphe.ts'
import { nomDe } from '../simulation/index.ts'
import type { Reponse } from './types.ts'

export type GenreTest = 'tension' | 'pression' | 'voyant'

export interface Symptome {
  id: string
  /** Composant concerné (null pour « autre panne »). */
  cible: string | null
  libelle: string
}

export interface Suspect {
  /** Rang : le défaut se trouve entre le test k-1 et le test k. */
  k: number
  titre: string
  detail: string
  poids: number
  elements: string[]
  /** Pour continuer : un autre dépannage lié à cette cause (la bobine d'un contact, la sortie d'un automate). */
  suite?: { symptomeId: string; libelle: string }
  /** Observation sans danger (mode Découverte), faisable sans rien ouvrir. */
  observation?: string
}

export interface Test {
  j: number
  titre: string
  consigne: string
  attendu: string
  elements: string[]
  genre: GenreTest
}

export interface Plan {
  symptome: Symptome
  strategie: 'milieu' | 'sequence'
  tests: Test[]
  suspects: Suspect[]
  notes: string[]
}

const parRepere = (doc: SchemaDoc, c: Composant) => (c.repere ? doc.composants.filter((x) => x.id !== c.id && x.repere === c.repere) : [])
const BOBINES = ['bobine-contacteur', 'relais', 'bobine-tempo', 'relais-carte', 'module-securite']
const MOTEURS = ['moteur', 'moteur-6-bornes']
const VERINS = ['verin-double', 'verin-simple', 'moteur-hydraulique']

// --- Symptômes proposés -----------------------------------------------------------------------------------------

export function symptomes(doc: SchemaDoc): Symptome[] {
  const liste: Symptome[] = []
  for (const c of doc.composants) {
    const n = nomDe(c)
    if (MOTEURS.includes(c.type)) liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `Le moteur ${n} ne démarre pas` })
    else if (c.type === 'bobine-contacteur') liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `Le contacteur ${n} ne s’enclenche pas` })
    else if (c.type === 'relais' || c.type === 'relais-carte') liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `Le relais ${n} ne s’enclenche pas` })
    else if (c.type === 'bobine-tempo') liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `La temporisation ${n} ne démarre pas` })
    else if (c.type === 'module-securite') liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `Le module de sécurité ${n} ne s’enclenche pas` })
    else if (c.type === 'voyant') liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `Le voyant ${n} ne s’allume pas` })
    else if (c.type === 'led') liste.push({ id: `${c.id}:u`, cible: c.id, libelle: `La LED ${n} ne s’allume pas` })
    else if (c.type === 'verin-double') {
      liste.push({ id: `${c.id}:A`, cible: c.id, libelle: `Le vérin ${n} ne sort pas` })
      liste.push({ id: `${c.id}:B`, cible: c.id, libelle: `Le vérin ${n} ne rentre pas` })
    } else if (c.type === 'verin-simple') liste.push({ id: `${c.id}:A`, cible: c.id, libelle: `Le vérin ${n} ne sort pas` })
    else if (c.type === 'moteur-hydraulique') liste.push({ id: `${c.id}:A`, cible: c.id, libelle: `Le moteur hydraulique ${n} ne tourne pas` })
  }
  for (const es of doc.programme?.entreesSorties ?? []) if (es.sens === 'sortie') liste.push({ id: `sortie:${es.adresse}`, cible: null, libelle: `La sortie ${es.adresse} de l’automate ne s’active pas` })
  return liste
}

// --- Description d'un appareil suspect --------------------------------------------------------------------------

interface Description { titre: string; detail: string; poids: number; observation?: string }

function decrireSuspect(doc: SchemaDoc, c: Composant): Description {
  const n = nomDe(c)
  switch (c.type) {
    case 'fusible': case 'fusible-carte':
      return { titre: `Fusible ${n} fondu`, detail: 'Un fusible fondu coupe le circuit. Cherchez d’abord pourquoi il a fondu (court-circuit, surcharge) avant de le remplacer par un fusible de même calibre.', poids: 5 }
    case 'disjoncteur': case 'disjoncteur-moteur': case 'differentiel':
      return { titre: `${n} déclenché ou ouvert`, detail: 'Un disjoncteur déclenché signale souvent une surcharge ou un défaut. Ne le réarmez qu’après avoir cherché la cause.', poids: 4 }
    case 'sectionneur':
      return { titre: `Sectionneur ${n} ouvert`, detail: 'Le sectionneur est ouvert ou son contact est défectueux.', poids: 3 }
    case 'relais-thermique': case 'contact-thermique': case 'contact-thermique-no':
      return { titre: `Relais thermique ${n} déclenché`, detail: 'Le relais thermique protège le moteur d’une surcharge. S’il est déclenché, cherchez la cause (moteur bloqué, réglage trop bas, phase manquante) avant de le réarmer.', poids: 5 }
    case 'arret-urgence':
      return {
        titre: `Arrêt d’urgence ${n} enfoncé ou défectueux`,
        detail: 'Si l’arrêt d’urgence est enfoncé, cherchez et supprimez la cause de l’arrêt avant de le déverrouiller. Ne le shuntez jamais.',
        poids: 3,
        observation: `L’arrêt d’urgence ${n} est-il enfoncé ?`,
      }
    case 'module-securite':
      return {
        titre: `Module de sécurité ${n} non enclenché`,
        detail: 'Le module de sécurité ne se réarme que si toutes les sécurités sont satisfaites. Cherchez celle qui manque (arrêt d’urgence, protecteur). Ne la shuntez jamais.',
        poids: 3,
        observation: `Le voyant du module de sécurité ${n} indique-t-il un défaut ?`,
      }
    case 'bp-no': case 'bp-nf': case 'selecteur':
      return { titre: `Bouton ${n} ne transmet pas`, detail: 'Le bouton n’a pas été actionné comme prévu, ou son contact est usé ou mal raccordé.', poids: 3 }
    case 'fin-de-course': case 'capteur-inductif': case 'capteur-photo':
      return { titre: `Capteur ${n} non actionné ou défectueux`, detail: 'Le capteur ne détecte pas, est mal réglé ou mal alimenté.', poids: 3 }
    case 'contacts-puissance': case 'contact-no': case 'contact-nf': case 'contact-tempo': case 'contact-tempo-nf': {
      const bobine = parRepere(doc, c).find((x) => BOBINES.includes(x.type))
      const lien = bobine ? ` Ce contact dépend de la bobine ${nomDe(bobine)} : s’il ne se ferme pas alors que la bobine est alimentée, c’est le contact ; sinon cherchez pourquoi la bobine n’est pas alimentée.` : ''
      return {
        titre: `Contact ${n} ouvert`,
        detail: `Le contact ne se ferme pas (contacteur non enclenché, contacts usés ou encrassés).${lien}`,
        poids: 4,
      }
    }
    case 'variateur':
      return { titre: `Variateur ${n} en défaut`, detail: 'Regardez le code de défaut affiché par le variateur et consultez sa notice.', poids: 4 }
    case 'borne':
      return { titre: `Borne ${n} desserrée`, detail: 'Une borne desserrée ou oxydée coupe le circuit.', poids: 2 }
    case 'resistance':
      return { titre: `Résistance ${n} coupée`, detail: 'La résistance est coupée (brûlée) ou sa valeur a dérivé.', poids: 2 }
    case 'regulateur':
      return { titre: `Régulateur ${n} défectueux`, detail: 'Le régulateur ne fournit pas la tension attendue en sortie.', poids: 3 }
    case 'diode':
      return { titre: `Diode ${n} coupée`, detail: 'La diode est coupée ou montée à l’envers.', poids: 2 }
    case 'filtre':
      return { titre: `Filtre ${n} colmaté`, detail: 'Un filtre colmaté freine ou bloque l’huile. Vérifiez l’indicateur de colmatage.', poids: 4 }
    case 'robinet':
      return { titre: `Robinet ${n} fermé`, detail: 'Le robinet d’isolement est fermé, ou le robinet de décharge est ouvert.', poids: 4, observation: `Le robinet ${n} est-il bien dans la position de fonctionnement ?` }
    case 'clapet': case 'clapet-pilote':
      return { titre: `Clapet ${n} bloqué`, detail: 'Le clapet anti-retour est bloqué fermé ou monté à l’envers.', poids: 2 }
    case 'regulateur-debit':
      return { titre: `Régulateur de débit ${n} trop fermé`, detail: 'Le réglage du débit est trop fermé ou le régulateur est bouché.', poids: 3 }
    case 'reducteur-pression':
      return { titre: `Réducteur de pression ${n} mal réglé`, detail: 'Le réducteur délivre une pression trop basse.', poids: 3 }
    case 'limiteur-pression':
      return { titre: `Limiteur de pression ${n} ouvert ou réglé trop bas`, detail: 'Le limiteur renvoie l’huile au réservoir : la pression n’atteint pas la valeur de service. Ne le réglez jamais plus haut que la pression maximale du circuit.', poids: 4 }
    case 'pompe':
      return { titre: `Pompe ${n} sans débit`, detail: 'La pompe ne débite pas : moteur d’entraînement arrêté, sens de rotation inversé, niveau d’huile trop bas, crépine bouchée ou pompe usée.', poids: 5, observation: `Le moteur d’entraînement de la pompe ${n} tourne-t-il ?` }
    default:
      if (c.type.startsWith('distributeur')) {
        return {
          titre: `Distributeur ${n} non commandé ou bloqué`,
          detail: 'Le tiroir du distributeur ne change pas de position : électroaimant non alimenté, tiroir coincé ou levier non actionné.',
          poids: 4,
        }
      }
      return { titre: `${n} défectueux`, detail: 'Cet appareil est sur le chemin du signal. Contrôlez-le et son raccordement.', poids: 2 }
  }
}

function decrireCible(c: Composant): Description {
  const n = nomDe(c)
  if (MOTEURS.includes(c.type)) return { titre: `Moteur ${n} défectueux ou bloqué`, detail: 'Le moteur reçoit la tension mais ne tourne pas : bobinage coupé, bornier mal serré, ou charge mécanique bloquée.', poids: 3 }
  if (BOBINES.includes(c.type)) return { titre: `Bobine ${n} coupée`, detail: 'La bobine est alimentée mais ne s’enclenche pas : bobine coupée, tension trop faible, ou pièce mécanique bloquée.', poids: 3 }
  if (c.type === 'led') return { titre: `LED ${n} grillée ou à l’envers`, detail: 'La LED reçoit la tension mais ne s’allume pas : composant grillé ou monté à l’envers.', poids: 3 }
  if (c.type === 'voyant') return { titre: `Voyant ${n} grillé`, detail: 'Le voyant reçoit la tension mais ne s’allume pas : lampe ou LED grillée.', poids: 3 }
  if (VERINS.includes(c.type)) return { titre: `Récepteur ${n} bloqué ou fuyard`, detail: 'La pression arrive au récepteur mais il ne bouge pas : charge mécanique trop forte ou bloquée, joints du piston défaillants.', poids: 3 }
  return { titre: `${n} défectueux`, detail: 'Le signal arrive jusqu’à ce composant : il est lui-même en cause.', poids: 3 }
}

// --- Circuit : chemin source → récepteur ------------------------------------------------------------------------

const PASSANT_CIRCUIT: Passant = (c) => {
  if (c.type === 'resistance' || c.type === 'bobine') return [['1', '2']]
  if (c.type === 'regulateur') return [['IN', 'OUT']]
  if (c.type === 'diode') return [['A', 'K']]
  if (c.type === 'variateur') return [['L1', 'U'], ['L2', 'V'], ['L3', 'W']]
  return passantElec(c)
}

const PASSANT_HYDRO_CIRCUIT: Passant = (c) => {
  if (c.type.startsWith('distributeur')) return [['P', 'A'], ['P', 'B']]
  if (c.type === 'reducteur-pression') return [['P', 'A']]
  if (c.type === 'clapet-pilote') return [['B', 'A']]
  return passantHydro(c)
}

interface Source { pin: string; ref: string; attendu: string; /** Adresse de la sortie d'automate qui alimente le circuit. */ sortie?: string }

function sourcesElec(doc: SchemaDoc): Map<string, Source> {
  const m = new Map<string, Source>()
  for (const c of doc.composants) {
    const n = nomDe(c)
    if (c.type === 'reseau') for (const p of ['L1', 'L2', 'L3']) m.set(cle(c.id, p), { pin: p, ref: 'une autre phase du même circuit (ou le neutre pour un circuit monophasé)', attendu: `la tension du réseau indiquée sur le schéma (par exemple 400 V entre phases) — source ${n}` })
    else if (c.type === 'transformateur')
      // Secondaire d'un transformateur : il alimente son propre circuit de commande.
      for (const [p, autre] of [['3', '4'], ['4', '3']] as const) m.set(cle(c.id, p), { pin: p, ref: `l’autre borne du secondaire (borne ${autre} de ${n})`, attendu: `la tension du secondaire indiquée sur le transformateur ${n}${c.proprietes.valeur ? ` (${c.proprietes.valeur})` : ''}` })
    else if (c.type === 'alimentation-24v') m.set(cle(c.id, '+'), { pin: '+', ref: `le 0 V (borne « - » de ${n})`, attendu: `${c.proprietes.valeur ?? 'environ 24 V'} continu` })
    else if (c.type === 'automate-sorties')
      for (const b of c.broches.filter((x) => /^Q\d+/.test(x.id))) {
        const adresse = doc.programme?.entreesSorties.find((e) => e.sens === 'sortie' && e.borne?.composant === c.id && e.borne.broche === b.id)?.adresse ?? b.id
        m.set(cle(c.id, b.id), { pin: b.id, ref: 'le 0 V (borne M de la carte)', attendu: `24 V quand le programme active la sortie ${adresse}`, sortie: adresse })
      }
    else if (c.type === 'connecteur' && (c.proprietes.role ?? c.proprietes.valeur ?? '').startsWith('Entrée'))
      for (const b of c.broches) m.set(cle(c.id, b.id), { pin: b.id, ref: 'le 0 V de la même alimentation', attendu: `la tension de l’alimentation ${n}` })
  }
  return m
}

const hydroSource = (doc: SchemaDoc): Map<string, Source> => new Map(doc.composants.filter((c) => c.type === 'pompe').map((c) => [cle(c.id, 'P'), { pin: 'P', ref: '', attendu: '' } as Source]))

function planCircuit(doc: SchemaDoc, symptome: Symptome, cible: Composant, port: string | null): Plan | null {
  const hydro = VERINS.includes(cible.type)
  const sources = hydro ? hydroSource(doc) : sourcesElec(doc)
  if (sources.size === 0) return null
  const g = new Graphe(doc, hydro ? PASSANT_HYDRO_CIRCUIT : PASSANT_CIRCUIT)
  // On essaie d'abord la borne « d'alimentation » du récepteur, puis les autres (polarité inversée sur le schéma).
  const preferees: Record<string, string[]> = { moteur: ['U1'], 'moteur-6-bornes': ['U1'], led: ['A'], voyant: ['X1'], 'module-securite': ['A1'] }
  const autres = cible.broches.map((b) => b.id).filter((b) => !['PE', 'N', 'GND'].includes(b))
  const ordre = hydro ? [port ?? 'A'] : [...new Set([...(preferees[cible.type] ?? ['A1']), ...autres])]
  let chemin: string[] | null = null
  for (const b of ordre) {
    const d = cle(cible.id, b)
    chemin = g.relie(d) ? g.chemin([d], new Set(sources.keys())) : null
    if (chemin) break
  }
  if (!chemin) return null
  chemin.reverse() // de la source vers le récepteur
  const source = sources.get(chemin[0]!)!
  const parId = new Map(doc.composants.map((c) => [c.id, c]))
  const composantDe = (p: string) => parId.get(p.slice(0, p.indexOf(':')))!

  // Points de test : la source, puis la sortie de chaque appareil traversé.
  const traverses: { c: Composant; sortie: string }[] = []
  for (let i = 1; i < chemin.length; i++) {
    const a = composantDe(chemin[i - 1]!)
    const b = composantDe(chemin[i]!)
    if (a.id === b.id && i < chemin.length) traverses.push({ c: a, sortie: chemin[i]! })
  }
  const nomPin = (p: string) => p.slice(p.indexOf(':') + 1)
  const genre: GenreTest = hydro ? 'pression' : 'tension'
  const nSrc = composantDe(chemin[0]!)
  const situation = hydro
    ? `Mettez la machine dans la situation où ${nomDe(cible)} devrait ${port === 'B' ? 'rentrer' : 'bouger'} (commande envoyée au distributeur).`
    : `Mettez la machine dans la situation où ${nomDe(cible)} devrait fonctionner (par exemple en appuyant sur le bouton de marche).`
  const tests: Test[] = [
    {
      j: 0,
      titre: hydro ? `Pression à la pompe ${nomDe(nSrc)}` : `Alimentation présente (${nomDe(nSrc)})`,
      consigne: hydro ? `${situation} Lisez la pression à la sortie de la pompe ${nomDe(nSrc)}.` : `${situation} Mesurez la tension à la borne ${source.pin} de ${nomDe(nSrc)}, par rapport à ${source.ref}.`,
      attendu: hydro ? 'La pression de service du circuit.' : `Une tension égale à ${source.attendu}.`,
      elements: [nSrc.id],
      genre,
    },
  ]
  const suspects: Suspect[] = [
    hydro
      ? { k: 0, ...decrireSuspect(doc, nSrc), elements: [nSrc.id] }
      : source.sortie
        ? {
            k: 0,
            titre: `Sortie ${source.sortie} de l’automate non activée`,
            detail: `La sortie ne délivre pas 24 V : le programme ne l’active pas (voyant ${source.sortie} éteint), l’alimentation des sorties est coupée (par exemple par l’arrêt d’urgence, câblé en amont), ou la carte de sorties est en défaut.`,
            poids: 4,
            elements: [nSrc.id],
            suite: { symptomeId: `sortie:${source.sortie}`, libelle: `La sortie ${source.sortie} de l’automate ne s’active pas` },
          }
        : { k: 0, titre: 'Alimentation absente à la source', detail: `La source ${nomDe(nSrc)} ne délivre pas la tension : sectionneur ou disjoncteur amont ouvert, réseau coupé ou alimentation en défaut.`, poids: 4, elements: [nSrc.id], observation: undefined },
  ]
  traverses.forEach(({ c, sortie }, i) => {
    const k = i + 1
    tests.push({
      j: k,
      titre: `${hydro ? 'Pression' : 'Tension'} après ${nomDe(c)}`,
      consigne: hydro
        ? `Lisez la pression à la sortie de ${nomDe(c)} (orifice ${nomPin(sortie)}), en gardant la même commande.`
        : `Mesurez la tension à la borne ${nomPin(sortie)} de ${nomDe(c)}, par rapport à ${source.ref}, en gardant la même commande.`,
      attendu: hydro ? 'La même pression qu’en amont.' : 'La même tension qu’à la source.',
      elements: [c.id],
      genre,
    })
    const d = decrireSuspect(doc, c)
    const bobine = parRepere(doc, c).find((x) => BOBINES.includes(x.type))
    const suite = bobine ? { symptomeId: `${bobine.id}:u`, libelle: `${nomDe(bobine)} ne s’enclenche pas` } : undefined
    suspects.push({ k, ...d, elements: [c.id], suite })
  })
  // Limiteur de pression branché sur le circuit : il peut « tout renvoyer au réservoir ».
  if (hydro) {
    const reseauFils = new Graphe(doc, aucun)
    const points = [chemin[0]!, ...traverses.map((t) => t.sortie)]
    for (const lim of doc.composants.filter((c) => c.type === 'limiteur-pression')) {
      const j = points.findIndex((p) => reseauFils.atteint([p]).has(cle(lim.id, 'P')))
      if (j >= 0) suspects.push({ k: j, ...decrireSuspect(doc, lim), elements: [lim.id] })
    }
  }
  suspects.push({ k: tests.length, ...decrireCible(cible), elements: [cible.id] })
  const notes = [
    'Ce diagnostic suit un seul chemin entre la source et le récepteur. Un montage avec plusieurs chemins en parallèle peut demander d’autres contrôles.',
    'Entre deux points de test, une connexion desserrée ou un fil coupé donne le même signe qu’un appareil défectueux.',
  ]
  return { symptome, strategie: 'milieu', tests, suspects, notes }
}

// --- Sortie d'automate : voyants d'entrée, puis voyant de sortie ------------------------------------------------

function contactsEnSerie(logique: Element[]): { variable: string; nf: boolean }[][] {
  // Chaque élément en série est un groupe : un contact seul, ou plusieurs contacts en parallèle.
  const groupes: { variable: string; nf: boolean }[][] = []
  const aplatir = (els: Element[]): { variable: string; nf: boolean }[] =>
    els.flatMap((e) => (e.t === 'contact' ? [{ variable: e.variable, nf: !!e.nf }] : e.branches.flatMap(aplatir)))
  for (const e of logique) groupes.push(e.t === 'contact' ? [{ variable: e.variable, nf: !!e.nf }] : aplatir([e]))
  return groupes
}

function variablesFbd(prog: Programme, sortie: string): string[] {
  const racine = prog.blocs.filter((b) => b.type === 'SORTIE' && b.variable === sortie)
  const vues = new Set<string>()
  const res: string[] = []
  const suivre = (id: string | null) => {
    if (!id || vues.has(id)) return
    vues.add(id)
    const b = prog.blocs.find((x) => x.id === id)
    if (!b) return
    if (b.type === 'ENTREE' && b.variable && !res.includes(b.variable)) res.push(b.variable)
    b.entrees.forEach(suivre)
  }
  racine.forEach((b) => b.entrees.forEach(suivre))
  return res
}

function variablesGrafcet(prog: Programme, sortie: string): string[] {
  const etapes = prog.etapes.filter((e) => e.actions.includes(sortie)).map((e) => e.id)
  const res: string[] = []
  for (const t of prog.transitions.filter((t) => t.vers.some((v) => etapes.includes(v)))) {
    for (const m of t.condition.match(/[A-Za-z_%][A-Za-z0-9_.%]*/g) ?? []) {
      if (prog.entreesSorties.some((es) => es.sens === 'entree' && es.adresse === m) && !res.includes(m)) res.push(m)
    }
  }
  return res
}

/** Composants du schéma reliés directement à la borne de l'automate d'une adresse. */
function appareilsDe(doc: SchemaDoc, prog: Programme, adresse: string): Composant[] {
  const borne = prog.entreesSorties.find((e) => e.adresse === adresse)?.borne
  if (!borne) return []
  const voisins = new Map<string, Composant>()
  for (const l of doc.liaisons) {
    const autre = l.de.composant === borne.composant && l.de.broche === borne.broche ? l.vers : l.vers.composant === borne.composant && l.vers.broche === borne.broche ? l.de : null
    const c = autre && doc.composants.find((x) => x.id === autre.composant)
    if (c) voisins.set(c.id, c)
  }
  return [...voisins.values()]
}

function planSortie(doc: SchemaDoc, symptome: Symptome, adresse: string): Plan | null {
  const prog = doc.programme
  if (!prog) return null
  const entrees = new Set(prog.entreesSorties.filter((e) => e.sens === 'entree').map((e) => e.adresse))
  const exigences = new Map<string, { attendu: string }>()
  if (prog.langage === 'ladder') {
    for (const r of prog.reseaux.filter((r) => r.sorties.some((s) => s.t === 'bobine' && s.variable === adresse)))
      for (const groupe of contactsEnSerie(r.logique)) {
        if (groupe.length === 1) {
          const { variable, nf } = groupe[0]!
          if (entrees.has(variable)) exigences.set(variable, { attendu: nf ? 'Éteint (le programme veut cette entrée à 0).' : 'Allumé (le programme veut cette entrée à 1).' })
        } else {
          const vars = groupe.map((x) => x.variable).filter((v) => entrees.has(v))
          if (vars.length) exigences.set(vars.join(' ou '), { attendu: `Au moins un de ces voyants (${vars.join(', ')}) doit être dans l’état demandé par le programme.` })
        }
      }
  } else {
    const vars = prog.langage === 'fbd' ? variablesFbd(prog, adresse) : variablesGrafcet(prog, adresse)
    for (const v of vars) if (entrees.has(v)) exigences.set(v, { attendu: 'Un état cohérent avec la situation de la machine (capteur actionné : allumé, au repos : éteint).' })
  }
  const tests: Test[] = []
  const suspects: Suspect[] = []
  for (const [nom, { attendu }] of exigences) {
    const j = tests.length
    const adresses = nom.split(' ou ')
    const appareils = adresses.flatMap((a) => appareilsDe(doc, prog, a))
    tests.push({ j, titre: `Voyant de l’entrée ${nom}`, consigne: `Regardez le voyant de l’entrée ${nom} sur l’automate, la machine étant dans la situation où ${adresse} devrait s’activer.`, attendu, elements: appareils.map((c) => c.id), genre: 'voyant' })
    const noms = appareils.map(nomDe).join(', ')
    suspects.push({
      k: j,
      titre: `Entrée ${nom} anormale`,
      detail: `Le programme n’obtient pas ce qu’il attend sur ${nom}${noms ? ` : vérifiez ${noms}` : ''}, son câblage et l’alimentation des entrées. L’automate ne fait que lire ce signal.`,
      poids: 4,
      elements: appareils.map((c) => c.id),
      observation: `Le voyant de l’entrée ${nom} est-il dans l’état attendu ?`,
    })
  }
  const jSortie = tests.length
  tests.push({ j: jSortie, titre: `Voyant de la sortie ${adresse}`, consigne: `Regardez le voyant de la sortie ${adresse} sur l’automate.`, attendu: 'Allumé : l’automate commande bien la sortie.', elements: [], genre: 'voyant' })
  suspects.push({
    k: jSortie,
    titre: `L’automate ne commande pas ${adresse}`,
    detail: 'Les entrées sont conformes mais la sortie reste éteinte : automate en arrêt (STOP) ou en défaut, programme différent de celui du schéma, ou condition interne non remplie (mémoire, temporisation, étape de Grafcet). Regardez les voyants d’état de l’automate et le programme.',
    poids: 4,
    elements: [],
    observation: 'Les voyants d’état de l’automate indiquent-ils un défaut ou l’arrêt (STOP) ?',
  })
  const recepteurs = appareilsDe(doc, prog, adresse)
  suspects.push({
    k: tests.length,
    titre: `${adresse} commandée mais sans effet`,
    detail: `La sortie est allumée mais l’équipement ne réagit pas : fusible ou relais de sortie, câblage${recepteurs.length ? ` vers ${recepteurs.map(nomDe).join(', ')}` : ''}, ou récepteur en défaut.`,
    poids: 4,
    elements: recepteurs.map((c) => c.id),
  })
  return {
    symptome,
    strategie: 'sequence',
    tests,
    suspects,
    notes: ['Les voyants se lisent sans rien ouvrir : c’est la partie la plus sûre du diagnostic.', 'Les mémoires et temporisations internes ne se voient pas sur les voyants : au besoin, consultez-les dans le logiciel de l’automate.'],
  }
}

// --- API --------------------------------------------------------------------------------------------------------

/** Plan de diagnostic pour une panne ; null si le schéma ne permet pas de remonter jusqu'à une source. */
export function planifier(doc: SchemaDoc, symptome: Symptome): Plan | null {
  if (symptome.id.startsWith('sortie:')) return planSortie(doc, symptome, symptome.id.slice('sortie:'.length))
  const cible = doc.composants.find((c) => c.id === symptome.cible)
  if (!cible) return null
  const port = symptome.id.endsWith(':B') ? 'B' : 'A'
  return planCircuit(doc, symptome, cible, VERINS.includes(cible.type) ? port : null)
}

export interface Etat {
  lo: number
  hi: number
  /** Les réponses se contredisent : on propose de revenir en arrière. */
  incoherent: boolean
  /** Numéro du prochain test à faire ; null si le diagnostic est terminé. */
  prochain: number | null
  fini: boolean
  /** Il reste plusieurs pistes mais plus aucun test possible. */
  indetermine: boolean
  /** Causes encore possibles, de la plus à la moins probable. */
  restants: Suspect[]
}

export function evaluer(plan: Plan, reponses: Reponse[]): Etat {
  const n = plan.tests.length
  let lo = 0
  let hi = n
  const exclus = new Set<number>()
  for (const { j, r } of reponses) {
    if (r === 'conforme') lo = Math.max(lo, j + 1)
    else if (r === 'non-conforme') hi = Math.min(hi, j)
    else exclus.add(j)
  }
  const incoherent = lo > hi
  const restants = incoherent ? [] : plan.suspects.filter((s) => s.k >= lo && s.k <= hi).sort((a, b) => b.poids - a.poids || a.k - b.k)
  let prochain: number | null = null
  if (!incoherent && lo < hi) {
    const candidats = plan.tests.map((t) => t.j).filter((j) => j >= lo && j < hi && !exclus.has(j))
    if (candidats.length) {
      const milieu = (lo + hi - 1) / 2
      prochain = plan.strategie === 'sequence' ? candidats[0]! : candidats.reduce((a, b) => (Math.abs(b - milieu) < Math.abs(a - milieu) ? b : a))
    }
  }
  const fini = !incoherent && prochain === null
  return { lo, hi, incoherent, prochain, fini, indetermine: fini && lo < hi, restants }
}

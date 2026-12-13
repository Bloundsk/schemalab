// Règles de vérification, exécutées sur l'appareil. Elles aident à relire un schéma, elles ne remplacent ni un calcul
// ni le contrôle par un professionnel. Aucune correction ne propose de shunter, forcer ou contourner une sécurité.
import { nomDe } from '../simulation/index.ts'
import type { Contact, Element, Programme } from '../model/programme.ts'
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { trouverSymbole } from '../symboles/index.ts'
import { ajouterTerre, attribuerRepere, changerType, echangerBroches, poser, poserEtRelier } from './corrections.ts'
import { aucun, cle, contient, Graphe, passantElec, passantFixe, passantHydro } from './graphe.ts'
import { GRAVITES, type Gravite, type Probleme } from './types.ts'

const MOTEURS = new Set(['moteur', 'moteur-6-bornes'])
const PROTECTIONS_COURANT = new Set(['disjoncteur', 'disjoncteur-moteur', 'fusible', 'differentiel'])
const PROTECTIONS_THERMIQUES = new Set(['relais-thermique', 'disjoncteur-moteur'])
const CONTACTS_NF = new Set(['bp-nf', 'arret-urgence', 'contact-nf', 'contact-thermique', 'contact-tempo-nf', 'module-securite'])
const BOBINES = new Set(['bobine-contacteur', 'relais'])
const CONTACTS_BOBINE = new Set(['contacts-puissance', 'contact-no', 'contact-nf'])
const CONTACTS_TEMPO = new Set(['contact-tempo', 'contact-tempo-nf'])
const ACTIONNEURS = new Set(['moteur', 'moteur-6-bornes', 'variateur', 'contacts-puissance'])
const TEXTE_URGENCE = /urgence|\bAU\b|\bAUP\b/i

const probleme = (p: Omit<Probleme, 'id' | 'origine'> & { cible?: string }): Probleme => ({
  ...p,
  id: `${p.regle}:${p.cible ?? p.elements.join(',')}`,
  origine: 'regles',
})
const par = (doc: SchemaDoc, type: string | ((c: Composant) => boolean)) =>
  doc.composants.filter((c) => (typeof type === 'string' ? c.type === type : type(c)))
const liste = (cs: Composant[]) => cs.map(nomDe).join(', ')

// ---------- Règles communes ----------

/** Broches (ou orifices) qui ne sont reliés à rien. */
const OPTIONNELLES: Record<string, string[] | '*'> = {
  reseau: '*',
  'circuit-integre': '*',
  connecteur: '*',
  'automate-entrees': '*',
  'automate-sorties': '*',
  moteur: ['PE'],
  'moteur-6-bornes': ['PE'],
  variateur: ['DI1'],
  differentiel: ['N', "N'"],
  pompe: ['S'],
}

function brochesLibres(doc: SchemaDoc): Probleme[] {
  if (doc.domaine === 'automate') return []
  const g = new Graphe(doc, aucun)
  const sortie: Probleme[] = []
  for (const c of doc.composants) {
    const opt = OPTIONNELLES[c.type]
    if (opt === '*') continue
    const libres = c.broches.map((b) => b.id).filter((b) => !opt?.includes(b) && !g.relie(cle(c.id, b)))
    if (!libres.length) continue
    const hydro = doc.domaine === 'hydraulique'
    const isole = libres.length === c.broches.length
    sortie.push(
      probleme({
        regle: 'broche-libre',
        gravite: 'avertissement',
        titre: isole ? `${nomDe(c)} n’est relié à rien` : `${hydro ? 'Orifice' : 'Broche'} non relié${libres.length > 1 ? 's' : ''} sur ${nomDe(c)}`,
        detail: `${hydro ? 'Orifices' : 'Broches'} sans liaison : ${libres.join(', ')}. Un point oublié est une erreur de câblage fréquente ; s’il est volontairement libre, ignorez cet avis.`,
        elements: [c.id],
      }),
    )
  }
  return sortie
}

function reperesVides(doc: SchemaDoc): Probleme[] {
  return doc.composants
    .filter((c) => !c.repere && trouverSymbole(c.type)?.prefixe)
    .map((c) =>
      probleme({
        regle: 'repere-vide',
        gravite: 'conseil',
        titre: `${trouverSymbole(c.type)!.nom} sans repère`,
        detail: 'Un repère (-Q1, -K2…) permet de retrouver l’appareil sur la machine et dans les dossiers.',
        elements: [c.id],
        correction: { libelle: 'Attribuer le prochain repère libre', appliquer: (d) => attribuerRepere(d, c.id) },
      }),
    )
}

// ---------- Électrique ----------

/** Deux bornes d'une même source reliées sans rien entre elles. */
function courtsCircuits(doc: SchemaDoc): Probleme[] {
  const g = new Graphe(doc, passantFixe)
  const paires: Record<string, [string, string][]> = {
    reseau: [['L1', 'L2'], ['L1', 'L3'], ['L2', 'L3'], ['L1', 'N'], ['L2', 'N'], ['L3', 'N']],
    'alimentation-24v': [['+', '-'], ['L', 'N']],
    transformateur: [['1', '2'], ['3', '4']],
  }
  const sortie: Probleme[] = []
  for (const c of doc.composants) {
    for (const [a, b] of paires[c.type] ?? []) {
      if (g.atteint([cle(c.id, a)]).has(cle(c.id, b)))
        sortie.push(
          probleme({
            regle: 'court-circuit',
            gravite: 'critique',
            titre: `Court-circuit sur ${nomDe(c)}`,
            detail: `Les bornes ${a} et ${b} de ${nomDe(c)} sont reliées directement, sans aucun appareil entre elles. Ne mettez jamais sous tension avant correction.`,
            elements: [c.id],
            cible: `${c.id}:${a}-${b}`,
          }),
        )
    }
  }
  return sortie
}

function protectionMoteur(doc: SchemaDoc): Probleme[] {
  const sortie: Probleme[] = []
  const gs = {
    courant: new Graphe(doc, passantElec, (c) => PROTECTIONS_COURANT.has(c.type)),
    thermique: new Graphe(doc, passantElec, (c) => PROTECTIONS_THERMIQUES.has(c.type)),
  }
  const phases = par(doc, 'reseau').flatMap((c) => ['L1', 'L2', 'L3'].map((b) => cle(c.id, b)))
  for (const m of par(doc, (c) => MOTEURS.has(c.type))) {
    const bornes = m.broches.map((b) => b.id).filter((b) => b !== 'PE').map((b) => cle(m.id, b))
    const verscourant = gs.courant.atteint(bornes)
    if (phases.some((p) => verscourant.has(p)))
      sortie.push(
        probleme({
          regle: 'circuit-sans-protection',
          gravite: 'avertissement',
          titre: `${nomDe(m)} sans protection contre les surintensités`,
          detail: 'Un chemin relie ce moteur au réseau sans passer par un disjoncteur ou un fusible.',
          elements: [m.id],
        }),
      )
    const versthermique = gs.thermique.atteint(bornes)
    const variateur = contient(gs.thermique, versthermique, (c, b) => c.type === 'variateur' && ['U', 'V', 'W'].includes(b)).length > 0
    if (!variateur && phases.some((p) => versthermique.has(p)))
      sortie.push(
        probleme({
          regle: 'moteur-sans-thermique',
          gravite: 'critique',
          titre: `${nomDe(m)} sans protection thermique`,
          detail: 'Aucun relais thermique ni disjoncteur moteur sur le chemin entre le réseau et ce moteur : une surcharge peut l’endommager.',
          elements: [m.id],
        }),
      )
  }
  return sortie
}

function arretsUrgence(doc: SchemaDoc): Probleme[] {
  const sortie: Probleme[] = []
  const actionneurs = par(doc, (c) => ACTIONNEURS.has(c.type))
  const urgences = par(doc, (c) => c.type === 'arret-urgence' || c.type === 'module-securite')
  if (actionneurs.length && !urgences.length)
    sortie.push(
      probleme({
        regle: 'urgence-absente',
        gravite: 'critique',
        titre: 'Aucun arrêt d’urgence dans ce schéma',
        detail: 'Cette installation commande des organes en mouvement mais ne contient aucun arrêt d’urgence. Il doit couper la commande de tous les actionneurs dangereux (voir la norme de la machine).',
        elements: [],
        cible: 'doc',
        correction: { libelle: 'Poser un arrêt d’urgence (NF) à câbler en série avec la commande', appliquer: (d) => poser(d, 'arret-urgence').doc },
      }),
    )
  for (const c of par(doc, (c) => ['bp-no', 'selecteur', 'contact-no'].includes(c.type) && TEXTE_URGENCE.test(`${c.repere} ${c.proprietes.valeur ?? ''} ${c.proprietes.fonction ?? ''}`))) {
    sortie.push(
      probleme({
        regle: 'urgence-no',
        gravite: 'critique',
        titre: `Arrêt d’urgence câblé en contact NO (${nomDe(c)})`,
        detail: 'Un arrêt d’urgence doit être un contact normalement fermé (NF) à ouverture forcée : si le fil casse, la machine doit s’arrêter.',
        elements: [c.id],
        correction: { libelle: 'Remplacer par un arrêt d’urgence NF', appliquer: (d) => changerType(d, c.id, 'arret-urgence', { '13': '11', '14': '12' }) },
      }),
    )
  }
  return sortie
}

/** Auto-maintien (contact NO en parallèle du bouton marche) sans contact d'arrêt dans l'alimentation de la bobine. */
function autoMaintienElec(doc: SchemaDoc): Probleme[] {
  const g = new Graphe(doc, passantElec, (c) => CONTACTS_NF.has(c.type))
  const nets = new Graphe(doc, aucun)
  const sortie: Probleme[] = []
  const alimentations = (c: Composant, b: string) => (c.type === 'alimentation-24v' && (b === '+' || b === 'L')) || (c.type === 'reseau' && b.startsWith('L'))
  for (const bobine of par(doc, (c) => BOBINES.has(c.type) && !!c.repere)) {
    const maintiens = par(doc, (c) => c.type === 'contact-no' && c.repere === bobine.repere)
    const enParallele = maintiens.some((m) => {
      const a = nets.atteint([cle(m.id, '13')])
      return contient(nets, a, (c) => c.type === 'bp-no' || c.type === 'selecteur').length > 0
    })
    if (!enParallele) continue
    const alimente = g.atteint(['A1', 'A2'].map((b) => cle(bobine.id, b)))
    if (contient(g, alimente, alimentations).length > 0)
      sortie.push(
        probleme({
          regle: 'auto-maintien-sans-arret',
          gravite: 'avertissement',
          titre: `Auto-maintien de ${nomDe(bobine)} sans contact d’arrêt`,
          detail: 'La bobine reste alimentée par son propre contact, mais aucun contact NF (bouton d’arrêt, arrêt d’urgence, thermique…) n’est en série pour la couper.',
          elements: [bobine.id, ...maintiens.map((m) => m.id)],
        }),
      )
  }
  return sortie
}

function contactsEtBobines(doc: SchemaDoc): Probleme[] {
  const sortie: Probleme[] = []
  const bobines = par(doc, (c) => BOBINES.has(c.type))
  const tempos = par(doc, (c) => c.type === 'bobine-tempo')
  for (const c of par(doc, (c) => (CONTACTS_BOBINE.has(c.type) || CONTACTS_TEMPO.has(c.type)) && !!c.repere)) {
    if (par(doc, (x) => ['sectionneur', 'disjoncteur', 'disjoncteur-moteur'].includes(x.type) && !!x.repere && x.repere === c.repere).length) continue
    const source = CONTACTS_TEMPO.has(c.type) ? tempos : bobines
    if (!source.some((b) => b.repere === c.repere))
      sortie.push(
        probleme({
          regle: 'contact-sans-bobine',
          gravite: 'avertissement',
          titre: `Contact ${c.repere} sans bobine`,
          detail: `Aucune ${CONTACTS_TEMPO.has(c.type) ? 'bobine temporisée' : 'bobine'} ${c.repere} dans le schéma : ce contact ne sera jamais commandé.`,
          elements: [c.id],
        }),
      )
  }
  const contacts = par(doc, (c) => CONTACTS_BOBINE.has(c.type) || CONTACTS_TEMPO.has(c.type))
  for (const b of [...bobines, ...tempos].filter((b) => b.repere)) {
    if (!contacts.some((c) => c.repere === b.repere))
      sortie.push(
        probleme({
          regle: 'bobine-sans-contact',
          gravite: 'conseil',
          titre: `Bobine ${b.repere} sans contact`,
          detail: `Aucun contact ${b.repere} dans ce schéma : cette bobine ne commande rien ici (ou ses contacts sont sur une autre page).`,
          elements: [b.id],
        }),
      )
  }
  return sortie
}

function masses(doc: SchemaDoc): Probleme[] {
  const g = new Graphe(doc, passantElec)
  const sortie: Probleme[] = []
  for (const m of par(doc, (c) => MOTEURS.has(c.type))) {
    const a = g.atteint([cle(m.id, 'PE')])
    if (!contient(g, a, (c, b) => c.type === 'terre' || (c.type === 'reseau' && b === 'PE')).length)
      sortie.push(
        probleme({
          regle: 'masse-sans-terre',
          gravite: 'critique',
          titre: `Masse de ${nomDe(m)} non reliée à la terre`,
          detail: 'La carcasse métallique du moteur doit être reliée au conducteur de protection (PE).',
          elements: [m.id],
          correction: { libelle: 'Poser une terre et la relier au PE du moteur', appliquer: (d) => ajouterTerre(d, m.id) },
        }),
      )
  }
  return sortie
}

function commandeSansFusible(doc: SchemaDoc): Probleme[] {
  const g = new Graphe(doc, passantElec, (c) => PROTECTIONS_COURANT.has(c.type))
  const sortie: Probleme[] = []
  const charges = (c: Composant) => ['bobine-contacteur', 'relais', 'bobine-tempo', 'voyant', 'module-securite'].includes(c.type)
  for (const a of par(doc, 'alimentation-24v')) {
    if (doc.domaine !== 'electrique') break
    const atteint = g.atteint([cle(a.id, '+')])
    const touchees = contient(g, atteint, charges)
    if (touchees.length)
      sortie.push(
        probleme({
          regle: 'commande-sans-protection',
          gravite: 'avertissement',
          titre: `Circuit de commande sans fusible (${nomDe(a)})`,
          detail: `${liste(touchees.slice(0, 4))} sont alimentés directement par ${nomDe(a)} sans fusible ni disjoncteur sur le +24 V.`,
          elements: [a.id, ...touchees.map((c) => c.id)],
        }),
      )
  }
  return sortie
}

// ---------- Hydraulique ----------

function hydraulique(doc: SchemaDoc): Probleme[] {
  const sortie: Probleme[] = []
  const pompes = par(doc, 'pompe')
  const limiteurs = par(doc, 'limiteur-pression')
  if (pompes.length && !limiteurs.length)
    sortie.push(
      probleme({
        regle: 'sans-limiteur',
        gravite: 'critique',
        titre: 'Aucun limiteur de pression',
        detail: 'Une pompe sans limiteur de pression peut faire monter la pression sans limite : rupture de flexible ou de composant.',
        elements: pompes.map((p) => p.id),
        cible: 'doc',
        correction: { libelle: 'Poser un limiteur de pression (à relier au refoulement et au réservoir)', appliquer: (d) => poser(d, 'limiteur-pression').doc },
      }),
    )
  const g = new Graphe(doc, passantHydro)
  for (const p of pompes) {
    if (!limiteurs.length) break
    const a = g.atteint([cle(p.id, 'P')])
    if (!contient(g, a, (c, b) => c.type === 'limiteur-pression' && b === 'P').length)
      sortie.push(
        probleme({
          regle: 'limiteur-hors-circuit',
          gravite: 'avertissement',
          titre: `Le limiteur de pression n’est pas relié au refoulement de ${nomDe(p)}`,
          detail: 'Le limiteur ne protège que la partie du circuit à laquelle il est relié (orifice P).',
          elements: [p.id, ...limiteurs.map((l) => l.id)],
          cible: p.id,
        }),
      )
  }
  const stricte = new Graphe(doc, aucun)
  for (const acc of par(doc, 'accumulateur')) {
    const a = stricte.atteint([cle(acc.id, 'P')])
    if (!contient(stricte, a, (c) => c.type === 'robinet').length)
      sortie.push(
        probleme({
          regle: 'accumulateur-sans-decharge',
          gravite: 'critique',
          titre: `${nomDe(acc)} sans dispositif de décharge`,
          detail: 'Un accumulateur garde la pression après l’arrêt de la machine. Il faut un robinet de décharge, relié au réservoir, avant toute intervention.',
          elements: [acc.id],
          correction: { libelle: 'Poser un robinet de décharge sur l’accumulateur (à relier au réservoir)', appliquer: (d) => poserEtRelier(d, 'robinet', 'A', acc.id, 'P') },
        }),
      )
  }
  return sortie
}

// ---------- Électronique ----------

function electronique(doc: SchemaDoc): Probleme[] {
  const sortie: Probleme[] = []
  const g = new Graphe(doc, aucun)
  const masse = (c: Composant, b: string) => c.type === 'masse' || (c.type === 'alimentation-24v' && b === '-') || (c.type === 'regulateur' && b === 'GND')
  const alim = (c: Composant, b: string) => (c.type === 'alimentation-24v' && b === '+') || (c.type === 'regulateur' && (b === 'IN' || b === 'OUT'))
  for (const c of par(doc, 'condensateur-polarise')) {
    const plus = g.atteint([cle(c.id, '+')])
    const moins = g.atteint([cle(c.id, '-')])
    if (contient(g, plus, masse).length || contient(g, moins, alim).length)
      sortie.push(
        probleme({
          regle: 'condensateur-inverse',
          gravite: 'critique',
          titre: `Condensateur polarisé ${nomDe(c)} monté à l’envers`,
          detail: 'Le + est relié à la masse, ou le − à l’alimentation. Un condensateur chimique inversé peut chauffer et éclater. Déchargez les condensateurs avant toute intervention.',
          elements: [c.id],
          correction: { libelle: 'Inverser les branchements + et −', appliquer: (d) => echangerBroches(d, c.id, '+', '-') },
        }),
      )
  }
  for (const led of par(doc, 'led')) {
    const a = new Set([...g.atteint([cle(led.id, 'A')]), ...g.atteint([cle(led.id, 'K')])])
    if (!contient(g, a, (c) => c.type === 'resistance').length)
      sortie.push(
        probleme({
          regle: 'led-sans-resistance',
          gravite: 'avertissement',
          titre: `${nomDe(led)} sans résistance de limitation`,
          detail: 'Une LED branchée sans résistance (ou source de courant) en série risque de griller.',
          elements: [led.id],
          correction: { libelle: 'Poser une résistance de 1 kΩ reliée à l’anode (à insérer en série)', appliquer: (d) => poserEtRelier(d, 'resistance', '2', led.id, 'A') },
        }),
      )
  }
  return sortie
}

// ---------- Programme d'automate ----------

function contactsDe(elements: Element[]): Contact[] {
  return elements.flatMap((e) => (e.t === 'contact' ? [e] : e.branches.flatMap(contactsDe)))
}

const motif = (nom: string) => new RegExp(`(^|[^A-Za-z0-9_.])${nom.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_.])`)

function variablesLues(prog: Programme): Set<string> {
  const lues = new Set<string>()
  for (const r of prog.reseaux) {
    contactsDe(r.logique).forEach((c) => lues.add(c.variable))
    for (const s of r.sorties) if (s.t === 'compteur') contactsDe(s.reset).forEach((c) => lues.add(c.variable))
  }
  for (const b of prog.blocs) if (b.type === 'ENTREE' && b.variable) lues.add(b.variable)
  const texte = prog.transitions.map((t) => t.condition).join(' ')
  for (const es of prog.entreesSorties) if (motif(es.adresse).test(texte)) lues.add(es.adresse)
  return lues
}

function variablesEcrites(prog: Programme): Set<string> {
  const ecrites = new Set<string>()
  for (const r of prog.reseaux) for (const s of r.sorties) ecrites.add(s.variable)
  for (const b of prog.blocs) if (b.type === 'SORTIE' && b.variable) ecrites.add(b.variable)
  for (const e of prog.etapes) e.actions.forEach((a) => ecrites.add(a))
  return ecrites
}

function programme(doc: SchemaDoc): Probleme[] {
  const prog = doc.programme
  if (!prog) return []
  const sortie: Probleme[] = []

  // Double commande d'une même bobine.
  const bobines = new Map<string, number>()
  for (const r of prog.reseaux)
    for (const s of r.sorties) if (s.t === 'bobine' && (s.mode ?? 'normal') !== 'set' && s.mode !== 'reset') bobines.set(s.variable, (bobines.get(s.variable) ?? 0) + 1)
  for (const [v, n] of bobines)
    if (n > 1)
      sortie.push(
        probleme({
          regle: 'double-bobine',
          gravite: 'avertissement',
          titre: `${v} commandée par ${n} bobines`,
          detail: 'En Ladder, seule la dernière bobine écrit vraiment la sortie : les autres sont écrasées à chaque cycle. Regroupez les conditions dans un seul réseau.',
          elements: [],
          cible: v,
        }),
      )

  // Auto-maintien sans contact d'arrêt (contact NF en série).
  for (const r of prog.reseaux) {
    for (const s of r.sorties) {
      if (s.t !== 'bobine') continue
      const maintien = r.logique.some((e) => e.t === 'parallele' && e.branches.some((b) => contactsDe(b).some((c) => c.variable === s.variable && !c.nf)))
      const serie = contactsDe(r.logique.filter((e) => e.t === 'contact'))
      // Un contact d'arrêt est souvent lu « normalement ouvert » dans le programme (l'entrée est câblée en NF) :
      // on ne signale donc que l'absence totale de contact en série.
      if (maintien && serie.length === 0)
        sortie.push(
          probleme({
            regle: 'auto-maintien-sans-arret',
            gravite: 'avertissement',
            titre: `Auto-maintien de ${s.variable} sans contact d’arrêt`,
            detail: 'Le réseau se maintient lui-même et aucun contact n’est en série pour le couper : une fois lancé, il ne s’arrête plus. Ajoutez une entrée d’arrêt (câblée en NF sur le terrain).',
            elements: [],
            cible: `${r.id}:${s.variable}`,
          }),
        )
    }
  }

  // Grafcet.
  if (prog.langage === 'grafcet' && prog.etapes.length) {
    if (!prog.etapes.some((e) => e.initiale))
      sortie.push(probleme({ regle: 'grafcet-sans-initiale', gravite: 'critique', titre: 'Grafcet sans étape initiale', detail: 'Il faut au moins une étape initiale : sans elle le Grafcet ne démarre jamais.', elements: [], cible: 'doc' }))
    for (const e of prog.etapes) {
      if (!prog.transitions.some((t) => t.de.includes(e.id)))
        sortie.push(probleme({ regle: 'etape-sans-sortie', gravite: 'avertissement', titre: `Étape ${e.numero} sans transition de sortie`, detail: 'Une fois cette étape active, le Grafcet reste bloqué : aucune transition ne part de cette étape.', elements: [], cible: e.id }))
      if (!e.initiale && !prog.transitions.some((t) => t.vers.includes(e.id)))
        sortie.push(probleme({ regle: 'etape-inaccessible', gravite: 'avertissement', titre: `Étape ${e.numero} jamais atteinte`, detail: 'Aucune transition n’arrive sur cette étape : elle ne sera jamais active.', elements: [], cible: e.id }))
    }
  }

  // Entrées/sorties.
  const lues = variablesLues(prog)
  const ecrites = variablesEcrites(prog)
  const cartes = par(doc, 'automate-sorties')
  for (const es of prog.entreesSorties) {
    if (es.sens === 'entree' && !lues.has(es.adresse))
      sortie.push(probleme({ regle: 'entree-inutilisee', gravite: 'conseil', titre: `Entrée ${es.adresse} inutilisée`, detail: `${es.adresse}${es.commentaire ? ` (${es.commentaire})` : ''} n’est lue par aucune partie du programme.`, elements: [], cible: es.adresse }))
    if (es.sens === 'sortie' && !ecrites.has(es.adresse))
      sortie.push(probleme({ regle: 'sortie-non-commandee', gravite: 'conseil', titre: `Sortie ${es.adresse} jamais commandée`, detail: `${es.adresse}${es.commentaire ? ` (${es.commentaire})` : ''} n’est écrite par aucune partie du programme.`, elements: [], cible: es.adresse }))
    if (es.sens === 'sortie' && ecrites.has(es.adresse) && cartes.length) {
      const g = new Graphe(doc, aucun)
      const cablee = es.borne && g.relie(cle(es.borne.composant, es.borne.broche))
      if (!cablee)
        sortie.push(
          probleme({
            regle: 'sortie-non-cablee',
            gravite: 'avertissement',
            titre: `Sortie ${es.adresse} commandée mais non câblée`,
            detail: es.borne ? `La borne reliée à ${es.adresse} n’est branchée à aucun appareil dans le schéma.` : `${es.adresse} n’est reliée à aucune borne de la carte de sorties du schéma.`,
            elements: es.borne ? [es.borne.composant] : cartes.map((c) => c.id),
            cible: es.adresse,
          }),
        )
    }
  }
  return sortie
}

// ---------- Ensemble ----------

const ORDRE: Record<Gravite, number> = { critique: 0, avertissement: 1, conseil: 2 }

/** Toutes les règles qui concernent ce schéma, les plus graves d'abord. */
export function verifier(doc: SchemaDoc): Probleme[] {
  const elec = doc.domaine === 'electrique'
  const tous = [
    ...brochesLibres(doc),
    ...(elec ? [...courtsCircuits(doc), ...protectionMoteur(doc), ...arretsUrgence(doc), ...autoMaintienElec(doc), ...contactsEtBobines(doc), ...masses(doc), ...commandeSansFusible(doc)] : []),
    ...(doc.domaine === 'hydraulique' ? hydraulique(doc) : []),
    ...(doc.domaine === 'electronique' ? electronique(doc) : []),
    ...programme(doc),
    ...reperesVides(doc),
  ]
  const vus = new Set<string>()
  return tous.filter((p) => (vus.has(p.id) ? false : (vus.add(p.id), true))).sort((a, b) => ORDRE[a.gravite] - ORDRE[b.gravite])
}

export const compter = (ps: Probleme[]): Record<Gravite, number> => Object.fromEntries(GRAVITES.map((g) => [g, ps.filter((p) => p.gravite === g).length])) as Record<Gravite, number>

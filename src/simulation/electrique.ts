// Simulation simplifiée des schémas électriques et électroniques : « le courant passe ou non ».
// Pas de calcul d'intensité ni de tension : on suit seulement qui est relié à quoi.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import { dureeMs, type Commandes, type EtatComposant, type FluxLiaison } from './types.ts'

type Genre = 'ac' | 'pos' | 'neg'
interface Source { noeud: string; genre: Genre; nom: string }
interface Arc { a: string; b: string; sens: 'bi' | 'ab'; imp: boolean; liaison?: string }
interface Etiquette { genre: Genre; nom: string; direct: boolean; dist: number }

export interface EntreeElec {
  commandes: Commandes
  excites: Record<string, boolean>
  minuteurs: Record<string, number>
  /** Sorties d'automate activées par le programme : « carte:Q1 » → vrai. */
  sortiesAuto?: Record<string, boolean>
}
export interface SortieElec {
  excites: Record<string, boolean>
  composants: Record<string, EtatComposant>
  liaisons: Record<string, FluxLiaison>
  alertes: string[]
  /** Temps restant de chaque temporisation en cours. */
  restants: number[]
  /** Entrées d'automate sous tension : « carte:I1 » → vrai. */
  entreesAuto: Record<string, boolean>
}

const BOBINES = new Set(['bobine-contacteur', 'relais', 'bobine-tempo', 'relais-carte', 'module-securite'])
const noeud = (c: Composant, broche: string) => `${c.id}:${broche}`

export const estBobine = (c: Composant) => BOBINES.has(c.type)
export const estSource = (c: Composant) => c.type === 'connecteur' && roleConnecteur(c) === 'Entrée'
export function roleConnecteur(c: Composant): 'Entrée' | 'Sortie' {
  const role = c.proprietes.role ?? (c.proprietes.valeur?.startsWith('Entrée') ? 'Entrée' : 'Sortie')
  return role === 'Entrée' ? 'Entrée' : 'Sortie'
}

function bfs(adj: Map<string, { vers: string; imp: boolean }[]>, depart: string, autorise: (a: { imp: boolean }) => boolean): Map<string, number> {
  const dist = new Map([[depart, 0]])
  const file = [depart]
  for (let i = 0; i < file.length; i++) {
    const n = file[i]!
    for (const arc of adj.get(n) ?? []) {
      if (!autorise(arc) || dist.has(arc.vers)) continue
      dist.set(arc.vers, dist.get(n)! + 1)
      file.push(arc.vers)
    }
  }
  return dist
}

export function simulerElec(doc: SchemaDoc, entree: EntreeElec): SortieElec {
  const { commandes } = entree
  const parId = new Map(doc.composants.map((c) => [c.id, c]))
  const bobinesDe = (repere: string) => doc.composants.filter((c) => estBobine(c) && c.repere === repere)
  const minuterieFinie = (repere: string) =>
    bobinesDe(repere).some((c) => c.type === 'bobine-tempo' && (entree.minuteurs[c.id] ?? 0) >= dureeMs(c.proprietes.valeur))
  const excite = (repere: string, excites: Record<string, boolean>) => bobinesDe(repere).some((c) => excites[c.id])
  const declenche = (repere: string) =>
    doc.composants.some((c) => c.type === 'relais-thermique' && c.repere === repere && commandes[c.id] === 'declenche')

  // Un contact auxiliaire peut suivre une bobine, ou la manette d'un sectionneur / disjoncteur de même repère.
  const manuel = (repere: string) =>
    !!repere && doc.composants.some((c) => ['sectionneur', 'disjoncteur', 'disjoncteur-moteur'].includes(c.type) && c.repere === repere && commandes[c.id] !== 'ouvert')

  function calculer(excites: Record<string, boolean>) {
    // 1. Quels contacts conduisent ?
    const arcs: Arc[] = doc.liaisons.map((l) => ({ a: `${l.de.composant}:${l.de.broche}`, b: `${l.vers.composant}:${l.vers.broche}`, sens: 'bi', imp: false, liaison: l.id }))
    const contacts: Record<string, boolean> = {}
    const lien = (c: Composant, a: string, b: string, sens: Arc['sens'] = 'bi', imp = false) =>
      arcs.push({ a: noeud(c, a), b: noeud(c, b), sens, imp })
    const trois = (c: Composant, ferme: boolean) => {
      contacts[c.id] = ferme
      if (ferme) for (const [a, b] of [['1', '2'], ['3', '4'], ['5', '6']] as const) lien(c, a, b)
    }
    const un = (c: Composant, a: string, b: string, ferme: boolean) => {
      contacts[c.id] = ferme
      if (ferme) lien(c, a, b)
    }
    for (const c of doc.composants) {
      const cmd = commandes[c.id]
      switch (c.type) {
        case 'borne': lien(c, '1', '2'); break
        case 'fusible': lien(c, '1', '2'); break
        case 'fusible-carte': lien(c, '1', '2'); break
        case 'sectionneur': case 'disjoncteur': case 'disjoncteur-moteur': trois(c, cmd !== 'ouvert'); break
        case 'differentiel': lien(c, '1', '2'); lien(c, 'N', "N'"); break
        case 'relais-thermique': for (const [a, b] of [['1', '2'], ['3', '4'], ['5', '6']] as const) lien(c, a, b); break
        case 'contacts-puissance': trois(c, excite(c.repere, excites)); break
        case 'contact-no': un(c, '13', '14', excite(c.repere, excites) || manuel(c.repere)); break
        case 'contact-nf': un(c, '21', '22', !excite(c.repere, excites) && !manuel(c.repere)); break
        case 'contact-tempo': un(c, '17', '18', minuterieFinie(c.repere)); break
        case 'contact-tempo-nf': un(c, '55', '56', !minuterieFinie(c.repere)); break
        case 'contact-thermique': un(c, '95', '96', !declenche(c.repere)); break
        case 'contact-thermique-no': un(c, '97', '98', declenche(c.repere)); break
        case 'bp-no': un(c, '13', '14', cmd === 'appuye'); break
        case 'bp-nf': un(c, '11', '12', cmd !== 'appuye'); break
        case 'arret-urgence': un(c, '11', '12', cmd !== 'enfonce'); break
        case 'selecteur': un(c, '13', '14', cmd === 'position2'); break
        case 'fin-de-course': un(c, '13', '14', cmd === 'actionne'); break
        case 'capteur-inductif': case 'capteur-photo': un(c, '+', 'S', cmd === 'detecte'); break
        case 'resistance': lien(c, '1', '2', 'bi', true); break
        case 'bobine': lien(c, '1', '2'); break
        case 'diode': lien(c, 'A', 'K', 'ab'); break
        case 'zener': lien(c, 'A', 'K', 'ab'); break
        case 'relais-carte': un(c, 'COM', 'NO', !!excites[c.id]); break
      }
      if (c.type === 'module-securite') un(c, '13', '14', !!excites[c.id])
    }

    const adjPos = new Map<string, { vers: string; imp: boolean; liaison?: string }[]>()
    const adjAc = new Map<string, { vers: string; imp: boolean; liaison?: string }[]>()
    const adjNeg = new Map<string, { vers: string; imp: boolean; liaison?: string }[]>()
    const ajouter = (m: typeof adjPos, de: string, vers: string, imp: boolean, liaison?: string) => {
      const liste = m.get(de) ?? []
      liste.push({ vers, imp, liaison })
      m.set(de, liste)
    }
    for (const { a, b, sens, imp, liaison } of arcs) {
      ajouter(adjPos, a, b, imp, liaison)
      ajouter(adjNeg, b, a, imp, liaison)
      if (sens === 'bi') {
        ajouter(adjPos, b, a, imp, liaison)
        ajouter(adjNeg, a, b, imp, liaison)
        ajouter(adjAc, a, b, imp, liaison)
        ajouter(adjAc, b, a, imp, liaison)
      }
    }
    const adjacences = { pos: adjPos, neg: adjNeg, ac: adjAc }

    // 2. Qui alimente quoi ? On répète tant que de nouvelles sources s'allument (alimentation, régulateur…).
    let etiquettes = new Map<string, Etiquette[]>()
    const par = (id: string) => etiquettes.get(id) ?? []
    const noms = (n: string, genre: Genre) => new Set(par(n).filter((e) => e.genre === genre).map((e) => e.nom))
    const distinct = (a: Set<string>, b: Set<string>) => [...a].some((x) => [...b].some((y) => x !== y))
    const alimente = (a: string, b: string, polarise = false) =>
      distinct(noms(a, 'ac'), noms(b, 'ac')) ||
      (noms(a, 'pos').size > 0 && noms(b, 'neg').size > 0) ||
      (!polarise && noms(a, 'neg').size > 0 && noms(b, 'pos').size > 0)

    for (let tour = 0; tour < 8; tour++) {
      const actuelles: Source[] = []
      for (const c of doc.composants) {
        const n = (b: string) => noeud(c, b)
        switch (c.type) {
          case 'reseau':
            for (const b of ['L1', 'L2', 'L3', 'N']) actuelles.push({ noeud: n(b), genre: 'ac', nom: b })
            break
          case 'alimentation-24v':
            if (alimente(n('L'), n('N'))) actuelles.push({ noeud: n('+'), genre: 'pos', nom: '+24' }, { noeud: n('-'), genre: 'neg', nom: '0V24' })
            break
          case 'transformateur':
            if (alimente(n('1'), n('2'))) actuelles.push({ noeud: n('3'), genre: 'ac', nom: `${c.id}S1` }, { noeud: n('4'), genre: 'ac', nom: `${c.id}S2` })
            break
          case 'variateur':
            if (['L1', 'L2', 'L3'].every((b) => noms(n(b), 'ac').size > 0))
              for (const b of ['U', 'V', 'W']) actuelles.push({ noeud: n(b), genre: 'ac', nom: `${c.id}${b}` })
            break
          case 'connecteur':
            if (estSource(c) && commandes[c.id] !== 'coupe') actuelles.push({ noeud: n('1'), genre: 'pos', nom: `${c.id}+` }, { noeud: n('2'), genre: 'neg', nom: 'GND' })
            break
          case 'automate-sorties':
            // La carte n'émet que si elle est alimentée : la coupure câblée de l'arrêt d'urgence reste prioritaire.
            if (noms(n('L+'), 'pos').size > 0)
              for (const b of c.broches) if (b.id.startsWith('Q') && entree.sortiesAuto?.[n(b.id)]) actuelles.push({ noeud: n(b.id), genre: 'pos', nom: `${c.id}${b.id}` })
            break
          case 'masse':
            actuelles.push({ noeud: n('GND'), genre: 'neg', nom: 'GND' })
            break
          case 'regulateur':
            if (noms(n('IN'), 'pos').size > 0 && noms(n('GND'), 'neg').size > 0) actuelles.push({ noeud: n('OUT'), genre: 'pos', nom: `${c.id}reg` })
            break
        }
      }
      const suivantes = new Map<string, Etiquette[]>()
      for (const s of actuelles) {
        const adj = adjacences[s.genre]
        const tout = bfs(adj, s.noeud, () => true)
        const direct = bfs(adj, s.noeud, (a) => !a.imp)
        for (const [n, dist] of tout) {
          const liste = suivantes.get(n) ?? []
          liste.push({ genre: s.genre, nom: s.nom, direct: direct.has(n), dist })
          suivantes.set(n, liste)
        }
      }
      const stable = [...suivantes.entries()].every(([k, v]) => v.length === (etiquettes.get(k)?.length ?? -1)) && suivantes.size === etiquettes.size
      etiquettes = suivantes
      if (stable) break
    }

    // 3. Les récepteurs
    const nouveaux: Record<string, boolean> = {}
    const etats: Record<string, EtatComposant> = {}
    const actifs = new Set<string>() // broches de récepteurs en marche
    const marque = (c: Composant, ...broches: string[]) => broches.forEach((b) => actifs.add(noeud(c, b)))
    for (const c of doc.composants) {
      const n = (b: string) => noeud(c, b)
      const e: EtatComposant = (etats[c.id] = {})
      if (c.id in contacts) e.ferme = contacts[c.id]
      if (estBobine(c)) {
        const on = alimente(n('A1'), n('A2'))
        nouveaux[c.id] = on
        e.actif = on
        if (on) marque(c, 'A1', 'A2')
        if (c.type === 'bobine-tempo') {
          const duree = dureeMs(c.proprietes.valeur)
          const ecoule = entree.minuteurs[c.id] ?? 0
          e.texte = on ? (ecoule >= duree ? 'terminée' : `${(ecoule / 1000).toFixed(1)} / ${(duree / 1000).toString().replace('.', ',')} s`) : undefined
        }
      }
      switch (c.type) {
        case 'voyant': e.actif = alimente(n('X1'), n('X2')); if (e.actif) marque(c, 'X1', 'X2'); break
        case 'led': e.actif = alimente(n('A'), n('K'), true); if (e.actif) marque(c, 'A', 'K'); break
        case 'moteur': {
          const phases = new Set(['U1', 'V1', 'W1'].flatMap((b) => [...noms(n(b), 'ac')]))
          e.actif = ['U1', 'V1', 'W1'].every((b) => noms(n(b), 'ac').size > 0) && phases.size >= 3
          if (e.actif) {
            marque(c, 'U1', 'V1', 'W1')
            const sens = sensRotation(['U1', 'V1', 'W1'].map((b) => [...noms(n(b), 'ac')]))
            if (sens) {
              e.sens = sens
              e.texte = sens === 'horaire' ? 'sens horaire' : 'sens inverse'
            }
          }
          break
        }
        case 'moteur-6-bornes': {
          const alim3 = ['U1', 'V1', 'W1'].every((b) => noms(n(b), 'ac').size > 0) && new Set(['U1', 'V1', 'W1'].flatMap((b) => [...noms(n(b), 'ac')])).size >= 3
          const racine = (b: string) => racineNet(arcs, n(b))
          const etoile = alim3 && racine('U2') === racine('V2') && racine('V2') === racine('W2')
          const triangle = ['U', 'V', 'W'].every((p) => distinct(noms(n(`${p}1`), 'ac'), noms(n(`${p}2`), 'ac')))
          e.actif = etoile || triangle
          e.texte = etoile ? 'étoile' : triangle ? 'triangle' : undefined
          if (e.actif) marque(c, 'U1', 'V1', 'W1', 'U2', 'V2', 'W2')
          break
        }
        case 'alimentation-24v': e.actif = alimente(n('L'), n('N')); break
        case 'relais-thermique': if (commandes[c.id] === 'declenche') e.texte = 'déclenché'; break
        case 'arret-urgence': if (commandes[c.id] === 'enfonce') e.texte = 'enfoncé'; break
        case 'capteur-inductif': case 'capteur-photo': e.actif = commandes[c.id] === 'detecte'; if (e.actif) e.texte = 'détecte'; break
        case 'connecteur': if (estSource(c)) e.actif = commandes[c.id] !== 'coupe'; break
      }
    }

    // 4. Court-circuit : deux potentiels différents reliés sans rien entre eux.
    const alertes: string[] = []
    for (const [n, liste] of etiquettes) {
      const d = liste.filter((x) => x.direct)
      const ac = new Set(d.filter((x) => x.genre === 'ac').map((x) => x.nom))
      if (ac.size > 1 || (d.some((x) => x.genre === 'pos') && d.some((x) => x.genre === 'neg'))) {
        const c = parId.get(n.split(':')[0]!)
        alertes.push(`Court-circuit détecté près de ${c?.repere || c?.type || 'un composant'}.`)
        break
      }
    }
    const entreesAuto: Record<string, boolean> = {}
    for (const c of doc.composants)
      if (c.type === 'automate-entrees') for (const b of c.broches) if (b.id.startsWith('I')) entreesAuto[noeud(c, b.id)] = noms(noeud(c, b.id), 'pos').size > 0
    return { nouveaux, etats, etiquettes, arcs, actifs, alertes, entreesAuto }
  }

  // Les bobines dépendent d'elles-mêmes (auto-maintien) : on part de l'état précédent et on répète jusqu'à stabilité.
  let excites = { ...entree.excites }
  let r = calculer(excites)
  let instable = false
  for (let tour = 0; tour < 40; tour++) {
    const pareil = doc.composants.every((c) => !estBobine(c) || !!r.nouveaux[c.id] === !!excites[c.id])
    if (pareil) break
    excites = { ...excites, ...r.nouveaux }
    r = calculer(excites)
    if (tour === 39) instable = true
  }
  const alertes = [...r.alertes]
  if (instable) alertes.push('Le montage oscille (il ne se stabilise pas) : vérifiez les contacts qui se coupent eux-mêmes.')
  excites = Object.fromEntries(doc.composants.filter(estBobine).map((c) => [c.id, !!r.nouveaux[c.id]]))

  // 5. Aspect des fils
  const classe = new Map<string, string>() // nœud → composante connexe (par conduction)
  for (const { a, b } of r.arcs) fusionner(classe, a, b)
  const classeActive = new Set([...r.actifs].map((n) => trouver(classe, n)))
  const liaisons: Record<string, FluxLiaison> = {}
  const ordre = (n: string, genre: Genre) => r.etiquettes.get(n)?.filter((e) => e.genre === genre).map((e) => e.dist) ?? []
  for (const l of doc.liaisons) {
    const a = `${l.de.composant}:${l.de.broche}`
    const b = `${l.vers.composant}:${l.vers.broche}`
    const genres = new Set([...(r.etiquettes.get(a) ?? []), ...(r.etiquettes.get(b) ?? [])].map((e) => e.genre))
    const teinte: FluxLiaison['teinte'] = genres.has('pos') ? 'pos' : genres.has('ac') ? 'ac' : genres.has('neg') ? 'neg' : null
    if (!teinte) {
      liaisons[l.id] = { etat: 'repos', teinte: null, sens: 1 }
      continue
    }
    const courant = classeActive.has(trouver(classe, a))
    // Le courant va du + vers le récepteur, et du récepteur vers le 0 V.
    const da = Math.min(Infinity, ...ordre(a, teinte === 'neg' ? 'neg' : teinte === 'pos' ? 'pos' : 'ac'))
    const db = Math.min(Infinity, ...ordre(b, teinte === 'neg' ? 'neg' : teinte === 'pos' ? 'pos' : 'ac'))
    const versB = teinte === 'neg' ? da > db : da < db
    liaisons[l.id] = { etat: courant ? 'courant' : 'vivant', teinte, sens: versB ? 1 : -1 }
    if (teinte === 'ac') {
      const phases = new Set([...(r.etiquettes.get(a) ?? []), ...(r.etiquettes.get(b) ?? [])].filter((e) => e.genre === 'ac' && e.direct).map((e) => e.nom))
      const p = phases.size === 1 ? ['L1', 'L2', 'L3'].indexOf([...phases][0]!) : -1
      if (p >= 0) liaisons[l.id]!.phase = (p + 1) as 1 | 2 | 3
    }
  }

  const restants = doc.composants
    .filter((c) => c.type === 'bobine-tempo' && r.nouveaux[c.id])
    .map((c) => dureeMs(c.proprietes.valeur) - (entree.minuteurs[c.id] ?? 0))
    .filter((t) => t > 0)
  return { excites, composants: r.etats, liaisons, alertes, restants, entreesAuto: r.entreesAuto }
}

/** Ordre des phases aux bornes d'un moteur : L1-L2-L3 (ou décalé) = horaire ; deux phases permutées = inverse. */
function sensRotation(bornes: string[][]): 'horaire' | 'inverse' | null {
  const p = bornes.map((noms) => (noms.length === 1 ? ['L1', 'L2', 'L3'].indexOf(noms[0]!) : -1))
  if (p.includes(-1) || new Set(p).size !== 3) return null
  return (p[1]! - p[0]! + 3) % 3 === 1 ? 'horaire' : 'inverse'
}

function racineNet(arcs: Arc[], depart: string): string {
  const classe = new Map<string, string>()
  for (const { a, b } of arcs) fusionner(classe, a, b)
  return trouver(classe, depart)
}
function trouver(m: Map<string, string>, x: string): string {
  let r = x
  while (m.has(r) && m.get(r) !== r) r = m.get(r)!
  return r
}
function fusionner(m: Map<string, string>, a: string, b: string) {
  const ra = trouver(m, a)
  const rb = trouver(m, b)
  if (!m.has(ra)) m.set(ra, ra)
  if (!m.has(rb)) m.set(rb, rb)
  if (ra !== rb) m.set(ra, rb)
}

// Simulation simplifiée des circuits hydrauliques : qui est sous pression, où l'huile circule, ce qui bouge.
// Pas de calcul de débit ni de pression exacte.
import type { Composant, SchemaDoc } from '../model/schemaDoc.ts'
import type { Commandes, EtatComposant, FluxLiaison } from './types.ts'

export const DUREE_COURSE = 3000

interface Arc { a: string; b: string; sens: 'bi' | 'ab'; chute?: boolean; charge?: boolean; relief?: boolean; liaison?: string }

export interface EntreeHydro {
  commandes: Commandes
  positions: Record<string, number>
  charges: Record<string, boolean>
}
export interface SortieHydro {
  composants: Record<string, EtatComposant>
  liaisons: Record<string, FluxLiaison>
  alertes: string[]
  charges: Record<string, boolean>
  /** Sens de déplacement de chaque vérin : 1 sort, -1 rentre, 0 immobile. */
  mouvements: Record<string, 1 | -1 | 0>
  /** Limiteurs de pression ouverts. */
  limiteursOuverts: string[]
}

const noeud = (c: Composant, p: string) => `${c.id}:${p}`

function atteint(adj: Map<string, string[]>, departs: Iterable<string>): Map<string, number> {
  const dist = new Map<string, number>()
  const file: string[] = []
  for (const d of departs) if (!dist.has(d)) (dist.set(d, 0), file.push(d))
  for (let i = 0; i < file.length; i++) {
    for (const v of adj.get(file[i]!) ?? []) {
      if (dist.has(v)) continue
      dist.set(v, dist.get(file[i]!)! + 1)
      file.push(v)
    }
  }
  return dist
}
function graphe(arcs: Arc[], inverse = false) {
  const m = new Map<string, string[]>()
  const ajouter = (de: string, vers: string) => m.set(de, [...(m.get(de) ?? []), vers])
  for (const { a, b, sens } of arcs) {
    const [x, y] = inverse ? [b, a] : [a, b]
    ajouter(x, y)
    if (sens === 'bi') ajouter(y, x)
  }
  return m
}

/** Plusieurs soupapes sur la même pression : seule celle qui est tarée le plus bas s'ouvre. */
function lesPlusBas<T extends { proprietes: Record<string, unknown> }>(liste: T[]): T[] {
  const tarage = (c: T) => parseFloat(String(c.proprietes.valeur ?? '')) || Infinity
  const bas = Math.min(...liste.map(tarage))
  return liste.filter((c) => tarage(c) === bas)
}

export function simulerHydro(doc: SchemaDoc, entree: EntreeHydro): SortieHydro {
  const { commandes } = entree
  const pompes = doc.composants.filter((c) => c.type === 'pompe' && commandes[c.id] !== 'arret')
  const reservoirs = doc.composants.filter((c) => c.type === 'reservoir').map((c) => noeud(c, 'T'))

  /** Arcs selon l'état : limiteurs ouverts et mouvements décidés plus bas. */
  function arcsDe(limiteurs: Set<string>, mouvements: Record<string, 1 | -1 | 0>): Arc[] {
    const arcs: Arc[] = doc.liaisons.map((l) => ({ a: `${l.de.composant}:${l.de.broche}`, b: `${l.vers.composant}:${l.vers.broche}`, sens: 'bi', liaison: l.id }))
    const lien = (c: Composant, a: string, b: string, sens: Arc['sens'] = 'ab', extra: Partial<Arc> = {}) => arcs.push({ a: noeud(c, a), b: noeud(c, b), sens, ...extra })
    for (const c of doc.composants) {
      const cmd = commandes[c.id]
      switch (c.type) {
        case 'filtre': lien(c, 'A', 'B', 'bi'); break
        case 'regulateur-debit': lien(c, 'A', 'B', 'bi'); break
        case 'clapet': case 'clapet-pilote': lien(c, 'A', 'B'); break
        case 'robinet': if (cmd === 'ouvert') lien(c, 'A', 'B', 'bi', { chute: true }); break
        case 'limiteur-pression': if (limiteurs.has(c.id)) lien(c, 'P', 'T', 'ab', { chute: true, relief: true }); break
        case 'reducteur-pression': lien(c, 'P', 'A'); break
        case 'distributeur-42-manuel': case 'distributeur-42-electrique':
          if (cmd === 'actionne') (lien(c, 'P', 'B'), lien(c, 'A', 'T'))
          else (lien(c, 'P', 'A'), lien(c, 'B', 'T'))
          break
        case 'distributeur-43-manuel': case 'distributeur-43-electrique':
          if (cmd === 'gauche') (lien(c, 'P', 'A'), lien(c, 'B', 'T'))
          else if (cmd === 'droite') (lien(c, 'P', 'B'), lien(c, 'A', 'T'))
          else if (c.proprietes.centre === 'ouvert') (lien(c, 'P', 'A'), lien(c, 'P', 'B'), lien(c, 'P', 'T', 'ab', { chute: true }), lien(c, 'A', 'T'), lien(c, 'B', 'T'))
          else if (c.proprietes.centre === 'tandem') lien(c, 'P', 'T', 'ab', { chute: true })
          break
        case 'verin-double': case 'moteur-hydraulique': {
          const [a, b] = ['A', 'B'] as const
          if (mouvements[c.id] === 1) lien(c, a, b, 'ab', { charge: true })
          if (mouvements[c.id] === -1) lien(c, b, a, 'ab', { charge: true })
          break
        }
      }
    }
    return arcs
  }

  const accumulateurs = doc.composants.filter((c) => c.type === 'accumulateur')
  const verins = doc.composants.filter((c) => c.type === 'verin-double' || c.type === 'verin-simple' || c.type === 'moteur-hydraulique')

  // Décide limiteurs ouverts et mouvements : on répète jusqu'à stabilité.
  let limiteurs = new Set<string>()
  let mouvements: Record<string, 1 | -1 | 0> = {}
  let charges = { ...entree.charges }
  let arcs = arcsDe(limiteurs, mouvements)
  let pression = new Map<string, number>()
  let retourSansCharge = new Map<string, number>()

  const pourvoir = () => {
    arcs = arcsDe(limiteurs, mouvements)
    const sansCharge = arcs.filter((x) => !x.charge)
    // Pression : se propage par les raccords, mais pas à travers les chutes (limiteur, robinet…) ni les récepteurs.
    const propagation = arcs.filter((x) => !x.chute && !x.charge)
    const graines = [...pompes.map((c) => noeud(c, 'P')), ...accumulateurs.filter((c) => charges[c.id]).map((c) => noeud(c, 'P'))]
    pression = atteint(graphe(propagation), graines)
    retourSansCharge = atteint(graphe(sansCharge.filter((x) => !x.relief), true), reservoirs)
    return graines
  }

  let graines = pourvoir()
  for (let tour = 0; tour < 12; tour++) {
    // Accumulateurs : se chargent par la pompe, se vident si un chemin les relie au réservoir.
    const pressionPompe = atteint(graphe(arcs.filter((x) => !x.chute && !x.charge)), pompes.map((c) => noeud(c, 'P')))
    const suivantCharges = { ...charges }
    for (const c of accumulateurs) {
      const p = noeud(c, 'P')
      if (pressionPompe.has(p)) suivantCharges[c.id] = true
      else if (charges[c.id] && retourSansCharge.has(p)) suivantCharges[c.id] = false
    }
    // Mouvements des vérins
    const suivantMouv: Record<string, 1 | -1 | 0> = {}
    for (const c of verins) {
      const pos = entree.positions[c.id] ?? 0
      const A = noeud(c, 'A')
      const B = noeud(c, 'B')
      if (c.type === 'verin-simple') suivantMouv[c.id] = pression.has(A) ? (pos < 1 ? 1 : 0) : pos > 0 ? -1 : 0
      else if (c.type === 'moteur-hydraulique') suivantMouv[c.id] = pression.has(A) && retourSansCharge.has(B) ? 1 : pression.has(B) && retourSansCharge.has(A) ? -1 : 0
      else if (pression.has(A) && retourSansCharge.has(B) && pos < 1) suivantMouv[c.id] = 1
      else if (pression.has(B) && retourSansCharge.has(A) && pos > 0) suivantMouv[c.id] = -1
      else suivantMouv[c.id] = 0
    }
    // Circulation possible ? Sinon la pression monte jusqu'au limiteur, qui s'ouvre.
    const nouveauxArcs = arcsDe(new Set(), suivantMouv)
    const sinks = [...reservoirs, ...verins.filter((c) => c.type === 'verin-simple' && suivantMouv[c.id] === 1).map((c) => noeud(c, 'A'))]
    const peutCirculer = atteint(graphe(nouveauxArcs, true), sinks)
    const sansPassage = pompes.length > 0 && !pompes.some((c) => peutCirculer.has(noeud(c, 'P')))
    const suivantLimiteurs = new Set(
      sansPassage ? lesPlusBas(doc.composants.filter((c) => c.type === 'limiteur-pression' && pression.has(noeud(c, 'P')))).map((c) => c.id) : [],
    )
    const pareil =
      JSON.stringify(suivantMouv) === JSON.stringify(mouvements) &&
      JSON.stringify(suivantCharges) === JSON.stringify(charges) &&
      [...suivantLimiteurs].sort().join() === [...limiteurs].sort().join()
    mouvements = suivantMouv
    charges = suivantCharges
    limiteurs = suivantLimiteurs
    graines = pourvoir()
    if (pareil) break
  }

  // Circulation
  const puits = [...reservoirs, ...verins.filter((c) => c.type === 'verin-simple' && mouvements[c.id] === 1).map((c) => noeud(c, 'A'))]
  const depuisSources = atteint(graphe(arcs), graines)
  const versPuits = atteint(graphe(arcs, true), puits)
  const enCirculation = (n: string) => depuisSources.has(n) && versPuits.has(n)
  const aspiration = new Map<string, number>()
  for (const p of pompes) {
    const d = atteint(graphe(arcs.filter((x) => !x.charge)), [noeud(p, 'S')])
    for (const [n, v] of d) if (versPuits.has(n)) aspiration.set(n, Math.max(aspiration.get(n) ?? 0, v))
  }

  const composants: Record<string, EtatComposant> = {}
  const reliefReglage = (doc.composants.find((c) => limiteurs.has(c.id)) ?? doc.composants.find((c) => c.type === 'limiteur-pression'))?.proprietes.valeur
  for (const c of doc.composants) {
    const e: EtatComposant = (composants[c.id] = {})
    const cmd = commandes[c.id]
    switch (c.type) {
      case 'pompe': e.actif = pompes.some((p) => p.id === c.id); e.texte = e.actif ? undefined : 'arrêtée'; break
      case 'verin-double': case 'verin-simple':
        e.position = entree.positions[c.id] ?? 0
        e.texte = mouvements[c.id] === 1 ? 'sort' : mouvements[c.id] === -1 ? 'rentre' : e.position >= 1 ? 'sorti' : undefined
        e.actif = mouvements[c.id] !== 0
        break
      case 'moteur-hydraulique': e.actif = mouvements[c.id] !== 0; break
      case 'limiteur-pression': e.actif = limiteurs.has(c.id); e.texte = e.actif ? 'ouvert' : undefined; break
      case 'robinet': e.texte = cmd === 'ouvert' ? 'ouvert' : 'fermé'; e.ferme = cmd !== 'ouvert'; break
      case 'accumulateur': e.actif = !!charges[c.id]; e.texte = charges[c.id] ? 'chargé' : 'vide'; break
      case 'distributeur-43-manuel': case 'distributeur-43-electrique': e.texte = cmd === 'gauche' ? 'gauche' : cmd === 'droite' ? 'droite' : 'repos'; break
      case 'distributeur-42-manuel': case 'distributeur-42-electrique': e.texte = cmd === 'actionne' ? 'actionné' : 'repos'; break
      case 'manometre': case 'pressostat': {
        const sous = pression.has(noeud(c, 'P'))
        e.actif = sous
        e.texte = !sous ? '0 bar' : limiteurs.size > 0 ? (reliefReglage ?? 'en charge') : 'en charge'
        break
      }
    }
  }

  const liaisons: Record<string, FluxLiaison> = {}
  const aSeeds = graines.length > 0
  for (const l of doc.liaisons) {
    const a = `${l.de.composant}:${l.de.broche}`
    const b = `${l.vers.composant}:${l.vers.broche}`
    const sousPression = pression.has(a) || pression.has(b)
    const versRetour = retourSansCharge.has(a) && retourSansCharge.has(b)
    const circule = enCirculation(a) && enCirculation(b)
    const asp = aspiration.has(a) && aspiration.has(b)
    if (!aSeeds || (!sousPression && !versRetour && !asp)) {
      liaisons[l.id] = { etat: 'repos', teinte: null, sens: 1 }
      continue
    }
    let sens: 1 | -1 = 1
    if (asp && !sousPression) sens = (aspiration.get(a) ?? 0) > (aspiration.get(b) ?? 0) ? 1 : -1
    else sens = (depuisSources.get(a) ?? 0) <= (depuisSources.get(b) ?? 0) ? 1 : -1
    const etat: FluxLiaison['etat'] = (circule && (sousPression || versRetour)) || (asp && !sousPression) ? 'courant' : 'vivant'
    liaisons[l.id] = { etat, teinte: sousPression ? 'pression' : 'retour', sens }
  }

  const alertes: string[] = []
  if (pompes.length > 0 && !doc.composants.some((c) => c.type === 'limiteur-pression'))
    alertes.push('Attention : pas de limiteur de pression sur ce circuit.')
  return { composants, liaisons, alertes, charges, mouvements, limiteursOuverts: [...limiteurs] }
}

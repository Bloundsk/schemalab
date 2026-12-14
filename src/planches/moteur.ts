// Simulation d'une planche (pure, sans affichage), reprise du simulateur d'origine :
// les fils sont des « équipotentielles » que les contacts fermés réunissent.
import type { Entree, Planche } from './types.ts'

export type Etat = Record<string, boolean>
export type SensMoteur = 'fwd' | 'rev' | 'short' | 'stop'
export type TonJournal = 'info' | 'ok' | 'warn' | 'fault'
export interface Ligne { texte: string; ton: TonJournal }

export const REPOS = '#475569'
export const COURT_CIRCUIT = '#f97316'

/** Conditions écrites « !KM2 || !LOCK » : analysées à la main, sans eval. */
export function evaluer(expression: string, etat: Etat): boolean {
  const mots = expression.match(/[A-Za-z_]\w*|&&|\|\||!|\(|\)/g) ?? []
  let i = 0
  const ou = (): boolean => {
    let v = et()
    while (mots[i] === '||') { i++; const d = et(); v = v || d }
    return v
  }
  const et = (): boolean => {
    let v = non()
    while (mots[i] === '&&') { i++; const d = non(); v = v && d }
    return v
  }
  const non = (): boolean => {
    if (mots[i] === '!') { i++; return !non() }
    const m = mots[i++]
    if (m === '(') { const v = ou(); i++; return v }
    return !!etat[m ?? '']
  }
  return ou()
}

export function etatInitial(p: Planche): Etat {
  const etat: Etat = {}
  for (const i of p.inputs) etat[i.id] = i.kind === 'toggle' ? !!i.default : false
  for (const x of [...p.loads, ...p.motors]) etat[x.id] = false
  return etat
}

type Source = Planche['sources'][number]

function reseaux(p: Planche, etat: Etat) {
  const parent = new Map<string, string>()
  const racine = (x: string): string => {
    const p_ = parent.get(x) ?? x
    if (p_ === x) return x
    const r = racine(p_)
    parent.set(x, r)
    return r
  }
  for (const c of p.contacts) if (evaluer(c.closed, etat)) {
    const [a, b] = [racine(c.a), racine(c.b)]
    if (a !== b) parent.set(a, b)
  }
  const sources = new Map<string, Source[]>()
  for (const s of p.sources) {
    if (s.when && !evaluer(s.when, etat)) continue
    const r = racine(s.net)
    sources.set(r, [...(sources.get(r) ?? []), s])
  }
  return { racine, sources, de: (net: string) => sources.get(racine(net)) ?? [] }
}

type Reseaux = ReturnType<typeof reseaux>

export type Couplage = 'étoile' | 'triangle' | null

function couplage(r: Reseaux, m: Planche['motors'][number]): Couplage {
  if (!m.u2 || !m.v2 || !m.w2) return null
  const fins = [m.u2, m.v2, m.w2]
  if (fins.every((n) => r.de(n).length === 1 && r.de(n)[0]!.phase)) return 'triangle'
  return new Set(fins.map(r.racine)).size === 1 && !r.de(fins[0]!).length ? 'étoile' : null
}

function sensMoteur(r: Reseaux, m: Planche['motors'][number]): SensMoteur {
  const bornes = [m.u, m.v, m.w]
  const s = bornes.map((n) => r.de(n))
  if (s.some((a) => a.length >= 2)) return 'short'
  if (s.some((a) => a.length !== 1)) return 'stop'
  const phases = s.map((a) => a[0]!.phase)
  if (phases.some((x) => !x) || new Set(phases).size !== 3) return 'stop'
  if (m.u2 && !couplage(r, m)) return 'stop'
  let inversions = 0
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (phases[i]! > phases[j]!) inversions++
  return inversions % 2 === 0 ? 'fwd' : 'rev'
}

/** Fait suivre les bobines et les moteurs jusqu'à stabilité : un contact commandé change le circuit. */
export function stabiliser(p: Planche, entrees: Etat): Etat {
  const etat = { ...entrees }
  for (let tour = 0; tour < 80; tour++) {
    const r = reseaux(p, etat)
    const charge = p.loads.find((l) => {
      const [a, b] = [r.de(l.a), r.de(l.b)]
      return a.some((x) => b.some((y) => x.id !== y.id)) !== !!etat[l.id]
    })
    if (charge) { etat[charge.id] = !etat[charge.id]; continue }
    const tempo = p.tempos?.find((t) => etat[t.id] && !etat[t.de])
    if (tempo) { etat[tempo.id] = false; continue }
    const moteur = p.motors.find((m) => ['fwd', 'rev'].includes(sensMoteur(r, m)) !== !!etat[m.id])
    if (!moteur) break
    etat[moteur.id] = !etat[moteur.id]
  }
  return etat
}

export interface Fil { couleur: string; sousTension: boolean; anime: boolean; puissance: boolean }

export function lire(p: Planche, etat: Etat) {
  const r = reseaux(p, etat)
  const parcourus = new Set<string>()
  for (const l of p.loads) if (etat[l.id]) { parcourus.add(r.racine(l.a)); parcourus.add(r.racine(l.b)) }
  const moteurs: Record<string, SensMoteur> = {}
  const couplages: Record<string, Couplage> = {}
  for (const m of p.motors) {
    moteurs[m.id] = sensMoteur(r, m)
    couplages[m.id] = moteurs[m.id] === 'stop' ? null : couplage(r, m)
    if (moteurs[m.id] !== 'stop') for (const n of [m.u, m.v, m.w]) parcourus.add(r.racine(n))
  }
  const courtCircuit = [...new Set([...r.sources.values()].filter((a) => a.length > 1).flat().map((s) => s.id))]
  const fil = (net: string): Fil => {
    const racine = r.racine(net)
    const s = r.sources.get(racine)
    if (!s) return { couleur: REPOS, sousTension: false, anime: false, puissance: false }
    const passe = parcourus.has(racine)
    if (s.length > 1) return { couleur: COURT_CIRCUIT, sousTension: true, anime: passe, puissance: !!s[0]!.phase }
    return { couleur: (passe && s[0]!.carryColor) || s[0]!.color, sousTension: true, anime: passe, puissance: !!s[0]!.phase }
  }
  const texteMoteur = (m: Planche['motors'][number]) => `${m.labels[moteurs[m.id]!]}${couplages[m.id] && moteurs[m.id] !== 'short' ? ` — ${couplages[m.id]!.toUpperCase()}` : ''}`
  return { fil, moteurs, texteMoteur, courtCircuit, phases: (net: string) => r.de(net)[0]?.id ?? '?' }
}

export type Lecture = ReturnType<typeof lire>

export interface Pastille { texte: string; ton: 'court' | 'defaut' | 'marche' | 'inverse' | 'coupe' | 'attente' }

export function pastille(p: Planche, etat: Etat, l: Lecture): Pastille {
  if (l.courtCircuit.length) return { texte: `Court-circuit : ${l.courtCircuit.join(' / ')}`, ton: 'court' }
  const propre = p.etats?.find((x) => !x.when || evaluer(x.when, etat))
  if (propre) return { texte: propre.texte, ton: propre.ton }
  const defaut = p.inputs.find((i) => i.tone === 'fault' && etat[i.id])
  if (defaut) return { texte: `${defaut.label} actif`, ton: 'defaut' }
  const enfonce = p.inputs.find((i) => i.verrouille && etat[i.id])
  if (enfonce) return { texte: `${enfonce.label} enfoncé`, ton: 'defaut' }
  const m = p.motors.find((x) => l.moteurs[x.id] === 'fwd' || l.moteurs[x.id] === 'rev')
  if (m) {
    const sens = l.moteurs[m.id] === 'fwd' ? 'fwd' : 'rev'
    return { texte: `${m.label} — ${l.texteMoteur(m)}`, ton: sens === 'fwd' ? 'marche' : 'inverse' }
  }
  const coupe = p.inputs.find((i) => i.tone === 'main' && !etat[i.id])
  if (coupe) return { texte: `${coupe.label} ouvert (hors tension)`, ton: 'coupe' }
  return { texte: 'Sous tension — moteur à l’arrêt', ton: 'attente' }
}

export interface Carte { titre: string; valeur: string; teinte: 'vert' | 'vif' | 'ambre' | 'orange' | 'rouge' | 'neutre'; large?: boolean }

export function cartes(p: Planche, etat: Etat, l: Lecture): Carte[] {
  if (p.voyants) return p.voyants.map((v) => {
    const vrai = evaluer(v.when, etat)
    return { titre: v.titre, valeur: vrai ? v.oui : v.non, teinte: vrai ? (v.mauvais ? 'orange' : 'vif') : 'neutre' }
  })
  const liste: Carte[] = p.motors.map((m) => {
    const s = l.moteurs[m.id]!
    return { titre: `Moteur ${m.label}`, valeur: l.texteMoteur(m), teinte: s === 'fwd' ? 'vif' : s === 'rev' ? 'ambre' : s === 'short' ? 'rouge' : 'neutre' }
  })
  const bobines = p.loads.filter((c) => c.draw?.kind === 'coil')
  const voyants = p.loads.filter((c) => c.draw?.kind === 'lamp')
  if (bobines.length) liste.push({ titre: 'Contacteurs', valeur: bobines.map((c) => `${c.id}:${etat[c.id] ? 1 : 0}`).join(' | '), teinte: bobines.some((c) => etat[c.id]) ? 'vert' : 'neutre' })
  if (voyants.length) liste.push({ titre: 'Voyants', valeur: voyants.map((c) => `${c.id}:${etat[c.id] ? 'ON' : 'OFF'}`).join(' | '), teinte: voyants.some((c) => etat[c.id]) ? 'vif' : 'neutre' })
  for (const i of p.inputs.filter((x) => x.kind === 'toggle')) {
    const actif = !!etat[i.id]
    const mauvais = i.tone === 'fault' && actif
    liste.push({ titre: i.label, valeur: `${i.id} : ${i.tone === 'fault' ? (actif ? 'DÉCLENCHÉ' : 'NORMAL') : actif ? 'ACTIF / FERMÉ' : 'INACTIF / OUVERT'}`, teinte: mauvais ? 'orange' : 'vif' })
  }
  for (const m of p.motors) {
    const s = l.moteurs[m.id]!
    let valeur = '—'
    if (s === 'short') valeur = `COURT-CIRCUIT ${l.courtCircuit.join(' ↔ ')}`
    else if (s !== 'stop') valeur = `U-V-W = ${[m.u, m.v, m.w].map(l.phases).join('-')}${s === 'fwd' ? ' (sens direct)' : ' (phases permutées, sens inverse)'}`
    liste.push({ titre: `Ordre des phases aux bornes U-V-W (${m.label})`, valeur, teinte: s === 'fwd' ? 'vert' : s === 'rev' ? 'ambre' : s === 'short' ? 'rouge' : 'neutre', large: true })
  }
  return liste
}

/** Lignes de journal quand une bobine change d'état ou qu'un court-circuit apparaît. */
export function transitions(p: Planche, avant: Etat, apres: Etat): Ligne[] {
  const lignes: Ligne[] = []
  for (const l of p.loads) {
    if (!!avant[l.id] === !!apres[l.id] || !(l.logOn || l.logOff)) continue
    lignes.push(apres[l.id] ? { texte: l.logOn ?? `${l.id} actif.`, ton: 'ok' } : { texte: l.logOff ?? `${l.id} inactif.`, ton: 'info' })
  }
  const court = lire(p, apres).courtCircuit
  if (court.length && !lire(p, avant).courtCircuit.length) lignes.push({ texte: `COURT-CIRCUIT détecté entre ${court.join(' et ')}.`, ton: 'fault' })
  return lignes
}

/** Appui ou clic sur une entrée : le nouvel état et ce qu'il faut écrire au journal (du plus ancien au plus récent). */
export function actionner(p: Planche, etat: Etat, entree: Entree, valeur: boolean): { etat: Etat; lignes: Ligne[] } {
  if (entree.fixe || !!etat[entree.id] === valeur) return { etat, lignes: [] }
  const lignes: Ligne[] = []
  const change = { ...etat, [entree.id]: valeur }
  if (entree.kind === 'hold' && !entree.verrouille) {
    if (valeur) {
      lignes.push({ texte: entree.logOn ?? `${entree.label} actionné.`, ton: entree.tone === 'stop' ? 'warn' : 'ok' })
      if (entree.warnIf && evaluer(entree.warnIf.when, change)) lignes.push({ texte: entree.warnIf.msg, ton: 'warn' })
    }
  } else {
    lignes.push({ texte: (valeur ? entree.logOn : entree.logOff) ?? `${entree.label} ${valeur ? 'activé' : 'désactivé'}.`, ton: valeur ? (entree.tone === 'fault' ? 'fault' : entree.tone === 'stop' ? 'warn' : 'ok') : 'warn' })
  }
  const suivant = stabiliser(p, change)
  return { etat: suivant, lignes: [...lignes, ...transitions(p, etat, suivant)] }
}

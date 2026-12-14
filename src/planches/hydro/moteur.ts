// Calcul hydraulique simplifié, repris du simulateur d'origine : débits, pressions, limiteur, vérin, moteur.
// Aucune perte de charge ni compressibilité : c'est pédagogique, pas un dimensionnement.
import { evaluer, type Etat as EtatBool } from '../moteur.ts'
import type { Point } from '../types.ts'
import type { Orifice, Piece, PlancheHydro } from './types.ts'

/** Commandes (booléens), curseurs, positions de vérin et angles de moteur (nombres). */
export type EtatH = Record<string, boolean | number>

export const REPOS = '#475569'
export const NOMS: Record<Piece['type'], string> = {
  tank: 'Réservoir', pump: 'Pompe', relief: 'Limiteur de pression', throttle: 'Étrangleur réglable',
  filter: 'Filtre', dcv: 'Distributeur', cyl: 'Vérin double effet', hmotor: 'Moteur hydraulique', gauge: 'Manomètre',
  check: 'Clapet anti-retour', accu: 'Accumulateur', valve: 'Robinet',
}
export const nomDe = (p: Piece) => p.name || `${NOMS[p.type]} ${p.id}`

const tourne = (p: Piece, dx: number, dy: number): Point => {
  const a = ((p.rot ?? 0) * Math.PI) / 180
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [Math.round((p.x + dx * c - dy * s) * 100) / 100, Math.round((p.y + dx * s + dy * c) * 100) / 100]
}

export function positionRepos(p: Piece): number {
  const ps = p.positions ?? []
  const marquee = ps.findIndex((x) => x.default)
  if (marquee >= 0) return marquee
  const libre = ps.findIndex((x) => !x.when)
  return libre >= 0 ? libre : 0
}

export const ORIFICES: Record<Piece['type'], string[]> = {
  tank: ['t'], pump: ['in', 'out'], relief: ['a', 'b'], throttle: ['a', 'b'], filter: ['a', 'b'],
  check: ['a', 'b'], valve: ['a', 'b'], accu: ['p'],
  gauge: ['p'], cyl: ['a', 'b'], hmotor: ['a', 'b'], dcv: ['P', 'T', 'A', 'B'],
}

/** Point de raccordement d'un orifice, dans les coordonnées du dessin. */
export function orifice(p: Piece, nom: string): Point {
  switch (p.type) {
    case 'tank': return tourne(p, 0, 6)
    case 'pump': return nom === 'out' ? tourne(p, 0, -20) : tourne(p, 0, 20)
    case 'relief': return nom === 'a' ? tourne(p, 0, -15) : tourne(p, 0, 15)
    case 'accu': return tourne(p, 0, 22)
    case 'check':
    case 'valve':
    case 'throttle':
    case 'filter': return nom === 'a' ? tourne(p, -18, 0) : tourne(p, 18, 0)
    case 'gauge': return tourne(p, 0, 14)
    case 'hmotor': { const r = p.r ?? 30; return nom === 'a' ? tourne(p, -r * 0.5, r * 0.87) : tourne(p, r * 0.5, r * 0.87) }
    case 'cyl': return nom === 'a' ? [p.x + 16, p.y + p.h!] : [p.x + p.w! - 16, p.y + p.h!]
    case 'dcv': {
      const s = p.s ?? 60
      const bx = p.x + positionRepos(p) * s
      return nom === 'A' ? [bx + s * 0.25, p.y] : nom === 'B' ? [bx + s * 0.75, p.y] : nom === 'P' ? [bx + s * 0.25, p.y + s] : [bx + s * 0.75, p.y + s]
    }
  }
}

/** Zone couverte par un appareil, pour sa bulle d'explication. */
export function cadre(p: Piece): [number, number, number, number] {
  let lb: [number, number, number, number]
  switch (p.type) {
    case 'tank': lb = [-18, -2, 36, 22]; break
    case 'pump': lb = [-36, -22, 58, 44]; break
    case 'relief': lb = [-14, -16, 56, 32]; break
    case 'throttle': lb = [-20, -14, 40, 28]; break
    case 'filter': lb = [-20, -13, 40, 26]; break
    case 'check':
    case 'valve': lb = [-20, -14, 40, 28]; break
    case 'accu': lb = [-16, -26, 32, 48]; break
    case 'gauge': lb = [-16, -16, 32, 32]; break
    case 'hmotor': { const r = p.r ?? 30; lb = [-r - 2, -r - 2, 2 * r + 18, 2 * r + 4]; break }
    case 'cyl': return [p.x, p.y - 14, p.w!, p.h! + 14]
    case 'dcv': { const s = p.s ?? 60; return [p.x - 26, p.y - 26, p.positions!.length * s + 52, s + 44] }
  }
  const coins = [tourne(p, lb[0], lb[1]), tourne(p, lb[0] + lb[2], lb[1]), tourne(p, lb[0], lb[1] + lb[3]), tourne(p, lb[0] + lb[2], lb[1] + lb[3])]
  const xs = coins.map((c) => c[0])
  const ys = coins.map((c) => c[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]
}

export function couleur(pression: number, pmax: number): string {
  if (!(pression > 0.3)) return REPOS
  const f = Math.min(1, pression / pmax)
  return `hsl(${Math.round(210 * (1 - Math.pow(f, 0.45)))},90%,56%)`
}

export function etatInitial(p: PlancheHydro): EtatH {
  const e: EtatH = {}
  for (const i of p.inputs) e[i.id] = i.kind === 'range' ? i.default : i.kind === 'toggle' ? !!i.default : false
  for (const q of p.parts) if (q.type === 'cyl') e[`pos_${q.id}`] = (q.init ?? 0) * q.stroke!
  for (const q of p.parts) if (q.type === 'accu') e[`acc_${q.id}`] = 0
  return e
}

export type TonAlerte = 'info' | 'warn' | 'fault'
export interface Flux { src: Point[]; snk: Point[] }
export interface Calcul {
  pression: number[]
  flux: Record<number, Flux>
  infos: Record<string, string>
  alertes: { ton: TonAlerte; texte: string }[]
  enMouvement: boolean
  vitesse: Record<string, number>
  regime: Record<string, number>
  pompes: { id: string; marche: boolean; debit: number; pression: number }[]
  limiteurs: Record<string, number>
  cases: Record<string, number>
  pmaxVue: number
  statut: 'idle' | 'load' | 'move' | 'relief' | 'fault'
  /** Accumulateurs : pression visée et vitesse de variation (bar/s). */
  accus: Record<string, { cible: number; vitesse: number }>
  /** Numéro de tuyauterie de chaque nom de net. */
  net: (nom: string) => number
}

/** Débit fourni par un accumulateur chargé, et pression sous laquelle il ne peut plus rien faire. */
const DEBIT_ACCU = 15
const SEUIL_ACCU = 5

interface Arete { a: number; b: number; piece: Piece; pa: string; pb: string; etrangleur?: boolean }
interface Voisin { vers: number; arete: Arete; depuis: 'a' | 'b' }
interface Recherche { vus: boolean[]; pere: ({ de: number; v: Voisin } | null)[] }
interface Pas { u: number; v: number; voisin: Voisin }
interface Mobile { piece: Piece; sens: 1 | -1; nin: number; nout: number; retour: Recherche; bac: number; besoin: number; bute: boolean; bloque: boolean; surface: number; ouverture: number; avecEtrangleur: boolean; plafond: number; debit: number }

/**
 * Calcule l'état du circuit à un instant donné.
 * `piege` mémorise la pression emprisonnée d'un tronçon fermé d'un calcul au suivant.
 */
export function calculer(p: PlancheHydro, etat: EtatH, piege: Record<number, number>): Calcul {
  const index: Record<string, number> = {}
  let nb = 0
  const net = (nom: string) => (index[nom] ??= nb++)
  for (const w of p.wires) net(w.net)
  for (const q of p.parts) {
    for (const nom of [q.net, q.in, q.out, q.a, q.b, ...Object.values(q.ports ?? {})]) if (nom) net(nom)
  }
  const pmax = p.pmax
  const val = (v: string | undefined) => +(etat[v ?? ''] ?? 0) || 0
  const vrai = (expr: string) => evaluer(expr, etat as unknown as EtatBool)
  const pos = (id: string) => (etat[`pos_${id}`] as number | undefined) ?? 0
  const ouvertureDe = (q: Piece) => Math.max(0, Math.min(1, val(q.opening) / 100))
  const de = (type: Piece['type']) => p.parts.filter((q) => q.type === type)

  const r: Calcul = {
    pression: Array<number>(nb).fill(NaN), flux: {}, infos: {}, alertes: [], enMouvement: false,
    vitesse: {}, regime: {}, pompes: [], limiteurs: {}, cases: {}, pmaxVue: 0, statut: 'idle', accus: {}, net,
  }
  const alerte = (ton: TonAlerte, texte: string) => r.alertes.push({ ton, texte })

  for (const d of de('dcv')) {
    const i = d.positions!.findIndex((x) => x.when && vrai(x.when))
    r.cases[d.id] = i >= 0 ? i : positionRepos(d)
  }
  const aretes: Arete[] = p.parts
    .filter((q) => q.type === 'filter' || q.type === 'throttle' || q.type === 'check' || (q.type === 'valve' && vrai(q.run!)))
    .map((q) => ({ a: net(q.a!), b: net(q.b!), piece: q, pa: 'a', pb: 'b', etrangleur: q.type === 'throttle' }))
  for (const d of de('dcv')) {
    for (const [x, y] of d.positions![r.cases[d.id]!]!.links) {
      if (y !== null) aretes.push({ a: net(d.ports![x]), b: net(d.ports![y as Orifice]), piece: d, pa: x, pb: y })
    }
  }
  const adj: Voisin[][] = Array.from({ length: nb }, () => [])
  for (const e of aretes) {
    if (e.etrangleur && ouvertureDe(e.piece) <= 0.001) continue
    adj[e.a]!.push({ vers: e.b, arete: e, depuis: 'a' })
    // Un clapet anti-retour ne laisse passer que de a vers b.
    if (e.piece.type !== 'check') adj[e.b]!.push({ vers: e.a, arete: e, depuis: 'b' })
  }

  const bacs = de('tank').map((q) => ({ q, net: net(q.net!) }))
  const estBac = (n: number) => bacs.some((b) => b.net === n)
  function chercher(depart: number): Recherche {
    const vus = Array<boolean>(nb).fill(false)
    const pere: Recherche['pere'] = Array<null>(nb).fill(null)
    const file = [depart]
    vus[depart] = true
    for (let i = 0; i < file.length; i++) {
      const u = file[i]!
      for (const v of adj[u]!) if (!vus[v.vers]) { vus[v.vers] = true; pere[v.vers] = { de: u, v }; file.push(v.vers) }
    }
    return { vus, pere }
  }
  function chemin(rech: Recherche, but: number): Pas[] {
    const pas: Pas[] = []
    let k = but
    for (let pere = rech.pere[k]; pere; pere = rech.pere[k]) { pas.unshift({ u: pere.de, v: k, voisin: pere.v }); k = pere.de }
    return pas
  }
  const bacAtteint = (rech: Recherche) => bacs.find((b) => rech.vus[b.net])
  const marquer = (n: number, sorte: keyof Flux, point: Point) => (r.flux[n] ??= { src: [], snk: [] })[sorte].push(point)
  const marquerChemin = (pas: Pas[]) => {
    for (const s of pas) {
      const e = s.voisin.arete
      marquer(s.u, 'snk', orifice(e.piece, s.voisin.depuis === 'a' ? e.pa : e.pb))
      marquer(s.v, 'src', orifice(e.piece, s.voisin.depuis === 'a' ? e.pb : e.pa))
    }
  }
  const poser = (n: number, v: number) => { if (Number.isNaN(r.pression[n]!) || v > r.pression[n]!) r.pression[n] = v }

  const pris = new Set<string>()
  let marche = false
  let limite = false
  let enDecharge = false

  const robinetOuvert = de('valve').some((q) => vrai(q.run!))
  const vide = (id: string) => (etat[`acc_${id}`] as number | undefined) ?? 0
  // Les pompes d'abord, puis les accumulateurs que les pompes n'alimentent pas.
  for (const source of [...de('pump'), ...de('accu')]) {
    const estAccu = source.type === 'accu'
    let Q: number
    let sortie: number
    const stock = estAccu ? vide(source.id) : 0
    const rec = { id: source.id, marche: false, debit: 0, pression: 0 }
    if (estAccu) {
      sortie = net(source.a!)
      if (!Number.isNaN(r.pression[sortie]!)) continue
      Q = DEBIT_ACCU
      const atteint = chercher(sortie)
      if (bacAtteint(atteint) || stock <= SEUIL_ACCU) {
        // Vidange vers le réservoir, ou accumulateur trop peu chargé pour travailler.
        const bas = bacAtteint(atteint)
        if (bas && stock > SEUIL_ACCU) {
          marquer(sortie, 'src', orifice(source, 'p'))
          marquerChemin(chemin(atteint, bas.net))
          marquer(bas.net, 'snk', orifice(bas.q, 't'))
        }
        for (let n = 0; n < nb; n++) if (atteint.vus[n] && !estBac(n)) poser(n, stock)
        r.accus[source.id] = bas ? { cible: 0, vitesse: 70 } : { cible: stock, vitesse: 0 }
        continue
      }
    } else {
      const commandee = source.run ? vrai(source.run) : true
      Q = val(source.flow)
      const on = commandee && Q > 0
      rec.marche = on
      rec.debit = on ? Q : 0
      r.pompes.push(rec)
      if (!on) continue
      marche = true
      sortie = net(source.out!)
    }
    const vivant = chercher(sortie)
    marquer(sortie, 'src', orifice(source, estAccu ? 'p' : 'out'))
    if (!estAccu) {
      const bac = bacAtteint(vivant)
      const aspiration = net(source.in!)
      const bacAspiration = bacAtteint(chercher(aspiration))
      if (bacAspiration) { marquer(aspiration, 'snk', orifice(source, 'in')); marquer(bacAspiration.net, 'src', orifice(bacAspiration.q, 't')) }
      if (bac) {
        marquerChemin(chemin(vivant, bac.net))
        marquer(bac.net, 'snk', orifice(bac.q, 't'))
        for (let n = 0; n < nb; n++) if (vivant.vus[n]) poser(n, 2)
        rec.pression = 2
        enDecharge = true
        alerte('info', robinetOuvert ? 'Robinet de décharge ouvert : la pompe débite directement au réservoir, pas de pression.' : 'La pompe débite directement au réservoir (centre ouvert) : pas de pression, pas d’effort.')
        continue
      }
    }
    let limiteur: Piece | null = null
    let tarage: number | null = null
    for (const l of de('relief')) {
      if (!vivant.vus[net(l.a!)]) continue
      const s = l.tare ?? val(l.setting)
      if (tarage === null || s < tarage) { tarage = s; limiteur = l }
    }
    if (estAccu) limiteur = null
    const plafondP = estAccu ? stock : (tarage ?? pmax)

    const mobiles: Mobile[] = []
    for (const a of [...de('cyl'), ...de('hmotor')]) {
      if (pris.has(a.id)) continue
      const enA = vivant.vus[net(a.a!)]!
      if (enA === vivant.vus[net(a.b!)]) continue
      const sens = enA ? 1 : -1
      const nout = net(enA ? a.b! : a.a!)
      const retour = chercher(nout)
      const reservoir = bacAtteint(retour)
      if (!reservoir) continue
      pris.add(a.id)
      const m: Mobile = { piece: a, sens, nin: net(enA ? a.a! : a.b!), nout, retour, bac: reservoir.net, besoin: 0, bute: false, bloque: false, surface: 0, ouverture: 1, avecEtrangleur: false, plafond: Infinity, debit: 0 }
      if (a.type === 'cyl') {
        const Aa = (Math.PI / 4) * a.bore! ** 2
        const Ab = (Math.PI / 4) * (a.bore! ** 2 - a.rod! ** 2)
        const charge = sens > 0 ? val(a.load) : (a.loadRet ?? 0)
        m.surface = sens > 0 ? Aa : Ab
        m.besoin = (10 * charge) / m.surface + (3 * (sens > 0 ? Ab : Aa)) / m.surface + 2
        m.bute = sens > 0 ? pos(a.id) >= a.stroke! - 0.01 : pos(a.id) <= 0.01
      } else {
        m.besoin = (20 * Math.PI * val(a.load)) / a.disp! + 3
      }
      m.bloque = m.bute || m.besoin >= plafondP - 0.5
      if (m.bute) alerte('info', `${nomDe(a)} est en fin de course : la pompe ne peut plus qu’envoyer son débit au limiteur.`)
      else if (m.bloque && !estAccu) alerte('warn', `Charge trop lourde sur ${nomDe(a)} : il faut ${Math.round(m.besoin)} bar, le limiteur est réglé à ${Math.round(plafondP)} bar. Rien ne bouge.`)
      mobiles.push(m)
    }

    const actifs = mobiles.filter((m) => !m.bloque)
    const aller = new Map<Mobile, Pas[]>()
    const retourDe = new Map<Mobile, Pas[]>()
    for (const m of actifs) {
      aller.set(m, chemin(vivant, m.nin))
      retourDe.set(m, chemin(m.retour, m.bac))
      for (const s of [...aller.get(m)!, ...retourDe.get(m)!]) {
        if (s.voisin.arete.etrangleur) { m.avecEtrangleur = true; m.ouverture = Math.min(m.ouverture, ouvertureDe(s.voisin.arete.piece)) }
      }
      m.plafond = m.avecEtrangleur ? 20 * m.ouverture * Math.sqrt(Math.max(plafondP - m.besoin, 0.5)) : Infinity
    }
    let reste = Q
    let libres = actifs.slice()
    while (libres.length) {
      const part = reste / libres.length
      const plafonnes = libres.filter((m) => m.plafond <= part)
      if (!plafonnes.length) { for (const m of libres) m.debit = part; break }
      for (const m of plafonnes) { m.debit = m.plafond; reste -= m.plafond }
      libres = libres.filter((m) => !plafonnes.includes(m))
    }
    const exces = Math.max(0, Q - actifs.reduce((s, m) => s + m.debit, 0))
    let systeme: number
    if (exces > 0.05) {
      systeme = plafondP
      if (limiteur) {
        r.limiteurs[limiteur.id] = exces
        limite = true
        alerte('info', `Le limiteur est ouvert : ${Math.round(exces)} L/min retournent au réservoir à ${Math.round(plafondP)} bar.`)
      } else if (!estAccu) alerte('fault', `ATTENTION : aucun limiteur de pression. La pression grimpe à ${Math.round(pmax)} bar : risque d’éclatement.`)
    } else {
      systeme = actifs.length ? Math.max(...actifs.map((m) => m.besoin + (m.avecEtrangleur ? (m.debit / (20 * Math.max(m.ouverture, 0.01))) ** 2 : 0.5))) : 2
      systeme = Math.min(systeme, plafondP)
    }
    rec.pression = systeme
    // En amont des étrangleurs : pression de la pompe. En aval : ce que la charge demande.
    const amont = Array<boolean>(nb).fill(false)
    amont[sortie] = true
    const file = [sortie]
    for (let i = 0; i < file.length; i++) {
      for (const v of adj[file[i]!]!) if (!amont[v.vers] && !v.arete.etrangleur) { amont[v.vers] = true; file.push(v.vers) }
    }
    const aval = actifs.length ? Math.min(systeme, Math.max(...actifs.map((m) => m.besoin))) : systeme
    for (let n = 0; n < nb; n++) if (vivant.vus[n]) poser(n, amont[n] ? systeme : aval)
    for (const m of actifs) {
      const a = m.piece
      marquerChemin(aller.get(m)!)
      marquer(m.nin, 'snk', orifice(a, m.sens > 0 ? 'a' : 'b'))
      marquer(m.nout, 'src', orifice(a, m.sens > 0 ? 'b' : 'a'))
      marquerChemin(retourDe.get(m)!)
      marquer(m.bac, 'snk', orifice(bacs.find((b) => b.net === m.bac)!.q, 't'))
      for (const s of retourDe.get(m)!) poser(s.u, 3)
      poser(m.nout, 3)
      if (a.type === 'cyl') r.vitesse[a.id] = ((m.debit * 1e6) / 60 / m.surface) * m.sens
      else r.regime[a.id] = ((m.debit * 1000) / a.disp!) * m.sens
      if (r.vitesse[a.id] || r.regime[a.id]) r.enMouvement = true
    }
    if (limiteur && exces > 0.05) {
      const [la, lb] = [net(limiteur.a!), net(limiteur.b!)]
      marquerChemin(chemin(vivant, la))
      marquer(la, 'snk', orifice(limiteur, 'a'))
      marquer(lb, 'src', orifice(limiteur, 'b'))
      const rech = chercher(lb)
      const bas = bacAtteint(rech)
      if (bas) {
        const pas = chemin(rech, bas.net)
        marquerChemin(pas)
        marquer(bas.net, 'snk', orifice(bas.q, 't'))
        for (const s of pas) poser(s.u, 3)
      }
      poser(lb, 3)
    }
  }
  for (const a of de('accu')) {
    const stock = vide(a.id)
    const n = net(a.a!)
    const p0 = r.pression[n]!
    if (!r.accus[a.id]) {
      // Alimenté par la pompe : il se charge ou se met à la pression du circuit.
      // Sinon il est en train de pousser un vérin : il se vide.
      r.accus[a.id] = marche ? { cible: p0, vitesse: 120 } : r.enMouvement ? { cible: 0, vitesse: 30 } : { cible: stock, vitesse: 0 }
    }
    const acc = r.accus[a.id]!
    const enDecharge2 = acc.cible === 0 && acc.vitesse === 70
    if (!marche && stock > SEUIL_ACCU && !enDecharge2) alerte('warn', `Pompe arrêtée mais l’accumulateur ${a.id} reste chargé : le circuit est TOUJOURS sous pression. Ouvrir le robinet de décharge et vérifier 0 bar.`)
    r.infos[a.id] = `${Math.round(stock)} bar en réserve`
  }
  if (!marche) {
    for (const c of de('check')) piege[net(c.a!)] = 0
    if (!r.enMouvement) alerte('info', 'Pompe arrêtée : aucun débit, rien ne bouge.')
  }

  // Tronçons non alimentés : retour au réservoir (2 bar) ou pression emprisonnée.
  for (let n = 0; n < nb; n++) {
    if (estBac(n)) { r.pression[n] = r.flux[n] ? 3 : 0; continue }
    if (Number.isNaN(r.pression[n]!)) r.pression[n] = bacAtteint(chercher(n)) ? 2 : (piege[n] ?? 0)
    piege[n] = r.pression[n]!
  }
  const manometres = de('gauge')
  r.pmaxVue = Math.max(0, ...(manometres.length ? manometres.map((g) => r.pression[net(g.net!)]!) : r.pression))
  r.statut = r.alertes.some((a) => a.ton === 'fault') ? 'fault' : limite ? 'relief' : r.enMouvement ? 'move' : marche && !enDecharge ? 'load' : 'idle'
  // La charge ou la vidange d'un accumulateur fait aussi avancer l'animation.
  if (Object.entries(r.accus).some(([id, a]) => a.vitesse > 0 && Math.abs(a.cible - vide(id)) > 0.05)) r.enMouvement = true

  // Texte « État » des bulles.
  const rond = Math.round
  for (const q of r.pompes) r.infos[q.id] = q.marche ? `En marche : ${rond(q.debit)} L/min${q.pression === 2 && enDecharge ? ' (en décharge)' : ` à ${rond(q.pression)} bar`}` : 'Arrêtée'
  for (const q of de('relief')) r.infos[q.id] = r.limiteurs[q.id] ? `Ouvert : renvoie ${rond(r.limiteurs[q.id]!)} L/min au réservoir` : `Fermé (tarage ${rond(q.tare ?? val(q.setting))} bar)`
  for (const q of de('valve')) r.infos[q.id] = vrai(q.run!) ? 'Ouvert' : 'Fermé'
  for (const q of de('dcv')) r.infos[q.id] = q.positions![r.cases[q.id]!]!.name
  for (const q of manometres) r.infos[q.id] = `${rond(r.pression[net(q.net!)]!)} bar`
  for (const q of de('throttle')) r.infos[q.id] = `Ouverture : ${rond(ouvertureDe(q) * 100)} %`
  for (const q of de('cyl')) {
    const v = r.vitesse[q.id]
    r.infos[q.id] = `Course ${rond(pos(q.id))} / ${q.stroke} mm — ${v && v > 0 ? `sort à ${rond(v)} mm/s` : v && v < 0 ? `rentre à ${rond(-v)} mm/s` : 'à l’arrêt'} — piston ${rond(r.pression[net(q.a!)]!)} bar, tige ${rond(r.pression[net(q.b!)]!)} bar`
  }
  for (const q of de('hmotor')) {
    const v = r.regime[q.id]
    r.infos[q.id] = v ? `${rond(Math.abs(v))} tr/min, sens ${v > 0 ? 'A→B' : 'B→A'}` : 'À l’arrêt'
  }
  return r
}

/** Fait avancer le vérin et tourner le moteur pendant `dt` secondes. */
export function avancer(p: PlancheHydro, etat: EtatH, c: Calcul, dt: number): EtatH {
  const suite = { ...etat }
  for (const q of p.parts) {
    const acc = c.accus[q.id]
    if (q.type === 'accu' && acc) {
      const avant = (suite[`acc_${q.id}`] as number) || 0
      const pas = acc.vitesse * dt
      suite[`acc_${q.id}`] = avant < acc.cible ? Math.min(acc.cible, avant + pas) : Math.max(acc.cible, avant - pas)
    }
    const v = c.vitesse[q.id]
    if (q.type === 'cyl' && v) suite[`pos_${q.id}`] = Math.max(0, Math.min(q.stroke!, ((suite[`pos_${q.id}`] as number) || 0) + v * dt))
    const n = c.regime[q.id]
    if (q.type === 'hmotor' && n) {
      const vitesse = Math.min(360, 90 + 0.2 * Math.abs(n)) * (n > 0 ? 1 : -1)
      suite[`ang_${q.id}`] = (((suite[`ang_${q.id}`] as number) || 0) + vitesse * dt) % 360
    }
  }
  return suite
}

export interface Trait { couleur: string; largeur: number; coule: boolean; inverse: boolean }

/** Couleur, épaisseur et sens d'écoulement de chaque tuyauterie dessinée. */
export function traits(p: PlancheHydro, c: Calcul, montrerFlux: boolean): Trait[] {
  const prets = (types: (t: Piece['type']) => boolean) => p.parts.filter((q) => types(q.type)).flatMap((q) => ORIFICES[q.type].map((n) => orifice(q, n)))
  const tous = prets((t) => t !== 'gauge')
  const manometres = prets((t) => t === 'gauge')
  const pres = (pt: Point, liste: Point[]) => liste.some((x) => Math.abs(x[0] - pt[0]) <= 5 && Math.abs(x[1] - pt[1]) <= 5)
  const distance = (pt: Point, liste: Point[]) => Math.min(...liste.map((q) => Math.hypot(pt[0] - q[0], pt[1] - q[1])))
  const netsBac = p.parts.filter((q) => q.type === 'tank').map((q) => c.net(q.net!))
  return p.wires.map((w) => {
    const n = c.net(w.net)
    const pression = c.pression[n]!
    const f = c.flux[n]
    const bouts = [w.pts[0]!, w.pts[w.pts.length - 1]!] as const
    let coule = false
    let inverse = false
    // Un piquage de manomètre ne coule jamais ; un tronçon qui finit sur un orifice sans débit non plus.
    if (f && montrerFlux && !bouts.some((b) => pres(b, manometres))) {
      coule = bouts.every((b) => !pres(b, tous) || pres(b, f.src) || pres(b, f.snk))
      if (coule) {
        const [a, b] = bouts
        let s = 0
        if (f.src.length) s += distance(b, f.src) - distance(a, f.src)
        if (f.snk.length) s += distance(a, f.snk) - distance(b, f.snk)
        inverse = s < 0
      }
    }
    const eteint = !coule && netsBac.includes(n)
    return {
      couleur: eteint ? REPOS : couleur(pression, p.pmax),
      largeur: eteint || !(pression > 0.3) ? 2 : 2.6 + 1.6 * Math.min(1, pression / p.pmax),
      coule, inverse,
    }
  })
}

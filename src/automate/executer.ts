// Exécution d'un programme d'automate, cycle par cycle : lecture des entrées, calcul, écriture des sorties.
// Simulation simplifiée : pas de temps de cycle réel, pas de variables analogiques.
import type { Bloc, Element, Programme, SortieLadder } from '../model/programme.ts'
import { analyser, evaluer, type Expr } from './expression.ts'

export const PERIODE_CYCLE_MS = 50

export interface Trace {
  /** Ladder : le courant passe-t-il après cet élément ? (contact, branche parallèle, sortie) */
  elements: Record<string, boolean>
  reseaux: Record<string, boolean>
  /** FBD : valeur de sortie de chaque bloc. */
  blocs: Record<string, boolean>
  /** Grafcet : transition réceptive (condition vraie) et franchissable (étapes sources actives en plus). */
  transitions: Record<string, { receptive: boolean; franchissable: boolean }>
}

export interface EtatProgramme {
  vars: Record<string, boolean>
  /** Valeurs à la fin du cycle précédent, pour les fronts. */
  prec: Record<string, boolean>
  tempos: Record<string, number>
  compteurs: Record<string, number>
  /** Mémoires internes des blocs (bascules, fronts). */
  memoires: Record<string, boolean>
  etapes: Record<string, { active: boolean; depuis: number }>
  trace: Trace
  alertes: string[]
  cycles: number
  /** Temps simulé écoulé, en ms. */
  temps: number
}

const traceVide = (): Trace => ({ elements: {}, reseaux: {}, blocs: {}, transitions: {} })

export function etatInitial(prog: Programme): EtatProgramme {
  return {
    vars: {},
    prec: {},
    tempos: {},
    compteurs: {},
    memoires: {},
    etapes: Object.fromEntries(prog.etapes.map((e) => [e.id, { active: !!e.initiale, depuis: 0 }])),
    trace: traceVide(),
    alertes: [],
    cycles: 0,
    temps: 0,
  }
}

/** Problèmes visibles sans exécuter : conditions illisibles, entrées de blocs non reliées. */
export function problemes(prog: Programme): string[] {
  const liste: string[] = []
  if (prog.langage === 'grafcet') {
    if (!prog.etapes.some((e) => e.initiale) && prog.etapes.length) liste.push('Aucune étape initiale : le Grafcet ne démarrera pas.')
    for (const t of prog.transitions) {
      const a = analyser(t.condition)
      if (!a.ok) liste.push(`Transition ${nomTransition(prog, t.id)} : ${a.erreur}`)
    }
  }
  if (prog.langage === 'fbd') {
    for (const b of prog.blocs) {
      if (b.entrees.some((e) => e === null || !prog.blocs.some((x) => x.id === e))) liste.push(`Bloc ${libelleBloc(b)} : une entrée n’est pas reliée.`)
      if ((b.type === 'ENTREE' || b.type === 'SORTIE') && !b.variable) liste.push(`Bloc ${libelleBloc(b)} : choisissez une variable.`)
    }
  }
  return liste
}

export const nomTransition = (prog: Programme, id: string) => `T${prog.transitions.findIndex((t) => t.id === id) + 1}`
export const libelleBloc = (b: Bloc) => (b.variable ? `${b.type} ${b.variable}` : b.type)

/** Un cycle d'automate. `entrees` : état des entrées physiques par adresse. */
export function cycle(prog: Programme, avant: EtatProgramme, entrees: Record<string, boolean>, dt: number = PERIODE_CYCLE_MS): EtatProgramme {
  const e: EtatProgramme = {
    ...avant,
    vars: { ...avant.vars, ...entrees },
    tempos: { ...avant.tempos },
    compteurs: { ...avant.compteurs },
    memoires: { ...avant.memoires },
    etapes: { ...avant.etapes },
    trace: traceVide(),
    alertes: [],
    cycles: avant.cycles + 1,
    temps: avant.temps + dt,
  }
  if (prog.langage === 'ladder') ladder(prog, e, dt)
  else if (prog.langage === 'fbd') fbd(prog, e, dt)
  else grafcet(prog, e, dt)
  e.prec = { ...e.vars }
  return e
}

const lire = (e: EtatProgramme, nom: string) => !!e.vars[nom]

// --- Ladder ---
function serie(elements: Element[], entree: boolean, e: EtatProgramme): boolean {
  let p = entree
  for (const el of elements) {
    if (el.t === 'contact') {
      const v = lire(e, el.variable)
      const vu = el.front === 'montant' ? v && !e.prec[el.variable] : el.front === 'descendant' ? !v && !!e.prec[el.variable] : el.nf ? !v : v
      p = p && vu
    } else {
      const sorties = el.branches.map((b) => serie(b, p, e))
      p = sorties.some(Boolean)
    }
    e.trace.elements[el.id] = p
  }
  return p
}

function sortieLadder(s: SortieLadder, p: boolean, e: EtatProgramme, dt: number) {
  const v = s.variable
  if (s.t === 'bobine') {
    if (s.mode === 'set') {
      if (p) e.vars[v] = true
    } else if (s.mode === 'reset') {
      if (p) e.vars[v] = false
    } else e.vars[v] = s.mode === 'nf' ? !p : p
  } else if (s.t === 'tempo') {
    const ecoule = e.tempos[v] ?? 0
    if (s.type === 'TON') {
      e.tempos[v] = p ? Math.min(ecoule + dt, s.delai) : 0
      e.vars[v] = p && e.tempos[v]! >= s.delai
    } else if (p) {
      e.tempos[v] = 0
      e.vars[v] = true
    } else if (e.vars[v]) {
      e.tempos[v] = Math.min(ecoule + dt, s.delai)
      e.vars[v] = e.tempos[v]! < s.delai
    }
  } else {
    const reset = serie(s.reset, true, e)
    const monte = p && !e.memoires[`${v}.cu`]
    e.memoires[`${v}.cu`] = p
    const valeur = reset ? 0 : Math.min((e.compteurs[v] ?? 0) + (monte ? 1 : 0), 32767)
    e.compteurs[v] = valeur
    e.vars[v] = valeur >= s.preset
  }
}

function ladder(prog: Programme, e: EtatProgramme, dt: number) {
  for (const r of prog.reseaux) {
    const p = serie(r.logique, true, e)
    e.trace.reseaux[r.id] = p
    for (const s of r.sorties) {
      sortieLadder(s, p, e, dt)
      e.trace.elements[s.id] = p
    }
  }
}

// --- FBD ---
function fbd(prog: Programme, e: EtatProgramme, dt: number) {
  const parId = new Map(prog.blocs.map((b) => [b.id, b]))
  const valeurs = new Map<string, boolean>()
  const vus = new Set<string>()
  const ordre: Bloc[] = []
  const visiter = (b: Bloc) => {
    if (vus.has(b.id)) return
    vus.add(b.id)
    for (const s of b.entrees) {
      const src = s ? parId.get(s) : undefined
      if (src) visiter(src)
    }
    ordre.push(b)
  }
  prog.blocs.forEach(visiter)
  // Un bloc relié à un bloc pas encore calculé (boucle) lit la valeur du cycle précédent.
  const precedents = { ...e.trace.blocs }
  for (const b of ordre) {
    const lireEntree = (i: number) => {
      const s = b.entrees[i]
      return s ? (valeurs.get(s) ?? !!precedents[s]) : false
    }
    const ins = b.entrees.map((_, i) => lireEntree(i))
    let q = false
    switch (b.type) {
      case 'ENTREE': q = !!b.variable && lire(e, b.variable); break
      case 'CONSTANTE': q = (b.valeur ?? 0) !== 0; break
      case 'ET': q = ins.length > 0 && ins.every(Boolean); break
      case 'OU': q = ins.some(Boolean); break
      case 'XOU': q = ins.filter(Boolean).length % 2 === 1; break
      case 'NON': q = !ins[0]; break
      case 'FRONT': q = !!ins[0] && !e.memoires[`${b.id}.prec`]; e.memoires[`${b.id}.prec`] = !!ins[0]; break
      case 'TON': {
        const delai = b.delai ?? 1000
        e.tempos[b.id] = ins[0] ? Math.min((e.tempos[b.id] ?? 0) + dt, delai) : 0
        q = !!ins[0] && e.tempos[b.id]! >= delai
        break
      }
      case 'TOF': {
        const delai = b.delai ?? 1000
        const etait = !!e.memoires[`${b.id}.q`]
        if (ins[0]) (e.tempos[b.id] = 0, (q = true))
        else if (etait) {
          e.tempos[b.id] = Math.min((e.tempos[b.id] ?? 0) + dt, delai)
          q = e.tempos[b.id]! < delai
        }
        e.memoires[`${b.id}.q`] = q
        break
      }
      case 'CTU': {
        const monte = !!ins[0] && !e.memoires[`${b.id}.cu`]
        e.memoires[`${b.id}.cu`] = !!ins[0]
        const v = ins[1] ? 0 : Math.min((e.compteurs[b.id] ?? 0) + (monte ? 1 : 0), 32767)
        e.compteurs[b.id] = v
        q = v >= (b.preset ?? 1)
        break
      }
      case 'RS': q = !ins[1] && (!!ins[0] || !!e.memoires[`${b.id}.q`]); e.memoires[`${b.id}.q`] = q; break
      case 'SR': q = !!ins[0] || (!ins[1] && !!e.memoires[`${b.id}.q`]); e.memoires[`${b.id}.q`] = q; break
      case 'COMPARE': {
        const v = e.compteurs[b.entrees[0] ?? ''] ?? 0
        const k = b.valeur ?? 0
        q = b.op === '>' ? v > k : b.op === '>=' ? v >= k : b.op === '<' ? v < k : b.op === '<=' ? v <= k : v === k
        break
      }
      case 'SORTIE': q = !!ins[0]; if (b.variable) e.vars[b.variable] = q; break
    }
    valeurs.set(b.id, q)
    e.trace.blocs[b.id] = q
  }
}

// --- Grafcet ---
const NUMERO_ETAPE = /^X(\d+)$/

function grafcet(prog: Programme, e: EtatProgramme, dt: number) {
  const parNumero = new Map(prog.etapes.map((s) => [s.numero, s]))
  const active = (id: string) => !!e.etapes[id]?.active
  const lireX = (nom: string) => {
    const m = NUMERO_ETAPE.exec(nom)
    const s = m && !(nom in e.vars) ? parNumero.get(Number(m[1])) : undefined
    return s ? active(s.id) : lire(e, nom)
  }
  const franchies: typeof prog.transitions = []
  for (const t of prog.transitions) {
    const analyse = analyser(t.condition)
    if (!analyse.ok) e.alertes.push(`Transition ${nomTransition(prog, t.id)} : ${analyse.erreur}`)
    const expr: Expr = analyse.ok ? analyse.expr : { k: 'const', v: false }
    const tempsEtape = Math.min(...t.de.map((s) => e.etapes[s]?.depuis ?? 0))
    const receptive = evaluer(expr, { lire: lireX, precedent: (n) => !!e.prec[n], tempsEtape })
    const franchissable = t.de.every(active)
    e.trace.transitions[t.id] = { receptive, franchissable }
    if (receptive && franchissable) franchies.push(t)
  }
  // Évolution : tout ce qui est franchissable se franchit en même temps, une fois par cycle.
  for (const s of prog.etapes) if (active(s.id)) e.etapes[s.id] = { active: true, depuis: e.etapes[s.id]!.depuis + dt }
  for (const t of franchies) for (const s of t.de) e.etapes[s] = { active: false, depuis: 0 }
  for (const t of franchies) for (const s of t.vers) e.etapes[s] = { active: true, depuis: 0 }
  // Actions continues : la variable est vraie tant qu'une étape qui la commande est active.
  const commandees = new Set(prog.etapes.flatMap((s) => s.actions))
  for (const v of commandees) e.vars[v] = prog.etapes.some((s) => active(s.id) && s.actions.includes(v))
}

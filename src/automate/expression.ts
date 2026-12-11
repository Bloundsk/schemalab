// Conditions de transition d'un Grafcet : « I1 ET NON I2 », « (I1 OU X3) ET tempo(3 s) », « front(I1) ».
import { dureeMs } from '../simulation/types.ts'

export type Expr =
  | { k: 'var'; nom: string }
  | { k: 'const'; v: boolean }
  | { k: 'non'; a: Expr }
  | { k: 'et'; l: Expr[] }
  | { k: 'ou'; l: Expr[] }
  | { k: 'front'; nom: string; sens: 'montant' | 'descendant' }
  | { k: 'tempo'; ms: number }

export type Analyse = { ok: true; expr: Expr } | { ok: false; erreur: string }

const MOTS = new Map([['ET', 'et'], ['AND', 'et'], ['&', 'et'], ['OU', 'ou'], ['OR', 'ou'], ['|', 'ou'], ['NON', 'non'], ['NOT', 'non'], ['!', 'non']])

function decouper(texte: string): string[] | string {
  const jetons: string[] = []
  const motif = /\s*(tempo\([^)]*\)|[A-Za-z_%][A-Za-z0-9_.%]*|\d+|[()&|!])/y
  let i = 0
  while (i < texte.length) {
    if (/^\s*$/.test(texte.slice(i))) break
    motif.lastIndex = i
    const m = motif.exec(texte)
    if (!m) return `Caractère inattendu : « ${texte.slice(i).trim()[0]} »`
    jetons.push(m[1]!)
    i = motif.lastIndex
  }
  return jetons
}

/** Lit une condition. Une condition vide est toujours vraie. */
export function analyser(texte: string): Analyse {
  const jetons = decouper(texte)
  if (typeof jetons === 'string') return { ok: false, erreur: jetons }
  if (jetons.length === 0) return { ok: true, expr: { k: 'const', v: true } }
  let pos = 0
  const mot = (j: string | undefined) => (j ? MOTS.get(j.toUpperCase()) : undefined)
  const ou = (): Expr => {
    const l = [et()]
    while (mot(jetons[pos]) === 'ou') (pos++, l.push(et()))
    return l.length === 1 ? l[0]! : { k: 'ou', l }
  }
  const et = (): Expr => {
    const l = [non()]
    while (mot(jetons[pos]) === 'et') (pos++, l.push(non()))
    return l.length === 1 ? l[0]! : { k: 'et', l }
  }
  const non = (): Expr => {
    if (mot(jetons[pos]) === 'non') {
      pos++
      return { k: 'non', a: non() }
    }
    return primaire()
  }
  const primaire = (): Expr => {
    const j = jetons[pos++]
    if (j === undefined) throw new Error('La condition se termine trop tôt.')
    if (j === '(') {
      const e = ou()
      if (jetons[pos++] !== ')') throw new Error('Il manque une parenthèse fermante.')
      return e
    }
    if (j === ')') throw new Error('Parenthèse fermante en trop.')
    if (/^tempo\(/i.test(j)) {
      const duree = j.slice(6, -1).trim()
      if (!/^\d+([.,]\d+)?\s*(ms|s|min)$/i.test(duree)) throw new Error('Durée invalide : écrivez par exemple tempo(3 s).')
      return { k: 'tempo', ms: dureeMs(duree) }
    }
    if (j === '0' || j === '1') return { k: 'const', v: j === '1' }
    if (/^\d+$/.test(j)) throw new Error(`« ${j} » n’est pas une variable.`)
    if (mot(j)) throw new Error(`« ${j} » est mal placé.`)
    if (/^(front|fm)$/i.test(j) || /^(descend|fd)$/i.test(j)) {
      const sens = /^(front|fm)$/i.test(j) ? 'montant' : 'descendant'
      if (jetons[pos++] !== '(') throw new Error(`Écrivez ${j}(I1).`)
      const nom = jetons[pos++]
      if (!nom || !/^[A-Za-z_%]/.test(nom)) throw new Error(`Écrivez ${j}(I1).`)
      if (jetons[pos++] !== ')') throw new Error(`Écrivez ${j}(I1).`)
      return { k: 'front', nom, sens }
    }
    return { k: 'var', nom: j }
  }
  try {
    const expr = ou()
    if (pos < jetons.length) throw new Error(`« ${jetons[pos]} » est inattendu.`)
    return { ok: true, expr }
  } catch (e) {
    return { ok: false, erreur: e instanceof Error ? e.message : 'Condition invalide.' }
  }
}

export interface Contexte {
  lire(nom: string): boolean
  precedent(nom: string): boolean
  /** Temps écoulé depuis l'activation des étapes sources, en ms. */
  tempsEtape: number
}

export function evaluer(e: Expr, c: Contexte): boolean {
  switch (e.k) {
    case 'const': return e.v
    case 'var': return c.lire(e.nom)
    case 'non': return !evaluer(e.a, c)
    case 'et': return e.l.every((x) => evaluer(x, c))
    case 'ou': return e.l.some((x) => evaluer(x, c))
    case 'front': return e.sens === 'montant' ? c.lire(e.nom) && !c.precedent(e.nom) : !c.lire(e.nom) && c.precedent(e.nom)
    case 'tempo': return c.tempsEtape >= e.ms
  }
}

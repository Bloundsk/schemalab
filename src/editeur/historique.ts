/** Annuler / rétablir. */
export interface Historique<T> {
  passe: T[]
  present: T
  futur: T[]
}

const LIMITE = 100

export const debuter = <T>(present: T): Historique<T> => ({ passe: [], present, futur: [] })

export function appliquer<T>(h: Historique<T>, suivant: T): Historique<T> {
  if (suivant === h.present) return h
  return { passe: [...h.passe, h.present].slice(-LIMITE), present: suivant, futur: [] }
}

export function annuler<T>(h: Historique<T>): Historique<T> {
  const precedent = h.passe.at(-1)
  if (precedent === undefined) return h
  return { passe: h.passe.slice(0, -1), present: precedent, futur: [h.present, ...h.futur] }
}

export function retablir<T>(h: Historique<T>): Historique<T> {
  const [suivant, ...reste] = h.futur
  if (suivant === undefined) return h
  return { passe: [...h.passe, h.present], present: suivant, futur: reste }
}

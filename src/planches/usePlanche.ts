// État d'une planche à l'écran : entrées, journal horodaté, boutons maintenus.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useJournal } from './journal.ts'
import { actionner, etatInitial, stabiliser, transitions, type Etat } from './moteur.ts'
import type { Entree, Planche } from './types.ts'

/** Un appui bref reste visible au moins ce temps-là. */
const APPUI_MINI_MS = 260

export function usePlanche(planche: Planche) {
  const depart = useCallback(() => stabiliser(planche, etatInitial(planche)), [planche])
  const [etat, setEtat] = useState<Etat>(depart)
  const { journal, noter, effacer } = useJournal(planche.name)
  const courant = useRef(etat)
  const maintenus = useRef(new Map<string, number>())

  const regler = useCallback((entree: Entree, valeur: boolean) => {
    const resultat = actionner(planche, courant.current, entree, valeur)
    courant.current = resultat.etat
    setEtat(resultat.etat)
    noter(resultat.lignes)
  }, [planche, noter])

  // Temporisations en cours : elles ne repartent de zéro que si leur bobine retombe.
  const enCours = (planche.tempos ?? []).filter((t) => etat[t.de] && !etat[t.id]).map((t) => t.id).join()
  useEffect(() => {
    const attentes = (planche.tempos ?? []).filter((t) => enCours.split(',').includes(t.id)).map((t) => setTimeout(() => {
      const avant = courant.current
      const apres = stabiliser(planche, { ...avant, [t.id]: true })
      courant.current = apres
      setEtat(apres)
      noter([{ texte: t.log, ton: 'info' }, ...transitions(planche, avant, apres)])
    }, t.ms))
    return () => attentes.forEach(clearTimeout)
  }, [enCours, planche, noter])

  const appuyer = useCallback((e: Entree) => {
    if (maintenus.current.has(e.id)) return
    maintenus.current.set(e.id, performance.now())
    regler(e, true)
  }, [regler])

  const relacher = useCallback((e: Entree) => {
    const debut = maintenus.current.get(e.id)
    if (debut === undefined) return
    maintenus.current.delete(e.id)
    setTimeout(() => {
      if (!maintenus.current.has(e.id)) regler(e, false)
    }, Math.max(0, APPUI_MINI_MS - (performance.now() - debut)))
  }, [regler])

  const basculer = useCallback((e: Entree) => regler(e, !courant.current[e.id]), [regler])

  const reinitialiser = useCallback(() => {
    courant.current = depart()
    maintenus.current.clear()
    setEtat(courant.current)
    noter([{ texte: 'Schéma réinitialisé.', ton: 'info' }])
  }, [depart, noter])

  return { etat, journal, appuyer, relacher, basculer, reinitialiser, effacer }
}

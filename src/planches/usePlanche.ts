// État d'une planche à l'écran : entrées, journal horodaté, boutons maintenus.
import { useCallback, useRef, useState } from 'react'
import { actionner, etatInitial, stabiliser, type Etat, type Ligne } from './moteur.ts'
import type { Entree, Planche } from './types.ts'

export interface Evenement extends Ligne { heure: string; cle: number }

/** Un appui bref reste visible au moins ce temps-là. */
const APPUI_MINI_MS = 260

const maintenant = () => new Date().toTimeString().slice(0, 8)

export function usePlanche(planche: Planche) {
  const depart = useCallback(() => stabiliser(planche, etatInitial(planche)), [planche])
  const [etat, setEtat] = useState<Etat>(depart)
  const [journal, setJournal] = useState<Evenement[]>(() => [{ texte: `Schéma chargé : ${planche.name}.`, ton: 'info', heure: maintenant(), cle: 0 }])
  const courant = useRef(etat)
  const numero = useRef(0)
  const maintenus = useRef(new Map<string, number>())

  const noter = useCallback((lignes: Ligne[]) => {
    if (!lignes.length) return
    const heure = maintenant()
    const nouvelles = lignes.map((l) => ({ ...l, heure, cle: ++numero.current })).reverse()
    setJournal((j) => [...nouvelles, ...j].slice(0, 100))
  }, [])

  const regler = useCallback((entree: Entree, valeur: boolean) => {
    const resultat = actionner(planche, courant.current, entree, valeur)
    courant.current = resultat.etat
    setEtat(resultat.etat)
    noter(resultat.lignes)
  }, [planche, noter])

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

  return { etat, journal, appuyer, relacher, basculer, reinitialiser, effacer: () => setJournal([]) }
}

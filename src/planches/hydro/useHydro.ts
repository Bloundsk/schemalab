// État d'un circuit hydraulique à l'écran : commandes, curseurs, mouvement image par image et journal.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useJournal } from '../journal.ts'
import type { Ligne } from '../moteur.ts'
import type { Entree } from '../types.ts'
import { avancer, calculer, etatInitial, type EtatH } from './moteur.ts'
import { evenements } from './evenements.ts'
import type { PlancheHydro } from './types.ts'

export function useHydro(p: PlancheHydro) {
  const { journal, noter, effacer } = useJournal(p.name)
  const piege = useRef<Record<number, number>>({})
  const [vue, setVue] = useState(() => { const etat = etatInitial(p); return { etat, c: calculer(p, etat, {}) } })
  const courant = useRef(vue)

  const appliquer = useCallback((etat: EtatH, avant: Ligne[] = []) => {
    const c = calculer(p, etat, piege.current)
    const lignes = [...avant, ...evenements(p, courant.current, { etat, c })]
    courant.current = { etat, c }
    setVue(courant.current)
    noter(lignes)
  }, [p, noter])

  // Tant que le vérin ou le moteur bouge, on avance image par image.
  useEffect(() => {
    if (!vue.c.enMouvement) return
    let precedent = performance.now()
    let demande = requestAnimationFrame(function image(t) {
      const dt = Math.min(0.1, Math.max(0, (t - precedent) / 1000))
      precedent = t
      appliquer(avancer(p, courant.current.etat, courant.current.c, dt))
      if (courant.current.c.enMouvement) demande = requestAnimationFrame(image)
    })
    return () => cancelAnimationFrame(demande)
  }, [vue.c.enMouvement, appliquer, p])

  const basculer = useCallback((e: Entree) => {
    const actif = !courant.current.etat[e.id]
    const texte = (actif ? e.logOn : e.logOff) ?? `${e.label}${actif ? ' activé.' : ' désactivé.'}`
    appliquer({ ...courant.current.etat, [e.id]: actif }, [{ texte, ton: actif ? 'ok' : 'warn' }])
  }, [appliquer])

  const regler = useCallback((id: string, valeur: number) => appliquer({ ...courant.current.etat, [id]: valeur }), [appliquer])

  const reinitialiser = useCallback(() => {
    piege.current = {}
    const etat = etatInitial(p)
    courant.current = { etat, c: calculer(p, etat, piege.current) }
    setVue(courant.current)
    noter([{ texte: 'Schéma réinitialisé.', ton: 'info' }])
  }, [p, noter])

  return { etat: vue.etat, calcul: vue.c, journal, effacer, basculer, appuyer: basculer, relacher: () => {}, regler, reinitialiser }
}

// Journal horodaté d'un schéma, le plus récent en haut.
import { useCallback, useRef, useState } from 'react'
import type { Ligne } from './moteur.ts'

export interface Evenement extends Ligne { heure: string; cle: number }

const maintenant = () => new Date().toTimeString().slice(0, 8)

export function useJournal(schema: string) {
  const [journal, setJournal] = useState<Evenement[]>(() => [{ texte: `Schéma chargé : ${schema}.`, ton: 'info', heure: maintenant(), cle: 0 }])
  const numero = useRef(0)
  const noter = useCallback((lignes: Ligne[]) => {
    if (!lignes.length) return
    const heure = maintenant()
    const nouvelles = lignes.map((l) => ({ ...l, heure, cle: ++numero.current })).reverse()
    setJournal((j) => [...nouvelles, ...j].slice(0, 100))
  }, [])
  const effacer = useCallback(() => setJournal([]), [])
  return { journal, noter, effacer }
}

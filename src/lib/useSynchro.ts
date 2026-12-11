import { liveQuery } from 'dexie'
import { useCallback, useEffect, useRef, useState } from 'react'
import { base } from './db.ts'
import { distantSupabase } from './distant.ts'
import { fermerSession, rafraichirProfil } from './session.ts'
import { supabase } from './supabase.ts'
import { synchroniser } from './sync.ts'

export type EtatSynchro = 'à jour' | 'en cours' | 'en attente' | 'hors connexion' | 'appli à mettre à jour'

/** Synchronise au démarrage, au retour du réseau, après chaque modification et toutes les 30 secondes. */
export function useSynchro(proprietaire: string): EtatSynchro {
  const [etat, setEtat] = useState<EtatSynchro>('en cours')
  const [nbEnAttente, setNbEnAttente] = useState(0)
  const [dernierChangement, setDernierChangement] = useState('')
  const occupe = useRef(false)

  const lancer = useCallback(async () => {
    if (!navigator.onLine || !supabase) return setEtat('hors connexion')
    if (occupe.current) return
    occupe.current = true
    try {
      const { data, error } = await supabase.auth.getSession()
      // Session terminée côté serveur : il faut se reconnecter. Les projets restent sur l'appareil.
      if (!data.session && !error) return void (await fermerSession())
      if (!(await rafraichirProfil(proprietaire))) return
      const { illisibles } = await synchroniser(base, distantSupabase(supabase, proprietaire), proprietaire)
      setEtat(illisibles ? 'appli à mettre à jour' : 'à jour')
    } catch (erreur) {
      console.error(erreur)
      setEtat('en attente')
    } finally {
      occupe.current = false
    }
  }, [proprietaire])

  useEffect(() => {
    const abonnement = liveQuery(() => base.projets.where('[compte+enAttente]').equals([proprietaire, 1]).toArray()).subscribe(
      (liste) => {
        setNbEnAttente(liste.length)
        setDernierChangement(liste.map((p) => p.modifieLe).join())
      },
    )
    return () => abonnement.unsubscribe()
  }, [proprietaire])

  // Quelques secondes après la dernière modification.
  useEffect(() => {
    if (!dernierChangement) return
    const attente = setTimeout(() => void lancer(), 3000)
    return () => clearTimeout(attente)
  }, [dernierChangement, lancer])

  useEffect(() => {
    const relancer = () => void lancer()
    relancer()
    const minuterie = setInterval(relancer, 30_000)
    window.addEventListener('online', relancer)
    window.addEventListener('offline', relancer)
    document.addEventListener('visibilitychange', relancer)
    return () => {
      clearInterval(minuterie)
      window.removeEventListener('online', relancer)
      window.removeEventListener('offline', relancer)
      document.removeEventListener('visibilitychange', relancer)
    }
  }, [lancer])

  return etat === 'à jour' && nbEnAttente > 0 ? 'en attente' : etat
}

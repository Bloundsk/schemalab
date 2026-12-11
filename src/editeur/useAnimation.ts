import { useCallback, useEffect, useRef, useState } from 'react'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { avancer, changer, creerSim, interaction, PREFIXE_ENTREE, prochainEvenement, type Sim } from '../simulation/index.ts'
import type { Phase } from './Noeud.tsx'

/** Temps minimum pendant lequel un bouton poussoir reste visiblement enfoncé. */
const APPUI_MINI_MS = 400

/** État de l'animation : situation calculée, journal des événements, temps réel ou pause. */
export function useAnimation(doc: SchemaDoc, actif: boolean) {
  const [sim, setSim] = useState<Sim>(() => creerSim(doc))
  const ref = useRef(sim)
  const [journal, setJournal] = useState<string[]>([])
  const [lecture, setLecture] = useState(true)
  const appuis = useRef(new Map<string, number>())
  const delais = useRef(new Set<ReturnType<typeof setTimeout>>())

  const mettre = useCallback((suivant: Sim) => {
    if (suivant === ref.current) return
    ref.current = suivant
    setSim(suivant)
    if (suivant.phrases.length) setJournal((j) => [...suivant.phrases.slice().reverse(), ...j].slice(0, 60))
  }, [])

  const remettre = useCallback(() => {
    const neuf = creerSim(doc)
    ref.current = neuf
    setSim(neuf)
    setJournal([])
    appuis.current.clear()
  }, [doc])

  useEffect(() => {
    if (actif) remettre()
    const encours = delais.current
    return () => {
      encours.forEach(clearTimeout)
      encours.clear()
    }
  }, [actif, remettre])

  // Temps réel : les temporisations s'écoulent et les vérins avancent.
  useEffect(() => {
    if (!actif || !lecture) return
    let dernier = performance.now()
    const horloge = setInterval(() => {
      const maintenant = performance.now()
      const ecoule = Math.round(Math.min(maintenant - dernier, 500))
      dernier = maintenant
      if (ref.current.prochain !== null) mettre(avancer(ref.current, doc, ecoule))
    }, 100)
    return () => clearInterval(horloge)
  }, [actif, lecture, doc, mettre])

  const agir = useCallback(
    (id: string, phase: Phase) => {
      const composant = doc.composants.find((c) => c.id === id)
      const regle = composant && interaction(composant)
      if (!composant || !regle) return
      if (regle.genre === 'bouton') {
        if (phase === 'bas') {
          appuis.current.set(id, performance.now())
          mettre(changer(ref.current, doc, id, 'appuye'))
        } else {
          const reste = APPUI_MINI_MS - (performance.now() - (appuis.current.get(id) ?? 0))
          const relacher = () => mettre(changer(ref.current, doc, id, 'repos'))
          if (reste > 0) {
            const t = setTimeout(() => {
              delais.current.delete(t)
              relacher()
            }, reste)
            delais.current.add(t)
          } else relacher()
        }
        return
      }
      if (phase !== 'haut') return
      const actuel = ref.current.commandes[id] ?? regle.etats[0]!
      const suivant = regle.etats[(regle.etats.indexOf(actuel) + 1) % regle.etats.length]!
      mettre(changer(ref.current, doc, id, suivant))
    },
    [doc, mettre],
  )

  const evenementSuivant = useCallback(() => mettre(prochainEvenement(ref.current, doc)), [doc, mettre])
  const avancerMs = useCallback((ms: number) => mettre(avancer(ref.current, doc, ms)), [doc, mettre])
  /** Automate seul : touche une entrée (vrai ↔ faux). */
  const basculerEntree = useCallback(
    (adresse: string) => mettre(changer(ref.current, doc, PREFIXE_ENTREE + adresse, ref.current.commandes[PREFIXE_ENTREE + adresse] === 'on' ? 'off' : 'on')),
    [doc, mettre],
  )

  return { sim, journal, lecture, setLecture, agir, evenementSuivant, avancerMs, basculerEntree, remettre }
}

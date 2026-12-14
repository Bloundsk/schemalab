// L'écran « simulateur » pour un schéma quelconque : mêmes cartes, journal et commandes que les planches.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useAnimation } from '../../editeur/useAnimation.ts'
import type { SchemaDoc } from '../../model/schemaDoc.ts'
import { cartes, commandes, etatGeneral, type Commande, type Couleur } from '../../simulation/tableau.ts'
import { Habillage, type ProjetOuvert } from '../Habillage.tsx'
import { useJournal } from '../journal.ts'
import { DessinDoc, LEGENDE } from './DessinDoc.tsx'

const TONS: Record<Couleur, string> = { arret: 'stop', marche: 'start', marche2: 'start2', defaut: 'fault', principal: 'main', autre: 'option' }
const PASTILLES = { repos: 'attente', marche: 'marche', defaut: 'defaut' }
const TEINTES = { repos: '', marche: 'vert', defaut: 'orange' }

export function EcranDoc({ doc, ...ouvert }: ProjetOuvert & { doc: SchemaDoc }) {
  const anim = useAnimation(doc, true)
  const { sim, agir } = anim
  const [flux, setFlux] = useState(true)
  const { journal, noter, effacer } = useJournal(ouvert.projet.nom)

  // Les phrases de la simulation passent dans le journal horodaté, une seule fois chacune.
  const vu = useRef(sim)
  useEffect(() => {
    if (vu.current === sim) return
    vu.current = sim
    noter(sim.phrases.map((texte) => ({ texte, ton: 'info' as const })))
  }, [sim, noter])

  const bouton = (c: Commande) => {
    const touche = (k: KeyboardEvent) => k.key === ' ' || k.key === 'Enter'
    const gestes = c.maintenu
      ? {
          onPointerDown: () => agir(c.id, 'bas'),
          onPointerUp: () => agir(c.id, 'haut'),
          onPointerCancel: () => agir(c.id, 'annule'),
          onKeyDown: (k: KeyboardEvent) => { if (touche(k) && !k.repeat) { k.preventDefault(); agir(c.id, 'bas') } },
          onKeyUp: (k: KeyboardEvent) => { if (touche(k)) { k.preventDefault(); agir(c.id, 'haut') } },
          onContextMenu: (m: { preventDefault: () => void }) => m.preventDefault(),
        }
      : { onClick: () => agir(c.id, 'haut') }
    return (
      <button key={c.id} type="button" className={`sim-btn ${TONS[c.couleur]} ${c.actif ? 'actif' : 'inactif'}`} aria-pressed={c.maintenu ? undefined : c.actif} {...gestes}>
        {c.libelle}
      </button>
    )
  }
  const liste = commandes(doc, sim)
  const etat = etatGeneral(doc, sim)
  const boutons = liste.filter((c) => c.maintenu)

  return (
    <Habillage
      {...ouvert}
      vue={{
        nom: ouvert.projet.nom,
        description: 'Cliquez sur les boutons ou sur les zones entourées du schéma ; les temporisations s’écoulent en temps réel.',
        conseil: boutons.map((c) => c.libelle).join(' • '),
        legende: LEGENDE,
        notes: doc.annotations.map((a) => a.texte),
        statut: { texte: etat.texte, ton: PASTILLES[etat.ton] },
        boutonsTete: liste.filter((c) => c.couleur === 'principal').map(bouton),
        boutonsPlan: liste.filter((c) => c.couleur !== 'principal').map(bouton),
        dessin: <DessinDoc doc={doc} sim={sim} flux={flux} agir={agir} />,
        cartes: cartes(doc, sim).map((c) => ({ titre: c.repere, valeur: c.texte, teinte: TEINTES[c.ton] })),
        alertes: sim.alertes.map((texte) => ({ ton: 'fault', texte })),
        journal,
        effacer,
        reinitialiser: () => { anim.remettre(); noter([{ texte: 'Schéma réinitialisé.', ton: 'info' }]) },
        flux,
        basculerFlux: () => setFlux(!flux),
      }}
    />
  )
}

import { useState } from 'react'
import type { Composant, Domaine } from '../model/schemaDoc.ts'
import { proprietesParDefaut, symbolesDe, type Symbole } from '../symboles/index.ts'
import { mesures } from './mesures.ts'
import { Dessin } from './Noeud.tsx'

const apercu = (s: Symbole): Composant => ({
  id: s.type,
  type: s.type,
  symbole: s.type,
  repere: '',
  x: 0,
  y: 0,
  rotation: 0,
  proprietes: proprietesParDefaut(s),
  broches: [],
  confiance: 1,
})

const simple = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function Palette({ domaine, choisir, fermer }: { domaine: Domaine; choisir: (type: string) => void; fermer: () => void }) {
  const [recherche, setRecherche] = useState('')
  const liste = symbolesDe(domaine).filter((s) => simple(s.nom).includes(simple(recherche)))
  return (
    <aside className="panneau palette" aria-label="Symboles">
      <div className="ligne">
        <input type="search" aria-label="Rechercher un symbole" placeholder="Rechercher un symbole" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
      <div className="symboles">
        {liste.map((s) => {
          const c = apercu(s)
          const { l, h } = mesures(c)
          const echelle = Math.min(1, 64 / l, 56 / h)
          return (
            <button key={s.type} className="discret" onClick={() => choisir(s.type)}>
              <span style={{ width: l * echelle, height: h * echelle }}>
                <span style={{ display: 'block', width: l, transform: `scale(${echelle})`, transformOrigin: 'top left' }}>
                  <Dessin composant={c} />
                </span>
              </span>
              {s.nom}
            </button>
          )
        })}
      </div>
    </aside>
  )
}

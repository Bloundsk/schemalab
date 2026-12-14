// L'en-tête commun, celui du simulateur : éclair, titre, précision et boutons à droite.
import type { ReactNode } from 'react'

export const TITRE = 'Simulateur de schémas électriques et hydrauliques'

export function Marque({ sous }: { sous: ReactNode }) {
  return (
    <div className="app-titre">
      <div className="app-logo" aria-hidden="true">⚡</div>
      <div>
        <h1>{TITRE}</h1>
        <p>{sous}</p>
      </div>
    </div>
  )
}

export function EnTete({ sous, statut, barre, children }: { sous: ReactNode; statut?: ReactNode; barre?: ReactNode; children?: ReactNode }) {
  return (
    <header className="app-tete">
      <div className="app-bande">
        <div className="app-rang">
          <Marque sous={sous} />
          {statut}
        </div>
        <div className="app-rang">{children}</div>
      </div>
      {barre && (
        <div className="app-barre">
          <div className="app-bande">{barre}</div>
        </div>
      )}
    </header>
  )
}

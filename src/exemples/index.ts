import type { ContenuProjet } from '../lib/projets.ts'
import { alimentation } from './alimentation.ts'
import { commandeAutomate } from './commandeAutomate.ts'
import { etoileTriangle } from './etoileTriangle.ts'
import { presse } from './presse.ts'

export const exemples: { nom: string; description: string; creer: () => ContenuProjet }[] = [
  { nom: 'Démarrage étoile-triangle', description: 'Électrique : moteur, protections et arrêt d’urgence', creer: etoileTriangle },
  { nom: 'Commande 24 V avec automate', description: 'Électrique : boutons, capteur, contacteur et voyants', creer: commandeAutomate },
  { nom: 'Presse hydraulique', description: 'Hydraulique : vérin, distributeur 4/3, accumulateur', creer: presse },
  { nom: 'Alimentation 24 V', description: 'Électronique : régulateur, fusible et LED témoin', creer: alimentation },
]

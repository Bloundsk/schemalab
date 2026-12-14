import type { ContenuProjet } from '../lib/projets.ts'
import { alimentation } from './alimentation.ts'
import { commandeAutomate } from './commandeAutomate.ts'
import { etoileTriangle } from './etoileTriangle.ts'
import { demarrageDirect } from './demarrageDirect.ts'
import { moteurHydraulique, NOM_MOTEUR, NOM_VERIN, verinHydraulique } from './hydrauliques.ts'
import { inverseur } from './inverseur.ts'
import { presse } from './presse.ts'
import { fbdMarcheArret, grafcetVerin, ladderMarcheArret } from './automates.ts'

export const exemples: { nom: string; description: string; creer: () => ContenuProjet }[] = [
  { nom: 'Inverseur de sens KM1/KM2 (T1, F1, H1/H2)', description: 'Électrique : marche avant et arrière, verrouillage, défaut thermique', creer: inverseur },
  { nom: 'Démarrage direct 1 sens (Q1, KM1, F1)', description: 'Électrique : marche et arrêt, auto-maintien, défaut thermique', creer: demarrageDirect },
  { nom: 'Démarrage étoile-triangle', description: 'Électrique : moteur, protections et arrêt d’urgence', creer: etoileTriangle },
  { nom: 'Commande 24 V avec automate', description: 'Électrique : boutons, capteur, contacteur et voyants', creer: commandeAutomate },
  { nom: NOM_VERIN, description: 'Hydraulique : pompe, limiteur, étrangleur, charge réglable', creer: verinHydraulique },
  { nom: NOM_MOTEUR, description: 'Hydraulique : moteur, deux sens de rotation, centre ouvert', creer: moteurHydraulique },
  { nom: 'Presse hydraulique', description: 'Hydraulique : vérin, distributeur 4/3, accumulateur', creer: presse },
  { nom: 'Alimentation 24 V', description: 'Électronique : régulateur, fusible et LED témoin', creer: alimentation },
  { nom: 'Marche/arrêt en Ladder', description: 'Automate : auto-maintien et temporisation (gabarit type Siemens)', creer: ladderMarcheArret },
  { nom: 'Marche/arrêt en FBD', description: 'Automate : les mêmes blocs ET, OU et temporisation (gabarit type Crouzet)', creer: fbdMarcheArret },
  { nom: 'Aller-retour d’un vérin en Grafcet', description: 'Automate : trois étapes, deux fins de course', creer: grafcetVerin },
]

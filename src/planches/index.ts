// Quel dessin fait à la main correspond à un schéma ? Seulement s'il a exactement les mêmes appareils et les mêmes liaisons
// que l'exemple : dès qu'on le modifie, le dessin automatique (auto.ts) ou l'écran normal reprend la main.
import { alimentation } from '../exemples/alimentation.ts'
import { commandeAutomate } from '../exemples/commandeAutomate.ts'
import { demarrageDirect } from '../exemples/demarrageDirect.ts'
import { etoileTriangle } from '../exemples/etoileTriangle.ts'
import { moteurHydraulique, verinHydraulique } from '../exemples/hydrauliques.ts'
import { presse } from '../exemples/presse.ts'
import { inverseur } from '../exemples/inverseur.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { direct, inverseur as plancheInverseur } from './donnees.ts'
import { planche as etoile } from './etoileTriangle.ts'
import { planche as alim } from './alimentation.ts'
import { planche as automate } from './automate.ts'
import { moteurHydro, presseHydro, verin } from './hydro/donnees.ts'
import type { PlancheHydro } from './hydro/types.ts'
import type { Planche } from './types.ts'
import { plancheAuto } from './auto.ts'

export function signature(doc: SchemaDoc): string {
  // La position centrale d'un distributeur change le fonctionnement : elle fait partie de la signature.
  const nom = new Map(doc.composants.map((c) => [c.id, `${c.type}:${c.repere}${c.proprietes.centre ? `:${c.proprietes.centre}` : ''}`]))
  const appareils = [...nom.values()].sort()
  const fils = doc.liaisons.map((l) => [`${nom.get(l.de.composant)}.${l.de.broche}`, `${nom.get(l.vers.composant)}.${l.vers.broche}`].sort().join('-')).sort()
  return `${doc.domaine}|${appareils.join()}|${fils.join()}`
}

export type Dessinee = { sorte: 'electrique'; planche: Planche } | { sorte: 'hydraulique'; planche: PlancheHydro }

let connues: Map<string, Dessinee> | undefined

/** Le dessin fait à la main s'il existe, sinon le dessin automatique quand il sait représenter le schéma. */
export function plancheDe(doc: SchemaDoc, titre?: string): Dessinee | null {
  connues ??= new Map<string, Dessinee>([
    [signature(inverseur().doc), { sorte: 'electrique', planche: plancheInverseur }],
    [signature(demarrageDirect().doc), { sorte: 'electrique', planche: direct }],
    [signature(verinHydraulique().doc), { sorte: 'hydraulique', planche: verin }],
    [signature(presse().doc), { sorte: 'hydraulique', planche: presseHydro }],
    [signature(moteurHydraulique().doc), { sorte: 'hydraulique', planche: moteurHydro }],
    [signature(etoileTriangle().doc), { sorte: 'electrique', planche: etoile }],
    [signature(alimentation().doc), { sorte: 'electrique', planche: alim }],
    [signature(commandeAutomate().doc), { sorte: 'electrique', planche: automate }],
  ])
  const faite = connues.get(signature(doc))
  if (faite) return faite
  const auto = plancheAuto(doc, titre)
  return auto && { sorte: 'electrique', planche: auto }
}

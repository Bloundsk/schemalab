// Quel dessin fait à la main correspond à un schéma ? Seulement s'il a exactement les mêmes appareils et les mêmes liaisons
// que l'exemple : dès qu'on le modifie, l'écran normal reprend la main.
import { demarrageDirect } from '../exemples/demarrageDirect.ts'
import { etoileTriangle } from '../exemples/etoileTriangle.ts'
import { moteurHydraulique, verinHydraulique } from '../exemples/hydrauliques.ts'
import { inverseur } from '../exemples/inverseur.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { direct, inverseur as plancheInverseur } from './donnees.ts'
import { moteurHydro, verin } from './hydro/donnees.ts'
import type { PlancheHydro } from './hydro/types.ts'
import type { Planche } from './types.ts'

export function signature(doc: SchemaDoc): string {
  // La position centrale d'un distributeur change le fonctionnement : elle fait partie de la signature.
  const nom = new Map(doc.composants.map((c) => [c.id, `${c.type}:${c.repere}${c.proprietes.centre ? `:${c.proprietes.centre}` : ''}`]))
  const appareils = [...nom.values()].sort()
  const fils = doc.liaisons.map((l) => [`${nom.get(l.de.composant)}.${l.de.broche}`, `${nom.get(l.vers.composant)}.${l.vers.broche}`].sort().join('-')).sort()
  return `${doc.domaine}|${appareils.join()}|${fils.join()}`
}

export type Dessinee = { sorte: 'electrique'; planche: Planche } | { sorte: 'hydraulique'; planche: PlancheHydro } | { sorte: 'auto' }

let connues: Map<string, Dessinee> | undefined

export function plancheDe(doc: SchemaDoc): Dessinee | null {
  connues ??= new Map<string, Dessinee>([
    [signature(inverseur().doc), { sorte: 'electrique', planche: plancheInverseur }],
    [signature(demarrageDirect().doc), { sorte: 'electrique', planche: direct }],
    [signature(verinHydraulique().doc), { sorte: 'hydraulique', planche: verin }],
    [signature(moteurHydraulique().doc), { sorte: 'hydraulique', planche: moteurHydro }],
    // Premier essai du dessin automatique, avant de l'étendre à tous les schémas.
    [signature(etoileTriangle().doc), { sorte: 'auto' }],
  ])
  return connues.get(signature(doc)) ?? null
}

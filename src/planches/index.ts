// Quel dessin fait à la main correspond à un schéma ? Seulement s'il a exactement les mêmes appareils et les mêmes liaisons
// que l'exemple : dès qu'on le modifie, l'écran normal reprend la main.
import { demarrageDirect } from '../exemples/demarrageDirect.ts'
import { inverseur } from '../exemples/inverseur.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { direct, inverseur as plancheInverseur } from './donnees.ts'
import type { Planche } from './types.ts'

export function signature(doc: SchemaDoc): string {
  const nom = new Map(doc.composants.map((c) => [c.id, `${c.type}:${c.repere}`]))
  const appareils = [...nom.values()].sort()
  const fils = doc.liaisons.map((l) => [`${nom.get(l.de.composant)}.${l.de.broche}`, `${nom.get(l.vers.composant)}.${l.vers.broche}`].sort().join('-')).sort()
  return `${doc.domaine}|${appareils.join()}|${fils.join()}`
}

let connues: Map<string, Planche> | undefined

export function plancheDe(doc: SchemaDoc): Planche | null {
  connues ??= new Map([
    [signature(inverseur().doc), plancheInverseur],
    [signature(demarrageDirect().doc), direct],
  ])
  return connues.get(signature(doc)) ?? null
}

// Règles de sécurité du dépannage. Elles ne se contournent pas : ni dans le niveau Pro, ni dans les consignes envoyées à Claude.
import type { SchemaDoc } from '../model/schemaDoc.ts'
import type { Energie } from './types.ts'

export const MENTION_DEPANNAGE = 'Aide à la réflexion : ne remplace pas la vérification par un professionnel. Le diagnostic suit des règles simples et peut se tromper sur un montage inhabituel.'
export const INTERDIT_CONTOURNEMENT = 'Ne shuntez, ne forcez et ne contournez jamais une sécurité (arrêt d’urgence, protecteur, barrière immatérielle).'
export const ORIENTATION_DECOUVERTE =
  'En mode Découverte, l’appli ne vous guide pas dans l’intervention. Ne mesurez rien et n’ouvrez aucune armoire : notez ce que vous voyez et prévenez une personne habilitée.'
export const RAPPEL_HABILITATION =
  'Cette mesure se fait sous tension. Elle est réservée à une personne habilitée pour cette opération, avec les équipements de protection (écran facial, gants isolants, outils isolés, appareil de mesure adapté à la catégorie). Sinon, choisissez « Je ne peux pas le faire ». Remettez la consignation dès la mesure terminée.'
export const RAPPEL_PRESSION =
  'Cette lecture se fait sous pression. Ne cherchez jamais une fuite à la main (jet d’huile à haute pression : risque d’injection). Utilisez un manomètre prévu pour la pression du circuit. Remettez en pression progressivement, puis remettez hors pression et purgez les accumulateurs dès la lecture terminée.'

const A_DES = (doc: SchemaDoc, types: string[]) => doc.composants.some((c) => types.includes(c.type))
const HYDRO = ['pompe', 'verin-simple', 'verin-double', 'moteur-hydraulique', 'accumulateur', 'reservoir']

/** Énergies présentes dans le schéma : toutes doivent être consignées avant d'intervenir. */
export function energiesDe(doc: SchemaDoc): Energie[] {
  const e: Energie[] = []
  const elec = doc.domaine === 'electrique' || doc.domaine === 'automate' || A_DES(doc, ['reseau', 'alimentation-24v', 'transformateur', 'moteur', 'moteur-6-bornes', 'sectionneur'])
  if (elec) e.push('electrique')
  if (doc.domaine === 'hydraulique' || A_DES(doc, HYDRO)) e.push('hydraulique')
  if (doc.domaine === 'electronique' || A_DES(doc, ['condensateur', 'condensateur-polarise', 'regulateur'])) e.push('electronique')
  if (A_DES(doc, ['moteur', 'moteur-6-bornes', 'verin-simple', 'verin-double', 'moteur-hydraulique', 'pompe', 'variateur']) || doc.domaine === 'automate') e.push('mecanique')
  return e
}

export const NOMS_ENERGIES: Record<Energie, string> = {
  electrique: 'Énergie électrique',
  hydraulique: 'Énergie hydraulique',
  electronique: 'Électronique',
  mecanique: 'Énergie mécanique',
}

export interface EtapeConsignation { energie: Energie | 'general'; texte: string }

/** Liste de consignation, toujours montrée en premier. */
export function consignation(doc: SchemaDoc): EtapeConsignation[] {
  const etapes: EtapeConsignation[] = [{ energie: 'general', texte: 'Prévenir l’exploitant et baliser la zone d’intervention. Arrêter la machine dans les règles.' }]
  for (const e of energiesDe(doc)) {
    switch (e) {
      case 'electrique':
        etapes.push(
          { energie: e, texte: 'Séparer la machine de toutes ses sources d’énergie électrique, puis la condamner avec un cadenas personnel et une étiquette.' },
          { energie: e, texte: 'Vérifier l’absence de tension (VAT) avec un vérificateur contrôlé avant et après, selon la NF C 18-510.' },
          { energie: e, texte: 'Mettre à la terre et en court-circuit si une tension de retour est possible (alimentation secondaire, condensateurs de puissance, variateur).' },
        )
        break
      case 'hydraulique':
        etapes.push(
          { energie: e, texte: 'Arrêter la pompe et consigner son moteur d’entraînement.' },
          { energie: e, texte: 'Mettre le circuit hors pression et lire 0 bar au manomètre avant de desserrer quoi que ce soit.' },
        )
        if (doc.composants.some((c) => c.type === 'accumulateur'))
          etapes.push({ energie: e, texte: 'Décharger les accumulateurs (côté huile et côté gaz, selon la notice) et vérifier le 0 bar.' })
        etapes.push({ energie: e, texte: 'Caler ou poser en butée toute charge suspendue ou capable de bouger (vérin, coulisseau, presse).' })
        break
      case 'electronique':
        etapes.push({ energie: e, texte: 'Débrancher l’alimentation de la carte, attendre, puis décharger les condensateurs et vérifier 0 V avant de toucher les composants.' })
        break
      case 'mecanique':
        etapes.push({ energie: e, texte: 'Attendre l’arrêt complet des masses en mouvement, puis bloquer mécaniquement ce qui peut redémarrer ou tomber.' })
        break
    }
  }
  return etapes
}

const MOTS_INTERDITS = /shunt|ponter|pontage|contourn|forcer|forçage|neutralis|court-circuiter/i
const NEGATION = /jamais|ne pas|n’|interdit|sans/i

/** Une phrase qui parlerait de shunter, forcer ou contourner sans l'interdire : sert aux tests. */
export function phraseDangereuse(texte: string): string | null {
  for (const phrase of texte.split(/(?<=[.!?])\s+/)) if (MOTS_INTERDITS.test(phrase) && !NEGATION.test(phrase)) return phrase
  return null
}

// « Continuer avec Claude » : l'appli prépare le contexte du dépannage ; la personne l'envoie elle-même, puis colle la conclusion.
// L'appli n'appelle jamais Claude. La conclusion collée est vérifiée, puis proposée à la personne qui la valide ou non.
import { z } from 'zod'
import { SECURITE } from '../relais/colis.ts'
import { extraireAvec } from '../relais/extraction.ts'
import { decrire } from '../verification/revue.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { INTERDIT_CONTOURNEMENT, ORIENTATION_DECOUVERTE, consignation } from './securite.ts'
import type { Niveau } from './types.ts'

export const FORMAT_DEPANNAGE = 'schemalab-depannage'
const texte = (max: number) => z.coerce.string().max(max)

export const reponseDepannage = z.object({
  format: z.literal(FORMAT_DEPANNAGE).optional(),
  conclusion: z.object({
    cause: texte(600).min(1),
    action: texte(800).default(''),
    notes: texte(1200).default(''),
  }),
})
export type ReponseDepannage = z.infer<typeof reponseDepannage>

export interface ContexteClaude {
  doc: SchemaDoc
  machine: string
  niveau: Niveau
  symptome: string
  /** Ce qui a déjà été vérifié, une phrase par ligne. */
  deja: string[]
  notes: string
}

export function consignesDepannage(c: ContexteClaude): string {
  const { texte: description } = decrire(c.doc)
  return [
    'Tu aides un technicien de maintenance industrielle à dépanner une machine. Voici le schéma tel qu’il est dans l’application SchémaLab, la panne observée et ce qui a déjà été vérifié.',
    '',
    'RÈGLES DE SÉCURITÉ (obligatoires)',
    '- Commence TOUJOURS par rappeler la consignation de toutes les énergies présentes (électrique : consignation et VAT selon NF C 18-510 ; hydraulique : mise hors pression, purge des accumulateurs, calage des charges ; électronique : décharge des condensateurs ; mécanique : arrêt et blocage des masses en mouvement).',
    '- Pour toute mesure sous tension, rappelle l’habilitation électrique nécessaire et les équipements de protection.',
    `- ${INTERDIT_CONTOURNEMENT}`,
    ...SECURITE.filter((s) => !s.startsWith('Tu ne donnes aucun conseil')).map((s) => `- ${s}`),
    c.niveau === 'decouverte'
      ? `- La personne est en niveau Découverte : ${ORIENTATION_DECOUVERTE} Ne guide aucune mesure ni aucune intervention : explique les causes possibles et oriente vers une personne habilitée.`
      : '- La personne est en niveau Pro : tu peux proposer des tests, un à la fois, en précisant où mesurer, la valeur attendue et le risque.',
    '- Ne devine pas : si une information manque, demande-la. N’invente aucun composant.',
    '',
    `MACHINE : ${c.machine || 'non précisée'}`,
    `PANNE : ${c.symptome}`,
    '',
    'CONSIGNATION RAPPELÉE PAR L’APPLI',
    ...consignation(c.doc).map((e) => `- ${e.texte}`),
    '',
    c.deja.length ? `DÉJÀ VÉRIFIÉ\n${c.deja.map((d) => `- ${d}`).join('\n')}\n` : 'DÉJÀ VÉRIFIÉ\n- rien pour l’instant\n',
    c.notes ? `NOTES DE LA PERSONNE\n${c.notes}\n` : '',
    'SCHÉMA',
    description,
    '',
    `Discute avec la personne pour trouver la cause. Quand vous avez conclu, termine par UN SEUL bloc de code \`\`\`json de cette forme (sans texte dans le bloc autre que le JSON) :
{ "format": "${FORMAT_DEPANNAGE}", "conclusion": { "cause": "cause retenue", "action": "action réalisée ou à réaliser", "notes": "remarques utiles" } }`,
  ]
    .filter((x) => x !== '')
    .join('\n')
}

export type ResultatConclusion = { ok: true; conclusion: ReponseDepannage['conclusion'] } | { ok: false; erreur: string; details: string[] }

export function lireConclusion(reponse: string): ResultatConclusion {
  const r = extraireAvec(reponse, reponseDepannage)
  if (!r.ok) return r
  return { ok: true, conclusion: r.valeur.conclusion }
}

// Revue approfondie par Claude, par le relais : l'appli prépare un texte, la personne l'envoie elle-même à Claude,
// recolle la réponse, et valide chaque remarque. L'appli n'appelle jamais une IA.
import { z } from 'zod'
import { SECURITE, catalogue } from '../relais/colis.ts'
import { extraireAvec } from '../relais/extraction.ts'
import { nomDe } from '../simulation/index.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { GRAVITES, type Probleme } from './types.ts'

export const FORMAT_REVUE = 'schemalab-revue'
const texte = (max: number) => z.coerce.string().max(max)

export const reponseRevue = z.object({
  format: z.literal(FORMAT_REVUE).optional(),
  remarques: z
    .array(
      z.object({
        gravite: z.enum(GRAVITES).catch('conseil'),
        titre: texte(200).min(1),
        detail: texte(800).default(''),
        elements: z.array(texte(64)).max(20).default([]),
      }),
    )
    .max(50),
})
export type ReponseRevue = z.infer<typeof reponseRevue>

/** Description du schéma pour Claude : des noms courts (c1, c2…) qu'il pourra citer, associés aux vrais identifiants. */
export function decrire(doc: SchemaDoc): { texte: string; alias: Map<string, string> } {
  const alias = new Map<string, string>()
  const nom = new Map<string, string>()
  doc.composants.forEach((c, i) => {
    alias.set(`c${i + 1}`, c.id)
    nom.set(c.id, `c${i + 1}${c.repere ? ` (${c.repere})` : ''}`)
  })
  const lignes = doc.composants.map((c, i) => {
    const props = Object.entries(c.proprietes).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ')
    return `- c${i + 1} : ${c.type}${c.repere ? `, repère ${c.repere}` : ''}${props ? `, ${props}` : ''}`
  })
  const liaisons = doc.liaisons.map((l) => `- ${nom.get(l.de.composant)}.${l.de.broche} — ${nom.get(l.vers.composant)}.${l.vers.broche} (${l.nature})`)
  const parties = [`Domaine : ${doc.domaine}`, `COMPOSANTS (${lignes.length})`, ...lignes, `LIAISONS (${liaisons.length})`, ...liaisons]
  if (doc.programme) parties.push('PROGRAMME D’AUTOMATE (JSON)', JSON.stringify(doc.programme))
  return { texte: parties.join('\n'), alias }
}

export function consignesRevue(doc: SchemaDoc, connus: Probleme[]): string {
  const { texte: description } = decrire(doc)
  return [
    'Tu aides un technicien de maintenance industrielle. Fais une relecture critique du schéma ci-dessous, établi dans l’application SchémaLab. Cherche ce qu’une vérification automatique simple ne voit pas : erreurs de câblage ou de logique, protections manquantes ou mal placées, incohérences entre repères, valeurs ou calibres douteux, séquences de commande dangereuses.',
    '',
    'RÈGLES (obligatoires)',
    ...SECURITE.map((s) => `- ${s}`),
    '- Chaque remarque décrit un constat. Ne propose jamais de neutraliser, shunter ou contourner un dispositif de sécurité.',
    '- Ne devine pas : si tu n’es pas sûr, dis-le dans le détail. N’invente aucun composant.',
    '- Une remarque sur la sécurité (arrêt d’urgence, protection, consignation) est de gravité "critique" seulement si le schéma le montre clairement.',
    '',
    connus.length ? `DÉJÀ SIGNALÉ PAR L’APPLI (ne le répète pas) :\n${connus.map((p) => `- ${p.titre}`).join('\n')}\n` : '',
    'SCHÉMA',
    description,
    '',
    'TYPES DE COMPOSANTS DE L’APPLI (pour comprendre les noms de types) :',
    catalogue(doc.domaine === 'automate' ? 'electrique' : doc.domaine),
    '',
    `RÉPONSE : réponds UNIQUEMENT par un seul bloc de code \`\`\`json de cette forme, sans texte avant ni après :
{ "format": "${FORMAT_REVUE}", "remarques": [ { "gravite": "critique | avertissement | conseil", "titre": "phrase courte", "detail": "explication", "elements": ["c1", "c4"] } ] }
Dans "elements", cite les noms c1, c2… donnés ci-dessus. Si tu ne trouves rien, renvoie "remarques": [].`,
  ]
    .filter((x) => x !== '')
    .join('\n')
}

export type ResultatRevue = { ok: true; problemes: Probleme[] } | { ok: false; erreur: string; details: string[] }

/** Transforme la réponse collée en avis, marqués « avis de Claude ». Les éléments inconnus sont ignorés. */
export function lireRevue(reponse: string, doc: SchemaDoc): ResultatRevue {
  const r = extraireAvec(reponse, reponseRevue)
  if (!r.ok) return r
  const { alias } = decrire(doc)
  const parRepere = new Map(doc.composants.filter((c) => c.repere).map((c) => [c.repere.toLowerCase(), c.id]))
  const ids = new Set(doc.composants.map((c) => c.id))
  const resoudre = (ref: string) => alias.get(ref.toLowerCase()) ?? parRepere.get(ref.toLowerCase()) ?? (ids.has(ref) ? ref : undefined)
  const problemes = r.valeur.remarques.map(
    (rem, i): Probleme => ({
      id: `claude:${i}:${rem.titre}`,
      regle: 'avis-claude',
      gravite: rem.gravite,
      titre: rem.titre,
      detail: rem.detail,
      elements: [...new Set(rem.elements.map(resoudre).filter((x): x is string => !!x))],
      origine: 'claude',
    }),
  )
  return { ok: true, problemes }
}

export { nomDe }

// Retrouve le bloc de données dans la réponse collée, puis le valide. Les messages sont faits pour être lus par une personne.
import { z } from 'zod'
import { reponseImport, type ReponseImport } from './format.ts'

export const TAILLE_MAX_REPONSE = 2_000_000

export type Extraction = { ok: true; reponse: ReponseImport } | { ok: false; erreur: string; details: string[] }

/** Tous les textes qui ressemblent à un bloc JSON : blocs ``` d'abord, puis un objet {…} équilibré. */
export function candidats(texte: string): string[] {
  const trouves: string[] = []
  for (const m of texte.matchAll(/```[a-zA-Z]*\s*\n?([\s\S]*?)(?:```|$)/g)) {
    const corps = m[1]?.trim()
    if (corps?.startsWith('{')) trouves.push(corps)
  }
  if (trouves.length === 0) {
    const debut = texte.indexOf('{')
    const objet = debut >= 0 ? objetEquilibre(texte, debut) : null
    if (objet) trouves.push(objet)
  }
  // Un bloc qui a l'air d'un import passe avant les autres (exemples, commentaires…).
  return trouves.sort((a, b) => Number(/"composants"|"programme"/.test(b)) - Number(/"composants"|"programme"/.test(a)))
}

/** Du `{` à son `}` fermant, en ignorant ce qui est entre guillemets. */
function objetEquilibre(texte: string, debut: number): string | null {
  let profondeur = 0
  let chaine = false
  for (let i = debut; i < texte.length; i++) {
    const c = texte[i]
    if (chaine) {
      if (c === '\\') i++
      else if (c === '"') chaine = false
    } else if (c === '"') chaine = true
    else if (c === '{') profondeur++
    else if (c === '}' && --profondeur === 0) return texte.slice(debut, i + 1)
  }
  return null
}

/** Répare les petits défauts courants des réponses copiées : guillemets typographiques, virgules en trop. */
function reparer(json: string): string {
  return json.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1')
}

function parser(json: string): { ok: true; valeur: unknown } | { ok: false } {
  for (const essai of [json, reparer(json)]) {
    try {
      return { ok: true, valeur: JSON.parse(essai) }
    } catch {
      /* on essaie la version réparée */
    }
  }
  return { ok: false }
}

const chemin = (p: PropertyKey[]) => p.map((x) => (typeof x === 'number' ? `[${x + 1}]` : String(x))).join(' › ')

/** Retrouve le bloc de données dans un texte collé et le valide avec le schéma donné. */
export function extraireAvec<T>(texte: string, schema: z.ZodType<T>): { ok: true; valeur: T } | { ok: false; erreur: string; details: string[] } {
  if (!texte.trim()) return { ok: false, erreur: 'Rien n’a été collé.', details: [] }
  if (texte.length > TAILLE_MAX_REPONSE) return { ok: false, erreur: 'Le texte collé est beaucoup trop long.', details: [] }
  const blocs = candidats(texte)
  if (blocs.length === 0)
    return { ok: false, erreur: 'Je ne trouve pas de bloc de données dans ce texte. Demandez à Claude de répondre uniquement par un bloc JSON.', details: [] }

  let derniere: z.ZodError | null = null
  let illisible = true
  for (const bloc of blocs) {
    const lu = parser(bloc)
    if (!lu.ok) continue
    illisible = false
    const verifie = schema.safeParse(lu.valeur)
    if (verifie.success) return { ok: true, valeur: verifie.data }
    derniere = verifie.error
  }
  if (illisible)
    return { ok: false, erreur: 'Le bloc de données est coupé ou abîmé (la réponse de Claude a peut-être été interrompue). Demandez-lui de continuer, ou de recommencer.', details: [] }
  const details = (derniere?.issues ?? []).slice(0, 8).map((i) => `${chemin(i.path) || 'réponse'} : ${i.message}`)
  return { ok: false, erreur: 'La réponse est lisible, mais elle ne suit pas le format demandé.', details }
}

export function extraireReponse(texte: string): Extraction {
  const r = extraireAvec(texte, reponseImport)
  return r.ok ? { ok: true, reponse: r.valeur } : r
}

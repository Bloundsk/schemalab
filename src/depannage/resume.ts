import type { Plan, Suspect } from './diagnostic.ts'
import type { Reponse } from './types.ts'

/** Tests réellement faits, dans l'ordre. */
export function mesuresDe(plan: Plan | null, reponses: Reponse[]) {
  if (!plan) return []
  return reponses.flatMap((r) => {
    const t = plan.tests.find((x) => x.j === r.j)
    return t ? [{ question: t.consigne, attendu: t.attendu, resultat: r.r, valeur: r.valeur }] : []
  })
}

/** Observations sans danger proposées en mode Découverte (une par cause qui s'y prête). */
export function observationsDe(plan: Plan | null): { texte: string; suspect: Suspect }[] {
  if (!plan) return []
  return plan.suspects.filter((s) => s.observation).sort((a, b) => b.poids - a.poids || a.k - b.k).map((s) => ({ texte: s.observation!, suspect: s }))
}

const NOMS = { conforme: 'conforme', 'non-conforme': 'pas conforme', impossible: 'non réalisé' } as const

/** Phrases « déjà vérifié » pour Claude. */
export function dejaVerifie(plan: Plan | null, reponses: Reponse[], constats: number[]): string[] {
  const lignes = mesuresDe(plan, reponses).map((m) => `${m.question} → ${NOMS[m.resultat]}${m.valeur ? ` (valeur lue : ${m.valeur})` : ''}`)
  const obs = observationsDe(plan)
  for (const i of constats) if (obs[i]) lignes.push(`${obs[i]!.texte} → oui`)
  return lignes
}

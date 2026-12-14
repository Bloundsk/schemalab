// Les changements d'un circuit hydraulique qui méritent une ligne dans le journal.
import type { Ligne } from '../moteur.ts'
import { nomDe, type Calcul, type EtatH } from './moteur.ts'
import type { PlancheHydro } from './types.ts'

interface Instant { etat: EtatH; c: Calcul }

export function evenements(p: PlancheHydro, avant: Instant, { etat, c }: Instant): Ligne[] {
  const lignes: Ligne[] = []
  for (const q of p.parts) {
    if (q.type === 'pump') {
      const marche = (x: Calcul) => x.pompes.some((r) => r.id === q.id && r.marche)
      if (marche(avant.c) !== marche(c)) lignes.push({ texte: `${nomDe(q)}${marche(c) ? ' en marche.' : ' arrêtée.'}`, ton: marche(c) ? 'ok' : 'warn' })
    } else if (q.type === 'relief') {
      const ouvert = !!c.limiteurs[q.id]
      if (!!avant.c.limiteurs[q.id] !== ouvert) lignes.push({ texte: ouvert ? `Le limiteur s’ouvre à ${Math.round(+(etat[q.setting ?? ''] ?? 0))} bar.` : 'Le limiteur se referme.', ton: ouvert ? 'warn' : 'info' })
    } else if (q.type === 'dcv') {
      if (avant.c.cases[q.id] !== c.cases[q.id]) lignes.push({ texte: `${q.id} : ${q.positions![c.cases[q.id]!]!.name}.`, ton: 'info' })
    } else if (q.type === 'cyl') {
      const butee = (e: EtatH) => { const x = (e[`pos_${q.id}`] as number) || 0; return x >= q.stroke! - 0.01 ? 'sortie' : x <= 0.01 ? 'rentrée' : '' }
      const fin = butee(etat)
      if (fin && fin !== butee(avant.etat)) lignes.push({ texte: `${nomDe(q)} : tige ${fin} en butée.`, ton: 'ok' })
    }
  }
  const connues = new Set(avant.c.alertes.map((a) => a.texte))
  for (const a of c.alertes) if (a.ton !== 'info' && !connues.has(a.texte)) lignes.push({ texte: a.texte, ton: a.ton })
  return lignes
}

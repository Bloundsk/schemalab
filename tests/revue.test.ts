import { describe, expect, it } from 'vitest'
import { plan } from '../src/exemples/plan.ts'
import { consignesRevue, decrire, lireRevue } from '../src/verification/revue.ts'
import { verifier } from '../src/verification/regles.ts'

function schema() {
  const p = plan('electrique')
  const al = p.pose('alimentation-24v', 0, 0, { repere: '-T1' })
  const k = p.pose('bobine-contacteur', 0, 200, { repere: '-K1' })
  p.relie(al, '+', k, 'A1')
  return p.projet('t', '').doc
}

describe('revue approfondie par Claude', () => {
  it('décrit le schéma avec des noms courts et les règles de sécurité', () => {
    const doc = schema()
    const t = consignesRevue(doc, verifier(doc))
    expect(t).toContain('c1 : alimentation-24v, repère -T1')
    expect(t).toContain('c1 (-T1).+ — c2 (-K1).A1 (fil)')
    expect(t).toContain('Ne propose jamais de neutraliser, shunter ou contourner')
    expect(t).toContain('"format": "schemalab-revue"')
    expect(t).toContain('DÉJÀ SIGNALÉ')
  })

  it('lit la réponse : éléments cités par nom court, repère ou identifiant ; inconnus ignorés', () => {
    const doc = schema()
    const { alias } = decrire(doc)
    const idK = alias.get('c2')!
    const r = lireRevue(
      '```json\n' + JSON.stringify({ remarques: [{ gravite: 'critique', titre: 'Bobine mal alimentée', detail: 'x', elements: ['c1', '-k1', idK, 'zzz'] }, { gravite: 'bizarre', titre: 'Autre' }] }) + '\n```',
      doc,
    )
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.problemes[0]).toMatchObject({ origine: 'claude', gravite: 'critique', regle: 'avis-claude' })
    expect(r.problemes[0]?.elements).toEqual([alias.get('c1'), idK])
    // Une gravité inconnue devient « conseil » ; rien n'a de correction automatique.
    expect(r.problemes[1]?.gravite).toBe('conseil')
    expect(r.problemes.every((p) => !p.correction)).toBe(true)
  })

  it('une réponse sans remarque est valide ; une réponse illisible est expliquée', () => {
    const doc = schema()
    expect(lireRevue('```json\n{"remarques": []}\n```', doc)).toEqual({ ok: true, problemes: [] })
    const mauvaise = lireRevue('Je n’ai rien à dire.', doc)
    expect(mauvaise.ok).toBe(false)
    const horsFormat = lireRevue('```json\n{"autre": 1}\n```', doc)
    expect(horsFormat.ok).toBe(false)
  })
})

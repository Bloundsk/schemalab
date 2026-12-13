// Petit outil pour décrire les exemples sans écrire chaque champ du format.
import type { ContenuProjet } from '../lib/projets.ts'
import { ajouterComposant, creerComposant, modifierComposant, relier } from '../model/operations.ts'
import { schemaVide, type Composant, type Domaine, type Nature } from '../model/schemaDoc.ts'

interface Reglages {
  repere?: string
  proprietes?: Record<string, string>
  rotation?: Composant['rotation']
}

export function plan(domaine: Domaine) {
  let doc = schemaVide(domaine)
  return {
    pose(type: string, x: number, y: number, { repere, proprietes, rotation }: Reglages = {}): Composant {
      const c = creerComposant(doc, type, x, y)
      doc = ajouterComposant(doc, c)
      doc = modifierComposant(doc, c.id, {
        repere: repere ?? c.repere,
        rotation: rotation ?? 0,
        proprietes: { ...c.proprietes, ...proprietes },
      })
      return doc.composants.at(-1)!
    },
    relie(a: Composant, brocheA: string, b: Composant, brocheB: string, nature?: Nature, trace?: [number, number][]) {
      for (const [c, broche] of [[a, brocheA], [b, brocheB]] as const) {
        if (!c.broches.some((x) => x.id === broche)) throw new Error(`${c.type} n'a pas de borne ${broche}`)
      }
      doc = relier(doc, { composant: a.id, broche: brocheA }, { composant: b.id, broche: brocheB }, nature)
      if (trace) doc = { ...doc, liaisons: doc.liaisons.map((l, i) => (i === doc.liaisons.length - 1 ? { ...l, trace } : l)) }
    },
    note(texte: string, x: number, y: number) {
      doc = { ...doc, annotations: [...doc.annotations, { id: crypto.randomUUID(), texte, x, y, confiance: 1 }] }
    },
    projet(nom: string, machine: string): ContenuProjet {
      return { nom, machine, doc }
    },
  }
}

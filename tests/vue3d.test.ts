import { describe, expect, it } from 'vitest'
import { exemples } from '../src/exemples/index.ts'
import { a3d, boite, disposer, type Piece } from '../src/vue3d/disposition.ts'
import { INVISIBLES_ARMOIRE, formeDe, zoneArmoire } from '../src/vue3d/formes.ts'
import { symboles } from '../src/symboles/index.ts'

const doc = (nom: string) => exemples.find((e) => e.nom.startsWith(nom))!.creer().doc

function chevauche(a: Piece, b: Piece, axes: [number, number]): boolean {
  const A = boite(a)
  const B = boite(b)
  const eps = 1e-6
  return axes.every((k) => A.min[k]! < B.max[k]! - eps && B.min[k]! < A.max[k]! - eps)
}

describe('disposition 3D', () => {
  it('chaque domaine a sa vue, sauf le projet « Automate » seul (pas de schéma à montrer)', () => {
    expect(disposer(doc('Démarrage étoile-triangle'))!.vue).toBe('armoire')
    expect(disposer(doc('Presse hydraulique'))!.vue).toBe('hydraulique')
    expect(disposer(doc('Alimentation 24 V'))!.vue).toBe('carte')
    expect(disposer(doc('Marche/arrêt en Ladder'))).toBeNull()
    expect(a3d(doc('Marche/arrêt en FBD'))).toBe(false)
  })

  it('toutes les pièces du schéma sont placées, une seule fois, aux coordonnées valides', () => {
    for (const e of exemples) {
      const d = e.creer().doc
      const dispo = disposer(d)
      if (!dispo) continue
      expect(new Set(dispo.pieces.map((p) => p.id)).size, e.nom).toBe(dispo.pieces.length)
      expect(dispo.pieces.length + dispo.cachees.length, e.nom).toBe(d.composants.length)
      for (const p of dispo.pieces) {
        expect(p.pos.every(Number.isFinite), `${e.nom} ${p.nom}`).toBe(true)
        expect(d.composants.some((c) => c.id === p.id)).toBe(true)
      }
      expect(dispo.etendue).toBeGreaterThan(0)
    }
  })

  it('armoire : seuls les contacts auxiliaires sont cachés, et les appareils ne se chevauchent pas', () => {
    const d = doc('Démarrage étoile-triangle')
    const dispo = disposer(d)!
    for (const id of dispo.cachees) expect(INVISIBLES_ARMOIRE.has(d.composants.find((c) => c.id === id)!.type)).toBe(true)
    expect(dispo.pieces.some((p) => p.type === 'bobine-contacteur')).toBe(true)
    expect(dispo.pieces.some((p) => p.type === 'moteur-6-bornes')).toBe(true)
    for (let i = 0; i < dispo.pieces.length; i++)
      for (let j = i + 1; j < dispo.pieces.length; j++) expect(chevauche(dispo.pieces[i]!, dispo.pieces[j]!, [0, 1]), `${dispo.pieces[i]!.nom} / ${dispo.pieces[j]!.nom}`).toBe(false)
  })

  it('carte et hydraulique : pas de pièces qui se traversent', () => {
    for (const nom of ['Presse hydraulique', 'Alimentation 24 V']) {
      const dispo = disposer(doc(nom))!
      for (let i = 0; i < dispo.pieces.length; i++)
        for (let j = i + 1; j < dispo.pieces.length; j++) expect(chevauche(dispo.pieces[i]!, dispo.pieces[j]!, [0, 2]), `${nom} : ${dispo.pieces[i]!.nom} / ${dispo.pieces[j]!.nom}`).toBe(false)
    }
  })

  it('la carte et le châssis portent toutes les pièces', () => {
    for (const nom of ['Presse hydraulique', 'Alimentation 24 V']) {
      const dispo = disposer(doc(nom))!
      const s = dispo.support
      for (const p of dispo.pieces) {
        const b = boite(p)
        expect(b.min[0]).toBeGreaterThanOrEqual(s.pos[0] - s.t[0] / 2 - 1e-6)
        expect(b.max[0]).toBeLessThanOrEqual(s.pos[0] + s.t[0] / 2 + 1e-6)
        expect(b.min[2]).toBeGreaterThanOrEqual(s.pos[2] - s.t[2] / 2 - 1e-6)
        expect(b.max[2]).toBeLessThanOrEqual(s.pos[2] + s.t[2] / 2 + 1e-6)
      }
    }
  })

  it('un schéma électrique avec beaucoup d’appareils passe sur plusieurs rails', () => {
    const d = doc('Démarrage étoile-triangle')
    const gros = { ...d, composants: [...d.composants, ...Array.from({ length: 12 }, (_, i) => ({ ...d.composants.find((c) => c.type === 'disjoncteur-moteur')!, id: `x${i}`, repere: `-Q${10 + i}` }))] }
    const dispo = disposer(gros)!
    expect(dispo.rails.length).toBeGreaterThan(disposer(d)!.rails.length)
    for (const r of dispo.rails) expect(dispo.pieces.filter((p) => p.zone.startsWith('rail') && p.pos[1] > r.y && p.pos[1] < r.y + 3.4).every((p) => p.pos[0] + p.forme.t[0] / 2 <= r.l + 1)).toBe(true)
  })

  it('tous les symboles de l’appli ont une forme 3D ou une forme par défaut valide', () => {
    for (const s of symboles) {
      const f = formeDe(s.type)
      expect(f.t.every((x) => x > 0), s.type).toBe(true)
      if (s.domaine === 'electrique') expect(zoneArmoire(s.type) === null, s.type).toBe(INVISIBLES_ARMOIRE.has(s.type))
    }
  })
})

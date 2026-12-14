import { describe, expect, it } from 'vitest'
import { annuler, appliquer, debuter, retablir } from '../src/editeur/historique.ts'
import { alimentation } from '../src/exemples/alimentation.ts'
import { commandeAutomate } from '../src/exemples/commandeAutomate.ts'
import { etoileTriangle } from '../src/exemples/etoileTriangle.ts'
import { exemples } from '../src/exemples/index.ts'
import { presse } from '../src/exemples/presse.ts'
import { exporterProjet, importerProjet } from '../src/lib/projets.ts'
import { ajouterComposant, creerComposant, modifierComposant, relier, supprimer, tourner } from '../src/model/operations.ts'
import { lireSchemaDoc, schemaVide, VersionTropRecente } from '../src/model/schemaDoc.ts'
import { geometrie, proprietesParDefaut, symboles } from '../src/symboles/index.ts'

describe('format SchemaDoc', () => {
  it('accepte un schéma vide', () => {
    expect(lireSchemaDoc(schemaVide('hydraulique')).composants).toEqual([])
  })
  it('refuse une liaison vers un point qui n’existe pas', () => {
    const doc = ajouterComposant(schemaVide('electrique'), creerComposant(schemaVide('electrique'), 'fusible', 0, 0))
    const faux = { ...doc, liaisons: [{ id: 'l', de: { composant: doc.composants[0]!.id, broche: 'zzz' }, vers: { composant: 'x', broche: '1' }, nature: 'fil' }] }
    expect(() => lireSchemaDoc(faux)).toThrow()
  })
  it('refuse poliment un schéma d’une version plus récente', () => {
    expect(() => lireSchemaDoc({ version: 4 })).toThrow(VersionTropRecente)
  })
  it('un export se réimporte à l’identique', () => {
    const { nom, machine, doc } = etoileTriangle()
    expect(importerProjet(exporterProjet({ nom, machine, doc }))).toEqual({ nom, machine, doc: lireSchemaDoc(doc) })
  })
  it('refuse un fichier qui n’est pas un projet', () => {
    expect(() => importerProjet('{"a":1}')).toThrow(/pas un projet/)
    expect(() => importerProjet('pas du json')).toThrow(/pas un projet/)
  })
})

describe('symboles', () => {
  it('chaque symbole a des bornes uniques, sur la grille et sur son bord', () => {
    for (const s of symboles) {
      const p = proprietesParDefaut(s)
      const { l, h } = s.taille(p)
      const bornes = s.broches(p)
      expect(new Set(bornes.map((b) => b.id)).size, s.type).toBe(bornes.length)
      for (const b of bornes) {
        expect(b.x % 10, `${s.type} ${b.id}`).toBe(0)
        expect(b.y % 10, `${s.type} ${b.id}`).toBe(0)
        const bord = { haut: b.y === 0, bas: b.y === h, gauche: b.x === 0, droite: b.x === l }[b.cote]
        expect(bord, `${s.type} ${b.id} doit être sur le bord ${b.cote}`).toBe(true)
      }
    }
  })
  it('couvre les symboles demandés', () => {
    const types = new Set(symboles.map((s) => s.type))
    for (const t of ['sectionneur', 'disjoncteur-moteur', 'arret-urgence', 'module-securite', 'automate-entrees', 'variateur', 'verin-double', 'distributeur-43-electrique', 'accumulateur', 'mosfet', 'circuit-integre', 'optocoupleur']) {
      expect(types, t).toContain(t)
    }
    expect(symboles.length).toBeGreaterThanOrEqual(60)
  })
  it('une rotation garde les bornes sur la grille et sur le bord', () => {
    for (const s of symboles) {
      for (const rotation of [90, 180, 270] as const) {
        const { l, h, broches } = geometrie(s, proprietesParDefaut(s), rotation)
        for (const b of broches) {
          expect(b.x % 10).toBe(0)
          expect(b.y % 10).toBe(0)
          expect({ haut: b.y === 0, bas: b.y === h, gauche: b.x === 0, droite: b.x === l }[b.cote], `${s.type} ${rotation}°`).toBe(true)
        }
      }
    }
  })
  it('le circuit intégré suit le nombre de broches choisi', () => {
    let doc = schemaVide('electronique')
    doc = ajouterComposant(doc, creerComposant(doc, 'circuit-integre', 0, 0))
    const id = doc.composants[0]!.id
    expect(doc.composants[0]!.broches).toHaveLength(8)
    doc = modifierComposant(doc, id, { proprietes: { ...doc.composants[0]!.proprietes, broches: '14' } })
    expect(doc.composants[0]!.broches).toHaveLength(14)
  })
})

describe('modifications', () => {
  const deux = () => {
    let doc = schemaVide('electrique')
    doc = ajouterComposant(doc, creerComposant(doc, 'bobine-contacteur', 0, 0))
    doc = ajouterComposant(doc, creerComposant(doc, 'contact-no', 100, 0))
    doc = ajouterComposant(doc, creerComposant(doc, 'bobine-contacteur', 200, 0))
    return doc
  }
  it('numérote les repères et fait suivre un contact à sa bobine', () => {
    const [a, contact, b] = deux().composants
    expect([a!.repere, b!.repere]).toEqual(['-K1', '-K2'])
    expect(contact!.repere).toBe('-K1')
  })
  it('aimante sur la grille', () => {
    const c = creerComposant(schemaVide('electrique'), 'fusible', 13, 27)
    expect([c.x, c.y]).toEqual([10, 30])
  })
  it('ne relie pas deux fois les mêmes bornes, ni une borne à elle-même', () => {
    let doc = deux()
    const [a, , b] = doc.composants
    const de = { composant: a!.id, broche: 'A2' }
    const vers = { composant: b!.id, broche: 'A1' }
    doc = relier(doc, de, vers)
    doc = relier(doc, vers, de)
    doc = relier(doc, de, de)
    expect(doc.liaisons).toHaveLength(1)
    expect(doc.liaisons[0]!.nature).toBe('fil')
  })
  it('supprimer un composant retire ses liaisons', () => {
    let doc = deux()
    const [a, , b] = doc.composants
    doc = relier(doc, { composant: a!.id, broche: 'A2' }, { composant: b!.id, broche: 'A1' })
    expect(supprimer(doc, a!.id).liaisons).toEqual([])
  })
  it('tourner quatre fois ramène au point de départ', () => {
    let doc = deux()
    const id = doc.composants[0]!.id
    for (let i = 0; i < 4; i++) doc = tourner(doc, id)
    expect(doc.composants[0]!.rotation).toBe(0)
  })
  it('changer une propriété qui retire des bornes retire les liaisons concernées', () => {
    let doc = schemaVide('electronique')
    doc = ajouterComposant(doc, creerComposant(doc, 'connecteur', 0, 0))
    doc = ajouterComposant(doc, creerComposant(doc, 'resistance', 100, 0))
    const [j, r] = doc.composants
    doc = modifierComposant(doc, j!.id, { proprietes: { ...j!.proprietes, points: '4' } })
    doc = relier(doc, { composant: j!.id, broche: '4' }, { composant: r!.id, broche: '1' })
    expect(doc.liaisons).toHaveLength(1)
    doc = modifierComposant(doc, j!.id, { proprietes: { ...j!.proprietes, points: '2' } })
    expect(doc.liaisons).toHaveLength(0)
  })
})

describe('annuler / rétablir', () => {
  it('revient en arrière puis en avant', () => {
    let h = debuter(1)
    h = appliquer(h, 2)
    h = appliquer(h, 3)
    h = annuler(h)
    expect(h.present).toBe(2)
    h = retablir(h)
    expect(h.present).toBe(3)
    expect(annuler(annuler(annuler(h))).present).toBe(1)
  })
  it('une nouvelle modification efface ce qu’on pouvait rétablir', () => {
    let h = appliquer(appliquer(debuter(1), 2), 3)
    h = appliquer(annuler(h), 9)
    expect(h.futur).toEqual([])
  })
})

describe('exemples intégrés', () => {
  it('sont tous valides et reliés', () => {
    expect(exemples).toHaveLength(11)
    for (const creer of [etoileTriangle, commandeAutomate, presse, alimentation]) {
      const { doc } = creer()
      expect(() => lireSchemaDoc(doc)).not.toThrow()
      expect(doc.liaisons.length).toBeGreaterThan(5)
      // Aucun composant isolé.
      const relies = new Set(doc.liaisons.flatMap((l) => [l.de.composant, l.vers.composant]))
      expect(doc.composants.filter((c) => !relies.has(c.id)).map((c) => c.repere)).toEqual([])
    }
  })
})

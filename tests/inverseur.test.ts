import { describe, expect, it } from 'vitest'
import { inverseur } from '../src/exemples/inverseur.ts'
import { etoileTriangle } from '../src/exemples/etoileTriangle.ts'
import { deplacer, tourner } from '../src/model/operations.ts'
import { lireSchemaDoc, schemaVide } from '../src/model/schemaDoc.ts'
import { derivation } from '../src/model/traces.ts'
import { changer, creerSim, type Sim } from '../src/simulation/index.ts'
import { cartes, commandes, etatGeneral } from '../src/simulation/tableau.ts'

const doc = inverseur().doc
const id = (type: string, repere: string) => doc.composants.find((c) => c.type === type && c.repere === repere)!.id
const moteur = (s: Sim) => s.composants[id('moteur', '-M3')]!
const regler = (s: Sim, type: string, repere: string, etat: string) => changer(s, doc, id(type, repere), etat)
const appui = (s: Sim, repere: string, type = 'bp-no') => regler(regler(s, type, repere, 'appuye'), type, repere, 'repos')

describe('inverseur de sens KM1 / KM2', () => {
  it('au repos : moteur arrêté, voyant de présence tension allumé, aucune alerte', () => {
    const s = creerSim(doc)
    expect(moteur(s).actif).toBe(false)
    expect(s.composants[id('voyant', '-H2')]!.actif).toBe(true)
    expect(s.alertes).toEqual([])
    expect(etatGeneral(doc, s)).toEqual({ texte: 'À l’arrêt', ton: 'repos' })
  })
  it('S3 : sens horaire avec auto-maintien ; S4 reste sans effet à cause du verrouillage', () => {
    let s = appui(creerSim(doc), '-S3')
    expect(moteur(s).sens).toBe('horaire')
    expect(etatGeneral(doc, s).texte).toContain('sens horaire')
    s = appui(s, '-S4')
    expect(moteur(s).sens).toBe('horaire')
    expect(s.composants[id('bobine-contacteur', '-KM2')]!.actif).toBe(false)
    expect(s.alertes).toEqual([])
  })
  it('arrêt puis S4 : sens inverse', () => {
    const s = appui(appui(appui(creerSim(doc), '-S3'), '-S2', 'bp-nf'), '-S4')
    expect(moteur(s).sens).toBe('inverse')
  })
  it('arrêt d’urgence : tout s’arrête et la marche reste impossible tant qu’il est enfoncé', () => {
    let s = regler(appui(creerSim(doc), '-S3'), 'arret-urgence', '-S1', 'enfonce')
    expect(moteur(s).actif).toBe(false)
    expect(etatGeneral(doc, s).ton).toBe('defaut')
    s = appui(s, '-S3')
    expect(moteur(s).actif).toBe(false)
  })
  it('défaut thermique : moteur coupé, H1 allumé', () => {
    const s = regler(appui(creerSim(doc), '-S4'), 'relais-thermique', '-F1', 'declenche')
    expect(moteur(s).actif).toBe(false)
    expect(s.composants[id('voyant', '-H1')]!.actif).toBe(true)
    expect(etatGeneral(doc, s).texte).toBe('Défaut thermique -F1')
  })
  it('Q1 ouvert : puissance et commande hors tension', () => {
    const s = regler(appui(creerSim(doc), '-S3'), 'sectionneur', '-Q1', 'ouvert')
    expect(moteur(s).actif).toBe(false)
    expect(s.composants[id('voyant', '-H2')]!.actif).toBe(false)
  })
  it('les trois phases gardent leur couleur jusqu’au sectionneur', () => {
    const s = creerSim(doc)
    const reseau = id('reseau', '-W1')
    const phases = doc.liaisons.filter((l) => l.de.composant === reseau).map((l) => s.liaisons[l.id]!.phase)
    expect([...new Set(phases)].sort()).toEqual([1, 2, 3])
  })
  it('pupitre : un bouton par appareil, sans aucun bouton pour désactiver le verrouillage', () => {
    const liste = commandes(doc, creerSim(doc))
    expect(liste.map((c) => c.repere).sort()).toEqual(['-F1', '-Q1', '-S1', '-S2', '-S3', '-S4'])
    expect(liste.filter((c) => c.maintenu).map((c) => c.repere).sort()).toEqual(['-S2', '-S3', '-S4'])
    expect(liste.map((c) => c.libelle).join()).not.toMatch(/verrou/i)
  })
  it('les cartes d’état suivent la simulation', () => {
    const s = appui(creerSim(doc), '-S3')
    const c = Object.fromEntries(cartes(doc, s).map((x) => [x.repere, x.texte]))
    expect(c['-KM1']).toBe('Enclenché')
    expect(c['-KM2']).toBe('Au repos')
    expect(c['-M3']).toBe('sens horaire')
  })
  it('l’étoile-triangle a aussi son pupitre', () => {
    const e = etoileTriangle().doc
    expect(commandes(e, creerSim(e)).map((c) => c.repere)).toContain('-S3')
  })
})

describe('tracé des fils', () => {
  it('un schéma en version 2 est repris tel quel en version 3', () => {
    expect(lireSchemaDoc({ ...schemaVide('electrique'), version: 2 }).version).toBe(3)
  })
  it('le tracé se relit, et disparaît des fils d’un composant déplacé ou tourné', () => {
    const relu = lireSchemaDoc(JSON.parse(JSON.stringify(doc)))
    expect(relu.liaisons.filter((l) => l.trace).length).toBeGreaterThan(20)
    const terre = doc.composants.find((c) => c.type === 'terre')!
    for (const change of [deplacer(doc, new Map([[terre.id, { x: 400, y: 900 }]])), tourner(doc, terre.id)]) {
      const touches = change.liaisons.filter((l) => l.vers.composant === terre.id)
      expect(touches.every((l) => !l.trace)).toBe(true)
      expect(change.liaisons.filter((l) => l.trace).length).toBe(doc.liaisons.filter((l) => l.trace).length - 1)
    }
  })
  it('un rond là où deux fils partis du même point se séparent', () => {
    expect(derivation([[0, 0], [0, 100]], [[0, 0], [0, 40], [50, 40]])).toEqual([0, 40])
    expect(derivation([[0, 0], [0, 100]], [[0, 0], [50, 0]])).toBeNull()
    expect(derivation([[0, 0], [0, 100]], [[5, 0], [5, 40]])).toBeNull()
  })
})

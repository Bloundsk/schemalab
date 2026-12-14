import { planche as etoile } from '../src/planches/etoileTriangle.ts'
import { describe, expect, it } from 'vitest'
import { demarrageDirect } from '../src/exemples/demarrageDirect.ts'
import { inverseur as exempleInverseur } from '../src/exemples/inverseur.ts'
import { etoileTriangle } from '../src/exemples/etoileTriangle.ts'
import { deplacer, supprimer } from '../src/model/operations.ts'
import { direct, inverseur } from '../src/planches/donnees.ts'
import { plancheDe } from '../src/planches/index.ts'
import { actionner, etatInitial, evaluer, lire, pastille, stabiliser, type Etat } from '../src/planches/moteur.ts'
import type { Planche } from '../src/planches/types.ts'
import { changer, creerSim } from '../src/simulation/index.ts'

function pupitre(p: Planche) {
  let etat: Etat = stabiliser(p, etatInitial(p))
  const journal: string[] = []
  const regler = (id: string, v: boolean) => {
    const r = actionner(p, etat, p.inputs.find((i) => i.id === id)!, v)
    etat = r.etat
    journal.push(...r.lignes.map((l) => l.texte))
  }
  return { regler, appui: (id: string) => { regler(id, true); regler(id, false) }, etat: () => etat, journal, moteur: () => lire(p, etat).moteurs.M3 }
}

/** La planche faite à la main d'un schéma, s'il en a une. */
const faite = (d: Parameters<typeof plancheDe>[0]) => { const r = plancheDe(d); return r ? r.planche : null }

describe('dessins faits à la main', () => {
  it('ne s’affichent que pour le schéma exact : modifié, l’écran normal reprend', () => {
    const doc = exempleInverseur().doc
    expect(faite(doc)).toBe(inverseur)
    expect(faite(demarrageDirect().doc)).toBe(direct)
    expect(faite(etoileTriangle().doc)).toBe(etoile)
    const appareil = doc.composants[3]!
    expect(faite(deplacer(doc, new Map([[appareil.id, { x: 900, y: 900 }]])))).toBe(inverseur)
    expect(plancheDe(supprimer(doc, appareil.id))).toBeNull()
  })

  it('conditions', () => {
    expect(evaluer('!KM2 || !LOCK', { KM2: true, LOCK: true })).toBe(false)
    expect(evaluer('KM1 && (S3 || !S4)', { KM1: true })).toBe(true)
  })

  it('inverseur : deux sens, verrouillage, et le verrouillage ne se désactive pas', () => {
    const t = pupitre(inverseur)
    t.regler('LOCK', false)
    expect(t.etat().LOCK).toBe(true)
    t.appui('S3')
    expect(t.moteur()).toBe('fwd')
    t.appui('S4')
    expect(t.moteur()).toBe('fwd')
    expect(lire(inverseur, t.etat()).courtCircuit).toEqual([])
    t.appui('S2')
    t.appui('S4')
    expect(t.moteur()).toBe('rev')
  })

  it('inverseur : S1 reste enfoncé, F1 allume H1', () => {
    const t = pupitre(inverseur)
    t.appui('S3')
    t.regler('S1', true)
    expect(t.moteur()).toBe('stop')
    expect(pastille(inverseur, t.etat(), lire(inverseur, t.etat())).texte).toBe('Arrêt S1 enfoncé')
    t.appui('S3')
    expect(t.moteur()).toBe('stop')
    t.regler('S1', false)
    t.regler('F1', true)
    expect(t.etat().H1).toBe(true)
  })

  it('le dessin et la simulation de l’appli donnent le même résultat', () => {
    const doc = exempleInverseur().doc
    const id = (type: string, repere: string) => doc.composants.find((c) => c.type === type && c.repere === repere)!.id
    let sim = creerSim(doc)
    const t = pupitre(inverseur)
    for (const [type, repere, bouton] of [['bp-no', '-S3', 'S3'], ['bp-no', '-S4', 'S4'], ['bp-nf', '-S2', 'S2'], ['bp-no', '-S4', 'S4']] as const) {
      sim = changer(changer(sim, doc, id(type, repere), 'appuye'), doc, id(type, repere), 'repos')
      t.appui(bouton)
      for (const k of ['KM1', 'KM2']) expect(!!sim.composants[id('bobine-contacteur', `-${k}`)]!.actif).toBe(!!t.etat()[k])
    }
    expect(sim.composants[id('moteur', '-M3')]!.sens).toBe('inverse')
    expect(t.moteur()).toBe('rev')
  })

  it('démarrage direct : auto-maintien, puis arrêt', () => {
    const t = pupitre(direct)
    t.appui('S2')
    expect(t.moteur()).toBe('fwd')
    t.appui('S1')
    expect(t.moteur()).toBe('stop')
    expect(t.journal).toContain('KM1 déclenché.')
  })
})

describe('étoile-triangle', () => {
  it('démarre en étoile, passe en triangle après la temporisation, et l’urgence coupe tout', () => {
    const t = pupitre(etoile)
    const lu = () => lire(etoile, t.etat())
    t.appui('S3')
    expect([t.etat().K1, t.etat().K2, t.etat().K3, lu().texteMoteur(etoile.motors[0]!)]).toEqual([true, true, false, 'EN MARCHE — ÉTOILE'])
    const apres = stabiliser(etoile, { ...t.etat(), K4T: true })
    expect([apres.K1, apres.K2, apres.K3, lire(etoile, apres).texteMoteur(etoile.motors[0]!)]).toEqual([true, false, true, 'EN MARCHE — TRIANGLE'])
    expect(lire(etoile, apres).courtCircuit).toEqual([])
    t.regler('S1', true)
    expect([t.etat().K1, t.etat().K2, t.etat().K3, stabiliser(etoile, { ...apres, S1: true }).K4T, lu().moteurs.M1]).toEqual([false, false, false, false, 'stop'])
  })
})

describe('démarrage direct corrigé', () => {
  it('rien ne redémarre sans appuyer sur S2, et H2 ne s’allume que moteur en marche', () => {
    for (const [arret, retour] of [['Q1', 'Q1'], ['F1', 'F1'], ['S0', 'S0'], ['S1', 'S1']] as const) {
      const t = pupitre(direct)
      expect(!!t.etat().H2).toBe(false)
      t.appui('S2')
      expect([t.etat().KM1, t.etat().H2]).toEqual([true, true])
      t.regler(arret, arret !== 'Q1')
      expect([!!t.etat().KM1, !!t.etat().H2, t.moteur()], arret).toEqual([false, false, 'stop'])
      t.regler(retour, retour === 'Q1')
      expect([!!t.etat().KM1, t.moteur()], arret).toEqual([false, 'stop'])
    }
  })
})

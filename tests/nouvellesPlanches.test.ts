// Contrôle de l'alimentation 24 V, de la commande avec automate et de la presse : toutes les manœuvres.
import { describe, expect, it } from 'vitest'
import { alimentation } from '../src/exemples/alimentation.ts'
import { commandeAutomate } from '../src/exemples/commandeAutomate.ts'
import { presse } from '../src/exemples/presse.ts'
import { planche as alim } from '../src/planches/alimentation.ts'
import { planche as automate } from '../src/planches/automate.ts'
import { presseHydro } from '../src/planches/hydro/donnees.ts'
import { avancer, calculer, etatInitial as initialH, type Calcul, type EtatH } from '../src/planches/hydro/moteur.ts'
import { plancheDe } from '../src/planches/index.ts'
import { actionner, cartes, etatInitial, lire, pastille, stabiliser, type Etat } from '../src/planches/moteur.ts'
import type { Planche } from '../src/planches/types.ts'

function explorer(p: Planche, gestes: string[], visiter: (e: Etat, avant: Etat, g: string, chemin: string) => void) {
  const faire = (e: Etat, g: string): Etat => {
    if (g === '3 s') return e.DEF ? stabiliser(p, { ...e, TDEF: true }) : e
    const entree = p.inputs.find((i) => i.id === g)!
    if (entree.kind === 'hold' && !entree.verrouille) return actionner(p, actionner(p, e, entree, true).etat, entree, false).etat
    return actionner(p, e, entree, !e[g]).etat
  }
  const cle = (e: Etat) => Object.keys(e).filter((k) => e[k]).sort().join()
  const depart = stabiliser(p, etatInitial(p))
  const vus = new Set([cle(depart)])
  const file = [{ etat: depart, chemin: '' }]
  for (let i = 0; i < file.length; i++) {
    const { etat, chemin } = file[i]!
    for (const g of gestes) {
      const apres = faire(etat, g)
      expect(lire(p, apres).courtCircuit, `${chemin} ${g}`).toEqual([])
      visiter(apres, etat, g, `${chemin} ${g}`)
      if (!vus.has(cle(apres))) { vus.add(cle(apres)); file.push({ etat: apres, chemin: `${chemin} ${g}` }) }
    }
  }
  return vus.size
}

describe('alimentation 24 V', () => {
  it('est affichée en planche', () => expect(plancheDe(alimentation().doc)?.planche).toBe(alim))

  it('24 V seulement si J1 alimenté, fusible bon et polarité à l’endroit', () => {
    explorer(alim, ['J1', 'GRILLE', 'INV'], (e, _a, _g, chemin) => {
      const attendu = !!e.J1 && !e.GRILLE && !e.INV
      expect([!!e.U1, !!e.D2], chemin).toEqual([attendu, attendu])
      expect(pastille(alim, e, lire(alim, e)).texte === '24 V présent', chemin).toBe(attendu)
      expect(cartes(alim, e, lire(alim, e))).toHaveLength(4)
    })
  })
})

describe('commande avec automate', () => {
  it('est affichée en planche', () => expect(plancheDe(commandeAutomate().doc)?.planche).toBe(automate))

  it('arrêts prioritaires, aucun redémarrage sans S3, voyants cohérents', () => {
    const n = explorer(automate, ['S1', 'S2', 'S3', 'B1', '3 s'], (e, avant, g, chemin) => {
      if (e.S1 || g === 'S2') expect([e.K2, e.P1, e.P2], chemin).toEqual([false, false, false])
      if (!avant.K2 && g !== 'S3') expect(e.K2, chemin).toBeFalsy()
      expect(e.P1, chemin).toBe(e.K2)
      if (e.P2) expect([e.K2, !e.B1], chemin).toEqual([true, true])
    })
    expect(n).toBeGreaterThanOrEqual(6)
  })

  it('marche, puis défaut après 3 s sans pièce, qui disparaît avec la pièce', () => {
    const entree = (id: string) => automate.inputs.find((i) => i.id === id)!
    let e = stabiliser(automate, etatInitial(automate))
    e = actionner(automate, e, entree('S3'), true).etat
    e = actionner(automate, e, entree('S3'), false).etat
    expect([e.K2, e.P1, e.P2, e.DEF]).toEqual([true, true, false, true])
    e = stabiliser(automate, { ...e, TDEF: true })
    expect(e.P2).toBe(true)
    e = actionner(automate, e, entree('B1'), true).etat
    expect([e.K2, e.P2]).toEqual([true, false])
  })
})

/** Un pupitre de presse : on manœuvre, puis on laisse le temps passer. */
function pupitrePresse() {
  const piege: Record<number, number> = {}
  let etat: EtatH = initialH(presseHydro)
  let c: Calcul = calculer(presseHydro, etat, piege)
  const attendre = (s: number) => {
    for (let t = 0; t < s; t += 0.05) {
      etat = avancer(presseHydro, etat, c, 0.05)
      c = calculer(presseHydro, etat, piege)
    }
  }
  const regler = (id: string, v: boolean | number, s = 8) => {
    etat = { ...etat, [id]: v }
    c = calculer(presseHydro, etat, piege)
    attendre(s)
  }
  const manometre = () => Math.round(c.pression[c.net('P')]!)
  return { regler, attendre, manometre, etat: () => etat, calcul: () => c, tige: () => Math.round(etat.pos_MM1 as number), accu: () => Math.round(etat.acc_CM2 as number) }
}

describe('presse hydraulique', () => {
  it('est affichée en planche', () => expect(plancheDe(presse().doc)?.planche).toBe(presseHydro))

  it('presse, remonte, et l’accumulateur reste chargé pompe arrêtée jusqu’à l’ouverture de QM2', () => {
    const t = pupitrePresse()
    t.regler('POMPE', true)
    expect([t.manometre(), t.accu(), t.tige()]).toEqual([180, 180, 0])
    t.regler('Y1', true)
    expect(t.tige()).toBe(300)
    t.regler('Y1', false)
    t.regler('Y2', true)
    expect(t.tige()).toBe(0)
    t.regler('Y2', false)
    t.regler('POMPE', false)
    expect([t.manometre(), t.accu()]).toEqual([180, 180])
    expect(t.calcul().alertes.some((a) => a.texte.includes('TOUJOURS sous pression'))).toBe(true)
    t.regler('DECH', true)
    expect([t.manometre(), t.accu()]).toEqual([0, 0])
    expect(t.calcul().alertes.some((a) => a.texte.includes('TOUJOURS'))).toBe(false)
    t.regler('Y1', true)
    expect(t.tige()).toBe(0)
  })

  it('pompe arrêtée, l’accumulateur chargé fait encore sortir le vérin, sur une partie de la course', () => {
    const t = pupitrePresse()
    t.regler('POMPE', true)
    t.regler('POMPE', false)
    t.regler('Y1', true)
    expect(t.tige()).toBeGreaterThan(50)
    expect(t.tige()).toBeLessThan(300)
    expect(t.accu()).toBeLessThan(120)
  })

  it('robinet ouvert pompe en marche : aucune pression', () => {
    const t = pupitrePresse()
    t.regler('DECH', true)
    t.regler('POMPE', true)
    t.regler('Y1', true)
    expect(t.manometre()).toBeLessThanOrEqual(2)
    expect(t.tige()).toBe(0)
  })

  it('effort trop grand : la tige ne bouge pas et le limiteur renvoie le débit', () => {
    const t = pupitrePresse()
    t.regler('CHG', 100000)
    t.regler('POMPE', true)
    t.regler('Y1', true)
    expect(t.tige()).toBe(0)
    expect(t.calcul().limiteurs.RM1).toBeGreaterThan(19)
  })

  it('suite de manœuvres au hasard : jamais au-dessus du tarage, jamais de pression après vidange', () => {
    let graine = 7
    const hasard = (n: number) => (graine = (graine * 48271) % 2147483647) % n
    const t = pupitrePresse()
    const commandes = ['POMPE', 'Y1', 'Y2', 'DECH']
    for (let i = 0; i < 400; i++) {
      const id = commandes[hasard(4)]!
      t.regler(id, !t.etat()[id], 0.3 + hasard(20) / 10)
      expect(t.manometre()).toBeLessThanOrEqual(180)
      expect(t.accu()).toBeLessThanOrEqual(180)
      expect(t.tige()).toBeGreaterThanOrEqual(0)
      expect(t.tige()).toBeLessThanOrEqual(300)
      if (t.etat().DECH && !t.etat().POMPE) { t.attendre(5); expect([t.manometre(), t.accu()]).toEqual([0, 0]) }
    }
  })
})

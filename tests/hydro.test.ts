import { describe, expect, it } from 'vitest'
import { moteurHydraulique, verinHydraulique } from '../src/exemples/hydrauliques.ts'
import { modifierComposant } from '../src/model/operations.ts'
import { plancheDe } from '../src/planches/index.ts'
import { moteurHydro, verin } from '../src/planches/hydro/donnees.ts'
import { evenements } from '../src/planches/hydro/evenements.ts'
import { avancer, calculer, etatInitial, traits, type Calcul, type EtatH } from '../src/planches/hydro/moteur.ts'
import type { PlancheHydro } from '../src/planches/hydro/types.ts'

function banc(p: PlancheHydro) {
  const piege: Record<number, number> = {}
  let etat: EtatH = etatInitial(p)
  let c: Calcul = calculer(p, etat, piege)
  const journal: string[] = []
  const noter = (nouvel: EtatH) => {
    const suite = calculer(p, nouvel, piege)
    journal.push(...evenements(p, { etat, c }, { etat: nouvel, c: suite }).map((l) => l.texte))
    etat = nouvel
    c = suite
  }
  return {
    regler: (id: string, v: boolean | number) => noter({ ...etat, [id]: v }),
    attendre: (secondes: number) => { for (let t = 0; t < secondes; t += 0.1) noter(avancer(p, etat, c, 0.1)) },
    etat: () => etat,
    calcul: () => c,
    pression: (net: string) => Math.round(c.pression[c.net(net)]!),
    journal,
  }
}

const faite = (d: Parameters<typeof plancheDe>[0]) => { const r = plancheDe(d); return r && r.sorte !== 'auto' ? r.planche : null }

describe('circuits hydrauliques', () => {
  it('chaque dessin s’affiche pour son exemple, et plus quand le distributeur change', () => {
    expect(faite(verinHydraulique().doc)).toBe(verin)
    const doc = moteurHydraulique().doc
    expect(faite(doc)).toBe(moteurHydro)
    const d = doc.composants.find((x) => x.repere === '-D1')!
    expect(plancheDe(modifierComposant(doc, d.id, { proprietes: { ...d.proprietes, centre: 'fermé' } }))).toBeNull()
  })

  it('vérin : au repos la pompe passe par le limiteur ; Y1 fait sortir la tige jusqu’en butée', () => {
    const b = banc(verin)
    b.regler('POMPE', true)
    expect(b.calcul().statut).toBe('relief')
    expect(b.pression('P')).toBe(120)
    b.regler('Y1', true)
    expect(b.calcul().statut).toBe('move')
    expect(b.pression('A')).toBe(36)
    b.attendre(10)
    expect(b.etat().pos_V1).toBe(400)
    expect(b.journal).toContain('Vérin double effet : tige sortie en butée.')
    expect(b.calcul().statut).toBe('relief')
  })

  it('vérin : charge trop lourde, rien ne bouge ; étrangleur fermé, pas de débit', () => {
    const b = banc(verin)
    b.regler('POMPE', true)
    b.regler('CHG', 60000)
    b.regler('REG', 40)
    b.regler('Y1', true)
    b.attendre(1)
    expect(b.etat().pos_V1).toBe(0)
    expect(b.calcul().alertes.some((a) => a.texte.startsWith('Charge trop lourde'))).toBe(true)
    b.regler('REG', 250)
    b.regler('OUV', 0)
    b.attendre(1)
    expect(b.etat().pos_V1).toBe(0)
  })

  it('moteur : centre ouvert au repos, puis 750 tr/min dans les deux sens', () => {
    const b = banc(moteurHydro)
    b.regler('POMPE', true)
    expect(b.calcul().statut).toBe('idle')
    expect(b.pression('P')).toBe(2)
    b.regler('Y1', true)
    expect(Math.round(b.calcul().regime.M1!)).toBe(750)
    b.regler('Y1', false)
    b.regler('Y2', true)
    expect(Math.round(b.calcul().regime.M1!)).toBe(-750)
  })

  it('les tuyauteries coulent seulement quand il y a du débit, jamais vers les manomètres', () => {
    const b = banc(verin)
    expect(traits(verin, b.calcul(), true).some((t) => t.coule)).toBe(false)
    b.regler('POMPE', true)
    const t = traits(verin, b.calcul(), true)
    expect(t.some((x) => x.coule)).toBe(true)
    verin.wires.forEach((w, i) => { if (w.pts.some(([x, y]) => x === 60 && y === 334)) expect(t[i]!.coule).toBe(false) })
    expect(traits(verin, b.calcul(), false).some((x) => x.coule)).toBe(false)
  })
})

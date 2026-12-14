// Le dessin automatique ne doit jamais mentir : sur des schémas tirés au hasard, ses bobines et ses voyants
// doivent faire exactement ce que fait la simulation du schéma ; au moindre doute, il ne dessine rien.
import { describe, expect, it } from 'vitest'
import { demarrageDirect } from '../src/exemples/demarrageDirect.ts'
import { exemples } from '../src/exemples/index.ts'
import { plan } from '../src/exemples/plan.ts'
import type { Composant } from '../src/model/schemaDoc.ts'
import { plancheAuto } from '../src/planches/auto.ts'
import { actionner, etatInitial, lire, stabiliser, type Etat } from '../src/planches/moteur.ts'
import { changer, creerSim } from '../src/simulation/index.ts'

let graine = 1
const hasard = (n: number) => (graine = (graine * 48271) % 2147483647) % n

const BORNES: Record<string, [string, string]> = {
  'bp-no': ['13', '14'], 'bp-nf': ['11', '12'], 'arret-urgence': ['11', '12'], 'contact-no': ['13', '14'], 'contact-nf': ['21', '22'],
  'bobine-contacteur': ['A1', 'A2'], voyant: ['X1', 'X2'], fusible: ['1', '2'],
}
type Bout = [Composant, string]

/** Une commande au hasard : quelques échelons, chacun fait de contacts en série et en parallèle puis d'une charge. */
function tirage() {
  const p = plan('electrique')
  const w = p.pose('reseau', 0, 0, { repere: '-W1' })
  let numero = 0
  let y = 0
  const pose = (type: string, repere: string) => p.pose(type, 200, (y += 80), { repere })
  const relie = (departs: Bout[], c: Composant) => { for (const [a, b] of departs) p.relie(a, b, c, BORNES[c.type]![0]) }
  const bobines = 1 + hasard(3)
  /** Ajoute un montage de contacts après « departs » et renvoie ses sorties. */
  const montage = (departs: Bout[], rang: number, profondeur: number): Bout[] => {
    const choix = profondeur > 2 ? 0 : hasard(4)
    if (choix === 1) return montage(montage(departs, rang, profondeur + 1), rang, profondeur + 1)
    if (choix === 2) return [...montage(departs, rang, profondeur + 1), ...montage(departs, rang, profondeur + 1)]
    const sorte = hasard(5)
    // Un échelon ne regarde que les bobines précédentes (ou la sienne, en auto-maintien) : sinon le montage peut « battre » sans fin.
    const c = sorte === 0 ? pose('bp-no', `-S${++numero}`) : sorte === 1 ? pose('bp-nf', `-S${++numero}`)
      : sorte === 2 ? pose('arret-urgence', `-S${++numero}`)
      : sorte === 3 && rang > 0 ? pose('contact-nf', `-K${1 + hasard(rang)}`) : pose('contact-no', `-K${1 + hasard(rang + 1)}`)
    relie(departs, c)
    return [[c, BORNES[c.type]![1]]]
  }
  for (let rang = 0; rang < bobines; rang++) {
    const sorties = montage([[w, 'L1']] as Bout[], rang, 0)
    const k = pose('bobine-contacteur', `-K${rang + 1}`)
    for (const [a, b] of sorties) p.relie(a, b, k, 'A1')
    p.relie(w, 'N', k, 'A2')
    if (hasard(2)) {
      const h = pose('voyant', `-H${rang + 1}`)
      p.relie(k, 'A1', h, 'X1')
      p.relie(w, 'N', h, 'X2')
    }
  }
  return p.projet('essai', 'essai').doc
}

describe('dessin automatique', () => {
  it('donne la même chose que la simulation du schéma, sur 400 commandes au hasard', () => {
    let dessines = 0
    for (let essai = 0; essai < 400; essai++) {
      graine = essai + 1
      const doc = tirage()
      const planche = plancheAuto(doc)
      if (!planche) continue
      dessines++
      let e: Etat = stabiliser(planche, etatInitial(planche))
      let sim = creerSim(doc)
      for (let geste = 0; geste < 12; geste++) {
        const boutons = planche.inputs
        if (!boutons.length) break
        const b = boutons[hasard(boutons.length)]!
        const c = doc.composants.find((x) => x.repere === `-${b.id}`)!
        const actif = !e[b.id]
        e = actionner(planche, e, b, actif).etat
        sim = changer(sim, doc, c.id, actif ? (c.type === 'arret-urgence' ? 'enfonce' : 'appuye') : 'repos')
        const attendu = planche.loads.map((l) => {
          const type = l.draw?.kind === 'coil' ? 'bobine-contacteur' : 'voyant'
          const x = doc.composants.find((q) => q.type === type && q.repere === `-${l.id}`)!
          return type === 'voyant' ? !!sim.composants[x.id]?.actif : !!sim.excites[x.id]
        })
        expect(planche.loads.map((l) => !!e[l.id]), `essai ${essai}, geste ${geste}`).toEqual(attendu)
      }
      expect(lire(planche, e).courtCircuit).toEqual([])
    }
    expect(dessines).toBeGreaterThan(250)
  })

  it('un moteur à un sens est dessiné, et tourne quand la simulation tourne', () => {
    const planche = plancheAuto(demarrageDirect().doc)!
    let e = stabiliser(planche, etatInitial(planche))
    const appui = (id: string) => {
      const b = planche.inputs.find((i) => i.id === id)!
      e = actionner(planche, actionner(planche, e, b, true).etat, b, false).etat
    }
    appui('S2')
    expect(lire(planche, e).moteurs.M3).toBe('fwd')
    appui('S1')
    expect(lire(planche, e).moteurs.M3).toBe('stop')
  })

  it('les autres exemples ne sont pas dessinés au hasard : ils gardent leur dessin fait à la main', () => {
    for (const x of exemples) {
      if (x.nom.startsWith('Démarrage direct')) continue
      expect(plancheAuto(x.creer().doc), x.nom).toBeNull()
    }
  })

  it('au moindre doute, pas de dessin', () => {
    const base = () => {
      const p = plan('electrique')
      const w = p.pose('reseau', 0, 0, { repere: '-W1' })
      const s = p.pose('bp-no', 0, 100, { repere: '-S1' })
      const k = p.pose('bobine-contacteur', 0, 200, { repere: '-K1' })
      p.relie(w, 'L1', s, '13')
      p.relie(s, '14', k, 'A1')
      p.relie(w, 'N', k, 'A2')
      return { p, w, s, k }
    }
    const doc = () => base().p.projet('x', 'x').doc
    expect(plancheAuto(doc())).not.toBeNull()

    const enLAir = base()
    enLAir.p.pose('voyant', 0, 300, { repere: '-H1' })
    expect(plancheAuto(enLAir.p.projet('x', 'x').doc), 'appareil non raccordé').toBeNull()

    const doublon = base()
    const k2 = doublon.p.pose('bobine-contacteur', 100, 200, { repere: '-K1' })
    doublon.p.relie(doublon.s, '14', k2, 'A1')
    doublon.p.relie(doublon.w, 'N', k2, 'A2')
    expect(plancheAuto(doublon.p.projet('x', 'x').doc), 'deux bobines de même repère').toBeNull()

    const inconnu = base()
    const aux = inconnu.p.pose('contact-no', 100, 100, { repere: '-K9' })
    inconnu.p.relie(inconnu.w, 'L1', aux, '13')
    inconnu.p.relie(aux, '14', inconnu.k, 'A1')
    expect(plancheAuto(inconnu.p.projet('x', 'x').doc), 'contact sans bobine').toBeNull()

    const direct = demarrageDirect().doc
    const bobine = direct.composants.find((c) => c.type === 'bobine-contacteur')!
    const q1 = direct.composants.find((c) => c.type === 'sectionneur')!
    // La commande reprise en aval du sectionneur : ce dessin ne sait pas le montrer.
    const s0 = direct.composants.find((c) => c.type === 'arret-urgence')!
    const repris = { ...direct, liaisons: [...direct.liaisons, { ...direct.liaisons[0]!, id: 'x', de: { composant: q1.id, broche: '2' }, vers: { composant: s0.id, broche: '11' } }] }
    expect(bobine).toBeTruthy()
    expect(plancheAuto(repris), 'commande prise sur la puissance').toBeNull()
  })
})

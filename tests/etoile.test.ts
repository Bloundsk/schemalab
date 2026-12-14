// Contrôle de l'étoile-triangle : toutes les manœuvres possibles, sur la planche ET sur la simulation du schéma.
import { describe, expect, it } from 'vitest'
import { etoileTriangle } from '../src/exemples/etoileTriangle.ts'
import { planche } from '../src/planches/etoileTriangle.ts'
import { actionner, etatInitial, lire, stabiliser, type Etat } from '../src/planches/moteur.ts'
import { avancer, changer, creerSim, type Sim } from '../src/simulation/index.ts'

const doc = etoileTriangle().doc
const composants = (repere: string, type?: string) => doc.composants.filter((c) => c.repere === repere && (!type || c.type === type))

type Geste = 'Q1' | 'Q2' | 'F1' | 'S1' | 'S2' | 'S3' | '8 s'
const GESTES: Geste[] = ['Q1', 'Q2', 'F1', 'S1', 'S2', 'S3', '8 s']
const TYPES: Partial<Record<Geste, [string, string, string]>> = {
  Q1: ['sectionneur', 'ferme', 'ouvert'],
  Q2: ['disjoncteur-moteur', 'ferme', 'ouvert'],
  F1: ['relais-thermique', 'repos', 'declenche'],
  S1: ['arret-urgence', 'repos', 'enfonce'],
}

/** S2 et S3 : un appui puis un relâchement. Les autres changent d'état. */
function surPlanche(e: Etat, g: Geste): Etat {
  if (g === '8 s') return e.K4 ? stabiliser(planche, { ...e, K4T: true }) : e
  const entree = planche.inputs.find((i) => i.id === g)!
  if (g === 'S2' || g === 'S3') return actionner(planche, actionner(planche, e, entree, true).etat, entree, false).etat
  return actionner(planche, e, entree, !e[g]).etat
}

function surSchema(sim: Sim, g: Geste): Sim {
  if (g === '8 s') return avancer(sim, doc, 8000)
  if (g === 'S2' || g === 'S3') {
    const id = composants(`-${g}`)[0]!.id
    return changer(changer(sim, doc, id, 'appuye'), doc, id, 'repos')
  }
  const [type, repos, actif] = TYPES[g]!
  const id = composants(`-${g}`, type)[0]!.id
  return changer(sim, doc, id, sim.commandes[id] === actif ? repos : actif)
}

const bobine = (sim: Sim, repere: string) => !!sim.excites[doc.composants.find((c) => c.repere === repere && c.type.startsWith('bobine'))!.id]

const resume = (e: Etat) => ['K1', 'K2', 'K3', 'K4'].map((k) => (e[k] ? 1 : 0)).join('')
const moteur = (e: Etat) => lire(planche, e).texteMoteur(planche.motors[0]!)

/** Parcourt toutes les situations atteignables depuis le départ. */
function explorer(visiter: (avant: Etat, geste: Geste, apres: Etat, chemin: Geste[]) => void) {
  const depart = stabiliser(planche, etatInitial(planche))
  const cle = (e: Etat) => Object.keys(e).filter((k) => e[k]).sort().join()
  const vus = new Set([cle(depart)])
  const file: { etat: Etat; chemin: Geste[] }[] = [{ etat: depart, chemin: [] }]
  for (let i = 0; i < file.length; i++) {
    const { etat, chemin } = file[i]!
    for (const g of GESTES) {
      const apres = surPlanche(etat, g)
      visiter(etat, g, apres, [...chemin, g])
      if (!vus.has(cle(apres))) {
        vus.add(cle(apres))
        file.push({ etat: apres, chemin: [...chemin, g] })
      }
    }
  }
  return vus.size
}

describe('étoile-triangle : contrôle complet', () => {
  it('aucune manœuvre ne donne de court-circuit, ni étoile et triangle ensemble', () => {
    const n = explorer((_a, _g, e, chemin) => {
      expect(lire(planche, e).courtCircuit, chemin.join(' ')).toEqual([])
      expect(e.K2 && e.K3, chemin.join(' ')).toBeFalsy()
      if (moteur(e).startsWith('EN MARCHE')) expect([e.Q1, e.Q2, e.K1, e.K2 !== e.K3, !e.F1, !e.S1], chemin.join(' ')).toEqual([true, true, true, true, true, true])
    })
    expect(n).toBeGreaterThanOrEqual(16)
  })

  it('tout arrêt coupe le moteur, et rien ne redémarre sans appuyer sur Marche', () => {
    explorer((avant, g, apres, chemin) => {
      const arret = g === 'S2' || (['F1', 'S1'].includes(g) && apres[g]) || (['Q1', 'Q2'].includes(g) && !apres[g])
      if (arret) expect(resume(apres), chemin.join(' ')).toBe('0000')
      if (!avant.K1 && g !== 'S3') expect(apres.K1, chemin.join(' ')).toBeFalsy()
    })
  })

  it('la simulation du schéma (dessin, 3D, dépannage) donne la même chose que la planche', () => {
    explorer((_a, _g, e, chemin) => {
      const sim = chemin.reduce(surSchema, creerSim(doc))
      expect(['-K1', '-K2', '-K3', '-K4'].map((r) => (bobine(sim, r) ? 1 : 0)).join(''), chemin.join(' ')).toBe(resume(e))
      const m = sim.composants[composants('-M1')[0]!.id]
      expect(!!m?.actif, chemin.join(' ')).toBe(moteur(e).startsWith('EN MARCHE'))
      if (m?.actif) expect(moteur(e)).toContain(m.texte!.toUpperCase())
    })
  })

  it('réglages : thermique sur les enroulements à 0,58 × In, protections et mémorisation', () => {
    const [relais] = composants('-F1', 'relais-thermique')
    expect(relais!.proprietes.valeur).toBe('17 A')
    expect(composants('-Q2', 'contact-no')).toHaveLength(1)
    expect(composants('-F3', 'fusible')).toHaveLength(1)
  })
})

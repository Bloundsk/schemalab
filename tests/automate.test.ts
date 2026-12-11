import { describe, expect, it } from 'vitest'
import { analyser } from '../src/automate/expression.ts'
import { cycle, etatInitial, problemes, type EtatProgramme } from '../src/automate/executer.ts'
import { lireSchemaDoc, schemaVide } from '../src/model/schemaDoc.ts'
import { programmeVide, type Programme } from '../src/model/programme.ts'

/** Fait tourner `ms` millisecondes de cycles avec des entrées constantes. */
function tourner(prog: Programme, etat: EtatProgramme, entrees: Record<string, boolean>, ms: number): EtatProgramme {
  let e = etat
  for (let t = 0; t < ms; t += 50) e = cycle(prog, e, entrees, 50)
  return e
}

/** Marche/arrêt avec auto-maintien : Q1 = (I2 OU Q1) ET NON I1, puis temporisation de 2 s qui allume Q2. */
function marcheArret(): Programme {
  const p = programmeVide('ladder', 'crouzet', 3, 2)
  p.reseaux = [
    {
      id: 'r1',
      logique: [
        { id: 'a', t: 'parallele', branches: [[{ id: 'b', t: 'contact', variable: 'I2' }], [{ id: 'c', t: 'contact', variable: 'Q1' }]] },
        { id: 'd', t: 'contact', variable: 'I1' }, // arrêt câblé NF : l'entrée est vraie tant qu'on n'appuie pas
      ],
      sorties: [{ id: 's1', t: 'bobine', variable: 'Q1' }],
    },
    { id: 'r2', logique: [{ id: 'e', t: 'contact', variable: 'Q1' }], sorties: [{ id: 's2', t: 'tempo', variable: 'T1', type: 'TON', delai: 2000 }] },
    { id: 'r3', logique: [{ id: 'f', t: 'contact', variable: 'T1' }], sorties: [{ id: 's3', t: 'bobine', variable: 'Q2' }] },
  ]
  return p
}

describe('Ladder', () => {
  it('auto-maintien : Marche lance, le relâchement ne coupe pas, Arrêt coupe', () => {
    const p = marcheArret()
    let e = etatInitial(p)
    e = tourner(p, e, { I1: true, I2: false }, 100) // I1 = arrêt, câblé NF : à vide il est « vrai »
    expect(e.vars.Q1).toBeFalsy()
    e = tourner(p, e, { I1: true, I2: true }, 100)
    expect(e.vars.Q1).toBe(true)
    e = tourner(p, e, { I1: true, I2: false }, 100)
    expect(e.vars.Q1).toBe(true)
    e = tourner(p, e, { I1: false, I2: false }, 100)
    expect(e.vars.Q1).toBe(false)
  })

  it('la temporisation allume Q2 après 2 s, et repart de zéro si Q1 retombe', () => {
    const p = marcheArret()
    let e = tourner(p, etatInitial(p), { I1: true, I2: true }, 100)
    e = tourner(p, e, { I1: true, I2: false }, 1700)
    expect(e.vars.Q2).toBeFalsy()
    e = tourner(p, e, { I1: true, I2: false }, 400)
    expect(e.vars.Q2).toBe(true)
    e = tourner(p, e, { I1: false, I2: false }, 100)
    expect(e.vars.Q1).toBe(false)
    expect(e.vars.Q2).toBe(false)
    expect(e.tempos.T1).toBe(0)
  })

  it('la trace dit où le courant passe', () => {
    const p = marcheArret()
    const e = tourner(p, etatInitial(p), { I1: true, I2: true }, 50)
    expect(e.trace.elements.b).toBe(true)
    expect(e.trace.elements.c).toBe(false)
    expect(e.trace.elements.a).toBe(true)
    expect(e.trace.reseaux.r1).toBe(true)
  })

  it('bobines Set / Reset et contact à front montant', () => {
    const p = programmeVide('ladder', 'crouzet', 2, 1)
    p.reseaux = [
      { id: 'r1', logique: [{ id: 'a', t: 'contact', variable: 'I1', front: 'montant' }], sorties: [{ id: 's1', t: 'bobine', variable: 'M1', mode: 'set' }] },
      { id: 'r2', logique: [{ id: 'b', t: 'contact', variable: 'I2' }], sorties: [{ id: 's2', t: 'bobine', variable: 'M1', mode: 'reset' }] },
      { id: 'r3', logique: [{ id: 'c', t: 'contact', variable: 'M1' }], sorties: [{ id: 's3', t: 'bobine', variable: 'Q1', mode: 'nf' }] },
    ]
    let e = tourner(p, etatInitial(p), { I1: true }, 50)
    expect(e.vars.M1).toBe(true)
    expect(e.vars.Q1).toBe(false)
    e = tourner(p, e, { I1: false }, 50)
    expect(e.vars.M1).toBe(true)
    e = tourner(p, e, { I1: false, I2: true }, 50)
    expect(e.vars.M1).toBe(false)
    expect(e.vars.Q1).toBe(true)
  })

  it('compteur : compte les fronts montants, Q à 3, remise à zéro', () => {
    const p = programmeVide('ladder', 'crouzet', 2, 1)
    p.reseaux = [
      {
        id: 'r1',
        logique: [{ id: 'a', t: 'contact', variable: 'I1' }],
        sorties: [{ id: 's', t: 'compteur', variable: 'C1', preset: 3, reset: [{ id: 'b', t: 'contact', variable: 'I2' }] }],
      },
      { id: 'r2', logique: [{ id: 'c', t: 'contact', variable: 'C1' }], sorties: [{ id: 's2', t: 'bobine', variable: 'Q1' }] },
    ]
    let e = etatInitial(p)
    for (let i = 0; i < 3; i++) {
      expect(e.vars.Q1).toBeFalsy()
      e = tourner(p, e, { I1: true }, 50)
      e = tourner(p, e, { I1: false }, 50)
    }
    e = tourner(p, e, { I1: false }, 50)
    expect(e.compteurs.C1).toBe(3)
    expect(e.vars.Q1).toBe(true)
    e = tourner(p, e, { I2: true }, 50)
    expect(e.compteurs.C1).toBe(0)
    e = tourner(p, e, { I2: false }, 50)
    expect(e.vars.Q1).toBe(false)
  })

  it('retard au déclenchement TOF : la sortie reste 1 s après la coupure', () => {
    const p = programmeVide('ladder', 'crouzet', 1, 1)
    p.reseaux = [
      { id: 'r1', logique: [{ id: 'a', t: 'contact', variable: 'I1' }], sorties: [{ id: 's', t: 'tempo', variable: 'T1', type: 'TOF', delai: 1000 }] },
      { id: 'r2', logique: [{ id: 'b', t: 'contact', variable: 'T1' }], sorties: [{ id: 's2', t: 'bobine', variable: 'Q1' }] },
    ]
    let e = tourner(p, etatInitial(p), { I1: true }, 100)
    expect(e.vars.Q1).toBe(true)
    e = tourner(p, e, { I1: false }, 800)
    expect(e.vars.Q1).toBe(true)
    e = tourner(p, e, { I1: false }, 400)
    expect(e.vars.Q1).toBe(false)
  })
})

describe('FBD', () => {
  it('Q1 = (I2 OU Q1) ET NON I1 par blocs, avec retour de Q1 sur l’entrée', () => {
    const p = programmeVide('fbd', 'siemens', 2, 1)
    p.blocs = [
      { id: 'i1', type: 'ENTREE', variable: 'I0.0', entrees: [] },
      { id: 'i2', type: 'ENTREE', variable: 'I0.1', entrees: [] },
      { id: 'q', type: 'ENTREE', variable: 'Q0.0', entrees: [] },
      { id: 'non', type: 'NON', entrees: ['i1'] },
      { id: 'ou', type: 'OU', entrees: ['i2', 'q'] },
      { id: 'et', type: 'ET', entrees: ['ou', 'non'] },
      { id: 'sortie', type: 'SORTIE', variable: 'Q0.0', entrees: ['et'] },
    ]
    expect(problemes(p)).toEqual([])
    let e = tourner(p, etatInitial(p), { 'I0.0': false, 'I0.1': true }, 100)
    expect(e.vars['Q0.0']).toBe(true)
    e = tourner(p, e, { 'I0.0': false, 'I0.1': false }, 100)
    expect(e.vars['Q0.0']).toBe(true)
    e = tourner(p, e, { 'I0.0': true, 'I0.1': false }, 100)
    expect(e.vars['Q0.0']).toBe(false)
    expect(e.trace.blocs.non).toBe(false)
  })

  it('temporisation, compteur + comparateur, bascule RS', () => {
    const p = programmeVide('fbd', 'crouzet', 3, 3)
    p.blocs = [
      { id: 'i1', type: 'ENTREE', variable: 'I1', entrees: [] },
      { id: 'i2', type: 'ENTREE', variable: 'I2', entrees: [] },
      { id: 'i3', type: 'ENTREE', variable: 'I3', entrees: [] },
      { id: 'ton', type: 'TON', delai: 1000, entrees: ['i1'] },
      { id: 'o1', type: 'SORTIE', variable: 'Q1', entrees: ['ton'] },
      { id: 'cpt', type: 'CTU', preset: 5, entrees: ['i2', 'i3'] },
      { id: 'cmp', type: 'COMPARE', op: '>=', valeur: 2, entrees: ['cpt'] },
      { id: 'o2', type: 'SORTIE', variable: 'Q2', entrees: ['cmp'] },
      { id: 'rs', type: 'RS', entrees: ['i2', 'i3'] },
      { id: 'o3', type: 'SORTIE', variable: 'Q3', entrees: ['rs'] },
    ]
    let e = tourner(p, etatInitial(p), { I1: true }, 900)
    expect(e.vars.Q1).toBe(false)
    e = tourner(p, e, { I1: true }, 200)
    expect(e.vars.Q1).toBe(true)
    for (let i = 0; i < 2; i++) {
      e = tourner(p, e, { I1: true, I2: true }, 50)
      e = tourner(p, e, { I1: true, I2: false }, 50)
    }
    expect(e.compteurs.cpt).toBe(2)
    expect(e.vars.Q2).toBe(true)
    expect(e.vars.Q3).toBe(true)
    e = tourner(p, e, { I3: true }, 50)
    expect(e.compteurs.cpt).toBe(0)
    expect(e.vars.Q3).toBe(false)
  })

  it('signale une entrée de bloc non reliée', () => {
    const p = programmeVide('fbd', 'crouzet', 1, 1)
    p.blocs = [{ id: 'a', type: 'ET', entrees: [null, null] }]
    expect(problemes(p)[0]).toContain('pas reliée')
  })
})

describe('Grafcet', () => {
  /** Aller-retour d'un vérin : E0 attend I1 (départ) → E1 (sortir : Q1) → I2 (bout de course) → E2 (rentrer : Q2) → I3 → E0. */
  function allerRetour(): Programme {
    const p = programmeVide('grafcet', 'crouzet', 3, 2)
    p.etapes = [
      { id: 'e0', numero: 0, initiale: true, actions: [] },
      { id: 'e1', numero: 1, actions: ['Q1'] },
      { id: 'e2', numero: 2, actions: ['Q2'] },
    ]
    p.transitions = [
      { id: 't1', de: ['e0'], vers: ['e1'], condition: 'I1' },
      { id: 't2', de: ['e1'], vers: ['e2'], condition: 'I2 ET tempo(1 s)' },
      { id: 't3', de: ['e2'], vers: ['e0'], condition: 'I3' },
    ]
    return p
  }

  it('déroule le cycle, étape par étape', () => {
    const p = allerRetour()
    let e = tourner(p, etatInitial(p), {}, 100)
    expect(e.etapes.e0!.active).toBe(true)
    expect(e.vars.Q1).toBeFalsy()
    e = tourner(p, e, { I1: true }, 50)
    expect(e.etapes.e1!.active).toBe(true)
    e = tourner(p, e, { I1: false }, 50)
    expect(e.vars.Q1).toBe(true)
    e = tourner(p, e, { I2: true }, 500)
    expect(e.etapes.e1!.active).toBe(true) // la temporisation de 1 s n'est pas écoulée
    e = tourner(p, e, { I2: true }, 600)
    expect(e.etapes.e2!.active).toBe(true)
    expect(e.etapes.e1!.active).toBe(false)
    e = tourner(p, e, { I2: false }, 50)
    expect(e.vars.Q1).toBe(false)
    expect(e.vars.Q2).toBe(true)
    e = tourner(p, e, { I3: true }, 100)
    expect(e.etapes.e0!.active).toBe(true)
    expect(e.vars.Q2).toBe(false)
  })

  it('une seule évolution par cycle, et la trace distingue réceptive et franchissable', () => {
    const p = allerRetour()
    const e = cycle(p, etatInitial(p), { I1: true, I2: true, I3: true }, 50)
    expect(e.etapes.e1!.active).toBe(true)
    expect(e.etapes.e2!.active).toBe(false)
    expect(e.trace.transitions.t3).toEqual({ receptive: true, franchissable: false })
  })

  it('les conditions utilisent X2 (étape active) et front()', () => {
    const p = programmeVide('grafcet', 'crouzet', 1, 1)
    p.etapes = [
      { id: 'a', numero: 1, initiale: true, actions: [] },
      { id: 'b', numero: 2, actions: ['Q1'] },
    ]
    p.transitions = [
      { id: 't1', de: ['a'], vers: ['b'], condition: 'front(I1)' },
      { id: 't2', de: ['b'], vers: ['a'], condition: 'X2 ET NON I1' },
    ]
    let e = tourner(p, etatInitial(p), { I1: true }, 50)
    expect(e.etapes.b!.active).toBe(true)
    e = tourner(p, e, { I1: true }, 200)
    expect(e.etapes.b!.active).toBe(true)
    e = tourner(p, e, { I1: false }, 50)
    expect(e.etapes.a!.active).toBe(true)
  })

  it('signale une condition illisible et une absence d’étape initiale', () => {
    const p = allerRetour()
    p.transitions[0]!.condition = 'I1 ET'
    p.etapes[0]!.initiale = false
    const liste = problemes(p)
    expect(liste.some((x) => x.includes('initiale'))).toBe(true)
    expect(liste.some((x) => x.includes('T1'))).toBe(true)
  })
})

describe('Conditions', () => {
  it('lit les opérateurs, les parenthèses et refuse le reste', () => {
    for (const bon of ['I1', 'I1 ET NON I2', '(I1 OU I2) ET X3', 'I1 & !I2', 'tempo(3 s)', 'front(I0.1)', '', '1']) expect(analyser(bon).ok, bon).toBe(true)
    for (const mauvais of ['I1 ET', '(I1', 'I1 I2', 'ET I1', 'tempo(trois)', '5', 'I1 $ I2']) expect(analyser(mauvais).ok, mauvais).toBe(false)
  })
})

describe('Format version 2', () => {
  it('un schéma en version 1 est migré, un programme aussi', () => {
    const v1 = { ...schemaVide('electrique'), version: 1 }
    expect(lireSchemaDoc(v1).version).toBe(2)
    const avecProgramme = { ...v1, programme: { langage: 'ladder', entreesSorties: [{ adresse: 'I1', sens: 'entree' }], reseaux: [] } }
    const doc = lireSchemaDoc(avecProgramme)
    expect(doc.programme).toMatchObject({ langage: 'ladder', modele: 'crouzet', reseaux: [], blocs: [] })
    expect(doc.programme!.entreesSorties).toHaveLength(1)
  })

  it('un programme complet passe la validation', () => {
    const doc = { ...schemaVide('automate'), programme: marcheArret() }
    expect(lireSchemaDoc(doc).programme!.reseaux).toHaveLength(3)
    const mauvais = { ...doc, programme: { ...marcheArret(), reseaux: [{ id: 'r', logique: [{ id: 'x', t: 'contact', variable: 'pas valide!' }], sorties: [{ id: 's', t: 'bobine', variable: 'Q1' }] }] } }
    expect(() => lireSchemaDoc(mauvais)).toThrow()
  })
})

describe('Édition du programme', () => {
  const ed = async () => await import('../src/automate/edition.ts')

  it('Ladder : ajouter un contact, le mettre en parallèle, puis le supprimer garde un circuit cohérent', async () => {
    const m = await ed()
    let p = m.ajouterReseau(programmeVide('ladder', 'crouzet', 2, 1))
    const r = p.reseaux[0]!
    const premierContact = r.logique[0]!
    p = m.mettreEnParallele(p, r.id, premierContact.id, 'I2')
    expect(p.reseaux[0]!.logique[0]).toMatchObject({ t: 'parallele' })
    p = m.ajouterContact(p, r.id, null, 'M1')
    expect(p.reseaux[0]!.logique).toHaveLength(2)
    const branche = (p.reseaux[0]!.logique[0] as { branches: { id: string }[][] }).branches[1]![0]!
    p = m.supprimerElement(p, r.id, branche.id)
    // Il ne reste qu'une branche : le parallèle disparaît et son contact revient en série.
    expect(p.reseaux[0]!.logique.map((e) => e.t)).toEqual(['contact', 'contact'])
    expect(() => lireSchemaDoc({ ...schemaVide('automate'), programme: p })).not.toThrow()
  })

  it('FBD : supprimer un bloc délie ses utilisateurs', async () => {
    const m = await ed()
    let p = programmeVide('fbd', 'crouzet', 1, 1)
    p = m.ajouterBloc(p, 'ENTREE')
    p = m.ajouterBloc(p, 'NON')
    const [a, n] = p.blocs
    p = m.relierBloc(p, n!.id, 0, a!.id)
    expect(problemes(p)).toEqual([])
    p = m.supprimerBloc(p, a!.id)
    expect(p.blocs[0]!.entrees).toEqual([null])
    expect(problemes(p)[0]).toContain('pas reliée')
  })

  it('Grafcet : ajouter des étapes crée la chaîne de transitions, supprimer une étape retire les siennes', async () => {
    const m = await ed()
    let p = programmeVide('grafcet', 'crouzet', 2, 1)
    for (let i = 0; i < 3; i++) p = m.ajouterEtape(p)
    expect(p.etapes.map((e) => e.numero)).toEqual([0, 1, 2])
    expect(p.etapes[0]!.initiale).toBe(true)
    expect(p.transitions).toHaveLength(2)
    p = m.supprimerEtape(p, p.etapes[1]!.id)
    expect(p.transitions).toHaveLength(0)
    expect(m.idsDepuisNumeros(p, '0, 2, 9')).toHaveLength(2)
  })

  it('la table : adresses suivantes selon le gabarit, et liaison automatique avec les cartes du schéma', async () => {
    const m = await ed()
    let p = programmeVide('ladder', 'siemens', 8, 1)
    p = m.ajouterES(p, 'entree')
    expect(p.entreesSorties.filter((x) => x.sens === 'entree').at(-1)!.adresse).toBe('I1.0')
    const { commandeAutomate } = await import('../src/exemples/commandeAutomate.ts')
    const { doc } = commandeAutomate()
    const lie = m.lierAuto(programmeVide('ladder', 'crouzet', 4, 3), doc)
    expect(lie.entreesSorties.every((x) => x.borne)).toBe(true)
    expect(m.repereBranche(doc, lie.entreesSorties[0]!.borne)).toBe('-S1')
  })
})

describe('exemples d’automate', () => {
  it('sont valides, sans problème détecté, et migrent sans perte', async () => {
    const { exemples } = await import('../src/exemples/index.ts')
    for (const ex of exemples) {
      const { doc } = ex.creer()
      const relu = lireSchemaDoc(JSON.parse(JSON.stringify(doc)))
      expect(relu.version).toBe(2)
      if (doc.programme) expect(problemes(relu.programme!), ex.nom).toEqual([])
    }
    expect(exemples.filter((e) => e.creer().doc.domaine === 'automate')).toHaveLength(3)
  })
})

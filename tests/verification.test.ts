import { describe, expect, it } from 'vitest'
import { exemples } from '../src/exemples/index.ts'
import { plan } from '../src/exemples/plan.ts'
import { modifierComposant } from '../src/model/operations.ts'
import { programmeVide, type Programme } from '../src/model/programme.ts'
import { schemaDoc, schemaVide, type SchemaDoc } from '../src/model/schemaDoc.ts'
import { compter, verifier } from '../src/verification/regles.ts'

const regles = (doc: SchemaDoc) => verifier(doc).map((p) => p.regle)
const trouver = (doc: SchemaDoc, regle: string) => verifier(doc).find((p) => p.regle === regle)
/** Applique la correction proposée et vérifie que le résultat est un schéma valide. */
function corriger(doc: SchemaDoc, regle: string): SchemaDoc {
  const c = trouver(doc, regle)?.correction
  if (!c) throw new Error(`pas de correction pour ${regle}`)
  return schemaDoc.parse(JSON.parse(JSON.stringify(c.appliquer(doc))))
}

describe('règles électriques', () => {
  it('court-circuit d’une source : direct ou par un fusible, mais pas par un appareil qui peut couper', () => {
    const p = plan('electrique')
    const r = p.pose('reseau', 0, 0)
    p.relie(r, 'L1', r, 'N')
    expect(trouver(p.projet('a', '').doc, 'court-circuit')?.gravite).toBe('critique')

    const q = plan('electrique')
    const r2 = q.pose('reseau', 0, 0)
    const f = q.pose('fusible', 100, 0)
    q.relie(r2, 'L1', f, '1')
    q.relie(f, '2', r2, 'N')
    expect(regles(q.projet('a', '').doc)).toContain('court-circuit')

    const s = plan('electrique')
    const r3 = s.pose('reseau', 0, 0)
    const bp = s.pose('bp-no', 100, 0)
    s.relie(r3, 'L1', bp, '13')
    s.relie(bp, '14', r3, 'N')
    expect(regles(s.projet('a', '').doc)).not.toContain('court-circuit')

    const a = plan('electrique')
    const al = a.pose('alimentation-24v', 0, 0)
    a.relie(al, '+', al, '-')
    expect(trouver(a.projet('a', '').doc, 'court-circuit')?.titre).toContain('-T1')
  })

  it('moteur : protection contre les surintensités et protection thermique', () => {
    const direct = plan('electrique')
    const r = direct.pose('reseau', 0, 0)
    const m = direct.pose('moteur', 0, 200)
    for (const [a, b] of [['L1', 'U1'], ['L2', 'V1'], ['L3', 'W1']] as const) direct.relie(r, a, m, b)
    expect(regles(direct.projet('a', '').doc)).toEqual(expect.arrayContaining(['circuit-sans-protection', 'moteur-sans-thermique']))

    const disj = plan('electrique')
    const r2 = disj.pose('reseau', 0, 0)
    const q = disj.pose('disjoncteur', 0, 100)
    const m2 = disj.pose('moteur', 0, 200)
    for (const [a, h, b, bas] of [['L1', '1', '2', 'U1'], ['L2', '3', '4', 'V1'], ['L3', '5', '6', 'W1']] as const) {
      disj.relie(r2, a, q, h)
      disj.relie(q, b, m2, bas)
    }
    const dd = disj.projet('a', '').doc
    expect(regles(dd)).not.toContain('circuit-sans-protection')
    expect(regles(dd)).toContain('moteur-sans-thermique')

    const dm = plan('electrique')
    const r3 = dm.pose('reseau', 0, 0)
    const q3 = dm.pose('disjoncteur-moteur', 0, 100)
    const m3 = dm.pose('moteur', 0, 200)
    for (const [a, h, b, bas] of [['L1', '1', '2', 'U1'], ['L2', '3', '4', 'V1'], ['L3', '5', '6', 'W1']] as const) {
      dm.relie(r3, a, q3, h)
      dm.relie(q3, b, m3, bas)
    }
    expect(regles(dm.projet('a', '').doc)).not.toContain('moteur-sans-thermique')
  })

  it('arrêt d’urgence absent, ou câblé en NO, avec correction', () => {
    const p = plan('electrique')
    p.pose('moteur', 0, 0)
    const sans = p.projet('a', '').doc
    expect(trouver(sans, 'urgence-absente')?.gravite).toBe('critique')
    expect(regles(corriger(sans, 'urgence-absente'))).not.toContain('urgence-absente')

    const q = plan('electrique')
    const al = q.pose('alimentation-24v', 0, 0)
    const bp = q.pose('bp-no', 0, 100, { proprietes: { valeur: 'Arrêt d’urgence' } })
    const k = q.pose('bobine-contacteur', 0, 200)
    q.pose('moteur', 200, 0)
    q.relie(al, '+', bp, '13')
    q.relie(bp, '14', k, 'A1')
    const no = q.projet('a', '').doc
    expect(trouver(no, 'urgence-no')?.gravite).toBe('critique')
    const corrige = corriger(no, 'urgence-no')
    expect(regles(corrige)).not.toContain('urgence-no')
    // Les fils suivent : 13 → 11, 14 → 12.
    expect(corrige.liaisons.map((l) => [l.de.broche, l.vers.broche])).toEqual([['+', '11'], ['12', 'A1']])
    expect(corrige.composants.find((c) => c.id === bp.id)?.type).toBe('arret-urgence')
  })

  it('auto-maintien sans contact d’arrêt, et bobines/contacts sans correspondant', () => {
    function montage(avecArret: boolean) {
      const p = plan('electrique')
      const al = p.pose('alimentation-24v', 0, 0)
      const marche = p.pose('bp-no', 0, 100)
      const maintien = p.pose('contact-no', 100, 100, { repere: '-K1' })
      const k = p.pose('bobine-contacteur', 0, 300, { repere: '-K1' })
      if (avecArret) {
        const arret = p.pose('bp-nf', 0, 50)
        p.relie(al, '+', arret, '11')
        p.relie(arret, '12', marche, '13')
      } else p.relie(al, '+', marche, '13')
      p.relie(marche, '13', maintien, '13')
      p.relie(marche, '14', maintien, '14')
      p.relie(marche, '14', k, 'A1')
      p.relie(k, 'A2', al, '-')
      return p.projet('a', '').doc
    }
    expect(trouver(montage(false), 'auto-maintien-sans-arret')?.elements).toHaveLength(2)
    expect(regles(montage(true))).not.toContain('auto-maintien-sans-arret')

    const p = plan('electrique')
    p.pose('contact-no', 0, 0, { repere: '-K9' })
    p.pose('contact-tempo', 100, 0, { repere: '-K8' })
    p.pose('bobine-tempo', 200, 0, { repere: '-K7' })
    p.pose('bobine-contacteur', 300, 0, { repere: '-K6' })
    const doc = p.projet('a', '').doc
    expect(verifier(doc).filter((x) => x.regle === 'contact-sans-bobine').map((x) => x.titre)).toEqual(['Contact -K9 sans bobine', 'Contact -K8 sans bobine'])
    expect(verifier(doc).filter((x) => x.regle === 'bobine-sans-contact')).toHaveLength(2)
  })

  it('masse du moteur sans terre : correction qui pose et relie une terre', () => {
    const p = plan('electrique')
    p.pose('moteur', 0, 0)
    const doc = p.projet('a', '').doc
    expect(trouver(doc, 'masse-sans-terre')?.gravite).toBe('critique')
    const apres = corriger(doc, 'masse-sans-terre')
    expect(regles(apres)).not.toContain('masse-sans-terre')
    expect(apres.composants.map((c) => c.type)).toContain('terre')
  })

  it('circuit de commande sans fusible', () => {
    function commande(avecFusible: boolean) {
      const p = plan('electrique')
      const al = p.pose('alimentation-24v', 0, 0)
      const k = p.pose('bobine-contacteur', 0, 200)
      if (avecFusible) {
        const f = p.pose('fusible', 0, 100)
        p.relie(al, '+', f, '1')
        p.relie(f, '2', k, 'A1')
      } else p.relie(al, '+', k, 'A1')
      return p.projet('a', '').doc
    }
    expect(regles(commande(false))).toContain('commande-sans-protection')
    expect(regles(commande(true))).not.toContain('commande-sans-protection')
  })
})

describe('règles hydrauliques', () => {
  it('pompe sans limiteur de pression, limiteur hors circuit, puis circuit correct', () => {
    const p = plan('hydraulique')
    const pompe = p.pose('pompe', 0, 0)
    const sans = p.projet('a', '').doc
    expect(trouver(sans, 'sans-limiteur')?.gravite).toBe('critique')
    const avec = corriger(sans, 'sans-limiteur')
    expect(regles(avec)).not.toContain('sans-limiteur')
    expect(regles(avec)).toContain('limiteur-hors-circuit')

    const q = plan('hydraulique')
    const p2 = q.pose('pompe', 0, 0)
    const l = q.pose('limiteur-pression', 100, 0)
    const f = q.pose('filtre', 0, 100)
    q.relie(p2, 'P', f, 'A')
    q.relie(f, 'B', l, 'P')
    expect(regles(q.projet('a', '').doc)).not.toContain('limiteur-hors-circuit')
    void pompe
  })

  it('accumulateur sans dispositif de décharge, avec correction', () => {
    const p = plan('hydraulique')
    const acc = p.pose('accumulateur', 0, 0)
    const sans = p.projet('a', '').doc
    expect(trouver(sans, 'accumulateur-sans-decharge')?.gravite).toBe('critique')
    expect(regles(corriger(sans, 'accumulateur-sans-decharge'))).not.toContain('accumulateur-sans-decharge')

    const q = plan('hydraulique')
    const a2 = q.pose('accumulateur', 0, 0)
    const r = q.pose('robinet', 100, 0)
    q.relie(a2, 'P', r, 'A')
    expect(regles(q.projet('a', '').doc)).not.toContain('accumulateur-sans-decharge')
    void acc
  })

  it('orifices non reliés, avec le vocabulaire hydraulique', () => {
    const p = plan('hydraulique')
    const v = p.pose('verin-double', 0, 0)
    const r = p.pose('reservoir', 200, 0)
    p.relie(v, 'A', r, 'T')
    const t = trouver(p.projet('a', '').doc, 'broche-libre')
    expect(t?.titre).toBe('Orifice non relié sur -MM1')
    expect(t?.detail).toContain('Orifices sans liaison : B')
  })
})

describe('règles électroniques', () => {
  it('condensateur polarisé inversé, avec correction', () => {
    const p = plan('electronique')
    const c = p.pose('condensateur-polarise', 0, 0)
    const g = p.pose('masse', 0, 100)
    p.relie(c, '+', g, 'GND')
    const doc = p.projet('a', '').doc
    expect(trouver(doc, 'condensateur-inverse')?.gravite).toBe('critique')
    const apres = corriger(doc, 'condensateur-inverse')
    expect(regles(apres)).not.toContain('condensateur-inverse')
    expect(apres.liaisons[0]?.de.broche).toBe('-')

    const q = plan('electronique')
    const c2 = q.pose('condensateur-polarise', 0, 0)
    const g2 = q.pose('masse', 0, 100)
    q.relie(c2, '-', g2, 'GND')
    expect(regles(q.projet('a', '').doc)).not.toContain('condensateur-inverse')
  })

  it('LED sans résistance', () => {
    const p = plan('electronique')
    const led = p.pose('led', 0, 0)
    const sans = p.projet('a', '').doc
    expect(trouver(sans, 'led-sans-resistance')?.gravite).toBe('avertissement')
    expect(regles(corriger(sans, 'led-sans-resistance'))).not.toContain('led-sans-resistance')

    const q = plan('electronique')
    const l2 = q.pose('led', 0, 0)
    const r = q.pose('resistance', 100, 0)
    q.relie(r, '2', l2, 'A')
    expect(regles(q.projet('a', '').doc)).not.toContain('led-sans-resistance')
    void led
  })
})

describe('règles communes', () => {
  it('broches libres : signalées, sauf celles qui sont facultatives', () => {
    const p = plan('electrique')
    const f = p.pose('fusible', 0, 0)
    const g = p.pose('fusible', 100, 0)
    p.relie(f, '2', g, '1')
    const doc = p.projet('a', '').doc
    const libres = verifier(doc).filter((x) => x.regle === 'broche-libre')
    expect(libres).toHaveLength(2)
    expect(libres[0]?.detail).toContain('1')
    // Réseau et PE du moteur : facultatifs.
    const q = plan('electrique')
    const r = q.pose('reseau', 0, 0)
    const m = q.pose('moteur', 0, 100)
    for (const [a, b] of [['L1', 'U1'], ['L2', 'V1'], ['L3', 'W1']] as const) q.relie(r, a, m, b)
    expect(regles(q.projet('a', '').doc)).not.toContain('broche-libre')
  })

  it('repère manquant : conseil avec correction', () => {
    const p = plan('electrique')
    const f = p.pose('fusible', 0, 0)
    const doc = modifierComposant(p.projet('a', '').doc, f.id, { repere: '' })
    expect(trouver(doc, 'repere-vide')?.gravite).toBe('conseil')
    expect(corriger(doc, 'repere-vide').composants[0]?.repere).toBe('-F1')
  })

  it('identifiants stables, sans doublon, et classés du plus grave au moins grave', () => {
    const p = plan('electrique')
    p.pose('moteur', 0, 0)
    p.pose('fusible', 200, 0, { repere: '' })
    const doc = p.projet('a', '').doc
    const a = verifier(doc)
    expect(a.map((x) => x.id)).toEqual(verifier(doc).map((x) => x.id))
    expect(new Set(a.map((x) => x.id)).size).toBe(a.length)
    const ordre = a.map((x) => ['critique', 'avertissement', 'conseil'].indexOf(x.gravite))
    expect(ordre).toEqual([...ordre].sort())
    expect(compter(a).critique).toBeGreaterThan(0)
  })

  it('un schéma vide ne donne rien', () => {
    expect(verifier(schemaVide('electrique'))).toEqual([])
    expect(verifier(schemaVide('automate'))).toEqual([])
  })
})

describe('règles des programmes d’automate', () => {
  const base = (prog: Partial<Programme>): SchemaDoc => ({ ...schemaVide('automate'), programme: { ...programmeVide('ladder', 'crouzet', 2, 2), ...prog } })

  it('double commande d’une bobine et auto-maintien sans arrêt', () => {
    const doc = base({
      reseaux: [
        { id: 'r1', logique: [{ id: 'c1', t: 'parallele', branches: [[{ id: 'a', t: 'contact', variable: 'I1' }], [{ id: 'b', t: 'contact', variable: 'Q1' }]] }], sorties: [{ id: 's1', t: 'bobine', variable: 'Q1' }] },
        { id: 'r2', logique: [{ id: 'd', t: 'contact', variable: 'I2' }], sorties: [{ id: 's2', t: 'bobine', variable: 'Q1' }, { id: 's3', t: 'bobine', variable: 'Q2' }] },
      ],
    })
    const r = regles(doc)
    expect(r).toContain('double-bobine')
    expect(r).toContain('auto-maintien-sans-arret')
    // Un contact d'arrêt en série (même lu « normalement ouvert ») suffit à éviter l'avis.
    const ok = base({ reseaux: [{ id: 'r1', logique: [{ id: 'c1', t: 'parallele', branches: [[{ id: 'a', t: 'contact', variable: 'I1' }], [{ id: 'b', t: 'contact', variable: 'Q1' }]] }, { id: 'e', t: 'contact', variable: 'I2' }], sorties: [{ id: 's1', t: 'bobine', variable: 'Q1' }] }] })
    expect(regles(ok)).not.toContain('auto-maintien-sans-arret')
    expect(regles(ok)).not.toContain('double-bobine')
    // Set et reset d'une même variable ne sont pas une double bobine.
    const sr = base({ reseaux: [{ id: 'r1', logique: [{ id: 'a', t: 'contact', variable: 'I1' }], sorties: [{ id: 's', t: 'bobine', variable: 'Q1', mode: 'set' }] }, { id: 'r2', logique: [{ id: 'b', t: 'contact', variable: 'I2' }], sorties: [{ id: 't', t: 'bobine', variable: 'Q1', mode: 'reset' }] }] })
    expect(regles(sr)).not.toContain('double-bobine')
  })

  it('entrée inutilisée et sortie jamais commandée', () => {
    const doc = base({ reseaux: [{ id: 'r1', logique: [{ id: 'a', t: 'contact', variable: 'I1' }], sorties: [{ id: 's', t: 'bobine', variable: 'Q1' }] }] })
    const titres = verifier(doc).map((p) => p.titre)
    expect(titres).toContain('Entrée I2 inutilisée')
    expect(titres).toContain('Sortie Q2 jamais commandée')
    expect(titres).not.toContain('Entrée I1 inutilisée')
    expect(titres).not.toContain('Sortie Q1 jamais commandée')
  })

  it('Grafcet : étape initiale, étape sans sortie, étape jamais atteinte', () => {
    const grafcet = (etapes: { id: string; numero: number; initiale?: boolean }[], transitions: { id: string; de: string[]; vers: string[] }[]) =>
      base({ langage: 'grafcet', etapes: etapes.map((e) => ({ ...e, actions: [] })), transitions: transitions.map((t) => ({ ...t, condition: 'I1' })) })
    expect(regles(grafcet([{ id: 'a', numero: 0 }], []))).toContain('grafcet-sans-initiale')
    const bloque = grafcet([{ id: 'a', numero: 0, initiale: true }, { id: 'b', numero: 1 }, { id: 'c', numero: 2 }], [{ id: 't', de: ['a'], vers: ['b'] }])
    const titres = verifier(bloque).map((p) => p.titre)
    expect(titres).toContain('Étape 1 sans transition de sortie')
    expect(titres).toContain('Étape 2 jamais atteinte')
    expect(titres).not.toContain('Étape 0 sans transition de sortie')
    const cycle = grafcet([{ id: 'a', numero: 0, initiale: true }, { id: 'b', numero: 1 }], [{ id: 't', de: ['a'], vers: ['b'] }, { id: 'u', de: ['b'], vers: ['a'] }])
    expect(verifier(cycle).filter((p) => p.regle.startsWith('etape') || p.regle.startsWith('grafcet'))).toEqual([])
  })

  it('sortie commandée mais non câblée sur le schéma', () => {
    const p = plan('electrique')
    const carte = p.pose('automate-sorties', 0, 0, { repere: '-K9' })
    const led = p.pose('voyant', 200, 0)
    p.relie(carte, 'Q1', led, 'X1')
    const doc: SchemaDoc = {
      ...p.projet('a', '').doc,
      programme: {
        ...programmeVide('ladder', 'crouzet', 1, 2),
        entreesSorties: [
          { adresse: 'Q1', sens: 'sortie', borne: { composant: carte.id, broche: 'Q1' } },
          { adresse: 'Q2', sens: 'sortie', borne: { composant: carte.id, broche: 'Q2' } },
          { adresse: 'Q3', sens: 'sortie' },
        ],
        reseaux: [{ id: 'r', logique: [], sorties: ['Q1', 'Q2', 'Q3'].map((v) => ({ id: v, t: 'bobine' as const, variable: v })) }],
      },
    }
    const titres = verifier(doc).filter((x) => x.regle === 'sortie-non-cablee').map((x) => x.titre)
    expect(titres).toEqual(['Sortie Q2 commandée mais non câblée', 'Sortie Q3 commandée mais non câblée'])
  })
})

describe('les exemples fournis', () => {
  it('ne contiennent aucun problème critique', () => {
    // Le démarrage direct est repris tel quel d'un plan sans arrêt d'urgence : la vérification doit le dire.
    for (const e of exemples.filter((x) => !x.nom.startsWith('Démarrage direct'))) expect(compter(verifier(e.creer().doc)).critique, e.nom).toBe(0)
  })
  it('les seuls avis restants sont ceux attendus', () => {
    const avis = Object.fromEntries(exemples.map((e) => [e.nom, verifier(e.creer().doc).map((p) => `${p.gravite}:${p.regle}`)]))
    expect(avis).toEqual({
      'Inverseur de sens KM1/KM2 (T1, F1, H1/H2)': ['avertissement:circuit-sans-protection'],
      'Démarrage direct 1 sens (Q1, KM1, F1)': ['critique:urgence-absente', 'avertissement:circuit-sans-protection'],
      'Démarrage étoile-triangle': [],
      'Hydraulique — vérin et distributeur 4/3': [],
      'Hydraulique — moteur et centre ouvert': [],
      'Commande 24 V avec automate': ['conseil:bobine-sans-contact'],
      'Presse hydraulique': [],
      'Alimentation 24 V': [],
      'Marche/arrêt en Ladder': [],
      'Marche/arrêt en FBD': [],
      'Aller-retour d’un vérin en Grafcet': [],
    })
  })
})

describe('sécurité des corrections', () => {
  it('aucune correction ne retire, remplace par un contact NO ou contourne un élément de sécurité', () => {
    const p = plan('electrique')
    const al = p.pose('alimentation-24v', 0, 0)
    const k = p.pose('bobine-contacteur', 0, 200)
    p.pose('moteur', 300, 0)
    p.pose('arret-urgence', 100, 0)
    p.relie(al, '+', k, 'A1')
    const doc = p.projet('a', '').doc
    for (const pb of verifier(doc)) {
      if (!pb.correction) continue
      const apres = pb.correction.appliquer(doc)
      // Les arrêts d'urgence et protections existants sont toujours là.
      for (const c of doc.composants.filter((x) => ['arret-urgence', 'fusible', 'disjoncteur', 'relais-thermique', 'module-securite'].includes(x.type)))
        expect(apres.composants.some((x) => x.id === c.id && x.type === c.type)).toBe(true)
      expect(pb.correction.libelle).not.toMatch(/shunt|contourn|forcer|court-circuiter/i)
    }
  })
})

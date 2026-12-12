import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { BaseLocale } from '../src/lib/db.ts'
import { creerIntervention, interventionsDuProjet, majIntervention, supprimerIntervention } from '../src/lib/interventions.ts'
import { exemples } from '../src/exemples/index.ts'
import { evaluer, planifier, symptomes, type Plan } from '../src/depannage/diagnostic.ts'
import { consignation, energiesDe, INTERDIT_CONTOURNEMENT, ORIENTATION_DECOUVERTE, phraseDangereuse, RAPPEL_HABILITATION, RAPPEL_PRESSION, MENTION_DEPANNAGE } from '../src/depannage/securite.ts'
import { consignesDepannage, lireConclusion } from '../src/depannage/claude.ts'
import { assemblerPdf, octet, rapportPdf } from '../src/depannage/pdf.ts'
import { dejaVerifie, mesuresDe, observationsDe } from '../src/depannage/resume.ts'
import type { Reponse } from '../src/depannage/types.ts'

const exemple = (nom: string) => exemples.find((e) => e.nom.startsWith(nom))!.creer().doc
const rep = (j: number, r: Reponse['r']): Reponse => ({ j, r, le: '2026-12-12T10:00:00Z' })

/** Simule une panne dont la cause est le suspect k : le test j est conforme si j < k. */
function jouer(plan: Plan, k: number) {
  const reponses: Reponse[] = []
  for (let tour = 0; tour < 50; tour++) {
    const e = evaluer(plan, reponses)
    if (e.prochain === null) return { e, reponses }
    reponses.push(rep(e.prochain, e.prochain < k ? 'conforme' : 'non-conforme'))
  }
  throw new Error('le diagnostic ne se termine pas')
}

describe('symptômes et plans sur les exemples', () => {
  it('chaque panne proposée a un plan de diagnostic', () => {
    for (const e of exemples) {
      const doc = e.creer().doc
      for (const s of symptomes(doc)) expect(planifier(doc, s), `${e.nom} : ${s.libelle}`).not.toBeNull()
    }
  })

  it('les exemples proposent bien des pannes', () => {
    expect(symptomes(exemple('Démarrage étoile-triangle')).map((s) => s.libelle)).toContain('Le moteur -M1 ne démarre pas')
    expect(symptomes(exemple('Presse hydraulique')).map((s) => s.libelle)).toEqual(expect.arrayContaining(['Le vérin -MM1 ne sort pas', 'Le vérin -MM1 ne rentre pas']))
    expect(symptomes(exemple('Marche/arrêt en Ladder')).map((s) => s.libelle)).toContain('La sortie Q0.0 de l’automate ne s’active pas')
  })

  it('moteur étoile-triangle : de la source au moteur, dans l’ordre du schéma', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    expect(plan.strategie).toBe('milieu')
    expect(plan.suspects.map((s) => s.titre)).toEqual([
      'Alimentation absente à la source',
      'Sectionneur -Q1 ouvert',
      '-Q2 déclenché ou ouvert',
      'Contact -K1 ouvert',
      'Relais thermique -F1 déclenché',
      'Moteur -M1 défectueux ou bloqué',
    ])
    expect(plan.tests[0]!.genre).toBe('tension')
    expect(plan.tests[0]!.consigne).toContain('par rapport')
  })

  it('un contact de contacteur renvoie vers le dépannage de sa bobine', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    const contact = plan.suspects.find((s) => s.titre === 'Contact -K1 ouvert')!
    expect(contact.suite?.libelle).toBe('-K1 ne s’enclenche pas')
    expect(symptomes(doc).some((s) => s.id === contact.suite!.symptomeId)).toBe(true)
  })

  it('une bobine pilotée par l’automate renvoie vers la sortie de l’automate', () => {
    const doc = exemple('Commande 24 V avec automate')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.includes('-K2'))!)!
    expect(plan.suspects[0]!.titre).toContain('Sortie Q1 de l’automate')
    expect(plan.suspects[0]!.suite?.symptomeId).toBe('sortie:Q1')
  })

  it('hydraulique : pression suivie de la pompe au vérin, limiteur parmi les causes', () => {
    const doc = exemple('Presse hydraulique')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle === 'Le vérin -MM1 ne sort pas')!)!
    expect(plan.tests.every((t) => t.genre === 'pression')).toBe(true)
    expect(plan.suspects.map((s) => s.titre)).toEqual(expect.arrayContaining(['Pompe -GP1 sans débit', 'Distributeur -QM1 non commandé ou bloqué', 'Limiteur de pression -RM1 ouvert ou réglé trop bas']))
  })

  it('sortie d’automate en Ladder : les voyants d’entrée avec l’état voulu par le programme', () => {
    const doc = exemple('Marche/arrêt en Ladder')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.includes('Q0.0'))!)!
    expect(plan.strategie).toBe('sequence')
    expect(plan.tests.map((t) => t.genre)).toEqual(['voyant', 'voyant', 'voyant'])
    expect(plan.tests[0]!.titre).toContain('I0.0')
  })
})

describe('moteur de diagnostic', () => {
  it('trouve la cause quel que soit l’endroit de la panne, avec peu de tests (circuit)', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    const n = plan.tests.length
    for (const s of plan.suspects) {
      const { e, reponses } = jouer(plan, s.k)
      expect(e.fini).toBe(true)
      expect(e.restants.map((x) => x.k)).toEqual([s.k])
      expect(reponses.length).toBeLessThanOrEqual(Math.ceil(Math.log2(n + 1)) + 1)
    }
  })

  it('un seul test à la fois, jamais deux fois le même', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.includes('-K2'))!)!
    for (const s of plan.suspects) {
      const { reponses } = jouer(plan, s.k)
      expect(new Set(reponses.map((r) => r.j)).size).toBe(reponses.length)
    }
  })

  it('sortie d’automate : les voyants se vérifient dans l’ordre', () => {
    const doc = exemple('Marche/arrêt en Ladder')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.includes('Q0.0'))!)!
    expect(evaluer(plan, []).prochain).toBe(0)
    expect(evaluer(plan, [rep(0, 'conforme')]).prochain).toBe(1)
    const e = evaluer(plan, [rep(0, 'non-conforme')])
    expect(e.fini).toBe(true)
    expect(e.restants[0]!.titre).toContain('I0.0')
  })

  it('« je ne peux pas le faire » : on passe au test voisin, puis on liste les pistes restantes', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    const premier = evaluer(plan, []).prochain!
    const e = evaluer(plan, [rep(premier, 'impossible')])
    expect(e.prochain).not.toBeNull()
    expect(e.prochain).not.toBe(premier)
    const tous = evaluer(plan, plan.tests.map((t) => rep(t.j, 'impossible')))
    expect(tous.fini).toBe(true)
    expect(tous.indetermine).toBe(true)
    expect(tous.restants.length).toBe(plan.suspects.length)
  })

  it('des réponses contradictoires sont signalées', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    const e = evaluer(plan, [rep(1, 'non-conforme'), rep(3, 'conforme')])
    expect(e.incoherent).toBe(true)
    expect(e.prochain).toBeNull()
    expect(e.fini).toBe(false)
  })

  it('les causes restantes sont classées de la plus à la moins probable', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    const poids = evaluer(plan, []).restants.map((s) => s.poids)
    expect(poids).toEqual([...poids].sort((a, b) => b - a))
  })

  it('observations sans danger pour le niveau Découverte', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.includes('-K1 ne s’enclenche'))!)!
    expect(observationsDe(plan).map((o) => o.texte).join(' ')).toContain('arrêt d’urgence')
    for (const o of observationsDe(plan)) expect(o.texte).not.toMatch(/mesur|tension|ouvr/i)
  })
})

describe('sécurité du dépannage', () => {
  it('toutes les énergies présentes sont à consigner', () => {
    const elec = consignation(exemple('Démarrage étoile-triangle')).map((e) => e.texte).join(' ')
    expect(elec).toContain('NF C 18-510')
    expect(elec).toContain('absence de tension')
    expect(energiesDe(exemple('Démarrage étoile-triangle'))).toEqual(expect.arrayContaining(['electrique', 'mecanique']))
    const hydro = consignation(exemple('Presse hydraulique')).map((e) => e.texte).join(' ')
    expect(hydro).toContain('hors pression')
    expect(hydro).toContain('accumulateurs')
    expect(hydro).toContain('Caler')
    expect(energiesDe(exemple('Presse hydraulique'))).toContain('hydraulique')
    const elecnique = consignation(exemple('Alimentation 24 V')).map((e) => e.texte).join(' ')
    expect(elecnique).toContain('condensateurs')
  })

  it('la consignation vient toujours en premier, avec le rappel de prévenir l’exploitant', () => {
    for (const e of exemples) expect(consignation(e.creer().doc)[0]!.energie).toBe('general')
  })

  it('aucun texte du dépannage ne conseille de shunter, forcer ou contourner', () => {
    const textes: string[] = [RAPPEL_HABILITATION, RAPPEL_PRESSION, INTERDIT_CONTOURNEMENT, ORIENTATION_DECOUVERTE, MENTION_DEPANNAGE]
    for (const e of exemples) {
      const doc = e.creer().doc
      textes.push(...consignation(doc).map((c) => c.texte))
      for (const s of symptomes(doc)) {
        const plan = planifier(doc, s)!
        for (const t of plan.tests) textes.push(t.titre, t.consigne, t.attendu)
        for (const x of plan.suspects) textes.push(x.titre, x.detail, x.observation ?? '')
        textes.push(...plan.notes)
        for (const niveau of ['pro', 'decouverte'] as const) textes.push(consignesDepannage({ doc, machine: 'M', niveau, symptome: s.libelle, deja: [], notes: '' }))
      }
    }
    for (const t of textes) expect(phraseDangereuse(t), t.slice(0, 80)).toBeNull()
    expect(phraseDangereuse('Il faut shunter l’arrêt d’urgence.')).not.toBeNull()
    expect(phraseDangereuse('Ne shuntez jamais l’arrêt d’urgence.')).toBeNull()
  })

  it('l’arrêt d’urgence et le module de sécurité : jamais de contournement dans les causes', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.includes('-K1 ne s’enclenche'))!)!
    const urgence = plan.suspects.find((s) => s.titre.includes('Arrêt d’urgence'))!
    expect(urgence.detail).toContain('Ne le shuntez jamais')
  })

  it('le texte pour Claude commence par la consignation et interdit le contournement', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const t = consignesDepannage({ doc, machine: 'Presse 3', niveau: 'pro', symptome: 'Le moteur -M1 ne démarre pas', deja: ['Tension à la source → conforme'], notes: 'bruit' })
    expect(t).toContain('Commence TOUJOURS par rappeler la consignation')
    expect(t).toContain('NF C 18-510')
    expect(t).toContain('habilitation électrique')
    expect(t).toContain('Ne shuntez, ne forcez et ne contournez jamais')
    expect(t).toContain('Tension à la source → conforme')
    expect(t).toContain('schemalab-depannage')
    const d = consignesDepannage({ doc, machine: '', niveau: 'decouverte', symptome: 'x', deja: [], notes: '' })
    expect(d).toContain('niveau Découverte')
    expect(d).toContain('personne habilitée')
  })

  it('le texte pour Claude ne contient aucune clé ni donnée de compte', () => {
    const t = consignesDepannage({ doc: exemple('Presse hydraulique'), machine: 'M', niveau: 'pro', symptome: 'x', deja: [], notes: '' })
    expect(t).not.toMatch(/@|eyJ|service_role|apikey/i)
  })
})

describe('conclusion de Claude', () => {
  it('lit un bloc json valide', () => {
    const r = lireConclusion('Voilà.\n```json\n{ "format": "schemalab-depannage", "conclusion": { "cause": "Fusible -F2 fondu", "action": "Remplacé", "notes": "" } }\n```')
    expect(r.ok && r.conclusion.cause).toBe('Fusible -F2 fondu')
  })
  it('refuse une réponse sans cause ou sans bloc', () => {
    expect(lireConclusion('pas de json').ok).toBe(false)
    expect(lireConclusion('```json\n{ "conclusion": { "cause": "" } }\n```').ok).toBe(false)
    expect(lireConclusion('```json\n{ "format": "autre", "conclusion": { "cause": "x" } }\n```').ok).toBe(false)
  })
})

describe('résumé des mesures', () => {
  it('relie les réponses aux tests', () => {
    const doc = exemple('Démarrage étoile-triangle')
    const plan = planifier(doc, symptomes(doc).find((s) => s.libelle.startsWith('Le moteur'))!)!
    const reponses = [{ ...rep(2, 'conforme'), valeur: '398 V' }, rep(3, 'non-conforme')]
    const m = mesuresDe(plan, reponses)
    expect(m).toHaveLength(2)
    expect(m[0]!.valeur).toBe('398 V')
    expect(dejaVerifie(plan, reponses, []).join('\n')).toContain('398 V')
    expect(mesuresDe(null, reponses)).toEqual([])
  })
})

describe('rapport PDF', () => {
  const intervention = {
    id: 'i1', compte: 'u1', projetId: 'p1', projetNom: 'Étoile-triangle', machine: 'Presse n°3 « atelier »', creeLe: '2026-12-12T09:00:00Z', termineLe: '2026-12-12T10:30:00Z',
    niveau: 'pro' as const, symptome: 'Le moteur -M1 ne démarre pas', symptomeId: 'm:u', etape: 'termine' as const, consignation: [0, 1], reponses: [], constats: [],
    cause: 'Relais thermique -F1 déclenché (surcharge)', action: 'Réarmé après contrôle (1 A) du moteur — OK', notes: 'Œuvre d’été', intervenant: 'Jean Dupont', origine: 'appli' as const,
  }
  const lire = (o: Uint8Array) => Array.from(o, (x) => String.fromCharCode(x)).join('')

  it('produit un PDF bien formé : table des références exacte, longueurs justes', () => {
    const o = rapportPdf({ intervention, consignes: ['Couper et condamner'], mesures: [{ question: 'Mesurer à la borne 1', attendu: '400 V', resultat: 'conforme', valeur: '398 V' }] })
    const t = lire(o)
    expect(t.startsWith('%PDF-1.4')).toBe(true)
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true)
    const debut = Number(/startxref\n(\d+)/.exec(t)![1])
    expect(t.slice(debut, debut + 4)).toBe('xref')
    const entrees = [...t.slice(debut).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]))
    expect(entrees.length).toBeGreaterThan(5)
    entrees.forEach((pos, n) => expect(t.slice(pos).startsWith(`${n + 1} 0 obj`)).toBe(true))
    for (const m of t.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g)) expect(m[2]!.length).toBe(Number(m[1]))
    expect(t).toContain('/Count 1')
  })

  it('les accents sont codés en WinAnsi', () => {
    expect(octet('é')).toBe(0xe9)
    expect(octet('à')).toBe(0xe0)
    expect(octet('’')).toBe(0x92)
    expect(octet('—')).toBe(0x97)
    expect(octet('Œ')).toBe(0x8c)
    expect(octet('😀')).toBe(0x3f)
    const t = lire(rapportPdf({ intervention, consignes: [], mesures: [] }))
    expect(t).toContain('Rapport d\x92intervention')
    expect(t).toContain('Presse n\xB03')
    expect(t).toContain('\xAB atelier \xBB')
  })

  it('contient la machine, la cause, l’intervenant et la mention de prudence', () => {
    const t = lire(rapportPdf({ intervention, consignes: [], mesures: [] }))
    for (const x of ['Jean Dupont', 'Relais thermique -F1', 'Presse n', 'Symp', 'ne remplace pas la v']) expect(t).toContain(x)
  })

  it('échappe les parenthèses et passe à la page suivante quand il y a beaucoup de texte', () => {
    const long = { ...intervention, notes: 'mot (entre parenthèses) \\ '.repeat(400) }
    const o = rapportPdf({ intervention: long, consignes: [], mesures: [] })
    const t = lire(o)
    expect(t).toContain('mot \\(entre parenth')
    expect(Number(/\/Count (\d+)/.exec(t)![1])).toBeGreaterThan(1)
    expect(lire(assemblerPdf([''], 'vide'))).toContain('%%EOF')
  })
})

describe('interventions sur l’appareil', () => {
  it('se créent, se reprennent et se suppriment, par compte et par projet', async () => {
    const base = new BaseLocale('test-interventions')
    const donnees = { compte: 'u1', projetId: 'p1', projetNom: 'Presse', machine: 'M3', niveau: 'pro' as const, symptome: 'Le vérin ne sort pas', symptomeId: 'v:A', intervenant: 'moi' }
    const a = await creerIntervention(base, donnees)
    await creerIntervention(base, { ...donnees, compte: 'u2' })
    await creerIntervention(base, { ...donnees, projetId: 'p2' })
    expect(a.etape).toBe('consignation')
    await majIntervention(base, a.id, { consignation: [0, 1], etape: 'diagnostic', reponses: [rep(0, 'conforme')] })
    const liste = await interventionsDuProjet(base, 'u1', 'p1')
    expect(liste).toHaveLength(1)
    expect(liste[0]!.etape).toBe('diagnostic')
    expect(liste[0]!.reponses[0]!.r).toBe('conforme')
    await supprimerIntervention(base, a.id)
    expect(await interventionsDuProjet(base, 'u1', 'p1')).toHaveLength(0)
    expect(await interventionsDuProjet(base, 'u2', 'p1')).toHaveLength(1)
  })
})

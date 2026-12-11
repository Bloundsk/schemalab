import { describe, expect, it } from 'vitest'
import { lireSchemaDoc } from '../src/model/schemaDoc.ts'
import { analyser as analyserReponse, brochesDe, construire, estDouteux, reevaluer } from '../src/relais/conversion.ts'
import { catalogue, consignes, EXEMPLE_LADDER, SECURITE, type Demande } from '../src/relais/colis.ts'
import { extraireReponse } from '../src/relais/extraction.ts'
import { reponseImport } from '../src/relais/format.ts'
import { symbolesDe } from '../src/symboles/index.ts'

// Comme dans l'appli : la réponse est d'abord validée, ce qui complète les valeurs par défaut.
const analyser = (o: unknown) => analyserReponse(reponseImport.parse(o))

const demande = (surcharge: Partial<Demande> = {}): Demande => ({
  contenu: 'schema',
  domaine: 'electrique',
  langage: 'ladder',
  modele: 'siemens',
  images: 1,
  textesCao: [],
  precision: '',
  ...surcharge,
})

const reponseValide = {
  format: 'schemalab-import',
  contenu: 'schema',
  domaine: 'electrique',
  composants: [
    { id: 'c1', type: 'fusible', repere: '-F1', confiance: 0.95, zone: { page: 1, x: 0.1, y: 0.2, l: 0.05, h: 0.05 } },
    { id: 'c2', type: 'moteur', repere: '-M1', confiance: 0.4 },
  ],
  liaisons: [{ de: { composant: 'c1', broche: '2' }, vers: { composant: 'c2', broche: 'U1' }, confiance: 0.9 }],
}
const enBloc = (o: unknown) => 'Voici le résultat :\n```json\n' + JSON.stringify(o, null, 2) + '\n```\nBonne continuation !'

describe('extraction de la réponse de Claude', () => {
  it('lit un bloc ```json entouré de texte', () => {
    const r = extraireReponse(enBloc(reponseValide))
    expect(r.ok && r.reponse.composants).toHaveLength(2)
  })
  it('lit un objet sans clôture de code, avec du texte autour', () => {
    const r = extraireReponse('Voilà : ' + JSON.stringify(reponseValide) + ' — dites-moi si besoin.')
    expect(r.ok).toBe(true)
  })
  it('choisit le bloc qui ressemble à un import parmi plusieurs', () => {
    const r = extraireReponse('```json\n{"exemple": 1}\n```\n' + enBloc(reponseValide))
    expect(r.ok).toBe(true)
  })
  it('répare les virgules en trop et les guillemets typographiques', () => {
    const texte = '```json\n{"domaine": “electrique”, "composants": [{"id": "c1", "type": "fusible",},],}\n```'
    const r = extraireReponse(texte)
    expect(r.ok && r.reponse.composants[0]?.confiance).toBe(0.5)
  })
  it('dit clairement ce qui ne va pas', () => {
    expect(extraireReponse('  ')).toMatchObject({ ok: false, erreur: 'Rien n’a été collé.' })
    expect(extraireReponse('Désolé, je ne peux pas lire cette image.')).toMatchObject({ ok: false, erreur: expect.stringContaining('Je ne trouve pas de bloc') })
    expect(extraireReponse('```json\n{"domaine": "electrique", "composants": [{"id": "c1"')).toMatchObject({ ok: false, erreur: expect.stringContaining('coupé') })
    const mauvais = extraireReponse(enBloc({ domaine: 'mecanique', composants: [{ id: '', type: 'x' }] }))
    expect(mauvais.ok).toBe(false)
    if (!mauvais.ok) expect(mauvais.details.join(' ')).toMatch(/domaine/)
  })
  it('refuse un texte énorme', () => {
    expect(extraireReponse('{'.repeat(2_100_000)).ok).toBe(false)
  })
})

describe('colis (consignes pour Claude)', () => {
  it('contient les règles de sécurité, le format et la consigne de ne répondre que par un bloc JSON', () => {
    const t = consignes(demande())
    for (const regle of SECURITE) expect(t).toContain(regle)
    expect(t).toContain('schemalab-import')
    expect(t).toContain('UNIQUEMENT par un seul bloc de code ```json')
    expect(t).toContain('Ne devine pas')
  })
  it('liste tous les symboles du domaine avec leurs broches', () => {
    const liste = catalogue('hydraulique')
    for (const s of symbolesDe('hydraulique')) expect(liste).toContain(`- ${s.type} :`)
    expect(consignes(demande({ domaine: 'hydraulique' }))).toContain('pression, retour ou pilotage')
  })
  it('pour une carte, demande les marquages et les défauts « indicatifs »', () => {
    const t = consignes(demande({ contenu: 'carte', domaine: 'electronique' }))
    expect(t).toContain('marquage')
    expect(t).toContain('indicatif')
  })
  it('joint les textes de CAO et la précision de la personne', () => {
    const t = consignes(demande({ textesCao: ['-Q1', '-K2'], precision: 'page 2 = commande' }))
    expect(t).toContain('-Q1 | -K2')
    expect(t).toContain('page 2 = commande')
  })
  it('pour un programme, décrit le format du langage choisi, et l’exemple Ladder est valide', () => {
    for (const langage of ['ladder', 'fbd', 'grafcet'] as const) {
      expect(consignes(demande({ contenu: 'programme', domaine: 'automate', langage }))).toContain(`"langage": "${langage}"`.replace('"langage": "ladder"', 'Ladder'))
    }
    const r = extraireReponse('```json\n' + EXEMPLE_LADDER + '\n```')
    expect(r.ok).toBe(true)
    if (r.ok) {
      const b = analyserReponse(r.reponse)
      expect(b.programme?.reseaux).toHaveLength(2)
      expect(b.problemesProgramme).toEqual([])
    }
  })
  it('ne promet jamais de conseil d’intervention ni de contournement', () => {
    expect(consignes(demande())).not.toMatch(/shunter pour|contourne la sécurité pour/i)
  })
})

describe('de la réponse au schéma', () => {
  it('construit un schéma valide, avec les confiances et les positions', () => {
    const r = extraireReponse(enBloc(reponseValide))
    if (!r.ok) throw new Error('réponse refusée')
    const b = analyserReponse(r.reponse)
    expect(b.composants.map((c) => c.problemes)).toEqual([[], []])
    expect(b.liaisons[0]?.problemes).toEqual([])
    const { doc, ignores } = construire(b)
    expect(ignores).toEqual([])
    expect(lireSchemaDoc(JSON.parse(JSON.stringify(doc)))).toMatchObject({ domaine: 'electrique' })
    expect(doc.composants.map((c) => [c.repere, c.confiance])).toEqual([['-F1', 0.95], ['-M1', 0.4]])
    expect(doc.liaisons).toHaveLength(1)
    expect(doc.liaisons[0]?.confiance).toBe(0.9)
    // pas de superposition
    const [a, c] = doc.composants
    expect(a && c && (a.x !== c.x || a.y !== c.y)).toBe(true)
  })
  it('signale les éléments douteux (confiance basse, type inconnu, broche inconnue)', () => {
    const b = analyser({
      ...reponseValide,
      composants: [...reponseValide.composants, { id: 'c3', type: 'machin', repere: '', proprietes: {}, confiance: 0.9 }],
      liaisons: [...reponseValide.liaisons, { de: { composant: 'c1', broche: 'Z' }, vers: { composant: 'c9', broche: '1' }, confiance: 0.9 }],
    })
    expect(b.composants.map(estDouteux)).toEqual([false, true, true])
    expect(b.composants[2]?.problemes[0]).toContain('Type inconnu')
    expect(b.liaisons[1]?.problemes.join(' ')).toContain('n’a pas de broche « Z »')
    expect(b.liaisons[1]?.problemes.join(' ')).toContain('c9')
  })
  it('une correction (type, broche, retrait) fait disparaître le problème, et l’import laisse de côté le reste', () => {
    let b = analyser({
      ...reponseValide,
      composants: [...reponseValide.composants, { id: 'c3', type: 'machin', repere: '-X9', proprietes: {}, confiance: 0.9 }],
      liaisons: [{ de: { composant: 'c1', broche: 'Z' }, vers: { composant: 'c2', broche: 'U1' }, confiance: 0.9 }],
    })
    expect(construire(b).ignores).toHaveLength(2)
    const broches = brochesDe(b.composants[0]!)
    b = reevaluer({
      ...b,
      composants: b.composants.map((c) => (c.cle === 'c3' ? { ...c, type: 'voyant' } : c)),
      liaisons: b.liaisons.map((l) => ({ ...l, de: { ...l.de, broche: broches[0]! } })),
    })
    expect(b.liaisons[0]?.problemes).toEqual([])
    expect(b.composants[2]?.problemes).toEqual([])
    const { doc, ignores } = construire(b)
    expect(ignores).toEqual([])
    expect(doc.composants).toHaveLength(3)
    // retirer un composant retire aussi les liaisons qui y menaient
    b = reevaluer({ ...b, composants: b.composants.map((c) => (c.cle === 'c2' ? { ...c, retire: true } : c)) })
    expect(construire(b).doc.liaisons).toHaveLength(0)
    expect(construire(b).ignores).toHaveLength(1)
  })
  it('refuse un symbole d’un autre domaine que celui du schéma', () => {
    const b = analyser({ ...reponseValide, domaine: 'hydraulique', composants: [{ id: 'c1', type: 'fusible', repere: '', proprietes: {}, confiance: 1 }], liaisons: [] })
    expect(b.composants[0]?.problemes[0]).toContain('n’est pas un symbole hydraulique')
  })
  it('place chaque composant sans superposition, même sans zone ou avec la même zone', () => {
    const zone = { page: 1, x: 0.5, y: 0.5, l: 0.05, h: 0.05 }
    const composants = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, type: 'fusible', repere: '', proprietes: {}, confiance: 1, zone: i % 2 ? zone : undefined }))
    const { doc } = construire(analyser({ ...reponseValide, composants, liaisons: [] }))
    const cles = new Set(doc.composants.map((c) => `${c.x},${c.y}`))
    expect(cles.size).toBe(12)
    expect(new Set(doc.composants.map((c) => c.repere)).size).toBe(12)
  })
  it('un programme illisible est expliqué, un programme correct est importé', () => {
    const faux = analyser({ ...reponseValide, contenu: 'programme', domaine: 'automate', composants: [], liaisons: [], programme: { langage: 'cobol' } })
    expect(faux.programme).toBeNull()
    expect(faux.problemesProgramme.join(' ')).toContain('langage')
    expect(() => construire(faux)).toThrow(/programme/)
    const sans = analyser({ ...reponseValide, contenu: 'programme', domaine: 'automate', composants: [], liaisons: [] })
    expect(sans.problemesProgramme[0]).toContain('ne contient pas de programme')
    const r = extraireReponse('```json\n' + EXEMPLE_LADDER + '\n```')
    if (!r.ok) throw new Error('exemple refusé')
    const { doc } = construire(analyserReponse(r.reponse))
    expect(doc.domaine).toBe('automate')
    expect(lireSchemaDoc(JSON.parse(JSON.stringify(doc))).programme?.langage).toBe('ladder')
  })
})

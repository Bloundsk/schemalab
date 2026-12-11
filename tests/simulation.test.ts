import { describe, expect, it } from 'vitest'
import { alimentation } from '../src/exemples/alimentation.ts'
import { fbdMarcheArret, grafcetVerin, ladderMarcheArret } from '../src/exemples/automates.ts'
import { commandeAutomate } from '../src/exemples/commandeAutomate.ts'
import { etoileTriangle } from '../src/exemples/etoileTriangle.ts'
import { plan } from '../src/exemples/plan.ts'
import { presse } from '../src/exemples/presse.ts'
import type { SchemaDoc } from '../src/model/schemaDoc.ts'
import { avancer, changer, creerSim, decrire, interaction, prochainEvenement, type Sim } from '../src/simulation/index.ts'

const trouver = (doc: SchemaDoc, type: string, repere?: string) => {
  const c = doc.composants.find((x) => x.type === type && (repere === undefined || x.repere === repere))
  if (!c) throw new Error(`${type} ${repere} introuvable`)
  return c
}
const actif = (sim: Sim, doc: SchemaDoc, type: string, repere?: string) => !!sim.composants[trouver(doc, type, repere).id]?.actif

describe('simulation : étoile-triangle', () => {
  const { doc } = etoileTriangle()
  const appuyer = (s: Sim, type: string, repere: string) => changer(s, doc, trouver(doc, type, repere).id, 'appuye')
  const relacher = (s: Sim, type: string, repere: string) => changer(s, doc, trouver(doc, type, repere).id, 'repos')

  it('au départ, la commande est alimentée mais rien ne tourne', () => {
    const s = creerSim(doc)
    expect(actif(s, doc, 'alimentation-24v')).toBe(true)
    expect(actif(s, doc, 'moteur-6-bornes')).toBe(false)
    expect(s.alertes).toEqual([])
    expect(Object.values(s.excites).some(Boolean)).toBe(false)
  })

  it('Marche : démarre en étoile, le maintien garde le contacteur après relâchement', () => {
    let s = appuyer(creerSim(doc), 'bp-no', '-S3')
    expect(actif(s, doc, 'bobine-contacteur', '-K1')).toBe(true)
    expect(actif(s, doc, 'bobine-contacteur', '-K2')).toBe(true)
    expect(actif(s, doc, 'bobine-contacteur', '-K3')).toBe(false)
    expect(s.composants[trouver(doc, 'moteur-6-bornes').id]).toMatchObject({ actif: true, texte: 'étoile' })
    s = relacher(s, 'bp-no', '-S3')
    expect(actif(s, doc, 'bobine-contacteur', '-K1')).toBe(true)
    expect(s.composants[trouver(doc, 'moteur-6-bornes').id]!.texte).toBe('étoile')
    expect(s.phrases.join(' ')).not.toContain('s’arrête')
  })

  it('après la temporisation, passe en triangle sans court-circuit', () => {
    let s = relacher(appuyer(creerSim(doc), 'bp-no', '-S3'), 'bp-no', '-S3')
    expect(s.prochain).toBe(8000)
    s = avancer(s, doc, 7900)
    expect(actif(s, doc, 'bobine-contacteur', '-K2')).toBe(true)
    s = avancer(s, doc, 200)
    expect(actif(s, doc, 'bobine-contacteur', '-K2')).toBe(false)
    expect(actif(s, doc, 'bobine-contacteur', '-K3')).toBe(true)
    expect(s.composants[trouver(doc, 'moteur-6-bornes').id]).toMatchObject({ actif: true, texte: 'triangle' })
    expect(s.alertes).toEqual([])
    expect(s.phrases.join(' ')).toContain('triangle')
  })

  it('« prochain événement » saute directement à la fin de la temporisation', () => {
    const s = prochainEvenement(relacher(appuyer(creerSim(doc), 'bp-no', '-S3'), 'bp-no', '-S3'), doc)
    expect(actif(s, doc, 'bobine-contacteur', '-K3')).toBe(true)
  })

  it('Arrêt, arrêt d’urgence ou surcharge coupent tout et remettent la temporisation à zéro', () => {
    const marche = () => avancer(relacher(appuyer(creerSim(doc), 'bp-no', '-S3'), 'bp-no', '-S3'), doc, 9000)
    for (const [type, repere, etat] of [['bp-nf', '-S2', 'appuye'], ['arret-urgence', '-S1', 'enfonce'], ['relais-thermique', '-F1', 'declenche']] as const) {
      const s = changer(marche(), doc, trouver(doc, type, repere).id, etat)
      expect(actif(s, doc, 'moteur-6-bornes'), type).toBe(false)
      expect(Object.values(s.excites).some(Boolean), type).toBe(false)
      expect(Object.values(s.minuteurs).every((v) => v === 0), type).toBe(true)
    }
  })

  it('ouvrir le sectionneur coupe la puissance ET la commande', () => {
    const s = changer(creerSim(doc), doc, trouver(doc, 'sectionneur').id, 'ouvert')
    expect(actif(s, doc, 'alimentation-24v')).toBe(false)
  })

  it('les fils se colorent et le courant circule dans la puissance', () => {
    const s = relacher(appuyer(creerSim(doc), 'bp-no', '-S3'), 'bp-no', '-S3')
    const etats = Object.values(s.liaisons).map((l) => l.etat)
    expect(etats).toContain('courant')
    expect(etats).toContain('vivant')
  })

  it('décrit en français ce qui se passe', () => {
    const avant = creerSim(doc)
    const apres = appuyer(avant, 'bp-no', '-S3')
    expect(apres.phrases[0]).toContain('Vous appuyez sur -S3')
    expect(apres.phrases.join(' ')).toContain('Le moteur -M1 démarre en étoile')
    expect(decrire(apres, apres, doc)).toEqual([])
  })
})

describe('simulation : cas particuliers', () => {
  it('détecte un court-circuit entre + et 0 V', () => {
    const p = plan('electrique')
    const reseau = p.pose('reseau', 0, 0)
    const alim = p.pose('alimentation-24v', 0, 100)
    p.relie(reseau, 'L1', alim, 'L')
    p.relie(reseau, 'N', alim, 'N')
    p.relie(alim, '+', alim, '-')
    const s = creerSim(p.projet('x', '').doc)
    expect(s.alertes.join()).toContain('Court-circuit')
  })

  it('un montage qui oscille est signalé sans planter', () => {
    const p = plan('electrique')
    const reseau = p.pose('reseau', 0, 0)
    const alim = p.pose('alimentation-24v', 0, 100)
    const bobine = p.pose('bobine-contacteur', 0, 200)
    const nf = p.pose('contact-nf', 0, 300) // le contact NF de sa propre bobine coupe sa propre alimentation
    p.relie(reseau, 'L1', alim, 'L')
    p.relie(reseau, 'N', alim, 'N')
    p.relie(alim, '+', nf, '21')
    p.relie(nf, '22', bobine, 'A1')
    p.relie(alim, '-', bobine, 'A2')
    const s = creerSim(p.projet('x', '').doc)
    expect(s.alertes.join()).toContain('oscille')
  })

  it('l’alimentation 24 V électronique : la LED s’allume, et s’éteint si on coupe l’entrée', () => {
    const { doc } = alimentation()
    const s = creerSim(doc)
    expect(actif(s, doc, 'led')).toBe(true)
    expect(s.alertes).toEqual([])
    const entree = doc.composants.find((c) => c.type === 'connecteur' && c.proprietes.valeur?.startsWith('Entrée'))!
    expect(interaction(entree)).not.toBeNull()
    expect(actif(changer(s, doc, entree.id, 'coupe'), doc, 'led')).toBe(false)
  })

  it('la commande 24 V : un bouton fait circuler le courant jusqu’à l’entrée de l’automate, sans erreur', () => {
    const { doc } = commandeAutomate()
    let s = creerSim(doc)
    const avant = Object.values(s.liaisons).filter((l) => l.etat === 'courant').length
    s = changer(s, doc, trouver(doc, 'bp-no', '-S3').id, 'appuye')
    expect(Object.values(s.liaisons).filter((l) => l.etat === 'courant').length).toBeGreaterThanOrEqual(avant)
    expect(s.alertes).toEqual([])
  })
})

describe('simulation : presse hydraulique', () => {
  const { doc } = presse()
  const verin = trouver(doc, 'verin-double')
  const dist = trouver(doc, 'distributeur-43-electrique')
  const pos = (s: Sim) => s.composants[verin.id]!.position
  const texte = (s: Sim, type: string) => s.composants[trouver(doc, type).id]!.texte

  it('au repos, centre fermé : la pompe tourne, le limiteur s’ouvre, le vérin ne bouge pas', () => {
    const s = creerSim(doc)
    expect(actif(s, doc, 'pompe')).toBe(true)
    expect(actif(s, doc, 'limiteur-pression')).toBe(true)
    expect(actif(s, doc, 'accumulateur')).toBe(true)
    expect(pos(s)).toBe(0)
    expect(s.prochain).toBeNull()
    expect(texte(s, 'manometre')).toBe('180 bar')
    expect(Object.values(s.liaisons).some((l) => l.teinte === 'pression')).toBe(true)
  })

  it('distributeur à gauche : le vérin sort en 3 s puis le limiteur s’ouvre', () => {
    let s = changer(creerSim(doc), doc, dist.id, 'gauche')
    expect(s.composants[verin.id]!.texte).toBe('sort')
    expect(actif(s, doc, 'limiteur-pression')).toBe(false)
    expect(s.prochain).toBe(3000)
    s = avancer(s, doc, 1500)
    expect(pos(s)).toBeCloseTo(0.5)
    s = avancer(s, doc, 5000)
    expect(pos(s)).toBe(1)
    expect(actif(s, doc, 'limiteur-pression')).toBe(true)
    expect(s.phrases.join(' ')).toContain('bout de course')
  })

  it('distributeur à droite : le vérin rentre', () => {
    let s = avancer(changer(creerSim(doc), doc, dist.id, 'gauche'), doc, 4000)
    s = avancer(changer(s, doc, dist.id, 'droite'), doc, 4000)
    expect(pos(s)).toBe(0)
  })

  it('l’accumulateur garde la pression pompe arrêtée, jusqu’à l’ouverture du robinet de décharge', () => {
    let s = changer(creerSim(doc), doc, trouver(doc, 'pompe').id, 'arret')
    expect(actif(s, doc, 'accumulateur')).toBe(true)
    expect(texte(s, 'manometre')).toBe('en charge')
    s = changer(s, doc, trouver(doc, 'robinet').id, 'ouvert')
    expect(actif(s, doc, 'accumulateur')).toBe(false)
    expect(texte(s, 'manometre')).toBe('0 bar')
  })

  it('tout est au repos si la pompe est arrêtée et l’accumulateur vide', () => {
    let s = changer(creerSim(doc), doc, trouver(doc, 'pompe').id, 'arret')
    s = changer(s, doc, trouver(doc, 'robinet').id, 'ouvert')
    expect(Object.values(s.liaisons).every((l) => l.etat === 'repos')).toBe(true)
  })
})

describe('interactions', () => {
  it('les boutons, sélecteurs et distributeurs sont manipulables, pas les fusibles', () => {
    const { doc } = etoileTriangle()
    expect(interaction(trouver(doc, 'bp-no'))?.genre).toBe('bouton')
    expect(interaction(trouver(doc, 'arret-urgence'))?.genre).toBe('bascule')
    expect(interaction(trouver(doc, 'fusible'))).toBeNull()
    expect(interaction(trouver(presse().doc, 'distributeur-43-electrique'))?.etats).toEqual(['repos', 'gauche', 'droite'])
  })
})

describe('simulation : automate relié au schéma électrique', () => {
  const { doc } = commandeAutomate()
  const bobine = trouver(doc, 'bobine-contacteur', '-K2')
  const voyant = (repere: string) => trouver(doc, 'voyant', repere)
  const toucher = (s: Sim, type: string, repere: string, etat: string) => changer(s, doc, trouver(doc, type, repere).id, etat)

  it('au départ, les entrées au repos (arrêts câblés NF) sont vraies, les autres fausses', () => {
    const s = creerSim(doc)
    expect(s.automate!.entrees).toEqual({ I1: true, I2: true, I3: false, I4: false })
    expect(s.automate!.sorties).toEqual({ Q1: false, Q2: false, Q3: false })
    expect(s.composants[bobine.id]!.actif).toBe(false)
    expect(s.alertes).toEqual([])
  })

  it('Marche : l’automate lit I3, commande Q1, le contacteur s’alimente et le maintien le garde', () => {
    let s = toucher(creerSim(doc), 'bp-no', '-S3', 'appuye')
    expect(s.automate!.entrees.I3).toBe(true)
    expect(s.composants[bobine.id]!.actif).toBe(false) // pas avant le prochain cycle
    s = avancer(s, doc, 100)
    expect(s.automate!.sorties.Q1).toBe(true)
    expect(s.composants[bobine.id]!.actif).toBe(true)
    expect(s.composants[voyant('-P1').id]!.actif).toBe(true)
    expect(s.phrases.join(' ')).toContain('active la sortie Q1')
    s = avancer(toucher(s, 'bp-no', '-S3', 'repos'), doc, 200)
    expect(s.composants[bobine.id]!.actif).toBe(true)
  })

  it('sans pièce détectée pendant 3 s, le voyant défaut s’allume ; avec la pièce, non', () => {
    let s = avancer(toucher(creerSim(doc), 'bp-no', '-S3', 'appuye'), doc, 100)
    s = toucher(s, 'bp-no', '-S3', 'repos')
    s = avancer(s, doc, 2800)
    expect(s.composants[voyant('-P2').id]!.actif).toBeFalsy()
    s = avancer(s, doc, 500)
    expect(s.composants[voyant('-P2').id]!.actif).toBe(true)
    s = avancer(toucher(s, 'capteur-inductif', '-B1', 'detecte'), doc, 100)
    expect(s.composants[voyant('-P2').id]!.actif).toBe(false)
  })

  it('Arrêt coupe le moteur ; l’arrêt d’urgence coupe aussi les sorties par le câblage, sans attendre le programme', () => {
    const marche = () => avancer(toucher(creerSim(doc), 'bp-no', '-S3', 'appuye'), doc, 200)
    let s = avancer(toucher(marche(), 'bp-nf', '-S2', 'appuye'), doc, 100)
    expect(s.automate!.sorties.Q1).toBe(false)
    expect(s.composants[bobine.id]!.actif).toBe(false)
    s = marche()
    expect(s.composants[bobine.id]!.actif).toBe(true)
    // Les deux contacts de l'arrêt d'urgence bougent ensemble : le contacteur retombe tout de suite, sans nouveau cycle.
    s = toucher(s, 'arret-urgence', '-S1', 'enfonce')
    expect(s.composants[bobine.id]!.actif).toBe(false)
    expect(s.automate!.entrees.I1).toBe(false)
  })

  it('« Étape suivante » avance d’un seul cycle', () => {
    const s = prochainEvenement(creerSim(doc), doc)
    expect(s.automate!.etat.cycles).toBe(1)
  })
})

describe('simulation : automate seul', () => {
  it('Ladder : toucher Marche allume Q0.0 puis le voyant après 5 s ; Arrêt coupe', () => {
    const { doc } = ladderMarcheArret()
    let s = creerSim(doc)
    expect(s.automate!.entrees['I0.1']).toBe(false) // l'arrêt NF est ici une entrée à activer : « vrai tant qu'on n'appuie pas »
    s = changer(s, doc, 'E:I0.1', 'on')
    s = avancer(changer(s, doc, 'E:I0.0', 'on'), doc, 100)
    expect(s.automate!.sorties['Q0.0']).toBe(true)
    s = avancer(changer(s, doc, 'E:I0.0', 'off'), doc, 4800)
    expect(s.automate!.sorties['Q0.1']).toBe(false)
    s = avancer(s, doc, 400)
    expect(s.automate!.sorties['Q0.1']).toBe(true)
    s = avancer(changer(s, doc, 'E:I0.1', 'off'), doc, 100)
    expect(s.automate!.sorties['Q0.0']).toBe(false)
    expect(s.phrases.join(' ')).toContain('coupe la sortie Q0.0')
  })

  it('FBD : même comportement que le Ladder', () => {
    const { doc } = fbdMarcheArret()
    let s = changer(creerSim(doc), doc, 'E:I2', 'on')
    s = avancer(changer(s, doc, 'E:I1', 'on'), doc, 100)
    s = avancer(changer(s, doc, 'E:I1', 'off'), doc, 5200)
    expect(s.automate!.sorties).toEqual({ Q1: true, Q2: true })
  })

  it('Grafcet : un cycle complet et les phrases d’étapes', () => {
    const { doc } = grafcetVerin()
    let s = changer(creerSim(doc), doc, 'E:I3', 'on')
    s = avancer(changer(s, doc, 'E:I1', 'on'), doc, 100)
    expect(s.automate!.sorties.Q1).toBe(true)
    expect(s.phrases.join(' ')).toContain('l’étape 1 (Sortie) devient active')
    s = avancer(changer(changer(changer(s, doc, 'E:I1', 'off'), doc, 'E:I3', 'off'), doc, 'E:I2', 'on'), doc, 1200)
    expect(s.automate!.sorties).toMatchObject({ Q1: false, Q2: true })
    s = avancer(changer(changer(s, doc, 'E:I2', 'off'), doc, 'E:I3', 'on'), doc, 200)
    expect(s.automate!.etat.etapes.e0!.active).toBe(true)
  })
})

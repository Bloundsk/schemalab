import { programmeVide, type Programme } from '../model/programme.ts'
import { plan } from './plan.ts'

export function commandeAutomate() {
  const p = plan('electrique')
  const reseau = p.pose('reseau', -160, -140, { repere: '-W1', proprietes: { valeur: '230 V' } })
  const alim = p.pose('alimentation-24v', 20, -80, { repere: '-T1' })
  const fusible = p.pose('fusible', 20, 40, { repere: '-F1' })
  // Protection du primaire de l'alimentation.
  const primaire = p.pose('fusible', -60, -90, { repere: '-F2', rotation: 270 })

  const entrees = p.pose('automate-entrees', 300, 200, { repere: '-K1' })
  const sorties = p.pose('automate-sorties', 440, 200, { repere: '-K1' })

  const urgence = p.pose('arret-urgence', 20, 140, { repere: '-S1' })
  const arret = p.pose('bp-nf', 80, 140, { repere: '-S2', proprietes: { valeur: 'Arrêt' } })
  const marche = p.pose('bp-no', 140, 140, { repere: '-S3', proprietes: { valeur: 'Marche' } })
  const capteur = p.pose('capteur-inductif', 180, 330, { repere: '-B1' })
  // Second contact de l'arrêt d'urgence : il coupe l'alimentation des sorties, sans passer par le programme.
  const coupure = p.pose('arret-urgence', 460, 60, { repere: '-S1', proprietes: { valeur: 'Coupe les sorties' } })

  const contacteur = p.pose('bobine-contacteur', 580, 340, { repere: '-K2', proprietes: { valeur: 'Moteur' } })
  const marcheV = p.pose('voyant', 660, 340, { repere: '-P1', proprietes: { valeur: 'En marche' } })
  const defautV = p.pose('voyant', 740, 340, { repere: '-P2', proprietes: { valeur: 'Défaut' } })

  p.relie(reseau, 'L1', primaire, '1')
  p.relie(primaire, '2', alim, 'L')
  p.relie(reseau, 'N', alim, 'N')
  p.relie(alim, '+', fusible, '1')
  p.relie(fusible, '2', urgence, '11')
  p.relie(fusible, '2', arret, '11')
  p.relie(fusible, '2', marche, '13')
  p.relie(fusible, '2', capteur, '+')
  p.relie(fusible, '2', entrees, 'L+')
  p.relie(fusible, '2', coupure, '11')
  p.relie(coupure, '12', sorties, 'L+')

  p.relie(urgence, '12', entrees, 'I1')
  p.relie(arret, '12', entrees, 'I2')
  p.relie(marche, '14', entrees, 'I3')
  p.relie(capteur, 'S', entrees, 'I4')

  p.relie(sorties, 'Q1', contacteur, 'A1')
  p.relie(sorties, 'Q2', marcheV, 'X1')
  p.relie(sorties, 'Q3', defautV, 'X1')

  p.relie(alim, '-', entrees, 'M')
  p.relie(alim, '-', sorties, 'M')
  p.relie(alim, '-', capteur, '-')
  p.relie(capteur, '-', contacteur, 'A2')
  p.relie(contacteur, 'A2', marcheV, 'X2')
  p.relie(marcheV, 'X2', defautV, 'X2')

  p.note('Commande 24 V : les boutons et le capteur arrivent sur les entrées I ; l’automate commande le contacteur et les voyants par les sorties Q.', 150, -80)
  p.note('L’entrée I1 informe seulement l’automate : la coupure par l’arrêt d’urgence est câblée, jamais confiée au programme.', 150, 460)

  const projet = p.projet('Commande 24 V avec automate', 'Exemples')
  const prog = programmeVide('ladder', 'crouzet', 4, 3)
  const borne = (c: typeof entrees, broche: string) => ({ composant: c.id, broche })
  const infos: [string, string, typeof entrees][] = [
    ['I1', 'Arrêt d’urgence (vrai tant qu’il n’est pas enfoncé)', entrees],
    ['I2', 'Arrêt (contact NF)', entrees],
    ['I3', 'Marche', entrees],
    ['I4', 'Capteur de présence pièce', entrees],
    ['Q1', 'Contacteur moteur', sorties],
    ['Q2', 'Voyant en marche', sorties],
    ['Q3', 'Voyant défaut', sorties],
  ]
  prog.entreesSorties = infos.map(([adresse, commentaire, carte]) => ({ adresse, sens: adresse.startsWith('I') ? 'entree' : 'sortie', commentaire, borne: borne(carte, adresse) }))
  const programme: Programme = {
    ...prog,
    reseaux: [
      {
        id: 'r1',
        commentaire: 'Marche/arrêt avec auto-maintien. L’arrêt et l’arrêt d’urgence sont câblés en NF : leurs entrées sont vraies au repos.',
        logique: [
          { id: 'a', t: 'parallele', branches: [[{ id: 'a1', t: 'contact', variable: 'I3' }], [{ id: 'a2', t: 'contact', variable: 'Q1' }]] },
          { id: 'b', t: 'contact', variable: 'I2' },
          { id: 'c', t: 'contact', variable: 'I1' },
        ],
        sorties: [{ id: 's1', t: 'bobine', variable: 'Q1' }],
      },
      { id: 'r2', commentaire: 'Voyant « en marche ».', logique: [{ id: 'd', t: 'contact', variable: 'Q1' }], sorties: [{ id: 's2', t: 'bobine', variable: 'Q2' }] },
      {
        id: 'r3',
        commentaire: 'Défaut : le moteur tourne depuis 3 s et aucune pièce n’est détectée.',
        logique: [{ id: 'e', t: 'contact', variable: 'Q1' }, { id: 'f', t: 'contact', variable: 'I4', nf: true }],
        sorties: [{ id: 's3', t: 'tempo', variable: 'T1', type: 'TON', delai: 3000 }],
      },
      { id: 'r4', logique: [{ id: 'g', t: 'contact', variable: 'T1' }], sorties: [{ id: 's4', t: 'bobine', variable: 'Q3' }] },
    ],
  }
  return { ...projet, doc: { ...projet.doc, programme } }
}

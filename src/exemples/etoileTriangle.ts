import { plan } from './plan.ts'

export function etoileTriangle() {
  const p = plan('electrique')

  // Puissance
  const reseau = p.pose('reseau', 100, 0, { repere: '-W1' })
  const sect = p.pose('sectionneur', 100, 80, { repere: '-Q1' })
  const disj = p.pose('disjoncteur-moteur', 100, 180, { repere: '-Q2', proprietes: { valeur: '24–32 A' } })
  const ligne = p.pose('contacts-puissance', 100, 300, { repere: '-K1' })
  const thermique = p.pose('relais-thermique', 100, 420, { repere: '-F1', proprietes: { valeur: '17 A' } })
  const moteur = p.pose('moteur-6-bornes', 100, 540, { repere: '-M1' })
  const triangle = p.pose('contacts-puissance', -40, 420, { repere: '-K3' })
  const etoile = p.pose('contacts-puissance', 100, 700, { repere: '-K2' })
  const terre = p.pose('terre', 220, 620)

  for (const [a, b] of [['L1', '1'], ['L2', '3'], ['L3', '5']] as const) p.relie(reseau, a, sect, b)
  for (const [haut, bas] of [['2', '1'], ['4', '3'], ['6', '5']] as const) {
    p.relie(sect, haut, disj, bas)
    p.relie(disj, haut, ligne, bas)
    p.relie(ligne, haut, thermique, bas)
    p.relie(ligne, haut, triangle, bas)
  }
  p.relie(thermique, '2', moteur, 'U1')
  p.relie(thermique, '4', moteur, 'V1')
  p.relie(thermique, '6', moteur, 'W1')
  // Triangle : U1-W2, V1-U2, W1-V2.
  p.relie(triangle, '2', moteur, 'W2')
  p.relie(triangle, '4', moteur, 'U2')
  p.relie(triangle, '6', moteur, 'V2')
  // Étoile : les trois autres extrémités des enroulements reliées ensemble.
  p.relie(moteur, 'W2', etoile, '1')
  p.relie(moteur, 'U2', etoile, '3')
  p.relie(moteur, 'V2', etoile, '5')
  p.relie(etoile, '2', etoile, '4')
  p.relie(etoile, '4', etoile, '6')
  p.relie(moteur, 'PE', terre, 'PE')

  // Commande 24 V
  const alim = p.pose('alimentation-24v', 390, 100, { repere: '-T1' })
  const fusible = p.pose('fusible', 390, 190, { repere: '-F2' })
  // Contact auxiliaire du disjoncteur : sans lui, le moteur redémarrerait seul au réarmement de -Q2.
  const auxQ2 = p.pose('contact-no', 390, 260, { repere: '-Q2' })
  // Protection du primaire de l'alimentation, piquée en amont de -Q2.
  const primaire = p.pose('fusible', 290, 40, { repere: '-F3', rotation: 270 })
  const defaut = p.pose('contact-thermique', 390, 340, { repere: '-F1' })
  const urgence = p.pose('arret-urgence', 390, 420, { repere: '-S1' })
  const arret = p.pose('bp-nf', 390, 500, { repere: '-S2', proprietes: { valeur: 'Arrêt' } })
  const marche = p.pose('bp-no', 390, 580, { repere: '-S3', proprietes: { valeur: 'Marche' } })
  const maintien = p.pose('contact-no', 470, 580, { repere: '-K1' })

  const tempoNF = p.pose('contact-tempo-nf', 580, 660, { repere: '-K4' })
  const tempoNO = p.pose('contact-tempo', 690, 660, { repere: '-K4' })
  const verrouEtoile = p.pose('contact-nf', 580, 740, { repere: '-K3' })
  const verrouTriangle = p.pose('contact-nf', 690, 740, { repere: '-K2' })

  const k1 = p.pose('bobine-contacteur', 390, 840, { repere: '-K1', proprietes: { fonction: 'Ligne', valeur: 'Ligne' } })
  const k4 = p.pose('bobine-tempo', 490, 840, { repere: '-K4', proprietes: { valeur: '8 s' } })
  const k2 = p.pose('bobine-contacteur', 580, 840, { repere: '-K2', proprietes: { fonction: 'Étoile', valeur: 'Étoile' } })
  const k3 = p.pose('bobine-contacteur', 690, 840, { repere: '-K3', proprietes: { fonction: 'Triangle', valeur: 'Triangle' } })

  p.relie(sect, '2', primaire, '1')
  p.relie(primaire, '2', alim, 'L')
  p.relie(reseau, 'N', alim, 'N')
  p.relie(alim, '+', fusible, '1')
  p.relie(fusible, '2', auxQ2, '13')
  p.relie(auxQ2, '14', defaut, '95')
  p.relie(defaut, '96', urgence, '11')
  p.relie(urgence, '12', arret, '11')
  p.relie(arret, '12', marche, '13')
  p.relie(arret, '12', maintien, '13')
  p.relie(marche, '14', maintien, '14')
  p.relie(marche, '14', k1, 'A1')
  p.relie(marche, '14', k4, 'A1')
  p.relie(marche, '14', tempoNF, '55')
  p.relie(marche, '14', tempoNO, '17')
  p.relie(tempoNF, '56', verrouEtoile, '21')
  p.relie(verrouEtoile, '22', k2, 'A1')
  p.relie(tempoNO, '18', verrouTriangle, '21')
  p.relie(verrouTriangle, '22', k3, 'A1')
  p.relie(k1, 'A2', k4, 'A2')
  p.relie(k4, 'A2', k2, 'A2')
  p.relie(k2, 'A2', k3, 'A2')
  p.relie(k3, 'A2', alim, '-')

  p.note(
    'Démarrage étoile-triangle : -K1 et -K2 (étoile) démarrent le moteur ; après 8 s, -K4 coupe -K2 et enclenche -K3 (triangle). Moteur à câbler en triangle sous 400 V (plaque 400/690 V). -F1 est sur les enroulements : réglage 0,58 × In, soit environ 17 A.',
    520, 0,
  )
  p.note(
    'Exemple simplifié. Sur une vraie machine, l’arrêt d’urgence suit l’analyse de risques (souvent avec un module de sécurité). Avant toute intervention : consignation et VAT (NF C 18-510) par une personne habilitée.',
    360, 940,
  )
  return p.projet('Démarrage étoile-triangle', 'Exemples')
}

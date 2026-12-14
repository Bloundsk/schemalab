// Les deux circuits hydrauliques du simulateur, avec les mêmes repères que sur leur dessin.
import { plan } from './plan.ts'

export const NOM_VERIN = 'Hydraulique — vérin et distributeur 4/3'
export const NOM_MOTEUR = 'Hydraulique — moteur et centre ouvert'

function circuit(moteur: boolean) {
  const p = plan('hydraulique')
  const sortie = moteur
    ? p.pose('moteur-hydraulique', 270, 0, { repere: '-M1' })
    : p.pose('verin-double', 240, 0, { repere: '-V1' })
  const distributeur = p.pose('distributeur-43-electrique', 200, 160, { repere: '-D1', proprietes: { centre: moteur ? 'tandem' : 'fermé' } })
  const etrangleur = p.pose('regulateur-debit', 190, moteur ? 280 : 60, { repere: '-R1' })
  const pompe = p.pose('pompe', 40, 440, { repere: '-PU1' })
  const reservoir = p.pose('reservoir', 50, 600, { repere: '-T1' })
  const filtre = p.pose('filtre', 50, 340, { repere: '-F1' })
  const limiteur = p.pose('limiteur-pression', 160, 420, { repere: '-L1', proprietes: { valeur: '120 bar' } })
  const manometre = p.pose('manometre', -40, 250, { repere: '-G1' })
  const retour = p.pose('reservoir', 260, 600, { repere: '-T1' })

  p.relie(reservoir, 'T', pompe, 'S', 'retour')
  p.relie(pompe, 'P', filtre, 'B', 'pression')
  p.relie(filtre, 'A', limiteur, 'P', 'pression')
  p.relie(filtre, 'A', manometre, 'P', 'pression')
  p.relie(limiteur, 'T', retour, 'T', 'retour')
  p.relie(distributeur, 'T', retour, 'T', 'retour')
  if (moteur) {
    p.relie(filtre, 'A', etrangleur, 'A', 'pression')
    p.relie(etrangleur, 'B', distributeur, 'P', 'pression')
    p.relie(distributeur, 'A', sortie, 'A', 'pression')
    p.relie(distributeur, 'B', sortie, 'B', 'pression')
    p.note('Moteur : au repos, le distributeur à centre ouvert (tandem) renvoie la pompe au réservoir.', 420, 0)
  } else {
    p.relie(filtre, 'A', distributeur, 'P', 'pression')
    const manometrePiston = p.pose('manometre', 110, 60, { repere: '-G2' })
    p.relie(distributeur, 'A', etrangleur, 'A', 'pression')
    p.relie(etrangleur, 'B', sortie, 'A', 'pression')
    p.relie(etrangleur, 'B', manometrePiston, 'P', 'pression')
    p.relie(distributeur, 'B', sortie, 'B', 'pression')
    p.note('Vérin : -L1 limite la pression, -R1 limite le débit donc la vitesse de la tige.', 420, 0)
  }
  p.note('Avant intervention : consigner, mettre hors pression, caler la charge et vérifier 0 bar sur -G1.', 420, 100)
  return p.projet(moteur ? NOM_MOTEUR : NOM_VERIN, 'Exemples')
}

export const verinHydraulique = () => circuit(false)
export const moteurHydraulique = () => circuit(true)

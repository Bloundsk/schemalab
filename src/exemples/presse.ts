import { plan } from './plan.ts'

export function presse() {
  const p = plan('hydraulique')
  const verin = p.pose('verin-double', 240, 0, { repere: '-MM1' })
  const distributeur = p.pose('distributeur-43-electrique', 200, 140, { repere: '-QM1' })
  const antiRetour = p.pose('clapet', 250, 360, { repere: '-RM2' })
  const pompe = p.pose('pompe', 240, 460, { repere: '-GP1' })
  const crepine = p.pose('filtre', 250, 560, { repere: '-HQ1' })
  const bacAspiration = p.pose('reservoir', 250, 660, { repere: '-CM1' })

  const limiteur = p.pose('limiteur-pression', 100, 360, { repere: '-RM1', proprietes: { valeur: '180 bar' } })
  const bacLimiteur = p.pose('reservoir', 100, 480, { repere: '-CM1' })

  // Soupape de sécurité propre à l'accumulateur.
  const securite = p.pose('limiteur-pression', -40, 360, { repere: '-RM3', proprietes: { valeur: '200 bar' } })
  const bacSecurite = p.pose('reservoir', -40, 480, { repere: '-CM1' })

  const filtreRetour = p.pose('filtre', 330, 280, { repere: '-HQ2' })
  const bacRetour = p.pose('reservoir', 330, 400, { repere: '-CM1' })

  const accumulateur = p.pose('accumulateur', 420, 240, { repere: '-CM2' })
  const manometre = p.pose('manometre', 490, 240, { repere: '-PG1' })
  const decharge = p.pose('robinet', 560, 360, { repere: '-QM2', proprietes: {} })
  const bacDecharge = p.pose('reservoir', 560, 480, { repere: '-CM1' })

  p.relie(bacAspiration, 'T', crepine, 'B', 'retour')
  p.relie(crepine, 'A', pompe, 'S', 'retour')
  p.relie(pompe, 'P', antiRetour, 'A', 'pression')
  p.relie(antiRetour, 'B', distributeur, 'P', 'pression')
  p.relie(pompe, 'P', limiteur, 'P', 'pression')
  p.relie(antiRetour, 'B', securite, 'P', 'pression')
  p.relie(securite, 'T', bacSecurite, 'T', 'retour')
  p.relie(antiRetour, 'B', accumulateur, 'P', 'pression')
  p.relie(accumulateur, 'P', manometre, 'P', 'pression')
  p.relie(accumulateur, 'P', decharge, 'A', 'pression')
  p.relie(limiteur, 'T', bacLimiteur, 'T', 'retour')
  p.relie(decharge, 'B', bacDecharge, 'T', 'retour')
  p.relie(distributeur, 'A', verin, 'A', 'pression')
  p.relie(distributeur, 'B', verin, 'B', 'pression')
  p.relie(distributeur, 'T', filtreRetour, 'A', 'retour')
  p.relie(filtreRetour, 'B', bacRetour, 'T', 'retour')

  p.note('Presse : la pompe -GP1 met l’huile sous pression, le distributeur 4/3 fait sortir ou rentrer le vérin. -RM1 limite la pression, -RM3 protège l’accumulateur.', 420, 0)
  p.note(
    'Avant intervention : consigner, caler la charge, vider l’accumulateur par -QM2 et vérifier 0 bar sur -PG1.',
    420, 100,
  )
  return p.projet('Presse hydraulique', 'Exemples')
}

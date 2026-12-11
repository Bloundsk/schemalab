import { plan } from './plan.ts'

export function alimentation() {
  const p = plan('electronique')
  const entree = p.pose('connecteur', 0, 80, { repere: '-J1', proprietes: { valeur: 'Entrée 30 V', role: 'Entrée' } })
  const fusible = p.pose('fusible-carte', 80, 80, { repere: '-F1' })
  const diode = p.pose('diode', 180, 80, { repere: '-D1' })
  const c1 = p.pose('condensateur-polarise', 260, 120, { repere: '-C1', rotation: 90 })
  const regulateur = p.pose('regulateur', 340, 80, { repere: '-U1' })
  const c2 = p.pose('condensateur', 440, 120, { repere: '-C2', rotation: 90 })
  const r1 = p.pose('resistance', 520, 120, { repere: '-R1', rotation: 90, proprietes: { valeur: '2,2 kΩ' } })
  const led = p.pose('led', 520, 200, { repere: '-D2', rotation: 90 })
  const sortie = p.pose('connecteur', 620, 80, { repere: '-J2', rotation: 180, proprietes: { valeur: 'Sortie 24 V' } })

  const masse = (x: number, y: number) => p.pose('masse', x, y)

  p.relie(entree, '1', fusible, '1')
  p.relie(fusible, '2', diode, 'A')
  p.relie(diode, 'K', regulateur, 'IN')
  p.relie(diode, 'K', c1, '+')
  p.relie(regulateur, 'OUT', sortie, '2')
  p.relie(regulateur, 'OUT', c2, '1')
  p.relie(regulateur, 'OUT', r1, '1')
  p.relie(r1, '2', led, 'A')

  p.relie(entree, '2', masse(40, 160), 'GND')
  p.relie(c1, '-', masse(260, 200), 'GND')
  p.relie(regulateur, 'GND', masse(360, 180), 'GND')
  p.relie(c2, '2', masse(440, 200), 'GND')
  p.relie(led, 'K', masse(520, 280), 'GND')
  p.relie(sortie, '1', masse(580, 160), 'GND')

  p.note('Alimentation 24 V : fusible, diode contre l’inversion de polarité, régulateur 7824, LED témoin.', 0, 0)
  p.note('Avant de toucher la carte : couper l’alimentation et décharger les condensateurs.', 0, 340)
  return p.projet('Alimentation 24 V', 'Exemples')
}

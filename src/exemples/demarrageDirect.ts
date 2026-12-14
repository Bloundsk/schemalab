// Démarrage direct, un sens : puissance à gauche, commande entre L3 et le neutre à droite.
import { plan } from './plan.ts'

export function demarrageDirect() {
  const p = plan('electrique')
  const reseau = p.pose('reseau', 100, 0, { repere: '-W1', proprietes: { valeur: '3 × 400 V + N' } })
  const q1 = p.pose('sectionneur', 100, 140, { repere: '-Q1' })
  const km1 = p.pose('contacts-puissance', 100, 300, { repere: '-KM1' })
  const f1 = p.pose('relais-thermique', 100, 460, { repere: '-F1' })
  const moteur = p.pose('moteur', 100, 600, { repere: '-M3' })
  const terre = p.pose('terre', 220, 680)

  // Contact auxiliaire du sectionneur : sans lui, le moteur redémarrerait seul à la refermeture de -Q1.
  const auxQ1 = p.pose('contact-no', 400, 60, { repere: '-Q1' })
  const nf = p.pose('contact-thermique', 400, 140, { repere: '-F1' })
  const s0 = p.pose('arret-urgence', 400, 220, { repere: '-S0' })
  const s1 = p.pose('bp-nf', 400, 300, { repere: '-S1', proprietes: { valeur: 'Arrêt' } })
  const s2 = p.pose('bp-no', 400, 400, { repere: '-S2', proprietes: { valeur: 'Marche' } })
  const aux = p.pose('contact-no', 500, 400, { repere: '-KM1' })
  const bobine = p.pose('bobine-contacteur', 400, 500, { repere: '-KM1', proprietes: { valeur: '230 V AC' } })
  const no = p.pose('contact-thermique-no', 620, 140, { repere: '-F1' })
  const h1 = p.pose('voyant', 620, 500, { repere: '-H1', proprietes: { valeur: 'Défaut' } })
  const h2 = p.pose('voyant', 720, 500, { repere: '-H2', proprietes: { valeur: 'Tension' } })

  p.relie(reseau, 'L1', q1, '1')
  p.relie(reseau, 'L2', q1, '3')
  p.relie(reseau, 'L3', q1, '5')
  p.relie(q1, '2', km1, '1')
  p.relie(q1, '4', km1, '3')
  p.relie(q1, '6', km1, '5')
  p.relie(km1, '2', f1, '1')
  p.relie(km1, '4', f1, '3')
  p.relie(km1, '6', f1, '5')
  p.relie(f1, '2', moteur, 'U1')
  p.relie(f1, '4', moteur, 'V1')
  p.relie(f1, '6', moteur, 'W1')
  p.relie(moteur, 'PE', terre, 'PE')

  p.relie(reseau, 'L3', auxQ1, '13', undefined, [[160, 50], [420, 50]])
  p.relie(auxQ1, '14', nf, '95')
  p.relie(reseau, 'L3', no, '97', undefined, [[160, 50], [640, 50]])
  // -H2 : présence tension, pris directement sur l'alimentation, en amont de -Q1.
  p.relie(reseau, 'L3', h2, 'X1', undefined, [[160, 50], [740, 50]])
  p.relie(nf, '96', s0, '11')
  p.relie(s0, '12', s1, '11')
  p.relie(s1, '12', s2, '13')
  p.relie(s1, '12', aux, '13')
  p.relie(s2, '14', bobine, 'A1')
  p.relie(aux, '14', bobine, 'A1')
  p.relie(no, '98', h1, 'X1')
  p.relie(reseau, 'N', bobine, 'A2')
  p.relie(reseau, 'N', h1, 'X2')
  p.relie(reseau, 'N', h2, 'X2')

  p.note('-S2 démarre -KM1, qui se maintient par son contact. -H2 signale que l’installation est sous tension, même -Q1 ouvert. -S1 arrête, -S0 est l’arrêt d’urgence. -Q1 ouvert coupe aussi la commande. -F1 déclenché coupe -KM1 et allume -H1.', 100, 760)
  return p.projet('Démarrage direct 1 sens (Q1, KM1, F1)', 'Exemples')
}

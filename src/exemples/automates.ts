// Exemples d'automate : le même cycle marche/arrêt en Ladder (gabarit « type Siemens ») et en FBD (gabarit « type Crouzet »),
// puis un aller-retour de vérin en Grafcet.
import type { ContenuProjet } from '../lib/projets.ts'
import type { Bloc, Programme } from '../model/programme.ts'
import { programmeVide } from '../model/programme.ts'
import { schemaVide } from '../model/schemaDoc.ts'

const doc = (programme: Programme) => ({ ...schemaVide('automate'), programme })

function commenter(p: Programme, textes: Record<string, string>): Programme {
  return { ...p, entreesSorties: p.entreesSorties.map((x) => ({ ...x, commentaire: textes[x.adresse] ?? x.commentaire })) }
}

export function ladderMarcheArret(): ContenuProjet {
  const p = commenter(programmeVide('ladder', 'siemens', 2, 2), {
    'I0.0': 'Bouton Marche (contact NO)',
    'I0.1': 'Bouton Arrêt (contact NF : vrai tant qu’on n’appuie pas)',
    'Q0.0': 'Contacteur moteur',
    'Q0.1': 'Voyant « en régime » (5 s après la marche)',
  })
  p.reseaux = [
    {
      id: 'r1',
      commentaire: 'Auto-maintien : Marche lance le moteur, il reste en marche jusqu’à Arrêt.',
      logique: [
        { id: 'c1', t: 'parallele', branches: [[{ id: 'c2', t: 'contact', variable: 'I0.0' }], [{ id: 'c3', t: 'contact', variable: 'Q0.0' }]] },
        { id: 'c4', t: 'contact', variable: 'I0.1' },
      ],
      sorties: [{ id: 's1', t: 'bobine', variable: 'Q0.0' }],
    },
    {
      id: 'r2',
      commentaire: 'Temporisation de 5 s : elle compte tant que le moteur est en marche.',
      logique: [{ id: 'c5', t: 'contact', variable: 'Q0.0' }],
      sorties: [{ id: 's2', t: 'tempo', variable: 'T1', type: 'TON', delai: 5000 }],
    },
    { id: 'r3', commentaire: 'Le voyant s’allume quand la temporisation est écoulée.', logique: [{ id: 'c6', t: 'contact', variable: 'T1' }], sorties: [{ id: 's3', t: 'bobine', variable: 'Q0.1' }] },
  ]
  return { nom: 'Marche/arrêt en Ladder', machine: 'Exemples', doc: doc(p) }
}

export function fbdMarcheArret(): ContenuProjet {
  const p = commenter(programmeVide('fbd', 'crouzet', 2, 2), {
    I1: 'Bouton Marche (contact NO)',
    I2: 'Bouton Arrêt (contact NF : vrai tant qu’on n’appuie pas)',
    Q1: 'Contacteur moteur',
    Q2: 'Voyant « en régime » (5 s après la marche)',
  })
  const b = (id: string, type: Bloc['type'], reste: Partial<Bloc> = {}): Bloc => ({ id, type, entrees: [], ...reste })
  p.blocs = [
    b('marche', 'ENTREE', { variable: 'I1' }),
    b('arret', 'ENTREE', { variable: 'I2' }),
    b('retour', 'ENTREE', { variable: 'Q1' }),
    b('ou', 'OU', { entrees: ['marche', 'retour'], commentaire: 'Marche OU maintien' }),
    b('et', 'ET', { entrees: ['ou', 'arret'], commentaire: 'ET pas d’arrêt' }),
    b('moteur', 'SORTIE', { variable: 'Q1', entrees: ['et'] }),
    b('tempo', 'TON', { delai: 5000, entrees: ['et'] }),
    b('voyant', 'SORTIE', { variable: 'Q2', entrees: ['tempo'] }),
  ]
  return { nom: 'Marche/arrêt en FBD', machine: 'Exemples', doc: doc(p) }
}

export function grafcetVerin(): ContenuProjet {
  const p = commenter(programmeVide('grafcet', 'crouzet', 3, 2), {
    I1: 'Départ cycle',
    I2: 'Fin de course : vérin sorti',
    I3: 'Fin de course : vérin rentré',
    Q1: 'Distributeur : sortir le vérin',
    Q2: 'Distributeur : rentrer le vérin',
  })
  p.etapes = [
    { id: 'e0', numero: 0, nom: 'Attente', initiale: true, actions: [] },
    { id: 'e1', numero: 1, nom: 'Sortie', actions: ['Q1'] },
    { id: 'e2', numero: 2, nom: 'Retour', actions: ['Q2'] },
  ]
  p.transitions = [
    { id: 't1', de: ['e0'], vers: ['e1'], condition: 'I1 ET I3', commentaire: 'Départ cycle et vérin rentré' },
    { id: 't2', de: ['e1'], vers: ['e2'], condition: 'I2 ET tempo(1 s)', commentaire: 'Vérin sorti depuis 1 s' },
    { id: 't3', de: ['e2'], vers: ['e0'], condition: 'I3', commentaire: 'Vérin rentré' },
  ]
  return { nom: 'Aller-retour d’un vérin en Grafcet', machine: 'Exemples', doc: doc(p) }
}

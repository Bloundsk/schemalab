// Symboles électroniques dessinés d'après l'IEC 60617 (représentation simplifiée).
import { bas, droite, fabrique, gauche, haut, P, Plein, T, type Anim, type Symbole } from './commun.tsx'

const s = fabrique('electronique')

const valeur = (defaut: string, libelle = 'Valeur') => [{ cle: 'valeur', libelle, defaut }]

/** Composant à deux pattes, horizontal. */
const deux = (a: string, b: string) => [gauche(a, 20), droite(b, 20, 60)]
const diode = <P d="M0 20H22 M22 11V29L38 20Z M38 11V29 M38 20H60" />

const transistor = (fleche: string) => (
  <>
    <P d="M0 30H20 M20 16V44 M20 24L40 12V0 M20 36L40 48V60" />
    <circle cx={30} cy={30} r={20} />
    <Plein d={fleche} />
  </>
)
const troisPattes = (g: string, h: string, b: string) => [gauche(g, 30), haut(h, 40), bas(b, 40, 60)]

function circuitIntegre(): Symbole {
  const nombre = (p: Record<string, string>) => Number(p.broches) || 8
  const lignes = (p: Record<string, string>) => nombre(p) / 2
  const hauteur = (p: Record<string, string>) => lignes(p) * 20 + 20
  // Numérotation d'un boîtier DIP : on descend à gauche, on remonte à droite.
  const pattes = (p: Record<string, string>) =>
    Array.from({ length: nombre(p) }, (_, i) =>
      i < lignes(p)
        ? gauche(String(i + 1), 20 + i * 20)
        : droite(String(i + 1), 20 + (nombre(p) - 1 - i) * 20, 80),
    )
  return {
    type: 'circuit-integre',
    nom: 'Circuit intégré',
    domaine: 'electronique',
    prefixe: 'U',
    proprietes: [
      { cle: 'valeur', libelle: 'Référence', defaut: 'NE555' },
      { cle: 'broches', libelle: 'Nombre de broches', defaut: '8', choix: ['4', '6', '8', '14', '16', '20', '28', '40'] },
    ],
    taille: (p) => ({ l: 80, h: hauteur(p) }),
    broches: pattes,
    dessin: (p) => (
      <>
        <rect x={15} y={8} width={50} height={hauteur(p) - 16} />
        {pattes(p).map((b) => (
          <g key={b.id}>
            <P d={b.cote === 'gauche' ? `M0 ${b.y}H15` : `M65 ${b.y}H80`} />
            <T x={b.cote === 'gauche' ? 19 : 61} y={b.y + 3} ancre={b.cote === 'gauche' ? 'start' : 'end'} taille={8}>{b.id}</T>
          </g>
        ))}
      </>
    ),
  }
}

function connecteur(): Symbole {
  const nombre = (p: Record<string, string>) => Number(p.points) || 2
  const pattes = (p: Record<string, string>) => Array.from({ length: nombre(p) }, (_, i) => droite(String(i + 1), 20 + i * 20, 40))
  return {
    type: 'connecteur',
    nom: 'Connecteur',
    domaine: 'electronique',
    prefixe: 'J',
    proprietes: [
      { cle: 'valeur', libelle: 'Nom', defaut: '' },
      { cle: 'role', libelle: 'Rôle dans l’animation', defaut: 'Sortie', choix: ['Entrée', 'Sortie'] },
      { cle: 'points', libelle: 'Nombre de points', defaut: '2', choix: ['1', '2', '3', '4', '6', '8', '10', '16'] },
    ],
    taille: (p) => ({ l: 40, h: nombre(p) * 20 + 20 }),
    broches: pattes,
    dessin: (p) => (
      <>
        <rect x={5} y={8} width={20} height={nombre(p) * 20 + 4} />
        {pattes(p).map((b) => (
          <g key={b.id}>
            <P d={`M25 ${b.y}H40`} />
            <T x={15} y={b.y + 3} taille={8}>{b.id}</T>
          </g>
        ))}
      </>
    ),
  }
}

export const electroniques: Symbole[] = [
  s('resistance', 'Résistance', 'R', [60, 40], deux('1', '2'), (
    <>
      <P d="M0 20H14 M46 20H60" />
      <rect x={14} y={13} width={32} height={14} />
    </>
  ), { proprietes: valeur('1 kΩ') }),
  s('condensateur', 'Condensateur', 'C', [60, 40], deux('1', '2'), <P d="M0 20H26 M26 8V32 M34 8V32 M34 20H60" />, {
    proprietes: valeur('100 nF'),
  }),
  s('condensateur-polarise', 'Condensateur polarisé', 'C', [60, 40], deux('+', '-'), (
    <>
      <P d="M0 20H24 M36 20H60" />
      <rect x={24} y={8} width={4} height={24} />
      <Plein d="M32 8h4v24h-4Z" />
      <T x={14} y={14} taille={12}>+</T>
    </>
  ), { proprietes: valeur('470 µF / 50 V') }),
  s('bobine', 'Bobine (inductance)', 'L', [60, 40], deux('1', '2'), <P d="M0 20H12 a4.5 4.5 0 0 1 9 0 a4.5 4.5 0 0 1 9 0 a4.5 4.5 0 0 1 9 0 a4.5 4.5 0 0 1 9 0 H60" />, {
    proprietes: valeur('10 mH'),
  }),
  s('diode', 'Diode', 'D', [60, 40], deux('A', 'K'), diode, { proprietes: valeur('1N4007', 'Référence') }),
  s('led', 'LED (diode lumineuse)', 'D', [60, 40], deux('A', 'K'), (_p, a?: Anim) => (
    <>
      {a?.actif && <path className="remplissage jaune" d="M22 11V29L38 20Z" />}
      {diode}
      <P d="M30 10l7-8 M37 2l-5 1 M37 2l-1 5 M38 13l7-8 M45 5l-5 1 M45 5l-1 5" />
    </>
  ), { proprietes: valeur('verte', 'Couleur') }),
  s('zener', 'Diode Zener', 'D', [60, 40], deux('A', 'K'), (
    <>
      {diode}
      <P d="M38 11h-5 M38 29h5" />
    </>
  ), { proprietes: valeur('5,1 V', 'Tension Zener') }),
  s('npn', 'Transistor NPN', 'Q', [60, 60], troisPattes('B', 'C', 'E'), transistor('M37 46l-10-1l5-8Z'), {
    proprietes: valeur('BC547', 'Référence'),
  }),
  s('pnp', 'Transistor PNP', 'Q', [60, 60], troisPattes('B', 'C', 'E'), transistor('M22 37l10 1l-5 8Z'), {
    proprietes: valeur('BC557', 'Référence'),
  }),
  s('mosfet', 'Transistor MOSFET (canal N)', 'Q', [60, 60], troisPattes('G', 'D', 'S'), (
    <>
      <P d="M0 30H18 M18 18V42 M24 15V23 M24 26V34 M24 37V45 M24 19H40V0 M24 41H40V60 M24 30H40V41" />
      <Plein d="M25 30l8-4v8Z" />
    </>
  ), { proprietes: valeur('IRF540', 'Référence') }),
  s('regulateur', 'Régulateur de tension', 'U', [80, 60], [gauche('IN', 20), droite('OUT', 20, 80), bas('GND', 40, 60)], (
    <>
      <P d="M0 20H15 M65 20H80 M40 40V60" />
      <rect x={15} y={5} width={50} height={35} />
      <T x={19} y={23} ancre="start" taille={8}>IN</T>
      <T x={61} y={23} ancre="end" taille={8}>OUT</T>
      <T x={40} y={36} taille={8}>GND</T>
    </>
  ), { proprietes: valeur('7824', 'Référence') }),
  s('optocoupleur', 'Optocoupleur', 'U', [100, 60], [gauche('A', 10), gauche('K', 50), droite('C', 10, 100), droite('E', 50, 100)], (
    <>
      <rect x={15} y={2} width={70} height={56} />
      <P d="M0 10H30V22 M22 22H38L30 36Z M22 36H38 M30 36V50H0" />
      <P d="M42 26h12 M54 26l-5-3v6Z M42 34h12 M54 34l-5-3v6Z" />
      <P d="M100 10H78L64 24V36L78 50H100 M64 18V42" />
    </>
  ), { proprietes: valeur('PC817', 'Référence') }),
  s('relais-carte', 'Relais (sur carte)', 'K', [80, 60], [gauche('A1', 10), gauche('A2', 50), droite('COM', 50, 80), droite('NO', 10, 80)], (
    <>
      <P d="M0 10H20V20 M20 40V50H0 M80 50H60V40 L48 20 M80 10H60V20" />
      <rect x={10} y={20} width={20} height={20} />
      <P d="M30 30H52" pointille />
    </>
  ), { proprietes: valeur('24 V', 'Tension de bobine') }),
  circuitIntegre(),
  connecteur(),
  s('quartz', 'Quartz', 'Y', [60, 40], deux('1', '2'), (
    <>
      <P d="M0 20H20 M20 9V31 M40 9V31 M40 20H60" />
      <rect x={25} y={10} width={10} height={20} />
    </>
  ), { proprietes: valeur('16 MHz', 'Fréquence') }),
  s('fusible-carte', 'Fusible', 'F', [60, 40], deux('1', '2'), (
    <>
      <P d="M0 20H60" />
      <rect x={14} y={13} width={32} height={14} />
    </>
  ), { proprietes: valeur('1 A', 'Calibre') }),
  s('masse', 'Masse', '', [40, 40], [haut('GND', 20)], <P d="M20 0V20 M7 20H33 M7 20l-5 9 M16 20l-5 9 M25 20l-5 9 M33 20l-5 9" />),
]

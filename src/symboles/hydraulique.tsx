// Symboles hydrauliques dessinés d'après l'ISO 1219-1 (représentation simplifiée).
import { bas, fabrique, gauche, haut, P, Plein, T, type Anim, type Proprietes, type Symbole } from './commun.tsx'

const s = fabrique('hydraulique')

const pression = (defaut: string) => ({ cle: 'valeur', libelle: 'Pression de réglage', defaut })
const centre = { cle: 'centre', libelle: 'Position centrale', defaut: 'fermé', choix: ['fermé', 'ouvert', 'tandem'] }

const ressort = (x: number, y: number) => <P d={`M${x} ${y}l3-6l4 12l4-12l4 12l3-6`} />
const bobine = (x: number, y: number) => (
  <>
    <rect x={x} y={y - 9} width={18} height={18} />
    <P d={`M${x} ${y + 9}l18-18`} />
  </>
)
const levier = (x: number, y: number) => (
  <>
    <P d={`M${x + 18} ${y}H${x + 6}L${x + 2} ${y - 12}`} />
    <circle cx={x + 2} cy={y - 14} r={2.5} />
  </>
)

// Cases d'un distributeur : x = bord gauche d'une case de 40, entre y = 20 et y = 60.
const passant = (x: number) => (
  <>
    <P d={`M${x + 10} 60V20 M${x + 30} 20V60`} />
    <Plein d={`M${x + 10} 20l-4 9h8Z M${x + 30} 60l-4-9h8Z`} />
  </>
)
const croise = (x: number) => (
  <>
    <P d={`M${x + 10} 60L${x + 30} 20 M${x + 10} 20L${x + 30} 60`} />
    <Plein d={`M${x + 30} 20l-8 6l7 3Z M${x + 30} 60l-1-9l-7 3Z`} />
  </>
)
const bouche = (x: number, y: number, vers: 1 | -1) => `M${x} ${y}v${10 * vers} M${x - 4} ${y + 10 * vers}h8`
function milieu(x: number, type: string) {
  const [a, b] = [x + 10, x + 30]
  if (type === 'ouvert') return <P d={`M${a} 20V60 M${b} 20V60 M${a} 40H${b}`} />
  if (type === 'tandem') return <P d={`${bouche(a, 20, 1)} ${bouche(b, 20, 1)} M${a} 60V47H${b}V60`} />
  return <P d={`${bouche(a, 20, 1)} ${bouche(b, 20, 1)} ${bouche(a, 60, -1)} ${bouche(b, 60, -1)}`} />
}

/** Orifices placés sous la case de repos : A et B en haut, P et T en bas. */
const orifices = (x: number) => [haut('A', x), haut('B', x + 20), bas('P', x, 80), bas('T', x + 20, 80)]
const raccords = (x: number) => (
  <>
    <P d={`M${x} 0V20 M${x + 20} 0V20 M${x} 80V60 M${x + 20} 80V60`} />
    <T x={x - 3} y={10} ancre="end" taille={8}>A</T>
    <T x={x + 23} y={10} ancre="start" taille={8}>B</T>
    <T x={x - 3} y={76} ancre="end" taille={8}>P</T>
    <T x={x + 23} y={76} ancre="start" taille={8}>T</T>
  </>
)

function distributeur42(type: string, nom: string, commande: typeof bobine): Symbole {
  return s(type, nom, 'QM', [120, 80], orifices(70), (_p, a) => (
    <>
      {a && <rect className="remplissage" x={a.texte === 'actionné' ? 20 : 60} y={20} width={40} height={40} />}
      <rect x={20} y={20} width={40} height={40} />
      <rect x={60} y={20} width={40} height={40} />
      {croise(20)}
      {passant(60)}
      {commande(2, 40)}
      {ressort(100, 40)}
      {raccords(70)}
    </>
  ))
}

function distributeur43(type: string, nom: string, electrique: boolean): Symbole {
  return s(type, nom, 'QM', [160, 80], orifices(70), (p: Proprietes, a?: Anim) => (
    <>
      {a && <rect className="remplissage" x={a.texte === 'gauche' ? 20 : a.texte === 'droite' ? 100 : 60} y={20} width={40} height={40} />}
      <rect x={20} y={20} width={40} height={40} />
      <rect x={60} y={20} width={40} height={40} />
      <rect x={100} y={20} width={40} height={40} />
      {passant(20)}
      {milieu(60, p.centre ?? 'fermé')}
      {croise(100)}
      {electrique ? bobine(2, 32) : levier(2, 32)}
      {ressort(2, 52)}
      {electrique && bobine(140, 32)}
      {ressort(140, 52)}
      {raccords(70)}
    </>
  ), { proprietes: [centre] })
}

const tourne = (cx: number, cy: number, r: number) => (
  <g className="tourne" style={{ transformOrigin: `${cx}px ${cy}px` }}>
    <circle cx={cx} cy={cy + r} r={2.5} fill="currentColor" stroke="none" />
  </g>
)
const rond = (triangle: string, a?: Anim) => (
  <>
    <P d="M30 0V12 M30 60V48" />
    <circle cx={30} cy={30} r={18} />
    <Plein d={triangle} />
    {a?.actif && tourne(30, 30, 12)}
  </>
)

export const hydrauliques: Symbole[] = [
  s('reservoir', 'Réservoir', 'CM', [40, 40], [haut('T', 20)], <P d="M20 0V30 M5 20V36H35V20" />),
  s('pompe', 'Pompe', 'GP', [60, 60], [haut('P', 30), bas('S', 30, 60)], (_p, a) => rond('M30 12l-7 10h14Z', a), {
    proprietes: [{ cle: 'valeur', libelle: 'Débit', defaut: '20 L/min' }],
  }),
  s('moteur-hydraulique', 'Moteur hydraulique', 'MM', [60, 60], [haut('A', 30), bas('B', 30, 60)], (_p, a) => rond('M30 23l-7-10h14Z', a)),
  s('limiteur-pression', 'Limiteur de pression', 'RM', [60, 60], [haut('P', 20), bas('T', 20, 60)], (
    <>
      <P d="M20 0V15 M20 60V45" />
      <rect x={10} y={15} width={30} height={30} />
      <P d="M31 18V42" />
      <Plein d="M31 42l-4-8h8Z" />
      <P d="M20 8H4V30H10" pointille />
      {ressort(40, 30)}
      <T x={25} y={10} ancre="start" taille={8}>P</T>
      <T x={25} y={58} ancre="start" taille={8}>T</T>
    </>
  ), { proprietes: [pression('180 bar')] }),
  s('reducteur-pression', 'Réducteur de pression', 'RM', [60, 60], [haut('P', 20), bas('A', 20, 60)], (
    <>
      <P d="M20 0V60" />
      <rect x={5} y={15} width={30} height={30} />
      <Plein d="M20 45l-4-8h8Z" />
      <P d="M20 52H2V30H5" pointille />
      {ressort(35, 30)}
      <T x={25} y={10} ancre="start" taille={8}>P</T>
      <T x={25} y={58} ancre="start" taille={8}>A</T>
    </>
  ), { proprietes: [pression('60 bar')] }),
  distributeur42('distributeur-42-manuel', 'Distributeur 4/2 à levier', levier),
  distributeur42('distributeur-42-electrique', 'Distributeur 4/2 électrique', bobine),
  distributeur43('distributeur-43-manuel', 'Distributeur 4/3 à levier', false),
  distributeur43('distributeur-43-electrique', 'Distributeur 4/3 électrique', true),
  s('clapet', 'Clapet anti-retour', 'RM', [40, 60], [haut('B', 20), bas('A', 20, 60)], (
    <>
      <P d="M20 0V23 M20 40V60 M9 29L20 40L31 29" />
      <circle cx={20} cy={30} r={7} />
    </>
  )),
  s('clapet-pilote', 'Clapet anti-retour piloté', 'RM', [60, 60], [haut('B', 30), bas('A', 30, 60), gauche('X', 40)], (
    <>
      <P d="M30 0V23 M30 40V60 M19 29L30 40L41 29" />
      <circle cx={30} cy={30} r={7} />
      <rect x={12} y={12} width={36} height={36} />
      <P d="M0 40H12" pointille />
      <T x={5} y={36} taille={8}>X</T>
    </>
  )),
  s('regulateur-debit', 'Régulateur de débit', 'RM', [40, 60], [haut('B', 20), bas('A', 20, 60)], (
    <>
      <P d="M20 0V60 M11 19Q20 30 11 41 M29 19Q20 30 29 41 M5 46L35 16" />
      <Plein d="M35 16l-9 3l6 6Z" />
    </>
  )),
  s('verin-simple', 'Vérin simple effet', 'MM', [140, 60], [bas('A', 20, 60)], (_p, a) => (
    <>
      <rect x={10} y={10} width={90} height={30} />
      <P d="M20 40V60" />
      <P d="M42 25l5-10l9 20l9-20l9 20l9-20l9 20l4-10" />
      <g transform={`translate(${(a?.position ?? 0) * 40} 0)`}>
        <P d="M35 10V40 M35 25H135" />
      </g>
    </>
  )),
  s('verin-double', 'Vérin double effet', 'MM', [140, 60], [bas('A', 20, 60), bas('B', 90, 60)], (_p, a) => (
    <>
      <rect x={10} y={10} width={90} height={30} />
      <P d="M20 40V60 M90 40V60" />
      <g transform={`translate(${(a?.position ?? 0) * 40} 0)`}>
        <P d="M40 10V40 M45 10V40 M45 22H135 M45 28H135 M135 22V28" />
      </g>
      <T x={15} y={55} ancre="end" taille={8}>A</T>
      <T x={95} y={55} ancre="start" taille={8}>B</T>
    </>
  )),
  s('accumulateur', 'Accumulateur', 'CM', [40, 60], [bas('P', 20, 60)], (_p, a) => (
    <>
      {a?.actif && <path className="remplissage rouge" d="M8 27H32V33a12 12 0 0 1-24 0Z" />}
      <P d="M20 60V45 M8 17a12 12 0 0 1 24 0V33a12 12 0 0 1-24 0Z M8 27H32" />
      <P d="M16 12H24L20 19Z" />
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Volume / gonflage', defaut: '1 L / 80 bar' }] }),
  s('robinet', 'Robinet d’isolement / de décharge', 'QM', [40, 60], [haut('A', 20), bas('B', 20, 60)], (_p, a) => (
    <>
      {a?.ferme === false && <path className="remplissage" d="M12 20H28L12 40H28Z" />}
      <P d="M20 0V20 M20 40V60 M12 20H28L12 40H28Z M20 30H34 M34 24V36" />
    </>
  )),
  s('filtre', 'Filtre', 'HQ', [40, 60], [haut('A', 20), bas('B', 20, 60)], (
    <>
      <P d="M20 0V14L36 30L20 46L4 30L20 14 M20 46V60" />
      <P d="M4 30H36" pointille />
    </>
  )),
  s('manometre', 'Manomètre', 'PG', [40, 60], [bas('P', 20, 60)], (
    <>
      <P d="M20 60V42 M12 36L27 21" />
      <circle cx={20} cy={28} r={14} />
      <Plein d="M28 20l-8 3l5 5Z" />
    </>
  )),
  s('pressostat', 'Pressostat', 'BP', [60, 60], [bas('P', 20, 60)], (
    <>
      <P d="M20 60V45 M5 15H55V45H5Z M12 38H20V26 M30 22H38V28L50 18 M38 40V34" />
      <P d="M20 30H42" pointille />
    </>
  ), { proprietes: [pression('120 bar')] }),
]

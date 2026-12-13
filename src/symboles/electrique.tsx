// Symboles électriques dessinés d'après l'IEC 60617 (représentation simplifiée).
import { bas, droite, fabrique, gauche, haut, P, T, type Anim, type Symbole } from './commun.tsx'

const s = fabrique('electrique')

const calibre = (defaut: string) => ({ cle: 'valeur', libelle: 'Calibre', defaut })
const tension = (defaut: string) => ({ cle: 'valeur', libelle: 'Tension', defaut })
const fonction = { cle: 'valeur', libelle: 'Fonction', defaut: '' }

/** Deux bornes verticales : un seul contact. */
const unipolaire = (a: string, b: string) => [haut(a, 20), bas(b, 20, 60)]
const numeros = (a: string, b: string) => (
  <>
    <T x={23} y={9} ancre="start" taille={8}>{a}</T>
    <T x={23} y={58} ancre="start" taille={8}>{b}</T>
  </>
)
/** Contact normalement ouvert : fermé = lame à la verticale. */
const NO = (a?: Anim) => (a?.ferme ? <P d="M20 0V60" /> : <P d="M20 0V20 M20 60V40 L9 19" />)
/** Contact normalement fermé : ouvert = lame écartée. */
const NF = (a?: Anim) => (a?.ferme === false ? <P d="M20 0V20H30 M20 60V40 L9 19" /> : <P d="M20 0V20H30 M20 60V40 L31 16" />)

/** Trois pôles côte à côte, bornes alignées d'un appareil à l'autre. */
const tripolaire = [haut('1', 20), haut('3', 40), haut('5', 60), bas('2', 20, 60), bas('4', 40, 60), bas('6', 60, 60)]
const poles = (fixe: (x: number) => string, a?: Anim) => (
  <>
    {[20, 40, 60].map((x) => (
      <P key={x} d={a?.ferme ? `M${x} 0V60 ${fixe(x)}` : `M${x} 0V20 M${x} 60V40 L${x - 10} 20 ${fixe(x)}`} />
    ))}
    <P d="M10 30H50" pointille />
  </>
)
const croix = (x: number) => `M${x - 4} 16l8 8 M${x + 4} 16l-8 8`

const bobine = (
  <>
    <P d="M20 0V18 M20 60V42" />
    <rect x={6} y={18} width={28} height={24} />
  </>
)

const capteur = (type: string, nom: string, signe: React.ReactNode) =>
  s(type, nom, 'B', [60, 60], [haut('+', 30), bas('-', 30, 60), droite('S', 30, 60)], (
    <>
      <P d="M30 0V10 M30 60V50 M50 30H60" />
      <rect x={10} y={10} width={40} height={40} />
      {signe}
      <T x={36} y={8} ancre="start" taille={8}>+</T>
      <T x={36} y={59} ancre="start" taille={8}>−</T>
    </>
  ))

function automate(type: string, nom: string, sens: 'entrees' | 'sorties'): Symbole {
  const nombre = (p: Record<string, string>) => Number(p.voies) || 8
  const lettre = sens === 'entrees' ? 'I' : 'Q'
  const hauteur = (n: number) => 40 + n * 20
  const voies = (n: number) => Array.from({ length: n }, (_, i) => ({ nom: `${lettre}${i + 1}`, y: 40 + i * 20 }))
  return {
    type,
    nom,
    domaine: 'electrique',
    prefixe: 'K',
    proprietes: [{ cle: 'voies', libelle: 'Nombre de voies', defaut: '8', choix: ['4', '8', '16'] }],
    taille: (p) => ({ l: 80, h: hauteur(nombre(p)) }),
    broches: (p) => [
      haut('L+', 20),
      haut('M', 60),
      ...voies(nombre(p)).map((v) => (sens === 'entrees' ? gauche(v.nom, v.y) : droite(v.nom, v.y, 80))),
    ],
    dessin: (p) => (
      <>
        <P d="M20 0V10 M60 0V10" />
        <rect x={10} y={10} width={60} height={hauteur(nombre(p)) - 10} />
        <T x={20} y={20} taille={8}>L+</T>
        <T x={60} y={20} taille={8}>M</T>
        <T x={40} y={32} taille={8}>{sens === 'entrees' ? 'Entrées' : 'Sorties'}</T>
        {voies(nombre(p)).map((v) => (
          <g key={v.nom}>
            <P d={sens === 'entrees' ? `M0 ${v.y}H10` : `M70 ${v.y}H80`} />
            <T x={sens === 'entrees' ? 14 : 66} y={v.y + 3} ancre={sens === 'entrees' ? 'start' : 'end'}>{v.nom}</T>
          </g>
        ))}
      </>
    ),
  }
}

export const electriques: Symbole[] = [
  s('reseau', 'Arrivée réseau', 'W', [120, 40], [bas('L1', 20, 40), bas('L2', 40, 40), bas('L3', 60, 40), bas('N', 80, 40), bas('PE', 100, 40)], (
    <>
      <P d="M20 24V40 M40 24V40 M60 24V40 M80 24V40 M100 24V40" />
      <rect x={10} y={4} width={100} height={20} />
      <T x={60} y={17}>L1 L2 L3 N PE</T>
    </>
  ), { proprietes: [tension('400 V')] }),
  s('sectionneur', 'Sectionneur', 'Q', [80, 60], tripolaire, (_p, a) => poles((x) => `M${x - 5} 20h10`, a), { proprietes: [calibre('32 A')] }),
  s('disjoncteur', 'Disjoncteur', 'Q', [80, 60], tripolaire, (_p, a) => poles(croix, a), { proprietes: [calibre('16 A')] }),
  s('disjoncteur-moteur', 'Disjoncteur moteur', 'Q', [80, 60], tripolaire, (_p, a) => (
    <>
      {poles(croix, a)}
      <rect x={62} y={38} width={16} height={16} />
      <T x={70} y={49} taille={8}>I&gt;</T>
    </>
  ), { proprietes: [calibre('9–14 A')] }),
  s('differentiel', 'Interrupteur différentiel', 'F', [60, 60], [haut('1', 20), haut('N', 40), bas('2', 20, 60), bas("N'", 40, 60)], (
    <>
      <P d="M20 0V20 M20 60V40 L10 20 M40 0V20 M40 60V40 L30 20" />
      <P d="M10 30H30" pointille />
      <ellipse cx={30} cy={48} rx={20} ry={5} />
      <T x={55} y={34} taille={8}>IΔ</T>
    </>
  ), { proprietes: [calibre('40 A / 30 mA')] }),
  s('fusible', 'Fusible', 'F', [40, 60], unipolaire('1', '2'), (
    <>
      <P d="M20 0V60" />
      <rect x={13} y={15} width={14} height={30} />
    </>
  ), { proprietes: [calibre('2 A')] }),
  s('bp-no', 'Bouton poussoir NO', 'S', [40, 60], unipolaire('13', '14'), (_p, a) => (
    <>
      {NO(a)}
      <P d="M3 23V37 M3 30H6" />
      <P d="M6 30H15" pointille />
      {numeros('13', '14')}
    </>
  ), { proprietes: [fonction] }),
  s('bp-nf', 'Bouton poussoir NF', 'S', [40, 60], unipolaire('11', '12'), (_p, a) => (
    <>
      {NF(a)}
      <P d="M3 23V37 M3 30H6" />
      <P d="M6 30H23" pointille />
      {numeros('11', '12')}
    </>
  ), { proprietes: [fonction] }),
  s('arret-urgence', 'Arrêt d’urgence (NF)', 'S', [40, 60], unipolaire('11', '12'), (_p, a) => (
    <>
      {NF(a)}
      <P d="M8 21A9 9 0 0 0 8 39Z" />
      <P d="M8 30H23" pointille />
      {numeros('11', '12')}
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Fonction', defaut: 'Arrêt d’urgence' }] }),
  s('selecteur', 'Sélecteur (commutateur)', 'S', [40, 60], unipolaire('13', '14'), (_p, a) => (
    <>
      {NO(a)}
      <P d="M2 23H7V37H12 M7 30H15" />
      {numeros('13', '14')}
    </>
  ), { proprietes: [fonction] }),
  s('bobine-contacteur', 'Bobine de contacteur', 'K', [40, 60], unipolaire('A1', 'A2'), (
    <>
      {bobine}
      {numeros('A1', 'A2')}
    </>
  ), { proprietes: [tension('24 V DC'), { cle: 'fonction', libelle: 'Fonction', defaut: '' }] }),
  s('contacts-puissance', 'Contacts de puissance (contacteur)', 'K', [80, 60], tripolaire, (_p, a) => poles((x) => `M${x} 12a4 4 0 0 1 0 8`, a), { suitBobine: true }),
  s('contact-no', 'Contact auxiliaire NO', 'K', [40, 60], unipolaire('13', '14'), (_p, a) => (
    <>
      {NO(a)}
      {numeros('13', '14')}
    </>
  ), { suitBobine: true }),
  s('contact-nf', 'Contact auxiliaire NF', 'K', [40, 60], unipolaire('21', '22'), (_p, a) => (
    <>
      {NF(a)}
      {numeros('21', '22')}
    </>
  ), { suitBobine: true }),
  s('relais', 'Bobine de relais', 'K', [40, 60], unipolaire('A1', 'A2'), (
    <>
      {bobine}
      {numeros('A1', 'A2')}
    </>
  ), { proprietes: [tension('24 V DC')] }),
  s('relais-thermique', 'Relais thermique', 'F', [80, 60], tripolaire, (
    <>
      <rect x={8} y={18} width={64} height={24} />
      {[20, 40, 60].map((x) => (
        <P key={x} d={`M${x} 0V23H${x - 7}V37H${x}V60`} />
      ))}
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Réglage', defaut: '12 A' }] }),
  s('contact-thermique', 'Contact du relais thermique (NF)', 'F', [40, 60], unipolaire('95', '96'), (_p, a) => (
    <>
      {NF(a)}
      <P d="M2 24H8V36H14" />
      <P d="M14 30H23" pointille />
      {numeros('95', '96')}
    </>
  )),
  s('contact-thermique-no', 'Contact du relais thermique (NO)', 'F', [40, 60], unipolaire('97', '98'), (_p, a) => (
    <>
      {NO(a)}
      <P d="M2 24H8V36H14" />
      <P d="M14 30H15" pointille />
      {numeros('97', '98')}
    </>
  )),
  s('bobine-tempo', 'Bobine temporisée (travail)', 'K', [40, 60], unipolaire('A1', 'A2'), (
    <>
      {bobine}
      <P d="M6 18H14V42H6 M6 18L14 42 M14 18L6 42" />
      {numeros('A1', 'A2')}
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Temporisation', defaut: '5 s' }] }),
  s('contact-tempo', 'Contact temporisé NO', 'K', [40, 60], unipolaire('17', '18'), (_p, a) => (
    <>
      {NO(a)}
      <P d="M3 30H14" pointille />
      <P d="M7 23Q0 30 7 37" />
      {numeros('17', '18')}
    </>
  ), { suitBobine: true }),
  s('contact-tempo-nf', 'Contact temporisé NF', 'K', [40, 60], unipolaire('55', '56'), (_p, a) => (
    <>
      {NF(a)}
      <P d="M3 30H23" pointille />
      <P d="M7 23Q0 30 7 37" />
      {numeros('55', '56')}
    </>
  ), { suitBobine: true }),
  s('fin-de-course', 'Fin de course', 'B', [40, 60], unipolaire('13', '14'), (_p, a) => (
    <>
      {NO(a)}
      <P d="M12 25L8 33L17 34" />
      {numeros('13', '14')}
    </>
  ), { proprietes: [fonction] }),
  capteur('capteur-inductif', 'Capteur inductif', <P d="M30 19L41 30L30 41L19 30Z M25 30h10" />),
  capteur('capteur-photo', 'Capteur photoélectrique', <P d="M18 22L32 34 M32 34l-6-1 M32 34l-1-6 M27 18L41 30 M41 30l-6-1 M41 30l-1-6" />),
  s('module-securite', 'Module de sécurité', 'K', [100, 80], [haut('A1', 20), haut('S11', 50), haut('13', 80), bas('A2', 20, 80), bas('S12', 50, 80), bas('14', 80, 80)], (
    <>
      <P d="M20 0V15 M50 0V15 M80 0V15 M20 80V65 M50 80V65 M80 80V65" />
      <rect x={8} y={15} width={84} height={50} />
      <T x={50} y={43}>SÉCURITÉ</T>
      <T x={20} y={26} taille={8}>A1</T>
      <T x={50} y={26} taille={8}>S11</T>
      <T x={80} y={26} taille={8}>13</T>
      <T x={20} y={62} taille={8}>A2</T>
      <T x={50} y={62} taille={8}>S12</T>
      <T x={80} y={62} taille={8}>14</T>
    </>
  )),
  automate('automate-entrees', 'Automate : carte d’entrées', 'entrees'),
  automate('automate-sorties', 'Automate : carte de sorties', 'sorties'),
  s('variateur', 'Variateur de vitesse', 'T', [80, 100], [haut('L1', 20), haut('L2', 40), haut('L3', 60), bas('U', 20, 100), bas('V', 40, 100), bas('W', 60, 100), gauche('DI1', 50)], (
    <>
      <P d="M20 0V20 M40 0V20 M60 0V20 M20 100V80 M40 100V80 M60 100V80 M0 50H10" />
      <rect x={10} y={20} width={60} height={60} />
      <P d="M10 80L70 20" />
      <T x={25} y={40} taille={12}>f1</T>
      <T x={56} y={70} taille={12}>f2</T>
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Puissance', defaut: '2,2 kW' }] }),
  s('moteur', 'Moteur triphasé', 'M', [80, 80], [haut('U1', 20), haut('V1', 40), haut('W1', 60), droite('PE', 50, 80)], (_p, a) => (
    <>
      <P d="M20 0V30 M40 0V24 M60 0V30 M66 50H80" />
      <circle cx={40} cy={50} r={26} />
      {a?.actif && <g className={a.sens === 'inverse' ? 'tourne inverse' : 'tourne'} style={{ transformOrigin: '40px 50px' }}><circle cx={40} cy={30} r={3} fill="currentColor" stroke="none" /></g>}
      <T x={40} y={50} taille={14}>M</T>
      <T x={40} y={64} taille={11}>3~</T>
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Puissance', defaut: '5,5 kW' }] }),
  s('moteur-6-bornes', 'Moteur étoile-triangle (6 bornes)', 'M', [80, 100], [haut('U1', 20), haut('V1', 40), haut('W1', 60), bas('W2', 20, 100), bas('U2', 40, 100), bas('V2', 60, 100), droite('PE', 50, 80)], (_p, a) => (
    <>
      <P d="M20 0V32 M40 0V24 M60 0V32 M20 100V68 M40 100V76 M60 100V68 M66 50H80" />
      <circle cx={40} cy={50} r={26} />
      {a?.actif && <g className="tourne" style={{ transformOrigin: '40px 50px' }}><circle cx={40} cy={30} r={3} fill="currentColor" stroke="none" /></g>}
      <T x={40} y={50} taille={14}>M</T>
      <T x={40} y={64} taille={11}>3~</T>
      <T x={16} y={9} ancre="end" taille={7}>U1</T>
      <T x={64} y={9} ancre="start" taille={7}>W1</T>
      <T x={16} y={98} ancre="end" taille={7}>W2</T>
      <T x={64} y={98} ancre="start" taille={7}>V2</T>
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Puissance', defaut: '15 kW' }] }),
  s('transformateur', 'Transformateur', 'T', [60, 80], [haut('1', 20), haut('2', 40), bas('3', 20, 80), bas('4', 40, 80)], (
    <>
      <P d="M20 0V17 M40 0V17 M20 80V63 M40 80V63" />
      <circle cx={30} cy={30} r={17} />
      <circle cx={30} cy={50} r={17} />
    </>
  ), { proprietes: [tension('400 V / 24 V')] }),
  s('alimentation-24v', 'Alimentation 24 V', 'T', [60, 80], [haut('L', 20), haut('N', 40), bas('+', 20, 80), bas('-', 40, 80)], (
    <>
      <P d="M20 0V15 M40 0V15 M20 80V65 M40 80V65" />
      <rect x={8} y={15} width={44} height={50} />
      <P d="M8 65L52 15" />
      <T x={20} y={35} taille={14}>~</T>
      <T x={40} y={58} taille={14}>=</T>
      <T x={16} y={78} ancre="end" taille={9}>+</T>
      <T x={44} y={78} ancre="start" taille={9}>−</T>
    </>
  ), { proprietes: [tension('24 V DC')] }),
  s('voyant', 'Voyant', 'P', [40, 60], unipolaire('X1', 'X2'), (
    <>
      <P d="M20 0V18 M20 60V42 M11.5 21.5l17 17 M28.5 21.5l-17 17" />
      <circle cx={20} cy={30} r={12} />
      {numeros('X1', 'X2')}
    </>
  ), { proprietes: [fonction] }),
  s('borne', 'Borne (bornier)', 'X', [40, 40], [haut('1', 20), bas('2', 20, 40)], (
    <>
      <P d="M20 0V15 M20 25V40" />
      <circle cx={20} cy={20} r={5} />
    </>
  ), { proprietes: [{ cle: 'valeur', libelle: 'Numéro de borne', defaut: '1' }] }),
  s('terre', 'Terre', '', [40, 40], [haut('PE', 20)], <P d="M20 0V20 M6 20H34 M11 27H29 M16 34H24" />),
]

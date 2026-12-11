// Le « colis » : les consignes envoyées à Claude avec l'image. Aucune IA n'est appelée par l'appli.
import { NOMS_LANGAGES, type Langage, type Modele } from '../model/programme.ts'
import { NOMS_DOMAINES, NATURES, type Domaine } from '../model/schemaDoc.ts'
import { proprietesParDefaut, symbolesDe } from '../symboles/index.ts'
import { FORMAT_IMPORT, NOMS_CONTENUS, type Contenu } from './format.ts'

export interface Demande {
  contenu: Contenu
  domaine: Domaine
  langage: Langage
  modele: Modele
  /** Nombre d'images jointes (pages d'un PDF comprises). */
  images: number
  /** Textes lus dans un fichier DWG/DXF : repères, étiquettes… */
  textesCao: string[]
  /** Précision de l'utilisateur (« la page 2 est le circuit de commande »). */
  precision: string
}

/** Les rappels de sécurité sont dans chaque colis, quoi qu'on importe. */
export const SECURITE = [
  'Tu ne donnes aucun conseil d’intervention, de réparation ni de mesure. Tu décris seulement ce que tu vois.',
  'Ne propose jamais de shunter, forcer ou contourner une sécurité (arrêt d’urgence, protecteur, barrière immatérielle).',
  'Tout défaut visible (brûlure, condensateur gonflé, soudure suspecte…) est seulement indicatif : il ne remplace pas la vérification par un professionnel.',
]

/** Liste des symboles que l'appli sait dessiner, avec leurs points de raccordement (« broches »). */
export function catalogue(domaine: Domaine): string {
  return symbolesDe(domaine)
    .map((s) => {
      const p = proprietesParDefaut(s)
      const broches = s.broches(p).map((b) => b.id).join(', ')
      const props = s.proprietes.map((c) => c.cle).join(', ')
      return `- ${s.type} : ${s.nom}${s.prefixe ? ` (repère -${s.prefixe}1…)` : ''} ; broches : ${broches}${props ? ` ; propriétés possibles : ${props}` : ''}`
    })
    .join('\n')
}

const SCHEMA_DESSIN = `{
  "format": "${FORMAT_IMPORT}",
  "contenu": "schema",
  "domaine": "electrique",
  "titre": "Nom court du schéma",
  "composants": [
    { "id": "c1", "type": "<un type de la liste>", "repere": "-Q1", "proprietes": { "calibre": "10 A" },
      "confiance": 0.9, "zone": { "page": 1, "x": 0.12, "y": 0.30, "l": 0.05, "h": 0.08 }, "remarque": "facultatif" }
  ],
  "liaisons": [
    { "de": { "composant": "c1", "broche": "2" }, "vers": { "composant": "c2", "broche": "1" }, "nature": "fil", "confiance": 0.8 }
  ],
  "defauts": [],
  "remarques": ["tout ce qui est illisible, ambigu ou que tu as dû deviner"]
}`

export const EXEMPLE_LADDER = `{
  "format": "${FORMAT_IMPORT}",
  "contenu": "programme",
  "domaine": "automate",
  "titre": "Marche/arrêt",
  "programme": {
    "langage": "ladder",
    "modele": "siemens",
    "entreesSorties": [
      { "adresse": "I0.0", "sens": "entree", "commentaire": "Marche" },
      { "adresse": "I0.1", "sens": "entree", "commentaire": "Arrêt" },
      { "adresse": "Q0.0", "sens": "sortie", "commentaire": "Moteur" }
    ],
    "reseaux": [
      { "id": "r1", "commentaire": "Auto-maintien",
        "logique": [
          { "id": "p1", "t": "parallele", "branches": [
            [ { "id": "k1", "t": "contact", "variable": "I0.0" } ],
            [ { "id": "k2", "t": "contact", "variable": "Q0.0" } ] ] },
          { "id": "k3", "t": "contact", "variable": "I0.1", "nf": true } ],
        "sorties": [ { "id": "s1", "t": "bobine", "variable": "Q0.0" } ] },
      { "id": "r2", "logique": [ { "id": "k4", "t": "contact", "variable": "Q0.0" } ],
        "sorties": [ { "id": "s2", "t": "tempo", "variable": "T1", "type": "TON", "delai": 5000 } ] }
    ]
  },
  "remarques": []
}`

const FORMAT_PROGRAMME: Record<Langage, string> = {
  ladder: `Ladder : "reseaux" est la liste des réseaux (barreaux) dans l'ordre. Chaque réseau a "logique" (suite de contacts en série) et "sorties" (1 à 6 : bobines, temporisations, compteurs).
- Contact : { "id", "t": "contact", "variable": "I0.0", "nf": true si contact repos (fermé au repos), "front": "montant" ou "descendant" si front }
- Contacts en parallèle : { "id", "t": "parallele", "branches": [ [contacts de la branche 1], [contacts de la branche 2] ] } (au moins 2 branches)
- Bobine : { "id", "t": "bobine", "variable": "Q0.0", "mode": "normal" | "nf" | "set" | "reset" }
- Temporisation : { "id", "t": "tempo", "variable": "T1", "type": "TON" | "TOF", "delai": durée en millisecondes }
- Compteur : { "id", "t": "compteur", "variable": "C1", "preset": 10, "reset": [contacts de remise à zéro] }
Exemple complet :
${EXEMPLE_LADDER}`,
  fbd: `FBD : "blocs" est la liste des blocs. Chaque bloc : { "id", "type", "entrees": [...], ... }.
- type : ENTREE (lit une variable : "variable"), SORTIE (écrit une variable : "variable", 1 entrée), CONSTANTE ("valeur" entière), ET, OU, XOU (2 à 8 entrées), NON (1 entrée), FRONT (1 entrée), TON et TOF (1 entrée, "delai" en millisecondes), CTU (2 entrées : comptage, remise à zéro ; "preset"), RS et SR (2 entrées : set, reset), COMPARE (1 entrée venant d'un CTU, "op" parmi > >= = <= <, "valeur").
- "entrees" : pour chaque entrée du bloc, l'"id" du bloc dont on prend la sortie, ou null si rien n'est relié.
Exemple de forme : { "langage": "fbd", "modele": "crouzet", "entreesSorties": [...], "blocs": [ { "id": "b1", "type": "ENTREE", "variable": "I1", "entrees": [] }, { "id": "b2", "type": "SORTIE", "variable": "Q1", "entrees": ["b1"] } ] }`,
  grafcet: `Grafcet : "etapes" : { "id", "numero", "nom", "initiale": true pour l'étape initiale, "actions": ["Q1", "M2"] (variables mises à 1 tant que l'étape est active) } et "transitions" : { "id", "de": [ids des étapes avant], "vers": [ids des étapes après], "condition": "I1 ET NON I2", "commentaire" }.
Dans une condition : ET, OU, NON, parenthèses, tempo(3 s) pour une temporisation depuis l'activation de l'étape, front(I1) pour un front montant. Une condition vide veut dire « toujours vraie ».
Exemple de forme : { "langage": "grafcet", "modele": "crouzet", "entreesSorties": [...], "etapes": [ { "id": "e0", "numero": 0, "initiale": true, "actions": [] }, { "id": "e1", "numero": 1, "actions": ["Q1"] } ], "transitions": [ { "id": "t1", "de": ["e0"], "vers": ["e1"], "condition": "I1" }, { "id": "t2", "de": ["e1"], "vers": ["e0"], "condition": "I2" } ] }`,
}

export function consignes(d: Demande): string {
  const lignes: string[] = []
  lignes.push(
    `Tu aides un technicien de maintenance industrielle. Tu reçois ${d.images > 1 ? `${d.images} images` : 'une image'} (${NOMS_CONTENUS[d.contenu].toLowerCase()}). Tu dois la transcrire en données structurées pour l'application SchémaLab, qui les fera vérifier par la personne avant de les enregistrer.`,
    '',
    'RÈGLES (obligatoires)',
    ...SECURITE.map((s) => `- ${s}`),
    '- Ne devine pas : si un élément est illisible ou ambigu, mets une "confiance" basse (entre 0 et 1) et explique-le dans "remarques". Un élément douteux signalé vaut mieux qu’un élément faux présenté comme sûr.',
    '- N’invente aucun élément absent de l’image.',
    '',
  )

  if (d.contenu === 'programme') {
    lignes.push(
      `TÂCHE : transcrire le programme d'automate visible (${NOMS_LANGAGES[d.langage]}, gabarit « ${d.modele === 'siemens' ? 'type Siemens, adresses I0.0 Q0.0 M0.0' : 'type Crouzet, adresses I1 Q1 M1'} »).`,
      'Reprends les adresses telles qu’elles sont écrites. Relève la table des entrées/sorties (adresse, sens, commentaire) en plus du programme.',
      '',
      `FORMAT DU PROGRAMME (champ "programme") :`,
      FORMAT_PROGRAMME[d.langage],
      '',
      'Le bloc doit avoir "contenu": "programme" et "domaine": "automate". Les champs "composants" et "liaisons" restent vides.',
    )
  } else {
    const nature = d.domaine === 'hydraulique' ? 'pression, retour ou pilotage' : d.domaine === 'electronique' ? 'piste' : 'fil'
    lignes.push(
      `TÂCHE : transcrire ce ${d.contenu === 'carte' ? 'montage électronique ou cette carte' : 'schéma'} (domaine : ${NOMS_DOMAINES[d.domaine].toLowerCase()}) : les composants, leurs repères et valeurs, et les liaisons entre leurs broches.`,
      'Utilise EXCLUSIVEMENT les "type" et les noms de broches de la liste ci-dessous. Si un composant n’y figure pas, prends le plus proche, mets une confiance basse et explique-le dans "remarque".',
      `- "repere" : le repère écrit sur le schéma (-Q1, -K1, R12, C3…) ; chaîne vide s'il n'y en a pas.`,
      `- "proprietes" : valeurs lues (calibre, tension, résistance, marquage du composant…), en texte.`,
      `- "zone" : où se trouve l'élément dans l'image, en proportions de la page (x, y = coin haut-gauche ; l, h = largeur et hauteur ; 0 à 1) ; "page" = numéro de l'image (1, 2…).`,
      `- "liaisons" : chaque fil relie une broche d'un composant à une broche d'un autre ("de" et "vers" avec l'"id" du composant et le nom de la broche). Nature : ${nature} (valeurs possibles : ${NATURES.join(', ')}).`,
      '',
      'TYPES DE COMPOSANTS DISPONIBLES :',
      catalogue(d.domaine),
      '',
      'FORMAT :',
      SCHEMA_DESSIN.replace('"domaine": "electrique"', `"domaine": "${d.domaine}"`).replace('"contenu": "schema"', `"contenu": "${d.contenu}"`),
    )
    if (d.contenu === 'carte') {
      lignes.push(
        '',
        'CARTE ÉLECTRONIQUE : note aussi, dans "proprietes", le marquage lisible sur chaque composant (clé "marquage").',
        'Pour chaque défaut visible (brûlure, condensateur gonflé ou fuyard, soudure suspecte, piste coupée, composant fissuré), ajoute dans "defauts" : { "description", "emplacement" (repère proche), "zone" }. Ils sont seulement indicatifs.',
      )
    }
  }

  if (d.textesCao.length > 0) {
    lignes.push('', 'TEXTES LUS DANS LE FICHIER DE CAO (repères et étiquettes, pour t’aider à lire l’image) :', d.textesCao.slice(0, 300).join(' | '))
  }
  if (d.precision.trim()) lignes.push('', `PRÉCISION DE L'UTILISATEUR : ${d.precision.trim()}`)

  lignes.push(
    '',
    'RÉPONSE : réponds UNIQUEMENT par un seul bloc de code ```json contenant l’objet décrit ci-dessus, sans commentaire avant ni après. Si le dessin est trop grand pour une seule réponse, transcris ce que tu peux et dis ce qui manque dans "remarques".',
  )
  return lignes.join('\n')
}

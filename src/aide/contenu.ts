// Contenu de l'aide intégrée : écrit une fois, lu par l'écran « Aide » et vérifié par les tests.
export interface Rubrique {
  id: string
  titre: string
  resume: string
  etapes: string[]
}

export const RUBRIQUES: Rubrique[] = [
  {
    id: 'dessiner',
    titre: 'Dessiner un schéma',
    resume: 'Électrique, hydraulique ou électronique, avec les symboles normés.',
    etapes: [
      'Sur l’accueil, touchez « + Nouveau schéma », donnez un nom et choisissez le domaine.',
      'Touchez « + Symbole », choisissez un symbole, puis touchez l’endroit où le poser.',
      'Pour relier deux points : touchez un point bleu d’un symbole, puis un point bleu d’un autre.',
      'Touchez un symbole pour changer son repère (-Q1, -K1…), le tourner ou le supprimer.',
      'Les flèches ↶ et ↷ annulent et rétablissent. Tout est enregistré tout seul, même sans réseau.',
    ],
  },
  {
    id: 'animer',
    titre: 'Animer et visite guidée',
    resume: 'Voir le courant ou l’huile circuler, appuyer sur les boutons.',
    etapes: [
      'Touchez « Animer ». Les éléments entourés en orange se touchent : bouton, sélecteur, distributeur…',
      'L’inverseur, le démarrage direct et les deux circuits hydrauliques des exemples s’ouvrent directement animés : boutons, curseurs, mesures et journal. « Modifier le dessin » permet de les dessiner.',
      'Maintenez un bouton poussoir pour le garder appuyé. Les temporisations s’écoulent en temps réel.',
      '« Pause » et « Étape suivante » permettent d’avancer pas à pas. « Remettre à zéro » repart du début.',
      '« Visite guidée » parcourt le schéma de la source jusqu’aux récepteurs, avec une voix si votre appareil en a une.',
      'La simulation est simplifiée : elle ne remplace ni un calcul ni la vérification par un professionnel.',
    ],
  },
  {
    id: 'automate',
    titre: 'Programmes d’automate',
    resume: 'Ladder, FBD ou Grafcet, simulés avec le schéma.',
    etapes: [
      'Créez un projet « Automate » et choisissez le langage, ou ouvrez un schéma électrique et touchez « Programme ».',
      'Ajoutez des contacts, des blocs ou des étapes en touchant les boutons « + ».',
      'Touchez les entrées en haut pour les mettre à 1 ou à 0 et voir le programme réagir.',
      'Dans un schéma électrique animé, l’automate commande les bobines et les voyants.',
      'Un arrêt d’urgence ne se confie jamais au programme : il se câble.',
    ],
  },
  {
    id: 'verifier',
    titre: 'Vérifier un schéma',
    resume: 'Des règles locales repèrent les oublis et les erreurs classiques.',
    etapes: [
      'Touchez « Vérifier ». Les avis sont classés : critique, avertissement, conseil.',
      'Touchez un avis : les éléments concernés sont entourés en rouge.',
      'Si une correction est proposée, « Appliquer » la fait ; la flèche ↶ l’annule. Rien ne change sans votre accord.',
      '« Revue approfondie par Claude » prépare un texte que vous envoyez vous-même ; vous validez ensuite chaque remarque.',
      'Ces règles aident à relire, elles ne remplacent pas un contrôle par un professionnel.',
    ],
  },
  {
    id: 'depanner',
    titre: 'Dépanner une machine',
    resume: 'La sécurité d’abord, puis un test à la fois.',
    etapes: [
      'Touchez « Dépanner », choisissez la panne et touchez « Commencer le dépannage ».',
      'Faites d’abord la consignation de toutes les énergies : cochez chaque étape une fois faite.',
      'Au niveau Pro, l’appli propose un test à la fois : où mesurer, la valeur attendue. Répondez « Conforme » ou « Pas conforme ».',
      'Une mesure sous tension demande une habilitation électrique et des protections. Sinon, choisissez « Je ne peux pas le faire ».',
      'Au niveau Découverte, l’appli explique les causes possibles et vous oriente vers une personne habilitée.',
      'Concluez, puis enregistrez : le rapport PDF est disponible au niveau Pro.',
    ],
  },
  {
    id: 'importer',
    titre: 'Importer une photo, un PDF ou un fichier DWG',
    resume: 'Claude lit le document, vous vérifiez avant d’enregistrer.',
    etapes: [
      'Sur l’accueil, touchez « Importer une photo ou un PDF » et choisissez la photo, le PDF ou le fichier DWG/DXF.',
      'Touchez « Envoyer à Claude ». Sur Android, le menu Partager s’ouvre ; sur PC, claude.ai s’ouvre et l’image est téléchargée.',
      'Dans Claude, envoyez le message. L’appli ne contacte jamais Claude elle-même : c’est vous qui envoyez.',
      'Copiez la réponse de Claude, revenez dans SchémaLab, touchez « Coller la réponse » puis « Vérifier la réponse ».',
      'Contrôlez les éléments en orange, corrigez, puis validez. Rien n’est enregistré sans votre validation.',
    ],
  },
  {
    id: '3d',
    titre: 'Vue 3D',
    resume: 'La carte, le circuit hydraulique ou l’armoire en relief.',
    etapes: [
      'Touchez « 3D » dans la barre du haut. « 2D » ramène au schéma.',
      'Un doigt fait tourner, deux doigts zooment et déplacent ; avec une souris, glissez et utilisez la molette. « Recentrer » ramène la vue de départ.',
      'Touchez l’étiquette d’une pièce pour agir dessus comme en 2D.',
      'L’armoire est rangée automatiquement : ce n’est pas l’implantation réelle.',
    ],
  },
  {
    id: 'partager',
    titre: 'Partager un projet',
    resume: 'Un projet reste privé tant que vous ne le partagez pas.',
    etapes: [
      'Sur l’accueil, ouvrez le menu « ⋯ » d’un projet et touchez « Partager ».',
      'Choisissez le membre et son droit : « Lecture seule » ou « Peut modifier ».',
      'Vous pouvez retirer l’accès à tout moment. « Historique » montre qui a modifié le projet.',
      'Si un schéma est modifié sur deux appareils, les deux versions sont gardées et vous choisissez laquelle conserver.',
    ],
  },
  {
    id: 'hors-connexion',
    titre: 'Travailler sans réseau',
    resume: 'Tout marche sans réseau, sauf l’envoi à Claude et la synchronisation.',
    etapes: [
      'Ouvrez l’appli au moins une fois avec du réseau : elle se prépare pour le hors connexion.',
      'Ensuite, vous pouvez consulter, dessiner, animer, vérifier et dépanner sans réseau.',
      'Au retour du réseau, vos modifications se synchronisent toutes seules. Le voyant « Synchronisation » de l’accueil le montre.',
      'Quand le bandeau jaune « Nouvelle version disponible » apparaît, touchez « Mettre à jour ».',
    ],
  },
]

export interface Terme {
  terme: string
  definition: string
}

export const GLOSSAIRE: Terme[] = [
  { terme: 'Consignation', definition: 'Ensemble d’opérations qui mettent une machine hors de toute énergie (électrique, hydraulique, mécanique…) et empêchent de la remettre en service par erreur, avant d’intervenir.' },
  { terme: 'VAT (vérification d’absence de tension)', definition: 'Contrôle fait avec un appareil adapté, pour s’assurer qu’il n’y a plus de tension avant de toucher une installation. Se fait selon la NF C 18-510.' },
  { terme: 'Habilitation électrique', definition: 'Autorisation donnée par l’employeur à une personne formée pour réaliser certaines opérations électriques. Sans elle, on ne travaille pas sur une installation électrique.' },
  { terme: 'EPI', definition: 'Équipements de protection individuelle : gants isolants, écran facial, chaussures de sécurité, lunettes…' },
  { terme: 'Repère (IEC 81346)', definition: 'Nom court d’un appareil sur le schéma, par exemple -Q1 (disjoncteur), -K1 (contacteur), -M1 (moteur). Il sert à retrouver l’appareil dans l’armoire.' },
  { terme: 'Contacteur', definition: 'Interrupteur commandé par une bobine, qui commute un circuit de puissance, par exemple le moteur.' },
  { terme: 'Relais thermique', definition: 'Protection qui coupe le circuit quand le moteur chauffe trop longtemps (surcharge).' },
  { terme: 'Disjoncteur moteur', definition: 'Appareil qui protège un moteur contre les courts-circuits et les surcharges, et permet de le couper à la main.' },
  { terme: 'Auto-maintien', definition: 'Montage où un contact du contacteur garde la bobine alimentée après le relâchement du bouton Marche.' },
  { terme: 'Arrêt d’urgence', definition: 'Bouton coup-de-poing rouge qui coupe la machine. C’est une sécurité : on ne la shunte, ne la force et ne la contourne jamais.' },
  { terme: 'Ladder', definition: 'Langage d’automate qui ressemble à un schéma à contacts : des contacts en série et en parallèle qui commandent une bobine.' },
  { terme: 'FBD', definition: 'Langage d’automate en blocs fonctionnels (ET, OU, NON, temporisation, compteur…) reliés entre eux.' },
  { terme: 'Grafcet', definition: 'Langage qui décrit une séquence par des étapes et des transitions : on passe à l’étape suivante quand la condition est vraie.' },
  { terme: 'Distributeur', definition: 'Composant hydraulique qui dirige l’huile vers un côté ou l’autre d’un vérin.' },
  { terme: 'Limiteur de pression', definition: 'Composant hydraulique qui renvoie l’huile au réservoir quand la pression dépasse la valeur réglée.' },
  { terme: 'Accumulateur', definition: 'Réservoir qui garde de l’huile sous pression. Il doit être déchargé avant toute intervention.' },
  { terme: 'Tension, pression', definition: 'Ce que l’on mesure aux points de test du dépannage : une tension en volts sur un circuit électrique, une pression en bars sur un circuit hydraulique.' },
]

export const REGLES_SECURITE: string[] = [
  'Commencez toujours par la consignation de toutes les énergies : électrique, hydraulique, électronique et mécanique.',
  'Ne mesurez jamais sous tension sans habilitation électrique et sans protections adaptées. En mode Découverte, faites appel à une personne habilitée.',
  'Ne shuntez, ne forcez et ne contournez jamais une sécurité : arrêt d’urgence, protecteur, barrière immatérielle.',
  'Les animations et les simulations sont simplifiées : elles ne remplacent ni un calcul ni la vérification par un professionnel.',
  'L’appli n’envoie jamais vos projets à une intelligence artificielle : c’est vous qui décidez d’envoyer un texte à Claude.',
]

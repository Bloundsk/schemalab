// Guide d'installation pour les invités : une page dans l'appli, et un message prêt à envoyer avec le lien d'invitation.
export interface EtapeGuide {
  titre: string
  etapes: string[]
}

export const GUIDE: EtapeGuide[] = [
  {
    titre: 'Installer l’appli sur un téléphone Android',
    etapes: [
      'Ouvrez le lien de l’appli avec Chrome.',
      'Touchez le menu « ⋮ » (trois points) en haut à droite.',
      'Touchez « Installer l’application » (ou « Ajouter à l’écran d’accueil »), puis « Installer ».',
      'L’icône SchémaLab apparaît sur votre écran d’accueil : ouvrez l’appli depuis cette icône.',
    ],
  },
  {
    titre: 'Installer l’appli sur un ordinateur Windows',
    etapes: [
      'Ouvrez le lien de l’appli avec Edge ou Chrome.',
      'Dans la barre d’adresse, cliquez sur l’icône « Installer » (un petit écran avec une flèche), puis sur « Installer ».',
      'L’appli s’ouvre dans sa propre fenêtre et un raccourci est créé.',
    ],
  },
  {
    titre: 'Créer votre compte',
    etapes: [
      'L’administrateur vous envoie un lien d’invitation personnel. Il ne marche qu’une seule fois et pendant 7 jours.',
      'Ouvrez ce lien, saisissez votre adresse e-mail et choisissez un mot de passe.',
      'Votre compte est créé : vous êtes connecté. Aucun compte Google ni Claude n’est nécessaire.',
      'Mot de passe oublié ? Demandez à l’administrateur de le réinitialiser : il vous donnera un mot de passe provisoire à changer à la première connexion.',
    ],
  },
  {
    titre: 'Mettre à jour',
    etapes: [
      'Quand une nouvelle version existe, un bandeau jaune « Nouvelle version disponible » apparaît en haut de l’appli.',
      'Touchez « Mettre à jour » : l’appli se recharge avec la dernière version.',
    ],
  },
  {
    titre: 'Travailler sans réseau',
    etapes: [
      'Ouvrez l’appli une première fois avec du réseau.',
      'Ensuite, vous pouvez consulter, dessiner, animer, vérifier et dépanner sans réseau, par exemple en atelier.',
      'Au retour du réseau, vos projets se synchronisent tout seuls entre vos appareils.',
    ],
  },
  {
    titre: 'Vos projets sont privés',
    etapes: [
      'Personne ne voit vos projets tant que vous ne les avez pas partagés vous-même.',
      'L’appli n’envoie rien à une intelligence artificielle : seul le texte que vous choisissez d’envoyer à Claude sort de l’appli.',
    ],
  },
]

/** Adresse de l'appli, sans le fragment (#…). */
export const adresseAppli = (href: string) => href.split('#')[0]!

/** Message à copier et envoyer à un invité : lien d'invitation, puis les étapes d'installation. */
export function messageInvitation(href: string, lienInvitation: string): string {
  const app = adresseAppli(href)
  const corps = GUIDE.map((s) => `${s.titre.toUpperCase()}\n${s.etapes.map((e, i) => `${i + 1}. ${e}`).join('\n')}`).join('\n\n')
  return [
    'Bonjour,',
    '',
    'Voici votre invitation à SchémaLab, l’appli de schémas et de dépannage.',
    `Votre lien d’invitation (une seule utilisation, valable 7 jours) :\n${lienInvitation}`,
    '',
    `Le guide d’installation est aussi dans l’appli : ${app}#guide`,
    '',
    corps,
  ].join('\n')
}

// Guide d'installation pour les invités. Visible sans compte : on peut l'ouvrir avant de se connecter.
import { GUIDE } from '../aide/guide.ts'
import { quitterEcran } from '../lib/route.ts'

const IMAGES: { fichier: string; alt: string; legende: string }[] = [
  { fichier: 'connexion.png', alt: 'Écran de connexion de SchémaLab', legende: 'L’écran de connexion : adresse e-mail et mot de passe.' },
  { fichier: 'accueil.png', alt: 'Accueil de SchémaLab avec les projets et les exemples', legende: 'L’accueil : vos projets, et des exemples pour essayer.' },
  { fichier: 'editeur.png', alt: 'Un schéma ouvert, avec ses boutons de commande', legende: 'Un schéma ouvert : les boutons de commande, puis le dessin (faites-le glisser du doigt).' },
]

export default function Guide() {
  const base = import.meta.env.BASE_URL
  return (
    <main className="aide-ecran">
      <div className="ligne entre">
        <h1>Guide d’installation</h1>
        <button className="discret" onClick={quitterEcran}>← Retour</button>
      </div>
      <p className="aide">Pour installer SchémaLab, créer votre compte et l’utiliser même sans réseau.</p>
      {GUIDE.map((s, n) => (
        <section key={s.titre} className="carte">
          <h2>{n + 1}. {s.titre}</h2>
          <ol>
            {s.etapes.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ol>
        </section>
      ))}
      <section aria-label="Captures d’écran" className="captures">
        <h2>À quoi ça ressemble</h2>
        {IMAGES.map((i) => (
          <figure key={i.fichier}>
            <img src={`${base}guide/${i.fichier}`} alt={i.alt} loading="lazy" />
            <figcaption className="aide">{i.legende}</figcaption>
          </figure>
        ))}
      </section>
    </main>
  )
}

// Aide intégrée : comment faire, glossaire et règles de sécurité. Fonctionne sans réseau.
import { useState } from 'react'
import { GLOSSAIRE, REGLES_SECURITE, RUBRIQUES } from '../aide/contenu.ts'
import { ouvrirEcran, quitterEcran } from '../lib/route.ts'

const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export default function Aide() {
  const [recherche, setRecherche] = useState('')
  const q = sansAccents(recherche.trim())
  const rubriques = RUBRIQUES.filter((r) => !q || sansAccents([r.titre, r.resume, ...r.etapes].join(' ')).includes(q))
  const termes = GLOSSAIRE.filter((t) => !q || sansAccents(`${t.terme} ${t.definition}`).includes(q))

  return (
    <main className="aide-ecran">
      <div className="ligne entre">
        <h1>Aide</h1>
        <button className="discret" onClick={quitterEcran}>← Retour</button>
      </div>
      <input type="search" aria-label="Chercher dans l’aide" placeholder="Chercher dans l’aide" value={recherche} onChange={(e) => setRecherche(e.target.value)} />

      <section className="carte securite" aria-label="Règles de sécurité">
        <h2>Règles de sécurité</h2>
        <ul>
          {REGLES_SECURITE.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </section>

      <section aria-label="Comment faire ?">
        <h2>Comment faire ?</h2>
        {rubriques.length === 0 && <p className="aide">Aucune rubrique ne correspond.</p>}
        {rubriques.map((r) => (
          <details key={r.id} className="rubrique" open={!!q}>
            <summary>
              <strong>{r.titre}</strong>
              <span className="aide"> — {r.resume}</span>
            </summary>
            <ol>
              {r.etapes.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ol>
          </details>
        ))}
      </section>

      <section aria-label="Glossaire">
        <h2>Glossaire</h2>
        {termes.length === 0 && <p className="aide">Aucun terme ne correspond.</p>}
        <dl>
          {termes.map((t) => (
            <div key={t.terme} className="terme">
              <dt>{t.terme}</dt>
              <dd>{t.definition}</dd>
            </div>
          ))}
        </dl>
      </section>

      <button className="discret" onClick={() => ouvrirEcran('guide')}>Guide d’installation pour les invités</button>
    </main>
  )
}

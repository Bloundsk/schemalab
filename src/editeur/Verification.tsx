// Panneau « Vérifier » : règles locales, puis revue approfondie par Claude (relais). Rien ne change sans l'accord de la personne.
import { useMemo, useState } from 'react'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { coller, envoyerTexte } from '../relais/envoi.ts'
import { verifier, compter } from '../verification/regles.ts'
import { consignesRevue, lireRevue } from '../verification/revue.ts'
import { GRAVITES, NOMS_GRAVITES, type Probleme } from '../verification/types.ts'

interface Props {
  doc: SchemaDoc
  /** Absent en lecture seule : on peut voir les problèmes, pas les corriger. */
  modifier?: (doc: SchemaDoc) => void
  ignores: Set<string>
  setIgnores: (s: Set<string>) => void
  avis: Probleme[]
  setAvis: (a: Probleme[]) => void
  surligner: (ids: string[]) => void
  fermer: () => void
}

export function Verification({ doc, modifier, ignores, setIgnores, avis, setAvis, surligner, fermer }: Props) {
  const regles = useMemo(() => verifier(doc), [doc])
  const [choisi, setChoisi] = useState<string | null>(null)
  const tous = [...regles, ...avis]
  const visibles = tous.filter((p) => !ignores.has(p.id))
  const nombres = compter(visibles)
  const masques = tous.length - visibles.length

  function choisir(p: Probleme) {
    const ouvre = choisi !== p.id
    setChoisi(ouvre ? p.id : null)
    surligner(ouvre ? p.elements : [])
  }

  function ignorer(p: Probleme) {
    setIgnores(new Set([...ignores, p.id]))
    setChoisi(null)
    surligner([])
  }

  function corriger(p: Probleme) {
    if (!p.correction || !modifier) return
    modifier(p.correction.appliquer(doc))
    setChoisi(null)
    surligner([])
  }

  return (
    <aside className="panneau verification" aria-label="Vérification du schéma">
      <div className="ligne entre">
        <h2>Vérification</h2>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
      <p className="aide">
        Aide à la relecture : ces règles ne remplacent ni un calcul ni la vérification par un professionnel. Aucune correction ne se fait sans votre accord, et aucune ne touche à une sécurité pour la contourner.
      </p>
      <p role="status" className="resume">
        {visibles.length === 0
          ? 'Aucun problème trouvé par les règles.'
          : GRAVITES.filter((g) => nombres[g]).map((g) => `${nombres[g]} ${NOMS_GRAVITES[g].toLowerCase()}${nombres[g] > 1 ? 's' : ''}`).join(' · ')}
      </p>
      <ul className="problemes">
        {visibles.map((p) => (
          <li key={p.id} className={`probleme ${p.gravite}${choisi === p.id ? ' choisi' : ''}`} data-gravite={p.gravite}>
            <button className="titre-probleme" aria-expanded={choisi === p.id} onClick={() => choisir(p)}>
              <span className="badges">
                <span className="badge">{NOMS_GRAVITES[p.gravite]}</span>
                {p.origine === 'claude' && <span className="badge claude">Avis de Claude</span>}
              </span>
              <span className="texte">{p.titre}</span>
            </button>
            {choisi === p.id && (
              <div className="detail-probleme">
                <p>{p.detail}</p>
                {p.elements.length === 0 && p.regle !== 'avis-claude' && p.id.split(':')[1] !== 'doc' && <p className="aide">Voir le détail dans le programme (bouton « Programme »).</p>}
                <div className="ligne">
                  {p.correction && modifier && <button onClick={() => corriger(p)}>Appliquer : {p.correction.libelle}</button>}
                  <button className="discret" onClick={() => ignorer(p)}>Ignorer</button>
                </div>
                {p.correction && !modifier && <p className="aide">Correction proposée : {p.correction.libelle} (projet en lecture seule).</p>}
              </div>
            )}
          </li>
        ))}
      </ul>
      {masques > 0 && <button className="discret" onClick={() => setIgnores(new Set())}>{masques} avis ignoré{masques > 1 ? 's' : ''} — les réafficher</button>}
      <Revue doc={doc} connus={regles} avis={avis} setAvis={setAvis} />
    </aside>
  )
}

function Revue({ doc, connus, avis, setAvis }: { doc: SchemaDoc; connus: Probleme[]; avis: Probleme[]; setAvis: (a: Probleme[]) => void }) {
  const [ouverte, setOuverte] = useState(false)
  const [info, setInfo] = useState('')
  const [reponse, setReponse] = useState('')
  const [erreur, setErreur] = useState<{ erreur: string; details: string[] } | null>(null)
  const [propositions, setPropositions] = useState<Probleme[]>([])
  const texte = useMemo(() => (ouverte ? consignesRevue(doc, connus) : ''), [ouverte, doc, connus])

  async function envoyer() {
    const r = await envoyerTexte(texte)
    if (r.mode === 'annule') return setInfo('Envoi annulé.')
    setInfo(
      r.mode === 'partage'
        ? `Envoyé au menu Partager.${r.copie ? ' Les consignes sont aussi copiées.' : ''} Revenez ici avec la réponse de Claude.`
        : `claude.ai est ouvert. ${r.copie ? 'Les consignes sont copiées : collez-les (Ctrl + V) dans le message.' : 'Copie refusée : copiez les consignes ci-dessous à la main.'} Revenez ici avec la réponse.`,
    )
  }

  async function collerReponse() {
    const t = await coller()
    if (t === null) return setInfo('Le navigateur refuse la lecture du presse-papiers : collez la réponse à la main dans la zone.')
    setReponse(t)
  }

  function lire() {
    const r = lireRevue(reponse, doc)
    if (!r.ok) return setErreur({ erreur: r.erreur, details: r.details })
    setErreur(null)
    setPropositions(r.problemes)
    setInfo(r.problemes.length ? '' : 'Claude n’a rien à ajouter.')
  }

  if (!ouverte)
    return (
      <section className="revue">
        <button className="discret" onClick={() => setOuverte(true)}>Revue approfondie par Claude…</button>
      </section>
    )

  return (
    <section className="revue" aria-label="Revue approfondie par Claude">
      <h3>Revue approfondie par Claude</h3>
      <p className="aide">
        L’appli ne contacte jamais Claude : elle prépare une description de ce schéma (composants, liaisons, programme), que vous envoyez vous-même avec votre compte Claude. Vous validez ensuite chaque remarque.
      </p>
      <div className="ligne">
        <button onClick={() => void envoyer()}>Envoyer à Claude</button>
        <button className="discret" onClick={() => setOuverte(false)}>Fermer</button>
      </div>
      <details>
        <summary>Voir le texte envoyé</summary>
        <textarea readOnly rows={6} aria-label="Texte de la revue" value={texte} />
      </details>
      {info && <p className="aide" role="status">{info}</p>}
      <button className="discret" onClick={() => void collerReponse()}>Coller la réponse</button>
      <textarea rows={4} aria-label="Réponse de Claude à la revue" placeholder="Collez ici la réponse de Claude" value={reponse} onChange={(e) => setReponse(e.target.value)} />
      <button disabled={!reponse.trim()} onClick={lire}>Lire la réponse</button>
      {erreur && (
        <div className="alerte" role="alert">
          <strong>{erreur.erreur}</strong>
          {erreur.details.length > 0 && (
            <ul>
              {erreur.details.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {propositions.length > 0 && (
        <>
          <h4>Remarques de Claude à valider</h4>
          <ul className="problemes">
            {propositions.map((p) => (
              <li key={p.id} className={`probleme ${p.gravite}`} data-gravite={p.gravite}>
                <div className="titre-probleme">
                  <span className="badges">
                    <span className="badge">{NOMS_GRAVITES[p.gravite]}</span>
                  </span>
                  <span className="texte">{p.titre}</span>
                </div>
                <p>{p.detail}</p>
                <div className="ligne">
                  <button
                    onClick={() => {
                      setAvis([...avis.filter((a) => a.id !== p.id), p])
                      setPropositions(propositions.filter((x) => x.id !== p.id))
                    }}
                  >
                    Garder cet avis
                  </button>
                  <button className="discret" onClick={() => setPropositions(propositions.filter((x) => x.id !== p.id))}>Écarter</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

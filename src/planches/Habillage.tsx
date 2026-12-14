// L'habillage « simulateur » : en-tête, barre des schémas, légende, dessin, cartes d'état, journal et explications.
import type { ReactNode } from 'react'
import { exemples } from '../exemples/index.ts'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { creerProjet, modifierProjet } from '../lib/projets.ts'
import { ouvrirEcran, ouvrirImport, ouvrirProjet, retourListe } from '../lib/route.ts'
import { fermerSession } from '../lib/session.ts'
import { telechargerProjet } from '../lib/telecharger.ts'
import type { EtatSynchro } from '../lib/useSynchro.ts'
import type { Evenement } from './journal.ts'
import './planche.css'

export interface ProjetOuvert {
  projet: Projet
  projets: Projet[]
  moi: Moi
  etat: EtatSynchro
  ouvrirOutil: (outil: 'dessin' | 'verif' | 'depannage' | '3d') => void
}

/** Ce que chaque sorte de schéma fournit à l'habillage. */
export interface VueSimulateur {
  nom: string
  description: string
  conseil: string
  legende: { color: string; label: string }[]
  notes: string[]
  statut: { texte: string; ton: string }
  boutonsTete?: ReactNode
  boutonsPlan: ReactNode
  dessin: ReactNode
  cartes: { titre: string; valeur: string; teinte: string; large?: boolean }[]
  alertes?: { ton: string; texte: string }[]
  journal: Evenement[]
  effacer: () => void
  reinitialiser: () => void
  flux: boolean
  basculerFlux: () => void
}

export function Habillage({ vue, projet, projets, moi, etat: synchro, ouvrirOutil }: ProjetOuvert & { vue: VueSimulateur }) {
  const miens = projets.filter((x) => x.proprietaire === moi.id)
  // Une copie d'un schéma intégré se choisit dans « Schémas intégrés » ; les autres dans « Mes schémas ».
  const integre = (x: Projet) => x.proprietaire === moi.id && exemples.some((e) => e.nom === x.nom)
  const peutModifier = projet.proprietaire === moi.id || projet.droit === 'ecriture'

  async function choisir(valeur: string) {
    if (valeur.startsWith('projet:')) return ouvrirProjet(valeur.slice(7))
    const exemple = exemples.find((x) => `exemple:${x.nom}` === valeur)
    if (!exemple) return
    const contenu = exemple.creer()
    const deja = miens.find((x) => x.nom === contenu.nom)
    ouvrirProjet(deja?.id ?? (await creerProjet(base, moi.id, contenu)))
  }

  async function supprimer() {
    if (!confirm(`Supprimer « ${projet.nom} » sur tous vos appareils ? Les membres avec qui il est partagé le perdront aussi.`)) return
    await modifierProjet(base, projet.id, { supprime: true, conflitAvec: null })
    retourListe()
  }

  return (
    <div className="sim">
      <header className="sim-tete">
        <div className="sim-bande">
          <div className="sim-titre">
            <div className="sim-logo" aria-hidden="true">⚡</div>
            <div>
              <div className="sim-rang">
                <h1>Simulateur de schémas électriques et hydrauliques</h1>
                <span className={`sim-pastille ${vue.statut.ton}`} role="status" aria-label="État général">
                  <i />
                  {vue.statut.texte}
                </span>
              </div>
              <p>{vue.description}</p>
            </div>
          </div>
          <div className="sim-rang">
            {vue.boutonsTete}
            <button type="button" className={`sim-btn grand option ${vue.flux ? 'actif' : 'inactif'}`} aria-pressed={vue.flux} onClick={vue.basculerFlux}>
              <i />
              Flux de courant
            </button>
            <button type="button" className="sim-btn grand neutre" onClick={vue.reinitialiser}>Réinitialiser</button>
          </div>
        </div>

        <nav className="sim-barre" aria-label="Schémas">
          <div className="sim-rang">
            <label htmlFor="sim-choix">Schéma :</label>
            <select id="sim-choix" value={integre(projet) ? `exemple:${projet.nom}` : `projet:${projet.id}`} onChange={(e) => void choisir(e.target.value)}>
              <optgroup label="Schémas intégrés">
                {exemples.map((x) => <option key={x.nom} value={`exemple:${x.nom}`}>{x.nom}</option>)}
              </optgroup>
              <optgroup label="Mes schémas">
                {projets.filter((x) => !integre(x)).map((x) => <option key={x.id} value={`projet:${x.id}`}>{x.nom}</option>)}
              </optgroup>
            </select>
            <button type="button" className="sim-btn vert" onClick={retourListe}>+ Ajouter un schéma</button>
            <button type="button" className="sim-btn bleu" onClick={ouvrirImport}>Importer un plan (PDF / image)</button>
            <button type="button" className="sim-btn bleu" onClick={ouvrirImport}>Importer une carte électronique (photo)</button>
            <button type="button" className="sim-btn bleu" onClick={ouvrirImport}>Importer un schéma hydraulique</button>
            <button type="button" className="sim-btn neutre" onClick={() => void creerProjet(base, moi.id, { nom: `${projet.nom} (copie)`, machine: projet.machine, doc: projet.doc }).then(ouvrirProjet)}>Dupliquer</button>
            {peutModifier && <button type="button" className="sim-btn neutre" onClick={() => ouvrirOutil('dessin')}>Modifier le dessin</button>}
            <button type="button" className="sim-btn neutre" onClick={() => ouvrirOutil('verif')}>Vérifier</button>
            <button type="button" className="sim-btn neutre" onClick={() => ouvrirOutil('depannage')}>Dépanner</button>
            <button type="button" className="sim-btn neutre" onClick={() => ouvrirOutil('3d')}>3D</button>
            <button type="button" className="sim-btn neutre" onClick={() => telechargerProjet(projet)}>Exporter</button>
            {projet.proprietaire === moi.id && !integre(projet) && <button type="button" className="sim-btn rose" onClick={() => void supprimer()}>Supprimer</button>}
            <span className="sim-note">{miens.length} schéma(s) sur cet appareil · {synchro}</span>
            <span className="sim-btn bleu fixe">Connecté : {moi.email.split('@')[0]}</span>
            <button type="button" className="sim-btn neutre" onClick={() => ouvrirEcran('reglages')}>Mon compte</button>
            <button type="button" className="sim-btn neutre" onClick={() => void fermerSession()}>Se déconnecter</button>
          </div>
        </nav>

        <div className="sim-barre">
          <div className="sim-legende">
            <div>
              <strong>Légende :</strong>
              {vue.legende.map((l) => (
                <span key={l.label}>
                  <i style={{ background: l.color }} />
                  {l.label}
                </span>
              ))}
            </div>
            <div className="sim-conseil">{vue.conseil}</div>
          </div>
        </div>
        {!peutModifier && <p className="lecture-seule" role="note">Lecture seule : ce projet est partagé avec vous. Vous pouvez l’animer et le simuler, mais pas le modifier.</p>}
      </header>

      <main className="sim-corps">
        <section className="sim-carte sim-plan">
          <div className="sim-plan-tete">
            <div className="sim-rang">
              <span className="sim-surtitre">Schéma 2D interactif</span>
              <span className="sim-puce mono">{vue.nom}</span>
            </div>
            <div className="sim-rang">{vue.boutonsPlan}</div>
          </div>
          <div className="sim-fond">
            {vue.dessin}
          </div>
          <p className="sim-mention">Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel.</p>
        </section>

        <aside className="sim-cote">
          <section className="sim-carte" aria-label="État des composants">
            <h2><i className="bleu" />État des composants</h2>
            <div className="sim-etats">
              {vue.cartes.map((c) => (
                <div key={c.titre} className={c.large ? 'large' : ''}>
                  <div>{c.titre}</div>
                  <div className={`mono valeur ${c.teinte}`}>{c.valeur}</div>
                </div>
              ))}
              {vue.alertes?.map((a) => <p key={a.texte} className={`sim-alerte ${a.ton}`}>{a.texte}</p>)}
            </div>
          </section>
          <section className="sim-carte" aria-label="Journal d’événements">
            <div className="sim-journal-tete">
              <h2><i className="vert" />Journal d’événements</h2>
              <button type="button" className="sim-lien" onClick={vue.effacer}>Effacer</button>
            </div>
            <ul className="sim-journal mono" aria-live="polite">
              {vue.journal.map((l) => (
                <li key={l.cle} className={l.ton}>
                  <span>[{l.heure}]</span> {l.texte}
                </li>
              ))}
            </ul>
          </section>
          <section className="sim-carte sim-notes">
            <h2>Fonctionnement du schéma</h2>
            <ul>{vue.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>
        </aside>
      </main>
    </div>
  )
}

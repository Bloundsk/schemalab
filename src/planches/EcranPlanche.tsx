// L'écran « simulateur » : en-tête, barre des schémas, légende, dessin, cartes d'état, journal et explications.
import { useState } from 'react'
import { exemples } from '../exemples/index.ts'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { creerProjet, modifierProjet } from '../lib/projets.ts'
import { ouvrirEcran, ouvrirImport, ouvrirProjet, retourListe } from '../lib/route.ts'
import { fermerSession } from '../lib/session.ts'
import { telechargerProjet } from '../lib/telecharger.ts'
import type { EtatSynchro } from '../lib/useSynchro.ts'
import { Dessin, gestesDe } from './Dessin.tsx'
import { cartes, lire, pastille } from './moteur.ts'
import type { Planche } from './types.ts'
import { usePlanche } from './usePlanche.ts'
import './planche.css'

interface Props {
  planche: Planche
  projet: Projet
  projets: Projet[]
  moi: Moi
  etat: EtatSynchro
  ouvrirOutil: (outil: 'dessin' | 'verif' | 'depannage' | '3d') => void
}

export function EcranPlanche({ planche: p, projet, projets, moi, etat: synchro, ouvrirOutil }: Props) {
  const sim = usePlanche(p)
  const [flux, setFlux] = useState(true)
  const lecture = lire(p, sim.etat)
  const statut = pastille(p, sim.etat, lecture)
  const miens = projets.filter((x) => x.proprietaire === moi.id)
  // Une copie d'un schéma intégré se choisit dans « Schémas intégrés » ; les autres dans « Mes schémas ».
  const integre = (x: Projet) => x.proprietaire === moi.id && exemples.some((e) => e.nom === x.nom)
  const peutModifier = projet.proprietaire === moi.id || projet.droit === 'ecriture'

  const boutons = (place: 'header' | 'toolbar') =>
    p.inputs
      .filter((e) => (e.place ?? (e.kind === 'hold' ? 'toolbar' : 'header')) === place)
      .map((e) => {
        const actif = !!sim.etat[e.id]
        const texte = e.kind === 'toggle' ? ((actif ? e.onLabel : e.offLabel) ?? e.label) : e.label
        const classe = `sim-btn ${e.tone} ${actif ? 'actif' : 'inactif'} ${actif && (e.kind === 'hold' || e.verrouille) ? 'enfonce' : ''}`
        const titre = e.name ? `${e.name}${e.desc ? ` : ${e.desc}` : ''}` : undefined
        // Une sécurité s'affiche comme les autres, mais ce n'est pas un bouton.
        if (e.fixe) return <span key={e.id} className={`${classe} fixe`} title="Le verrouillage reste toujours actif : on ne le désactive pas.">{texte}</span>
        return (
          <button key={e.id} type="button" className={classe} title={titre} aria-pressed={e.kind === 'toggle' || e.verrouille ? actif : undefined} {...gestesDe(e, sim)}>
            {texte}
          </button>
        )
      })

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
                <span className={`sim-pastille ${statut.ton}`} role="status" aria-label="État général">
                  <i />
                  {statut.texte}
                </span>
              </div>
              <p>{p.description}</p>
            </div>
          </div>
          <div className="sim-rang">
            {boutons('header')}
            <button type="button" className={`sim-btn grand option ${flux ? 'actif' : 'inactif'}`} aria-pressed={flux} onClick={() => setFlux(!flux)}>
              <i />
              Flux de courant
            </button>
            <button type="button" className="sim-btn grand neutre" onClick={sim.reinitialiser}>Réinitialiser</button>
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
              {p.legend.map((l) => (
                <span key={l.label}>
                  <i style={{ background: l.color }} />
                  {l.label}
                </span>
              ))}
            </div>
            <div className="sim-conseil">{p.hint}</div>
          </div>
        </div>
      </header>

      <main className="sim-corps">
        <section className="sim-carte sim-plan">
          <div className="sim-plan-tete">
            <div className="sim-rang">
              <span className="sim-surtitre">Schéma 2D interactif</span>
              <span className="sim-puce mono">{p.name}</span>
            </div>
            <div className="sim-rang">{boutons('toolbar')}</div>
          </div>
          <div className="sim-fond">
            <Dessin planche={p} etat={sim.etat} flux={flux} gestes={sim} />
          </div>
          <p className="sim-mention">Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel.</p>
        </section>

        <aside className="sim-cote">
          <section className="sim-carte" aria-label="État des composants">
            <h2><i className="bleu" />État des composants</h2>
            <div className="sim-etats">
              {cartes(p, sim.etat, lecture).map((c) => (
                <div key={c.titre} className={c.large ? 'large' : ''}>
                  <div>{c.titre}</div>
                  <div className={`mono valeur ${c.teinte}`}>{c.valeur}</div>
                </div>
              ))}
            </div>
          </section>
          <section className="sim-carte" aria-label="Journal d’événements">
            <div className="sim-journal-tete">
              <h2><i className="vert" />Journal d’événements</h2>
              <button type="button" className="sim-lien" onClick={sim.effacer}>Effacer</button>
            </div>
            <ul className="sim-journal mono" aria-live="polite">
              {sim.journal.map((l) => (
                <li key={l.cle} className={l.ton}>
                  <span>[{l.heure}]</span> {l.texte}
                </li>
              ))}
            </ul>
          </section>
          <section className="sim-carte sim-notes">
            <h2>Fonctionnement du schéma</h2>
            <ul>{p.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>
        </aside>
      </main>
    </div>
  )
}

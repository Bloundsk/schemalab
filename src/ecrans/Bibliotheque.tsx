import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { exemples } from '../exemples/index.ts'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { annuaire, enregistrerNiveau, retirerPartage, type Membre } from '../lib/partage.ts'
import { creerProjet, exporterProjet, importerProjet, modifierProjet } from '../lib/projets.ts'
import { ouvrirImport, ouvrirProjet } from '../lib/route.ts'
import { fermerSession } from '../lib/session.ts'
import type { EtatSynchro } from '../lib/useSynchro.ts'
import { LANGAGES, MODELES, NOMS_LANGAGES, NOMS_MODELES, programmeVide, type Langage, type Modele } from '../model/programme.ts'
import { NOMS_DOMAINES, schemaVide, type Domaine } from '../model/schemaDoc.ts'
import { Historique } from './Historique.tsx'
import { Inviter } from './Inviter.tsx'
import { Membres } from './Membres.tsx'
import { Partager } from './Partager.tsx'

const DOMAINES_CREATION: Domaine[] = ['electrique', 'hydraulique', 'electronique', 'automate']

const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function Bibliotheque({ moi, projets, etat }: { moi: Moi; projets: Projet[]; etat: EtatSynchro }) {
  const [recherche, setRecherche] = useState('')
  const [creation, setCreation] = useState(false)
  const [erreur, setErreur] = useState('')
  const [membres, setMembres] = useState<Membre[]>([])

  // Les adresses des membres servent à dire « partagé par … ». Sans réseau, on s'en passe.
  useEffect(() => {
    if (projets.some((p) => p.proprietaire !== moi.id)) annuaire().then(setMembres, () => undefined)
  }, [projets.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtre = sansAccents(recherche)
  const miens = projets.filter((p) => p.proprietaire === moi.id)
  const recus = projets.filter((p) => p.proprietaire !== moi.id)
  const visibles = miens.filter((p) => sansAccents(`${p.nom} ${p.machine} ${NOMS_DOMAINES[p.doc.domaine]}`).includes(filtre))
  const enConflit = new Set(projets.flatMap((p) => (p.conflitAvec ? [p.id, p.conflitAvec] : [])))
  const recusVisibles = recus.filter((p) => sansAccents(`${p.nom} ${p.machine} ${NOMS_DOMAINES[p.doc.domaine]}`).includes(filtre))

  async function importer(e: ChangeEvent<HTMLInputElement>) {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return
    setErreur('')
    try {
      ouvrirProjet(await creerProjet(base, moi.id, importerProjet(await fichier.text())))
    } catch (probleme) {
      setErreur(probleme instanceof Error ? probleme.message : 'Import impossible.')
    }
  }

  return (
    <>
      <p className="aide" role="status">
        Synchronisation : <strong className={enConflit.size ? 'conflit' : ''}>{enConflit.size ? 'conflit' : etat}</strong>
      </p>
      {enConflit.size > 0 && (
        <p className="alerte">Un schéma a été modifié sur deux appareils : les deux versions sont gardées. Ouvrez-en une pour choisir.</p>
      )}

      <div className="ligne">
        <button onClick={() => setCreation(!creation)}>+ Nouveau schéma</button>
        <button onClick={ouvrirImport}>Importer une photo ou un PDF</button>
      </div>
      <div className="ligne">
        <label className="bouton">
          Importer un fichier de projet
          <input type="file" accept=".json,application/json" hidden onChange={(e) => void importer(e)} />
        </label>
      </div>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {creation && <Nouveau moi={moi} machines={[...new Set(projets.map((p) => p.machine).filter(Boolean))]} />}

      <section className="carte">
        <h2>Mes projets</h2>
        {projets.length === 0 ? (
          <p className="aide">Aucun projet pour l’instant. Créez un schéma, ou ouvrez un exemple ci-dessous.</p>
        ) : (
          <input type="search" aria-label="Rechercher un projet" placeholder="Rechercher" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        )}
        {projets.length > 0 && visibles.length + recusVisibles.length === 0 && <p className="aide">Aucun projet ne correspond.</p>}
        <Groupes liste={visibles} moi={moi} membres={membres} enConflit={enConflit} />
      </section>

      {recus.length > 0 && (
        <section className="carte">
          <h2>Partagés avec moi</h2>
          <Groupes liste={recusVisibles} moi={moi} membres={membres} enConflit={enConflit} />
        </section>
      )}

      <section className="carte">
        <h2>Exemples</h2>
        <p className="aide">Chaque exemple s’ouvre comme une copie : vous pouvez le modifier sans risque.</p>
        {exemples.map((ex) => (
          <button key={ex.nom} className="discret gauche" onClick={() => void creerProjet(base, moi.id, ex.creer()).then(ouvrirProjet)}>
            <strong>{ex.nom}</strong>
            <span className="aide">{ex.description}</span>
          </button>
        ))}
      </section>

      {moi.role === 'admin' && <Inviter />}
      {moi.role === 'admin' && <Membres moi={moi} />}
      <Reglages moi={moi} />
      <p className="aide">Connecté : {moi.email}</p>
      <button className="discret" onClick={() => void fermerSession()}>Se déconnecter</button>
    </>
  )
}

function Nouveau({ moi, machines }: { moi: Moi; machines: string[] }) {
  const [nom, setNom] = useState('')
  const [machine, setMachine] = useState('')
  const [domaine, setDomaine] = useState<Domaine>('electrique')
  const [langage, setLangage] = useState<Langage>('ladder')
  const [modele, setModele] = useState<Modele>('crouzet')
  const [entrees, setEntrees] = useState(4)
  const [sorties, setSorties] = useState(4)

  async function creer(e: FormEvent) {
    e.preventDefault()
    if (!nom.trim()) return
    ouvrirProjet(await creerProjet(base, moi.id, { nom: nom.trim(), machine: machine.trim(), doc: domaine === 'automate' ? { ...schemaVide('automate'), programme: programmeVide(langage, modele, entrees, sorties) } : schemaVide(domaine) }))
  }

  return (
    <form className="carte" onSubmit={(e) => void creer(e)}>
      <h2>Nouveau schéma</h2>
      <label>
        Nom du schéma
        <input required maxLength={200} value={nom} onChange={(e) => setNom(e.target.value)} />
      </label>
      <label>
        Machine (facultatif)
        <input maxLength={200} list="machines" placeholder="ex. Presse n° 2" value={machine} onChange={(e) => setMachine(e.target.value)} />
        <datalist id="machines">
          {machines.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </label>
      <label>
        Domaine
        <select value={domaine} onChange={(e) => setDomaine(e.target.value as Domaine)}>
          {DOMAINES_CREATION.map((d) => (
            <option key={d} value={d}>{NOMS_DOMAINES[d]}</option>
          ))}
        </select>
      </label>
      {domaine === 'automate' && (
        <>
          <label>
            Langage
            <select value={langage} onChange={(e) => setLangage(e.target.value as Langage)}>
              {LANGAGES.map((l) => (
                <option key={l} value={l}>{NOMS_LANGAGES[l]}</option>
              ))}
            </select>
          </label>
          <label>
            Gabarit
            <select value={modele} onChange={(e) => setModele(e.target.value as Modele)}>
              {MODELES.map((m) => (
                <option key={m} value={m}>{NOMS_MODELES[m]}</option>
              ))}
            </select>
          </label>
          <div className="ligne">
            <label>
              Entrées
              <input type="number" min={1} max={64} value={entrees} onChange={(e) => setEntrees(Math.min(64, Math.max(1, +e.target.value || 1)))} />
            </label>
            <label>
              Sorties
              <input type="number" min={1} max={64} value={sorties} onChange={(e) => setSorties(Math.min(64, Math.max(1, +e.target.value || 1)))} />
            </label>
          </div>
        </>
      )}
      <button>Créer</button>
    </form>
  )
}

function Groupes({ liste, moi, membres, enConflit }: { liste: Projet[]; moi: Moi; membres: Membre[]; enConflit: Set<string> }) {
  const machines = [...new Set(liste.map((p) => p.machine))].sort((a, b) => a.localeCompare(b, 'fr'))
  return (
    <>
      {machines.map((machine) => (
        <div key={machine} className="machine">
          <h3>{machine || 'Sans machine'}</h3>
          {(Object.keys(NOMS_DOMAINES) as Domaine[]).map((domaine) => {
            const sousListe = liste.filter((p) => p.machine === machine && p.doc.domaine === domaine)
            if (sousListe.length === 0) return null
            return (
              <div key={domaine}>
                <h4>{NOMS_DOMAINES[domaine]}</h4>
                {sousListe
                  .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
                  .map((p) => (
                    <Ligne key={p.id} projet={p} moi={moi} membres={membres} conflit={enConflit.has(p.id)} />
                  ))}
              </div>
            )
          })}
        </div>
      ))}
    </>
  )
}

function Reglages({ moi }: { moi: Moi }) {
  const [erreur, setErreur] = useState('')
  const niveau = moi.niveau ?? 'decouverte'
  async function choisir(n: 'decouverte' | 'pro') {
    setErreur('')
    try {
      await enregistrerNiveau(n)
    } catch {
      setErreur('Le niveau est noté sur cet appareil ; il sera envoyé au serveur plus tard.')
    }
  }
  return (
    <section className="carte">
      <h2>Réglages</h2>
      <fieldset className="niveau">
        <legend>Mon niveau</legend>
        <label>
          <input type="radio" name="niveau" checked={niveau === 'decouverte'} onChange={() => void choisir('decouverte')} /> Découverte : explications simples, et une personne habilitée pour toute intervention
        </label>
        <label>
          <input type="radio" name="niveau" checked={niveau === 'pro'} onChange={() => void choisir('pro')} /> Pro : vocabulaire de métier et rapports d’intervention
        </label>
      </fieldset>
      {erreur && <p className="aide">{erreur}</p>}
    </section>
  )
}

function Ligne({ projet, moi, membres, conflit }: { projet: Projet; moi: Moi; membres: Membre[]; conflit: boolean }) {
  const [menu, setMenu] = useState(false)
  const [edition, setEdition] = useState(false)
  const [panneau, setPanneau] = useState<'partage' | 'historique' | null>(null)
  const [erreur, setErreur] = useState('')
  const [nom, setNom] = useState(projet.nom)
  const [machine, setMachine] = useState(projet.machine)
  const proprietaire = projet.proprietaire === moi.id
  const peutModifier = proprietaire || projet.droit === 'ecriture'
  const de = membres.find((m) => m.id === projet.proprietaire)?.email ?? 'un autre membre'

  function exporter() {
    const adresse = URL.createObjectURL(new Blob([exporterProjet(projet)], { type: 'application/json' }))
    const lien = document.createElement('a')
    lien.href = adresse
    lien.download = `${projet.nom.replace(/[\\/:*?"<>|]/g, '-')}.json`
    lien.click()
    setTimeout(() => URL.revokeObjectURL(adresse), 1000)
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!nom.trim()) return
    await modifierProjet(base, projet.id, { nom: nom.trim(), machine: machine.trim() })
    setEdition(false)
    setMenu(false)
  }

  function supprimer() {
    if (confirm(`Supprimer « ${projet.nom} » sur tous vos appareils ? Les membres avec qui il est partagé le perdront aussi.`))
      void modifierProjet(base, projet.id, { supprime: true, conflitAvec: null })
  }

  async function quitter() {
    const perte = projet.enAttente ? ' Vos modifications pas encore envoyées seront perdues.' : ''
    if (!confirm(`Ne plus voir « ${projet.nom} » ? Le projet reste chez ${de}.${perte}`)) return
    try {
      await retirerPartage(projet.id, moi.id)
      await base.projets.delete(projet.id)
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible de quitter ce partage.')
    }
  }

  const etat = conflit ? 'conflit' : projet.enAttente ? 'en attente d’envoi' : 'à jour'
  const detail = proprietaire ? etat : `${etat} · de ${de} · ${projet.droit === 'ecriture' ? 'modification' : 'lecture seule'}`

  return (
    <div className="projet">
      <button className="discret gauche" onClick={() => ouvrirProjet(projet.id)}>
        <strong>{projet.nom}</strong>
        <span className={conflit ? 'conflit' : 'aide'}>{detail}</span>
      </button>
      <button className="discret" aria-label={`Actions pour ${projet.nom}`} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>
      {menu && (
        <div className="actions">
          {peutModifier && <button className="discret" onClick={() => setEdition(!edition)}>Renommer</button>}
          <button className="discret" onClick={exporter}>Exporter</button>
          {proprietaire && <button className="discret" onClick={() => setPanneau(panneau === 'partage' ? null : 'partage')}>Partager</button>}
          <button className="discret" onClick={() => setPanneau(panneau === 'historique' ? null : 'historique')}>Historique</button>
          {proprietaire ? (
            <button className="discret danger" onClick={supprimer}>Supprimer</button>
          ) : (
            <button className="discret danger" onClick={() => void quitter()}>Ne plus voir ce projet</button>
          )}
        </div>
      )}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {menu && edition && peutModifier && (
        <form className="renommer" onSubmit={(e) => void enregistrer(e)}>
          <label>
            Nom
            <input required maxLength={200} value={nom} onChange={(e) => setNom(e.target.value)} />
          </label>
          <label>
            Machine
            <input maxLength={200} value={machine} onChange={(e) => setMachine(e.target.value)} />
          </label>
          <button>Enregistrer</button>
        </form>
      )}
      {menu && panneau === 'partage' && proprietaire && <Partager projet={projet} moi={moi} fermer={() => setPanneau(null)} />}
      {menu && panneau === 'historique' && <Historique projet={projet} moi={moi} fermer={() => setPanneau(null)} />}
    </div>
  )
}

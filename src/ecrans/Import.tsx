// Import par relais Claude : choisir l'image, l'envoyer, coller la réponse, vérifier, enregistrer.
// L'appli n'appelle jamais une IA ; rien n'est enregistré sans la validation de la personne.
import { useEffect, useMemo, useRef, useState } from 'react'
import { base, type Moi } from '../lib/db.ts'
import { creerProjet } from '../lib/projets.ts'
import { retourListe, ouvrirProjet } from '../lib/route.ts'
import { LANGAGES, MODELES, NOMS_LANGAGES, NOMS_MODELES, type Langage, type Modele } from '../model/programme.ts'
import { NATURES, NOMS_DOMAINES, type Domaine } from '../model/schemaDoc.ts'
import { symbolesDe } from '../symboles/index.ts'
import { consignes, type Demande } from '../relais/colis.ts'
import { analyser, brochesDe, construire, estDouteux, reevaluer, type Brouillon, type BrouillonComposant, type BrouillonLiaison } from '../relais/conversion.ts'
import { copier, coller, envoyerParPartage, envoyerParPc, partagePossible } from '../relais/envoi.ts'
import { extraireReponse } from '../relais/extraction.ts'
import { CONTENUS, NOMS_CONTENUS, type Contenu, type Zone } from '../relais/format.ts'
import { liberer, preparer, type ImageColis } from '../relais/images.ts'
import { AideImport } from './AideImport.tsx'

const DOMAINES_SCHEMA: Domaine[] = ['electrique', 'hydraulique']

export function Import({ moi }: { moi: Moi }) {
  const [contenu, setContenu] = useState<Contenu>('schema')
  const [domaine, setDomaine] = useState<Domaine>('electrique')
  const [langage, setLangage] = useState<Langage>('ladder')
  const [modele, setModele] = useState<Modele>('siemens')
  const [precision, setPrecision] = useState('')
  const [images, setImages] = useState<ImageColis[]>([])
  const [textesCao, setTextesCao] = useState<string[]>([])
  const [avis, setAvis] = useState<string[]>([])
  const [erreurs, setErreurs] = useState<string[]>([])
  const [occupe, setOccupe] = useState(false)
  const [info, setInfo] = useState('')
  const [reponse, setReponse] = useState('')
  const [probleme, setProbleme] = useState<{ erreur: string; details: string[] } | null>(null)
  const [brouillon, setBrouillon] = useState<Brouillon>()
  const imagesRef = useRef<ImageColis[]>([])
  imagesRef.current = images
  useEffect(() => () => liberer(imagesRef.current), [])

  const domaineEffectif: Domaine = contenu === 'programme' ? 'automate' : contenu === 'carte' ? 'electronique' : domaine
  const demande: Demande = { contenu, domaine: domaineEffectif, langage, modele, images: images.length, textesCao, precision }
  const texteConsignes = useMemo(() => consignes(demande), [contenu, domaineEffectif, langage, modele, images.length, textesCao, precision]) // eslint-disable-line react-hooks/exhaustive-deps

  async function choisir(fichiers: FileList | null) {
    if (!fichiers?.length) return
    setOccupe(true)
    setInfo('')
    try {
      const prep = await preparer([...fichiers])
      setImages((avant) => [...avant, ...prep.images])
      setTextesCao((avant) => [...avant, ...prep.textes.filter((t) => !avant.includes(t))])
      setAvis(prep.avis)
      setErreurs(prep.erreurs)
    } finally {
      setOccupe(false)
    }
  }

  function retirerImage(i: number) {
    liberer([images[i]!])
    setImages(images.filter((_, j) => j !== i))
  }

  async function envoyer(mode: 'partage' | 'pc') {
    setInfo('')
    const r = mode === 'partage' ? await envoyerParPartage(texteConsignes, images) : await envoyerParPc(texteConsignes, images)
    if (r.mode === 'annule') return setInfo('Envoi annulé. Vous pouvez recommencer.')
    if (r.mode === 'partage')
      return setInfo(`Envoyé au menu Partager.${r.copie ? ' Les consignes sont aussi copiées : collez-les dans le message si elles n’y sont pas.' : ''} Revenez ici avec la réponse de Claude.`)
    setInfo(
      `${r.telecharge > 1 ? `${r.telecharge} images téléchargées` : 'Image téléchargée'}, claude.ai ouvert dans un nouvel onglet. ${r.copie ? 'Les consignes sont copiées : collez-les (Ctrl + V) dans le message.' : 'Copie automatique refusée : copiez les consignes ci-dessous à la main.'} Joignez l’image, envoyez, puis revenez ici avec la réponse.`,
    )
  }

  async function copierConsignes() {
    setInfo((await copier(texteConsignes)) ? 'Consignes copiées.' : 'Copie refusée par le navigateur : sélectionnez le texte ci-dessous et copiez-le.')
  }

  async function collerReponse() {
    const texte = await coller()
    if (texte === null) return setInfo('Le navigateur refuse la lecture du presse-papiers : collez la réponse à la main dans la zone ci-dessous (appui long, puis « Coller »).')
    setReponse(texte)
    setInfo('')
  }

  function verifier() {
    const r = extraireReponse(reponse)
    if (!r.ok) return setProbleme({ erreur: r.erreur, details: r.details })
    setProbleme(null)
    setBrouillon(analyser(r.reponse))
  }

  if (brouillon)
    return <Verification moi={moi} brouillon={brouillon} setBrouillon={setBrouillon} images={images} retour={() => setBrouillon(undefined)} />

  const partage = images.length > 0 && partagePossible(images)

  return (
    <>
      <div className="ligne entre">
        <button className="discret" onClick={retourListe}>← Retour</button>
        <h1>Importer avec Claude</h1>
      </div>
      <p className="aide">SchémaLab prépare l’envoi, c’est vous qui l’envoyez à Claude. Aucune donnée ne part toute seule.</p>

      <section className="carte" aria-label="Étape 1">
        <h2>1. Choisir l’image</h2>
        <label>
          Que contient l’image ?
          <select value={contenu} onChange={(e) => setContenu(e.target.value as Contenu)}>
            {CONTENUS.map((c) => (
              <option key={c} value={c}>{NOMS_CONTENUS[c]}</option>
            ))}
          </select>
        </label>
        {contenu === 'schema' && (
          <label>
            Domaine
            <select value={domaine} onChange={(e) => setDomaine(e.target.value as Domaine)}>
              {DOMAINES_SCHEMA.map((d) => (
                <option key={d} value={d}>{NOMS_DOMAINES[d]}</option>
              ))}
            </select>
          </label>
        )}
        {contenu === 'programme' && (
          <div className="ligne">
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
          </div>
        )}
        <div className="ligne">
          <label className="bouton">
            Prendre une photo
            <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void choisir(e.target.files); e.target.value = '' }} />
          </label>
          <label className="bouton">
            Choisir un fichier
            <input aria-label="Choisir un fichier" type="file" multiple accept="image/*,.pdf,application/pdf,.dwg,.dxf" hidden onChange={(e) => { void choisir(e.target.files); e.target.value = '' }} />
          </label>
        </div>
        {occupe && <p className="aide" role="status">Préparation en cours…</p>}
        {erreurs.map((e) => (
          <p key={e} className="erreur" role="alert">{e}</p>
        ))}
        {avis.map((a) => (
          <p key={a} className="aide">{a}</p>
        ))}
        {images.length > 0 && (
          <div className="miniatures">
            {images.map((im, i) => (
              <figure key={im.url}>
                <img src={im.url} alt={`Image ${i + 1}`} />
                <figcaption>
                  {i + 1}. {im.nom}
                  <button className="discret danger" onClick={() => retirerImage(i)}>Retirer</button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        {textesCao.length > 0 && <p className="aide">{textesCao.length} texte(s) lus dans le fichier de CAO (repères, étiquettes) : ils seront joints aux consignes.</p>}
        <label>
          Précision pour Claude (facultatif)
          <input maxLength={300} placeholder="ex. la page 2 est le circuit de commande" value={precision} onChange={(e) => setPrecision(e.target.value)} />
        </label>
      </section>

      <section className="carte" aria-label="Étape 2">
        <h2>2. Envoyer à Claude</h2>
        {images.length === 0 && <p className="aide">Choisissez d’abord une image.</p>}
        <div className="ligne">
          {partage && <button disabled={!images.length} onClick={() => void envoyer('partage')}>Envoyer à Claude (menu Partager)</button>}
          <button className={partage ? 'discret' : ''} disabled={!images.length} onClick={() => void envoyer('pc')}>
            {partage ? 'Méthode ordinateur' : 'Envoyer à Claude'}
          </button>
        </div>
        <p className="aide">
          {partage ? 'Le menu Partager s’ouvre : choisissez l’application Claude. ' : ''}
          Sur ordinateur : les consignes sont copiées, l’image est téléchargée et claude.ai s’ouvre.
        </p>
        <details>
          <summary>Voir les consignes envoyées</summary>
          <textarea readOnly rows={8} aria-label="Consignes pour Claude" value={texteConsignes} />
          <button className="discret" onClick={() => void copierConsignes()}>Copier les consignes</button>
        </details>
        {info && <p className="aide" role="status">{info}</p>}
      </section>

      <section className="carte" aria-label="Étape 3">
        <h2>3. Coller la réponse de Claude</h2>
        <button className="discret" onClick={() => void collerReponse()}>Coller la réponse</button>
        <textarea rows={6} aria-label="Réponse de Claude" placeholder="Collez ici la réponse de Claude (le grand bloc de texte)" value={reponse} onChange={(e) => setReponse(e.target.value)} />
        <button onClick={verifier} disabled={!reponse.trim()}>Vérifier la réponse</button>
        {probleme && (
          <div className="alerte" role="alert">
            <strong>{probleme.erreur}</strong>
            {probleme.details.length > 0 && (
              <ul>
                {probleme.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <AideImport />
    </>
  )
}

function Verification({ moi, brouillon, setBrouillon, images, retour }: { moi: Moi; brouillon: Brouillon; setBrouillon: (b: Brouillon) => void; images: ImageColis[]; retour: () => void }) {
  const [nom, setNom] = useState(brouillon.titre || 'Schéma importé')
  const [machine, setMachine] = useState('')
  const [choisi, setChoisi] = useState<string | null>(null)
  const [erreur, setErreur] = useState('')
  const maj = (f: (b: Brouillon) => Brouillon) => setBrouillon(reevaluer(f(brouillon)))
  const majComposant = (cle: string, m: Partial<BrouillonComposant>) => maj((b) => ({ ...b, composants: b.composants.map((c) => (c.cle === cle ? { ...c, ...m } : c)) }))
  const majLiaison = (cle: string, m: Partial<BrouillonLiaison>) => maj((b) => ({ ...b, liaisons: b.liaisons.map((l) => (l.cle === cle ? { ...l, ...m } : l)) }))

  const symboles = symbolesDe(brouillon.domaine)
  const actifs = brouillon.composants.filter((c) => !c.retire)
  const douteux = actifs.filter(estDouteux).length + brouillon.liaisons.filter((l) => !l.retire && estDouteux(l)).length
  const apercu = useMemo(() => {
    try {
      return construire(brouillon)
    } catch {
      return null
    }
  }, [brouillon])
  const zoneChoisie: Zone | undefined = brouillon.composants.find((c) => c.cle === choisi)?.zone
  const imageZone = zoneChoisie ? (images[zoneChoisie.page - 1] ?? images[0]) : undefined
  const libelle = (cle: string) => {
    const c = brouillon.composants.find((x) => x.cle === cle)
    return c ? `${c.repere || c.typeDemande} (${cle})` : cle
  }

  async function enregistrer() {
    setErreur('')
    try {
      const { doc } = construire(brouillon)
      ouvrirProjet(await creerProjet(base, moi.id, { nom: nom.trim() || 'Schéma importé', machine: machine.trim(), doc }))
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Enregistrement impossible.')
    }
  }

  const programmeIllisible = brouillon.contenu === 'programme' && !brouillon.programme

  return (
    <>
      <div className="ligne entre">
        <button className="discret" onClick={retour}>← Modifier la réponse</button>
        <h1>Vérifier l’import</h1>
      </div>
      <p className="alerte" role="note">Rien n’est enregistré tant que vous n’avez pas validé. Claude peut se tromper : contrôlez surtout les éléments en orange.</p>

      {brouillon.contenu === 'programme' ? (
        <section className="carte" aria-label="Programme importé">
          <h2>Programme d’automate</h2>
          {brouillon.programme ? (
            <p>
              {NOMS_LANGAGES[brouillon.programme.langage]} — {brouillon.programme.entreesSorties.length} entrée(s)/sortie(s),{' '}
              {brouillon.programme.langage === 'ladder' ? `${brouillon.programme.reseaux.length} réseau(x)` : brouillon.programme.langage === 'fbd' ? `${brouillon.programme.blocs.length} bloc(s)` : `${brouillon.programme.etapes.length} étape(s), ${brouillon.programme.transitions.length} transition(s)`}.
            </p>
          ) : (
            <p className="erreur" role="alert">Le programme ne peut pas être importé.</p>
          )}
          {brouillon.problemesProgramme.map((p) => (
            <p key={p} className={brouillon.programme ? 'doute' : 'erreur'}>{p}</p>
          ))}
          <p className="aide">Après l’import, ouvrez le projet : le programme se corrige dans l’éditeur et se teste en simulation.</p>
        </section>
      ) : (
        <>
          <section className="carte" aria-label="Composants">
            <h2>Composants ({actifs.length})</h2>
            {brouillon.composants.length === 0 && <p className="aide">Claude n’a trouvé aucun composant.</p>}
            {brouillon.composants.map((c) => (
              <div key={c.cle} className={`element${estDouteux(c) ? ' doute' : ''}${c.retire ? ' retire' : ''}${choisi === c.cle ? ' choisi' : ''}`} data-douteux={estDouteux(c)}>
                <div className="ligne">
                  <input aria-label={`Repère de ${c.cle}`} value={c.repere} maxLength={32} onChange={(e) => majComposant(c.cle, { repere: e.target.value })} />
                  <select aria-label={`Type de ${c.cle}`} value={c.type ?? ''} onChange={(e) => majComposant(c.cle, { type: e.target.value || null })}>
                    <option value="">— à choisir ({c.typeDemande}) —</option>
                    {symboles.map((s) => (
                      <option key={s.type} value={s.type}>{s.nom}</option>
                    ))}
                  </select>
                </div>
                <div className="ligne entre">
                  <span className="aide">Confiance {Math.round(c.confiance * 100)} %{c.zone ? '' : ' · pas de zone'}</span>
                  <span>
                    {c.zone && <button className="discret" onClick={() => setChoisi(choisi === c.cle ? null : c.cle)}>{choisi === c.cle ? 'Masquer' : 'Voir sur l’image'}</button>}{' '}
                    <button className="discret danger" onClick={() => majComposant(c.cle, { retire: !c.retire })}>{c.retire ? 'Rétablir' : 'Retirer'}</button>
                  </span>
                </div>
                {c.remarque && <p className="aide">{c.remarque}</p>}
                {c.problemes.map((p) => (
                  <p key={p} className="erreur">{p}</p>
                ))}
              </div>
            ))}
            {imageZone && zoneChoisie && (
              <div className="apercu-zone" aria-label="Zone sur l’image d’origine">
                <img src={imageZone.url} alt="Image d’origine" />
                <div className="cadre" style={{ left: `${zoneChoisie.x * 100}%`, top: `${zoneChoisie.y * 100}%`, width: `${Math.max(zoneChoisie.l, 0.02) * 100}%`, height: `${Math.max(zoneChoisie.h, 0.02) * 100}%` }} />
              </div>
            )}
            {choisi && !imageZone && <p className="aide">L’image d’origine n’est plus disponible (seule la réponse a été gardée).</p>}
          </section>

          <section className="carte" aria-label="Liaisons">
            <h2>Liaisons ({brouillon.liaisons.filter((l) => !l.retire).length})</h2>
            {brouillon.liaisons.length === 0 && <p className="aide">Aucune liaison trouvée. Vous pourrez les tracer dans l’éditeur.</p>}
            {brouillon.liaisons.map((l) => {
              const cDe = brouillon.composants.find((c) => c.cle === l.de.composant)
              const cVers = brouillon.composants.find((c) => c.cle === l.vers.composant)
              return (
                <div key={l.cle} className={`element${estDouteux(l) ? ' doute' : ''}${l.retire ? ' retire' : ''}`} data-douteux={estDouteux(l)}>
                  <div className="ligne">
                    <span>{libelle(l.de.composant)}</span>
                    <select aria-label={`Broche de départ de ${l.cle}`} value={l.de.broche} onChange={(e) => majLiaison(l.cle, { de: { ...l.de, broche: e.target.value } })}>
                      {[...new Set([l.de.broche, ...(cDe ? brochesDe(cDe) : [])])].map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div className="ligne">
                    <span>→ {libelle(l.vers.composant)}</span>
                    <select aria-label={`Broche d’arrivée de ${l.cle}`} value={l.vers.broche} onChange={(e) => majLiaison(l.cle, { vers: { ...l.vers, broche: e.target.value } })}>
                      {[...new Set([l.vers.broche, ...(cVers ? brochesDe(cVers) : [])])].map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div className="ligne entre">
                    <select aria-label={`Nature de ${l.cle}`} value={l.nature} onChange={(e) => majLiaison(l.cle, { nature: e.target.value as BrouillonLiaison['nature'] })}>
                      {NATURES.map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                    <span>
                      <span className="aide">Confiance {Math.round(l.confiance * 100)} % </span>
                      <button className="discret danger" onClick={() => majLiaison(l.cle, { retire: !l.retire })}>{l.retire ? 'Rétablir' : 'Retirer'}</button>
                    </span>
                  </div>
                  {l.problemes.map((p) => (
                    <p key={p} className="erreur">{p}</p>
                  ))}
                </div>
              )
            })}
          </section>

          {brouillon.defauts.length > 0 && (
            <section className="carte" aria-label="Défauts visibles">
              <h2>Défauts visibles (indicatif)</h2>
              <p className="aide">Observations de Claude sur l’image : seulement indicatives, elles ne remplacent pas la vérification par un professionnel. Elles seront gardées comme notes sous le schéma.</p>
              <ul>
                {brouillon.defauts.map((d, i) => (
                  <li key={i}>{d.description}{d.emplacement ? ` — près de ${d.emplacement}` : ''}</li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {brouillon.remarques.length > 0 && (
        <section className="carte" aria-label="Remarques de Claude">
          <h2>Remarques de Claude</h2>
          <ul>
            {brouillon.remarques.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </section>
      )}

      <section className="carte" aria-label="Enregistrer">
        <h2>Enregistrer</h2>
        <label>
          Nom du projet
          <input value={nom} maxLength={200} onChange={(e) => setNom(e.target.value)} />
        </label>
        <label>
          Machine (facultatif)
          <input value={machine} maxLength={200} onChange={(e) => setMachine(e.target.value)} />
        </label>
        {douteux > 0 && <p className="doute">{douteux} élément(s) douteux restent à contrôler.</p>}
        {apercu && apercu.ignores.length > 0 && (
          <div className="doute">
            <strong>{apercu.ignores.length} élément(s) seront laissés de côté :</strong>
            <ul>
              {apercu.ignores.slice(0, 6).map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        )}
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        <button disabled={programmeIllisible || !nom.trim() || (brouillon.contenu !== 'programme' && actifs.length === 0)} onClick={() => void enregistrer()}>
          Valider et enregistrer le projet
        </button>
      </section>
    </>
  )
}

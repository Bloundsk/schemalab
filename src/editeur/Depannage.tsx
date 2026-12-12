// Panneau « Dépanner » : sécurité d'abord (consignation), puis un test à la fois, puis conclusion et rapport.
// Tout est local : aucune donnée ne part, sauf si la personne choisit « Continuer avec Claude ».
import { liveQuery } from 'dexie'
import { useEffect, useMemo, useState } from 'react'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { creerIntervention, majIntervention, supprimerIntervention, interventionsDuProjet } from '../lib/interventions.ts'
import { coller, envoyerTexte } from '../relais/envoi.ts'
import { consignesDepannage, lireConclusion } from '../depannage/claude.ts'
import { evaluer, planifier, symptomes, type Plan } from '../depannage/diagnostic.ts'
import { rapportPdf, telechargerPdf } from '../depannage/pdf.ts'
import { dejaVerifie, mesuresDe, observationsDe } from '../depannage/resume.ts'
import { INTERDIT_CONTOURNEMENT, MENTION_DEPANNAGE, ORIENTATION_DECOUVERTE, RAPPEL_HABILITATION, RAPPEL_PRESSION, consignation } from '../depannage/securite.ts'
import type { Intervention, Niveau, Resultat } from '../depannage/types.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'

interface Props {
  doc: SchemaDoc
  projet: Projet
  moi: Moi
  surligner: (ids: string[]) => void
  fermer: () => void
}

const AUTRE = 'autre'
const dateCourte = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })

export function Depannage({ doc, projet, moi, surligner, fermer }: Props) {
  const niveau: Niveau = moi.niveau ?? 'decouverte'
  const [liste, setListe] = useState<Intervention[]>([])
  const [courId, setCourId] = useState<string | null>(null)

  useEffect(() => {
    const abonnement = liveQuery(() => interventionsDuProjet(base, moi.id, projet.id)).subscribe(setListe)
    return () => abonnement.unsubscribe()
  }, [moi.id, projet.id])

  const courante = liste.find((i) => i.id === courId) ?? null
  const retour = () => {
    surligner([])
    setCourId(null)
  }

  return (
    <aside className="panneau depannage" aria-label="Dépannage">
      <div className="ligne entre">
        <h2>Dépannage</h2>
        <button className="discret" onClick={() => { surligner([]); fermer() }}>Fermer</button>
      </div>
      <p className="aide">{MENTION_DEPANNAGE}</p>
      <p className="aide"><strong>{INTERDIT_CONTOURNEMENT}</strong></p>
      {niveau === 'decouverte' && <p className="alerte-info" role="note">{ORIENTATION_DECOUVERTE}</p>}
      {courante ? (
        <Intervenir key={courante.id} i={courante} doc={doc} niveau={niveau} surligner={surligner} retour={retour} demarrer={setCourId} moi={moi} projet={projet} />
      ) : (
        <Accueil doc={doc} liste={liste} niveau={niveau} moi={moi} projet={projet} ouvrir={setCourId} />
      )}
    </aside>
  )
}

function Accueil({ doc, liste, niveau, moi, projet, ouvrir }: { doc: SchemaDoc; liste: Intervention[]; niveau: Niveau; moi: Moi; projet: Projet; ouvrir: (id: string) => void }) {
  const choix = useMemo(() => symptomes(doc), [doc])
  const [symptomeId, setSymptomeId] = useState(choix[0]?.id ?? AUTRE)
  const [libre, setLibre] = useState('')
  const [intervenant, setIntervenant] = useState(moi.email)
  const [aSupprimer, setASupprimer] = useState<string | null>(null)
  const libelle = symptomeId === AUTRE ? libre.trim() : (choix.find((c) => c.id === symptomeId)?.libelle ?? '')

  async function commencer() {
    const i = await creerIntervention(base, { compte: moi.id, projetId: projet.id, projetNom: projet.nom, machine: projet.machine, niveau, symptome: libelle, symptomeId, intervenant })
    ouvrir(i.id)
  }

  return (
    <>
      <section className="champs">
        <label>
          Quelle est la panne ?
          <select value={symptomeId} onChange={(e) => setSymptomeId(e.target.value)}>
            {choix.map((c) => (
              <option key={c.id} value={c.id}>{c.libelle}</option>
            ))}
            <option value={AUTRE}>Autre panne (je la décris)</option>
          </select>
        </label>
        {symptomeId === AUTRE && (
          <label>
            Décrivez la panne
            <input value={libre} maxLength={200} onChange={(e) => setLibre(e.target.value)} placeholder="Ex. : la machine s’arrête au bout de 10 minutes" />
          </label>
        )}
        <label>
          Intervenant
          <input value={intervenant} maxLength={80} onChange={(e) => setIntervenant(e.target.value)} />
        </label>
        <button disabled={!libelle} onClick={() => void commencer()}>Commencer le dépannage</button>
      </section>
      <h3>Interventions de ce projet</h3>
      {liste.length === 0 ? (
        <p className="aide">Aucune intervention pour l’instant. Elles restent sur cet appareil.</p>
      ) : (
        <ul className="historique">
          {liste.map((i) => (
            <li key={i.id} className="carte">
              <strong>{i.symptome}</strong>
              <span className="aide">{dateCourte(i.creeLe)} · {i.etape === 'termine' ? 'terminée' : 'en cours'}{i.cause ? ` · ${i.cause}` : ''}</span>
              <div className="ligne">
                <button className="discret" onClick={() => ouvrir(i.id)}>{i.etape === 'termine' ? 'Ouvrir' : 'Reprendre'}</button>
                {aSupprimer === i.id ? (
                  <button className="danger" onClick={() => { void supprimerIntervention(base, i.id); setASupprimer(null) }}>Confirmer la suppression</button>
                ) : (
                  <button className="discret" onClick={() => setASupprimer(i.id)}>Supprimer</button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

interface PropsIntervenir {
  i: Intervention
  doc: SchemaDoc
  niveau: Niveau
  moi: Moi
  projet: Projet
  surligner: (ids: string[]) => void
  retour: () => void
  demarrer: (id: string) => void
}

function Intervenir({ i: depart, doc, niveau, moi, projet, surligner, retour, demarrer }: PropsIntervenir) {
  // Copie de travail : l'écran réagit tout de suite, l'enregistrement sur l'appareil suit.
  const [i, setI] = useState(depart)
  const etapes = useMemo(() => consignation(doc), [doc])
  const symptome = useMemo(() => symptomes(doc).find((s) => s.id === i.symptomeId) ?? null, [doc, i.symptomeId])
  const plan = useMemo(() => (symptome ? planifier(doc, symptome) : null), [doc, symptome])
  const maj = (patch: Partial<Intervention>) => {
    setI((avant) => ({ ...avant, ...patch }))
    void majIntervention(base, i.id, patch)
  }

  useEffect(() => () => surligner([]), [surligner])

  const entete = (
    <div className="ligne entre">
      <strong>{i.symptome}</strong>
      <button className="discret" onClick={retour}>← Interventions</button>
    </div>
  )

  if (i.etape === 'consignation') {
    const tout = etapes.every((_, n) => i.consignation.includes(n))
    return (
      <>
        {entete}
        <h3>1. Consignation de toutes les énergies</h3>
        <p className="aide">Avant toute intervention. Cochez chaque étape quand elle est faite.</p>
        <ul className="consignation">
          {etapes.map((e, n) => (
            <li key={n}>
              <label>
                <input
                  type="checkbox"
                  checked={i.consignation.includes(n)}
                  onChange={(ev) => maj({ consignation: ev.target.checked ? [...i.consignation, n] : i.consignation.filter((x) => x !== n) })}
                />
                <span>{e.texte}</span>
              </label>
            </li>
          ))}
        </ul>
        <button disabled={!tout} onClick={() => maj({ etape: 'diagnostic' })}>La consignation est faite — continuer</button>
        {!tout && <p className="aide">Cochez toutes les étapes pour continuer.</p>}
      </>
    )
  }

  if (i.etape === 'diagnostic') {
    return (
      <>
        {entete}
        {niveau === 'pro' ? (
          <DiagnosticPro i={i} plan={plan} surligner={surligner} maj={maj} demarrer={demarrer} moi={moi} projet={projet} />
        ) : (
          <DiagnosticDecouverte i={i} plan={plan} surligner={surligner} maj={maj} />
        )}
      </>
    )
  }

  return (
    <>
      {entete}
      <Conclusion i={i} doc={doc} plan={plan} niveau={niveau} maj={maj} etapes={etapes.map((e) => e.texte)} nouvelle={() => retour()} />
    </>
  )
}

// --- Niveau Pro : un test à la fois -----------------------------------------------------------------------------

function DiagnosticPro({ i, plan, surligner, maj, demarrer, moi, projet }: { i: Intervention; plan: Plan | null; surligner: (ids: string[]) => void; maj: (p: Partial<Intervention>) => void; demarrer: (id: string) => void; moi: Moi; projet: Projet }) {
  const etat = useMemo(() => (plan ? evaluer(plan, i.reponses) : null), [plan, i.reponses])
  const test = plan && etat?.prochain != null ? plan.tests.find((t) => t.j === etat.prochain) : undefined
  const [habilite, setHabilite] = useState(false)
  const [valeur, setValeur] = useState('')

  useEffect(() => {
    setHabilite(false)
    setValeur('')
    surligner(test?.elements ?? [])
  }, [test?.j, surligner])

  if (!plan || !etat) {
    return (
      <>
        <h3>2. Diagnostic</h3>
        <p className="aide">Ce schéma ne permet pas de remonter automatiquement de cette panne jusqu’à une source. Notez vos constats et concluez : vous pouvez aussi demander l’aide de Claude à l’étape suivante.</p>
        <button onClick={() => maj({ etape: 'conclusion' })}>Passer à la conclusion</button>
      </>
    )
  }

  const repondre = (r: Resultat) => maj({ reponses: [...i.reponses, { j: test!.j, r, valeur: valeur.trim() || undefined, le: new Date().toISOString() }] })
  const risque = test?.genre === 'tension' ? RAPPEL_HABILITATION : test?.genre === 'pression' ? RAPPEL_PRESSION : null
  const unique = etat.fini && etat.restants.length === 1 ? etat.restants[0]! : null

  async function poursuivre(symptomeId: string, libelle: string, cause: string) {
    // La première intervention est terminée avec la cause trouvée ; la suivante garde la même consignation.
    await majIntervention(base, i.id, { cause, etape: 'termine', termineLe: new Date().toISOString() })
    const n = await creerIntervention(base, { compte: moi.id, projetId: projet.id, projetNom: projet.nom, machine: projet.machine, niveau: 'pro', symptome: libelle, symptomeId, intervenant: i.intervenant })
    await majIntervention(base, n.id, { consignation: i.consignation, etape: 'diagnostic' })
    demarrer(n.id)
  }

  return (
    <>
      <h3>2. Diagnostic</h3>
      {etat.incoherent && (
        <div className="alerte" role="alert">
          <strong>Vos réponses ne sont pas cohérentes entre elles.</strong> Une mesure est peut-être fausse : revenez en arrière et refaites-la.
        </div>
      )}
      {test && (
        <section className="test" aria-label="Test à faire">
          <p className="aide">Test {i.reponses.filter((r) => r.r !== 'impossible').length + 1}</p>
          <h4>{test.titre}</h4>
          <p>{test.consigne}</p>
          <p><strong>Valeur ou état attendu :</strong> {test.attendu}</p>
          {risque && (
            <>
              <p className="alerte-info" role="note">{risque}</p>
              <label className="case">
                <input type="checkbox" checked={habilite} onChange={(e) => setHabilite(e.target.checked)} />
                <span>{test.genre === 'tension' ? 'Je suis habilité(e) pour cette mesure et je porte les protections.' : 'Je connais les risques et j’ai le matériel adapté.'}</span>
              </label>
            </>
          )}
          <label>
            Valeur lue (facultatif)
            <input value={valeur} maxLength={60} onChange={(e) => setValeur(e.target.value)} />
          </label>
          <div className="ligne">
            <button disabled={!!risque && !habilite} onClick={() => repondre('conforme')}>Conforme</button>
            <button disabled={!!risque && !habilite} onClick={() => repondre('non-conforme')}>Pas conforme</button>
            <button className="discret" onClick={() => repondre('impossible')}>Je ne peux pas le faire</button>
          </div>
        </section>
      )}
      {!etat.incoherent && etat.fini && (
        <section className="resultat" role="status">
          {unique ? (
            <>
              <h4>Cause la plus probable</h4>
              <p><strong>{unique.titre}</strong></p>
              <p>{unique.detail}</p>
              <p className="aide">Entre les deux derniers points de test, une connexion desserrée ou un fil coupé donne le même signe.</p>
              {unique.suite && (
                <button className="discret" onClick={() => void poursuivre(unique.suite!.symptomeId, unique.suite!.libelle, unique.titre)}>
                  Poursuivre : {unique.suite.libelle}
                </button>
              )}
            </>
          ) : (
            <>
              <h4>{etat.indetermine ? 'Plusieurs pistes restent' : 'Aucune cause trouvée'}</h4>
              {etat.indetermine && <p className="aide">Les tests qui permettraient de trancher n’ont pas été faits.</p>}
            </>
          )}
        </section>
      )}
      {etat.restants.length > 0 && (
        <details open={!etat.fini}>
          <summary>Causes encore possibles ({etat.restants.length})</summary>
          <ol className="causes">
            {etat.restants.map((s) => (
              <li key={s.titre + s.k}>
                <button className="lien" onClick={() => surligner(s.elements)}>{s.titre}</button>
              </li>
            ))}
          </ol>
        </details>
      )}
      <div className="ligne">
        {i.reponses.length > 0 && <button className="discret" onClick={() => maj({ reponses: i.reponses.slice(0, -1) })}>Annuler la dernière réponse</button>}
        <button
          className={etat.fini ? '' : 'discret'}
          onClick={() => maj({ etape: 'conclusion', cause: i.cause || (unique ? unique.titre : '') })}
        >
          Conclure l’intervention
        </button>
      </div>
      {plan.notes.map((n) => (
        <p key={n} className="aide">{n}</p>
      ))}
    </>
  )
}

// --- Niveau Découverte : comprendre, observer, prévenir ---------------------------------------------------------

function DiagnosticDecouverte({ i, plan, surligner, maj }: { i: Intervention; plan: Plan | null; surligner: (ids: string[]) => void; maj: (p: Partial<Intervention>) => void }) {
  const observations = observationsDe(plan)
  const causes = plan ? [...plan.suspects].sort((a, b) => b.poids - a.poids || a.k - b.k) : []
  return (
    <>
      <h3>2. Ce qui peut expliquer la panne</h3>
      <p className="alerte-info" role="note">Ne mesurez rien et n’ouvrez aucune armoire. Prévenez une personne habilitée : elle fera les contrôles.</p>
      {causes.length > 0 ? (
        <ol className="causes">
          {causes.map((s) => (
            <li key={s.titre + s.k}>
              <button className="lien" onClick={() => surligner(s.elements)}>{s.titre}</button>
              <span className="aide">{s.detail}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="aide">Ce schéma ne permet pas d’établir une liste de causes pour cette panne. Notez ce que vous voyez.</p>
      )}
      {observations.length > 0 && (
        <>
          <h4>À regarder, sans rien ouvrir</h4>
          <ul className="consignation">
            {observations.map((o, n) => (
              <li key={n}>
                <label>
                  <input type="checkbox" checked={i.constats.includes(n)} onChange={(e) => maj({ constats: e.target.checked ? [...i.constats, n] : i.constats.filter((x) => x !== n) })} />
                  <span>{o.texte}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="aide">Cochez ce que vous constatez. Cela sera noté dans l’intervention.</p>
        </>
      )}
      <button onClick={() => maj({ etape: 'conclusion' })}>Noter l’intervention</button>
    </>
  )
}

// --- Conclusion, relais Claude, rapport -------------------------------------------------------------------------

function Conclusion({ i, doc, plan, niveau, maj, etapes, nouvelle }: { i: Intervention; doc: SchemaDoc; plan: Plan | null; niveau: Niveau; maj: (p: Partial<Intervention>) => void; etapes: string[]; nouvelle: () => void }) {
  const [cause, setCause] = useState(i.cause)
  const [action, setAction] = useState(i.action)
  const [notes, setNotes] = useState(i.notes)
  const [intervenant, setIntervenant] = useState(i.intervenant)
  const termine = i.etape === 'termine'
  const mesures = mesuresDe(plan, i.reponses)

  const enregistrer = (patch: Partial<Intervention> = {}) => maj({ cause, action, notes, intervenant, ...patch })

  function pdf() {
    const consignes = etapes.filter((_, n) => i.consignation.includes(n))
    const octets = rapportPdf({ intervention: { ...i, cause, action, notes, intervenant }, consignes, mesures })
    telechargerPdf(octets, `intervention-${(i.machine || i.projetNom).replace(/[^\w-]+/g, '-')}-${i.creeLe.slice(0, 10)}.pdf`)
  }

  return (
    <>
      <h3>{termine ? 'Intervention enregistrée' : '3. Conclusion'}</h3>
      {niveau === 'decouverte' && !termine && <p className="aide">Notez ce qui a été constaté et la personne habilitée prévenue.</p>}
      <section className="champs">
        <label>
          Cause retenue
          <textarea rows={2} value={cause} maxLength={600} onChange={(e) => setCause(e.target.value)} />
        </label>
        <label>
          Action réalisée {niveau === 'decouverte' ? 'ou demandée' : ''}
          <textarea rows={2} value={action} maxLength={800} onChange={(e) => setAction(e.target.value)} />
        </label>
        <label>
          Notes
          <textarea rows={2} value={notes} maxLength={1200} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <label>
          Intervenant
          <input value={intervenant} maxLength={80} onChange={(e) => setIntervenant(e.target.value)} />
        </label>
      </section>
      <div className="ligne">
        {!termine && <button onClick={() => enregistrer({ etape: 'termine', termineLe: new Date().toISOString() })}>Enregistrer l’intervention</button>}
        {termine && <button onClick={() => enregistrer()}>Mettre à jour</button>}
        {niveau === 'pro' && <button className="discret" onClick={pdf}>Rapport PDF</button>}
        {!termine && <button className="discret" onClick={() => enregistrer({ etape: 'diagnostic' })}>← Retour au diagnostic</button>}
        {termine && <button className="discret" onClick={nouvelle}>Retour aux interventions</button>}
      </div>
      {niveau === 'decouverte' && <p className="aide">Le rapport PDF est disponible au niveau Pro (Réglages sur l’écran d’accueil).</p>}
      <AvecClaude i={i} doc={doc} plan={plan} niveau={niveau} notes={notes} appliquer={(c) => { setCause(c.cause); setAction(c.action); setNotes(c.notes || notes); maj({ origine: 'claude' }) }} />
    </>
  )
}

function AvecClaude({ i, doc, plan, niveau, notes, appliquer }: { i: Intervention; doc: SchemaDoc; plan: Plan | null; niveau: Niveau; notes: string; appliquer: (c: { cause: string; action: string; notes: string }) => void }) {
  const [ouverte, setOuverte] = useState(false)
  const [info, setInfo] = useState('')
  const [reponse, setReponse] = useState('')
  const [erreur, setErreur] = useState<{ erreur: string; details: string[] } | null>(null)
  const [proposition, setProposition] = useState<{ cause: string; action: string; notes: string } | null>(null)
  const texte = useMemo(
    () => (ouverte ? consignesDepannage({ doc, machine: i.machine, niveau, symptome: i.symptome, deja: dejaVerifie(plan, i.reponses, i.constats), notes }) : ''),
    [ouverte, doc, i.machine, i.symptome, i.reponses, i.constats, niveau, plan, notes],
  )

  async function envoyer() {
    const r = await envoyerTexte(texte)
    if (r.mode === 'annule') return setInfo('Envoi annulé.')
    setInfo(
      r.mode === 'partage'
        ? `Envoyé au menu Partager.${r.copie ? ' Le texte est aussi copié.' : ''} Revenez ici avec la conclusion de Claude.`
        : `claude.ai est ouvert. ${r.copie ? 'Le texte est copié : collez-le (Ctrl + V) dans le message.' : 'Copie refusée : copiez le texte ci-dessous à la main.'} Revenez ici avec la conclusion.`,
    )
  }

  async function collerReponse() {
    const t = await coller()
    if (t === null) return setInfo('Le navigateur refuse la lecture du presse-papiers : collez la réponse à la main dans la zone.')
    setReponse(t)
  }

  function lire() {
    const r = lireConclusion(reponse)
    if (!r.ok) return setErreur({ erreur: r.erreur, details: r.details })
    setErreur(null)
    setProposition(r.conclusion)
  }

  if (!ouverte)
    return (
      <section className="revue">
        <button className="discret" onClick={() => setOuverte(true)}>Continuer avec Claude…</button>
      </section>
    )

  return (
    <section className="revue" aria-label="Continuer avec Claude">
      <h3>Continuer avec Claude</h3>
      <p className="aide">
        L’appli ne contacte jamais Claude : elle prépare le contexte de la panne (schéma, ce qui a été vérifié, règles de sécurité) que vous envoyez vous-même avec votre compte Claude. À la fin, collez ici sa conclusion : vous la vérifiez avant de la garder.
      </p>
      <div className="ligne">
        <button onClick={() => void envoyer()}>Envoyer à Claude</button>
        <button className="discret" onClick={() => setOuverte(false)}>Fermer</button>
      </div>
      <details>
        <summary>Voir le texte envoyé</summary>
        <textarea readOnly rows={6} aria-label="Texte du dépannage" value={texte} />
      </details>
      {info && <p className="aide" role="status">{info}</p>}
      <button className="discret" onClick={() => void collerReponse()}>Coller la conclusion</button>
      <textarea rows={4} aria-label="Conclusion de Claude" placeholder="Collez ici la conclusion de Claude" value={reponse} onChange={(e) => setReponse(e.target.value)} />
      <button disabled={!reponse.trim()} onClick={lire}>Lire la conclusion</button>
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
      {proposition && (
        <div className="carte" aria-label="Conclusion proposée par Claude">
          <h4>Conclusion proposée par Claude</h4>
          <p><strong>Cause :</strong> {proposition.cause}</p>
          {proposition.action && <p><strong>Action :</strong> {proposition.action}</p>}
          {proposition.notes && <p><strong>Notes :</strong> {proposition.notes}</p>}
          <div className="ligne">
            <button onClick={() => { appliquer(proposition); setProposition(null); setReponse(''); setInfo('Conclusion reprise dans les champs ci-dessus : relisez-la, puis enregistrez.') }}>Reprendre dans l’intervention</button>
            <button className="discret" onClick={() => setProposition(null)}>Écarter</button>
          </div>
        </div>
      )}
    </section>
  )
}

import {
  Background,
  ConnectionMode,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  ViewportPortal,
  type Node,
  type OnNodesChange,
} from '@xyflow/react'
import '@xyflow/react/style.css'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { base, type Moi, type Projet } from '../lib/db.ts'
import { garderVersion, modifierProjet } from '../lib/projets.ts'
import { ouvrirEcran, ouvrirProjet, retourListe } from '../lib/route.ts'
import type { EtatSynchro } from '../lib/useSynchro.ts'
import { ajouterComposant, creerComposant, deplacer, GRILLE, relier, supprimer, tourner } from '../model/operations.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { derivations, type Point } from '../model/traces.ts'
import { trouverSymbole } from '../symboles/index.ts'
import { Fiche } from './Fiche.tsx'
import { annuler, appliquer, debuter, retablir } from './historique.ts'
import { mesures } from './mesures.ts'
import { Commandes, FicheAnimation, Mention, Visite } from './Animation.tsx'
import { Pupitre, Tableau } from './Tableau.tsx'
import { Liaison, couleurDe, type LiaisonArete } from './Liaison.tsx'
import { Noeud, type NoeudComposant } from './Noeud.tsx'
import { Palette } from './Palette.tsx'
import { interaction, type Sim } from '../simulation/index.ts'
import { useAnimation } from './useAnimation.ts'
import { plancheDe } from '../planches/index.ts'
import { a3d } from '../vue3d/disposition.ts'

// La 3D (three.js) est lourde, et la vérification, le dépannage et l'éditeur de programme servent moins souvent :
// ils ne se chargent que quand on les ouvre.
const Programme = lazy(() => import('../automate/Programme.tsx').then((m) => ({ default: m.Programme })))
const NouveauProgramme = lazy(() => import('../automate/Programme.tsx').then((m) => ({ default: m.NouveauProgramme })))
const Vue3D = lazy(() => import('../vue3d/Vue3D.tsx'))
const EcranPlanche = lazy(() => import('../planches/EcranPlanche.tsx').then((m) => ({ default: m.EcranPlanche })))
const EcranDoc = lazy(() => import('../planches/auto/EcranDoc.tsx').then((m) => ({ default: m.EcranDoc })))
const EcranHydro = lazy(() => import('../planches/hydro/EcranHydro.tsx').then((m) => ({ default: m.EcranHydro })))
const Verification = lazy(() => import('./Verification.tsx').then((m) => ({ default: m.Verification })))
const Depannage = lazy(() => import('./Depannage.tsx').then((m) => ({ default: m.Depannage })))
import { verifier } from '../verification/regles.ts'
import type { Probleme } from '../verification/types.ts'

interface Props {
  projet: Projet
  moi: Moi
  projets: Projet[]
  etat: EtatSynchro
}

export function Editeur(props: Props) {
  return (
    <ReactFlowProvider>
      <Atelier {...props} />
    </ReactFlowProvider>
  )
}

type NoeudTexte = Node<{ label: string }>
type Noeuds = (NoeudComposant | NoeudTexte)[]

const TYPES = { composant: Noeud }
const TYPES_LIAISONS = { liaison: Liaison }

interface Animation {
  sim: Sim
  agir: (id: string, phase: 'bas' | 'haut' | 'annule') => void
  visite: string | null
}

function noeudsDe(doc: SchemaDoc, selection: string | null, animation?: Animation, surlignes: string[] = []): Noeuds {
  return [
    ...doc.composants.map((c): NoeudComposant => {
      const { l, h } = mesures(c)
      return {
        id: c.id,
        type: 'composant',
        position: { x: c.x, y: c.y },
        width: l,
        height: h,
        data: {
          composant: c,
          anim: animation?.sim.composants[c.id],
          agir: animation && interaction(c) ? (phase) => animation.agir(c.id, phase) : undefined,
        },
        className: `${c.id === selection ? 'choisi' : ''} ${animation?.visite === c.id ? 'visite' : ''} ${surlignes.includes(c.id) ? 'surligne' : ''}`,
      }
    }),
    ...doc.annotations.map(
      (a): NoeudTexte => ({ id: a.id, position: { x: a.x, y: a.y }, data: { label: a.texte }, className: 'annotation', draggable: false, connectable: false }),
    ),
  ]
}

/** Ronds de dérivation des fils tracés, comme sur un plan. */
function Points({ doc }: { doc: SchemaDoc }) {
  const points = useMemo(() => {
    const ou = (bout: { composant: string; broche: string }): Point | null => {
      const c = doc.composants.find((x) => x.id === bout.composant)
      const b = c && mesures(c).broches.find((x) => x.id === bout.broche)
      return c && b ? [c.x + b.x, c.y + b.y] : null
    }
    return derivations(
      doc.liaisons.flatMap((l) => {
        const de = ou(l.de)
        const vers = ou(l.vers)
        return l.trace && de && vers ? [[de, ...l.trace, vers]] : []
      }),
    )
  }, [doc])
  return (
    <ViewportPortal>
      {points.map(([x, y]) => (
        <span key={`${x},${y}`} className="derivation" style={{ left: x, top: y }} />
      ))}
    </ViewportPortal>
  )
}

function Atelier({ projet, projets, etat, moi }: Props) {
  const [historique, setHistorique] = useState(() => debuter(projet.doc))
  const doc = historique.present
  const [selection, setSelection] = useState<string | null>(null)
  const [palette, setPalette] = useState(false)
  const [aPoser, setAPoser] = useState<string | null>(null)
  // Projet partagé en lecture seule : on peut l'animer et le simuler, pas le modifier.
  const lecture = projet.droit === 'lecture'
  const [animation, setAnimation] = useState(lecture)
  const [vueProgramme, setVueProgramme] = useState(false)
  const [verif, setVerif] = useState(false)
  const [depannage, setDepannage] = useState(false)
  const [vue3d, setVue3d] = useState(false)
  const [flux, setFlux] = useState(true)
  const [surlignes, setSurlignes] = useState<string[]>([])
  const [ignores, setIgnores] = useState<Set<string>>(new Set())
  const [avis, setAvis] = useState<Probleme[]>([])
  // Un projet « Automate » n'a pas de schéma à dessiner : son programme est toujours affiché et simulé.
  const seul = doc.domaine === 'automate'
  const anime = animation || seul
  const [visiteOuverte, setVisiteOuverte] = useState(false)
  const [etapeVisite, setEtapeVisite] = useState<string | null>(null)
  const anim = useAnimation(doc, anime)
  // Schéma qui a un dessin fait à la main : on l'ouvre sur ce dessin, les outils habituels restent à un clic.
  const planche = useMemo(() => plancheDe(doc), [doc])
  const [outils, setOutils] = useState(false)
  const surPlanche = !!planche && !outils
  const [noeuds, setNoeuds] = useState<Noeuds>(() => noeudsDe(doc, null))
  const { screenToFlowPosition, fitView } = useReactFlow()

  // Sauvegarde automatique, à chaque changement.
  const enregistre = useRef(projet.doc)
  useEffect(() => {
    if (doc === enregistre.current) return
    enregistre.current = doc
    void modifierProjet(base, projet.id, { doc })
  }, [doc, projet.id])

  const { sim, agir } = anim
  useEffect(
    () => setNoeuds(noeudsDe(doc, selection, animation ? { sim, agir, visite: etapeVisite } : undefined, surlignes)),
    [doc, selection, animation, sim, agir, etapeVisite, surlignes],
  )

  // Nombre d'avis à regarder (critiques et avertissements non ignorés), affiché sur le bouton « Vérifier ».
  const aRegarder = useMemo(
    () => (animation ? [] : verifier(doc)).filter((p) => p.gravite !== 'conseil' && !ignores.has(p.id)).length + avis.filter((p) => p.gravite !== 'conseil' && !ignores.has(p.id)).length,
    [doc, animation, ignores, avis],
  )

  // Un problème choisi : on cadre les éléments concernés.
  useEffect(() => {
    const noeudsCibles = surlignes.filter((id) => doc.composants.some((c) => c.id === id)).map((id) => ({ id }))
    if (!noeudsCibles.length) return
    const attente = setTimeout(() => void fitView({ nodes: noeudsCibles, padding: 0.8, maxZoom: 1.3, duration: 300 }), 50)
    return () => clearTimeout(attente)
  }, [surlignes, doc.composants, fitView])

  // Cadrage à l'ouverture, une fois les symboles mesurés.
  useEffect(() => {
    if (projet.doc.composants.length === 0) return
    const attente = setTimeout(() => void fitView({ padding: 0.2, maxZoom: 1.2 }), 100)
    return () => clearTimeout(attente)
  }, [fitView, projet.doc.composants.length, surPlanche])

  // Passer en animation change la taille du dessin : on le recadre en entier.
  useEffect(() => {
    if (!animation) return
    const attente = setTimeout(() => void fitView({ padding: 0.04, maxZoom: 1.4 }), 150)
    return () => clearTimeout(attente)
  }, [animation, fitView])

  const modifier = useCallback((suivant: SchemaDoc) => (lecture ? undefined : setHistorique((h) => appliquer(h, suivant))), [lecture])

  useEffect(() => {
    function clavier(e: KeyboardEvent) {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return
      const touche = e.key.toLowerCase()
      if (animation) {
        if (touche === 'escape') setSelection(null)
        return
      }
      if (e.ctrlKey || e.metaKey) {
        if (touche !== 'z' && touche !== 'y') return
        e.preventDefault()
        setHistorique(touche === 'y' || e.shiftKey ? retablir : annuler)
      } else if ((touche === 'delete' || touche === 'backspace') && selection) {
        modifier(supprimer(doc, selection))
        setSelection(null)
      } else if (touche === 'r' && selection) {
        modifier(tourner(doc, selection))
      } else if (touche === 'escape') {
        setAPoser(null)
        setSelection(null)
        setPalette(false)
      }
    }
    window.addEventListener('keydown', clavier)
    return () => window.removeEventListener('keydown', clavier)
  }, [doc, selection, modifier, animation])

  const surChangement: OnNodesChange<Noeuds[number]> = useCallback((changements) => setNoeuds((n) => changements.applyTo(n)), [])

  const liaisons: LiaisonArete[] = doc.liaisons.map((l) => {
    const flux = animation ? sim.liaisons[l.id] : undefined
    return {
      id: l.id,
      source: l.de.composant,
      sourceHandle: l.de.broche,
      target: l.vers.composant,
      targetHandle: l.vers.broche,
      type: 'liaison',
      data: { flux, trace: l.trace },
      className: `${l.nature} ${l.id === selection ? 'choisi' : ''} ${surlignes.includes(l.id) ? 'surligne' : ''} ${flux?.etat === 'repos' ? '' : flux?.phase ? `phase${flux.phase}` : couleurDe(flux?.teinte ?? null)}`,
      interactionWidth: animation ? 0 : 24,
    }
  })

  function changerMode(vers: boolean) {
    setVue3d(false)
    setAnimation(vers)
    setSelection(null)
    setPalette(false)
    setAPoser(null)
    setVisiteOuverte(false)
    setVerif(false)
    setDepannage(false)
    setSurlignes([])
  }

  const autre = projet.conflitAvec
    ? projets.find((p) => p.id === projet.conflitAvec)
    : projets.find((p) => p.conflitAvec === projet.id)

  function poser(x: number, y: number) {
    if (!aPoser) return
    const point = screenToFlowPosition({ x, y })
    const composant = creerComposant(doc, aPoser, point.x, point.y)
    const { l, h } = mesures(composant)
    modifier(ajouterComposant(doc, creerComposant(doc, aPoser, point.x - l / 2, point.y - h / 2)))
    setAPoser(null)
  }

  if (planche && surPlanche) {
    const ouvrirOutil = (outil: 'dessin' | 'verif' | 'depannage' | '3d') => {
      setOutils(true)
      changerMode(outil === '3d')
      setVue3d(outil === '3d')
      setVerif(outil === 'verif')
      setDepannage(outil === 'depannage')
    }
    return (
      <Suspense fallback={<p role="status">Chargement…</p>}>
        {planche.sorte === 'auto'
          ? <EcranDoc doc={doc} projet={projet} projets={projets} moi={moi} etat={etat} ouvrirOutil={ouvrirOutil} />
          : planche.sorte === 'hydraulique'
          ? <EcranHydro key={planche.planche.id} planche={planche.planche} projet={projet} projets={projets} moi={moi} etat={etat} ouvrirOutil={ouvrirOutil} />
          : <EcranPlanche key={planche.planche.id} planche={planche.planche} projet={projet} projets={projets} moi={moi} etat={etat} ouvrirOutil={ouvrirOutil} />}
      </Suspense>
    )
  }

  return (
    <div className={`editeur ${animation && !seul ? 'en-animation' : ''}`}>
      <header>
        <button className="discret" aria-label="Retour aux projets" onClick={retourListe}>←</button>
        <div className="titre">
          <strong>{projet.nom}</strong>
          <span role="status">{autre ? 'conflit' : projet.enAttente && etat === 'à jour' ? 'en attente' : etat}</span>
        </div>
        {!animation && (
          <>
            <button className="discret" aria-label="Annuler" title="Annuler (Ctrl+Z)" disabled={!historique.passe.length} onClick={() => setHistorique(annuler)}>↶</button>
            <button className="discret" aria-label="Rétablir" title="Rétablir (Ctrl+Y)" disabled={!historique.futur.length} onClick={() => setHistorique(retablir)}>↷</button>
          </>
        )}
        {!animation && !seul && (
          <>
            <button
              onClick={() => {
                setPalette(!palette)
                setSelection(null)
                setAPoser(null)
                setVerif(false)
                setDepannage(false)
                setSurlignes([])
              }}
            >
              + Symbole
            </button>
          </>
        )}
        {doc.domaine === 'electrique' && (doc.programme || !animation) && (
          <button className={vueProgramme ? '' : 'discret'} aria-pressed={vueProgramme} onClick={() => setVueProgramme(!vueProgramme)}>
            {vueProgramme ? 'Schéma' : 'Programme'}
          </button>
        )}
        {!animation && (
          <button
            className={verif ? '' : 'discret'}
            aria-pressed={verif}
            onClick={() => {
              setVerif(!verif)
              setDepannage(false)
              setSurlignes([])
              setSelection(null)
              setPalette(false)
              setAPoser(null)
            }}
          >
            Vérifier{aRegarder > 0 && <span className="pastille" aria-label={`${aRegarder} à regarder`}>{aRegarder}</span>}
          </button>
        )}
        {!animation && (
          <button
            className={depannage ? '' : 'discret'}
            aria-pressed={depannage}
            onClick={() => {
              setDepannage(!depannage)
              setVerif(false)
              setSurlignes([])
              setSelection(null)
              setPalette(false)
              setAPoser(null)
            }}
          >
            Dépanner
          </button>
        )}
        {!seul && !lecture && (
          <button className={animation ? 'discret' : ''} aria-pressed={animation} onClick={() => {
            if (planche && !animation) {
              changerMode(false)
              setOutils(false)
            } else changerMode(!animation)
          }}>
            {animation ? 'Dessiner' : 'Animer'}
          </button>
        )}
        {!seul && a3d(doc) && (
          <button
            className={vue3d ? '' : 'discret'}
            aria-pressed={vue3d}
            onClick={() => {
              if (vue3d) return setVue3d(false)
              changerMode(true)
              setVue3d(true)
            }}
          >
            {vue3d ? '2D' : '3D'}
          </button>
        )}
        <button className="discret" aria-label="Aide" title="Aide" onClick={() => ouvrirEcran('aide')}>?</button>
      </header>
      {lecture && <p className="lecture-seule" role="note">Lecture seule : ce projet est partagé avec vous. Vous pouvez l’animer et le simuler, mais pas le modifier.</p>}
      {anime && <Mention automate={seul || vueProgramme} />}
      {animation && !seul && <Pupitre doc={doc} sim={sim} agir={anim.agir} />}
      {anime && (
        <Commandes
          sim={sim}
          lecture={anim.lecture}
          surLecture={anim.setLecture}
          evenementSuivant={anim.evenementSuivant}
          remettre={anim.remettre}
          visiteOuverte={visiteOuverte}
          surVisite={seul ? undefined : () => setVisiteOuverte(!visiteOuverte)}
          avancerTemps={sim.automate ? () => anim.avancerMs(1000) : undefined}
          flux={seul ? undefined : flux}
          surFlux={setFlux}
        />
      )}

      {autre && (
        <div className="alerte ligne">
          <span>Modifié sur deux appareils. Vous voyez « {projet.nom} ».</span>
          <button className="discret" onClick={() => ouvrirProjet(autre.id)}>Voir l’autre</button>
          <button
            onClick={() => {
              if (confirm(`Garder « ${projet.nom} » et supprimer « ${autre.nom} » ?`)) void garderVersion(base, projet.id, autre.id)
            }}
          >
            Garder celle-ci
          </button>
        </div>
      )}
      {aPoser && (
        <div className="consigne ligne">
          <span>Touchez l’endroit où poser : {trouverSymbole(aPoser)?.nom}</span>
          <button className="discret" onClick={() => setAPoser(null)}>Abandonner</button>
        </div>
      )}

      <div className="poste">
      <div className={`zone ${aPoser ? 'pose' : ''} ${animation ? 'animation' : ''} ${flux ? '' : 'sans-flux'}`}>
        <ReactFlow<Noeuds[number]>
          nodes={noeuds}
          edges={liaisons}
          nodeTypes={TYPES}
          edgeTypes={TYPES_LIAISONS}
          nodesDraggable={!animation}
          nodesConnectable={!animation}
          onNodesChange={surChangement}
          onNodeDragStop={(_, noeud, deplaces) =>
            modifier(deplacer(doc, new Map([noeud, ...deplaces].map((n) => [n.id, n.position]))))
          }
          onNodeClick={(e, noeud) => {
            if (animation) return noeud.type === 'composant' ? setSelection(noeud.id) : undefined
            if (aPoser) return poser(e.clientX, e.clientY)
            // Toucher un point de raccordement sert à relier, pas à ouvrir les réglages.
            if (noeud.type !== 'composant' || (e.target as HTMLElement).closest('.react-flow__handle')) return
            setSelection(noeud.id)
            setPalette(false)
            setVerif(false)
            setDepannage(false)
            setSurlignes([])
          }}
          onEdgeClick={(_, liaison) => {
            if (animation) return
            setSelection(liaison.id)
            setPalette(false)
          }}
          onPaneClick={(e) => {
            if (aPoser) poser(e.clientX, e.clientY)
            else setSelection(null)
          }}
          onConnect={(c) => {
            if (c.sourceHandle && c.targetHandle)
              modifier(relier(doc, { composant: c.source, broche: c.sourceHandle }, { composant: c.target, broche: c.targetHandle }))
          }}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={15}
          snapToGrid
          snapGrid={[GRILLE, GRILLE]}
          elementsSelectable={false}
          deleteKeyCode={null}
          zoomOnDoubleClick={false}
          nodeDragThreshold={4}
          minZoom={0.2}
          maxZoom={3}
        >
          <Background gap={GRILLE * 2} />
          <Points doc={doc} />
          <Controls showInteractive={false} position={animation ? 'top-right' : 'bottom-left'} />
        </ReactFlow>
        {vue3d && (
          <Suspense fallback={<p className="vue3d vide" role="status">Chargement de la 3D…</p>}>
            <Vue3D doc={doc} sim={sim} agir={anim.agir} selection={selection} choisir={setSelection} retourner2d={() => setVue3d(false)} />
          </Suspense>
        )}
        {(seul || vueProgramme) && (
          <Suspense fallback={<p className="vide" role="status">Chargement…</p>}>
          <div className="programme-vue">
            {doc.programme ? (
              <Programme
                doc={doc}
                modifierProgramme={lecture || (animation && !seul) ? undefined : (p) => modifier({ ...doc, programme: p })}
                sim={anime ? sim.automate : null}
                surEntree={seul ? anim.basculerEntree : undefined}
                journal={anime ? anim.journal : undefined}
              />
            ) : (
              lecture ? <p className="aide">Ce projet n’a pas de programme.</p> : <NouveauProgramme doc={doc} creer={(p) => modifier({ ...doc, programme: p })} />
            )}
          </div>
          </Suspense>
        )}
        {animation && (visiteOuverte || selection) && (
          <div className="bas">
            {visiteOuverte ? (
              <Visite doc={doc} etapeCourante={setEtapeVisite} fermer={() => setVisiteOuverte(false)} />
            ) : (
              selection && <FicheAnimation doc={doc} sim={sim} id={selection} agir={anim.agir} fermer={() => setSelection(null)} />
            )}
          </div>
        )}
        {!animation && palette && (
          <Palette
            domaine={doc.domaine}
            fermer={() => setPalette(false)}
            choisir={(type) => {
              setAPoser(type)
              setPalette(false)
            }}
          />
        )}
        <Suspense fallback={null}>
        {!animation && verif && (
          <Verification
            doc={doc}
            modifier={lecture ? undefined : modifier}
            ignores={ignores}
            setIgnores={setIgnores}
            avis={avis}
            setAvis={setAvis}
            surligner={setSurlignes}
            fermer={() => {
              setVerif(false)
              setSurlignes([])
            }}
          />
        )}
        {!animation && depannage && (
          <Depannage
            doc={doc}
            projet={projet}
            moi={moi}
            surligner={setSurlignes}
            fermer={() => {
              setDepannage(false)
              setSurlignes([])
            }}
          />
        )}
        </Suspense>
        {!animation && !verif && !depannage && selection && <Fiche doc={doc} id={selection} modifier={modifier} fermer={() => setSelection(null)} />}
        {!animation && doc.composants.length === 0 && !aPoser && !palette && <p className="vide">Touchez « + Symbole » pour commencer.</p>}
      </div>
      {animation && !seul && <Tableau doc={doc} sim={sim} journal={anim.journal} choisir={setSelection} />}
      </div>
    </div>
  )
}

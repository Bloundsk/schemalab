import {
  Background,
  ConnectionMode,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type OnNodesChange,
} from '@xyflow/react'
import '@xyflow/react/style.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { base, type Projet } from '../lib/db.ts'
import { garderVersion, modifierProjet } from '../lib/projets.ts'
import { ouvrirProjet, retourListe } from '../lib/route.ts'
import type { EtatSynchro } from '../lib/useSynchro.ts'
import { ajouterComposant, creerComposant, deplacer, GRILLE, relier, supprimer, tourner } from '../model/operations.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { trouverSymbole } from '../symboles/index.ts'
import { Fiche } from './Fiche.tsx'
import { annuler, appliquer, debuter, retablir } from './historique.ts'
import { mesures } from './mesures.ts'
import { Noeud, type NoeudComposant } from './Noeud.tsx'
import { Palette } from './Palette.tsx'

interface Props {
  projet: Projet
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

function noeudsDe(doc: SchemaDoc, selection: string | null): Noeuds {
  return [
    ...doc.composants.map((c): NoeudComposant => {
      const { l, h } = mesures(c)
      return {
        id: c.id,
        type: 'composant',
        position: { x: c.x, y: c.y },
        width: l,
        height: h,
        data: { composant: c },
        className: c.id === selection ? 'choisi' : '',
      }
    }),
    ...doc.annotations.map(
      (a): NoeudTexte => ({ id: a.id, position: { x: a.x, y: a.y }, data: { label: a.texte }, className: 'annotation', draggable: false, connectable: false }),
    ),
  ]
}

function Atelier({ projet, projets, etat }: Props) {
  const [historique, setHistorique] = useState(() => debuter(projet.doc))
  const doc = historique.present
  const [selection, setSelection] = useState<string | null>(null)
  const [palette, setPalette] = useState(false)
  const [aPoser, setAPoser] = useState<string | null>(null)
  const [noeuds, setNoeuds] = useState<Noeuds>(() => noeudsDe(doc, null))
  const { screenToFlowPosition, fitView } = useReactFlow()

  // Sauvegarde automatique, à chaque changement.
  const enregistre = useRef(projet.doc)
  useEffect(() => {
    if (doc === enregistre.current) return
    enregistre.current = doc
    void modifierProjet(base, projet.id, { doc })
  }, [doc, projet.id])

  useEffect(() => setNoeuds(noeudsDe(doc, selection)), [doc, selection])

  // Cadrage à l'ouverture, une fois les symboles mesurés.
  useEffect(() => {
    if (projet.doc.composants.length === 0) return
    const attente = setTimeout(() => void fitView({ padding: 0.2, maxZoom: 1.2 }), 100)
    return () => clearTimeout(attente)
  }, [fitView, projet.doc.composants.length])

  const modifier = useCallback((suivant: SchemaDoc) => setHistorique((h) => appliquer(h, suivant)), [])

  useEffect(() => {
    function clavier(e: KeyboardEvent) {
      if ((e.target as HTMLElement).closest('input, select, textarea')) return
      const touche = e.key.toLowerCase()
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
  }, [doc, selection, modifier])

  const surChangement: OnNodesChange<Noeuds[number]> = useCallback((changements) => setNoeuds((n) => changements.applyTo(n)), [])

  const liaisons: Edge[] = doc.liaisons.map((l) => ({
    id: l.id,
    source: l.de.composant,
    sourceHandle: l.de.broche,
    target: l.vers.composant,
    targetHandle: l.vers.broche,
    type: 'smoothstep',
    pathOptions: { borderRadius: 0, offset: 10 },
    className: `${l.nature} ${l.id === selection ? 'choisi' : ''}`,
    interactionWidth: 24,
  }))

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

  return (
    <div className="editeur">
      <header>
        <button className="discret" aria-label="Retour aux projets" onClick={retourListe}>←</button>
        <div className="titre">
          <strong>{projet.nom}</strong>
          <span role="status">{autre ? 'conflit' : projet.enAttente && etat === 'à jour' ? 'en attente' : etat}</span>
        </div>
        <button className="discret" aria-label="Annuler" title="Annuler (Ctrl+Z)" disabled={!historique.passe.length} onClick={() => setHistorique(annuler)}>↶</button>
        <button className="discret" aria-label="Rétablir" title="Rétablir (Ctrl+Y)" disabled={!historique.futur.length} onClick={() => setHistorique(retablir)}>↷</button>
        <button
          onClick={() => {
            setPalette(!palette)
            setSelection(null)
            setAPoser(null)
          }}
        >
          + Symbole
        </button>
      </header>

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

      <div className={`zone ${aPoser ? 'pose' : ''}`}>
        <ReactFlow<Noeuds[number]>
          nodes={noeuds}
          edges={liaisons}
          nodeTypes={TYPES}
          onNodesChange={surChangement}
          onNodeDragStop={(_, noeud, deplaces) =>
            modifier(deplacer(doc, new Map([noeud, ...deplaces].map((n) => [n.id, n.position]))))
          }
          onNodeClick={(e, noeud) => {
            if (aPoser) return poser(e.clientX, e.clientY)
            // Toucher un point de raccordement sert à relier, pas à ouvrir les réglages.
            if (noeud.type !== 'composant' || (e.target as HTMLElement).closest('.react-flow__handle')) return
            setSelection(noeud.id)
            setPalette(false)
          }}
          onEdgeClick={(_, liaison) => {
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
          <Controls showInteractive={false} position="bottom-left" />
        </ReactFlow>
        {palette && (
          <Palette
            domaine={doc.domaine}
            fermer={() => setPalette(false)}
            choisir={(type) => {
              setAPoser(type)
              setPalette(false)
            }}
          />
        )}
        {selection && <Fiche doc={doc} id={selection} modifier={modifier} fermer={() => setSelection(null)} />}
        {doc.composants.length === 0 && !aPoser && !palette && <p className="vide">Touchez « + Symbole » pour commencer.</p>}
      </div>
    </div>
  )
}

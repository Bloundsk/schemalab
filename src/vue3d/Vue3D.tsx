// Vue 3D d'un projet : mêmes composants, même simulation que la vue 2D. Chargée à la demande (three.js est lourd).
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Group } from 'three'
import { Quaternion, Vector3 } from 'three'
import type { OrbitControls as ControlesThree } from 'three-stdlib'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import { interaction, type Sim } from '../simulation/index.ts'
import type { EtatComposant, FluxLiaison } from '../simulation/types.ts'
import type { Phase } from '../editeur/Noeud.tsx'
import { disposer, type Disposition, type Piece } from './disposition.ts'

export function webglDisponible(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
}

interface Props {
  doc: SchemaDoc
  sim: Sim
  agir: (id: string, phase: Phase) => void
  selection: string | null
  choisir: (id: string | null) => void
  retourner2d: () => void
}

const COULEURS_FLUX: Record<string, string> = { pos: '#dc2626', neg: '#2563eb', ac: '#ea580c', pression: '#dc2626', retour: '#2563eb' }

function couleurFlux(f: FluxLiaison | undefined): { couleur: string; intensite: number } {
  if (!f || f.etat === 'repos' || !f.teinte) return { couleur: '#6b7280', intensite: 0 }
  return { couleur: COULEURS_FLUX[f.teinte] ?? '#6b7280', intensite: f.etat === 'courant' ? 0.9 : 0.35 }
}

/** Un tube droit entre deux points. */
function Tube({ de, vers, rayon, couleur, intensite }: { de: [number, number, number]; vers: [number, number, number]; rayon: number; couleur: string; intensite: number }) {
  const { milieu, longueur, quat } = useMemo(() => {
    const a = new Vector3(...de)
    const b = new Vector3(...vers)
    const dir = b.clone().sub(a)
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize())
    return { milieu: a.clone().add(b).multiplyScalar(0.5), longueur: dir.length(), quat: q }
  }, [de, vers])
  if (longueur < 0.01) return null
  return (
    <mesh position={milieu} quaternion={quat}>
      <cylinderGeometry args={[rayon, rayon, longueur, 8]} />
      <meshStandardMaterial color={couleur} emissive={couleur} emissiveIntensity={intensite} />
    </mesh>
  )
}

function Materiau({ couleur, actif, choisi, lumiere }: { couleur: string; actif?: boolean; choisi?: boolean; lumiere?: string }) {
  const emis = choisi ? '#3b82f6' : actif ? (lumiere ?? '#22c55e') : '#000000'
  return <meshStandardMaterial color={couleur} emissive={emis} emissiveIntensity={choisi ? 0.55 : actif ? 0.7 : 0} roughness={0.55} />
}

function Forme3D({ p, etat, choisi, charge }: { p: Piece; etat?: EtatComposant; choisi: boolean; charge?: boolean }) {
  const [l, h, d] = p.forme.t
  const actif = !!etat?.actif || !!charge
  const rotor = useRef<Group>(null)
  const tourne = (p.forme.genre === 'moteur' || p.forme.genre === 'pompe') && !!etat?.actif
  useFrame((_, dt) => {
    if (tourne && rotor.current) rotor.current.rotation.x += dt * 9
  })
  const horizontal = l > h * 1.5
  switch (p.forme.genre) {
    case 'cylindre':
      return (
        <mesh rotation={horizontal ? [0, 0, Math.PI / 2] : [0, 0, 0]}>
          <cylinderGeometry args={horizontal ? [h / 2, h / 2, l, 16] : [l / 2, l / 2, h, 16]} />
          <Materiau couleur={p.forme.couleur} actif={actif} choisi={choisi} />
        </mesh>
      )
    case 'led':
      return (
        <group>
          <mesh position={[0, -h / 4, 0]}>
            <cylinderGeometry args={[l / 2, l / 2, h / 2, 16]} />
            <meshStandardMaterial color="#374151" />
          </mesh>
          <mesh position={[0, h / 6, 0]}>
            <sphereGeometry args={[l / 2.2, 16, 12]} />
            <Materiau couleur={p.forme.couleur} actif={actif} choisi={choisi} lumiere={p.forme.couleur} />
          </mesh>
        </group>
      )
    case 'moteur':
    case 'pompe':
      return (
        <group>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[h / 2, h / 2, l * 0.75, 24]} />
            <Materiau couleur={p.forme.couleur} choisi={choisi} />
          </mesh>
          {/* Ventilateur en bout d'arbre : il tourne quand le moteur est alimenté. */}
          <group ref={rotor} position={[l * 0.45, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.08, h * 0.9, 0.12]} />
              <meshStandardMaterial color={actif ? '#facc15' : '#d1d5db'} />
            </mesh>
            <mesh>
              <boxGeometry args={[0.08, 0.12, h * 0.9]} />
              <meshStandardMaterial color={actif ? '#facc15' : '#d1d5db'} />
            </mesh>
          </group>
          <mesh position={[0, -h / 2 - 0.1, 0]}>
            <boxGeometry args={[l * 0.6, 0.2, d * 0.8]} />
            <meshStandardMaterial color="#4b5563" />
          </mesh>
        </group>
      )
    case 'verin': {
      const corps = l * 0.6
      const course = l * 0.4
      const sortie = (etat?.position ?? 0) * course
      return (
        <group>
          <mesh position={[-l / 2 + corps / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[h / 2, h / 2, corps, 20]} />
            <Materiau couleur={p.forme.couleur} choisi={choisi} />
          </mesh>
          <mesh position={[-l / 2 + corps + (sortie + 0.3) / 2 - 0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[h / 5, h / 5, sortie + 0.3, 12]} />
            <meshStandardMaterial color="#e5e7eb" metalness={0.5} roughness={0.3} />
          </mesh>
        </group>
      )
    }
    case 'reservoir':
      return (
        <mesh>
          <boxGeometry args={[l, h, d]} />
          <Materiau couleur={p.forme.couleur} choisi={choisi} />
        </mesh>
      )
    case 'accumulateur':
      return (
        <group>
          <mesh>
            <cylinderGeometry args={[l / 2, l / 2, h * 0.75, 20]} />
            <Materiau couleur={p.forme.couleur} actif={charge} choisi={choisi} lumiere="#f59e0b" />
          </mesh>
          <mesh position={[0, h * 0.375, 0]}>
            <sphereGeometry args={[l / 2, 20, 12]} />
            <Materiau couleur={p.forme.couleur} actif={charge} choisi={choisi} lumiere="#f59e0b" />
          </mesh>
        </group>
      )
    default:
      return (
        <mesh>
          <boxGeometry args={[l, h, d]} />
          <Materiau couleur={p.forme.couleur} actif={actif} choisi={choisi} />
        </mesh>
      )
  }
}

function Piece3D({ p, sim, doc, choisi, agir, choisir }: { p: Piece; sim: Sim; doc: SchemaDoc; choisi: boolean; agir: Props['agir']; choisir: Props['choisir'] }) {
  const etat = sim.composants[p.id]
  const composant = doc.composants.find((c) => c.id === p.id)
  const regle = composant && interaction(composant)
  // Un contacteur ou un relais alimenté se soulève un peu : on voit qu'il « colle ».
  const y = p.pos[1] + (etat?.actif && p.zone !== 'plan' ? 0.06 : 0)
  const appui = regle?.genre === 'bouton'
  const actions = {
    onPointerDown: (e: { stopPropagation: () => void }) => {
      if (appui) {
        e.stopPropagation()
        agir(p.id, 'bas')
      }
    },
    onPointerUp: () => {
      if (appui) agir(p.id, 'haut')
    },
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation()
      choisir(p.id)
      if (regle && !appui) agir(p.id, 'haut')
    },
  }
  return (
    <group position={[p.pos[0], y, p.pos[2]]} rotation={[0, p.tourne, 0]} {...actions}>
      <Forme3D p={p} etat={etat} choisi={choisi} charge={sim.charges[p.id]} />
      <Html position={[0, p.forme.t[1] / 2 + 0.35 + p.niveauEtiquette * 0.55, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'auto' }}>
        <button
          className={`etiquette3d${choisi ? ' choisie' : ''}${regle ? ' agit' : ''}${etat?.actif ? ' actif' : ''}`}
          onPointerDown={(e) => {
            e.stopPropagation()
            if (appui) agir(p.id, 'bas')
          }}
          onPointerUp={() => {
            if (appui) agir(p.id, 'haut')
          }}
          onClick={() => {
            choisir(p.id)
            if (regle && !appui) agir(p.id, 'haut')
          }}
          aria-label={`${p.nom}${regle ? ` — ${regle.invite}` : ''}`}
        >
          {p.nom}
        </button>
      </Html>
    </group>
  )
}

function Cadrage({ dispo, recentrer }: { dispo: Disposition; recentrer: number }) {
  const { camera } = useThree()
  const controles = useRef<ControlesThree>(null)
  useEffect(() => {
    const [cx, cy, cz] = dispo.support.pos
    const e = dispo.etendue
    if (dispo.vue === 'armoire') camera.position.set(cx, cy, e * 1.25 + 6)
    else camera.position.set(cx, e * 0.95 + 4, cz + e * 0.45 + 4)
    camera.lookAt(cx, cy, cz)
    controles.current?.target.set(cx, cy, cz)
    controles.current?.update()
  }, [dispo, recentrer, camera])
  return <OrbitControls ref={controles} makeDefault enableDamping dampingFactor={0.12} minDistance={3} maxDistance={dispo.etendue * 4 + 20} />
}

export default function Vue3D({ doc, sim, agir, selection, choisir, retourner2d }: Props) {
  const dispo = useMemo(() => disposer(doc), [doc])
  const [recentrer, setRecentrer] = useState(0)
  const [ok] = useState(webglDisponible)

  if (!ok || !dispo)
    return (
      <div className="vue3d vide" role="alert">
        <p>{dispo ? 'Ce navigateur ne sait pas afficher la 3D (WebGL indisponible).' : 'Pas de vue 3D pour ce projet.'}</p>
        <button onClick={retourner2d}>Revenir à la vue 2D</button>
      </div>
    )

  const parId = new Map(dispo.pieces.map((p) => [p.id, p]))
  return (
    <div className="vue3d" aria-label="Vue 3D">
      <Canvas dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'low-power' }} camera={{ fov: 45, near: 0.1, far: 500 }} onPointerMissed={() => choisir(null)}>
        <color attach="background" args={['#e5e7eb']} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[8, 16, 10]} intensity={1.6} />
        <directionalLight position={[-8, 6, -6]} intensity={0.5} />
        <Cadrage dispo={dispo} recentrer={recentrer} />
        <mesh position={dispo.support.pos}>
          <boxGeometry args={dispo.support.t} />
          <meshStandardMaterial color={dispo.support.couleur} roughness={0.8} />
        </mesh>
        {dispo.rails.map((r, i) => (
          <mesh key={i} position={[r.x + r.l / 2, r.y - 0.12, 0.1]}>
            <boxGeometry args={[r.l, 0.18, 0.12]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
          </mesh>
        ))}
        {dispo.vue !== 'armoire' &&
          doc.liaisons.map((l) => {
            const a = parId.get(l.de.composant)
            const b = parId.get(l.vers.composant)
            if (!a || !b) return null
            const { couleur, intensite } = couleurFlux(sim.liaisons[l.id])
            const haut = (q: Piece): [number, number, number] => [q.pos[0], dispo.vue === 'hydraulique' ? q.pos[1] : 0.12, q.pos[2]]
            return <Tube key={l.id} de={haut(a)} vers={haut(b)} rayon={dispo.vue === 'hydraulique' ? 0.07 : 0.045} couleur={couleur} intensite={intensite} />
          })}
        {dispo.pieces.map((p) => (
          <Piece3D key={p.id} p={p} sim={sim} doc={doc} choisi={selection === p.id} agir={agir} choisir={choisir} />
        ))}
      </Canvas>
      <div className="outils3d">
        <button onClick={() => setRecentrer((n) => n + 1)}>Recentrer</button>
        <span className="aide">Glissez pour tourner, pincez ou molette pour zoomer.</span>
      </div>
      {dispo.vue === 'armoire' && <p className="note3d">Armoire simplifiée : les appareils sont rangés par famille sur des rails DIN, ce n’est pas leur implantation réelle.</p>}
      {dispo.cachees.length > 0 && <p className="note3d">{dispo.cachees.length} contact(s) auxiliaire(s) ne sont pas dessinés : ils font partie des contacteurs et relais.</p>}
    </div>
  )
}

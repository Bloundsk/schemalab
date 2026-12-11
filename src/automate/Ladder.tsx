// Ladder : dessin des réseaux (contacts en série et en parallèle, sorties à droite) et édition.
import type { ReactNode } from 'react'
import type { Element, Programme, Reseau, SortieLadder } from '../model/programme.ts'
import {
  ajouterContact, ajouterReseau, ajouterSortie, commenterReseau, deplacerReseau, mettreEnParallele, modifierContact, modifierSortie,
  supprimerElement, supprimerReseau, supprimerSortie, variablesConnues,
} from './edition.ts'
import { Champ, lireSecondes, secondes, secondesCourt, verifierNom } from './Champ.tsx'
import type { EtatProgramme } from './executer.ts'

const LARG = 70
const HAUT = 44

type Selection = { reseau: string; genre: 'element' | 'sortie'; id: string } | null

interface Mesure { w: number; h: number }
const mesureEl = (e: Element): Mesure => (e.t === 'contact' ? { w: LARG, h: HAUT } : mesureBranches(e.branches))
function mesureSerie(els: Element[]): Mesure {
  return els.reduce<Mesure>((m, e) => ({ w: m.w + mesureEl(e).w, h: Math.max(m.h, mesureEl(e).h) }), { w: 0, h: HAUT })
}
function mesureBranches(branches: Element[][]): Mesure {
  const ms = branches.map(mesureSerie)
  return { w: Math.max(...ms.map((m) => m.w)) + 24, h: ms.reduce((s, m) => s + m.h, 0) }
}

interface Ctx {
  etat?: EtatProgramme
  selection: Selection
  reseau: string
  choisir?: (s: Selection) => void
}

const VERT = '#16a34a'
const GRIS = 'currentColor'

function Contact({ e, x, y, c }: { e: Extract<Element, { t: 'contact' }>; x: number; y: number; c: Ctx }) {
  const cy = y + HAUT / 2
  const apres = c.etat?.trace.elements[e.id]
  const v = !!c.etat?.vars[e.variable]
  const ferme = e.front ? false : e.nf ? !v : v
  const choisi = c.selection?.id === e.id
  return (
    <g onClick={() => c.choisir?.({ reseau: c.reseau, genre: 'element', id: e.id })} style={{ cursor: c.choisir ? 'pointer' : undefined }} data-element={e.id}>
      {choisi && <rect x={x + 2} y={y + 2} width={LARG - 4} height={HAUT - 4} fill="#2563eb22" stroke="#2563eb" strokeDasharray="4 3" rx={4} />}
      <path d={`M${x} ${cy}H${x + 25} M${x + 45} ${cy}H${x + LARG}`} stroke={apres ? VERT : GRIS} strokeWidth={apres ? 2.5 : 1.5} />
      <path d={`M${x + 25} ${cy - 10}V${cy + 10} M${x + 45} ${cy - 10}V${cy + 10}`} stroke={c.etat && ferme ? VERT : GRIS} strokeWidth={2} />
      {e.nf && <path d={`M${x + 22} ${cy + 10}L${x + 48} ${cy - 10}`} stroke={GRIS} strokeWidth={1.5} />}
      {e.front && <text x={x + 35} y={cy + 4} textAnchor="middle" fontSize={11} fill="currentColor" stroke="none">{e.front === 'montant' ? 'P' : 'N'}</text>}
      <text x={x + 35} y={y + 12} textAnchor="middle" fontSize={11} fill="currentColor" stroke="none">{e.variable}</text>
      <rect x={x} y={y} width={LARG} height={HAUT} fill="transparent" stroke="none" />
    </g>
  )
}

function Serie({ els, x, y, c, largeur }: { els: Element[]; x: number; y: number; c: Ctx; largeur?: number }): ReactNode {
  const noeuds: ReactNode[] = []
  let cx = x
  for (const e of els) {
    if (e.t === 'contact') {
      noeuds.push(<Contact key={e.id} e={e} x={cx} y={y} c={c} />)
      cx += LARG
    } else {
      const m = mesureBranches(e.branches)
      const apres = c.etat?.trace.elements[e.id]
      const couleur = apres ? VERT : GRIS
      let by = y
      const bx = cx + 12
      const interieur = m.w - 24
      e.branches.forEach((b, i) => {
        const mb = mesureSerie(b)
        const cy = by + HAUT / 2
        noeuds.push(<Serie key={`${e.id}-${i}`} els={b} x={bx} y={by} c={c} />)
        // Remplissage entre la fin de la branche et le bord droit du parallèle.
        noeuds.push(<path key={`${e.id}-f${i}`} d={`M${cx} ${cy}H${bx} M${bx + mb.w} ${cy}H${bx + interieur + 12}`} stroke={couleur} strokeWidth={apres ? 2.5 : 1.5} fill="none" />)
        by += mb.h
      })
      const dernier = y + m.h - HAUT / 2
      noeuds.push(<path key={`${e.id}-v`} d={`M${cx} ${y + HAUT / 2}V${dernier} M${cx + m.w} ${y + HAUT / 2}V${dernier}`} stroke={couleur} strokeWidth={apres ? 2.5 : 1.5} fill="none" />)
      cx += m.w
    }
  }
  if (largeur && cx < x + largeur) noeuds.push(<path key="remplissage" d={`M${cx} ${y + HAUT / 2}H${x + largeur}`} stroke={els.length === 0 || c.etat?.trace.elements[els.at(-1)!.id] ? VERT : GRIS} strokeWidth={1.5} fill="none" />)
  return <>{noeuds}</>
}

const LARG_SORTIE = 120

function Sortie({ s, x, y, c, puissance }: { s: SortieLadder; x: number; y: number; c: Ctx; puissance: boolean }) {
  const cy = y + HAUT / 2
  const choisi = c.selection?.id === s.id
  const v = !!c.etat?.vars[s.variable]
  const fil = puissance ? VERT : GRIS
  let corps: ReactNode
  if (s.t === 'bobine') {
    const lettre = s.mode === 'set' ? 'S' : s.mode === 'reset' ? 'R' : s.mode === 'nf' ? '/' : ''
    corps = (
      <>
        <path d={`M${x + 36} ${cy - 13}a14 14 0 0 0 0 26 M${x + 64} ${cy - 13}a14 14 0 0 1 0 26`} fill="none" stroke={c.etat && v ? VERT : GRIS} strokeWidth={2} />
        <text x={x + 50} y={cy + 4} textAnchor="middle" fontSize={11} fill="currentColor" stroke="none">{lettre}</text>
        <text x={x + 50} y={y + 11} textAnchor="middle" fontSize={11} fill="currentColor" stroke="none">{s.variable}</text>
      </>
    )
  } else {
    const detail =
      s.t === 'tempo'
        ? `${secondesCourt(c.etat?.tempos[s.variable] ?? 0)} / ${secondes(s.delai)} s`
        : `${c.etat?.compteurs[s.variable] ?? 0} / ${s.preset}`
    corps = (
      <>
        <rect x={x + 24} y={y + 2} width={86} height={HAUT - 4} rx={3} fill={c.etat && v ? '#16a34a33' : 'none'} stroke={c.etat && v ? VERT : GRIS} strokeWidth={1.5} />
        <text x={x + 67} y={y + 17} textAnchor="middle" fontSize={11} fill="currentColor" stroke="none">{s.t === 'tempo' ? s.type : 'CTU'} {s.variable}</text>
        <text x={x + 67} y={y + 33} textAnchor="middle" fontSize={10} fill="currentColor" stroke="none">{detail}</text>
      </>
    )
  }
  return (
    <g onClick={() => c.choisir?.({ reseau: c.reseau, genre: 'sortie', id: s.id })} style={{ cursor: c.choisir ? 'pointer' : undefined }} data-sortie={s.id}>
      {choisi && <rect x={x + 18} y={y + 1} width={LARG_SORTIE - 14} height={HAUT - 2} fill="#2563eb22" stroke="#2563eb" strokeDasharray="4 3" rx={4} />}
      <path d={`M${x} ${cy}H${x + 24} M${x + 110} ${cy}H${x + LARG_SORTIE}`} stroke={fil} strokeWidth={puissance ? 2.5 : 1.5} fill="none" />
      {corps}
      <rect x={x} y={y} width={LARG_SORTIE} height={HAUT} fill="transparent" stroke="none" />
    </g>
  )
}

function DessinReseau({ r, c }: { r: Reseau; c: Ctx }) {
  const logique = mesureSerie(r.logique)
  const hauteur = Math.max(logique.h, r.sorties.length * HAUT)
  const xLogique = 14
  const xSorties = xLogique + Math.max(logique.w, LARG) + 30
  const largeur = xSorties + LARG_SORTIE + 14
  const puissance = !!c.etat?.trace.reseaux[r.id]
  const cy = HAUT / 2
  const fil = puissance ? VERT : GRIS
  const epaisseur = puissance ? 2.5 : 1.5
  return (
    <svg width={largeur} height={hauteur + 4} viewBox={`0 0 ${largeur} ${hauteur + 4}`} fill="none" stroke="currentColor" role="img" aria-label={`Réseau ${r.commentaire ?? ''}`}>
      <path d={`M3 0V${hauteur} M${largeur - 3} 0V${hauteur}`} strokeWidth={3} stroke="currentColor" />
      <path d={`M3 ${cy}H${xLogique}`} stroke={GRIS} strokeWidth={1.5} />
      <Serie els={r.logique} x={xLogique} y={0} c={c} />
      <path d={`M${xLogique + logique.w} ${cy}H${xSorties}`} stroke={fil} strokeWidth={epaisseur} />
      {r.sorties.length > 1 && <path d={`M${xSorties} ${cy}V${(r.sorties.length - 1) * HAUT + cy}`} stroke={fil} strokeWidth={epaisseur} />}
      {r.sorties.map((s, i) => (
        <Sortie key={s.id} s={s} x={xSorties} y={i * HAUT} c={c} puissance={puissance} />
      ))}
      {r.sorties.map((s, i) => (
        <path key={s.id} d={`M${xSorties + LARG_SORTIE} ${i * HAUT + cy}H${largeur - 3}`} stroke={puissance ? VERT : GRIS} strokeWidth={epaisseur} />
      ))}
    </svg>
  )
}

interface Props {
  prog: Programme
  etat?: EtatProgramme
  modifier?: (p: Programme) => void
  selection: Selection
  choisir: (s: Selection) => void
}

export function Ladder({ prog, etat, modifier, selection, choisir }: Props) {
  const suggestions = variablesConnues(prog)
  const ctx = (r: Reseau): Ctx => ({ etat, selection, reseau: r.id, choisir: modifier ? choisir : undefined })
  return (
    <div className="ladder">
      {prog.reseaux.length === 0 && <p className="aide">Aucun réseau pour l’instant.{modifier ? ' Touchez « + Réseau » pour commencer.' : ''}</p>}
      {prog.reseaux.map((r, i) => (
        <section key={r.id} className="reseau" aria-label={`Réseau ${i + 1}`}>
          <h4>Réseau {i + 1}{r.commentaire ? ` — ${r.commentaire}` : ''}</h4>
          <div className="defile"><DessinReseau r={r} c={ctx(r)} /></div>
          {modifier && (
            <div className="barre-edition">
              <div className="ligne" style={{ flexWrap: 'wrap' }}>
                <button className="discret" onClick={() => modifier(ajouterContact(prog, r.id, null, suggestions[0] ?? 'I1'))}>+ Contact</button>
                <button className="discret" onClick={() => modifier(ajouterSortie(prog, r.id, 'bobine'))}>+ Bobine</button>
                <button className="discret" onClick={() => modifier(ajouterSortie(prog, r.id, 'tempo'))}>+ Temporisation</button>
                <button className="discret" onClick={() => modifier(ajouterSortie(prog, r.id, 'compteur'))}>+ Compteur</button>
                <button className="discret" aria-label="Monter le réseau" disabled={i === 0} onClick={() => modifier(deplacerReseau(prog, r.id, -1))}>↑</button>
                <button className="discret" aria-label="Descendre le réseau" disabled={i === prog.reseaux.length - 1} onClick={() => modifier(deplacerReseau(prog, r.id, 1))}>↓</button>
                <button className="discret danger" onClick={() => modifier(supprimerReseau(prog, r.id))}>Supprimer le réseau</button>
              </div>
              <Champ libelle="Commentaire du réseau" valeur={r.commentaire ?? ''} large surValeur={(t) => modifier(commenterReseau(prog, r.id, t))} />
              {selection?.reseau === r.id && <PanneauLadder prog={prog} r={r} selection={selection} modifier={modifier} suggestions={suggestions} fermer={() => choisir(null)} />}
            </div>
          )}
        </section>
      ))}
      {modifier && <button onClick={() => modifier(ajouterReseau(prog))}>+ Réseau</button>}
    </div>
  )
}

function trouverContact(els: Element[], id: string): Extract<Element, { t: 'contact' }> | Extract<Element, { t: 'parallele' }> | null {
  for (const e of els) {
    if (e.id === id) return e
    if (e.t === 'parallele') for (const b of e.branches) {
      const x = trouverContact(b, id)
      if (x) return x
    }
  }
  return null
}

function PanneauLadder({ prog, r, selection, modifier, suggestions, fermer }: { prog: Programme; r: Reseau; selection: NonNullable<Selection>; modifier: (p: Programme) => void; suggestions: string[]; fermer: () => void }) {
  if (selection.genre === 'element') {
    const e = trouverContact(r.logique, selection.id)
    if (!e) return null
    if (e.t === 'parallele') {
      return (
        <div className="panneau-edition">
          <p className="aide">Groupe de contacts en parallèle : le courant passe si l’une des branches conduit.</p>
          <div className="ligne" style={{ flexWrap: 'wrap' }}>
            <button className="discret" onClick={() => modifier(mettreEnParallele(prog, r.id, e.id, suggestions[0] ?? 'I1'))}>Ajouter une branche</button>
            <button className="discret danger" onClick={() => (modifier(supprimerElement(prog, r.id, e.id)), fermer())}>Supprimer le groupe</button>
            <button className="discret" onClick={fermer}>Fermer</button>
          </div>
        </div>
      )
    }
    const type = e.front === 'montant' ? 'montant' : e.front === 'descendant' ? 'descendant' : e.nf ? 'nf' : 'no'
    return (
      <div className="panneau-edition">
        <Champ libelle="Variable du contact" valeur={e.variable} suggestions={suggestions} verifier={verifierNom} surValeur={(t) => modifier(modifierContact(prog, r.id, e.id, { variable: t }))} />
        <label className="champ">
          Type de contact
          <select
            value={type}
            onChange={(ev) => {
              const v = ev.target.value
              modifier(modifierContact(prog, r.id, e.id, { nf: v === 'nf' ? true : undefined, front: v === 'montant' ? 'montant' : v === 'descendant' ? 'descendant' : undefined }))
            }}
          >
            <option value="no">Normalement ouvert (conduit si la variable est vraie)</option>
            <option value="nf">Normalement fermé (conduit si la variable est fausse)</option>
            <option value="montant">Front montant (une seule fois quand elle passe à vrai)</option>
            <option value="descendant">Front descendant (une seule fois quand elle passe à faux)</option>
          </select>
        </label>
        <div className="ligne" style={{ flexWrap: 'wrap' }}>
          <button className="discret" onClick={() => modifier(ajouterContact(prog, r.id, e.id, e.variable))}>Ajouter un contact après</button>
          <button className="discret" onClick={() => modifier(mettreEnParallele(prog, r.id, e.id, e.variable))}>Mettre en parallèle</button>
          <button className="discret danger" onClick={() => (modifier(supprimerElement(prog, r.id, e.id)), fermer())}>Supprimer</button>
          <button className="discret" onClick={fermer}>Fermer</button>
        </div>
      </div>
    )
  }
  const s = r.sorties.find((x) => x.id === selection.id)
  if (!s) return null
  const patch = (p: Record<string, unknown>) => modifier(modifierSortie(prog, r.id, s.id, p))
  return (
    <div className="panneau-edition">
      <Champ libelle={s.t === 'bobine' ? 'Variable de la bobine' : s.t === 'tempo' ? 'Nom de la temporisation' : 'Nom du compteur'} valeur={s.variable} suggestions={suggestions} verifier={verifierNom} surValeur={(t) => patch({ variable: t })} />
      {s.t === 'bobine' && (
        <label className="champ">
          Type de bobine
          <select value={s.mode ?? 'normal'} onChange={(ev) => patch({ mode: ev.target.value === 'normal' ? undefined : ev.target.value })}>
            <option value="normal">Normale (suit le courant)</option>
            <option value="nf">Inversée (vraie quand le courant ne passe pas)</option>
            <option value="set">Set (enclenche et mémorise)</option>
            <option value="reset">Reset (déclenche et mémorise)</option>
          </select>
        </label>
      )}
      {s.t === 'tempo' && (
        <>
          <label className="champ">
            Type de temporisation
            <select value={s.type} onChange={(ev) => patch({ type: ev.target.value })}>
              <option value="TON">Au travail : la sortie vient après le délai</option>
              <option value="TOF">Au repos : la sortie reste après la coupure</option>
            </select>
          </label>
          <Champ libelle="Délai en secondes" valeur={secondes(s.delai)} verifier={(t) => (lireSecondes(t) === null ? 'Écrivez un nombre de secondes, ex. 2,5.' : null)} surValeur={(t) => patch({ delai: lireSecondes(t) })} />
        </>
      )}
      {s.t === 'compteur' && (
        <>
          <Champ libelle="Valeur à atteindre" valeur={String(s.preset)} verifier={(t) => (/^\d+$/.test(t) && +t >= 1 && +t <= 32767 ? null : 'Un nombre entier de 1 à 32767.')} surValeur={(t) => patch({ preset: +t })} />
          <Champ
            libelle="Variable de remise à zéro"
            valeur={s.reset[0]?.t === 'contact' ? s.reset[0].variable : ''}
            suggestions={suggestions}
            verifier={verifierNom}
            surValeur={(t) => patch({ reset: [{ id: s.reset[0]?.id ?? `${s.id}r`, t: 'contact', variable: t }] })}
          />
        </>
      )}
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button className="discret danger" disabled={r.sorties.length <= 1} onClick={() => (modifier(supprimerSortie(prog, r.id, s.id)), fermer())}>Supprimer</button>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
    </div>
  )
}

export type { Selection as SelectionLadder }

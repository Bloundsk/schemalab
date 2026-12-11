// FBD : schéma de blocs fonctionnels calculé automatiquement (colonnes de gauche à droite) et édition par formulaire.
import { useState } from 'react'
import { TYPES_BLOC, OPERATEURS, type Bloc, type Programme, type TypeBloc } from '../model/programme.ts'
import { ajouterBloc, modifierBloc, nombreEntrees, NOMS_BLOCS, relierBloc, supprimerBloc, variablesConnues } from './edition.ts'
import { Champ, lireSecondes, secondes, secondesCourt, verifierNom } from './Champ.tsx'
import { libelleBloc, type EtatProgramme } from './executer.ts'

const L = 150
const ECART_X = 60
const PIN = 20

const hauteurBloc = (b: Bloc) => 30 + Math.max(b.entrees.length, 1) * PIN

function profondeurs(blocs: Bloc[]): Map<string, number> {
  const parId = new Map(blocs.map((b) => [b.id, b]))
  const memo = new Map<string, number>()
  const enCours = new Set<string>()
  const calc = (b: Bloc): number => {
    if (memo.has(b.id)) return memo.get(b.id)!
    if (enCours.has(b.id)) return 0
    enCours.add(b.id)
    const d = b.entrees.reduce((m, s) => {
      const src = s ? parId.get(s) : undefined
      return src ? Math.max(m, calc(src) + 1) : m
    }, 0)
    enCours.delete(b.id)
    memo.set(b.id, d)
    return d
  }
  blocs.forEach(calc)
  return memo
}

function detail(b: Bloc, etat?: EtatProgramme): string {
  switch (b.type) {
    case 'TON': case 'TOF': return `${secondesCourt(etat?.tempos[b.id] ?? 0)} / ${secondes(b.delai ?? 1000)} s`
    case 'CTU': return `${etat?.compteurs[b.id] ?? 0} / ${b.preset ?? 1}`
    case 'COMPARE': return `compteur ${b.op ?? '>='} ${b.valeur ?? 0}`
    case 'CONSTANTE': return String(b.valeur ?? 0)
    default: return ''
  }
}

interface Props {
  prog: Programme
  etat?: EtatProgramme
  modifier?: (p: Programme) => void
  selection: string | null
  choisir: (id: string | null) => void
}

export function Fbd({ prog, etat, modifier, selection, choisir }: Props) {
  const [aAjouter, setAAjouter] = useState<TypeBloc>('ET')
  const prof = profondeurs(prog.blocs)
  const colonnes = new Map<number, Bloc[]>()
  for (const b of prog.blocs) colonnes.set(prof.get(b.id) ?? 0, [...(colonnes.get(prof.get(b.id) ?? 0) ?? []), b])
  const pos = new Map<string, { x: number; y: number; h: number }>()
  let largeur = 40
  let hauteur = 40
  for (const [d, liste] of colonnes) {
    let y = 16
    for (const b of liste) {
      const h = hauteurBloc(b)
      pos.set(b.id, { x: 16 + d * (L + ECART_X), y, h })
      y += h + 16
    }
    largeur = Math.max(largeur, 16 + (d + 1) * (L + ECART_X))
    hauteur = Math.max(hauteur, y)
  }
  const choisi = prog.blocs.find((b) => b.id === selection)

  return (
    <div className="fbd">
      {modifier && (
        <div className="ligne barre-edition" style={{ flexWrap: 'wrap' }}>
          <select aria-label="Type de bloc à ajouter" value={aAjouter} onChange={(e) => setAAjouter(e.target.value as TypeBloc)}>
            {TYPES_BLOC.map((t) => (
              <option key={t} value={t}>{NOMS_BLOCS[t]}</option>
            ))}
          </select>
          <button onClick={() => modifier(ajouterBloc(prog, aAjouter))}>+ Bloc</button>
        </div>
      )}
      {prog.blocs.length === 0 && <p className="aide">Aucun bloc pour l’instant.{modifier ? ' Choisissez un type de bloc puis touchez « + Bloc ».' : ''}</p>}
      <div className="defile">
        <svg width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} fill="none" stroke="currentColor" role="img" aria-label="Schéma de blocs fonctionnels">
          {prog.blocs.flatMap((b) =>
            b.entrees.map((s, i) => {
              const p = pos.get(b.id)!
              const q = s ? pos.get(s) : undefined
              if (!q) return null
              const vrai = !!etat?.trace.blocs[s!]
              const x1 = q.x + L
              const y1 = q.y + q.h / 2
              const x2 = p.x
              const y2 = p.y + 30 + i * PIN + PIN / 2 - 4
              const milieu = x1 < x2 ? x1 + (x2 - x1) / 2 : x1 + 20
              const chemin = x1 < x2 ? `M${x1} ${y1}H${milieu}V${y2}H${x2}` : `M${x1} ${y1}H${milieu}V${y2 - 30}H${x2 - 20}V${y2}H${x2}`
              return <path key={`${b.id}-${i}`} d={chemin} stroke={vrai ? '#16a34a' : 'currentColor'} strokeWidth={vrai ? 2.5 : 1.2} />
            }),
          )}
          {prog.blocs.map((b) => {
            const p = pos.get(b.id)!
            const vrai = !!etat?.trace.blocs[b.id]
            const sel = b.id === selection
            return (
              <g key={b.id} onClick={() => modifier && choisir(b.id)} style={{ cursor: modifier ? 'pointer' : undefined }} data-bloc={b.id}>
                <rect x={p.x} y={p.y} width={L} height={p.h} rx={6} fill={vrai ? '#16a34a33' : 'transparent'} stroke={sel ? '#2563eb' : vrai ? '#16a34a' : 'currentColor'} strokeWidth={sel ? 3 : 1.5} />
                <text x={p.x + L / 2} y={p.y + 16} textAnchor="middle" fontSize={12} fontWeight={600} fill="currentColor" stroke="none">{libelleBloc(b)}</text>
                <text x={p.x + L / 2} y={p.y + p.h - 6} textAnchor="middle" fontSize={10} fill="currentColor" stroke="none">{detail(b, etat)}</text>
                {b.entrees.map((_, i) => (
                  <g key={i}>
                    <circle cx={p.x} cy={p.y + 30 + i * PIN + PIN / 2 - 4} r={3} fill="currentColor" />
                    {b.type === 'CTU' || b.type === 'RS' || b.type === 'SR' ? (
                      <text x={p.x + 8} y={p.y + 30 + i * PIN + PIN / 2} fontSize={10} fill="currentColor" stroke="none">{b.type === 'CTU' ? (i === 0 ? 'compter' : 'raz') : i === 0 ? 'S' : 'R'}</text>
                    ) : null}
                  </g>
                ))}
                <circle cx={p.x + L} cy={p.y + p.h / 2} r={3} fill="currentColor" />
                {b.commentaire && <text x={p.x} y={p.y + p.h + 11} fontSize={9} fill="currentColor" stroke="none" opacity={0.7}>{b.commentaire.slice(0, 28)}</text>}
              </g>
            )
          })}
        </svg>
      </div>
      {modifier && choisi && <PanneauBloc prog={prog} b={choisi} modifier={modifier} fermer={() => choisir(null)} />}
    </div>
  )
}

function PanneauBloc({ prog, b, modifier, fermer }: { prog: Programme; b: Bloc; modifier: (p: Programme) => void; fermer: () => void }) {
  const suggestions = variablesConnues(prog)
  const patch = (p: Partial<Bloc>) => modifier(modifierBloc(prog, b.id, p))
  const autres = prog.blocs.filter((x) => x.id !== b.id)
  const nomSource = (x: Bloc) => `${libelleBloc(x)} (n° ${prog.blocs.indexOf(x) + 1})`
  return (
    <div className="panneau-edition">
      <h4>{NOMS_BLOCS[b.type]} — bloc n° {prog.blocs.indexOf(b) + 1}</h4>
      {(b.type === 'ENTREE' || b.type === 'SORTIE') && <Champ libelle="Variable" valeur={b.variable ?? ''} suggestions={suggestions} verifier={verifierNom} surValeur={(t) => patch({ variable: t })} />}
      {b.type === 'CONSTANTE' && (
        <label className="champ">
          Valeur
          <select value={b.valeur ?? 1} onChange={(e) => patch({ valeur: +e.target.value })}>
            <option value={0}>0 (faux)</option>
            <option value={1}>1 (vrai)</option>
          </select>
        </label>
      )}
      {(b.type === 'TON' || b.type === 'TOF') && (
        <Champ libelle="Délai en secondes" valeur={secondes(b.delai ?? 1000)} verifier={(t) => (lireSecondes(t) === null ? 'Écrivez un nombre de secondes, ex. 2,5.' : null)} surValeur={(t) => patch({ delai: lireSecondes(t)! })} />
      )}
      {b.type === 'CTU' && <Champ libelle="Valeur à atteindre" valeur={String(b.preset ?? 1)} verifier={(t) => (/^\d+$/.test(t) && +t >= 1 && +t <= 32767 ? null : 'Un nombre entier de 1 à 32767.')} surValeur={(t) => patch({ preset: +t })} />}
      {b.type === 'COMPARE' && (
        <div className="ligne">
          <label className="champ">
            Comparaison
            <select value={b.op ?? '>='} onChange={(e) => patch({ op: e.target.value as Bloc['op'] })}>
              {OPERATEURS.map((o) => (
                <option key={o} value={o}>valeur du compteur {o}</option>
              ))}
            </select>
          </label>
          <Champ libelle="Valeur" valeur={String(b.valeur ?? 0)} verifier={(t) => (/^\d+$/.test(t) && +t <= 32767 ? null : 'Un nombre entier.')} surValeur={(t) => patch({ valeur: +t })} />
        </div>
      )}
      {(b.type === 'ET' || b.type === 'OU' || b.type === 'XOU') && (
        <label className="champ">
          Nombre d’entrées
          <select value={b.entrees.length} onChange={(e) => modifier(nombreEntrees(prog, b.id, +e.target.value))}>
            {[2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
      {b.entrees.map((s, i) => (
        <label key={i} className="champ">
          {b.type === 'COMPARE' ? 'Compteur à comparer' : b.type === 'CTU' ? (i === 0 ? 'Entrée de comptage' : 'Remise à zéro') : b.type === 'RS' || b.type === 'SR' ? (i === 0 ? 'Entrée Set (mise à 1)' : 'Entrée Reset (mise à 0)') : `Entrée ${i + 1}`}
          <select value={s ?? ''} onChange={(e) => modifier(relierBloc(prog, b.id, i, e.target.value || null))}>
            <option value="">— non reliée —</option>
            {(b.type === 'COMPARE' ? autres.filter((x) => x.type === 'CTU') : autres.filter((x) => x.type !== 'SORTIE')).map((x) => (
              <option key={x.id} value={x.id}>{nomSource(x)}</option>
            ))}
          </select>
        </label>
      ))}
      <Champ libelle="Commentaire" valeur={b.commentaire ?? ''} large surValeur={(t) => patch({ commentaire: t || undefined })} />
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button className="discret danger" onClick={() => (modifier(supprimerBloc(prog, b.id)), fermer())}>Supprimer le bloc</button>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
    </div>
  )
}

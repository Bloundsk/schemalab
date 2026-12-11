// Grafcet : étapes à la suite, transitions avec leur condition, actions à droite. Édition par formulaire.
import { analyser } from './expression.ts'
import type { Etape, Programme, Transition } from '../model/programme.ts'
import { ajouterEtape, ajouterTransition, idsDepuisNumeros, modifierEtape, modifierTransition, numerosDepuisIds, supprimerEtape, supprimerTransition, variablesConnues } from './edition.ts'
import { Champ, verifierNom } from './Champ.tsx'
import type { EtatProgramme } from './executer.ts'

export type SelectionGrafcet = { genre: 'etape' | 'transition'; id: string } | null

const X = 150
const LARG_ETAPE = 90
const HAUT_ETAPE = 40
const HAUT_TRANSITION = 46

interface Props {
  prog: Programme
  etat?: EtatProgramme
  modifier?: (p: Programme) => void
  selection: SelectionGrafcet
  choisir: (s: SelectionGrafcet) => void
}

export function Grafcet({ prog, etat, modifier, selection, choisir }: Props) {
  // Chaque étape est suivie des transitions qui en partent ; les autres sauts sont indiqués par « → étape n ».
  const lignes: { y: number; etape: Etape; sortantes: { t: Transition; y: number }[] }[] = []
  let y = 16
  for (const e of prog.etapes) {
    const sortantes = prog.transitions.filter((t) => t.de[0] === e.id).map((t, i) => ({ t, y: y + HAUT_ETAPE + i * HAUT_TRANSITION }))
    lignes.push({ y, etape: e, sortantes })
    y += HAUT_ETAPE + Math.max(sortantes.length, 1) * HAUT_TRANSITION
  }
  const hauteur = y + 8
  const largeur = 520
  const parId = new Map(prog.etapes.map((e) => [e.id, e]))
  const choisie = selection?.genre === 'etape' ? prog.etapes.find((e) => e.id === selection.id) : null
  const choisieT = selection?.genre === 'transition' ? prog.transitions.find((t) => t.id === selection.id) : null

  return (
    <div className="grafcet">
      {modifier && (
        <div className="ligne barre-edition" style={{ flexWrap: 'wrap' }}>
          <button onClick={() => modifier(ajouterEtape(prog))}>+ Étape</button>
          <button className="discret" disabled={prog.etapes.length === 0} onClick={() => modifier(ajouterTransition(prog))}>+ Transition</button>
        </div>
      )}
      {prog.etapes.length === 0 && <p className="aide">Aucune étape pour l’instant.{modifier ? ' Touchez « + Étape » : la première est l’étape initiale.' : ''}</p>}
      <div className="defile">
        <svg width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} fill="none" stroke="currentColor" role="img" aria-label="Grafcet">
          {lignes.map(({ y, etape, sortantes }, i) => {
            const active = !!etat?.etapes[etape.id]?.active
            const sel = selection?.genre === 'etape' && selection.id === etape.id
            const suivante = prog.etapes[i + 1]
            return (
              <g key={etape.id}>
                <g onClick={() => modifier && choisir({ genre: 'etape', id: etape.id })} style={{ cursor: modifier ? 'pointer' : undefined }} data-etape={etape.id}>
                  <rect x={X} y={y} width={LARG_ETAPE} height={HAUT_ETAPE} fill={active ? '#16a34a55' : 'transparent'} stroke={sel ? '#2563eb' : active ? '#16a34a' : 'currentColor'} strokeWidth={sel ? 3 : 1.5} />
                  {etape.initiale && <rect x={X - 4} y={y - 4} width={LARG_ETAPE + 8} height={HAUT_ETAPE + 8} stroke={sel ? '#2563eb' : active ? '#16a34a' : 'currentColor'} strokeWidth={1.5} />}
                  <text x={X + LARG_ETAPE / 2} y={y + 26} textAnchor="middle" fontSize={16} fontWeight={700} fill="currentColor" stroke="none">{etape.numero}</text>
                  {etape.nom && <text x={X - 12} y={y + 24} textAnchor="end" fontSize={12} fill="currentColor" stroke="none">{etape.nom}</text>}
                  {etape.actions.length > 0 && (
                    <>
                      <path d={`M${X + LARG_ETAPE} ${y + HAUT_ETAPE / 2}H${X + LARG_ETAPE + 24}`} />
                      <rect x={X + LARG_ETAPE + 24} y={y + 6} width={Math.max(60, etape.actions.join(', ').length * 8 + 16)} height={HAUT_ETAPE - 12} fill={active ? '#16a34a33' : 'none'} stroke={active ? '#16a34a' : 'currentColor'} />
                      <text x={X + LARG_ETAPE + 32} y={y + 25} fontSize={12} fill="currentColor" stroke="none">{etape.actions.join(', ')}</text>
                    </>
                  )}
                </g>
                {sortantes.map(({ t, y: ty }) => {
                  const etatT = etat?.trace.transitions[t.id]
                  const passe = etatT?.receptive && etatT.franchissable
                  const selT = selection?.genre === 'transition' && selection.id === t.id
                  const versSuivante = t.vers.length === 1 && t.vers[0] === suivante?.id && t.de.length === 1
                  const cy = ty + HAUT_TRANSITION / 2 - 2
                  const cx = X + LARG_ETAPE / 2
                  return (
                    <g key={t.id} onClick={() => modifier && choisir({ genre: 'transition', id: t.id })} style={{ cursor: modifier ? 'pointer' : undefined }} data-transition={t.id}>
                      <path d={`M${cx} ${ty}V${ty + HAUT_TRANSITION}`} stroke={passe ? '#16a34a' : 'currentColor'} strokeWidth={passe ? 2.5 : 1.5} strokeDasharray={versSuivante || t.vers.length === 0 ? undefined : '5 3'} />
                      <path d={`M${cx - 12} ${cy}H${cx + 12}`} stroke={selT ? '#2563eb' : passe ? '#16a34a' : 'currentColor'} strokeWidth={selT ? 4 : 3} />
                      <text x={cx + 20} y={cy + 4} fontSize={12} fill="currentColor" stroke="none">{t.condition || '1'}</text>
                      {!versSuivante && (
                        <text x={cx + 20} y={cy + 19} fontSize={11} fill="currentColor" stroke="none" opacity={0.8}>
                          {t.de.length > 1 ? `(avec ${numerosDepuisIds(prog, t.de.slice(1))}) ` : ''}→ étape {numerosDepuisIds(prog, t.vers)}
                        </text>
                      )}
                      <rect x={cx - 14} y={ty} width={300} height={HAUT_TRANSITION} fill="transparent" stroke="none" />
                    </g>
                  )
                })}
              </g>
            )
          })}
        </svg>
      </div>
      {modifier && choisie && <PanneauEtape prog={prog} e={choisie} modifier={modifier} fermer={() => choisir(null)} />}
      {modifier && choisieT && <PanneauTransition prog={prog} t={choisieT} modifier={modifier} fermer={() => choisir(null)} existe={(id) => parId.has(id)} />}
    </div>
  )
}

function PanneauEtape({ prog, e, modifier, fermer }: { prog: Programme; e: Etape; modifier: (p: Programme) => void; fermer: () => void }) {
  const suggestions = variablesConnues(prog)
  return (
    <div className="panneau-edition">
      <h4>Étape {e.numero}</h4>
      <Champ libelle="Numéro" valeur={String(e.numero)} verifier={(t) => (/^\d+$/.test(t) && +t <= 999 && !prog.etapes.some((x) => x.id !== e.id && x.numero === +t) ? null : 'Un numéro entier, différent des autres étapes.')} surValeur={(t) => modifier(modifierEtape(prog, e.id, { numero: +t }))} />
      <Champ libelle="Nom (facultatif)" valeur={e.nom ?? ''} large surValeur={(t) => modifier(modifierEtape(prog, e.id, { nom: t || undefined }))} />
      <label className="ligne">
        <input type="checkbox" style={{ width: 'auto' }} checked={!!e.initiale} onChange={(ev) => modifier(modifierEtape(prog, e.id, { initiale: ev.target.checked || undefined }))} />
        Étape initiale (active au démarrage)
      </label>
      <Champ
        libelle="Actions : variables mises à 1 tant que l’étape est active (séparées par des virgules)"
        valeur={e.actions.join(', ')}
        suggestions={suggestions}
        large
        verifier={(t) => (t.split(/[,;\s]+/).filter(Boolean).every((n) => verifierNom(n) === null) ? null : 'Des noms de variables, ex. Q1, Q2.')}
        surValeur={(t) => modifier(modifierEtape(prog, e.id, { actions: t.split(/[,;\s]+/).filter(Boolean) }))}
      />
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button className="discret danger" onClick={() => (modifier(supprimerEtape(prog, e.id)), fermer())}>Supprimer l’étape et ses transitions</button>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
    </div>
  )
}

function PanneauTransition({ prog, t, modifier, fermer }: { prog: Programme; t: Transition; modifier: (p: Programme) => void; fermer: () => void; existe: (id: string) => boolean }) {
  const verifierNumeros = (texte: string) => {
    const ids = idsDepuisNumeros(prog, texte)
    return ids.length > 0 && ids.length === texte.split(/[,;\s]+/).filter(Boolean).length ? null : 'Des numéros d’étapes qui existent, ex. 1 ou 2, 3.'
  }
  return (
    <div className="panneau-edition">
      <h4>Transition T{prog.transitions.indexOf(t) + 1}</h4>
      <Champ libelle="Part de l’étape (numéro)" valeur={numerosDepuisIds(prog, t.de)} verifier={verifierNumeros} surValeur={(x) => modifier(modifierTransition(prog, t.id, { de: idsDepuisNumeros(prog, x) }))} />
      <Champ libelle="Mène à l’étape (numéro)" valeur={numerosDepuisIds(prog, t.vers)} verifier={verifierNumeros} surValeur={(x) => modifier(modifierTransition(prog, t.id, { vers: idsDepuisNumeros(prog, x) }))} />
      <Champ
        libelle="Condition (ex. I1 ET NON I2, tempo(3 s), front(I1), X2)"
        valeur={t.condition}
        large
        verifier={(x) => {
          const a = analyser(x)
          return a.ok ? null : a.erreur
        }}
        surValeur={(x) => modifier(modifierTransition(prog, t.id, { condition: x }))}
      />
      <Champ libelle="Commentaire" valeur={t.commentaire ?? ''} large surValeur={(x) => modifier(modifierTransition(prog, t.id, { commentaire: x || undefined }))} />
      <div className="ligne" style={{ flexWrap: 'wrap' }}>
        <button className="discret danger" onClick={() => (modifier(supprimerTransition(prog, t.id)), fermer())}>Supprimer la transition</button>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
    </div>
  )
}

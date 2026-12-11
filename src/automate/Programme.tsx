// Écran du programme : table des entrées/sorties reliée au schéma, puis Ladder, FBD ou Grafcet.
import { useState } from 'react'
import { LANGAGES, MODELES, NOMS_LANGAGES, NOMS_MODELES, programmeVide, type Langage, type Modele, type Programme as Prog } from '../model/programme.ts'
import type { SchemaDoc } from '../model/schemaDoc.ts'
import type { SimAutomate } from '../simulation/types.ts'
import { ajouterES, lierAuto, modifierES, repereBranche, supprimerES } from './edition.ts'
import { Champ, verifierNom } from './Champ.tsx'
import { problemes } from './executer.ts'
import { Fbd } from './Fbd.tsx'
import { Grafcet, type SelectionGrafcet } from './Grafcet.tsx'
import { Ladder, type SelectionLadder } from './Ladder.tsx'

export const MENTION_AUTOMATE =
  'Simulation simplifiée — ne remplace pas un calcul ni la vérification par un professionnel. Un arrêt d’urgence ou une sécurité se câble toujours en dehors du programme : ne jamais les contourner.'

interface Props {
  doc: SchemaDoc
  /** Absent : lecture seule (animation du schéma électrique). */
  modifierProgramme?: (p: Prog) => void
  sim?: SimAutomate | null
  /** Automate seul : toucher une entrée la change. */
  surEntree?: (adresse: string) => void
  /** Phrases du journal, plus récente en premier. */
  journal?: string[]
}

export function Programme({ doc, modifierProgramme, sim, surEntree, journal }: Props) {
  const prog = doc.programme!
  const [ladder, setLadder] = useState<SelectionLadder>(null)
  const [fbd, setFbd] = useState<string | null>(null)
  const [grafcet, setGrafcet] = useState<SelectionGrafcet>(null)
  const etat = sim?.etat
  const liste = problemes(prog)
  return (
    <div className="programme">
      <h3>Programme {prog.langage === 'ladder' ? 'Ladder' : prog.langage === 'fbd' ? 'FBD' : 'Grafcet'} <small>· {NOMS_MODELES[prog.modele].replace(/ \(.*/, '')}</small></h3>
      {liste.length > 0 && (
        <ul className="alerte" role="alert">
          {liste.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {sim?.etat.alertes.map((a) => (
        <p key={a} className="alerte" role="alert">{a}</p>
      ))}
      {sim && <BarreES prog={prog} sim={sim} surEntree={surEntree} />}
      {journal && journal.length > 0 && (
        <details className="journal-programme">
          <summary>{journal[0]}</summary>
          <ul className="journal" aria-live="polite">
            {journal.slice(1, 12).map((p, i) => (
              <li key={`${i}-${p}`}>{p}</li>
            ))}
          </ul>
        </details>
      )}
      {prog.langage === 'ladder' && <Ladder prog={prog} etat={etat} modifier={modifierProgramme} selection={ladder} choisir={setLadder} />}
      {prog.langage === 'fbd' && <Fbd prog={prog} etat={etat} modifier={modifierProgramme} selection={fbd} choisir={setFbd} />}
      {prog.langage === 'grafcet' && <Grafcet prog={prog} etat={etat} modifier={modifierProgramme} selection={grafcet} choisir={setGrafcet} />}
      <TableES doc={doc} prog={prog} modifier={modifierProgramme} />
    </div>
  )
}

/** Entrées à toucher et sorties qui s'allument : toujours en haut, sous le pouce. */
function BarreES({ prog, sim, surEntree }: { prog: Prog; sim: SimAutomate; surEntree?: (a: string) => void }) {
  return (
    <div className="barre-es" role="group" aria-label="État des entrées et des sorties">
      {prog.entreesSorties.map((x) => {
        const valeur = !!(x.sens === 'entree' ? sim.entrees[x.adresse] : sim.sorties[x.adresse])
        return surEntree && x.sens === 'entree' ? (
          <button key={x.adresse} className={valeur ? 'puce vrai' : 'puce'} aria-pressed={valeur} aria-label={`Entrée ${x.adresse}`} title={x.commentaire} onClick={() => surEntree(x.adresse)}>
            {x.adresse} {valeur ? '●' : '○'}
          </button>
        ) : (
          <span key={x.adresse} className={valeur ? 'puce vrai' : 'puce'} role="img" aria-label={`${x.adresse} : ${valeur ? 'vrai' : 'faux'}`} title={x.commentaire}>
            {x.sens === 'entree' ? 'Entrée ' : 'Sortie '}{x.adresse} {valeur ? '●' : '○'}
          </span>
        )
      })}
    </div>
  )
}

function TableES({ doc, prog, modifier }: { doc: SchemaDoc; prog: Prog; modifier?: (p: Prog) => void }) {
  const cartes = doc.composants.filter((c) => c.type === 'automate-entrees' || c.type === 'automate-sorties')
  const bornes = cartes.flatMap((c) => c.broches.filter((b) => /^[IQ]/.test(b.id)).map((b) => ({ valeur: `${c.id}:${b.id}`, texte: `${c.repere || 'carte'} · ${b.id}`, sens: c.type === 'automate-entrees' ? 'entree' : 'sortie' })))
  return (
    <details className="carte-es">
      <summary>Entrées et sorties ({prog.entreesSorties.length})</summary>
      <div className="defile">
        <table className="table-es">
          <thead>
            <tr>
              <th>Adresse</th>
              <th>Sens</th>
              <th>Commentaire</th>
              {cartes.length > 0 && <th>Relié à</th>}
              {cartes.length > 0 && modifier && <th>Borne de la carte</th>}
              {modifier && <th><span className="cache">Supprimer</span></th>}
            </tr>
          </thead>
          <tbody>
            {prog.entreesSorties.map((x, i) => {
              const cle = x.borne ? `${x.borne.composant}:${x.borne.broche}` : ''
              return (
                <tr key={`${x.adresse}-${i}`}>
                  <td>{modifier ? <Champ libelle={`Adresse ${x.adresse}`} valeur={x.adresse} verifier={verifierNom} surValeur={(t) => modifier(modifierES(prog, i, { adresse: t }))} /> : <strong>{x.adresse}</strong>}</td>
                  <td>{x.sens === 'entree' ? 'Entrée' : 'Sortie'}</td>
                  <td>{modifier ? <Champ libelle={`Commentaire ${x.adresse}`} valeur={x.commentaire ?? ''} surValeur={(t) => modifier(modifierES(prog, i, { commentaire: t || undefined }))} /> : x.commentaire}</td>
                  {cartes.length > 0 && <td>{repereBranche(doc, x.borne) || '—'}</td>}
                  {cartes.length > 0 && modifier && (
                    <td>
                      <select aria-label={`Borne de ${x.adresse}`} value={cle} onChange={(e) => modifier(modifierES(prog, i, { borne: e.target.value ? { composant: e.target.value.split(':')[0]!, broche: e.target.value.split(':')[1]! } : undefined }))}>
                        <option value="">—</option>
                        {bornes.filter((b) => b.sens === x.sens).map((b) => (
                          <option key={b.valeur} value={b.valeur}>{b.texte}</option>
                        ))}
                      </select>
                    </td>
                  )}
                  {modifier && (
                    <td>
                      <button className="discret danger" aria-label={`Supprimer ${x.adresse}`} onClick={() => modifier(supprimerES(prog, i))}>×</button>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {modifier && (
        <div className="ligne" style={{ flexWrap: 'wrap', marginTop: '.5rem' }}>
          <button className="discret" onClick={() => modifier(ajouterES(prog, 'entree'))}>+ Entrée</button>
          <button className="discret" onClick={() => modifier(ajouterES(prog, 'sortie'))}>+ Sortie</button>
          {cartes.length > 0 && <button className="discret" onClick={() => modifier(lierAuto(prog, doc))} title="Relie dans l’ordre les entrées et sorties aux bornes des cartes du schéma">Relier au schéma</button>}
        </div>
      )}
    </details>
  )
}

/** Choix du langage et du gabarit pour créer un programme dans un schéma électrique. */
export function NouveauProgramme({ doc, creer }: { doc: SchemaDoc; creer: (p: Prog) => void }) {
  const [langage, setLangage] = useState<Langage>('ladder')
  const [modele, setModele] = useState<Modele>('crouzet')
  const compte = (type: string, lettre: string) => doc.composants.filter((c) => c.type === type).reduce((n, c) => n + c.broches.filter((b) => b.id.startsWith(lettre)).length, 0)
  const [ne, setNe] = useState(compte('automate-entrees', 'I') || 8)
  const [ns, setNs] = useState(compte('automate-sorties', 'Q') || 8)
  return (
    <section className="carte" aria-label="Nouveau programme">
      <h3>Créer un programme d’automate</h3>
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
          <input type="number" min={1} max={64} value={ne} onChange={(e) => setNe(Math.min(64, Math.max(1, +e.target.value || 1)))} />
        </label>
        <label>
          Sorties
          <input type="number" min={1} max={64} value={ns} onChange={(e) => setNs(Math.min(64, Math.max(1, +e.target.value || 1)))} />
        </label>
      </div>
      <button onClick={() => creer(lierAuto(programmeVide(langage, modele, ne, ns), doc))}>Créer le programme</button>
    </section>
  )
}

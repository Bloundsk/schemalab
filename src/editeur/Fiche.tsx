// Panneau de réglage de l'élément sélectionné (composant ou liaison).
import { changerNature, modifierComposant, supprimer, tourner } from '../model/operations.ts'
import type { Composant, Liaison, Nature, SchemaDoc } from '../model/schemaDoc.ts'
import { trouverSymbole } from '../symboles/index.ts'

const NOMS_NATURES: Record<Nature, string> = {
  fil: 'Fil',
  piste: 'Piste',
  pression: 'Conduite de pression',
  retour: 'Conduite de retour',
  pilotage: 'Conduite de pilotage',
}

interface Props {
  doc: SchemaDoc
  id: string
  modifier: (doc: SchemaDoc) => void
  fermer: () => void
}

export function Fiche({ doc, id, modifier, fermer }: Props) {
  const composant = doc.composants.find((c) => c.id === id)
  const liaison = doc.liaisons.find((l) => l.id === id)
  if (!composant && !liaison) return null

  const effacer = () => {
    modifier(supprimer(doc, id))
    fermer()
  }

  return (
    <aside className="panneau fiche" aria-label="Réglages">
      <div className="ligne entre">
        <h2>{composant ? (trouverSymbole(composant.type)?.nom ?? composant.type) : 'Liaison'}</h2>
        <button className="discret" onClick={fermer}>Fermer</button>
      </div>
      {composant && <Reglages key={composant.id} doc={doc} composant={composant} modifier={modifier} />}
      {liaison && <Conduite doc={doc} liaison={liaison} modifier={modifier} />}
      <button className="discret danger" onClick={effacer}>Supprimer</button>
    </aside>
  )
}

function Reglages({ doc, composant: c, modifier }: { doc: SchemaDoc; composant: Composant; modifier: Props['modifier'] }) {
  const champs = trouverSymbole(c.type)?.proprietes ?? []
  const regler = (cle: string, v: string) => {
    if (v !== (c.proprietes[cle] ?? '')) modifier(modifierComposant(doc, c.id, { proprietes: { ...c.proprietes, [cle]: v } }))
  }
  return (
    <>
      <Champ libelle="Repère" longueur={32} valeur={c.repere} valider={(v) => v !== c.repere && modifier(modifierComposant(doc, c.id, { repere: v }))} />
      {champs.map((p) =>
        p.choix ? (
          <label key={p.cle}>
            {p.libelle}
            <select value={c.proprietes[p.cle] ?? p.defaut} onChange={(e) => regler(p.cle, e.target.value)}>
              {p.choix.map((choix) => (
                <option key={choix}>{choix}</option>
              ))}
            </select>
          </label>
        ) : (
          <Champ key={p.cle} libelle={p.libelle} longueur={200} valeur={c.proprietes[p.cle] ?? ''} valider={(v) => regler(p.cle, v)} />
        ),
      )}
      <button className="discret" onClick={() => modifier(tourner(doc, c.id))}>Tourner</button>
    </>
  )
}

/** Enregistre quand on quitte la case ou qu'on appuie sur Entrée. */
function Champ({ libelle, valeur, longueur, valider }: { libelle: string; valeur: string; longueur: number; valider: (v: string) => void }) {
  return (
    <label>
      {libelle}
      <input
        key={valeur}
        defaultValue={valeur}
        maxLength={longueur}
        onBlur={(e) => valider(e.target.value.trim())}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  )
}

function Conduite({ doc, liaison, modifier }: { doc: SchemaDoc; liaison: Liaison; modifier: Props['modifier'] }) {
  const natures: Nature[] = doc.domaine === 'hydraulique' ? ['pression', 'retour', 'pilotage'] : ['fil', 'piste']
  return (
    <label>
      Type
      <select value={liaison.nature} onChange={(e) => modifier(changerNature(doc, liaison.id, e.target.value as Nature))}>
        {natures.map((n) => (
          <option key={n} value={n}>{NOMS_NATURES[n]}</option>
        ))}
      </select>
    </label>
  )
}

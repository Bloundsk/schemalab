import { useState } from 'react'

interface Props {
  valeur: string
  /** Appelé à la validation (quitter le champ ou Entrée) avec un texte accepté. */
  surValeur: (texte: string) => void
  libelle: string
  suggestions?: string[]
  /** Renvoie un message d'erreur, ou null si le texte est bon. */
  verifier?: (texte: string) => string | null
  large?: boolean
}

/** Champ de texte qui n'enregistre qu'une valeur valide, et explique sinon. */
export function Champ({ valeur, surValeur, libelle, suggestions, verifier, large }: Props) {
  const [texte, setTexte] = useState(valeur)
  const [lu, setLu] = useState(valeur)
  if (valeur !== lu) {
    setLu(valeur)
    setTexte(valeur)
  }
  const erreur = verifier ? verifier(texte) : null
  const liste = suggestions ? `liste-${libelle.replace(/\W+/g, '')}` : undefined
  return (
    <label className={large ? 'champ large' : 'champ'}>
      {libelle}
      <input
        value={texte}
        list={liste}
        aria-invalid={!!erreur}
        onChange={(e) => setTexte(e.target.value)}
        onBlur={() => {
          if (texte === valeur) return
          if (erreur) setTexte(valeur)
          else surValeur(texte)
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {liste && (
        <datalist id={liste}>
          {suggestions!.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      {erreur && <span className="erreur" role="alert">{erreur}</span>}
    </label>
  )
}

const MOTIF = /^[A-Za-z_%][A-Za-z0-9_.%]*$/
export const verifierNom = (t: string) => (MOTIF.test(t) && t.length <= 32 ? null : 'Utilisez des lettres, chiffres, point ou _ (ex. I1, Q0.0, M3).')

/** Nombre décimal de secondes ↔ millisecondes. */
export const secondes = (ms: number) => String(Number((ms / 1000).toFixed(3))).replace('.', ',')
/** Pour l'affichage d'un temps écoulé : une décimale. */
export const secondesCourt = (ms: number) => String(Math.round(ms / 100) / 10).replace('.', ',')
export function lireSecondes(t: string): number | null {
  const v = parseFloat(t.replace(',', '.'))
  return Number.isFinite(v) && v >= 0 && v <= 86400 ? Math.round(v * 1000) : null
}

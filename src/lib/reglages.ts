// Réglages d'affichage, gardés sur l'appareil (pas besoin du réseau ni du serveur).
export type Theme = 'auto' | 'clair' | 'sombre'
export type Texte = 'normal' | 'grand'

const CLE_THEME = 'schemalab.theme'
const CLE_TEXTE = 'schemalab.texte'

export const lireTheme = (): Theme => {
  const v = localStorage.getItem(CLE_THEME)
  // Sans choix de la personne : le bleu nuit « atelier ».
  return v === 'clair' || v === 'auto' ? v : 'sombre'
}
export const lireTexte = (): Texte => (localStorage.getItem(CLE_TEXTE) === 'grand' ? 'grand' : 'normal')

/** Applique les réglages à la page : thème et taille du texte. */
export function appliquerReglages(racine: HTMLElement = document.documentElement) {
  const theme = lireTheme()
  if (theme === 'auto') racine.removeAttribute('data-theme')
  else racine.setAttribute('data-theme', theme)
  if (lireTexte() === 'grand') racine.setAttribute('data-texte', 'grand')
  else racine.removeAttribute('data-texte')
}

export function choisirTheme(theme: Theme) {
  localStorage.setItem(CLE_THEME, theme)
  appliquerReglages()
}

export function choisirTexte(texte: Texte) {
  localStorage.setItem(CLE_TEXTE, texte)
  appliquerReglages()
}

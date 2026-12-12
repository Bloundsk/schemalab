// Le projet ouvert est noté dans l'adresse : le bouton « retour » du téléphone ramène à la liste.
export const lireRoute = () => /^#projet=([\w-]+)$/.exec(location.hash)?.[1] ?? null

export function ouvrirProjet(id: string) {
  location.hash = `projet=${id}`
}

export const retourListe = () => location.replace('#')

// L'écran d'import par relais Claude a sa propre adresse.
export const lireImport = () => location.hash === '#importer'
export const ouvrirImport = () => {
  location.hash = 'importer'
}

// Écrans qui ne dépendent pas d'un projet : aide, réglages, guide d'installation.
export type EcranSimple = 'aide' | 'reglages' | 'guide'
export const lireEcran = (): EcranSimple | null => {
  const m = /^#(aide|reglages|guide)$/.exec(location.hash)
  return (m?.[1] as EcranSimple | undefined) ?? null
}
export const ouvrirEcran = (ecran: EcranSimple) => {
  location.hash = ecran
}
/** Revient d'où l'on vient ; à défaut (page ouverte directement), à la liste. */
export const quitterEcran = () => {
  if (history.length > 1) history.back()
  else location.replace('#')
}

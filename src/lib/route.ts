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

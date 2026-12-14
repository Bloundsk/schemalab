import { exporterProjet, type ContenuProjet } from './projets.ts'

/** Enregistre le projet dans un fichier .json sur l'appareil. */
export function telechargerProjet(projet: ContenuProjet) {
  const adresse = URL.createObjectURL(new Blob([exporterProjet(projet)], { type: 'application/json' }))
  const lien = document.createElement('a')
  lien.href = adresse
  lien.download = `${projet.nom.replace(/[\\/:*?"<>|]/g, '-')}.json`
  lien.click()
  setTimeout(() => URL.revokeObjectURL(adresse), 1000)
}

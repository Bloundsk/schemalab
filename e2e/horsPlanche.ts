import type { Page } from '@playwright/test'

/**
 * Les exemples s'ouvrent sur leur dessin fait à la main. Pour essayer l'éditeur et son mode « Animer »,
 * on ajoute un appareil isolé à l'exemple ouvert : il devient un schéma ordinaire.
 */
export async function horsPlanche(page: Page, nom: string) {
  await page.getByRole('button', { name: 'Modifier le dessin' }).waitFor()
  await page.evaluate(
    (nom) =>
      new Promise<void>((fin, echec) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onerror = () => echec(ouverture.error)
        ouverture.onsuccess = () => {
          const transaction = ouverture.result.transaction('projets', 'readwrite')
          const table = transaction.objectStore('projets')
          table.getAll().onsuccess = (e) => {
            const projet = (e.target as IDBRequest).result.find((p: { nom: string }) => p.nom === nom)
            const modele = projet.doc.composants.at(-1)
            projet.doc.composants.push({ ...modele, id: 'appareil-isole', repere: '-X9', position: { x: 900, y: 900 } })
            table.put(projet)
          }
          transaction.oncomplete = () => {
            ouverture.result.close()
            fin()
          }
        }
      }),
    nom,
  )
  await page.reload()
}

import { expect, test, type Page } from '@playwright/test'

/** Ouvre l'appli déjà connectée, sans réseau ni serveur : tout reste sur l'appareil. */
async function connecter(page: Page) {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((fin, echec) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onerror = () => echec(ouverture.error)
        ouverture.onsuccess = () => {
          const base = ouverture.result
          const t = base.transaction('moi', 'readwrite')
          t.objectStore('moi').put({ cle: 'moi', id: 'u1', email: 'test@exemple.fr', role: 'membre' })
          t.oncomplete = () => {
            base.close()
            fin()
          }
        }
      }),
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible()
}

test('un schéma à soi s’ouvre sur le dessin du simulateur, et « Modifier le dessin » ramène aux outils', async ({ page }) => {
  await connecter(page)
  await page.getByRole('button', { name: /^Démarrage direct/ }).click()
  await page.getByRole('button', { name: 'Modifier le dessin' }).waitFor()
  // On retire le voyant de présence tension : ce n'est plus l'exemple, c'est un schéma ordinaire.
  await page.evaluate(
    () =>
      new Promise<void>((fin) => {
        const ouverture = indexedDB.open('schemalab')
        ouverture.onsuccess = () => {
          const t = ouverture.result.transaction('projets', 'readwrite')
          const table = t.objectStore('projets')
          table.getAll().onsuccess = (e) => {
            const projet = (e.target as IDBRequest).result[0]
            const h2 = projet.doc.composants.find((c: { repere: string }) => c.repere === '-H2')
            projet.doc.composants = projet.doc.composants.filter((c: unknown) => c !== h2)
            projet.doc.liaisons = projet.doc.liaisons.filter((l: { de: { composant: string }; vers: { composant: string } }) => l.de.composant !== h2.id && l.vers.composant !== h2.id)
            table.put(projet)
          }
          t.oncomplete = () => {
            ouverture.result.close()
            fin()
          }
        }
      }),
  )
  await page.reload()
  await expect(page.getByText('Dessin automatique à partir de ton schéma')).toBeVisible()
  await page.locator('.sim-plan-tete').getByRole('button', { name: 'Marche S2' }).click({ delay: 400 })
  await expect(page.getByText('KM1 enclenché.')).toBeVisible()
  await page.getByRole('button', { name: 'Modifier le dessin' }).click()
  await expect(page.locator('.react-flow__node').first()).toBeVisible()
  await page.getByRole('button', { name: 'Animer' }).click()
  await expect(page.getByText('Dessin automatique à partir de ton schéma')).toBeVisible()
})
